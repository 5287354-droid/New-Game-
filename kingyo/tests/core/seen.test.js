// 第四稿(設計 20〜22 章): 見えたとおりに取れる・前からも取れる・場が替わる合図
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, run } from './helpers.js';
import { makeFish } from '../../js/core/fish.js';
import { seen, resolveScoop, safeCap, tearChance } from '../../js/core/scoop.js';
import { SPECIES } from '../../js/core/species.js';
import { T } from '../../js/core/tuning.js';
import { startVenue } from '../../js/core/night.js';
import { makeRng } from '../../js/core/rng.js';

const DT = 1 / 60;
const solo = () => {
  const g = createGame({ seed: 2, seat: 1 });
  g.state.creatures.length = 0; g.state.rivals.length = 0; g.debug.queue.length = 0;
  return { g, s: g.state };
};

test('紙の上に見えている生き物は、どの種でも、逃げている最中でも、必ず入る', () => {
  for (const kind of Object.keys(SPECIES)) for (const off of [0, 0.5, 0.86]) {
    const { g, s } = solo();
    s.moonT = 30;                                    // 破れの話を外す
    g.input({ x: 0, z: 0, down: true }); for (let i = 0; i < 20; i++) g.step(DT);
    s.creatures.length = 0;
    const c = makeFish(999, kind, makeRng(1), { x: 0, z: 0, h: 1 }); s.creatures.push(c);
    const k = (T.view.H - T.view.poiY) / (T.view.H - c.y);        // 見えている位置で off だけ横に置く
    const m = SPECIES[kind].mid;
    Object.assign(c, { size: 1, x: off / k - Math.sin(c.h) * m, z: (s.poi.z - 8.5) / k + 8.5 - Math.cos(c.h) * m, fleeT: 1, alert: 1, burst: 4, speed: 4, vx: 4 });
    assert.ok(Math.abs(seen(c).x - off) < 1e-6 && Math.abs(seen(c).z - s.poi.z) < 1e-6);
    assert.deepEqual(g.preview().creatures, [999], kind);
    g.scoop(); const ev = run(g, 0.5);
    assert.ok(ev.some((e) => e.type === 'catch' && e.creatures.some((b) => b.id === 999)), `${kind} ${off}`);
  }
});

test('取りそこないは「破れた」と「ふちの外」だけ(何もなければ empty)', () => {
  const rng = makeRng(5);
  for (let i = 0; i < 3000; i++) {
    const list = Array.from({ length: rng.int(0, 4) }, (_, k) => ({ kind: rng.pick(['wakin', 'ranchu', 'demekin']), size: 1, x: rng.range(-1.5, 1.5), z: rng.range(-1.5, 1.5), y: -0.255, h: 0, speed: 0, vx: rng.range(-4, 4), vz: 0, alert: 1, fleeT: k % 2 }));
    const r = resolveScoop({ poi: { x: 0, z: 0 }, creatures: list, kigen: 1, wet: rng(), rng });
    if (r.torn) assert.ok(['wet', 'over', 'speed', 'heavy'].includes(r.reason), r.reason);
    else if (!r.caught.length) assert.ok(['edge', 'empty'].includes(r.reason), r.reason);
    else assert.equal(r.caught.length, r.hits.length);
  }
});

test('乾いた紙に和金: 1 匹は破れ 0%、2 匹は 5% 以下。preview も同じ', () => {
  const w = (x) => ({ kind: 'wakin', size: 1.2, x, z: 0, y: -0.255, h: 0, speed: 0, vx: -6, vz: 0, alert: 1 });
  for (const n of [1, 2]) {
    const rng = makeRng(n); let torn = 0;
    for (let i = 0; i < 4000; i++) torn += resolveScoop({ poi: { x: 0, z: 0, vx: 6 }, creatures: [w(0), w(0.1)].slice(0, n), kigen: T.paper.kigenMin, wet: 0.34, rng }).torn;
    assert.ok(torn / 4000 <= (n === 1 ? 0 : 0.06), `${n} ${torn}`);
  }
  const { g, s } = solo();
  s.creatures.push(makeFish(999, 'wakin', makeRng(1), { x: 0, z: 0 }));
  g.input({ x: 0, z: s.creatures[0].z, down: true }); for (let i = 0; i < 20; i++) g.step(DT);
  Object.assign(s.creatures[0], { x: s.poi.x, z: s.poi.z, y: -0.255, fleeT: 0 });
  assert.equal(g.preview().risk, 0);
});

// ふつうの指: 秒 150〜300px(3.3〜6.7)。反応は 0.2 秒遅れる
function trial(mode, seed) {
  const r = makeRng(seed * 31 + 7), g = createGame({ seed: seed * 17, seat: 3 }), s = g.state;
  if (seed % 4) startVenue(g.debug, seed % 4);
  for (let i = 0; i < 150 + seed % 200; i++) g.step(DT);
  g.drainEvents();
  const list = s.creatures.filter((c) => !c.leave && !(c.fleeT > 0) && ['wakin', 'ryukin', 'demekin', 'shubunkin', 'ranchu'].includes(c.kind) && Math.abs(c.x) < 2.4 && Math.abs(c.z) < 4);
  if (!list.length) return null;
  const c = list[r.int(0, list.length - 1)], V = r.range(3.3, 6.7), q = seen(c), cl = (v, m) => Math.max(-m, Math.min(m, v));
  const a = c.h + (mode === 'front' ? r.range(-1, 1) : Math.PI + r.range(-0.5, 0.5));
  let x = mode === 'tap' ? q.x + r.range(-0.2, 0.2) : cl(q.x + Math.sin(a) * 2.4, 3.95);
  let z = mode === 'tap' ? q.z + r.range(-0.2, 0.2) : cl(q.z + Math.cos(a) * 2.4, 6.4);
  const hist = [], ex = r.range(-0.25, 0.25), ez = r.range(-0.25, 0.25);
  let on = 0, t = 0;
  g.input({ x, z, down: true });
  if (mode === 'tap') { const n = Math.round(r.range(0.27, 0.4) * 60); for (let i = 0; i < n; i++) g.step(DT); }
  else for (; t < 3.5; t += DT) {
    hist.push({ ...seen(c), vx: c.vx, vz: c.vz }); if (hist.length > 12) hist.shift();
    const h = hist[0], dx = h.x + h.vx * 0.2 + ex - x, dz = h.z + h.vz * 0.2 + ez - z, d = Math.hypot(dx, dz) || 1;
    const k = mode === 'front' ? Math.min(V, d * 7) : Math.min(1.1, d * 3);
    x = cl(x + (dx / d * k + (mode === 'back' ? h.vx : 0)) * DT, 4); z = cl(z + (dz / d * k + (mode === 'back' ? h.vz : 0)) * DT, 6.5);
    g.input({ x, z, down: true }); g.step(DT);
    const e = seen(c);
    on = Math.hypot(e.x - s.poi.x, e.z - s.poi.z) < 0.7 && t > 0.25 ? on + DT : 0;
    if (on > 0.12) break;                            // 乗ったと見えたら、はなす
  }
  g.drainEvents(); g.scoop();
  let got = false;
  for (let i = 0; i < 20; i++) { g.step(DT); got ||= g.drainEvents().some((e) => e.type === 'catch' && e.creatures.some((b) => b.id === c.id)); }
  return got;
}
const rate = (mode) => { let n = 0, got = 0; for (let i = 1; i <= 400; i++) { const v = trial(mode, i); if (v !== null) { n++; got += v; } } return got / n; };

test('ふつうの指: 前から追って 65〜85%、後ろから 85% 以上、連打は 1/3 以下', () => {
  const front = rate('front'), back = rate('back'), tap = rate('tap');
  console.log(`# front ${front.toFixed(3)} back ${back.toFixed(3)} tap ${tap.toFixed(3)}`);
  assert.ok(front >= 0.65 && front <= 0.85, `front ${front}`);
  assert.ok(back >= 0.85 && back > front, `back ${back}`);
  assert.ok(tap <= back / 3, `tap ${tap}`);
});

test('場の替わり: 5 秒前から秒読み、1.2 秒は時計・濡れ・銭が止まり、ポイは無事に上がって指を置いたままなら戻る', () => {
  const { g, s } = solo();
  startVenue(g.debug, 1);
  s.venue.t = T.night.venueTime - 6;
  g.input({ x: 0, z: 0, down: true });
  const ev = [];
  const step = () => { g.step(DT); ev.push(...g.drainEvents()); };
  while (!s.night.turning) { s.poi.wet = 0.1; step(); }
  assert.deepEqual(ev.filter((e) => e.type === 'venue_warn').map((e) => e.left), [5, 4, 3, 2, 1]);
  const warn = ev.find((e) => e.type === 'venue_warn');
  assert.ok(warn.next.name && warn.next.lead && warn.next.index === 2);
  assert.ok(ev.some((e) => e.type === 'venue_turn') && ev.some((e) => e.type === 'cancel' && e.turn));
  const before = [s.night.clock, s.poi.wet, s.coins];
  assert.equal(g.scoop(), false); assert.equal(g.setPaper('nami'), false);
  g.input({ x: 0, z: 0, down: true });
  let n = 0;
  while (s.night.turning) { assert.ok(s.night.turning > 0 && s.night.turning <= 1); assert.equal(s.poi.phase, 'up'); assert.deepEqual([s.night.clock, s.poi.wet, s.coins], before); assert.ok(s.creatures.length <= 40); step(); n++; }
  assert.ok(Math.abs(n * DT - T.turn) < 0.05, String(n));
  assert.ok(ev.some((e) => e.type === 'scene_change' && e.index === 2));
  step(); assert.equal(s.poi.phase, 'water');
  assert.equal(s.venue.warn, false); assert.equal(s.venue.count, 0);
});

test('上げている最中に時間が来たら、結果が出てから替わる', () => {
  const { g, s } = solo();
  g.input({ x: 0, z: 0, down: true }); for (let i = 0; i < 20; i++) g.step(DT);
  s.venue.t = T.night.venueTime - DT; g.scoop();
  let caughtBeforeTurn = false;
  for (let i = 0; i < 30 && !s.night.turning; i++) { g.step(DT); if (g.drainEvents().some((e) => e.type === 'miss' || e.type === 'catch')) caughtBeforeTurn = true; }
  assert.ok(caughtBeforeTurn && s.night.turning > 0);
});

test('安全の守りは軽い 1〜2 匹だけ(らんちゅうや 3 匹は守らない)', () => {
  const h = (kind) => ({ c: { kind } });
  assert.equal(safeCap({ hits: [h('wakin')] }, 0.1), 0);
  assert.equal(safeCap({ hits: [h('ranchu')] }, 0.1), 1);
  assert.equal(safeCap({ hits: [h('wakin'), h('wakin'), h('wakin')] }, 0.1), 1);
  assert.equal(safeCap({ hits: [h('wakin')] }, 0.5), 1);
  assert.ok(tearChance(1, 0.5) > 0.9);
});

test('見た目の体の中心が紙の内側 0.85R にあれば、どの種・どの向き・どこでも入る。1.05R より外は入らない', () => {
  const rng = () => 0.99, poi = { x: 1.3, z: 2.1 };
  for (const kind of Object.keys(SPECIES)) for (let dir = 0; dir < 8; dir++) for (const size of [0.85, 1.2]) for (let k = 0; k < 16; k++) for (const [r, want] of [[0.85, 1], [1.06, 0]]) {
    const c = { kind, size, x: 0, z: 0, y: SPECIES[kind].y, h: dir * Math.PI / 4, speed: 0, vx: 0, vz: 0, alert: 1, fleeT: 1 };
    // 体の中心(原点から頭の向きへ mid)の見える位置が、ねらいの点に来るように原点を置く
    const a = k * Math.PI / 8, tx = poi.x + Math.sin(a) * r, tz = poi.z + Math.cos(a) * r;
    const { H, zc, poiY } = T.view, q = (H - poiY) / (H - c.y), m = SPECIES[kind].mid * size;
    c.x = tx / q - Math.sin(c.h) * m; c.z = (tz - zc) / q + zc - Math.cos(c.h) * m;
    const res = resolveScoop({ poi, creatures: [c], kigen: 1, wet: 0, rng });
    assert.equal(res.caught.length, want, `${kind} dir${dir} r${r}`);
  }
});
