import { CalendarRange, Check, CircleDashed, Repeat, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { uid } from '../lib/data';
import { addDays, dayOf, daysBetween, fmtDay, fmtRange, isValidIso, WEEKDAYS, weekday } from '../lib/dates';
import type { Outcome, Plan } from '../lib/types';
import { setPlanOutcome } from '../state/actions';
import { useStore } from '../state/store';
import { useUI, type PlanTarget } from '../state/ui';
import { Modal } from './Modal';

export function PlanDialog({ target, onClose }: { target: PlanTarget; onClose: () => void }) {
  const { data, update, toast, undo } = useStore();
  const { today } = useUI();
  const existing = 'id' in target ? data.plans.find((p) => p.id === target.id) : undefined;
  const [draft, setDraft] = useState<Plan>(
    () =>
      existing ?? {
        id: uid(),
        title: 'title' in target ? target.title ?? '' : '',
        start: 'start' in target ? target.start : today,
        end: 'end' in target ? target.end : today,
        categoryId: data.categories.find((c) => !c.hidden)?.id ?? null,
        notes: '',
        outcome: null,
        repeat: 'none',
        createdAt: new Date().toISOString(),
      }
  );
  // The status shown is the clicked occurrence's: for a yearly plan, that year's.
  const on = 'id' in target ? target.on : undefined;
  const occYear = (on ?? draft.start).slice(0, 4);
  const [status, setStatus] = useState<Outcome>(() =>
    !existing ? null : existing.repeat === 'yearly' ? existing.outcomes?.[occYear] ?? (occYear === existing.start.slice(0, 4) ? existing.outcome : null) : existing.outcome
  );
  if ('id' in target && !existing) return null;

  const set = <K extends keyof Plan>(k: K, v: Plan[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const inRange = (d: string) => isValidIso(d) && d >= '1900' && d < '3000';
  const valid = inRange(draft.start) && inRange(draft.end);
  // Moving the start moves the whole plan, so a new date never stretches it by accident.
  const span = useRef(daysBetween(draft.start, draft.end));
  const setStart = (v: string) => setDraft((d) => ({ ...d, start: v, end: isValidIso(v) ? addDays(v, span.current) : d.end }));
  const setEnd = (v: string) => {
    if (isValidIso(v) && isValidIso(draft.start)) span.current = Math.max(0, daysBetween(draft.start, v));
    set('end', v);
  };
  const [start, end] = valid && draft.end < draft.start ? [draft.end, draft.start] : [draft.start, draft.end];
  const length = valid ? daysBetween(start, end) + 1 : 0;
  const ended = valid && end < today;
  // Multi-day plans can be ticked off day by day (for a yearly plan, this year's days).
  const occStart = draft.repeat === 'yearly' && on ? on : start;
  const dayList = valid && length > 1 && length <= 62 ? Array.from({ length }, (_, i) => addDays(occStart, i)) : [];
  const dayOn = (d: string) => status === 'done' || !!draft.ticks?.[d];
  const tickedCount = dayList.filter(dayOn).length;
  const toggleDay = (day: string) => {
    const ticks: Record<string, 1> = { ...(draft.ticks ?? {}) };
    if (status === 'done') for (const d of dayList) ticks[d] = 1;
    if (ticks[day]) delete ticks[day];
    else ticks[day] = 1;
    const n = dayList.filter((d) => ticks[d]).length;
    setDraft((x) => ({ ...x, ticks }));
    setStatus(n === dayList.length ? 'done' : status === 'missed' && n === 0 ? 'missed' : null);
  };

  const commit = () => {
    if (!valid) return;
    const plan: Plan = { ...draft, start, end, title: draft.title.trim() || 'Untitled plan' };
    // Keep only ticks that still fall inside the plan, and none on a one-day plan.
    const kept = Object.keys(plan.ticks ?? {}).filter((d) => start !== end && (plan.repeat === 'yearly' || (d >= start && d <= end)));
    if (kept.length) plan.ticks = Object.fromEntries(kept.map((d) => [d, 1 as const]));
    else delete plan.ticks;
    update((d) => {
      const i = d.plans.findIndex((p) => p.id === plan.id);
      if (i >= 0) d.plans[i] = plan;
      else d.plans.push(plan);
      setPlanOutcome(d, plan.id, plan.repeat === 'yearly' ? on ?? plan.start : undefined, status);
    });
    toast(existing ? 'Plan saved' : `Added “${plan.title}”`);
    onClose();
  };

  const remove = () => {
    update((d) => {
      d.plans = d.plans.filter((p) => p.id !== draft.id);
    });
    toast(`Deleted “${draft.title || 'plan'}”`, { label: 'Undo', run: undo });
    onClose();
  };

  const outcomes: { v: Outcome; label: string; icon: React.ReactNode }[] = [
    { v: null, label: ended ? 'Not marked' : 'Planned', icon: <CircleDashed size={13} /> },
    { v: 'done', label: 'Done', icon: <Check size={13} /> },
    { v: 'missed', label: 'Didn’t happen', icon: <X size={13} /> },
  ];

  return (
    <Modal
      title={existing ? 'Edit plan' : 'New plan'}
      subtitle={valid ? `${fmtRange(start, end)} · ${length} day${length === 1 ? '' : 's'}` : 'Pick both dates'}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button className="btn ghost danger-text" onClick={remove}>
              <Trash2 size={14} /> Delete
            </button>
          )}
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={commit} disabled={!valid}>
            {existing ? 'Save changes' : 'Add plan'}
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
      >
        <label className="field">
          <span className="field-label">Title</span>
          <input autoFocus value={draft.title} maxLength={200} placeholder="A trip, an exam, a launch, a birthday…" onChange={(e) => set('title', e.target.value)} />
        </label>
        <div className="grid-2">
          <label className="field">
            <span className="field-label">
              <CalendarRange size={13} /> Starts
            </span>
            <input type="date" value={draft.start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Ends</span>
            <input type="date" value={draft.end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <div className="field">
          <span className="field-label">Category</span>
          <div className="chips">
            {data.categories.map((c) => (
              <button
                type="button"
                key={c.id}
                className={`chip c-${c.color} ${draft.categoryId === c.id ? "picked" : ""}`}
                onClick={() => set('categoryId', draft.categoryId === c.id ? null : c.id)}
                aria-pressed={draft.categoryId === c.id}
              >
                <i className="dot" /> {c.name}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span className="field-label">Notes</span>
          <textarea rows={3} value={draft.notes} placeholder="Details, links, what to prepare…" onChange={(e) => set('notes', e.target.value)} />
        </label>
        <label className="check-row">
          <input type="checkbox" checked={draft.repeat === 'yearly'} onChange={(e) => set('repeat', e.target.checked ? 'yearly' : 'none')} />
          <Repeat size={15} className="faint" />
          <span>
            Repeats every year <span className="faint">· birthdays, anniversaries, festivals</span>
          </span>
        </label>
        <div className="field">
          <span className="field-label">Status{draft.repeat === 'yearly' && <span className="faint"> · for {occYear}</span>}</span>
          <div className="seg status-seg" role="radiogroup" aria-label="Status">
            {outcomes.map((o) => (
              <button type="button" role="radio" aria-checked={status === o.v} key={String(o.v)} className={`${status === o.v ? 'on' : ''} s-${o.v ?? 'planned'}`} onClick={() => setStatus(o.v)}>
                {o.icon}
                {o.label}
              </button>
            ))}
          </div>
        </div>
        {dayList.length > 0 && (
          <div className="field">
            <span className="field-label">
              Days ticked off · {tickedCount} of {dayList.length}
            </span>
            <div className="day-ticks" role="group" aria-label="Days ticked off">
              {dayList.map((d) => {
                const isOn = dayOn(d);
                return (
                  <button
                    type="button"
                    key={d}
                    className={`day-tick ${isOn ? 'on' : ''} ${d === today ? 'today' : ''}`}
                    aria-pressed={isOn}
                    aria-label={fmtDay(d)}
                    title={`${fmtDay(d)}${isOn ? ' · done' : ''}`}
                    onClick={() => toggleDay(d)}
                  >
                    <small>{WEEKDAYS[weekday(d)].slice(0, 2)}</small>
                    <b>{dayOf(d)}</b>
                    {isOn && <Check size={11} strokeWidth={3.5} />}
                  </button>
                );
              })}
            </div>
            <span className="field-hint">Tick the days you’ve done. The plan is marked done when every day is ticked.</span>
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
