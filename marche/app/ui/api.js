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

export const STORES = ['products', 'markets', 'events', 'lines', 'sales', 'expenses', 'stock', 'settings'];
export const DEFAULT_SETTINGS = {
  id: 'app', shopName: 'ihatov', sheetUrl: '', serviceLevelCap: 0.95, helperMode: false,
  seasons: { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] },
};
export const settings = () => ({ ...DEFAULT_SETTINGS, ...(db.get('settings', 'app') || {}) });
export const saveSettings = patch => db.put('settings', { ...settings(), ...patch, id: 'app' });

// weather.js
export const searchPlace = q => call(weatherNS, ['searchPlace', 'geocode', 'searchPlaces'], q);
export const weatherFor = o => call(weatherNS, ['getWeather', 'weatherFor', 'fetchWeather'], o);
// io.js
export const csvOf = kind => call(ioNS, ['exportCSV', 'toCSV'], kind);
export const backupText = () => call(ioNS, ['exportBackup', 'backupJSON']);
export const restoreText = (text, mode) => call(ioNS, ['restoreBackup', 'importBackup'], text, mode);
export const parseFile = file => call(ioNS, ['parseFile', 'readFile'], file);
export const guessMapping = headers => (pick(ioNS, ['guessMapping']) || (() => ({})))(headers);
export const importRows = (rows, mapping, opts) => call(ioNS, ['importRows', 'importTable'], rows, mapping, opts);
export const sendSheet = url => call(ioNS, ['sendToSheet', 'sendSheet'], url);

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
