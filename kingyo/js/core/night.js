// 一夜の進行と銭、場の切りかわり、生き物の補充。G は game.js が作る内部の箱。
import { T, PAPERS, PAPER_FROM } from './tuning.js';
import { SPECIES, SPECIAL_SAWAGI, isMoon } from './species.js';
import { makeWave } from './venues.js';
import { newOdai, supplyOdai } from './odai.js';
import { makeFish } from './fish.js';
import { clamp, hyp } from './rng.js';

export const OMAKE_LINES = [
  'おや、空っぽかい。ほら、一枚おまけだ。',
  'しょうがねえなあ。内緒だぜ。',
  'これで最後だよ。ようく狙いな。',
];

export function spawn(G, kind, at = {}, extra = {}) {
  const c = makeFish(G.nextId++, kind, G.rng, at);
  Object.assign(c, extra);
  G.state.creatures.push(c);
  return c;
}

// 端の一点(左右か前後のはし)
export function edgePoint(rng) {
  if (rng() < 0.75) { const s = rng.sign(); return { x: s * 3.65, z: rng.range(-4.5, 4.5), h: -s * Math.PI / 2 }; }
  const s = rng.sign(); return { x: rng.range(-3, 3), z: s * 6.1, h: s > 0 ? Math.PI : 0 };
}

export function sendAway(c) {
  if (c.leave || c.held) return;
  const toSide = T.INNER.x - Math.abs(c.x) < (T.INNER.z - Math.abs(c.z)) * 1.3;
  c.leave = { a: toSide ? (c.x < 0 ? -Math.PI / 2 : Math.PI / 2) : (c.z < 0 ? Math.PI : 0), t: 0 };
  c.form = null; c.fleeT = 0;
}

export const mainCount = (G) => G.state.creatures.filter((c) => !c.leave && !c.kogani && !SPECIES[c.kind].small).length
  + G.queue.filter((q) => !SPECIES[q.kind].small).length;
const liveCount = (G) => G.state.creatures.filter((c) => !c.leave && !c.kogani && !SPECIES[c.kind].small).length;

export const venueDef = (G) => G.set.def.venues[G.state.venue.index];

// まとまって端から入る
export function enterWave(G, n, formType, kindFn, opts = {}) {
  const wave = makeWave(formType, n, G.rng, opts);
  const deficit = T.pop.min - liveCount(G);
  wave.forEach((w, i) => {
    const kind = kindFn(i);
    const at = { x: w.x, z: clamp(w.z, -6, 6), h: w.h, speed: 1.2, form: w.form };
    if (!w.delay || i < deficit) {
      if (w.delay) {
        // すぐ出す分: 道のりの順番 × 間隔だけ後ろ(lag)にして、縦にも列をずらす
        const ahead = w.delay * w.form.v;
        at.x = clamp(w.form.x0 + w.form.dx * ahead, -T.INNER.x, T.INNER.x);
        w.form.lag = -ahead;
      }
      spawn(G, kind, at, opts.extra ? { ...opts.extra } : {});
    } else G.queue.push({ t: w.delay, kind, at, extra: opts.extra });
  });
}

// 場の割合にいちばん足りていない種を返す(主役が 4〜6 割に保たれる)
export function nextKind(G, v = venueDef(G)) {
  const have = {}; let total = 0;
  const count = (k) => { if (k in v.mix) { have[k] = (have[k] || 0) + 1; total++; } };
  for (const c of G.state.creatures) if (!c.leave && !c.special && !c.kogani) count(c.kind);
  for (const q of G.queue) count(q.kind);
  const sum = Object.values(v.mix).reduce((a, b) => a + b, 0);
  let best = null, bs = -1e9;
  for (const [k, w] of Object.entries(v.mix)) {
    const score = w / sum * (total + 1) - (have[k] || 0) + G.rng() * 0.3;
    if (score > bs) { bs = score; best = k; }
  }
  return best;
}

// 一夜の最初の満月はやさしい。2 回目からは、三匹目が用心深くなる
export const moonShy = (G) => G.stats.moons > 0 && G.state.moon === T.moon.need - 1 && G.state.moonT <= 0;

export function venueWave(G) {
  const v = venueDef(G), n = Math.min(v.n, T.pop.max - mainCount(G) - 2);
  if (n <= 0) return;
  const fk = v.formKind, share = fk in v.mix ? v.mix[fk] / Object.values(v.mix).reduce((a, b) => a + b, 0) : 0;
  const lead = Math.round(n * Math.min(0.6, share));
  const main = Math.min(n, Math.max(4, lead));
  // 主役がまとまって形を作る(月の金魚の輪は、あとで tsuki の数をそろえる所で出す)
  if (!isMoon(fk)) enterWave(G, main, v.form, (i) => (i < lead ? fk : nextKind(G, v)));
  else enterWave(G, v.tsuki + G.set.moon, v.form, () => G.moonKind);
  for (let i = isMoon(fk) ? 0 : main; i < n; i++) {
    let p = edgePoint(G.rng);                          // ほかの子と重ならない所から入る
    for (let k = 0; k < 6 && G.state.creatures.some((c) => !c.leave && hyp(c.x - p.x, c.z - p.z) < 0.6); k++) p = edgePoint(G.rng);
    spawn(G, nextKind(G, v), p);
  }
}

export function spawnSchool(G, kind, n, at = edgePoint(G.rng), extra = {}) {
  const gid = G.nextGid++;
  G.groups.set(gid, { x: at.x, z: at.z, h: Math.atan2(-at.x, -at.z), timer: 2, kick: 0.6 });
  for (let i = 0; i < n; i++) {
    spawn(G, kind, { x: at.x + G.rng.range(-0.5, 0.5), z: at.z + G.rng.range(-0.6, 0.6), h: at.h, gid }, { ...extra });
  }
}

export function startVenue(G, index, first = false) {
  const s = G.state, v = G.set.def.venues[index];
  if (!first) {
    for (const c of s.creatures) if (!c.special && !c.kogani) sendAway(c);
    G.queue.length = 0;
  }
  Object.assign(s.venue, {
    index, id: v.id, name: v.name, variant: v.variant || null, total: G.set.def.venues.length, t: 0, timeLeft: T.night.venueTime, warn: false, count: 0, span: T.night.venueTime,
    stones: (v.stones || []).map((o) => ({ ...o })), leaves: v.leaves || [], firework: v.firework || 0,
    flow: { x: v.flow?.x || 0, z: v.flow?.z || 0 },
  });
  G.regroupT = 9; G.fireT = v.firework ? 3 : 0;
  venueWave(G);
  if (v.school) spawnSchool(G, v.school, G.rng.int(6, 9));
  const tsuki = v.tsuki + G.set.moon;
  const have = s.creatures.filter((c) => isMoon(c.kind) && !c.leave).length;
  for (let i = have + G.queue.filter((q) => isMoon(q.kind)).length; i < tsuki; i++) spawn(G, G.moonKind, edgePoint(G.rng));
  const crabs = s.creatures.filter((c) => c.kind === 'kani' && !c.leave && !c.kogani).length;
  if (first) for (let i = crabs; i < crabKeep(G); i++) spawn(G, 'kani', edgePoint(G.rng), { special: true });
  // はじめての夜は、3 つ目の場から厚紙と薄紙が出る
  if (!s.paperOpen && (G.nights > 0 || index >= PAPER_FROM)) { s.paperOpen = true; if (!first) G.emit('paper_open'); }
  G.emit('scene_change', { index, id: v.id, name: v.name, variant: v.variant || null });
  s.night.next = nextVenue(G);
  newOdai(G);
}

// 提灯ガニの数: 後半の場だけ 2 匹
const crabKeep = (G) => (G.state.venue.index >= T.spawn.kani.lateFrom ? T.spawn.kani.late : T.spawn.kani.keep);

// すいか: 浮いた石がゆっくり動く
export function driftStones(G) {
  const v = venueDef(G);
  if (!v.drift) return;
  const t = G.state.venue.t;
  G.state.venue.stones.forEach((o, i) => {
    const b = v.stones[i], a = i * 3.1;
    o.x = b.x + Math.sin(t * 0.22 + a) * 1.0 - Math.sin(a) * 1.0; o.z = b.z + Math.sin(t * 0.16 + a) * 1.3 - Math.sin(a) * 1.3;
  });
}

// 同じ場のあいだも、ときどき群れが形を組みなおす = 重なる瞬間がまた来る
function regroup(G) {
  const v = venueDef(G), rng = G.rng;
  const free = G.state.creatures.filter((c) => !c.leave && !c.form && !c.special && !c.sawagi && c.fleeT <= 0 && c.kind === (v.formKind || 'wakin'));
  const list = free.slice(0, 7);
  if (list.length < 3) return;
  const cx = clamp(list.reduce((s, c) => s + c.x, 0) / list.length, -1.2, 1.2);
  const cz = clamp(list.reduce((s, c) => s + c.z, 0) / list.length, -3, 3.5);
  const dir = rng.sign();
  list.forEach((c, i) => {
    c.formT = 0; c.formLife = rng.range(9, 12);
    if (v.form === 'ring') {
      const r = 1.5, a0 = -dir * i * (0.95 / r);
      c.form = { type: 'ring', cx, cz, r, dir, a0, v: 0.9, lag: 0 };
    } else {
      const s = v.form === 'march' ? (i % 2 ? -dir : dir) : dir;
      const zz = cz + (v.form === 'march' ? (i % 2 ? 0.35 : -0.35) : 0);
      const vel = v.form === 'column' ? 0.85 : v.form === 'stream' ? 1.9 : 1.15;
      const lag = (v.form === 'march' ? Math.floor(i / 2) : i) * 0.95;
      c.form = { type: v.form, x0: -s * 3.2, z0: zz, dx: s, dz: 0, span: 6.4, v: vel, lag };
    }
  });
}

const SAWAGI_FILL = { namazu: ['haze', 'dojo', 'haze', 'dojo', 'namazu'], kame: ['zari', 'wakin', 'zari', 'kame'], kaeru: ['kaeru', 'wakin'] };

// 上限を超えたら、控えを消すか、出ていってもらう。ふだんは小魚を数えず 16、さわぎは全部で 25
export function trim(G) {
  const st = G.state, busy = !!st.sawagi, mk = !!st.mikoshi;
  const counts = (k) => busy || mk || !SPECIES[k].small;
  const limit = busy ? T.sawagi.max : mk ? T.mikoshiOthers : T.pop.max;
  const all = st.creatures.filter((c) => !c.leave && !c.kogani && counts(c.kind));
  let over = all.length + G.queue.filter((q) => counts(q.kind)).length - limit;
  for (let i = G.queue.length - 1; i >= 0 && over > 0; i--) if (counts(G.queue[i].kind)) { G.queue.splice(i, 1); over--; }
  if (over > 0) {
    const free = all.filter((c) => !c.special && !(c.called > 0) && !isMoon(c.kind));
    const wanted = st.odai && !st.odai.done ? st.odai.kind : null;   // お題の生き物は最後まで残す
    const rank = (c) => (c.kind === wanted ? -1 : SPECIES[c.kind].small ? 2 : c.kind === 'wakin' ? 1 : 0);
    free.sort((p, q) => rank(q) - rank(p));
    for (const c of free.slice(0, over)) sendAway(c);
  }
  // 出ていく途中も含めて 40 匹まで。あふれたら、長く出ていこうとしている方から消す
  let extra = st.creatures.length - T.maxCreatures;
  if (extra <= 0) return;
  const gone = st.creatures.filter((c) => c.leave).sort((p, q) => q.leave.t - p.leave.t).slice(0, extra);
  for (const c of gone) st.creatures.splice(st.creatures.indexOf(c), 1);
}

export function updateSpawns(G, dt) {
  const s = G.state, v = venueDef(G), busy = !!s.sawagi;
  for (let i = G.queue.length - 1; i >= 0; i--) {
    const q = G.queue[i]; q.t -= dt;
    if (q.t <= 0) { G.queue.splice(i, 1); spawn(G, q.kind, q.at, q.extra ? { ...q.extra } : {}); }
  }
  // 出ていく生き物と、時間の来たお客さん
  for (let i = s.creatures.length - 1; i >= 0; i--) {
    const c = s.creatures[i];
    if (c.life != null) { c.life -= dt; if (c.life <= 0) sendAway(c); }
    if (c.leave) {
      c.leave.t += dt;
      if (Math.abs(c.x) > 3.55 || Math.abs(c.z) > 6.05 || c.leave.t >= T.leaveTime) s.creatures.splice(i, 1);
    }
  }
  // 風の場: 流れの先まで行ったら出ていき、上流から新しいのが来る
  if (v.form === 'stream') {
    for (const c of s.creatures) if (!c.leave && !c.form && c.x < -3.2 && c.kind === v.formKind && c.age > 3) sendAway(c);
  }
  supplyOdai(G);
  if (!busy) { G.regroupT -= dt; if (G.regroupT <= 0) { G.regroupT = G.rng.range(10, 13); regroup(G); } }

  // カニと月は、少し間をおいて戻ってくる
  const count = (k) => s.creatures.filter((c) => c.kind === k && !c.leave && !c.kogani).length;
  if (count('kani') < crabKeep(G)) {                 // 満月の多い縁日でも、同じ間隔で出る
    G.kaniT -= dt;
    if (G.kaniT <= 0) { G.kaniT = T.spawn.kani.delay * (1 + G.stats.mikoshi * T.spawn.kani.more); spawn(G, 'kani', edgePoint(G.rng), { special: true }); }
  }
  const two = s.moon === T.moon.need - 1 && s.moonT <= 0, first = G.stats.moons === 0;
  const shy = moonShy(G);
  // 神輿のあいだ月の金魚は沈む。先に 2 つ満たした人にだけ、三匹目が 1 匹残る
  const rich = v.tsuki > 2 && first ? v.tsuki + T.moon.firstExtra : v.tsuki;
  const keep = s.mikoshi ? (two ? 1 : 0) : shy ? T.moon.lastKeep + (v.tsuki > 2 ? 1 : 0) : rich + G.set.moon;
  if (shy || s.mikoshi) {
    const moons = s.creatures.filter((c) => isMoon(c.kind) && !c.leave && !(c.called > 0));
    if (moons.length > keep) { for (const c of moons.slice(keep)) sendAway(c); G.tsukiT = T.moon.lastDelay; }
  }
  if (!s.mikoshi && count(G.moonKind) < keep) {   // 神輿のあいだは、新しい月の金魚は出ない
    G.tsukiT -= dt;
    const delay = shy ? T.moon.lastDelay : v.tsuki > 2 ? (first ? T.moon.firstDelay : T.spawn.tsuki.richDelay) : T.spawn.tsuki.delay;
    G.tsukiT = Math.min(G.tsukiT, delay);
    if (G.tsukiT <= 0) { G.tsukiT = delay; spawn(G, G.moonKind, edgePoint(G.rng)); }
  }
  const n = mainCount(G), min = busy ? T.sawagi.min : T.pop.min, max = busy ? T.sawagi.max : T.pop.max;
  if (liveCount(G) < min) {
    const k = Math.min(min - liveCount(G), Math.max(0, max - n));
    if (busy) for (let i = 0; i < min - liveCount(G) && i < 25; i++) spawn(G, G.rng.pick(SAWAGI_FILL[s.sawagi.kind]), edgePoint(G.rng), { sawagi: true });
    else if (k > 0) enterWave(G, k, v.form === 'ring' ? 'march' : v.form, () => nextKind(G, v));
  }
  const clock = s.night.clock;
  if (G.specials.length && clock >= G.specials[0].at) {
    const sp = G.specials.shift();
    spawn(G, sp.kind, edgePoint(G.rng), { special: true, life: T.spawn.special.stay });
    G.emit('special', { kind: sp.kind });
  }
  if (G.guest && clock >= G.guest.at) {
    const g = G.guest; G.guest = null;
    spawn(G, g.kind, edgePoint(G.rng), { special: true, life: T.spawn.fuku.stay });
    G.emit('special', { kind: g.kind });
  }
  if (G.fuku && clock >= G.fuku) {
    G.fuku = 0; const p = edgePoint(G.rng), kind = G.set.def.fukuKind || 'fuku';
    spawn(G, kind, p, { special: true, life: T.spawn.fuku.stay });
    G.emit('special', { kind });
  }
}

export function planNight(G) {
  const rng = G.rng;
  const order = [...SPECIAL_SAWAGI].sort(() => rng() - 0.5);
  order.push(rng.pick(SPECIAL_SAWAGI));
  G.specials = T.spawn.special.times.map((t, i) => ({ at: t + rng.range(-8, 8), kind: order[i] }));
  G.fuku = rng() < G.set.def.fuku ? rng.range(40, 250) : 0;
  G.guest = rng() < G.set.def.guestChance ? { at: rng.range(30, 250), kind: rng.pick(G.set.def.guests) } : null;
  G.kaniT = T.spawn.kani.delay; G.tsukiT = T.spawn.tsuki.delay;
}

// 次の場の札(名と主役)
export function nextVenue(G) {
  const index = G.state.venue.index + 1, v = G.set.def.venues[index];
  return v ? { index, id: v.id, name: v.name, variant: v.variant || null, lead: v.formKind } : null;
}

// 場の時計。さわぎ・神輿・満月のあいだは止まる
export function updateClock(G, dt) {
  const s = G.state, n = s.night;
  const paused = !!(s.sawagi || s.mikoshi || s.moonT > 0);
  n.paused = paused;
  if (paused) return;
  const v = s.venue;
  v.t += dt; n.clock += dt;
  v.timeLeft = Math.max(0, T.night.venueTime - v.t);
  n.next = nextVenue(G);
  if (!n.next) { if (v.timeLeft <= 0 && !G.pending.mikoshi && !G.pending.sawagi && !s.nushi?.done) G.endNight(false); return; }   // 主が浮き上がる演出は最後まで
  if (v.timeLeft <= T.night.warn && v.timeLeft > 0) {
    if (!v.warn) { v.warn = true; G.emit('scene_warn', { next: n.next.id }); }
    const left = Math.ceil(v.timeLeft - 1e-6);
    if (left > 0 && left !== v.count) { v.count = left; G.emit('venue_warn', { left, next: n.next }); }
  }
  // 上げている最中なら、結果が出てから替える
  if (v.timeLeft <= 0 && !G.pending.mikoshi && !G.pending.sawagi && s.poi.phase !== 'lift') G.startTurn(n.next);
}

// 紙が買えなくなったらおまけ。尽きたら早じまい(払い済みの紙があるあいだは遊べる)
export function updateCoins(G) {
  const s = G.state;
  if (s.moonT > 0 || s.poi.phase !== 'up' || s.poi.used) return;
  if (s.coins >= G.cost(s.paper) || s.item?.id === 'dekapoi') return;
  const paid = G.paidSheet();
  if (s.paper !== 'nami' || paid) {
    const id = paid || 'nami';
    if (id !== s.paper) { G.useSheet(id); G.emit('paper_change', { id, reason: 'coins' }); return; }
  }
  if (s.omakeLeft > 0) {
    const line = OMAKE_LINES[T.night.omake - s.omakeLeft], n = G.cost('nami') - s.coins;
    s.omakeLeft--; s.coins += n; G.emit('omake', { line, left: s.omakeLeft, n });
  } else G.endNight(true);
}
