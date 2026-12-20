// Renders the PWA icons and the social preview image from SVG. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const out = (f) => new URL(`../public/${f}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const icon = Buffer.from(readFileSync(out('favicon.svg'), 'utf8').trim());

const maskable = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#111111"/>
  <g transform="translate(20 20) scale(0.9375)">${icon.toString().replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></svg>`);

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const ribbons = [[0, 11, 5, '#a183ee'], [1, 5, 4, '#f2a25c'], [3, 14, 1, '#ee7fae'], [4, 3, 10, '#f2a25c'], [5, 11, 2, '#a183ee'], [6, 25, 1, '#6cc68f'], [8, 0, 4, '#6e9cf2'], [9, 21, 4, '#f2a25c'], [10, 15, 5, '#a183ee'], [11, 23, 8, '#f2a25c']];
const rows = MONTHS.map((m, r) => {
  const y = 150 + r * 36;
  const cells = Array.from({ length: 31 }, (_, c) => `<rect x="${700 + c * 14.5}" y="${y}" width="12" height="28" rx="3" fill="${c % 7 >= 5 ? '#1c1c1c' : '#151515'}"/>`).join('');
  const bars = ribbons.filter(([rr]) => rr === r).map(([, c, len, col]) => `<rect x="${700 + c * 14.5}" y="${y + 9}" width="${len * 14.5 - 2.5}" height="10" rx="3" fill="${col}" opacity=".85"/>`).join('');
  return `<text x="652" y="${y + 19}" font-family="Montserrat, Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" fill="#a3a3a3">${m}</text>${cells}${bars}`;
}).join('');

const og = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0a0a0a"/>
  <rect x="630" y="120" width="540" height="470" rx="22" fill="#0f0f0f" stroke="#2a2826"/>
  ${rows}
  <g transform="translate(72 70) scale(0.8)">${icon.toString().replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
  <text x="136" y="105" font-family="Montserrat, Segoe UI, Arial, sans-serif" font-size="32" font-weight="800" fill="#fafafa">12months</text>
  <text x="72" y="250" font-family="Montserrat, Segoe UI, Arial, sans-serif" font-size="62" font-weight="800" fill="#fafafa" letter-spacing="-1.5">Plan the year</text>
  <text x="72" y="326" font-family="Montserrat, Segoe UI, Arial, sans-serif" font-size="62" font-weight="500" fill="#4fbf8f" letter-spacing="-1.5">you actually want</text>
  <text x="72" y="402" font-family="Montserrat, Segoe UI, Arial, sans-serif" font-size="62" font-weight="800" fill="#fafafa" letter-spacing="-1.5">to have.</text>
  <text x="72" y="470" font-family="Segoe UI, Arial, sans-serif" font-size="23" fill="#a3a3a3">Plans, habits, goals and a year-end review.</text>
  <text x="72" y="504" font-family="Segoe UI, Arial, sans-serif" font-size="23" fill="#a3a3a3">Private by design: no account, no server.</text>
</svg>`);

await sharp(icon, { density: 600 }).resize(192, 192).png().toFile(out('icon-192.png'));
await sharp(icon, { density: 600 }).resize(512, 512).png().toFile(out('icon-512.png'));
await sharp(icon, { density: 600 }).resize(180, 180).flatten({ background: '#111111' }).png().toFile(out('apple-touch-icon.png'));
await sharp(maskable, { density: 600 }).resize(512, 512).png().toFile(out('icon-maskable-512.png'));
await sharp(og).png().toFile(out('og-image.png'));
console.log('icons and og-image written');
