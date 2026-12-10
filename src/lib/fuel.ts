// Fuel helpers (project brief, section 3): recipe scaling, diary totals and the weekly adjustment rules.
import { energyTarget, proteinTarget, FIBRE_MIN_G, type FuelGoal, type Sex } from './nutrition';

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface Ingredient {
  amount: number | null;
  unit: string;
  name: string;
}

const UNITS = ['g', 'kg', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'cups', 'piece', 'pieces', 'clove', 'cloves', 'slice', 'slices', 'can', 'cans', 'pinch', 'handful'];

const parseAmount = (s: string): number | null => {
  const t = s.replace(',', '.');
  const frac = t.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const mixed = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const n = Number(t);
  return Number.isFinite(n) && t !== '' ? n : null;
};

/** "200 g chicken thigh", "200g chicken", "1/2 tsp salt", "2 eggs", "salt" → Ingredient. */
export const parseIngredient = (line: string): Ingredient | null => {
  const s = line.trim().replace(/^[-•*]\s*/, '');
  if (!s) return null;
  const m = s.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)?\s*(.*)$/);
  if (!m) return { amount: null, unit: '', name: s };
  const amount = parseAmount(m[1]);
  const word = (m[2] ?? '').toLowerCase();
  if (word && UNITS.includes(word)) return { amount, unit: word, name: m[3].trim() || word };
  return { amount, unit: '', name: `${m[2] ?? ''} ${m[3]}`.trim() };
};

export const parseIngredients = (text: string): Ingredient[] =>
  text.split('\n').map(parseIngredient).filter((i): i is Ingredient => !!i);

export const ingredientLine = (i: Ingredient) =>
  [i.amount != null ? formatAmount(i.amount, i.unit) : '', i.unit, i.name].filter(Boolean).join(' ');

/** Round scaled amounts to something a person can measure. */
export const formatAmount = (n: number, unit = ''): string => {
  if (['g', 'ml'].includes(unit)) return String(n >= 100 ? Math.round(n / 5) * 5 : Math.round(n));
  if (n >= 10) return String(Math.round(n));
  const q = Math.round(n * 4) / 4;
  const whole = Math.floor(q);
  const rest = q - whole;
  const frac = rest === 0.25 ? '¼' : rest === 0.5 ? '½' : rest === 0.75 ? '¾' : '';
  if (!frac) return String(whole || q);
  return whole ? `${whole}${frac}` : frac;
};

/** Portion scaling is plain arithmetic (brief: 2 → 4). */
export const scaleIngredients = (items: Ingredient[], from: number, to: number): Ingredient[] =>
  items.map((i) => ({ ...i, amount: i.amount == null ? null : (i.amount * to) / from }));

// ── Diary ─────────────────────────────────────────────────────────────

export interface LogEstimate {
  status: string;
  kcal_low: number | null; kcal_high: number | null;
  protein_low: number | null; protein_high: number | null;
  fibre_low: number | null; fibre_high: number | null;
}

export interface Range { low: number; high: number }
export interface DayTotals { kcal: Range; protein: Range; fibre: Range; logged: number; estimated: number }

export const dayTotals = (logs: LogEstimate[]): DayTotals => {
  const t: DayTotals = { kcal: { low: 0, high: 0 }, protein: { low: 0, high: 0 }, fibre: { low: 0, high: 0 }, logged: logs.length, estimated: 0 };
  for (const l of logs) {
    if (l.status !== 'estimated') continue;
    t.estimated += 1;
    t.kcal.low += l.kcal_low ?? 0; t.kcal.high += l.kcal_high ?? 0;
    t.protein.low += l.protein_low ?? 0; t.protein.high += l.protein_high ?? 0;
    t.fibre.low += l.fibre_low ?? 0; t.fibre.high += l.fibre_high ?? 0;
  }
  return t;
};

export const mid = (r: Range) => Math.round((r.low + r.high) / 2);

// ── Targets from the Fuel profile ─────────────────────────────────────

export interface FuelProfile {
  sex: Sex;
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  goal: FuelGoal;
  daytime: number;
  steps: number;
  other_sport: number;
}

export const fuelTargets = (p: FuelProfile, trainingDays: number, now = new Date()) => {
  const age = now.getFullYear() - p.birth_year;
  const energy = energyTarget(
    { sex: p.sex, weightKg: Number(p.weight_kg), heightCm: Number(p.height_cm), age },
    { daytime: p.daytime as 0 | 1 | 2, steps: p.steps as 0 | 1 | 2 | 3, otherSport: p.other_sport as 0 | 1 | 2, trainingDays },
    p.goal,
  );
  return { energy, protein: proteinTarget(Number(p.weight_kg), p.goal), fibreMin: FIBRE_MIN_G };
};

// ── Weekly adjustment rules (Arne briefing) ───────────────────────────

/**
 * Weight flat for 2–3 weeks while following well → −150–200 kcal or +2,000 steps (not both).
 * Losing faster than 1% a week → +150–200 kcal. Weights are oldest → newest, one per week.
 * `adherent` = the member followed the plan well (check-in "eating to plan" ≥ 7 or logged ≥ 5 days).
 */
export type Adjustment = { kind: 'cut' | 'add' | 'none'; text: string | null };

export const weeklyAdjustment = (goal: FuelGoal, weeklyWeights: number[], adherent: boolean): Adjustment => {
  const none: Adjustment = { kind: 'none', text: null };
  if (weeklyWeights.length < 2) return none;
  const last = weeklyWeights[weeklyWeights.length - 1];
  const prev = weeklyWeights[weeklyWeights.length - 2];
  const weeklyLossPct = ((prev - last) / prev) * 100;
  if (weeklyLossPct > 1) {
    return { kind: 'add', text: 'You lost more than 1% of your weight this week. Add 150–200 kcal a day, for example an extra snack with protein.' };
  }
  if (goal === 'fat_loss' && adherent && weeklyWeights.length >= 3) {
    const window = weeklyWeights.slice(-3);
    const spread = Math.max(...window) - Math.min(...window);
    if (spread / window[0] <= 0.005) {
      return { kind: 'cut', text: 'Your weight has been flat for a few weeks while you followed the plan well. Take 150–200 kcal a day off, or add 2,000 steps a day. Pick one, not both.' };
    }
  }
  return none;
};

/** Monday of the week that contains `d` (local time), as yyyy-mm-dd. */
export const mondayOf = (d: Date): string => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
