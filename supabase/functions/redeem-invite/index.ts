// Public: check an invite link, or redeem it by creating the account (sign-ups stay off otherwise).
import { BETA, admin, betaOn, cors, json } from '../_shared/common.ts';
import { MESSAGES as MAILS, sendOnce } from '../_shared/lifecycle.ts';

const MESSAGES: Record<string, string> = {
  invite_invalid: 'This invite link is not valid.',
  invite_expired: 'This invite link has expired. Ask Robbe for a new one.',
  invite_used: 'This invite link has already been used.',
  invite_email: 'This invite is for a different email address.',
  referral_closed: 'Invites from friends open on 1 February, after the beta. You can join the waitlist now.',
  beta_over: 'The beta has ended.',
  beta_full: 'All 25 beta spots are taken.',
  founding_full: 'All 50 founding spots are taken.',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { code, email, password, action } = await req.json();
    if (typeof code !== 'string' || code.length < 6 || code.length > 64) return json({ error: MESSAGES.invite_invalid }, 400);
    const db = admin();

    if (action === 'check') {
      const { data: inv } = await db.from('invites').select('email, free_days, max_uses, uses, expires_at, revoked, referrer_id, kind').eq('code', code).maybeSingle();
      if (!inv || inv.revoked) return json({ valid: false, error: MESSAGES.invite_invalid });
      if (new Date(inv.expires_at) < new Date()) return json({ valid: false, error: MESSAGES.invite_expired });
      if (inv.uses >= inv.max_uses) return json({ valid: false, error: MESSAGES.invite_used });
      if (inv.referrer_id && betaOn()) return json({ valid: false, error: MESSAGES.referral_closed });
      if (inv.kind === 'beta' && !betaOn()) return json({ valid: false, error: MESSAGES.beta_over });
      return json({ valid: true, kind: inv.kind, email: inv.email, freeDays: inv.free_days, fromFriend: !!inv.referrer_id });
    }

    const cleanEmail = String(email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) return json({ error: 'Enter a valid email address.' }, 400);
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) return json({ error: 'Use a password of at least 8 characters.' }, 400);

    const { data: inv, error: claimError } = await db.rpc('claim_invite', { _code: code, _email: cleanEmail });
    if (claimError) {
      const key = Object.keys(MESSAGES).find((k) => claimError.message.includes(k));
      return json({ error: key ? MESSAGES[key] : MESSAGES.invite_invalid }, 400);
    }

    const { data: created, error: userError } = await db.auth.admin.createUser({ email: cleanEmail, password, email_confirm: true });
    if (userError || !created.user) {
      await db.rpc('release_invite', { _id: inv.id });
      const exists = userError?.message?.toLowerCase().includes('already');
      return json({ error: exists ? 'There is already an account with this email. Sign in instead.' : 'Could not create the account. Try again.' }, 400);
    }

    // Testers train free until the beta ends. Founding members get in once their 3 blocks are paid.
    const trialEnds = inv.kind === 'founding' ? null : inv.kind === 'beta' ? BETA.ends : new Date(Date.now() + inv.free_days * 86400000).toISOString();
    const { error: memberError } = await db.from('memberships').insert({
      user_id: created.user.id, status: trialEnds ? 'trial' : 'canceled', trial_ends_at: trialEnds, beta_tester: inv.kind === 'beta', invite_id: inv.id, referred_by: inv.referrer_id ?? null,
    });
    if (memberError) throw memberError;
    if (inv.referrer_id) {
      await db.from('referral_rewards').insert({ referrer_id: inv.referrer_id, referred_id: created.user.id });
    }
    // Welcome email right away; a failed mail never blocks the sign-up.
    try {
      if (trialEnds) await sendOnce(db, created.user.id, cleanEmail, 'welcome', MAILS.welcome(inv.kind === 'beta' ? "You're one of the 25 beta testers. You train for free until 31 January." : `Your ${inv.free_days} free days have started.`));
    } catch (e) {
      console.error('welcome mail', e);
    }

    return json({ ok: true, trialEndsAt: trialEnds, kind: inv.kind });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
});
