import { describe, expect, it } from 'vitest';
import { buildIcs, escapeText, foldLine, plansForYear } from './ics';
import type { Category, Plan } from './types';

const plan = (id: string, start: string, end: string, extra: Partial<Plan> = {}): Plan => ({
  id,
  title: id,
  start,
  end,
  categoryId: null,
  notes: '',
  outcome: null,
  repeat: 'none',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra,
});
const cats: Category[] = [{ id: 'travel', name: 'Travel', color: 'orange', hidden: false }];
const now = new Date('2026-12-20T10:15:00Z');
const enc = new TextEncoder();
const unfold = (s: string) => s.replace(/\r\n /g, '');
const events = (ics: string) => unfold(ics).split('BEGIN:VEVENT').slice(1);

describe('ics text', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
  });

  it('folds long lines at 75 octets without splitting multi-byte characters', () => {
    const line = `SUMMARY:${'🎉ünïcødé '.repeat(20)}`;
    const folded = foldLine(line);
    const physical = folded.split('\r\n');
    expect(physical.length).toBeGreaterThan(1);
    for (const p of physical) expect(enc.encode(p).length).toBeLessThanOrEqual(75);
    for (const p of physical.slice(1)) expect(p.startsWith(' ')).toBe(true);
    expect(physical.join('')).not.toContain(String.fromCharCode(0xfffd)); // no broken characters
    expect(unfold(folded)).toBe(line);
    expect(foldLine('SHORT:yes')).toBe('SHORT:yes');
  });
});

describe('buildIcs', () => {
  const plans = [
    plan('trip', '2026-03-05', '2026-03-09', { title: 'Goa trip, beach; sun', categoryId: 'travel', notes: 'Pack light\nBook cab' }),
    plan('bday', '2020-04-15', '2020-04-15', { title: 'Mom’s birthday', repeat: 'yearly' }),
    plan('talk', '2026-06-01', '2026-06-01', { outcome: 'missed' }),
    plan('old', '2025-02-01', '2025-02-02'),
    plan('future', '2027-01-01', '2027-01-01'),
    plan('later-yearly', '2028-05-05', '2028-05-05', { repeat: 'yearly' }),
  ];
  const ics = buildIcs(plans, cats, { year: 2026, now });

  it('uses CRLF line endings throughout and wraps everything in a VCALENDAR', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('PRODID:-//12months//Year Planner//EN\r\n');
    expect(ics).toContain('X-WR-CALNAME:12months 2026\r\n');
  });

  it('writes all-day events with an exclusive end date', () => {
    const trip = events(ics).find((e) => e.includes('UID:trip@12months.local'))!;
    expect(trip).toContain('DTSTART;VALUE=DATE:20260305\r\n');
    expect(trip).toContain('DTEND;VALUE=DATE:20260310\r\n');
    expect(trip).toContain('DTSTAMP:20261220T101500Z\r\n');
    expect(trip).toContain('SUMMARY:Goa trip\\, beach\\; sun\r\n');
    expect(trip).toContain('DESCRIPTION:Pack light\\nBook cab\r\n');
    expect(trip).toContain('CATEGORIES:Travel\r\n');
  });

  it('repeats yearly plans and cancels missed ones', () => {
    const bday = events(ics).find((e) => e.includes('UID:bday@12months.local'))!;
    expect(bday).toContain('RRULE:FREQ=YEARLY\r\n');
    expect(bday).toContain('DTSTART;VALUE=DATE:20200415\r\n');
    expect(bday).not.toContain('DESCRIPTION');
    const talk = events(ics).find((e) => e.includes('UID:talk@12months.local'))!;
    expect(talk).toContain('STATUS:CANCELLED\r\n');
  });

  it('filters to the year, keeping yearly plans that started on or before it', () => {
    const ids = plansForYear(plans, 2026).map((p) => p.id);
    expect(ids).toEqual(['trip', 'bday', 'talk']);
    expect(events(ics)).toHaveLength(3);
    expect(events(buildIcs(plans, cats, { year: null, now }))).toHaveLength(6);
    expect(buildIcs(plans, cats, { year: null, now })).toContain('X-WR-CALNAME:12months\r\n');
  });
});
