import { Check, X } from 'lucide-react';
import { fmtDay } from '../lib/dates';
import { isDayTicked, isMultiDay } from '../lib/plans';
import type { Category, ISODate, Plan } from '../lib/types';
import { setPlanOutcome, togglePlanDay } from '../state/actions';
import { useStore } from '../state/store';

/**
 * One-click tracking for a plan (or one occurrence of a yearly plan).
 * With `day` on a multi-day plan, it ticks only that day; the plan becomes done once every day is
 * ticked. Otherwise it flips the whole plan: planned → done → back to planned (missed clears too).
 */
export function DoneToggle({ plan, category, size = 22, day }: { plan: Plan; category?: Category; size?: number; day?: ISODate }) {
  const { update, toast, undo } = useStore();
  const perDay = !!day && isMultiDay(plan) && day >= plan.start && day <= plan.end;
  const missed = plan.outcome === 'missed' && !(perDay && plan.ticks?.[day!]);
  const done = perDay ? isDayTicked(plan, day!) : plan.outcome === 'done';
  const what = perDay ? `${fmtDay(day!)} of “${plan.title}”` : `“${plan.title}”`;
  const label = done ? `Mark ${what} as not done` : missed ? `Clear ${what} (marked as didn’t happen)` : `Mark ${what} as done`;
  const title = perDay ? (done ? 'This day is done · click to undo' : 'Tick off this day') : done ? 'Done · click to undo' : missed ? 'Didn’t happen · click to clear' : 'Mark done';

  const click = () => {
    if (perDay) {
      let r: ReturnType<typeof togglePlanDay> = null;
      update((d) => {
        r = togglePlanDay(d, plan.id, plan.start, day!);
      });
      const res = r as ReturnType<typeof togglePlanDay>;
      if (res?.ticked) toast(res.n === res.len ? `Done: ${plan.title} · all ${res.len} days` : `${plan.title} · ${res.n} of ${res.len} days done`, { label: 'Undo', run: undo });
      return;
    }
    const next = done || missed ? null : 'done';
    update((d) => setPlanOutcome(d, plan.id, plan.start, next));
    if (next === 'done') toast(`Done: ${plan.title}`, { label: 'Undo', run: undo });
  };

  return (
    <button
      type="button"
      className={`done-toggle c-${category?.color ?? 'slate'} ${done ? 'on' : ''} ${missed ? 'missed' : ''} ${perDay ? 'per-day' : ''}`}
      style={{ width: size, height: size }}
      aria-pressed={done}
      aria-label={label}
      title={title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        click();
      }}
    >
      {done && <Check size={Math.round(size * 0.62)} strokeWidth={3} />}
      {missed && <X size={Math.round(size * 0.55)} strokeWidth={3} />}
    </button>
  );
}
