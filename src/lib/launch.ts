/** Launch calendar and targets (beta decided 29 Dec 2026; targets from the roadmap of 3 Dec). */
export const LAUNCH = {
  betaStarts: '2027-01-04',
  betaEnds: '2027-01-31',
  waitlistTarget: 300,
  foundingSpots: 50,
  /** Share of members with access who train twice a week. */
  weeklyActiveTarget: 0.7,
};

export interface LaunchStats {
  waitlist_confirmed: number;
  waitlist_pending: number;
  waitlist_last_24h: number;
  members: number;
  in_free_days: number;
  free_days_ended: number;
  plan_chosen: number;
  paying: number;
  canceled: number;
  founding_taken: number;
  founding_left: number;
  beta_testers: number;
  beta_left: number;
  /** Bought the 3 blocks (testers and founding). */
  passes: number;
  onboarded: number;
  trained_twice_week1: number;
  with_access: number;
  weekly_active: number;
  by_day: { day: string; waitlist: number; members: number; plans: number }[] | null;
  founders: { number: number; email: string; plan: string | null; status: string }[];
}

/** Whole days from today until a date (negative once it has passed). */
export const daysUntil = (isoDate: string, now = new Date()) => {
  const target = Date.UTC(Number(isoDate.slice(0, 4)), Number(isoDate.slice(5, 7)) - 1, Number(isoDate.slice(8, 10)));
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
};

export interface FunnelStep {
  key: string;
  label: string;
  count: number;
  /** Share of the step before, 0–100; null for the first step or when the step before is 0. */
  share: number | null;
}

/** The founding funnel, from waitlist to a chosen plan. */
export const funnel = (s: LaunchStats): FunnelStep[] => {
  const steps = [
    { key: 'waitlist', label: 'Confirmed on the waitlist', count: s.waitlist_confirmed },
    { key: 'started', label: 'Made an account', count: s.members },
    { key: 'onboarded', label: 'Finished setup', count: s.onboarded },
    { key: 'active', label: 'Trained twice in week 1', count: s.trained_twice_week1 },
    { key: 'paid', label: 'Chose a plan', count: s.plan_chosen },
  ];
  return steps.map((st, i) => {
    const prev = i > 0 ? steps[i - 1].count : 0;
    return { ...st, share: i > 0 && prev > 0 ? Math.round((st.count / prev) * 100) : null };
  });
};
