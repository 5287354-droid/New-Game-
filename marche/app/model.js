// model.js — 記録の操作と出店の集計
import { db } from './db.js';
import { uid, nowISO, minutesBetween, seasonOf, weekdayOf, monthOf, dayType } from './util.js';
import { getWeather } from './weather.js';

const lineId = (eventId, productId) => eventId + ':' + productId;
const settings = () => db.get('settings', 'app') || {};
const cp = o => ({ ...o });   // キャッシュのオブジェクトを直接書き換えない(保存に失敗したとき元のまま残すため)

export function createEvent({ marketId, date }) {
  const m = db.get('markets', marketId) || {};
  const ev = {
    id: uid(), marketId, date, startTime: m.openTime || '10:00', endTime: m.closeTime || '15:00',
    status: 'planned', applyDeadline: null, feePaid: false, weather: null, crowd: null, customers: null,
    booth: '', memo: '', photos: [], registerTotal: null,
    minutes: { prep: 0, travel: 0, sell: 0, cleanup: 0 }, closedAt: null,
  };
  return db.put('events', ev);
}

function newLine(eventId, productId) {
  return { id: lineId(eventId, productId), eventId, productId, planned: 0, recommended: null, recReason: '',
    leftover: null, waste: 0, soldOutAt: null, asks: 0, discount: 0 };
}
export async function ensureLines(eventId, productIds) {
  const out = [];
  for (const pid of productIds) {
    let l = db.get('lines', lineId(eventId, pid));
    if (!l) l = await db.put('lines', newLine(eventId, pid));
    out.push(l);
  }
  return out;
}
export const linesOf = eventId => db.where('lines', l => l.eventId === eventId);
export const salesOf = eventId => db.where('sales', s => s.eventId === eventId).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

export async function setPlanned(eventId, productId, n, { recommended, recReason } = {}) {
  const [cur] = await ensureLines(eventId, [productId]);
  const l = cp(cur);
  l.planned = Math.max(0, Math.round(Number(n) || 0));
  if (recommended !== undefined) l.recommended = recommended;
  if (recReason !== undefined) l.recReason = recReason;
  await db.put('lines', l);
  await refreshSoldOut(eventId);
  return l;
}

export function soldOf(eventId, productId) {
  let n = 0;
  for (const s of db.all('sales')) if (s.eventId === eventId && s.productId === productId) n += s.qty;
  return n;
}

// セットが売れた分の、この商品(中身)の消費数
export function setSoldOf(eventId, productId, lines = linesOf(eventId)) {
  let n = 0;
  for (const l of lines) {
    if (l.productId === productId) continue;
    const p = db.get('products', l.productId);
    const comp = p && p.setOf && p.setOf.find(c => c.productId === productId);
    if (comp) n += soldOf(eventId, l.productId) * (comp.qty || 1);
  }
  return n;
}

// 残り個数。セット商品が売れると中身も減る。セットの売れる数は中身の残りで決まる
// (セットの持参数が 0 なら中身だけが上限。持参数があればそれも上限)。
export function remainingOf(eventId, productId) {
  const lines = linesOf(eventId);
  const line = lines.find(l => l.productId === productId);
  const sold = soldOf(eventId, productId);
  const me = db.get('products', productId);
  const comps = me && me.setOf ? me.setOf.filter(c => {
    if (c.productId === productId || !lines.some(l => l.productId === c.productId)) return false;
    const cpd = db.get('products', c.productId);
    return !(cpd && cpd.setOf);   // 入れ子のセットは見ない
  }) : [];
  const planned = line ? line.planned : 0;
  if (comps.length) {
    const cap = Math.min(...comps.map(c => Math.floor(remainingOf(eventId, c.productId) / (c.qty || 1))));
    return planned > 0 ? Math.min(planned - sold, cap) : cap;
  }
  return planned - sold - setSoldOf(eventId, productId, lines);
}

async function refreshSoldOut(eventId, at) {
  for (const cur of linesOf(eventId)) {
    const rem = remainingOf(eventId, cur.productId);
    const had = cur.planned > 0 || soldOf(eventId, cur.productId) > 0;
    if (had && rem <= 0 && !cur.soldOutAt) await db.put('lines', { ...cur, soldOutAt: at || nowISO() });
    else if (rem > 0 && cur.soldOutAt && cur.leftover === null && !cur.soldOutManual) await db.put('lines', { ...cur, soldOutAt: null });
  }
}

// extra: 残りが 0 でも「1 個多く持ってきていた」として持参数を足して記録する
export async function recordSale(eventId, productId, { qty = 1, pay = 'cash', ticket, at, unitPrice, extra = false } = {}) {
  const p = db.get('products', productId) || {};
  await ensureLines(eventId, [productId]);
  if (extra) {
    const need = qty - Math.max(0, remainingOf(eventId, productId));
    if (need > 0) {
      const lines = linesOf(eventId);
      for (const c of (p.setOf || [])) {
        if (!lines.some(l => l.productId === c.productId)) continue;
        const short = qty * (c.qty || 1) - Math.max(0, remainingOf(eventId, c.productId));
        if (short > 0) { const [cl] = await ensureLines(eventId, [c.productId]); await db.put('lines', { ...cl, planned: cl.planned + short }); }
      }
      const cur = db.get('lines', lineId(eventId, productId));
      if (!p.setOf || cur.planned > 0 || !(p.setOf || []).length) await db.put('lines', { ...cur, planned: cur.planned + need, soldOutAt: null });
    }
  }
  const sale = {
    id: uid(), eventId, productId, qty, unitPrice: unitPrice !== undefined ? unitPrice : (p.price || 0), unitCost: p.cost || 0,
    pay, ticket: ticket || uid(), at: at || nowISO(),
  };
  await db.put('sales', sale);
  await refreshSoldOut(eventId, sale.at);
  return sale;
}

// まとめ会計用: 売れた数を足さずに「持参を n 個多く持ってきていた」として持参数だけ増やす(セットは中身も足りない分だけ)
export async function extendPlanned(eventId, productId, n = 1) {
  n = Math.max(1, Math.round(Number(n) || 1));
  const p = db.get('products', productId) || {};
  await ensureLines(eventId, [productId]);
  const lines = linesOf(eventId);
  for (const c of (p.setOf || [])) {
    if (!lines.some(l => l.productId === c.productId)) continue;
    const short = n * (c.qty || 1) - Math.max(0, remainingOf(eventId, c.productId));
    if (short > 0) { const [cl] = await ensureLines(eventId, [c.productId]); await db.put('lines', { ...cl, planned: cl.planned + short }); }
  }
  const cur = db.get('lines', lineId(eventId, productId));
  if (!p.setOf || cur.planned > 0 || !p.setOf.length) await db.put('lines', { ...cur, planned: cur.planned + n, soldOutAt: null });
  await refreshSoldOut(eventId);
  return db.get('lines', lineId(eventId, productId));
}

export async function undoLastSale(eventId) {
  const list = salesOf(eventId);
  if (!list.length) return null;
  // at が同じでも後から入れたものを優先するため、配列の最後(挿入順)を取る
  let last = list[0];
  for (const s of list) if (s.at >= last.at) last = s;
  await db.del('sales', last.id);
  await refreshSoldOut(eventId);
  return last;
}

export async function addAsk(eventId, productId) {
  const [l] = await ensureLines(eventId, [productId]);
  return db.put('lines', { ...l, asks: (l.asks || 0) + 1 });
}

// 「売り切れ」印(時刻つき)。当日の画面はこれと addAsk だけ。売れた数は締めで 持参 − 残り から出す
export async function markSoldOut(eventId, productId, { at } = {}) {
  const [l] = await ensureLines(eventId, [productId]);
  return db.put('lines', { ...l, soldOutAt: at || nowISO(), soldOutManual: true });
}
export async function unmarkSoldOut(eventId, productId) {
  const l = db.get('lines', lineId(eventId, productId));
  if (!l) return null;
  return db.put('lines', { ...l, soldOutAt: null, soldOutManual: false });
}

// 出店を「出店中」にする(つり銭は扱わない。cashStart は古い互換のため無視)
export async function startEvent(eventId) {
  const ev = cp(db.get('events', eventId));
  ev.status = 'live';
  return db.put('events', ev);
}

// この会場で前回入れた 準備・移動・片付け(分)。無ければ null
export function lastMinutes(marketId) {
  const evs = db.where('events', e => e.marketId === marketId && e.status === 'closed' && e.minutes && Object.values(e.minutes).some(v => +v > 0))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return evs.length ? { ...evs[0].minutes } : null;
}
// 商品の前回持参数(会場を指定するとその会場を優先)
export function lastPlanned(productId, marketId) {
  const rows = db.where('lines', l => l.productId === productId && l.planned > 0).map(l => ({ l, ev: db.get('events', l.eventId) })).filter(x => x.ev && x.ev.status === 'closed');
  rows.sort((a, b) => (a.ev.date < b.ev.date ? 1 : a.ev.date > b.ev.date ? -1 : 0));
  const same = marketId ? rows.find(x => x.ev.marketId === marketId) : null;
  const r = same || rows[0];
  return r ? r.l.planned : null;
}

function marketFee(m, total) {
  let fee = 0;
  if (m.feeType === 'fixed' || m.feeType === 'both') fee += m.feeFixed || 0;
  if (m.feeType === 'percent' || m.feeType === 'both') fee += Math.round(total * (m.feePercent || 0) / 100);
  return fee;
}

const isAgg = s => !!s.aggregate;
// 1 個ずつの記録(古い出店)か、取り込みの記録がある商品は、まとめ販売を作り直さない
const hasIndividual = (eventId, pid) => db.all('sales').some(s => s.eventId === eventId && s.productId === pid && (!s.aggregate || s.imported));
function closeTimeISO(ev) {
  const [y, mo, d] = String(ev.date).split('-').map(Number);
  const [h, mi] = String(ev.endTime || '15:00').split(':').map(Number);
  return new Date(y, mo - 1, d, h || 0, mi || 0).toISOString();
}

export async function closeEvent(eventId, { leftovers = {}, waste = {}, registerTotal, customers, crowd, memo, minutes, refreshWeather = false, cancelled } = {}) {
  const ev = cp(db.get('events', eventId));
  const ids = new Set([...linesOf(eventId).map(l => l.productId), ...Object.keys(leftovers), ...Object.keys(waste)]);
  await ensureLines(eventId, [...ids]);
  // セットを先に(中身の売れた数からセット消費分を引くため)
  const order = [...ids].sort((a, b) => ((db.get('products', b) || {}).setOf ? 1 : 0) - ((db.get('products', a) || {}).setOf ? 1 : 0));
  for (const pid of order) {
    const cur = db.get('lines', lineId(eventId, pid));
    const l = cp(cur);
    const p = db.get('products', pid) || {};
    const indiv = hasIndividual(eventId, pid);
    let left;
    if (leftovers[pid] !== undefined && leftovers[pid] !== null) left = Math.max(0, Math.round(Number(leftovers[pid]) || 0));
    else if (indiv) left = p.setOf && !(l.planned > 0) ? 0 : Math.max(0, remainingOf(eventId, pid));
    else if (typeof cur.leftover === 'number') left = cur.leftover;   // 締め直し
    else if (l.soldOutAt) left = 0;                       // 売り切れ印があり未入力 → 0
    else left = Math.max(0, remainingOf(eventId, pid));
    l.leftover = left;
    if (waste[pid] !== undefined) l.waste = waste[pid];
    else l.waste = p.shelfDays === 0 ? l.leftover : 0;
    if (typeof l.wasteUnitCost !== 'number') l.wasteUnitCost = p.cost || 0;   // 廃棄の金額は締めた時の原価で残す
    await db.put('lines', l);
    if (!indiv) {
      // 売れた数 = 持参 − 残り(セットで使われた分は中身から引く)
      const old = db.where('sales', s => s.eventId === eventId && s.productId === pid && isAgg(s));
      for (const o of old) await db.del('sales', o.id);
      let qty = Math.max(0, (l.planned || 0) - left);
      if (!p.setOf) qty = Math.max(0, qty - setSoldOf(eventId, pid));
      if (qty > 0) {
        const o = old[0];
        await db.put('sales', { id: 'agg:' + lineId(eventId, pid), eventId, productId: pid, aggregate: true, qty,
          unitPrice: o ? o.unitPrice : (p.price || 0), unitCost: o ? o.unitCost : (p.cost || 0), pay: 'cash', at: l.soldOutAt || closeTimeISO(ev) });
      }
    }
  }
  if (registerTotal !== undefined) ev.registerTotal = registerTotal === null || registerTotal === '' ? null : Math.max(0, Math.round(Number(registerTotal) || 0));
  if (customers !== undefined) ev.customers = customers === null || customers === '' ? null : Math.max(0, Math.round(Number(customers) || 0));
  if (crowd !== undefined) ev.crowd = crowd;
  if (memo !== undefined) ev.memo = memo;
  if (minutes) ev.minutes = { ...(ev.minutes || {}), ...minutes };
  // 締めた時点の出店料を残す(あとでマルシェの設定を直しても過去の利益は変わらない)
  const total = salesOf(eventId).reduce((a, s) => a + s.qty * s.unitPrice, 0);
  // すでに数値の fee があれば(締め直し)そのまま使う
  if (typeof ev.fee !== 'number') ev.fee = marketFee(db.get('markets', ev.marketId) || {}, total);
  // 中止: 明示(cancelled)か、全商品の売れ数が 0 なら中止とみなす(締め直しで売れていれば外れる)
  ev.cancelled = typeof cancelled === 'boolean' ? cancelled : salesOf(eventId).reduce((a, x) => a + (+x.qty || 0), 0) === 0;
  ev.status = 'closed';
  ev.closedAt = nowISO();
  const saved = await db.put('events', ev);
  if (refreshWeather) await refreshActualWeather(eventId);
  return db.get('events', eventId) || saved;
}

// 締めたあと、天気を予報から実績(archive)に取り直す。取れなければ予報のまま。
export async function refreshActualWeather(eventId) {
  const ev = db.get('events', eventId);
  if (!ev) return null;
  const m = db.get('markets', ev.marketId) || {};
  if (m.lat == null || m.lon == null || (ev.weather && ev.weather.source === 'manual')) return ev.weather || null;
  let w = null;
  try { w = await getWeather(m.lat, m.lon, ev.date); } catch (e) { w = null; }
  if (!w || w.source !== 'archive') return ev.weather || null;
  await db.put('events', { ...ev, weather: w });
  return w;
}

// 出店を消す。商品別の行・販売・経費・次回用の在庫もいっしょに消す
export async function deleteEvent(eventId) {
  const ops = [];
  for (const l of linesOf(eventId)) ops.push({ store: 'lines', del: l.id });
  for (const s of db.where('sales', x => x.eventId === eventId)) ops.push({ store: 'sales', del: s.id });
  for (const e of db.where('expenses', x => x.eventId === eventId)) ops.push({ store: 'expenses', del: e.id });
  for (const k of db.where('stock', x => x.fromEvent === eventId)) ops.push({ store: 'stock', del: k.id });
  ops.push({ store: 'events', del: eventId });
  await db.batch(ops);
}

// ---------- サンプル ----------
const REAL_STORES = ['products', 'markets', 'events', 'sales', 'expenses', 'stock'];
export function hasRealData() {
  return REAL_STORES.some(s => db.all(s).some(o => !o.sample));
}
// サンプルを消す。本物の記録から参照されている商品・会場は sample の印を外して残す。
// 返り値: { removed: 消した件数, kept: 残した商品・会場の名前の一覧 }
export async function clearSample() {
  const sampleEv = new Set(db.where('events', e => e.sample).map(e => e.id));
  const isReal = o => !o.sample && !(o.eventId && sampleEv.has(o.eventId));
  const realEv = new Set(db.where('events', e => !e.sample).map(e => e.id));
  const needP = new Set(), needM = new Set();
  const real = s => db.all(s).filter(o => isReal(o) || (o.eventId && realEv.has(o.eventId)));
  for (const e of real('events')) if (e.marketId) needM.add(e.marketId);
  for (const s of ['sales', 'lines', 'stock']) for (const o of real(s)) if (o.productId) needP.add(o.productId);
  for (const p of db.all('products')) if (!p.sample && p.setOf) for (const c of p.setOf) needP.add(c.productId);
  for (let grow = true; grow;) {   // セットの中身も残す
    grow = false;
    for (const id of [...needP]) { const p = db.get('products', id); if (p && p.setOf) for (const c of p.setOf) if (!needP.has(c.productId)) { needP.add(c.productId); grow = true; } }
  }
  const ops = [], kept = [];
  for (const s of ['products', 'markets', 'events', 'lines', 'sales', 'expenses', 'stock']) {
    for (const o of db.all(s)) {
      const isSample = o.sample || (o.eventId && sampleEv.has(o.eventId));
      if (!isSample) continue;
      if (o.sample && ((s === 'products' && needP.has(o.id)) || (s === 'markets' && needM.has(o.id)))) {
        const { sample, ...rest } = o; void sample;
        ops.push({ store: s, put: rest }); kept.push(o.name || o.id);
      } else if (o.sample && o.eventId && realEv.has(o.eventId)) {
        const { sample, ...rest } = o; void sample;
        ops.push({ store: s, put: rest });
      } else ops.push({ store: s, del: o.id });
    }
  }
  await db.batch(ops);
  return { removed: ops.filter(o => o.del !== undefined).length, kept };
}

// ---------- 起動時の一回きりの移行 ----------
// 締め済み出店に fee、sales に unitCost、lines に wasteUnitCost(廃棄金額用)を書く。settings.migrations に 'v2' を記録。
export async function migrateV2({ force = false } = {}) {
  const st = db.get('settings', 'app');
  if (!st) return { skipped: true, changed: 0 };
  const done = Array.isArray(st.migrations) ? st.migrations : [];
  if (done.includes('v2') && !force) return { skipped: true, changed: 0 };
  const ops = [];
  const closed = new Map(db.where('events', e => e.status === 'closed').map(e => [e.id, e]));
  for (const ev of closed.values()) {
    if (typeof ev.fee === 'number') continue;
    const total = salesOf(ev.id).reduce((a, x) => a + x.qty * x.unitPrice, 0);
    ops.push({ store: 'events', put: { ...ev, fee: marketFee(db.get('markets', ev.marketId) || {}, total) } });
  }
  for (const x of db.all('sales')) {
    if (typeof x.unitCost === 'number') continue;
    ops.push({ store: 'sales', put: { ...x, unitCost: (db.get('products', x.productId) || {}).cost || 0 } });
  }
  for (const l of db.all('lines')) {
    if (!closed.has(l.eventId) || typeof l.wasteUnitCost === 'number') continue;
    ops.push({ store: 'lines', put: { ...l, wasteUnitCost: (db.get('products', l.productId) || {}).cost || 0 } });
  }
  ops.push({ store: 'settings', put: { ...st, migrations: [...new Set([...done, 'v2'])] } });
  await db.batch(ops);
  return { skipped: false, changed: ops.length - 1 };
}

// 取り込みの出店に fee が無いものへ、取り込んだ時点(=今)のマルシェ出店料を書く。settings.migrations に 'v3'
export async function migrateV3({ force = false } = {}) {
  const st = db.get('settings', 'app');
  if (!st) return { skipped: true, changed: 0 };
  const done = Array.isArray(st.migrations) ? st.migrations : [];
  if (done.includes('v3') && !force) return { skipped: true, changed: 0 };
  const ops = [];
  for (const ev of db.where('events', e => e.imported && typeof e.fee !== 'number')) {
    const total = salesOf(ev.id).reduce((a, x) => a + x.qty * x.unitPrice, 0);
    ops.push({ store: 'events', put: { ...ev, fee: marketFee(db.get('markets', ev.marketId) || {}, total) } });
  }
  ops.push({ store: 'settings', put: { ...st, migrations: [...new Set([...done, 'v3'])] } });
  await db.batch(ops);
  return { skipped: false, changed: ops.length - 1 };
}

// 締めて 3 日以上たち、天気が実績(archive)でない出店を取り直す。1 回に最大 10 件。失敗は黙って次回。
export async function refreshPendingWeather({ now = Date.now(), max = 10 } = {}) {
  let n = 0;
  const cand = db.where('events', e => e.status === 'closed' && !(e.weather && (e.weather.source === 'archive' || e.weather.source === 'manual'))
    && (Date.parse(e.closedAt) || Date.parse(e.date + 'T23:59:59')) <= now - 3 * 86400000
    && (() => { const m = db.get('markets', e.marketId); return m && m.lat != null && m.lon != null; })())
    .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, max);
  for (const e of cand) {
    try { const w = await refreshActualWeather(e.id); if (w && w.source === 'archive') n++; } catch (err) { /* 次回 */ }
  }
  return n;
}

export function eventSummary(eventId) {
  const ev = db.get('events', eventId);
  const m = db.get('markets', ev.marketId) || {};
  const sales = salesOf(eventId);
  const lines = linesOf(eventId);
  const by = new Map();
  const ensure = pid => {
    if (!by.has(pid)) by.set(pid, { productId: pid, planned: 0, sold: 0, leftover: null, waste: 0, soldOutAt: null, asks: 0, revenue: 0, profit: 0, costTotal: 0 });
    return by.get(pid);
  };
  for (const l of lines) Object.assign(ensure(l.productId), { planned: l.planned, leftover: l.leftover, waste: l.waste, soldOutAt: l.soldOutAt, asks: l.asks });
  let total = 0, items = 0, cost = 0;
  for (const s of sales) {
    const p = db.get('products', s.productId) || {};
    const uc = s.unitCost !== undefined && s.unitCost !== null ? s.unitCost : (p.cost || 0);   // 古い記録は今の原価で補う
    const amt = s.qty * s.unitPrice;
    total += amt; items += s.qty; cost += s.qty * uc;
    const b = ensure(s.productId);
    b.sold += s.qty; b.revenue += amt; b.profit += amt - s.qty * uc; b.costTotal += s.qty * uc;
  }
  // 出店料: 締めた出店は締めた時の値。マルシェの出店料が 0 なら経費の「出店料」を数える。両方あれば経費側は数えず feeConflict
  const fee = ev.status === 'closed' && typeof ev.fee === 'number' ? ev.fee : marketFee(m, total);
  const exps = db.where('expenses', e => e.eventId === eventId);
  const feeExps = exps.filter(e => e.category === '出店料');
  const feeConflict = fee > 0 && feeExps.some(e => (e.amount || 0) > 0);
  const countedExps = exps.filter(e => e.category !== '出店料' || fee === 0);
  const expenses = countedExps.reduce((a, e) => a + (e.amount || 0), 0);
  const profit = total - cost - fee - expenses;
  const hours = minutesBetween(ev.startTime, ev.endTime) / 60;
  // 準備 + 移動(片道なので往復 ×2) + 片付け。sell(開場時間)は hours で数えるので足さない
  const mv = ev.minutes || {};
  const mins = (Number(mv.prep) || 0) + (Number(mv.travel) || 0) * 2 + (Number(mv.cleanup) || 0);
  const totalHours = hours + mins / 60;
  const timeWage = totalHours > 0 ? profit / totalHours : null;
  let wasteYen = 0, soldOutCount = 0, leftoverCount = 0;
  for (const l of lines) {
    const p = db.get('products', l.productId) || {};
    wasteYen += (l.waste || 0) * (typeof l.wasteUnitCost === 'number' ? l.wasteUnitCost : (p.cost || 0));
    if (l.soldOutAt) soldOutCount++;
    leftoverCount += l.leftover || 0;
  }
  const registerTotal = typeof ev.registerTotal === 'number' ? ev.registerTotal : null;
  return {
    sales: total, items, cost, fee, feeConflict, expenses, profit, hours,
    perHour: timeWage, timeWage, perOpenHour: hours > 0 ? profit / hours : null, totalHours,
    customers: ev.customers ?? null, perCustomer: ev.customers ? Math.round(total / ev.customers) : null,
    registerTotal, registerDiff: registerTotal !== null ? registerTotal - total : null,
    soldOutCount, leftoverCount, wasteYen,
    byProduct: [...by.values()],
  };
}

// 中止の回か。cancelled が無い古い記録は、売れ数が全部 0 なら中止とみなす
export function isCancelled(ev) {
  if (typeof ev.cancelled === 'boolean') return ev.cancelled;
  return salesOf(ev.id).reduce((a, x) => a + (+x.qty || 0), 0) === 0;
}

export function historyRows() {
  const st = settings();
  const rows = [];
  for (const ev of db.where('events', e => e.status === 'closed')) {
    if (isCancelled(ev)) continue;
    const m = db.get('markets', ev.marketId) || {};
    const hours = minutesBetween(ev.startTime, ev.endTime) / 60;
    const sum = eventSummary(ev.id);
    const sales = salesOf(ev.id);
    const evLines = linesOf(ev.id);
    for (const b of sum.byProduct) {
      const setSold = setSoldOf(ev.id, b.productId, evLines);
      if (!b.planned && !b.sold && !setSold) continue;
      const p = db.get('products', b.productId) || {};
      const salesTimes = sales.filter(s => s.productId === b.productId && !s.aggregate).flatMap(s => Array(Math.max(1, s.qty)).fill(s.at));
      rows.push({
        eventId: ev.id, date: ev.date, marketId: ev.marketId,
        season: seasonOf(ev.date, st.seasons), month: monthOf(ev.date), weekday: weekdayOf(ev.date), dayType: dayType(ev.date),
        weatherLabel: ev.weather ? ev.weather.label : null, tMax: ev.weather ? ev.weather.tMax : null,
        precip: ev.weather ? ev.weather.precip : null, crowd: ev.crowd, indoor: !!m.indoor, hours,
        productId: b.productId, category: p.category || '', price: p.price || 0, cost: b.sold > 0 ? b.costTotal / b.sold : (p.cost || 0),
        planned: b.planned, sold: b.sold, setSold, soldIncludingSets: b.sold + setSold, leftover: b.leftover, waste: b.waste, soldOutAt: b.soldOutAt, asks: b.asks,
        revenue: b.revenue, profit: b.profit,
        recommended: (db.get('lines', ev.id + ':' + b.productId) || {}).recommended ?? null,
        customers: ev.customers ?? null, eventCost: sum.fee + sum.expenses, totalHours: sum.totalHours,
        startTime: ev.startTime, endTime: ev.endTime,
        salesTimes, hasTimes: salesTimes.length > 0,
      });
    }
  }
  return rows;
}
