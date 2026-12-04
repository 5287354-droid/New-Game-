// 分析の集計(純関数)。入力は model.historyRows() の行。
// 行に customers(出店の客数)・eventCost(出店料+経費の合計)があれば客数・時給に使う(無ければ客数は未入力扱い、経費は 0)。
import { tempBand } from './util.js';

export const DIMENSIONS = [
  { key: 'month', label: '月' }, { key: 'market', label: 'マルシェ' },
  { key: 'weekday', label: '曜日' }, { key: 'dayType', label: '平日・土日祝' }, { key: 'weather', label: '天気' },
  { key: 'tempBand', label: '気温' }, { key: 'hour', label: '時間帯' }, { key: 'product', label: '商品' },
  { key: 'category', label: '種類' }, { key: 'crowd', label: '客足' }, { key: 'year', label: '年' }, { key: 'organizer', label: '主催者' },
];
// 分析で選べる切り口。時間帯は、1個ずつの記録(hasTimes)が1件でもあるときだけ
export function availableDimensions(rows) {
  const has = (rows || []).some(r => r.hasTimes);
  return DIMENSIONS.filter(d => d.key !== 'hour' || has);
}
export const METRICS = [
  { key: 'revenue', label: '売上', unit: '円' }, { key: 'items', label: '売れた数', unit: '個' }, { key: 'profit', label: '利益', unit: '円' },
  { key: 'customers', label: '客数', unit: '人' }, { key: 'perCustomer', label: '客単価', unit: '円' }, { key: 'perHour', label: '時給', unit: '円' },
  { key: 'soldOutRate', label: '完売率', unit: '%' }, { key: 'leftoverRate', label: '余り率', unit: '%' },
  { key: 'sellRate', label: '販売率', unit: '%' }, { key: 'events', label: '出店数', unit: '回' },
];

const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_JA = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
const WD = ['日', '月', '火', '水', '木', '金', '土'];
const DAYTYPE_ORDER = ['weekday', 'saturday', 'sunday_holiday'];
const DAYTYPE_JA = { weekday: '平日', saturday: '土曜', sunday_holiday: '日祝' };
const BAND_ORDER = ['〜10℃', '10〜20℃', '20〜25℃', '25〜30℃', '30℃〜'];
const NATURAL = new Set(['season', 'month', 'weekday', 'hour', 'tempBand']);
const NONE = '未入力';

const hourOf = iso => { if (!iso) return null; const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d.getHours(); }; // ローカル時刻(Z 付きも日本時間に)

// 行 → [[key, count|null], ...]  count は hour だけ(その時間の売れた件数)
function keysOf(r, dim) {
  switch (dim) {
    case 'season': return [[r.season ?? NONE, null]];
    case 'month': return [[r.month ?? NONE, null]];
    case 'market': return [[r.marketId ?? NONE, null]];
    case 'weekday': return [[r.weekday ?? NONE, null]];
    case 'dayType': return [[r.dayType ?? NONE, null]];
    case 'weather': return [[r.weatherLabel || NONE, null]];
    case 'tempBand': return [[r.tMax != null ? tempBand(r.tMax) : NONE, null]];
    case 'product': return [[r.productId ?? NONE, null]];
    case 'category': return [[r.category || NONE, null]];
    case 'crowd': return [[r.crowd ?? NONE, null]];
    case 'organizer': return [[r.organizer || NONE, null]];
    case 'year': return [[r.date ? +r.date.slice(0, 4) : NONE, null]];
    case 'hour': {
      const c = new Map();
      if (r.hasTimes === false) return [];
      for (const t of (r.salesTimes || [])) { const h = hourOf(t); if (h != null) c.set(h, (c.get(h) || 0) + 1); }
      return [...c];
    }
    default: throw new Error('未知の dim: ' + dim);
  }
}

function labelOf(dim, key, names = {}) {
  if (key === NONE) return NONE;
  const nm = sub => (names[sub] && names[sub][key]) ?? names[key] ?? key;
  switch (dim) {
    case 'season': return SEASON_JA[key] || String(key);
    case 'month': return key + '月';
    case 'weekday': return (WD[key] ?? key) + '曜';
    case 'dayType': return DAYTYPE_JA[key] || String(key);
    case 'hour': return key + '時台';
    case 'crowd': return '客足' + key;
    case 'year': return key + '年';
    case 'market': return (names.markets && names.markets[key]) ?? (names.market && names.market[key]) ?? (typeof names[key] === 'string' ? names[key] : key);
    case 'product': return (names.products && names.products[key]) ?? (names.product && names.product[key]) ?? (typeof names[key] === 'string' ? names[key] : key);
    default: return String(key);
  }
}

function sortKeys(dim, keys) {
  const order = { season: SEASON_ORDER, dayType: DAYTYPE_ORDER, tempBand: BAND_ORDER }[dim];
  const rank = k => (k === NONE ? 1e9 : order ? (order.indexOf(k) < 0 ? 1e8 : order.indexOf(k)) : +k);
  return keys.slice().sort((a, b) => rank(a) - rank(b));
}

function passFilter(r, f = {}) {
  if (f.from && r.date < f.from) return false;
  if (f.to && r.date > f.to) return false;
  if (f.marketId && r.marketId !== f.marketId) return false;
  if (f.productId && r.productId !== f.productId) return false;
  if (f.category && r.category !== f.category) return false;
  return true;
}

// 出店 1 回の利益(行に eventProfit があればそれ。無ければ 行の売上 − 出店料・経費)
const evProfitOf = e => (e.evProfit != null ? e.evProfit : e.profit - e.cost);
// 出店ごとの数字にならない切り口(利益を出さない)
export const PROFIT_FREE_DIMS = ['product', 'category', 'hour'];

// entries: [{row, cnt}] → 指標の値。出店単位の指標は eventId でまとめてから。
function computeMetric(entries, metric) {
  const ev = new Map();
  let revenue = 0, items = 0, profit = 0, lines = 0, soldOut = 0, planned = 0, leftover = 0, waste = 0, soldAll = 0;
  for (const { row: r, cnt } of entries) {
    let rev = r.revenue || 0, it = r.sold || 0, pf = r.profit || 0;
    if (cnt != null) { it = cnt; rev = cnt * (r.price || 0); pf = cnt * (r.price || 0); }
    revenue += rev; items += it; profit += pf;
    lines++; if (r.soldOutAt) soldOut++;
    if (!r.unknownSold) { soldAll += r.soldIncludingSets ?? r.sold ?? 0; planned += r.planned || 0; leftover += r.leftover || 0; }   // 残りがわからない行は販売率・余り率から外す
    waste += (r.waste || 0) * (r.cost || 0);
    let e = ev.get(r.eventId);
    if (!e) { e = { profit: 0, hours: r.hours || 0, customers: r.customers ?? null, cost: r.eventCost || 0, rev: 0, evProfit: r.eventProfit ?? null, evSales: r.eventSales ?? null }; ev.set(r.eventId, e); }
    e.profit += pf; e.rev += rev;
  }
  const evs = [...ev.values()];
  switch (metric) {
    case 'revenue': return revenue;
    case 'items': return items;
    // 利益 = 出店ごとの(売上金額 − 出店料 − 経費)の合計。商品・種類・時間帯の切り口では出さない(UI が選ばせない)
    case 'profit': return evs.reduce((a, e) => a + evProfitOf(e), 0);
    case 'events': return ev.size;
    case 'customers': return evs.reduce((a, e) => a + (e.customers > 0 ? e.customers : 0), 0);   // 入力のある出店だけ
    case 'perCustomer': {
      const w = evs.filter(e => e.customers > 0);
      const c = w.reduce((a, e) => a + e.customers, 0);
      return c ? Math.round(w.reduce((a, e) => a + e.rev, 0) / c) : 0;
    }
    case 'perHour': {
      const w = evs.filter(e => e.hours > 0);
      const h = w.reduce((a, e) => a + e.hours, 0);
      return h ? Math.round(w.reduce((a, e) => a + evProfitOf(e), 0) / h) : 0;
    }
    case 'sellRate': return planned ? soldAll / planned : 0;
    case 'soldOutRate': return lines ? soldOut / lines : 0;
    case 'leftoverRate': return planned ? leftover / planned : 0;
    case 'wasteYen': return Math.round(waste);
    default: throw new Error('未知の metric: ' + metric);
  }
}

function eventCount(entries) { return new Set(entries.map(e => e.row.eventId)).size; }

export function aggregate(rows, { dim, metric, filter, names } = {}) {
  const groups = new Map();
  for (const r of rows) {
    if (!passFilter(r, filter)) continue;
    for (const [k, cnt] of keysOf(r, dim)) {
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ row: r, cnt });
    }
  }
  const out = [...groups].map(([key, entries]) => {
    const events = eventCount(entries);
    const o = { key, label: labelOf(dim, key, names), value: computeMetric(entries, metric), events };
    if (events < 3) o.note = '参考値';
    if (metric === 'customers' || metric === 'perCustomer') {   // 客数の入力がある出店だけで計算。その件数が少なければ参考値
      const ce = new Set(entries.filter(e => e.row.customers > 0).map(e => e.row.eventId)).size;
      o.customerEvents = ce;
      if (ce < 3) o.note = '参考値';
    }
    return o;
  });
  if (NATURAL.has(dim)) {
    const order = sortKeys(dim, out.map(o => o.key));
    return order.map(k => out.find(o => o.key === k));
  }
  return out.sort((a, b) => b.value - a.value);
}

export function pivot(rows, { rowDim, colDim, metric, filter, names } = {}) {
  const cellMap = new Map(); const rk = new Set(), ck = new Set();
  for (const r of rows) {
    if (!passFilter(r, filter)) continue;
    for (const [a, ca] of keysOf(r, rowDim)) for (const [b, cb] of keysOf(r, colDim)) {
      const k = JSON.stringify([a, b]);
      if (!cellMap.has(k)) cellMap.set(k, []);
      cellMap.get(k).push({ row: r, cnt: ca ?? cb });
      rk.add(a); ck.add(b);
    }
  }
  const sorter = (dim, set) => {
    const keys = [...set];
    if (NATURAL.has(dim)) return sortKeys(dim, keys);
    // 合計の大きい順(出店数の多い順)
    const tot = k => keys.length && [...cellMap].filter(([kk]) => JSON.parse(kk)[dim === rowDim ? 0 : 1] === k).reduce((s, [, v]) => s + v.length, 0);
    return keys.sort((x, y) => tot(y) - tot(x));
  };
  const rks = sorter(rowDim, rk), cks = sorter(colDim, ck);
  const cells = rks.map(a => cks.map(b => {
    const e = cellMap.get(JSON.stringify([a, b]));
    return e ? computeMetric(e, metric) : null;
  }));
  return {
    rows: rks.map(k => ({ key: k, label: labelOf(rowDim, k, names) })),
    cols: cks.map(k => ({ key: k, label: labelOf(colDim, k, names) })),
    cells,
    events: rks.map(a => cks.map(b => { const e = cellMap.get(JSON.stringify([a, b])); return e ? eventCount(e) : 0; })),
  };
}

// 持って行きすぎ・足りなかった・よく稼いだ(商品ごと)
export function topLists(rows, { names, n = 3 } = {}) {
  const g = new Map();
  for (const r of rows) { if (!g.has(r.productId)) g.set(r.productId, []); g.get(r.productId).push(r); }
  const items = [...g].map(([productId, rs]) => {
    const cnt = rs.length;
    const leftoverYen = rs.reduce((a, r) => a + ((r.leftover || 0) + (r.waste || 0) * 0) * (r.cost || 0), 0);
    const wasteYen = rs.reduce((a, r) => a + (r.waste || 0) * (r.cost || 0), 0);
    const planned = rs.reduce((a, r) => a + (r.planned || 0), 0);
    const leftover = rs.reduce((a, r) => a + (r.leftover || 0), 0);
    const soldOut = rs.filter(r => r.soldOutAt).length;
    const asks = rs.reduce((a, r) => a + (r.asks || 0), 0);
    return {
      productId, label: labelOf('product', productId, names), n: cnt,
      leftoverRate: planned ? leftover / planned : 0, avgLeftover: leftover / cnt, avgLeftoverYen: Math.round(leftoverYen / cnt),
      wasteYen: Math.round(wasteYen), soldOutRate: soldOut / cnt, asks,
      profit: rs.reduce((a, r) => a + (r.profit || 0), 0), revenue: rs.reduce((a, r) => a + (r.revenue || 0), 0),
    };
  });
  const take = (arr, f, pred) => arr.filter(pred).sort(f).slice(0, n);
  return {
    overPacked: take(items, (a, b) => (b.avgLeftoverYen + b.wasteYen / b.n) - (a.avgLeftoverYen + a.wasteYen / a.n), x => x.avgLeftover > 0 || x.wasteYen > 0),
    short: take(items, (a, b) => (b.soldOutRate + b.asks / b.n * 0.1) - (a.soldOutRate + a.asks / a.n * 0.1), x => x.soldOutRate > 0 || x.asks > 0),
    best: take(items, (a, b) => b.profit - a.profit, x => x.profit > 0),
  };
}

export function monthCompare(rows, ym) {
  const [y, m] = ym.split('-').map(Number);
  const prev = `${y - 1}-${String(m).padStart(2, '0')}`;
  const sum = key => {
    const rs = rows.filter(r => r.date && r.date.slice(0, 7) === key);
    return { revenue: rs.reduce((a, r) => a + (r.revenue || 0), 0), profit: rs.reduce((a, r) => a + (r.profit || 0), 0), items: rs.reduce((a, r) => a + (r.sold || 0), 0), events: new Set(rs.map(r => r.eventId)).size };
  };
  const thisMonth = sum(ym), last = sum(prev);
  return { thisMonth, lastYearSameMonth: last, ratio: last.revenue > 0 ? thisMonth.revenue / last.revenue : null };
}

// ---------- 3.0 のレポート(行 = historyRows) ----------
const ymOf = d => String(d || '').slice(0, 7);
// 出店ごとにまとめる。売上金額は行の eventSalesAmount(入力があればそれ、無ければアプリの計算)。無い行は商品の売上の合計
function perEvent(rows) {
  const m = new Map();
  for (const r of rows || []) {
    let e = m.get(r.eventId);
    if (!e) { e = { eventId: r.eventId, date: r.date, eventName: r.eventName || '', organizer: r.organizer || '', marketId: r.marketId, accounts: r.accounts ?? r.customers ?? null,
      amount: typeof r.eventSalesAmount === 'number' ? r.eventSalesAmount : null, sumRev: 0 }; m.set(r.eventId, e); }
    e.sumRev += r.revenue || 0;
  }
  for (const e of m.values()) { e.revenue = e.amount !== null ? e.amount : e.sumRev; delete e.amount; delete e.sumRev; }
  return [...m.values()];
}
const avg = (a, f) => { const v = a.map(f).filter(x => x !== null && x !== undefined); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const soldOf = r => r.soldIncludingSets ?? r.sold ?? 0;

// 商品ごと: 平均販売数・完売回数・販売率・出店数(平均販売数の多い順)
export function productReport(rows) {
  const g = new Map();
  for (const r of rows || []) { if (!g.has(r.productId)) g.set(r.productId, []); g.get(r.productId).push(r); }
  return [...g].map(([productId, rs0]) => {
    const rs = rs0.filter(r => !r.unknownSold);   // 残りがわからないまま締めた回は、平均販売数にも入れない
    if (!rs.length) return null;
    const events = new Set(rs.map(r => r.eventId)).size;
    const sold = rs.reduce((a, r) => a + soldOf(r), 0), planned = rs.reduce((a, r) => a + (r.planned || 0), 0);
    const soldOutCount = rs.filter(r => r.soldOutAt || (r.planned > 0 && r.leftover === 0)).length;
    // 販売率は、残りがわかっている回だけで出す(取り込みで「残り」の列が無い回は、完売や 100% として数えない)
    const known = rs.filter(r => r.leftover !== null), kp = known.reduce((a, r) => a + (r.planned || 0), 0), ks = known.reduce((a, r) => a + soldOf(r), 0);
    return { productId, events, sold, planned, avgSold: events ? sold / events : 0, soldOutCount, sellRate: kp > 0 ? ks / kp : null };
  }).filter(Boolean).sort((a, b) => b.avgSold - a.avgSold);
}
// 月別(古い順): 売上・会計数・出店回数
export function monthlyReport(rows) {
  const g = new Map();
  for (const e of perEvent(rows)) { const k = ymOf(e.date); if (!g.has(k)) g.set(k, []); g.get(k).push(e); }
  return [...g].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([month, es]) => ({
    month, events: es.length, revenue: es.reduce((a, e) => a + e.revenue, 0), accounts: es.reduce((a, e) => a + (e.accounts > 0 ? e.accounts : 0), 0),
  }));
}
// 主催者ごと(平均売上の多い順): 平均売上・平均会計数(会計数が入っている出店だけで平均)・出店数。主催者なしは '' にまとめる
export function organizerReport(rows) {
  const g = new Map();
  for (const e of perEvent(rows)) { const k = e.organizer || ''; if (!g.has(k)) g.set(k, []); g.get(k).push(e); }
  return [...g].map(([organizer, es]) => ({
    organizer, events: es.length, revenue: es.reduce((a, e) => a + e.revenue, 0), avgRevenue: es.reduce((a, e) => a + e.revenue, 0) / es.length,
    avgAccounts: avg(es.filter(e => e.accounts > 0), e => e.accounts),
  })).sort((a, b) => b.avgRevenue - a.avgRevenue);
}
// 出店ごとの売上・会計数(日付の古い順)
export function eventCompare(rows) {
  return perEvent(rows).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.eventId < b.eventId ? -1 : 1)))
    .map(e => ({ eventId: e.eventId, date: e.date, eventName: e.eventName, organizer: e.organizer, marketId: e.marketId, revenue: e.revenue, accounts: e.accounts }));
}

// 来てくれた知り合い・リピーター(行 = historyRows。出店ごとに 1 回数える)。3.2: 振り返りの peopleText を読点・改行で分けた名前で数える
// → [{personId: null, name, count, last}] 回数の多い順、同数は最後の日が新しい順
export function peopleReport(rows) {
  const seen = new Set(), g = new Map();
  for (const r of rows) {
    if (seen.has(r.eventId)) continue;
    seen.add(r.eventId);
    const names = new Set(String(r.peopleText || '').split(/[、,，\n\r]+/).map(x => x.trim()).filter(Boolean));
    for (const name of names) {
      let x = g.get(name);
      if (!x) g.set(name, x = { personId: null, name, count: 0, last: '' });
      x.count++; if ((r.date || '') > x.last) x.last = r.date || '';
    }
  }
  return [...g.values()].sort((a, b) => b.count - a.count || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0) || (a.name < b.name ? -1 : 1));
}
