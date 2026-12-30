// Execulist service worker
// Bump CACHE_VERSION whenever you deploy changes — old caches are purged on activate.
const CACHE_VERSION = 'execulist-v14';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png'
];
const ON_GITHUB_IO = self.location.hostname.endsWith('github.io');

// Install: pre-cache the app shell, activate immediately.
self.addEventListener('install', (event) => {
  if (ON_GITHUB_IO) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

// Activate: drop any old cache versions, take control of open pages.
self.addEventListener('activate', (event) => {
  if (ON_GITHUB_IO) {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('execulist')).map((k) => caches.delete(k)))
      ).then(() => {
        const ownScope = new URL('./', self.location.href).href;
        if (self.registration.scope === ownScope) return self.registration.unregister();
      })
    );
    return;
  }
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch strategy:
//  - Navigations / HTML  -> network-first (you always get the newest build when online,
//                            falling back to cache offline). This prevents the stale-build trap.
//  - Everything else     -> cache-first (fast, works offline), refreshed in the background.
self.addEventListener('fetch', (event) => {
  if (ON_GITHUB_IO) return;
  const req = event.request;
  if (req.method !== 'GET') return;

  const isHTML = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');

  if (isHTML) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
