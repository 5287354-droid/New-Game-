// db.js — 保存。IndexedDB(本番) / メモリ(テスト)。全ストアを読み込んでメモリにも持つ。
// 書き込みはまず保存先に書き、成功してからキャッシュを変える(失敗したら reject・キャッシュはそのまま)。
export const STORES = ['products', 'markets', 'events', 'lines', 'sales', 'expenses', 'stock', 'settings',
  'stockLog', 'people', 'visits', 'words'];   // 3.0: 在庫の動き・お客様・来店・宝物のことば
export const SNAP_STORE = 'snapshots';          // 自動退避(バックアップの書き出しには含めない)
const ALL_STORES = [...STORES, SNAP_STORE];
const DB_NAME = 'marche-cho';
const DB_VERSION = 3;                           // 2: snapshots ストア / 3: stockLog・people・visits・words ストア(既存データはそのまま)
const KEEP_SNAPSHOTS = 5;
const CHANNEL = 'marche-db';

export function defaultSettings() {
  return {
    id: 'app',
    seasons: { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] },
    sheetUrl: '', shopName: 'ihatov', serviceLevelCap: 0.95, helperMode: false, cashStartDefault: 0,
    checklistItems: ['テント', 'テーブル', '什器', 'レジ', '釣り銭', '包装資材', '値札・POP', '保冷バッグ'],
  };
}

const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const errText = e => (e && (e.message || e.name)) ? String(e.message || e.name) : String(e || '不明なエラー');

// ---------- 保存先 ----------
// backend: { loadAll(store)→Promise<rows>, write(ops)→Promise (1 トランザクション), close() }
//   ops: [{store, put:obj} | {store, del:id} | {store, clear:true}]
export function createMemoryBackend() {
  const data = {}; for (const s of ALL_STORES) data[s] = new Map();
  return {
    kind: 'memory', data,
    async loadAll(store) { return [...data[store].values()].map(clone); },
    async write(ops) {
      for (const o of ops) if (!data[o.store]) throw new Error('unknown store ' + o.store);
      for (const o of ops) {
        if (o.clear) data[o.store].clear();
        else if (o.del !== undefined) data[o.store].delete(o.del);
        else data[o.store].set(o.put.id, clone(o.put));
      }
    },
    close() {},
  };
}

const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const txDone = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('transaction aborted')); });

function openIDB(factory, onLost, onBlocked) {
  return new Promise((res, rej) => {
    const r = factory.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => { for (const s of ALL_STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => {
      const d = r.result;
      d.onclose = () => onLost(d, 'close');
      // 新しい版が開こうとしている: 自分の接続を閉じて道をあける(古い版のタブが新しい版を止めない)。開き直しはしない
      d.onversionchange = () => { try { d.close(); } catch (e) { /* ignore */ } onLost(d, 'versionchange'); };
      res(d);
    };
    r.onerror = () => rej(r.error || new Error('IndexedDB を開けません'));
    r.onblocked = () => { if (onBlocked) onBlocked(); };   // 待つ(ほかの画面が閉じれば onsuccess が来る)
  });
}

export function createIdbBackend(factory, { onLost, onBlocked } = {}) {
  let d = null;
  const lost = (x, why) => { if (d === x) d = null; if (onLost) onLost(why); };
  const open = async () => { d = await openIDB(factory, lost, onBlocked); return d; };
  const getDB = async () => d || open();
  const be = {
    kind: 'idb',
    open,
    async loadAll(store) { const x = await getDB(); return req(x.transaction(store).objectStore(store).getAll()); },
    async write(ops) {
      const run = async () => {
        const x = await getDB();
        const names = [...new Set(ops.map(o => o.store))];
        const tx = x.transaction(names, 'readwrite');
        const done = txDone(tx);
        for (const o of ops) {
          const st = tx.objectStore(o.store);
          if (o.clear) st.clear(); else if (o.del !== undefined) st.delete(o.del); else st.put(clone(o.put));
        }
        await done;
      };
      try { await run(); }
      catch (e) {
        // iOS で裏に回ったあと接続が切れていることがある: 開き直して 1 回だけやり直す
        if (e && (e.name === 'InvalidStateError' || e.name === 'UnknownError' || /connection|closed/i.test(String(e.message)))) { d = null; await run(); }
        else throw e;
      }
    },
    close() { try { if (d) d.close(); } catch (e) { /* ignore */ } d = null; },
  };
  return be;
}

// ---------- DB ----------
export function createDB() {
  let cache = {};
  let backend = null;
  let channel = null;
  let listeners = new Set(), errListeners = new Set();
  let sampleMode = false;
  let dead = false;          // 保存先がない(開けなかった)
  const tabId = rid();
  const status = { mode: 'memory', ok: true, error: null, blocked: false };
  const resetCache = () => { cache = {}; for (const s of STORES) cache[s] = new Map(); };
  resetCache();

  const notify = (store, id) => { for (const f of [...listeners]) { try { f({ store, id }); } catch (e) { /* ignore */ } } };
  const fail = (e, ctx) => {
    status.ok = false; status.error = errText(e);
    for (const f of [...errListeners]) { try { f(status.error, ctx); } catch (x) { /* ignore */ } }
  };
  const good = () => { status.ok = true; status.error = null; status.blocked = false; };
  const blocked = () => {
    status.blocked = true;
    for (const f of [...errListeners]) { try { f('ほかの画面のマルシェ帳が開いたままです。閉じてください', 'blocked'); } catch (x) { /* ignore */ } }
  };
  const post = msg => { try { if (channel) channel.postMessage({ ...msg, tab: tabId }); } catch (e) { /* ignore */ } };

  async function reload(store) {
    const rows = await backend.loadAll(store);
    const m = new Map(); for (const o of rows) m.set(o.id, o);
    cache[store] = m;
  }
  async function onMessage(ev) {
    const m = ev && ev.data; if (!m || m.tab === tabId || !backend) return;
    try {
      const stores = m.store === '*' ? STORES : (STORES.includes(m.store) ? [m.store] : []);
      for (const s of stores) { await reload(s); notify(s, m.id === undefined ? null : m.id); }
    } catch (e) { /* 読み直せなくても今の表示は保つ */ }
  }

  async function reconnect(why) {
    if (!backend || backend.kind !== 'idb') return;
    try {
      await backend.open();
      for (const s of STORES) await reload(s);
      good(); notify('*', null);
    } catch (e) { fail(new Error('保存先との接続が切れました(' + why + '): ' + errText(e)), 'reconnect'); }
  }

  async function init(opts = {}) {
    if (backend) { try { backend.close(); } catch (e) { /* ignore */ } }
    if (channel) { try { channel.close(); } catch (e) { /* ignore */ } channel = null; }
    resetCache(); backend = null; dead = false; status.mode = 'memory'; status.ok = true; status.error = null; status.blocked = false;
    const factory = opts.indexedDB || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    if (opts.backend) { backend = opts.backend; status.mode = backend.kind === 'memory' ? 'memory' : 'idb'; }
    else if (opts.memory) { backend = createMemoryBackend(); }
    else if (!factory) { backend = createMemoryBackend(); dead = true; fail(new Error('この環境では保存機能(IndexedDB)が使えません'), 'init'); return api; }
    else {
      status.mode = 'idb';
      try {
        const b = createIdbBackend(factory, { onBlocked: blocked, onLost: why => { if (why !== 'versionchange') reconnect(why); } });
        await b.open();
        status.blocked = false;
        backend = b;
      } catch (e) {
        backend = createMemoryBackend(); status.mode = 'memory'; dead = true;
        fail(e, 'init');
        return api;
      }
    }
    try { for (const s of STORES) await reload(s); }
    catch (e) { if (status.mode === 'idb') { backend = createMemoryBackend(); status.mode = 'memory'; resetCache(); } dead = true; fail(e, 'init'); return api; }
    // 足りない設定項目を補う
    const def = defaultSettings();
    const cur = cache.settings.get('app');
    try {
      if (!cur) await put('settings', def);
      else {
        const next = { ...cur }; let changed = false;
        for (const k of Object.keys(def)) if (next[k] === undefined) { next[k] = def[k]; changed = true; }
        if (changed) await put('settings', next);
      }
    } catch (e) { /* put が fail() 済み */ }
    if (status.mode === 'idb' || opts.channel) {
      try {
        channel = opts.channel || (typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null);
        if (channel) channel.onmessage = onMessage;
      } catch (e) { channel = null; }
    }
    return api;
  }

  const all = store => [...cache[store].values()];
  const get = (store, id) => cache[store].get(id);
  const where = (store, fn) => all(store).filter(fn);

  async function write(ops) {
    if (!backend || dead) throw new Error('保存できない状態です。アプリを開き直してください');
    try { await backend.write(ops); good(); }
    catch (e) { fail(e, 'write'); throw e; }
  }

  async function put(store, obj) {
    if (!cache[store]) throw new Error('unknown store ' + store);
    if (!obj || obj.id === undefined || obj.id === null) throw new Error('id がありません');
    if (sampleMode && store !== 'settings' && obj.sample === undefined) obj.sample = true;
    await write([{ store, put: obj }]);
    cache[store].set(obj.id, obj);
    post({ store, id: obj.id });
    notify(store, obj.id);
    return obj;
  }
  async function del(store, id) {
    if (!cache[store]) throw new Error('unknown store ' + store);
    await write([{ store, del: id }]);
    cache[store].delete(id);
    post({ store, id });
    notify(store, id);
  }
  // 複数の書き込みを 1 回で(途中で止まっても半端にならない)
  async function batch(ops) {
    const clean = ops.filter(o => cache[o.store]);
    if (!clean.length) return;
    await write(clean);
    for (const o of clean) {
      if (o.put) { cache[o.store].set(o.put.id, o.put); } else if (o.del !== undefined) cache[o.store].delete(o.del);
    }
    for (const s of new Set(clean.map(o => o.store))) { post({ store: s, id: null }); notify(s, null); }
  }
  const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
  const onError = fn => { errListeners.add(fn); return () => errListeners.delete(fn); };

  async function exportAll() {
    const data = {};
    for (const s of STORES) data[s] = clone(all(s));
    return { version: 1, exportedAt: new Date().toISOString(), data };
  }
  const countsOf = data => { const c = {}; for (const s of STORES) if (s !== 'settings') c[s] = Array.isArray(data[s]) ? data[s].length : 0; return c; };

  // ---------- スナップショット(自動退避) ----------
  async function snapshot(label = '') {
    const dump = await exportAll();
    const snap = { id: 'snap-' + rid(), at: dump.exportedAt, label, counts: countsOf(dump.data), dump };
    const olds = (await backend.loadAll(SNAP_STORE)).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    const drop = olds.slice(KEEP_SNAPSHOTS - 1);
    await write([{ store: SNAP_STORE, put: snap }, ...drop.map(o => ({ store: SNAP_STORE, del: o.id }))]);
    return { id: snap.id, at: snap.at, label, counts: snap.counts };
  }
  async function listSnapshots() {
    const rows = await backend.loadAll(SNAP_STORE);
    return rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).map(({ id, at, label, counts }) => ({ id, at, label, counts }));
  }
  async function restoreSnapshot(id) {
    const rows = await backend.loadAll(SNAP_STORE);
    const s = rows.find(r => r.id === id);
    if (!s) throw new Error('戻す記録が見つかりません');
    await importAll(s.dump, { mode: 'replace', label: '戻す前' });
    return { at: s.at, label: s.label, counts: s.counts };
  }

  async function importAll(dump, { mode = 'merge', label = '復元前' } = {}) {
    if (!dump || typeof dump !== 'object' || !dump.data) throw new Error('バックアップの形式がちがいます');
    const ops = [];
    const next = {}; for (const s of STORES) next[s] = mode === 'replace' ? new Map() : new Map(cache[s]);
    if (mode === 'replace') {
      const hasData = STORES.some(s => s !== 'settings' && cache[s].size);
      if (hasData) await snapshot(label);
      for (const s of STORES) ops.push({ store: s, clear: true });
    }
    for (const s of STORES) {
      const rows = dump.data[s];
      if (!Array.isArray(rows)) continue;
      for (const o of rows) {
        if (!o || o.id === undefined) continue;
        let v = o;
        if (s === 'settings' && mode === 'merge' && next.settings.has(o.id)) v = { ...next.settings.get(o.id), ...o };
        next[s].set(o.id, v);
        ops.push({ store: s, put: v });
      }
    }
    if (!next.settings.has('app')) { const d = defaultSettings(); next.settings.set('app', d); ops.push({ store: 'settings', put: d }); }
    await write(ops);               // 1 つのトランザクション
    for (const s of STORES) cache[s] = next[s];
    post({ store: '*', id: null });
    notify('*', null);
  }

  // サンプル投入中だけ true にすると、put したレコードすべてに sample:true が付く
  const setSampleMode = on => { sampleMode = !!on; };

  const api = {
    init, all, get, put, del, where, batch, onChange, onError, exportAll, importAll,
    snapshot, listSnapshots, restoreSnapshot, setSampleMode,
    STORES, status, _reload: reload, _tabId: tabId,
  };
  return api;
}

export const db = createDB();
export default db;
