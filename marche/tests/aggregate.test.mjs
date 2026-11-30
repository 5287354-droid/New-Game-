// 2026-11-30 レジ・在庫を外した新仕様: 売り切れ印 / 締めのまとめ販売 / レジ合計 / hasTimes
import { test, eq, ok } from './harness.mjs';
import { db } from '../app/db.js';
import * as M from '../app/model.js';
import * as IO from '../app/io.js';

const mkt = (o = {}) => ({ id: 'm1', name: '朝市', address: '', lat: null, lon: null, indoor: false, openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 500, feePercent: 0, audience: '', contact: '', memo: '', checklist: [], ...o });
const prod = (id, o = {}) => ({ id, name: id, category: 'パン', price: 300, cost: 100, seasonMonths: [], shelfDays: null, leftoverValue: 'waste', status: 'regular', color: '#fff', emoji: '', order: 0, ...o });
async function fresh() {
  await db.init({ memory: true });
  await db.put('markets', mkt());
  await db.put('products', prod('p1', { shelfDays: 0 }));
  await db.put('products', prod('p2', { price: 200, cost: 50, leftoverValue: 'next', shelfDays: 5 }));
  await db.put('products', prod('set', { price: 450, cost: 150, setOf: [{ productId: 'p1', qty: 1 }, { productId: 'p2', qty: 1 }] }));
  return M.createEvent({ marketId: 'm1', date: '2026-11-28' });
}
const T = (h, m) => new Date(2026, 10, 28, h, m).toISOString();

test('新仕様: 新しい出店に現金の項目は無い', async () => {
  const ev = await fresh();
  eq([ev.cashStart, ev.cashCounted, ev.registerTotal], [undefined, undefined, null]);
});
test('markSoldOut / unmarkSoldOut と、持参数を変えても印が消えない', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 10);
  await M.markSoldOut(ev.id, 'p1', { at: T(12, 30) });
  eq(db.get('lines', ev.id + ':p1').soldOutAt, T(12, 30));
  await M.setPlanned(ev.id, 'p1', 12);
  eq(db.get('lines', ev.id + ':p1').soldOutAt, T(12, 30));
  await M.unmarkSoldOut(ev.id, 'p1');
  eq(db.get('lines', ev.id + ':p1').soldOutAt, null);
  eq(await M.unmarkSoldOut(ev.id, 'nothing'), null);
});
test('締め: 売れた数 = 持参 − 残り。1商品1件のまとめ販売。時刻は売り切れ時刻、なければ閉場', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 10); await M.setPlanned(ev.id, 'p2', 8);
  await M.markSoldOut(ev.id, 'p1', { at: T(12, 30) });
  await M.closeEvent(ev.id, { leftovers: { p2: 3 }, customers: 12, registerTotal: 3000 });   // p1 は残り未入力+売り切れ印 → 0
  const ss = M.salesOf(ev.id);
  eq(ss.length, 2);
  const a = ss.find(s => s.productId === 'p1'), b = ss.find(s => s.productId === 'p2');
  eq([a.aggregate, a.qty, a.unitPrice, a.unitCost, a.at], [true, 10, 300, 100, T(12, 30)]);
  eq([b.qty, b.at], [5, T(15, 0)]);
  const s = M.eventSummary(ev.id);
  eq([s.sales, s.items, s.customers, s.perCustomer, s.registerTotal, s.registerDiff, s.soldOutCount], [4000, 15, 12, 333, 3000, -1000, 1]);
  eq([s.cashExpected, s.cashDiff, s.ticketCount], [undefined, undefined, undefined]);
  eq(db.all('stock').map(r => [r.id, r.qty]).sort(), [['p2', 3]]);   // 3.0: 売れ残り(p2 の 3 個)が在庫に戻る
  eq(db.get('events', ev.id).cancelled, false);
});
test('締め直し: 古いまとめ販売を消して作り直す(単価は最初のまま)。0個なら販売を作らない', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 10);
  await M.closeEvent(ev.id, { leftovers: { p1: 4 } });
  eq(M.soldOf(ev.id, 'p1'), 6);
  await db.put('products', { ...db.get('products', 'p1'), price: 999 });
  await M.closeEvent(ev.id, { leftovers: { p1: 7 } });
  eq(M.salesOf(ev.id).length, 1); eq(M.salesOf(ev.id)[0].qty, 3); eq(M.salesOf(ev.id)[0].unitPrice, 300);
  await M.closeEvent(ev.id, { leftovers: { p1: 10 } });
  eq(M.salesOf(ev.id).length, 0); eq(db.get('events', ev.id).cancelled, true);
  await M.closeEvent(ev.id, {});   // leftover 前回のまま
  eq(db.get('lines', ev.id + ':p1').leftover, 10);
});
test('締め: 残りが持参より多くても売れた数は 0 未満にならず、客数・レジ合計は未入力で null', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 5); await M.setPlanned(ev.id, 'p2', 5);
  await M.closeEvent(ev.id, { leftovers: { p1: 9, p2: 1 } });
  eq(M.soldOf(ev.id, 'p1'), 0); eq(M.soldOf(ev.id, 'p2'), 4);
  const s = M.eventSummary(ev.id);
  eq([s.customers, s.perCustomer, s.registerTotal, s.registerDiff], [null, null, null, null]);
});
test('締め: セットの中身は、セットで使った分を引いてまとめ販売にする', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 10); await M.setPlanned(ev.id, 'p2', 10); await M.setPlanned(ev.id, 'set', 3);
  await M.closeEvent(ev.id, { leftovers: { p1: 4, p2: 6, set: 1 } });   // セット 2 個 → p1 は単品 6−2=4、p2 は 4−2=2
  eq([M.soldOf(ev.id, 'set'), M.soldOf(ev.id, 'p1'), M.soldOf(ev.id, 'p2')], [2, 4, 2]);
});
test('履歴: aggregate は salesTimes に入らず hasTimes=false。1個ずつの記録がある古い出店は true', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 10);
  await M.closeEvent(ev.id, { leftovers: { p1: 4 } });
  const ev2 = await M.createEvent({ marketId: 'm1', date: '2026-11-21' });
  await M.setPlanned(ev2.id, 'p1', 10);
  await M.recordSale(ev2.id, 'p1', { qty: 2, at: T(11, 0) });
  await M.closeEvent(ev2.id, {});
  const rows = M.historyRows();
  const r1 = rows.find(r => r.eventId === ev.id), r2 = rows.find(r => r.eventId === ev2.id);
  eq([r1.hasTimes, r1.salesTimes, r1.sold], [false, [], 6]);
  eq([r2.hasTimes, r2.salesTimes.length, r2.sold], [true, 2, 2]);
});
test('出店料(割合)はまとめ販売の売上から計算する', async () => {
  const ev = await fresh();
  await db.put('markets', mkt({ feeType: 'percent', feePercent: 10, feeFixed: 0 }));
  await M.setPlanned(ev.id, 'p1', 10);
  await M.closeEvent(ev.id, { leftovers: { p1: 0 } });
  eq(M.eventSummary(ev.id).fee, 300);
});
test('CSV: レジ合計・差の列があり、支払・会計番号・つり銭の列は無い', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 10);
  await M.closeEvent(ev.id, { leftovers: { p1: 4 }, registerTotal: 1900 });
  const e = IO.eventsCSV(), s = IO.salesCSV();
  ok(e.includes('レジ合計') && e.includes('レジとの差'));
  ok(!/つり銭|現金|支払|会計番号/.test(e + s + IO.productsCSV()));
  ok(s.includes('まとめ(締め)'));
  ok(e.includes(',1800,1900,100,'), e);
});
test('取り込み: 販売数は aggregate として入る(imported のまま、時刻つきにならない)', async () => {
  await db.init({ memory: true });
  const rows = [{ date: '2026-10-03', market: '駅前', product: 'パン', sold: 7, planned: 10, leftover: 3, price: 300 }];
  const map = Object.fromEntries(['date', 'market', 'product', 'sold', 'planned', 'leftover', 'price'].map(k => [k, k]));
  await IO.applyImport(rows, map);
  const s = db.all('sales');
  eq(s.length, 1); eq([s[0].aggregate, s[0].imported, s[0].qty], [true, true, 7]);
  ok(M.historyRows().every(r => r.hasTimes === false));
});
