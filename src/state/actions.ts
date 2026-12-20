import type { Draft } from 'immer';
import { mondayOf } from '../lib/dates';
import { countInWeek, dayStreak, weekStreak } from '../lib/habits';
import type { AppData, Habit, ISODate, Outcome } from '../lib/types';

/** Ticks or unticks a habit on a day. Returns true when the day is now done. */
export function toggleHabitDay(d: Draft<AppData>, habitId: string, day: ISODate): boolean {
  const h = d.habits.find((x) => x.id === habitId);
  if (!h) return false;
  if (h.days[day]) {
    delete h.days[day];
    return false;
  }
  h.days[day] = 1;
  if (day < h.startedOn) h.startedOn = day;
  return true;
}

/** A short, encouraging line after a habit is logged. */
export function habitMessage(h: Habit, day: ISODate, today: ISODate) {
  if (h.target < 7) {
    const n = countInWeek(h, mondayOf(day));
    if (n === h.target) {
      const s = weekStreak(h, today);
      return `Target hit: ${n} of ${h.target} ${h.name} this week${s > 1 ? ` · ${s}-week streak` : ''}`;
    }
    if (n < h.target) return `${h.name} logged · ${n} of ${h.target} this week, ${h.target - n} to go`;
    return `Bonus ${h.name} · ${n} this week`;
  }
  const s = dayStreak(h, today);
  if (s > 1 && s % 7 === 0) return `${s} days in a row of ${h.name}!`;
  return s > 1 ? `${h.name} done · ${s}-day streak` : `${h.name} done · day one`;
}

export function weekEntry(d: Draft<AppData>, mon: ISODate) {
  return (d.weeks[mon] ??= { focus: '', notes: '' });
}

/** Removes week entries that are empty so the data stays small. */
export function tidyWeek(d: Draft<AppData>, mon: ISODate) {
  const w = d.weeks[mon];
  if (w && !w.focus && !w.notes) delete d.weeks[mon];
}

/**
 * Marks a plan as done, missed or back to planned. For a yearly plan, only the occurrence that
 * starts on `on` changes, so every year's birthday is tracked on its own.
 */
export function setPlanOutcome(d: Draft<AppData>, id: string, on: ISODate | undefined, outcome: Outcome) {
  const p = d.plans.find((x) => x.id === id);
  if (!p) return;
  if (p.repeat !== 'yearly') {
    p.outcome = outcome;
    return;
  }
  const y = (on ?? p.start).slice(0, 4);
  if (y === p.start.slice(0, 4)) p.outcome = outcome;
  const next = { ...(p.outcomes ?? {}) };
  if (outcome) next[y] = outcome;
  else delete next[y];
  p.outcomes = next;
}
