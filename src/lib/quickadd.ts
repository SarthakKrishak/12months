import { addDays, isValidIso, weekday, yearOf } from './dates';
import type { Category, ISODate, Plan } from './types';

export type QuickPlan = Pick<Plan, 'title' | 'start' | 'end' | 'repeat' | 'categoryId'>;

const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?\\.?';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const YEAR = '(?:,?\\s+((?:19|20)\\d\\d))?';
const SEP = '\\s*(?:-|–|—|\\bto\\b|\\buntil\\b|\\btill\\b)\\s*';
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split(' ');

const re = (s: string) => new RegExp(`(?:^|\\s)(?:on\\s+|from\\s+)?${s}(?=$|[\\s,.!])`, 'i');

interface Found {
  match: RegExpExecArray;
  start: ISODate;
  end: ISODate;
}

/** Month/day pairs without a year mean the next time they come round; a range may cross New Year. */
function resolve(a: [string, string], b: [string, string], year: string | undefined, today: ISODate): [ISODate, ISODate] | null {
  const md = ([m, d]: [string, string]) => `${String(MONTHS.indexOf(m.toLowerCase()) + 1).padStart(2, '0')}-${d.padStart(2, '0')}`;
  const [from, to] = [md(a), md(b)];
  const wraps = to < from;
  let endYear = year ? +year : yearOf(today) + (wraps ? 1 : 0);
  if (!year && wraps && `${endYear - 1}-${to}` >= today) endYear--; // already inside a range that began last year
  const make = () => [`${wraps ? endYear - 1 : endYear}-${from}`, `${endYear}-${to}`] as [ISODate, ISODate];
  if (!year && make()[1] < today) endYear++;
  const r = make();
  return r.every(isValidIso) ? r : null;
}

function findDate(text: string, today: ISODate): Found | null {
  const tries: [string, (m: RegExpExecArray) => [ISODate, ISODate] | null][] = [
    [`(\\d{4}-\\d\\d-\\d\\d)(?:${SEP}(\\d{4}-\\d\\d-\\d\\d))?`, (m) => {
      const b = m[2] ?? m[1];
      return isValidIso(m[1]) && isValidIso(b) && b >= m[1] ? [m[1], b] : null;
    }],
    [`${MONTH}\\s+${DAY}${SEP}${MONTH}\\s+${DAY}${YEAR}`, (m) => resolve([m[1], m[2]], [m[3], m[4]], m[5], today)],
    [`${DAY}\\s+${MONTH}${SEP}${DAY}\\s+${MONTH}${YEAR}`, (m) => resolve([m[2], m[1]], [m[4], m[3]], m[5], today)],
    [`${MONTH}\\s+${DAY}${SEP}${DAY}${YEAR}`, (m) => (+m[3] >= +m[2] ? resolve([m[1], m[2]], [m[1], m[3]], m[4], today) : null)],
    [`${DAY}${SEP}${DAY}\\s+${MONTH}${YEAR}`, (m) => (+m[2] >= +m[1] ? resolve([m[3], m[1]], [m[3], m[2]], m[4], today) : null)],
    [`${MONTH}\\s+${DAY}${YEAR}`, (m) => resolve([m[1], m[2]], [m[1], m[2]], m[3], today)],
    [`${DAY}\\s+${MONTH}${YEAR}`, (m) => resolve([m[2], m[1]], [m[2], m[1]], m[3], today)],
    ['(today|tomorrow)', (m) => {
      const d = m[1].toLowerCase() === 'today' ? today : addDays(today, 1);
      return [d, d];
    }],
    [`(next\\s+|this\\s+)?(${DAYS.join('|')})`, (m) => weekdayRange(m[2], m[1], today)],
  ];
  for (const [src, fn] of tries) {
    const match = re(src).exec(text);
    const r = match && fn(match);
    if (match && r) return { match, start: r[0], end: r[1] };
  }
  // Short names ("fri") are everyday words too, so they only count at the end or after next/this/on.
  const short = /(?:^|\s)(?:on\s+)?(next\s+|this\s+)?(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\s*$/i.exec(text);
  if (short) {
    const [start, end] = weekdayRange(short[2], short[1], today);
    return { match: short, start, end };
  }
  return null;
}

/** "Friday" is the coming one (today counts); "next Friday" is the one in next week. */
function weekdayRange(name: string, prefix: string | undefined, today: ISODate): [ISODate, ISODate] {
  const i = DAYS.findIndex((d) => d.startsWith(name.toLowerCase().slice(0, 3)));
  const now = weekday(today);
  const d = /next/i.test(prefix ?? '') ? addDays(today, 7 - now + i) : addDays(today, (i - now + 7) % 7);
  return [d, d];
}

/**
 * Reads a plan out of one line: "Goa trip 12-16 Jan #travel", "Dentist next Friday",
 * "Mom's birthday 15 Apr", "Course from 3 Feb for 2 weeks". Returns null without both a title and a date.
 */
export function parseQuickPlan(input: string, today: ISODate, categories: Category[]): QuickPlan | null {
  let text = ` ${input.trim()} `;
  let categoryId: string | null = null;
  text = text.replace(/\s#([\p{L}\d_-]+)/gu, (whole, tag: string) => {
    const t = tag.toLowerCase();
    const cat = categories.find((c) => c.name.toLowerCase() === t) ?? categories.find((c) => c.name.toLowerCase().replace(/\s+/g, '-').startsWith(t));
    if (!cat) return whole;
    categoryId = cat.id;
    return ' ';
  });
  let yearly = false;
  text = text.replace(/\s(?:every year|yearly|annually)(?=\s)/i, () => ((yearly = true), ' '));
  let length = 0;
  text = text.replace(/\sfor\s+(\d{1,3})\s+(day|week)s?(?=\s)/i, (_w, n: string, unit: string) => ((length = +n * (unit.toLowerCase() === 'week' ? 7 : 1)), ' '));

  const trimmed = text.trimEnd();
  const found = findDate(trimmed, today);
  if (!found) return null;
  const title = (trimmed.slice(0, found.match.index) + ' ' + trimmed.slice(found.match.index + found.match[0].length))
    .replace(/\s+/g, ' ')
    .replace(/^[\s,:-]+|[\s,:-]+$/g, '')
    .slice(0, 200);
  if (!title) return null;
  if (/\b(birthday|anniversary)\b/i.test(title)) yearly = true;
  const end = length > 0 && found.start === found.end ? addDays(found.start, length - 1) : found.end;
  return { title, start: found.start, end, repeat: yearly ? 'yearly' : 'none', categoryId };
}
