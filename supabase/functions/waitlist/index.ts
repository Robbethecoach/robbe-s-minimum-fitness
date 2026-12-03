// Public waitlist for the founding launch: join (double opt-in), confirm, unsubscribe.
import { APP_URL, admin, cors, json, mailLayout, sendMail } from '../_shared/common.ts';

const GOALS = ['strength', 'running', 'pain_free'] as const;
const LAUNCH = 'Monday 4 January';
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || null;

const confirmMail = (token: string) =>
  mailLayout(
    'Confirm your spot',
    `<p>One click and you're on the Minimum Fitness waitlist.</p>
     <p>The waitlist gets 48 hours first when the 50 founding spots open on ${LAUNCH}.</p>
     <p style="font-size:13px;color:#7a746c">Didn't sign up? Ignore this email and nothing happens.</p>`,
    { label: 'Confirm my spot', url: `${APP_URL}/start?confirm=${token}` },
  );

const welcomeMail = (token: string, marketing: boolean) =>
  mailLayout(
    "You're on the list",
    `<p>Thanks for joining. Here's what happens next.</p>
     <p><b>${LAUNCH}:</b> you get a personal invite, 48 hours before anyone else. You start with 14 free days, no card needed.</p>
     <p><b>Founding price:</b> the first 50 members pay €49 every 4 weeks (or €250 for 6 months) and keep that price as long as they stay. After that it's €75.</p>
     <p><b>What you get:</b> a training plan for 3 to 6 days a week that adjusts to your focus, your numbers and your recovery. A new 4-week block every month, built on my method.</p>
     ${marketing ? "<p>Until launch I'll send you a few short emails on how the method works. No spam.</p>" : ''}
     <p>Robbe</p>
     <p style="font-size:12px;color:#7a746c;margin-top:24px"><a href="${APP_URL}/start?unsubscribe=${token}" style="color:#7a746c">Leave the waitlist</a></p>`,
  );

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const db = admin();

    if (body.action === 'confirm' || body.action === 'unsubscribe') {
      const token = clean(body.token, 64);
      if (!token || !/^[a-f0-9]{36}$/.test(token)) return json({ error: 'This link is not valid.' }, 400);
      const { data: row } = await db.from('waitlist').select('id, email, goal, marketing_ok, confirmed_at, unsubscribed_at').eq('token', token).maybeSingle();
      if (!row) return json({ error: 'This link is not valid.' }, 400);

      if (body.action === 'unsubscribe') {
        await db.from('waitlist').update({ unsubscribed_at: new Date().toISOString(), marketing_ok: false }).eq('id', row.id);
        return json({ ok: true });
      }
      if (!row.confirmed_at) {
        await db.from('waitlist').update({ confirmed_at: new Date().toISOString(), unsubscribed_at: null }).eq('id', row.id);
        await sendMail(row.email, "You're on the Minimum Fitness waitlist", welcomeMail(token, row.marketing_ok));
      }
      return json({ ok: true, goal: row.goal });
    }

    // Join. A filled honeypot field means a bot: answer as if it worked.
    if (clean(body.website, 200)) return json({ ok: true });
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: 'Enter a valid email address.' }, 400);
    const goal = GOALS.includes(body.goal) ? body.goal : null;
    if (!goal) return json({ error: 'Pick what you want most.' }, 400);

    const { data: existing } = await db.from('waitlist').select('id, token, confirmed_at').eq('email', email).maybeSingle();
    if (existing) {
      // Same answer either way, so the form never reveals who is on the list.
      await db.from('waitlist').update({ goal, marketing_ok: !!body.marketing, unsubscribed_at: null }).eq('id', existing.id);
      if (!existing.confirmed_at) await sendMail(email, 'Confirm your spot on the Minimum Fitness waitlist', confirmMail(existing.token));
      return json({ ok: true });
    }

    const { data: row, error } = await db
      .from('waitlist')
      .insert({ email, goal, marketing_ok: !!body.marketing, ref: clean(body.ref, 40), source: clean(body.source, 60) })
      .select('token')
      .single();
    if (error) throw error;
    await sendMail(email, 'Confirm your spot on the Minimum Fitness waitlist', confirmMail(row.token));
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong. Try again in a minute.' }, 500);
  }
});
