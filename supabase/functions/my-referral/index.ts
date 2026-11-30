// Signed-in member: their personal invite link for friends, and how it's going.
import { REFERRAL_FREE_DAYS, admin, cors, json, referralCreditCents, userFrom } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await userFrom(req);
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const db = admin();

    let { data: link } = await db.from('invites').select('code').eq('referrer_id', user.id).maybeSingle();
    if (!link) {
      const { data: created, error } = await db.from('invites').insert({
        referrer_id: user.id,
        created_by: user.id,
        note: `Friends of ${user.email}`,
        free_days: REFERRAL_FREE_DAYS,
        max_uses: 1000,
        expires_at: '2100-01-01T00:00:00Z',
      }).select('code').single();
      if (error) {
        // Two tabs at once: the unique index wins, read the existing one.
        const { data: existing } = await db.from('invites').select('code').eq('referrer_id', user.id).maybeSingle();
        if (!existing) throw error;
        link = existing;
      } else {
        link = created;
      }
    }

    const { data: mine } = await db.from('memberships').select('plan').eq('user_id', user.id).maybeSingle();
    const { data: rewards } = await db.from('referral_rewards').select('status, amount_cents').eq('referrer_id', user.id);
    const credited = (rewards ?? []).filter((r) => r.status === 'credited');
    return json({
      code: link!.code,
      freeDays: REFERRAL_FREE_DAYS,
      creditCents: referralCreditCents(mine?.plan),
      plan: mine?.plan ?? null,
      joined: rewards?.length ?? 0,
      paying: credited.length,
      earnedCents: credited.reduce((sum, r) => sum + (r.amount_cents ?? 0), 0),
    });
  } catch (e) {
    console.error(e);
    return json({ error: 'Could not load your invite link.' }, 500);
  }
});
