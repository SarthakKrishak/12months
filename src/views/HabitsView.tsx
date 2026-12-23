import { ColumnChart } from '../components/Charts';
import { weeklyConsistency } from '../lib/stats';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, ChevronDown, ChevronRight, Flame, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Confirm, Modal } from '../components/Modal';
import { uid } from '../lib/data';
import { fmtDay, fmtRange, isValidIso, MONTHS_SHORT, WEEKDAYS, weeksOfYear } from '../lib/dates';
import { activeOnDay, bestDayStreak, countInYear, isDone, perfectStats, streakOf, weekHit, weeksOnTarget } from '../lib/habits';
import { COLORS, type ColorName, type Habit } from '../lib/types';
import { habitMessage, toggleHabitDay } from '../state/actions';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

const targetLabel = (t: number) => (t === 7 ? 'Every day' : `${t}× a week`);

export function HabitsView() {
  const { data, update } = useStore();
  const { year, today } = useUI();
  const weeks = useMemo(() => weeksOfYear(year), [year]);
  const [name, setName] = useState('');
  const [target, setTarget] = useState(7);
  const [color, setColor] = useState<ColorName>(COLORS[(data.habits.length + 7) % COLORS.length]);
  const [showArchived, setShowArchived] = useState(false);
  const habits = [...data.habits].sort((a, b) => a.order - b.order);
  const active = habits.filter((h) => !h.archivedOn);
  const archived = habits.filter((h) => h.archivedOn);
  const perfect = useMemo(() => perfectStats(data.habits, weeks, today), [data.habits, weeks, today]);
  const consistency = useMemo(() => {
    const byMon = new Map(weeklyConsistency(data.habits, year, today).map((w) => [w.week.mon, w]));
    return weeks.map((week, i) => {
      const w = byMon.get(week.mon);
      const pct = w && w.active ? Math.round((w.hit / w.active) * 100) : 0;
      return {
        key: week.mon,
        tick: i === 0 || weeks[i - 1].month !== week.month ? MONTHS_SHORT[week.month] : '',
        title: `Week ${week.n} · ${fmtRange(week.mon, week.sun)}`,
        values: { rate: pct },
        muted: w?.inProgress,
        note: !w ? 'Still ahead' : !w.active ? 'No habits yet' : `${w.hit} of ${w.active} habits on target${w.inProgress ? ' · week in progress' : w.hit === w.active ? ' · perfect week' : ''}`,
        counted: !!w?.active,
      };
    });
  }, [data.habits, weeks, year, today]);
  const showTrend = active.length > 1 && consistency.filter((c) => c.counted).length > 1;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    update((d) => {
      d.habits.push({ id: uid(), name: n, color, target, startedOn: today, archivedOn: null, order: Math.max(0, ...d.habits.map((h) => h.order)) + 1, days: {} });
    });
    setName('');
    setColor(COLORS[(data.habits.length + 8) % COLORS.length]);
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Habits</h1>
          <p>Each habit has a weekly target. A perfect week is one where every habit hits its target. Click any past day in a heatmap to fix your log.</p>
        </div>
        <div className="stats-row">
          <Stat n={perfect.count} label="perfect weeks" good />
          <Stat n={perfect.current} label="current run" />
          <Stat n={perfect.best} label="best run" />
        </div>
      </div>

      <form className="card add-bar" onSubmit={add}>
        <input value={name} maxLength={80} placeholder="New habit: Gym, Read 20 min, Walk…" onChange={(e) => setName(e.target.value)} aria-label="Habit name" />
        <select value={target} onChange={(e) => setTarget(+e.target.value)} aria-label="Weekly target">
          {[7, 6, 5, 4, 3, 2, 1].map((t) => (
            <option key={t} value={t}>
              {targetLabel(t)}
            </option>
          ))}
        </select>
        <ColorPicker value={color} onChange={setColor} />
        <button className="btn primary" disabled={!name.trim()}>
          <Plus size={15} /> Add habit
        </button>
      </form>

      {showTrend && (
        <section className="card card-pad chart-card">
          <div className="chart-head">
            <h3>Weekly consistency</h3>
            <p>Share of your habits that hit their target each week. 100% is a perfect week; the current week is paler until it ends.</p>
          </div>
          <ColumnChart
            label={`Share of habits on target each week of ${year}`}
            series={[{ key: 'rate', name: 'of habits on target', cls: 's-rate' }]}
            max={100}
            ticks={[0, 50, 100]}
            fmt={(v) => `${v}%`}
            height={120}
            columns={consistency}
          />
        </section>
      )}

      {active.length === 0 && (
        <div className="card empty-state">
          <span className="icon-wrap">
            <Flame size={20} />
          </span>
          <h3>No habits yet</h3>
          <p className="muted">Start with one or two you really want to keep. You can tick them every day from the board.</p>
        </div>
      )}
      {active.map((h, i) => (
        <HabitCard key={h.id} habit={h} weeks={weeks} first={i === 0} last={i === active.length - 1} siblings={active} />
      ))}

      {archived.length > 0 && (
        <>
          <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setShowArchived((s) => !s)} aria-expanded={showArchived}>
            {showArchived ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Archived habits ({archived.length})
          </button>
          {showArchived && archived.map((h) => <HabitCard key={h.id} habit={h} weeks={weeks} first last siblings={archived} />)}
        </>
      )}
    </div>
  );
}

function Stat({ n, label, good }: { n: number | string; label: string; good?: boolean }) {
  return (
    <div className="stat">
      <b className={good ? 'good' : ''}>{n}</b>
      <small>{label}</small>
    </div>
  );
}

export function ColorPicker({ value, onChange }: { value: ColorName; onChange: (c: ColorName) => void }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Colour">
      {COLORS.map((c) => (
        <button type="button" key={c} role="radio" aria-checked={value === c} aria-label={c} title={c} className={`swatch c-${c} ${value === c ? 'on' : ''}`} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}

function HabitCard({ habit: h, weeks, first, last, siblings }: { habit: Habit; weeks: ReturnType<typeof weeksOfYear>; first: boolean; last: boolean; siblings: Habit[] }) {
  const { update, toast, undo } = useStore();
  const { today, year } = useUI();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  // On a phone the year is wider than the screen: open it at today, not at January.
  useLayoutEffect(() => {
    const box = scroller.current;
    const now = box?.querySelector('.hm.today');
    if (box) box.scrollLeft = now ? now.getBoundingClientRect().right - box.getBoundingClientRect().left + box.scrollLeft - box.clientWidth + 28 : 0;
  }, [year]);
  const s = streakOf(h, today);
  const onTarget = weeksOnTarget(h, weeks, today);
  const pct = onTarget.total ? Math.round((onTarget.hit / onTarget.total) * 100) : 0;

  const move = (dir: -1 | 1) =>
    update((d) => {
      const ids = siblings.map((x) => x.id);
      const i = ids.indexOf(h.id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      ids.forEach((id, k) => {
        const x = d.habits.find((y) => y.id === id);
        if (x) x.order = k;
      });
    });

  const toggle = (day: string) => {
    let nowDone = false;
    update((d) => {
      nowDone = toggleHabitDay(d, h.id, day);
    });
    if (nowDone) toast(habitMessage({ ...h, days: { ...h.days, [day]: 1 } }, day, today));
  };

  return (
    <section id={`habit-${h.id}`} className={`card habit-page-card c-${h.color} ${h.archivedOn ? 'archived' : ''}`}>
      <header className="habit-page-head">
        <i className="dot lg" />
        <div className="grow">
          <h3>{h.name}</h3>
          <small className="faint">
            {targetLabel(h.target)} · since {fmtDay(h.startedOn, false)}
            {h.archivedOn && ` · archived ${fmtDay(h.archivedOn, false)}`}
          </small>
        </div>
        <div className="stats-row sm">
          <Stat n={s.n} label={`${s.unit} streak`} />
          <Stat n={countInYear(h, year)} label={`in ${year}`} />
          <Stat n={`${pct}%`} label="weeks on target" />
          <Stat n={bestDayStreak(h)} label="best day run" />
        </div>
        <div className="row-actions">
          {!h.archivedOn && (
            <>
              <button className="icon-btn sm" disabled={first} onClick={() => move(-1)} title="Move up" aria-label="Move up">
                <ArrowUp size={15} />
              </button>
              <button className="icon-btn sm" disabled={last} onClick={() => move(1)} title="Move down" aria-label="Move down">
                <ArrowDown size={15} />
              </button>
            </>
          )}
          <button className="icon-btn sm" onClick={() => setEditing(true)} title="Edit" aria-label={`Edit ${h.name}`}>
            <Pencil size={15} />
          </button>
          <button
            className="icon-btn sm"
            title={h.archivedOn ? 'Restore' : 'Archive (keeps its history)'}
            aria-label={h.archivedOn ? `Restore ${h.name}` : `Archive ${h.name}`}
            onClick={() => {
              update((d) => {
                const x = d.habits.find((k) => k.id === h.id);
                if (x) x.archivedOn = x.archivedOn ? null : today;
              });
              toast(h.archivedOn ? `${h.name} is back` : `${h.name} archived. Its history is kept.`, { label: 'Undo', run: undo });
            }}
          >
            {h.archivedOn ? <ArchiveRestore size={15} /> : <Archive size={15} />}
          </button>
          <button className="icon-btn sm" onClick={() => setConfirmDelete(true)} title="Delete" aria-label={`Delete ${h.name}`}>
            <Trash2 size={15} />
          </button>
        </div>
      </header>

      <div className="heatmap-scroll" ref={scroller}>
        <div className="heatmap" style={{ gridTemplateColumns: `2.4em repeat(${weeks.length}, minmax(0, 1fr))` }}>
          <span />
          {weeks.map((w, i) => (
            <span key={w.mon} className="hm-month">
              {i === 0 || weeks[i - 1].month !== w.month ? MONTHS_SHORT[w.month] : ''}
            </span>
          ))}
          {WEEKDAYS.map((wd, r) => (
            <HeatRow key={wd} label={r % 2 === 0 ? wd : ''}>
              {weeks.map((w) => {
                const d = w.days[r];
                const done = isDone(h, d);
                const future = d > today;
                const inactive = !activeOnDay(h, d) && !done;
                return (
                  <button
                    key={d}
                    className={`hm ${done ? 'on' : ''} ${future ? 'future' : ''} ${inactive ? 'inactive' : ''} ${d === today ? 'today' : ''}`}
                    disabled={future}
                    title={`${fmtDay(d)}${done ? ' · done' : ''}`}
                    aria-label={`${h.name} ${d} ${done ? 'done' : 'not done'}`}
                    onClick={() => toggle(d)}
                  />
                );
              })}
            </HeatRow>
          ))}
          <span />
          {weeks.map((w) => (
            <span key={w.mon} className={`hm-week ${w.mon <= today && weekHit(h, w.mon) ? 'hit' : ''}`} title={`Week ${w.n}${weekHit(h, w.mon) ? ': on target' : ''}`} />
          ))}
        </div>
      </div>

      {editing && <HabitEditor habit={h} onClose={() => setEditing(false)} />}
      {confirmDelete && (
        <Confirm
          title={`Delete “${h.name}”?`}
          body={
            <p>
              This removes the habit and all {Object.keys(h.days).length} days you logged, in every year. To keep its history, archive it instead. You can still undo right after.
            </p>
          }
          confirmLabel="Delete habit"
          danger
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            update((d) => {
              d.habits = d.habits.filter((x) => x.id !== h.id);
            });
            toast(`Deleted ${h.name}`, { label: 'Undo', run: undo });
          }}
        />
      )}
    </section>
  );
}

function HeatRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="hm-label">{label}</span>
      {children}
    </>
  );
}

function HabitEditor({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  const { update } = useStore();
  const [d, setD] = useState({ name: habit.name, color: habit.color, target: habit.target, startedOn: habit.startedOn });
  const firstLog = Object.keys(habit.days).sort()[0];
  const save = () => {
    update((x) => {
      const h = x.habits.find((k) => k.id === habit.id);
      if (!h) return;
      h.name = d.name.trim() || h.name;
      h.color = d.color;
      h.target = d.target;
      if (isValidIso(d.startedOn)) h.startedOn = firstLog && firstLog < d.startedOn ? firstLog : d.startedOn;
    });
    onClose();
  };
  return (
    <Modal
      title="Edit habit"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={save}>
            Save changes
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="field">
          <span className="field-label">Name</span>
          <input autoFocus value={d.name} maxLength={80} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
        <div className="grid-2">
          <label className="field">
            <span className="field-label">Weekly target</span>
            <select value={d.target} onChange={(e) => setD({ ...d, target: +e.target.value })}>
              {[7, 6, 5, 4, 3, 2, 1].map((t) => (
                <option key={t} value={t}>
                  {targetLabel(t)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Started on</span>
            <input type="date" value={d.startedOn} onChange={(e) => setD({ ...d, startedOn: e.target.value })} />
          </label>
        </div>
        {firstLog && <span className="field-hint">The start can’t be later than your first check-in ({fmtDay(firstLog)}).</span>}
        <div className="field">
          <span className="field-label">Colour</span>
          <ColorPicker value={d.color} onChange={(c) => setD({ ...d, color: c })} />
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
