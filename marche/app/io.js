// io.js — CSV/JSON 書き出し、バックアップ復元、Excel/CSV 取り込み、Googleスプレッドシート送信
import { db } from './db.js';
import { uid, weekdayOf, WEEKDAY_LABEL, hhmmOf, WEATHER_CODE_OF_LABEL, toISODate, nowISO } from './util.js';
import { eventSummary, salesOf, linesOf, migrateV4, migrateV5 } from './model.js';

let _fetch = null;
export function setFetch(fn) { _fetch = fn; }

// ---------- CSV ----------
const esc = v => {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
// columns: ['key'] か [{key,label}]。先頭に BOM(Excel で文字化けしない)
export function toCSV(rows, columns) {
  const cols = columns.map(c => (typeof c === 'string' ? { key: c, label: c } : c));
  const lines = [cols.map(c => esc(c.label ?? c.key)).join(',')];
  for (const r of rows) lines.push(cols.map(c => esc(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

const mname = id => (db.get('markets', id) || {}).name || '';
const pname = id => (db.get('products', id) || {}).name || '';

export function tableEvents() {
  const rows = db.all('events').sort((a, b) => (a.date < b.date ? -1 : 1)).map(ev => {
    const s = eventSummary(ev.id);
    const w = ev.weather || {};
    return {
      date: ev.date, eventName: ev.eventName || '', organizer: ev.organizer || '', wd: WEEKDAY_LABEL[weekdayOf(ev.date)], market: mname(ev.marketId), start: ev.startTime, end: ev.endTime,
      status: { planned: '予定', live: '出店中', closed: '締め済み' }[ev.status] || ev.status,
      weather: w.label || '', tMax: w.tMax ?? '', tMin: w.tMin ?? '', precip: w.precip ?? '', crowd: ev.crowd ?? '', customers: ev.customers ?? '', salesAmount: s.salesAmount, sellRate: s.sellRate === null ? '' : Math.round(s.sellRate * 1000) / 10,
      sales: s.sales, register: s.registerTotal ?? '', regDiff: s.registerDiff ?? '', cost: s.cost, fee: s.fee, expenses: s.expenses, profit: s.profit,
      wage: s.timeWage === null ? '' : Math.round(s.timeWage), memo: ev.memo || '',
    };
  });
  return { name: '出店', rows, columns: [
    { key: 'date', label: '日付' }, { key: 'eventName', label: 'イベント名' }, { key: 'organizer', label: '主催者' }, { key: 'wd', label: '曜日' }, { key: 'market', label: 'マルシェ' }, { key: 'start', label: '開始' }, { key: 'end', label: '終了' },
    { key: 'status', label: '状態' }, { key: 'weather', label: '天気' }, { key: 'tMax', label: '最高気温' }, { key: 'tMin', label: '最低気温' }, { key: 'precip', label: '降水量' },
    { key: 'crowd', label: '人出' }, { key: 'customers', label: '会計数' }, { key: 'sales', label: '売上' }, { key: 'register', label: 'レジ合計' }, { key: 'regDiff', label: 'レジとの差' }, { key: 'cost', label: '原価' }, { key: 'fee', label: '出店料' },
    { key: 'expenses', label: '経費' }, { key: 'profit', label: '利益' }, { key: 'wage', label: '時給換算' }, { key: 'salesAmount', label: '売上金額' }, { key: 'sellRate', label: '販売率(%)' }, { key: 'memo', label: 'メモ' }] };
}
export function tableSales() {
  const rows = [];
  for (const ev of db.all('events').sort((a, b) => (a.date < b.date ? -1 : 1))) {
    for (const s of salesOf(ev.id)) rows.push({
      at: s.at, date: ev.date, time: hhmmOf(s.at), market: mname(ev.marketId), product: pname(s.productId), qty: s.qty, unitPrice: s.unitPrice,
      amount: s.qty * s.unitPrice, kind: s.aggregate ? 'まとめ(締め)' : '1個ずつ' });
  }
  return { name: '販売明細', rows, columns: [
    { key: 'date', label: '日付' }, { key: 'time', label: '時刻' }, { key: 'market', label: 'マルシェ' }, { key: 'product', label: '商品' }, { key: 'qty', label: '数量' },
    { key: 'unitPrice', label: '単価' }, { key: 'amount', label: '金額' }, { key: 'kind', label: '記録' }] };
}
export function tableProducts() {
  const rows = [];
  for (const ev of db.all('events').sort((a, b) => (a.date < b.date ? -1 : 1))) {
    for (const b of eventSummary(ev.id).byProduct) {
      const p = db.get('products', b.productId) || {};
      rows.push({ date: ev.date, market: mname(ev.marketId), product: p.name || '', category: p.category || '', planned: b.planned, sold: b.sold,
        leftover: b.leftover ?? '', waste: b.waste, revenue: b.revenue, profit: b.profit, soldOutAt: b.soldOutAt ? hhmmOf(b.soldOutAt) : '', asks: b.asks });
    }
  }
  return { name: '商品別', rows, columns: [
    { key: 'date', label: '日付' }, { key: 'market', label: 'マルシェ' }, { key: 'product', label: '商品' }, { key: 'category', label: 'カテゴリ' }, { key: 'planned', label: '持参数' },
    { key: 'sold', label: '販売数' }, { key: 'leftover', label: '残数' }, { key: 'waste', label: '廃棄数' }, { key: 'revenue', label: '売上' }, { key: 'profit', label: '利益' },
    { key: 'soldOutAt', label: '完売時刻' }, { key: 'asks', label: '欠品の声' }] };
}
export function tableExpenses() {
  const rows = db.all('expenses').sort((a, b) => (a.date < b.date ? -1 : 1)).map(e => {
    const ev = e.eventId ? db.get('events', e.eventId) : null;
    return { date: e.date, market: ev ? mname(ev.marketId) : '', category: e.category, amount: e.amount, memo: e.memo || '' };
  });
  return { name: '経費', rows, columns: [
    { key: 'date', label: '日付' }, { key: 'market', label: 'マルシェ' }, { key: 'category', label: '区分' }, { key: 'amount', label: '金額' }, { key: 'memo', label: 'メモ' }] };
}
export function tablePeople() {
  const rows = db.all('people').sort((a, b) => (a.name < b.name ? -1 : 1)).map(p => {
    const vs = db.where('visits', v => v.personId === p.id).sort((a, b) => (a.date < b.date ? 1 : -1));
    return { name: p.name, traits: p.traits || '', memo: p.memo || '', favorite: p.favorite ? '★' : '', visits: vs.length, last: vs.length ? vs[0].date : '', createdAt: p.createdAt || '' };
  });
  return { name: 'お客様', rows, columns: [
    { key: 'name', label: '名前' }, { key: 'traits', label: '特徴' }, { key: 'memo', label: 'メモ' }, { key: 'favorite', label: 'お気に入り' },
    { key: 'visits', label: '会った回数' }, { key: 'last', label: '最後に会った日' }] };
}
export function tableWords() {
  const rows = db.all('words').sort((a, b) => (a.date < b.date ? -1 : 1)).map(w => {
    const ev = w.eventId ? db.get('events', w.eventId) : null;
    return { date: w.date, text: w.text, person: w.personName || '', event: ev ? (ev.eventName || mname(ev.marketId)) : '', episode: w.episode || '', favorite: w.favorite ? '★' : '' };
  });
  return { name: 'ことば', rows, columns: [
    { key: 'date', label: '日付' }, { key: 'text', label: 'ことば' }, { key: 'person', label: '相手' }, { key: 'event', label: '出店' },
    { key: 'episode', label: '出来事' }, { key: 'favorite', label: 'お気に入り' }] };
}
export const csvOf = t => toCSV(t.rows, t.columns);
export const eventsCSV = () => csvOf(tableEvents());
export const salesCSV = () => csvOf(tableSales());
export const productsCSV = () => csvOf(tableProducts());
export const expensesCSV = () => csvOf(tableExpenses());
export const CSV_KINDS = { events: ['出店記録', tableEvents], sales: ['販売明細', tableSales], products: ['商品別集計', tableProducts], expenses: ['経費', tableExpenses], people: ['お客様', tablePeople], words: ['ことば', tableWords] };

// ---------- ファイル保存 (DOM は関数の中でだけ触る) ----------
export async function saveFile(filename, content, mime = 'text/plain') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime + ';charset=utf-8' });
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const ios = nav && /iPad|iPhone|iPod/.test(nav.userAgent || '');
  if (ios && nav.share && typeof File !== 'undefined') {
    try {
      const f = new File([blob], filename, { type: mime });
      if (!nav.canShare || nav.canShare({ files: [f] })) { await nav.share({ files: [f], title: filename }); return 'shared'; }
    } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}
export async function downloadCSV(kind) {
  const [label, fn] = CSV_KINDS[kind];
  return saveFile(`${label}_${toISODate(new Date())}.csv`, csvOf(fn()), 'text/csv');
}

// ---------- バックアップ ----------
export async function backupJSON() { return JSON.stringify(await db.exportAll()); }
export async function downloadBackup() {
  return saveFile(`marche-backup_${toISODate(new Date())}.json`, await backupJSON(), 'application/json');
}
function parseBackup(text) {
  let dump;
  try { dump = JSON.parse(String(text).replace(/^﻿/, '')); } catch (e) { throw new Error('バックアップのファイルを読めません'); }
  if (!dump || dump.version !== 1 || !dump.data) throw new Error('出店記録(マルシェ帳)のバックアップではありません');
  return dump;
}
const countsOf = data => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));
// 記録のいちばん新しい日時(ms)。出店日・締めた時刻・売上の時刻のうち最大
function latestOf(data) {
  let t = 0;
  const up = v => { if (!v) return; const x = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T00:00:00' : v).getTime(); if (x > t) t = x; };
  for (const e of data.events || []) { up(e.date); up(e.closedAt); }
  for (const x of data.sales || []) up(x.at);
  return t;
}
// 復元の前に中身を見せる: {exportedAt, counts, current:{counts}, newerThanCurrent, olderThanCurrent}
export async function inspectBackup(text) {
  const dump = parseBackup(text);
  const cur = await db.exportAll();
  const b = latestOf(dump.data), c = latestOf(cur.data);
  return { exportedAt: dump.exportedAt || null, counts: countsOf(dump.data), current: { counts: countsOf(cur.data) }, newerThanCurrent: b > c, olderThanCurrent: c > b };
}
export async function restoreFromText(text, { mode = 'replace' } = {}) {
  const dump = parseBackup(text);
  await db.importAll(dump, { mode });   // replace は 1 トランザクション+直前に自動スナップショット
  try { await migrateV4({ force: true }); await migrateV5({ force: true }); } catch (e) { /* 次回起動で再実行される */ }   // 2.x のバックアップ(旧 stock 行・出店の新項目)を 3.0 の形に
  return countsOf(dump.data);
}
export async function restoreFromFile(file, opts) { return restoreFromText(await readText(file), opts); }

async function readBytes(file) { return file.arrayBuffer ? file.arrayBuffer() : file; }
async function readText(file) {
  const buf = await readBytes(file);
  return decodeText(new Uint8Array(buf));
}
function decodeText(u8) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); }
  catch (e) { try { return new TextDecoder('shift_jis').decode(u8); } catch (e2) { return new TextDecoder().decode(u8); } }
}

// ---------- 取り込み (Excel / CSV) ----------
const norm = s => String(s ?? '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
export const IMPORT_FIELDS = [
  { key: 'date', label: '日付', re: /日付|年月日|出店日|開催日|日にち|日程|^日$|date|day/ },
  { key: 'eventName', label: 'イベント名', re: /イベント名|催事名|行事名|開催名|event/ },
  { key: 'organizer', label: '主催者', re: /主催|運営|organizer/ },
  { key: 'market', label: 'マルシェ名', re: /マルシェ|会場|場所|出店先|イベント|開催地|店舗|market|venue/ },
  { key: 'product', label: '商品名', re: /商品|品名|品目|メニュー|アイテム|product|item/ },
  { key: 'price', label: '単価', re: /単価|価格|値段|売価|定価|price/ },
  { key: 'planned', label: '持参数', re: /持参|持込|持ち込み|持って|用意|準備数|仕入数|搬入|出品数|製造数|作った|planned|brought/ },
  { key: 'sold', label: '販売数', re: /販売数|販売個数|販売|売上数|売上個数|売れた|売れ数|出数|売数|個数|数量|sold|qty/ },
  { key: 'leftover', label: '残数', re: /残数|残り|残|余り|余った|在庫|leftover/ },
  { key: 'revenue', label: '売上', re: /売上|売り上げ|金額|収入|合計|revenue|sales|total/ },
  { key: 'cost', label: '原価', re: /原価|仕入値|仕入れ値|cost/ },
  { key: 'weather', label: '天気', re: /天気|天候|weather/ },
  { key: 'fee', label: '出店料', re: /出店料|参加費|参加料|fee/ },
  { key: 'accounts', label: '会計数', re: /会計数|会計|客数|来客|accounts/ },
  { key: 'memo', label: 'メモ', re: /メモ|備考|コメント|感想|ひとこと|note|memo|remark/ },
];
export function guessColumns(columns) {
  const map = {}, used = new Set();
  for (const f of IMPORT_FIELDS) {
    const hit = columns.find(c => !used.has(c) && f.re.test(norm(c)));
    if (hit !== undefined) { map[f.key] = hit; used.add(hit); } else map[f.key] = null;
  }
  return map;
}

function getXLSX() {
  const X = globalThis.XLSX;
  if (!X) throw new Error('Excel を読む部品(XLSX)が読み込まれていません');
  return X;
}
function sheetRows(X, ws) {
  const aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
  let h = aoa.findIndex(r => r.filter(v => v !== null && String(v).trim() !== '').length >= 2);
  if (h < 0) return { columns: [], rows: [] };
  const seen = new Map();
  const columns = aoa[h].map((v, i) => {
    let n = v === null || String(v).trim() === '' ? `列${i + 1}` : String(v).trim();
    if (seen.has(n)) { seen.set(n, seen.get(n) + 1); n += `(${seen.get(n)})`; } else seen.set(n, 1);
    return n;
  });
  const rows = aoa.slice(h + 1).filter(r => r.some(v => v !== null && String(v).trim() !== '')).map(r => {
    const o = {}; columns.forEach((c, i) => { o[c] = r[i] === undefined ? null : r[i]; }); return o;
  });
  return { columns, rows };
}
// file: File/Blob({arrayBuffer}) か ArrayBuffer。opts.sheet でシート名を指定
export async function parseImport(file, { sheet } = {}) {
  const X = getXLSX();
  const buf = await readBytes(file);
  const u8 = new Uint8Array(buf);
  const isZipOrOle = (u8[0] === 0x50 && u8[1] === 0x4b) || (u8[0] === 0xd0 && u8[1] === 0xcf);
  const wb = isZipOrOle ? X.read(u8, { type: 'array', cellDates: true }) : X.read(decodeText(u8), { type: 'string', cellDates: true });
  const sheets = wb.SheetNames.slice();
  const name = sheet && sheets.includes(sheet) ? sheet : sheets[0];
  if (!name) return { sheets, sheet: null, columns: [], guessMap: {}, rows: [] };
  const { columns, rows } = sheetRows(X, wb.Sheets[name]);
  return { sheets, sheet: name, columns, guessMap: guessColumns(columns), rows };
}

export function parseDateValue(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  if (typeof v === 'number') { // Excel シリアル値
    if (v < 20000 || v > 80000) return null;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }
  const s = String(v).normalize('NFKC').trim();
  const m = /(\d{4})\s*[-\/.年]\s*(\d{1,2})\s*[-\/.月]\s*(\d{1,2})/.exec(s);
  if (!m) return null;
  return `${m[1]}-${String(+m[2]).padStart(2, '0')}-${String(+m[3]).padStart(2, '0')}`;
}
export function parseNum(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).normalize('NFKC').replace(/[,円個¥\s]/g, '');
  if (s === '' || s === '-') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export function parseWeatherText(v) {
  const s = String(v ?? '').normalize('NFKC');
  if (!s.trim()) return null;
  const label = /雪/.test(s) ? '雪' : /雨/.test(s) ? '雨' : /霧/.test(s) ? '霧' : /曇|くもり|ぐもり/.test(s) ? 'くもり' : /晴|快晴/.test(s) ? '晴れ' : null;
  return label ? { code: WEATHER_CODE_OF_LABEL[label], label, tMax: null, tMin: null, precip: null, source: 'manual' } : null;
}

// 取り込み表を 日×会場×商品 で先に合算し、既存の出店と突き合わせる(書き込みはしない)
function planImport(rows, map) {
  const get = (r, k) => (map[k] ? r[map[k]] : null);
  const skipped = { n: 0 };
  const groups = new Map();
  let last = { date: null, market: null }; // 空欄は上の行と同じ(結合セル・見出し行ふうの表)
  for (const r of rows) {
    const date = parseDateValue(get(r, 'date')) || last.date;
    const mname = String(get(r, 'market') ?? '').trim() || last.market || 'インポート';
    if (!date) { skipped.n++; continue; }
    last = { date, market: mname };
    const ptxt = String(get(r, 'product') ?? '').trim();
    const sold = parseNum(get(r, 'sold')), revenue = parseNum(get(r, 'revenue')), price = parseNum(get(r, 'price'));
    const leftover = parseNum(get(r, 'leftover')), planned = parseNum(get(r, 'planned'));
    if (!ptxt && sold === null && revenue === null) { skipped.n++; continue; }
    const pname = ptxt || '(売上合計)';
    const k = date + '|' + mname + '|' + pname;
    let g = groups.get(k);
    if (!g) { g = { date, market: mname, eventName: '', organizer: '', accounts: null, product: pname, sold: null, revenue: null, price: null, leftover: null, planned: null, cost: null, fee: null, weather: null, memo: [], rows: 0 }; groups.set(k, g); }
    const add = (a, b) => (b === null ? a : (a === null ? b : a + b));
    g.sold = add(g.sold, sold); g.revenue = add(g.revenue, revenue); g.leftover = add(g.leftover, leftover); g.planned = add(g.planned, planned);
    if (g.price === null && price !== null) g.price = price;
    if (g.cost === null) g.cost = parseNum(get(r, 'cost'));
    if (g.fee === null) g.fee = parseNum(get(r, 'fee'));
    const w = parseWeatherText(get(r, 'weather')); if (w && !g.weather) g.weather = w;
    const en = String(get(r, 'eventName') ?? '').trim(); if (en && !g.eventName) g.eventName = en;
    const og = String(get(r, 'organizer') ?? '').trim(); if (og && !g.organizer) g.organizer = og;
    const ac = parseNum(get(r, 'accounts')); if (ac !== null && g.accounts === null) g.accounts = Math.max(0, Math.round(ac));
    const memo = String(get(r, 'memo') ?? '').trim(); if (memo && !g.memo.includes(memo)) g.memo.push(memo);
    g.rows++;
  }
  const markets = new Map(db.all('markets').map(m => [m.name, m]));
  const events = new Map(db.all('events').map(e => [e.marketId + '|' + e.date, e]));
  const warnings = [];
  const blocked = new Set(), evKeys = new Set(), newEv = new Set();
  const products = new Map(db.all('products').map(p => [p.name, p]));
  let salesYen = 0, dupRows = 0;
  const out = [];
  for (const g of groups.values()) {
    if (g.rows > 1) dupRows += g.rows - 1;
    if (g.sold === null && g.revenue !== null && g.price) g.sold = Math.round(g.revenue / g.price);
    if (g.price === null && g.revenue !== null && g.sold) g.price = Math.round(g.revenue / g.sold);
    const m = markets.get(g.market);
    const ex = m ? events.get(m.id + '|' + g.date) : null;
    const ek = g.market + '|' + g.date;
    if (ex && !ex.imported) {
      if (!blocked.has(ek)) warnings.push(`${g.date} ${g.market} はアプリで記録した出店なので、取り込みません`);
      blocked.add(ek); continue;
    }
    evKeys.add(ek); if (!ex) newEv.add(ek);
    const p = products.get(g.product);
    const price = g.price ?? (p && p.price) ?? 0;
    if (g.sold && g.sold > 0) salesYen += g.sold * price;
    out.push({ g, ex, price });
  }
  if (dupRows) warnings.push(`同じ日・会場・商品の行が ${dupRows} 行あったので、合算します`);
  if (skipped.n) warnings.push(`日付や商品が読めない行が ${skipped.n} 行あったので、飛ばします`);
  return { items: out, warnings, preview: { events: evKeys.size, newEvents: newEv.size, updatedEvents: evKeys.size - newEv.size, blocked: blocked.size, salesYen, rows: rows.length, warnings }, skipped: skipped.n };
}

// 取り込む前の確認用: {events, newEvents, updatedEvents, blocked, salesYen(売上合計 円), rows, warnings}
export function previewImport(rows, map) { return planImport(rows, map).preview; }

// rows: parseImport().rows(編集後でもよい)、map: {date:'列名', ...}。直前に自動スナップショット
export async function applyImport(rows, map) {
  const plan = planImport(rows, map);
  const res = { events: 0, products: 0, markets: 0, lines: 0, sales: 0, updated: 0, skipped: plan.skipped, blocked: plan.preview.blocked, warnings: plan.warnings };
  if (!plan.items.length) return res;
  await db.snapshot('取り込み前');
  const marketCache = new Map(), productCache = new Map(), eventCache = new Map();
  for (const m of db.all('markets')) marketCache.set(m.name, m);
  for (const p of db.all('products')) productCache.set(p.name, p);
  for (const e of db.all('events')) eventCache.set(e.marketId + '|' + e.date, e);
  const colors = ['#c8643b', '#2f6b4f', '#d9a441', '#6b5b95', '#3f7cac', '#b5485d'];
  for (const { g, price } of plan.items) {
    let m = marketCache.get(g.market);
    if (!m) {
      m = await db.put('markets', { id: uid(), name: g.market, address: '', lat: null, lon: null, indoor: false, openTime: '10:00', closeTime: '15:00',
        feeType: 'fixed', feeFixed: 0, feePercent: 0, audience: '', contact: '', memo: '', checklist: [] });
      marketCache.set(g.market, m); res.markets++;
    }
    let p = productCache.get(g.product);
    if (!p) {
      p = await db.put('products', { id: uid(), name: g.product, category: '', price: price || 0, cost: g.cost || 0, seasonMonths: [], shelfDays: null,
        leftoverValue: 'waste', status: 'regular', color: colors[productCache.size % colors.length], emoji: '', order: productCache.size });
      productCache.set(g.product, p); res.products++;
    } else if (!p.price && price) { p = await db.put('products', { ...p, price }); productCache.set(g.product, p); }

    const ek = m.id + '|' + g.date;
    let ev = eventCache.get(ek);
    if (!ev) {
      ev = await db.put('events', { id: uid(), marketId: m.id, date: g.date, eventName: g.eventName || '', organizer: g.organizer || '', checks: {}, review: null, startTime: m.openTime, endTime: m.closeTime, status: 'closed', applyDeadline: null, feePaid: true,
        weather: null, crowd: null, customers: null, booth: '', memo: '', photos: [], registerTotal: null,
        minutes: { prep: 0, travel: 0, sell: 0, cleanup: 0 }, closedAt: nowISO(), imported: true, fee: g.fee !== null ? Math.max(0, g.fee) : 0 });
      eventCache.set(ek, ev); res.events++;
    }
    const memo = g.memo.join(' / ');
    const ev2 = { ...ev };
    if (g.weather && !ev2.weather) ev2.weather = g.weather;
    if (g.eventName && !ev2.eventName) ev2.eventName = g.eventName;
    if (g.organizer && !ev2.organizer) ev2.organizer = g.organizer;
    if (g.accounts !== null && (ev2.customers === null || ev2.customers === undefined)) ev2.customers = g.accounts;
    if (g.fee !== null) ev2.fee = Math.max(0, g.fee);
    else if (typeof ev2.fee !== 'number') ev2.fee = 0;
    if (memo && !(ev2.memo || '').includes(memo)) ev2.memo = ev2.memo ? ev2.memo + ' / ' + memo : memo;
    if (JSON.stringify(ev2) !== JSON.stringify(ev)) { ev = await db.put('events', ev2); eventCache.set(ek, ev); }

    const planned = g.planned !== null ? g.planned : (g.sold !== null ? g.sold + (g.leftover || 0) : (g.leftover !== null ? g.leftover : 0));
    const lid = ev.id + ':' + p.id;
    const existing = db.get('lines', lid);
    await db.put('lines', { ...(existing || { id: lid, eventId: ev.id, productId: p.id, recommended: null, recReason: '', waste: 0, soldOutAt: null, asks: 0, discount: 0 }),
      planned, leftover: g.leftover !== null ? g.leftover : (g.sold !== null && g.planned !== null ? Math.max(0, planned - g.sold) : null) });   // 持ち込みも残りも無い行は、残りは「わからない」(完売にしない)
    res.lines++;
    // 取り込みの売上は 1 商品 1 行。入れ直したときは同じ行を更新する(倍にも、古いままにもならない)
    const prev = db.where('sales', s => s.eventId === ev.id && s.productId === p.id && s.imported);
    if (g.sold && g.sold > 0) {
      const at = `${g.date}T${ev.startTime || '10:00'}:00`;
      if (prev.length) {
        await db.put('sales', { ...prev[0], qty: g.sold, unitPrice: price, unitCost: p.cost || 0 }); res.updated++;
        for (const x of prev.slice(1)) await db.del('sales', x.id);
      } else { await db.put('sales', { id: uid(), eventId: ev.id, productId: p.id, qty: g.sold, unitPrice: price, unitCost: p.cost || 0, pay: 'cash', at, aggregate: true, imported: true }); res.sales++; }
    } else for (const x of prev) await db.del('sales', x.id);
  }
  return res;
}

// ---------- Googleスプレッドシート送信 ----------
export function sheetPayload(dump) {
  const tables = {};
  for (const t of [tableEvents(), tableProducts(), tableSales(), tableExpenses(), tablePeople(), tableWords()]) {
    tables[t.name] = [t.columns.map(c => c.label), ...t.rows.map(r => t.columns.map(c => (r[c.key] === undefined ? '' : r[c.key])))];
  }
  return { kind: 'marche-cho', version: 1, sentAt: new Date().toISOString(), tables, backup: JSON.stringify(dump) };
}
export async function sendToSheet(url) {
  const st = db.get('settings', 'app') || {};
  const u = url || st.sheetUrl;
  if (!u) throw new Error('スプレッドシートの URL が未設定です');
  const f = _fetch || globalThis.fetch;
  const body = JSON.stringify(sheetPayload(await db.exportAll()));
  // no-cors なので結果は読めない(届いたかはスプレッドシートで確認)
  await f(u, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
  return { sent: true, bytes: body.length };
}
