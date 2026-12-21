import { ArrowRight, ChevronDown, ChevronRight, Flag, Mountain, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { uid } from '../lib/data';
import { monthOf, quarterOfMonth, yearOf } from '../lib/dates';
import { goalProgress } from '../lib/goals';
import type { Goal, Quarter } from '../lib/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

const QUARTERS: { q: Quarter; label: string; months: string }[] = [
  { q: 1, label: 'Q1', months: 'Jan – Mar' },
  { q: 2, label: 'Q2', months: 'Apr – Jun' },
  { q: 3, label: 'Q3', months: 'Jul – Sep' },
  { q: 4, label: 'Q4', months: 'Oct – Dec' },
];

export function GoalsView() {
  const { data, update, toast, undo } = useStore();
  const { year, today } = useUI();
  const goals = data.goals.filter((g) => g.year === year).sort((a, b) => a.order - b.order);
  const yearGoals = goals.filter((g) => g.quarter === 0);
  const currentQ = yearOf(today) === year ? quarterOfMonth(monthOf(today)) : 0;
  const done = goals.filter((g) => g.done).length;
  const avg = yearGoals.length ? Math.round(yearGoals.reduce((n, g) => n + goalProgress(g), 0) / yearGoals.length) : 0;
  const yearOver = yearOf(today) > year;

  const add = (quarter: Quarter, text: string) =>
    update((d) => {
      d.goals.push({ id: uid(), year, quarter, text, done: false, progress: 0, notes: '', milestones: [], order: Date.now(), createdAt: new Date().toISOString() });
    });

  const carryOver = (q: Quarter) => {
    const open = goals.filter((g) => g.quarter === q && !g.done);
    if (!open.length) return;
    const [ny, nq] = q === 4 ? [year + 1, 1 as Quarter] : [year, (q + 1) as Quarter];
    const ids = new Set(open.map((o) => o.id));
    update((d) => {
      d.goals.forEach((g, i) => {
        if (ids.has(g.id)) Object.assign(g, { year: ny, quarter: nq, order: Date.now() + i });
      });
    });
    toast(`Moved ${open.length} open goal${open.length > 1 ? 's' : ''} to Q${nq}${ny !== year ? ` ${ny}` : ''}`, { label: 'Undo', run: undo });
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Goals for {year}</h1>
          <p>A few big goals for the year, then three to five concrete goals for each quarter. The current quarter is outlined.</p>
        </div>
        <div className="stats-row">
          <div className="stat">
            <b className="good">
              {done}/{goals.length}
            </b>
            <small>goals done</small>
          </div>
          <div className="stat">
            <b>{avg}%</b>
            <small>big-goal progress</small>
          </div>
        </div>
      </div>

      <section className="card card-pad">
        <div className="card-head">
          <h2>
            <Mountain size={16} /> Big goals for the year
          </h2>
        </div>
        {yearGoals.length === 0 && <p className="empty">What would make {year} a great year? Add two or three.</p>}
        <ul className="goal-list">
          {yearGoals.map((g) => (
            <GoalItem key={g.id} goal={g} showProgress />
          ))}
        </ul>
        <AddGoal placeholder="Run a half marathon · Ship my side project · Save ₹2L…" onAdd={(t) => add(0, t)} />
      </section>

      <div className="quarters">
        {QUARTERS.map(({ q, label, months }) => {
          const list = goals.filter((g) => g.quarter === q);
          const open = list.filter((g) => !g.done).length;
          const past = yearOver || (currentQ !== 0 && q < currentQ);
          return (
            <section key={q} className={`card quarter ${currentQ === q ? 'now' : ''}`}>
              <div className="card-head" style={{ marginBottom: 4 }}>
                <h3>
                  {label} <span className="faint" style={{ fontWeight: 500 }}>{months}</span>
                </h3>
                {currentQ === q ? <span className="badge now">NOW</span> : <small className="faint">{list.length ? `${list.length - open}/${list.length}` : ''}</small>}
              </div>
              <ul className="goal-list">
                {list.map((g) => (
                  <GoalItem key={g.id} goal={g} />
                ))}
              </ul>
              <AddGoal placeholder={`Add a ${label} goal`} onAdd={(t) => add(q, t)} />
              {open > 0 && past && (
                <button className="link" style={{ marginTop: 4 }} onClick={() => carryOver(q)}>
                  Move {open} unfinished to {q === 4 ? year + 1 : `Q${q + 1}`} <ArrowRight size={12} />
                </button>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function AddGoal({ placeholder, onAdd }: { placeholder: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <form
      className="add-inline"
      style={{ marginTop: 6 }}
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (t) onAdd(t);
        setText('');
      }}
    >
      <Plus size={14} />
      <input value={text} maxLength={500} placeholder={placeholder} onChange={(e) => setText(e.target.value)} aria-label={placeholder} />
    </form>
  );
}

function GoalItem({ goal: g, showProgress }: { goal: Goal; showProgress?: boolean }) {
  const { update, toast, undo } = useStore();
  const [open, setOpen] = useState(false);
  const edit = (fn: (x: Goal) => void, key?: string) =>
    update((d) => {
      const x = d.goals.find((k) => k.id === g.id);
      if (x) fn(x);
    }, key);
  const remove = () => {
    update((d) => {
      d.goals = d.goals.filter((x) => x.id !== g.id);
    });
    toast('Goal deleted', { label: 'Undo', run: undo });
  };

  return (
    <li className={`goal ${g.done ? 'done' : ''}`}>
      <div className="goal-row">
        <input
          type="checkbox"
          checked={g.done}
          aria-label={`Done: ${g.text}`}
          onChange={() =>
            edit((x) => {
              x.done = !x.done;
              x.progress = x.done ? 100 : Math.min(x.progress, 90);
            })
          }
        />
        <input className="ghost-input goal-text" value={g.text} maxLength={500} onChange={(e) => edit((x) => void (x.text = e.target.value), `goal-${g.id}`)} aria-label="Goal" />
        <button className="icon-btn sm goal-del" onClick={remove} title="Delete goal" aria-label={`Delete goal: ${g.text}`}>
          <Trash2 size={14} />
        </button>
        <button className="icon-btn sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} title="Details" aria-label="Details">
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>
      </div>
      {showProgress &&
        (g.milestones.length ? (
          <div className="goal-progress" title="Progress follows the milestones">
            <div className="progress grow">
              <i style={{ width: `${goalProgress(g)}%` }} />
            </div>
            <small>{goalProgress(g)}%</small>
          </div>
        ) : (
          <div className="goal-progress">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={g.progress}
              aria-label="Progress"
              onChange={(e) =>
                edit((x) => {
                  x.progress = +e.target.value;
                  x.done = x.progress === 100;
                }, `goal-progress-${g.id}`)
              }
            />
            <small>{g.progress}%</small>
          </div>
        ))}
      {showProgress && g.milestones.length > 0 && !open && (
        <p className="faint" style={{ fontSize: 12.5, padding: '0 0 8px 32px', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Flag size={12} /> {g.milestones.filter((m) => m.done).length} of {g.milestones.length} milestones
          {g.milestones.find((m) => !m.done) && <> · next: {g.milestones.find((m) => !m.done)!.text}</>}
        </p>
      )}
      {open && (
        <div className="goal-details">
          <Milestones goal={g} edit={edit} />
          <textarea rows={3} value={g.notes} placeholder="Why it matters, how you’ll measure it, the next step…" onChange={(e) => edit((x) => void (x.notes = e.target.value), `goal-notes-${g.id}`)} />
          <div className="row-actions">
            <label className="inline-select">
              Move to
              <select value={g.quarter} onChange={(e) => edit((x) => void (x.quarter = +e.target.value as Quarter))}>
                <option value={0}>Whole year</option>
                {[1, 2, 3, 4].map((q) => (
                  <option key={q} value={q}>
                    Q{q}
                  </option>
                ))}
              </select>
            </label>
            <span className="spacer" />
            <button className="btn sm ghost danger-text" onClick={remove}>
              <Trash2 size={14} /> Delete
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function Milestones({ goal: g, edit }: { goal: Goal; edit: (fn: (x: Goal) => void, key?: string) => void }) {
  const [text, setText] = useState('');
  const sync = (x: Goal) => {
    if (x.milestones.length) x.done = x.milestones.every((m) => m.done);
  };
  return (
    <div className="field">
      <span className="field-label">
        <Flag size={13} /> Milestones {g.milestones.length > 0 && <span className="faint">· progress follows these</span>}
      </span>
      <ul className="milestones">
        {g.milestones.map((m) => (
          <li key={m.id} className={m.done ? 'done' : ''}>
            <input
              type="checkbox"
              checked={m.done}
              aria-label={`Milestone done: ${m.text}`}
              onChange={() =>
                edit((x) => {
                  const k = x.milestones.find((y) => y.id === m.id);
                  if (k) k.done = !k.done;
                  sync(x);
                })
              }
            />
            <input className="ghost-input grow" value={m.text} maxLength={300} aria-label="Milestone" onChange={(e) => edit((x) => {
              const k = x.milestones.find((y) => y.id === m.id);
              if (k) k.text = e.target.value;
            }, `ms-${m.id}`)} />
            <button className="icon-btn sm" aria-label="Remove milestone" onClick={() => edit((x) => {
              x.milestones = x.milestones.filter((y) => y.id !== m.id);
              sync(x);
            })}>
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="add-inline"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          edit((x) => {
            x.milestones.push({ id: uid(), text: t, done: false });
            x.done = false;
          });
          setText('');
        }}
      >
        <Plus size={14} />
        <input value={text} maxLength={300} placeholder="Add a milestone (the next concrete step)" onChange={(e) => setText(e.target.value)} aria-label="Add a milestone" />
      </form>
    </div>
  );
}
