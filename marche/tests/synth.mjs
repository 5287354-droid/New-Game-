// 合成データ生成器: 3 マルシェ × 2 年 × 月 2 回、商品 8 種。
import { seasonOf, dayType, weekdayOf, tempBand } from '../app/util.js';

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export const MARKETS = [
  { id: 'mA', name: '駅前マルシェ', indoor: false, openTime: '10:00', closeTime: '15:00', scale: 1.0 },
  { id: 'mB', name: '市民ホール市', indoor: true, openTime: '09:00', closeTime: '14:00', scale: 1.4 },
  { id: 'mC', name: '公園の朝市', indoor: false, openTime: '10:00', closeTime: '16:00', scale: 0.7 },
];
export const PRODUCTS = [
  { id: 'p1', name: '食パン', category: 'パン', price: 400, cost: 160, seasonMonths: [], shelfDays: 0, leftoverValue: 'waste', status: 'regular', base: 24 },
  { id: 'p2', name: 'クッキー', category: '焼き菓子', price: 300, cost: 110, seasonMonths: [], shelfDays: null, leftoverValue: 'next', status: 'regular', base: 30 },
  { id: 'p3', name: 'ジャム', category: '瓶', price: 700, cost: 300, seasonMonths: [], shelfDays: null, leftoverValue: 'next', status: 'regular', base: 12 },
  { id: 'p4', name: 'ジェラート', category: '冷菓', price: 450, cost: 150, seasonMonths: [6, 7, 8], shelfDays: 0, leftoverValue: 'waste', status: 'seasonal', base: 26 },
  { id: 'p5', name: 'みかんゼリー', category: '冷菓', price: 350, cost: 130, seasonMonths: [11, 12, 1, 2], shelfDays: 3, leftoverValue: 'discount', discountPrice: 200, status: 'seasonal', base: 18 },
  { id: 'p6', name: 'スコーン', category: '焼き菓子', price: 280, cost: 90, seasonMonths: [], shelfDays: 0, leftoverValue: 'waste', status: 'regular', base: 20 },
  { id: 'p7', name: 'カレーパン', category: 'パン', price: 320, cost: 130, seasonMonths: [], shelfDays: 0, leftoverValue: 'discount', discountPrice: 160, status: 'regular', base: 16 },
  { id: 'p8', name: 'ハーブティー', category: '瓶', price: 600, cost: 220, seasonMonths: [], shelfDays: null, leftoverValue: 'next', status: 'regular', base: 8 },
];
// 開場〜閉場を 10 等分したときの客の入り(午前に山)
export const PROFILE = [0.05, 0.12, 0.16, 0.16, 0.13, 0.11, 0.09, 0.08, 0.06, 0.04];

const pad = n => String(n).padStart(2, '0');
const toMin = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const monthT = m => 16 - 11 * Math.cos((m - 1) / 12 * 2 * Math.PI) + 0; // 月ごとの気温の目安(1月は5℃あたり)

// 出店(日付・天気・真の需要)を時系列で作る。noise: 対数正規の sd
export function genEvents({ seed = 1, years = [2024, 2025], noise = 0.2, products = PRODUCTS, markets = MARKETS } = {}) {
  const r = rng(seed);
  const evs = [];
  for (const y of years) for (let m = 1; m <= 12; m++) for (let k = 0; k < 2; k++) for (const [mi, mk] of markets.entries()) {
    const day = k === 0 ? 5 + mi * 2 : 18 + mi; // 日付は市場ごとにずらす
    const date = `${y}-${pad(m)}-${pad(day)}`;
    const rain = r() < 0.25;
    const tMax = Math.round(monthT(m) + 4 + gauss(r) * 2.5);
    const wd = weekdayOf(date), dt = dayType(date);
    const D = {};
    for (const p of products) {
      const seasonal = p.seasonMonths.length ? (p.seasonMonths.includes(m) ? 1.5 : 0.35) : 1 + 0.12 * Math.cos((m - 7) / 12 * 2 * Math.PI);
      const day = dt === 'weekday' ? 0.85 : dt === 'saturday' ? 1.1 : 1.2;
      const w = rain ? 0.75 : 1;
      const mean = mk.scale * p.base * seasonal * day * w;
      D[p.id] = Math.max(0, Math.round(mean * Math.exp(gauss(r) * noise - noise * noise / 2)));
    }
    evs.push({ eventId: `e${y}${pad(m)}${k}${mk.id}`, date, marketId: mk.id, market: mk, rain, tMax, wd, dt, D });
  }
  evs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.marketId < b.marketId ? -1 : 1));
  return evs;
}

export function weatherOf(ev) { return { label: ev.rain ? '雨' : (ev.tMax >= 28 ? '晴れ' : 'くもり'), tMax: ev.tMax, precip: ev.rain ? 5 : 0 }; }

// 1 商品の行を作る(planned 個持参、真の需要 D)
export function makeRow(ev, p, planned, r) {
  const o = toMin(ev.market.openTime), c = toMin(ev.market.closeTime), span = c - o;
  const D = ev.D[p.id];
  const times = [];
  // 客の到着時刻: プロファイルの逆累積で D 件
  const cum = []; let s = 0; for (const w of PROFILE) { s += w; cum.push(s); }
  for (let i = 0; i < D; i++) {
    const u = (i + 0.5 + (r() - 0.5) * 0.8) / D;       // 層化
    let b = cum.findIndex(x => u <= x); if (b < 0) b = 9;
    const lo = b ? cum[b - 1] : 0, f = (u - lo) / PROFILE[b];
    const t = o + ((b + Math.min(1, Math.max(0, f))) / 10) * span;
    times.push(t);
  }
  times.sort((a, b) => a - b);
  const sold = Math.min(D, planned);
  const used = times.slice(0, sold);
  const iso = t => new Date(+ev.date.slice(0, 4), +ev.date.slice(5, 7) - 1, +ev.date.slice(8, 10), Math.floor(t / 60), Math.floor(t % 60)).toISOString(); // 本番と同じ Z 付き
  const soldOut = planned > 0 && D >= planned;
  const left = planned - sold;
  return {
    eventId: ev.eventId, date: ev.date, marketId: ev.marketId, season: seasonOf(ev.date), month: +ev.date.slice(5, 7), weekday: ev.wd, dayType: ev.dt,
    weatherLabel: weatherOf(ev).label, tMax: ev.tMax, precip: ev.rain ? 5 : 0, crowd: 3, indoor: ev.market.indoor, hours: span / 60,
    productId: p.id, category: p.category, price: p.price, cost: p.cost, planned, sold, leftover: left, waste: p.leftoverValue === 'waste' ? left : 0,
    soldOutAt: soldOut ? iso(used[used.length - 1]) : null, asks: 0, revenue: sold * p.price, profit: sold * (p.price - p.cost),
    salesTimes: used.map(iso), customers: Math.round(ev.D[PRODUCTS[0].id] * 1.2), eventCost: 1000, trueDemand: D,
  };
}

// 「まとめ販売+売り切れ時刻だけ」の行(当日1個ずつ記録しない新しい使い方)。時刻つきの記録は無い
export function toAggRow(row) { return { ...row, salesTimes: [], hasTimes: false }; }
