// 第2回 監査の修理: S2 / S5 / S6 / S8 / S10 / A6 / N4(forecast は fix.test.mjs)
import { test, eq, ok, near } from './harness.mjs';
import { db, createDB, createMemoryBackend, createIdbBackend } from '../app/db.js';
import * as M from '../app/model.js';
import * as W from '../app/weather.js';

const mkt = (o = {}) => ({ id: 'm1', name: '朝市', lat: 35, lon: 139, openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 1000, feePercent: 0, ...o });
const prod = (id, o = {}) => ({ id, name: id, category: 'パン', price: 300, cost: 100, shelfDays: null, leftoverValue: 'waste', status: 'regular', ...o });

// ---------- S6 / B5 ----------
test('S6: 締め直しでも ev.fee は変わらない(マルシェの出店料を直しても過去の利益は動かない)', async () => {
  await db.init({ memory: true });
  await db.put('markets', mkt()); await db.put('products', prod('p1'));
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  await M.setPlanned(ev.id, 'p1', 5); await M.recordSale(ev.id, 'p1', { qty: 2 });
  const c1 = await M.closeEvent(ev.id, {});
  eq(c1.fee, 1000);
  await db.put('markets', mkt({ feeFixed: 2000 }));
  const c2 = await M.closeEvent(ev.id, { memo: 'x' });
  eq(c2.fee, 1000); eq(M.eventSummary(ev.id).fee, 1000);
});
test('S6: closeEvent は廃棄の原価 wasteUnitCost を残し、原価を直しても wasteYen は動かない', async () => {
  await db.init({ memory: true });
  await db.put('markets', mkt()); await db.put('products', prod('p1', { shelfDays: 0 }));
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  await M.setPlanned(ev.id, 'p1', 5);
  await M.closeEvent(ev.id, {});
  eq(db.get('lines', ev.id + ':p1').wasteUnitCost, 100); eq(M.eventSummary(ev.id).wasteYen, 500);
  await db.put('products', prod('p1', { shelfDays: 0, cost: 150 }));
  eq(M.eventSummary(ev.id).wasteYen, 500);
});
test('S6: migrateV2 は締め済み出店の fee・sales の unitCost・lines の wasteUnitCost を 1 回だけ書く', async () => {
  await db.init({ memory: true });
  await db.put('markets', mkt({ feeType: 'both', feeFixed: 500, feePercent: 10 })); await db.put('products', prod('p1'));
  const mk = async (id, status) => db.put('events', { id, marketId: 'm1', date: '2026-10-01', startTime: '10:00', endTime: '15:00', status, minutes: {}, cashStart: 0 });
  await mk('e1', 'closed'); await mk('e2', 'planned');
  await db.put('lines', { id: 'e1:p1', eventId: 'e1', productId: 'p1', planned: 5, waste: 2, leftover: 2 });
  await db.put('lines', { id: 'e2:p1', eventId: 'e2', productId: 'p1', planned: 5 });
  await db.put('sales', { id: 's1', eventId: 'e1', productId: 'p1', qty: 2, unitPrice: 300, pay: 'cash', ticket: 't', at: '2026-10-01T03:00:00.000Z' });
  await db.put('sales', { id: 's2', eventId: 'e1', productId: 'p1', qty: 1, unitPrice: 300, unitCost: 80, pay: 'cash', ticket: 't2', at: '2026-10-01T03:10:00.000Z' });
  const r = await M.migrateV2();
  eq(r.skipped, false);
  eq(db.get('events', 'e1').fee, 590);          // 500 + 900*10%
  eq(db.get('events', 'e2').fee, undefined);    // 締めていない出店には書かない
  eq(db.get('sales', 's1').unitCost, 100); eq(db.get('sales', 's2').unitCost, 80);
  eq(db.get('lines', 'e1:p1').wasteUnitCost, 100); eq(db.get('lines', 'e2:p1').wasteUnitCost, undefined);
  ok(db.get('settings', 'app').migrations.includes('v2'));
  // マルシェの出店料を直しても、原価を直しても、過去は動かない
  await db.put('markets', mkt({ feeType: 'fixed', feeFixed: 2000 })); await db.put('products', prod('p1', { cost: 999 }));
  const s = M.eventSummary('e1');
  eq(s.fee, 590); eq(s.wasteYen, 200); near(s.cost, 100 * 2 + 80, 1e-9);
  // 2 回目は何もしない
  const again = await M.migrateV2(); eq(again.skipped, true);
  eq(db.get('events', 'e1').fee, 590);
});

// ---------- S8 ----------
test('S8: 時給の分は 準備 + 移動×2(往復)+ 片付け。sell は足さない', async () => {
  await db.init({ memory: true });
  await db.put('markets', mkt({ feeFixed: 0 })); await db.put('products', prod('p1'));
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });   // 10:00-15:00 = 5h
  await M.setPlanned(ev.id, 'p1', 10); await M.recordSale(ev.id, 'p1', { qty: 10 });
  await M.closeEvent(ev.id, { minutes: { prep: 30, travel: 45, sell: 300, cleanup: 15 } });
  const s = M.eventSummary(ev.id);
  near(s.totalHours, 5 + (30 + 90 + 15) / 60, 1e-9);
  near(s.timeWage, s.profit / s.totalHours, 1e-9);
});

// ---------- S2 ----------
test('S2: clearSample は本物の記録が使っている商品・会場の sample 印を外して残し、名前を返す', async () => {
  await db.init({ memory: true });
  db.setSampleMode(true);
  await db.put('markets', mkt({ id: 'ms', name: 'サンプル市' })); await db.put('markets', mkt({ id: 'ms2', name: '使わない市' }));
  await db.put('products', prod('ps1', { name: 'サンプルパン' })); await db.put('products', prod('ps2', { name: '使わない菓子' }));
  await db.put('products', prod('ps3', { name: '中身', })); await db.put('products', prod('pset', { name: 'セット', setOf: [{ productId: 'ps3', qty: 1 }] }));
  const se = await M.createEvent({ marketId: 'ms', date: '2026-10-01' }); await M.setPlanned(se.id, 'ps2', 3);
  db.setSampleMode(false);
  await db.put('products', prod('preal', { setOf: [{ productId: 'pset', qty: 1 }] }));
  const ev = await M.createEvent({ marketId: 'ms', date: '2026-11-01' });
  await M.setPlanned(ev.id, 'ps1', 4); await M.recordSale(ev.id, 'ps1', { qty: 1 });
  const r = await M.clearSample();
  ok(r.kept.includes('サンプルパン') && r.kept.includes('サンプル市'), JSON.stringify(r.kept));
  ok(r.kept.includes('セット') && r.kept.includes('中身'), 'セットの中身も残す ' + JSON.stringify(r.kept));
  ok(!r.kept.includes('使わない菓子'));
  eq(db.get('products', 'ps1').sample, undefined); eq(db.get('markets', 'ms').sample, undefined);
  eq(db.get('products', 'ps2'), undefined); eq(db.get('markets', 'ms2'), undefined); eq(db.get('events', se.id), undefined);
  ok(db.get('events', ev.id) && db.get('lines', ev.id + ':ps1') && db.all('sales').length === 1);
  ok(r.removed > 0);
});

// ---------- A6 ----------
test('A6: extendPlanned は持参だけ増やし、売れた数は足さない(完売は解除)', async () => {
  await db.init({ memory: true });
  await db.put('markets', mkt()); await db.put('products', prod('p1'));
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  await M.setPlanned(ev.id, 'p1', 2); await M.recordSale(ev.id, 'p1', { qty: 2 });
  ok(db.get('lines', ev.id + ':p1').soldOutAt);
  const l = await M.extendPlanned(ev.id, 'p1');
  eq(l.planned, 3); eq(M.soldOf(ev.id, 'p1'), 2); eq(M.remainingOf(ev.id, 'p1'), 1); eq(l.soldOutAt, null);
  eq((await M.extendPlanned(ev.id, 'p1', 2)).planned, 5);
});

// ---------- S10 ----------
test('S10: refreshPendingWeather は締めて 3 日以上・archive でない出店だけ取り直す(最大 10 件・失敗は黙る)', async () => {
  await db.init({ memory: true });
  await db.put('markets', mkt()); await db.put('markets', mkt({ id: 'nol', lat: null, lon: null }));
  const now = Date.parse('2026-11-30T00:00:00Z');
  const ev = (id, o) => db.put('events', { id, marketId: 'm1', date: '2026-11-10', status: 'closed', closedAt: '2026-11-10T08:00:00Z', weather: { label: '晴れ', code: 0, source: 'forecast' }, ...o });
  await ev('old', {}); await ev('recent', { date: '2026-11-28', closedAt: '2026-11-28T08:00:00Z' });
  await ev('done', { weather: { label: '晴れ', source: 'archive' } }); await ev('man', { weather: { label: '雨', source: 'manual' } });
  await ev('noloc', { marketId: 'nol' }); await ev('none', { weather: null }); await ev('planned', { status: 'planned', closedAt: null });
  const urls = [];
  W.setFetch(async url => { urls.push(url); return { ok: true, json: async () => ({ daily: { time: ['2026-11-10'], weather_code: [61], temperature_2m_max: [12], temperature_2m_min: [5], precipitation_sum: [3] } }) }; });
  try {
    const n = await M.refreshPendingWeather({ now });
    eq(n, 2);
    eq(db.get('events', 'old').weather.source, 'archive'); eq(db.get('events', 'old').weather.label, '雨');
    eq(db.get('events', 'none').weather.source, 'archive');
    eq(db.get('events', 'recent').weather.source, 'forecast');
    eq(db.get('events', 'man').weather.label, '雨'); eq(db.get('events', 'planned').weather.source, 'forecast');
    // 失敗は黙って残す
    await db.put('events', { ...db.get('events', 'old'), weather: { label: '晴れ', source: 'forecast' } });
    W.setFetch(async () => { throw new Error('offline'); });
    eq(await M.refreshPendingWeather({ now }), 0);
    eq(db.get('events', 'old').weather.source, 'forecast');
    // 最大件数
    for (let i = 0; i < 15; i++) await ev('bulk' + i, { date: '2026-10-' + String(10 + i) });
    let calls = 0; W.setFetch(async () => { calls++; return { ok: true, json: async () => ({ daily: { time: ['x'], weather_code: [0], temperature_2m_max: [20], temperature_2m_min: [10], precipitation_sum: [0] } }) }; });
    await M.refreshPendingWeather({ now });
    ok(calls <= 10 * 2, 'fetch ' + calls);
    const nb = db.where('events', e => e.id.startsWith('bulk') && e.weather.source === 'archive').length; ok(nb >= 9 && nb <= 10 && calls === 10, 'bulk ' + nb + ' calls ' + calls);
  } finally { W.setFetch(null); }
});

// ---------- S5 ----------
// IndexedDB の最小の偽物: open が blocked → 古い接続が閉じたら success
function fakeIDB() {
  const state = { conns: [], blockedCb: null, versionchanges: 0 };
  const stores = {};
  const mkDb = () => {
    const d = {
      objectStoreNames: { contains: () => true }, createObjectStore() {}, closed: false,
      close() { d.closed = true; },
      transaction(names) {
        const tx = {};
        tx.objectStore = n => ({ getAll() { const r = {}; setTimeout(() => { r.result = [...(stores[n] || new Map()).values()]; r.onsuccess && r.onsuccess(); }); return r; }, put(o) { (stores[o.store || n] ||= new Map()).set(o.id, o); }, delete() {}, clear() {} });
        setTimeout(() => tx.oncomplete && tx.oncomplete());
        return tx;
      },
    };
    return d;
  };
  const factory = {
    open() {
      const r = {};
      setTimeout(() => {
        const olds = state.conns.filter(c => !c.closed);
        if (olds.length) {
          for (const c of olds) if (c.onversionchange) { state.versionchanges++; c.onversionchange(); }
          if (olds.some(c => !c.closed)) { r.onblocked && r.onblocked(); state.release = () => { for (const c of olds) c.closed = true; fin(); }; return; }
        }
        fin();
      });
      const fin = () => { const d = mkDb(); state.conns.push(d); r.result = d; r.onupgradeneeded && r.onupgradeneeded(); r.onsuccess && r.onsuccess(); };
      return r;
    },
  };
  return { factory, state };
}
test('S5: 古い接続が開いたまま(onblocked)でも reject せず待ち、blocked を知らせ、開けたら続行する', async () => {
  const { factory, state } = fakeIDB();
  const stale = { closed: false, close() { this.closed = true; } };   // versionchange を聞かない古い版
  state.conns.push(stale);
  const d = createDB();
  const seen = [];
  d.onError((m, ctx) => seen.push(ctx));
  const p = d.init({ indexedDB: factory });
  await new Promise(r => setTimeout(r, 30));
  eq(d.status.blocked, true); ok(seen.includes('blocked'));
  state.release(); await p;
  eq(d.status.blocked, false); eq(d.status.mode, 'idb'); ok(d.status.ok);
});
test('S5: onversionchange で自分の接続を閉じ、再接続しない(新しい版を止めない)', async () => {
  const { factory, state } = fakeIDB();
  const d = createDB(); await d.init({ indexedDB: factory });
  const mine = state.conns[0]; ok(!mine.closed);
  mine.onversionchange();
  ok(mine.closed); await new Promise(r => setTimeout(r, 30));
  eq(state.conns.length, 1, '開き直していない');
});
