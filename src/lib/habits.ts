import { addDays, isoOf, mondayOf, weekday, type Week } from './dates';
import type { Habit, ISODate } from './types';

export const isDone = (h: Habit, day: ISODate) => h.days[day] === 1;

export function countInWeek(h: Habit, mon: ISODate) {
  let n = 0;
  for (let i = 0; i < 7; i++) if (isDone(h, addDays(mon, i))) n++;
  return n;
}

export const weekHit = (h: Habit, mon: ISODate) => countInWeek(h, mon) >= h.target;

/** A habit counts toward a week if it existed for any part of it and was not archived before it. */
export const activeInWeek = (h: Habit, mon: ISODate) =>
  h.startedOn <= addDays(mon, 6) && (!h.archivedOn || h.archivedOn >= mon);

/**
 * Whether a week says anything about a habit. A week it started or was archived in, with too few days
 * left to reach the target, is not held against it (it still counts if the target was hit anyway).
 */
export function countsInWeek(h: Habit, mon: ISODate) {
  if (!activeInWeek(h, mon)) return false;
  const from = h.startedOn > mon ? weekday(h.startedOn) : 0;
  const to = h.archivedOn && h.archivedOn <= addDays(mon, 6) ? weekday(h.archivedOn) : 6;
  return to - from + 1 >= h.target || weekHit(h, mon);
}

export const activeOnDay = (h: Habit, day: ISODate) => h.startedOn <= day && (!h.archivedOn || h.archivedOn >= day);

/** Every habit that was active that week hit its target. Future weeks are never perfect. */
export function isPerfectWeek(habits: Habit[], mon: ISODate, today: ISODate) {
  if (mon > today) return false;
  const active = habits.filter((h) => countsInWeek(h, mon));
  return active.length > 0 && active.every((h) => weekHit(h, mon));
}

/** Consecutive days done, ending today (or yesterday, if today is not logged yet). */
export function dayStreak(h: Habit, today: ISODate) {
  let d = isDone(h, today) ? today : addDays(today, -1);
  let n = 0;
  while (isDone(h, d) && n < 5000) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Consecutive weeks on target, ending this week (or last week, if this one is not on target yet). */
export function weekStreak(h: Habit, today: ISODate) {
  let mon = mondayOf(today);
  if (!weekHit(h, mon)) mon = addDays(mon, -7);
  let n = 0;
  while (weekHit(h, mon) && n < 600) {
    n++;
    mon = addDays(mon, -7);
  }
  return n;
}

export function streakOf(h: Habit, today: ISODate) {
  return h.target === 7 ? { n: dayStreak(h, today), unit: 'day' as const } : { n: weekStreak(h, today), unit: 'week' as const };
}

export const streakLabel = (s: { n: number; unit: string }) => (s.n > 0 ? `${s.n}-${s.unit} streak` : 'No streak yet');

export function bestDayStreak(h: Habit) {
  const days = Object.keys(h.days).sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function countInRange(h: Habit, from: ISODate, to: ISODate) {
  let n = 0;
  for (const d in h.days) if (d >= from && d <= to) n++;
  return n;
}

export const countInYear = (h: Habit, year: number) => countInRange(h, isoOf(year, 0, 1), isoOf(year, 11, 31));

/** Share of the habit's elapsed weeks this year that hit the target. The week in progress only counts once it is hit. */
export function weeksOnTarget(h: Habit, weeks: Week[], today: ISODate) {
  const counted = weeks.filter((w) => w.mon <= today && countsInWeek(h, w.mon) && (w.sun < today || weekHit(h, w.mon)));
  const hit = counted.filter((w) => weekHit(h, w.mon)).length;
  return { hit, total: counted.length };
}

export function perfectStats(habits: Habit[], weeks: Week[], today: ISODate) {
  const flags = weeks.map((w) => isPerfectWeek(habits, w.mon, today));
  let best = 0;
  let run = 0;
  for (const f of flags) {
    run = f ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let current = 0;
  let i = weeks.findIndex((w) => today >= w.mon && today <= w.sun);
  if (i >= 0) {
    if (!flags[i]) i--; // this week may still be in progress
    while (i >= 0 && flags[i]) {
      current++;
      i--;
    }
  }
  const months: number[] = [];
  for (let m = 0; m < 12; m++) {
    const idx = weeks.map((w, k) => (w.month === m ? k : -1)).filter((k) => k >= 0);
    if (idx.length && idx.every((k) => flags[k])) months.push(m);
  }
  return { flags, count: flags.filter(Boolean).length, best, current, months };
}
