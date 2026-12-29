import { describe, expect, it } from 'vitest';
import { accessState, euros, hasAccess, perMonthCents, referralCreditCents } from './membership';

const base = { trial_ends_at: null, current_period_end: null, cancel_at_period_end: false, stripe_customer_id: null, stripe_subscription_id: null };
const now = new Date('2026-12-01T12:00:00Z');

describe('membership access', () => {
  it('lets the admin in without a membership', () => {
    expect(hasAccess(accessState(null, true, now))).toBe(true);
  });
  it('counts trial days left, rounded up', () => {
    const s = accessState({ ...base, status: 'trial', trial_ends_at: '2026-12-03T10:00:00Z' }, false, now);
    expect(s).toMatchObject({ kind: 'trial', daysLeft: 2 });
  });
  it('closes the door when the trial is over', () => {
    expect(hasAccess(accessState({ ...base, status: 'trial', trial_ends_at: '2026-11-30T10:00:00Z' }, false, now))).toBe(false);
  });
  it('keeps a cancelled member in until the paid period ends', () => {
    expect(accessState({ ...base, status: 'canceled', current_period_end: '2026-12-20T00:00:00Z' }, false, now).kind).toBe('ending');
    expect(hasAccess(accessState({ ...base, status: 'canceled', current_period_end: '2026-11-20T00:00:00Z' }, false, now))).toBe(false);
  });
  it('keeps access while a payment is being retried', () => {
    expect(hasAccess(accessState({ ...base, status: 'past_due' }, false, now))).toBe(true);
  });
  it('lets someone with the 3 blocks in until the last day, whatever the free days say', () => {
    const pass = { ...base, status: 'canceled', pass_ends_at: '2027-04-25T22:00:00Z' };
    expect(accessState(pass, false, new Date('2027-01-05T08:00:00Z')).kind).toBe('pass');
    expect(accessState({ ...pass, status: 'trial', trial_ends_at: '2027-01-31T23:00:00Z' }, false, now).kind).toBe('pass');
    expect(accessState(pass, false, new Date('2027-04-25T21:59:00Z'))).toMatchObject({ kind: 'pass', daysLeft: 1 });
    expect(hasAccess(accessState(pass, false, new Date('2027-04-25T22:01:00Z')))).toBe(false);
  });
  it('keeps a founding member out until the payment', () => {
    expect(hasAccess(accessState({ ...base, status: 'canceled', pass_ends_at: null }, false, now))).toBe(false);
  });
  it('no membership means no access', () => {
    expect(hasAccess(accessState(null, false, now))).toBe(false);
  });
});

describe('founding price and referrals', () => {
  it('gives the inviter half a month of their own plan', () => {
    expect(referralCreditCents(25000, '6m')).toBe(2083);
    expect(referralCreditCents(4900, '4w')).toBe(2450);
    expect(referralCreditCents(7500, '4w')).toBe(3750);
    expect(referralCreditCents(40000, '6m')).toBe(3333);
  });
  it('compares plans per month', () => {
    expect(perMonthCents(25000, '6m')).toBe(4167);
    expect(perMonthCents(4900, '4w')).toBe(4900);
  });
  it('formats euros the Belgian way', () => {
    expect(euros(2083)).toBe('€20,83');
    expect(euros(25000)).toBe('€250');
  });
});
