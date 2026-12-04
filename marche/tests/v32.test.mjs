// 3.2: 経費・季節・余ったらをなくす / 商品の写真 / 振り返りの知り合いは文字 / 保存が失敗しない
import { test, eq, ok } from './harness.mjs';
import { db } from '../app/db.js';
import * as M from '../app/model.js';
import * as IO from '../app/io.js';
import * as A from '../app/analytics.js';
import { recommend, targetFill } from '../app/forecast.js';

const PHOTO = 'data:image/jpeg;base64,' + 'A'.repeat(30000);
async function fresh() {
  await db.init({ memory: true });
  await db.put('markets', { id: 'm1', name: '朝市', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 500, checklist: [] });
  await db.put('products', { id: 'a', name: 'パン', category: 'パン', price: 300, seasonMonths: [], status: 'regular', color: '#fff', emoji: '', order: 1 });
}

test('3.2 利益 = 売上金額 − 出店料。古い経費は残るが数えない・CSV に出ない', async () => {
  await fresh();
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  await M.setPlanned(ev.id, 'a', 10);
  await db.put('expenses', { id: 'x', eventId: ev.id, date: '2026-12-05', category: '資材', amount: 200, memo: '' });
  await M.closeEvent(ev.id, { leftovers: { a: 4 }, salesAmount: 2000 });
  const s = M.eventSummary(ev.id);
  eq([s.salesAmount, s.fee, s.expenses, s.profit], [2000, 500, 0, 1500]);
  eq(M.historyRows()[0].eventProfit, 1500);
  eq(db.all('expenses').length, 1);
  ok(!IO.eventsCSV().includes('経費')); ok(!('expenses' in IO.CSV_KINDS));
  ok(!A.DIMENSIONS.some(d => d.key === 'season'));
  eq((d => (d.stores || d.data || d).expenses.length)(JSON.parse(await IO.backupJSON())), 1);
});

test('3.2 おすすめの数: 足りる確率は全商品 0.75、季節・旬で変わらない', () => {
  eq([targetFill({ leftoverValue: 'next' }, {}), targetFill({ leftoverValue: 'waste' }, {}), targetFill({}, { serviceLevelCap: 0.5 })], [0.75, 0.75, 0.5]);
  const base = { market: { id: 'm' }, rows: [], markets: [], settings: {} };
  const a = recommend({ ...base, product: { id: 'p', category: 'x', price: 100, seasonMonths: [7], usualQty: 10 }, event: { date: '2026-01-10' } });
  const b = recommend({ ...base, product: { id: 'p', category: 'x', price: 100, seasonMonths: [], usualQty: 10 }, event: { date: '2026-07-10' } });
  eq([a.qty, b.qty], [10, 10]);
});

test('3.2 商品の写真: 保存・外す・バックアップ復元・CSV に出ない', async () => {
  await fresh();
  const p = await M.setProductPhoto('a', PHOTO);
  eq(p.photo, PHOTO); eq(db.get('products', 'a').photo, PHOTO);
  const text = await IO.backupJSON();
  await db.init({ memory: true });
  await IO.restoreFromText(text);
  eq(db.get('products', 'a').photo, PHOTO);
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  await M.setPlanned(ev.id, 'a', 3); await M.closeEvent(ev.id, { leftovers: { a: 1 } });
  ok(!IO.productsCSV().includes('data:image')); ok(!IO.eventsCSV().includes('data:image'));
  eq((await M.setProductPhoto('a', null)).photo, null);
  for (const bad of ['hello', 'data:text/plain,x', PHOTO + 'A'.repeat(200000)]) {
    let e = null; try { await M.setProductPhoto('a', bad); } catch (x) { e = x; } ok(e && /写真/.test(e.message), bad.slice(0, 10));
  }
  let e = null; try { await M.setProductPhoto('zz', PHOTO); } catch (x) { e = x; } ok(e && /商品/.test(e.message));
});

test('3.2 保存が失敗しない: 緯度経度・連絡先なし、写真あり。失敗は日本語の理由', async () => {
  await db.init({ memory: true });
  await db.put('markets', { id: 'mk', name: '緯度なし市', openTime: '09:00', closeTime: '14:00', feeType: 'fixed', feeFixed: 0, checklist: [] });   // lat/lon/contact なし
  await db.put('markets', { id: 'mk2', name: 'null市', lat: null, lon: null, contact: undefined, openTime: '09:00', closeTime: '14:00' });
  await db.put('products', { id: 'ph', name: '写真つき', price: 100, photo: PHOTO, status: 'regular', order: 0 });
  const e1 = await M.createEvent({ marketId: 'mk', date: '2026-12-20' });
  const e2 = await M.createEvent({ marketId: 'mk2', date: '2026-12-21', eventName: ' x ' });
  eq([e1.startTime, e2.eventName], ['09:00', 'x']);
  await M.setPlanned(e1.id, 'ph', 5);
  await M.saveReview(e1.id, { scene: 'a', summary: 'b', improve: 'c', peopleText: 'さくら' });
  for (const [arg, re] of [[{ date: '2026-12-20' }, /会場/], [{ marketId: 'nope', date: '2026-12-20' }, /会場/], [{ marketId: 'mk', date: '' }, /日付/]]) {
    let e = null; try { await M.createEvent(arg); } catch (x) { e = x; } ok(e && re.test(e.message), JSON.stringify(arg));
  }
});

test('3.2 振り返り: 古い選んだ名前・peopleNote は文字にして返す(元は残る)。peopleReport は文字から数える', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-12' });
  const s = await M.addPerson({ name: 'さくら' }), t = await M.addPerson({ name: 'たろう' });
  await db.put('events', { ...db.get('events', e1.id), review: { scene: '', summary: 'x', improve: '', people: [s.id, t.id, 'ghost'], peopleNote: '隣の店の人' } });
  eq(M.reviewOf(e1.id).peopleText, 'さくら、たろう\n隣の店の人');
  eq(db.get('events', e1.id).review.people, [s.id, t.id, 'ghost']);   // 保存し直すまで元が残る
  await M.saveReview(e1.id, { summary: 'x', peopleText: 'さくら、たろう\n隣の店の人' });
  eq(Object.keys(db.get('events', e1.id).review).includes('people'), false);
  await M.saveReview(e2.id, { peopleText: 'さくら,  花子' });
  await M.setPlanned(e1.id, 'a', 5); await M.setPlanned(e2.id, 'a', 5);
  await M.closeEvent(e1.id, { leftovers: { a: 1 } }); await M.closeEvent(e2.id, { leftovers: { a: 1 } });
  eq(A.peopleReport(M.historyRows()).map(x => [x.name, x.count]), [['さくら', 2], ['花子', 1], ['たろう', 1], ['隣の店の人', 1]]);
  await M.saveReview(e2.id, { peopleText: '' }); eq(db.get('events', e2.id).review, null);
});
