// Server copy of the Fuel target and adjustment rules. Source of truth: src/lib/nutrition.ts and src/lib/fuel.ts
// (tested there). Keep both in step when Robbe changes a number.

export type FuelGoal = 'fat_loss' | 'maintain' | 'build_muscle';

export interface FuelProfileRow {
  sex: 'female' | 'male';
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  goal: FuelGoal;
  daytime: number;
  steps: number;
  other_sport: number;
  diet: string;
  show_numbers: boolean;
}

const GOAL_FACTOR: Record<FuelGoal, number> = { fat_loss: 0.85, maintain: 1, build_muscle: 1.075 };
const KCAL_FLOOR = { female: 1500, male: 1800 };
const round50 = (n: number) => Math.round(n / 50) * 50;

export const targets = (p: FuelProfileRow, trainingDays: number, now = new Date()) => {
  const age = now.getUTCFullYear() - p.birth_year;
  const w = Number(p.weight_kg);
  const bmr = 10 * w + 6.25 * Number(p.height_cm) - 5 * age + (p.sex === 'male' ? 5 : -161);
  const points = p.daytime + p.steps + p.other_sport + (trainingDays >= 6 ? 3 : trainingDays >= 4 ? 2 : 1);
  const factor = points <= 1 ? 1.35 : points <= 3 ? 1.5 : points <= 5 ? 1.6 : points <= 7 ? 1.75 : 1.9;
  const raw = bmr * factor * GOAL_FACTOR[p.goal];
  const kcal = round50(Math.max(raw, bmr, KCAL_FLOOR[p.sex]));
  return {
    kcal,
    protein: Math.round(w * (p.goal === 'fat_loss' ? 2.0 : 1.6)),
    proteinMin: Math.round(w * 1.2),
    fibre: 30,
  };
};

export const weeklyAdjustment = (goal: FuelGoal, weights: number[], adherent: boolean): string | null => {
  if (weights.length < 2) return null;
  const last = weights[weights.length - 1];
  const prev = weights[weights.length - 2];
  if (((prev - last) / prev) * 100 > 1) {
    return 'You lost more than 1% of your weight this week. Add 150–200 kcal a day, for example an extra snack with protein.';
  }
  if (goal === 'fat_loss' && adherent && weights.length >= 3) {
    const win = weights.slice(-3);
    if ((Math.max(...win) - Math.min(...win)) / win[0] <= 0.005) {
      return 'Your weight has been flat for a few weeks while you followed the plan well. Take 150–200 kcal a day off, or add 2,000 steps a day. Pick one, not both.';
    }
  }
  return null;
};

/** Monday (UTC date) of the week before `now`. */
export const lastWeekMonday = (now = new Date()) => {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day - 7);
  return d.toISOString().slice(0, 10);
};
