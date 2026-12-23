import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { fmtRange, yearOf } from '../lib/dates';
import { parseQuickPlan, type QuickPlan } from '../lib/quickadd';
import type { Category, ISODate } from '../lib/types';
import { addPlan } from '../state/actions';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import './capture.css';

/** "Jan 12 – 16, 2027 · Travel · every year": what a typed line was understood as. */
export function describeQuick(p: QuickPlan, categories: Category[], today: ISODate) {
  const cat = categories.find((c) => c.id === p.categoryId)?.name;
  const year = yearOf(p.start) === yearOf(p.end) && yearOf(p.start) !== yearOf(today) ? `, ${yearOf(p.start)}` : '';
  return [`${fmtRange(p.start, p.end)}${year}`, cat, p.repeat === 'yearly' && 'every year'].filter(Boolean).join(' · ');
}

/** One line to add a plan: title and date in plain words. Without a date, Enter opens the full form. */
export function QuickAdd() {
  const { data, update, toast, undo } = useStore();
  const { today, openPlan } = useUI();
  const [text, setText] = useState('');
  const parsed = parseQuickPlan(text, today, data.categories);
  return (
    <form
      className="qa"
      onSubmit={(e) => {
        e.preventDefault();
        const title = text.trim();
        if (!title) return;
        if (parsed) {
          update((d) => addPlan(d, parsed));
          toast(`Added “${parsed.title}”`, { label: 'Undo', run: undo });
        } else openPlan({ start: today, end: today, title });
        setText('');
      }}
    >
      <div className="qa-box">
        <CalendarPlus size={15} />
        <input value={text} maxLength={300} placeholder="Goa trip 12–16 Jan #travel" aria-label="Add a plan in one line" onChange={(e) => setText(e.target.value)} />
        {text.trim() && (
          <button className="btn xs" type="submit">
            {parsed ? 'Add' : 'Pick a date…'}
          </button>
        )}
      </div>
      {parsed && (
        <small className="faint" role="status">
          {parsed.title} · {describeQuick(parsed, data.categories, today)}
        </small>
      )}
    </form>
  );
}
