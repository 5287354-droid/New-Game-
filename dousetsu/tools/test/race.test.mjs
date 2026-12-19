// 同時攻略(シェアと陣取り)の単体:DOM なし。1 万回(種を変えて)の bot で調整の目安を確かめる(CH4 §2.3・§12 #10)
import assert from 'node:assert/strict';
import { MAPS } from '../../js/maps.js';
import { G } from '../../js/mapkit.js';
import { stats } from './racesim.mjs';
import { RNG } from '../../js/rng.js';
import { raceInit, kiraAdvance, claim, clashCheck, clashResolve, saboPull, stormAt, stormMove, backPull, mSigma } from '../../js/data/ch4/race.js';
import { P } from '../../js/params.js';
let n = 0; const t = (name, f) => { f(); n++; };
const U = MAPS.iseki_ue, D = U.race;
const mkG = seed => ({ save: { seed, streams: { count: 0 }, ch4: { race: { lastSigma: 0.30 } } } });
const free = (x, y) => !U.b[U.i(x, y)] && ![G.SBRIDGE, G.SGATE].includes(U.g[U.i(x, y)]);
const cache = new Map();
const distMap = from => { const k = from.join(','); if (cache.has(k)) return cache.get(k); const d = new Int32Array(U.w * U.h).fill(-1), q = [from]; d[U.i(...from)] = 0; for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (U.inb(nx, ny) && d[U.i(nx, ny)] < 0 && free(nx, ny)) { d[U.i(nx, ny)] = d[U.i(x, y)] + 1; q.push([nx, ny]); } } } cache.set(k, d); return d; };
const dist = (a, b) => distMap(b)[U.i(...a)];
const J = Object.fromEntries(D.jin.map(j => [j.id, j]));
// ---- 単純な規則 ----
t('σ の倍率 Mσ = 0.70 + 0.60σ(0.5 → ×1.00)', () => { assert.ok(Math.abs(mSigma(0.5) - 1) < 1e-9); assert.ok(Math.abs(mSigma(0.3) - 0.88) < 1e-9); assert.ok(Math.abs(mSigma(0.75) - 1.15) < 1e-9); });
t('砂嵐:120 秒ごとに 20 秒・5 秒前に予告・配信時計 120 秒以内に必ず起きる', () => {
  for (let k = 0; k < 6; k++) { assert.ok(!stormAt(k * 120 + 79).on && stormAt(k * 120 + 100).on && stormAt(k * 120 + 119).on && !stormAt(k * 120 + 120).on); assert.ok(stormAt(k * 120 + 96).warn && !stormAt(k * 120 + 90).warn); }
  assert.ok([...Array(120).keys()].some(s => stormAt(s).on));
});
t('キラ歩:歩数 + 戦闘 1 回ごとに +8。砂嵐のあいだ(steps=0)は進まない', () => {
  const r = raceInit(mkG(1), U); kiraAdvance(r, 10, 0); assert.equal(r.kira, 10); kiraAdvance(r, 0, 1); assert.equal(r.kira, 18); kiraAdvance(r, 0, 0); assert.equal(r.kira, 18);
  const r2 = raceInit(mkG(1), U); kiraAdvance(r2, 5, 2); assert.equal(r2.kira, 5 + 2 * P.race.battleSteps);
});
t('陣:本道+0.055/−0.01、寄り道+0.05、蜃気楼 0、取られた陣は取れない', () => {
  const r = raceInit(mkG(2), U); const real = D.jin.filter(j => j.kind === 'side' && !r.mirage.includes(j.id))[0].id, mir = r.mirage[0];
  const s0 = r.sigma; claim(r, 'm1', 'yu'); assert.ok(Math.abs(r.sigma - s0 - 0.055) < 1e-9); claim(r, 'm4', 'kira'); assert.ok(Math.abs(r.sigma - s0 - 0.045) < 1e-9);
  const s1 = r.sigma; claim(r, real, 'yu'); assert.ok(Math.abs(r.sigma - s1 - 0.05) < 1e-9); const s2 = r.sigma; assert.equal(claim(r, mir, 'yu').mirage, true); assert.equal(r.sigma, s2); assert.equal(claim(r, 'm1', 'kira'), null);
  assert.equal(r.mirage.length, 2); assert.ok(r.mirage.every(i => J[i].cand));
});
t('蜃気楼の選び方は同じ種で同じ・種で変わる。σ は 0.15〜0.85', () => {
  const a = raceInit(mkG(5), U).mirage.join(), b = raceInit(mkG(5), U).mirage.join(); assert.equal(a, b); const set = new Set(); for (let s = 1; s < 40; s++) set.add(raceInit(mkG(s), U).mirage.join()); assert.ok(set.size >= 4, '6 通りのうち 4 通り以上が出る ' + set.size);
  const r = raceInit(mkG(3), U); for (let i = 0; i < 30; i++) { claim(r, 'm1', 'yu'); r.jin = {}; } assert.ok(r.sigma <= 0.85 + 1e-9); for (let i = 0; i < 40; i++) { r.jin = {}; claim(r, 'm1', 'kira'); } assert.ok(r.sigma >= 0.15 - 1e-9);
});
t('鉢合わせ:キラ歩の差 15 以内で起きる。譲る=キラの陣・σ そのまま/競り勝つ=+0.08', () => {
  const r = raceInit(mkG(6), U), d = r.d.m2 + r.c.m2; r.kira = d - 15; assert.equal(clashCheck(r, 'm2', 0), true); r.kira = d - 16; assert.equal(clashCheck(r, 'm2', 0), false);
  r.kira = d + 14; assert.equal(clashCheck(r, 'm2', 0), true); const s0 = r.sigma; clashResolve(r, 'm2', 'yield'); assert.equal(r.jin.m2, 'kira'); assert.equal(r.sigma, s0);
  r.kira = d; assert.equal(clashCheck(r, 'm2', 0), false, '取られた陣では起きない'); r.kira = r.d.m4 + r.c.m4 + 3; assert.equal(clashCheck(r, 'm4', 0), true); clashResolve(r, 'm4', 'win'); assert.equal(r.jin.m4, 'yu'); assert.ok(Math.abs(r.sigma - s0 - 0.08) < 1e-9);
});
t('妨害:キラの道 +40/回、映る確率 50%(360度 80%・遅延 ×0.6)、映ると σ −0.05。同じ水門は 1 回だけ', () => {
  const run = (devs, k) => { let seen = 0, N = 4000; for (let i = 0; i < N; i++) { const r = raceInit(mkG(9), U), rng = new RNG(i * 7 + k); const o = saboPull(r, 'L1', rng, devs); assert.equal(r.detour, 40); if (o.seen) { seen++; assert.equal(r.seenSabo, true); assert.ok(o.B === 8); } else assert.equal(o.B, 0); } return seen / N; };
  const a = run({}, 1), b = run({ cam360: true }, 2), c = run({ delay: true }, 3); assert.ok(Math.abs(a - 0.5) < 0.04, a); assert.ok(Math.abs(b - 0.8) < 0.04, b); assert.ok(Math.abs(c - 0.3) < 0.04, c);
  const r = raceInit(mkG(9), U); saboPull(r, 'L1', new RNG(1)); assert.equal(saboPull(r, 'L1', new RNG(1)), null); saboPull(r, 'L2', new RNG(1)); saboPull(r, 'L3', new RNG(1)); assert.equal(r.detour, 120);
  const r2 = raceInit(mkG(9), U); r2.detour = 40; r2.kira = r2.d.m4 + 30; kiraAdvance(r2, 0, 0); assert.ok(!r2.jin.m4, '遠回りのぶん、キラは遅れて着く');
});
t('砂嵐の中の 10 歩ごとに +0.01(1 回の嵐で最大 +0.03)。1 分ごとに σ0 へ 0.01 戻る', () => {
  const r = raceInit(mkG(4), U); const s0 = r.sigma; let g = 0; for (let i = 0; i < 100; i++) g += stormMove(r, 0); assert.ok(Math.abs(g - 0.03) < 1e-9); assert.ok(Math.abs(r.sigma - s0 - 0.03) < 1e-9);
  stormMove(r, 1); for (let i = 0; i < 9; i++) stormMove(r, 1); assert.ok(r.sigma > s0 + 0.03);
  const r2 = raceInit(mkG(4), U); r2.sigma = 0.6; backPull(r2, 60); assert.ok(Math.abs(r2.sigma - 0.59) < 1e-9); backPull(r2, 180); assert.ok(Math.abs(r2.sigma - 0.57) < 1e-9); const r3 = raceInit(mkG(4), U); r3.sigma = 0.2; backPull(r3, 60); assert.ok(Math.abs(r3.sigma - 0.21) < 1e-9);
});
// ---- 1 万回の bot(racesim.mjs)----
t('調整の目安(1 万回):本道だけ bot(最短順)は本道 6 のうち 3.5 以上、寄り道を先に回る bot は本道 1 以上を取れる(6 割以上)、混ぜる bot が最終 σ 最高', () => {
  const out = {}; for (const k of ['main', 'side', 'mix']) out[k] = stats(k, 10000);
  console.log(JSON.stringify(out));
  assert.ok(out.main.main >= 3.5 && out.main.ge4 >= 0.6, '本道だけ bot:本道の平均 ' + out.main.main + ' / 4 以上 ' + out.main.ge4);
  assert.ok(out.side.ge1 >= 0.6, '寄り道を先に回る bot:本道 1 以上 ' + out.side.ge1);
  assert.ok(out.main.sigma >= 0.45 && out.main.sigma <= 0.65, 'main の最終 σ ' + out.main.sigma);
  assert.ok(out.side.sigma >= 0.45 && out.side.sigma <= 0.65, 'side の最終 σ ' + out.side.sigma);
  assert.ok(out.mix.sigma >= 0.60 && out.mix.sigma <= 0.75, 'mix の最終 σ ' + out.mix.sigma);
  assert.ok(out.mix.sigma > out.main.sigma && out.mix.sigma > out.side.sigma, '混ぜる bot がいちばん高い(どちらか一方が正解にならない)');
  assert.ok(out.side.side >= 3, '寄り道の陣も取れる');
});
console.log('race: ' + n + ' tests PASS');
