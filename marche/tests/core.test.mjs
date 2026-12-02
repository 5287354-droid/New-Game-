import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test, eq, ok, near } from './harness.mjs';
import * as U from '../app/util.js';
import { db } from '../app/db.js';
import * as M from '../app/model.js';
import * as IO from '../app/io.js';
import * as W from '../app/weather.js';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
globalThis.XLSX = require(join(here, '../vendor/xlsx.full.min.js'));

async function fresh() {
  await db.init({ memory: true });
  await db.put('markets', { id: 'm1', name: '朝市', address: '', lat: 35, lon: 139, indoor: false, openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 1000, feePercent: 0, audience: '', contact: '', memo: '', checklist: [] });
  await db.put('products', { id: 'p1', name: 'パン', category: 'パン', price: 300, cost: 100, seasonMonths: [], shelfDays: 0, leftoverValue: 'waste', status: 'regular', color: '#fff', emoji: '', order: 0 });
  await db.put('products', { id: 'p2', name: 'クッキー', category: '焼き菓子', price: 200, cost: 50, seasonMonths: [], shelfDays: null, leftoverValue: 'next', status: 'regular', color: '#fff', emoji: '', order: 1 });
  await db.put('products', { id: 'set', name: 'セット', category: '', price: 450, cost: 150, seasonMonths: [], shelfDays: null, leftoverValue: 'waste', status: 'regular', color: '#fff', emoji: '', order: 2, setOf: [{ productId: 'p1', qty: 1 }, { productId: 'p2', qty: 1 }] });
}

test('祝日 2026 すべて', () => {
  const exp = ['01-01', '01-12', '02-11', '02-23', '03-20', '04-29', '05-03', '05-04', '05-05', '05-06', '07-20', '08-11', '09-21', '09-22', '09-23', '10-12', '11-03', '11-23'];
  const got = [];
  for (let d = '2026-01-01'; d <= '2026-12-31'; d = U.addDaysISO(d, 1)) if (U.isHoliday(d)) got.push(d.slice(5));
  eq(got, exp);
  eq(U.holidayName('2026-09-22'), '国民の休日');
  eq(U.holidayName('2026-05-06'), '振替休日');
});
test('祝日 五輪特例と範囲', () => {
  ok(U.isHoliday('2020-07-23') && U.isHoliday('2020-07-24') && U.isHoliday('2020-08-10'));
  ok(!U.isHoliday('2020-07-20') && !U.isHoliday('2020-10-12') && !U.isHoliday('2020-08-11'));
  ok(U.isHoliday('2021-07-22') && U.isHoliday('2021-07-23') && U.isHoliday('2021-08-08') && U.isHoliday('2021-08-09'));
  ok(!U.isHoliday('2021-10-11'));
  ok(U.isHoliday('2024-02-12')); // 振替
  ok(U.isHoliday('2035-03-21') || U.isHoliday('2035-03-22'));
  ok(!U.isHoliday('2019-01-01') && !U.isHoliday('2036-01-01'));
});
test('曜日・日種別・季節', () => {
  eq(U.weekdayOf('2026-11-29'), 0);
  eq(U.dayType('2026-11-28'), 'saturday'); eq(U.dayType('2026-11-23'), 'sunday_holiday'); eq(U.dayType('2026-11-24'), 'weekday');
  eq(U.seasonOf('2026-12-01'), 'winter'); eq(U.seasonOf('2026-02-28'), 'winter'); eq(U.seasonOf('2026-06-01'), 'summer');
  eq(U.seasonOf('2026-04-01', { spring: [4], summer: [5], autumn: [6], winter: [7, 8, 9, 10, 11, 12, 1, 2, 3] }), 'spring');
});
test('金額・時間・天気・気温帯', () => {
  eq(U.yen(1234), '1,234円'); eq(U.yen(-50), '-50円'); eq(U.yen(0), '0円');
  eq(U.minutesBetween('10:00', '15:30'), 330);
  eq(U.hourOf('2026-05-03T13:40:00'), 13);
  eq([0, 3, 45, 61, 71, 81, 95].map(U.weatherLabel), ['晴れ', 'くもり', '霧', '雨', '雪', '雨', '雨']);
  eq([5, 10, 22, 27, 33].map(U.tempBand), ['〜10℃', '10〜20℃', '20〜25℃', '25〜30℃', '30℃〜']);
  ok(U.uid() !== U.uid());
});

test('db: 設定の既定・put/get・onChange', async () => {
  await db.init({ memory: true });
  eq(db.get('settings', 'app').shopName, 'ihatov');
  let n = 0; const off = db.onChange(() => n++);
  await db.put('products', { id: 'x', name: 'a' });
  eq(db.get('products', 'x').name, 'a'); eq(db.where('products', p => p.id === 'x').length, 1);
  await db.del('products', 'x'); off(); await db.put('products', { id: 'y' });
  eq(n, 2); eq(db.get('products', 'x'), undefined);
});
test('db: export/import replace と merge', async () => {
  await fresh();
  const dump = await db.exportAll();
  eq(dump.version, 1); eq(dump.data.products.length, 3);
  await db.init({ memory: true });
  await db.put('products', { id: 'other', name: 'o' });
  await db.importAll(dump, { mode: 'merge' });
  eq(db.all('products').length, 4);
  await db.importAll(dump, { mode: 'replace' });
  eq(db.all('products').length, 3); ok(db.get('settings', 'app'));
});

async function sellScenario() {
  await fresh();
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-11-28' });
  await M.setPlanned(ev.id, 'p1', 3);
  await M.setPlanned(ev.id, 'p2', 10);
  return ev;
}
test('販売→残り→完売時刻→取り消し', async () => {
  const ev = await sellScenario();
  eq(ev.startTime, '10:00');
  await M.recordSale(ev.id, 'p1', { at: '2026-11-28T10:30:00' });
  await M.recordSale(ev.id, 'p1', { qty: 2, at: '2026-11-28T11:15:00' });
  eq(M.soldOf(ev.id, 'p1'), 3); eq(M.remainingOf(ev.id, 'p1'), 0);
  eq(db.get('lines', ev.id + ':p1').soldOutAt, '2026-11-28T11:15:00');
  eq(db.get('lines', ev.id + ':p2').soldOutAt, null);
  const u = await M.undoLastSale(ev.id);
  eq(u.qty, 2); eq(M.remainingOf(ev.id, 'p1'), 2); eq(db.get('lines', ev.id + ':p1').soldOutAt, null);
  await M.addAsk(ev.id, 'p1'); eq(db.get('lines', ev.id + ':p1').asks, 1);
  await M.undoLastSale(ev.id); eq(await M.undoLastSale(ev.id), null);
});
test('セット商品は中身も減る', async () => {
  const ev = await sellScenario();
  await M.setPlanned(ev.id, 'set', 5);
  await M.recordSale(ev.id, 'set', { qty: 2 });
  eq(M.remainingOf(ev.id, 'p1'), 1); eq(M.remainingOf(ev.id, 'p2'), 8); eq(M.remainingOf(ev.id, 'set'), 1); // 計画は 3 だがパンが 1 しか残らない
  await M.recordSale(ev.id, 'p1');
  eq(M.remainingOf(ev.id, 'set'), 0); // 中身のパンが尽きた
  ok(db.get('lines', ev.id + ':set').soldOutAt);
  ok(db.get('lines', ev.id + ':p1').soldOutAt);
});
test('closeEvent と eventSummary の金額', async () => {
  const ev = await sellScenario();
  await M.startEvent(ev.id); eq(db.get('events', ev.id).status, 'live');
  await M.recordSale(ev.id, 'p1', { qty: 2, pay: 'cash', at: '2026-11-28T10:30:00' });
  await M.recordSale(ev.id, 'p2', { qty: 4, pay: 'cashless', at: '2026-11-28T12:00:00' });
  await db.put('expenses', { id: 'e1', eventId: ev.id, date: '2026-11-28', category: '駐車場', amount: 500, memo: '' });
  await db.put('expenses', { id: 'e2', eventId: ev.id, date: '2026-11-28', category: '出店料', amount: 1000, memo: '' });
  const e = db.get('events', ev.id); e.cashStart = 5000; e.minutes = { prep: 60, travel: 30, sell: 0, cleanup: 30 }; await db.put('events', e);
  await M.closeEvent(ev.id, { leftovers: { p2: 6 }, registerTotal: 1500, customers: 5, crowd: 3, memo: 'よい' });
  const c = db.get('events', ev.id);
  eq(c.status, 'closed'); ok(c.closedAt);
  const l1 = db.get('lines', ev.id + ':p1'), l2 = db.get('lines', ev.id + ':p2');
  eq([l1.leftover, l1.waste, l2.leftover, l2.waste], [1, 1, 6, 0]); // パンは当日廃棄
  const s = M.eventSummary(ev.id);
  eq([s.sales, s.items, s.cost, s.fee, s.expenses, s.profit], [1400, 6, 0, 1000, 500, 0]);
  near(s.hours, 5); near(s.timeWage, 0); near(s.perHour, 0); near(s.perOpenHour, 0);   // 利益 = 売上金額 1500 − 1000 − 500
  eq([s.customers, s.perCustomer, s.registerTotal, s.registerDiff, s.leftoverCount, s.wasteYen, s.soldOutCount], [5, 280, 1500, 100, 7, null, 0]);
  const bp = s.byProduct.find(b => b.productId === 'p2'); eq([bp.planned, bp.sold, bp.revenue, bp.profit], [10, 4, 800, 800]);
});
test('出店料 percent / both', async () => {
  const ev = await sellScenario();
  await M.recordSale(ev.id, 'p1', { qty: 2 });
  const m = db.get('markets', 'm1');
  await db.put('markets', { ...m, feeType: 'percent', feePercent: 10 }); eq(M.eventSummary(ev.id).fee, 60);
  await db.put('markets', { ...m, feeType: 'both', feePercent: 10, feeFixed: 1000 }); eq(M.eventSummary(ev.id).fee, 1060);
});
test('historyRows は締め済みのみ', async () => {
  const ev = await sellScenario();
  const ev2 = await M.createEvent({ marketId: 'm1', date: '2026-11-29' });
  await M.setPlanned(ev2.id, 'p1', 2);
  await M.recordSale(ev.id, 'p1', { qty: 2, at: '2026-11-28T10:30:00' });
  eq(M.historyRows().length, 0);
  const e = db.get('events', ev.id); await db.put('events', { ...e, weather: { code: 61, label: '雨', tMax: 18, tMin: 10, precip: 3, source: 'manual' } });
  await M.closeEvent(ev.id, { crowd: 2 });
  const rows = M.historyRows();
  eq(rows.length, 2);
  const r = rows.find(x => x.productId === 'p1');
  eq([r.date, r.season, r.month, r.weekday, r.dayType, r.weatherLabel, r.tMax, r.crowd, r.indoor, r.hours], ['2026-11-28', 'autumn', 11, 6, 'saturday', '雨', 18, 2, false, 5]);
  eq([r.category, r.price, r.cost, r.planned, r.sold, r.leftover, r.revenue, r.profit, r.salesTimes], ['パン', 300, 0, 3, 2, 1, 600, 600, ['2026-11-28T10:30:00', '2026-11-28T10:30:00']]);
});

test('CSV: BOM・カンマ・改行・引用符', () => {
  const s = IO.toCSV([{ a: 'x,y', b: 'line1\nline2', c: 'say "hi"', d: 5 }, { a: null, b: '', c: 'ok', d: 0 }], [{ key: 'a', label: 'A' }, 'b', { key: 'c', label: 'C' }, 'd']);
  ok(s.charCodeAt(0) === 0xFEFF);
  eq(s.slice(1), 'A,b,C,d\r\n"x,y","line1\nline2","say ""hi""",5\r\n,,ok,0\r\n');
});
test('CSV: 書き出し6種', async () => {
  const ev = await sellScenario();
  await M.recordSale(ev.id, 'p1', { qty: 2, at: '2026-11-28T10:30:00' });
  await M.closeEvent(ev.id, {});
  for (const f of [IO.eventsCSV, IO.salesCSV, IO.productsCSV, IO.expensesCSV]) ok(f().startsWith('﻿'));
  ok(IO.eventsCSV().includes('朝市,10:00,15:00,締め済み'));
  ok(IO.salesCSV().includes('2026-11-28,10:30,朝市,パン,2,300,600,1個ずつ'));
  ok(IO.productsCSV().includes('パン'));
  const p = IO.sheetPayload(await db.exportAll());
  eq(Object.keys(p.tables), ['出店', '商品別', '販売明細', '経費', '知り合い', 'ことば']); ok(JSON.parse(p.backup).version === 1);
});
test('バックアップ復元とシート送信', async () => {
  await sellScenario();
  const text = await IO.backupJSON();
  await db.init({ memory: true });
  const n = await IO.restoreFromText(text);
  eq(n.products, 3);
  let called;
  IO.setFetch(async (u, o) => { called = { u, o }; return {}; });
  await IO.sendToSheet('https://script.google.com/x/exec');
  eq(called.o.method, 'POST'); eq(called.o.mode, 'no-cors'); ok(JSON.parse(called.o.body).tables['出店']);
  let err = null; try { await IO.restoreFromText('{"a":1}'); } catch (e) { err = e; } ok(err);
});

test('取り込み: 見出しの揺れ', () => {
  const g = IO.guessColumns(['出店日', '会場', '品名', '持参個数', '売れた数', '売れ残り', '売上金額', '販売単価', '天候', '備考']);
  // 「持参個数」は planned、「売れた数」は sold
  eq([g.date, g.market, g.product, g.price, g.sold, g.revenue, g.weather, g.memo], ['出店日', '会場', '品名', '販売単価', '売れた数', '売上金額', '天候', '備考']);
  const g2 = IO.guessColumns(['日付', 'マルシェ名', '商品名', '持参数', '販売数', '残数', '売上', '単価', '天気', 'メモ']);
  eq(g2, { date: '日付', eventName: null, organizer: null, market: 'マルシェ名', product: '商品名', price: '単価', planned: '持参数', sold: '販売数', leftover: '残数', revenue: '売上', cost: null, weather: '天気', fee: null, accounts: null, memo: 'メモ' });
});
test('取り込み: xlsx / CSV(Shift_JIS) から適用', async () => {
  await db.init({ memory: true });
  const X = globalThis.XLSX;
  const ws = X.utils.aoa_to_sheet([['タイトル行'], ['日付', 'マルシェ名', '商品名', '持参数', '販売数', '売上', '天気'],
    ['2026/5/3', '駅前マルシェ', 'パン', 10, 8, 2400, '晴れ'], ['2026/5/3', '駅前マルシェ', 'クッキー', 20, 20, null, ''], ['', '', '', null, null, null, '']]);
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'シート1');
  const buf = X.write(wb, { type: 'array', bookType: 'xlsx' });
  const pr = await IO.parseImport({ arrayBuffer: async () => buf });
  eq(pr.sheets, ['シート1']); eq(pr.columns.length, 7); eq(pr.guessMap.sold, '販売数'); eq(pr.rows.length, 2);
  const res = await IO.applyImport(pr.rows, pr.guessMap);
  eq([res.events, res.markets, res.products, res.sales], [1, 1, 2, 2]);
  const ev = db.all('events')[0];
  eq([ev.date, ev.status, ev.weather.label], ['2026-05-03', 'closed', '晴れ']);
  const pan = db.all('products').find(p => p.name === 'パン');
  eq(pan.price, 300);
  const sale = db.all('sales').find(s => s.productId === pan.id);
  eq([sale.qty, sale.unitPrice, sale.at], [8, 300, '2026-05-03T10:00:00']);
  eq(db.get('lines', ev.id + ':' + pan.id).leftover, 2);
  eq(M.eventSummary(ev.id).sales, 2400);
  await IO.applyImport(pr.rows, pr.guessMap); // 再実行しても売上は倍にならない
  eq(M.eventSummary(ev.id).sales, 2400);
  // CSV (Shift_JIS なしの UTF-8 BOM 付き)
  const csv = '﻿日付,商品名,販売数,単価\n2026-06-01,パン,3,300\n';
  const p2 = await IO.parseImport({ arrayBuffer: async () => new TextEncoder().encode(csv).buffer });
  eq(p2.rows.length, 1); eq(p2.guessMap.price, '単価');
  eq(IO.parseDateValue('2026年5月3日'), '2026-05-03'); eq(IO.parseNum('1,200円'), 1200);
});

test('weather: fetch 差し替え', async () => {
  const urls = [];
  const today = U.todayISO();
  W.setFetch(async url => {
    urls.push(url);
    if (url.includes('geocoding')) return { ok: true, json: async () => ({ results: [{ name: '渋谷', admin1: '東京都', latitude: 35.66, longitude: 139.7 }] }) };
    return { ok: true, json: async () => ({ daily: { time: ['x'], weather_code: [61], temperature_2m_max: [18.26], temperature_2m_min: [9.1], precipitation_sum: [4.2] } }) };
  });
  const g = await W.geocode('渋谷');
  eq(g, [{ name: '渋谷', address: '東京都', lat: 35.66, lon: 139.7 }]);
  ok(urls[0].includes('language=ja') && urls[0].includes('count=5'));
  const f = await W.getWeather(35, 139, U.addDaysISO(today, 3));
  eq(f, { code: 61, label: '雨', tMax: 18.3, tMin: 9.1, precip: 4.2, source: 'forecast' });
  ok(urls[1].includes('api.open-meteo.com/v1/forecast') && urls[1].includes('Asia%2FTokyo'));
  const a = await W.getWeather(35, 139, '2025-01-10');
  eq(a.source, 'archive'); ok(urls[2].includes('archive-api.open-meteo.com'));
  eq(await W.getWeather(35, 139, U.addDaysISO(today, 40)), null);
  W.setFetch(async () => { throw new Error('offline'); });
  eq(await W.getWeather(35, 139, today), null); eq(await W.geocode('x'), null);
  W.setFetch(null);
});
