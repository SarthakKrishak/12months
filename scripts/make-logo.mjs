// Draws the 12months mark: a ring of twelve month segments (current month in green) around a "12".
// Run: node scripts/make-logo.mjs  (then node scripts/make-icons.mjs)
import { writeFileSync } from 'node:fs';

const cx = 32, cy = 32, r = 21, gap = 8.5, current = 8;
const pt = (a) => {
  const t = ((a - 90) * Math.PI) / 180;
  return [(cx + r * Math.cos(t)).toFixed(2), (cy + r * Math.sin(t)).toFixed(2)];
};
let ring = '';
for (let i = 0; i < 12; i++) {
  const [x0, y0] = pt(i * 30 + gap / 2);
  const [x1, y1] = pt((i + 1) * 30 - gap / 2);
  const style = i < current ? 'stroke="#fafafa" stroke-opacity="0.9"' : i === current ? 'stroke="#4fbf8f"' : 'stroke="#fafafa" stroke-opacity="0.18"';
  ring += `<path d="M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}" ${style}/>`;
}

// "12" drawn with strokes so it renders identically everywhere.
const twelve =
  '<path d="M21.6 27.4 L25.6 24.4 V40" />' +
  '<path d="M30.6 28.6 C30.6 25.9 32.8 24.2 35.4 24.2 C38.1 24.2 40.2 26 40.2 28.6 C40.2 30.9 38.8 32.4 36.9 34.2 L30.5 40 H41" />';

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
  '<rect width="64" height="64" rx="15" fill="#111111"/>' +
  '<rect x="0.75" y="0.75" width="62.5" height="62.5" rx="14.25" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1.5"/>' +
  `<g fill="none" stroke-width="4.5" stroke-linecap="butt">${ring}</g>` +
  `<g fill="none" stroke="#fafafa" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round">${twelve}</g>` +
  '</svg>';

writeFileSync(new URL('../public/favicon.svg', import.meta.url), svg);
console.log('favicon.svg written');
