import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';


/**
 * Production touches:
 * - gives the service worker a new cache version on every build, so deploys never serve stale files
 * - makes social preview URLs absolute when SITE_URL is set (crawlers need absolute og:image URLs)
 */
function production(): Plugin {
  const site = (process.env.SITE_URL ?? '').replace(/\/$/, '');
  return {
    name: '12months-production',
    apply: 'build',
    transformIndexHtml(html) {
      if (!site) return html;
      return html
        .replaceAll('content="/og-image.png"', `content="${site}/og-image.png"`)
        .replace('</title>', `</title>\n    <link rel="canonical" href="${site}/" />\n    <meta property="og:url" content="${site}/" />`);
    },
    closeBundle() {
      const sw = resolve(process.cwd(), 'dist/sw.js');
      if (existsSync(sw)) writeFileSync(sw, readFileSync(sw, 'utf8').replace('__BUILD_ID__', Date.now().toString(36)));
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
