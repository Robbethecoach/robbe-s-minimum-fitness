import { describe, expect, it } from 'vitest';
import { type PlanContext, type RunPlan, HR_FRACTIONS, SPEED_FRACTIONS, checkPlan, fillTargets, fitBasicPlan, zoneTargets } from './running';
import { HR_ZONES, SPEED_ZONES } from './zones';

const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({
  goal: '10k',
  template: { Mon: 'A', Tue: 'RUN', Thu: 'B', Fri: 'RUN', Sun: 'RUN' },
  blockWeeks: 4,
  deloadWeek: 4,
  baselineKm: 20,
  yearsRunning: 5,
  raceWeek: null,
  thresholdSpeedKmh: 12, // 5:00/km threshold
  thresholdHr: 170,
  ...over,
});

describe('zones mirror zones.ts', () => {
  it('uses the same fractions', () => {
    SPEED_ZONES.forEach((z) => expect(SPEED_FRACTIONS[z.zone]).toEqual([z.low, z.high]));
    HR_ZONES.forEach((z) => expect(HR_FRACTIONS[z.zone]).toEqual([z.low, z.high]));
  });
  it('gives zone 2 pace and HR from the test', () => {
    const t = zoneTargets(2, 12, 170);
    expect(t.pace).toEqual({ fast: 375, slow: 429 }); // 6:15–7:09 /km
    expect(t.hr).toEqual({ low: 145, high: 151 });
  });
});

describe('basic plan always passes the checklist', () => {
  const templates: PlanContext['template'][] = [
    { Mon: 'A', Wed: 'RUN', Fri: 'B' },
    { Mon: 'A', Tue: 'RUN', Thu: 'B', Sat: 'RUN' },
    { Mon: 'A', Tue: 'RUN', Thu: 'B', Fri: 'RUN', Sun: 'RUN' },
    { Mon: 'A', Tue: 'RUN', Wed: 'RUN', Thu: 'B', Sat: 'RUN', Sun: 'RUN' },
    { Mon: 'RUN', Tue: 'A', Wed: 'RUN', Thu: 'C', Fri: 'B', Sat: 'RUN' },
  ];
  for (const template of templates) {
    for (const baselineKm of [0, 15, 40, 70]) {
      for (const raceWeek of [null, 1, 2, 4, 5]) {
        for (const yearsRunning of [0, 5]) {
          it(`${Object.keys(template).join('')} ${baselineKm} km race ${raceWeek} years ${yearsRunning}`, () => {
            const c = ctx({ template, baselineKm, raceWeek, yearsRunning, raceDay: raceWeek ? 'Sun' : null });
            const plan = fitBasicPlan(c);
            expect(checkPlan(plan, c)).toEqual([]);
            for (const w of plan.weeks) {
              const long = w.sessions.find((s) => s.type === 'long');
              if (long) expect(w.sessions.filter((s) => s.type === 'easy').every((s) => s.minutes <= long.minutes)).toBe(true);
            }
          });
        }
      }
    }
  }
});

describe('checkPlan catches HOME TURF breaks', () => {
  const week = (n: number, minutes: number, kind: 'build' | 'rest' = 'build'): RunPlan['weeks'][number] => ({
    week: n, kind, focus: '',
    sessions: [
      { day: 'Tue', type: 'easy', title: 'Easy', minutes, hard_minutes: 0, zone: 2, structure: '' },
      { day: 'Fri', type: 'easy', title: 'Easy', minutes, hard_minutes: 0, zone: 2, structure: '' },
      { day: 'Sun', type: 'long', title: 'Long', minutes: minutes * 2, hard_minutes: 0, zone: 2, structure: '' },
    ],
  });
  it('flags a volume jump over 10%', () => {
    const plan: RunPlan = { summary: '', weeks: [week(1, 35), week(2, 50), week(3, 50), week(4, 30, 'rest')] };
    expect(checkPlan(plan, ctx()).some((e) => e.startsWith('Week 2: volume'))).toBe(true);
  });
  it('flags intervals the day before legs and too little easy time', () => {
    const plan: RunPlan = { summary: '', weeks: [1, 2, 3, 4].map((n) => week(n, 35, n === 4 ? 'rest' : 'build')) };
    plan.weeks[0].sessions[0] = { day: 'Tue', type: 'intervals', title: 'Intervals', minutes: 35, hard_minutes: 30, zone: 4, structure: '' };
    const errors = checkPlan(plan, ctx());
    expect(errors.some((e) => e.includes('day before a heavy legs'))).toBe(false); // Tue → Wed is free
    plan.weeks[0].sessions[1] = { day: 'Fri', type: 'tempo', title: 'Tempo', minutes: 40, hard_minutes: 30, zone: 3, structure: '' };
    const c = ctx({ template: { Mon: 'A', Tue: 'RUN', Fri: 'RUN', Sat: 'B', Sun: 'RUN' } });
    const e2 = checkPlan(plan, c);
    expect(e2.some((e) => e.includes('day before a heavy legs'))).toBe(true);
    expect(e2.some((e) => e.includes('75% of running time'))).toBe(true);
  });
  it('fills km and paces in code', () => {
    const filled = fillTargets({ summary: '', weeks: [week(1, 40)] }, ctx());
    expect(filled.weeks[0].km).toBeGreaterThan(0);
    expect(filled.weeks[0].sessions[0].pace).toEqual({ fast: 375, slow: 429 });
  });
});
