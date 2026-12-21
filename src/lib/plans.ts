import { addDays, daysBetween } from './dates';
import type { ISODate, Plan } from './types';

export const overlaps = (p: Plan, from: ISODate, to: ISODate) => p.start <= to && p.end >= from;

/** Plans sorted for stacking: earlier start first, then longer first. */
export function sortPlans(plans: Plan[]) {
  return [...plans].sort((a, b) => a.start.localeCompare(b.start) || daysBetween(b.start, b.end) - daysBetween(a.start, a.end) || a.title.localeCompare(b.title));
}

export interface Bar {
  plan: Plan;
  lane: number;
  /** Column within the span, 0-based. */
  from: number;
  to: number;
  /** The plan carries on before / after the span. */
  contL: boolean;
  contR: boolean;
}

/**
 * Lays out plan bars across a run of consecutive days (a week, or a month).
 * Unlike the reference app, nothing is silently dropped: plans that do not fit
 * the visible lanes are returned in `overflow` so the UI can show "+N more".
 */
export function layoutSpan(plans: Plan[], first: ISODate, length: number, maxLanes = 3) {
  const last = addDays(first, length - 1);
  const inSpan = sortPlans(plans.filter((p) => overlaps(p, first, last)));
  const laneEnds: number[] = [];
  const bars: Bar[] = [];
  const overflow: Plan[] = [];
  for (const plan of inSpan) {
    const from = Math.max(0, daysBetween(first, plan.start));
    const to = Math.min(length - 1, daysBetween(first, plan.end));
    let lane = laneEnds.findIndex((end) => end < from);
    if (lane < 0 && laneEnds.length < maxLanes) lane = laneEnds.length;
    if (lane < 0) {
      overflow.push(plan);
      continue;
    }
    laneEnds[lane] = to;
    bars.push({ plan, lane, from, to, contL: plan.start < first, contR: plan.end > last });
  }
  return { bars, overflow, inSpan, lanes: laneEnds.length };
}

export const isMultiDay = (p: Plan) => p.start !== p.end;

/** Days in a plan (or occurrence), start and end included. */
export const planLength = (p: Plan) => daysBetween(p.start, p.end) + 1;

/** Whether one day of a plan is ticked. A plan marked done as a whole counts every day as ticked. */
export const isDayTicked = (p: Plan, day: ISODate) => p.outcome === 'done' || !!p.ticks?.[day];

/** How many days of a plan (or one occurrence of it) are ticked. */
export function tickedDays(p: Plan) {
  const len = planLength(p);
  if (p.outcome === 'done') return len;
  if (!p.ticks) return 0;
  let n = 0;
  for (let i = 0; i < len; i++) if (p.ticks[addDays(p.start, i)]) n++;
  return n;
}

/** Plans that have ended but were never marked done or missed. */
export const needsOutcome = (p: Plan, today: ISODate) => p.repeat !== 'yearly' && p.end < today && !p.outcome;

/**
 * Plans as they appear between two days, with yearly plans repeated into every year they reach.
 * A repeated copy keeps the original id (so clicking it edits the original) and has no outcome.
 */
export function occurrences(plans: Plan[], from: ISODate, to: ISODate): Plan[] {
  const out: Plan[] = [];
  for (const p of plans) {
    if (p.repeat !== 'yearly') {
      if (overlaps(p, from, to)) out.push(p);
      continue;
    }
    const len = daysBetween(p.start, p.end);
    const first = +p.start.slice(0, 4);
    for (let y = Math.max(first, +from.slice(0, 4) - 1); y <= +to.slice(0, 4); y++) {
      let md = p.start.slice(4);
      if (md === '-02-29' && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) md = '-02-28';
      const start = `${y}${md}`;
      const occ = y === first ? p : { ...p, start, end: addDays(start, len), outcome: p.outcomes?.[String(y)] ?? null };
      if (overlaps(occ, from, to)) out.push(occ);
    }
  }
  return out;
}

/** Upcoming and ongoing plans from a day on, nearest first. */
export function upcoming(plans: Plan[], today: ISODate, days: number) {
  return sortPlans(occurrences(plans, today, addDays(today, days)));
}
