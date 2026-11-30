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

test('S1: 在庫 0 で持ち出した引き残しは借りにならない(締め直しで作った在庫が消えない)', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-08' });
  await M.setPlanned(e1.id, 'a', 10);
  await M.closeEvent(e1.id, { leftovers: { a: 4 } });
  eq(M.stockOf('a'), 4);
  eq(db.get('events', e1.id).stockOut, { a: 0 });     // 実際に動いた量だけ記録
  await M.markMade(e2.id, 'a', 16);
  eq(M.stockOf('a'), 20);
  await M.closeEvent(e1.id, { salesAmount: 3000 });    // 売上金額だけ直す締め直し
  eq(M.stockOf('a'), 20);
  await M.closeEvent(e1.id, { leftovers: { a: 2 } });  // 残りを 4→2 に直す: 実際に戻した 4 のうち 2 が引かれる
  eq(M.stockOf('a'), 18);
});

test('S1: 手で在庫を直したあとの締め直しで、持ち出しを取り立てない', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e1.id, 'a', 10);
  await M.closeEvent(e1.id, { leftovers: { a: 2 } });
  await M.setStock('a', 5);
  await M.closeEvent(e1.id, { memo: 'x' });
  eq(M.stockOf('a'), 5);
  // 在庫が足りているとき: 持ち出し 10 を引き、数を減らせば実際に引いたぶんだけ戻る
  await M.setStock('b', 20);
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-02' });
  await M.setPlanned(e2.id, 'b', 10); await M.startEvent(e2.id);
  eq(M.stockOf('b'), 10);
  await M.setPlanned(e2.id, 'b', 6); await M.closeEvent(e2.id, { leftovers: { b: 0 } });
  eq(M.stockOf('b'), 14);
});

test('S1: 中止は実際に持ち出した数までしか戻さない', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e1.id, 'a', 10);
  await M.closeEvent(e1.id, { cancelled: true });
  eq(M.stockOf('a'), 0);
  await M.setStock('b', 10);
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-02' });
  await M.setPlanned(e2.id, 'b', 10);
  await M.closeEvent(e2.id, { cancelled: true });
  eq(M.stockOf('b'), 10);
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
  // 12 月の出店(目標 10)の作る数
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-20' });
  await M.setPlanned(e.id, 'a', 10);
  eq(M.productionPlan({ today: '2026-12-01' })[0].items[0].needBy, 3);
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

test('N1: 当日の画面を開いた出店は仕込みの累計に入れず、二重に数えない', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-12' });
  await M.setPlanned(e1.id, 'a', 10); await M.setPlanned(e2.id, 'a', 10);
  await M.markMade(e1.id, 'a', 10);
  await M.startEvent(e1.id);
  const p = M.productionPlan({ today: '2026-12-01' });
  eq(p.length, 1);
  eq([p[0].eventId, p[0].items[0].cumulative, p[0].items[0].needBy], [e2.id, 10, 10]);   // 20 ではなく 10
  // 作っていない live も、当日なのに「作る数 10」とは出ない
  await fresh();
  const f1 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  await M.setPlanned(f1.id, 'a', 10); await M.startEvent(f1.id);
  eq(M.productionPlan({ today: '2026-12-01' }), []);
  // 締め忘れた過去の出店(持ち出し前)は、在庫から先に差し引いて数える
  await fresh();
  await M.setStock('a', 10);
  const g1 = await M.createEvent({ marketId: 'm1', date: '2026-11-20' });
  await M.setPlanned(g1.id, 'a', 10);
  const g2 = await M.createEvent({ marketId: 'm1', date: '2026-12-12' });
  await M.setPlanned(g2.id, 'a', 10);
  eq(M.productionPlan({ today: '2026-12-01' })[0].items[0].needBy, 10);
});

test('N2: 仕込みの needBy(累計 − 在庫)が大きい数字。後ろの出店で先に作っても全体の不足が出る', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-12' });
  await M.setPlanned(e1.id, 'a', 10); await M.setPlanned(e2.id, 'a', 10);
  let p = M.productionPlan({ today: '2026-12-01' });
  eq([p[0].items[0].needBy, p[0].items[0].need, p[1].items[0].needBy, p[1].items[0].need], [10, 10, 20, 10]);
  await M.markMade(e2.id, 'a', 10);   // 後ろの出店で先に 10 作った
  p = M.productionPlan({ today: '2026-12-01' });
  eq([p[0].items[0].needBy, p[1].items[0].needBy, p[1].items[0].madeDone], [0, 10, true]);   // 全体ではまだ 10 足りない
  eq(M.nextProgress({ today: '2026-12-01' }), { eventId: e1.id, done: 1, total: 1 });
  await M.markMade(e2.id, 'a', 20);   // 多めに作った数を入れ直せる
  eq(M.stockOf('a'), 20);
  eq(M.productionPlan({ today: '2026-12-01' })[1].items[0].needBy, 0);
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
