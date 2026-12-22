import { describe, expect, it } from 'vitest';
import { overloadText, toggleOverload } from './overload';

describe('progressive overload', () => {
  it('keeps the order Robbe taps, three at most', () => {
    expect(toggleOverload(['reps'], 'weight')).toEqual(['reps', 'weight']);
    expect(toggleOverload(['reps', 'weight'], 'reps')).toEqual(['weight']);
    expect(toggleOverload(['reps', 'weight', 'range'], 'time')).toEqual(['reps', 'weight', 'range']);
  });
  it('writes one line for the member', () => {
    expect(overloadText({ overload_by: ['reps', 'weight'], overload_note: null })).toBe('More reps, then more weight.');
    expect(overloadText({ overload_by: ['range'], overload_note: ' Bring your heel closer. ' })).toBe('More range. Bring your heel closer.');
    expect(overloadText({ overload_by: [], overload_note: 'Hold it longer.' })).toBe('Hold it longer.');
    expect(overloadText({ overload_by: [], overload_note: '' })).toBeNull();
    expect(overloadText(null)).toBeNull();
  });
});
