// 第4回 監査の修理: 締め画面の表示(previewClose)と、保存後(eventSummary)が同じになること / V3 / 欠品の声の取り消し
import { test, eq, ok } from './harness.mjs';
import { db } from '../app/db.js';
import * as M from '../app/model.js';

let n = 0;
async function setup() {
  await db.init({ memory: true });
  await db.put('settings', { id: 'app', seasons: { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] } });
  await db.put('markets', { id: 'm', name: 'テスト', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0 });
  await db.put('products', { id: 'a', name: 'a', price: 300, cost: 100, category: 'x', order: 1 });
  await db.put('products', { id: 'b', name: 'b', price: 200, cost: 80, category: 'x', order: 2 });
  await db.put('products', { id: 's', name: 'set', price: 450, cost: 150, category: 'x', order: 3, setOf: [{ productId: 'a', qty: 1 }, { productId: 'b', qty: 1 }] });
  return M.createEvent({ marketId: 'm', date: '2026-11-15' });
}
const plan = async (ev, o) => { for (const [k, v] of Object.entries(o)) await M.setPlanned(ev.id, k, v); };
// 締め画面の表示 = 保存後
async function same(ev, input, label) {
  const pv = M.previewClose(ev.id, input);
  await M.closeEvent(ev.id, input);
  const sm = M.eventSummary(ev.id);
  eq([pv.sales, pv.items], [sm.sales, sm.items], label);
  for (const r of pv.byProduct) {
    const b = sm.byProduct.find(x => x.productId === r.productId);
    eq([r.sold, r.revenue], [b ? b.sold : 0, b ? b.revenue : 0], label + ' ' + r.productId);
  }
  return { pv, sm };
}

test('close: 通常の商品(持参 − 残り)', async () => {
  const ev = await setup(); await plan(ev, { a: 10, b: 6 });
  const { sm } = await same(ev, { leftovers: { a: 4, b: 1 } }, '通常');
  eq(sm.sales, 6 * 300 + 5 * 200);
});
test('close: セット(持参あり)。売れたセット数を入れる。中身の持参・残りはセット分を含む', async () => {
  const ev = await setup(); await plan(ev, { a: 6, b: 6, s: 4 });
  const { sm } = await same(ev, { leftovers: { a: 3, b: 4 }, setSold: { s: 4 } }, 'セット');
  // セット 4 × 450、a 単品 = 6−3−4 → 0、b 単品 = 0(使い切り)
  eq(sm.sales, 4 * 450);
});
test('close: セットの持参 0(その場で組む)でも売れたセット数を記録できる', async () => {
  const ev = await setup(); await plan(ev, { a: 8, b: 8 });
  const { sm } = await same(ev, { leftovers: { a: 2, b: 3 }, setSold: { s: 2 } }, '持参0セット');
  eq(sm.byProduct.find(x => x.productId === 's').sold, 2);
  eq(sm.byProduct.find(x => x.productId === 'a').sold, 4);   // 8 − 2 − セット 2
  eq(sm.byProduct.find(x => x.productId === 'b').sold, 3);   // 8 − 3 − セット 2
  eq(sm.sales, 2 * 450 + 4 * 300 + 3 * 200);
});
test('close: 締め直し(残りを変える・セット数を変える)でも表示 = 保存', async () => {
  const ev = await setup(); await plan(ev, { a: 8, b: 8 });
  await same(ev, { leftovers: { a: 2, b: 3 }, setSold: { s: 2 } }, '1回目');
  const r = await same(ev, { leftovers: { a: 1, b: 3 }, setSold: { s: 3 } }, '締め直し');
  eq(r.sm.sales, 3 * 450 + (8 - 1 - 3) * 300 + (8 - 3 - 3) * 200);
  const r2 = await same(ev, {}, '未入力で締め直し(前回の残りのまま)');
  eq(r2.sm.sales, r.sm.sales);
});
test('close: 締め直しで持参数を直しても、表示 = 保存。売り切れ印(soldOutAt)は変わらない(V3)', async () => {
  const ev = await setup(); await plan(ev, { a: 14, b: 6 });
  await M.markSoldOut(ev.id, 'b', { at: '2026-11-15T12:00:00.000Z' });
  await M.closeEvent(ev.id, { leftovers: { a: 3, b: 0 } });
  const before = db.get('lines', ev.id + ':b').soldOutAt, aBefore = db.get('lines', ev.id + ':a').soldOutAt;
  eq([before, aBefore], ['2026-11-15T12:00:00.000Z', null]);
  await M.setPlanned(ev.id, 'a', 5);
  await M.setPlanned(ev.id, 'b', 6);
  eq([db.get('lines', ev.id + ':b').soldOutAt, db.get('lines', ev.id + ':a').soldOutAt], [before, aBefore], '持参数修正で印が付かない');
  const aggAt = db.get('sales', 'agg:' + ev.id + ':b').at;
  const { sm } = await same(ev, { leftovers: { a: 3, b: 0 } }, '持参数修正後');
  eq(sm.sales, 2 * 300 + 6 * 200);
  eq(db.get('sales', 'agg:' + ev.id + ':b').at, aggAt);
});
test('close: 当日の持参数修正でも、いまの時刻の印は付かない', async () => {
  const ev = await setup(); await plan(ev, { a: 3 });
  await M.setPlanned(ev.id, 'a', 0); await M.setPlanned(ev.id, 'a', 2);
  eq(db.get('lines', ev.id + ':a').soldOutAt, null);
});
test('close: 1.x から上がった当日途中(1個ずつの売れ)で残りを入れると、足りない分がまとめ販売になる(V1)', async () => {
  const ev = await setup(); await plan(ev, { a: 10, b: 6 });
  await db.put('events', { ...db.get('events', ev.id), status: 'live' });
  for (let i = 0; i < 4; i++) await db.put('sales', { id: 'x' + i, eventId: ev.id, productId: 'a', qty: 1, unitPrice: 300, unitCost: 100, pay: 'cash', at: '2026-11-15T11:0' + i + ':00.000Z' });
  const { sm } = await same(ev, { leftovers: { a: 2, b: 4 } }, '1.x 当日途中');
  eq(sm.byProduct.find(x => x.productId === 'a').sold, 8);   // 10 − 2
  eq(sm.byProduct.find(x => x.productId === 'b').sold, 2);
  // 締め直しで残りを変えると、まとめ販売だけが入れ替わる
  const r = await same(ev, { leftovers: { a: 5, b: 4 } }, '1.x 締め直し');
  eq(r.sm.byProduct.find(x => x.productId === 'a').sold, 5);
  eq(db.where('sales', s => s.productId === 'a' && !s.aggregate).length, 4);
  // 未入力なら、いまある販売のまま
  const r2 = await same(ev, {}, '1.x 未入力');
  eq(r2.sm.byProduct.find(x => x.productId === 'a').sold, 5);
});
test('close: 1.x のセット(持参 0・1個ずつの売れあり)は残りの欄を使わない。表示 = 保存', async () => {
  const ev = await setup(); await plan(ev, { a: 6, b: 6 });
  await db.put('sales', { id: 'y1', eventId: ev.id, productId: 's', qty: 1, unitPrice: 450, unitCost: 150, pay: 'cash', at: '2026-11-15T11:00:00.000Z' });
  const { sm } = await same(ev, { leftovers: { a: 2, b: 3 } }, '1.x セット');
  eq(sm.byProduct.find(x => x.productId === 's').sold, 1);
  eq(sm.byProduct.find(x => x.productId === 'a').sold, 3);   // 6 − 2 − セット 1
});
test('close: 中止(売れ 0)・未入力のみ。表示 = 保存', async () => {
  const ev = await setup(); await plan(ev, { a: 5, b: 5 });
  const pv = M.previewClose(ev.id, {});
  eq([pv.sales, pv.items, pv.cancelled, pv.unfilled.sort()], [0, 0, true, ['a', 'b']]);
  const r = await same(ev, {}, '未入力');
  eq(r.sm.sales, 0); eq(db.get('events', ev.id).cancelled, true);
  eq(db.get('lines', ev.id + ':a').leftover, 5);
  const ev2 = (await setup(), await M.createEvent({ marketId: 'm', date: '2026-11-16' })); await plan(ev2, { a: 5 });
  await M.markSoldOut(ev2.id, 'a');
  const r2 = await same(ev2, { cancelled: true }, '中止');
  eq(r2.sm.sales, 0); eq(db.get('events', ev2.id).cancelled, true);
});
test('close: 売り切れ印があり未入力なら残り 0。売り切れ時刻は締めで直せる', async () => {
  const ev = await setup(); await plan(ev, { a: 5, b: 5 });
  await M.markSoldOut(ev.id, 'a', { at: '2026-11-15T14:30:00.000Z' });
  const r = await same(ev, { leftovers: { b: 2 }, soldOutTimes: { a: '12:10', b: null } }, '時刻');
  eq(r.sm.sales, 5 * 300 + 3 * 200);
  const hhmm = iso => { const d = new Date(iso); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
  eq(hhmm(db.get('lines', ev.id + ':a').soldOutAt), '12:10');
  eq(db.get('lines', ev.id + ':b').soldOutAt, null);
  // 印を外す
  await M.closeEvent(ev.id, { leftovers: { a: 1 }, soldOutTimes: { a: null } });
  eq(db.get('lines', ev.id + ':a').soldOutAt, null);
});
test('close: 欠品の声は取り消せ、締めで回数を直せる', async () => {
  const ev = await setup(); await plan(ev, { a: 5 });
  await M.addAsk(ev.id, 'a'); await M.addAsk(ev.id, 'a');
  await M.undoAsk(ev.id, 'a');
  eq(db.get('lines', ev.id + ':a').asks, 1);
  await M.undoAsk(ev.id, 'a'); await M.undoAsk(ev.id, 'a');
  eq(db.get('lines', ev.id + ':a').asks, 0);
  await M.closeEvent(ev.id, { leftovers: { a: 1 }, asks: { a: 3 } });
  eq(db.get('lines', ev.id + ':a').asks, 3);
});

// ---- 第5回の修理 ----
async function legacyClosed() {
  const ev = await setup(); await plan(ev, { a: 10 });
  for (let i = 0; i < 6; i++) await db.put('sales', { id: 'l' + i, eventId: ev.id, productId: 'a', qty: 1, unitPrice: 300, unitCost: 100, pay: 'cash', at: '2026-11-15T11:00:00.000Z' });
  const l = db.get('lines', ev.id + ':a'); await db.put('lines', { ...l, leftover: 2 });
  await db.put('events', { ...db.get('events', ev.id), status: 'closed', fee: 0 });
  return ev;
}
test('X1: 1.x で締めた出店は、何も変えずに締め直しても eventSummary が同じ', async () => {
  const ev = await legacyClosed();
  const before = JSON.stringify(M.eventSummary(ev.id).byProduct), s0 = M.eventSummary(ev.id).sales;
  eq(s0, 1800);
  eq(M.previewClose(ev.id, { leftovers: { a: 2 } }).sales, 1800);
  await M.closeEvent(ev.id, { leftovers: { a: 2 }, crowd: 3 });
  eq(M.eventSummary(ev.id).sales, 1800); eq(JSON.stringify(M.eventSummary(ev.id).byProduct), before);
  await M.closeEvent(ev.id, {});
  eq(M.eventSummary(ev.id).sales, 1800);
  // 残りを 2 → 1 にしたときだけ +1 個
  const r = await same(ev, { leftovers: { a: 1 } }, '残りを変更');
  eq(r.sm.sales, 2100);
  await M.closeEvent(ev.id, { leftovers: { a: 1 } });
  eq(M.eventSummary(ev.id).sales, 2100);
});
test('W5: 持参数は締めるときにまとめて保存される(planClose の planned)', async () => {
  const ev = await setup(); await plan(ev, { a: 10 });
  await M.closeEvent(ev.id, { leftovers: { a: 2 } });
  const pv = M.previewClose(ev.id, { leftovers: { a: 2 }, planned: { a: 12 } });
  eq(pv.sales, 10 * 300); eq(db.get('lines', ev.id + ':a').planned, 10);
  await M.closeEvent(ev.id, { leftovers: { a: 2 }, planned: { a: 12 } });
  eq(db.get('lines', ev.id + ':a').planned, 12); eq(M.eventSummary(ev.id).sales, 3000);
});
test('W2: 持参ありのセットは、売れた数を入れないと未入力', async () => {
  const ev = await setup(); await plan(ev, { a: 6, b: 6, s: 3 });
  const pv = M.previewClose(ev.id, { leftovers: { a: 3, b: 3 } });
  ok(pv.unfilled.includes('s'));
});
test('W4: セットの使いすぎを over で知らせる', async () => {
  const ev = await setup(); await plan(ev, { a: 6, b: 6 });
  const pv = M.previewClose(ev.id, { leftovers: { a: 3, b: 3 }, setSold: { s: 4 } });
  ok(pv.byProduct.find(r => r.productId === 'a').over);
  ok(!M.previewClose(ev.id, { leftovers: { a: 1, b: 1 }, setSold: { s: 4 } }).byProduct.find(r => r.productId === 'a').over);
});
test('W6: セットの印と残り(売れたセット < 持参)は残りが出る', async () => {
  const ev = await setup(); await plan(ev, { a: 6, b: 6, s: 4 });
  await M.markSoldOut(ev.id, 's');
  const pv = M.previewClose(ev.id, { leftovers: { a: 1, b: 1 }, setSold: { s: 3 } });
  eq(pv.byProduct.find(r => r.productId === 's').leftover, 1);
  await M.closeEvent(ev.id, { leftovers: { a: 1, b: 1 }, setSold: { s: 3 }, soldOutTimes: { s: null } });
  eq(db.get('lines', ev.id + ':s').soldOutAt, null);
});
