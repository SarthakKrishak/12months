import { isValidIso, todayIso } from './dates';
import { COLORS, type AppData, type Category, type ColorName, type Goal, type Habit, type MonthReview, type Plan, type Quarter, type Settings, type Task, type WeekEntry, type YearReview } from './types';

export const SCHEMA = 1;

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'work', name: 'Work', color: 'blue', hidden: false },
  { id: 'learning', name: 'Learning', color: 'purple', hidden: false },
  { id: 'health', name: 'Health', color: 'green', hidden: false },
  { id: 'travel', name: 'Travel', color: 'orange', hidden: false },
  { id: 'personal', name: 'Personal', color: 'pink', hidden: false },
  { id: 'events', name: 'Events', color: 'amber', hidden: false },
];

export const DEFAULT_SETTINGS: Settings = { theme: 'system', density: 'comfortable', hideTitles: false, yearLayout: 'quarters', onboarded: false, sample: false, navCollapsed: false };

export function emptyData(): AppData {
  return {
    schema: SCHEMA,
    rev: 0,
    updatedAt: new Date(0).toISOString(),
    settings: { ...DEFAULT_SETTINGS },
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    plans: [],
    habits: [],
    weeks: {},
    goals: [],
    months: {},
    years: {},
  };
}

/* ---------- Normalising unknown input ----------
 * Everything that is loaded (from storage, a backup file or an older version) passes through
 * `normalize`. Bad fields are repaired or dropped one at a time, so one broken record never
 * costs the user the rest of their data.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 20_000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, min: number, max: number, dflt: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : dflt;
const color = (v: unknown, dflt: ColorName): ColorName => ((COLORS as readonly string[]).includes(v as string) ? (v as ColorName) : dflt);
const id = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length < 100 ? v : uid());

function normCategory(v: unknown, i: number): Category | null {
  if (!isObj(v)) return null;
  return { id: id(v.id), name: str(v.name, 60) || 'Untitled', color: color(v.color, COLORS[i % COLORS.length]), hidden: v.hidden === true };
}

function normPlan(v: unknown, cats: Set<string>): Plan | null {
  if (!isObj(v) || !isValidIso(v.start)) return null;
  let start = v.start;
  let end = isValidIso(v.end) ? v.end : start;
  if (end < start) [start, end] = [end, start];
  const cat = typeof v.categoryId === 'string' && cats.has(v.categoryId) ? v.categoryId : null;
  return {
    id: id(v.id),
    title: str(v.title, 200),
    start,
    end,
    categoryId: cat,
    notes: str(v.notes),
    outcome: v.outcome === 'done' || v.outcome === 'missed' ? v.outcome : null,
    repeat: v.repeat === 'yearly' ? 'yearly' : 'none',
    ...(v.repeat === 'yearly' && isObj(v.outcomes)
      ? {
          outcomes: Object.fromEntries(
            Object.entries(v.outcomes).filter(([y, o]) => /^\d{4}$/.test(y) && (o === 'done' || o === 'missed')) as [string, 'done' | 'missed'][]
          ),
        }
      : {}),
    ...(start !== end && isObj(v.ticks) ? normTicks(v.ticks, v.repeat === 'yearly' ? null : [start, end]) : {}),
    createdAt: str(v.createdAt, 40) || new Date().toISOString(),
  };
}

/** Keeps valid ticked days; for a one-off plan, only days inside it. */
function normTicks(v: Obj, range: [string, string] | null): { ticks?: Record<string, 1> } {
  const ticks: Record<string, 1> = {};
  for (const k of Object.keys(v)) if (v[k] && isValidIso(k) && (!range || (k >= range[0] && k <= range[1]))) ticks[k] = 1;
  return Object.keys(ticks).length ? { ticks } : {};
}

function normHabit(v: unknown, i: number): Habit | null {
  if (!isObj(v)) return null;
  const days: Record<string, 1> = {};
  // Accept both the object form and a plain array of dates.
  const src = Array.isArray(v.days) ? v.days : isObj(v.days) ? Object.keys(v.days).filter((k) => (v.days as Obj)[k]) : [];
  for (const d of src) if (isValidIso(d)) days[d] = 1;
  const first = Object.keys(days).sort()[0];
  let startedOn = isValidIso(v.startedOn) ? v.startedOn : first ?? todayIso();
  if (first && first < startedOn) startedOn = first; // never hide logged days
  return {
    id: id(v.id),
    name: str(v.name, 80) || 'Habit',
    color: color(v.color, COLORS[(i + 3) % COLORS.length]),
    target: num(v.target, 1, 7, 7),
    startedOn,
    archivedOn: isValidIso(v.archivedOn) ? v.archivedOn : null,
    order: num(v.order, 0, 1e6, i),
    days,
  };
}

function normGoal(v: unknown, i: number): Goal | null {
  if (!isObj(v)) return null;
  const year = num(v.year, 1900, 3000, new Date().getFullYear());
  const q = num(v.quarter, 0, 4, 0) as Quarter;
  return {
    id: id(v.id),
    year,
    quarter: q,
    text: str(v.text, 500),
    done: v.done === true,
    progress: num(v.progress, 0, 100, v.done === true ? 100 : 0),
    notes: str(v.notes),
    milestones: Array.isArray(v.milestones)
      ? v.milestones
          .filter(isObj)
          .slice(0, 100)
          .map((m) => ({ id: id(m.id), text: str(m.text, 300), done: m.done === true }))
      : [],
    order: num(v.order, 0, Number.MAX_SAFE_INTEGER, i), // new goals use a timestamp
    createdAt: str(v.createdAt, 40) || new Date().toISOString(),
  };
}

function normTasks(v: unknown): { tasks?: Task[] } {
  if (!Array.isArray(v)) return {};
  const tasks = v
    .filter(isObj)
    .slice(0, 200)
    .map((t) => ({ id: id(t.id), text: str(t.text, 300), done: t.done === true }));
  return tasks.length ? { tasks } : {};
}

function normRecord<T>(v: unknown, keyOk: (k: string) => boolean, fn: (x: Obj) => T): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isObj(v)) return out;
  for (const [k, x] of Object.entries(v)) if (keyOk(k) && isObj(x)) out[k] = fn(x);
  return out;
}

export function normalize(raw: unknown): AppData {
  const base = emptyData();
  if (!isObj(raw)) return base;
  const s = isObj(raw.settings) ? raw.settings : {};
  const settings: Settings = {
    theme: s.theme === 'light' || s.theme === 'dark' ? s.theme : 'system',
    density: s.density === 'compact' || s.density === 'all' ? s.density : 'comfortable',
    hideTitles: s.hideTitles === true,
    yearLayout: s.yearLayout === 'date' || s.yearLayout === 'weekday' ? s.yearLayout : 'quarters',
    onboarded: s.onboarded === true,
    sample: s.sample === true,
    navCollapsed: s.navCollapsed === true,
  };
  const categories = Array.isArray(raw.categories)
    ? raw.categories.map(normCategory).filter((c): c is Category => !!c)
    : base.categories;
  const seenCat = new Set<string>();
  const cats = categories.filter((c) => !seenCat.has(c.id) && seenCat.add(c.id));
  const catIds = new Set(cats.map((c) => c.id));
  const dedupe = <T extends { id: string }>(list: T[]) => {
    const seen = new Set<string>();
    return list.map((x) => (seen.has(x.id) ? { ...x, id: uid() } : (seen.add(x.id), x)));
  };
  return {
    schema: SCHEMA,
    rev: num(raw.rev, 0, Number.MAX_SAFE_INTEGER, 0),
    updatedAt: str(raw.updatedAt, 40) || base.updatedAt,
    settings,
    categories: cats,
    plans: dedupe(Array.isArray(raw.plans) ? raw.plans.map((p) => normPlan(p, catIds)).filter((p): p is Plan => !!p) : []),
    habits: dedupe(Array.isArray(raw.habits) ? raw.habits.map(normHabit).filter((h): h is Habit => !!h) : []),
    weeks: normRecord<WeekEntry>(raw.weeks, isValidIso, (x) => ({ focus: str(x.focus, 300), notes: str(x.notes), ...normTasks(x.tasks) })),
    goals: dedupe(Array.isArray(raw.goals) ? raw.goals.map(normGoal).filter((g): g is Goal => !!g) : []),
    months: normRecord<MonthReview>(raw.months, (k) => /^\d{4}-\d{2}$/.test(k), (x) => ({
      theme: str(x.theme, 120),
      rating: num(x.rating, 0, 5, 0),
      highlight: str(x.highlight, 500),
      notes: str(x.notes),
    })),
    years: normRecord<YearReview>(raw.years, (k) => /^\d{4}$/.test(k), (x) => ({
      word: str(x.word, 60),
      rating: num(x.rating, 0, 10, 0),
      answers: Object.fromEntries(
        Object.entries(isObj(x.answers) ? x.answers : {})
          .filter(([, a]) => typeof a === 'string')
          .map(([k, a]) => [k, str(a)])
      ),
    })),
  };
}

/** True when the value looks like one of our backups, before normalising. */
export function looksLikeBackup(raw: unknown): boolean {
  const d = isObj(raw) && isObj(raw.data) ? raw.data : raw;
  return isObj(d) && (Array.isArray(d.plans) || Array.isArray(d.habits) || Array.isArray(d.goals));
}

/** A backup file wraps the data with a small header. */
export function toBackup(data: AppData) {
  return JSON.stringify({ app: 'year-planner', exportedAt: new Date().toISOString(), data }, null, 2);
}

export function fromBackup(text: string): AppData {
  const raw = JSON.parse(text) as unknown;
  if (!looksLikeBackup(raw)) throw new Error('This file is not a Year Planner backup.');
  return normalize(isObj(raw) && isObj(raw.data) ? raw.data : raw);
}

export function summarize(d: AppData) {
  const logs = d.habits.reduce((n, h) => n + Object.keys(h.days).length, 0);
  return `${d.plans.length} plans · ${d.habits.length} habits (${logs} check-ins) · ${d.goals.length} goals`;
}
