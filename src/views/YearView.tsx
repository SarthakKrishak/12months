import { CalendarRange, Eye, LayoutGrid, ListCollapse, Plus, Rows3 } from 'lucide-react';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { addDays, dayOf, daysBetween, daysInMonth, fmtDay, fmtRange, isoOf, MONTHS, weekday, yearOf, yearProgress } from '../lib/dates';
import { isDone } from '../lib/habits';
import { isMultiDay, layoutSpan, occurrences, planLength, tickedDays } from '../lib/plans';
import type { Category, Habit, ISODate, MonthReview, Plan } from '../lib/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { QuarterBoard } from './QuarterBoard';

type Sel = { a: ISODate; b: ISODate } | null;
const LETTERS = 'MTWTFSS';
const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;
/** Short plans get room for their label: the colour covers their real days, the text runs on into the next few. */
const LABEL_DAYS = 4;

export function YearView() {
  const { data, update } = useStore();
  const { year, today, openWeek, openPlan, spotlight, setSpotlight } = useUI();
  const [sel, setSel] = useState<Sel>(null);
  const selRef = useRef<Sel>(null);
  const moved = useRef(false);
  const layout = data.settings.yearLayout;
  const quarters = layout === 'quarters';

  const catById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const plans = useMemo(
    () => occurrences(data.plans, isoOf(year, 0, 1), isoOf(year, 11, 31)).filter((p) => !p.categoryId || !catById.get(p.categoryId)?.hidden),
    [data.plans, year, catById]
  );
  const habit = spotlight ? data.habits.find((h) => h.id === spotlight) ?? null : null;
  const prog = yearProgress(year, today);

  /* Drag across days to create a plan; a plain click opens that week. */
  const startDrag = useCallback(
    (day: ISODate, e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      moved.current = false;
      selRef.current = { a: day, b: day };
      setSel(selRef.current);
      const move = (ev: PointerEvent) => {
        const d = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-day]')?.dataset.day;
        const s = selRef.current;
        if (d && s && s.b !== d) {
          moved.current = true;
          selRef.current = { ...s, b: d };
          setSel(selRef.current);
        }
      };
      const end = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        const s = selRef.current;
        selRef.current = null;
        setSel(null);
        if (!s || ev.type !== 'pointerup') return;
        const [x, y] = s.a <= s.b ? [s.a, s.b] : [s.b, s.a];
        if (moved.current) openPlan({ start: x, end: y });
        else openWeek(addDays(x, -weekday(x)));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    },
    [openPlan, openWeek]
  );

  const setTheme = useCallback(
    (m: number, theme: string) =>
      update((d) => {
        const k = monthKey(year, m);
        (d.months[k] ??= { theme: '', rating: 0, highlight: '', notes: '' }).theme = theme;
      }, `month-theme-${monthKey(year, m)}`),
    [update, year]
  );

  const selFrom = sel ? (sel.a <= sel.b ? sel.a : sel.b) : '';
  const selTo = sel ? (sel.a <= sel.b ? sel.b : sel.a) : '';
  const cols = layout === 'weekday' ? 37 : 31;
  const maxLanes = data.settings.density === 'compact' ? 2 : data.settings.density === 'all' ? 99 : 4;
  const isThisYear = yearOf(today) === year;
  const defaultDay = isThisYear ? today : isoOf(year, 0, 1);

  return (
    <div className="main-inner" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header className="year-head">
        <div>
          <div className="eyebrow">{isThisYear ? 'This year' : year < yearOf(today) ? 'Looking back' : 'Looking ahead'}</div>
          <h1>
            {year} <em>at a glance</em>
          </h1>
        </div>
        <div className="year-meter" title={`${prog.label} · ${prog.sub}`}>
          <span className="tabular">{prog.label}</span>
          <div className="progress" role="progressbar" aria-valuenow={prog.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${prog.pct}% of ${year} gone`}>
            <i style={{ width: `${prog.pct}%` }} />
          </div>
          <span className="tabular">{prog.sub}</span>
        </div>
      </header>

      <div className="year-tools">
        <div className="seg" role="radiogroup" aria-label="Year layout">
          <button role="radio" aria-checked={quarters} className={quarters ? 'on' : ''} onClick={() => update((d) => void (d.settings.yearLayout = 'quarters'))} title="Week cards grouped by quarter, with quarter goals">
            <LayoutGrid size={14} /> Quarters
          </button>
          <button role="radio" aria-checked={!quarters} className={!quarters ? 'on' : ''} onClick={() => update((d) => void (d.settings.yearLayout = layout === 'date' ? 'date' : 'weekday'))} title="Every day of the year in 12 rows">
            <Rows3 size={14} /> Timeline
          </button>
        </div>
        {!quarters && (
          <>
            <label className="inline-select">
              <CalendarRange size={15} />
              <select value={layout} onChange={(e) => update((d) => void (d.settings.yearLayout = e.target.value as 'weekday' | 'date'))} aria-label="Align columns">
                <option value="weekday">Columns by weekday</option>
                <option value="date">Columns by date</option>
              </select>
            </label>
            <label className="inline-select">
              <ListCollapse size={15} />
              <select value={data.settings.density} onChange={(e) => update((d) => void (d.settings.density = e.target.value as typeof d.settings.density))} aria-label="Plans per month row">
                <option value="compact">Up to 2 per month</option>
                <option value="comfortable">Up to 4 per month</option>
                <option value="all">Show every plan</option>
              </select>
            </label>
          </>
        )}
        <label className="inline-select">
          <Eye size={15} />
          <select value={spotlight ?? ''} onChange={(e) => setSpotlight(e.target.value || null)} aria-label="Overlay a habit">
            <option value="">No habit overlay</option>
            {data.habits
              .filter((h) => !h.archivedOn)
              .map((h) => (
                <option key={h.id} value={h.id}>
                  Overlay · {h.name}
                </option>
              ))}
          </select>
        </label>
        <div className="chips" aria-label="Categories shown">
          {data.categories.map((c) => (
            <button
              key={c.id}
              className={`chip c-${c.color} ${c.hidden ? 'off' : 'on'}`}
              aria-pressed={!c.hidden}
              title={c.hidden ? `Show ${c.name}` : `Hide ${c.name}`}
              onClick={() =>
                update((d) => {
                  const x = d.categories.find((k) => k.id === c.id);
                  if (x) x.hidden = !x.hidden;
                })
              }
            >
              <i className="dot" />
              {c.name}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn primary" onClick={() => openPlan({ start: defaultDay, end: defaultDay })} title="New plan (N)">
          <Plus size={16} /> New plan
        </button>
      </div>

      {data.plans.length === 0 && (
        <div className="banner">
          <CalendarRange size={17} />
          <span className="grow">
            <b>Pin down the big rocks first:</b> trips, exams, launches, birthdays. Drag across days to add one, or click any day to open its week.
          </span>
        </div>
      )}

      {quarters ? (
        <QuarterBoard
          year={year}
          plans={plans}
          catById={catById}
          today={today}
          habit={habit}
          hideTitles={data.settings.hideTitles}
          selFrom={selFrom}
          selTo={selTo}
          onDayDown={startDrag}
          onOpenWeek={openWeek}
          onOpenPlan={openPlan}
        />
      ) : (
      <div className={`lc-wrap ${habit ? 'spot' : ''}`}>
        <div className="lc" style={{ ['--cols' as string]: cols }} role="grid" aria-label={`Year ${year}`}>
          <div className="lc-head" role="row">
            <span />
            {Array.from({ length: cols }, (_, i) =>
              layout === 'weekday' ? (
                <span key={i} className={i % 7 >= 5 ? 'we' : ''}>
                  {LETTERS[i % 7]}
                </span>
              ) : (
                <span key={i}>{i + 1}</span>
              )
            )}
          </div>
          {MONTHS.map((_, m) => (
            <MonthRow
              key={m}
              year={year}
              m={m}
              cols={cols}
              byWeekday={layout === 'weekday'}
              plans={plans}
              catById={catById}
              review={data.months[monthKey(year, m)]}
              today={today}
              habit={habit}
              hideTitles={data.settings.hideTitles}
              selFrom={selFrom}
              selTo={selTo}
              onDayDown={startDrag}
              onOpenPlan={openPlan}
              onOpenWeek={openWeek}
              onTheme={setTheme}
              maxLanes={maxLanes}
            />
          ))}
        </div>
      </div>
      )}

      {!quarters && (
      <div className="lc-legend">
        <span className="key">
          <i className="lg-ev" /> Planned
        </span>
        <span className="key">
          <i className="lg-ev done" /> ✓ Done
        </span>
        <span className="key">
          <i className="lg-ev missed" /> Didn’t happen
        </span>
        <span className="key">
          <i className="sw" style={{ background: 'var(--sun-soft)', boxShadow: 'inset 0 -2px 0 var(--sun)' }} /> Today
        </span>
        <span className="key">
          <i className="sw" style={{ background: 'var(--weekend)', border: '1px solid var(--border)' }} /> Weekend
        </span>
        <span className="key">
          ↻ marks plans that repeat every year
        </span>
        <span>Drag across days to add a plan · Click a day to open its week · “+N” marks more plans starting that day</span>
      </div>
      )}
    </div>
  );
}

interface RowProps {
  year: number;
  m: number;
  cols: number;
  byWeekday: boolean;
  plans: Plan[];
  catById: Map<string, Category>;
  review?: MonthReview;
  today: ISODate;
  habit: Habit | null;
  hideTitles: boolean;
  selFrom: ISODate;
  selTo: ISODate;
  /** Plans shown per row before the rest collapse into "+N" markers. */
  maxLanes: number;
  onDayDown?: (day: ISODate, e: React.PointerEvent) => void;
  onOpenPlan?: (t: { id: string; on?: ISODate }) => void;
  onOpenWeek?: (mon: ISODate) => void;
  onTheme?: (m: number, theme: string) => void;
}

/** One event laid out in a month row: where its label may run, and which days it really covers. */
interface Slot {
  plan: Plan;
  lane: number;
  /** Columns (0-based, inside the month) the element occupies, label room included. */
  from: number;
  to: number;
  /** Days the plan really covers in this month. */
  days: number;
  contL: boolean;
  contR: boolean;
}

export const MonthRow = memo(function MonthRow({
  year,
  m,
  cols,
  byWeekday,
  plans,
  catById,
  review,
  today,
  habit,
  hideTitles,
  selFrom,
  selTo,
  maxLanes,
  onDayDown,
  onOpenPlan,
  onOpenWeek,
  onTheme,
}: RowProps) {
  const first = isoOf(year, m, 1);
  const dim = daysInMonth(year, m);
  const last = isoOf(year, m, dim);
  const offset = byWeekday ? weekday(first) : 0;
  const [expanded, setExpanded] = useState(false);
  const lanesAllowed = expanded ? 99 : maxLanes;

  const { slots, hidden, lanes } = useMemo(() => {
    // Short plans reserve a few extra days so their label is readable; the line still covers only their real days.
    const orig = new Map<Plan, Plan>();
    const realDays = new Map<Plan, number>();
    const widened = plans
      .filter((p) => p.start <= last && p.end >= first)
      .map((p) => {
      const s0 = p.start < first ? first : p.start;
      const e0 = p.end > last ? last : p.end;
      const days = daysBetween(s0, e0) + 1;
      const end = addDays(s0, LABEL_DAYS - 1);
      // Real days stop at the month end; a short plan's label may run on into the empty columns after it.
      const w = days >= LABEL_DAYS ? { ...p, end: e0 } : { ...p, end };
      orig.set(w, p);
      realDays.set(w, days);
      return w;
    });
    const layout = layoutSpan(widened, first, Math.max(dim, cols - offset), lanesAllowed);
    const slots: Slot[] = layout.bars.map((b) => {
      const p = orig.get(b.plan) ?? b.plan;
      return { plan: p, lane: b.lane, from: b.from, to: b.to, days: realDays.get(b.plan) ?? b.to - b.from + 1, contL: p.start < first, contR: p.end > last };
    });
    // Hidden plans are pinned to the day they start (or the 1st, if they began earlier).
    const byDay = new Map<number, Plan[]>();
    for (const w of layout.overflow) {
      const p = orig.get(w) ?? w;
      const d = daysBetween(first, p.start < first ? first : p.start);
      byDay.set(d, [...(byDay.get(d) ?? []), p]);
    }
    // Markers closer than three days apart merge, so they never crowd each other.
    const hidden: [number, Plan[]][] = [];
    for (const [d, ps] of [...byDay.entries()].sort((x, y) => x[0] - y[0])) {
      const prev = hidden[hidden.length - 1];
      if (prev && d - prev[0] < 3) prev[1] = [...prev[1], ...ps];
      else hidden.push([d, ps]);
    }
    return { slots, hidden, lanes: layout.lanes };
  }, [plans, first, last, dim, cols, offset, lanesAllowed]);

  const [editing, setEditing] = useState(false);
  const theme = review?.theme ?? '';
  const now = today >= first && today <= last;
  const hiddenCount = hidden.reduce((n, [, ps]) => n + ps.length, 0);
  const openDay = (d: number) => {
    const iso = addDays(first, d);
    onOpenWeek?.(addDays(iso, -weekday(iso)));
  };

  return (
    <div className={`lc-row ${last < today ? 'past' : ''}`} role="row">
      <div className={`lc-month ${now ? 'now' : ''}`}>
        <b>{MONTHS[m]}</b>
        {editing && onTheme ? (
          <input
            autoFocus
            className="ghost-input"
            style={{ fontSize: 12, padding: '2px 4px' }}
            defaultValue={theme}
            maxLength={120}
            placeholder="Theme for the month"
            onBlur={(e) => {
              onTheme(m, e.target.value.trim());
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') setEditing(false);
            }}
            aria-label={`Theme for ${MONTHS[m]}`}
          />
        ) : (
          <button className="theme" onClick={() => onTheme && setEditing(true)} title={theme ? `Theme: ${theme}. Click to edit` : 'Add a theme for this month'} tabIndex={onTheme ? 0 : -1}>
            {theme || (onTheme ? '+ theme' : '')}
          </button>
        )}
        {onOpenWeek && (hiddenCount > 0 || expanded) && (
          <button className="month-more" onClick={() => setExpanded((x) => !x)} aria-expanded={expanded}>
            {expanded ? 'Show less' : `Show all · ${hiddenCount} more`}
          </button>
        )}
      </div>

      {Array.from({ length: cols }, (_, c) => {
        const day = c - offset + 1;
        const col = c + 2;
        if (day < 1 || day > dim) return <div key={c} className="lc-cell blank" style={{ gridColumn: col }} aria-hidden />;
        const d = isoOf(year, m, day);
        const wd = byWeekday ? c % 7 : weekday(d);
        const lit = habit && isDone(habit, d);
        const cls = [
          'lc-cell',
          wd >= 5 && 'we',
          d < today && 'past',
          d === today && 'today',
          selFrom && d >= selFrom && d <= selTo && 'sel',
          lit && `lit c-${habit.color}`,
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div
            key={c}
            role="gridcell"
            data-day={d}
            className={cls}
            style={{ gridColumn: col }}
            onPointerDown={onDayDown ? (e) => onDayDown(d, e) : undefined}
            title={fmtDay(d)}
            aria-label={fmtDay(d)}
          >
            <span className="d">{dayOf(d)}</span>
          </div>
        );
      })}

      <div className="lc-events" style={{ gridTemplateRows: `repeat(${Math.max(1, lanes)}, var(--lane-h))${hidden.length ? ' 22px' : ''}` }}>
        {slots.map((sl) => {
          const cat = sl.plan.categoryId ? catById.get(sl.plan.categoryId) : undefined;
          const span = sl.to - sl.from + 1;
          const oneDay = sl.days === 1 && !sl.contL && !sl.contR;
          const ticked = !sl.plan.outcome && isMultiDay(sl.plan) ? tickedDays(sl.plan) : 0;
          const cls = ['ev', `c-${cat?.color ?? 'slate'}`, oneDay && 'one', sl.contL && 'cl', sl.contR && 'cr', sl.plan.outcome === 'missed' && 'missed', sl.plan.outcome === 'done' && 'done', sl.plan.end < today && 'past']
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={`${sl.plan.id}:${sl.plan.start}`}
              className={cls}
              style={{
                gridColumn: `${offset + sl.from + 1} / ${offset + sl.to + 2}`,
                gridRow: sl.lane + 1,
                ['--real' as string]: `${(sl.days / span) * 100}%`,
                ['--day' as string]: `${100 / span}%`,
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onOpenPlan?.({ id: sl.plan.id, on: sl.plan.start })}
              title={`${sl.plan.title}\n${fmtRange(sl.plan.start, sl.plan.end)}${cat ? ` · ${cat.name}` : ''}${sl.plan.repeat === 'yearly' ? ' · every year' : ''}${
                sl.plan.outcome ? ` · ${sl.plan.outcome === 'done' ? 'happened' : 'didn’t happen'}` : ticked ? ` · ${ticked} of ${planLength(sl.plan)} days done` : ''
              }${sl.plan.notes ? `\n\n${sl.plan.notes}` : ''}`}
              tabIndex={onOpenPlan ? 0 : -1}
            >
              <span className="ev-label">
                {hideTitles ? cat?.name ?? '' : sl.plan.title}
                {sl.plan.repeat === 'yearly' && <span className="ev-rep"> ↻</span>}
                {ticked > 0 && <span className="ev-prog"> {ticked}/{planLength(sl.plan)}</span>}
              </span>
              <span className="ev-line" aria-hidden />
            </button>
          );
        })}
        {hidden.map(([d, ps]) => (
          <button
            key={d}
            className="ev-more"
            style={{ gridColumn: offset + d + 1, gridRow: Math.max(1, lanes) + 1 }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => openDay(d)}
            title={`${ps.length} more:\n${ps.map((p) => `• ${p.title} (${fmtRange(p.start, p.end)})`).join('\n')}`}
            aria-label={`${ps.length} more plan${ps.length === 1 ? '' : 's'} from ${fmtDay(addDays(first, d))}`}
            tabIndex={onOpenWeek ? 0 : -1}
          >
            +{ps.length}
          </button>
        ))}
      </div>
    </div>
  );
});

/** Read-only month rows for the welcome page preview. */
export function YearPreview({ year, months, plans, categories, today, reviews }: { year: number; months: number[]; plans: Plan[]; categories: Category[]; today: ISODate; reviews: Record<string, MonthReview> }) {
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const occ = useMemo(() => occurrences(plans, isoOf(year, 0, 1), isoOf(year, 11, 31)), [plans, year]);
  return (
    <div className="lc" style={{ ['--cols' as string]: 37, minWidth: 0, ['--label-w' as string]: '78px' }}>
      <div className="lc-head">
        <span />
        {Array.from({ length: 37 }, (_, i) => (
          <span key={i} className={i % 7 >= 5 ? 'we' : ''}>
            {LETTERS[i % 7]}
          </span>
        ))}
      </div>
      {months.map((m) => (
        <MonthRow key={m} year={year} m={m} cols={37} byWeekday plans={occ} catById={catById} review={reviews[monthKey(year, m)]} today={today} habit={null} hideTitles={false} selFrom="" selTo="" maxLanes={3} />
      ))}
    </div>
  );
}

