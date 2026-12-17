// ソルバーが本当に詰みを見つけるか(橋を塞ぐと NG になる)
import assert from 'node:assert/strict';
import { checkAll } from '../../js/solver.js';
import { MAPS } from '../../js/maps.js';
const base = checkAll(); assert.equal(base.problems.length, 0, '現状は OK');
const M = MAPS.hajimari; let blocked = 0;
// 村を縦に割る壁を作る(x=30 を全部ふさぐ)
for (let y = 0; y < M.h; y++) { M.b[y * M.w + 30] = 1; blocked++; }
const r = checkAll(); assert.ok(blocked > 0, 'ブロックを置けた'); assert.ok(r.problems.length > 0, '塞ぐと NG が出る');
console.log('solver negative: PASS, problems=' + r.problems.length);
