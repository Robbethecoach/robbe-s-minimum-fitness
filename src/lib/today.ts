import type { SessionCode } from '@/lib/allocation';

/** One line on the Today screen, in plan-notes style: no chat, no exclamation marks. */
export interface PlanNote {
  key: string;
  text: string;
  to: string;
}

export interface NoteInput {
  weekInBlock: number;
  isDeload: boolean;
  hasBlock: boolean;
  /** Intervals or zone 2 planned this week, but no running test logged yet. */
  needsTest: boolean;
  /** Day of the week, 0 = Sunday … 6 = Saturday. */
  weekday: number;
  checkinDoneThisWeek: boolean;
}

/** Plan notes for today, most useful first; at most three. */
export const todayNotes = (n: NoteInput): PlanNote[] => {
  const notes: PlanNote[] = [];
  if (n.hasBlock && n.weekInBlock === 1 && !n.isDeload) {
    notes.push({ key: 'new-block', text: 'New block. Watch the exercise videos before your first session.', to: '/move/overview' });
  }
  if (n.isDeload) {
    notes.push({ key: 'deload', text: 'Deload week: half the sets, same exercises. This is where progress shows.', to: '/move' });
  }
  if (n.needsTest) {
    notes.push({ key: 'test', text: 'Do the 30-minute test this week to unlock intervals.', to: '/move' });
  }
  // Check-in window: Saturday, Sunday and Monday.
  if (!n.checkinDoneThisWeek && [6, 0, 1].includes(n.weekday)) {
    notes.push({ key: 'checkin', text: 'Weekly check-in: one minute, and it shapes next week.', to: '/check-in' });
  }
  return notes.slice(0, 3);
};

export interface Slot {
  day: string;
  date: string;
  session: SessionCode | null;
}

/** The next planned session after today, if any this week. */
export const nextSession = <T extends Slot>(week: T[], today: string): T | undefined =>
  week.find((s) => s.date > today && s.session);

/** Rough session length shown on Today, before the session view has the full estimate. */
export const SESSION_MINUTES: Partial<Record<SessionCode, string>> = {
  A: '50–60 min', B: '50–60 min', U1: '45–55 min', U2: '45–55 min', L: '45–55 min',
  C: '45 min', D: '45 min', E: '45 min', F: '45–60 min', RUN: 'from your running plan',
};
