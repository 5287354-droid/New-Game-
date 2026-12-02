// 第8回(3.1)の修理: S8-1 利益の土台 / S8-2 分析の利益 / N8-1 次回へのメモ / N8-2 来店の重複 / N8-3 知り合いの直し / N8-5 原価の名残 / 来店回数
import { test, eq, ok } from './harness.mjs';
import { db } from '../app/db.js';
import * as M from '../app/model.js';
import * as A from '../app/analytics.js';
import * as IO from '../app/io.js';

const prod = (id, o = {}) => ({ id, name: id, category: 'パン', price: 300, cost: 100, seasonMonths: [], shelfDays: null, leftoverValue: 'next', status: 'regular', color: '#fff', emoji: '', order: 0, ...o });
async function fresh() {
  await db.init({ memory: true });
  await db.put('settings', { id: 'app', migrations: ['v1', 'v2', 'v3', 'v4', 'v5'] });
  await db.put('markets', { id: 'm1', name: '朝市', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 1000, checklist: [] });
  await db.put('products', prod('a', { order: 1 }));
}

test('S8-1: 売上金額だけで締めても、利益は 売上金額 − 出店料 − 経費、時給もその利益から', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e.id, 'a', 10);
  await M.closeEvent(e.id, { salesAmount: 30000, accounts: 40 });
  const s = M.eventSummary(e.id);
  eq([s.salesAmount, s.profit], [30000, 29000]);
  ok(s.timeWage > 0 && s.perOpenHour > 0);
  eq(Math.round(s.perOpenHour * s.hours), 29000);
  eq(M.historyRows().length > 0 ? M.historyRows()[0].eventProfit : null, 29000);
});

test('S8-1: 残りを入れて締めた出店も、入れた売上金額が使われる。入力が無ければ計算の売上', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.setPlanned(e.id, 'a', 10);
  await M.closeEvent(e.id, { leftovers: { a: 2 }, salesAmount: 3000 });
  eq(M.eventSummary(e.id).profit, 2000);   // 3000 − 1000(計算の 2400 ではない)
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-08' });
  await M.setPlanned(e2.id, 'a', 10);
  await M.closeEvent(e2.id, { leftovers: { a: 2 } });
  eq(M.eventSummary(e2.id).profit, 1400);   // 2400 − 1000
});

test('S8-2: 分析の利益は eventSummary と同じ(出店ごと)。時給も同じ土台。廃棄額の数字は無い', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-12-01', startTime: '10:00', endTime: '15:00' });
  await M.setPlanned(e.id, 'a', 10);
  await M.closeEvent(e.id, { leftovers: { a: 2 }, salesAmount: 3000 });
  const rows = M.historyRows();
  eq(A.aggregate(rows, { dim: 'market', metric: 'profit' })[0].value, M.eventSummary(e.id).profit);
  eq(A.aggregate(rows, { dim: 'market', metric: 'revenue' })[0].value, 2400);
  eq(A.aggregate(rows, { dim: 'market', metric: 'perHour' })[0].value, Math.round(M.eventSummary(e.id).profit / 5));
  ok(!A.METRICS.some(m => m.key === 'wasteYen'));
  ok(A.PROFIT_FREE_DIMS.includes('product'));
});

test('N8-1: 古い次回へのメモは、振り返りを保存し直しても前回の改善点に残る(改善点へ移る)', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-11-01', organizer: '商店会' });
  await db.put('events', { ...db.get('events', e.id), review: { moments: '雨', nextMemo: 'テントを持つ' } });
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-20', organizer: '商店会' });
  eq(M.lastImprove({ marketId: 'm1', organizer: '商店会', excludeEventId: e2.id }).improve, 'テントを持つ');
  const r = M.reviewOf(e.id);
  eq(r.improve, 'テントを持つ'); ok(!r.summary.includes('次回へのメモ'));
  await M.saveReview(e.id, { scene: r.scene, summary: r.summary, improve: r.improve, people: [] });
  eq(M.lastImprove({ marketId: 'm1', organizer: '商店会', excludeEventId: e2.id }).improve, 'テントを持つ');
  // 新しい改善点が先に入っていれば、そちらを優先
  await db.put('events', { ...db.get('events', e.id), review: { improve: '新しい', nextMemo: '古い' } });
  eq(M.reviewOf(e.id).improve, '新しい');
});

test('N8-2: 同じ出店に同じ人の来店が 2 本あっても、振り返りを保存して消えない(数は 1 回)', async () => {
  await fresh();
  const e = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  await db.put('people', { id: 'p1', name: '田中さん', traits: '', memo: '', favorite: false, createdAt: '' });
  await db.put('visits', { id: 'v1', personId: 'p1', eventId: e.id, date: '2026-11-01', note: 'ジャム' });
  await db.put('visits', { id: 'v2', personId: 'p1', eventId: e.id, date: '2026-11-01', note: '午後もう一度' });
  await M.setEventPeople(e.id, ['p1'], []);
  eq(db.where('visits', v => v.eventId === e.id).length, 2);
  eq(M.eventPeople(e.id).length, 1);
  eq(M.knownPeople().find(p => p.id === 'p1').count, 1);   // 出店ごとに 1 回
  await M.setEventPeople(e.id, [], []);
  eq(db.where('visits', v => v.eventId === e.id).length, 0);
});

test('N8-2: CSV に「知り合い」がある', async () => {
  await fresh();
  ok(IO.CSV_KINDS.people && IO.CSV_KINDS.people[0] === '知り合い');
  eq(IO.tablePeople().name, '知り合い');
});

test('N8-3: 知り合いの名前を直す・まとめる・消す。同じ名前を足すと来店の多い人に付く', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-11-01' }), e2 = await M.createEvent({ marketId: 'm1', date: '2026-11-08' });
  await db.put('people', { id: 'p1', name: '田中さん', traits: '', memo: '', favorite: false, createdAt: '' });
  await db.put('people', { id: 'p2', name: '田中さん', traits: '', memo: '', favorite: false, createdAt: '' });
  await db.put('visits', { id: 'v1', personId: 'p2', eventId: e1.id, date: '2026-11-01', note: '' });
  await db.put('visits', { id: 'v2', personId: 'p2', eventId: e2.id, date: '2026-11-08', note: '' });
  const [id] = await M.setEventPeople(e1.id, [], ['田中さん']);
  eq(id, 'p2');   // 回数の多い方
  await M.renamePerson('p1', '佐藤さん'); eq(db.get('people', 'p1').name, '佐藤さん');
  await M.renamePerson('p1', '田中さん');   // 同じ名前 → まとめる
  eq(db.get('people', 'p1'), undefined);
  eq(db.all('people').length, 1);
  await M.deletePerson('p2');
  eq([db.all('people').length, db.all('visits').length], [0, 0]);
});

test('N8-5: CSV と出店の画面に原価・利益(商品ごと)の列が無い', async () => {
  await fresh();
  ok(!IO.tableEvents().columns.some(c => c.label === '原価'));
  ok(!IO.tableProducts().columns.some(c => c.label === '利益'));
  eq(M.eventSummary((await M.createEvent({ marketId: 'm1', date: '2026-12-01' })).id).wasteYen, null);
});
