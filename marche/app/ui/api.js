// core / brain のモジュールへの窓口。名前の違いはここだけで吸収する。
import * as utilNS from '../util.js';
import * as dbNS from '../db.js';
import * as modelNS from '../model.js';
import * as ioNS from '../io.js';
import * as weatherNS from '../weather.js';
import * as forecastNS from '../forecast.js';
import * as analyticsNS from '../analytics.js';

export const util = utilNS.util || utilNS;
export const db = dbNS.db || dbNS.default || dbNS;
export const model = modelNS.model || modelNS;
export const forecast = forecastNS.forecast || forecastNS;
export const analytics = analyticsNS.analytics || analyticsNS;

const pick = (ns, names) => { for (const n of names) if (typeof ns[n] === 'function') return ns[n]; return null; };
async function call(ns, names, ...args) {
  const f = pick(ns, names);
  if (!f) throw new Error('この機能はまだ使えません(' + names[0] + ')');
  return f(...args);
}

export const STORES = ['products', 'markets', 'events', 'lines', 'sales', 'expenses', 'stock', 'settings', 'stockLog', 'people', 'visits', 'words'];
export const DEFAULT_SETTINGS = {
  id: 'app', shopName: 'ihatov', sheetUrl: '', serviceLevelCap: 0.95, helperMode: false,
  seasons: { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] },
};
export const settings = () => ({ ...DEFAULT_SETTINGS, ...(db.get('settings', 'app') || {}) });
export const saveSettings = patch => db.put('settings', { ...settings(), ...patch, id: 'app' });
// core 班の新しい API はあれば使い、無ければ従来の動き
export const has = (obj, name) => obj && typeof obj[name] === 'function';
export const dbStatus = () => db.status || { mode: 'idb', ok: true };
// 書き出す。戻り値は io.saveFile の 'downloaded' | 'shared' | 'cancelled'。記録(lastBackupAt)は呼び出し側が確かめてから markBackedUp する
export const backupNow = () => ioNS.downloadBackup();
export const markBackedUp = () => saveSettings({ lastBackupAt: new Date().toISOString() });
export const readBackupText = file => (file.text ? file.text() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file); }));
export const migrateAfter = async () => {
  try { if (has(model, 'migrateV2')) await model.migrateV2(); } catch (e) { console.error(e); }
  try { if (has(model, 'migrateV3')) await model.migrateV3(); } catch (e) { console.error(e); }
  try { if (has(model, 'migrateV4')) await model.migrateV4(); } catch (e) { console.error(e); }
  try { if (has(model, 'migrateV5')) await model.migrateV5(); } catch (e) { console.error(e); }
};
export const restoreText = async (text, mode) => { const r = await ioNS.restoreFromText(text, { mode }); await migrateAfter(); return r; };
export async function inspectBackup(text) {
  if (has(ioNS, 'inspectBackup')) return ioNS.inspectBackup(text);
  const d = JSON.parse(String(text).replace(/^\uFEFF/, '')); if (!d || !d.data) throw new Error('バックアップの形式がちがいます');
  const counts = Object.fromEntries(Object.entries(d.data).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));
  const latest = (d.data.events || []).reduce((a, e) => (e.date > a ? e.date : a), '');
  return { exportedAt: d.exportedAt, counts, newerThanCurrent: !!(d.exportedAt && latest && d.exportedAt.slice(0, 10) >= latest) };
}
export const previewImport = (rows, map) => has(ioNS, 'previewImport') ? ioNS.previewImport(rows, map) : null;

// weather.js
export const searchPlace = q => weatherNS.geocode(q);
export const weatherFor = ({ lat, lon, date }) => weatherNS.getWeather(lat, lon, date);
// io.js
// ファイル名は「出店記録_出店_2026-11-29.csv」の形(日本語+拡張子)。iOS は io.saveFile が navigator.share({files}) を優先する
const CSV_NAME = { events: '出店', sales: '販売明細', products: '商品別', expenses: '経費' };
export const csvFileName = (kind, d = new Date()) => `出店記録_${CSV_NAME[kind] || kind}_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv`;
export const downloadCSV = kind => {
  const k = ioNS.CSV_KINDS && ioNS.CSV_KINDS[kind];
  if (!k || !has(ioNS, 'saveFile') || !has(ioNS, 'csvOf')) return ioNS.downloadCSV(kind);
  return ioNS.saveFile(csvFileName(kind), ioNS.csvOf(k[1]()), 'text/csv');
};
export const downloadBackup = () => ioNS.downloadBackup();
export const restoreFile = async (file, mode) => { const r = await ioNS.restoreFromFile(file, { mode }); await migrateAfter(); return r; };
export const parseFile = (file, opt) => ioNS.parseImport(file, opt);
export const applyImport = (rows, map) => ioNS.applyImport(rows, map);
export const sendSheet = async url => { const r = await ioNS.sendToSheet(url); await saveSettings({ lastSheetSentAt: new Date().toISOString() }); return r; };
export const IMPORT_FIELDS = ioNS.IMPORT_FIELDS;
export function loadXLSX() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = './vendor/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Excel の部品を読めません'));
    document.head.appendChild(s);
  });
}

export const products = () => db.all('products').slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export const activeProducts = () => products().filter(p => p.status !== 'ended');
export const productOf = id => db.get('products', id);
export const marketOf = id => db.get('markets', id);
export const eventsSorted = () => db.all('events').slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
export const linesOf = eventId => db.where('lines', l => l.eventId === eventId);
export const salesOf = eventId => db.where('sales', s => s.eventId === eventId).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
export const names = () => ({
  product: Object.fromEntries(db.all('products').map(p => [p.id, p.name])),
  market: Object.fromEntries(db.all('markets').map(m => [m.id, m.name])),
});

// historyRows に、客数・出店の費用・当時の推奨数を足したもの(分析・答え合わせ用)
export function richRows() {
  let rows = [];
  try { rows = model.historyRows(); } catch (e) { return []; }
  const cache = {};
  const evInfo = id => cache[id] || (cache[id] = (() => { try { const s = model.eventSummary(id); const e = db.get('events', id); return { customers: e && e.customers != null ? e.customers : null, eventCost: s.fee + s.expenses }; } catch (e) { return {}; } })());
  return rows.map(r => ({ ...r, ...evInfo(r.eventId), recommended: (db.get('lines', r.eventId + ':' + r.productId) || {}).recommended }));
}
