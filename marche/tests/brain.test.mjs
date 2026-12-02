import { test, eq, ok, near } from './harness.mjs';
import { trueDemand, buildProfile, recommend, recommendAll, accuracy, targetFill } from '../app/forecast.js';
import { aggregate, pivot, topLists, monthCompare, DIMENSIONS, METRICS, availableDimensions } from '../app/analytics.js';
import { genEvents, makeRow, toAggRow, rng, PRODUCTS, MARKETS, weatherOf } from './synth.mjs';

const settings = { serviceLevelCap: 0.95 };
const salv = p => (p.leftoverValue === 'next' ? p.cost : p.leftoverValue === 'discount' ? p.discountPrice : 0);
const mm = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);

// 履歴に沿った逐次シミュレーション(推奨→持参→結果→履歴に追加)
export function simulate(seed = 7, noise = 0.2, fromDate = '2025-01-01', aggOnly = false) {
  const evs = genEvents({ seed, noise }); const r = rng(seed + 100);
  const hist = [];
  const mk = () => ({ n: 0, fill: 0, left: 0, sold: 0, profit: 0, tgt: 0 });
  const st = { rec: mk(), prev: mk() };
  for (const ev of evs) {
    const rows = [];
    for (const p of PRODUCTS) {
      const rec = recommend({ product: p, market: ev.market, event: { date: ev.date, marketId: ev.marketId }, rows: hist, markets: MARKETS, weather: weatherOf(ev), settings });
      const row = aggOnly ? toAggRow(makeRow(ev, p, rec.qty, r)) : makeRow(ev, p, rec.qty, r); row.recommended = rec.qty; rows.push(row);
      if (ev.date >= fromDate) {
        const D = ev.D[p.id];
        const lp = hist.filter(h => h.marketId === ev.marketId && h.productId === p.id).pop();
        const add = (q, s) => { const sold = Math.min(D, q), left = q - sold; s.n++; s.fill += D < q ? 1 : 0; s.left += left; s.sold += sold; s.profit += sold * (p.price - p.cost) - left * (p.cost - salv(p)); };
        add(rec.qty, st.rec); add(lp ? lp.planned : 10, st.prev); st.rec.tgt += rec.target;
      }
    }
    hist.push(...rows);
  }
  return { st, hist };
}
const SIMS = [7, 8, 9].map(s => simulate(s));
if (process.env.BRAIN_REPORT) {
  SIMS.forEach(({ st }, i) => {
    const f = s => ({ 充足率: (s.fill / s.n).toFixed(3), 平均余り: (s.left / s.n).toFixed(2), 平均売れ: (s.sold / s.n).toFixed(2), 利益: Math.round(s.profit) });
    console.log('seed', [7, 8, 9][i], '目標', (st.rec.tgt / st.rec.n).toFixed(3), 'rec', JSON.stringify(f(st.rec)), '前回同数', JSON.stringify(f(st.prev)));
  });
}
const AGG_SIMS = [7, 8, 9].map(s => simulate(s, 0.2, '2025-01-01', true));
if (process.env.BRAIN_REPORT) {
  AGG_SIMS.forEach(({ st }, i) => {
    const f = s => ({ 充足率: (s.fill / s.n).toFixed(3), 平均余り: (s.left / s.n).toFixed(2), 平均売れ: (s.sold / s.n).toFixed(2), 利益: Math.round(s.profit) });
    console.log('AGG seed', [7, 8, 9][i], '目標', (st.rec.tgt / st.rec.n).toFixed(3), 'rec', JSON.stringify(f(st.rec)), '前回同数', JSON.stringify(f(st.prev)));
  });
}
const HIST = SIMS[0].hist;
const mkt = id => MARKETS.find(m => m.id === id);
const prod = id => PRODUCTS.find(p => p.id === id);

// ---- (1) 打ち切り補正 ----
test('打ち切り補正: 売り切れ行の実需が真の需要に近づく', () => {
  const evs = genEvents({ seed: 3 }); const r = rng(5);
  const rows = evs.flatMap(ev => PRODUCTS.map(p => makeRow(ev, p, Math.round(p.base * ev.market.scale * 0.9), r)));
  const profs = {};
  for (const m of MARKETS) profs[m.id] = { o: mm(m.openTime), c: mm(m.closeTime), f: buildProfile(rows.filter(x => x.marketId === m.id), mm(m.openTime), mm(m.closeTime)) };
  const cens = rows.filter(x => x.soldOutAt);
  ok(cens.length > 100, '売り切れ行が足りない ' + cens.length);
  let eRaw = 0, eFix = 0, eUni = 0;
  for (const x of cens) {
    const p = profs[x.marketId];
    const t = trueDemand(x, { profile: p.f, open: p.o, close: p.c });
    ok(t.censored && t.demand >= x.sold && t.demand <= x.sold * 2.5 + 1e-9, '範囲');
    eRaw += Math.abs(x.sold - x.trueDemand); eFix += Math.abs(t.demand - x.trueDemand);
    eUni += Math.abs(trueDemand(x, { open: p.o, close: p.c }).demand - x.trueDemand);
  }
  ok(eFix < eRaw * 0.7, `補正あり ${eFix} 補正なし ${eRaw}`);
  ok(eFix < eUni, `時間帯プロファイル ${eFix} は一様 ${eUni} より小さい`);
  // 売り切れていなければそのまま
  const free = rows.find(x => !x.soldOutAt);
  eq(trueDemand(free).demand, free.sold); eq(trueDemand(free).censored, false);
});
test('打ち切り補正: asks が下限・上限は sold×1.6(過去の完売でない回の最大があればそれも許す)', () => {
  const row = { sold: 10, asks: 6, planned: 10, leftover: 0, soldOutAt: '2025-05-03T10:20:00', hours: 5, salesTimes: ['2025-05-03T10:05:00'] };
  const t = trueDemand(row, { open: 600, close: 900 });
  ok(t.demand >= 16, 'sold+asks 以上 ' + t.demand);
  ok(t.demand <= 25 + 1e-9, '上限 ' + t.demand);
  eq(trueDemand({ ...row, soldOutAt: '2025-05-03T14:59:00', asks: 0 }, { open: 600, close: 900 }).demand <= 10.5, true);
});

test('時間帯プロファイル: 会場の時刻つき記録 → 無ければ全体 → 無ければ一様', () => {
  const o = mm('10:00'), c = mm('15:00');
  const t = h => new Date(2026, 4, 3, h, 0).toISOString();
  const withTimes = (id, hs) => ({ marketId: id, salesTimes: hs.map(t) });
  // 会場 A だけ時刻つき(午前に偏り)。B はゼロ
  const rows = [withTimes('A', Array(40).fill(10)), { marketId: 'B', salesTimes: [] }];
  const G = buildProfile(rows, 0, 0, r => [o, c]);
  ok(G.n === 40);
  ok(G(0.3) > 0.6, '全体の偏りが出る ' + G(0.3));
  eq(buildProfile([{ marketId: 'B', salesTimes: [] }], o, c).n, 0);
});
test('打ち切り補正: 時刻つき記録ゼロで売り切れ時刻だけ → 一様に伸ばす(開場10〜閉場15、12:30 完売 = 半分)', () => {
  const row = { sold: 10, planned: 10, leftover: 0, asks: 0, hours: 5, soldOutAt: new Date(2026, 4, 3, 12, 30).toISOString(), salesTimes: [], hasTimes: false };
  const d = trueDemand(row, { open: 600, close: 900 });
  eq(d.censored, true); near(d.demand, 16, 0.5);   // share=0.5 だが上限 sold×1.6
  // recommend 経由(rows に時刻つき記録なし)でも落ちずに数が出る
  const mk = (d2, planned, sold, out) => ({ eventId: 'e' + d2, date: d2, marketId: 'm', productId: 'p', planned, sold, soldIncludingSets: sold, leftover: planned - sold, soldOutAt: out || null, asks: 0, hours: 5, salesTimes: [], hasTimes: false, category: 'x', price: 300, cost: 100 });
  const rows = [mk('2026-09-06', 10, 10, new Date(2026, 8, 6, 12, 30).toISOString()), mk('2026-09-20', 10, 8), mk('2026-10-04', 10, 10, new Date(2026, 9, 4, 13, 0).toISOString())];
  const r = recommend({ product: { id: 'p', price: 300, cost: 100, category: 'x' }, market: { id: 'm', openTime: '10:00', closeTime: '15:00' }, event: { date: '2026-11-01', marketId: 'm' }, rows, markets: [], weather: null, settings });
  ok(r.qty >= 10 && r.qty <= 20, '推奨 ' + r.qty);
});

// ---- (2) 逐次シミュレーション ----
test('逐次: 充足率が目標の ±10pt、余りは前回と同数より少ない', () => {
  for (const { st } of SIMS) {
    const fill = st.rec.fill / st.rec.n, tgt = st.rec.tgt / st.rec.n;
    ok(Math.abs(fill - tgt) <= 0.10, `充足率 ${fill} 目標 ${tgt}`);
    ok(st.rec.left < st.prev.left, `余り 推奨 ${st.rec.left / st.rec.n} 前回同数 ${st.prev.left / st.prev.n}`);
    ok(st.rec.profit > st.prev.profit, '利益も前回同数より上');
  }
});

test('逐次(まとめ販売+売り切れ時刻だけ): 時刻つき記録ゼロでも充足率は目標の ±12pt、余り・利益は前回同数より良い', () => {
  for (const { st, hist } of AGG_SIMS) {
    ok(hist.every(r => !r.salesTimes.length && r.hasTimes === false));
    const fill = st.rec.fill / st.rec.n, tgt = st.rec.tgt / st.rec.n;
    ok(Math.abs(fill - tgt) <= 0.12, `充足率 ${fill} 目標 ${tgt}`);
    ok(st.rec.left < st.prev.left, '余り');
    ok(st.rec.profit > st.prev.profit, '利益');
  }
});

// ---- (3) 新しいマルシェ ----
test('新しいマルシェは似た会場から(fromSimilar)', () => {
  const mD = { id: 'mD', name: '新しい市', indoor: false, openTime: '10:00', closeTime: '15:00' };
  const rec = recommend({ product: prod('p1'), market: mD, event: { date: '2026-04-11', marketId: 'mD' }, rows: HIST, markets: [...MARKETS, mD], weather: { label: 'くもり', tMax: 18, precip: 0 }, settings });
  eq(rec.fromSimilar, true); eq(rec.confidence, 'low');
  ok(rec.qty > 5 && rec.qty < 60, 'qty ' + rec.qty);
  ok(/似た|初めて/.test(rec.reason), rec.reason);
  const known = recommend({ product: prod('p1'), market: mkt('mA'), event: { date: '2026-04-11', marketId: 'mA' }, rows: HIST, markets: MARKETS, weather: { label: 'くもり', tMax: 18, precip: 0 }, settings });
  eq(known.fromSimilar, false); eq(known.confidence, 'high');
});
test('履歴ゼロの商品: 同カテゴリ平均 → なければ仮の数', () => {
  const sameCat = { id: 'pn', name: '新パン', category: 'パン', price: 350, cost: 140, seasonMonths: [], leftoverValue: 'waste', status: 'regular' };
  const a = recommend({ product: sameCat, market: mkt('mA'), event: { date: '2026-04-11' }, rows: HIST, markets: MARKETS, settings });
  eq(a.fromSimilar, true); ok(a.base > 0 && a.confidence === 'low');
  const none = { ...sameCat, id: 'pz', category: '雑貨' };
  const b = recommend({ product: none, market: mkt('mA'), event: { date: '2026-04-11' }, rows: HIST, markets: MARKETS, settings });
  eq(b.base, null); eq(b.qty, 10); eq(b.confidence, 'low'); ok(b.reason.includes('仮の数'));
  // 旬の初期値: 旬 ×1.15 / 旬はずれ ×0.7
  const inS = recommend({ product: { ...none, seasonMonths: [4] }, market: mkt('mA'), event: { date: '2026-04-11' }, rows: HIST, markets: MARKETS, settings });
  const outS = recommend({ product: { ...none, seasonMonths: [10] }, market: mkt('mA'), event: { date: '2026-04-11' }, rows: HIST, markets: MARKETS, settings });
  ok(inS.qty > b.qty && outS.qty < b.qty, `${inS.qty} ${b.qty} ${outS.qty}`);
  eq(inS.factors[0].mult, 1.15); eq(outS.factors[0].mult, 0.7);
});

// ---- (4) 雨 ----
test('雨予報で数が減る・理由に出る', () => {
  const base = { product: prod('p2'), market: mkt('mA'), event: { date: '2026-05-09', marketId: 'mA' }, rows: HIST, markets: MARKETS, settings };
  const dry = recommend({ ...base, weather: { label: 'くもり', tMax: 22, precip: 0 } });
  const wet = recommend({ ...base, weather: { label: '雨', tMax: 22, precip: 8 } });
  ok(wet.qty < dry.qty, `${wet.qty} < ${dry.qty}`);
  const f = wet.factors.find(x => x.label === '雨予報');
  ok(f && f.mult < 0.9 && f.mult > 0.6, JSON.stringify(wet.factors));
  ok(wet.reason.includes('雨予報') && wet.reason.includes('推奨 ' + wet.qty + ' 個'), wet.reason);
  ok(wet.factors.every(x => Math.abs(x.mult - 1) > 0.03), '±3% 以内は省く');
});

// ---- (5) 目標分位 ----
test('当日廃棄の商品は日持ち商品より目標が低い', () => {
  const t1 = targetFill(prod('p1'), settings), t2 = targetFill(prod('p2'), settings);
  ok(t1 < t2, `${t1} ${t2}`); near(t1, 0.7, 1e-9); near(t2, 0.85, 1e-9);   // 3.1: 捨てる 0.7 / 次も売れる 0.85 の決まった値
  const base = { market: mkt('mA'), event: { date: '2026-05-09', marketId: 'mA' }, rows: HIST, markets: MARKETS, settings };
  const a = recommend({ ...base, product: { ...prod('p2'), leftoverValue: 'waste' } });
  const b = recommend({ ...base, product: prod('p2') });
  ok(a.target < b.target && a.qty <= b.qty, `${a.qty} ${b.qty}`);
  const all = recommendAll({ ...base, products: PRODUCTS });
  eq(all.length, 8); ok(all.every(x => x.qty >= 1 && typeof x.reason === 'string'));
  // 上限
  eq(targetFill({ price: 100, cost: 99, leftoverValue: 'waste' }, { serviceLevelCap: 0.6 }), 0.6);   // 上限
  eq(targetFill({ price: 100, cost: 0, leftoverValue: 'discount' }, {}), 0.7);
});
test('reason は人が読む1行', () => {
  const rec = recommend({ product: prod('p1'), market: mkt('mA'), event: { date: '2026-05-09', marketId: 'mA' }, rows: HIST, markets: MARKETS, weather: { label: '雨', tMax: 20, precip: 5 }, settings });
  ok(/^前回 .*→ 推奨 \d+ 個$/.test(rec.reason) && !rec.reason.includes('\n'), rec.reason);
});
test('accuracy: 推奨と実需のずれ', () => {
  const acc = accuracy(HIST);
  eq(acc.length, 8);
  for (const a of acc) { ok(a.n > 50 && a.mae >= 0 && a.over >= 0 && a.short >= 0, JSON.stringify(a)); ok(Math.abs(a.meanError) < a.mae + 1e-9); }
  eq(accuracy(HIST.map(r => ({ ...r, recommended: undefined }))).length, 0);
});

// ---- (6) analytics ----
const nEvents = new Set(HIST.map(r => r.eventId)).size;
test('analytics: 全 dim × metric が落ちない', () => {
  for (const d of DIMENSIONS) for (const m of METRICS) {
    const out = aggregate(HIST, { dim: d.key, metric: m.key });
    ok(out.length > 0, d.key); ok(out.every(o => Number.isFinite(o.value) && typeof o.label === 'string' && o.events > 0), d.key + m.key);
  }
  eq(aggregate([], { dim: 'season', metric: 'revenue' }), []);
});
test('analytics: 出店単位の指標は商品行で重複しない', () => {
  const ev = aggregate(HIST, { dim: 'season', metric: 'events' });
  eq(ev.reduce((a, o) => a + o.events, 0), nEvents); eq(ev.reduce((a, o) => a + o.value, 0), nEvents);
  const cust = aggregate(HIST, { dim: 'market', metric: 'customers' }).reduce((a, o) => a + o.value, 0);
  const uniq = new Map(HIST.map(r => [r.eventId, r.customers])); 
  eq(cust, [...uniq.values()].reduce((a, b) => a + b, 0));
  const rev = aggregate(HIST, { dim: 'market', metric: 'revenue' }).reduce((a, o) => a + o.value, 0);
  eq(rev, HIST.reduce((a, r) => a + r.revenue, 0));
  const pc = aggregate(HIST.filter(r => r.marketId === 'mA'), { dim: 'market', metric: 'perCustomer' })[0].value;
  const evA = new Set(HIST.filter(r => r.marketId === 'mA').map(r => r.eventId));
  near(pc, Math.round(HIST.filter(r => r.marketId === 'mA').reduce((a, r) => a + r.revenue, 0) / [...evA].reduce((a, e) => a + uniq.get(e), 0)), 1);
  const ph = aggregate(HIST.filter(r => r.marketId === 'mA'), { dim: 'market', metric: 'perHour' })[0].value;
  const profitA = HIST.filter(r => r.marketId === 'mA').reduce((a, r) => a + r.profit, 0) - evA.size * 1000;
  near(ph, profitA / (evA.size * 5), 1);
});
test('analytics: 参考値・並び順・ラベル', () => {
  const small = aggregate(HIST, { dim: 'weather', metric: 'revenue', filter: { marketId: 'mA', from: '2025-03-01', to: '2025-03-31' } });
  ok(small.length > 0 && small.every(o => o.events < 3 && o.note === '参考値'), JSON.stringify(small.map(o => o.events)));
  const big = aggregate(HIST, { dim: 'season', metric: 'revenue' });
  ok(big.every(o => o.events >= 3 && !o.note));
  eq(big.map(o => o.label), ['春', '夏', '秋', '冬']);
  eq(aggregate(HIST, { dim: 'month', metric: 'items' }).map(o => o.key), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  eq(aggregate(HIST, { dim: 'weekday', metric: 'items' }).map(o => o.key).slice().sort(), aggregate(HIST, { dim: 'weekday', metric: 'items' }).map(o => o.key).slice().sort());
  const hours = aggregate(HIST, { dim: 'hour', metric: 'items' }).map(o => o.key);
  eq(hours, hours.slice().sort((a, b) => a - b)); ok(aggregate(HIST, { dim: 'hour', metric: 'items' })[0].label.endsWith('時台'));
  const tb = aggregate(HIST, { dim: 'tempBand', metric: 'revenue' }).map(o => o.label);
  const order = ['〜10℃', '10〜20℃', '20〜25℃', '25〜30℃', '30℃〜'];
  eq(tb, order.filter(x => tb.includes(x)));
  const byP = aggregate(HIST, { dim: 'product', metric: 'revenue', names: { products: { p1: '食パン' } } });
  ok(byP.every((o, i) => i === 0 || byP[i - 1].value >= o.value)); ok(byP.some(o => o.label === '食パン'));
  const byM = aggregate(HIST, { dim: 'market', metric: 'revenue', names: { markets: { mB: '市民ホール市' } } });
  ok(byM.find(o => o.key === 'mB').label === '市民ホール市');
  eq(aggregate(HIST, { dim: 'product', metric: 'items', filter: { productId: 'p1' } }).length, 1);
  // 時間帯の売れた数の合計 = 全売上件数
  eq(aggregate(HIST, { dim: 'hour', metric: 'items' }).reduce((a, o) => a + o.value, 0), HIST.reduce((a, r) => a + r.salesTimes.length, 0));
  ok(aggregate(HIST, { dim: 'weather', metric: 'revenue' }).some(o => o.label === '雨'));
});

// ---- (7) pivot / topLists ----
test('pivot と topLists と monthCompare', () => {
  const pv = pivot(HIST, { rowDim: 'season', colDim: 'market', metric: 'revenue', names: { markets: { mA: 'A' } } });
  eq(pv.rows.map(r => r.label), ['春', '夏', '秋', '冬']); eq(pv.cols.length, 3);
  eq(pv.cells.length, 4); ok(pv.cells.every(r => r.length === 3 && r.every(v => v > 0)));
  near(pv.cells.flat().reduce((a, b) => a + b, 0), HIST.reduce((a, r) => a + r.revenue, 0), 1e-6);
  ok(pv.cols.some(c => c.label === 'A'));
  const pe = pivot(HIST, { rowDim: 'weekday', colDim: 'weather', metric: 'events' });
  eq(pe.events.flat().reduce((a, b) => a + b, 0) >= nEvents, true);
  // 作為的な行で topLists
  const mk = (pid, o) => ({ eventId: 'x' + Math.random(), date: '2026-01-01', productId: pid, category: 'c', price: 500, cost: 200, planned: 20, sold: 10, leftover: 10, waste: 10, soldOutAt: null, asks: 0, revenue: 5000, profit: 3000, salesTimes: [], ...o });
  const rows = [];
  for (let i = 0; i < 4; i++) {
    rows.push(mk('over', {}), mk('short', { sold: 20, leftover: 0, waste: 0, soldOutAt: '2026-01-01T11:00:00', asks: 3, revenue: 10000, profit: 6000 }), mk('best', { sold: 20, leftover: 0, waste: 0, revenue: 10000, profit: 9000 }));
  }
  const tl = topLists(rows);
  eq(tl.overPacked[0].productId, 'over'); eq(tl.short[0].productId, 'short'); eq(tl.best[0].productId, 'best');
  ok(tl.overPacked.length <= 3 && tl.short.length <= 3);
  const real = topLists(HIST); ok(real.best.length === 3 && real.overPacked.length === 3 && real.short.length === 3);
  const mc = monthCompare(HIST, '2025-06');
  ok(mc.thisMonth.revenue > 0 && mc.lastYearSameMonth.revenue > 0 && Math.abs(mc.ratio - mc.thisMonth.revenue / mc.lastYearSameMonth.revenue) < 1e-9);
  eq(monthCompare(HIST, '2024-06').ratio, null);
});

test('availableDimensions: hasTimes の行が無ければ時間帯を外す', () => {
  ok(availableDimensions([{ hasTimes: true }]).some(d => d.key === 'hour'));
  ok(!availableDimensions([{ hasTimes: false }, {}]).some(d => d.key === 'hour'));
  eq(availableDimensions([]).length, DIMENSIONS.length - 1);
});
test('客数・客単価は customers のある出店だけで計算し、件数が少なければ参考値', () => {
  const mk = (id, customers, revenue) => ({ eventId: id, date: '2026-01-01', productId: 'p', category: 'c', season: 'winter', price: 100, cost: 50, planned: 10, sold: 5, leftover: 5, waste: 0, soldOutAt: null, asks: 0, revenue, profit: revenue / 2, customers, hours: 5, salesTimes: [], hasTimes: false });
  const rows = [mk('a', 10, 1000), mk('b', null, 5000), mk('c', 20, 2000)];
  const pc = aggregate(rows, { dim: 'season', metric: 'perCustomer' })[0];
  eq([pc.value, pc.customerEvents, pc.note], [100, 2, '参考値']);
  eq(aggregate(rows, { dim: 'season', metric: 'customers' })[0].value, 30);
  eq(aggregate(rows, { dim: 'hour', metric: 'items' }), []);
});
