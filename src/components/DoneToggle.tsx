import { Check, X } from 'lucide-react';
import type { Category, Plan } from '../lib/types';
import { setPlanOutcome } from '../state/actions';
import { useStore } from '../state/store';

/**
 * One-click tracking for a plan (or one occurrence of a yearly plan):
 * planned → done → back to planned. A missed plan clears back to planned.
 */
export function DoneToggle({ plan, category, size = 22 }: { plan: Plan; category?: Category; size?: number }) {
  const { update, toast, undo } = useStore();
  const done = plan.outcome === 'done';
  const missed = plan.outcome === 'missed';
  const label = done ? `Mark “${plan.title}” as not done` : missed ? `Clear “${plan.title}” (marked as didn’t happen)` : `Mark “${plan.title}” as done`;
  return (
    <button
      type="button"
      className={`done-toggle c-${category?.color ?? 'slate'} ${done ? 'on' : ''} ${missed ? 'missed' : ''}`}
      style={{ width: size, height: size }}
      aria-pressed={done}
      aria-label={label}
      title={done ? 'Done · click to undo' : missed ? 'Didn’t happen · click to clear' : 'Mark done'}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        const next = done || missed ? null : 'done';
        update((d) => setPlanOutcome(d, plan.id, plan.start, next));
        if (next === 'done') toast(`Done: ${plan.title}`, { label: 'Undo', run: undo });
      }}
    >
      {done && <Check size={Math.round(size * 0.62)} strokeWidth={3} />}
      {missed && <X size={Math.round(size * 0.55)} strokeWidth={3} />}
    </button>
  );
}
