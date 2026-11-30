// 監査(AUDIT.md)の修理: A1 時刻 / A2 保存の失敗 / A5 復元 / A6〜A8 / B5〜B13 / C
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test, eq, ok, near } from './harness.mjs';
import * as U from '../app/util.js';
import { db, createDB, createMemoryBackend } from '../app/db.js';
import * as M from '../app/model.js';
import * as IO from '../app/io.js';
import * as W from '../app/weather.js';
import { trueDemand, recommend } from '../app/forecast.js';
import { aggregate } from '../app/analytics.js';
import { genEvents, makeRow, PRODUCTS, MARKETS, rng } from './synth.mjs';

const here = dirname(fileURLToPath(import.meta.url));
globalThis.XLSX = globalThis.XLSX || createRequire(import.meta.url)(join(here, '../vendor/xlsx.full.min.js'));

const mkt = (o = {}) => ({ id: 'm1', name: '朝市', address: '', lat: 35, lon: 139, indoor: false, openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, feePercent: 0, audience: '', contact: '', memo: '', checklist: [], ...o });
const prod = (id, o = {}) => ({ id, name: id, category: 'パン', price: 300, cost: 100, seasonMonths: [], shelfDays: null, leftoverValue: 'waste', status: 'regular', color: '#fff', emoji: '', order: 0, ...o });
async function fresh({ market = {} } = {}) {
  await db.init({ memory: true });
  await db.put('markets', mkt(market));
  await db.put('products', prod('p1', { shelfDays: 0 }));
  await db.put('products', prod('p2', { category: '焼き菓子', price: 200, cost: 50, leftoverValue: 'next', shelfDays: 5 }));
  await db.put('products', prod('set', { price: 450, cost: 150, setOf: [{ productId: 'p1', qty: 1 }, { productId: 'p2', qty: 1 }] }));
  return M.createEvent({ marketId: 'm1', date: '2026-11-28' });
}

// ---------- A1 時刻 ----------
test('A1: テストは日本時間で動く', () => {
  eq(process.env.TZ, 'Asia/Tokyo');
  eq(new Date('2026-05-03T05:00:00Z').getHours(), 14);
});
test('A1: util の時刻は Z 付き ISO を日本時間で読む', () => {
  eq(U.hourOf('2026-05-03T04:40:00.000Z'), 13); eq(U.hhmmOf('2026-05-03T04:40:00.000Z'), '13:40');
  eq(U.hourOf('2026-05-03T13:40:00'), 13); // Z なし(従来の保存)もローカル
  eq(U.hhmmOf(new Date(2026, 4, 3, 9, 5).toISOString()), '09:05');
});
test('A1: 14:00 完売(Z 付き)は実需が 2.5 倍にならず、理由も 14:00', () => {
  const row = { sold: 20, planned: 20, leftover: 0, asks: 0, hours: 5, soldOutAt: '2026-05-03T05:00:00.000Z', salesTimes: ['2026-05-03T01:00:00.000Z', '2026-05-03T03:00:00.000Z'] };
  const t = trueDemand(row, { open: 600, close: 900 });
  ok(t.demand > 20 && t.demand < 30, '実需 ' + t.demand); ok(t.note.includes('14:00完売'), t.note);
  const rows = [{ ...row, eventId: 'e1', date: '2026-05-03', marketId: 'm1', productId: 'p1', category: 'パン', month: 5, weekday: 0, dayType: 'sunday_holiday', season: 'spring', price: 300, cost: 100 }];
  const rec = recommend({ product: prod('p1'), market: mkt(), event: { date: '2026-05-17', marketId: 'm1' }, rows, markets: [mkt()], settings: {} });
  ok(rec.reason.includes('14:00'), rec.reason); ok(rec.qty < 40, 'qty ' + rec.qty);
});
test('A1: 分析の時間帯は Z 付きでも日本時間', () => {
  const t = i => new Date(2026, 4, 3, 13 + i, 10).toISOString();
  const rows = [{ eventId: 'e', salesTimes: [t(0), t(0), t(1)], revenue: 1, sold: 3, planned: 3, price: 1, cost: 0, profit: 1 }];
  const a = aggregate(rows, { dim: 'hour', metric: 'items' });
  eq(a.map(x => x.key), [13, 14]);
});
test('A1: 合成データ(synth)は Z 付き', () => {
  const ev = genEvents({ seed: 1, years: [2025] })[0];
  const row = makeRow(ev, PRODUCTS[0], 30, rng(1));
  ok(row.salesTimes.length && row.salesTimes.every(x => x.endsWith('Z')));
});

// ---------- A2 保存 ----------
function flaky() {
  const be = createMemoryBackend(); be.failing = false;
  const w = be.write; be.write = async ops => { if (be.failing) throw new Error('disk full'); return w(ops); };
  return be;
}
test('A2: put が失敗したら reject・キャッシュは変えず status と onError に出る', async () => {
  const d = createDB(); const be = flaky(); await d.init({ backend: be });
  await d.put('products', { id: 'a', name: '1' });
  let errs = []; d.onError(m => errs.push(m)); let changes = 0; d.onChange(() => changes++);
  be.failing = true;
  let err = null; try { await d.put('products', { id: 'a', name: '2' }); } catch (e) { err = e; }
  ok(err); eq(d.get('products', 'a').name, '1'); eq(d.status.ok, false); ok(d.status.error.includes('disk full')); eq(errs.length, 1); eq(changes, 0);
  err = null; try { await d.del('products', 'a'); } catch (e) { err = e; }
  ok(err); ok(d.get('products', 'a'));
  be.failing = false; await d.put('products', { id: 'a', name: '3' });
  eq(d.get('products', 'a').name, '3'); eq(d.status.ok, true);
});
test('A2: idb が開けないとき memory に黙って落ちず status.ok=false', async () => {
  const d = createDB();
  await d.init({ indexedDB: { open() { const r = {}; setTimeout(() => r.onerror && r.onerror(), 0); r.error = new Error('denied'); return r; } } });
  eq(d.status.ok, false); eq(d.status.mode, 'memory'); ok(d.status.error);
  let err = null; try { await d.put('products', { id: 'x' }); } catch (e) { err = e; } ok(err, '保存できない状態では put が失敗する');
  const d2 = createDB(); await d2.init({ memory: true }); eq(d2.status, { mode: 'memory', ok: true, error: null, blocked: false });
});
test('A2: モデルは保存に失敗してもキャッシュの記録を書き換えない', async () => {
  const d = db; const be = flaky(); await d.init({ backend: be });
  await d.put('markets', mkt()); await d.put('products', prod('p1'));
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-11-28' });
  await M.setPlanned(ev.id, 'p1', 5);
  be.failing = true;
  let err = null; try { await M.setPlanned(ev.id, 'p1', 9); } catch (e) { err = e; } ok(err);
  eq(db.get('lines', ev.id + ':p1').planned, 5);
  err = null; try { await M.recordSale(ev.id, 'p1'); } catch (e) { err = e; } ok(err); eq(M.soldOf(ev.id, 'p1'), 0);
  be.failing = false; await db.init({ memory: true });
});

// ---------- A5 復元 ----------
test('A5: replace は 1 トランザクション。失敗しても元のまま', async () => {
  const d = createDB(); const be = flaky(); await d.init({ backend: be });
  await d.put('products', { id: 'a', name: '元' });
  const writes = []; const w = be.write; be.write = async ops => { writes.push(ops.length); return w(ops); };
  await d.importAll({ version: 1, data: { products: [{ id: 'b' }, { id: 'c' }], markets: [{ id: 'm' }] } }, { mode: 'replace' });
  eq(d.all('products').map(x => x.id).sort(), ['b', 'c']); eq(d.get('markets', 'm').id, 'm');
  eq(writes.length, 2, '退避 1 回 + 入れ替え 1 回'); // snapshot, replace
  be.failing = true;
  let err = null; try { await d.importAll({ version: 1, data: { products: [{ id: 'z' }] } }, { mode: 'replace' }); } catch (e) { err = e; } ok(err);
  eq(d.all('products').map(x => x.id).sort(), ['b', 'c']);
  eq([...be.data.products.keys()].sort(), ['b', 'c'], '保存先も元のまま');
});
test('A5: スナップショットは最新 5 件・戻せる・書き出しに含めない', async () => {
  const d = createDB(); await d.init({ memory: true });
  for (let i = 1; i <= 7; i++) { await d.put('products', { id: 'p' + i, name: 'n' + i }); await d.snapshot('s' + i); await new Promise(r => setTimeout(r, 2)); }
  const list = await d.listSnapshots();
  eq(list.length, 5); eq(list[0].label, 's7'); eq(list[4].label, 's3'); eq(list[0].counts.products, 7); ok(!('dump' in list[0]));
  const old = list[2]; // s5: products 5 件
  await d.restoreSnapshot(old.id);
  eq(d.all('products').length, 5);
  const after = await d.listSnapshots(); ok(after.some(s => s.label === '戻す前'), '戻す前の状態も退避');
  eq(Object.keys((await d.exportAll()).data).includes('snapshots'), false);
  let err = null; try { await d.restoreSnapshot('nope'); } catch (e) { err = e; } ok(err);
});
test('A5: io.inspectBackup と復元前の自動退避', async () => {
  await fresh();
  const text = await IO.backupJSON();
  const ins = await IO.inspectBackup(text);
  eq(ins.counts.products, 3); ok(ins.exportedAt); eq(ins.newerThanCurrent, false);
  // いまのデータに新しい出店を足すと、バックアップは古い
  const ev2 = await M.createEvent({ marketId: 'm1', date: '2027-01-10' });
  const ins2 = await IO.inspectBackup(text);
  eq(ins2.newerThanCurrent, false); eq(ins2.olderThanCurrent, true); eq(ins2.current.counts.events, 2);
  // 逆: 空のいまに対しバックアップは新しい
  await db.init({ memory: true });
  eq((await IO.inspectBackup(text)).newerThanCurrent, true);
  await IO.restoreFromText(text);
  let err = null; try { await IO.inspectBackup('{"x":1}'); } catch (e) { err = e; } ok(err);
  void ev2;
});
test('A5: 旧データ(snapshots なし)でも開ける — DB_VERSION 2 の移行は idb 側で store を足すだけ', async () => {
  const d = createDB(); await d.init({ memory: true });
  eq(await d.listSnapshots(), []);
});

// ---------- A7 現金 / A8 出店料 ----------
test('A7: 現金照合 = つり銭 + 現金売上 − 現金で払った経費', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 10);
  await M.startEvent(ev.id, { cashStart: 5000 });
  eq(db.get('events', ev.id).cashStart, 5000); eq(db.get('settings', 'app').cashStartDefault, 5000);
  await M.recordSale(ev.id, 'p1', { qty: 2, pay: 'cash' });
  await M.recordSale(ev.id, 'p1', { qty: 1, pay: 'cashless' });
  await db.put('expenses', { id: 'x1', eventId: ev.id, date: '2026-11-28', category: '駐車場', amount: 500, memo: '', paidCash: true });
  await db.put('expenses', { id: 'x2', eventId: ev.id, date: '2026-11-28', category: '資材', amount: 300, memo: '', paidCash: false });
  await M.closeEvent(ev.id, { cashCounted: 5100 });
  const s = M.eventSummary(ev.id);
  eq([s.cashStart, s.cashSales, s.cashExpenses, s.cashExpected, s.cashDiff], [5000, 600, 500, 5100, 0]);
  const ev2 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  eq(db.get('events', ev2.id).cashStart, 5000, '次の出店の初期値');
});
test('A8: 出店料 0 なら経費の出店料を数える。両方あれば数えず feeConflict', async () => {
  const ev = await fresh({ market: { feeFixed: 0 } });
  await M.setPlanned(ev.id, 'p1', 10); await M.recordSale(ev.id, 'p1', { qty: 2 });
  await db.put('expenses', { id: 'f', eventId: ev.id, date: '2026-11-28', category: '出店料', amount: 2000, memo: '' });
  let s = M.eventSummary(ev.id);
  eq([s.fee, s.expenses, s.feeConflict, s.profit], [0, 2000, false, 600 - 200 - 2000]);
  await db.put('markets', mkt({ feeFixed: 1000 }));
  s = M.eventSummary(ev.id);
  eq([s.fee, s.expenses, s.feeConflict, s.profit], [1000, 0, true, 600 - 200 - 1000]);
});

// ---------- A6 ----------
test('A6: extra で残り 0 でも持参数を足して記録・持参 0 でも', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 2);
  await M.recordSale(ev.id, 'p1', { qty: 2 });
  eq(M.remainingOf(ev.id, 'p1'), 0);
  const s = await M.recordSale(ev.id, 'p1', { extra: true });
  eq(db.get('lines', ev.id + ':p1').planned, 3); eq(M.soldOf(ev.id, 'p1'), 3); eq(M.remainingOf(ev.id, 'p1'), 0);
  ok(db.get('lines', ev.id + ':p1').soldOutAt); ok(s.id);
  await M.recordSale(ev.id, 'p2', { extra: true }); // 持参 0
  eq(db.get('lines', ev.id + ':p2').planned, 1); eq(M.soldOf(ev.id, 'p2'), 1);
  await M.recordSale(ev.id, 'p2', { extra: true }); // 残りがあれば足さない…ではなく 0 なので足す
  eq(db.get('lines', ev.id + ':p2').planned, 2);
  await M.setPlanned(ev.id, 'p2', 10); await M.recordSale(ev.id, 'p2', { extra: true });
  eq(db.get('lines', ev.id + ':p2').planned, 10, '残りがあれば持参数はそのまま');
});

// ---------- B5 ----------
test('B5: 原価・出店料を後から直しても締めた出店の利益は変わらない', async () => {
  const ev = await fresh({ market: { feeFixed: 1000 } });
  await M.setPlanned(ev.id, 'p1', 10); await M.recordSale(ev.id, 'p1', { qty: 3 });
  eq(db.where('sales', () => true)[0].unitCost, 100);
  await M.closeEvent(ev.id, {});
  eq(db.get('events', ev.id).fee, 1000);
  const p0 = M.eventSummary(ev.id).profit;
  await db.put('products', prod('p1', { cost: 250, shelfDays: 0 })); await db.put('markets', mkt({ feeFixed: 5000 }));
  eq(M.eventSummary(ev.id).profit, p0); eq(p0, 900 - 300 - 1000);
  // 旧データ(unitCost 無し・event.fee 無し)は今の値で補う
  const sl = db.where('sales', () => true)[0]; const { unitCost, ...old } = sl; await db.put('sales', old);
  const e = db.get('events', ev.id); const { fee, ...oe } = e; await db.put('events', oe);
  eq(M.eventSummary(ev.id).profit, 900 - 750 - 5000);
});

// ---------- B6 取り込み ----------
test('B6: 取り込みは合算・アプリの出店には書かない・入れ直すと更新・プレビュー・自動退避', async () => {
  await fresh();
  const X = globalThis.XLSX;
  const mk = aoa => X.utils.aoa_to_sheet(aoa);
  const toRows = async aoa => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, mk(aoa), 's'); const buf = X.write(wb, { type: 'array', bookType: 'xlsx' }); return IO.parseImport({ arrayBuffer: async () => buf }); };
  const H = ['日付', 'マルシェ名', '商品名', '持参数', '販売数', '単価'];
  const pr = await toRows([H, ['2026/5/3', '新マルシェ', 'パン', 10, 3, 300], ['2026/5/3', '新マルシェ', 'パン', 0, 2, 300], ['2026/11/28', '朝市', 'パン', 5, 5, 300]]);
  const pv = IO.previewImport(pr.rows, pr.guessMap);
  eq([pv.events, pv.newEvents, pv.blocked, pv.salesYen], [1, 1, 1, 1500]);
  ok(pv.warnings.some(w => w.includes('アプリで記録した')) && pv.warnings.some(w => w.includes('合算')));
  const before = (await db.listSnapshots()).length;
  const res = await IO.applyImport(pr.rows, pr.guessMap);
  eq([res.events, res.sales, res.blocked], [1, 1, 1]);
  eq((await db.listSnapshots()).length, before + 1);
  const ev = db.all('events').find(e => e.imported);
  eq(M.eventSummary(ev.id).sales, 1500);
  eq(db.where('sales', s => s.eventId !== ev.id).length, 0, 'アプリの出店には書かない');
  const pr2 = await toRows([H, ['2026/5/3', '新マルシェ', 'パン', 10, 4, 300], ['2026/5/3', '新マルシェ', 'パン', 0, 2, 300]]);
  await IO.applyImport(pr2.rows, pr2.guessMap);
  eq(M.eventSummary(ev.id).sales, 1800, '直した表の入れ直しで更新');
  eq(db.where('sales', s => s.eventId === ev.id).length, 1);
});

// ---------- B7 サンプル ----------
test('B7: サンプルだけ消せる・本物のデータがあるか分かる', async () => {
  await db.init({ memory: true });
  eq(M.hasRealData(), false);
  db.setSampleMode(true);
  await db.put('markets', mkt({ id: 'sm' })); await db.put('products', prod('sp'));
  const sev = await M.createEvent({ marketId: 'sm', date: '2026-10-01' });
  await M.setPlanned(sev.id, 'sp', 5); await M.recordSale(sev.id, 'sp');
  db.setSampleMode(false);
  ok(db.get('events', sev.id).sample && db.get('sales', db.all('sales')[0].id).sample);
  eq(M.hasRealData(), false);
  await db.put('products', prod('real'));
  eq(M.hasRealData(), true);
  const n = (await M.clearSample()).removed;
  ok(n >= 5); eq(db.all('events').length, 0); eq(db.all('sales').length, 0); eq(db.all('lines').length, 0);
  eq(db.all('products').map(p => p.id), ['real']); ok(db.get('settings', 'app'));
});

// ---------- B9 他タブ ----------
test('B9: 他タブの書き込みを通知して読み直す', async () => {
  const be = createMemoryBackend();
  const pair = () => { const a = { postMessage: m => setTimeout(() => b.onmessage && b.onmessage({ data: m }), 0) }, b = { postMessage: m => setTimeout(() => a.onmessage && a.onmessage({ data: m }), 0) }; return [a, b]; };
  const [ca, cb] = pair();
  const A = createDB(), B = createDB();
  await A.init({ backend: be, channel: ca }); await B.init({ backend: be, channel: cb });
  let got = null; B.onChange(c => { got = c; });
  await A.put('products', { id: 'x', name: 'A から' });
  await new Promise(r => setTimeout(r, 10));
  eq(B.get('products', 'x').name, 'A から'); eq(got.store, 'products');
  let gotA = 0; A.onChange(() => gotA++); await new Promise(r => setTimeout(r, 10)); eq(gotA, 0, '自分の通知は自分に返らない');
});

// ---------- B10-B12 ----------
test('B10: ticketCount を返す', async () => {
  const ev = await fresh(); await M.setPlanned(ev.id, 'p1', 10);
  await M.recordSale(ev.id, 'p1', { ticket: 't1' }); await M.recordSale(ev.id, 'p2', { ticket: 't1' }); await M.recordSale(ev.id, 'p1', { ticket: 't2' });
  eq(M.eventSummary(ev.id).ticketCount, 2);
});
test('B11: 締めで minutes を受け、前回値を返す', async () => {
  const ev = await fresh();
  eq(M.lastMinutes('m1'), null);
  await M.closeEvent(ev.id, { minutes: { prep: 60, travel: 40, cleanup: 20 } });
  eq(M.lastMinutes('m1'), { prep: 60, travel: 40, sell: 0, cleanup: 20 });
  near(M.eventSummary(ev.id).totalHours, 5 + (60 + 80 + 20) / 60);   // 移動は片道 ×2
});
test('B12: セット持参 0 でも中身があれば売れる・中身の実需にセット分が入る', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p1', 3); await M.setPlanned(ev.id, 'p2', 5); await M.ensureLines(ev.id, ['set']);
  eq(M.remainingOf(ev.id, 'set'), 3);
  await M.recordSale(ev.id, 'set', { qty: 2 });
  eq([M.remainingOf(ev.id, 'p1'), M.remainingOf(ev.id, 'p2'), M.remainingOf(ev.id, 'set')], [1, 3, 1]);
  await M.recordSale(ev.id, 'p1', { qty: 1 });
  eq(M.remainingOf(ev.id, 'set'), 0); ok(db.get('lines', ev.id + ':set').soldOutAt);
  await M.closeEvent(ev.id, {});
  const r = M.historyRows().find(x => x.productId === 'p1');
  eq([r.sold, r.setSold, r.soldIncludingSets, r.leftover], [1, 2, 3, 0]);
  eq(db.get('lines', ev.id + ':set').leftover, 0);
  // 実需: 売り切れ扱いで sold には soldIncludingSets を使う
  ok(trueDemand(r).demand >= 3);
});

// ---------- B13 / C 推奨 ----------
const baseIn = (p, rows = [], extra = {}) => ({ product: p, market: mkt(), event: { date: '2026-11-28', marketId: 'm1' }, rows, markets: [mkt()], settings: {}, ...extra });
test('B13: 履歴ゼロは usualQty → 前回持参 → カテゴリ平均 → 10、nHistory と confidence', () => {
  let r = recommend(baseIn(prod('n', { usualQty: 12 })));
  eq([r.qty, r.nHistory, r.confidence], [12, 0, 'low']); ok(r.reason.includes('12'));
  r = recommend(baseIn(prod('n'), [], { lastPlanned: 7 })); eq(r.qty, 7);
  r = recommend(baseIn(prod('n'))); eq(r.qty, 10);
  const evs = genEvents({ seed: 2, years: [2024] }); const rn = rng(3);
  const rows = evs.filter(e => e.marketId === 'mA').flatMap(e => PRODUCTS.slice(0, 3).map(p => makeRow(e, p, 30, rn)));
  const cat = recommend({ ...baseIn(prod('n', { category: PRODUCTS[0].category }), rows), markets: MARKETS });
  ok(cat.fromSimilar && cat.reason.includes('同じ種類'), cat.reason);
  const withUsual = recommend({ ...baseIn(prod('n', { category: PRODUCTS[0].category, usualQty: 4 }), rows), markets: MARKETS }); eq(withUsual.qty, 4);
  const h = recommend({ ...baseIn(PRODUCTS[0], rows, { market: MARKETS[0], event: { date: '2026-11-28', marketId: 'mA' } }), markets: MARKETS });
  eq(h.nHistory, 24); ok(h.confidence === 'high');
});
test('N4: 0 個が 1 回だけなら普通の記録(推奨 0 にならない)・連続 2 回で推奨 0 + suggestZero', () => {
  const mk = (id, date, planned, sold) => ({ eventId: id, date, marketId: 'm1', productId: 'z', category: 'x', season: 'autumn', month: +date.slice(5, 7), weekday: 4, dayType: 'weekday', price: 300, cost: 100, planned, sold, leftover: planned - sold, waste: 0, soldOutAt: null, asks: 0, hours: 5, salesTimes: [] });
  const base = [mk('a', '2026-09-01', 20, 18), mk('b', '2026-09-15', 20, 17), mk('c', '2026-10-01', 20, 19)];
  const once = recommend(baseIn(prod('z'), [...base, mk('d', '2026-10-15', 20, 0)]));
  ok(once.qty > 0 && !once.suggestZero, '1 回の 0 は平均に入る ' + once.reason);
  const twice = recommend(baseIn(prod('z'), [...base, mk('d', '2026-10-15', 20, 0), mk('e', '2026-10-29', 20, 0)]));
  eq(twice.qty, 0); eq(twice.suggestZero, true); ok(twice.reason.includes('2回続けて売れず'));
  const rec = recommend(baseIn(prod('z'), [...base, mk('d', '2026-10-15', 20, 0), mk('e', '2026-10-29', 20, 0), mk('f', '2026-11-12', 20, 15)]));
  ok(rec.qty > 0 && !rec.suggestZero, '間に売れた回があれば戻る');
});
test('あるとよい: 早い完売で実需が膨らんでも推奨は前回持参×1.5(最低 +3)まで', () => {
  const mk = (id, date, planned, sold, out) => ({ eventId: id, date, marketId: 'm1', productId: 'q', category: 'x', season: 'autumn', month: +date.slice(5, 7), weekday: 6, dayType: 'saturday', price: 300, cost: 100, planned, sold, leftover: planned - sold, waste: 0, soldOutAt: out || null, asks: 0, hours: 5, salesTimes: out ? ['2026-11-14T01:00:00.000Z', out] : [] });
  const rows = [mk('a', '2026-11-14', 11, 11, '2026-11-14T03:00:00.000Z')];   // 12:00 完売(開場 10:00・5 時間の 2 時間目)
  const r = recommend(baseIn(prod('q'), rows));
  ok(r.qty <= 17, 'cap 17 以下 ' + r.qty + ' ' + r.reason);
  ok(r.factors.some(f => f.cap) && r.reason.includes('急なので控えめに'), r.reason);
  const small = recommend(baseIn(prod('q'), [mk('a', '2026-11-14', 2, 2, '2026-11-14T01:30:00.000Z')]));
  ok(small.qty <= 5, '最低 +3: ' + small.qty);
});
test('C: 古い記録は日数で薄まり、前年同時期の記録は残る', () => {
  const mk = (id, date, sold) => ({ eventId: id, date, marketId: 'm1', productId: 'q', category: 'x', season: 'autumn', month: +date.slice(5, 7), weekday: 6, dayType: 'saturday', price: 300, cost: 100, planned: 50, sold, leftover: 50 - sold, waste: 0, soldOutAt: null, asks: 0, hours: 5, salesTimes: [] });
  // 夏(多い 40)のあと最近の秋(少ない 10)
  const summer = ['2026-06-06', '2026-07-04', '2026-08-01'].map((d, i) => mk('s' + i, d, 40));
  const autumn = mk('a', '2026-11-14', 10);
  const rows = [...summer, autumn];
  const r = recommend(baseIn(prod('q'), rows));
  const naive = (40 * 0.5 ** (1 / 3) + 40 * 0.5 ** (2 / 3) + 40 * 0.5 ** 1 + 10) / (0.5 ** (1 / 3) + 0.5 ** (2 / 3) + 0.5 + 1); void naive;
  ok(r.base < 22, '最近の秋の水準に寄る base=' + r.base);
  // 前年同月: 1 年前の同時期は 100 日前の記録より重い扱い
  const ly = ['2025-11-08', '2025-11-22'].map((d, i) => mk('l' + i, d, 30));
  const old = ['2026-08-01'].map(d => mk('o', d, 5));
  const withLY = recommend(baseIn(prod('q'), [...ly, ...old, mk('r', '2026-11-14', 10)]));
  const noLY = recommend(baseIn(prod('q'), [...old, mk('r', '2026-11-14', 10)]));
  ok(withLY.base > noLY.base, '前年同月が混ざる ' + withLY.base + ' > ' + noLY.base);
});

// ---------- C 模型まわり ----------
test('C: 次回売る商品の余りが stock へ・廃棄分は除く・再締めで二重にならない', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p2', 10); await M.recordSale(ev.id, 'p2', { qty: 4 });
  await M.closeEvent(ev.id, { waste: { p2: 1 } });
  const st = db.all('stock'); eq(st.length, 1); eq([st[0].productId, st[0].qty, st[0].madeOn, st[0].bestBefore], ['p2', 5, '2026-11-28', '2026-12-03']);
  await M.closeEvent(ev.id, { waste: { p2: 1 } }); eq(db.all('stock').length, 1);
  eq(db.all('stock').filter(s => s.productId === 'p1').length, 0);
});
test('C: 出店を消すと行・売上・経費・在庫も消える', async () => {
  const ev = await fresh();
  await M.setPlanned(ev.id, 'p2', 10); await M.recordSale(ev.id, 'p2');
  await db.put('expenses', { id: 'x', eventId: ev.id, date: '2026-11-28', category: '資材', amount: 100, memo: '' });
  await db.put('expenses', { id: 'y', eventId: null, date: '2026-11-28', category: '資材', amount: 100, memo: '' });
  const ev2 = await M.createEvent({ marketId: 'm1', date: '2026-12-01' });
  await M.closeEvent(ev.id, {});
  await M.deleteEvent(ev.id);
  eq([db.all('events').map(e => e.id), db.all('lines').length, db.all('sales').length, db.all('expenses').map(e => e.id), db.all('stock').length], [[ev2.id], 0, 0, ['y'], 0]);
});
test('C: refreshActualWeather は archive の実績に取り直し、失敗なら予報のまま', async () => {
  const ev = await fresh();
  const fc = { code: 3, label: 'くもり', tMax: 18, tMin: 9, precip: 0, source: 'forecast' };
  await db.put('events', { ...db.get('events', ev.id), weather: fc });
  W.setFetch(async () => { throw new Error('offline'); });
  eq((await M.refreshActualWeather(ev.id)).label, 'くもり'); eq(db.get('events', ev.id).weather.source, 'forecast');
  W.setFetch(async () => ({ ok: true, json: async () => ({ daily: { time: ['x'], weather_code: [61], temperature_2m_max: [15], temperature_2m_min: [8], precip_sum: [2], precipitation_sum: [2] } }) }));
  const w = await M.refreshActualWeather(ev.id);
  eq([w.label, w.source], ['雨', 'archive']); eq(db.get('events', ev.id).weather.label, '雨');
  W.setFetch(null);
});
