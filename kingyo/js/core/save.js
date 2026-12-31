// 保存(kingyo.v1)。壊れた値は直して、かならず始められるようにする。
import { T } from './tuning.js';
import { SPECIES } from './species.js';
import { ITEMS, BAG, POIS, SUMIKA, FOOD, GARA } from './catalog.js';

export const KEY = 'kingyo.v1';
export const SEAT_STORIES = [
  '浴衣の人が座っていた。「月の子は、待つと寄ってくる」',
  '毎年来るおじさんの席。うちわが忘れてある。',
  '小さな下駄の跡。だれかが泣いて、笑って帰った。',
  '狐の面のひもが一本、落ちていた。',
];

// 昼の縁日で同じ席に座った時の話(日の金魚・日ざかり)
export const DAY_SEAT_STORIES = [
  '麦わら帽子が忘れてある。「日の子は、待つと寄ってくる」',
  'ラムネの瓶がひとつ。「日ざかりまで、紙はとっておきな」',
  '虫かごが置いてある。中は空で、草のにおいだけ。',
  '朝顔の色水のしみ。「日の子を三匹。そうすると、影がなくなる」',
];
// 席の話。昼の縁日では昼の言い方にする
export const seatStory = (seat, setId) => (setId === 'hiru' ? DAY_SEAT_STORIES : SEAT_STORIES)[seat] ?? SEAT_STORIES[0];

export function defaultSave() {
  return {
    v: 1, bank: 0, bankTotal: 0, nights: 0, best: 0, zukan: {}, hachi: [],
    seats: SEAT_STORIES.map((story, i) => ({ moon: [2, 0, 2, 1][i], story })),
    settings: { button: false, sound: true }, tutorial: false, kazari: [],
    items: [], pois: { own: ['momo'], use: 'momo' }, sumika: 'hachi', nest: null, hinshu: [], kifu: 0, nextUid: 1,
  };
}

// 鉢の飾り(設計 15 章)。貯金(bank)で買う。縁日の開き方は累計 bankTotal なので遅れない
export const KAZARI = {
  mizukusa: { name: '水草', price: 40 }, biidama: { name: 'ビー玉', price: 60 }, taikobashi: { name: '赤い太鼓橋', price: 120 },
  toro: { name: '石灯籠', price: 180 }, suzu: { name: '沈んだ鈴', price: 90 }, tsukiishi: { name: '月の石', price: 300 },
};
const NUSHI = ['nishiki', 'gin', 'ougon', 'ryu', 'sora'];
export function buyKazari(save, id) {
  if (!Object.hasOwn(KAZARI, id) || save.kazari.some((k) => k.id === id) || save.bank < KAZARI[id].price) return false;
  save.bank -= KAZARI[id].price; save.kazari.push({ id, on: true, x: 0 });
  return true;
}
export function placeKazari(save, id, on = true, x) {
  const k = save.kazari.find((q) => q.id === id);
  if (!k) return false;
  k.on = !!on; if (Number.isFinite(x)) k.x = Math.min(1, Math.max(-1, x));
  return true;
}

const num = (v, d = 0, lo = 0, hi = 1e9) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, d, lo, hi) => Math.floor(num(v, d, lo, hi));
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export const creatureRec = (c) => ({ kind: c.kind, seed: int(c.seed, 1, 0, 2147483647), size: num(c.size, 1, 0.5, FOOD.max), iro: !!c.iro,
  gara: Object.hasOwn(GARA, c.gara) ? c.gara : null, fed: int(c.fed, 0, 0, 1e9) });
export const capacity = (save) => SUMIKA[Object.hasOwn(SUMIKA, save.sumika) ? save.sumika : 'hachi'].cap;

export function sanitize(raw) {
  const d = defaultSave(), s = obj(raw);
  d.bank = int(s.bank, 0, 0, 1e9);
  d.bankTotal = Math.max(d.bank, int(s.bankTotal, 0, 0, 1e9));
  d.nights = int(s.nights, 0, 0, 1e9);
  d.best = int(s.best, 0, 0, 1e9);
  for (const [k, z] of Object.entries(obj(s.zukan))) {
    if (!Object.hasOwn(SPECIES, k) && k !== 'nushi') continue;
    const e = obj(z);
    d.zukan[k] = { n: int(e.n, 0, 0, 1e9), max: num(e.max, 0, 0, 3), iro: !!e.iro, seen: true };
    if (k === 'nushi' && Array.isArray(e.variants)) d.zukan[k].variants = NUSHI.filter((x) => e.variants.includes(x));
  }
  if (Object.hasOwn(SUMIKA, s.sumika)) d.sumika = s.sumika;
  if (Array.isArray(s.hachi)) {
    const used = new Set();
    let next = int(s.nextUid, 1, 1, 1e9);
    for (const c of s.hachi) if (c && Object.hasOwn(SPECIES, c.kind) && d.hachi.length < capacity(d)) {
      let uid = int(c.uid, 0, 0, 1e9);
      if (!uid || used.has(uid)) uid = next;
      used.add(uid); next = Math.max(next, uid + 1);
      d.hachi.push({ uid, ...creatureRec(c) });
    }
    d.nextUid = next;
  } else d.nextUid = int(s.nextUid, 1, 1, 1e9);
  if (Array.isArray(s.items)) d.items = s.items.filter((id) => Object.hasOwn(ITEMS, id)).slice(0, BAG);
  const ps = obj(s.pois);
  if (Array.isArray(ps.own)) d.pois.own = Object.keys(POIS).filter((id) => id === 'momo' || ps.own.includes(id));
  if (d.pois.own.includes(ps.use)) d.pois.use = ps.use;
  const nest = obj(s.nest), child = obj(nest.child);
  if (Object.hasOwn(SPECIES, child.kind)) d.nest = { a: int(nest.a, 0, 0, 1e9), b: int(nest.b, 0, 0, 1e9), child: creatureRec(child), born: nest.born === true };
  if (Array.isArray(s.hinshu)) d.hinshu = Object.keys(GARA).filter((id) => s.hinshu.includes(id));
  d.kifu = int(s.kifu, 0, 0, 1e9);
  if (Array.isArray(s.seats)) d.seats.forEach((seat, i) => { const e = obj(s.seats[i]); seat.moon = int(e.moon, seat.moon, 0, 2); });
  if (Array.isArray(s.kazari)) {
    for (const k of s.kazari) {
      const e = obj(k);
      if (!Object.hasOwn(KAZARI, e.id) || d.kazari.some((q) => q.id === e.id)) continue;
      d.kazari.push({ id: e.id, on: e.on !== false, x: num(e.x, 0, -1, 1) });
    }
  }
  // 画面班が足した tutorial まわりの欄は、そのまま持ち越す
  for (const [k, v] of Object.entries(s)) if (!(k in d) && k !== '__proto__') d[k] = v;
  const st = obj(s.settings);
  d.settings.button = st.button === true;
  d.settings.sound = st.sound !== false;
  d.tutorial = s.tutorial === true;
  return d;
}

export function load(storage) {
  try { return sanitize(JSON.parse(storage.getItem(KEY))); } catch { return defaultSave(); }
}
export function store(storage, save) {
  try { storage.setItem(KEY, JSON.stringify(save)); return true; } catch { return false; }
}

export const unlockedSets = (save) => T.unlock.filter((u) => save.bankTotal >= u.need).map((u) => u.id);

export function addToHachi(save, creature) {
  if (!Object.hasOwn(SPECIES, creature?.kind) || save.hachi.length >= capacity(save)) return false;
  save.hachi.push({ uid: save.nextUid++, ...creatureRec(creature) }); return true;
}
export function removeFromHachi(save, i) { if (i >= 0 && i < save.hachi.length) save.hachi.splice(i, 1); }

export function recordCatch(save, c) {
  const e = save.zukan[c.kind] || (save.zukan[c.kind] = { n: 0, max: 0, iro: false, seen: true });
  e.n++; e.max = Math.max(e.max, c.size); if (c.iro) e.iro = true;
}
export function recordSeen(save, kind) {
  if (!save.zukan[kind]) save.zukan[kind] = { n: 0, max: 0, iro: false, seen: true };
}
