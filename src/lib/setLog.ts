/** Turning what a member typed into rows for exercise_sets, and catching values the database would refuse. */
export interface SetValues {
  weight: string;
  reps: string;
  rir: string;
  /** Ticked off without numbers (mobility). */
  done?: boolean;
}
export const toNumber = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

const between = (n: number | null, max: number) => n === null || (n >= 0 && n <= max);

/** A message for the member, or null when every set can be saved. */
export const setProblem = (s: SetValues): string | null => {
  const [w, r, rir] = [toNumber(s.weight), toNumber(s.reps), toNumber(s.rir)];
  if ([w, r, rir].some((n) => n !== null && !(n >= 0))) return 'Enter numbers only, e.g. 62.5 kg, 8 reps, RIR 2.';
  if (!between(w, 1000)) return 'Weight can be 1000 kg at most.';
  if (!between(r, 1000) || (r !== null && !Number.isInteger(r))) return 'Reps or seconds: a whole number, 1000 at most.';
  if (!between(rir, 10)) return 'RIR goes from 0 to 10.';
  return null;
};

/**
 * Rows for complete_session(): filled sets, and ticked sets without numbers. Empty sets are left out.
 * `libraryIds` says which card was really done per exercise (the machine version keeps its own weights).
 */
export const setRows = (inputs: Record<string, SetValues[]>, libraryIds: Record<string, string> = {}) =>
  Object.entries(inputs).flatMap(([exercise_id, sets]) =>
    sets
      .map((s, n) => ({ row: { exercise_id, set_number: n + 1, weight_kg: toNumber(s.weight), reps: toNumber(s.reps), rir: toNumber(s.rir) }, done: !!s.done }))
      .filter(({ row, done }) => done || row.weight_kg !== null || row.reps !== null || row.rir !== null)
      .map(({ row }) => (libraryIds[exercise_id] ? { ...row, library_id: libraryIds[exercise_id] } : row)),
  );
