/** Progressive overload: what a member adds next on an exercise, in Robbe's order, plus his own remark. */
export type OverloadBy = 'weight' | 'reps' | 'range' | 'time' | 'tempo';

export const OVERLOAD_OPTIONS: { value: OverloadBy; label: string; text: string }[] = [
  { value: 'weight', label: 'Weight', text: 'more weight' },
  { value: 'reps', label: 'Reps', text: 'more reps' },
  { value: 'range', label: 'Range', text: 'more range' },
  { value: 'time', label: 'Time', text: 'longer holds' },
  { value: 'tempo', label: 'Tempo', text: 'a slower tempo' },
];
export const MAX_OVERLOAD = 3;

/** Tap to add (order counts), tap again to remove. */
export const toggleOverload = (current: OverloadBy[], v: OverloadBy): OverloadBy[] =>
  current.includes(v) ? current.filter((x) => x !== v) : current.length < MAX_OVERLOAD ? [...current, v] : current;

/** "More reps, then more weight." followed by the remark; null when Robbe filled in nothing. */
export const overloadText = (lib: { overload_by?: string[] | null; overload_note?: string | null } | null | undefined): string | null => {
  const steps = (lib?.overload_by ?? []).map((v) => OVERLOAD_OPTIONS.find((o) => o.value === v)?.text).filter(Boolean).join(', then ');
  const note = lib?.overload_note?.trim() ?? '';
  const line = steps ? `${steps[0].toUpperCase()}${steps.slice(1)}.` : '';
  return [line, note].filter(Boolean).join(' ') || null;
};
