import test from 'node:test';
import assert from 'node:assert/strict';
import { strength, wearOf, loadOf, survey, resolveScoop, payout, wetRate } from '../../js/core/scoop.js';
import { makeRng } from '../../js/core/rng.js';

const fish = (o = {}) => ({ mid: 0, grip: 0, kind: 'ranchu', size: 1, x: 0, z: 0, y: -0.255, h: 0, speed: 0, vx: 0, vz: 0, alert: 0, ...o });

test('濡れると弱くなり、破れやすい', () => {
  assert.ok(strength(1, 0.8) < strength(1, 0.1));
  const sv = { hits: [{}], load: 1 };
  assert.ok(wearOf(sv, 1, { strength: 0.45 }) > wearOf(sv, 1) && wearOf(sv, 1) > wearOf(sv, 1, { strength: 1.45 }));
  assert.equal(wearOf({ hits: [{}, {}], load: 0.3 }, 1, { strength: 0.45, multi: 2.2 }), 1);
  assert.ok(wetRate(6) > wetRate(0));
});
test('ふちは軽く、向きを合わせると軽い', () => {
  assert.ok(loadOf(0.72, 0.8, 0) < loadOf(0.72, 0.1, 0));
  assert.ok(loadOf(0.72, 0.5, 0) < loadOf(0.72, 0.5, 2));
  const c = fish({ vx: 1.5 });
  assert.ok(survey({ x: 0, z: 0, vx: 1.5, vz: 0 }, [c]).load < survey({ x: 0, z: 0, vx: -1.5, vz: 0 }, [c]).load);
});
test('あたりは 0.88R、跳んでいる最中は取れない', () => {
  assert.equal(survey({ x: 0, z: 0 }, [fish({ x: 0.87 })]).hits.length, 1);
  assert.equal(survey({ x: 0, z: 0 }, [fish({ x: 0.89 })]).hits.length, 0);
  assert.equal(survey({ x: 0, z: 0 }, [fish({ y: 0.5 })]).hits.length, 0);
});
test('警戒していても、紙の上なら全部入る。満月は破れない', () => {
  const rng = makeRng(1);
  for (let i = 0; i < 200; i++) assert.equal(resolveScoop({ poi: { x: 0, z: 0 }, creatures: [fish({ kind: 'wakin', x: 0.85, alert: 0.9, fleeT: 0.5 })], kigen: 0.85, wet: 0.3, rng }).caught.length, 1);
  const many = Array.from({ length: 8 }, () => fish({ x: 0.7, alert: 0.9 }));
  const r = resolveScoop({ poi: { x: 0, z: 0 }, creatures: many, kigen: 1, wet: 1, rng, unbreakable: true });
  assert.equal(r.wear, 0); assert.equal(r.caught.length, 8);
});
test('まとめ取りのおまけと、3 匹で 1 枚', () => {
  const w = { kind: 'wakin' }, m = { kind: 'medaka' };
  assert.equal(payout([w, w, w]).coins, 4);
  assert.equal(payout([w, w, w, w]).coins, 7);
  assert.equal(payout([w, w, w, w, w, w]).coins, 12);
  const a = payout([m, m]); assert.equal(a.coins, 0);
  assert.equal(payout([m], a.carry).coins, 1);
});

test('客のポイは半径 0.8: あたりが狭い', () => {
  assert.equal(survey({ x: 0, z: 0, r: 0.8 }, [fish({ x: 0.69 })]).hits.length, 1);
  assert.equal(survey({ x: 0, z: 0, r: 0.8 }, [fish({ x: 0.72 })]).hits.length, 0);
  assert.equal(survey({ x: 0, z: 0 }, [fish({ x: 0.7 })]).hits.length, 1);
});
