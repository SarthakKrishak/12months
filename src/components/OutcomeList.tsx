import { Check, X } from 'lucide-react';
import { fmtRange } from '../lib/dates';
import type { Plan } from '../lib/types';
import { setPlanOutcome } from '../state/actions';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import '../views/today.css';

/** Finished plans waiting for an answer: did it happen? */
export function OutcomeList({ plans }: { plans: Plan[] }) {
  const { data, update } = useStore();
  const { openPlan } = useUI();
  const colorOf = (p: Plan) => data.categories.find((c) => c.id === p.categoryId)?.color ?? 'slate';
  return (
    <ul className="t-outcomes">
      {plans.map((p) => (
        <li key={p.id} className={`c-${colorOf(p)}`}>
          <button className="t-outcome-main" onClick={() => openPlan({ id: p.id, on: p.start })}>
            <i className="dot" />
            <span className="truncate grow">{p.title}</span>
            <small className="faint">{fmtRange(p.start, p.end)}</small>
          </button>
          <button className="icon-btn sm t-yes" aria-label={`${p.title}: it happened`} title="It happened" onClick={() => update((d) => setPlanOutcome(d, p.id, p.start, 'done'))}>
            <Check size={15} />
          </button>
          <button className="icon-btn sm t-no" aria-label={`${p.title}: it didn’t happen`} title="It didn’t happen" onClick={() => update((d) => setPlanOutcome(d, p.id, p.start, 'missed'))}>
            <X size={15} />
          </button>
        </li>
      ))}
    </ul>
  );
}
