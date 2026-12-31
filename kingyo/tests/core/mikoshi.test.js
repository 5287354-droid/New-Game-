// 神輿の回数は、どの縁日でも同じくらい(遅いので別のファイル)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../js/core/game.js';
import { makeBot, playNight } from '../../js/core/bot.js';
import { defaultSave } from '../../js/core/save.js';
import { SETS } from '../../js/core/venues.js';

test('神輿の回数: どの縁日でも、はじめて 0.1〜0.4、ふつう 0.3〜0.95、上手 0.9〜1.8(一夜)', () => {
  const want = { novice: [0.1, 0.4], normal: [0.3, 0.95], expert: [0.9, 1.8] };
  for (const set of Object.keys(SETS)) for (const [level, [lo, hi]] of Object.entries(want)) {
    let n = 0;
    for (let i = 0; i < 30; i++) n += playNight(createGame({ seed: 1000 + i, seat: i % 4, venueSet: set, save: { ...defaultSave(), nights: 1 } }), makeBot(level, i + 1)).result.mikoshi;
    console.log(`# mikoshi ${set} ${level} ${(n / 30).toFixed(2)}`);
    assert.ok(n / 30 >= lo && n / 30 <= hi, `${set} ${level} ${n / 30}`);
  }
});
