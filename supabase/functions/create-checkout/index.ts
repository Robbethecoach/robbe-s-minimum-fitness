// Signed-in member → Stripe Checkout. During the beta: €100 once for 3 blocks. After it: the 4-weekly or 6-monthly plan,
// where free days or paid weeks that are left are kept as a Stripe trial.
import { APP_URL, BETA, PLANS, type PlanKey, admin, betaOn, cors, json, stripe, userFrom } from '../_shared/common.ts';

/** The Stripe account is called HONE: the payment page carries this app's name and colours. */
const BRANDING = { display_name: 'robbethecoach', background_color: '#F3EEE6', button_color: '#1D1D1B', border_style: 'rounded' };
const openCheckout = async (params: Record<string, unknown>) => {
  try {
    return await stripe('checkout/sessions', { ...params, branding_settings: BRANDING });
  } catch (e) {
    if (!String(e).includes('branding_settings')) throw e;
    console.error('checkout without branding', String(e)); // looks matter less than being able to pay
    return await stripe('checkout/sessions', params);
  }
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await userFrom(req);
    if (!user) return json({ error: 'Sign in first.' }, 401);
    if (!Deno.env.get('STRIPE_SECRET_KEY')) return json({ error: 'Payments are not switched on yet.' }, 503);
    const body = await req.json().catch(() => ({}));
    const period = body?.period === '6m' ? '6m' : '4w';

    const db = admin();
    const { data: spotsLeft, error: spotsError } = await db.rpc('founding_spots_left');
    if (spotsError) throw spotsError; // never charge the wrong price
    const { data: m, error: memberError } = await db.from('memberships').select('*').eq('user_id', user.id).maybeSingle();
    if (memberError) throw memberError;
    if (m && ['active', 'past_due'].includes(m.status) && m.stripe_subscription_id) {
      return json({ error: 'You already have a subscription. Use "Manage billing".' }, 400);
    }

    const buysPass = betaOn();
    if (buysPass && m?.pass_paid_at) return json({ error: 'Your 3 blocks are already paid. See you in training.' }, 400);
    if (buysPass && !m?.beta_tester && !(spotsLeft ?? 0)) return json({ error: 'All 50 founding spots are taken.' }, 409);

    let customer = m?.stripe_customer_id as string | undefined;
    if (!customer) {
      const c = await stripe('customers', { email: user.email, metadata: { user_id: user.id, app: 'minimum-fitness' } });
      customer = c.id;
      const { error: saveError } = await db.from('memberships').upsert({ user_id: user.id, stripe_customer_id: customer, status: m?.status ?? 'canceled', updated_at: new Date().toISOString() });
      if (saveError) throw saveError; // no payment page for a customer we can't match to the member
    }

    const shared = {
      customer,
      client_reference_id: user.id,
      success_url: `${APP_URL}/membership?paid=1`,
      cancel_url: `${APP_URL}/membership`,
      allow_promotion_codes: true,
      billing_address_collection: 'required',
      automatic_tax: { enabled: true },
      customer_update: { address: 'auto', name: 'auto' },
      tax_id_collection: { enabled: true },
    };

    if (buysPass) {
      const metadata = { user_id: user.id, pass: 'beta-12w', app: 'minimum-fitness' };
      const session = await openCheckout({
        ...shared,
        mode: 'payment',
        line_items: [{ price: BETA.passPriceId, quantity: 1 }],
        invoice_creation: { enabled: true },
        expires_at: Math.floor(Date.now() / 1000) + 3600, // the page stays open for an hour, so spots don't hang
        metadata,
        payment_intent_data: { metadata },
        custom_text: {
          submit: { message: `One payment for 12 weeks (1 February to 25 April 2027). Nothing renews. By paying you agree to the terms (${APP_URL}/terms); you can withdraw within 14 days.` },
        },
      });
      return json({ url: session.url });
    }

    // Founding members and testers keep the founding price.
    const founding = (spotsLeft ?? 0) > 0 || !!m?.founding_number || !!m?.beta_tester;
    const plan: PlanKey = founding ? (period === '6m' ? 'founding-6m' : 'founding-4w') : period === '6m' ? 'regular-6m' : 'regular-4w';
    // Keep what is left of the free days or the paid blocks: Stripe needs a trial end at least 48 h ahead.
    const trialEnd = Math.floor(Math.max(
      m?.status === 'trial' && m.trial_ends_at ? Date.parse(m.trial_ends_at) : 0,
      m?.pass_ends_at ? Date.parse(m.pass_ends_at) : 0,
    ) / 1000);
    const keepTrial = trialEnd > Date.now() / 1000 + 49 * 3600;

    const session = await openCheckout({
      ...shared,
      mode: 'subscription',
      line_items: [{ price: PLANS[plan].priceId, quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id, plan }, ...(keepTrial ? { trial_end: trialEnd } : {}) },
      custom_text: {
        submit: { message: `By subscribing you agree to the terms (${APP_URL}/terms). You can cancel any time in the app; you keep access until the end of the paid period.` },
      },
    });
    return json({ url: session.url });
  } catch (e) {
    console.error(e);
    return json({ error: 'Could not start the payment. Try again in a minute.' }, 500);
  }
});
