// なわばりねこ オフライン用。中身を変えたら VERSION を上げる
const VERSION = '1.0.0', CACHE = 'nawabari-' + VERSION;
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/engine.js', 'js/puzzles.js', 'js/cats.js', 'js/ui.js', 'fonts/dela.woff2', 'fonts/maru.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nawabari-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
