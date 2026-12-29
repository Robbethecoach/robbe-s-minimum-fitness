import { describe, expect, it } from 'vitest';
import { type LaunchStats, daysUntil, funnel } from './launch';

const stats = (o: Partial<LaunchStats>): LaunchStats => ({
  waitlist_confirmed: 0, waitlist_pending: 0, waitlist_last_24h: 0, members: 0, in_free_days: 0, free_days_ended: 0,
  plan_chosen: 0, paying: 0, canceled: 0, founding_taken: 0, founding_left: 50, beta_testers: 0, beta_left: 25, passes: 0, onboarded: 0, trained_twice_week1: 0,
  with_access: 0, weekly_active: 0, by_day: [], founders: [], ...o,
});

describe('daysUntil', () => {
  it('counts calendar days to the launch', () => {
    expect(daysUntil('2027-01-04', new Date(2026, 11, 3, 13))).toBe(32);
    expect(daysUntil('2027-01-04', new Date(2027, 0, 4, 8))).toBe(0);
    expect(daysUntil('2027-01-04', new Date(2027, 0, 6))).toBe(-2);
  });
});

describe('funnel', () => {
  it('gives each step as a share of the one before', () => {
    const f = funnel(stats({ waitlist_confirmed: 300, members: 150, onboarded: 135, trained_twice_week1: 100, plan_chosen: 50 }));
    expect(f.map((s) => s.share)).toEqual([null, 50, 90, 74, 50]);
  });

  it('shows no share when the step before is empty', () => {
    expect(funnel(stats({ members: 3 })).at(1)?.share).toBeNull();
  });
});
