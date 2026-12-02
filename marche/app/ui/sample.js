// サンプルデータ(ihatov らしい商品・マルシェ3つ・過去1年半の締め済み出店)。model 経由で投入する。
import { util, db, model } from './api.js';

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const addDays = (iso, n) => util.addDaysISO ? util.addDaysISO(iso, n) : iso;
const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
const localISO = (date, hm) => new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), +hm.slice(0, 2), +hm.slice(3, 5)).toISOString(); // Z 付き(本番と同じ形)
const toMin = s => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };

const PRODUCTS = [
  { key: 'cookie', name: 'クッキー詰め合わせ', category: '焼き菓子', price: 600, emoji: '🍪', color: '#f2d4b8', base: 14, f: (m, t) => (m >= 11 || m <= 2) ? 1.35 : 1 },
  { key: 'scone', name: 'スコーン', category: '焼き菓子', price: 350, emoji: '🧁', color: '#f3e2a0', base: 12, f: (m, t) => t < 15 ? 1.2 : 0.9 },
  { key: 'strawb', name: 'いちごジャム', category: 'ジャム', price: 850, emoji: '🍓', color: '#f6c9c0', base: 8, seasonMonths: [3, 4, 5, 6], status: 'seasonal', f: (m) => [3, 4, 5, 6].includes(m) ? 1.8 : 0.5 },
  { key: 'blueb', name: 'ブルーベリージャム', category: 'ジャム', price: 780, emoji: '🫐', color: '#dcd0ee', base: 6, f: (m) => [6, 7, 8, 9].includes(m) ? 1.5 : 0.8 },
  { key: 'vegset', name: '季節の野菜セット', category: '野菜', price: 500, emoji: '🥬', color: '#cfe3b8', base: 10, shelfDays: 0, leftoverValue: 'next', f: (m) => [5, 6, 7, 8, 9, 10].includes(m) ? 1.2 : 0.9 },
  { key: 'tomato', name: 'トマト', category: '野菜', price: 300, emoji: '🍅', color: '#e8b4a0', base: 16, seasonMonths: [6, 7, 8, 9], status: 'seasonal', shelfDays: 0, f: (m) => [6, 7, 8, 9].includes(m) ? 1 : 0 },
  { key: 'bread', name: '食パン', category: 'パン', price: 450, emoji: '🍞', color: '#e9e1d0', base: 9, shelfDays: 0, f: () => 1 },
  { key: 'camp', name: 'カンパーニュ', category: 'パン', price: 600, emoji: '🥖', color: '#f2d4b8', base: 7, shelfDays: 0, leftoverValue: 'next', f: () => 1 },
  { key: 'lemon', name: 'レモネード', category: 'ドリンク', price: 400, emoji: '🍋', color: '#f3e2a0', base: 12, shelfDays: 0, f: (m, t) => Math.max(0.2, 0.4 + (t - 12) / 14) },
  { key: 'ginger', name: 'ホットジンジャー', category: 'ドリンク', price: 400, emoji: '☕', color: '#e8b4a0', base: 10, shelfDays: 0, f: (m, t) => Math.max(0.1, 1.6 - t / 14) },
  { key: 'pound', name: 'パウンドケーキ', category: '焼き菓子', price: 450, emoji: '🍰', color: '#f3e2a0', base: 8, f: () => 1 },
  { key: 'donut', name: 'ドーナツ', category: '焼き菓子', price: 250, emoji: '🍩', color: '#f6c9c0', base: 14, shelfDays: 0, f: (m, t) => t < 20 ? 1.1 : 0.9 },
  { key: 'honey', name: 'はちみつ', category: '瓶もの', price: 900, emoji: '🍯', color: '#f3e2a0', base: 5, f: () => 1 },
  { key: 'marm', name: 'オレンジマーマレード', category: 'ジャム', price: 720, emoji: '🍊', color: '#f2d4b8', base: 5, seasonMonths: [11, 12, 1, 2, 3], status: 'seasonal', f: (m) => [11, 12, 1, 2, 3].includes(m) ? 1.5 : 0.3 },
  { key: 'apple', name: 'りんごのコンポート', category: '瓶もの', price: 650, emoji: '🍎', color: '#e8b4a0', base: 6, seasonMonths: [10, 11, 12, 1], status: 'seasonal', f: (m) => [10, 11, 12, 1].includes(m) ? 1.4 : 0.4 },
  { key: 'carrot', name: 'にんじん', category: '野菜', price: 200, emoji: '🥕', color: '#f2d4b8', base: 12, shelfDays: 0, leftoverValue: 'next', f: () => 1 },
  { key: 'potato', name: 'じゃがいも', category: '野菜', price: 250, emoji: '🥔', color: '#e9e1d0', base: 10, leftoverValue: 'next', f: () => 1 },
  { key: 'corn', name: 'とうもろこし', category: '野菜', price: 350, emoji: '🌽', color: '#f3e2a0', base: 12, seasonMonths: [7, 8, 9], status: 'seasonal', shelfDays: 0, f: (m) => [7, 8, 9].includes(m) ? 1.2 : 0 },
  { key: 'lettuce', name: 'レタス', category: '野菜', price: 180, emoji: '🥬', color: '#cfe3b8', base: 9, shelfDays: 0, f: () => 1 },
  { key: 'tea', name: 'ハーブティー', category: 'ドリンク', price: 500, emoji: '🍵', color: '#cfe3b8', base: 7, f: () => 1 },
  { key: 'milk', name: 'のむヨーグルト', category: 'ドリンク', price: 300, emoji: '🥛', color: '#c9dcf0', base: 8, shelfDays: 0, f: (m, t) => Math.max(0.3, 0.5 + (t - 12) / 20) },
  { key: 'granola', name: 'グラノーラ', category: '焼き菓子', price: 550, emoji: '🥣', color: '#e9e1d0', base: 6, f: () => 1 },
  { key: 'baguette', name: 'バゲット', category: 'パン', price: 380, emoji: '🥖', color: '#f2d4b8', base: 8, shelfDays: 0, f: () => 1 },
  { key: 'gift', name: 'ギフトセット', category: '詰め合わせ', price: 1500, emoji: '🎁', color: '#dcd0ee', base: 4, f: (m) => [11, 12].includes(m) ? 2 : 0.8 },
  { key: 'bag', name: 'ミニ布バッグ', category: '雑貨', price: 800, emoji: '🧺', color: '#bfe0d6', base: 3, f: () => 1 },
];
const MARKETS = [
  { key: 'A', org: '稲毛海岸商店会', name: '稲毛海岸 朝市', address: '千葉市美浜区', lat: 35.6406, lon: 140.0735, indoor: false, openTime: '09:00', closeTime: '13:00', feeType: 'fixed', feeFixed: 2000, feePercent: 0, audience: '地元の家族連れ', scale: 1, checklist: [] },
  { key: 'B', org: 'みなと運営協会', name: 'みなとマルシェ', address: '横浜市中区', lat: 35.4437, lon: 139.638, indoor: false, openTime: '10:00', closeTime: '16:00', feeType: 'both', feeFixed: 1000, feePercent: 5, audience: '観光客・カップル', scale: 1.4, checklist: [] },
  { key: 'C', org: '世田谷マルシェ実行委員会', name: 'ホールdeマルシェ', address: '東京都世田谷区', lat: 35.6465, lon: 139.6533, indoor: true, openTime: '10:00', closeTime: '15:00', feeType: 'percent', feeFixed: 0, feePercent: 10, audience: '近所の方・リピーター', scale: 0.8, checklist: [] },
];

export async function loadSample(progress = () => {}) {
  db.setSampleMode(true);   // 投入するデータに sample:true を付ける
  try { return await loadSampleInner(progress); } finally { db.setSampleMode(false); }
}
async function loadSampleInner(progress = () => {}) {
  const R = rng(20260101), r = () => R();
  const today = util.todayISO();
  const mk = {}, pk = {};
  let i = 0;
  for (const p of PRODUCTS) {
    const o = { id: util.uid(), name: p.name, category: p.category, price: p.price, cost: p.cost, seasonMonths: p.seasonMonths || [], shelfDays: p.shelfDays === undefined ? null : p.shelfDays,
      leftoverValue: p.leftoverValue || (p.shelfDays === 0 ? 'waste' : 'next'), status: p.status || 'regular', color: p.color, emoji: p.emoji, order: i++ };
    pk[p.key] = await db.put('products', o);
  }
  for (const m of MARKETS) {
    const { key, scale, org, ...rest } = m;
    mk[key] = await db.put('markets', { id: util.uid(), contact: '', memo: '', ...rest });
  }
  // 日付を決める(土曜を基準に、会場ごとに間隔を変える)
  const start = addDays(today, -540);
  const dates = [];
  let d = start; while (util.weekdayOf(d) !== 6) d = addDays(d, 1);
  for (let k = 0; d < addDays(today, -3); k++, d = addDays(d, 7)) {
    if (k % 5 === 0) dates.push([d, 'A']);
    else if (k % 7 === 3) dates.push([addDays(d, 1), 'B']);
    else if (k % 9 === 5) dates.push([d, 'C']);
  }
  const evs = dates.filter(([dt]) => dt < addDays(today, -3));
  let n = 0;
  for (const [date, key] of evs) {
    progress(`過去の出店を作っています… ${++n}/${evs.length}`);
    const mdef = MARKETS.find(m => m.key === key), market = mk[key];
    const month = +date.slice(5, 7);
    const rainP = [0.2, 0.25, 0.3, 0.3, 0.3, 0.45, 0.35, 0.25, 0.4, 0.3, 0.2, 0.15][month - 1];
    const rain = r() < rainP, snow = !rain && [12, 1, 2].includes(month) && r() < 0.06;
    const tMax = Math.round((17 + 11 * Math.sin((month - 4.5) / 12 * Math.PI * 2) + (r() - 0.5) * 5 - (rain ? 2 : 0)) * 10) / 10;
    const code = snow ? 71 : rain ? 61 : r() < 0.35 ? 3 : 0;
    const weather = { code, label: util.weatherLabel(code), tMax, tMin: Math.round((tMax - 6 - r() * 3) * 10) / 10, precip: rain ? Math.round(2 + r() * 14) : 0, source: 'archive' };
    const wd = util.weekdayOf(date), wkF = wd === 0 ? 1.15 : 1.0, hol = util.isHoliday(date) ? 1.1 : 1;
    const wxF = (rain || snow) ? (mdef.indoor ? 0.92 : 0.62) : code === 3 ? 0.95 : 1.05;
    const ev0 = await model.createEvent({ marketId: market.id, date });
    const open = toMin(mdef.openTime), close = toMin(mdef.closeTime);
    const crowdLevel = Math.max(1, Math.min(5, Math.round(3 * wxF * wkF * mdef.scale * (0.8 + r() * 0.4))));
    await db.put('events', { ...ev0, weather, crowd: crowdLevel, feePaid: true, minutes: { prep: 60, travel: 40, cleanup: 30 }, organizer: mdef.org, eventName: `${month}月の${mdef.name.replace(/ /g, '')}`, checks: { 'テント': true, 'テーブル': true, 'レジ': true } });
    const planned = {}, demand = {};
    for (const p of PRODUCTS) {
      const f = p.f(month, tMax);
      if (!f) continue;
      const mean = p.base * f * mdef.scale * wxF * wkF * hol;
      demand[p.key] = Math.max(0, Math.round(mean * Math.exp((r() - 0.5) * 0.55)));
      planned[p.key] = Math.max(2, Math.round(p.base * f * mdef.scale * (0.85 + r() * 0.5)));
    }
    await model.ensureLines(ev0.id, PRODUCTS.map(p => pk[p.key].id));
    for (const p of PRODUCTS) if (planned[p.key]) await model.setPlanned(ev0.id, pk[p.key].id, planned[p.key], { recommended: Math.max(1, Math.round(planned[p.key] * (0.9 + r() * 0.2))), recReason: 'サンプルの数字' });
    // 売上を作る
    const rows = [], lineInfo = {};
    for (const p of PRODUCTS) {
      if (!planned[p.key]) continue;
      const sold = Math.min(planned[p.key], demand[p.key]), out = demand[p.key] >= planned[p.key];
      const frac = out ? Math.max(0.35, Math.min(0.97, planned[p.key] / Math.max(1, demand[p.key]))) : 1;
      const times = [];
      for (let u = 0; u < sold; u++) { const x = Math.pow((r() + r() + r()) / 3, 1.25); times.push(open + (close - open) * frac * x * 0.98 + 3); }
      times.sort((a, b) => a - b);
      for (let u = 0; u < times.length;) { const q = r() < 0.15 ? Math.min(3, times.length - u) : 1; rows.push({ p, qty: q, t: times[u + q - 1] }); u += q; }
      lineInfo[p.key] = { sold, soldOutT: out && times.length ? times[times.length - 1] : null, asks: out ? Math.round(r() * 3 * (demand[p.key] - planned[p.key]) / Math.max(1, planned[p.key]) * 3) : 0 };
    }
    rows.sort((a, b) => a.t - b.t);
    let ticket = null, lastT = -99, cashT = true, tickets = 0; const sales = [];
    for (const row of rows) {
      if (!ticket || r() > 0.3 || row.t - lastT > 4) { ticket = util.uid(); cashT = r() < 0.7; tickets++; }
      lastT = row.t;
      const hh = Math.floor(row.t / 60), mm = Math.floor(row.t % 60), ss = Math.floor(r() * 60);
      sales.push({ id: util.uid(), eventId: ev0.id, productId: pk[row.p.key].id, qty: row.qty, unitPrice: row.p.price, pay: cashT ? 'cash' : 'cashless', ticket, at: new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), hh, mm, ss).toISOString() });
    }
    // 半分は古い形(1個ずつの記録)、半分は新しい形(まとめ販売 + 売り切れ時刻)で作る。古い形も読めることの確認用
    const legacy = n % 2 === 1;
    if (legacy) for (const s of sales) await db.put('sales', s);
    const soldYen = PRODUCTS.reduce((a, p) => a + (lineInfo[p.key] ? lineInfo[p.key].sold * p.price : 0), 0);
    const leftovers = {}, waste = {};
    for (const p of PRODUCTS) { if (!planned[p.key]) continue; const li = lineInfo[p.key], left = planned[p.key] - li.sold; leftovers[pk[p.key].id] = left; waste[pk[p.key].id] = (p.shelfDays === 0 && p.leftoverValue !== 'next') ? left : (r() < 0.2 ? Math.min(left, 1) : 0); }
    const memo = rain ? '雨で客足が鈍かった' : crowdLevel >= 4 ? 'にぎわった。午前中に動いた' : '';
    const custN = Math.max(1, Math.round(tickets * (1.05 + r() * 0.15)));
    await model.closeEvent(ev0.id, legacy
      ? { leftovers, waste, customers: custN, crowd: crowdLevel, memo }
      : { leftovers, waste, customers: r() < 0.6 ? custN : null, registerTotal: r() < 0.7 ? soldYen + (r() < 0.3 ? Math.round((r() - 0.5) * 6) * 100 : 0) : null, crowd: crowdLevel, memo });
    for (const p of PRODUCTS) { if (!planned[p.key]) continue; const li = lineInfo[p.key], l = db.get('lines', ev0.id + ':' + pk[p.key].id);
      await db.put('lines', { ...l, soldOutAt: li.soldOutT ? localISO(date, hhmm(li.soldOutT)) : null, asks: li.asks }); }
    const e1 = db.get('events', ev0.id); await db.put('events', { ...e1, closedAt: localISO(date, hhmm(close + 40)) });
    if (n % 3 === 0) {
      const names = [['パン屋のおばあちゃん', '近所の田中さん'], ['カフェのマスター'], ['近所の田中さん', 'ご近所の親子']][(n / 3) % 3 | 0];
      const ids = []; for (const nm of names) { const ex = db.all('people').find(x => x.name === nm); ids.push(ex ? ex.id : (await model.addPerson({ name: nm })).id); }
      await model.saveReview(ev0.id, { scene: rain ? '雨であまり人が通らなかった' : '家族連れが多く、午前中ににぎわった', summary: 'ジャムを試食した子が「おいしい」と言ってくれた。午前のうちに焼き菓子が売り切れた', improve: n % 6 === 0 ? '午後に出せる商品が少なかった。焼き菓子を多めに、午後用にドリンクを足す' : '', people: ids, peopleNote: names.length > 1 ? 'リピーターさんが2人来てくれた' : '' });
    }
    await db.put('expenses', { id: util.uid(), eventId: ev0.id, date, category: '交通費', amount: 400 + Math.round(r() * 11) * 100, memo: '電車・バス' });
    if (r() < 0.25) await db.put('expenses', { id: util.uid(), eventId: ev0.id, date, category: '資材', amount: 500 + Math.round(r() * 25) * 100, memo: '袋・ラベル' });
  }
  // これからの出店を2つ(仕込みの累計が見えるように)
  let nd = addDays(today, 1); while (util.weekdayOf(nd) !== 6) nd = addDays(nd, 1);
  const mkEv = async (key, date, name, extra = {}) => {
    const ne = await model.createEvent({ marketId: mk[key].id, date, eventName: name, organizer: MARKETS.find(m => m.key === key).org });
    await db.put('events', { ...db.get('events', ne.id), weather: { code: 0, label: '晴れ', tMax: 17, tMin: 9, precip: 0, source: 'manual' }, ...extra });
    return db.get('events', ne.id);
  };
  const ne = await mkEv('A', nd, '冬のはじまり朝市', { applyDeadline: addDays(today, 2), checks: { 'テント': true } });
  const ne2 = await mkEv('B', addDays(nd, 8), 'みなと冬のマルシェ');
  // 目標持ち込み数
  const ids = PRODUCTS.map(p => pk[p.key].id); await model.ensureLines(ne.id, ids); await model.ensureLines(ne2.id, ids);
  for (const p of PRODUCTS) {
    if (p.f(+nd.slice(5, 7), 12) <= 0.3) continue;
    await model.setPlanned(ne.id, pk[p.key].id, Math.max(2, Math.round(p.base * 1.0)), { recommended: Math.max(2, Math.round(p.base)), recReason: 'サンプルの数字' });
    await model.setPlanned(ne2.id, pk[p.key].id, Math.max(2, Math.round(p.base * 1.3)), { recommended: Math.max(2, Math.round(p.base * 1.3)), recReason: 'サンプルの数字' });
  }
  for (const k of ['cookie', 'scone', 'bread', 'pound', 'honey', 'tea']) await model.markMade(ne.id, pk[k].id, Math.max(2, Math.round(PRODUCTS.find(x => x.key === k).base)));
  // 知り合い(来てくれた出店との結び付き)・宝物のことば 5 つ
  const done = evs.length ? db.all('events').filter(e => e.status === 'closed' && e.sample).sort((a, b) => (a.date < b.date ? 1 : -1)) : [];
  const pe = async name => db.all('people').find(x => x.name === name) || model.addPerson({ name });
  const p1 = await pe('パン屋のおばあちゃん'), p2 = await pe('近所の田中さん'), p3 = await pe('カフェのマスター');
  for (const nm of ['ご近所の親子', '常連のサトウさん', 'お隣のケーキ屋さん']) await pe(nm);
  const ev = k => done[k] ? done[k].id : null;
  await model.addWord({ text: 'ここのジャムを食べないと、一年が始まらないの', personId: p1.id, eventId: ev(0), episode: 'いちごジャムを買ってくれたとき', favorite: true });
  await model.addWord({ text: 'クッキー、孫が全部食べちゃった。また買いに来るね', personId: p1.id, eventId: ev(3) });
  await model.addWord({ text: '毎週ここに来るのが楽しみなんです', personId: p2.id, eventId: ev(1), favorite: true });
  await model.addWord({ text: 'うちの店でも使わせてほしい。味が本当にやさしい', personId: p3.id, eventId: ev(2) });
  await model.addWord({ text: 'また来年も出てくださいね', personName: '通りがかりの親子連れ', eventId: ev(4) });
  return { events: evs.length };
}

export async function resetAll() {
  await db.importAll({ version: 1, data: {} }, { mode: 'replace' });
  localStorage.removeItem('marche.onboarded');
}
