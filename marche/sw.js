// Ihatov 出店記録 Service Worker。版を上げると古いキャッシュが消える。
// 版はこのファイルの VERSION だけが正(画面の版表示は sw に問い合わせる)。ファイルを足したら FILES にも足す(tests/sw.test.mjs が確かめる)。
const VERSION = '2.0.0+23bc5d20';
const CACHE = 'marche-' + VERSION;
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
  'img/home-night.jpg', 'img/home-night-sm.jpg',
  'vendor/xlsx.full.min.js',
  'app/main.js', 'app/util.js', 'app/db.js', 'app/model.js', 'app/io.js', 'app/weather.js', 'app/forecast.js', 'app/analytics.js',
  'app/ui/api.js', 'app/ui/common.js', 'app/ui/home.js', 'app/ui/events.js', 'app/ui/plan.js', 'app/ui/result.js',
  'app/ui/sell.js', 'app/ui/close.js', 'app/ui/analysis.js', 'app/ui/catalog.js', 'app/ui/settings.js', 'app/ui/onboarding.js', 'app/ui/sample.js', 'app/ui/shell.js', 'app/ui/prep.js', 'app/ui/people.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' })))))); // 1つでも失敗したら reject → 古い版のまま残る
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('marche-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  else if (e.data && e.data.type === 'VERSION' && e.ports && e.ports[0]) e.ports[0].postMessage({ version: VERSION });
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // 外部 API(open-meteo など)はネットワークのみ
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
