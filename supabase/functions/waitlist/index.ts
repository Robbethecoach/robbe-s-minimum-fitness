// Waitlist for the beta. Public: join (double opt-in), confirm, unsubscribe.
// Admin: invite the next people in line. Cron (every 10 min): resend emails that failed or hit the daily mail limit.
import { APP_URL, admin, cors, json, mailLayout, sendMail, userFrom } from '../_shared/common.ts';

const GOALS = ['strength', 'running', 'pain_free'];
const OPENS = 'in January';
const FREE_DAYS = 14;
const MAX_ATTEMPTS = 30;
const RESEND_AFTER_MS = 2 * 60_000;
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || null;
const now = () => new Date().toISOString();

type Db = ReturnType<typeof admin>;
interface Row {
  id: string; email: string; token: string; goal: string | null; marketing_ok: boolean; ref: string | null;
  confirmed_at: string | null; unsubscribed_at: string | null; confirm_sent_at: string | null; welcome_sent_at: string | null;
  mail_attempts: number;
}
const COLS = 'id, email, token, goal, marketing_ok, ref, confirmed_at, unsubscribed_at, confirm_sent_at, welcome_sent_at, mail_attempts';

const leave = (token: string) =>
  `<p style="font-size:12px;color:#7a746c;margin-top:24px"><a href="${APP_URL}/start?unsubscribe=${token}" style="color:#7a746c">Leave the waitlist</a></p>`;

const confirmMail = (token: string) =>
  mailLayout(
    'Confirm your spot',
    `<p>One click and you're on the waitlist for the Generalist Fitness beta.</p>
     <p>The beta opens ${OPENS}. The waitlist goes first, before the 50 founding spots open to everyone.</p>
     <p style="font-size:13px;color:#7a746c">Didn't sign up? Ignore this email and nothing happens.</p>`,
    { label: 'Confirm my spot', url: `${APP_URL}/start?confirm=${token}` },
  );

const welcomeMail = (token: string, marketing: boolean) =>
  mailLayout(
    "You're on the list",
    `<p>Thanks for joining. Here's what happens next.</p>
     <p><b>The beta opens ${OPENS}.</b> You get a personal invite by email, 48 hours before anyone else. You start with ${FREE_DAYS} free days, no card needed.</p>
     <p><b>It's a beta:</b> the app works, and it will change while you use it.</p>
     <p><b>Founding price:</b> the first 50 members pay €49 every 4 weeks (or €250 for 6 months) and keep that price as long as they stay. After that it's €75.</p>
     <p><b>What you get:</b> a training plan for 3 to 6 days a week that adjusts to your focus and your own numbers. A new 4-week block every month, built on my method.</p>
     ${marketing ? "<p>Until the beta opens I'll send you a few short emails on how the method works. No spam.</p>" : ''}
     <p>Robbe</p>${leave(token)}`,
  );

const inviteMail = (code: string, token: string, foundingOpen: boolean) =>
  mailLayout(
    'The beta is open.',
    `<p>You were on the waitlist, so you go first. This is your personal invite to Generalist Fitness.</p>
     <p>Your first <b>${FREE_DAYS} days are free</b>, no card needed. The link works for 30 days and only for this email address.</p>
     ${foundingOpen ? '<p><b>Founding price:</b> the first 50 members pay €49 every 4 weeks and keep that price as long as they stay. After that it\'s €75.</p>' : ''}
     <p>Robbe</p>${leave(token)}`,
    { label: 'Activate my account', url: `${APP_URL}/invite/${code}` },
  );

/** Send the confirm or welcome email and note the result. Never throws: the cron job retries what failed. */
const deliver = async (db: Db, row: Row, kind: 'confirm' | 'welcome') => {
  try {
    const ok = kind === 'confirm'
      ? await sendMail(row.email, 'Confirm your spot on the Generalist Fitness waitlist', confirmMail(row.token))
      : await sendMail(row.email, "You're on the Generalist Fitness waitlist", welcomeMail(row.token, row.marketing_ok));
    if (!ok) throw new Error('mail_not_configured');
  } catch (e) {
    console.error('waitlist mail', kind, String(e));
    await db.from('waitlist').update({ mail_attempts: row.mail_attempts + 1 }).eq('id', row.id);
    return false;
  }
  const { error } = await db.from('waitlist')
    .update({ [kind === 'confirm' ? 'confirm_sent_at' : 'welcome_sent_at']: now(), mail_attempts: 0 }).eq('id', row.id);
  if (error) console.error('waitlist mail mark', error);
  return true;
};

/** Best-effort brake on bots, per server instance. IP addresses stay in memory and are never stored. */
const hits = new Map<string, number[]>();
const tooMany = (ip: string) => {
  const t = Date.now();
  const recent = (hits.get(ip) ?? []).filter((x) => t - x < 10 * 60_000);
  recent.push(t);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 20;
};

const retry = async (db: Db) => {
  const before = new Date(Date.now() - RESEND_AFTER_MS).toISOString();
  const base = () => db.from('waitlist').select(COLS).is('unsubscribed_at', null).lt('mail_attempts', MAX_ATTEMPTS).lt('created_at', before)
    .order('mail_attempts').order('created_at').limit(40);
  const [a, b] = await Promise.all([
    base().is('confirmed_at', null).is('confirm_sent_at', null),
    base().not('confirmed_at', 'is', null).lt('confirmed_at', before).is('welcome_sent_at', null),
  ]);
  if (a.error || b.error) throw a.error ?? b.error;
  const queue = [...(a.data as Row[]).map((r) => ({ r, kind: 'confirm' as const })), ...(b.data as Row[]).map((r) => ({ r, kind: 'welcome' as const }))];
  let sent = 0;
  let failed = 0;
  for (const { r, kind } of queue) {
    if (await deliver(db, r, kind)) sent++;
    else if (++failed >= 3) break; // most likely the daily limit: try again next run
  }
  return { sent, failed };
};

/** Invite the longest-waiting confirmed people. Each person is claimed first, so nobody gets two invites. */
const inviteBatch = async (db: Db, adminId: string, limit: number) => {
  const { data: rows, error } = await db.from('waitlist').select(COLS)
    .not('confirmed_at', 'is', null).is('unsubscribed_at', null).is('invited_at', null).order('confirmed_at').limit(limit);
  if (error) throw error;
  const { data: spots } = await db.rpc('founding_spots_left');
  let sent = 0;
  let stopped = false;
  for (const row of rows as Row[]) {
    const { data: claimed } = await db.from('waitlist').update({ invited_at: now() }).eq('id', row.id).is('invited_at', null).is('unsubscribed_at', null).select('id');
    if (!claimed?.length) continue;
    let inviteId: string | null = null;
    try {
      const { data: inv, error: invError } = await db.from('invites')
        .insert({ email: row.email, note: 'Waitlist', free_days: FREE_DAYS, max_uses: 1, created_by: adminId }).select('id, code').single();
      if (invError) throw invError;
      inviteId = inv.id;
      if (!(await sendMail(row.email, 'Your invite to the Generalist Fitness beta', inviteMail(inv.code, row.token, (spots ?? 0) > 0)))) throw new Error('mail_not_configured');
    } catch (e) {
      console.error('waitlist invite', String(e));
      if (inviteId) await db.from('invites').delete().eq('id', inviteId);
      await db.from('waitlist').update({ invited_at: null }).eq('id', row.id);
      stopped = true;
      break;
    }
    sent++;
    const { error: linkError } = await db.from('waitlist').update({ invite_id: inviteId }).eq('id', row.id);
    if (linkError) console.error('waitlist invite link', linkError);
    await db.from('invites').update({ sent_at: now() }).eq('id', inviteId);
  }
  return { sent, stopped };
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const db = admin();

    if (body.action === 'retry') {
      const cron = req.headers.get('x-cron-token') ?? '';
      const { data: ok } = cron ? await db.rpc('check_cron_token', { _token: cron }) : { data: false };
      if (!ok) return json({ error: 'forbidden' }, 403);
      return json(await retry(db));
    }

    if (body.action === 'invite') {
      const user = await userFrom(req);
      const { data: isAdmin } = user ? await db.rpc('has_role', { _user_id: user.id, _role: 'admin' }) : { data: false };
      if (!user || !isAdmin) return json({ error: 'Not allowed.' }, 403);
      const limit = Number(body.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) return json({ error: 'Invite between 1 and 100 people at a time.' }, 400);
      return json(await inviteBatch(db, user.id, limit));
    }

    if (body.action === 'confirm' || body.action === 'unsubscribe') {
      const token = clean(body.token, 64);
      if (!token || !/^[a-f0-9]{36}$/.test(token)) return json({ error: 'This link is not valid.' }, 400);
      const { data, error } = await db.from('waitlist').select(COLS).eq('token', token).maybeSingle();
      if (error) throw error;
      const row = data as Row | null;
      if (!row) return json({ error: 'This link is not valid.' }, 400);

      if (body.action === 'unsubscribe') {
        const { error: e } = await db.from('waitlist').update({ unsubscribed_at: row.unsubscribed_at ?? now(), marketing_ok: false }).eq('id', row.id);
        if (e) throw e;
        return json({ ok: true });
      }
      // An old confirm link never puts someone back who left.
      if (row.unsubscribed_at) return json({ ok: true, left: true });
      const { data: first, error: e } = await db.from('waitlist').update({ confirmed_at: now() }).eq('id', row.id).is('confirmed_at', null).select('id');
      if (e) throw e;
      if (first?.length) await deliver(db, row, 'welcome');
      return json({ ok: true, goal: row.goal });
    }

    // Join. A filled honeypot field means a bot: answer as if it worked.
    if (clean(body.website, 200)) return json({ ok: true });
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: 'Enter a valid email address.' }, 400);
    const goal = GOALS.includes(body.goal) ? body.goal : null;
    if (!goal) return json({ error: 'Pick what you want most.' }, 400);
    if (tooMany(req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown')) return json({ error: 'Too many tries. Wait ten minutes and try again.' }, 429);

    const ref = clean(body.ref, 40);
    const source = clean(body.source, 60);
    const find = () => db.from('waitlist').select(COLS).eq('email', email).maybeSingle();
    let { data: found, error: findError } = await find();
    if (findError) throw findError;
    if (!found) {
      const { data: made, error } = await db.from('waitlist').insert({ email, goal, marketing_ok: !!body.marketing, ref, source }).select(COLS).single();
      if (!error) return json({ ok: true, delayed: !(await deliver(db, made as Row, 'confirm')) });
      if (error.code !== '23505') throw error;
      ({ data: found, error: findError } = await find()); // two clicks at once
      if (findError || !found) throw findError ?? error;
    }

    const row = found as Row;
    const recent = (t: string | null) => !!t && Date.now() - Date.parse(t) < RESEND_AFTER_MS;
    if (row.confirmed_at && !row.unsubscribed_at) {
      // Already on the list: remind them by email, so the page never reveals who is on it.
      return json({ ok: true, delayed: recent(row.welcome_sent_at) ? false : !(await deliver(db, row, 'welcome')) });
    }
    // Not confirmed yet, or back after leaving: ask to confirm (again).
    const patch = {
      goal, marketing_ok: !!body.marketing, ref: row.ref ?? ref, unsubscribed_at: null, confirmed_at: null, mail_attempts: 0,
      ...(row.unsubscribed_at ? { confirm_sent_at: null, welcome_sent_at: null } : {}),
    };
    const { error } = await db.from('waitlist').update(patch).eq('id', row.id);
    if (error) throw error;
    if (!row.unsubscribed_at && recent(row.confirm_sent_at)) return json({ ok: true, delayed: false });
    return json({ ok: true, delayed: !(await deliver(db, { ...row, ...patch } as Row, 'confirm')) });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong. Try again in a minute.' }, 500);
  }
});
