import { describe, expect, it } from 'vitest';
import { dayTotals, formatAmount, fuelTargets, mondayOf, parseIngredient, parseIngredients, scaleIngredients, weeklyAdjustment } from './fuel';

describe('parseIngredient', () => {
  it('reads amount, unit and name', () => {
    expect(parseIngredient('200 g chicken thigh')).toEqual({ amount: 200, unit: 'g', name: 'chicken thigh' });
    expect(parseIngredient('200g rice')).toEqual({ amount: 200, unit: 'g', name: 'rice' });
    expect(parseIngredient('1/2 tsp salt')).toEqual({ amount: 0.5, unit: 'tsp', name: 'salt' });
    expect(parseIngredient('1,5 l stock')).toEqual({ amount: 1.5, unit: 'l', name: 'stock' });
  });
  it('keeps countables and "to taste"', () => {
    expect(parseIngredient('2 eggs')).toEqual({ amount: 2, unit: '', name: 'eggs' });
    expect(parseIngredient('- salt and pepper')).toEqual({ amount: null, unit: '', name: 'salt and pepper' });
  });
  it('skips empty lines', () => {
    expect(parseIngredients('200 g oats\n\n2 eggs\n')).toHaveLength(2);
  });
});

describe('scaling', () => {
  it('scales 2 → 4 and rounds sensibly', () => {
    const s = scaleIngredients([{ amount: 150, unit: 'g', name: 'oats' }, { amount: 1, unit: 'tsp', name: 'cinnamon' }, { amount: null, unit: '', name: 'salt' }], 2, 3);
    expect(s[0].amount).toBe(225);
    expect(formatAmount(s[0].amount!, 'g')).toBe('225');
    expect(formatAmount(s[1].amount!, 'tsp')).toBe('1½');
    expect(s[2].amount).toBeNull();
  });
});

describe('dayTotals', () => {
  it('sums estimated logs only', () => {
    const t = dayTotals([
      { status: 'estimated', kcal_low: 400, kcal_high: 500, protein_low: 30, protein_high: 35, fibre_low: 5, fibre_high: 8 },
      { status: 'pending', kcal_low: null, kcal_high: null, protein_low: null, protein_high: null, fibre_low: null, fibre_high: null },
    ]);
    expect(t.kcal).toEqual({ low: 400, high: 500 });
    expect(t.logged).toBe(2);
    expect(t.estimated).toBe(1);
  });
});

describe('weeklyAdjustment', () => {
  it('adds energy when losing faster than 1% a week', () => {
    expect(weeklyAdjustment('fat_loss', [80, 78.9], true).kind).toBe('add');
  });
  it('cuts when flat for 3 weeks with good adherence', () => {
    expect(weeklyAdjustment('fat_loss', [80, 80.2, 80.1], true).kind).toBe('cut');
    expect(weeklyAdjustment('fat_loss', [80, 80.2, 80.1], false).kind).toBe('none');
    expect(weeklyAdjustment('maintain', [80, 80.2, 80.1], true).kind).toBe('none');
  });
  it('needs at least two weights', () => {
    expect(weeklyAdjustment('fat_loss', [80], true).kind).toBe('none');
  });
});

describe('targets and dates', () => {
  it('builds targets from the Fuel profile', () => {
    const t = fuelTargets({ sex: 'male', birth_year: 1990, height_cm: 180, weight_kg: 80, goal: 'maintain', daytime: 0, steps: 1, other_sport: 0 }, 4, new Date('2026-12-10'));
    expect(t.protein.target).toBe(128);
    expect(t.fibreMin).toBe(30);
    expect(t.energy.target).toBeGreaterThan(2000);
  });
  it('finds the Monday', () => {
    expect(mondayOf(new Date(2026, 11, 10))).toBe('2026-12-07');
    expect(mondayOf(new Date(2026, 11, 13))).toBe('2026-12-07');
    expect(mondayOf(new Date(2026, 11, 14))).toBe('2026-12-14');
  });
});
