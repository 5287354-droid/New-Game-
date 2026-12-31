// おやじのお題(設計 12 章)。場ごとの専用の札から、その場で必ずできる物だけを出す。
import { T } from './tuning.js';
import { SPECIES, isMoon } from './species.js';
import { spawn, spawnSchool, edgePoint, venueDef } from './night.js';
import { isBig } from './scoop.js';

const DECK = {
  yoi: ['school', 'ushiro', 'pair'],
  hitomoshi: ['ushiro_kind', 'kani', 'double'],
  koji: ['chain', 'pair', 'ushiro'],
  kaze: ['flow', 'school', 'pair'],
  chozu: ['kani', 'big', 'sheet'],
  hasu: ['big', 'sheet', 'ushiro'],
  mizukagami: ['tsuki', 'chain', 'double'],
  hanabi: ['nushi'],
  asagao: ['school', 'ushiro', 'pair'],
  ramune: ['double', 'pair', 'sheet'],
  himawari: ['chain', 'pair', 'double'],
  kokage: ['big', 'sheet', 'ushiro'],
  suika: ['kani', 'big', 'sheet'],
  somen: ['flow', 'school', 'pair'],
  niji: ['tsuki', 'chain', 'double'],
  yuyake: ['nushi'],
};
const NEED = { school: 5, pair: 2, double: 2, chain: 2, sheet: 3, nushi: 3 };

function can(G, v, id) {
  if (id === 'school') return !!v.school;
  if (id === 'flow') return !!(v.flow?.x || v.flow?.z);
  if (id === 'tsuki') return v.tsuki + G.set.moon > 0;
  if (id === 'ushiro_kind') return 'demekin' in v.mix;
  if (id === 'big') return Object.keys(v.mix).some((k) => isBig({ kind: k }));
  if (id === 'nushi') return !G.stats.nushiUp && !G.state.nushi?.done;
  return true;
}

export function newOdai(G) {
  const s = G.state, v = venueDef(G), rng = G.rng;
  let list = (DECK[v.id] || ['pair', 'double']).filter((id) => can(G, v, id));
  if (s.paperOpen && !v.nushi) list.push('usu');
  if (!list.length) list = ['ushiro', 'double', 'chain'];
  const fresh = list.filter((id) => id !== s.odai?.id);
  if (fresh.length) list = fresh;
  const id = list[rng.int(0, list.length - 1)];
  const kind = id === 'school' ? v.school : id === 'ushiro_kind' ? 'demekin' : id === 'kani' ? id : id === 'tsuki' ? G.moonKind : null;
  const o = { id, kind, n: 0, need: NEED[id] || 1, done: false };
  s.odai = o;
  G.emit('odai_new', { odai: { ...o } });
}

// お題の生き物がいなくならないように
export function supplyOdai(G) {
  const s = G.state, o = s.odai;
  if (!o || o.done || s.sawagi) return;
  const live = s.creatures.filter((c) => !c.leave && !c.kogani);
  if (o.id === 'big') {
    const kind = Object.keys(venueDef(G).mix).find((k) => isBig({ kind: k }));
    if (kind && !live.some(isBig)) spawn(G, kind, edgePoint(G.rng));
    return;
  }
  if (!o.kind) return;
  const have = live.filter((c) => c.kind === o.kind).length;
  if (SPECIES[o.kind].small) {
    if (have < o.need && !s.mikoshi) spawnSchool(G, o.kind, G.rng.int(6, 8));
  } else if (have < 1 && !(isMoon(o.kind) && (s.mikoshi || s.moonT > 0))) spawn(G, o.kind, edgePoint(G.rng), o.kind === 'kani' ? { special: true } : {});
}

function progress(G, n) {
  const s = G.state, o = s.odai;
  o.n = Math.min(o.need, n);
  if (o.n < o.need) return;
  o.done = true; s.odaiDone++;
  s.coins += T.odai.coins; G.stats.earned += T.odai.coins;
  G.emit('odai_done', { id: o.id, kind: o.kind, count: s.odaiDone, coins: T.odai.coins });
  G.emit('coin', { n: T.odai.coins, x: s.poi.x, z: s.poi.z, total: s.coins });
}

export function odaiNushi(G) {
  const o = G.state.odai;
  if (o && !o.done && o.id === 'nushi') progress(G, o.n + 1);
}

// 自分のすくいの結果を数える
export function odaiResult(G, { caught, torn, spent, paper, chain = 0, behind = [], withFlow = false }) {
  const o = G.state.odai;
  if (!o || o.done) return;
  if (o.id === 'sheet') {                       // 1 枚の紙で何回すくえるか
    if (torn) o.n = 0; else if (caught.length) progress(G, o.n + 1);
    if (spent && !o.done) o.n = 0;
    return;
  }
  if (!caught.length) return;
  const count = (k) => caught.filter((c) => c.kind === k).length;
  if (o.id === 'school') progress(G, Math.max(o.n, count(o.kind)));
  else if (o.id === 'double') progress(G, Math.max(o.n, caught.length));
  else if (o.id === 'pair') progress(G, Math.max(o.n, ...caught.map((c) => count(c.kind))));
  else if (o.id === 'chain') progress(G, Math.max(o.n, chain));
  else if ((o.id === 'ushiro' && behind.length)
    || (o.id === 'ushiro_kind' && behind.some((c) => c.kind === o.kind))
    || (o.id === 'flow' && behind.length && withFlow)
    || (o.id === 'kani' && count('kani'))
    || (o.id === 'tsuki' && caught.some((c) => isMoon(c.kind)))
    || (o.id === 'big' && caught.some(isBig))
    || (o.id === 'usu' && paper === 'usu')) progress(G, 1);
}
