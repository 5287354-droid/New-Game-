// 第3回 監査の修理: T4(推奨の膨らみ)/ T5(中止の回)/ T6(取り込みの出店料)
import { test, eq, ok } from './harness.mjs';
import { db } from '../app/db.js';
import * as M from '../app/model.js';
import * as IO from '../app/io.js';
import * as f from '../app/forecast.js';

const product = { id: 'p', price: 300, cost: 100, category: 'x' };
const mk = (d, planned, sold, soldOutAt = null) => ({ eventId: 'e' + d, date: d, marketId: 'm', productId: 'p', planned, sold, soldIncludingSets: sold, leftover: planned - sold, soldOutAt, asks: 0, hours: 5, startTime: '10:00', endTime: '15:00', salesTimes: [], category: 'x', price: 300 });
const rec = (rows, d) => f.recommend({ product, market: { id: 'm', openTime: '10:00', closeTime: '15:00' }, event: { date: d, marketId: 'm' }, rows, markets: [], weather: null, settings: {} });
const base = [mk('2026-09-06', 20, 18), mk('2026-09-20', 20, 17), mk('2026-10-04', 20, 19)];

test('T4: 完売のあとに 30 持参で 10 個売れ(20 余り)→ 推奨は 20 前後以下', () => {
  const r = rec([...base, mk('2026-11-01', 20, 20, '2026-11-01T10:40:00'), mk('2026-11-15', 30, 10)], '2026-11-29');
  ok(r.qty <= 22, '推奨 ' + r.qty);
});
test('T4: 通し体験(12 個完売 → 18 個完売 → 27 持参で 6 個売れ)→ 推奨が下がる', () => {
  const rows = [mk('2026-12-06', 12, 12, '2026-12-06T13:01:00'), mk('2026-12-13', 18, 18, '2026-12-13T11:30:00'), mk('2026-12-20', 27, 6)];
  const r = rec(rows, '2026-12-27');
  ok(r.qty < 24, '推奨 ' + r.qty);
  ok(r.qty <= 27 + 3);
});
test('T4: 18・17・19・0 のあと 6 個が 10:30 完売 → ふだん並み 15〜20', () => {
  const r = rec([...base, mk('2026-10-18', 20, 0), mk('2026-11-01', 6, 6, '2026-11-01T10:30:00')], '2026-11-15');
  ok(r.qty >= 15 && r.qty <= 20, '推奨 ' + r.qty);
});
test('T4: 実需の上限は sold×1.6(過去に完売でない回があればその最大売れ数)', () => {
  const row = { sold: 6, planned: 6, leftover: 0, soldOutAt: '2026-11-01T10:30:00', hours: 5, salesTimes: [] };
  ok(f.trueDemand(row, { open: 600, close: 900 }).demand <= 6 * 1.6 + 0.1);
  ok(f.trueDemand(row, { open: 600, close: 900, pastMax: 19 }).demand <= 19 + 1e-9);
  ok(f.trueDemand(row, { open: 600, close: 900, pastMax: 19 }).demand > 10);
});
test('T4: 頭打ちは前回が完売でなくても効く(前回持参×1.5 か会場の最大売れ数の大きい方)', () => {
  const rows = [mk('2026-09-06', 40, 40, '2026-09-06T10:20:00'), mk('2026-09-20', 5, 4)];
  const r = rec(rows, '2026-10-04');
  ok(r.qty <= 40, '会場の最大売れ数 40 まで ' + r.qty);
  const rows2 = [mk('2026-09-06', 10, 10, '2026-09-06T10:05:00'), mk('2026-09-20', 10, 10, '2026-09-20T10:05:00'), mk('2026-10-04', 4, 3)];
  const r2 = rec(rows2, '2026-10-18');
  ok(r2.qty <= Math.max(6, 7, 10), '上限 ' + r2.qty);
});
test('T4: 前回余りが多いのに推奨が前回持参以上なら注意(warn)', () => {
  const rows = [mk('2026-09-06', 20, 20), mk('2026-09-20', 20, 20), mk('2026-10-04', 10, 5)];
  const r = rec(rows, '2026-10-18');
  ok(r.qty >= 10, '推奨 ' + r.qty);
  ok(r.factors.some(x => x.warn), 'warn');
  ok(r.reason.includes('前回は余りが多かったので注意'));
  const r2 = rec([mk('2026-09-06', 20, 18), mk('2026-09-20', 20, 18), mk('2026-10-04', 20, 18)], '2026-10-18');
  ok(!r2.factors.some(x => x.warn));
});

// ---------- T5 ----------
const mkt = (o = {}) => ({ id: 'm1', name: '朝市', lat: null, lon: null, openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 1000, feePercent: 0, ...o });
const prod = (id, o = {}) => ({ id, name: id, category: 'パン', price: 300, cost: 100, shelfDays: null, leftoverValue: 'waste', status: 'regular', ...o });
test('T5: 売上合計 0 の回は cancelled になり historyRows に出ない・明示でも指定できる', async () => {
  await db.init({ memory: true });
  await db.put('markets', mkt()); await db.put('products', prod('p1'));
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  await M.setPlanned(e1.id, 'p1', 5);
  const c1 = await M.closeEvent(e1.id, {});
  eq(c1.cancelled, true); eq(M.historyRows().length, 0);
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-11-08' });
  await M.setPlanned(e2.id, 'p1', 5); await M.recordSale(e2.id, 'p1', { qty: 2 });
  eq((await M.closeEvent(e2.id, {})).cancelled, false); eq(M.historyRows().length, 1);
  await M.closeEvent(e2.id, { cancelled: true }); eq(M.historyRows().length, 0);
  await M.closeEvent(e2.id, { cancelled: false }); eq(M.historyRows().length, 1);
  // 中止が 2 回続いても推奨 0 にならない(中止は学習から外れる)
  const rows0 = M.historyRows();
  eq(rows0.every(r => r.eventId === e2.id), true);
});
test('T5: cancelled の無い古い記録も、売れ 0 なら中止として外れる', async () => {
  await db.init({ memory: true });
  await db.put('markets', mkt()); await db.put('products', prod('p1'));
  await db.put('events', { id: 'e1', marketId: 'm1', date: '2026-10-01', startTime: '10:00', endTime: '15:00', status: 'closed', minutes: {}, cashStart: 0 });
  await db.put('lines', { id: 'e1:p1', eventId: 'e1', productId: 'p1', planned: 5, leftover: 5 });
  eq(M.historyRows().length, 0);
});

// ---------- T6 ----------
test('T6: 取り込みの出店に fee を書く(列があればその値、なければ 0)', async () => {
  await db.init({ memory: true });
  const rows = [{ 日付: '2026-10-01', マルシェ名: 'A市', 商品名: 'クッキー', 単価: 300, 販売数: 5, 出店料: 800 }, { 日付: '2026-10-08', マルシェ名: 'A市', 商品名: 'クッキー', 単価: 300, 販売数: 3, 出店料: null }];
  const map = { date: '日付', market: 'マルシェ名', product: '商品名', price: '単価', sold: '販売数', fee: '出店料' };
  await IO.applyImport(rows, map);
  const evs = db.all('events').sort((a, b) => (a.date < b.date ? -1 : 1));
  eq(evs[0].fee, 800); eq(evs[1].fee, 0);
  await IO.applyImport(rows.map(r => ({ ...r, 出店料: undefined })), { ...map, fee: null });
  eq(db.all('events').find(e => e.date === '2026-10-01').fee, 800);
});
test('T6: migrateV3 は fee の無い取り込み出店に今のマルシェの出店料を 1 回だけ書く', async () => {
  await db.init({ memory: true });
  await db.put('settings', { id: 'app', migrations: ['v2'] });
  await db.put('markets', mkt({ feeFixed: 1500 }));
  await db.put('events', { id: 'e1', marketId: 'm1', date: '2026-10-01', startTime: '10:00', endTime: '15:00', status: 'closed', imported: true, minutes: {} });
  await db.put('events', { id: 'e2', marketId: 'm1', date: '2026-10-02', startTime: '10:00', endTime: '15:00', status: 'closed', imported: true, fee: 0, minutes: {} });
  await db.put('events', { id: 'e3', marketId: 'm1', date: '2026-10-03', startTime: '10:00', endTime: '15:00', status: 'closed', minutes: {} });
  const r = await M.migrateV3();
  eq(r.changed, 1); eq(db.get('events', 'e1').fee, 1500); eq(db.get('events', 'e2').fee, 0); eq(db.get('events', 'e3').fee, undefined);
  ok(db.get('settings', 'app').migrations.includes('v3') && db.get('settings', 'app').migrations.includes('v2'));
  await db.put('markets', mkt({ feeFixed: 3000 }));
  eq((await M.migrateV3()).skipped, true); eq(db.get('events', 'e1').fee, 1500);
});
