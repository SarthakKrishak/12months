/**
 * Calendar export (RFC 5545). Pure functions: no DOM, so they run in tests and workers alike.
 * Every plan becomes an all-day VEVENT; yearly plans repeat with RRULE:FREQ=YEARLY.
 */
import { addDays, isoOf } from './dates';
import type { Category, ISODate, Plan } from './types';

const CRLF = '\r\n';
const enc = new TextEncoder();

/** Escapes TEXT values: backslash, semicolon, comma and newlines. */
export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Folds a content line to at most 75 octets per physical line (continuations start with a space,
 * which counts toward the 75). Never splits a multi-byte UTF-8 character or a surrogate pair.
 */
export function foldLine(line: string): string {
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > limit) {
      parts.push(cur);
      cur = '';
      bytes = 0;
      limit = 74; // the leading space of a continuation line takes one octet
    }
    cur += ch;
    bytes += n;
  }
  parts.push(cur);
  return parts.join(`${CRLF} `);
}

const dateValue = (iso: ISODate) => iso.replace(/-/g, '');

/** UTC timestamp in basic format: 20261220T101500Z */
export function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Plans that belong in an export for one year (or all plans when year is null). */
export function plansForYear(plans: Plan[], year: number | null): Plan[] {
  if (year === null) return plans;
  const from = isoOf(year, 0, 1);
  const to = isoOf(year, 11, 31);
  return plans.filter((p) => (p.repeat === 'yearly' ? p.start <= to : p.start <= to && p.end >= from));
}

export function buildIcs(plans: Plan[], categories: Category[], opts: { year: number | null; now?: Date }): string {
  const stamp = utcStamp(opts.now ?? new Date());
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//12months//Year Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`12months${opts.year !== null ? ` ${opts.year}` : ''}`)}`,
  ];
  for (const p of plansForYear(plans, opts.year)) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${p.id}@12months.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dateValue(p.start)}`);
    lines.push(`DTEND;VALUE=DATE:${dateValue(addDays(p.end, 1))}`);
    lines.push(`SUMMARY:${escapeText(p.title || 'Untitled plan')}`);
    if (p.notes.trim()) lines.push(`DESCRIPTION:${escapeText(p.notes)}`);
    const cat = p.categoryId ? catName.get(p.categoryId) : undefined;
    if (cat) lines.push(`CATEGORIES:${escapeText(cat)}`);
    if (p.repeat === 'yearly') lines.push('RRULE:FREQ=YEARLY');
    if (p.outcome === 'missed') lines.push('STATUS:CANCELLED');
    lines.push('TRANSP:TRANSPARENT');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join(CRLF) + CRLF;
}
