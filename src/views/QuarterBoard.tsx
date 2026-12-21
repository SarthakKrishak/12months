import { Check, Plus, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { uid } from '../lib/data';
import { fmtDay, fmtRange, MONTHS, MONTHS_SHORT, monthOf, quarterOfMonth, weeksOfYear, yearOf, type Week } from '../lib/dates';
import { isDone, perfectStats } from '../lib/habits';
import { isMultiDay, layoutSpan, overlaps, planLength, sortPlans, tickedDays } from '../lib/plans';
import type { Category, Habit, ISODate, Plan, Quarter, WeekEntry } from '../lib/types';
import { useStore } from '../state/store';
import './quarters.css';

export interface QuarterBoardProps {
  year: number;
  /** Already expanded with occurrences() for the year and filtered to visible categories. */
  plans: Plan[];
  catById: Map<string, Category>;
  today: ISODate;
  habit: Habit | null;
  hideTitles: boolean;
  selFrom: ISODate;
  selTo: ISODate;
  onDayDown: (day: ISODate, e: React.PointerEvent) => void;
  onOpenWeek: (mon: ISODate) => void;
  onOpenPlan: (t: { id: string; on?: ISODate }) => void;
}

const QUARTERS: { q: Exclude<Quarter, 0>; months: number[] }[] = [
  { q: 1, months: [0, 1, 2] },
  { q: 2, months: [3, 4, 5] },
  { q: 3, months: [6, 7, 8] },
  { q: 4, months: [9, 10, 11] },
];

const statusOf = (p: Plan) => {
  if (p.outcome === 'done') return 'done';
  if (p.outcome === 'missed') return 'didn’t happen';
  const n = isMultiDay(p) ? tickedDays(p) : 0;
  return n ? `${n} of ${planLength(p)} days done` : 'planned';
};

/** A planned multi-day bar fills in solid on the days already ticked off. */
function tickFill(p: Plan, days: ISODate[]): React.CSSProperties | undefined {
  if (p.outcome || !p.ticks || !days.some((d) => p.ticks![d])) return undefined;
  const w = 100 / days.length;
  const stops = days.map((d, i) => {
    const c = p.ticks![d] ? 'var(--c)' : 'color-mix(in srgb, var(--c) 45%, transparent)';
    return `${c} ${i * w}% ${(i + 1) * w}%`;
  });
  return { background: `linear-gradient(90deg, ${stops.join(', ')})` };
}

export function QuarterBoard(props: QuarterBoardProps) {
  const { data } = useStore();
  const { year, today } = props;
  const weeks = useMemo(() => weeksOfYear(year), [year]);
  const perfect = useMemo(() => perfectStats(data.habits, weeks, today), [data.habits, weeks, today]);
  const curQ = yearOf(today) === year ? quarterOfMonth(monthOf(today)) : 0;

  return (
    <div className={`qb-wrap ${props.habit ? "spot" : ""}`}>
      <div className="qb-grid">
        {[QUARTERS.slice(0, 2), QUARTERS.slice(2)].map((col, i) => (
          <div className="qb-col" key={i}>
            {col.map(({ q, months }) => (
              <QuarterSection key={q} q={q} months={months} now={curQ === q} weeks={weeks} perfectFlags={perfect.flags} weekEntries={data.weeks} {...props} />
            ))}
          </div>
        ))}
      </div>
      <div className="qb-legend" aria-label="Legend">
        <span>
          <i className="qb-key planned" /> Planned
        </span>
        <span>
          <i className="qb-key done" /> Done
        </span>
        <span>
          <i className="qb-key missed" /> Didn’t happen
        </span>
        <span>
          <i className="qb-key perfect" /> Perfect week
        </span>
      </div>
    </div>
  );
}

function QuarterSection({
  q,
  months,
  now,
  weeks,
  perfectFlags,
  weekEntries,
  ...props
}: QuarterBoardProps & { q: Exclude<Quarter, 0>; months: number[]; now: boolean; weeks: Week[]; perfectFlags: boolean[]; weekEntries: Record<ISODate, WeekEntry> }) {
  const { data } = useStore();
  const goals = data.goals.filter((g) => g.year === props.year && g.quarter === q).sort((a, b) => a.order - b.order);
  const done = goals.filter((g) => g.done).length;
  const qWeeks = weeks.filter((w) => months.includes(w.month));
  const perfectCount = qWeeks.filter((w) => perfectFlags[w.n - 1]).length;

  return (
    <section className={`qb-quarter ${now ? 'now' : ''}`} aria-label={`Quarter ${q}`}>
      <header className="qb-qhead">
        <h3 className="qb-qtitle">Q{q}</h3>
        <span className="qb-qmonths">
          {MONTHS_SHORT[months[0]]} – {MONTHS_SHORT[months[2]]}
        </span>
        {now && <span className="badge sun">Now</span>}
        <span className="qb-qstats">
          {goals.length > 0 && (
            <span>
              {done}/{goals.length} goals
            </span>
          )}
          {perfectCount > 0 && (
            <span className="qb-good">
              {perfectCount} perfect week{perfectCount === 1 ? '' : 's'}
            </span>
          )}
        </span>
      </header>

      {months.map((m) => (
        <div className="qb-month" key={m}>
          <div className="qb-mname" title={MONTHS[m]}>
            {MONTHS_SHORT[m]}
          </div>
          <div className="qb-weeks">
            {qWeeks
              .filter((w) => w.month === m)
              .map((w) => (
                <WeekCard key={w.mon} week={w} m={m} focus={weekEntries[w.mon]?.focus ?? ''} perfect={perfectFlags[w.n - 1] ?? false} {...props} />
              ))}
          </div>
        </div>
      ))}

      <QuarterGoals q={q} year={props.year} />
    </section>
  );
}

const WeekCard = memo(function WeekCard({
  week,
  m,
  focus,
  perfect,
  plans,
  catById,
  today,
  habit,
  hideTitles,
  selFrom,
  selTo,
  onDayDown,
  onOpenWeek,
  onOpenPlan,
}: QuarterBoardProps & { week: Week; m: number; focus: string; perfect: boolean }) {
  const inWeek = useMemo(() => sortPlans(plans.filter((p) => overlaps(p, week.mon, week.sun))), [plans, week.mon, week.sun]);
  const layout = useMemo(() => layoutSpan(inWeek, week.mon, 7, 3), [inWeek, week.mon]);
  const current = today >= week.mon && today <= week.sun;
  const range = fmtRange(week.mon, week.sun);
  const open = () => onOpenWeek(week.mon);
  const firstCat = inWeek[0]?.categoryId ? catById.get(inWeek[0].categoryId) : undefined;
  const focusText = focus.trim();
  const label = focusText || (inWeek[0] ? (hideTitles ? firstCat?.name ?? '' : inWeek[0].title) : '');
  const extra = inWeek.length > 1 ? inWeek.length - 1 : 0;
  const ariaOpen = `Open week ${week.n}, ${range}, ${inWeek.length} plan${inWeek.length === 1 ? '' : 's'}`;

  return (
    <div className={`qb-card ${current ? 'current' : ''} ${perfect ? 'perfect' : ''}`}>
      <div className="qb-top">
        <button className="qb-wk" onClick={open} aria-label={ariaOpen} title={`Week ${week.n}: ${range}`}>
          W{week.n}
          {current && <span className="qb-now">NOW</span>}
          {perfect && <Check size={12} strokeWidth={3} className="qb-perfect" aria-label="Perfect week" />}
        </button>
        {layout.overflow.length > 0 && (
          <button
            className="qb-more"
            onClick={open}
            aria-label={`${layout.overflow.length} more plan${layout.overflow.length === 1 ? '' : 's'} in week ${week.n}`}
            title={layout.overflow.map((p) => `${p.title} (${fmtRange(p.start, p.end)})`).join('\n')}
          >
            +{layout.overflow.length}
          </button>
        )}
      </div>

      <div className="qb-days">
        {week.days.map((d, i) => {
          const cls = [
            'qb-day',
            i >= 5 && 'we',
            monthOf(d) !== m && 'other',
            d === today && 'today',
            selFrom && d >= selFrom && d <= selTo && 'sel',
            habit && isDone(habit, d) && `lit c-${habit.color}`,
          ]
            .filter(Boolean)
            .join(' ');
          return <div key={d} data-day={d} className={cls} style={{ gridColumn: i + 1 }} onPointerDown={(e) => onDayDown(d, e)} title={fmtDay(d)} aria-label={fmtDay(d)} />;
        })}
        <div className="qb-bars">
          {layout.bars.map((b) => {
            const cat = b.plan.categoryId ? catById.get(b.plan.categoryId) : undefined;
            const status = b.plan.outcome === 'done' ? 'done' : b.plan.outcome === 'missed' ? 'missed' : 'planned';
            return (
              <button
                key={`${b.plan.id}:${b.plan.start}`}
                className={`qb-bar ${status} c-${cat?.color ?? 'slate'} ${b.contL ? 'cl' : ''} ${b.contR ? 'cr' : ''}`}
                style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.lane + 1, ...tickFill(b.plan, week.days.slice(b.from, b.to + 1)) }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onOpenPlan({ id: b.plan.id, on: b.plan.start })}
                title={`${b.plan.title}\n${fmtRange(b.plan.start, b.plan.end)}${cat ? ` · ${cat.name}` : ''} · ${statusOf(b.plan)}`}
                aria-label={`${b.plan.title}, ${fmtRange(b.plan.start, b.plan.end)}, ${statusOf(b.plan)}`}
              />
            );
          })}
        </div>
      </div>

      <button className={`qb-label ${focusText ? 'focus' : ''}`} onClick={open} tabIndex={-1} aria-hidden>
        <span className="qb-label-text">{label || '\u00a0'}</span>
        {!focusText && extra > 0 && <span className="qb-label-extra"> +{extra}</span>}
      </button>
    </div>
  );
});

function QuarterGoals({ q, year }: { q: Exclude<Quarter, 0>; year: number }) {
  const { data, update, toast, undo } = useStore();
  const [text, setText] = useState('');
  const goals = data.goals.filter((g) => g.year === year && g.quarter === q).sort((a, b) => a.order - b.order);

  return (
    <div className="qb-goals">
      <div className="qb-goals-title">Q{q} goals</div>
      {goals.map((g) => (
        <div className="qb-goal-row" key={g.id}>
        <button
          className={`qb-goal ${g.done ? 'done' : ''}`}
          aria-pressed={g.done}
          aria-label={`${g.done ? 'Mark not done' : 'Mark done'}: ${g.text}`}
          onClick={() =>
            update((d) => {
              const x = d.goals.find((k) => k.id === g.id);
              if (x) {
                x.done = !x.done;
                x.progress = x.done ? 100 : Math.min(x.progress, 90);
              }
            })
          }
        >
          <i className="qb-tick">{g.done && <Check size={10} strokeWidth={3.5} />}</i>
          <span>{g.text}</span>
        </button>
        <button
          className="qb-goal-del"
          aria-label={`Remove goal: ${g.text}`}
          title="Remove goal"
          onClick={() => {
            update((d) => {
              d.goals = d.goals.filter((x) => x.id !== g.id);
            });
            toast('Goal removed', { label: 'Undo', run: undo });
          }}
        >
          <X size={14} />
        </button>
        </div>
      ))}
      <form
        className="qb-add"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          update((d) => {
            d.goals.push({ id: uid(), year, quarter: q, text: t, done: false, progress: 0, notes: '', milestones: [], order: Date.now(), createdAt: new Date().toISOString() });
          });
          setText('');
        }}
      >
        <Plus size={13} />
        <input value={text} maxLength={500} placeholder={`Add a Q${q} goal`} onChange={(e) => setText(e.target.value)} aria-label={`Add a Q${q} goal`} />
      </form>
    </div>
  );
}
