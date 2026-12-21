// 第5章の塔時刻・眠気・テンション・寝落ち(CH5 §2・§12 #9 #10)。純粋な関数(clock.js)の単体テスト。
import assert from 'node:assert/strict';
import { P } from '../../js/params.js';
import * as C from '../../js/data/ch5/clock.js';
import { K, skipTarget, mandatory, EMERG_OK, floorKind, relayType } from '../../js/data/ch5/floors.js';
let n = 0; const t = (name, f) => { f(); n++; };
t('時間帯の境目:0/120/240/360/480/600(分)で切りかわる', () => {
  const at = [[0, 'yoi'], [119.9, 'yoi'], [120, 'shinya'], [239.9, 'shinya'], [240, 'ushi'], [360, 'ake'], [479.9, 'ake'], [480, 'asa'], [600, 'hiru'], [9999, 'hiru']];
  for (const [tt, b] of at) assert.equal(C.bandOf(tt), b, `tt ${tt}`);
});
t('塔時刻 = 開始 + 配信時計(分)× 8。開始時刻 3 通り(22:00 / 0:00 / 2:00)と眠気の初期値', () => {
  assert.equal(C.ttOf(60, 0), 8); assert.equal(C.ttOf(15 * 60, 0), 120); assert.equal(C.ttOf(0, 120), 120); assert.equal(C.ttOf(0, 240, 60), 300);
  assert.deepEqual(P.tower.starts.map(([at, zz]) => [C.clockStr(at), zz]), [['22:00', 0], ['00:00', 15], ['02:00', 30]]);
  assert.equal(C.clockStr(0), '22:00'); assert.equal(C.clockStr(160), '00:40'); assert.equal(C.clockStr(480), '06:00'); assert.equal(C.clockStr(8 * 60 + 1), '06:01');
  for (const i of [0, 1, 2]) assert.equal(C.newClockState(i).band, ['yoi', 'shinya', 'ushi'][i]);
});
function total(dev, start = 0, endTT = 480) {   // 22:00(または開始時刻)から endTT まで、1 秒ずつ進めたときの眠気の合計
  const T = C.newClockState(0); T.start = start; T.band = C.bandOf(start); T.hour = C.hourOf(start); let z = 0; const secEnd = (endTT - start) / 8 * 60;
  for (let s = 1; s <= secEnd; s++) z += C.advance(T, s, dev).add; return z;
}
t('眠気の合計:22:00 → 6:00 で、対策なしは 96 ± 1(夜明け前に寝落ち)。椅子で ×0.8、椅子+アラーム ×0.64', () => {
  assert.ok(Math.abs(total({}) - 96) <= 1, String(total({})));
  assert.ok(Math.abs(total({ chair: true }) - 96 * 0.8) <= 1); assert.ok(Math.abs(total({ chair: true, syn: true }) - 96 * 0.64) <= 1);
  assert.ok(Math.abs(total({}, 120) - 15 * (1.2 + 2.0 + 2.4) * 1) <= 1, '0:00 開始は宵をとばす');
});
t('時間帯の眠気の増え方と同接の流れ Mt', () => {
  assert.deepEqual(P.tower.bands.map(b => b.zz), [0.8, 1.2, 2.0, 2.4, 0.6, 1.5]); assert.deepEqual(['yoi', 'shinya', 'ushi', 'ake', 'asa', 'hiru'].map(C.mtOf), [1.0, 1.1, 0.95, 0.85, 1.15, 0.9]);
  assert.equal(C.zzRound('yoi'), 0.3); assert.equal(C.zzRound('ushi'), 0.45); assert.equal(C.zzRound('ake'), 0.45);
});
t('テンション:丑三つで眠気 70 以上は限界ハイ。倍率は表のとおり。敵の夜の補正', () => {
  assert.equal(C.tensionOf('yoi', 99), 'sho'); assert.equal(C.tensionOf('shinya', 0), 'shinya'); assert.equal(C.tensionOf('ushi', 69.9), 'ushi'); assert.equal(C.tensionOf('ushi', 70), 'ushiMax'); assert.equal(C.tensionOf('ake', 0), 'ake'); assert.equal(C.tensionOf('hiru', 0), 'hiru');
  assert.deepEqual(C.tensionMul('sho'), {}); assert.equal(C.tensionMul('ushi').atk, 0.15); assert.equal(C.tensionMul('ushi').def, -0.10); assert.equal(C.tensionMul('ushiMax').atk, 0.25); assert.equal(C.tensionMul('ushiMax').def, -0.20); assert.equal(C.tensionMul('ake').heal, 0.20);
  assert.equal(C.enemyNight('ushi'), 0.10); assert.equal(C.enemyNight('asa'), -0.15); assert.equal(C.enemyNight('yoi'), 0);
});
t('眠気の段と視界:40 うとうと / 70 ねむい(半径 7)/ 90 限界(半径 4)', () => {
  assert.deepEqual([0, 39, 40, 69, 70, 89, 90, 100].map(C.stageOf), [0, 0, 1, 1, 2, 2, 3, 3]); assert.deepEqual([10, 50, 70, 95].map(C.visOf), [0, 0, 7, 4]);
});
t('寝落ちのあと:Z 35(戦闘中は 50)・塔時刻 +40 分。仮眠 −50/+60 分。朝日(dawn)は 1 回だけ', () => {
  assert.deepEqual(C.fallResult(false), { zz: 35, tt: 40 }); assert.deepEqual(C.fallResult(true), { zz: 50, tt: 40 }); assert.equal(P.tower.nap.zz, -50); assert.equal(P.tower.nap.tt, 60);
  const T = C.newClockState(0); C.advance(T, 100); const ev = C.skip(T, 100, 60); assert.equal(T.bonus, 60); assert.ok(Array.isArray(ev));
  const T2 = C.newClockState(0); let dawns = 0; for (let s = 1; s <= 70 * 60; s += 7) for (const e of C.advance(T2, s).events) if (e.type === 'dawn') dawns++; assert.equal(dawns, 1); assert.equal(T2.dawnGot, 1);
  const T3 = C.newClockState(0); const e3 = C.skip(T3, 0, 600); assert.ok(e3.some(e => e.type === 'band'));
});
t('正時の時報:正時をまたぐごとに 1 回。0 時と 4 時は大きい', () => {
  const T = C.newClockState(0), ch = []; for (let s = 1; s <= 60 * 60; s++) for (const e of C.advance(T, s).events) if (e.type === 'chime') ch.push(e);
  assert.equal(ch.length, 8); assert.deepEqual(ch.filter(e => e.big).map(e => e.hour % 24), [0, 4]);
});
t('耐久ラウンド(管理人):夜明けが近いほど短い。上限 10・情けで最少 2・日誌で短くなる', () => {
  let prev = 99; for (const tt of [240, 300, 360, 420, 480, 600]) { const r = C.bossEndureRounds(tt, 0, 0); assert.ok(r >= 3 && r <= 8, `${tt}: ${r}`); assert.ok(r <= prev); prev = r; }
  for (const tt of [0, 240, 480]) for (const m of [0, 1, 2, 3, 9]) { const r = C.bossEndureRounds(tt, m, 0); assert.ok(r >= 2 && r <= 10); }
  assert.ok(C.bossEndureRounds(300, 2, 0) < C.bossEndureRounds(300, 0, 0)); assert.ok(C.bossEndureRounds(0, 0, 9) <= C.bossEndureRounds(0, 0, 0));
});
t('非常階段・案内の決まり:99F を越えない・中継の階と大階をとばさない', () => {
  for (let f = 1; f <= 99; f++) { const to = skipTarget(f); assert.ok(to > f && to <= 100); for (let k = f + 1; k < to; k++) assert.ok(!mandatory(k), `${f} → ${to} が ${k} をとばす`); }
  assert.ok(!EMERG_OK(98) && !EMERG_OK(99) && !EMERG_OK(25) && !EMERG_OK(50) && !EMERG_OK(30) && EMERG_OK(37)); assert.equal(skipTarget(24), 25); assert.equal(skipTarget(9), 10);
  assert.equal(floorKind(1), 'f1'); assert.equal(floorKind(25), 'big25'); assert.equal(floorKind(50), 'big50'); assert.equal(floorKind(75), 'big75'); assert.equal(floorKind(100), 'roof'); assert.equal(floorKind(60), 'relay'); assert.equal(floorKind(37), 'gen');
  assert.deepEqual([10, 20, 30, 40, 60, 70, 80, 90].map(relayType), ['A', 'B', 'C', 'A', 'B', 'A', 'C', 'B']);
});
t('params の P.tower と、地図づくりが使う K(floors.js)が同じ値', () => {
  assert.equal(K.retry, P.tower.floor.retry); assert.equal(K.eventP, P.tower.floor.eventP); assert.equal(K.emerg, P.tower.board.emerg); assert.equal(K.side, P.tower.board.side); assert.equal(P.G[5], 5.0);
});
console.log(`clock5: ${n} tests PASS`);
