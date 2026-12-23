import { describe, expect, it } from 'vitest';
import { emptyData, fromBackup, normalize, toBackup } from './data';
import { addDays, fmtRange, isoWeekOf, isValidIso, mondayOf, weekday, weeksOfYear, yearProgress } from './dates';
import { bestDayStreak, dayStreak, isPerfectWeek, perfectStats, weekStreak } from './habits';
import { layoutSpan, needsOutcome } from './plans';
import type { Habit, Plan } from './types';

const habit = (days: string[], target = 7, extra: Partial<Habit> = {}): Habit => ({
  id: 'h',
  name: 'Read',
  color: 'blue',
  target,
  startedOn: '2026-01-01',
  archivedOn: null,
  order: 0,
  days: Object.fromEntries(days.map((d) => [d, 1 as const])),
  ...extra,
});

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

describe('dates', () => {
  it('builds ISO weeks with W1 holding the first Thursday', () => {
    const w26 = weeksOfYear(2026);
    expect(w26[0].mon).toBe('2025-12-29'); // Jan 1 2026 is a Thursday
    expect(w26).toHaveLength(53);
    expect(w26[52].mon).toBe('2026-12-28');
    expect(weeksOfYear(2025)).toHaveLength(52);
    expect(weeksOfYear(2027)[0].mon).toBe('2027-01-04');
    // every week is filed under exactly one month, and every month has 4 or 5 weeks
    for (let m = 0; m < 12; m++) expect([4, 5]).toContain(w26.filter((w) => w.month === m).length);
  });

  it('finds the ISO week of any day, across year edges', () => {
    expect(isoWeekOf('2026-12-20')).toEqual({ year: 2026, n: 51, mon: '2026-12-14' });
    expect(isoWeekOf('2025-12-31')).toMatchObject({ year: 2026, n: 1 });
    expect(isoWeekOf('2027-01-02')).toMatchObject({ year: 2026, n: 53 });
  });

  it('does day math without time-zone drift', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30'); // across a DST change in many zones
    expect(weekday('2026-12-20')).toBe(6);
    expect(mondayOf('2026-12-20')).toBe('2026-12-14');
    expect(isValidIso('2026-02-30')).toBe(false);
    expect(isValidIso('2026-02-28')).toBe(true);
  });

  it('formats ranges and progress', () => {
    expect(fmtRange('2026-03-05', '2026-03-09')).toBe('Mar 5 – 9');
    expect(fmtRange('2026-12-30', '2027-01-02')).toBe('Dec 30, 2026 – Jan 2, 2027');
    expect(yearProgress(2026, '2026-12-20').sub).toBe('11 days left');
    expect(yearProgress(2027, '2026-12-20').pct).toBe(0);
    expect(yearProgress(2025, '2026-12-20').pct).toBe(100);
  });
});

describe('habits', () => {
  it('counts a daily streak from today, or from yesterday when today is not logged yet', () => {
    const h = habit(['2026-12-17', '2026-12-18', '2026-12-19']);
    expect(dayStreak(h, '2026-12-20')).toBe(3);
    expect(dayStreak({ ...h, days: { ...h.days, '2026-12-20': 1 } }, '2026-12-20')).toBe(4);
    expect(dayStreak(h, '2026-12-22')).toBe(0);
    expect(bestDayStreak(habit(['2026-01-01', '2026-01-02', '2026-01-05']))).toBe(2);
  });

  it('counts week streaks for habits with a weekly target', () => {
    // 3x a week; weeks of Dec 7 and Dec 14 are on target, this week (Dec 21) has 1 so far
    const h = habit(['2026-12-07', '2026-12-09', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-20', '2026-12-21'], 3);
    expect(weekStreak(h, '2026-12-22')).toBe(2);
  });

  it('marks perfect weeks only when every active habit hits its target', () => {
    const mon = '2026-12-07';
    const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
    const a = habit(days, 7, { id: 'a' });
    const b = habit(days.slice(0, 2), 3, { id: 'b' });
    expect(isPerfectWeek([a], mon, '2026-12-20')).toBe(true);
    expect(isPerfectWeek([a, b], mon, '2026-12-20')).toBe(false);
    // an archived habit does not spoil later weeks
    expect(isPerfectWeek([a, { ...b, archivedOn: '2026-12-01' }], mon, '2026-12-20')).toBe(true);
    // future weeks are never perfect
    expect(isPerfectWeek([a], '2026-12-28', '2026-12-20')).toBe(false);
    const stats = perfectStats([a], weeksOfYear(2026), '2026-12-20');
    expect(stats.count).toBe(1);
    expect(stats.best).toBe(1);
  });
});

describe('plan layout', () => {
  it('stacks overlapping plans in lanes and never drops one silently', () => {
    const plans = [plan('a', '2026-12-14', '2026-12-20'), plan('b', '2026-12-14', '2026-12-15'), plan('c', '2026-12-15', '2026-12-16'), plan('d', '2026-12-15', '2026-12-15'), plan('e', '2026-12-18', '2026-12-18')];
    const r = layoutSpan(plans, '2026-12-14', 7, 3);
    expect(r.bars.map((b) => [b.plan.id, b.lane])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
      ['e', 1],
    ]);
    expect(r.overflow.map((p) => p.id)).toEqual(['d']);
    expect(r.bars.length + r.overflow.length).toBe(plans.length);
  });

  it('clips plans that run past the span and flags the edges', () => {
    const r = layoutSpan([plan('trip', '2026-12-10', '2026-12-25')], '2026-12-14', 7);
    expect(r.bars[0]).toMatchObject({ from: 0, to: 6, contL: true, contR: true });
  });

  it('asks for an outcome only after a plan has ended', () => {
    expect(needsOutcome(plan('x', '2026-12-01', '2026-12-19'), '2026-12-20')).toBe(true);
    expect(needsOutcome(plan('x', '2026-12-01', '2026-12-20'), '2026-12-20')).toBe(false);
    expect(needsOutcome(plan('x', '2026-12-01', '2026-12-19', { outcome: 'done' }), '2026-12-20')).toBe(false);
  });
});

describe('data safety', () => {
  it('repairs broken records one by one instead of losing everything', () => {
    const d = normalize({
      rev: 7,
      categories: [{ id: 'work', name: 'Work', color: 'blue' }, 'junk'],
      plans: [
        { id: 'p1', title: 'Trip', start: '2026-05-10', end: '2026-05-01', categoryId: 'work' }, // reversed dates
        { id: 'p2', title: 'Bad', start: 'not a date' }, // dropped
        { id: 'p1', title: 'Duplicate id', start: '2026-06-01', categoryId: 'gone' }, // kept with a new id, unknown category cleared
      ],
      habits: [{ id: 'h1', name: 'Gym', target: 99, days: ['2026-01-02', 'bad', '2026-01-03'], startedOn: '2026-02-01' }],
      goals: [{ text: 'Run', quarter: 9, year: 2026 }],
      weeks: { '2026-12-14': { focus: 'Ship' }, nope: { focus: 'x' } },
      months: { '2026-12': { rating: 11 } },
    });
    expect(d.rev).toBe(7);
    expect(d.categories).toHaveLength(1);
    expect(d.plans).toHaveLength(2);
    expect(d.plans[0]).toMatchObject({ start: '2026-05-01', end: '2026-05-10', categoryId: 'work' });
    expect(d.plans[1].id).not.toBe('p1');
    expect(d.plans[1]).toMatchObject({ end: '2026-06-01', categoryId: null });
    expect(d.habits[0].target).toBe(7);
    expect(Object.keys(d.habits[0].days)).toEqual(['2026-01-02', '2026-01-03']);
    expect(d.habits[0].startedOn).toBe('2026-01-02'); // never hide logged days
    expect(d.goals[0].quarter).toBe(4);
    expect(Object.keys(d.weeks)).toEqual(['2026-12-14']);
    expect(d.months['2026-12'].rating).toBe(5);
  });

  it('round-trips a backup file exactly', () => {
    const d = emptyData();
    d.rev = 42;
    d.plans.push(plan('p', '2026-01-01', '2026-01-03', { notes: 'Bring “quotes” & emoji 🎉' }));
    d.habits.push(habit(['2026-01-01']));
    d.years['2026'] = { word: 'Momentum', rating: 8, answers: { proud: 'Shipped it' } };
    expect(fromBackup(toBackup(d))).toEqual(d);
  });

  it('rejects files that are not backups', () => {
    expect(() => fromBackup('{"hello":1}')).toThrow(/not a Year Planner backup/);
    expect(() => fromBackup('not json')).toThrow();
  });

  it('starts fresh from nothing', () => {
    expect(normalize(null)).toEqual(emptyData());
    expect(normalize('garbage').plans).toEqual([]);
  });
});

describe('sample year', () => {
  it('is valid data with a live streak, and leaves today for the visitor', async () => {
    const { sampleYear } = await import('./demo');
    const today = '2026-12-20';
    const d = sampleYear(today);
    expect(normalize(JSON.parse(JSON.stringify(d)))).toEqual(d); // survives a save and load untouched
    expect(d.settings.sample).toBe(true);
    expect(d.habits.every((h) => !h.days[today])).toBe(true);
    const stats = perfectStats(d.habits, weeksOfYear(2026), today);
    expect(stats.current).toBeGreaterThanOrEqual(4);
    expect(d.plans.every((p) => p.repeat === 'yearly' || p.end >= today || p.outcome !== null)).toBe(true);
  });
});

describe('yearly plans', () => {
  it('repeat into later years, never earlier ones, keeping their length', async () => {
    const { occurrences, needsOutcome } = await import('./plans');
    const bday = plan('bday', '2024-04-15', '2024-04-16', { repeat: 'yearly', outcome: 'done' });
    expect(occurrences([bday], '2023-01-01', '2023-12-31')).toEqual([]);
    const y26 = occurrences([bday], '2026-01-01', '2026-12-31');
    expect(y26).toHaveLength(1);
    expect(y26[0]).toMatchObject({ id: 'bday', start: '2026-04-15', end: '2026-04-16', outcome: null });
    expect(occurrences([bday], '2024-01-01', '2024-12-31')[0]).toBe(bday);
    expect(needsOutcome(bday, '2030-01-01')).toBe(false);
  });

  it('moves Feb 29 to Feb 28 in common years', async () => {
    const { occurrences } = await import('./plans');
    const leap = plan('leap', '2024-02-29', '2024-02-29', { repeat: 'yearly' });
    expect(occurrences([leap], '2025-01-01', '2025-12-31')[0].start).toBe('2025-02-28');
    expect(occurrences([leap], '2028-01-01', '2028-12-31')[0].start).toBe('2028-02-29');
  });

  it('normalize keeps repeat, milestones and month themes', () => {
    const d = normalize({
      plans: [{ id: 'a', title: 'B', start: '2026-01-01', repeat: 'yearly' }],
      goals: [{ text: 'G', year: 2026, milestones: [{ text: 'step', done: true }, 'junk'] }],
      months: { '2026-03': { theme: 'Deep work' } },
    });
    expect(d.plans[0].repeat).toBe('yearly');
    expect(d.goals[0].milestones).toMatchObject([{ text: 'step', done: true }]);
    expect(d.months['2026-03'].theme).toBe('Deep work');
  });
});

describe('goal progress', () => {
  it('follows milestones when there are any', async () => {
    const { goalProgress } = await import('./goals');
    const base = { id: 'g', year: 2026, quarter: 0 as const, text: 'x', done: false, progress: 30, notes: '', order: 0, createdAt: '' };
    expect(goalProgress({ ...base, milestones: [] })).toBe(30);
    expect(goalProgress({ ...base, milestones: [{ id: '1', text: 'a', done: true }, { id: '2', text: 'b', done: false }, { id: '3', text: 'c', done: false }] })).toBe(33);
    expect(goalProgress({ ...base, done: true, milestones: [] })).toBe(100);
  });
});

describe('tracking outcomes', () => {
  it('tracks each year of a yearly plan on its own', async () => {
    const { produce } = await import('immer');
    const { setPlanOutcome } = await import('../state/actions');
    const { occurrences } = await import('./plans');
    const d0 = emptyData();
    d0.plans.push(plan('bday', '2024-04-15', '2024-04-15', { repeat: 'yearly' }));
    const d1 = produce(d0, (d) => setPlanOutcome(d, 'bday', '2026-04-15', 'done'));
    expect(occurrences(d1.plans, '2026-01-01', '2026-12-31')[0].outcome).toBe('done');
    expect(occurrences(d1.plans, '2025-01-01', '2025-12-31')[0].outcome).toBe(null);
    expect(d1.plans[0].outcome).toBe(null); // the first year is untouched
    const d2 = produce(d1, (d) => setPlanOutcome(d, 'bday', '2026-04-15', null));
    expect(d2.plans[0].outcomes).toEqual({});
    // survives a save and load
    expect(normalize(JSON.parse(JSON.stringify(d1))).plans[0].outcomes).toEqual({ '2026': 'done' });
  });

  it('sets a one-off plan directly', async () => {
    const { produce } = await import('immer');
    const { setPlanOutcome } = await import('../state/actions');
    const d0 = emptyData();
    d0.plans.push(plan('p', '2026-03-01', '2026-03-02'));
    expect(produce(d0, (d) => setPlanOutcome(d, 'p', undefined, 'missed')).plans[0].outcome).toBe('missed');
  });
});

describe('ticking off a multi-day plan day by day', () => {
  const trip = (extra: Partial<Plan> = {}): Plan => ({
    id: 't', title: 'Trip', start: '2026-03-02', end: '2026-03-04', categoryId: null, notes: '', outcome: null, repeat: 'none', createdAt: '', ...extra,
  });
  const withPlan = (p: Plan) => ({ ...emptyData(), plans: [p] });

  it('ticks one day without marking the whole plan done', async () => {
    const { produce } = await import('immer');
    const { togglePlanDay } = await import('../state/actions');
    const { tickedDays } = await import('./plans');
    const d = produce(withPlan(trip()), (x) => void togglePlanDay(x, 't', '2026-03-02', '2026-03-03'));
    expect(d.plans[0].outcome).toBeNull();
    expect(d.plans[0].ticks).toEqual({ '2026-03-03': 1 });
    expect(tickedDays(d.plans[0])).toBe(1);
  });

  it('marks the plan done once every day is ticked, and back to planned when one is unticked', async () => {
    const { produce } = await import('immer');
    const { togglePlanDay } = await import('../state/actions');
    let d = withPlan(trip());
    for (const day of ['2026-03-02', '2026-03-03', '2026-03-04']) d = produce(d, (x) => void togglePlanDay(x, 't', '2026-03-02', day));
    expect(d.plans[0].outcome).toBe('done');
    d = produce(d, (x) => void togglePlanDay(x, 't', '2026-03-02', '2026-03-03'));
    expect(d.plans[0].outcome).toBeNull();
    expect(Object.keys(d.plans[0].ticks!).sort()).toEqual(['2026-03-02', '2026-03-04']);
  });

  it('unticking a day of a plan marked done as a whole keeps the other days', async () => {
    const { produce } = await import('immer');
    const { togglePlanDay } = await import('../state/actions');
    const d = produce(withPlan(trip({ outcome: 'done' })), (x) => void togglePlanDay(x, 't', '2026-03-02', '2026-03-02'));
    expect(d.plans[0].outcome).toBeNull();
    expect(Object.keys(d.plans[0].ticks!).sort()).toEqual(['2026-03-03', '2026-03-04']);
  });

  it('tracks each year of a yearly multi-day plan on its own', async () => {
    const { produce } = await import('immer');
    const { togglePlanDay } = await import('../state/actions');
    const { occurrences, tickedDays } = await import('./plans');
    const fest = trip({ repeat: 'yearly' });
    const d = produce(withPlan(fest), (x) => {
      for (const day of ['2027-03-02', '2027-03-03', '2027-03-04']) togglePlanDay(x, 't', '2027-03-02', day);
    });
    expect(d.plans[0].outcomes).toEqual({ '2027': 'done' });
    expect(d.plans[0].outcome).toBeNull();
    const [y26] = occurrences(d.plans, '2026-03-01', '2026-03-10');
    expect(tickedDays(y26)).toBe(0);
  });

  it('normalize keeps valid ticks inside the plan only', () => {
    const d = normalize({ plans: [{ ...trip(), ticks: { '2026-03-03': 1, '2026-05-01': 1, nope: 1 } }, { ...trip({ id: 'one', end: '2026-03-02' }), ticks: { '2026-03-02': 1 } }] });
    expect(d.plans[0].ticks).toEqual({ '2026-03-03': 1 });
    expect(d.plans[1].ticks).toBeUndefined();
  });
});

describe('chart stats', () => {
  const plan = (id: string, start: string, end: string, extra: Partial<Plan> = {}): Plan => ({
    id, title: id, start, end, categoryId: null, notes: '', outcome: null, repeat: 'none', createdAt: '', ...extra,
  });

  it('counts each plan once, in its start month, by outcome', async () => {
    const { outcomesByMonth } = await import('./stats');
    const d = {
      ...emptyData(),
      plans: [
        plan('a', '2026-03-01', '2026-04-20', { outcome: 'done' }),
        plan('b', '2026-03-10', '2026-03-10', { outcome: 'missed' }),
        plan('c', '2026-03-12', '2026-03-12'),
        plan('d', '2026-12-30', '2026-12-31'),
        plan('e', '2025-12-30', '2026-01-02', { outcome: 'done' }),
      ],
    };
    const m = outcomesByMonth(d, 2026, '2026-06-01');
    expect(m[2]).toEqual({ done: 1, missed: 1, unmarked: 1, ahead: 0 });
    expect(m[3]).toEqual({ done: 0, missed: 0, unmarked: 0, ahead: 0 });
    expect(m[11].ahead).toBe(1);
    expect(m[0].done).toBe(1);
  });

  it('counts planned days per category without double counting overlaps', async () => {
    const { daysByCategory } = await import('./stats');
    const d = {
      ...emptyData(),
      categories: [{ id: 'x', name: 'Travel', color: 'blue' as const, hidden: false }],
      plans: [plan('a', '2026-03-01', '2026-03-05', { categoryId: 'x' }), plan('b', '2026-03-04', '2026-03-06', { categoryId: 'x' }), plan('c', '2026-01-01', '2026-01-01')],
    };
    const r = daysByCategory(d, 2026);
    expect(r[0]).toMatchObject({ days: 6 });
    expect(r[0].category?.name).toBe('Travel');
    expect(r[1]).toEqual({ category: null, days: 1 });
  });

  it('habit consistency ignores the week in progress until its target is hit', async () => {
    const { habitConsistencyByMonth, weeklyConsistency } = await import('./stats');
    // Week of Mon 2026-03-02: target 2, done twice. Week of 2026-03-09 is in progress on 03-10 with one tick.
    const h = habit(['2026-03-02', '2026-03-03', '2026-03-09'], 2, { startedOn: '2026-03-02' });
    const weeks = weeklyConsistency([h], 2026, '2026-03-10');
    expect(weeks.at(-1)).toMatchObject({ hit: 0, active: 1, inProgress: true });
    const m = habitConsistencyByMonth([h], 2026, '2026-03-10');
    expect(m[2]).toEqual({ hit: 1, total: 1, pct: 100 });
    expect(m[1].pct).toBeNull();
  });
});
