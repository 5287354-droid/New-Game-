// db.js — IndexedDB 永続化 + メモリキャッシュ。indexedDB が無い/memory:true ならメモリのみ。
export const STORES = ['products', 'markets', 'events', 'lines', 'sales', 'expenses', 'stock', 'settings'];
const DB_NAME = 'marche-cho';

export function defaultSettings() {
  return {
    id: 'app',
    seasons: { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] },
    sheetUrl: '', shopName: 'ihatov', serviceLevelCap: 0.95, helperMode: false,
  };
}

let cache = {};
let idb = null;
let listeners = new Set();
const resetCache = () => { cache = {}; for (const s of STORES) cache[s] = new Map(); };
resetCache();

const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const txDone = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
const notify = (store, id) => { for (const f of [...listeners]) { try { f({ store, id }); } catch (e) { /* ignore */ } } };

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function init(opts = {}) {
  resetCache();
  idb = null;
  const useMem = opts.memory || typeof indexedDB === 'undefined';
  if (!useMem) {
    try {
      idb = await openDB();
      for (const s of STORES) {
        const rows = await req(idb.transaction(s).objectStore(s).getAll());
        for (const o of rows) cache[s].set(o.id, o);
      }
    } catch (e) { idb = null; resetCache(); }
  }
  if (!cache.settings.has('app')) await put('settings', defaultSettings());
  else {
    // 足りない設定項目を補う
    const cur = cache.settings.get('app'), def = defaultSettings();
    let changed = false;
    for (const k of Object.keys(def)) if (cur[k] === undefined) { cur[k] = def[k]; changed = true; }
    if (changed) await put('settings', cur);
  }
  return db;
}

const all = store => [...cache[store].values()];
const get = (store, id) => cache[store].get(id);
const where = (store, fn) => all(store).filter(fn);

async function persist(store, fn) {
  if (!idb) return;
  const tx = idb.transaction(store, 'readwrite');
  fn(tx.objectStore(store));
  await txDone(tx);
}
async function put(store, obj) {
  if (!cache[store]) throw new Error('unknown store ' + store);
  if (obj.id === undefined || obj.id === null) throw new Error('id がありません');
  cache[store].set(obj.id, obj);
  await persist(store, s => s.put(clone(obj)));
  notify(store, obj.id);
  return obj;
}
async function del(store, id) {
  cache[store].delete(id);
  await persist(store, s => s.delete(id));
  notify(store, id);
}
const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };

async function exportAll() {
  const data = {};
  for (const s of STORES) data[s] = clone(all(s));
  return { version: 1, exportedAt: new Date().toISOString(), data };
}

async function importAll(dump, { mode = 'merge' } = {}) {
  if (!dump || typeof dump !== 'object' || !dump.data) throw new Error('バックアップの形式がちがいます');
  if (mode === 'replace') {
    for (const s of STORES) {
      cache[s] = new Map();
      await persist(s, st => st.clear());
    }
  }
  for (const s of STORES) {
    const rows = dump.data[s];
    if (!Array.isArray(rows)) continue;
    for (const o of rows) {
      if (!o || o.id === undefined) continue;
      if (s === 'settings' && mode === 'merge' && cache.settings.has(o.id)) { cache.settings.set(o.id, { ...cache.settings.get(o.id), ...o }); await persist(s, st => st.put(clone(cache.settings.get(o.id)))); continue; }
      cache[s].set(o.id, o);
      await persist(s, st => st.put(clone(o)));
    }
  }
  if (!cache.settings.has('app')) await put('settings', defaultSettings());
  notify('*', null);
}

export const db = { init, all, get, put, del, where, onChange, exportAll, importAll, STORES };
export default db;
