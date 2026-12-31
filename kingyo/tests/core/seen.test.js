// 第四稿(設計 20〜22 章): 見えたとおりに取れる・前からも取れる・場が替わる合図
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, run } from './helpers.js';
import { makeFish } from '../../js/core/fish.js';
import { seen, resolveScoop } from '../../js/core/scoop.js';
import { SPECIES } from '../../js/core/species.js';
import { T, PAPERS } from '../../js/core/tuning.js';
import { startVenue } from '../../js/core/night.js';
import { SETS } from '../../js/core/venues.js';
import { sanitize, defaultSave, unlockedSets, seatStory } from '../../js/core/save.js';
import { makeBot, playNight } from '../../js/core/bot.js';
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

test('紙が無事なら必ず全部入る: かめ+金魚、福亀+らんちゅう、6 匹。薄紙でも、重くても、銭も入る', () => {
  const at = (kind, i, n) => ({ kind, size: 1.2, mid: 0, x: n > 1 ? Math.sin(i * 6.283 / n) * 0.5 : 0, z: n > 1 ? Math.cos(i * 6.283 / n) * 0.5 : 0, y: -0.255, h: 0, speed: 4, vx: -6, vz: 0, alert: 1, fleeT: 1 });
  const lists = [...Object.keys(SPECIES).map((k) => [k]), ['kame', 'wakin'], ['fuku', 'ranchu'], ['ranchu', 'ranchu', 'kame', 'demekin', 'wakin', 'ryukin']];
  for (const kinds of lists) for (const paper of Object.values(PAPERS)) for (const wet of [0, 0.79, 0.99]) {
    const list = kinds.map((k, i) => at(k, i, kinds.length));
    const r = resolveScoop({ poi: { x: 0, z: 0, vx: 6 }, creatures: list, kigen: 0.85, wet, paper });
    assert.equal(r.caught.length, kinds.length, `${kinds} ${paper.name} ${wet}`);
  }
});

test('取りそこないは「ふちの外」か「何もない」だけ', () => {
  const rng = makeRng(5);
  for (let i = 0; i < 2000; i++) {
    const list = Array.from({ length: rng.int(0, 4) }, (_, k) => ({ kind: rng.pick(['wakin', 'ranchu', 'demekin']), size: 1, x: rng.range(-1.5, 1.5), z: rng.range(-1.5, 1.5), y: -0.255, h: 0, speed: 0, vx: rng.range(-4, 4), vz: 0, alert: 1, fleeT: k % 2 }));
    const r = resolveScoop({ poi: { x: 0, z: 0 }, creatures: list, kigen: 1, wet: rng() });
    assert.equal(r.caught.length, r.hits.length);
    if (!r.caught.length) assert.ok(['edge', 'empty'].includes(r.reason), r.reason);
  }
});

test('破れは水の中で傷みが満ちた時だけ。満ちる 1 秒以上前に warn。重さで満ちた紙は、取れた後に paper_spent', () => {
  for (const paper of ['nami', 'atsu', 'usu']) {
    const { g, s } = solo();
    s.paperOpen = true; s.coins = 50; g.setPaper(paper);
    s.poi.wet = 0.99;                       // 前の回のぬれは、入れる時に 1 秒ぶんの余裕まで戻る
    let t = 0, warned = null;
    const ev = [];
    g.input({ x: 0, z: 0, down: true });
    for (; t < 40; t += DT) {
      s.creatures.length = 0; g.input({ x: Math.sin(t * 20) * 3, z: 0, down: true }); g.step(DT); ev.push(...g.drainEvents());
      if (s.poi.warn && warned == null) warned = t;
      if (ev.some((e) => e.type === 'tear')) break;
    }
    assert.ok(t - warned >= 1, `${paper} ${t - warned}`);
    assert.equal(ev.find((e) => e.type === 'tear').reason, 'wet');
  }
  const { g, s } = solo();
  s.poi.wear = 0.75; s.poi.wet = 0.75;
  g.input({ x: 0, z: 0, down: true }); for (let i = 0; i < 20; i++) g.step(DT);
  const c = makeFish(999, 'ranchu', makeRng(1), { x: 0, z: 0 });
  s.creatures.push(c);
  const pin = () => Object.assign(c, { mid: 0, x: s.poi.x, z: s.poi.z, y: -0.255, fleeT: 0, alert: 0, speed: 0, vx: 0, vz: 0 });
  pin(); g.drainEvents();
  const p = g.preview();
  assert.ok(p.count === 1 && p.spend && p.after > s.poi.wet);
  g.scoop(); const ev = [];
  for (let i = 0; i < 30; i++) { if (s.poi.phase === 'lift') pin(); g.step(DT); ev.push(...g.drainEvents()); }
  const types = ev.map((e) => e.type);
  assert.ok(types.indexOf('catch') >= 0 && types.indexOf('paper_spent') > types.indexOf('catch'), String(types));
  assert.ok(!types.includes('tear') && s.poi.wear === 0 && !s.poi.used);
  assert.equal(g.debug.stats.tears, 0);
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

test('ふつうの指: 前から追って 65% 以上、後ろから 85% 以上、連打は 1/3 以下', () => {
  const front = rate('front'), back = rate('back'), tap = rate('tap');
  console.log(`# front ${front.toFixed(3)} back ${back.toFixed(3)} tap ${tap.toFixed(3)}`);
  assert.ok(front >= 0.65, `front ${front}`);
  assert.ok(back >= 0.85, `back ${back}`);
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

test('見た目の体の中心が紙の内側 0.85R にあれば、どの種・どの向き・どこでも入る。1.05R より外は入らない', () => {
  const poi = { x: 1.3, z: 2.1 };
  for (const kind of Object.keys(SPECIES)) for (let dir = 0; dir < 8; dir++) for (const size of [0.85, 1.2]) for (let k = 0; k < 16; k++) for (const [r, want] of [[0.85, 1], [1.06, 0]]) {
    const c = { kind, size, x: 0, z: 0, y: SPECIES[kind].y, h: dir * Math.PI / 4, speed: 0, vx: 0, vz: 0, alert: 1, fleeT: 1 };
    // 体の中心(原点から頭の向きへ mid)の見える位置が、ねらいの点に来るように原点を置く
    const a = k * Math.PI / 8, tx = poi.x + Math.sin(a) * r, tz = poi.z + Math.cos(a) * r;
    const { H, zc, poiY } = T.view, q = (H - poiY) / (H - c.y), m = SPECIES[kind].mid * size;
    c.x = tx / q - Math.sin(c.h) * m; c.z = (tz - zc) / q + zc - Math.cos(c.h) * m;
    const res = resolveScoop({ poi, creatures: [c] });
    assert.equal(res.caught.length, want, `${kind} dir${dir} r${r}`);
  }
});

test('昼の縁日は最初から開き、8 場すべてで詰まない。日の金魚で満月、主は空くじら。古い記録も読める', () => {
  const old = { v: 1, bank: 30, bankTotal: 300, nights: 5, zukan: { wakin: { n: 2, max: 1 } } };
  assert.deepEqual(unlockedSets(sanitize(old)), ['natsu', 'hiru', 'yoimiya']);
  assert.deepEqual(unlockedSets(defaultSave()), ['natsu', 'hiru']);
  const ids = [], kinds = new Set();
  for (let seed = 1; seed <= 3; seed++) {
    const g = createGame({ seed, venueSet: 'hiru' });
    for (let v = 0; v < 8; v++) {
      if (v) startVenue(g.debug, v);
      for (let i = 0; i < 8; i++) { g.step(DT); for (let k = 0; k < 59; k++) g.step(DT); for (const c of g.state.creatures) kinds.add(c.kind); }
      ids.push(g.state.venue.id);
      assert.ok(g.state.creatures.filter((c) => !c.leave).length >= 9);
      if (g.state.venue.id === 'suika') {
        const a = g.state.venue.stones.map((o) => ({ ...o }));
        for (let i = 0; i < 120; i++) g.step(DT);
        assert.ok(g.state.venue.stones.length === 2 && g.state.venue.stones.every((o, i) => Math.hypot(o.x - a[i].x, o.z - a[i].z) > 0.05 && Math.abs(o.x) < 3 && Math.abs(o.z) < 5));
      }
    }
    for (let i = 0; i < 400 && !g.state.nushi; i++) g.step(DT);
    assert.equal(g.state.nushi.variant, 'sora');
  }
  assert.deepEqual(ids.slice(0, 8), ['asagao', 'ramune', 'himawari', 'kokage', 'suika', 'somen', 'niji', 'yuyake']);
  for (const k of ['hinata', 'tancho', 'seibun', 'pinpon']) assert.ok(kinds.has(k), k);
  assert.ok(!kinds.has('tsuki'));
  for (let seed = 1; seed <= 6; seed++) {
    const { result } = playNight(createGame({ seed, venueSet: 'hiru' }), makeBot(['novice', 'normal', 'expert'][seed % 3], seed));
    assert.ok(result && !result.early);
  }
});

// 入れっぱなしで追い回す人: 1 回 4〜6 秒、秒 3〜6 で振り回してから上げる
test('入れっぱなしで追い回しても、一夜で銭が尽きない(早じまいにならない)', () => {
  let tears = 0;
  for (const set of Object.keys(SETS)) for (let seed = 1; seed <= 4; seed++) {
    const g = createGame({ seed, seat: seed % 4, venueSet: set }), s = g.state, r = makeRng(seed * 131);
    let n = 0;
    const step = () => { g.step(DT); n++; for (const e of g.drainEvents()) if (e.type === 'tear') tears++; };
    while (!s.over && n < 60 * 1200) {
      const hold = r.range(4, 6), v = r.range(3, 6);
      let x = r.range(-3, 3), z = r.range(-5, 5);
      for (let t = 0; t < hold && !s.over; t += DT) {
        const list = s.creatures.filter((c) => !c.leave);
        const c = list[0] && list.reduce((a, b) => (Math.hypot(seen(a).x - x, seen(a).z - z) < Math.hypot(seen(b).x - x, seen(b).z - z) ? a : b));
        if (c) { const q = seen(c), dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz) || 1; x += dx / d * v * DT; z += dz / d * v * DT; }
        g.input({ x, z, down: true }); step();
        if (s.poi.phase === 'cool') break;            // 破れた
      }
      g.scoop(); g.input({ down: false });
      for (let t = r.range(0.6, 1.2); t > 0 && !s.over; t -= DT) step();
    }
    assert.ok(s.over && !s.result.early, `${set} ${seed} early at ${s.t}`);
    assert.ok(s.result.coins > 0, `${set} ${seed} ${s.result.coins}`);
  }
  console.log(`# chaser tears/night ${(tears / 20).toFixed(1)}`);
});

test('ふち受けは無い。古い記録は読め、席の話は昼だと昼の言い方', () => {
  for (const d of Object.values(SETS)) assert.ok(d.venues.length === 8);
  const s = sanitize({ v: 1, bankTotal: 10, fuchi: 3, seats: [{ moon: 2 }] });
  assert.equal(s.seats[0].moon, 2);
  for (let i = 0; i < 4; i++) { assert.ok(seatStory(i, 'natsu') === s.seats[i].story); assert.ok(seatStory(i, 'hiru') !== seatStory(i, 'natsu') && !seatStory(i, 'hiru').includes('月')); }
  for (const set of Object.keys(SETS)) for (let seed = 1; seed <= 20; seed++) {
    const g = createGame({ seed, venueSet: set });
    for (let v = 0; v < 8; v++) { if (v) startVenue(g.debug, v); assert.ok(g.state.odai && g.state.odai.id !== 'fuchi'); }
  }
});
