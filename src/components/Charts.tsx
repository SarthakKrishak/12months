import { useRef, useState, type ReactNode } from 'react';
import './charts.css';

/**
 * Small, dependency-free charts. Marks follow one spec everywhere: columns at most 24px wide
 * with 4px rounded tops and a square baseline, a 2px surface gap between stacked parts,
 * hairline grid, text in text colours only. Every mark answers hover and keyboard focus with
 * a tooltip, and every column chart has a table view, so nothing hides behind the pointer.
 */

export interface Series {
  key: string;
  name: string;
  /** Class that sets the series colour (see charts.css). */
  cls: string;
}

export interface Column {
  key: string;
  /** Text under the column; empty for none. */
  tick: string;
  /** Tooltip and table heading, e.g. "March 2026". */
  title: string;
  values: Record<string, number>;
  /** Drawn paler: a period still in progress. */
  muted?: boolean;
  /** An extra line in the tooltip. */
  note?: string;
}

interface Tip {
  x: number;
  y: number;
  body: ReactNode;
}

function useTip() {
  const frame = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const show = (el: HTMLElement, anchor: HTMLElement | null, body: ReactNode) => {
    const f = frame.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const a = (anchor ?? el).getBoundingClientRect();
    if (!f) return;
    const x = Math.min(Math.max(r.left + r.width / 2 - f.left, 90), f.width - 90);
    setTip({ x, y: a.top - f.top - 8, body });
  };
  const node = tip && (
    <div className="ch-tip" role="status" style={{ left: tip.x, top: tip.y }}>
      {tip.body}
    </div>
  );
  return { frame, show, hide: () => setTip(null), node };
}

export function ColumnChart({
  series,
  columns,
  max,
  ticks,
  fmt = String,
  tickFmt = fmt,
  height = 168,
  label,
  total = true,
  onPick,
}: {
  series: Series[];
  columns: Column[];
  /** Top of the scale. */
  max: number;
  /** Values that get a gridline and an axis label. */
  ticks: number[];
  fmt?: (v: number) => string;
  tickFmt?: (v: number) => string;
  height?: number;
  /** Accessible name of the chart. */
  label: string;
  /** Show a total row in the tooltip (stacked counts). */
  total?: boolean;
  onPick?: (c: Column) => void;
}) {
  const { frame, show, hide, node } = useTip();
  const stacked = series.length > 1;
  const sum = (c: Column) => series.reduce((n, s) => n + (c.values[s.key] ?? 0), 0);
  const describe = (c: Column) => `${c.title}: ${series.map((s) => `${fmt(c.values[s.key] ?? 0)} ${s.name}`).join(', ')}${c.note ? `. ${c.note}` : ''}`;

  const tipBody = (c: Column) => (
    <>
      <b className="ch-tip-title">{c.title}</b>
      {series.map((s) => (
        <span key={s.key} className={`ch-tip-row ${s.cls}`}>
          <i className="ch-key-line" />
          <strong>{fmt(c.values[s.key] ?? 0)}</strong> {s.name}
        </span>
      ))}
      {stacked && total && (
        <span className="ch-tip-row ch-tip-total">
          <strong>{fmt(sum(c))}</strong> in all
        </span>
      )}
      {c.note && <span className="ch-tip-note">{c.note}</span>}
    </>
  );

  return (
    <figure className="ch" aria-label={label}>
      {stacked && (
        <ul className="ch-legend" aria-label="Legend">
          {series.map((s) => (
            <li key={s.key} className={s.cls}>
              <i className="ch-key" /> {s.name}
            </li>
          ))}
        </ul>
      )}
      <div className="ch-frame" ref={frame} onPointerLeave={hide}>
        <div className="ch-axis" style={{ height }} aria-hidden>
          {ticks.map((t) => (
            <span key={t} style={{ bottom: `${(t / max) * 100}%` }}>
              {tickFmt(t)}
            </span>
          ))}
        </div>
        <div className="ch-plot" style={{ height }}>
          {ticks.map((t) => (
            <i key={t} className={`ch-grid ${t === 0 ? 'base' : ''}`} style={{ bottom: `${(t / max) * 100}%` }} aria-hidden />
          ))}
          <div className="ch-cols" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
            {columns.map((c) => {
              const t = sum(c);
              let stackEl: HTMLDivElement | null = null;
              return (
                <div
                  key={c.key}
                  className={`ch-slot ${onPick ? 'pick' : ''}`}
                  tabIndex={0}
                  role="img"
                  aria-label={describe(c)}
                  onPointerEnter={(e) => show(e.currentTarget, stackEl, tipBody(c))}
                  onFocus={(e) => show(e.currentTarget, stackEl, tipBody(c))}
                  onBlur={hide}
                  onClick={onPick ? () => onPick(c) : undefined}
                  onKeyDown={onPick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(c)) : undefined}
                >
                  {t > 0 && (
                    <div
                      className={`ch-stack ${c.muted ? 'muted' : ''}`}
                      ref={(el) => {
                        stackEl = el;
                      }}
                      style={{ height: `max(${(Math.min(t, max) / max) * 100}%, 3px)` }}
                    >
                      {series.map((s) => {
                        const v = c.values[s.key] ?? 0;
                        return v > 0 ? <i key={s.key} className={`ch-seg ${s.cls}`} style={{ flexGrow: v }} /> : null;
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className={`ch-ticks ${columns.length > 20 ? 'dense' : ''}`} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }} aria-hidden>
          {columns.map((c) => (
            <span key={c.key}>
              {c.tick[0]}
              <i>{c.tick.slice(1)}</i>
            </span>
          ))}
        </div>
        {node}
      </div>
      <details className="ch-table no-print">
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col" />
              {series.map((s) => (
                <th scope="col" key={s.key}>
                  {s.name}
                </th>
              ))}
              {stacked && total && <th scope="col">Total</th>}
            </tr>
          </thead>
          <tbody>
            {columns.map((c) => (
              <tr key={c.key}>
                <th scope="row">{c.title}</th>
                {series.map((s) => (
                  <td key={s.key}>{fmt(c.values[s.key] ?? 0)}</td>
                ))}
                {stacked && total && <td>{fmt(sum(c))}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export interface BarRow {
  key: string;
  name: string;
  /** Class for the identity dot beside the name, e.g. "c-blue". */
  dot?: string;
  value: number;
  /** Extra tooltip line. */
  note?: string;
}

/** Ranked horizontal bars, largest first, one hue; each value printed at the bar's tip. */
export function RankedBars({ rows, fmt = String, label }: { rows: BarRow[]; fmt?: (v: number) => string; label: string }) {
  const { frame, show, hide, node } = useTip();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="ch" aria-label={label}>
      <div className="ch-frame plain" ref={frame} onPointerLeave={hide}>
        <ul className="ch-bars">
          {rows.map((r) => {
            const body = (
              <>
                <b className="ch-tip-title">{r.name}</b>
                <span className="ch-tip-row">
                  <strong>{fmt(r.value)}</strong>
                </span>
                {r.note && <span className="ch-tip-note">{r.note}</span>}
              </>
            );
            return (
              <li
                key={r.key}
                tabIndex={0}
                aria-label={`${r.name}: ${fmt(r.value)}${r.note ? `, ${r.note}` : ''}`}
                onPointerEnter={(e) => show(e.currentTarget, null, body)}
                onFocus={(e) => show(e.currentTarget, null, body)}
                onBlur={hide}
              >
                <span className={`ch-bar-name ${r.dot ?? ''}`}>
                  <i className="dot" /> <span className="truncate">{r.name}</span>
                </span>
                <span className="ch-bar-track">
                  <i className="ch-bar" style={{ width: `calc(${r.value / max} * (100% - 64px))` }} />
                  <span className="ch-bar-val">{fmt(r.value)}</span>
                </span>
              </li>
            );
          })}
        </ul>
        {node}
      </div>
    </figure>
  );
}
