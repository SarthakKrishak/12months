import { createContext, useContext, useEffect, useState } from 'react';
import { todayIso } from '../lib/dates';
import type { ISODate } from '../lib/types';

export type View = 'today' | 'year' | 'habits' | 'goals' | 'review';

/** What the plan dialog is editing: an existing plan, or a new one over a range. */
/** `on` is the start of the occurrence that was clicked, so a yearly plan's status is set for that year. */
export type PlanTarget = { id: string; on?: ISODate } | { start: ISODate; end: ISODate; title?: string };

export interface UI {
  year: number;
  setYear: (y: number) => void;
  view: View;
  setView: (v: View) => void;
  today: ISODate;
  openWeek: (mon: ISODate) => void;
  openPlan: (t: PlanTarget) => void;
  openSettings: () => void;
  openHelp: () => void;
  openPalette: () => void;
  /** A habit id to light up on the year view. */
  spotlight: string | null;
  setSpotlight: (id: string | null) => void;
}

export const UICtx = createContext<UI | null>(null);

export function useUI() {
  const u = useContext(UICtx);
  if (!u) throw new Error('useUI outside provider');
  return u;
}

/** Today's date, refreshed when the clock passes midnight or the tab wakes up. */
export function useToday() {
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const tick = () => setToday(todayIso());
    const id = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return today;
}
