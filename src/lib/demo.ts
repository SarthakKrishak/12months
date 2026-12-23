import { emptyData, uid } from './data';
import { addDays, isoOf, mondayOf, toMs, yearOf } from './dates';
import type { AppData, Goal, Habit, ISODate, Plan, Quarter } from './types';

/**
 * A believable sample year built around today, so a first-time visitor sees a living board.
 * Randomness is seeded, so the sample looks the same on every visit.
 */
export function sampleYear(today: ISODate): AppData {
  const d = emptyData();
  const y = yearOf(today);
  let seed = y * 7919;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const at = (m: number, day: number) => isoOf(y, m, day);
  const now = new Date().toISOString();

  const plan = (title: string, start: ISODate, end: ISODate, categoryId: string, notes = '', repeat: Plan['repeat'] = 'none'): Plan => ({
    id: uid(),
    title,
    start,
    end,
    categoryId,
    notes,
    outcome: repeat === 'none' && end < today ? (rand() > 0.2 ? 'done' : 'missed') : null,
    repeat,
    createdAt: now,
  });

  d.plans = [
    plan('Set the year up', at(0, 5), at(0, 5), 'personal'),
    plan('Rust lab sprint', at(0, 12), at(0, 16), 'learning', 'Finish modules 1–3.'),
    plan('Jaipur trip', at(1, 6), at(1, 9), 'travel'),
    plan('First 10k run', at(1, 28), at(1, 28), 'health'),
    plan('Q1 review', at(2, 30), at(2, 31), 'work'),
    plan('Mom’s birthday', at(3, 15), at(3, 15), 'events', 'Order the cake a week before.', 'yearly'),
    plan('Anniversary', at(8, 19), at(8, 19), 'personal', '', 'yearly'),
    plan('Diya’s birthday', at(11, 29), at(11, 29), 'events', '', 'yearly'),
    plan('Manali workcation', at(4, 4), at(4, 13), 'travel'),
    plan('Talk prep', at(4, 26), at(4, 28), 'work'),
    plan('Conference', at(5, 12), at(5, 13), 'learning'),
    plan('Mid-year review', at(6, 1), at(6, 1), 'work'),
    plan('Half marathon', at(6, 26), at(6, 26), 'health'),
    plan('Independence Day', at(7, 15), at(7, 15), 'events'),
    plan('Ship product v2', at(8, 1), at(8, 4), 'work'),
    plan('Q4 planning', at(9, 1), at(9, 2), 'work'),
    plan('Goa', at(9, 22), at(9, 25), 'travel'),
    plan('Diwali', at(10, 8), at(10, 8), 'events'),
    plan('Read: Deep Work', at(10, 16), at(10, 20), 'learning'),
    plan('Year-end retro', at(11, 4), at(11, 4), 'personal'),
    plan('Year-end break', at(11, 24), at(11, 31), 'travel'),
  ];

  const start = isoOf(y, 0, 1);
  const habit = (name: string, color: Habit['color'], target: number, rate: number, order: number): Habit => {
    const days: Record<ISODate, 1> = {};
    for (let t = toMs(start); t <= toMs(today); t += 86_400_000) {
      const iso = new Date(t).toISOString().slice(0, 10);
      if (iso === today) continue; // leave today for the visitor to tick
      if (rand() < rate) days[iso] = 1;
    }
    // The last four full weeks and this week so far are on target, so streaks and perfect weeks show up.
    const from = addDays(mondayOf(today), -28);
    for (let day = from; day < today; day = addDays(day, 1)) {
      if (day < start) continue;
      const wd = (toMs(day) / 86_400_000 + 3) % 7; // Monday = 0
      if (target === 7 || [0, 2, 4, 5].slice(0, target).includes(wd)) days[day] = 1;
      else delete days[day];
    }
    return { id: uid(), name, color, target, startedOn: start, archivedOn: null, order, days };
  };
  d.habits = [habit('Read 20 min', 'purple', 7, 0.82, 0), habit('Gym', 'green', 3, 0.5, 1), habit('Meditate', 'blue', 7, 0.7, 2)];

  const mon = mondayOf(today);
  d.weeks[mon] = { focus: 'Wrap up the year and plan the next one', notes: 'Book the retro slot. Clear the inbox before the break.', tasks: [
    { id: uid(), text: 'Book the retro slot', done: true },
    { id: uid(), text: 'Clear the inbox', done: false },
  ] };
  d.weeks[addDays(mon, -7)] = { focus: 'Finish the Rust lab', notes: '', tasks: [{ id: uid(), text: 'Send the lab write-up', done: false }] };

  const goal = (text: string, quarter: Quarter, done: boolean, progress = done ? 100 : 0, order = 0): Goal => ({
    id: uid(),
    year: y,
    quarter,
    text,
    done,
    progress,
    notes: '',
    milestones: [],
    order,
    createdAt: now,
  });
  d.goals = [
    goal('Run a half marathon', 0, true, 100, 0),
    { ...goal('Ship my side project', 0, false, 0, 1), milestones: [
      { id: uid(), text: 'Write the one-page spec', done: true },
      { id: uid(), text: 'Build the MVP', done: true },
      { id: uid(), text: 'Private beta with 10 friends', done: false },
      { id: uid(), text: 'Public launch', done: false },
    ] },
    goal('Read 24 books', 0, false, 55, 2),
    goal('Finish the Rust lab', 1, true),
    goal('Run a 10k', 1, true),
    goal('Speak at one conference', 2, true),
    goal('Ship product v2', 3, true),
    goal('Half marathon', 3, true),
    goal('Finish three labs', 4, false),
    goal('Take a real break', 4, false),
  ];

  const themes = ['Fresh start', 'Get moving', 'Close Q1 strong', 'Family first', 'Deep work', 'Learn in public', 'Halfway reset', 'Ship it', 'Launch month', 'Plan the finish', 'Celebrate', 'Rest and reflect'];
  themes.forEach((theme, m) => (d.months[`${y}-${String(m + 1).padStart(2, '0')}`] = { theme, rating: 0, highlight: '', notes: '' }));
  Object.assign(d.months[`${y}-01`], { rating: 4, highlight: 'Started the year with a clear plan' });
  Object.assign(d.months[`${y}-05`], { rating: 5, highlight: 'Manali workcation', notes: 'Best two weeks of focus all year.' });
  d.settings = { ...d.settings, onboarded: true, sample: true };
  return d;
}
