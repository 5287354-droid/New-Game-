// 第6回(3.0)の修理: S1 在庫の引き残しを借りにしない / S2 移行で旧在庫行を足さない / S3 販売率の一致 / N1 live の二重計上 / N2 仕込みの数 / N3 売上だけで中止にしない / N4 / N6 / N7
import { test, eq, ok } from './harness.mjs';
import { db } from '../app/db.js';
import * as M from '../app/model.js';
import * as A from '../app/analytics.js';

const prod = (id, o = {}) => ({ id, name: id, category: 'パン', price: 300, cost: 100, seasonMonths: [], shelfDays: null, leftoverValue: 'next', status: 'regular', color: '#fff', emoji: '', order: 0, ...o });
async function fresh() {
  await db.init({ memory: true });
  await db.put('markets', { id: 'm1', name: '朝市', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, checklist: [] });
  await db.put('products', prod('a', { order: 1 }));
  await db.put('products', prod('b', { order: 2 }));
}

test('S1(3.1): 持ち込み・締め・締め直しで在庫は動かない(stock/stockLog に書かない)', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e1.id, 'a', 10);
  await M.startEvent(e1.id);
  await M.closeEvent(e1.id, { leftovers: { a: 4 } });
  await M.markMade(e1.id, 'a', 10);
  await M.closeEvent(e1.id, { leftovers: { a: 2 } });
  eq([db.all('stock').length, db.all('stockLog').length, M.stockOf('a')], [0, 0, 0]);
  eq(M.soldOf(e1.id, 'a'), 8);
});

test('S1(3.1): 昔の在庫の行は残り、締めても変わらない', async () => {
  await fresh();
  await db.put('stock', { id: 'a', productId: 'a', qty: 5, updatedAt: '2026-11-01T00:00:00' });
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e1.id, 'a', 10);
  await M.closeEvent(e1.id, { leftovers: { a: 2 } });
  eq(db.get('stock', 'a').qty, 5);
});

test('S1(3.1): 中止の回も在庫は動かない', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e1.id, 'a', 10);
  await M.closeEvent(e1.id, { cancelled: true });
  eq(db.all('stock').length, 0);
});

test('S2: 1.3 の余りの在庫行は足し上げず、在庫 0 から始めて一度だけ案内する', async () => {
  await fresh();
  for (const [i, d] of [['e1', '2026-06-04'], ['e2', '2026-07-04'], ['e3', '2026-08-04']]) await db.put('stock', { id: `ev:${i}:a`, productId: 'a', qty: 3, bestBefore: d, fromEvent: i });
  const st = db.get('settings', 'app'); await db.put('settings', { ...st, migrations: [] });
  await M.migrateV4();
  eq(M.stockOf('a'), 0);
  eq(db.all('stock').length, 0);
  eq(db.get('settings', 'app').stockNotice, true);
  // 3.0 の在庫行(id = 商品)は残り、もう一度走らせても同じ
  await M.setStock('a', 7);
  await M.migrateV4({ force: true });
  eq(M.stockOf('a'), 7);
  // 3.1: 仕込みは在庫を使わず、作る数 = 目標
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-20' });
  await M.setPlanned(e.id, 'a', 10);
  eq(M.productionPlan({ today: '2026-12-01' })[0].items[0].qty, 10);
});

test('S3: セットがあっても、締め画面の販売率 = 保存後の販売率 = 分析(80%)', async () => {
  await fresh();
  await db.put('products', prod('s', { order: 3, setOf: [{ productId: 'a', qty: 2 }] }));
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e.id, 'a', 20);
  const input = { leftovers: { a: 4 }, setSold: { s: 3 } };
  const pv = M.previewClose(e.id, input);
  await M.closeEvent(e.id, input);
  const sm = M.eventSummary(e.id);
  eq([pv.carried, pv.soldCount, pv.sellRate], [20, 16, 0.8]);
  eq([sm.carried, sm.soldCount, sm.sellRate], [20, 16, 0.8]);
  const row = M.historyRows().find(r => r.productId === 'a');
  eq(row.sellRate, 0.8);
  eq(A.productReport(M.historyRows()).find(r => r.productId === 'a').sellRate, 0.8);
});

test('N1(3.1): 仕込みは予定の出店だけ。当日(live)や過去の出店は出ない', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-12' });
  await M.setPlanned(e1.id, 'a', 10); await M.setPlanned(e2.id, 'a', 10);
  await M.startEvent(e1.id);
  const p = M.productionPlan({ today: '2026-12-01' });
  eq(p.length, 1);
  eq([p[0].eventId, p[0].items[0].qty], [e2.id, 10]);   // 累計にならない
  const g1 = await M.createEvent({ marketId: 'm1', date: '2026-11-20' });
  await M.setPlanned(g1.id, 'a', 10);
  eq(M.productionPlan({ today: '2026-12-01' }).length, 1);
});

test('N2(3.1): 仕込みは出店ごと。作る数 = 持ち込み数。作った数を直せる', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-12' });
  await M.setPlanned(e1.id, 'a', 10); await M.setPlanned(e2.id, 'a', 12); await M.setPlanned(e2.id, 'b', 3);
  let p = M.productionPlan({ today: '2026-12-01' });
  eq([p[0].items[0].qty, p[1].items[0].qty, p[1].items[1].qty, p[1].total, p[1].doneCount], [10, 12, 3, 2, 0]);
  await M.markMade(e2.id, 'a', 12);
  p = M.productionPlan({ today: '2026-12-01' });
  eq([p[0].doneCount, p[1].doneCount, p[1].items[0].madeDone], [0, 1, true]);
  eq(M.nextProgress({ today: '2026-12-01' }), { eventId: e1.id, done: 0, total: 1 });
  await M.markMade(e2.id, 'a', 15);   // 作った数を直す
  eq(M.productionPlan({ today: '2026-12-01' })[1].items[0].qty, 15);
  eq(M.productionPlan({ today: '2026-12-01' })[1].items[0].target, 12);
  await M.markMade(e2.id, 'b');       // 数を省くと目標
  eq(db.get('lines', e2.id + ':b').madeQty, 3);
  await M.unmarkMade(e2.id, 'a');
  eq(M.productionPlan({ today: '2026-12-01' })[1].items[0].qty, 12);
  eq([db.all('stock').length, db.all('stockLog').length], [0, 0]);
});

test('N3: 売上金額だけ入れて締めても中止にしない', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e.id, 'a', 10);
  eq(M.previewClose(e.id, { salesAmount: 30000 }).cancelled, false);
  eq(M.previewClose(e.id, {}).cancelled, true);
  await M.closeEvent(e.id, { salesAmount: 30000, accounts: 40 });
  eq(db.get('events', e.id).cancelled, false);
  eq(M.historyRows().length > 0, true);   // 行は残る(学習からは unknownSold で外れる)
  eq(M.isCancelled(db.get('events', e.id)), false);
  const f = await M.createEvent({ marketId: 'm1', date: '2026-12-02' });
  await M.setPlanned(f.id, 'a', 10);
  await M.closeEvent(f.id, {});
  eq(db.get('events', f.id).cancelled, true);
});

test('N6: 取り込みで「残り」の列が無い記録は、完売・販売率 100% にしない', async () => {
  const rows = [{ eventId: 'e', productId: 'a', planned: 5, sold: 5, leftover: null, soldOutAt: null }, { eventId: 'f', productId: 'a', planned: 10, sold: 5, leftover: 5, soldOutAt: null }];
  const r = A.productReport(rows)[0];
  eq([r.soldOutCount, r.sellRate], [0, 0.5]);
});

test('N7: 手で直した在庫の動きが stockLog に残り、理由に「廃棄」が選べる', async () => {
  await fresh();
  await M.setStock('a', 10, '手直し'); await M.setStock('a', 7, '廃棄');
  const l = M.stockLogOf('a');
  eq([l[0].reason, l[0].delta, l[1].reason, l[1].delta], ['廃棄', -3, '手直し', 10]);
});
