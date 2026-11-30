// 持参数の推奨(純関数)。DOM・保存に触れない。
import { seasonOf, dayType, tempBand, daysBetween } from './util.js';

const DEFAULT_SEASONS = { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] };
const MAX_STRETCH = 1.6;      // 実需の伸ばしすぎ防止(売れた数の倍率。過去の完売でない回の最大売れ数があればそちらも許す)
const HALF_LIFE = 3;          // 回
const SHRINK_K = 5;           // n/(n+5)
const DEFAULT_CV = 0.35;
const DAY_HALF_LIFE = 60;     // 日(新しさの重みに掛ける)
const SEASON_IN = 1.15, SEASON_OUT = 0.7;
const DAYTYPE_LABEL = { weekday: '平日', saturday: '土曜', sunday_holiday: '日祝' };
const SEASON_JA = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

// ---------- 小道具 ----------
const mins = iso => {                       // 'HH:MM' はそのまま、日時の ISO は new Date のローカル時刻(Z 付きも日本時間に)
  if (!iso) return null;
  const s = String(iso);
  const hm = s.match(/^(\d{1,2}):(\d{2})/);
  if (hm) return (+hm[1]) * 60 + (+hm[2]);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() * 60 + d.getMinutes();
};
const hhmm = iso => { const m = mins(iso); return m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const round1 = x => Math.round(x * 10) / 10;
const round2 = x => Math.round(x * 100) / 100;

// 標準正規分布の逆関数(Acklam)
export function normInv(p) {
  p = clamp(p, 1e-6, 1 - 1e-6);
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

// ---------- 時間帯プロファイル ----------
const BINS = 10;
// 開場〜閉場を 0..1 としたときの累積の売れ方。salesTimes が足りなければ一様。
// oc: 行ごとの [開場, 閉場](全体のプロファイルで会場ごとの時間を割合にそろえるとき)
export function buildProfile(rows, open, close, oc) {
  const h = new Array(BINS).fill(0);
  let n = 0;
  for (const r of rows) {
    const [o, c] = oc ? oc(r) : [open, close];
    const span = c - o;
    if (!(span > 0)) continue;
    for (const t of (r.salesTimes || [])) {
      const m = mins(t); if (m == null) continue;
      h[clamp(Math.floor((m - o) / span * BINS), 0, BINS - 1)]++; n++;
    }
  }
  // 一様な事前分布を少し足して滑らかに(サンプルが少ないと一様に近づく)
  const prior = 20 / BINS;
  const w = h.map(x => x + prior), tot = w.reduce((a, b) => a + b, 0);
  const cum = [0]; for (let i = 0; i < BINS; i++) cum.push(cum[i] + w[i] / tot);
  const f = frac => { frac = clamp(frac, 0, 1); const x = frac * BINS, i = Math.min(BINS - 1, Math.floor(x)); return cum[i] + (cum[i + 1] - cum[i]) * (x - i); };
  f.n = n;
  return f;
}

const uniformProfile = frac => clamp(frac, 0, 1);

// ---------- 実需 ----------
// opts: {profile, open, close} 分。無ければ一様・売った時刻から推定。
const isSoldOut = row => {
  const sold = Math.max(0, +(row.soldIncludingSets ?? row.sold) || 0);
  return !!row.soldOutAt || (row.leftover === 0 && (row.planned || 0) > 0 && sold > 0);
};
const soldOf = row => Math.max(0, +(row.soldIncludingSets ?? row.sold) || 0);
export function trueDemand(row, opts = {}) {
  const sold = soldOf(row), asks = Math.max(0, +row.asks || 0);
  const soldOut = isSoldOut(row);
  if (!soldOut) return { demand: sold, censored: false, note: '売れ残りあり・そのまま' };
  const floor = sold + asks;
  const tOut = mins(row.soldOutAt);
  if (tOut == null) {
    const d = Math.max(floor, Math.round(sold * 1.15));
    return { demand: d, censored: true, note: '完売(時刻なし)・1.15倍' };
  }
  const times = (row.salesTimes || []).map(mins).filter(x => x != null);
  let open = opts.open, close = opts.close;
  if (open == null) open = times.length ? Math.min(...times) : 10 * 60;
  if (close == null) close = open + Math.max(1, (row.hours || 5)) * 60;
  if (close <= open) close = open + 300;
  const prof = opts.profile || uniformProfile;
  const frac = clamp((tOut - open) / (close - open), 0, 1);
  const share = Math.max(0.12, prof(frac));
  let d = sold / share;
  d = Math.min(d, Math.max(sold * MAX_STRETCH, +opts.pastMax || 0));
  d = Math.max(d, floor);
  d = Math.round(d * 10) / 10;
  return { demand: d, censored: true, note: `${hhmm(row.soldOutAt)}完売・閉場まで伸ばした(通常その時点で${Math.round(share * 100)}%)` };
}

// ---------- 全履歴からの文脈(キャッシュ) ----------
const CTX = new WeakMap();
function marketTimes(m) {
  const o = mins(m && m.openTime), c = mins(m && m.closeTime);
  return (o != null && c != null && c > o) ? [o, c] : [null, null];
}
// 売れた数がわからないまま締めた行(残り未入力)は学習に入れない。同じ rows には同じ結果を返す(キャッシュを効かせる)
const CLEAN = new WeakMap();
function learnable(rows) {
  if (!rows.some(r => r.unknownSold)) return rows;
  let c = CLEAN.get(rows);
  if (!c || c.n !== rows.length) { c = { n: rows.length, v: rows.filter(r => !r.unknownSold) }; CLEAN.set(rows, c); }
  return c.v;
}
function getCtx(rows, markets) {
  const key = rows;
  const hit = CTX.get(key);
  if (hit && hit.nrows === rows.length && hit.markets === markets) return hit;
  const mk = new Map((markets || []).map(m => [m.id, m]));
  // 時間帯プロファイル(マルシェごと)
  const byMarket = new Map();
  for (const r of rows) { if (!byMarket.has(r.marketId)) byMarket.set(r.marketId, []); byMarket.get(r.marketId).push(r); }
  const profiles = new Map();
  // 全体の時間帯プロファイル(その会場に時刻つき記録が無いときの代わり)。会場ごとの開場〜閉場の割合でそろえる
  const ocOf = r => { const [o, c] = marketTimes(mk.get(r.marketId)); return o != null ? [o, c] : [10 * 60, 10 * 60 + Math.max(1, r.hours || 5) * 60]; };
  const globalF = buildProfile(rows, 0, 0, ocOf);
  for (const [id, rs] of byMarket) {
    let [o, c] = marketTimes(mk.get(id));
    if (o == null) { // 売上時刻の最小〜最大から推定
      const ts = rs.flatMap(r => (r.salesTimes || []).map(mins)).filter(x => x != null);
      if (ts.length) { o = Math.floor(Math.min(...ts) / 60) * 60; c = Math.ceil((Math.max(...ts) + 1) / 60) * 60; if (c <= o) c = o + 300; }
      else { o = 10 * 60; c = 15 * 60; }
    }
    // プロファイル = その会場の時刻つき記録 → 無ければ全体 → それも無ければ一様
    const own = buildProfile(rs, o, c);
    profiles.set(id, { open: o, close: c, f: own.n > 0 ? own : (globalF.n > 0 ? globalF : uniformProfile) });
  }
  const dem = new Map(); // row -> demand
  // 同じ会場・商品の、その回より前の「完売でない回」の最大売れ数(実需の伸ばしの上限に使う)
  const pastMax = new Map();
  const grp = new Map();
  for (const r of rows) { const k = r.productId + '|' + r.marketId; if (!grp.has(k)) grp.set(k, []); grp.get(k).push(r); }
  for (const rs of grp.values()) {
    let mx = 0;
    for (const r of rs.slice().sort((a, b) => (dateKey(a) < dateKey(b) ? -1 : dateKey(a) > dateKey(b) ? 1 : 0))) {
      pastMax.set(r, mx);
      if (!isSoldOut(r)) mx = Math.max(mx, soldOf(r));
    }
  }
  for (const r of rows) {
    const p = profiles.get(r.marketId);
    const t = trueDemand(r, { profile: p && p.f, open: p && p.open, close: p && p.close, pastMax: pastMax.get(r) || 0 });
    dem.set(r, t);
  }
  // 商品ごと・マルシェごとの文脈
  const byProduct = new Map();
  for (const r of rows) { if (!byProduct.has(r.productId)) byProduct.set(r.productId, []); byProduct.get(r.productId).push(r); }
  // 会場の規模指数: 商品ごとの平均実需に対する比の平均
  const pMean = new Map();
  for (const [pid, rs] of byProduct) pMean.set(pid, rs.reduce((a, r) => a + dem.get(r).demand, 0) / rs.length);
  const idxAcc = new Map();
  for (const r of rows) {
    const pm = pMean.get(r.productId); if (!(pm > 0)) continue;
    const a = idxAcc.get(r.marketId) || { s: 0, n: 0 }; a.s += dem.get(r).demand / pm; a.n++; idxAcc.set(r.marketId, a);
  }
  const mIdx = new Map([...idxAcc].map(([k, a]) => [k, a.s / a.n]));
  // 会場の特徴
  const mProf = new Map();
  for (const [id, rs] of byMarket) {
    const m = mk.get(id) || {};
    const crowds = rs.map(r => r.crowd).filter(x => x != null);
    const hrs = rs.map(r => r.hours).filter(x => x > 0);
    const [o, c] = marketTimes(m);
    mProf.set(id, {
      indoor: m.indoor != null ? !!m.indoor : (rs[0].indoor != null ? !!rs[0].indoor : null),
      hours: o != null ? (c - o) / 60 : (hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : 5),
      crowd: crowds.length ? crowds.reduce((a, b) => a + b, 0) / crowds.length : null,
    });
  }
  const ctx = { nrows: rows.length, markets, mk, profiles, dem, byProduct, byMarket, mIdx, mProf, learned: new Map() };
  CTX.set(key, ctx);
  return ctx;
}

// ---------- 倍率の学習 ----------
// 行から各次元のレベルを取り出す
function levelsOfRow(r, product, seasons) {
  const L = {
    weather: r.weatherLabel || null,
    tempBand: r.tMax != null ? tempBand(r.tMax) : null,
    dayType: r.dayType || null,
    season: r.season || null,
  };
  if (product && product.seasonMonths && product.seasonMonths.length) L.shun = product.seasonMonths.includes(r.month) ? 'in' : 'out';
  return L;
}
const DIMS = ['weather', 'tempBand', 'dayType', 'season', 'shun'];
const shrink = (ratio, n, center = 1) => center + (ratio - center) * (n / (n + SHRINK_K));

function learn(ctx, product, rs) {
  const ck = product.id + '|' + (product.seasonMonths || []).join(',');
  const hit = ctx.learned.get(ck);
  if (hit) return hit;
  const dem = rs.map(r => ctx.dem.get(r).demand);
  const lv = rs.map(r => levelsOfRow(r, product));
  const f = {}; for (const d of DIMS) f[d] = new Map();
  // 旬の事前値
  f.shun.set('in', SEASON_IN); f.shun.set('out', SEASON_OUT);
  const getF = (d, l) => (l == null ? 1 : (f[d].get(l) ?? 1));
  const mkt = new Map();
  const mOf = i => mkt.get(rs[i].marketId) ?? 1;
  const prod = (i, skip) => DIMS.reduce((a, d) => a * (d === skip ? 1 : getF(d, lv[i][d])), 1);
  for (let it = 0; it < 4; it++) {
    // 会場の水準
    const acc = new Map();
    rs.forEach((r, i) => { const a = acc.get(r.marketId) || { s: 0, n: 0 }; a.s += dem[i] / prod(i); a.n++; acc.set(r.marketId, a); });
    for (const [k, a] of acc) mkt.set(k, Math.max(0.01, a.s / a.n));
    for (const d of DIMS) {
      const lacc = new Map();
      rs.forEach((r, i) => {
        const l = lv[i][d]; if (l == null) return;
        const a = lacc.get(l) || { s: 0, n: 0 }; a.s += dem[i] / (mOf(i) * prod(i, d)); a.n++; lacc.set(l, a);
      });
      for (const [l, a] of lacc) {
        const ratio = a.s / a.n;
        const center = d === 'shun' ? (l === 'in' ? SEASON_IN : SEASON_OUT) : 1;
        f[d].set(l, shrink(ratio, a.n, center));
      }
      // 旬以外は平均が 1 になるよう正規化(水準は会場に任せる)
      if (d !== 'shun' && lacc.size) {
        let tw = 0, ts = 0; for (const [l, a] of lacc) { tw += a.n; ts += a.n * f[d].get(l); }
        const g = ts / tw; if (g > 0) for (const l of lacc.keys()) f[d].set(l, f[d].get(l) / g);
      }
    }
  }
  const res = { f, lv, getF, prod: i => prod(i), n: rs.length };
  ctx.learned.set(ck, res);
  return res;
}

// ---------- 推奨 ----------
export function targetFill(product, settings) {
  const cap = (settings && settings.serviceLevelCap) || 0.95;
  const p = +product.price || 0, c = +product.cost || 0;
  const lv = product.leftoverValue || 'waste';
  const salv = lv === 'next' ? c : lv === 'discount' ? (+product.discountPrice || 0) : 0;
  const denom = p - salv;
  const t = denom > 0 ? (p - c) / denom : 0.5;
  return clamp(t, 0.05, cap);
}

// items: [{date, day, v}] → 新しい回ほど重い(半減期 3 回)×日数の減衰(半減期 60 日)。
// target(日付)があるときは、前年の同じ時期(±1 か月)の記録は日数で薄めすぎない。
function recencyMean(items, target) {
  const s = items.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  let sw = 0, sv = 0, newerLeft = false;   // newerLeft: これより新しい「完売でなく余りのある回」がある
  s.forEach((x, k) => {
    let w = Math.pow(0.5, k / HALF_LIFE);
    if (x.censored && newerLeft) w *= 0.5;   // 完売の回のあとに余った回が来たら、その完売の回は軽く
    if (!x.censored && x.left) newerLeft = true;
    if (target && x.day) {
      const gap = Math.abs(daysBetween(x.day, target));
      let dw = Math.pow(0.5, gap / DAY_HALF_LIFE);
      if (gap > 300 && Math.abs(gap - 365) <= 45) dw = Math.max(dw, 0.5);
      w *= dw;
    }
    sw += w; sv += w * x.v;
  });
  return sw ? sv / sw : 0;
}
const GROW_CAP = 1.5, GROW_MIN_ADD = 3;
const dateKey = r => r.date + '|' + r.eventId;
const itemOf = (r, v, ctx) => ({ date: dateKey(r), day: r.date, v, censored: !!(ctx && ctx.dem.get(r).censored), left: (+r.leftover || 0) > 0 });

function similarity(a, b) {
  if (!a || !b) return 0.5;
  let s = 1;
  if (a.indoor != null && b.indoor != null) s *= a.indoor === b.indoor ? 1 : 0.5;
  s *= 1 / (1 + Math.abs(a.hours - b.hours) / 3);
  if (a.crowd != null && b.crowd != null) s *= 1 / (1 + Math.abs(a.crowd - b.crowd) / 2);
  return s;
}

const place0 = (r, nSame) => (nSame ? '' : '他会場で');

function weatherInfo(weather) {
  if (!weather) return null;
  return { label: weather.label || null, tMax: weather.tMax ?? null, precip: weather.precip ?? null };
}

export function recommend(input) {
  const { product, market, event, markets = [], weather, settings = {} } = input;
  const rows = learnable(input.rows || []);
  const seasons = settings.seasons || DEFAULT_SEASONS;
  const date = (event && event.date) || input.date || null;
  const marketId = (market && market.id) || (event && event.marketId) || null;
  const ctx = getCtx(rows, markets.length ? markets : (market ? [market] : []));
  if (market && !ctx.mk.has(market.id)) ctx.mk.set(market.id, market);
  const target = targetFill(product, settings);
  const z = normInv(target);
  const prows = (ctx.byProduct.get(product.id) || []);
  const month = date ? +date.slice(5, 7) : null;

  // 今日の条件
  const w = weatherInfo(weather) || (event && event.weather ? weatherInfo(event.weather) : null);
  const today = {
    weather: w && w.label ? w.label : null,
    tempBand: w && w.tMax != null ? tempBand(w.tMax) : null,
    dayType: date ? dayType(date) : null,
    season: date ? seasonOf(date, seasons) : null,
  };
  const hasShun = product.seasonMonths && product.seasonMonths.length && month;
  if (hasShun) today.shun = product.seasonMonths.includes(month) ? 'in' : 'out';

  const factorDefs = [];
  let L = null;
  if (prows.length) L = learn(ctx, product, prows);
  const todayF = d => {
    const l = today[d]; if (l == null) return 1;
    if (L) return L.getF(d, l);
    if (d === 'shun') return l === 'in' ? SEASON_IN : SEASON_OUT;
    return 1;
  };
  const labelOf = (d, l) => {
    if (d === 'weather') return (weather ? l + '予報' : l);
    if (d === 'tempBand') return '気温 ' + l;
    if (d === 'dayType') return DAYTYPE_LABEL[l] || l;
    if (d === 'season') return SEASON_JA[l] || l;
    return l === 'in' ? '旬' : '旬はずれ';
  };
  let mult = 1;
  const factors = [];
  for (const d of DIMS) {
    const m = todayF(d); mult *= m;
    if (today[d] != null && Math.abs(m - 1) > 0.03) factors.push({ label: labelOf(d, today[d]), mult: round2(m) });
  }

  // 基本数(要因を取り除いた水準)
  let capMax = 0, lastRow = null, zeroTwice = false, capRow = null, base = null, fromSimilar = false, nSame = 0, confidence = 'low', prevText = '', cv = DEFAULT_CV, basis = '';
  if (prows.length) {
    // 行ごとの正規化値(indexOf を避けて一度だけ作る)
    const nv = new Map(); prows.forEach((r, i) => nv.set(r, ctx.dem.get(r).demand / L.prod(i)));
    const same = prows.filter(r => r.marketId === marketId);
    nSame = same.length;
    const baseSame = nSame ? recencyMean(same.map(r => itemOf(r, nv.get(r), ctx)), date) : null;
    // 似たマルシェ
    let baseSim = null;
    const others = new Map();
    for (const r of prows) if (r.marketId !== marketId) { if (!others.has(r.marketId)) others.set(r.marketId, []); others.get(r.marketId).push(r); }
    if (others.size) {
      const tp = ctx.mProf.get(marketId) || (market ? { indoor: market.indoor != null ? !!market.indoor : null, hours: (() => { const [o, c] = marketTimes(market); return o != null ? (c - o) / 60 : 5; })(), crowd: null } : null);
      const tIdx = ctx.mIdx.get(marketId);
      let sw = 0, sv = 0;
      for (const [id, rs] of others) {
        const b = recencyMean(rs.map(r => itemOf(r, nv.get(r), ctx)), date);
        const oIdx = ctx.mIdx.get(id);
        const ratio = (tIdx && oIdx) ? clamp(tIdx / oIdx, 0.4, 2.5) : 1;
        const sim = similarity(tp, ctx.mProf.get(id));
        const ww = sim * Math.sqrt(rs.length);
        sw += ww; sv += ww * b * ratio;
      }
      baseSim = sw ? sv / sw : null;
    }
    if (nSame >= 3 || baseSim == null) { base = baseSame; }
    else if (nSame > 0) { const lam = nSame / 3; base = lam * baseSame + (1 - lam) * baseSim; fromSimilar = true; }
    else { base = baseSim; fromSimilar = true; }
    if (base == null) base = baseSim; // 同じ商品が他会場にだけ
    if (nSame < 3 && baseSim != null) fromSimilar = true;
    // ばらつき(正規化後の残差)
    const pool = nSame >= 4 ? same : prows;
    const nvals = pool.map(r => nv.get(r));
    const mu = nvals.reduce((a, b) => a + b, 0) / nvals.length;
    let cvEmp = null;
    if (pool === same) {
      // 会場の水準が揃うので、そのまま残差
      if (nvals.length >= 3 && mu > 0) cvEmp = Math.sqrt(nvals.reduce((a, b) => a + (b - mu) ** 2, 0) / (nvals.length - 1)) / mu;
    } else if (nvals.length >= 4) {
      // 会場ごとに平均を引いた残差
      let ss = 0, df = 0, mm = 0;
      const g = new Map(); pool.forEach(r => { if (!g.has(r.marketId)) g.set(r.marketId, []); g.get(r.marketId).push(nv.get(r)); });
      for (const a of g.values()) { const m = a.reduce((x, y) => x + y, 0) / a.length; mm += m * a.length; ss += a.reduce((x, y) => x + (y - m) ** 2, 0); df += a.length - 1; }
      mm /= nvals.length;
      if (df >= 3 && mm > 0) cvEmp = Math.sqrt(ss / df) / mm;
    }
    if (cvEmp != null) { const n = pool.length; cv = (n * cvEmp + 3 * DEFAULT_CV) / (n + 3); }
    confidence = nSame >= 6 ? 'high' : nSame >= 3 ? 'mid' : 'low';
    // 前回の記録
    const last = (same.length ? same : prows).slice().sort((a, b) => (dateKey(a) < dateKey(b) ? 1 : -1))[0];
    const place = same.length ? '前回' : '他会場の前回';
    if (last.soldOutAt) prevText = `${place} ${last.planned ?? last.sold} 個完売(${hhmm(last.soldOutAt)})`;
    else if (last.leftover != null && last.leftover > 0) prevText = `${place} ${last.sold} 個売れ・${last.leftover} 個余り`;
    else prevText = `${place} ${last.sold} 個売れ`;
    if (fromSimilar && !same.length) prevText = 'この会場は初めて・似た会場の記録から';
    lastRow = last;
    // 0 個は 1 回だけなら普通の記録。同じ会場で連続 2 回(持参>0・売れ 0・完売でない)で初めて「推奨 0」
    const two = same.slice().sort((a, b) => (dateKey(a) < dateKey(b) ? 1 : -1)).slice(0, 2);
    zeroTwice = two.length === 2 && two.every(r => (r.planned || 0) > 0 && (+(r.soldIncludingSets ?? r.sold) || 0) === 0 && !r.soldOutAt);
    if (same.length && last === two[0] && last.planned > 0) { capRow = last; capMax = Math.max(...same.map(soldOf)); }
  } else {
    // 似たカテゴリの平均
    const sameCat = rows.filter(r => r.category && r.category === product.category && r.productId !== product.id);
    const hasOwn = (+product.usualQty > 0) || (+input.lastPlanned > 0);
    if (sameCat.length && !hasOwn) {
      const g = new Map(); for (const r of sameCat) { if (!g.has(r.productId)) g.set(r.productId, []); g.get(r.productId).push(ctx.dem.get(r).demand); }
      const means = [...g.values()].map(a => a.reduce((x, y) => x + y, 0) / a.length);
      base = means.reduce((x, y) => x + y, 0) / means.length;
      fromSimilar = true; confidence = 'low'; prevText = `この商品は記録がない・同じ種類(${product.category})の平均から`;
    }
  }

  if (base == null) {
    // 記録がない: いつも持っていく数 → 前回持参 → 同じ種類の平均(base) → 10
    let qty = 10, why = '記録がないので仮の数';
    const usual = Math.round(+product.usualQty || 0), lp = Math.round(+input.lastPlanned || 0);
    if (usual > 0) { qty = usual; why = `記録がない・いつもの ${usual} 個から`; }
    else if (lp > 0) { qty = lp; why = `記録がない・前回持参 ${lp} 個から`; }
    const f2 = hasShun ? todayF('shun') : 1;
    const q = Math.max(1, Math.ceil(qty * f2));
    return { qty: q, base: null, factors: hasShun && Math.abs(f2 - 1) > 0.03 ? [{ label: labelOf('shun', today.shun), mult: round2(f2) }] : [], target: round2(target), confidence: 'low', nHistory: 0, reason: `${why} → 推奨 ${q} 個`, fromSimilar: false };
  }
  if (zeroTwice) {
    return { qty: 0, base: round1(base), factors, target: round2(target), confidence, nHistory: nSame, reason: '2回続けて売れず → 推奨 0 個', fromSimilar, suggestZero: true };
  }
  const mean = base * mult;
  const sd = mean * cv;
  let qty = Math.max(1, Math.ceil(mean + z * sd - 1e-9));
  const parts = [prevText].concat(factors.map(f => `${f.label} ×${+f.mult.toFixed(2)}`)).filter(Boolean);
  let reason = `${parts.join('・')} → 推奨 ${qty} 個`;
  // 頭打ち: 前回持参の 1.5 倍(最低 +3)か、この会場での最大売れ数の大きい方まで。前回が完売でなくても常に
  if (capRow) {
    const lp = Math.round(capRow.planned);
    const cap = Math.max(Math.ceil(lp * GROW_CAP - 1e-9), lp + GROW_MIN_ADD, Math.ceil(capMax));
    if (qty > cap) {
      const was = qty;
      qty = cap;
      factors.push({ label: `前回持参 ${lp} 個の${GROW_CAP}倍以上は急なので控えめに`, mult: round2(cap / was), cap: true });
      reason = `${parts.join('・')} → 推奨 ${qty} 個(前回の${GROW_CAP}倍以上は急なので控えめに)`;
    }
    // 前回余りが多い(持参の 40% 以上)のに前回持参以上を勧めるとき
    if (!capRow.soldOutAt && capRow.leftover != null && capRow.leftover >= lp * 0.4 && lp > 0 && qty >= lp) {
      factors.push({ label: '前回は余りが多かったので注意', mult: 1, warn: true });
      reason += '(前回は余りが多かったので注意)';
    }
  }
  return { qty, base: round1(base), factors, target: round2(target), confidence, nHistory: nSame, reason, fromSimilar };
}

// 全商品ぶん。input: {products, market, event, rows, markets, weather, settings}
export function recommendAll(input) {
  const { products = [] } = input;
  return products.filter(p => p.status !== 'ended').map(product => ({ productId: product.id, product, ...recommend({ ...input, product }) }));
}

// ---------- 推奨の振り返り ----------
export function accuracy(rows0) {
  const rows = learnable(rows0);
  const ctx = getCtx(rows, []);
  const out = new Map();
  for (const r of rows) {
    if (r.recommended == null) continue;
    const d = ctx.dem.get(r).demand;
    const e = r.recommended - d;
    const a = out.get(r.productId) || { productId: r.productId, n: 0, sumErr: 0, sumAbs: 0, over: 0, short: 0 };
    a.n++; a.sumErr += e; a.sumAbs += Math.abs(e);
    const tol = Math.max(1, d * 0.15);
    if (e > tol) a.over++; else if (e < -tol) a.short++;
    out.set(r.productId, a);
  }
  return [...out.values()].map(a => ({ productId: a.productId, n: a.n, meanError: round1(a.sumErr / a.n), mae: round1(a.sumAbs / a.n), over: a.over, short: a.short }));
}
