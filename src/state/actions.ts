import type { Draft } from 'immer';
import { uid } from '../lib/data';
import { addDays, daysBetween, mondayOf } from '../lib/dates';
import { countInWeek, dayStreak, weekStreak } from '../lib/habits';
import type { QuickPlan } from '../lib/quickadd';
import type { AppData, Habit, ISODate, Outcome, Plan, Task } from '../lib/types';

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
  if (w && !w.focus && !w.notes && !w.tasks?.length) delete d.weeks[mon];
}

export function addTask(d: Draft<AppData>, mon: ISODate, text: string) {
  (weekEntry(d, mon).tasks ??= []).push({ id: uid(), text: text.slice(0, 300), done: false });
}

/** Weeks before `mon` (up to eight back) that still hold unfinished to-dos, oldest first. */
const CARRY_WEEKS = 8;
export function openTasksBefore(weeks: AppData['weeks'], mon: ISODate) {
  const out: { mon: ISODate; task: Task }[] = [];
  for (let i = CARRY_WEEKS; i > 0; i--) {
    const w = addDays(mon, -7 * i);
    for (const task of weeks[w]?.tasks ?? []) if (!task.done) out.push({ mon: w, task });
  }
  return out;
}

/** Moves unfinished to-dos from earlier weeks into the week of `mon`. */
export function carryTasks(d: Draft<AppData>, mon: ISODate) {
  const open = openTasksBefore(d.weeks, mon).map((x) => ({ mon: x.mon, task: { ...x.task } }));
  for (const x of open) {
    const w = d.weeks[x.mon];
    w.tasks = w.tasks?.filter((t) => t.id !== x.task.id);
    if (!w.tasks?.length) delete w.tasks;
    tidyWeek(d, x.mon);
  }
  if (open.length) (weekEntry(d, mon).tasks ??= []).push(...open.map((x) => x.task));
}

export function addPlan(d: Draft<AppData>, q: QuickPlan) {
  d.plans.push({ ...q, id: uid(), notes: '', outcome: null, createdAt: new Date().toISOString() });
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

/** The outcome of the occurrence of a plan that starts on `on`. */
export function outcomeOf(p: Plan, on: ISODate | undefined): Outcome {
  if (p.repeat !== 'yearly') return p.outcome;
  const y = (on ?? p.start).slice(0, 4);
  return p.outcomes?.[y] ?? (y === p.start.slice(0, 4) ? p.outcome : null);
}

/**
 * Ticks or unticks one day of a multi-day plan, for the occurrence that starts on `on`.
 * Ticking the last open day marks the plan done; unticking a day of a done plan puts it back
 * to planned with the other days still ticked. Returns how many days are now ticked, of how many.
 */
export function togglePlanDay(d: Draft<AppData>, id: string, on: ISODate, day: ISODate) {
  const p = d.plans.find((x) => x.id === id);
  if (!p) return null;
  const len = daysBetween(p.start, p.end) + 1;
  const days = Array.from({ length: len }, (_, i) => addDays(on, i));
  if (!days.includes(day)) return null;
  const ticks: Record<ISODate, 1> = { ...(p.ticks ?? {}) };
  const was = outcomeOf(p, on);
  // A plan marked done as a whole counts every day as ticked: write that down before unticking one.
  if (was === 'done') for (const x of days) ticks[x] = 1;
  const on2 = !ticks[day];
  if (on2) ticks[day] = 1;
  else delete ticks[day];
  if (Object.keys(ticks).length) p.ticks = ticks;
  else delete p.ticks;
  const n = days.filter((x) => ticks[x]).length;
  const next: Outcome = n === len ? 'done' : was === 'missed' && n === 0 ? 'missed' : null;
  if (next !== was) setPlanOutcome(d, id, on, next);
  return { ticked: on2, n, len };
}
