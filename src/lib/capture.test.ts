import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { addTask, carryTasks, openTasksBefore } from '../state/actions';
import { DEFAULT_CATEGORIES, emptyData, normalize } from './data';
import { weeksOfYear } from './dates';
import { countsInWeek, isPerfectWeek, weeksOnTarget } from './habits';
import { buildIcs } from './ics';
import { onlyNew, parseIcs } from './icsImport';
import { parseQuickPlan } from './quickadd';
import type { Habit, Plan } from './types';

const TODAY = '2026-12-23'; // a Wednesday
const q = (s: string, today = TODAY) => {
  const r = parseQuickPlan(s, today, DEFAULT_CATEGORIES);
  return r && [r.title, r.start, r.end];
};

describe('quick add', () => {
  it.each([
    ['Goa trip 12-16 Jan', 'Goa trip', '2027-01-12', '2027-01-16'],
    ['Goa trip 12 – 16 January #travel', 'Goa trip', '2027-01-12', '2027-01-16'],
    ['Goa trip Jan 12 to 16', 'Goa trip', '2027-01-12', '2027-01-16'],
    ['Break 28 Dec - 3 Jan', 'Break', '2026-12-28', '2027-01-03'],
    ['Break Dec 28 to Jan 3 2028', 'Break', '2027-12-28', '2028-01-03'],
    ['Launch on March 3rd, 2028', 'Launch', '2028-03-03', '2028-03-03'],
    ['Exam 2027-05-04', 'Exam', '2027-05-04', '2027-05-04'],
    ['Dentist tomorrow', 'Dentist', '2026-12-24', '2026-12-24'],
    ['Dentist Friday', 'Dentist', '2026-12-25', '2026-12-25'],
    ['Dentist next fri', 'Dentist', '2027-01-01', '2027-01-01'],
    ['Lunch Wednesday', 'Lunch', '2026-12-23', '2026-12-23'],
    ['Course from 3 Feb for 2 weeks', 'Course', '2027-02-03', '2027-02-16'],
    ['Party 23 Dec', 'Party', '2026-12-23', '2026-12-23'],
  ])('%s', (text, title, start, end) => expect(q(text)).toEqual([title, start, end]));

  it('reads a range that began last year as the current one', () => {
    expect(q('Break 28 Dec - 3 Jan', '2027-01-02')).toEqual(['Break', '2026-12-28', '2027-01-03']);
  });

  it('needs both a title and a real date', () => {
    for (const s of ['', 'gym', 'tomorrow', 'Trip 31 Feb', 'Read 20 pages', 'Sun screen shopping', 'Maybe 3 marching bands']) expect(q(s)).toBe(null);
  });

  it('picks up categories and yearly repeats', () => {
    expect(parseQuickPlan("Mom's birthday 15 Apr #events", TODAY, DEFAULT_CATEGORIES)).toMatchObject({ title: "Mom's birthday", repeat: 'yearly', categoryId: 'events' });
    expect(parseQuickPlan('Taxes 1 Jul every year', TODAY, DEFAULT_CATEGORIES)).toMatchObject({ title: 'Taxes', repeat: 'yearly', categoryId: null });
    expect(parseQuickPlan('Demo 1 Jul #nope', TODAY, DEFAULT_CATEGORIES)).toMatchObject({ title: 'Demo #nope', categoryId: null });
  });
});

describe('calendar import', () => {
  const ics = (...events: string[][]) => ['BEGIN:VCALENDAR', ...events.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');

  it('brings our own export back unchanged, and adds nothing the second time', () => {
    const base = { categoryId: 'travel', outcome: null, createdAt: '' } as const;
    const plans: Plan[] = [
      { ...base, id: 'a', title: 'Goa, with “friends”; finally', start: '2026-10-22', end: '2026-10-25', notes: 'Line one\nLine two \\ done '.repeat(6).trim(), repeat: 'none' },
      { ...base, id: 'b', title: 'Birthday', start: '2024-02-29', end: '2024-02-29', notes: '', repeat: 'yearly' },
      { ...base, id: 'c', title: 'Run', start: '2026-02-01', end: '2026-02-01', notes: '', repeat: 'none', outcome: 'missed' },
    ];
    const r = parseIcs(buildIcs(plans, DEFAULT_CATEGORIES, { year: null }), DEFAULT_CATEGORIES);
    expect(r.plans.map((p) => ({ ...p, createdAt: '' }))).toEqual(plans);
    expect(onlyNew(plans, r.plans)).toEqual([]);
  });

  it('handles timed events, midnight ends, durations and alarms', () => {
    const r = parseIcs(
      ics(
        ['SUMMARY:Flight', 'DTSTART;TZID="Asia/Kolkata":20260301T220000', 'DTEND;TZID=Asia/Kolkata:20260302T010000', 'BEGIN:VALARM', 'DESCRIPTION:Reminder', 'END:VALARM'],
        ['SUMMARY:Party', 'DTSTART:20260301T200000', 'DTEND:20260302T000000'],
        ['SUMMARY:Camp', 'DTSTART;VALUE=DATE:20260301', 'DURATION:P1W']
      ),
      []
    );
    expect(r.plans.map((p) => [p.title, p.start, p.end, p.notes])).toEqual([
      ['Flight', '2026-03-01', '2026-03-02', ''],
      ['Party', '2026-03-01', '2026-03-01', ''],
      ['Camp', '2026-03-01', '2026-03-07', ''],
    ]);
  });

  it('counts what it leaves out, and rejects other files', () => {
    const r = parseIcs(
      ics(['SUMMARY:Standup', 'DTSTART:20260301T090000', 'RRULE:FREQ=WEEKLY'], ['SUMMARY:Off', 'DTSTART:20260301T090000', 'STATUS:CANCELLED'], ['SUMMARY:No date'], ['SUMMARY:Bday', 'DTSTART;VALUE=DATE:20260301', 'RRULE:FREQ=YEARLY;INTERVAL=1']),
      []
    );
    expect(r).toMatchObject({ repeating: 1, unreadable: 2, plans: [{ title: 'Bday', repeat: 'yearly' }] });
    expect(() => parseIcs('hello', [])).toThrow(/not a calendar/);
  });
});

describe('weekly to-dos', () => {
  it('carries unfinished ones forward and leaves finished ones where they were', () => {
    const d = produce(emptyData(), (x) => {
      addTask(x, '2026-12-07', 'old');
      addTask(x, '2026-12-14', 'done');
      addTask(x, '2026-12-14', 'open');
      x.weeks['2026-12-14'].tasks![0].done = true;
      addTask(x, '2026-12-21', 'new');
    });
    expect(openTasksBefore(d.weeks, '2026-12-21')).toHaveLength(2);
    const after = produce(d, (x) => carryTasks(x, '2026-12-21'));
    expect(after.weeks['2026-12-21'].tasks!.map((t) => t.text)).toEqual(['new', 'old', 'open']);
    expect(after.weeks['2026-12-14'].tasks!.map((t) => t.text)).toEqual(['done']);
    expect(after.weeks['2026-12-07']).toBeUndefined();
    expect(normalize(JSON.parse(JSON.stringify(after)))).toEqual(after);
  });
});

describe('fair counting', () => {
  const habit = (x: Partial<Habit>): Habit => ({ id: 'h', name: 'h', color: 'blue', target: 7, startedOn: '2026-12-16', archivedOn: null, order: 0, days: {}, ...x });
  it('does not blame a habit for a week it could not finish', () => {
    const daily = habit({}); // started on a Wednesday
    expect(countsInWeek(daily, '2026-12-14')).toBe(false);
    expect(countsInWeek(habit({ target: 3 }), '2026-12-14')).toBe(true);
    const other = habit({ id: 'o', target: 1, startedOn: '2026-12-01', days: { '2026-12-15': 1 } });
    expect(isPerfectWeek([daily, other], '2026-12-14', TODAY)).toBe(true);
  });
  it('leaves the week in progress out until it is hit', () => {
    expect(weeksOnTarget(habit({ target: 1, startedOn: '2026-12-14', days: { '2026-12-15': 1 } }), weeksOfYear(2026), TODAY)).toEqual({ hit: 1, total: 1 });
  });
  it('keeps goal order across a reload', () => {
    const at = Date.now();
    const goal = { id: 'g', year: 2026, quarter: 1, text: 'x', order: at };
    expect(normalize({ goals: [goal] }).goals[0].order).toBe(at);
  });
});
