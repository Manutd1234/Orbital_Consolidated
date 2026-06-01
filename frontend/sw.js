// StudyBuddy service worker (PRD Feature 7).
// Cache-first for static assets, network-first for the Obital API.
const CACHE = 'studybuddy-v2';
const STATIC = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/api.js',
  './js/state.js',
  './js/views.js',
  './js/chatbot.js',
  './js/config.js',
  './js/seed.js',
  './js/fx.js',
  './js/tts.js',
  './manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(STATIC)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Never cache cross-origin API calls (the Obital backend) — always network-first.
  if (url.port === '8000' || url.pathname.startsWith('/api') || url.pathname.startsWith('/chat')) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    return;
  }
  // Static: network-first (always serve latest when online), fall back to cache
  // when offline. Avoids stale assets during active development.
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      if (e.request.method === 'GET' && res.ok) caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
  );
});
