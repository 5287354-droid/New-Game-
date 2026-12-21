// 歌枠の判定(純粋な関数)。UI は未実装なので、判定・連続・サビ・おまかせだけ確かめる
import assert from 'node:assert/strict';
import { judge, streak, MUL } from '../../js/data/ch5/song.js';
assert.equal(judge(0), 'perfect'); assert.equal(judge(-80), 'perfect'); assert.equal(judge(81), 'good'); assert.equal(judge(161), 'miss');
assert.equal(judge(85, { band: 'ushi' }), 'perfect', '深夜・丑三つは ±90ms'); assert.equal(judge(75, { band: 'ake' }), 'good', '夜明け前は ±70ms');
assert.equal(judge(300, { auto: true }), 'good', 'おまかせは常に良'); assert.equal(judge(120, { hamoru: 0.1 }), 'perfect'); assert.equal(judge(120, { hamoru: 0.9 }), 'good');
assert.equal(judge(170, { mic: true }), 'good', '月のマイクで幅 +10%');
let s = { n: 0 }; const seen = []; for (let i = 0; i < 6; i++) { s = streak(s, 'perfect'); seen.push(s.chorus); } assert.deepEqual(seen, [false, false, false, false, true, false]); assert.equal(streak({ n: 3 }, 'good').n, 0);
assert.ok(MUL.perfect === 1.15 && MUL.miss === 0.9);
console.log('song5: PASS');
