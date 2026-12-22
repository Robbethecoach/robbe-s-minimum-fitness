import { describe, expect, it } from 'vitest';
import { type ChainLink, chainState, isDue, shiftDay } from './chain';

const link = (key: string, due: ChainLink['due'] = 'daily'): ChainLink => ({ key, due, pillar: 'Move', title: key, done_when: '' });
const log = (link_key: string, ...days: string[]) => days.map((day_date) => ({ link_key, day_date }));
const TRAIN = ['Mon', 'Wed', 'Fri'];

describe('isDue', () => {
  // 4 Jan 2027 is a Monday.
  it('follows the training days', () => {
    expect(isDue('rest_day', '2027-01-04', TRAIN)).toBe(false);
    expect(isDue('rest_day', '2027-01-05', TRAIN)).toBe(true);
    expect(isDue('before_training', '2027-01-03', TRAIN)).toBe(true);
    expect(isDue('before_training', '2027-01-04', TRAIN)).toBe(false);
    expect(isDue('weekday', '2027-01-09', TRAIN)).toBe(false);
  });
  it('steps over the clock change', () => expect(shiftDay('2027-03-28', 1)).toBe('2027-03-29'));
});

describe('chainState', () => {
  const start = [{ link_key: 'a', starts_on: '2027-01-04' }];
  it('counts days, and today is not a miss yet', () => {
    expect(chainState([link('a')], start, log('a', '2027-01-04', '2027-01-05'), TRAIN, '2027-01-06')).toEqual({ streak: 2, atRisk: [] });
  });
  it('survives one miss and warns', () => {
    expect(chainState([link('a')], start, log('a', '2027-01-04'), TRAIN, '2027-01-06')).toEqual({ streak: 1, atRisk: ['a'] });
  });
  it('breaks on two misses in a row, then starts again', () => {
    expect(chainState([link('a')], start, log('a', '2027-01-04'), TRAIN, '2027-01-07').streak).toBe(0);
    expect(chainState([link('a')], start, log('a', '2027-01-04', '2027-01-07'), TRAIN, '2027-01-07').streak).toBe(1);
  });
  it('only looks at days a link is due', () => {
    // Rest-day link: Tue and Thu due; Wed is a training day and never a miss.
    expect(chainState([link('a', 'rest_day')], start, log('a', '2027-01-05', '2027-01-07'), TRAIN, '2027-01-08').streak).toBe(2);
  });
  it('is empty without links', () => expect(chainState([], [], [], TRAIN, '2027-01-06')).toEqual({ streak: 0, atRisk: [] }));
});
