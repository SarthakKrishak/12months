/** A calendar day as YYYY-MM-DD. Plain strings compare in date order. */
export type ISODate = string;

export const COLORS = ['red', 'orange', 'amber', 'green', 'teal', 'blue', 'indigo', 'purple', 'pink', 'slate'] as const;
export type ColorName = (typeof COLORS)[number];

export interface Category {
  id: string;
  name: string;
  color: ColorName;
  /** Hidden categories are dimmed out of the board. */
  hidden: boolean;
}

export type Outcome = 'done' | 'missed' | null;

export interface Plan {
  id: string;
  title: string;
  start: ISODate;
  end: ISODate;
  categoryId: string | null;
  notes: string;
  outcome: Outcome;
  /** Yearly plans (birthdays, anniversaries) show up on the same dates every year. */
  repeat: Repeat;
  /** Yearly plans only: whether each year's occurrence happened, keyed by year. */
  outcomes?: Record<string, 'done' | 'missed'>;
  /**
   * Multi-day plans only: the days ticked off one at a time. A plan counts as done once every
   * day of it is ticked. Keyed by date, so each year of a yearly plan is tracked on its own.
   */
  ticks?: Record<ISODate, 1>;
  createdAt: string;
}

export type Repeat = 'none' | 'yearly';

export interface Habit {
  id: string;
  name: string;
  color: ColorName;
  /** Days a week the habit should happen, 1 to 7. */
  target: number;
  startedOn: ISODate;
  archivedOn: ISODate | null;
  order: number;
  /** Days it happened. An object, not an array, so toggling is cheap and duplicates are impossible. */
  days: Record<ISODate, 1>;
}

/** Keyed by the Monday of the week. */
export interface WeekEntry {
  focus: string;
  notes: string;
  /** Small to-dos for the week. Left out when there are none. */
  tasks?: Task[];
}

export interface Task {
  id: string;
  text: string;
  done: boolean;
}

/** quarter 0 is a goal for the whole year. */
export type Quarter = 0 | 1 | 2 | 3 | 4;

export interface Goal {
  id: string;
  year: number;
  quarter: Quarter;
  text: string;
  done: boolean;
  /** 0 to 100, used for year goals. */
  progress: number;
  notes: string;
  /** Concrete steps. When there are any, progress follows them. */
  milestones: Milestone[];
  order: number;
  createdAt: string;
}

export interface Milestone {
  id: string;
  text: string;
  done: boolean;
}

/** Keyed by YYYY-MM. */
export interface MonthReview {
  /** A theme for the month, shown on the year view. */
  theme: string;
  rating: number; // 0 means not rated yet
  highlight: string;
  notes: string;
}

/** Keyed by the year as a string. */
export interface YearReview {
  word: string;
  rating: number;
  answers: Record<string, string>;
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  /** How many plans a month row of the year view shows before collapsing the rest. */
  density: 'compact' | 'comfortable' | 'all';
  hideTitles: boolean;
  /** Year view: columns aligned by weekday (weekends form stripes) or by date. */
  yearLayout: 'quarters' | 'weekday' | 'date';
  /** The welcome screen has been passed. */
  onboarded: boolean;
  /** The data is the sample year, not the user's own. */
  sample: boolean;
  navCollapsed: boolean;
}

export interface AppData {
  schema: number;
  /** Goes up by one on every change. Used to pick the newest copy across storage layers and tabs. */
  rev: number;
  updatedAt: string;
  settings: Settings;
  categories: Category[];
  plans: Plan[];
  habits: Habit[];
  weeks: Record<ISODate, WeekEntry>;
  goals: Goal[];
  months: Record<string, MonthReview>;
  years: Record<string, YearReview>;
}
