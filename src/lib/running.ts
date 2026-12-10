// Running plans per 4-week block (decided 10 Dec 2026): the AI writes the plan, this file checks it against
// the HOME TURF checklist and fills every pace and heart rate from the member's 30-minute test.
// No imports on purpose: the edge function `running-plan` deploys this same file as _shared/running.ts.
// Zone fractions mirror src/lib/zones.ts (a test keeps them equal).

export type Weekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
export const DAYS: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export type RunType = 'easy' | 'long' | 'tempo' | 'intervals';
export const HARD_RUNS: RunType[] = ['tempo', 'intervals'];

export interface RunSession {
  day: Weekday;
  type: RunType;
  title: string;
  /** Total time including warm-up and cool-down. */
  minutes: number;
  /** Minutes at zone 3 or above (the main set of a tempo or interval run; 0 for easy and long). */
  hard_minutes: number;
  /** Zone of the main part: easy/long 1–2, tempo 3, intervals 4–5. */
  zone: 1 | 2 | 3 | 4 | 5;
  /** How to run it, e.g. "15 min easy · 5 × 4 min zone 4, 2 min jog · 10 min easy". */
  structure: string;
  /** Filled by code from the test. */
  km?: number;
  pace?: { fast: number; slow: number } | null;
  hr?: { low: number | null; high: number | null } | null;
}

export type WeekKind = 'build' | 'rest' | 'taper' | 'race' | 'recovery';
export interface RunWeek {
  week: number;
  kind: WeekKind;
  focus: string;
  sessions: RunSession[];
  km?: number;
}

export interface RunPlan {
  summary: string;
  weeks: RunWeek[];
}

export interface PlanContext {
  goal: string;
  /** Weekday → session code of the member's week, e.g. { Mon: 'A', Tue: 'RUN', ... }. */
  template: Partial<Record<Weekday, string>>;
  blockWeeks: number;
  deloadWeek: number;
  /** Km per week before this block (intake answer, or the last build week of the previous block). */
  baselineKm: number;
  yearsRunning: number;
  /** Week of this block that holds the race (1-based), or null when the race is later or unknown. */
  raceWeek: number | null;
  raceDay?: Weekday | null;
  thresholdSpeedKmh: number;
  thresholdHr: number | null;
}

// ── Zones (mirror of zones.ts) ─────────────────────────────────────────
export const SPEED_FRACTIONS: Record<number, [number | null, number | null]> = {
  1: [null, 0.7], 2: [0.7, 0.8], 3: [0.85, 0.95], 4: [0.95, 1.05], 5: [1.05, 1.25],
};
export const HR_FRACTIONS: Record<number, [number | null, number | null]> = {
  1: [null, 0.85], 2: [0.85, 0.89], 3: [0.9, 0.94], 4: [0.95, 1.0], 5: [1.01, 1.1],
};

const LEG_DAYS = ['A', 'B', 'L'];
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Pace (sec/km) and HR for a zone. Zone 1 has no fast end on speed, so use 0.65 for the slow end. */
export const zoneTargets = (zone: number, speedKmh: number, hr: number | null) => {
  const [lo, hi] = SPEED_FRACTIONS[zone];
  const pace = { fast: Math.round(3600 / (speedKmh * (hi ?? 0.7))), slow: Math.round(3600 / (speedKmh * (lo ?? 0.62))) };
  const [hlo, hhi] = HR_FRACTIONS[zone];
  return { pace, hr: hr ? { low: hlo == null ? null : Math.round(hr * hlo), high: hhi == null ? null : Math.round(hr * hhi) } : null };
};

/** Km of a session from its minutes: easy time at the zone-2 middle, hard time at the session's zone. */
export const sessionKm = (s: Pick<RunSession, 'minutes' | 'hard_minutes' | 'zone'>, speedKmh: number) => {
  const easySpeed = speedKmh * 0.75;
  const [lo, hi] = SPEED_FRACTIONS[s.zone];
  const hardSpeed = speedKmh * (((lo ?? 0.65) + (hi ?? 0.7)) / 2);
  const easyMin = Math.max(0, s.minutes - s.hard_minutes);
  return round1((easyMin / 60) * easySpeed + (s.hard_minutes / 60) * hardSpeed);
};

/** Code owns the numbers: km per session and week, paces and heart rates from the test. */
export const fillTargets = (plan: RunPlan, ctx: PlanContext): RunPlan => ({
  ...plan,
  weeks: plan.weeks.map((w) => {
    const sessions = w.sessions.map((s) => {
      const t = zoneTargets(s.zone, ctx.thresholdSpeedKmh, ctx.thresholdHr);
      return { ...s, km: sessionKm(s, ctx.thresholdSpeedKmh), pace: t.pace, hr: t.hr };
    });
    return { ...w, sessions, km: round1(sessions.reduce((a, s) => a + (s.km ?? 0), 0)) };
  }),
});

const runDays = (ctx: PlanContext) => DAYS.filter((d) => ctx.template[d] === 'RUN');
const nextDay = (d: Weekday) => DAYS[(DAYS.indexOf(d) + 1) % 7];

/** HOME TURF checklist. Returns the problems in plain English (empty = the plan passes). */
export const checkPlan = (raw: RunPlan, ctx: PlanContext): string[] => {
  const plan = fillTargets(raw, ctx);
  const errors: string[] = [];
  const days = runDays(ctx);
  if (plan.weeks.length !== ctx.blockWeeks) errors.push(`The plan must have exactly ${ctx.blockWeeks} weeks.`);

  let prevKm = startKm(ctx);
  let peak = startKm(ctx);
  plan.weeks.forEach((w, i) => {
    const n = i + 1;
    const label = `Week ${n}`;
    const used = w.sessions.map((s) => s.day);
    const raceThisWeek = ctx.raceWeek === n;
    if (!raceThisWeek && (used.length !== days.length || days.some((d) => !used.includes(d)))) {
      errors.push(`${label}: use exactly one run on each run day (${days.join(', ')}).`);
    }
    for (const s of w.sessions) {
      if (!days.includes(s.day) && !(raceThisWeek && s.day === ctx.raceDay)) errors.push(`${label}: ${s.day} is not a run day.`);
      if ((s.type === 'easy' || s.type === 'long') && s.zone > 2) errors.push(`${label} ${s.day}: easy and long runs stay in zone 1–2.`);
      if (s.type === 'tempo' && s.zone !== 3 && !raceThisWeek) errors.push(`${label} ${s.day}: tempo runs are zone 3.`);
      if (s.type === 'intervals' && s.zone < 4) errors.push(`${label} ${s.day}: intervals are zone 4–5.`);
      if (s.hard_minutes > s.minutes) errors.push(`${label} ${s.day}: hard minutes exceed the session.`);
      if (HARD_RUNS.includes(s.type) && LEG_DAYS.includes(ctx.template[nextDay(s.day)] ?? '')) {
        errors.push(`${label} ${s.day}: no tempo or intervals the day before a heavy legs session (${ctx.template[nextDay(s.day)]}).`);
      }
    }
    const hard = w.sessions.filter((s) => HARD_RUNS.includes(s.type));
    for (const h of hard) {
      if (hard.some((o) => o !== h && o.day === nextDay(h.day))) errors.push(`${label}: two hard runs on back-to-back days.`);
    }
    const total = w.sessions.reduce((a, s) => a + s.minutes, 0);
    const hardMin = w.sessions.reduce((a, s) => a + s.hard_minutes, 0);
    if (total > 0 && !raceThisWeek && (total - hardMin) / total < 0.75) errors.push(`${label}: at least 75% of running time must be easy (now ${Math.round(((total - hardMin) / total) * 100)}%).`);

    const km = w.km ?? 0;
    const isRest = n === ctx.deloadWeek || w.kind === 'rest';
    const taper = ctx.raceWeek != null && (n === ctx.raceWeek || n === ctx.raceWeek - 1);
    if (n === ctx.deloadWeek && w.kind !== 'rest' && !taper && !(ctx.raceWeek != null && n > ctx.raceWeek)) errors.push(`${label} is the deload week: kind "rest".`);
    if (taper && km > 0.6 * peak + 0.5) errors.push(`${label} is in the 2 weeks before the race: about half the volume (max ${round1(0.6 * peak)} km, now ${km}).`);
    if (ctx.raceWeek != null && n > ctx.raceWeek && hard.length) errors.push(`${label}: after the race only easy running.`);
    if (isRest && !taper && km > 0.75 * peak + 0.5) errors.push(`${label}: a rest week runs at most 75% of the biggest week (max ${round1(0.75 * peak)} km, now ${km}).`);
    if (!isRest && !taper && !(ctx.raceWeek != null && n > ctx.raceWeek)) {
      if (km > prevKm * 1.1 + 1) errors.push(`${label}: volume can rise at most 10% a week (max ${round1(prevKm * 1.1 + 1)} km, now ${km}).`);
      // Less experienced runners: 2:1 instead of 3:1, so the third week holds.
      if (ctx.yearsRunning < 2 && n === 3 && km > prevKm + 0.5) errors.push(`${label}: newer runners hold week 3 at week 2's volume (2:1).`);
    }
    prevKm = km || prevKm;
    peak = Math.max(peak, km);
  });
  return errors;
};

/** Starting volume for the checks: the member's own km, but at least 5 km per run day. */
export const startKm = (ctx: PlanContext) => Math.max(ctx.baselineKm, runDays(ctx).length * 5);

/** Rules-only plan: used when the AI is off or fails three times. Passes checkPlan (see the tests). */
export const basicPlan = (ctx: PlanContext): RunPlan => {
  const days = runDays(ctx);
  const speed = ctx.thresholdSpeedKmh;
  const easySpeed = speed * 0.75;
  const minutesFor = (km: number) => Math.max(15, Math.floor((km / easySpeed) * 60));
  // Long run on the last run day of the week (usually the weekend); the quality run on a day that is not
  // the day before legs and not next to the long run.
  const longDay = days.length > 1 ? days[days.length - 1] : null;
  const qualityDay = days.find((d) => d !== longDay && !LEG_DAYS.includes(ctx.template[nextDay(d)] ?? '') && (!longDay || (nextDay(d) !== longDay && nextDay(longDay) !== d))) ?? null;

  const weeks: RunWeek[] = [];
  let km = startKm(ctx);
  const peak = () => Math.max(startKm(ctx), ...weeks.map((w) => fillTargets({ summary: '', weeks: [w] }, ctx).weeks[0].km ?? 0));
  for (let n = 1; n <= ctx.blockWeeks; n++) {
    const afterRace = ctx.raceWeek != null && n > ctx.raceWeek;
    const raceWeek = ctx.raceWeek === n;
    const taper = ctx.raceWeek != null && (raceWeek || n === ctx.raceWeek - 1);
    const rest = n === ctx.deloadWeek && !taper && !afterRace;
    let target: number;
    if (taper || afterRace) target = peak() * 0.5;
    else if (rest) target = peak() * 0.65;
    else if (n === 1) target = km;
    else if (ctx.yearsRunning < 2 && n === 3) target = km;
    else target = km * 1.08;
    if (!rest && !taper && !afterRace) km = target;

    const qualityType: RunType | null = rest || afterRace || raceWeek || !qualityDay ? null : taper ? 'tempo' : n % 2 === 1 ? 'intervals' : 'tempo';
    let quality: RunSession | null = null;
    if (qualityType === 'intervals') quality = { day: qualityDay!, type: 'intervals', title: 'Intervals', minutes: 45, hard_minutes: 16, zone: 4, structure: '15 min easy · 4 × 4 min zone 4, 2 min easy jog · 10 min easy' };
    if (qualityType === 'tempo') quality = taper
      ? { day: qualityDay!, type: 'tempo', title: 'Short tempo', minutes: 30, hard_minutes: 10, zone: 3, structure: '12 min easy · 10 min zone 3 · 8 min easy' }
      : { day: qualityDay!, type: 'tempo', title: 'Tempo', minutes: 45, hard_minutes: 20, zone: 3, structure: '15 min easy · 20 min zone 3 · 10 min easy' };
    let rest_ = target - (quality ? sessionKm(quality, speed) : 0);
    if (quality && rest_ < (days.length - 1) * 3) { quality = null; rest_ = target; }
    const build = (q: RunSession | null, remaining: number): RunSession[] => {
      const easy = days.filter((d) => d !== q?.day);
      // The long run is always the longest: 60% of the easy volume with one other easy day, 40% with more.
      const lKm = longDay && easy.length > 1 ? remaining * (easy.length === 2 ? 0.6 : 0.4) : 0;
      const each = (remaining - lKm) / Math.max(1, easy.length - (lKm ? 1 : 0));
      return days.map((d) => {
        if (q && d === q.day) return q;
        if (lKm && d === longDay) {
          return { day: d, type: 'long', title: 'Long run', minutes: minutesFor(lKm), hard_minutes: 0, zone: 2, structure: 'All in zone 2, at a pace you could talk at.' };
        }
        return { day: d, type: 'easy', title: 'Easy run', minutes: minutesFor(each), hard_minutes: 0, zone: 2, structure: 'Zone 2 the whole way. Add 4 × 20 s relaxed strides at the end if you feel good.' };
      });
    };
    let sessions = build(quality, rest_);
    // Polarised (HOME TURF): at least 75% easy. Too little volume for that → this week stays all easy.
    const totalMin = sessions.reduce((a, x) => a + x.minutes, 0);
    if (quality && (days.length < 2 || quality.hard_minutes * 4 > totalMin)) { quality = null; sessions = build(null, target); }
    weeks.push({
      week: n,
      kind: afterRace ? 'recovery' : taper ? 'taper' : rest ? 'rest' : 'build',
      focus: afterRace ? 'Recover: easy running only.' : raceWeek ? 'Race week: stay fresh.' : taper ? 'Taper: half the volume, keep some speed.' : rest ? 'Absorb: less volume, no hard running.' : quality ? `Build: one ${quality.type} session, the rest easy.` : 'Easy running only.',
      sessions,
    });
  }
  return { summary: 'Built from the rules: mostly easy running, one quality session a week, a rest week to absorb.', weeks };
};

/** basicPlan, then trim easy minutes where rounding still breaks a check. */
export const fitBasicPlan = (ctx: PlanContext): RunPlan => {
  let plan = basicPlan(ctx);
  for (let tries = 0; tries < 20; tries++) {
    const errors = checkPlan(plan, ctx);
    if (!errors.length) break;
    const bad = new Set(errors.map((e) => Number(e.match(/^Week (\d+)/)?.[1])).filter(Boolean));
    plan = {
      ...plan,
      weeks: plan.weeks.map((w) => (bad.has(w.week)
        ? { ...w, sessions: w.sessions.map((s) => (s.type === 'easy' || s.type === 'long' ? { ...s, minutes: Math.max(15, s.minutes - 3) } : s)) }
        : w)),
    };
  }
  return plan;
};
