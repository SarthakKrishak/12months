import { Check, ChevronLeft, ChevronRight, Plus, Sparkles, X } from 'lucide-react';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { addDays, dayOf, fmtRange, isoWeekOf, WEEKDAYS } from '../lib/dates';
import { activeInWeek, countInWeek, isDone, isPerfectWeek } from '../lib/habits';
import { isMultiDay, occurrences, planLength, sortPlans, tickedDays } from '../lib/plans';
import { habitMessage, tidyWeek, toggleHabitDay, weekEntry } from '../state/actions';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { DoneToggle } from './DoneToggle';
import { useLayer } from './Modal';
import { WeekTasks } from './WeekTasks';

export function WeekDrawer({ mon, onClose, onMove }: { mon: string; onClose: () => void; onMove: (mon: string) => void }) {
  const { data, update, toast } = useStore();
  const { today, openPlan } = useUI();
  const panel = useRef<HTMLDivElement>(null);
  useLayer(panel, onClose, false);

  const sun = addDays(mon, 6);
  const wk = isoWeekOf(mon);
  const entry = data.weeks[mon] ?? { focus: '', notes: '' };
  const plans = sortPlans(occurrences(data.plans, mon, sun));
  const habits = data.habits.filter((h) => activeInWeek(h, mon)).sort((a, b) => a.order - b.order);
  const perfect = isPerfectWeek(data.habits, mon, today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const cat = (id: string | null) => data.categories.find((c) => c.id === id);
  const rel = today >= mon && today <= sun ? 'This week' : sun < today ? 'Past week' : 'Upcoming';

  const setField = (k: 'focus' | 'notes', v: string) =>
    update((d) => {
      weekEntry(d, mon)[k] = v;
      tidyWeek(d, mon);
    }, `week-${k}-${mon}`);

  const toggle = (habitId: string, day: string) => {
    let nowDone = false;
    update((x) => {
      nowDone = toggleHabitDay(x, habitId, day);
    });
    const h = data.habits.find((x) => x.id === habitId);
    if (nowDone && h) toast(habitMessage({ ...h, days: { ...h.days, [day]: 1 } }, day, today));
  };

  return createPortal(
    <div className="drawer-wrap" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`Week ${wk.n}`} ref={panel} tabIndex={-1}>
        <header className="drawer-head">
          <div>
            <div className="eyebrow">
              Week {wk.n} · {rel}
            </div>
            <h2>
              {fmtRange(mon, sun)}, {wk.year}
              {perfect && (
                <span className="badge good">
                  <Sparkles size={11} /> Perfect week
                </span>
              )}
            </h2>
          </div>
          <div className="row-actions">
            <button className="icon-btn bordered" onClick={() => onMove(addDays(mon, -7))} aria-label="Previous week" title="Previous week">
              <ChevronLeft size={16} />
            </button>
            <button className="icon-btn bordered" onClick={() => onMove(addDays(mon, 7))} aria-label="Next week" title="Next week">
              <ChevronRight size={16} />
            </button>
            <button className="icon-btn bordered" onClick={onClose} aria-label="Close" title="Close (Esc)">
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="drawer-body">
          <label className="field">
            <span className="field-label">Week focus · shows on Today</span>
            <input value={entry.focus} maxLength={300} placeholder="What is this week about?" onChange={(e) => setField('focus', e.target.value)} />
          </label>

          <section className="field">
            <span className="field-label">To-dos for the week</span>
            <WeekTasks key={mon} mon={mon} current={today >= mon && today <= sun} />
          </section>

          {habits.length > 0 && (
            <section className="field">
              <span className="field-label">Habits this week</span>
              <table className="habit-grid">
                <thead>
                  <tr>
                    <th />
                    {days.map((d, i) => (
                      <th key={d} className={d === today ? 'today' : ''}>
                        {WEEKDAYS[i][0]}
                      </th>
                    ))}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {habits.map((h) => {
                    const n = countInWeek(h, mon);
                    return (
                      <tr key={h.id} className={`c-${h.color}`}>
                        <th title={h.name}>{h.name}</th>
                        {days.map((d) => {
                          const done = isDone(h, d);
                          return (
                            <td key={d}>
                              <button
                                className={`tick-box ${done ? 'on' : ''} ${d === today ? 'today' : ''}`}
                                disabled={d > today}
                                aria-pressed={done}
                                aria-label={`${h.name}, ${d}`}
                                title={d > today ? 'Not yet' : done ? 'Done · click to undo' : 'Mark done'}
                                onClick={() => toggle(h.id, d)}
                              >
                                {done && <Check size={15} strokeWidth={3} />}
                              </button>
                            </td>
                          );
                        })}
                        <td className={`count ${n >= h.target ? 'hit' : ''}`}>
                          {n}/{h.target}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}

          <section className="field">
            <span className="field-label">Plans and days</span>
            <div className="agenda">
              {days.map((d, i) => {
                const items = plans.filter((p) => p.start <= d && p.end >= d);
                return (
                  <div className="agenda-day" key={d}>
                    <div className={`date-chip ${d === today ? 'today' : ''}`}>
                      <small>{WEEKDAYS[i]}</small>
                      <b>{dayOf(d)}</b>
                    </div>
                    <div className="agenda-items">
                      {items.length === 0 ? (
                        <span className="faint">Nothing planned</span>
                      ) : (
                        items.map((p) => (
                          <div key={`${p.id}:${p.start}`} className="plan-row">
                            <DoneToggle plan={p} category={cat(p.categoryId)} day={d} />
                            <button className={`plan-pill c-${cat(p.categoryId)?.color ?? 'slate'} ${p.outcome ?? ''}`} onClick={() => openPlan({ id: p.id, on: p.start })}>
                              <span className="truncate">{p.title}</span>
                              <small>{isMultiDay(p) ? `${fmtRange(p.start, p.end)} · ${tickedDays(p)}/${planLength(p)} days` : cat(p.categoryId)?.name ?? ''}</small>
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                    <button className="icon-btn sm" onClick={() => openPlan({ start: d, end: d })} aria-label={`Add a plan on ${d}`} title="Add a plan on this day">
                      <Plus size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <label className="field">
            <span className="field-label">Notes</span>
            <textarea rows={5} value={entry.notes} placeholder="Wins, misses, reminders for this week" onChange={(e) => setField('notes', e.target.value)} />
          </label>
        </div>
      </aside>
    </div>,
    document.body
  );
}
