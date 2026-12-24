import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';


/**
 * Production touches:
 * - gives the service worker a new cache version on every build, so deploys never serve stale files,
 *   and the list of built files to keep for offline use (other fonts are cached when a page needs them)
 * - makes social preview URLs absolute when SITE_URL is set (crawlers need absolute og:image URLs)
 */
function production(): Plugin {
  const site = (process.env.SITE_URL ?? '').replace(/\/$/, '');
  let outDir = 'dist';
  return {
    name: '12months-production',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    transformIndexHtml(html) {
      if (!site) return html;
      return html
        // Vite has already made the path relative (./og-image.png) by the time this runs.
        .replace(/content="\.?\/og-image\.png"/g, `content="${site}/og-image.png"`)
        .replace('</title>', `</title>\n    <link rel="canonical" href="${site}/" />\n    <meta property="og:url" content="${site}/" />`);
    },
    closeBundle() {
      const sw = resolve(outDir, 'sw.js');
      if (!existsSync(sw)) return;
      const assets = readdirSync(resolve(outDir, 'assets')).filter((f) => /\.(js|css)$|-latin-(ext-)?wght-/.test(f));
      const list = assets.map((f) => `'./assets/${f}'`).join(', ');
      writeFileSync(sw, readFileSync(sw, 'utf8').replace('__BUILD_ID__', Date.now().toString(36)).replace('/*__ASSETS__*/', list));
    },
  };
}

export default defineConfig(({ command }) => {
  // A machine-wide NODE_ENV=development would otherwise ship React's slow dev build and skip offline support.
  if (command === 'build') process.env.NODE_ENV = 'production';
  return {
    base: './',
    plugins: [react(), production()],
    build: { target: 'es2022', sourcemap: false },
    test: { environment: 'node' },
  } as never;
});
