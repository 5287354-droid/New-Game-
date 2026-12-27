// 第三稿(設計 18 章): 逃げる魚と「スーッと後ろから」
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, run } from './helpers.js';
import { makeFish, updateFish } from '../../js/core/fish.js';
import { seen, survey, resolveScoop, payout, tearChance } from '../../js/core/scoop.js';
import { PAPERS } from '../../js/core/tuning.js';
import { spawn, startVenue } from '../../js/core/night.js';
import { makeRng, wrapAngle } from '../../js/core/rng.js';
import { makeBot, playNight } from '../../js/core/bot.js';

const DT = 1 / 60, KINDS = ['wakin', 'ryukin', 'demekin', 'shubunkin', 'wakin'];

// 魚 1 匹とポイ 1 本だけで、寄せ方を試す。side: 'front' | 'back'
function approach(seed, side, extra) {
  const rng = makeRng(seed), kind = KINDS[seed % KINDS.length];
  const c = makeFish(1, kind, rng, { x: 0, z: -1, h: 0 });
  const ctx = { rng, creatures: [c], flowAt: () => ({ x: 0, z: 0 }), leaves: [], stones: [], groups: new Map(), wary: 1, first: false, pois: [] };
  for (let i = 0; i < 20; i++) updateFish(c, DT, ctx);
  const dir = side === 'front' ? 1 : -1, q0 = seen(c);
  const p = { x: q0.x + Math.sin(c.h) * 3 * dir, z: q0.z + Math.cos(c.h) * 3 * dir, vx: 0, vz: 0, speed: 0, inWater: true, main: true };
  ctx.pois = [p];
  for (let i = 0; i < 60 * 6; i++) {
    const q = seen(c), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
    const sp = side === 'front' ? 0.9 : Math.hypot(c.vx, c.vz) + extra;
    // 後ろからは、魚の動きに合わせて滑らせる
    let vx = dx / d * sp, vz = dz / d * sp;
    if (side === 'back') { const k = Math.min(extra, d * 2); vx = c.vx + dx / d * k; vz = c.vz + dz / d * k; }
    p.vx = vx; p.vz = vz; p.speed = Math.hypot(vx, vz); p.x += vx * DT; p.z += vz * DT;
    updateFish(c, DT, ctx);
    if (c.on) return 'on';
    if (c.fleeT > 0) return 'fled';
  }
  return 'none';
}
const rate = (what, ...args) => { let n = 0; for (let s = 1; s <= 200; s++) if (approach(s, ...args) === what) n++; return n / 200; };

test('正面からゆっくり寄せても、乗る前に逃げる(7 割以上)', () => { const r = rate('fled', 'front'); assert.ok(r >= 0.7, String(r)); });
test('後ろから同じくらいの速さで寄せると乗る(8 割以上)', () => { const r = rate('on', 'back', 0.7); assert.ok(r >= 0.8, String(r)); });
test('後ろでも速すぎると逃げる(6 割以上)', () => { const r = rate('fled', 'back', 5); assert.ok(r >= 0.6, String(r)); });

test('真上から入れると、近くの魚の 7 割以上が輪の外へ出る', () => {
  let near = 0, out = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const g = createGame({ seed });
    startVenue(g.debug, 1 + (seed % 3)); run(g, 3);
    const c = g.state.creatures.find((o) => !o.leave && o.kind === 'wakin' && Math.abs(o.x) < 2.5 && Math.abs(o.z) < 4);
    if (!c) continue;
    const q = seen(c);
    g.input({ x: q.x, z: q.z, down: true }); run(g, 1 / 60);
    const list = g.state.creatures.filter((o) => !o.leave && !['kani', 'kame'].includes(o.kind) && Math.hypot(seen(o).x - q.x, seen(o).z - q.z) < 1);
    run(g, 0.8);
    near += list.length;
    out += list.filter((o) => Math.hypot(seen(o).x - q.x, seen(o).z - q.z) > 1).length;
  }
  assert.ok(near > 40 && out / near >= 0.7, `${out}/${near}`);
});

test('疲れた魚は取れる: 鈍くなり、正面からでも乗る', () => {
  let on = 0;
  for (let s = 1; s <= 100; s++) {
    const rng = makeRng(s), c = makeFish(1, 'wakin', rng, { x: 0, z: -1, h: 0 });
    const ctx = { rng, creatures: [c], flowAt: () => ({ x: 0, z: 0 }), leaves: [], stones: [], groups: new Map(), wary: 1, pois: [] };
    c.tiredT = 10;
    const p = { x: 0, z: 1.6, vx: 0, vz: 0, speed: 0, inWater: true, main: true };
    ctx.pois = [p];
    for (let i = 0; i < 300; i++) {
      const q = seen(c), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
      p.vx = dx / d * 1.6; p.vz = dz / d * 1.6; p.speed = 1.6; p.x += p.vx * DT; p.z += p.vz * DT;
      updateFish(c, DT, ctx); c.tiredT = 10;
      if (c.on) { on++; break; }
      if (c.fleeT > 0) break;
    }
  }
  assert.ok(on >= 60, String(on));
});

test('2 回続けて逃げると疲れる。逃げた魚は数秒で落ち着く。蹴って滑り、向きは飛ばない', () => {
  const rng = makeRng(3), c = makeFish(1, 'wakin', rng, { x: 0, z: 0, h: 0 });
  const ctx = { rng, creatures: [c], flowAt: () => ({ x: 0, z: 0 }), leaves: [], stones: [], groups: new Map(), wary: 1, pois: [] };
  for (let n = 0; n < 2; n++) {
    c.alert = 1; c.scareX = c.x; c.scareZ = c.z + 1;
    let h = c.h, fast = 0, t = 0;
    do {
      updateFish(c, DT, ctx); t += DT; fast = Math.max(fast, c.speed);
      assert.ok(Math.abs(wrapAngle(c.h - h)) <= 0.2); h = c.h;
    } while (c.fleeT > 0);
    assert.ok(fast >= 2 && c.speed < 1.2 && t < 2, `${fast} ${c.speed} ${t}`);
    assert.ok(c.alert < 0.4);
  }
  assert.ok(!(c.tiredT > 0), '追われている間は疲れが出ない');
  for (let i = 0; i < 90; i++) updateFish(c, DT, ctx);   // いちど離れて落ち着くと出る
  assert.ok(c.tiredT > 2);
  for (let i = 0; i < 60 * 6; i++) updateFish(c, DT, ctx);
  assert.ok(c.alert < 0.05 && !(c.fleeT > 0));
});

test('どの場でも、10 秒以上ひとつも取れる機会が無い時間が続かない', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const g = createGame({ seed, venueSet: ['natsu', 'yoimiya', 'kawadoko', 'yako'][seed % 4] });
    let gap = 0;
    playNight(g, makeBot(['novice', 'normal', 'expert'][seed % 3], seed), 60 * 1600, (gm) => {
      const ok = gm.state.creatures.some((c) => !c.leave && !(c.fleeT > 0) && c.alert < 0.7 && c.y < 0.15 && Math.abs(c.x) < 3.5 && Math.abs(c.z) < 6);
      gap = ok ? 0 : gap + 1;
      assert.ok(gap < 600, `seed ${seed} ${gm.state.venue.id} ${gm.state.t}`);
    });
  }
});

test('後ろ寄せ: 重さ 25% 引きで ushiro が付く。たわみと、破れた穴の位置・乗っていた魚', () => {
  const g = createGame({ seed: 2 });
  const s = g.state;
  s.creatures.length = 0; s.rivals.length = 0;
  const c = makeFish(999, 'wakin', makeRng(1), { x: 0, z: 0, h: 0 });
  c.size = 1; s.creatures.push(c);
  const put = () => { const q = seen(c); return { x: q.x, z: q.z }; };
  g.input({ ...put(), down: true }); g.step(DT);
  c.fleeT = 0; c.alert = 0;
  for (let i = 0; i < 20; i++) { g.input({ ...put(), down: true }); c.fleeT = 0; c.alert = 0; g.step(DT); }
  assert.ok(c.on && s.poi.sag > 0, String(s.poi.sag));
  assert.ok(Math.hypot(s.poi.sagAt.x, s.poi.sagAt.z) <= 1);
  c.fromBack = true; s.poi.wet = 1; s.poi.vx = 0; s.poi.vz = 1;
  c.size = 4;   // 重くして必ず破る
  g.drainEvents(); g.scoop();
  for (let i = 0; i < 20; i++) g.step(DT);
  const e = g.drainEvents().find((x) => x.type === 'tear');
  assert.ok(e && e.load > 0 && Math.hypot(e.hole.x, e.hole.z) <= 1 && e.lost[0].id === 999 && 'rx' in e.lost[0], JSON.stringify(e));
});

test('後ろ寄せの成立は catch.ushiro に出る', () => {
  let n = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const g = createGame({ seed });
    playNight(g, makeBot('expert', seed));
    n += g.state.result.ushiro;
  }
  assert.ok(n > 10, String(n));
});

// ---- 2 回目の試遊の直し ----
const solo = (kind = 'wakin') => {
  const g = createGame({ seed: 2, seat: 1 });
  const s = g.state;
  s.creatures.length = 0; s.rivals.length = 0; g.debug.queue.length = 0;
  const c = makeFish(999, kind, makeRng(1), { x: 0, z: 0, h: 0 }); c.size = 1; s.creatures.push(c);
  return { g, s, c };
};

test('沈みきる前にはなすと銭は減らず、輪の中の魚は必ず散る', () => {
  for (const moon of [0, 10]) {
    const { g, s, c } = solo();
    s.moonT = moon;
    const q = seen(c);
    g.input({ x: q.x, z: q.z, down: true }); g.step(DT);
    assert.ok(c.fleeT > 0 && !c.on && s.poi.sinking);
    for (let i = 0; i < 4; i++) g.step(DT);
    const coins = s.coins;
    assert.equal(g.preview().creatures.length, 0);
    assert.equal(g.scoop(), false);
    assert.equal(s.coins, coins); assert.equal(s.poi.phase, 'up');
    assert.ok(g.drainEvents().some((e) => e.type === 'cancel' && e.sink));
  }
});

test('逃げている魚は紙に残らない', () => {
  const rng = () => 0.99;
  const c = { kind: 'wakin', size: 1, x: 0, z: 0, y: -0.255, h: 0, speed: 0, vx: 0, vz: 0, alert: 0, fleeT: 0.5 };
  const r = resolveScoop({ poi: { x: 0, z: 0 }, creatures: [c], kigen: 1, wet: 0, rng });
  assert.ok(!r.caught.length && r.reason === 'fled');
});

test('正面から追い回しても、取れるのは後ろ寄せの半分以下', () => {
  let front = 0, back = 0, n = 0;
  for (let seed = 1; seed <= 100; seed++) {
    for (const mode of ['front', 'back']) {
      const rng = makeRng(seed), c = makeFish(1, 'wakin', rng, { x: 0, z: 0, h: seed });
      const ctx = { rng, creatures: [c], flowAt: () => ({ x: 0, z: 0 }), leaves: [], stones: [], groups: new Map(), wary: 1, pois: [] };
      const dir = mode === 'front' ? 1 : -1, q0 = seen(c);
      const p = { x: q0.x + Math.sin(c.h) * 2.4 * dir, z: q0.z + Math.cos(c.h) * 2.4 * dir, vx: 0, vz: 0, speed: 0, inWater: true, main: true, travel: 0 };
      ctx.pois = [p];
      let on = 0;
      for (let i = 0; i < 180; i++) {
        const q = seen(c), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
        const k = Math.min(mode === 'front' ? 3.3 : 0.7, d * 6);
        p.vx = dx / d * k + (mode === 'back' ? c.vx : 0); p.vz = dz / d * k + (mode === 'back' ? c.vz : 0);
        p.speed = Math.hypot(p.vx, p.vz); p.x += p.vx * DT; p.z += p.vz * DT; p.travel += p.speed * DT;
        updateFish(c, DT, ctx);
        on = c.on && c.fleeT <= 0 && d < 0.5 ? on + 1 : 0;
        if (on >= 7) { if (mode === 'front') front++; else back++; break; }
      }
    }
    n++;
  }
  assert.ok(back / n >= 0.75 && front <= back / 2, `front ${front} back ${back}`);
});

test('後ろから寄せれば、途中で少し止まっても「おみごと」(85% 以上)', () => {
  let on = 0, ushiro = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const rng = makeRng(seed), c = makeFish(1, 'wakin', rng, { x: 0, z: -1, h: 0 });
    const ctx = { rng, creatures: [c], flowAt: () => ({ x: 0, z: 0 }), leaves: [], stones: [], groups: new Map(), wary: 1, pois: [] };
    const q0 = seen(c);
    const p = { x: q0.x + rng.range(-0.8, 0.8), z: q0.z - 2.4, vx: 0, vz: 0, speed: 0, inWater: true, main: true, travel: 0 };
    ctx.pois = [p];
    for (let i = 0; i < 360; i++) {
      const q = seen(c), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
      const k = Math.min(0.8, d * 2), pause = c.on;
      p.vx = pause ? 0 : c.vx + dx / d * k; p.vz = pause ? 0 : c.vz + dz / d * k;
      p.speed = Math.hypot(p.vx, p.vz); p.x += p.vx * DT; p.z += p.vz * DT; p.travel += p.speed * DT;
      updateFish(c, DT, ctx);
      if (c.on) { on++; if (c.fromBack) ushiro++; break; }
      if (c.fleeT > 0) break;
    }
  }
  assert.ok(on >= 70 && ushiro / on >= 0.85, `${ushiro}/${on}`);
});

test('おみごと連続: +1 +2 +3(上限 3)。正面取りで切れる', () => {
  const { g, s } = solo();
  const one = (ushiro) => {
    s.creatures.length = 0; s.odai = null;
    const c = makeFish(1000, 'wakin', makeRng(1), { x: 0, z: 0, h: 0 }); c.size = 0.85; s.creatures.push(c);
    s.poi.wet = 0;
    g.input({ x: 0, z: 0, down: true });
    const pin = () => Object.assign(c, { x: s.poi.x, z: s.poi.z, y: -0.255, fleeT: 0, alert: 0, speed: 0, vx: 0, vz: 0, on: true, fromBack: ushiro, ride: 0, settle: 99 });
    for (let i = 0; i < 20; i++) { pin(); g.step(DT); }
    g.drainEvents(); pin(); g.scoop();
    const ev = [];
    for (let i = 0; i < 60; i++) { if (s.poi.phase === 'lift') pin(); g.step(DT); ev.push(...g.drainEvents()); }
    return ev.find((e) => e.type === 'catch');
  };
  const got = [true, true, true, true, true, false, true].map((u) => one(u));
  assert.deepEqual(got.map((e) => e.ushiroChain), [1, 2, 3, 4, 5, 0, 1]);
  assert.deepEqual(got.map((e) => e.chainBonus), [0, 1, 2, 3, 3, 0, 0]);
});

test('厚紙は大物と二匹以上に強く、薄紙は二匹以上だとまず破れる', () => {
  const f = (kind, x) => ({ kind, size: 1, x, z: 0, y: -0.255, h: 0, speed: 0, vx: 0, vz: 0, alert: 0 });
  const two = [f('wakin', 0.2), f('wakin', -0.2)];
  const load = (list, paper) => survey({ x: 0, z: 0 }, list, 1, PAPERS[paper]).load;
  assert.ok(load([f('demekin', 0)], 'atsu') < load([f('demekin', 0)], 'nami') * 0.8);
  assert.ok(load(two, 'usu') > load(two, 'nami') * 2);
  assert.ok(tearChance(load(two, 'usu'), PAPERS.usu.strength) > 0.9);
  assert.ok(tearChance(load([f('wakin', 0.2)], 'usu'), PAPERS.usu.strength) < 0.4);
  assert.equal(payout(two, 0, undefined, PAPERS.atsu.plus).coins, payout(two).coins + 1);
});

test('お題: 場ごとに 2 つ以上、続けて同じにならない。花火は主に三回', () => {
  const seenIds = {};
  for (let seed = 1; seed <= 40; seed++) {
    const g = createGame({ seed });
    let prev = g.state.odai.id;
    (seenIds.yoi ||= new Set()).add(prev);
    for (let v = 1; v < 8; v++) {
      startVenue(g.debug, v);
      const o = g.state.odai, id = g.state.venue.id;
      assert.notEqual(o.id, prev); prev = o.id;
      (seenIds[id] ||= new Set()).add(o.id);
    }
    assert.equal(g.state.odai.id, 'nushi'); assert.equal(g.state.odai.need, 3);
  }
  for (const [id, set] of Object.entries(seenIds)) if (id !== 'hanabi') assert.ok(set.size >= 2, id);
  const g = createGame({ seed: 1 });
  startVenue(g.debug, 7); run(g, 5);
  const n = g.state.nushi;
  for (let i = 0; i < 3; i++) {
    g.state.creatures.length = 0;
    g.input({ x: 0, z: 0, down: true });
    for (let k = 0; k < 20; k++) { Object.assign(n, { x: g.state.poi.x, z: g.state.poi.z, y: -0.255 }); g.step(DT); }
    g.scoop();
    while (g.state.poi.phase !== 'up') { Object.assign(n, { x: g.state.poi.x, z: g.state.poi.z, y: -0.255 }); g.step(DT); }
  }
  assert.ok(g.state.odai.done);
});
