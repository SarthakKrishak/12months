import { ArrowRight, CalendarRange, Check, Flame, Plus, Repeat, Sparkles, Target, X } from 'lucide-react';
import { useMemo } from 'react';
import { addDays, daysBetween, fmtDay, fmtRange, isoWeekOf, MONTHS, monthOf, mondayOf, quarterOfMonth, WEEKDAYS, yearOf, yearProgress } from '../lib/dates';
import { goalProgress } from '../lib/goals';
import { activeOnDay, countInWeek, isDone, streakOf } from '../lib/habits';
import { isMultiDay, needsOutcome, occurrences, planLength, sortPlans, tickedDays, upcoming } from '../lib/plans';
import type { Plan } from '../lib/types';
import { habitMessage, tidyWeek, toggleHabitDay, weekEntry } from '../state/actions';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import './today.css';
import { DoneToggle } from '../components/DoneToggle';

function greeting(hour: number) {
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function countdown(p: Plan, today: string): { text: string; tone: 'sun' | 'accent' | '' } {
  if (p.start <= today && p.end >= today) {
    if (p.start === p.end || p.end === today) return { text: 'Today', tone: 'sun' };
    const left = daysBetween(today, p.end) + 1;
    return { text: `Ongoing · ${left} days left`, tone: 'sun' };
  }
  const n = daysBetween(today, p.start);
  if (n === 1) return { text: 'Tomorrow', tone: 'accent' };
  return { text: `in ${n} days`, tone: n <= 7 ? 'accent' : '' };
}

export function TodayView() {
  const { data, update, toast } = useStore();
  const { today, year, setYear, setView, openPlan, openWeek } = useUI();
  const thisYear = yearOf(today);
  const prog = yearProgress(thisYear, today);
  const dayN = daysBetween(`${thisYear}-01-01`, today) + 1;
  const total = daysBetween(`${thisYear}-01-01`, `${thisYear + 1}-01-01`);
  const mon = mondayOf(today);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(mon, i)), [mon]);
  const wk = isoWeekOf(today);
  const catById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const colorOf = (p: Plan) => (p.categoryId ? catById.get(p.categoryId)?.color : undefined) ?? 'slate';

  const habits = data.habits.filter((h) => activeOnDay(h, today)).sort((a, b) => a.order - b.order);
  const doneToday = habits.filter((h) => isDone(h, today)).length;
  const soon = upcoming(data.plans, today, 120).slice(0, 6);
  const weekPlans = useMemo(() => sortPlans(occurrences(data.plans, mon, addDays(mon, 6))), [data.plans, mon]);
  const q = quarterOfMonth(monthOf(today));
  const qGoals = data.goals.filter((g) => g.year === thisYear && g.quarter === q).sort((a, b) => a.order - b.order);
  const bigGoals = data.goals.filter((g) => g.year === thisYear && g.quarter === 0).sort((a, b) => a.order - b.order);
  const pending = sortPlans(data.plans.filter((p) => p.repeat !== 'yearly' && needsOutcome(p, today)))
    .reverse()
    .slice(0, 4);
  const ym = today.slice(0, 7);
  const monthTheme = data.months[ym]?.theme ?? '';
  const focus = data.weeks[mon]?.focus ?? '';

  const tick = (id: string) => {
    let nowDone = false;
    update((d) => {
      nowDone = toggleHabitDay(d, id, today);
    });
    const h = data.habits.find((x) => x.id === id);
    if (nowDone && h) toast(habitMessage({ ...h, days: { ...h.days, [today]: 1 } }, today, today));
  };

  const toggleGoal = (id: string) =>
    update((d) => {
      const g = d.goals.find((x) => x.id === id);
      if (g) {
        g.done = !g.done;
        g.progress = g.done ? 100 : Math.min(g.progress, 90);
      }
    });

  return (
    <div className="page today">
      {year !== thisYear && (
        <div className="banner">
          <CalendarRange size={16} />
          <span className="grow">
            You’re browsing {year}. Today always shows {thisYear}.
          </span>
          <button className="btn sm" onClick={() => setYear(thisYear)}>
            Back to {thisYear}
          </button>
        </div>
      )}

      <header className="today-head">
        <div className="today-hello">
          <span className="eyebrow">{fmtDay(today)}, {thisYear}</span>
          <h1>{greeting(new Date().getHours())}.</h1>
          <div className="year-meter-mini" aria-label={`Day ${dayN} of ${total}, ${Math.round(prog.pct)}% of ${thisYear} gone`}>
            <span>
              Day <b>{dayN}</b> of {total}
            </span>
            <div className="progress" aria-hidden>
              <i style={{ width: `${prog.pct}%` }} />
            </div>
            <span className="faint">{Math.round(prog.pct)}% gone · {prog.sub}</span>
          </div>
        </div>
        <div className="row-actions">
          <button className="btn primary" onClick={() => openPlan({ start: today, end: today })}>
            <Plus size={15} /> New plan
          </button>
          <button className="btn" onClick={() => setView('year')}>
            Open the year <ArrowRight size={15} />
          </button>
        </div>
      </header>

      <div className="today-grid">
        <div className="today-col">
          {/* Habits */}
          <section className="card card-pad" aria-labelledby="t-habits">
            <div className="card-head">
              <h2 id="t-habits">
                <Flame size={16} className="t-ico" /> Today’s habits
              </h2>
              {habits.length > 0 && (
                <span className={`badge ${doneToday === habits.length ? 'good' : ''}`}>
                  {doneToday}/{habits.length} done
                </span>
              )}
            </div>
            {habits.length === 0 ? (
              <div className="t-empty">
                <p className="empty">Habits with a weekly target live here. Tick them off as you go.</p>
                <button className="btn sm" onClick={() => setView('habits')}>
                  <Plus size={14} /> Add a habit
                </button>
              </div>
            ) : (
              <ul className="t-habits">
                {habits.map((h) => {
                  const done = isDone(h, today);
                  const s = streakOf(h, today);
                  const n = countInWeek(h, mon);
                  return (
                    <li key={h.id} className={`t-habit c-${h.color} ${done ? 'done' : ''}`}>
                      <button
                        className="t-toggle"
                        aria-pressed={done}
                        aria-label={done ? `Undo ${h.name} for today` : `Mark ${h.name} done for today`}
                        onClick={() => tick(h.id)}
                      >
                        {done && <Check size={15} strokeWidth={3} />}
                      </button>
                      <div className="t-habit-main">
                        <span className="t-habit-name truncate">{h.name}</span>
                        <span className="t-habit-meta">
                          <span className={`t-streak ${s.n ? '' : 'zero'}`}>
                            <Flame size={12} fill={s.n ? 'currentColor' : 'none'} />
                            {s.n ? `${s.n}-${s.unit}` : 'no streak'}
                          </span>
                          <span className="faint">
                            {n}/{h.target} this week
                          </span>
                        </span>
                      </div>
                      <span className="t-dots" aria-hidden>
                        {days.map((d) => (
                          <i key={d} className={`${isDone(h, d) ? 'on' : ''} ${d === today ? 'now' : ''} ${d > today ? 'later' : ''}`} />
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Goals */}
          <section className="card card-pad" aria-labelledby="t-goals">
            <div className="card-head">
              <h2 id="t-goals">
                <Target size={16} className="t-ico" /> Goals in focus
              </h2>
              <button className="link" onClick={() => setView('goals')}>
                All goals <ArrowRight size={13} />
              </button>
            </div>
            <span className="eyebrow">Q{q} · this quarter</span>
            {qGoals.length === 0 ? (
              <p className="empty">No goals for Q{q} yet.</p>
            ) : (
              <ul className="t-goals">
                {qGoals.map((g) => (
                  <li key={g.id}>
                    <button className={`t-goal ${g.done ? 'done' : ''}`} aria-pressed={g.done} onClick={() => toggleGoal(g.id)}>
                      <span className="t-check">{g.done && <Check size={11} strokeWidth={3.5} />}</span>
                      <span className="grow">{g.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {bigGoals.length > 0 && (
              <>
                <span className="eyebrow t-sub">Big goals for {thisYear}</span>
                <ul className="t-big">
                  {bigGoals.map((g) => {
                    const pct = goalProgress(g);
                    return (
                      <li key={g.id}>
                        <div className="t-big-top">
                          <span className={`truncate ${g.done ? 'faint' : ''}`}>{g.text}</span>
                          <b className="tabular">{pct}%</b>
                        </div>
                        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={g.text}>
                          <i style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </div>

        <div className="today-col">
          {/* Coming up */}
          <section className="card card-pad" aria-labelledby="t-soon">
            <div className="card-head">
              <h2 id="t-soon">
                <CalendarRange size={16} className="t-ico" /> Coming up
              </h2>
            </div>
            {soon.length === 0 ? (
              <div className="t-empty">
                <p className="empty">Nothing in the next four months. Trips, launches and birthdays go here.</p>
                <button className="btn sm" onClick={() => openPlan({ start: today, end: today })}>
                  <Plus size={14} /> Add a plan
                </button>
              </div>
            ) : (
              <ul className="t-soon">
                {soon.map((p) => {
                  const cd = countdown(p, today);
                  return (
                    <li key={`${p.id}:${p.start}`} className="t-soon-item">
                      {p.start <= today && <DoneToggle plan={p} category={p.categoryId ? catById.get(p.categoryId) : undefined} size={20} day={today <= p.end ? today : p.end} />}
                      <button className={`t-soon-row c-${colorOf(p)} ${p.outcome ?? ''}`} onClick={() => openPlan({ id: p.id, on: p.start })}>
                        {p.start > today && <i className="dot" />}
                        <span className="t-soon-main">
                          <span className="truncate t-soon-title">
                            {p.title}
                            {p.repeat === 'yearly' && <Repeat size={12} className="t-repeat" aria-label="Repeats every year" />}
                          </span>
                          <small className="faint">
                            {fmtRange(p.start, p.end)}
                            {isMultiDay(p) && p.start <= today && p.outcome !== 'done' && ` · ${tickedDays(p)}/${planLength(p)} days done`}
                          </small>
                        </span>
                        {p.outcome === 'done' ? <span className="badge good">Done</span> : <span className={`badge ${cd.tone}`}>{cd.text}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* This week */}
          <section className="card card-pad" aria-labelledby="t-week">
            <div className="card-head">
              <h2 id="t-week">
                Week {wk.n} <span className="faint t-range">{fmtRange(mon, addDays(mon, 6))}</span>
              </h2>
              <button className="link" onClick={() => openWeek(mon)}>
                Open week <ArrowRight size={13} />
              </button>
            </div>
            <input
              className="quiet-input"
              value={focus}
              maxLength={300}
              placeholder="What is this week about?"
              aria-label="Week focus"
              onChange={(e) =>
                update((d) => {
                  weekEntry(d, mon).focus = e.target.value;
                  tidyWeek(d, mon);
                }, `week-focus-${mon}`)
              }
            />
            <button className="t-week" onClick={() => openWeek(mon)} aria-label={`Open week ${wk.n}`}>
              {days.map((d, i) => {
                const items = weekPlans.filter((p) => p.start <= d && p.end >= d);
                return (
                  <span key={d} className={`t-day ${d === today ? 'now' : ''} ${d < today ? 'past' : ''}`}>
                    <small>{WEEKDAYS[i][0]}</small>
                    <b className="tabular">{+d.slice(8)}</b>
                    <span className="t-day-items">
                      {items.slice(0, 2).map((p) => (
                        <span key={`${p.id}:${p.start}`} className={`t-day-item c-${colorOf(p)}`} title={p.title}>
                          <i className="dot" />
                          <span className="truncate">{p.title}</span>
                        </span>
                      ))}
                      {items.length > 2 && <span className="faint t-more">+{items.length - 2}</span>}
                    </span>
                  </span>
                );
              })}
            </button>
          </section>

          {/* This month */}
          <section className="card card-pad t-month" aria-labelledby="t-month">
            <div className="card-head">
              <h2 id="t-month">
                <Sparkles size={16} className="t-ico" /> {MONTHS[monthOf(today)]}
              </h2>
            </div>
            <label className="field">
              <span className="field-label">Theme of the month</span>
              <input
                className="t-theme"
                value={monthTheme}
                maxLength={120}
                placeholder="Rest, ship it, family first…"
                onChange={(e) =>
                  update((d) => {
                    const m = (d.months[ym] ??= { theme: '', rating: 0, highlight: '', notes: '' });
                    m.theme = e.target.value;
                  }, `month-theme-${ym}`)
                }
              />
              <span className="field-hint">It shows next to {MONTHS[monthOf(today)]} on the year view.</span>
            </label>
          </section>

          {/* Did it happen? */}
          {pending.length > 0 && (
            <section className="card card-pad" aria-labelledby="t-outcome">
              <div className="card-head">
                <h2 id="t-outcome">Did it happen?</h2>
              </div>
              <ul className="t-outcomes">
                {pending.map((p) => (
                  <li key={p.id} className={`c-${colorOf(p)}`}>
                    <button className="t-outcome-main" onClick={() => openPlan({ id: p.id, on: p.start })}>
                      <i className="dot" />
                      <span className="truncate grow">{p.title}</span>
                      <small className="faint">{fmtRange(p.start, p.end)}</small>
                    </button>
                    <button
                      className="icon-btn sm t-yes"
                      aria-label={`${p.title}: it happened`}
                      title="It happened"
                      onClick={() =>
                        update((d) => {
                          const x = d.plans.find((k) => k.id === p.id);
                          if (x) x.outcome = 'done';
                        })
                      }
                    >
                      <Check size={15} />
                    </button>
                    <button
                      className="icon-btn sm t-no"
                      aria-label={`${p.title}: it didn’t happen`}
                      title="It didn’t happen"
                      onClick={() =>
                        update((d) => {
                          const x = d.plans.find((k) => k.id === p.id);
                          if (x) x.outcome = 'missed';
                        })
                      }
                    >
                      <X size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
