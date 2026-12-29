import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BETA, betaOn } from './beta';

describe('beta', () => {
  it('ends at midnight in Gent, after 31 January', () => {
    expect(betaOn(new Date('2027-01-31T23:59:00+01:00'))).toBe(true);
    expect(betaOn(new Date('2027-02-01T00:00:00+01:00'))).toBe(false);
  });
  it('gives exactly 12 weeks after the beta, in summer time', () => {
    const common = readFileSync('supabase/functions/_shared/common.ts', 'utf8');
    const ends = common.match(/passEnds: '([^']+)'/)![1];
    expect(common).toContain(`ends: '${BETA.endsAt.toISOString().replace('.000', '')}'`);
    expect(new Date(ends).toISOString()).toBe(new Date('2027-04-26T00:00:00+02:00').toISOString());
    expect(Math.round((Date.parse(ends) - BETA.endsAt.getTime()) / 86400000)).toBe(84);
  });
});
