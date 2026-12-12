// オフラインで動かす: 初回にアプリ一式(precache.json)をしまい、以後はしまった物を先に返す(裏で新しくする)。
// precache.json は node tools/pwa/precache.mjs で作る(ファイルを足したら作りなおす)。
const CACHE = 'diorama-v4';   // 版を出すたびに上げる(前に遊んだ人に古い版が1回出るのをふせぐ)
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    try {
      const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
      await c.addAll(list.files);
    } catch (err) { await c.addAll(['./', 'index.html', 'src/main.js']); }
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    return r || (req.mode === 'navigate' ? c.match('index.html') : new Response('', { status: 504 }));
  })());
});
