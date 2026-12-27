// 監査で見つかった不具合が戻らないように
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, run, scoopThese } from './helpers.js';
import { seen, seenAt, survey, nushiDist } from '../../js/core/scoop.js';
import { spawn } from '../../js/core/night.js';
import { defaultSave } from '../../js/core/save.js';

const carp = (o = {}) => ({ x: 0, z: 0, y: -0.255, h: 0, done: false, hits: 0, need: 8, t: 0, flash: 0, doneT: 0, ...o });

test('1: 底の生き物は、画面で見えている位置で当たる', () => {
  const crab = { kind: 'kani', size: 1, x: 2, z: -5, y: -1.85, h: 0, speed: 0, vx: 0, vz: 0, alert: 0 };
  const q = seen(crab);
  assert.ok(Math.abs(q.z - (8.5 - 13.5 * 37.255 / 38.85)) < 1e-9 && q.z - crab.z > 0.5);
  // 見えている位置にポイを置けば当たり、本当の座標から外側にずれると外れる
  assert.equal(survey({ x: q.x, z: q.z }, [crab]).hits.length, 1);
  assert.equal(survey({ x: q.x, z: q.z + 0.84 }, [crab]).hits.length, 1);
  assert.equal(survey({ x: q.x, z: q.z - 0.87 }, [crab]).hits.length, 0);
  assert.deepEqual(seenAt(1, -0.255, 2), { x: 1, z: 2 });
});

test('2: 客の主への上げは、客のポイが主の所にある時だけ', () => {
  let rivalHits = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const g = createGame({ seed });
    for (let i = 0; i < 7; i++) { g.state.venue.t = 35; run(g, 1 / 30); }
    for (let i = 0; i < 60 * 40 && !g.state.over; i++) {
      g.step(1 / 60);
      for (const e of g.drainEvents()) if (e.type === 'nushi_hit') {
        const r = g.state.rivals.find((q) => q.id === e.by), n = g.state.nushi;
        rivalHits++;
        assert.ok(Math.hypot(r.x - e.x, r.z - e.z) < 1e-9);
        assert.ok(nushiDist(r, n) <= r.r + 1e-9, `${e.by} ${nushiDist(r, n)}`);
      }
    }
  }
  assert.ok(rivalHits > 10, String(rivalHits));
});

test('3: 主は頭でも尾でも当たり、横に離れると外れる', () => {
  const n = carp({ h: Math.PI / 2 });
  for (const x of [-1.9, 0, 2.2, -2.8, 3.1]) assert.ok(nushiDist({ x, z: 0 }, n) <= 1.0, `x=${x}`);
  assert.ok(nushiDist({ x: 0, z: 1.1 }, n) > 1.0);
  assert.ok(nushiDist({ x: -3.0, z: 0 }, n) > 1.0);
});

test('4: 主に当てた上げに near_miss は出ない', () => {
  const g = createGame({ seed: 2 });
  g.state.nushi = carp(); g.debug.stats.nushiSeen = true;
  g.input({ x: 0, z: 0, down: true }); run(g, 0.35);
  g.state.creatures.length = 0;
  const c = spawn(g.debug, 'wakin', { x: 3, z: 5 });
  g.scoop();
  const ev = [];
  while (g.state.poi.phase === 'lift') {
    g.state.creatures.length = 1; Object.assign(c, { x: g.state.poi.x + 1.05, z: g.state.poi.z, y: -0.255, speed: 0, alert: 0 });
    Object.assign(g.state.nushi, { x: g.state.poi.x, z: g.state.poi.z, y: -0.255 });
    g.step(1 / 60); ev.push(...g.drainEvents());
  }
  assert.ok(ev.some((e) => e.type === 'nushi_hit' && e.by === 'you'));
  assert.ok(!ev.some((e) => e.type === 'near_miss'));
});

test('5: すくっていない夜は、貯金にも夜数にも入らない。すくえば入る', () => {
  const save = defaultSave();
  for (let i = 0; i < 100; i++) createGame({ seed: i + 1, save }).endNight();
  assert.equal(save.bankTotal, 0); assert.equal(save.nights, 0);
  const idle = createGame({ seed: 1, save }); run(idle, 420);
  assert.equal(idle.state.result.banked, false); assert.equal(save.bank, 0);
  const g = createGame({ seed: 1, save });
  scoopThese(g, []); g.endNight();
  assert.equal(save.nights, 1); assert.equal(save.bank, 19);
});

test('6: 主が浮き上がる途中で夜は終わらない', () => {
  const g = createGame({ seed: 2 });
  for (let i = 0; i < 7; i++) { g.state.venue.t = 35; run(g, 1 / 30); }
  run(g, 5);
  assert.ok(g.state.nushi);
  Object.assign(g.state.nushi, { done: true, doneT: 3 });
  g.debug.pending.sawagi = null; g.state.sawagi = null; g.state.mikoshi = null; g.state.moonT = 0;
  g.state.venue.t = 34.9;
  run(g, 2.5);
  assert.equal(g.state.over, false);
  assert.ok(g.state.nushi);
  run(g, 1);
  assert.equal(g.state.over, true);
});

test('神輿のあいだ月の金魚は増えず、合計は 40 匹以下', () => {
  const g = createGame({ seed: 5, seat: 1 });
  for (let i = 0; i < 5; i++) g.debug.take(spawn(g.debug, 'kani', { x: 3, z: 5 }), 'you');
  run(g, 2.5);
  const n = () => g.state.creatures.filter((c) => c.kind === 'tsuki' && !c.leave).length;
  assert.ok(g.state.mikoshi);
  assert.equal(n(), 0);
  for (let i = 0; i < 60; i++) { run(g, 0.25); assert.equal(n(), 0); assert.ok(g.state.creatures.length <= 40); }
});
