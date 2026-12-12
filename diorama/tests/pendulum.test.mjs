// 振り子: ふさぐ規則は1つ(grid.js)。音の拍(audio の cycle)・描画の振れ・field の通路が、同じ瞬間にそろうこと
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as G from '../src/core/grid.js';
import { cycle } from '../src/audio/theory.js';
import { loadArea } from '../tools/solver/solver.mjs';

const tower = loadArea('tower');
const pends = tower.objects.filter((o) => o.type === 'pendulum' && !o.jamSocket);
const gs = G.newGimmickState(tower);

test('grid.pendulumBlocks = audio の cycle < 0.5(小数の拍・負の拍でも)', () => {
  for (const o of pends) for (let b = -8; b < 16; b += 0.05) {
    const x = cycle(b, o.period, o.phase);
    assert.equal(G.pendulumBlocks(gs, o, b), x < 0.5, `${o.id} beat ${b}`);
    assert.ok(Math.abs(G.pendulumPose(gs, o, b).s - x) < 1e-9);
  }
});

test('見た目: ふさいでいる間は通路の真上(振れ 0)、空いている間は横へ振れる。境目は振れ 0 で切りかわる', () => {
  for (const o of pends) {
    let maxOpen = 0;
    for (let b = 0; b < 8; b += 0.01) {
      const p = G.pendulumPose(gs, o, b);
      if (p.blocking) assert.equal(p.swing, 0);
      else {
        assert.ok(p.swing >= 0 && p.swing <= 1);
        maxOpen = Math.max(maxOpen, p.swing);
        // 空きの真ん中(周期の 3/4)でいちばん大きく振れる
        if (Math.abs(p.s - 0.75) < 0.01) assert.ok(p.swing > 0.99);
      }
      // 切りかわる瞬間のすぐ前後は振れが小さい(ぶら下がった位置から動きだす)
      if (Math.abs(p.s - 0.5) < 0.02 || p.s > 0.98) assert.ok(p.swing < 0.13);
    }
    assert.ok(maxOpen > 0.99);
  }
});

test('field の通路と同じ瞬間: pendulumBlocks が真の拍だけ、振り子のマスが歩けない', () => {
  for (const o of pends) for (let b = 0; b < 8; b += 0.5) {
    const [x, z] = o.cells[0];
    const walk = G.walkable(G.cell(tower, gs, o.l, x, z, { beat: b }));
    assert.equal(walk, !G.pendulumPose(gs, o, b).blocking);
  }
});

test('描画(src/render/gimmicks.js)は grid の pendulumBlocks で「ふさぐ」を決めている', () => {
  const src = readFileSync(new URL('../src/render/gimmicks.js', import.meta.url), 'utf8');
  assert.match(src, /pendulumBlocks\(gs, o, beat\)/);
  // ふさいでいない間の振れは -sin(2πs) の正の側(grid.pendulumPose と同じ)
  assert.match(src, /-Math\.sin\(s \* Math\.PI \* 2\)/);
});
