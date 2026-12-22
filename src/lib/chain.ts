/** The Chain: a few daily links the member picks from Robbe's menu. Missing a link once is fine, twice in a row breaks the chain. */
export type Due = 'daily' | 'rest_day' | 'before_training' | 'weekday';

export interface ChainLink {
  key: string;
  pillar: string;
  title: string;
  done_when: string;
  due: Due;
}
export interface ChainChoice {
  link_key: string;
  /** First day the link counts, yyyy-MM-dd. */
  starts_on: string;
}
export interface ChainLog {
  link_key: string;
  day_date: string;
}

export const MIN_LINKS = 2;
export const MAX_LINKS = 4;
export const DUE_LABEL: Record<Due, string> = {
  daily: 'every day', rest_day: 'on rest days', before_training: 'the evening before training', weekday: 'Monday to Friday',
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
/** Calendar arithmetic on yyyy-MM-dd, free of time zones and clock changes. */
export const shiftDay = (iso: string, days: number) => {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const nameOf = (iso: string) => DAY_NAMES[utc(iso).getUTCDay()];

/** Is this link due on this day, given the member's training days ('Mon', 'Tue', …)? */
export const isDue = (due: Due, iso: string, trainingDays: string[]) => {
  if (due === 'rest_day') return !trainingDays.includes(nameOf(iso));
  if (due === 'before_training') return trainingDays.includes(nameOf(shiftDay(iso, 1)));
  if (due === 'weekday') return !['Sat', 'Sun'].includes(nameOf(iso));
  return true;
};

/**
 * Days in the chain up to today, and the links missed last time (one more miss breaks it).
 * A day counts when at least one due link was done. Today never counts as missed while it is still running.
 */
export const chainState = (links: ChainLink[], choices: ChainChoice[], logs: ChainLog[], trainingDays: string[], today: string) => {
  const chosen = choices.flatMap((c) => {
    const link = links.find((l) => l.key === c.link_key);
    return link ? [{ ...link, starts_on: c.starts_on }] : [];
  });
  if (!chosen.length) return { streak: 0, atRisk: [] as string[] };
  const done = new Set(logs.map((l) => `${l.link_key}|${l.day_date}`));
  const misses = new Map<string, number>();
  const first = chosen.map((c) => c.starts_on).sort()[0];
  const oldest = shiftDay(today, -730);
  let streak = 0;
  for (let day = first < oldest ? oldest : first; day <= today; day = shiftDay(day, 1)) {
    let anyDone = false;
    let broken = false;
    for (const l of chosen) {
      if (day < l.starts_on || !isDue(l.due, day, trainingDays)) continue;
      if (done.has(`${l.key}|${day}`)) {
        anyDone = true;
        misses.set(l.key, 0);
      } else if (day < today) {
        const m = (misses.get(l.key) ?? 0) + 1;
        misses.set(l.key, m);
        if (m >= 2) broken = true;
      }
    }
    if (broken) streak = 0;
    else if (anyDone) streak++;
  }
  const atRisk = chosen.filter((l) => misses.get(l.key) === 1 && isDue(l.due, today, trainingDays) && !done.has(`${l.key}|${today}`)).map((l) => l.key);
  return { streak, atRisk };
};
