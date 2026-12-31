// 仕掛け(設計 33 章)。G は game.js が作る内部の箱
import { T } from './tuning.js';
import { ITEMS } from './catalog.js';
import { SPECIAL_SAWAGI, isMoon } from './species.js';
import { spawn, edgePoint } from './night.js';
import { clamp, hyp } from './rng.js';

// 場所が無い時は、魚のいちばん多い所
function crowd(G) {
  const list = G.state.creatures.filter((c) => !c.leave);
  let best = { x: 0, z: 0 }, n = -1;
  for (const c of list) {
    const k = list.filter((o) => hyp(o.x - c.x, o.z - c.z) < 1.8).length;
    if (k > n) { n = k; best = { x: clamp(c.x, -2.8, 2.8), z: clamp(c.z, -4.8, 4.8) }; }
  }
  return best;
}
const near = (G, p) => { let best = edgePoint(G.rng); for (let i = 0; i < 5; i++) { const q = edgePoint(G.rng); if (hyp(q.x - p.x, q.z - p.z) < hyp(best.x - p.x, best.z - p.z)) best = q; } return best; };

export function refuse(G, id) {
  const s = G.state;
  if (s.over) return 'over';
  if (!id) return 'empty';
  if (s.night.turning) return 'turn';
  if (s.mikoshi || G.pending.mikoshi) return 'mikoshi';
  if (s.poi.phase === 'lift') return 'lift';
  if (s.item || (id === 'nioi' && (s.sawagi || G.pending.sawagi)) || (id === 'yobi' && s.moonT > 0)) return 'busy';
  return null;
}

export function startItem(G, id, at) {
  const s = G.state, I = ITEMS[id];
  const p = Number.isFinite(at?.x) && Number.isFinite(at?.z) ? { x: clamp(at.x, -T.INNER.x, T.INNER.x), z: clamp(at.z, -T.INNER.z, T.INNER.z) } : crowd(G);
  s.item = { id, x: p.x, z: p.z, left: I.dur, dur: I.dur };
  if (id === 'nioi') {
    const kind = G.rng.pick(SPECIAL_SAWAGI);
    spawn(G, kind, near(G, p), { special: true, life: T.spawn.special.stay, value: I.value, called: T.spawn.special.stay });
    G.emit('special', { kind });
  }
  if (id === 'yobi') for (let i = 0; i < I.n; i++) spawn(G, G.moonKind, near(G, p), { called: I.stay, value: I.value });
  if (id === 'dekapoi') s.poi.r = I.r;
  if (id === 'hanabi') {
    for (const c of s.creatures) if (!c.held) { c.speed = c.vx = c.vz = c.turn = 0; c.fleeT = 0; c.alert = 0; c.pushX = c.pushZ = 0; if (c.mode === 'flee') c.mode = 'swim'; }
    G.emit('firework', { x: p.x, z: p.z });
  }
  G.emit('item_start', { id, x: p.x, z: p.z, dur: I.dur });
}

export function endItem(G) {
  const s = G.state, w = s.item;
  if (!w) return;
  s.item = null;
  if (w.id === 'dekapoi') s.poi.r = G.baseR;
  if (w.id === 'esa') for (const c of s.creatures) c.feeding = false;
  G.emit('item_end', { id: w.id, x: w.x, z: w.z });
}

export function updateItem(G, dt) {
  const w = G.state.item;
  for (const c of G.state.creatures) if (c.called > 0) c.called -= dt;
  if (!w || w.left == null) return;
  w.left -= dt;
  if (w.left <= 0) endItem(G);
}

// 鉢の柄のある子が、ときどき泳いで来る(取れない。当たりに関係ない)
export function updateVisitors(G, dt) {
  const list = G.state.visitors;
  for (let i = list.length - 1; i >= 0; i--) {
    const v = list[i];
    v.age += dt; v.h = v.base + Math.sin(v.age * 1.3) * 0.25;
    v.x += Math.sin(v.h) * v.speed * dt; v.z += Math.cos(v.h) * v.speed * dt;
    if (v.age > 2 && (Math.abs(v.x) > 3.7 || Math.abs(v.z) > 6.2)) list.splice(i, 1);
  }
  if (!G.friends.length || list.length) return;
  G.friendT -= dt;
  if (G.friendT > 0) return;
  G.friendT = G.rng.range(35, 60);
  const f = G.rng.pick(G.friends), side = G.rng.sign(), base = -side * Math.PI / 2;
  list.push({ id: 'v' + G.nextId++, kind: f.kind, seed: f.seed, size: f.size, iro: f.iro, gara: f.gara, x: side * 3.65, z: G.rng.range(-3, 3), y: -0.45, h: base, base, speed: 0.6, age: 0 });
}
