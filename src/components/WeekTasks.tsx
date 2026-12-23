import { CornerDownRight, Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { AppData, ISODate, Task } from '../lib/types';
import { addTask, carryTasks, openTasksBefore, tidyWeek } from '../state/actions';
import { useStore } from '../state/store';
import './capture.css';

/** The week's to-dos, on Today and in the week panel. Unfinished ones from past weeks come along in one click. */
export function WeekTasks({ mon, current }: { mon: ISODate; current: boolean }) {
  const { data, update, toast, undo } = useStore();
  const [text, setText] = useState('');
  const tasks = data.weeks[mon]?.tasks ?? [];
  const older = current ? openTasksBefore(data.weeks, mon).length : 0;

  const edit = (id: string, fn: (t: Task) => void, key?: string) =>
    update((d: AppData) => {
      const t = d.weeks[mon]?.tasks?.find((x) => x.id === id);
      if (t) fn(t);
    }, key);
  const remove = (t: Task) => {
    update((d) => {
      const w = d.weeks[mon];
      if (!w?.tasks) return;
      w.tasks = w.tasks.filter((x) => x.id !== t.id);
      if (!w.tasks.length) delete w.tasks;
      tidyWeek(d, mon);
    });
    toast('To-do deleted', { label: 'Undo', run: undo });
  };

  return (
    <div className="wt">
      {tasks.length > 0 && (
        <ul className="wt-list">
          {tasks.map((t) => (
            <li key={t.id} className={t.done ? 'done' : ''}>
              <input type="checkbox" checked={t.done} aria-label={`Done: ${t.text}`} onChange={() => edit(t.id, (x) => void (x.done = !x.done))} />
              <input
                className="ghost-input grow"
                value={t.text}
                maxLength={300}
                aria-label="To-do"
                onChange={(e) => edit(t.id, (x) => void (x.text = e.target.value), `task-${t.id}`)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
              <button className="icon-btn sm wt-del" onClick={() => remove(t)} aria-label={`Delete to-do: ${t.text}`} title="Delete">
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="add-inline"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (t) update((d) => addTask(d, mon, t));
          setText('');
        }}
      >
        <Plus size={14} />
        <input value={text} maxLength={300} placeholder={tasks.length ? 'Add another' : 'Three things worth finishing this week…'} aria-label="Add a to-do for the week" onChange={(e) => setText(e.target.value)} />
      </form>
      {older > 0 && (
        <button
          className="link"
          onClick={() => {
            update((d) => carryTasks(d, mon));
            toast(`Brought ${older} to-do${older === 1 ? '' : 's'} into this week`, { label: 'Undo', run: undo });
          }}
        >
          <CornerDownRight size={13} /> Bring {older} unfinished from earlier weeks
        </button>
      )}
    </div>
  );
}
