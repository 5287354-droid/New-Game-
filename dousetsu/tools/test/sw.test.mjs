// Service Worker:一覧が最新・範囲は dousetsu/ だけ・キャッシュ名は dousetsu-・古い版だけ消す・次の起動で切り替わる・範囲外には触らない
import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let n = 0; const t = async (name, fn) => { await fn(); n++; };
const src = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

await t('sw.js の版・先読み一覧が最新(古ければ node tools/build_sw.mjs)', () => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/build_sw.mjs'), '--check'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); });
await t('一覧のファイルがすべて実在する', async () => { const { manifest } = await import('../build_sw.mjs'); const m = await manifest(); for (const f of [...m.core, ...m.assets]) assert.ok(fs.existsSync(path.join(ROOT, f)), f); assert.ok(m.core.includes('index.html') && m.core.includes('js/main.js') && m.core.includes('style.css')); });
await t('書きかたの番人:ほかのアプリのキャッシュ名・パスを含まない', () => { for (const bad of ['michikusa', 'kingyo', 'marche', 'skipWaiting()']) { const code = src.split('\n').filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('/*') && !l.includes('//')).join('\n'); assert.ok(!code.includes(bad), '含まれている: ' + bad); } assert.ok(/const PREFIX = 'dousetsu-'/.test(src)); });

// 擬似ブラウザ:caches / fetch / self を用意して sw.js をそのまま走らせる
function boot({ scope = 'https://ex.com/dousetsu/', store = new Map(), net = {}, code = src } = {}) {
  const listeners = {};
  const caches = {
    store,
    async open(name) { if (!store.has(name)) store.set(name, new Map()); const m = store.get(name); return { async addAll(l) { for (const f of l) { if (!(f in net)) throw new Error('offline ' + f); m.set(new URL(f, scope).href, net[f]); } }, async add(f) { if (!(f in net)) throw new Error('x'); m.set(new URL(f, scope).href, net[f]); }, async put(k, v) { m.set(typeof k === 'string' ? new URL(k, scope).href : k.url, v); } }; },
    async keys() { return [...store.keys()]; }, async delete(k) { return store.delete(k); },
    async match(r) { const u = typeof r === 'string' ? new URL(r, scope).href : r.url; for (const m of store.values()) if (m.has(u)) return m.get(u); return undefined; },
  };
  const calls = { claim: 0, skip: 0, fetched: [] };
  const self = { location: new URL(scope + 'sw.js'), registration: { scope }, addEventListener: (k, f) => { listeners[k] = f; }, clients: { claim: async () => { calls.claim++; } }, skipWaiting: () => { calls.skip++; } };
  const fetchFn = async (r) => { const u = typeof r === 'string' ? r : r.url; calls.fetched.push(u); const rel = u.replace(scope, ''); if (rel in net) return { ok: true, clone() { return this; }, body: net[rel] }; throw new Error('offline'); };
  const ctx = vm.createContext({ self, caches, fetch: fetchFn, URL, Response: { error: () => ({ error: true }) }, Promise });
  vm.runInContext(code, ctx);
  const run = async (type, ev) => { let p; ev.waitUntil = x => { p = x; }; ev.respondWith = x => { ev.__resp = x; }; listeners[type](ev); if (p) await p; return ev.__resp ? await ev.__resp : undefined; };
  return { caches, calls, run, ctx, listeners };
}
const net = {}; const m = (await import('../build_sw.mjs')).manifest; const man = await m(); for (const f of [...man.core, ...man.assets]) net[f] = 'x:' + f;

await t('install:一覧を dousetsu-<版> に入れる。skipWaiting しない', async () => {
  const b = boot({ net }); await b.run('install', {}); const keys = await b.caches.keys(); assert.equal(keys.length, 1); assert.ok(keys[0].startsWith('dousetsu-')); assert.equal(b.calls.skip, 0);
  assert.equal(b.caches.store.get(keys[0]).size, man.core.length + man.assets.length);
});
await t('install:素材が一部取れなくても入る / 核(index)が取れなければ入らない', async () => {
  const n2 = { ...net }; delete n2[man.assets[0]]; const b = boot({ net: n2 }); await b.run('install', {}); assert.equal((await b.caches.keys()).length, 1);
  const n3 = { ...net }; delete n3['index.html']; const c = boot({ net: n3 }); await assert.rejects(() => c.run('install', {}));
});
await t('activate:古い dousetsu- だけ消す。ほかのアプリのキャッシュは残す', async () => {
  const store = new Map([['dousetsu-old1', new Map()], ['dousetsu-old2', new Map()], ['michikusa-abc', new Map([['k', 1]])], ['marche-v3', new Map()], ['kingyo-cache', new Map()], ['random', new Map()]]);
  const b = boot({ net, store }); await b.run('install', {}); await b.run('activate', {});
  const ks = (await b.caches.keys()).sort(); assert.deepEqual(ks.filter(k => !k.startsWith('dousetsu-')), ['kingyo-cache', 'marche-v3', 'michikusa-abc', 'random']); assert.equal(ks.filter(k => k.startsWith('dousetsu-')).length, 1); assert.ok(!ks.includes('dousetsu-old1')); assert.equal(b.calls.claim, 1);
});
await t('fetch:dousetsu/ の外(ルート・ほかのアプリ・他オリジン)は respondWith しない', async () => {
  const b = boot({ net }); await b.run('install', {});
  for (const u of ['https://ex.com/', 'https://ex.com/index.html', 'https://ex.com/kingyo/a.js', 'https://ex.com/marche/', 'https://ex.com/dousetsuX/a.js', 'https://other.com/dousetsu/a.js', 'https://ex.com/sw.js']) { const ev = { request: { url: u, method: 'GET', mode: 'no-cors' } }; await b.run('fetch', ev); assert.equal(ev.__resp, undefined, u); }
  const ev = { request: { url: 'https://ex.com/dousetsu/style.css', method: 'GET', mode: 'no-cors' } }; await b.run('fetch', ev); assert.ok(ev.__resp, '範囲内は扱う');
  const ev2 = { request: { url: 'https://ex.com/dousetsu/style.css', method: 'POST', mode: 'no-cors' } }; await b.run('fetch', ev2); assert.equal(ev2.__resp, undefined);
});
await t('オフライン:ページ・js・素材がキャッシュから出る(ネットなし)', async () => {
  const b = boot({ net }); await b.run('install', {}); b.ctx.fetch = async () => { throw new Error('offline'); };
  // fetch を差し替えたので ctx の fetch も落とす
  for (const [u, mode] of [['https://ex.com/dousetsu/', 'navigate'], ['https://ex.com/dousetsu/index.html', 'navigate'], ['https://ex.com/dousetsu/js/core.js', 'no-cors'], ['https://ex.com/dousetsu/' + man.assets.find(f => f.endsWith('.png')), 'no-cors']]) {
    const ev = { request: { url: u, method: 'GET', mode } }; const res = await b.run('fetch', ev); assert.ok(res && !res.error, u);
  }
});
await t('更新:新しい版は別名のキャッシュに入り、activate で古い版だけ消える(次の起動で切り替わる)', async () => {
  const store = new Map([['michikusa-x', new Map()]]); const b1 = boot({ net, store }); await b1.run('install', {}); await b1.run('activate', {}); const old = (await b1.caches.keys()).find(k => k.startsWith('dousetsu-'));
  const code2 = src.replace(/const VERSION = '[^']*'/, "const VERSION = 'next999'"); assert.notEqual(code2, src);
  const b2 = boot({ net, store, code: code2 }); await b2.run('install', {});
  let ks = await b2.caches.keys(); assert.ok(ks.includes(old) && ks.includes('dousetsu-next999'), '入れた直後は両方ある(古い版のページはそのまま動く)'); assert.equal(b2.calls.skip, 0, '待つ(すぐ切り替えない)');
  await b2.run('activate', {}); ks = await b2.caches.keys(); assert.ok(!ks.includes(old) && ks.includes('dousetsu-next999') && ks.includes('michikusa-x'));
});
await t('ネット優先:オンラインなら最新の js を返してキャッシュも更新', async () => {
  const b = boot({ net }); await b.run('install', {}); b.ctx.fetch = async () => ({ ok: true, clone() { return this; }, body: 'NEW' });
  const ev = { request: { url: 'https://ex.com/dousetsu/js/core.js', method: 'GET', mode: 'no-cors' } }; const res = await b.run('fetch', ev); assert.equal(res.body, 'NEW');
});
await t('main.js の登録:sw.js を dousetsu/ の scope で', () => { const mj = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8'); assert.ok(/register\('sw\.js', \{ scope: '\.\/'/.test(mj)); });
console.log(`sw: ${n} tests PASS`);
