// Offline support. The build stamps a fresh version into CACHE, so every deploy starts a clean cache.
const CACHE = '12months-__BUILD_ID__';
const SHELL = ['./', './index.html', './favicon.svg', './theme-boot.js', './manifest.webmanifest', './icon-192.png'];
// The app's own scripts, styles and fonts, listed by the build. Without them the first visit would not work offline.
const ASSETS = [/*__ASSETS__*/];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...SHELL, ...ASSETS])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  // Pages: network first so a deploy shows up at once, cached copy when offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          // Never keep an error page as the offline copy.
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Hashed build assets never change: cache first. Everything else: stale while revalidate.
  const immutable = url.pathname.includes('/assets/');
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return immutable && hit ? hit : hit || net;
    })
  );
});
