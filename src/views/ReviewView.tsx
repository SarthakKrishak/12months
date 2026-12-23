import { ArrowRight, ClipboardCopy, Printer, Star } from 'lucide-react';
import { useMemo } from 'react';
import { OutcomeList } from '../components/OutcomeList';
import { ColumnChart, RankedBars, type Series } from '../components/Charts';
import { daysBetween, fmtRange, isoOf, MONTHS, MONTHS_SHORT, weeksOfYear } from '../lib/dates';
import { countInYear, perfectStats } from '../lib/habits';
import { needsOutcome, occurrences, overlaps, sortPlans } from '../lib/plans';
import { daysByCategory, habitConsistencyByMonth, outcomesByMonth } from '../lib/stats';
import type { AppData, MonthReview, YearReview } from '../lib/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

export const PROMPTS: { id: string; q: string; hint: string }[] = [
  { id: 'highlights', q: 'Best moments of the year', hint: 'The days you would happily live again.' },
  { id: 'proud', q: 'What am I most proud of?', hint: 'Big or small: shipped, finished, survived, started.' },
  { id: 'learned', q: 'What did I learn?', hint: 'Skills, lessons, things about yourself.' },
  { id: 'hard', q: 'What was hard, and how did I handle it?', hint: 'Be honest, be kind.' },
  { id: 'stop', q: 'What will I stop doing?', hint: 'Habits, commitments, people-pleasing…' },
  { id: 'grateful', q: 'Who and what am I grateful for?', hint: '' },
  { id: 'next', q: 'Three things for next year', hint: 'These make a good start for next year’s big goals.' },
];

const OUTCOME_SERIES: Series[] = [
  { key: 'done', name: 'Happened', cls: 's-done' },
  { key: 'missed', name: 'Didn’t happen', cls: 's-missed' },
  { key: 'unmarked', name: 'Not marked', cls: 's-unmarked' },
  { key: 'ahead', name: 'Still ahead', cls: 's-ahead' },
];
const RATE_SERIES: Series[] = [{ key: 'rate', name: 'of weekly targets hit', cls: 's-rate' }];

/** A round top for a count axis, with at most four gridlines. */
export function niceScale(top: number) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const step = steps.find((s) => top / s <= 4) ?? Math.ceil(top / 4);
  const max = Math.max(step, Math.ceil(top / step) * step);
  return { max, ticks: Array.from({ length: max / step + 1 }, (_, i) => i * step) };
}

const EMPTY_MONTH: MonthReview = { theme: '', rating: 0, highlight: '', notes: '' };
const EMPTY_YEAR: YearReview = { word: '', rating: 0, answers: {} };

export function yearStats(data: AppData, year: number, today: string) {
  const from = isoOf(year, 0, 1);
  const to = isoOf(year, 11, 31);
  const plans = occurrences(data.plans, from, to);
  const days = new Set<string>();
  for (const p of plans) {
    const a = p.start < from ? from : p.start;
    const b = p.end > to ? to : p.end;
    for (let i = 0; i <= daysBetween(a, b) && i < 400; i++) days.add(String(i + daysBetween(from, a)));
  }
  const goals = data.goals.filter((g) => g.year === year);
  const weeks = weeksOfYear(year);
  const perfect = perfectStats(data.habits, weeks, today);
  const checkins = data.habits.reduce((n, h) => n + countInYear(h, year), 0);
  const byMonth = Array.from({ length: 12 }, (_, m) => plans.filter((p) => overlaps(p, isoOf(year, m, 1), isoOf(year, m, 31))).length);
  const busiest = byMonth.indexOf(Math.max(...byMonth));
  return {
    plans: plans.length,
    done: plans.filter((p) => p.outcome === 'done').length,
    missed: plans.filter((p) => p.outcome === 'missed').length,
    undecided: sortPlans(plans.filter((p) => needsOutcome(p, today))),
    plannedDays: days.size,
    goals: goals.length,
    goalsDone: goals.filter((g) => g.done).length,
    checkins,
    perfect,
    busiest: byMonth[busiest] > 0 ? MONTHS[busiest] : '–',
  };
}

export function ReviewView() {
  const { data, update, toast } = useStore();
  const { year, today, setYear, setView, openPlan } = useUI();
  const stats = useMemo(() => yearStats(data, year, today), [data, year, today]);
  const review = data.years[year] ?? EMPTY_YEAR;
  const cat = (id: string | null) => data.categories.find((c) => c.id === id);
  const charts = useMemo(() => {
    const outcomes = outcomesByMonth(data, year, today);
    const habitMonths = habitConsistencyByMonth(data.habits, year, today);
    const cats = daysByCategory(data, year);
    return { outcomes, habitMonths, cats, scale: niceScale(Math.max(1, ...outcomes.map((o) => o.done + o.missed + o.unmarked + o.ahead))) };
  }, [data, year, today]);
  const hasHabitData = charts.habitMonths.some((m) => m.total > 0);

  const setYearField = (fn: (r: YearReview) => void, key: string) =>
    update((d) => {
      fn((d.years[year] ??= { word: '', rating: 0, answers: {} }));
    }, key);
  const setMonth = (m: number, fn: (r: MonthReview) => void, key?: string) =>
    update((d) => {
      fn((d.months[`${year}-${String(m + 1).padStart(2, '0')}`] ??= { ...EMPTY_MONTH }));
    }, key);

  const copyText = async () => {
    const lines = [`# My ${year}`, ''];
    if (review.word) lines.push(`Word of the year: **${review.word}**`);
    if (review.rating) lines.push(`Rating: ${review.rating}/10`);
    lines.push(
      '',
      `- ${stats.plans} plans (${stats.done} happened, ${stats.missed} didn’t)`,
      `- ${stats.goalsDone} of ${stats.goals} goals done`,
      `- ${stats.checkins} habit check-ins, ${stats.perfect.count} perfect weeks`,
      ''
    );
    for (const p of PROMPTS) if (review.answers[p.id]?.trim()) lines.push(`## ${p.q}`, review.answers[p.id].trim(), '');
    lines.push('## Month by month');
    MONTHS.forEach((name, m) => {
      const r = data.months[`${year}-${String(m + 1).padStart(2, '0')}`];
      if (r && (r.highlight || r.notes || r.rating)) lines.push(`- **${name}**${r.rating ? ` (${'★'.repeat(r.rating)})` : ''}: ${[r.highlight, r.notes].filter(Boolean).join(' · ')}`);
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast('Review copied as text');
    } catch {
      toast('Could not reach the clipboard');
    }
  };

  return (
    <div className="page review">
      <div className="page-head">
        <div>
          <h1>{year} in review</h1>
          <p>Look back month by month, then answer a few questions. It takes twenty minutes and is worth it.</p>
        </div>
        <div className="row-actions no-print">
          <button className="btn" onClick={copyText}>
            <ClipboardCopy size={14} /> Copy as text
          </button>
          <button className="btn" onClick={() => window.print()}>
            <Printer size={14} /> Print / PDF
          </button>
          <button
            className="btn primary"
            onClick={() => {
              setYear(year + 1);
              setView('goals');
            }}
          >
            Plan {year + 1} <ArrowRight size={15} />
          </button>
        </div>
      </div>

      <section className="numbers">
        <Num n={stats.plans} label="plans" />
        <Num n={stats.done} label="happened" good />
        <Num n={stats.missed} label="didn’t happen" />
        <Num n={stats.plannedDays} label="days with plans" />
        <Num n={`${stats.goalsDone}/${stats.goals}`} label="goals done" good />
        <Num n={stats.checkins} label="habit check-ins" />
        <Num n={stats.perfect.count} label="perfect weeks" good />
        <Num n={stats.busiest} label="busiest month" />
      </section>
      {stats.undecided.length > 0 && (
        <section className="card card-pad no-print">
          <div className="card-head">
            <h2>Did it happen?</h2>
            <span className="badge">{stats.undecided.length} to mark</span>
          </div>
          <OutcomeList plans={stats.undecided} />
        </section>
      )}

      {(stats.plans > 0 || hasHabitData) && (
        <>
          <h2>The year in charts</h2>
          <div className="review-charts">
            {stats.plans > 0 && (
              <section className="card card-pad chart-card wide">
                <div className="chart-head">
                  <h3>What became of your plans</h3>
                  <p>Each plan is counted in the month it starts. Click a month to jump to it.</p>
                </div>
                <ColumnChart
                  label={`Plans per month in ${year}, by outcome`}
                  series={OUTCOME_SERIES}
                  max={charts.scale.max}
                  ticks={charts.scale.ticks}
                  columns={charts.outcomes.map((o, m) => ({ key: String(m), tick: MONTHS_SHORT[m], title: `${MONTHS[m]} ${year}`, values: { ...o } }))}
                  onPick={(c) => document.getElementById(`review-month-${c.key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                />
              </section>
            )}
            {hasHabitData && (
              <section className="card card-pad chart-card">
                <div className="chart-head">
                  <h3>Habits on target</h3>
                  <p>Share of weekly targets hit across all habits, month by month.</p>
                </div>
                <ColumnChart
                  label={`Share of weekly habit targets hit per month in ${year}`}
                  series={RATE_SERIES}
                  max={100}
                  ticks={[0, 50, 100]}
                  fmt={(v) => `${v}%`}
                  height={140}
                  columns={charts.habitMonths.map((h, m) => ({
                    key: String(m),
                    tick: MONTHS_SHORT[m][0],
                    title: `${MONTHS[m]} ${year}`,
                    values: { rate: h.pct ?? 0 },
                    note: h.total ? `${h.hit} of ${h.total} habit-weeks on target` : 'No weeks to count yet',
                  }))}
                />
              </section>
            )}
            {charts.cats.length > 1 && (
              <section className="card card-pad chart-card">
                <div className="chart-head">
                  <h3>Where your days went</h3>
                  <p>Days with a plan, by category.</p>
                </div>
                <RankedBars
                  label={`Days with a plan in ${year}, by category`}
                  fmt={(v) => `${v} day${v === 1 ? '' : 's'}`}
                  rows={charts.cats.map((c) => ({ key: c.category?.id ?? 'none', name: c.category?.name ?? 'No category', dot: `c-${c.category?.color ?? 'slate'}`, value: c.days }))}
                />
              </section>
            )}
          </div>
        </>
      )}

      <h2>Month by month</h2>
      <div className="months">
        {MONTHS.map((name, m) => {
          const r = data.months[`${year}-${String(m + 1).padStart(2, '0')}`] ?? EMPTY_MONTH;
          const plans = sortPlans(occurrences(data.plans, isoOf(year, m, 1), isoOf(year, m, 31)));
          return (
            <section key={m} id={`review-month-${m}`} className="card month-card">
              <div className="card-head" style={{ marginBottom: 0 }}>
                <h3>{name}</h3>
                <Stars value={r.rating} max={5} onChange={(v) => setMonth(m, (x) => void (x.rating = v))} />
              </div>
              {plans.length > 0 && (
                <ul className="mini-plans">
                  {plans.slice(0, 6).map((p) => (
                    <li key={`${p.id}:${p.start}`}>
                      <button className={`c-${cat(p.categoryId)?.color ?? 'slate'} ${p.outcome ?? ''}`} onClick={() => openPlan({ id: p.id })} title={fmtRange(p.start, p.end)}>
                        <i className="dot" />
                        {p.title}
                      </button>
                    </li>
                  ))}
                  {plans.length > 6 && <li className="muted">+{plans.length - 6} more</li>}
                </ul>
              )}
              <input
                className="quiet-input"
                value={r.highlight}
                maxLength={500}
                placeholder="Highlight of the month"
                onChange={(e) => setMonth(m, (x) => void (x.highlight = e.target.value), `mh-${year}-${m}`)}
              />
              <textarea className="quiet-input" rows={2} value={r.notes} placeholder="Notes" onChange={(e) => setMonth(m, (x) => void (x.notes = e.target.value), `mn-${year}-${m}`)} />
            </section>
          );
        })}
      </div>

      <h2>The year-end questions</h2>
      <section className="card retro">
        <div className="grid-2">
          <label className="field">
            <span className="field-label">One word for {year}</span>
            <input value={review.word} maxLength={60} placeholder="Growth, chaos, momentum…" onChange={(e) => setYearField((r) => void (r.word = e.target.value), 'yword')} />
          </label>
          <div className="field">
            <span className="field-label">How was {year}, out of 10?</span>
            <Stars value={review.rating} max={10} onChange={(v) => setYearField((r) => void (r.rating = v), 'yrating')} />
          </div>
        </div>
        {PROMPTS.map((p) => (
          <label className="field" key={p.id}>
            <span className="field-label" style={{ fontSize: 13, color: "var(--text)" }}>{p.q}</span>
            <textarea
              rows={4}
              value={review.answers[p.id] ?? ''}
              placeholder={p.hint}
              onChange={(e) => setYearField((r) => void (r.answers[p.id] = e.target.value), `ya-${p.id}`)}
            />
          </label>
        ))}
      </section>
    </div>
  );
}

function Num({ n, label, good }: { n: number | string; label: string; good?: boolean }) {
  return (
    <div className="card number-card">
      <b className={good ? 'good' : ''}>{n}</b>
      <small>{label}</small>
    </div>
  );
}

function Stars({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="stars" role="radiogroup" aria-label="Rating">
      {Array.from({ length: max }, (_, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i + 1}
          aria-label={`${i + 1} of ${max}`}
          className={i < value ? 'on' : ''}
          onClick={() => onChange(value === i + 1 ? 0 : i + 1)}
        >
          <Star size={max > 5 ? 18 : 15} fill="currentColor" />
        </button>
      ))}
    </div>
  );
}
