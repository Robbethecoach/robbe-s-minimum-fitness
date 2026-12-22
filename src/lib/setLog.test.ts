import { describe, expect, it } from 'vitest';
import { setProblem, setRows } from './setLog';

const s = (weight = '', reps = '', rir = '', done = false) => ({ weight, reps, rir, done });

describe('setProblem', () => {
  it('accepts what the database accepts', () => {
    for (const ok of [s(), s('62,5', '8', '2'), s('0', '180', '')]) expect(setProblem(ok)).toBeNull();
  });
  it('catches what it refuses', () => {
    for (const bad of [s('abc'), s('1001'), s('', '8.5'), s('', '1001'), s('', '', '11'), s('-5')]) expect(setProblem(bad)).not.toBeNull();
  });
});

describe('setRows', () => {
  it('keeps filled and ticked sets, with their set number', () => {
    expect(setRows({ a: [s(), s('60', '8', '2')], b: [s('', '', '', true), s()] })).toEqual([
      { exercise_id: 'a', set_number: 2, weight_kg: 60, reps: 8, rir: 2 },
      { exercise_id: 'b', set_number: 1, weight_kg: null, reps: null, rir: null },
    ]);
  });
  it('says which card was done when the machine version was used', () => {
    expect(setRows({ a: [s('120', '10', '2')], b: [s('20', '8', '2')] }, { a: 'machine' })).toEqual([
      { exercise_id: 'a', set_number: 1, weight_kg: 120, reps: 10, rir: 2, library_id: 'machine' },
      { exercise_id: 'b', set_number: 1, weight_kg: 20, reps: 8, rir: 2 },
    ]);
  });
});
