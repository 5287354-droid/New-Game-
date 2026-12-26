// 保存(kingyo.v1)。壊れた値は直して、かならず始められるようにする。
import { T } from './tuning.js';
import { SPECIES } from './species.js';

export const KEY = 'kingyo.v1';
export const SEAT_STORIES = [
  '浴衣の人が座っていた。「月の子は、待つと寄ってくる」',
  '毎年来るおじさんの席。うちわが忘れてある。',
  '小さな下駄の跡。だれかが泣いて、笑って帰った。',
  '狐の面のひもが一本、落ちていた。',
];

export function defaultSave() {
  return {
    v: 1, bank: 0, bankTotal: 0, nights: 0, best: 0, zukan: {}, hachi: [],
    seats: SEAT_STORIES.map((story, i) => ({ moon: [1, 0, 2, 0][i], story })),
    settings: { button: false, sound: true }, tutorial: false,
  };
}

const num = (v, d = 0, lo = 0, hi = 1e9) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, d, lo, hi) => Math.floor(num(v, d, lo, hi));
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

const creatureRec = (c) => ({ kind: c.kind, seed: int(c.seed, 1, 0, 2147483647), size: num(c.size, 1, 0.5, 2), iro: !!c.iro });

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
  }
  if (Array.isArray(s.hachi)) d.hachi = s.hachi.filter((c) => c && Object.hasOwn(SPECIES, c.kind)).slice(0, 8).map(creatureRec);
  if (Array.isArray(s.seats)) d.seats.forEach((seat, i) => { const e = obj(s.seats[i]); seat.moon = int(e.moon, seat.moon, 0, 2); });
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
  if (!Object.hasOwn(SPECIES, creature?.kind) || save.hachi.length >= 8) return false;
  save.hachi.push(creatureRec(creature)); return true;
}
export function removeFromHachi(save, i) { if (i >= 0 && i < save.hachi.length) save.hachi.splice(i, 1); }

export function recordCatch(save, c) {
  const e = save.zukan[c.kind] || (save.zukan[c.kind] = { n: 0, max: 0, iro: false, seen: true });
  e.n++; e.max = Math.max(e.max, c.size); if (c.iro) e.iro = true;
}
export function recordSeen(save, kind) {
  if (!save.zukan[kind]) save.zukan[kind] = { n: 0, max: 0, iro: false, seen: true };
}
