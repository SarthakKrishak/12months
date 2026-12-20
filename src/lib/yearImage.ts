/**
 * Draws the year as a linear wall calendar on a canvas: 12 month rows, columns aligned by weekday,
 * plans as pen-line timelines (a label over a coloured line with round end caps). Used for "Save year as image". No external resources, so it works under a strict CSP.
 */
import { addDays, daysBetween, daysInMonth, isoOf, MONTHS, todayIso, weekday } from './dates';
import { layoutSpan, occurrences } from './plans';
import type { AppData, Category, ColorName, Plan } from './types';

export const COLOR_HEX: Record<ColorName, string> = {
  red: '#c8553d',
  orange: '#d9822b',
  amber: '#c99a1e',
  green: '#4f9a65',
  teal: '#2a9488',
  blue: '#3f6fb5',
  indigo: '#6a63c4',
  purple: '#8d5aa8',
  pink: '#cc5f7d',
  slate: '#85878f',
};

interface Palette {
  bg: string;
  ink: string;
  muted: string;
  faint: string;
  grid: string;
  weekend: string;
  accent: string;
  sun: string;
  surface2: string;
  border: string;
}

const PALETTES: Record<'light' | 'dark', Palette> = {
  light: {
    bg: '#f5f1ea',
    ink: '#1f1c17',
    muted: '#918877',
    faint: '#5c5549',
    grid: 'rgba(70,52,25,0.1)',
    weekend: 'rgba(70,52,25,0.045)',
    accent: '#1f6f54',
    sun: '#e2913a',
    surface2: '#f0ebe2',
    border: 'rgba(70,52,25,0.18)',
  },
  dark: {
    bg: '#12110f',
    ink: '#eee8dd',
    muted: '#7f776a',
    faint: '#b3aa9a',
    grid: 'rgba(255,240,215,0.08)',
    weekend: 'rgba(255,240,215,0.035)',
    accent: '#5cbf95',
    sun: '#f0a64f',
    surface2: '#21201c',
    border: 'rgba(255,240,215,0.15)',
  },
};

const SERIF = "'Montserrat Variable', Montserrat, system-ui, sans-serif";
const SANS = "'Manrope Variable', Manrope, system-ui, -apple-system, 'Segoe UI', sans-serif";

/* Geometry */
const W = 2400;
const PAD = 80;
const TITLE_H = 210;
const HEAD_H = 40;
const ROW_H = 150;
const FOOT_H = 50;
const LABEL_W = 210;
const COLS = 37;
const LANES = 3;
/** Each lane: a label on top, a 4px line beneath it. */
const LANE_H = 30;
const LANES_TOP = 30;
const CAP_R = 4.5;
const FADE = 14;

export const IMAGE_SIZE = { width: W, height: PAD + TITLE_H + HEAD_H + ROW_H * 12 + FOOT_H };

function alpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]) {
  const [tl, tr, br, bl] = typeof r === 'number' ? [r, r, r, r] : r;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

/** Text shortened with an ellipsis to fit maxW. */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (maxW <= 0) return '';
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo)}…` : '';
}

/** Draws text clipped to a box, with an ellipsis when it does not fit. */
function clippedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const t = fitText(ctx, text, w);
  ctx.fillText(t, x, y + h / 2);
  ctx.restore();
  return ctx.measureText(t).width;
}

/** End cap / one-day mark: a filled dot, or a hollow ring for a missed plan. */
function drawCap(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, missed: boolean) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, CAP_R, 0, Math.PI * 2);
  if (missed) {
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.75;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}

/** The pen line. Ends that continue into another month fade out instead of stopping. */
function drawLine(ctx: CanvasRenderingContext2D, xs: number, xe: number, y: number, color: string, fadeL: boolean, fadeR: boolean, missed: boolean) {
  const len = xe - xs;
  if (len <= 0) return;
  ctx.save();
  let stroke: string | CanvasGradient = color;
  if (fadeL || fadeR) {
    const g = ctx.createLinearGradient(xs, 0, xe, 0);
    const f = Math.min(0.5, FADE / len);
    g.addColorStop(0, fadeL ? alpha(color, 0) : color);
    if (fadeL) g.addColorStop(f, color);
    if (fadeR) g.addColorStop(1 - f, color);
    g.addColorStop(1, fadeR ? alpha(color, 0) : color);
    stroke = g;
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  if (missed) {
    ctx.setLineDash([6, 5]);
    ctx.globalAlpha = 0.7;
  }
  ctx.beginPath();
  ctx.moveTo(xs, y);
  ctx.lineTo(xe, y);
  ctx.stroke();
  ctx.restore();
}

export function drawYear(ctx: CanvasRenderingContext2D, data: AppData, year: number, opts: { hideTitles: boolean; theme: 'light' | 'dark' }) {
  const p = PALETTES[opts.theme];
  const { width, height } = IMAGE_SIZE;
  const today = todayIso();
  const cats = new Map<string, Category>(data.categories.map((c) => [c.id, c]));
  const visible = (pl: Plan) => !pl.categoryId || !cats.get(pl.categoryId)?.hidden;
  const plans = occurrences(data.plans, isoOf(year, 0, 1), isoOf(year, 11, 31)).filter(visible);
  const colorOf = (pl: Plan) => COLOR_HEX[(pl.categoryId && cats.get(pl.categoryId)?.color) || 'slate'];

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'middle';

  /* Title block */
  ctx.fillStyle = p.ink;
  ctx.font = `600 78px ${SERIF}`;
  ctx.textAlign = 'left';
  ctx.fillText(String(year), PAD, PAD + 50);
  ctx.fillStyle = p.muted;
  ctx.font = `500 22px ${SANS}`;
  ctx.fillText('12months · Year planner', PAD, PAD + 112);
  ctx.fillStyle = p.accent;
  ctx.fillRect(PAD, PAD + 140, 64, 4);

  /* Legend (right aligned) */
  ctx.font = `500 20px ${SANS}`;
  const legend = data.categories.filter((c) => !c.hidden);
  let lx = width - PAD;
  for (const c of [...legend].reverse()) {
    const w = ctx.measureText(c.name).width;
    lx -= w;
    ctx.fillStyle = p.faint;
    ctx.textAlign = 'left';
    ctx.fillText(c.name, lx, PAD + 50);
    lx -= 28;
    ctx.fillStyle = COLOR_HEX[c.color];
    roundRect(ctx, lx, PAD + 42, 18, 16, 4);
    ctx.fill();
    lx -= 30;
  }

  /* Grid geometry */
  const gx = PAD + LABEL_W;
  const gw = width - PAD - gx;
  const col = gw / COLS;
  const top = PAD + TITLE_H;

  /* Weekday header */
  ctx.font = `600 16px ${SANS}`;
  ctx.textAlign = 'center';
  for (let c = 0; c < COLS; c++) {
    const we = c % 7 >= 5;
    if (we) {
      ctx.fillStyle = p.weekend;
      ctx.fillRect(gx + c * col, top, col, HEAD_H);
    }
    ctx.fillStyle = we ? p.faint : p.muted;
    ctx.fillText('MTWTFSS'[c % 7], gx + c * col + col / 2, top + HEAD_H / 2);
  }

  /* Month rows */
  for (let m = 0; m < 12; m++) {
    const y = top + HEAD_H + m * ROW_H;
    const first = isoOf(year, m, 1);
    const dim = daysInMonth(year, m);
    const off = weekday(first);
    const monthPlans = plans.filter((pl) => pl.start <= isoOf(year, m, dim) && pl.end >= first);
    // Short plans get room for a readable label: colour covers their real days, text runs on (same rule as the app).
    const last = isoOf(year, m, dim);
    const real = new Map<Plan, { days: number; end: string }>();
    const widened = monthPlans.map((pl) => {
      const s0 = pl.start < first ? first : pl.start;
      const e0 = pl.end > last ? last : pl.end;
      const days = daysBetween(s0, e0) + 1;
      if (days >= 5) return pl;
      const end = addDays(s0, 4);
      const w = { ...pl, end: end > last ? last : end };
      real.set(w, { days, end: pl.end });
      return w;
    });
    const layout = layoutSpan(widened, first, dim, LANES);

    // weekend shading and day numbers
    for (let d = 0; d < dim; d++) {
      const c = off + d;
      const x = gx + c * col;
      if (c % 7 >= 5) {
        ctx.fillStyle = p.weekend;
        ctx.fillRect(x, y, col, ROW_H);
      }
      const iso = isoOf(year, m, d + 1);
      const isToday = iso === today;
      ctx.fillStyle = isToday ? p.sun : p.muted;
      ctx.font = `${isToday ? 800 : 550} 15px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(d + 1), x + col / 2, y + 15);
      if (isToday) {
        ctx.fillStyle = alpha(p.sun, 0.16);
        ctx.fillRect(x, y, col, ROW_H);
        ctx.fillStyle = p.sun;
        ctx.fillRect(x + 3, y + ROW_H - 5, col - 6, 4);
      }
    }

    // grid lines
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= COLS; c++) {
      ctx.moveTo(Math.round(gx + c * col) + 0.5, y);
      ctx.lineTo(Math.round(gx + c * col) + 0.5, y + ROW_H);
    }
    ctx.moveTo(PAD, y + 0.5);
    ctx.lineTo(width - PAD, y + 0.5);
    if (m === 11) {
      ctx.moveTo(PAD, y + ROW_H + 0.5);
      ctx.lineTo(width - PAD, y + ROW_H + 0.5);
    }
    ctx.stroke();

    // month name and theme
    ctx.textAlign = 'left';
    ctx.fillStyle = p.ink;
    ctx.font = `600 30px ${SERIF}`;
    ctx.fillText(MONTHS[m], PAD, y + 34);
    const theme = data.months[`${year}-${String(m + 1).padStart(2, '0')}`]?.theme?.trim();
    if (theme) {
      ctx.fillStyle = p.muted;
      ctx.font = `italic 400 17px ${SERIF}`;
      clippedText(ctx, theme, PAD, y + 52, LABEL_W - 20, 22);
    }
    // plans: a label over a pen line, one lane each
    for (const b of layout.bars) {
      const color = colorOf(b.plan);
      const info = real.get(b.plan);
      const realDays = info?.days ?? b.to - b.from + 1;
      const contL = b.plan.start < first;
      const contR = (info?.end ?? b.plan.end) > last;
      const missed = b.plan.outcome === 'missed';
      const x0 = gx + (off + b.from) * col;
      const spanW = (b.to - b.from + 1) * col;
      const laneTop = y + LANES_TOP + b.lane * LANE_H;
      const labelY = laneTop + 8;
      const lineY = laneTop + 21;

      if (realDays === 1 && !contL && !contR) {
        drawCap(ctx, x0 + 9, labelY, color, missed); // one-day plans read like a bullet: dot, then name
      } else {
        const xs = contL ? x0 : x0 + 3 + CAP_R;
        const xe = contR ? x0 + realDays * col : x0 + realDays * col - 3 - CAP_R;
        drawLine(ctx, xs, xe, lineY, color, contL, contR, missed);
        if (!contL) drawCap(ctx, xs, lineY, color, missed);
        if (!contR) drawCap(ctx, xe, lineY, color, missed);
      }

      const cat = b.plan.categoryId ? cats.get(b.plan.categoryId) : undefined;
      const title = opts.hideTitles ? cat?.name ?? '' : b.plan.title;
      if (!title) continue;
      const suffix = !opts.hideTitles && b.plan.repeat === 'yearly' ? ' ↻' : '';
      ctx.font = `600 13px ${SANS}`;
      ctx.textAlign = 'left';
      const tx = realDays === 1 && !contL && !contR ? x0 + 19 : x0 + 3;
      const maxW = spanW - (tx - x0) - 3;
      const sufW = suffix ? ctx.measureText(suffix).width : 0;
      const t = fitText(ctx, title, maxW - sufW);
      ctx.fillStyle = missed ? p.muted : p.ink;
      ctx.fillText(t, tx, labelY);
      const tw = ctx.measureText(t).width;
      if (missed && tw > 0) ctx.fillRect(tx, labelY, tw, 1.5);
      if (suffix && t) {
        ctx.fillStyle = p.muted;
        ctx.fillText(suffix, tx + tw, labelY);
      }
    }

    // hidden plans: a "+N" pill at the column of each one's first day in this month
    if (layout.overflow.length) {
      const byCol = new Map<number, number>();
      for (const pl of layout.overflow) {
        const c = off + daysBetween(first, pl.start < first ? first : pl.start);
        byCol.set(c, (byCol.get(c) ?? 0) + 1);
      }
      // Pills closer than three days apart merge, as on screen.
      const merged = new Map<number, number>();
      let lastCol = -99;
      for (const [c, n] of [...byCol.entries()].sort((a, b) => a[0] - b[0])) {
        if (c - lastCol < 3) merged.set(lastCol, (merged.get(lastCol) ?? 0) + n);
        else {
          merged.set(c, n);
          lastCol = c;
        }
      }
      byCol.clear();
      for (const [c, n] of merged) byCol.set(c, n);
      ctx.font = `700 11px ${SANS}`;
      ctx.textAlign = 'center';
      for (const [c, n] of byCol) {
        const text = `+${n}`;
        const pw = Math.max(26, ctx.measureText(text).width + 14);
        const px = gx + c * col + 2;
        const py = y + ROW_H - 27;
        roundRect(ctx, px, py, pw, 20, 10);
        ctx.fillStyle = p.surface2;
        ctx.fill();
        ctx.strokeStyle = p.border;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = p.faint;
        ctx.fillText(text, px + pw / 2, py + 10.5);
      }
    }
  }

  /* Footer */
  ctx.fillStyle = p.muted;
  ctx.font = `500 16px ${SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText('Made with 12months · private by design', width - PAD, height - FOOT_H / 2 - 4);
}

export async function renderYearPng(data: AppData, year: number, opts: { hideTitles: boolean; theme: 'light' | 'dark' }): Promise<Blob> {
  try {
    await document.fonts.load(`700 40px "Montserrat Variable"`);
  } catch {
    /* falls back to Georgia */
  }
  try {
    await document.fonts.load(`500 14px "Manrope Variable"`);
  } catch {
    /* falls back to system-ui */
  }
  const canvas = document.createElement('canvas');
  canvas.width = IMAGE_SIZE.width;
  canvas.height = IMAGE_SIZE.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw images.');
  drawYear(ctx, data, year, opts);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image.'))), 'image/png'));
}
