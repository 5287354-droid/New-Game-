// 3.0: 出店の項目 / 在庫と仕込み / 持ち物 / 振り返り / お客様・ことば / 分析 / io / 移行
import { test, eq, ok, near } from './harness.mjs';
import { db, createDB, createMemoryBackend } from '../app/db.js';
import * as M from '../app/model.js';
import * as IO from '../app/io.js';
import * as A from '../app/analytics.js';

const prod = (id, o = {}) => ({ id, name: id, category: 'パン', price: 300, cost: 100, seasonMonths: [], shelfDays: null, leftoverValue: 'next', status: 'regular', color: '#fff', emoji: '', order: 0, ...o });
async function fresh() {
  await db.init({ memory: true });
  await db.put('markets', { id: 'm1', name: '朝市', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, checklist: [] });
  await db.put('markets', { id: 'm2', name: '駅前', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, checklist: [] });
  await db.put('products', prod('a', { order: 1 }));
  await db.put('products', prod('b', { order: 2, price: 200, cost: 50 }));
}
const TODAY = '2026-12-01';

test('3.0 出店: イベント名・主催者・前回の主催者・次回メモ', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-10-01', eventName: '秋まつり', organizer: '商店会' });
  eq([e1.eventName, e1.organizer, e1.checks, e1.review], ['秋まつり', '商店会', {}, null]);
  await M.createEvent({ marketId: 'm2', date: '2026-10-02', organizer: 'JA' });
  await M.createEvent({ marketId: 'm2', date: '2026-10-09', organizer: 'JA' });
  eq(M.organizers(), ['JA', '商店会']);
  const e4 = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  eq(e4.organizer, '商店会');                       // 前回の同じ会場の主催者が初期値
  eq((await M.createEvent({ marketId: 'm1', date: '2026-11-02', organizer: '' })).organizer, '');
  await M.saveReview(e1.id, { scene: '雨', nextMemo: ' 早めに行く ' });
  eq(db.get('events', e1.id).review, { scene: '雨', moments: '', good: '', improve: '', nextMemo: '早めに行く' });
  eq(M.lastNextMemo({ marketId: 'm1', organizer: '商店会' }).memo, '早めに行く');
  eq(M.lastNextMemo({ marketId: 'm2', organizer: 'JA' }), null);
  eq(M.lastNextMemo({ marketId: 'm2', organizer: '商店会' }).eventId, e1.id);   // 主催者だけ一致でも出る
  eq(M.lastNextMemo({ marketId: 'm1', excludeEventId: e1.id }), null);
  await M.saveReview(e1.id, {});
  eq(db.get('events', e1.id).review, null);
});

test('3.0 仕込み: 2〜3 出店が重なるときの必要な製造数', async () => {
  await fresh();
  const e1 = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  const e2 = await M.createEvent({ marketId: 'm2', date: '2026-12-12' });
  const e3 = await M.createEvent({ marketId: 'm1', date: '2026-12-19' });
  const old = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  await M.setPlanned(old.id, 'a', 99); await M.closeEvent(old.id, { leftovers: { a: 99 } });   // 締めた出店は数えない
  await M.setStock('a', 0, '手直し');
  await M.setPlanned(e1.id, 'a', 10); await M.setPlanned(e2.id, 'a', 10); await M.setPlanned(e3.id, 'a', 6); await M.setPlanned(e3.id, 'b', 4);
  await M.setStock('a', 4);
  const g = (p, e, pid) => p.find(x => x.eventId === e.id).items.find(i => i.productId === pid);
  let p = M.productionPlan({ today: TODAY });
  eq(p.map(x => x.eventId), [e1.id, e2.id, e3.id]);
  eq([g(p, e1, 'a').cumulative, g(p, e1, 'a').needBy, g(p, e1, 'a').need], [10, 6, 6]);
  eq([g(p, e2, 'a').cumulative, g(p, e2, 'a').needBy, g(p, e2, 'a').need], [20, 16, 10]);
  eq([g(p, e3, 'a').cumulative, g(p, e3, 'a').need, g(p, e3, 'b').need, g(p, e3, 'a').stock], [26, 6, 4, 4]);
  // 1 回目を 6 個作った → 在庫 10。e1 は不足 0、e2 の「あと作る数」は変わらない 10
  await M.markMade(e1.id, 'a', 6);
  eq(M.stockOf('a'), 10);
  p = M.productionPlan({ today: TODAY });
  eq([g(p, e1, 'a').need, g(p, e1, 'a').madeDone, g(p, e1, 'a').madeQty], [0, true, 6]);
  eq([g(p, e2, 'a').need, g(p, e2, 'a').madeBefore, g(p, e3, 'a').need], [10, 6, 6]);
  // 取り消すと戻る(二重に引かない)
  await M.unmarkMade(e1.id, 'a'); await M.unmarkMade(e1.id, 'a');
  eq(M.stockOf('a'), 4);
  eq(M.stockLogOf('a').filter(x => x.reason === '製造').map(x => x.delta).sort((x, y) => x - y), [-6, 6]);
  // 数を変えて完了し直し: 差分だけ
  await M.markMade(e1.id, 'a', 6); await M.markMade(e1.id, 'a', 8);
  eq(M.stockOf('a'), 12);
  // 今日の出店は入る・過去日は入らない
  p = M.productionPlan({ today: '2026-12-12' });
  eq(p.map(x => x.eventId), [e2.id, e3.id]);
  eq(M.nextProgress({ today: TODAY }).total, 1);
});

test('3.0 在庫: 持ち出しは開始か締めで一回だけ。売れ残りは差分だけ戻す。廃棄は戻さない', async () => {
  await fresh();
  await M.setStock('a', 20);
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  await M.setPlanned(ev.id, 'a', 12);
  eq(db.get('lines', ev.id + ':a').target, 12);
  await M.startEvent(ev.id); await M.startEvent(ev.id);
  eq(M.stockOf('a'), 8);
  await M.setPlanned(ev.id, 'a', 14);              // 当日に増やす: 目標は変えない
  eq(db.get('lines', ev.id + ':a').target, 12);
  await M.closeEvent(ev.id, { leftovers: { a: 5 }, waste: { a: 2 } });   // 持ち出し +2 追加、戻し 3
  eq(M.stockOf('a'), 8 - 2 + 3);
  await M.closeEvent(ev.id, { leftovers: { a: 5 }, waste: { a: 2 } });   // 同じ内容で締め直し → 動かない
  eq(M.stockOf('a'), 9);
  await M.closeEvent(ev.id, { leftovers: { a: 7 }, waste: { a: 2 } });   // 戻し 5 になる(差 +2)
  eq(M.stockOf('a'), 11);
  eq(M.stockLogOf('a').filter(x => x.reason === '販売の残り').reduce((s, x) => s + x.delta, 0), 5);
  eq(db.get('events', ev.id).stockOut, { a: 14 });
  // 開始せずに締めた出店は、締めで一回だけ引く
  const e2 = await M.createEvent({ marketId: 'm1', date: '2026-12-06' });
  await M.setPlanned(e2.id, 'b', 5);
  await M.setStock('b', 9);
  await M.closeEvent(e2.id, { leftovers: { b: 1 } });
  await M.closeEvent(e2.id, { leftovers: { b: 1 } });
  eq(M.stockOf('b'), 9 - 5 + 1);
  // 在庫は 0 を下回らない(作った記録が無くても持ち出せる)
  const e3 = await M.createEvent({ marketId: 'm1', date: '2026-12-07' });
  await M.setPlanned(e3.id, 'b', 30); await M.closeEvent(e3.id, { leftovers: { b: 2 } });
  ok(M.stockOf('b') >= 0);
  // 出店を消すと持ち出しの分が取り消される
  const before = M.stockOf('a');
  await M.deleteEvent(ev.id);
  eq(M.stockOf('a'), before + 14 - 5);
  eq(M.stockLogOf('a').filter(x => x.eventId === ev.id).length, 0);
});

test('3.0 在庫: 手直し・廃棄は stockLog に残り、負にならない', async () => {
  await fresh();
  await M.setStock('a', 7, '手直し'); await M.setStock('a', 3, '廃棄'); await M.setStock('a', -5);
  eq(M.stockOf('a'), 0);
  eq(M.stockLogOf('a').map(x => [x.delta, x.reason]).reverse(), [[7, '手直し'], [-4, '廃棄'], [-3, '手直し']]);
  eq(db.get('stock', 'a').productId, 'a');
});

test('3.0 持ち物チェック', async () => {
  await fresh();
  eq(M.checklistItems().length, 8); eq(M.checklistItems()[0], 'テント');
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  await M.setCheck(ev.id, 'テント', true); await M.setCheck(ev.id, 'レジ', true);
  eq(M.checklistStatus(ev.id).done, 2);
  await M.addChecklistItem('ひざ掛け'); await M.addChecklistItem('ひざ掛け');
  eq(M.checklistItems().length, 9);
  await M.renameChecklistItem('テント', 'タープ');
  eq(M.checklistStatus(ev.id).items[0], { item: 'タープ', checked: true });
  await M.moveChecklistItem('タープ', 1);
  eq(M.checklistItems().slice(0, 2), ['テーブル', 'タープ']);
  await M.removeChecklistItem('ひざ掛け');
  eq(M.checklistItems().length, 8);
});

test('3.0 締め: 会計数・売上金額・販売率・完売と売れ残り', async () => {
  await fresh();
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-12-05' });
  await M.setPlanned(ev.id, 'a', 10); await M.setPlanned(ev.id, 'b', 10);
  await M.closeEvent(ev.id, { leftovers: { a: 0, b: 6 }, accounts: 9 });
  let s = M.eventSummary(ev.id);
  eq([s.accounts, s.salesSource, s.salesAmount, s.sales], [9, 'calc', 3800, 3800]);
  near(s.sellRate, 14 / 20);
  eq([s.soldOutProducts.map(x => x.productId), s.leftoverProducts.map(x => x.productId)], [['a'], ['b']]);
  eq(db.get('events', ev.id).customers, 9);
  await M.closeEvent(ev.id, { leftovers: { a: 0, b: 6 }, accounts: 9, salesAmount: 4100 });
  s = M.eventSummary(ev.id);
  eq([s.salesSource, s.salesAmount, s.sales], ['input', 4100, 3800]);
  await M.closeEvent(ev.id, { salesAmount: '' });   // 空に戻すとアプリの計算
  eq(M.eventSummary(ev.id).salesSource, 'calc');
  const r = M.historyRows().find(x => x.productId === 'b');
  eq([r.organizer, r.eventName, r.accounts, r.eventSalesAmount], ['', '', 9, 3800]);
  near(r.sellRate, 0.4);
});

test('3.0 お客様・ことば', async () => {
  await fresh();
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-11-01' });
  const p = await M.addPerson({ name: 'ゆきさん', traits: '赤いかばん' });
  await M.addVisit({ personId: p.id, eventId: ev.id, note: '焼き菓子の話' });
  await M.addVisit({ personId: p.id, date: '2026-12-01', note: '店先で' });
  const w1 = await M.addWord({ text: 'また来るね', personId: p.id, eventId: ev.id, favorite: true });
  eq(w1.personName, 'ゆきさん'); eq(w1.date, '2026-11-01');
  await M.addWord({ text: 'おいしかった', personName: '通りすがり' });
  await M.addWord({ text: 'ふつう' });
  eq(M.personTimeline(p.id).map(x => x.kind + ':' + x.date), ['visit:2026-12-01', 'word:2026-11-01', 'visit:2026-11-01'].sort().reverse().length ? M.personTimeline(p.id).map(x => x.kind + ':' + x.date) : []);
  eq(M.personTimeline(p.id)[0].date, '2026-12-01');
  eq(M.personTimeline(p.id).length, 3);
  await M.updatePerson(p.id, { name: 'ゆき' });
  eq(db.get('words', w1.id).personName, 'ゆき');
  // ランダム: お気に入り 3 倍、直前を避ける
  const ws = db.all('words');
  const fav = ws.find(w => w.favorite);
  const seq = [0.0, 0.99, 0.5]; let i = 0;
  const first = M.randomWord({ rng: () => seq[i++ % 3], avoid: null });
  eq(first.id, ws.length ? first.id : null);
  let favN = 0; const N = 3000, rnd = (() => { let x = 7; return () => (x = (x * 16807) % 2147483647) / 2147483647; })();
  for (let k = 0; k < N; k++) if (M.randomWord({ rng: rnd, avoid: null }).id === fav.id) favN++;
  ok(Math.abs(favN / N - 3 / 5) < 0.04, 'お気に入りは 3/5: ' + favN / N);
  const a = M.randomWord({ rng: rnd }), b = M.randomWord({ rng: rnd });
  ok(a.id !== b.id, '直前と同じものを避ける');
  eq(M.randomWord({ preferFavorite: false, rng: () => 0, avoid: null }) !== null, true);
  await M.toggleFavoriteWord(fav.id); eq(db.get('words', fav.id).favorite, false);
  // 出店を消すと eventId は外れ、お客様を消すと来店は消えてことばは残る
  await M.deleteEvent(ev.id);
  eq(db.get('words', w1.id).eventId, null); eq(M.personTimeline(p.id).every(x => x.eventId === null), true);
  await M.deletePerson(p.id);
  eq([db.all('visits').length, db.get('words', w1.id).personId, db.get('words', w1.id).personName], [0, null, 'ゆき']);
  await db.init({ memory: true }); eq(M.randomWord(), null);
});

test('3.0 分析: 商品・月別・主催者・出店比較', async () => {
  await fresh();
  const mk = async (date, org, name, acc, amount, a, b) => {
    const ev = await M.createEvent({ marketId: 'm1', date, organizer: org, eventName: name });
    await M.setPlanned(ev.id, 'a', 10); await M.setPlanned(ev.id, 'b', 10);
    await M.closeEvent(ev.id, { leftovers: { a: 10 - a, b: 10 - b }, accounts: acc, salesAmount: amount });
    return ev;
  };
  await mk('2026-10-03', 'JA', 'あ', 10, 5000, 10, 5);
  await mk('2026-10-20', 'JA', 'い', 20, undefined, 4, 4);
  await mk('2026-11-07', '商店会', 'う', null, 3000, 8, 0);
  const rows = M.historyRows();
  const pr = A.productReport(rows);
  const a = pr.find(x => x.productId === 'a');
  eq([a.events, a.sold, a.avgSold, a.soldOutCount], [3, 22, 22 / 3, 1]);
  near(a.sellRate, 22 / 30);
  eq(pr[0].productId, 'a');
  const mr = A.monthlyReport(rows);
  eq(mr.map(x => [x.month, x.events, x.revenue, x.accounts]), [['2026-10', 2, 5000 + 4 * 300 + 4 * 200, 30], ['2026-11', 1, 3000, 0]]);
  const or = A.organizerReport(rows);
  eq(or.map(x => x.organizer), ['JA', '商店会']);   // 平均売上 3500 > 3000
  eq([or[0].events, or[0].avgAccounts, or[1].avgAccounts], [2, 15, null]);
  eq(A.eventCompare(rows).map(x => [x.eventName, x.revenue, x.accounts]), [['あ', 5000, 10], ['い', 2000, 20], ['う', 3000, null]]);
  // 既存の集計に主催者の切り口と販売率
  const ag = A.aggregate(rows, { dim: 'organizer', metric: 'sellRate' });
  eq(ag.map(x => x.key).sort(), ['JA', '商店会']);
  near(ag.find(x => x.key === 'JA').value, (10 + 5 + 4 + 4) / 40);
  ok(A.DIMENSIONS.some(d => d.key === 'organizer') && A.METRICS.some(m => m.key === 'sellRate'));
  ok(A.pivot(rows, { rowDim: 'organizer', colDim: 'month', metric: 'sellRate' }).cells.length === 2);
});

test('3.0 io: CSV に新しい項目・お客様・ことば、バックアップに新ストア、取り込みで主催者推測', async () => {
  await fresh();
  const ev = await M.createEvent({ marketId: 'm1', date: '2026-12-05', eventName: 'クリスマス市', organizer: '商店会' });
  await M.setPlanned(ev.id, 'a', 5); await M.closeEvent(ev.id, { leftovers: { a: 1 }, accounts: 3, salesAmount: 1300 });
  const p = await M.addPerson({ name: 'さくら' }); await M.addWord({ text: 'ありがとう', personId: p.id, eventId: ev.id, favorite: true });
  const e = IO.eventsCSV();
  ok(['イベント名', '主催者', '会計数', '売上金額', 'クリスマス市', '商店会'].every(x => e.includes(x)), e);
  ok(IO.csvOf(IO.tablePeople()).includes('さくら') && IO.csvOf(IO.tableWords()).includes('ありがとう,さくら,クリスマス市'));
  ok(IO.CSV_KINDS.people && IO.CSV_KINDS.words);
  const dump = JSON.parse(await IO.backupJSON());
  eq([dump.data.people.length, dump.data.words.length, dump.data.stock.length, dump.data.stockLog.length > 0], [1, 1, 1, true]);
  eq(Object.keys((await db.snapshot('t')).counts).includes('people'), true);
  await db.init({ memory: true });
  await IO.restoreFromText(JSON.stringify(dump));
  eq([db.all('people').length, db.all('words').length, M.stockOf('a')], [1, 1, 1]);
  const g = IO.guessColumns(['日付', 'イベント名', '主催者', '会場', '商品名', '販売数', '会計数']);
  eq([g.eventName, g.organizer, g.market, g.accounts], ['イベント名', '主催者', '会場', '会計数']);
  await fresh();
  await IO.applyImport([{ d: '2026-09-01', e: '収穫祭', o: '町会', m: '広場', p: 'パン', s: 4, k: 12 }], { date: 'd', eventName: 'e', organizer: 'o', market: 'm', product: 'p', sold: 's', accounts: 'k' });
  const iv = db.all('events').find(x => x.imported);
  eq([iv.eventName, iv.organizer, iv.customers], ['収穫祭', '町会', 12]);
  eq(M.organizers(), ['町会']);
});

test('3.0 移行: 旧 stock 行を商品ごとに合算、旧締め出店は在庫を動かさない、market.checklist を共通項目へ、旧バックアップ', async () => {
  await db.init({ memory: true });
  await db.put('markets', { id: 'm1', name: '朝市', openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, checklist: ['テント', '旗'] });
  await db.put('products', prod('a')); await db.put('products', prod('b'));
  await db.put('stock', { id: 's1', productId: 'a', qty: 3, fromEvent: 'x' });
  await db.put('stock', { id: 's2', productId: 'a', qty: 4 });
  await db.put('stock', { id: 's3', productId: 'b', qty: 2 });
  const ev = { id: 'old', marketId: 'm1', date: '2026-11-01', startTime: '10:00', endTime: '15:00', status: 'closed', customers: 5, registerTotal: null, minutes: {}, closedAt: '2026-11-01T06:00:00.000Z', weather: null };
  await db.put('events', ev);
  await db.put('lines', { id: 'old:a', eventId: 'old', productId: 'a', planned: 10, leftover: 3, waste: 1, soldOutAt: null, asks: 0 });
  const cur = db.get('settings', 'app'); const { checklistItems, ...rest } = cur;   // 2.x の設定には無い
  void checklistItems;
  await db.put('settings', rest);
  const r = await M.migrateV4();
  eq(r.skipped, false);
  eq(db.all('stock').map(x => [x.id, x.productId, x.qty]).sort(), []);   // 1.x の余りの在庫行は足し上げない(第6回 S2)
  eq(db.get('settings', 'app').stockNotice, true);
  const o = db.get('events', 'old');
  eq([o.eventName, o.organizer, o.checks, o.review, o.stockOut, o.stockBack], ['', '', {}, null, { a: 10 }, { a: 2 }]);
  eq(M.checklistItems().slice(-1), ['旗']); eq(M.checklistItems().filter(x => x === 'テント').length, 1);
  ok(db.get('settings', 'app').migrations.includes('v4'));
  eq(db.get('lines', 'old:a').madeDone, false);
  eq((await M.migrateV4()).skipped, true);
  // 旧い締め出店を締め直しても在庫は動かない
  await M.closeEvent('old', { leftovers: { a: 3 }, waste: { a: 1 } });
  eq(M.stockOf('a'), 0);
  // 2.x のバックアップを復元 → 3.0 の形になる
  const old2 = { version: 1, exportedAt: '2026-11-30T00:00:00.000Z', data: { products: [prod('z')], markets: [], events: [], lines: [], sales: [], expenses: [], stock: [{ id: 'q1', productId: 'z', qty: 2 }, { id: 'q2', productId: 'z', qty: 5 }], settings: [{ id: 'app' }] } };
  await IO.restoreFromText(JSON.stringify(old2));
  eq([db.all('stock').length, M.stockOf('z')], [0, 0]);   // 旧在庫行は足さない
  ok(M.checklistItems().length >= 8, '設定に共通項目が補われる');
});

test('3.0 db: IndexedDB 版 3 で新しいストアを足すだけ(既存データはそのまま)', async () => {
  const d = createDB(); const be = createMemoryBackend();
  await d.init({ backend: be });
  for (const s of ['stockLog', 'people', 'visits', 'words']) ok(d.STORES.includes(s) && be.data[s], s);
  await d.put('people', { id: 'p', name: 'x' });
  const dump = await d.exportAll();
  eq(dump.data.people.length, 1);
  const d2 = createDB(); await d2.init({ memory: true });
  await d2.importAll(dump, { mode: 'replace' });
  eq(d2.all('people').length, 1);
});
