/** Membership rules shown in the app. The server (has_access) is the source of truth. */

/**
 * Plans (decided 30 Nov). Founding prices for the first 50 paying members, who keep them for as long as they stay.
 * After 50: €75 every 4 weeks or €400 every 6 months for new members.
 * Stripe holds the real amounts; these mirror them for display.
 */
export type Period = '4w' | '6m';
export const FOUNDING_LIMIT = 50;
export const PLAN_PRICES = {
  founding: { '4w': 4900, '6m': 25000 },
  regular: { '4w': 7500, '6m': 40000 },
} as const;
export const PERIOD_LABEL: Record<Period, string> = { '4w': 'every 4 weeks', '6m': 'every 6 months' };
export const PERIOD_MONTHS: Record<Period, number> = { '4w': 1, '6m': 6 };

/** Price per 4 weeks / month equivalent, for comparing plans. */
export const perMonthCents = (cents: number, period: Period) => Math.round(cents / PERIOD_MONTHS[period]);

/** Referrals: the friend gets free days, the inviter half a month of their own plan off the next payment. */
export const REFERRAL_FREE_DAYS = 28;
export const referralCreditCents = (cents: number, period: Period) => Math.round(cents / PERIOD_MONTHS[period] / 2);

export const euros = (cents: number) =>
  `€${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2).replace('.', ',')}`;
export const DEFAULT_FREE_DAYS = 14;

export interface MembershipRow {
  status: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  /** #1–#50 for the first members who chose a plan (set by the database). */
  founding_number?: number | null;
  /** One of the 25 free beta testers. */
  beta_tester?: boolean;
  /** The 3 blocks bought during the beta: access from the payment until this moment. */
  pass_ends_at?: string | null;
}

export type AccessState =
  | { kind: 'admin' }
  | { kind: 'trial'; daysLeft: number; endsAt: Date }
  | { kind: 'paid'; renewsAt: Date | null; cancelling: boolean }
  | { kind: 'past_due' }
  | { kind: 'pass'; daysLeft: number; endsAt: Date }
  | { kind: 'ending'; endsAt: Date }
  | { kind: 'none' };

/** Same rule as public.has_access, for the UI. */
export const accessState = (m: MembershipRow | null | undefined, isAdmin: boolean, now = new Date()): AccessState => {
  if (isAdmin) return { kind: 'admin' };
  if (!m) return { kind: 'none' };
  if (m.status === 'active') {
    return { kind: 'paid', renewsAt: m.current_period_end ? new Date(m.current_period_end) : null, cancelling: m.cancel_at_period_end };
  }
  if (m.status === 'past_due') return { kind: 'past_due' };
  if (m.pass_ends_at && new Date(m.pass_ends_at) > now) {
    const endsAt = new Date(m.pass_ends_at);
    return { kind: 'pass', endsAt, daysLeft: Math.max(1, Math.ceil((endsAt.getTime() - now.getTime()) / 86400000)) };
  }
  if (m.status === 'trial' && m.trial_ends_at && new Date(m.trial_ends_at) > now) {
    const endsAt = new Date(m.trial_ends_at);
    return { kind: 'trial', endsAt, daysLeft: Math.max(1, Math.ceil((endsAt.getTime() - now.getTime()) / 86400000)) };
  }
  if (m.status === 'canceled' && m.current_period_end && new Date(m.current_period_end) > now) {
    return { kind: 'ending', endsAt: new Date(m.current_period_end) };
  }
  return { kind: 'none' };
};

export const hasAccess = (s: AccessState) => s.kind !== 'none';
