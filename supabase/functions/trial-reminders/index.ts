// Daily follow-up job (pg_cron, 09:07 UTC, token from Vault checked by check_cron_token).
// At most one email per member per run, each message at most once:
//   day 1  setup not finished          → "Your plan is 3 minutes away"
//   day 3  set up, no session logged   → "Your first session"
//   beta testers without the 3 blocks: 14 and 7 days before the end of the beta, and on the last day
//   founding invite used but not paid after a day → reminder
//   7 days and 1 day before the free days or the 3 blocks end, no plan chosen → reminder
// The welcome email goes out from redeem-invite right after sign-up.
import { BETA, admin, betaOn, json } from '../_shared/common.ts';
import * as MAILS from '../_shared/lifecycle.ts';
import type { Message } from '../_shared/lifecycle.ts';

const DAY = 86400000;

Deno.serve(async (req) => {
  const db = admin();
  const token = req.headers.get('x-cron-token') ?? '';
  const { data: ok } = token ? await db.rpc('check_cron_token', { _token: token }) : { data: false };
  if (!ok) return json({ error: 'forbidden' }, 403);

  const now = Date.now();
  const { data: members } = await db
    .from('memberships')
    .select('user_id, status, created_at, trial_ends_at, stripe_subscription_id, reminded_7_at, reminded_1_at, beta_tester, pass_ends_at')
    .in('status', ['trial', 'active', 'canceled']);
  const ids = (members ?? []).map((m) => m.user_id);
  if (!ids.length) return json({ sent: 0 });

  const [{ data: profiles }, { data: sessions }, { data: runs }, { data: logged }, { data: spots }] = await Promise.all([
    db.from('user_profiles').select('user_id, onboarding_completed').in('user_id', ids),
    db.from('user_workout_completions').select('user_id').in('user_id', ids),
    db.from('run_logs').select('user_id').in('user_id', ids),
    db.from('lifecycle_messages').select('user_id, key').in('user_id', ids),
    db.rpc('founding_spots_left'),
  ]);
  const onboarded = new Set((profiles ?? []).filter((p) => p.onboarding_completed).map((p) => p.user_id));
  const trained = new Set([...(sessions ?? []), ...(runs ?? [])].map((s) => s.user_id));
  const sentBefore = new Set((logged ?? []).map((l) => `${l.user_id}:${l.key}`));
  const foundingOpen = (spots ?? 0) > 0;

  let sent = 0;
  const errors: string[] = [];
  for (const m of members ?? []) {
    const age = (now - new Date(m.created_at).getTime()) / DAY;
    const had = (key: string) => sentBefore.has(`${m.user_id}:${key}`);
    const inTrial = m.status === 'trial' && !m.stripe_subscription_id && m.trial_ends_at && new Date(m.trial_ends_at).getTime() > now;
    const daysLeft = inTrial ? (new Date(m.trial_ends_at!).getTime() - now) / DAY : Infinity;

    const passLeft = m.pass_ends_at && !m.stripe_subscription_id ? (new Date(m.pass_ends_at).getTime() - now) / DAY : Infinity;
    const access = m.status === 'active' || inTrial || !!m.pass_ends_at && new Date(m.pass_ends_at).getTime() > now;
    const betaLeft = betaOn() && m.beta_tester && inTrial && !m.pass_ends_at ? (Date.parse(BETA.ends) - now) / DAY : Infinity;

    let pick: { key: string; msg: Message; reminder?: 1 | 7 } | null = null;
    if (!access) {
      if (betaOn() && m.status === 'canceled' && !m.stripe_subscription_id && !m.trial_ends_at && age >= 1 && age < 10 && !had('founding_unpaid')) {
        pick = { key: 'founding_unpaid', msg: MAILS.foundingUnpaid() };
      }
    } else if (betaLeft <= 1 && !had('beta_offer_1')) {
      pick = { key: 'beta_offer_1', msg: MAILS.betaOffer(1) };
    } else if (passLeft <= 1 && !had('pass_ending_1')) {
      pick = { key: 'pass_ending_1', msg: MAILS.passEnding(1) };
    } else if (!onboarded.has(m.user_id) && age >= 1 && age < 10 && !had('onboarding')) {
      pick = { key: 'onboarding', msg: MAILS.onboarding() };
    } else if (onboarded.has(m.user_id) && !trained.has(m.user_id) && age >= 3 && age < 14 && !had('first_session')) {
      pick = { key: 'first_session', msg: MAILS.firstSession() };
    } else if (betaLeft <= 7 && betaLeft > 1.5 && !had('beta_offer_7')) {
      pick = { key: 'beta_offer_7', msg: MAILS.betaOffer(7) };
    } else if (betaLeft <= 14 && betaLeft > 7 && !had('beta_offer_14')) {
      pick = { key: 'beta_offer_14', msg: MAILS.betaOffer(14) };
    } else if (passLeft <= 7 && passLeft > 1 && !had('pass_ending_7')) {
      pick = { key: 'pass_ending_7', msg: MAILS.passEnding(7) };
    } else if (m.beta_tester || m.pass_ends_at) {
      continue; // the lines below are for ordinary free days
    } else if (inTrial && daysLeft <= 1.5 && !m.reminded_1_at) {
      pick = { key: 'trial_ending_1', msg: MAILS.trialEnding(1, foundingOpen), reminder: 1 };
    } else if (inTrial && daysLeft <= 7.5 && daysLeft > 1.5 && !m.reminded_7_at) {
      pick = { key: 'trial_ending_7', msg: MAILS.trialEnding(7, foundingOpen), reminder: 7 };
    }
    if (!pick) continue;

    const { data: u } = await db.auth.admin.getUserById(m.user_id);
    if (!u.user?.email) continue;
    try {
      if (await MAILS.sendOnce(db, m.user_id, u.user.email, pick.key, pick.msg)) sent++;
      if (pick.reminder) {
        await db.from('memberships').update(pick.reminder === 7 ? { reminded_7_at: new Date().toISOString() } : { reminded_1_at: new Date().toISOString() }).eq('user_id', m.user_id);
      }
    } catch (e) {
      errors.push(String(e));
      if (String(e).includes('mail_not_configured')) break;
    }
  }
  return json({ sent, errors: errors.length });
});
