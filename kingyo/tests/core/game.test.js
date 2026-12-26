import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, run, scoopThese } from './helpers.js';
import { makeBot, playNight } from '../../js/core/bot.js';
import { spawn, mainCount } from '../../js/core/night.js';
import { sanitize, load, store, defaultSave, KEY } from '../../js/core/save.js';
import { VENUES } from '../../js/core/venues.js';

const add = (g, kind, n = 1) => Array.from({ length: n }, () => spawn(g.debug, kind, { x: 3, z: 5 }));

test('同じ種と同じ手なら同じ結果', () => {
  const a = playNight(createGame({ seed: 5 }), makeBot('normal', 3));
  const b = playNight(createGame({ seed: 5 }), makeBot('normal', 3));
  assert.deepEqual(a.result, b.result);
  assert.deepEqual(a.events, b.events);
});

test('水槽の外へ出ない・向きが 1 コマで飛ばない・NaN が無い・いつも 9〜16 匹', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = createGame({ seed }), bot = makeBot(['novice', 'normal', 'expert'][seed % 3], seed), last = new Map();
    playNight(g, bot, 60 * 1600, () => {
      const s = g.state;
      for (const c of s.creatures) {
        assert.ok(Number.isFinite(c.x + c.z + c.y + c.h + c.speed + c.turn + c.alert), c.kind);
        assert.ok(Math.abs(c.x) <= 4 && Math.abs(c.z) <= 6.5, `${c.kind} ${c.x},${c.z}`);
        const h = last.get(c.id);
        if (h !== undefined) {
          const d = Math.abs(Math.atan2(Math.sin(c.h - h), Math.cos(c.h - h)));
          assert.ok(d <= 0.2, `${c.kind} ${c.mode} turned ${d}`);
        }
        last.set(c.id, c.h);
      }
      if (!s.over) {
        const n = mainCount(g.debug);
        if (s.sawagi) assert.ok(s.creatures.filter((c) => !c.leave && !c.kogani).length <= 25, `seed ${seed} sawagi ${s.sawagi.kind}`);
        else assert.ok(n >= 9 && n <= 16, `seed ${seed} count ${n} at ${s.t} ${s.venue.id}`);
        assert.ok(s.creatures.filter((c) => c.kogani && !c.leave).length <= 24);
        assert.ok(s.creatures.length <= 40, `seed ${seed} total ${s.creatures.length}`);
      }
      assert.ok(s.coins >= 0 && Number.isInteger(s.coins));
      assert.ok(s.moon >= 0 && s.moon <= 3 && s.lanterns >= 0 && s.lanterns <= 5);
    });
  }
});

test('どの場でも、2 匹以上が重なる瞬間が必ず何度も来る', () => {
  for (let v = 0; v < VENUES.length; v++) {
    for (const seed of [1, 2, 3]) {
      const g = createGame({ seed });
      g.debug.state.venue.t = 0;
      for (let i = 0; i < v; i++) { g.state.venue.t = 35; run(g, 1 / 30); }
      assert.equal(g.state.venue.index, v);
      let moments = 0;
      for (let k = 0; k < 120; k++) {
        run(g, 0.25);
        const cs = g.state.creatures;
        if (cs.some((a) => cs.some((b) => a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 1.0))) moments++;
      }
      assert.ok(moments > 25, `${VENUES[v].id} seed ${seed}: ${moments}`);
    }
  }
});

test('そっと近づけば警戒せず、速く動かすと逃げる', () => {
  const trial = (speed) => {
    const g = createGame({ seed: 9 });
    const c = g.state.creatures[0];
    let x = c.x > 0 ? c.x - 2.5 : c.x + 2.5, max = 0;
    g.input({ x, z: c.z, down: true });
    for (let i = 0; i < 90; i++) {
      const d = c.x - x; x += Math.sign(d) * Math.min(Math.abs(d), speed / 60);
      g.input({ x: speed > 3 ? x + Math.sin(i * 0.4) * 1.2 : x, z: c.z, down: true }); g.step(1 / 60);
      max = Math.max(max, c.alert);
    }
    return max;
  };
  assert.ok(trial(0.8) < 0.7);
  assert.ok(trial(7) >= 0.7);
});

test('カニ 5 でかに神輿。神輿のあいだ夜の時計は止まる', () => {
  const g = createGame({ seed: 2 });
  for (const c of add(g, 'kani', 5)) g.debug.take(c, 'you');
  const ev = run(g, 0.1);
  assert.equal(ev.filter((e) => e.type === 'lantern').length, 5);
  assert.ok(ev.some((e) => e.type === 'mikoshi_start'));
  const clock = g.state.night.clock;
  const ev2 = run(g, 10);
  assert.equal(g.state.night.clock, clock);
  assert.ok(ev2.some((e) => e.type === 'kogani'));
  assert.ok(g.state.creatures.some((c) => c.kogani && c.value === 3));
  run(g, 11);
  assert.equal(g.state.mikoshi, null); assert.equal(g.state.lanterns, 0);
});

test('月 3 で満月のポイ(銭がいらない)。神輿と重なる', () => {
  const g = createGame({ seed: 4, seat: 1 });
  assert.equal(g.state.moon, 0);
  for (let i = 0; i < 3; i++) scoopThese(g, add(g, 'tsuki'));
  assert.ok(g.state.moonT > 0 && g.state.poi.moon);
  for (const c of add(g, 'kani', 5)) g.debug.take(c, 'you');
  run(g, 0.2);
  assert.ok(g.state.mikoshi && g.state.moonT > 0, '重なり');
  const coins = g.state.coins;
  const ev = scoopThese(g, add(g, 'ranchu', 4));
  assert.ok(ev.some((e) => e.type === 'catch' && e.moon && e.creatures.length >= 4));
  assert.ok(g.state.coins >= coins + 12);
  run(g, 20);
  assert.equal(g.state.moonT, 0); assert.equal(g.state.moon, 0);
});

test('0 枚でおまけ 3 回、そのあと早じまい。銭は負にならない', () => {
  const g = createGame({ seed: 8, seat: 1 });
  g.state.coins = 1;
  const ev = [];
  for (let i = 0; i < 4; i++) {
    g.input({ x: 0, z: 0, down: true }); ev.push(...run(g, 0.1));
    for (const c of g.state.creatures) if (Math.hypot(c.x, c.z) < 2) { c.x = 3; c.z = 5; }
    g.scoop(); ev.push(...run(g, 0.19));
    for (const c of g.state.creatures) if (Math.hypot(c.x, c.z) < 2) { c.x = 3; c.z = 5; }
    ev.push(...run(g, 0.7));
    assert.ok(g.state.coins >= 0);
    if (g.state.over) break;
  }
  const omake = ev.filter((e) => e.type === 'omake');
  assert.ok(omake.length <= 3);
  if (!g.state.over) g.state.coins = 0;
  while (!g.state.over) { g.state.coins = 0; run(g, 0.1); }
  assert.equal(g.state.result.early, true);
  assert.equal(g.state.omakeLeft, 0);
  assert.equal(g.scoop(), false);
});

test('手前の桶で はなすと、銭は減らず紙の濡れは残る', () => {
  const g = createGame({ seed: 1 });
  g.input({ x: 0, z: 0, down: true }); run(g, 2);
  const wet = g.state.poi.wet;
  g.input({ x: 0, z: 7.4, down: true }); run(g, 0.5);
  assert.equal(g.scoop(), false);
  assert.equal(g.state.coins, 20);
  assert.equal(g.state.poi.phase, 'up');
  assert.ok(g.state.poi.wet >= wet);
  run(g, 1); assert.ok(g.state.poi.wet < wet + 0.2);
});

test('何もしなくても夜は終わる', () => {
  const g = createGame({ seed: 11 });
  run(g, 420);
  assert.ok(g.state.over);
  assert.equal(g.state.result.coins, 20);
});

test('壊れた保存でも始まり、直される', () => {
  const bad = [undefined, null, 5, 'x', [], { bank: -5, zukan: 7, hachi: [null, { kind: 'zzz' }], seats: 'no' },
    { bank: NaN, bankTotal: Infinity, seats: [{ moon: 99 }, null], zukan: { wakin: { n: -1, max: 'a' }, __proto__x: 1 } }];
  for (const b of bad) {
    const s = sanitize(b);
    assert.ok(s.bank >= 0 && Number.isFinite(s.bankTotal) && s.seats.length === 4);
    const g = createGame({ seed: 1, save: b }); run(g, 1);
    assert.ok(Number.isFinite(g.state.moon));
  }
  const mem = { d: { [KEY]: '{oops' }, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  assert.deepEqual(load(mem), defaultSave());
  store(mem, { ...defaultSave(), bank: 7 }); assert.equal(load(mem).bank, 7);
  assert.equal(load({ getItem() { throw new Error('no'); } }).bank, 0);
});

test('夜の終わりに貯金・図鑑・席が保存に残る', () => {
  const save = defaultSave();
  const { result } = playNight(createGame({ seed: 3, save }), makeBot('expert', 1));
  assert.equal(save.bank, result.coins); assert.equal(save.nights, 1);
  assert.ok(Object.keys(save.zukan).length > 0);
});

test('どの場でも主役が 4〜6 割(水鏡は月の金魚が 3 匹以上、花火は全部入り)', () => {
  const lead = { hitomoshi: ['demekin'], koji: ['ryukin'], kaze: ['shubunkin'], chozu: ['ranchu', 'zari'], hasu: ['chobi', 'tosakin'] };
  for (const [id, kinds] of Object.entries(lead)) {
    let have = 0, all = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const g = createGame({ seed });
      for (let i = 0; i < VENUES.findIndex((v) => v.id === id); i++) { g.state.venue.t = 35; run(g, 1 / 30); }
      run(g, 6);
      for (const c of g.state.creatures) if (!c.leave && !c.kogani && !['medaka', 'kani', 'tsuki'].includes(c.kind) && !c.special) { all++; if (kinds.includes(c.kind)) have++; }
    }
    assert.ok(have / all >= 0.4 && have / all <= 0.65, `${id} ${have / all}`);
  }
  const g = createGame({ seed: 1 });
  for (let i = 0; i < 6; i++) { g.state.venue.t = 35; run(g, 1 / 30); }
  run(g, 4);
  assert.ok(g.state.creatures.filter((c) => c.kind === 'tsuki' && !c.leave).length >= 3);
});

test('神輿: 拍ごとに 5〜7 匹、最後は 10 匹、同時 24 匹まで。拍の直後は 3 匹以上が固まる', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const g = createGame({ seed });
    for (const c of add(g, 'kani', 5)) g.debug.take(c, 'you');
    const bursts = []; let lumps = 0;
    for (let i = 0; i < 60 * 22; i++) {
      g.step(1 / 60);
      for (const e of g.drainEvents()) if (e.type === 'kogani') {
        bursts.push(e.n);
        run(g, 0.25);
        const k = g.state.creatures.filter((c) => c.kogani && !c.leave);
        if (k.some((a) => k.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.85).length >= 3)) lumps++;
      }
      assert.ok(g.state.creatures.filter((c) => c.kogani && !c.leave).length <= 24);
    }
    assert.ok(bursts.length >= 6);
    assert.equal(bursts.at(-1), 10, `seed ${seed} ${bursts}`);
    assert.ok(bursts.slice(0, -1).every((n) => n >= 5 && n <= 7), `${bursts}`);
    assert.ok(lumps >= bursts.length - 1, `seed ${seed}: ${lumps}/${bursts.length}`);
  }
});

test('さわぎは生き物があふれる(20 匹前後、25 匹まで)', () => {
  for (const kind of ['namazu', 'kame', 'kaeru']) {
    const g = createGame({ seed: 3 });
    g.debug.take(add(g, kind)[0], 'you');
    run(g, 5);
    let max = 0;
    for (let i = 0; i < 40; i++) { run(g, 0.25); max = Math.max(max, g.state.creatures.filter((c) => !c.leave && !c.kogani).length); }
    assert.equal(g.state.sawagi.kind, kind);
    assert.ok(max >= 20 && max <= 25, `${kind} ${max}`);
  }
});

test('endNight は普通の結果で終わる(早じまいではない)', () => {
  const save = defaultSave(), g = createGame({ seed: 1, save });
  run(g, 1);
  assert.equal(g.endNight(), true);
  assert.equal(g.state.result.early, false);
  assert.equal(save.bank, 0); assert.equal(save.nights, 0);
  assert.ok(g.drainEvents().some((e) => e.type === 'night_end'));
  assert.equal(g.endNight(), false);
});
