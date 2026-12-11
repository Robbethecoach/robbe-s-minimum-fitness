import { describe, expect, it } from 'vitest';
import { nextSession, todayNotes } from './today';

const base = { weekInBlock: 2, isDeload: false, hasBlock: true, needsTest: false, weekday: 3, checkinDoneThisWeek: false };

describe('todayNotes', () => {
  it('says nothing on an ordinary mid-week day', () => {
    expect(todayNotes(base)).toEqual([]);
  });

  it('points to the videos in week 1 and to the check-in at the weekend', () => {
    const keys = todayNotes({ ...base, weekInBlock: 1, weekday: 0 }).map((n) => n.key);
    expect(keys).toEqual(['new-block', 'checkin']);
  });

  it('drops the check-in note once it is done, and keeps at most three notes', () => {
    expect(todayNotes({ ...base, weekday: 1, checkinDoneThisWeek: true })).toEqual([]);
    const many = todayNotes({ ...base, weekInBlock: 4, isDeload: true, needsTest: true, weekday: 6 });
    expect(many.map((n) => n.key)).toEqual(['deload', 'test', 'checkin']);
  });
});

describe('nextSession', () => {
  it('finds the next training day after today', () => {
    const week = [
      { day: 'Mon', date: '2027-01-04', session: 'A' as const },
      { day: 'Tue', date: '2027-01-05', session: null },
      { day: 'Wed', date: '2027-01-06', session: 'F' as const },
    ];
    expect(nextSession(week, '2027-01-04')?.day).toBe('Wed');
    expect(nextSession(week, '2027-01-06')).toBeUndefined();
  });
});
