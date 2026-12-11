import { SESSION_NAMES, type SessionCode } from '@/lib/allocation';

export interface WorkoutBlock {
  id: string;
  week_number: number;
  day_type: string;
  workout_name: string;
}

export interface Exercise {
  id: string;
  workout_block_id: string;
  type: string;
  name: string;
  sets: number;
  reps: string;
  coaching_note: string | null;
  youtube_url: string | null;
  order_index: number;
  alternative_name: string | null;
  alternative_youtube_url: string | null;
  alternative_coaching_note: string | null;
  focus: string;
  pattern: string | null;
  is_main_lift: boolean;
}

export const LOWER_PATTERNS = ['squat', 'hinge', 'single_leg', 'carry_trunk'];

/**
 * A session as the member sees it. U1 / U2 / L are built from the A and B exercises
 * (same exercises, regrouped) unless Robbe uploaded a dedicated block for them.
 */
export interface SessionView {
  code: SessionCode;
  title: string;
  blocks: WorkoutBlock[];
  filter?: (ex: Exercise) => boolean;
}

export const sessionView = (code: SessionCode, blocks: WorkoutBlock[]): SessionView | null => {
  const byCode = (c: string) => blocks.find((b) => b.day_type === c);
  const own = byCode(code);
  if (own) return { code, title: own.workout_name, blocks: [own] };
  const a = byCode('A');
  const b = byCode('B');
  if (code === 'U1' && a) return { code, title: SESSION_NAMES.U1, blocks: [a], filter: (e) => !LOWER_PATTERNS.includes(e.pattern ?? '') };
  if (code === 'U2' && b) return { code, title: SESSION_NAMES.U2, blocks: [b], filter: (e) => !LOWER_PATTERNS.includes(e.pattern ?? '') };
  if (code === 'L' && (a || b)) return { code, title: SESSION_NAMES.L, blocks: [a, b].filter(Boolean) as WorkoutBlock[], filter: (e) => LOWER_PATTERNS.includes(e.pattern ?? '') };
  return null;
};
