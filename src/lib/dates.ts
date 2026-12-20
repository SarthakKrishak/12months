import type { ISODate } from './types';

export const DAY = 86_400_000;
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const pad = (n: number) => String(n).padStart(2, '0');

/** All date math runs in UTC on plain calendar days, so time zones and DST never shift a day. */
export const toMs = (iso: ISODate) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const toIso = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: ISODate, n: number) => toIso(toMs(iso) + n * DAY);
export const isoOf = (y: number, m: number, d: number): ISODate => `${y}-${pad(m + 1)}-${pad(d)}`;
export const yearOf = (iso: ISODate) => +iso.slice(0, 4);
export const monthOf = (iso: ISODate) => +iso.slice(5, 7) - 1;
export const dayOf = (iso: ISODate) => +iso.slice(8, 10);

/** Monday = 0 ... Sunday = 6 */
export const weekday = (iso: ISODate) => (new Date(toMs(iso)).getUTCDay() + 6) % 7;
export const mondayOf = (iso: ISODate) => addDays(iso, -weekday(iso));
export const daysBetween = (a: ISODate, b: ISODate) => Math.round((toMs(b) - toMs(a)) / DAY);
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
export const quarterOfMonth = (m: number) => (Math.floor(m / 3) + 1) as 1 | 2 | 3 | 4;
export const isValidIso = (s: unknown): s is ISODate =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toIso(toMs(s)) === s;

/** Today in the user's own time zone (the reference app pinned everyone to one zone). */
export function todayIso(now = new Date()): ISODate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export interface Week {
  /** ISO week number. */
  n: number;
  mon: ISODate;
  sun: ISODate;
  /** The month the week is filed under: the month of its Thursday. */
  month: number;
  days: ISODate[];
}

/** ISO weeks of a year: W1 holds the first Thursday, so it can start in late December. */
export function weeksOfYear(year: number): Week[] {
  const weeks: Week[] = [];
  let mon = mondayOf(isoOf(year, 0, 4));
  let n = 1;
  while (yearOf(addDays(mon, 3)) === year) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
    weeks.push({ n, mon, sun: days[6], month: monthOf(days[3]), days });
    mon = addDays(mon, 7);
    n++;
  }
  return weeks;
}

/** The ISO week a day belongs to (its year can differ from the day's year). */
export function isoWeekOf(iso: ISODate): { year: number; n: number; mon: ISODate } {
  const mon = mondayOf(iso);
  const year = yearOf(addDays(mon, 3));
  const first = mondayOf(isoOf(year, 0, 4));
  return { year, n: daysBetween(first, mon) / 7 + 1, mon };
}

export function fmtDay(iso: ISODate, withWeekday = true) {
  const s = `${MONTHS_SHORT[monthOf(iso)]} ${dayOf(iso)}`;
  return withWeekday ? `${WEEKDAYS[weekday(iso)]}, ${s}` : s;
}

export function fmtRange(a: ISODate, b: ISODate) {
  if (a === b) return fmtDay(a);
  const sameYear = yearOf(a) === yearOf(b);
  if (sameYear && monthOf(a) === monthOf(b)) return `${MONTHS_SHORT[monthOf(a)]} ${dayOf(a)} – ${dayOf(b)}`;
  const tail = sameYear ? '' : `, ${yearOf(b)}`;
  return `${fmtDay(a, false)}${sameYear ? '' : `, ${yearOf(a)}`} – ${fmtDay(b, false)}${tail}`;
}

export function yearProgress(year: number, today: ISODate) {
  const start = isoOf(year, 0, 1);
  const total = daysBetween(start, isoOf(year + 1, 0, 1));
  const day = daysBetween(start, today) + 1;
  if (day < 1) return { pct: 0, label: `${year} has not started`, sub: `${daysBetween(today, start)} days to go` };
  if (day > total) return { pct: 100, label: `${year} is done`, sub: `${total} days` };
  const pct = Math.round((day / total) * 1000) / 10;
  const wk = isoWeekOf(today);
  return { pct, label: `Day ${day} of ${total} · Week ${wk.n}`, sub: `${total - day} days left` };
}
