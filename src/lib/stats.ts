import { addDays, daysBetween, isoOf, monthOf, weeksOfYear, type Week } from './dates';
import { countsInWeek, weekHit } from './habits';
import { occurrences } from './plans';
import type { AppData, Habit, ISODate } from './types';

export interface MonthOutcomes {
  done: number;
  missed: number;
  /** Ended, but never marked done or missed. */
  unmarked: number;
  /** Still running or yet to come. */
  ahead: number;
}

/**
 * What became of the year's plans, month by month. Each plan is counted once, in the month it
 * starts (a plan carried over from last year counts in January).
 */
export function outcomesByMonth(data: AppData, year: number, today: ISODate): MonthOutcomes[] {
  const from = isoOf(year, 0, 1);
  const out = Array.from({ length: 12 }, () => ({ done: 0, missed: 0, unmarked: 0, ahead: 0 }));
  for (const p of occurrences(data.plans, from, isoOf(year, 11, 31))) {
    const m = p.start < from ? 0 : monthOf(p.start);
    if (p.outcome === 'done') out[m].done++;
    else if (p.outcome === 'missed') out[m].missed++;
    else if (p.end < today) out[m].unmarked++;
    else out[m].ahead++;
  }
  return out;
}

/** Days of the year with a plan, per category (a day counts once per category), largest first. */
export function daysByCategory(data: AppData, year: number) {
  const from = isoOf(year, 0, 1);
  const to = isoOf(year, 11, 31);
  const sets = new Map<string | null, Set<ISODate>>();
  for (const p of occurrences(data.plans, from, to)) {
    const a = p.start < from ? from : p.start;
    const b = p.end > to ? to : p.end;
    const set = sets.get(p.categoryId) ?? new Set<ISODate>();
    for (let i = 0, n = daysBetween(a, b); i <= n; i++) set.add(addDays(a, i));
    sets.set(p.categoryId, set);
  }
  return [...sets.entries()]
    .map(([categoryId, s]) => ({ category: categoryId ? data.categories.find((c) => c.id === categoryId) ?? null : null, days: s.size }))
    .sort((x, y) => y.days - x.days);
}

export interface WeekConsistency {
  week: Week;
  /** Habits that hit their weekly target. */
  hit: number;
  /** Habits active that week. */
  active: number;
  /** The week has not ended yet. */
  inProgress: boolean;
}

/** For each week of the year so far, how many active habits hit their target. Future weeks are left out. */
export function weeklyConsistency(habits: Habit[], year: number, today: ISODate): WeekConsistency[] {
  return weeksOfYear(year)
    .filter((w) => w.mon <= today)
    .map((week) => {
      const active = habits.filter((h) => countsInWeek(h, week.mon));
      return { week, active: active.length, hit: active.filter((h) => weekHit(h, week.mon)).length, inProgress: week.sun >= today };
    });
}

/**
 * Share of habit-weeks on target, month by month (weeks are filed under the month of their Thursday).
 * The week in progress only counts once its target is hit, so a fresh Monday never drags a month down.
 */
export function habitConsistencyByMonth(habits: Habit[], year: number, today: ISODate) {
  const out = Array.from({ length: 12 }, () => ({ hit: 0, total: 0 }));
  for (const w of weeklyConsistency(habits, year, today)) {
    const m = w.week.month;
    out[m].hit += w.hit;
    out[m].total += w.inProgress ? w.hit : w.active;
  }
  return out.map((x) => ({ ...x, pct: x.total ? Math.round((x.hit / x.total) * 100) : null }));
}
