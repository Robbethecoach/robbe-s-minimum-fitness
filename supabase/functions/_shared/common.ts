// Shared helpers for the Generalist Fitness edge functions.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const APP_URL = Deno.env.get('APP_URL') ?? 'https://app.robbethecoach.com';

/**
 * Prices (Stripe product prod_VirjIn4tnGcdKy, VAT incl.). Not secret.
 * Founding prices for the first 50 paying members, who keep them; after that new members pay the regular price.
 * `months` = how many "months" one payment covers (4 weeks counts as one), used for the referral credit.
 */
export const PLANS = {
  'founding-4w': { priceId: 'price_1UhXTN4rmkZWzqt2WZhDWxHU', cents: 4900, months: 1 },
  'founding-6m': { priceId: 'price_1UhPzv4rmkZWzqt2Dp1b1Glc', cents: 25000, months: 6 },
  'regular-4w': { priceId: 'price_1UhXTO4rmkZWzqt2dycDb3bu', cents: 7500, months: 1 },
  'regular-6m': { priceId: 'price_1UhXaB4rmkZWzqt2SFgtHecz', cents: 40000, months: 6 },
} as const;
/**
 * The beta (29 Dec): free 4–31 January for 25 testers; 50 founding spots pay €100 once for 3 blocks (12 weeks from
 * 1 February) and train along right away. Keep in step with src/lib/beta.ts and public.beta_ends_at().
 */
export const BETA = {
  seats: 25,
  ends: '2027-01-31T23:00:00Z',
  passEnds: '2027-04-25T22:00:00Z',
  passPriceId: 'price_1Us3oj4rmkZWzqt2kaHmrNrk',
};
export const betaOn = () => Date.now() < Date.parse(BETA.ends);
export type PlanKey = keyof typeof PLANS;
export const FOUNDING_LIMIT = 50;

export const planForPriceId = (priceId?: string | null): PlanKey | null =>
  (Object.keys(PLANS) as PlanKey[]).find((k) => PLANS[k].priceId === priceId) ?? null;
/** Customer portal settings branded for Generalist Fitness (the account default is HONE's). */
export const PORTAL_CONFIG = Deno.env.get('STRIPE_PORTAL_CONFIG') ?? 'bpc_1UhQ0f4rmkZWzqt2yZfEBdEy';

/**
 * Referrals: the friend gets 28 free days; the inviter gets half a month off their next payment,
 * based on the inviter's own plan (€24.50 on €49/4 weeks, €20.83 on €250/6 months, €37.50 on €75/4 weeks, €33.33 on €400/6 months).
 * Inviters without a plan yet get the founding 4-weekly amount.
 */
export const REFERRAL_FREE_DAYS = 28;
export const referralCreditCents = (plan?: string | null) => {
  const p = PLANS[(plan as PlanKey) ?? 'founding-4w'] ?? PLANS['founding-4w'];
  return Math.round(p.cents / p.months / 2);
};

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Service-role client: bypasses RLS, only ever used server side. */
export const admin = (): SupabaseClient =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

/** The signed-in user behind the request's Authorization header, or null. */
export const userFrom = async (req: Request) => {
  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!token) return null;
  const { data } = await admin().auth.getUser(token);
  return data.user ?? null;
};

/** Flatten nested params into Stripe's form encoding: a[b][0][c]=v. */
const encode = (obj: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) => {
    if (v === undefined || v === null) return [];
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) return v.flatMap((item, i) => (typeof item === 'object' ? encode(item as Record<string, unknown>, `${key}[${i}]`) : [`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(item))}`]));
    if (typeof v === 'object') return encode(v as Record<string, unknown>, key);
    return [`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`];
  });

export const stripe = async (path: string, params?: Record<string, unknown>, method = 'POST', idempotencyKey?: string) => {
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) throw new Error('stripe_not_configured');
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: method === 'GET' ? undefined : encode(params ?? {}).join('&'),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message ?? `stripe_${res.status}`);
  return body;
};

/** Transactional email through Brevo. Returns false when Brevo isn't set up yet. */
export const sendMail = async (to: string, subject: string, html: string) => {
  const key = Deno.env.get('BREVO_API_KEY');
  if (!key) return false;
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'robbethecoach', email: Deno.env.get('MAIL_FROM') ?? 'hello@robbethecoach.com' },
      replyTo: { email: Deno.env.get('MAIL_REPLY_TO') ?? 'robbe@zweet.club' },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });
  if (!res.ok) throw new Error(`brevo_${res.status}: ${await res.text()}`);
  return true;
};

/** Plain, on-brand email layout. */
export const mailLayout = (title: string, body: string, cta?: { label: string; url: string }) => `
<div style="background:#f3eee8;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#1f1d1a">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">
    <p style="font-family:Georgia,serif;font-style:italic;font-size:20px;margin:0 0 24px">robbethecoach</p>
    <h1 style="font-family:Georgia,serif;font-style:italic;font-weight:normal;font-size:28px;margin:0 0 16px">${title}</h1>
    <div style="font-size:15px;line-height:1.6">${body}</div>
    ${cta ? `<p style="margin:28px 0 8px"><a href="${cta.url}" style="background:#1f1d1a;color:#ffffff;text-decoration:none;padding:14px 24px;border-radius:8px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;display:inline-block">${cta.label}</a></p>` : ''}
    <p style="font-size:12px;color:#7a746c;margin-top:32px">Generalist Fitness — robbethecoach · Gent</p>
  </div>
</div>`;
