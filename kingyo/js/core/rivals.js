// となりの客 3 人。すくう判定はプレイヤーと同じ resolveScoop を使う。
import { T } from './tuning.js';
import { SPECIES, isMoon } from './species.js';
import { resolveScoop, wetRate, seen, seenAt, nushiTouch } from './scoop.js';
import { startle } from './fish.js';
import { nushiHit } from './events.js';
import { clamp, hyp } from './rng.js';

const DEFS = [
  { id: 'yuta', name: 'ゆうた', color: 'green', seat: 'left', home: { x: -4.7, z: 1.2 }, box: [-3.7, 0.3, -3, 4],
    rest: [13, 20], speed: 6, rough: 3, wait: [0.1, 0.8], err: 0.5, patience: 2 },
  { id: 'fumi', name: 'ふみさん', color: 'wisteria', seat: 'right', home: { x: 4.7, z: 0.6 }, box: [-0.3, 3.7, -3, 4],
    rest: [22, 32], speed: 1.0, wait: [1.5, 6], err: 0.12, patience: 6 },
  { id: 'kitsune', name: '狐面の子', color: 'white', seat: 'far', home: { x: 0, z: -7.2 }, box: [-3.5, 3.5, -6, -1],
    rest: [22, 32], speed: 2.2, wait: [0.8, 3], err: 0.25, patience: 3.5 },
];

export function makeRivals(rng) {
  return DEFS.map((d) => ({
    id: d.id, name: d.name, color: d.color, seat: d.seat, x: d.home.x, z: d.home.z, vx: 0, vz: 0, speed: 0,
    r: T.rival.r, down: false, wet: 0, wear: 0, kigen: 1, phase: 'wait', hands: 1, takes: 0, tears: 0, t: rng.range(2, 6), target: null,
    nushiT: rng.range(2, 5), def: d, ox: 0, oz: 0,
  }));
}

function want(r, c, G) {
  const v = SPECIES[c.kind].value;
  if (c.called > 0 || (c.kind === 'kani' && !c.kogani)) return 0;   // 提灯ガニと、呼んだ子は、客はねらわない
  if (r.id === 'fumi') return c.kind === 'kani' ? 0 : SPECIES[c.kind].small ? 0 : 1;
  if (r.id === 'yuta') return isMoon(c.kind) ? 1.6 : c.kogani ? 1 : c.kind === 'kani' ? 1.5 : 1;
  return c.kind === 'kani' || v < 2 || SPECIES[c.kind].weight < 0.4 ? 0 : v;   // 狐面は大物だけ
}

function choose(G, r) {
  const [x0, x1, z0, z1] = r.def.box, p = G.state.poi;
  let best = null, bs = 0;
  for (const c of G.state.creatures) {
    if (c.leave || c.x < x0 || c.x > x1 || c.z < z0 || c.z > z1) continue;
    if (p.down && hyp(c.x - p.x, c.z - p.z) < 1.5 && G.rng() < 0.8) continue;
    const s = want(r, c, G) * (0.3 + G.rng());
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}

export function updateRivals(G, dt) {
  const s = G.state, rng = G.rng;
  for (const r of s.rivals) {
    const d = r.def;
    if (r.id === 'kitsune') r.hands = s.venue.index >= 7 ? 3 : s.venue.index >= 5 ? 2 : 1;
    const ox = r.x, oz = r.z;
    r.t -= dt;
    // 主を手伝う: ねらって動き、ポイを入れ、上げた瞬間の距離で当たりを決める
    // お題「主に三回」の分は、客が取りきらない
    const o = s.odai, mine = o && o.id === 'nushi' && !o.done ? o.need - o.n : 0;
    if (s.nushi && !s.nushi.done && s.nushi.need - s.nushi.hits > mine) {
      r.nushiT -= dt;
      if (r.nushiT <= 0 && r.phase === 'wait') {
        r.nushiT = rng.range(T.nushi.rivalEvery[0], T.nushi.rivalEvery[1]) * (r.id === 'fumi' ? 1.3 : 1);
        r.target = 'nushi'; r.phase = 'move'; r.t = 3; r.along = rng.range(-1, 1.2);
        r.ox = rng.range(-1, 1) * d.err; r.oz = rng.range(-1, 1) * d.err;
        r.kigen = rng.range(T.paper.kigenMin, T.paper.kigenMax);
      }
    }
    let goal = null;
    if (r.phase === 'wait') {
      goal = d.home;
      if (r.t <= 0) {
        const c = choose(G, r);
        if (c) {
          r.target = c.id; r.phase = 'move'; r.t = 3; r.ox = rng.range(-1, 1) * d.err; r.oz = rng.range(-1, 1) * d.err;
          r.kigen = rng.range(T.paper.kigenMin, T.paper.kigenMax);
        } else r.t = 1;
      }
    }
    if ((r.phase === 'move' || r.phase === 'in') && r.target === 'nushi') {
      const n = s.nushi;
      if (!n || n.done) { r.phase = 'wait'; r.down = false; r.t = 1; }
      else {
        const q = seenAt(n.x + Math.sin(n.h) * r.along, n.y, n.z + Math.cos(n.h) * r.along);
        goal = { x: q.x + r.ox, z: q.z + r.oz };
        const dist = hyp(goal.x - r.x, goal.z - r.z);
        if (r.phase === 'move') {
          if (dist < 1.2 || r.t <= 0) { r.phase = 'in'; r.down = true; r.wet = Math.max(r.wear, T.poi.freshWet); r.wait = 0.5; r.t = 4; }
        } else {
          r.wait -= dt; r.wet = Math.min(1, r.wet + wetRate(r.speed) * dt);
          if ((r.wait <= 0 && dist < 0.5) || r.t <= 0) { r.phase = 'lift'; r.t = T.poi.lift; }
        }
      }
    } else if (r.phase === 'move' || r.phase === 'in') {
      const c = s.creatures.find((q) => q.id === r.target && !q.leave);
      if (!c) { r.phase = 'wait'; r.down = false; r.t = 1; }
      else {
        const q = seen(c);
        goal = { x: q.x + Math.sin(c.mh) * c.speed * 0.2 + r.ox, z: q.z + Math.cos(c.mh) * c.speed * 0.2 + r.oz };
        const dist = hyp(goal.x - r.x, goal.z - r.z);
        if (r.phase === 'move' && (dist < 1.6 || r.t <= 0)) {
          r.phase = 'in'; r.down = true; r.wet = Math.max(r.wear, T.poi.freshWet); r.wait = rng.range(d.wait[0], d.wait[1]); r.t = d.patience;
          for (const q of s.creatures) { const dd = hyp(q.x - r.x, q.z - r.z); if (dd < 1.5) startle(q, 0.08 * (1 - dd / 1.5), r.x, r.z); }
        } else if (r.phase === 'in') {
          r.wait -= dt; r.wet = Math.min(1, r.wet + wetRate(r.speed) * dt);
          if ((r.wait <= 0 && dist < 0.6 * r.r) || r.t <= 0) { r.phase = 'lift'; r.t = T.poi.lift; }
        }
      }
    }
    if (r.phase === 'lift' && r.t <= 0) scoopRival(G, r);
    if (r.phase === 'cool' && r.t <= 0) { r.phase = 'wait'; r.down = false; r.t = rng.range(d.rest[0], d.rest[1]) / (1 + (r.hands - 1) * 0.3); }
    if (goal && r.phase !== 'lift') {
      const dx = goal.x - r.x, dz = goal.z - r.z, l = hyp(dx, dz);
      const step = Math.min(l, (r.phase === 'wait' ? 4 : r.target === 'nushi' ? Math.max(3.5, d.speed) : d.speed) * dt);
      if (l > 1e-4) { r.x += dx / l * step; r.z += dz / l * step; }
    }
    if (r.down) { r.x = clamp(r.x, -T.TANK.x, T.TANK.x); r.z = clamp(r.z, -T.TANK.z, T.TANK.z); }
    r.vx = (r.x - ox) / dt; r.vz = (r.z - oz) / dt; r.speed = hyp(r.vx, r.vz);
  }
}

function scoopRival(G, r) {
  const res = resolveScoop({ poi: r, creatures: G.state.creatures, kigen: r.kigen, wet: r.wet });
  const caught = res.caught.filter((c) => !(c.called > 0) && (c.kind !== 'kani' || c.kogani));   // 提灯ガニと呼んだ子は人にゆずる
  r.phase = 'cool'; r.t = 0.6; r.down = false;
  for (const c of G.state.creatures) { const d = hyp(c.x - r.x, c.z - r.z); if (d < 1.8) startle(c, 0.2 * (1 - d / 1.8), r.x, r.z); }
  if (nushiTouch(r, G.state.nushi)) nushiHit(G, r.id, r.x, r.z);
  if (caught.length) {
    r.takes += caught.length;
    G.emit('rival_catch', { by: r.id, x: r.x, z: r.z, creatures: caught.map(snap) });
    for (const c of caught) G.take(c, r.id);
  }
  // 客の紙も傷む(ゆうたは乱暴なので早い)。役目を終えたら替える
  r.wear += res.wear * (r.def.rough ?? 1) + 0.03 * (r.def.rough ?? 1);
  if (r.wear >= T.paper.spent) { r.wear = 0; r.tears++; G.emit('rival_tear', { by: r.id, x: r.x, z: r.z }); }
}

export const snap = (c) => ({ id: c.id, kind: c.kind, size: c.size, seed: c.seed, iro: c.iro, x: c.x, z: c.z, kogani: !!c.kogani });
