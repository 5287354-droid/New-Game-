// model.js — 記録の操作と出店の集計
import { db } from './db.js';
import { uid, nowISO, todayISO, minutesBetween, seasonOf, weekdayOf, monthOf, dayType } from './util.js';
import { getWeather } from './weather.js';

const lineId = (eventId, productId) => eventId + ':' + productId;
const settings = () => db.get('settings', 'app') || {};
const cp = o => ({ ...o });   // キャッシュのオブジェクトを直接書き換えない(保存に失敗したとき元のまま残すため)

// 過去の主催者(多い順。同数なら新しい順)
export function organizers() {
  const g = new Map();
  for (const e of db.all('events')) {
    const o = String(e.organizer || '').trim();
    if (!o) continue;
    const x = g.get(o) || { name: o, n: 0, last: '' };
    x.n++; if ((e.date || '') > x.last) x.last = e.date || '';
    g.set(o, x);
  }
  return [...g.values()].sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0) || (a.name < b.name ? -1 : 1)).map(x => x.name);
}
// 同じ会場の、前回の主催者(無ければ '')
export function lastOrganizer(marketId) {
  const evs = db.where('events', e => e.marketId === marketId && String(e.organizer || '').trim())
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return evs.length ? String(evs[0].organizer).trim() : '';
}
// 前回の「次回へのメモ」。同じ会場・主催者を優先(両方 > 会場だけ > 主催者だけ)。新しい日付のものを返す。無ければ null
export function lastNextMemo({ marketId, organizer, excludeEventId, before } = {}) {
  const org = String(organizer || '').trim();
  let best = null;
  for (const e of db.all('events')) {
    if (e.id === excludeEventId || !e.review) continue;
    const memo = String(e.review.nextMemo || '').trim();
    if (!memo) continue;
    if (before && !(e.date < before)) continue;
    const sameM = !!marketId && e.marketId === marketId, sameO = !!org && String(e.organizer || '').trim() === org;
    const rank = sameM && (sameO || !org) ? 3 : sameM ? 2 : sameO ? 1 : 0;
    if (!rank) continue;
    if (!best || rank > best.rank || (rank === best.rank && e.date > best.date)) best = { rank, date: e.date, eventId: e.id, eventName: e.eventName || '', organizer: e.organizer || '', memo };
  }
  if (!best) return null;
  const { rank, ...out } = best; void rank;
  return out;
}

export function createEvent({ marketId, date, eventName = '', organizer } = {}) {
  // 3.2: 失敗するときは理由を日本語で。緯度経度・連絡先がなくても作れる(m.lat などは見ない)
  if (!marketId) throw new Error('会場を選んでください');
  const m = db.get('markets', marketId);
  if (!m) throw new Error('選んだ会場が見つかりません。会場を選び直してください');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('日付を入れてください');
  const ev = {
    id: uid(), marketId, date, eventName: String(eventName || '').trim(),
    organizer: organizer !== undefined ? String(organizer || '').trim() : lastOrganizer(marketId),
    checks: {}, review: null, startTime: m.openTime || '10:00', endTime: m.closeTime || '15:00',
    status: 'planned', applyDeadline: null, feePaid: false, weather: null, crowd: null, customers: null,
    booth: '', memo: '', photos: [], registerTotal: null,
    minutes: { prep: 0, travel: 0, sell: 0, cleanup: 0 }, closedAt: null,
  };
  return db.put('events', ev);
}

function newLine(eventId, productId) {
  return { id: lineId(eventId, productId), eventId, productId, planned: 0, recommended: null, recReason: '',
    leftover: null, waste: 0, soldOutAt: null, asks: 0, discount: 0,
    target: null, madeDone: false, madeQty: 0 };   // target = 目標持ち込み数(計画段階の planned)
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
  const ev0 = db.get('events', eventId);
  if (!ev0 || ev0.status === 'planned') l.target = l.planned;   // 出発前の値が「目標」。当日以降の増減では目標を動かさない
  if (recommended !== undefined) l.recommended = recommended;
  if (recReason !== undefined) l.recReason = recReason;
  await db.put('lines', l);
  await refreshSoldOut(eventId, undefined, { noAdd: true });   // 売り切れ印は、押された・すでにあるものだけ(ここで「いまの時刻」を付けない)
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

async function refreshSoldOut(eventId, at, { noAdd = false } = {}) {
  for (const cur of linesOf(eventId)) {
    const rem = remainingOf(eventId, cur.productId);
    const had = cur.planned > 0 || soldOf(eventId, cur.productId) > 0;
    if (!noAdd && had && rem <= 0 && !cur.soldOutAt) await db.put('lines', { ...cur, soldOutAt: at || nowISO() });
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

export async function undoAsk(eventId, productId) {
  const l = db.get('lines', lineId(eventId, productId));
  if (!l || !(l.asks > 0)) return l || null;
  return db.put('lines', { ...l, asks: l.asks - 1 });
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
  await db.batch([{ store: 'events', put: ev }]);   // 3.1: 在庫は動かさない
  return db.get('events', eventId);
}

// ---------- 在庫 ----------
export const stockOf = pid => { const r = db.get('stock', pid); return r && typeof r.qty === 'number' ? r.qty : 0; };
const stockRow = (pid, qty, sample) => ({ id: pid, productId: pid, qty, updatedAt: nowISO(), ...(sample ? { sample: true } : {}) });
const logRow = (pid, delta, reason, eventId, sample) => ({ id: uid(), productId: pid, delta, reason, eventId: eventId || null, at: nowISO(), ...(sample ? { sample: true } : {}) });
// 商品ごとの在庫を手で決める(手直し・廃棄など)。動きは stockLog に残る
export async function setStock(pid, qty, reason = '手直し') {
  const q = Math.max(0, Math.round(Number(qty) || 0));
  const cur = stockOf(pid);
  const sample = !!(db.get('products', pid) || {}).sample;
  const ops = [{ store: 'stock', put: stockRow(pid, q, sample) }];
  if (q !== cur) ops.push({ store: 'stockLog', put: logRow(pid, q - cur, reason, null, sample) });
  await db.batch(ops);
  return db.get('stock', pid);
}
// 新しい順(同じ時刻なら後から入れた方が先)
export const stockLogOf = pid => db.where('stockLog', x => !pid || x.productId === pid).map((x, i) => [x, i])
  .sort((a, b) => (a[0].at < b[0].at ? 1 : a[0].at > b[0].at ? -1 : b[1] - a[1])).map(x => x[0]);

// 出店の「持ち出し(在庫から引く)」と「売れ残りを戻す」を、いまの行に合わせる。差分だけ在庫に反映する(二重に引かない)。
// ev.stockOut / ev.stockBack = 商品ごとに、すでに在庫へ反映した数。ev(コピー)に書き込み、保存用の ops を返す。
function stockSyncOps(ev, lines, { back }) {
  const ops = [];
  const sample = !!ev.sample;
  const stored = db.get('events', ev.id);
  if (stored && stored.status === 'closed' && ev.stockOut === undefined) {   // 3.0 より前に締めた出店(いま締めている最中のものは stored がまだ closed でない): 在庫には触れない(いまの値を反映済みとみなす)
    ev.stockOut = {}; ev.stockBack = {};
    for (const l of lines) { ev.stockOut[l.productId] = l.planned || 0; ev.stockBack[l.productId] = Math.max(0, (typeof l.leftover === 'number' ? l.leftover : 0) - (l.waste || 0)); }
    return ops;
  }
  // stockOut / stockBack = 実際に在庫が動いた数。stockAsk / stockAskBack = 引こうとした(戻そうとした)数。
  // 差分は「引こうとした数」どうしで取り、在庫は実際に動いた分だけ記録する(0 で止めた引き残しを借りにしない)
  const out = { ...(ev.stockOut || {}) }, bk = { ...(ev.stockBack || {}) };
  const ask = { ...(ev.stockAsk || out) }, askB = { ...(ev.stockAskBack || bk) };
  const qty = {};
  const q = pid => (pid in qty ? qty[pid] : (qty[pid] = stockOf(pid)));
  const move = (pid, delta, reason) => {   // 在庫は 0 を下回らない。実際に動いた数を返す
    const cur = q(pid);
    const real = delta < 0 ? -Math.min(-delta, cur) : delta;
    if (!real) return 0;
    qty[pid] = cur + real;
    ops.push({ store: 'stockLog', put: logRow(pid, real, reason, ev.id, sample) });
    return real;
  };
  for (const l of lines) {
    const pid = l.productId;
    const want = l.planned || 0, have = ask[pid] !== undefined ? ask[pid] : (out[pid] || 0);
    if (want > have) out[pid] = (out[pid] || 0) - move(pid, have - want, '持ち出し');   // 実際に引けた数だけ
    else if (want < have) { const r = Math.max(0, (out[pid] || 0) - want); if (r) { move(pid, r, '持ち出し'); out[pid] -= r; } }   // 減らしたぶん: 実際の持ち出しが want を超えた分だけ戻す(引けていない分は戻さない)
    ask[pid] = want;
    if (back) {
      let wantB = typeof l.leftover === 'number' ? Math.max(0, l.leftover - (l.waste || 0)) : 0;
      if (ev.cancelled === true) wantB = Math.min(wantB, out[pid] || 0);   // 中止: 実際に持ち出した数までしか戻さない
      const haveB = askB[pid] !== undefined ? askB[pid] : (bk[pid] || 0);
      if (wantB > haveB) bk[pid] = (bk[pid] || 0) + move(pid, wantB - haveB, '販売の残り');
      else if (wantB < haveB) { const r = Math.min(haveB - wantB, bk[pid] || 0); if (r) bk[pid] += move(pid, -r, '販売の残り'); }
      askB[pid] = wantB;
    }
  }
  for (const pid of Object.keys(qty)) if (qty[pid] !== stockOf(pid)) ops.push({ store: 'stock', put: stockRow(pid, qty[pid], sample || !!(db.get('products', pid) || {}).sample) });
  ev.stockOut = out; ev.stockAsk = ask;
  if (back || ev.stockBack === undefined) { ev.stockBack = bk; ev.stockAskBack = askB; }
  return ops;
}

// 製造完了チェック(3.1: 在庫は動かさない)。qty は「作った数」(省けば目標)。すでに完了なら数を直せる
export async function markMade(eventId, productId, qty) {
  const [cur] = await ensureLines(eventId, [productId]);
  const dflt = typeof cur.target === 'number' ? cur.target : (cur.planned || 0);
  const n = qty === undefined || qty === null ? dflt : Math.max(0, Math.round(Number(qty) || 0));
  await db.batch([{ store: 'lines', put: { ...cur, madeDone: true, madeQty: n } }]);
  return db.get('lines', lineId(eventId, productId));
}
export async function unmarkMade(eventId, productId) {
  const cur = db.get('lines', lineId(eventId, productId));
  if (!cur || !cur.madeDone) return cur || null;
  await db.batch([{ store: 'lines', put: { ...cur, madeDone: false, madeQty: 0 } }]);
  return db.get('lines', lineId(eventId, productId));
}

// 仕込みの計画(3.1)。予定の出店(今日以降・締めていない)を日付順に。在庫は使わない。
//   items[]: {productId, target(目標持ち込み数), qty(作る数 = 完了していれば作った数 madeQty、まだなら target), need(=qty。古い呼び名), madeDone, madeQty}
//   doneCount = 完了チェックの数、total = 商品数(0 個の商品は出さない。ただし完了済みは出す)
export function productionPlan({ today = todayISO() } = {}) {
  const evs = db.where('events', e => e.status !== 'closed' && e.status !== 'live' && e.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startTime || '') < (b.startTime || '') ? -1 : (a.startTime || '') > (b.startTime || '') ? 1 : (a.id < b.id ? -1 : 1)));
  const targetOf = l => (typeof l.target === 'number' ? l.target : (l.planned || 0));
  return evs.map(ev => {
    const m = db.get('markets', ev.marketId) || {};
    const items = [];
    for (const l of linesOf(ev.id).sort((a, b) => ((db.get('products', a.productId) || {}).order ?? 0) - ((db.get('products', b.productId) || {}).order ?? 0))) {
      const target = targetOf(l);
      if (!(target > 0) && !l.madeDone) continue;
      const qty = l.madeDone ? (l.madeQty || 0) : target;
      items.push({ productId: l.productId, target, qty, need: qty, madeDone: !!l.madeDone, madeQty: l.madeQty || 0 });
    }
    return { eventId: ev.id, date: ev.date, eventName: ev.eventName || '', marketId: ev.marketId, marketName: m.name || '', organizer: ev.organizer || '', items,
      doneCount: items.filter(i => i.madeDone).length, total: items.length };
  });
}
// 次の出店の仕込みの進み(ホーム用)。{eventId, done, total}。出店が無ければ null
export function nextProgress({ today = todayISO() } = {}) {
  const p = productionPlan({ today })[0];
  return p ? { eventId: p.eventId, done: p.doneCount, total: p.total } : null;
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

function hhmmToISO(ev, hhmm) {
  const [y, mo, d] = String(ev.date).split('-').map(Number);
  const [h, mi] = String(hhmm).split(':').map(Number);
  return new Date(y, mo - 1, d, h || 0, mi || 0).toISOString();
}

// 締めの計算(締め画面の表示と closeEvent が、かならず同じこの関数を使う)。何も書かない。
// input: {leftovers, waste, setSold(セットは「売れたセット数」), soldOutTimes({pid: 'HH:MM'|null}), asks, cancelled}
// input.leftoverMode: 'allSold'(未入力の商品は全部売れた = 残り 0) / 'unknown'(残りはわからない。在庫は戻さず、販売数は不明として学習から外す) / 'none'(従来どおり)。
// 省略すると、売れ残り数が 1 つも入っていないのに売上金額か会計数がある締めは 'unknown' として扱い、needsLeftover を true にする(黙って在庫に戻さない・販売率 0% にしない)
export function planClose(eventId, input = {}) {
  if (!input.leftoverMode) {
    const pre = planClose(eventId, { ...input, leftoverMode: 'none' });
    const evx = db.get('events', eventId) || {};
    const pick = (a, b, c) => (a !== undefined ? a : b !== undefined ? b : c);
    const amt = Number(pick(input.salesAmount, input.registerTotal, evx.registerTotal)) || 0;
    const acc = Number(pick(input.accounts, input.customers, evx.customers)) || 0;
    const anyGiven = Object.values(input.leftovers || {}).some(v => v !== undefined && v !== null && v !== '');
    const needs = input.cancelled !== true && !anyGiven && (amt > 0 || acc > 0) && pre.items.some(i => i.unfilled && i.planned > 0 && !i.isSet);
    const out = needs ? planClose(eventId, { ...input, leftoverMode: 'unknown' }) : pre;
    out.needsLeftover = needs;
    return out;
  }
  const mode = input.leftoverMode;
  const { leftovers: leftoversIn = {}, waste = {}, setSold = {}, soldOutTimes = {}, asks = {}, cancelled, planned: plannedIn = {} } = input;
  const ev = db.get('events', eventId);
  const lines = linesOf(eventId);
  const leftovers = { ...leftoversIn };
  if (mode === 'allSold') for (const l of lines) { const p0 = db.get('products', l.productId) || {}; if (!p0.setOf && (l.planned || 0) > 0 && (leftovers[l.productId] === undefined || leftovers[l.productId] === null || leftovers[l.productId] === '') && typeof l.leftover !== 'number') leftovers[l.productId] = 0; }
  const sales = salesOf(eventId);
  const ids = [...new Set([...lines.map(l => l.productId), ...Object.keys(leftovers), ...Object.keys(waste), ...Object.keys(setSold), ...sales.map(x => x.productId)])];
  const isSetP = pid => !!(db.get('products', pid) || {}).setOf;
  ids.sort((a, b) => (isSetP(b) ? 1 : 0) - (isSetP(a) ? 1 : 0));   // セットを先に(中身の売れた数からセット消費分を引くため)
  const lineFor = pid => db.get('lines', lineId(eventId, pid)) || newLine(eventId, pid);
  const has = v => v !== undefined && v !== null && v !== '';
  const items = [], setTotal = new Map();
  const consumeOf = pid => {
    let n = 0;
    for (const [sid, tot] of setTotal) {
      if (sid === pid || !tot) continue;
      const comp = ((db.get('products', sid) || {}).setOf || []).find(c => c.productId === pid);
      if (comp) n += tot * (comp.qty || 1);
    }
    return n;
  };
  for (const pid of ids) {
    const cur = lineFor(pid), p = db.get('products', pid) || {};
    const planned = has(plannedIn[pid]) ? Math.max(0, Math.round(Number(plannedIn[pid]) || 0)) : (cur.planned || 0);
    const mine = sales.filter(s => s.productId === pid);
    const indiv = mine.filter(s => !s.aggregate || s.imported);
    const hasIndiv = indiv.length > 0, hasImported = mine.some(s => s.imported);
    const indivQty = indiv.reduce((a, s) => a + s.qty, 0);
    const isSet = !!p.setOf;
    const timeKey = Object.prototype.hasOwnProperty.call(soldOutTimes, pid);
    const mark = timeKey ? (has(soldOutTimes[pid]) ? hhmmToISO(ev, soldOutTimes[pid]) : null) : (cur.soldOutAt || null);
    const consume = isSet ? 0 : consumeOf(pid);
    const given = has(leftovers[pid]);
    let left, qty = 0, unfilled = false, del = [], over = false, unknown = false;
    const oldAgg = mine.filter(s => s.aggregate && !s.imported);
    if (cancelled === true && !hasIndiv) { left = planned; del = oldAgg.map(s => s.id); }
    else if (isSet && !hasIndiv && !has(setSold[pid]) && !given && oldAgg.length) {   // 未入力の締め直し: セットの売れたはそのまま
      qty = oldAgg.reduce((a, x) => a + x.qty, 0); left = typeof cur.leftover === 'number' ? cur.leftover : Math.max(0, planned - qty); del = oldAgg.map(x => x.id);
    } else if (isSet && !hasIndiv && has(setSold[pid])) {
      qty = Math.max(0, Math.round(Number(setSold[pid]) || 0)); left = Math.max(0, planned - qty); del = oldAgg.map(s => s.id);
    } else if (hasIndiv) {
      if (given) {
        left = Math.max(0, Math.round(Number(leftovers[pid]) || 0));
        if (!hasImported && !isSet) {
          const stored = ev.status === 'closed' && typeof cur.leftover === 'number' ? cur.leftover : null;
          if (stored !== null) {   // 1.x で締めた出店の締め直し: 変えていない商品の売上は触らない。変えた分の差だけ反映
            const delta = (planned - (cur.planned || 0)) + (stored - left);
            if (delta !== 0) { del = oldAgg.map(s => s.id); qty = Math.max(0, oldAgg.reduce((a, s) => a + s.qty, 0) + delta); }
          } else { del = oldAgg.map(s => s.id); qty = Math.max(0, planned - left - indivQty - consume); over = planned - left - indivQty < consume; }
        }
      } else if (ev.status === 'closed' && typeof cur.leftover === 'number') left = cur.leftover;   // 締め直しで未入力: 前回の残りのまま
      else { left = isSet && !(planned > 0) ? 0 : Math.max(0, remainingOf(eventId, pid)); unfilled = true; }
    } else {
      del = oldAgg.map(s => s.id);
      if (given) left = Math.max(0, Math.round(Number(leftovers[pid]) || 0));
      else if (typeof cur.leftover === 'number') left = cur.leftover;   // 締め直し
      else if (mark) left = 0;                                        // 売り切れ印があり未入力 → 0
      else if (mode === 'unknown' && planned > 0) { left = null; unknown = true; unfilled = true; }   // 残りがわからない: 売れた数も不明(0 のまま・学習から外す)
      else { left = isSet ? planned : Math.max(0, planned - consume); unfilled = planned > 0; }
      if (!unknown) {
        qty = Math.max(0, planned - left);
        if (!isSet) { over = qty < consume; qty = Math.max(0, qty - consume); }
      }
    }
    if (isSet) setTotal.set(pid, indivQty + qty);
    const w = unknown ? 0 : waste[pid] !== undefined ? waste[pid] : (p.shelfDays === 0 ? left : 0);
    const o = oldAgg[0];
    const price = o ? o.unitPrice : (p.price || 0), cost = o ? o.unitCost : (p.cost || 0);
    const gone = new Set(del);
    const kept = mine.filter(s => !gone.has(s.id));
    const sold = kept.reduce((a, s) => a + s.qty, 0) + qty;
    const revenue = kept.reduce((a, s) => a + s.qty * s.unitPrice, 0) + qty * price;
    items.push({ productId: pid, isSet, consume, planned, over, left, waste: w, qty, price, cost, del, unfilled, unknown, sold, revenue, mark, markSet: timeKey,
      asks: has(asks[pid]) ? Math.max(0, Math.round(Number(asks[pid]) || 0)) : null, at: mark || closeTimeISO(ev) });
  }
  // 画面に出ない(行のない)商品の販売も、保存後の集計には入る
  const covered = new Set(ids);
  const other = sales.filter(s => !covered.has(s.productId));
  // 販売率 = (セット以外の商品の 販売数 + セットに使った数) ÷ 持ち込み数。締め画面も保存後の eventSummary も同じ式
  let carried = 0, soldAll = 0;
  for (const i of items) { if (i.isSet || i.unknown) continue; const sold = i.sold + i.consume; if (!i.planned && !sold) continue; carried += i.planned; soldAll += sold; }
  return {
    items, carried, soldCount: soldAll, sellRate: carried > 0 ? soldAll / carried : null,
    sales: items.reduce((a, i) => a + i.revenue, 0) + other.reduce((a, s) => a + s.qty * s.unitPrice, 0),
    soldItems: items.reduce((a, i) => a + i.sold, 0) + other.reduce((a, s) => a + s.qty, 0),
  };
}

// 締め画面の表示用。保存される売上・売れた数と同じ計算(planClose)
export function previewClose(eventId, input = {}) {
  const plan = planClose(eventId, input);
  return {
    sales: plan.sales, items: plan.soldItems, carried: plan.carried, soldCount: plan.soldCount, sellRate: plan.sellRate,
    needsLeftover: !!plan.needsLeftover, unknown: plan.items.filter(i => i.unknown).map(i => i.productId),
    cancelled: typeof input.cancelled === 'boolean' ? input.cancelled : plan.soldItems === 0 && !plan.items.some(i => i.unknown) && !(Number(input.salesAmount !== undefined ? input.salesAmount : input.registerTotal !== undefined ? input.registerTotal : (db.get('events', eventId) || {}).registerTotal) > 0),
    unfilled: plan.items.filter(i => i.unfilled).map(i => i.productId),
    byProduct: plan.items.map(i => ({ productId: i.productId, planned: i.planned, leftover: i.left, over: i.over, sold: i.sold, revenue: i.revenue, unfilled: i.unfilled, unknown: i.unknown })),
  };
}

const has0 = v => v !== undefined && v !== null && v !== '';
export async function closeEvent(eventId, input = {}) {
  const { crowd, memo, minutes, refreshWeather = false, cancelled } = input;
  // 3.0: accounts = 会計数(customers に保存)、salesAmount = 売上金額(registerTotal に保存)。どちらも空で保存できる
  const customers = input.accounts !== undefined ? input.accounts : input.customers;
  const registerTotal = input.salesAmount !== undefined ? input.salesAmount : input.registerTotal;
  const ev = cp(db.get('events', eventId));
  const plan = planClose(eventId, input);
  await ensureLines(eventId, plan.items.map(i => i.productId));
  for (const it of plan.items) {
    const pid = it.productId;
    const p = db.get('products', pid) || {};
    const l = cp(db.get('lines', lineId(eventId, pid)));
    l.leftover = it.left;
    if (input.planned && has0(input.planned[pid])) l.planned = it.planned;
    l.waste = it.waste;
    if (it.markSet) { l.soldOutAt = it.mark; l.soldOutManual = !!it.mark; }
    if (it.asks !== null) l.asks = it.asks;
    if (typeof l.wasteUnitCost !== 'number') l.wasteUnitCost = p.cost || 0;   // 廃棄の金額は締めた時の原価で残す
    await db.put('lines', l);
    for (const sid of it.del) await db.del('sales', sid);
    if (it.qty > 0) {
      await db.put('sales', { id: 'agg:' + lineId(eventId, pid), eventId, productId: pid, aggregate: true, qty: it.qty,
        unitPrice: it.price, unitCost: it.cost, pay: 'cash', at: it.at });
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
  // (売上金額が 1 円以上入っていれば、売れ残りを入れていなくても中止にしない)
  ev.cancelled = typeof cancelled === 'boolean' ? cancelled : salesOf(eventId).reduce((a, x) => a + (+x.qty || 0), 0) === 0 && !(ev.registerTotal > 0) && !plan.items.some(i => i.unknown);
  ev.status = 'closed';
  ev.closedAt = nowISO();
  // 在庫: 持ち込み数を引く(出発時に引いていなければここで。引いてあれば差分だけ)+ 売れ残りのうち廃棄でない分を戻す(差分だけ)
  await db.batch([{ store: 'events', put: ev }]);   // 3.1: 在庫は動かさない
  const saved = db.get('events', eventId);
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
  for (const k of db.where('stockLog', x => x.eventId === eventId)) ops.push({ store: 'stockLog', del: k.id });
  for (const v of db.where('visits', x => x.eventId === eventId)) ops.push({ store: 'visits', del: v.id });
  for (const w of db.where('words', x => x.eventId === eventId)) ops.push({ store: 'words', put: { ...w, eventId: null } });
  ops.push({ store: 'events', del: eventId });
  await db.batch(ops);
}

// ---------- サンプル ----------
const REAL_STORES = ['products', 'markets', 'events', 'sales', 'expenses', 'stock', 'people', 'words'];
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
  for (const s of ['sales', 'lines', 'stock', 'stockLog']) for (const o of real(s)) if (o.productId) needP.add(o.productId);
  for (const p of db.all('products')) if (!p.sample && p.setOf) for (const c of p.setOf) needP.add(c.productId);
  for (let grow = true; grow;) {   // セットの中身も残す
    grow = false;
    for (const id of [...needP]) { const p = db.get('products', id); if (p && p.setOf) for (const c of p.setOf) if (!needP.has(c.productId)) { needP.add(c.productId); grow = true; } }
  }
  const ops = [], kept = [];
  for (const s of ['products', 'markets', 'events', 'lines', 'sales', 'expenses', 'stock', 'stockLog', 'people', 'visits', 'words']) {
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

// 3.0 の移行(DB v3)。何度走らせても同じ結果。settings.migrations に 'v4'。
//  - 旧 stock 行(id が商品 id でないもの。1.x の余りの在庫行)は足さずに捨てる(3.0 の在庫は 0 から始め、手で入れ直す)。捨てたら settings.stockNotice
//  - 3.0 より前に締めた出店は ev.stockOut/stockBack を「反映済み」で埋める(締め直しても在庫が動かない)
//  - market.checklist の項目を共通の settings.checklistItems に合流する
//  - events に eventName / organizer / checks / review、lines に target / madeDone / madeQty の既定値
export async function migrateV4({ force = false } = {}) {
  const st = db.get('settings', 'app');
  if (!st) return { skipped: true, changed: 0 };
  const done = Array.isArray(st.migrations) ? st.migrations : [];
  if (done.includes('v4') && !force) return { skipped: true, changed: 0 };
  const ops = [];
  // 在庫: 3.0 の在庫は、利用者が仕込み・手直しで入れた数だけ。1.x の「余りの在庫行」(id が商品 id でない行)は足し上げず、捨てる
  //   (期限切れや何か月も前の余りが在庫になるのを防ぐ)。捨てた行があれば settings.stockNotice を立て、「商品と在庫」で一度だけ案内する
  const legacy = db.all('stock').filter(r => !(r.productId && r.id === r.productId));
  for (const r of legacy) ops.push({ store: 'stock', del: r.id });
  const notice = legacy.some(r => (Number(r.qty) || 0) > 0);
  // 出店・行
  const linesBy = new Map();
  for (const l of db.all('lines')) { (linesBy.get(l.eventId) || linesBy.set(l.eventId, []).get(l.eventId)).push(l); }
  for (const ev of db.all('events')) {
    const n = { ...ev };
    if (n.eventName === undefined) n.eventName = '';
    if (n.organizer === undefined) n.organizer = '';
    if (!n.checks || typeof n.checks !== 'object') n.checks = {};
    if (n.review === undefined) n.review = null;
    if ((n.status === 'closed' || n.status === 'live') && n.stockOut === undefined) {   // 当日途中(live)のまま上げた出店も、持ち込み数は反映済みとみなす
      n.stockOut = {}; n.stockBack = {};
      for (const l of linesBy.get(ev.id) || []) { n.stockOut[l.productId] = l.planned || 0; n.stockBack[l.productId] = Math.max(0, (typeof l.leftover === 'number' ? l.leftover : 0) - (l.waste || 0)); }
    }
    if (JSON.stringify(n) !== JSON.stringify(ev)) ops.push({ store: 'events', put: n });
  }
  for (const l of db.all('lines')) {
    if (l.target !== undefined && l.madeDone !== undefined) continue;
    const ev = db.get('events', l.eventId);
    ops.push({ store: 'lines', put: { ...l, target: l.target !== undefined ? l.target : (ev && ev.status === 'planned' ? l.planned : null), madeDone: !!l.madeDone, madeQty: l.madeQty || 0 } });
  }
  // 持ち物
  const items = Array.isArray(st.checklistItems) ? st.checklistItems.slice() : defaultChecklist();
  for (const m of db.all('markets')) for (const it of (m.checklist || [])) { const t = String(it || '').trim(); if (t && !items.includes(t)) items.push(t); }
  ops.push({ store: 'settings', put: { ...st, checklistItems: items, ...(notice ? { stockNotice: true } : {}), migrations: [...new Set([...done, 'v4'])] } });
  await db.batch(ops);
  return { skipped: false, changed: ops.length - 1 };
}
// 3.1 の移行。何も消さない(古い review は読むときの読み替え、stock/stockLog は残して使わない)。settings.migrations に 'v5' を記録するだけ
export async function migrateV5({ force = false } = {}) {
  const st = db.get('settings', 'app');
  if (!st) return { skipped: true, changed: 0 };
  const done = Array.isArray(st.migrations) ? st.migrations : [];
  if (done.includes('v5') && !force) return { skipped: true, changed: 0 };
  await db.put('settings', { ...st, migrations: [...new Set([...done, 'v5'])] });
  return { skipped: false, changed: 0 };
}
const defaultChecklist = () => ['テント', 'テーブル', '什器', 'レジ', '釣り銭', '包装資材', '値札・POP', '保冷バッグ'];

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
    b.sold += s.qty; b.revenue += amt; b.profit += amt; b.costTotal += s.qty * uc;   // 3.1: 原価は引かない(利益=売上)
  }
  // 出店料: 締めた出店は締めた時の値。マルシェの出店料が 0 なら経費の「出店料」を数える。両方あれば経費側は数えず feeConflict
  const fee = ev.status === 'closed' && typeof ev.fee === 'number' ? ev.fee : marketFee(m, total);
  const feeConflict = false, expenses = 0;   // 3.2: 経費は使わない(古い expenses ストアは消さずに残す)
  const regIn = typeof ev.registerTotal === 'number' ? ev.registerTotal : null;
  const salesBase = regIn !== null ? regIn : total;   // 売上金額(入力があればそれ、なければアプリの計算)
  const profit = salesBase - fee;   // 3.2: 利益 = 売上金額 − 出店料
  const hours = minutesBetween(ev.startTime, ev.endTime) / 60;
  // 準備 + 移動(片道なので往復 ×2) + 片付け。sell(開場時間)は hours で数えるので足さない
  const mv = ev.minutes || {};
  const mins = (Number(mv.prep) || 0) + (Number(mv.travel) || 0) * 2 + (Number(mv.cleanup) || 0);
  const totalHours = hours + mins / 60;
  const timeWage = totalHours > 0 ? profit / totalHours : null;
  let wasteYen = 0, soldOutCount = 0, leftoverCount = 0;
  for (const l of lines) {
    if (l.soldOutAt) soldOutCount++;
    leftoverCount += l.leftover || 0;
  }
  const registerTotal = typeof ev.registerTotal === 'number' ? ev.registerTotal : null;
  // 販売率 = 販売数 ÷ 持ち込み数。完売・売れ残りの商品
  let carried = 0, soldAll = 0;
  const soldOutProducts = [], leftoverProducts = [];
  for (const b of by.values()) {
    const sold = b.sold + setSoldOf(eventId, b.productId, lines);
    const l = lines.find(x => x.productId === b.productId);
    if (!b.planned && !sold) continue;
    if (!(db.get('products', b.productId) || {}).setOf && !(ev.status === 'closed' && typeof b.leftover !== 'number')) { carried += b.planned; soldAll += sold; }   // セットは別に数える(中身の販売に含まれる)
    const row = { productId: b.productId, planned: b.planned, sold, leftover: b.leftover, soldOutAt: b.soldOutAt || null, sellRate: b.planned > 0 ? sold / b.planned : null };
    if (b.soldOutAt || (l && typeof b.leftover === 'number' && b.leftover <= 0 && b.planned > 0)) soldOutProducts.push(row);
    else if (b.leftover > 0) leftoverProducts.push(row);
  }
  return {
    sellRate: carried > 0 ? soldAll / carried : null, carried, soldCount: soldAll, soldOutProducts, leftoverProducts,
    accounts: ev.customers ?? null, salesAmount: registerTotal !== null ? registerTotal : total, salesSource: registerTotal !== null ? 'input' : 'calc',
    sales: total, items, cost: 0, fee, feeConflict, expenses, profit, hours,
    perHour: timeWage, timeWage, perOpenHour: hours > 0 ? profit / hours : null, totalHours,
    customers: ev.customers ?? null, perCustomer: ev.customers ? Math.round(total / ev.customers) : null,
    registerTotal, registerDiff: registerTotal !== null ? registerTotal - total : null,
    soldOutCount, leftoverCount, wasteYen: null,
    byProduct: [...by.values()],
  };
}

// 中止の回か。cancelled が無い古い記録は、売れ数が全部 0 なら中止とみなす
export function isCancelled(ev) {
  if (typeof ev.cancelled === 'boolean') return ev.cancelled;
  return salesOf(ev.id).reduce((a, x) => a + (+x.qty || 0), 0) === 0 && !(ev.registerTotal > 0);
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
    const ppl = eventPeople(ev.id);
    for (const b of sum.byProduct) {
      const setSold = setSoldOf(ev.id, b.productId, evLines);
      if (!b.planned && !b.sold && !setSold) continue;
      const p = db.get('products', b.productId) || {};
      const salesTimes = sales.filter(s => s.productId === b.productId && !s.aggregate).flatMap(s => Array(Math.max(1, s.qty)).fill(s.at));
      rows.push({
        eventId: ev.id, date: ev.date, marketId: ev.marketId,
        season: seasonOf(ev.date), month: monthOf(ev.date), weekday: weekdayOf(ev.date), dayType: dayType(ev.date),
        weatherLabel: ev.weather ? ev.weather.label : null, tMax: ev.weather ? ev.weather.tMax : null,
        precip: ev.weather ? ev.weather.precip : null, crowd: ev.crowd, indoor: !!m.indoor, hours,
        productId: b.productId, category: p.category || '', price: p.price || 0, cost: 0,
        unknownSold: typeof b.leftover !== 'number' && b.planned > 0 && !b.sold && !setSold,   // 残りがわからないまま締めた(販売数は不明): 学習から外す
        planned: b.planned, sold: b.sold, setSold, soldIncludingSets: b.sold + setSold, leftover: b.leftover, waste: b.waste, soldOutAt: b.soldOutAt, asks: b.asks,
        revenue: b.revenue, profit: b.profit, eventProfit: sum.profit, eventSales: sum.salesAmount,
        recommended: (db.get('lines', ev.id + ':' + b.productId) || {}).recommended ?? null,
        organizer: ev.organizer || '', eventName: ev.eventName || '', accounts: ev.customers ?? null,
        eventSalesAmount: sum.salesAmount, eventSalesSource: sum.salesSource,
        sellRate: b.planned > 0 && typeof b.leftover === 'number' ? (b.sold + setSold) / b.planned : null,
        customers: ev.customers ?? null, eventCost: sum.fee, totalHours: sum.totalHours,
        startTime: ev.startTime, endTime: ev.endTime,
        salesTimes, hasTimes: salesTimes.length > 0,
        peopleCount: ppl.length, people: ppl, peopleText: (reviewOf(ev) || {}).peopleText || '',
      });
    }
  }
  return rows;
}

// ---------- 振り返り ----------
const str = v => (v === undefined || v === null ? '' : String(v).trim());
// 古い review(moments/good/nextMemo)は、読むとき summary の後ろに足した形で返す(保存し直すまで元のフィールドは残る)
export function normalizeReview(r) {
  if (!r) return null;
  const parts = [];
  if (str(r.summary)) parts.push(str(r.summary));
  if (str(r.moments)) parts.push('(印象に残った出来事)' + str(r.moments));
  if (str(r.good)) parts.push('(よかったこと)' + str(r.good));
  // 3.2: 知り合いは文字だけ(peopleText)。古い people(personId)と peopleNote は名前の文字にして peopleText に入れて返す
  let peopleText = str(r.peopleText);
  if (!peopleText) {
    const names = (Array.isArray(r.people) ? r.people : []).map(id => { const p = db.get('people', id); return p ? p.name : ''; }).filter(Boolean);
    peopleText = [names.join('、'), str(r.peopleNote)].filter(Boolean).join('\n');
  }
  return { ...r, scene: str(r.scene), summary: parts.join('\n'), improve: str(r.improve) || str(r.nextMemo), peopleText };
}
// 出店の振り返り(新しい形)。無ければ null
export const reviewOf = eventOrId => { const ev = typeof eventOrId === 'string' ? db.get('events', eventOrId) : eventOrId; return ev ? normalizeReview(ev.review) : null; };
export async function saveReview(eventId, review = {}) {
  const ev = db.get('events', eventId);
  if (!ev) throw new Error('出店が見つかりません');
  const r = { scene: str(review.scene), summary: str(review.summary), improve: str(review.improve), peopleText: str(review.peopleText) };
  const empty = !r.scene && !r.summary && !r.improve && !r.peopleText;
  await db.put('events', { ...ev, review: empty ? null : r });
  return db.get('events', eventId);
}
// 同じ会場・主催者の前回の改善点(無ければ前回の次回へのメモ)。lastNextMemo と同じ並び(会場+主催者 > 会場 > 主催者、新しい順)
export function lastImprove({ marketId, organizer, excludeEventId, before } = {}) {
  const org = String(organizer || '').trim();
  let best = null;
  for (const e of db.all('events')) {
    if (e.id === excludeEventId || !e.review) continue;
    const imp = str(e.review.improve), nm = str(e.review.nextMemo);
    const memo = imp || nm;
    if (!memo) continue;
    if (before && !(e.date < before)) continue;
    const sameM = !!marketId && e.marketId === marketId, sameO = !!org && String(e.organizer || '').trim() === org;
    const rank = sameM && (sameO || !org) ? 3 : sameM ? 2 : sameO ? 1 : 0;
    if (!rank) continue;
    if (!best || rank > best.rank || (rank === best.rank && e.date > best.date)) best = { rank, date: e.date, eventId: e.id, eventName: e.eventName || '', organizer: e.organizer || '', memo, improve: memo };
  }
  if (!best) return null;
  const { rank, ...out } = best; void rank;
  return out;
}

// ---------- 来てくれた知り合い(3.1) ----------
// 名前の一覧。出店で選ばれた回数の多い順(同数は最後に来た日が新しい順)。[{id, name, count, last}]  last は '' のこともある
export function knownPeople() {
  const cnt = new Map(), last = new Map(), seen = new Set();
  for (const v of db.all('visits')) {
    const key = v.personId + '|' + (v.eventId || 'v:' + v.id);   // 出店ごとに 1 回で数える
    if (!seen.has(key)) { seen.add(key); cnt.set(v.personId, (cnt.get(v.personId) || 0) + 1); }
    if ((v.date || '') > (last.get(v.personId) || '')) last.set(v.personId, v.date || '');
  }
  return db.all('people').map(p => ({ id: p.id, name: p.name, count: cnt.get(p.id) || 0, last: last.get(p.id) || '' }))
    .sort((a, b) => b.count - a.count || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
// その出店に来てくれた人 [{id, name}](visits から)
export function eventPeople(eventId) {
  const seen = new Set(), out = [];
  for (const v of db.where('visits', x => x.eventId === eventId)) {
    const p = db.get('people', v.personId);
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id); out.push({ id: p.id, name: p.name });
  }
  return out;
}
// その出店の来てくれた人を personIds + 新しい名前(newNames。同じ名前があればそれを使う)に合わせる。外した人の visits は消す。review.people も同期する。人の id の配列を返す
export async function setEventPeople(eventId, personIds = [], newNames = []) {
  const ev = db.get('events', eventId);
  if (!ev) throw new Error('出店が見つかりません');
  const ops = [];
  const ids = [];
  for (const id of personIds || []) if (db.get('people', id) && !ids.includes(id)) ids.push(id);
  const cntOf = new Map(); for (const v of db.all('visits')) cntOf.set(v.personId, (cntOf.get(v.personId) || 0) + 1);
  const byName = new Map();   // 同じ名前が複数いるときは来店の多い人を優先
  for (const p of db.all('people')) { const cur = byName.get(p.name); if (!cur || (cntOf.get(p.id) || 0) > (cntOf.get(cur) || 0)) byName.set(p.name, p.id); }
  for (const raw of newNames || []) {
    const n = str(raw); if (!n) continue;
    let id = byName.get(n);
    if (!id) { id = uid(); byName.set(n, id); ops.push({ store: 'people', put: { id, name: n, traits: '', memo: '', createdAt: nowISO(), favorite: false } }); }
    if (!ids.includes(id)) ids.push(id);
  }
  const have = new Set();
  for (const v of db.where('visits', x => x.eventId === eventId)) {
    if (ids.includes(v.personId)) have.add(v.personId); else ops.push({ store: 'visits', del: v.id });   // 3.0 の同じ人の複数の来店(メモつき)は消さずに残す
  }
  for (const id of ids) if (!have.has(id)) ops.push({ store: 'visits', put: { id: uid(), personId: id, eventId, date: ev.date, note: '' } });
  if (ev.review) ops.push({ store: 'events', put: { ...db.get('events', eventId), review: { ...ev.review, people: ids } } });
  if (ops.length) await db.batch(ops);
  return ids;
}

// ---------- 持ち物チェック ----------
export const checklistItems = () => (Array.isArray(settings().checklistItems) ? settings().checklistItems.slice() : defaultChecklist());
const saveItems = items => db.put('settings', { ...settings(), id: 'app', checklistItems: items });
export async function setChecklistItems(items) {
  const clean = [...new Set((items || []).map(str).filter(Boolean))];
  await saveItems(clean); return clean;
}
export async function addChecklistItem(name) {
  const t = str(name); const cur = checklistItems();
  if (!t || cur.includes(t)) return cur;
  cur.push(t); await saveItems(cur); return cur;
}
// 名前を変える(出店ごとのチェック状態も引き継ぐ)
export async function renameChecklistItem(from, to) {
  const t = str(to); const cur = checklistItems(); const i = cur.indexOf(from);
  if (!t || i < 0 || (t !== from && cur.includes(t))) return cur;
  cur[i] = t;
  const ops = [{ store: 'settings', put: { ...settings(), id: 'app', checklistItems: cur } }];
  if (t !== from) for (const e of db.all('events')) if (e.checks && from in e.checks) { const { [from]: v, ...rest } = e.checks; ops.push({ store: 'events', put: { ...e, checks: { ...rest, [t]: v } } }); }
  await db.batch(ops); return cur;
}
export async function removeChecklistItem(name) { const cur = checklistItems().filter(x => x !== name); await saveItems(cur); return cur; }
// 並べ替え。dir = -1(上へ) / +1(下へ)
export async function moveChecklistItem(name, dir) {
  const cur = checklistItems(); const i = cur.indexOf(name), j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= cur.length) return cur;
  [cur[i], cur[j]] = [cur[j], cur[i]]; await saveItems(cur); return cur;
}
export async function setCheck(eventId, item, value) {
  const ev = db.get('events', eventId);
  if (!ev) throw new Error('出店が見つかりません');
  return db.put('events', { ...ev, checks: { ...(ev.checks || {}), [item]: !!value } });
}
// {done, total, items:[{item, checked}]}  共通項目を基準に数える
export function checklistStatus(eventId) {
  const ev = db.get('events', eventId) || {};
  const items = checklistItems().map(item => ({ item, checked: !!(ev.checks || {})[item] }));
  return { done: items.filter(x => x.checked).length, total: items.length, items };
}

// ---------- お客様 ----------
export async function addPerson({ name, traits = '', memo = '', favorite = false } = {}) {
  const n = str(name); if (!n) throw new Error('名前を入れてください');
  return db.put('people', { id: uid(), name: n, traits: str(traits), memo: str(memo), createdAt: nowISO(), favorite: !!favorite });
}
export async function updatePerson(id, patch = {}) {
  const p = db.get('people', id); if (!p) throw new Error('お客様が見つかりません');
  const n = { ...p, ...patch, id };
  for (const k of ['name', 'traits', 'memo']) if (patch[k] !== undefined) n[k] = str(patch[k]);
  if (!n.name) throw new Error('名前を入れてください');
  const ops = [{ store: 'people', put: n }];
  if (n.name !== p.name) for (const w of db.where('words', x => x.personId === id)) ops.push({ store: 'words', put: { ...w, personName: n.name } });
  await db.batch(ops); return db.get('people', id);
}
// 消すと来店の記録も消える。ことばは残し、相手は名前だけ(personId = null)
export async function deletePerson(id) {
  const ops = [{ store: 'people', del: id }];
  for (const e of db.all('events')) if (e.review && Array.isArray(e.review.people) && e.review.people.includes(id))
    ops.push({ store: 'events', put: { ...e, review: { ...e.review, people: e.review.people.filter(x => x !== id) } } });
  for (const v of db.where('visits', x => x.personId === id)) ops.push({ store: 'visits', del: v.id });
  for (const w of db.where('words', x => x.personId === id)) ops.push({ store: 'words', put: { ...w, personId: null } });
  await db.batch(ops);
}
export const peopleList = () => db.all('people').sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
export async function addVisit({ personId, eventId = null, date, note = '' } = {}) {
  if (!db.get('people', personId)) throw new Error('お客様が見つかりません');
  const ev = eventId ? db.get('events', eventId) : null;
  return db.put('visits', { id: uid(), personId, eventId: ev ? eventId : null, date: date || (ev ? ev.date : todayISO()), note: str(note) });
}
export async function updateVisit(id, patch = {}) {
  const v = db.get('visits', id); if (!v) throw new Error('記録が見つかりません');
  const n = { ...v, ...patch, id }; if (patch.note !== undefined) n.note = str(patch.note);
  return db.put('visits', n);
}
export const deleteVisit = id => db.del('visits', id);
const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (a.sortAt || '') < (b.sortAt || '') ? 1 : -1);
// その人の時系列(新しい順)。来店の記録と、その人からのことばを混ぜる
export function personTimeline(personId) {
  const out = [];
  const evInfo = id => { const e = id ? db.get('events', id) : null; return e ? { eventName: e.eventName || '', marketName: (db.get('markets', e.marketId) || {}).name || '' } : { eventName: '', marketName: '' }; };
  for (const v of db.where('visits', x => x.personId === personId)) out.push({ kind: 'visit', id: v.id, date: v.date, eventId: v.eventId || null, note: v.note || '', sortAt: v.id, ...evInfo(v.eventId) });
  for (const w of db.where('words', x => x.personId === personId)) out.push({ kind: 'word', id: w.id, date: w.date, eventId: w.eventId || null, note: w.text, favorite: !!w.favorite, sortAt: w.id, ...evInfo(w.eventId) });
  return out.sort(byDateDesc);
}

// ---------- 宝物のことば ----------
export async function addWord({ text, date, personId = null, personName = '', eventId = null, episode = '', favorite = false } = {}) {
  const t = str(text); if (!t) throw new Error('ことばを入れてください');
  const p = personId ? db.get('people', personId) : null;
  const ev = eventId ? db.get('events', eventId) : null;
  return db.put('words', { id: uid(), text: t, date: date || (ev ? ev.date : todayISO()), personId: p ? personId : null, personName: p ? p.name : str(personName),
    eventId: ev ? eventId : null, episode: str(episode), favorite: !!favorite });
}
export async function updateWord(id, patch = {}) {
  const w = db.get('words', id); if (!w) throw new Error('ことばが見つかりません');
  const n = { ...w, ...patch, id };
  for (const k of ['text', 'episode', 'personName']) if (patch[k] !== undefined) n[k] = str(patch[k]);
  if (!n.text) throw new Error('ことばを入れてください');
  if (patch.personId !== undefined) { const p = n.personId ? db.get('people', n.personId) : null; n.personId = p ? p.id : null; if (p) n.personName = p.name; }
  n.favorite = !!n.favorite;
  return db.put('words', n);
}
export const toggleFavoriteWord = id => { const w = db.get('words', id); return updateWord(id, { favorite: !(w && w.favorite) }); };
export const deleteWord = id => db.del('words', id);
export const wordsList = ({ favoriteOnly = false } = {}) => db.all('words').filter(w => !favoriteOnly || w.favorite).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1)));
let lastWordId = null;
// ランダムに 1 つ。お気に入りは 3 倍出やすい。直前に返したものは(2 件以上あれば)避ける。無ければ null
export function randomWord({ preferFavorite = true, rng = Math.random, avoid } = {}) {
  const all = db.all('words');
  if (!all.length) return null;
  const skip = avoid !== undefined ? avoid : lastWordId;
  let pool = all.length > 1 ? all.filter(w => w.id !== skip) : all;
  if (!pool.length) pool = all;
  const wt = w => (preferFavorite && w.favorite ? 3 : 1);
  const total = pool.reduce((a, w) => a + wt(w), 0);
  let r = rng() * total, pick = pool[pool.length - 1];
  for (const w of pool) { r -= wt(w); if (r < 0) { pick = w; break; } }
  lastWordId = pick.id;
  return pick;
}

// ---------- 知り合いの名前を直す・消す・まとめる(3.1 監査第8回) ----------
export async function renamePerson(id, name) {
  const p = db.get('people', id), n = str(name);
  if (!p || !n) throw new Error('名前が空です');
  const same = db.all('people').find(x => x.id !== id && x.name === n);
  if (same) return mergePeople(id, same.id);
  await updatePerson(id, { name: n });   // ことばの相手の名前も直る
  return id;
}
// from の来店を into に付け替えて from を消す。同じ出店に両方いたら from の来店は残す(into のに足す)
export async function mergePeople(fromId, intoId) {
  if (fromId === intoId || !db.get('people', fromId) || !db.get('people', intoId)) return intoId;
  const ops = [];
  for (const v of db.where('visits', x => x.personId === fromId)) ops.push({ store: 'visits', put: { ...v, personId: intoId } });
  for (const e of db.all('events')) if (e.review && Array.isArray(e.review.people) && e.review.people.includes(fromId))
    ops.push({ store: 'events', put: { ...e, review: { ...e.review, people: [...new Set(e.review.people.map(x => x === fromId ? intoId : x))] } } });
  const into = db.get('people', intoId);
  for (const w of db.where('words', x => x.personId === fromId)) ops.push({ store: 'words', put: { ...w, personId: intoId, personName: into.name } });
  ops.push({ store: 'people', del: fromId });
  await db.batch(ops);
  return intoId;
}

// ---------- 3.2 ----------
const PHOTO_MAX = 120000;   // dataURL の長さの上限(192px JPEG は 30KB 前後。大きすぎる写真は受けない)
// 商品の写真(dataURL の画像。null で外す)。画面で 192px に縮めてから渡す
export async function setProductPhoto(pid, dataURL) {
  const p = db.get('products', pid);
  if (!p) throw new Error('商品が見つかりません');
  if (dataURL === null || dataURL === undefined || dataURL === '') { await db.put('products', { ...p, photo: null }); return db.get('products', pid); }
  if (typeof dataURL !== 'string' || !/^data:image\//.test(dataURL)) throw new Error('写真のデータが正しくありません');
  if (dataURL.length > PHOTO_MAX) throw new Error('写真が大きすぎます(縮めてからもう一度)');
  await db.put('products', { ...p, photo: dataURL });
  return db.get('products', pid);
}
