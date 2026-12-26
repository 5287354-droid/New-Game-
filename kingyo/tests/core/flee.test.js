// 第三稿(設計 18 章): 逃げる魚と「スーッと後ろから」
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, run } from './helpers.js';
import { makeFish, updateFish } from '../../js/core/fish.js';
import { seen } from '../../js/core/scoop.js';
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
