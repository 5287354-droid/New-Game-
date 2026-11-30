// 第7回(3.0)の修理: S7-1 売上金額だけの締め / N7-1 一部だけ引いた出店の持参減 / N7-2 数日前に開いた当日 / N7-3 live の移行 / N7-4 前の分の注記 / N7-5 done 判定
import { test, eq, ok } from './harness.mjs';
import { db } from '../app/db.js';
import * as M from '../app/model.js';
import * as A from '../app/analytics.js';
import * as F from '../app/forecast.js';

const prod = (id, o = {}) => ({ id, name: id, category: 'パン', price: 300, cost: 100, seasonMonths: [], shelfDays: null, leftoverValue: 'next', status: 'regular', color: '#fff', emoji: '', order: 0, ...o });
async function fresh() {
  await db.init({ memory: true });
  await db.put('markets', { id: 'm1', name: '朝市', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, checklist: [] });
  await db.put('products', prod('a', { order: 1 }));
  await db.put('products', prod('b', { order: 2 }));
}

test('S7-1: 売上金額だけで締めると、在庫は戻らず、販売率 0% にも学習にも入らない(既定は「わからない」)', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e.id, 'a', 10);
  const pv = M.previewClose(e.id, { salesAmount: 30000, accounts: 40 });
  eq(pv.needsLeftover, true); eq(pv.sellRate, null); eq(pv.unknown, ['a']);
  await M.closeEvent(e.id, { salesAmount: 30000, accounts: 40 });
  eq(M.stockOf('a'), 0);
  eq(db.get('lines', e.id + ':a').leftover, null);
  eq(M.eventSummary(e.id).sellRate, null);
  const rows = M.historyRows();
  eq(rows.length, 1); eq(rows[0].unknownSold, true); eq(rows[0].sellRate, null);
  eq(A.productReport(rows), []);
  eq(db.get('events', e.id).cancelled, false);
  eq(F.accuracy(rows) instanceof Object, true);
});
test('S7-1: 在庫 10 で当日を開いてから売上金額だけで締めても、在庫は 10 に戻らない', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e.id, 'a', 10); await M.setStock('a', 10);
  await M.startEvent(e.id);
  eq(M.stockOf('a'), 0);
  await M.closeEvent(e.id, { salesAmount: 30000 });
  eq(M.stockOf('a'), 0);
});
test('S7-1: 「全部売れた」= 残り 0 で販売率 100%、「売れ残りを入れる」= 通常どおり', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e.id, 'a', 10);
  const pv = M.previewClose(e.id, { salesAmount: 30000, leftoverMode: 'allSold' });
  eq([pv.sellRate, pv.needsLeftover, pv.soldCount], [1, false, 10]);
  await M.closeEvent(e.id, { salesAmount: 30000, leftoverMode: 'allSold' });
  eq(M.stockOf('a'), 0); eq(db.get('lines', e.id + ':a').leftover, 0);
  eq(M.eventSummary(e.id).sellRate, 1);
  const f = await M.createEvent({ marketId: 'm1', date: '2026-12-02' });
  await M.setPlanned(f.id, 'a', 10);
  eq(M.previewClose(f.id, { salesAmount: 30000, leftovers: { a: 4 } }).needsLeftover, false);
  await M.closeEvent(f.id, { salesAmount: 30000, leftovers: { a: 4 } });
  eq(M.stockOf('a'), 4);
});
test('S7-1: 推奨は「わからない」回で下がらない', async () => {
  await fresh();
  const mk = [{ id: 'm1', name: '朝市', openTime: '10:00', closeTime: '15:00' }];
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  await M.setPlanned(e1.id, 'a', 10);
  await M.closeEvent(e1.id, { leftovers: { a: 0 }, soldOutTimes: { a: '13:00' } });
  const before = F.recommend({ product: db.get('products', 'a'), market: mk[0], rows: M.historyRows(), markets: mk, event: { date: '2026-12-01', marketId: 'm1' } });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-11-08' });
  await M.setPlanned(e2.id, 'a', 10);
  await M.closeEvent(e2.id, { salesAmount: 30000 });
  const after = F.recommend({ product: db.get('products', 'a'), market: mk[0], rows: M.historyRows(), markets: mk, event: { date: '2026-12-01', marketId: 'm1' } });
  eq(after.qty, before.qty);
});

test('N7-1: 一部だけ引いた出店で持参を減らしても、引いていない分は在庫に戻らない', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setStock('a', 5); await M.setPlanned(e.id, 'a', 10);
  await M.startEvent(e.id);
  eq(M.stockOf('a'), 0);
  await M.closeEvent(e.id, { planned: { a: 8 }, leftovers: { a: 0 } });
  eq(M.stockOf('a'), 0);
  eq(db.get('events', e.id).stockOut, { a: 5 });
});
test('N7-1: 十分引けたあとに持参を減らすと、減らしたぶんだけ戻る', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setStock('a', 20); await M.setPlanned(e.id, 'a', 10);
  await M.startEvent(e.id);
  await M.closeEvent(e.id, { planned: { a: 8 }, leftovers: { a: 0 } });
  eq(M.stockOf('a'), 12);
});

test('N7-2: 数日前に開いた当日の、引けなかった分が、あとの出店の仕込みに出る', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-12' });
  await M.setPlanned(e1.id, 'a', 10); await M.startEvent(e1.id);
  await M.setPlanned(e2.id, 'a', 10);
  const p = M.productionPlan({ today: '2026-12-01' });
  eq(p.length, 1);
  eq(p[0].items[0].needBy, 20);
  await M.markMade(e2.id, 'a', 10);   // 10 作ると、残りは 10(引けなかった 10 + 後ろの 10 − 在庫 10)
  eq(M.productionPlan({ today: '2026-12-01' })[0].items[0].needBy, 10);
});

test('N7-3: 2.x で当日途中(live)のまま上げた出店は、持ち込みを反映済みとして埋める', async () => {
  await db.init({ memory: true });
  await db.put('markets', { id: 'm1', name: '朝市', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, checklist: [] });
  await db.put('products', prod('a', { order: 1 }));
  await db.put('events', { id: 'L', marketId: 'm1', date: '2026-12-01', status: 'live', startTime: '10:00', endTime: '15:00' });
  await db.put('lines', { id: 'L:a', eventId: 'L', productId: 'a', planned: 10, leftover: null, waste: 0 });
  await M.migrateV4({ force: true });
  eq(db.get('events', 'L').stockOut, { a: 10 });
  await M.setStock('a', 20);
  await M.closeEvent('L', { leftovers: { a: 3 } });
  eq(M.stockOf('a'), 23);
});

test('N7-4/5: 前の出店が未完了なら、後ろのカードは前の分を含むことが分かり、後ろで先に作っても完了にならない', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-03' });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-10' });
  await M.setPlanned(e1.id, 'a', 10); await M.setPlanned(e2.id, 'a', 10);
  let p = M.productionPlan({ today: '2026-12-01' });
  const i2 = p[1].items[0];
  eq([p[0].items[0].needBy, i2.needBy, i2.need, i2.needBy - i2.need], [10, 20, 10, 10]);   // 後ろは「前の分 10 を含む」
  await M.markMade(e2.id, 'a', 10);   // 後ろのカードで 10 だけ作った
  p = M.productionPlan({ today: '2026-12-01' });
  eq(p[1].items[0].madeDone, true);
  ok(p[1].items[0].needBy > 0, '足りない');
  eq(p[1].doneCount, 0);
  eq(p[0].doneCount, 1);   // 前の出店は在庫で足りている
});
