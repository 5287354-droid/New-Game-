// 3 つのさわぎ・かに神輿・満月のポイ・夜の主・花火
import { T } from './tuning.js';
import { startle } from './fish.js';
import { spawn, spawnSchool, sendAway, edgePoint, venueWave, venueDef, mainCount, enterWave } from './night.js';
import { SPECIES, isMoon } from './species.js';
import { clamp, wrapAngle, hyp } from './rng.js';

export const GATHER_POINTS = [{ x: -1.8, z: -2 }, { x: 1.6, z: 0.8 }, { x: -1.2, z: 3 }, { x: 1.2, z: -3.2 }];

export function lightLantern(G, by, x, z) {
  const s = G.state;
  if (by !== 'you' || s.mikoshi || G.pending.mikoshi) return;     // 提灯は自分の力で
  s.lanterns = Math.min(T.lantern.need, s.lanterns + 1);
  G.emit('lantern', { n: s.lanterns, by, x, z });
  if (s.lanterns === 3) G.hint('lantern3');
  if (s.lanterns >= T.lantern.need) G.pending.mikoshi = true;
}

export function queueSawagi(G, kind) {
  if (G.state.sawagi || G.pending.sawagi) return;
  G.pending.sawagi = kind;
}

export function addMoon(G) {
  const s = G.state;
  if (s.moonT > 0) return;
  s.moon = Math.min(T.moon.need, s.moon + 1);
  G.emit('moon', { n: s.moon });
  if (s.moon >= T.moon.need) {
    s.moonT = T.moon.time; s.poi.moon = true; s.poi.wet = 0; G.stats.moons++;
    G.emit('moon_full', { dur: T.moon.time });
  }
}

function startSawagi(G, kind) {
  const s = G.state, rng = G.rng;
  for (const c of s.creatures) if (!c.kogani && !isMoon(c.kind) && c.kind !== 'kani') sendAway(c);
  G.queue.length = 0;
  s.sawagi = { kind, t: 0, dur: T.sawagi.time, beat: 0, beatT: 0, onBeat: false, gather: null, bandT: 0 };
  G.stats.sawagi++;
  const x = { sawagi: true };
  const put = (k, n) => { for (let i = 0; i < n; i++) spawn(G, k, { x: rng.range(-3.4, 3.4), z: rng.sign() * rng.range(3.5, 6) }, { ...x }); };
  if (kind === 'kame') {
    const upa = G.set.id === 'kawadoko' || G.set.id === 'yako' ? 8 : G.set.id === 'yoimiya' ? 2 : rng() < 0.1 ? 1 : 0;
    put('kame', 4); put('upa', upa); put('zari', 7); put('wakin', 11 - upa);
  }
  if (kind === 'kaeru') { put('kaeru', 9); put('wakin', 7); spawnSchool(G, 'otama', 4, edgePoint(rng), x); spawnSchool(G, 'otama', 3, edgePoint(rng), x); }
  if (kind === 'namazu') { put('haze', 6); put('dojo', 6); put('namazu', 2); put('wakin', 3); }
  G.emit('sawagi_start', { kind, dur: T.sawagi.time });
}

function band(G) {
  const rng = G.rng, side = rng.sign();
  if (mainCount(G) > T.sawagi.max - 5) return;
  const kinds = ['namazu', 'haze', 'dojo', 'haze', 'dojo', 'haze'];
  enterWave(G, 6, 'column', (i) => kinds[i], { side, z: rng.range(-4, 4), v: 1.7, wave: 0.7, extra: { sawagi: true, formLife: 6, exit: true } });
}

function updateSawagi(G, dt) {
  const s = G.state, w = s.sawagi;
  w.t += dt;
  if (w.kind === 'namazu') {
    w.bandT -= dt;
    if (w.bandT <= 0) { w.bandT = 1.3; band(G); }
    for (const c of s.creatures) if (c.exit && !c.leave && !c.form && c.age > 3) sendAway(c);
  }
  if (w.kind === 'kaeru') {
    w.beatT += dt;
    if (w.beatT >= T.sawagi.beat) {
      w.beatT -= T.sawagi.beat; w.beat++;
      G.emit('beat', { n: w.beat });
    }
    w.onBeat = Math.min(w.beatT, T.sawagi.beat - w.beatT) <= T.sawagi.beatWindow;
    const g = GATHER_POINTS[Math.floor(w.beat / 4) % GATHER_POINTS.length];
    w.gather = { x: g.x, z: g.z, pulse: w.beatT };
  }
  if (w.t >= w.dur) {
    for (const c of s.creatures) if (c.sawagi) sendAway(c);
    s.sawagi = null;
    G.emit('sawagi_end', { kind: w.kind });
    venueWave(G);
    const sc = venueDef(G).school;
    if (sc && !s.creatures.some((c) => c.kind === sc && !c.leave)) spawnSchool(G, sc, G.rng.int(6, 8));
  }
}

function startMikoshi(G) {
  const s = G.state;
  s.mikoshi = { x: 0, z: 0.3, t: 0, dur: T.mikoshi.time, beat: 0, beatT: T.mikoshi.beat - 0.6, last: false };
  G.stats.mikoshi++;
  for (const c of s.creatures) if (SPECIES[c.kind].small) sendAway(c);     // 子ガニの場所をあける
  G.queue.length = 0;
  G.emit('mikoshi_start', { x: 0, z: 0.3, dur: T.mikoshi.time });
}

// 子ガニは 3〜4 匹のかたまりで飛び出す = 拍の直後に、まとめてすくえる
function burst(G, m, want) {
  const rng = G.rng, K = T.mikoshi;
  const alive = G.state.creatures.filter((c) => c.kogani && !c.leave).length;
  const n = Math.min(want, K.maxAlive - alive);
  if (n <= 0) return;
  const clumps = Math.max(1, Math.ceil(n / 4)), a0 = rng.range(0, Math.PI * 2);
  for (let i = 0; i < n; i++) {
    const k = i % clumps, a = a0 + k * Math.PI * 2 / clumps;
    const c = spawn(G, 'kani', { x: m.x + Math.sin(a) * 1.3 + rng.range(-0.3, 0.3), z: m.z + Math.cos(a) * 1.3 + rng.range(-0.3, 0.3), h: a },
      { kogani: true, value: K.value, weight: K.weight, life: K.life + rng.range(-0.5, 0.5), size: 0.8 });
    c.off = rng.sign() * Math.PI / 2; c.mh = a; c.h = wrapAngle(a - c.off); c.wander = a;
    if (m.beat >= 2) c.fast = true;
    c.speed = c.fast ? K.speed2 : K.speed; c.mode = 'walk'; c.timer = 1.4;
  }
  G.emit('kogani', { x: m.x, z: m.z, n });
}

const rngInt = (G) => G.rng.int(6, 8);

function updateMikoshi(G, dt) {
  const s = G.state, m = s.mikoshi, K = T.mikoshi;
  m.t += dt; m.beatT += dt;
  if (m.beatT >= K.beat && !m.last) {
    m.beatT -= K.beat; m.beat++;
    m.last = m.t + K.beat > m.dur - 2;
    G.emit('beat', { n: m.beat, wasshoi: true, last: m.last });
    if (m.beat === 2) for (const c of s.creatures) if (c.kogani) c.fast = true;
    burst(G, m, m.last ? K.lastBurst : G.rng.int(K.burst[0], K.burst[1]));
  }
  if (m.t >= m.dur) {
    for (const c of s.creatures) if (c.kogani) sendAway(c);
    s.mikoshi = null; s.lanterns = 0;
    const sc = venueDef(G).school;
    if (sc && !s.sawagi) spawnSchool(G, sc, rngInt(G));
    G.emit('mikoshi_end', {});
  }
}

export function nushiHit(G, by, x, z) {
  const s = G.state, n = s.nushi;
  if (!n || n.done) return false;
  n.hits++; n.flash = 0.4;
  G.emit('nushi_hit', { by, hits: n.hits, need: n.need, left: n.need - n.hits, x, z });
  if (n.hits >= n.need) {
    n.done = true; n.doneT = 3; G.stats.nushiUp = true;
    s.coins += T.nushi.reward; G.stats.earned += T.nushi.reward;
    G.emit('nushi_up', { x: n.x, z: n.z, coins: T.nushi.reward });
    G.emit('coin', { n: T.nushi.reward, x: n.x, z: n.z, total: s.coins });
  }
  return true;
}

function updateNushi(G, dt) {
  const s = G.state, v = venueDef(G);
  if (!s.nushi && v.nushi && s.venue.t >= T.nushi.appear && !G.stats.nushiSeen) {
    G.stats.nushiSeen = true;
    s.nushi = { x: 0, z: -3, h: 0, y: -1.8, hits: 0, need: T.nushi.need, done: false, doneT: 0, flash: 0, t: 0, variant: G.set.def.nushi };
    G.emit('nushi_appear', { x: 0, z: -3, variant: G.set.def.nushi });
  }
  const n = s.nushi;
  if (!n) return;
  if (n.flash > 0) n.flash -= dt;
  if (n.done) { n.y = Math.min(0, n.y + dt); n.doneT -= dt; if (n.doneT <= 0) s.nushi = null; return; }
  n.t += dt;
  const k = T.nushi.speed / 1.3;
  const tx = Math.sin(n.t * 0.55 * k) * 2.1, tz = -Math.cos(n.t * 0.34 * k) * 3.4;
  const ox = n.x, oz = n.z;
  n.x += (tx - n.x) * Math.min(1, dt * 1.5); n.z += (tz - n.z) * Math.min(1, dt * 1.5);
  if (hyp(n.x - ox, n.z - oz) > 1e-5) n.h = wrapAngle(n.h + clamp(wrapAngle(Math.atan2(n.x - ox, n.z - oz) - n.h), -2 * dt, 2 * dt));
  const ty = -1.8 + 1.5 * (n.hits / n.need);
  n.y += clamp(ty - n.y, -dt, dt);
}

function updateFirework(G, dt) {
  const s = G.state;
  if (!s.venue.firework) return;
  G.fireT -= dt;
  if (G.fireT > 0) return;
  G.fireT = s.venue.firework + G.rng.range(-1, 1);
  const x = G.rng.range(-3, 3), z = G.rng.range(-5, 5);
  for (const c of s.creatures) { startle(c, 0.45, x, z); c.wander += G.rng.range(-1.2, 1.2); c.speed += 0.5; }
  G.emit('firework', { x, z });
}

export function updateEvents(G, dt) {
  const s = G.state;
  if (s.moonT > 0) {
    s.moonT -= dt;
    if (s.moonT <= 0) { s.moonT = 0; s.moon = 0; s.poi.moon = false; G.emit('moon_end', {}); }
  }
  if (!s.sawagi && !s.mikoshi) {
    if (G.pending.mikoshi) { G.pending.mikoshi = false; startMikoshi(G); }
    else if (G.pending.sawagi) { const k = G.pending.sawagi; G.pending.sawagi = null; startSawagi(G, k); }
  }
  if (s.sawagi) updateSawagi(G, dt);
  if (s.mikoshi) updateMikoshi(G, dt);
  updateNushi(G, dt);
  updateFirework(G, dt);
}
