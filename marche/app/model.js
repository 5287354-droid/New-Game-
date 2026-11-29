// model.js — 記録の操作と出店の集計
import { db } from './db.js';
import { uid, nowISO, minutesBetween, seasonOf, weekdayOf, monthOf, dayType, tempBand } from './util.js';

const lineId = (eventId, productId) => eventId + ':' + productId;
const settings = () => db.get('settings', 'app') || {};

export function createEvent({ marketId, date }) {
  const m = db.get('markets', marketId) || {};
  const ev = {
    id: uid(), marketId, date, startTime: m.openTime || '10:00', endTime: m.closeTime || '15:00',
    status: 'planned', applyDeadline: null, feePaid: false, weather: null, crowd: null, customers: null,
    booth: '', memo: '', photos: [], cashStart: 0, cashCounted: null,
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
  const [l] = await ensureLines(eventId, [productId]);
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

// セット商品が売れた分は中身も減る。中身が足りないとセットも売れる数が減る。
export function remainingOf(eventId, productId) {
  const lines = linesOf(eventId);
  const line = lines.find(l => l.productId === productId);
  const sold = soldOf(eventId, productId);
  let rem = (line ? line.planned : 0) - sold;
  for (const l of lines) {
    if (l.productId === productId) continue;
    const p = db.get('products', l.productId);
    const comp = p && p.setOf && p.setOf.find(c => c.productId === productId);
    if (comp) rem -= soldOf(eventId, l.productId) * (comp.qty || 1);
  }
  const me = db.get('products', productId);
  if (me && me.setOf && line) {
    for (const c of me.setOf) {
      if (c.productId === productId || !lines.some(l => l.productId === c.productId)) continue;
      const cp = db.get('products', c.productId);
      if (cp && cp.setOf) continue; // 入れ子のセットは見ない
      rem = Math.min(rem, Math.floor(remainingOf(eventId, c.productId) / (c.qty || 1)) + 0);
    }
  }
  return rem;
}

async function refreshSoldOut(eventId, at) {
  for (const l of linesOf(eventId)) {
    const rem = remainingOf(eventId, l.productId);
    if (l.planned > 0 && rem <= 0 && !l.soldOutAt) { l.soldOutAt = at || nowISO(); await db.put('lines', l); }
    else if (rem > 0 && l.soldOutAt && l.leftover === null) { l.soldOutAt = null; await db.put('lines', l); }
  }
}

export async function recordSale(eventId, productId, { qty = 1, pay = 'cash', ticket, at, unitPrice } = {}) {
  const p = db.get('products', productId) || {};
  await ensureLines(eventId, [productId]);
  const sale = {
    id: uid(), eventId, productId, qty, unitPrice: unitPrice !== undefined ? unitPrice : (p.price || 0),
    pay, ticket: ticket || uid(), at: at || nowISO(),
  };
  await db.put('sales', sale);
  await refreshSoldOut(eventId, sale.at);
  return sale;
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
  l.asks = (l.asks || 0) + 1;
  return db.put('lines', l);
}

export async function startEvent(eventId) {
  const ev = db.get('events', eventId);
  ev.status = 'live';
  return db.put('events', ev);
}

export async function closeEvent(eventId, { leftovers = {}, waste = {}, cashCounted, customers, crowd, memo } = {}) {
  const ev = db.get('events', eventId);
  const ids = new Set([...linesOf(eventId).map(l => l.productId), ...Object.keys(leftovers), ...Object.keys(waste)]);
  await ensureLines(eventId, [...ids]);
  for (const pid of ids) {
    const l = db.get('lines', lineId(eventId, pid));
    const p = db.get('products', pid) || {};
    const rem = Math.max(0, remainingOf(eventId, pid));
    l.leftover = leftovers[pid] !== undefined ? leftovers[pid] : rem;
    if (waste[pid] !== undefined) l.waste = waste[pid];
    else l.waste = p.shelfDays === 0 ? l.leftover : 0;
    await db.put('lines', l);
  }
  if (cashCounted !== undefined) ev.cashCounted = cashCounted;
  if (customers !== undefined) ev.customers = customers;
  if (crowd !== undefined) ev.crowd = crowd;
  if (memo !== undefined) ev.memo = memo;
  ev.status = 'closed';
  ev.closedAt = nowISO();
  return db.put('events', ev);
}

export function eventSummary(eventId) {
  const ev = db.get('events', eventId);
  const m = db.get('markets', ev.marketId) || {};
  const sales = salesOf(eventId);
  const lines = linesOf(eventId);
  const by = new Map();
  const ensure = pid => {
    if (!by.has(pid)) by.set(pid, { productId: pid, planned: 0, sold: 0, leftover: null, waste: 0, soldOutAt: null, asks: 0, revenue: 0, profit: 0 });
    return by.get(pid);
  };
  for (const l of lines) Object.assign(ensure(l.productId), { planned: l.planned, leftover: l.leftover, waste: l.waste, soldOutAt: l.soldOutAt, asks: l.asks });
  let total = 0, items = 0, cost = 0, cashSales = 0;
  for (const s of sales) {
    const p = db.get('products', s.productId) || {};
    const amt = s.qty * s.unitPrice;
    total += amt; items += s.qty; cost += s.qty * (p.cost || 0);
    if (s.pay === 'cash') cashSales += amt;
    const b = ensure(s.productId);
    b.sold += s.qty; b.revenue += amt; b.profit += amt - s.qty * (p.cost || 0);
  }
  let fee = 0;
  if (m.feeType === 'fixed' || m.feeType === 'both') fee += m.feeFixed || 0;
  if (m.feeType === 'percent' || m.feeType === 'both') fee += Math.round(total * (m.feePercent || 0) / 100);
  // 出店料は上で計算するので、経費に同じ区分があっても二重に数えない
  const expenses = db.where('expenses', e => e.eventId === eventId && e.category !== '出店料').reduce((a, e) => a + (e.amount || 0), 0);
  const profit = total - cost - fee - expenses;
  const hours = minutesBetween(ev.startTime, ev.endTime) / 60;
  const mins = ev.minutes ? Object.values(ev.minutes).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
  const totalHours = hours + mins / 60;
  const timeWage = totalHours > 0 ? profit / totalHours : null;
  let wasteYen = 0, soldOutCount = 0, leftoverCount = 0;
  for (const l of lines) {
    const p = db.get('products', l.productId) || {};
    wasteYen += (l.waste || 0) * (p.cost || 0);
    if (l.soldOutAt) soldOutCount++;
    leftoverCount += l.leftover || 0;
  }
  return {
    sales: total, items, cost, fee, expenses, profit, hours,
    perHour: timeWage, timeWage, perOpenHour: hours > 0 ? profit / hours : null, totalHours,
    customers: ev.customers, perCustomer: ev.customers ? Math.round(total / ev.customers) : null,
    cashExpected: (ev.cashStart || 0) + cashSales, soldOutCount, leftoverCount, wasteYen,
    byProduct: [...by.values()],
  };
}

export function historyRows() {
  const st = settings();
  const rows = [];
  for (const ev of db.where('events', e => e.status === 'closed')) {
    const m = db.get('markets', ev.marketId) || {};
    const hours = minutesBetween(ev.startTime, ev.endTime) / 60;
    const sum = eventSummary(ev.id);
    const sales = salesOf(ev.id);
    for (const b of sum.byProduct) {
      if (!b.planned && !b.sold) continue;
      const p = db.get('products', b.productId) || {};
      rows.push({
        eventId: ev.id, date: ev.date, marketId: ev.marketId,
        season: seasonOf(ev.date, st.seasons), month: monthOf(ev.date), weekday: weekdayOf(ev.date), dayType: dayType(ev.date),
        weatherLabel: ev.weather ? ev.weather.label : null, tMax: ev.weather ? ev.weather.tMax : null,
        precip: ev.weather ? ev.weather.precip : null, crowd: ev.crowd, indoor: !!m.indoor, hours,
        productId: b.productId, category: p.category || '', price: p.price || 0, cost: p.cost || 0,
        planned: b.planned, sold: b.sold, leftover: b.leftover, waste: b.waste, soldOutAt: b.soldOutAt, asks: b.asks,
        revenue: b.revenue, profit: b.profit,
        recommended: (db.get('lines', ev.id + ':' + b.productId) || {}).recommended ?? null,
        customers: ev.customers ?? null, eventCost: sum.fee + sum.expenses, totalHours: sum.totalHours,
        startTime: ev.startTime, endTime: ev.endTime,
        salesTimes: sales.filter(s => s.productId === b.productId).flatMap(s => Array(Math.max(1, s.qty)).fill(s.at)),
      });
    }
  }
  return rows;
}
