// 500 種の夜を最後まで遊ばせる(4 つのファイルに分けて並べて走らせる)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../js/core/game.js';
import { makeBot } from '../../js/core/bot.js';
import { makeRng } from '../../js/core/rng.js';

// でたらめな手: 連打・置きっぱなし・やめる を混ぜる
function monkey(seed) {
  const r = makeRng(seed); let x = 0, z = 0;
  return (g) => {
    const v = r();
    if (v < 0.05) { x = r.range(-4, 4); z = r.range(-6.5, 7.5); g.input({ x, z, down: true }); }
    else if (v < 0.08) g.scoop();
    else if (v < 0.085) g.cancel();
  };
}

export function nights(part) {
  test(`500 夜のうち ${part + 1}/4: かならず終わり、固まらず、NaN が無い`, () => {
    for (let seed = part; seed < 500; seed += 4) {
      const g = createGame({ seed, seat: seed % 4, venueSet: ['natsu', 'hiru', 'yoimiya', 'kawadoko', 'yako'][(seed >> 2) % 5] });
      const act = seed % 5 === 0 ? monkey(seed) : makeBot(['novice', 'normal', 'expert'][seed % 3], seed);
      let n = 0, prevT = -1;
      while (!g.state.over) {
        act(g); g.step(1 / 60); g.drainEvents();
        assert.ok(++n < 60 * 900, `seed ${seed} が終わらない`);
        if (n % 30 === 0) {
          const s = g.state;
          assert.ok(s.t > prevT); prevT = s.t;
          assert.ok(Number.isFinite(s.coins + s.poi.x + s.poi.z + s.poi.wet + s.poi.kigen + s.night.clock), `seed ${seed}`);
          assert.ok(s.coins >= 0 && s.creatures.length < 80);
          for (const c of s.creatures) assert.ok(Number.isFinite(c.x + c.z + c.h), `seed ${seed} ${c.kind}`);
        }
      }
      assert.ok(g.state.result.coins >= 0);
    }
  });
}
