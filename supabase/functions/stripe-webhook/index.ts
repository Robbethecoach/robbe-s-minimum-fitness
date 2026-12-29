// Stripe → memberships. Verifies the Stripe signature, then mirrors the subscription state.
import { APP_URL, BETA, admin, mailLayout, planForPriceId, referralCreditCents, sendMail, stripe } from '../_shared/common.ts';
import { MESSAGES, sendOnce } from '../_shared/lifecycle.ts';

const TOLERANCE_SEC = 300;

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

const verify = async (payload: string, header: string | null, secret: string) => {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > TOLERANCE_SEC) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`)));
  const given = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  return given.some((g) => g.length === expected.length && [...g].every((c, i) => c === expected[i]));
};

const mapStatus = (s: string) =>
  s === 'active' || s === 'trialing' ? 'active' : s === 'past_due' || s === 'unpaid' ? 'past_due' : s === 'canceled' || s === 'incomplete_expired' ? 'canceled' : null;

// deno-lint-ignore no-explicit-any
const syncSubscription = async (sub: any, fallbackUserId?: string) => {
  const db = admin();
  const status = mapStatus(sub.status);
  if (!status) return;
  const { data: known, error: knownError } = await db.from('memberships').select('user_id').eq('stripe_customer_id', sub.customer).maybeSingle();
  if (knownError) throw knownError;
  const plan = planForPriceId(sub.items?.data?.[0]?.price?.id);
  // The Stripe account is shared with HONE: leave subscriptions that aren't Generalist Fitness alone.
  if (!plan && !known) return;
  const userId = known?.user_id ?? sub.metadata?.user_id ?? fallbackUserId;
  if (!userId) return console.warn('No member for customer', sub.customer);

  const { data: current, error: currentError } = await db.from('memberships').select('status, stripe_subscription_id').eq('user_id', userId).maybeSingle();
  if (currentError) throw currentError;
  // A late "ended" event of an old subscription must not close the one that runs now.
  if (status === 'canceled' && current?.stripe_subscription_id && current.stripe_subscription_id !== sub.id && ['active', 'past_due'].includes(current.status)) return;

  const periodEnd = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  // Errors are thrown on purpose: Stripe then gets a 500 and sends the event again.
  const { error } = await db.from('memberships').upsert({
    user_id: userId,
    status,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: !!sub.cancel_at_period_end,
    ...(plan ? { plan } : {}),
    updated_at: new Date().toISOString(),
  });
  if (error?.code === '23503') return console.warn('Account no longer exists for customer', sub.customer);
  if (error) throw error;
};

/** The 3 blocks (€100, one payment): access right away, the paid weeks run from the end of the beta. */
// deno-lint-ignore no-explicit-any
const grantPass = async (session: any) => {
  if (session.metadata?.pass !== 'beta-12w' || session.payment_status === 'unpaid') return; // "unpaid": wait for async_payment_succeeded
  const db = admin();
  const userId = session.metadata.user_id;
  const payment = session.payment_intent ?? session.id; // a 100% promotion code has no payment
  const { data: m, error } = await db.from('memberships').select('user_id, beta_tester, pass_payment').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!m) return console.error('Paid pass without an account: refund by hand', userId, payment);
  if (m.pass_payment && m.pass_payment !== payment) return console.error('Pass paid twice: refund by hand', userId, payment);
  if (!m.pass_payment) {
    const { error: saveError } = await db.from('memberships').update({
      pass_paid_at: new Date().toISOString(), pass_starts_at: BETA.ends, pass_ends_at: BETA.passEnds, pass_payment: payment,
      plan: 'beta-12w', stripe_customer_id: session.customer, updated_at: new Date().toISOString(),
    }).eq('user_id', userId);
    if (saveError) throw saveError;
  }
  try {
    const { data: u } = await db.auth.admin.getUserById(userId);
    if (u.user?.email) await sendOnce(db, userId, u.user.email, 'pass_bought', MESSAGES.passBought(m.beta_tester));
  } catch (e) {
    console.error('pass mail', e); // the payment is saved: a failed mail is no reason to run this again
  }
};

/** A full refund closes the pass and frees the founding spot. */
// deno-lint-ignore no-explicit-any
const undoPass = async (charge: any) => {
  if (!charge.refunded || !charge.payment_intent) return;
  const { error } = await admin().from('memberships').update({
    pass_paid_at: null, pass_starts_at: null, pass_ends_at: null, pass_payment: null, founding_number: null, plan: null, plan_started_at: null,
    updated_at: new Date().toISOString(),
  }).eq('pass_payment', charge.payment_intent).is('stripe_subscription_id', null);
  if (error) throw error;
};

/** A referred member paid for real: give the inviter their credit, once. */
// deno-lint-ignore no-explicit-any
const rewardReferrer = async (invoice: any) => {
  if (!invoice.amount_paid || invoice.amount_paid <= 0) return;
  const db = admin();
  const { data: payer, error: payerError } = await db.from('memberships').select('user_id, referred_by').eq('stripe_customer_id', invoice.customer).maybeSingle();
  if (payerError) throw payerError;
  if (!payer?.referred_by) return;

  // Half a month of the inviter's own plan.
  const { data: inviterPlan } = await db.from('memberships').select('plan').eq('user_id', payer.referred_by).maybeSingle();
  const credit = referralCreditCents(inviterPlan?.plan);

  // Claim the reward first so a retried webhook can't credit twice.
  const { data: reward, error: rewardError } = await db.from('referral_rewards')
    .update({ status: 'credited', credited_at: new Date().toISOString(), amount_cents: credit })
    .eq('referred_id', payer.user_id).eq('status', 'joined').select().maybeSingle();
  if (rewardError) throw rewardError;
  if (!reward) return;

  try {
    const { data: inviter } = await db.from('memberships').select('user_id, stripe_customer_id').eq('user_id', reward.referrer_id).maybeSingle();
    if (!inviter) return; // the coach's own link: nothing to credit
    const { data: u } = await db.auth.admin.getUserById(reward.referrer_id);
    let customer = inviter.stripe_customer_id as string | null;
    if (!customer) {
      const c = await stripe('customers', { email: u.user?.email, metadata: { user_id: reward.referrer_id, app: 'minimum-fitness' } }, 'POST', `customer-${reward.referrer_id}`);
      customer = c.id;
      await db.from('memberships').update({ stripe_customer_id: customer, updated_at: new Date().toISOString() }).eq('user_id', reward.referrer_id);
    }
    // A negative customer balance is taken off the next invoice automatically.
    const txn = await stripe(`customers/${customer}/balance_transactions`, {
      amount: -credit,
      currency: 'eur',
      description: 'Referral: a friend joined Generalist Fitness',
      metadata: { referral_reward_id: reward.id },
    }, 'POST', `referral-${reward.id}`);
    await db.from('referral_rewards').update({ stripe_balance_txn: txn.id }).eq('id', reward.id);

    if (u.user?.email) {
      const euros = (credit / 100).toFixed(2).replace('.', ',');
      await sendMail(u.user.email, `Your friend joined: €${euros} off your next payment`, mailLayout(
        'Thanks for spreading it.',
        `<p>A friend you invited just started their membership. <b>€${euros}</b> comes off your next payment, automatically.</p><p>Robbe</p>`,
        { label: 'Invite another friend', url: `${APP_URL}/membership` },
      )).catch((e) => console.error('referral mail', e));
    }
  } catch (e) {
    // Put it back so the next webhook retry tries again.
    await db.from('referral_rewards').update({ status: 'joined', credited_at: null }).eq('id', reward.id);
    throw e;
  }
};

Deno.serve(async (req) => {
  const payload = await req.text();
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret || !(await verify(payload, req.headers.get('Stripe-Signature'), secret))) {
    return new Response('invalid signature', { status: 400 });
  }
  const event = JSON.parse(payload);
  try {
    const obj = event.data.object;
    switch (event.type) {
      case 'checkout.session.completed':
        if (obj.mode === 'subscription' && obj.subscription) {
          await syncSubscription(await stripe(`subscriptions/${obj.subscription}`, undefined, 'GET'), obj.client_reference_id);
        }
        if (obj.mode === 'payment') await grantPass(obj);
        break;
      case 'checkout.session.async_payment_succeeded':
        if (obj.mode === 'payment') await grantPass(obj);
        break;
      case 'charge.refunded':
        await undoPass(obj);
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await syncSubscription(obj);
        break;
      case 'invoice.paid':
        await rewardReferrer(obj);
        break;
    }
    return new Response('ok');
  } catch (e) {
    console.error(e);
    return new Response('error', { status: 500 });
  }
});
