// お題の判定・同接の式・精算の式・謝罪の式・レベル式の単体テスト
import assert from 'node:assert/strict';
import { P, ODAI, ODAI_BOSS, subForLevel, levelFor, ENEMIES, MUSIC } from '../../js/params.js';
import { Live, mvOf, calcVmax, calcV0 } from '../../js/live.js';
import { archiveViews, regRate, clipSpread, takeHome, settleStream } from '../../js/settle.js';
import { OdaiInst, judge, odaiById, pickOdai, rewardOf, needsOk, catalog } from '../../js/odai.js';
import { apologyDelta, apologyVerdict, clipChance } from '../../js/flame.js';
import { RNG } from '../../js/rng.js';
import { newSave } from '../../js/save.js';
import { T, NG_WORDS } from '../../js/data/templates.js';
import { chapterOf } from '../../js/chapters.js';
let n = 0; const t = (name, fn) => { fn(); n++; };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
const inst = id => { const d = odaiById(id); return new OdaiInst(d, d.star, d.text[0]); };
const run = (id, evs, ctx = {}) => { const o = inst(id); let r = null; for (const e of evs) { r = judge(o, e, ctx) || r; } return o.status; };

// ---- 同接の式
t('Mv', () => { near(mvOf(0), 1); near(mvOf(9), 1.25); near(mvOf(99), 1.5); near(mvOf(999), 1.75); });
t('Vmax', () => {
  assert.equal(calcVmax({ S: 3, ch: 1, H: 1 }), 120);                  // 初配信のご祝儀の床
  assert.equal(calcVmax({ S: 98, ch: 1, H: 1 }), 392);                 // 98 x 4.0
  assert.equal(calcVmax({ S: 100, ch: 1, H: 0.5 }), 200);
  assert.equal(calcVmax({ S: 100, ch: 1, H: 1, flaming: true }), Math.floor(100 * 4 * P.flameF));
});
t('V0', () => {
  const a = calcV0({ vfloor: 3, S: 3, H: 1, VmaxNext: 120 }); assert.equal(a, 3);
  const b = calcV0({ vfloor: 3, S: 100, H: 1, clipD: 50, VmaxNext: 400 }); assert.equal(b, 3 + 8 + 10);
  const c = calcV0({ vfloor: 3, S: 100, H: 1, VmaxNext: 20 }); assert.equal(c, 10, 'Vmax の半分が上限');
  const d = calcV0({ vfloor: 3, S: 100, H: 1, VmaxNext: 400, accident: true }); assert.equal(d, Math.max(3, Math.floor(11 * 0.5)));
});
const mk = (o = {}) => new Live({ V0: 3, Vmax: 120, vfloor: 3, key: 'hajimari:none', dungeon: false, ...o });
t('gainU は u = max(V, 0.1Vmax, 5) に比例', () => {
  const L = mk({ V0: 50 }); const d = L.gainU(0.1); near(d, 5); near(L.V, 55);
  const S = mk({ V0: 3 }); S.gainU(0.1); near(S.V, 3 + 0.1 * 12);     // u は 0.1*Vmax=12 の床
});
t('Vmax 超えは頭打ち・超過は熱量へ', () => {
  const L = mk({ V0: 115 }); L.gainU(1); near(L.V, 120); assert.ok(L.heat > 0); assert.ok(L.full);
  const L2 = mk({ V0: 115 }); L2.gainU(1, 0, { ignoreCap: true }); assert.ok(L2.V > 120);
});
t('lose は V に比例・床を割らない', () => {
  const L = mk({ V0: 100 }); L.lose(0.1); near(L.V, 90); L.lose(0.99); near(L.V, 3);
});
t('古参の結束: 0.2Vmax 未満で入り 0.3Vmax で切れる', () => {
  const L = mk({ V0: 20 }); assert.ok(L.kessoku);                      // 20 < 24
  L._commit(30); assert.ok(L.kessoku, '0.25 では継続');
  L._commit(36); assert.ok(!L.kessoku); L._commit(30); assert.ok(!L.kessoku, 'ヒステリシス');
  L._commit(23); assert.ok(L.kessoku);
});
t('到達時刻・平均・グラフ', () => {
  const L = mk({ V0: 90 }); L.advance(25); L._commit(100); assert.equal(L.reachedAt, 25);
  L.advance(15); assert.equal(L.graph.length, 1 + 4); near(L.avg(), (90 * 25 + 100 * 15) / 40);
});
t('熱量は 0..100', () => { const L = mk(); L.addHeat(500); assert.equal(L.heat, 100); L.addHeat(-500); assert.equal(L.heat, 0); });

// ---- 精算
t('アーカイブ再生 A', () => {
  const A = archiveViews({ Vavg: 10, Vpeak: 20, Tmin: 10, score: 4 }); assert.equal(A, Math.round(10 * P.settle.avgK + 20 * P.settle.peakK + 4 * P.settle.scoreK));
  assert.ok(archiveViews({ Vavg: 10, Vpeak: 20, Tmin: 20, score: 0 }) > archiveViews({ Vavg: 10, Vpeak: 20, Tmin: 10, score: 0 }));
});
t('登録率 c', () => { near(regRate({ R: 0 }), 0.06); near(regRate({ R: 100 }), 0.09); near(regRate({ flaming: true }), 0.03); near(regRate({ H: 0.5 }), 0.03); });
t('拡散 D', () => { near(clipSpread(100, {}), 100); near(clipSpread(100, { mira: true }), 130); near(clipSpread(100, { comboMax: 2 }), 120); });
t('持ち帰り(上納2割)', () => { assert.equal(takeHome(100, 0, 0), 80); assert.equal(takeHome(100, 30, 5), Math.floor(70 * 0.8) + 5); assert.equal(takeHome(10, 50, 0), 0); });
t('settleStream: ΔS・拡散の繰り越し(2回)・炎上度', () => {
  const sv = newSave(); const L = mk({ V0: 10 }); L.advance(300); L._commit(40); L.advance(300); L.score = 40; L.coinsIn = 100;
  L.clips.push({ kind: 'spot', score: 40, t: 5, frame: {} });
  const r = settleStream(sv, L, { closing: 'thanks', result: 'close' });
  assert.equal(r.dS, Math.round(r.A * r.c)); assert.equal(sv.sub, 3 + r.dS); assert.equal(sv.streams.count, 1);
  assert.equal(sv.clips.length, 1); assert.equal(sv.clips[0].left, 2); assert.equal(sv.coins, P.start.coins + 80);
  const L2 = mk({ V0: 10 }); L2.advance(60); const s1 = sv.sub; const r2 = settleStream(sv, L2, {});
  assert.ok(sv.sub - s1 >= Math.round(sv.clips.length ? 0 : 0)); assert.equal(sv.streams.count, 2);
  const L3 = mk({ V0: 10 }); L3.advance(60); settleStream(sv, L3, {});
  assert.equal(sv.clips.filter(c => c.left > 0 && c.stream === 1).length, 0, '2回で拡散は終わる');
  assert.ok(sv.flame >= 0 && sv.flame <= 100);
});
t('事故配信は同接半減', () => {
  const a = newSave(), b = newSave(); const La = mk({ V0: 50 }), Lb = mk({ V0: 50 }); La.advance(120); Lb.advance(120);
  const ra = settleStream(a, La, {}), rb = settleStream(b, Lb, { result: 'accident' }); assert.ok(rb.dS < ra.dS);
});
t('レベル式', () => { assert.equal(subForLevel(1), 0); assert.equal(levelFor(0), 1); assert.equal(levelFor(subForLevel(4)), 4); assert.equal(levelFor(subForLevel(4) - 1), 3); assert.ok(subForLevel(7) > subForLevel(6)); });

// ---- 炎上・謝罪
t('謝罪の式 ΔB = -(10+4Σs)*0.8^n + 6Σf', () => {
  assert.equal(apologyDelta([{ s: 2, f: 0 }, { s: 2, f: 0 }, { s: 2, f: 0 }, { s: 2, f: 0 }, { s: 2, f: 0 }, { s: 2, f: 0 }]), -(10 + 48));
  assert.equal(apologyDelta([{ s: 0, f: 1 }, { s: 0, f: 0 }], 0), -10 + 6);
  assert.equal(apologyDelta([{ s: 1, f: 0 }], 1), Math.round(-(14) * 0.8));
  assert.equal(apologyVerdict(-30), '鎮火'); assert.equal(apologyVerdict(-5), '小康'); assert.equal(apologyVerdict(4), '燃え広がり');
});
t('切り抜き確率は倍率の積で 0..1', () => {
  const a = clipChance(0.5, {}), b = clipChance(0.5, { night: true }), c = clipChance(0.5, { kessoku: true });
  assert.ok(a >= 0 && a <= 1 && b < a && c < a); assert.ok(clipChance(0.9, { afterSpot: true }) <= 1);
});

// ---- お題の判定(条件の種類ごとに成立と不成立)
const win = (x = {}) => ({ type: 'end', result: 'win', rounds: 4, allAlive: true, hpRatio: { yu: 1, pico: 1 }, ...x });
t('forbid(回復禁止): 回復で失敗/無傷で達成', () => {
  assert.equal(run('odai.noheal', [{ type: 'heal', side: 'ally' }, win()]), 'failed');
  assert.equal(run('odai.noheal', [win()]), 'cleared');
  assert.equal(run('odai.noheal', [{ type: 'end', result: 'lose' }]), 'failed');
});
t('forbid(道具なし)', () => { assert.equal(run('odai.noitem', [{ type: 'act', cmd: 'item' }, win()]), 'failed'); assert.equal(run('odai.noitem', [{ type: 'act', cmd: 'attack' }, win()]), 'cleared'); });
t('forbid(ノーダメ)', () => { assert.equal(run('odai.nodmg', [{ type: 'dmg', toSide: 'ally' }, win()]), 'failed'); assert.equal(run('odai.nodmg', [{ type: 'dmg', toSide: 'enemy' }, win()]), 'cleared'); });
t('finish(とどめは火/ピコ/会心)', () => {
  assert.equal(run('odai.fire', [{ type: 'kill', elem: 'fire' }, win()]), 'cleared');
  assert.equal(run('odai.fire', [{ type: 'kill', elem: 'none' }, win()]), 'failed');
  assert.equal(run('odai.fire', [{ type: 'kill', elem: 'none' }, { type: 'kill', elem: 'fire' }, win()]), 'cleared', '最後のとどめで判定');
  assert.equal(run('odai.pico', [{ type: 'kill', by: 'pico' }, win()]), 'cleared'); assert.equal(run('odai.pico', [{ type: 'kill', by: 'yu' }, win()]), 'failed');
  assert.equal(run('odai.crit', [{ type: 'kill', crit: true }, win()]), 'cleared'); assert.equal(run('odai.crit', [win()]), 'failed');
});
t('within(3ターン以内/1ターン)', () => {
  assert.equal(run('odai.3r', [win({ rounds: 3 })]), 'cleared'); assert.equal(run('odai.3r', [win({ rounds: 4 })]), 'failed');
  assert.equal(run('odai.3r', [{ type: 'roundEnd', n: 3 }], { over: false }), 'failed', '3R終わって決着前なら即失敗');
  assert.equal(run('odai.3r', [{ type: 'roundEnd', n: 3 }, win({ rounds: 3 })], { over: true }), 'cleared');
  assert.equal(run('odai.1r', [win({ rounds: 1 })]), 'cleared');
});
t('count(アピール3回/防御1回)', () => {
  const ap = { type: 'act', cmd: 'appeal' };
  assert.equal(run('odai.appeal3', [ap, ap, ap, win()]), 'cleared'); assert.equal(run('odai.appeal3', [ap, ap, win()]), 'failed');
  assert.equal(run('odai.guard', [{ type: 'act', cmd: 'guard' }, win()]), 'cleared'); assert.equal(run('odai.guard', [win()]), 'failed');
});
t('endState(全員生存/HP1割)', () => {
  assert.equal(run('odai.allalive', [win({ allAlive: true })]), 'cleared'); assert.equal(run('odai.allalive', [win({ allAlive: false })]), 'failed');
  assert.equal(run('odai.hp10', [win({ hpRatio: { yu: 0.08, pico: 1 } })]), 'cleared'); assert.equal(run('odai.hp10', [win({ hpRatio: { yu: 0.5, pico: 0.9 } })]), 'failed');
  assert.equal(run('odai.hp10', [win({ hpRatio: { yu: 0, pico: 0.9 } })]), 'failed', '倒れている人はノーカウント');
});
t('only(ユウだけ)', () => {
  assert.equal(run('odai.solo', [{ type: 'act', side: 'ally', actor: 'yu', cmd: 'attack' }, win()]), 'cleared');
  assert.equal(run('odai.solo', [{ type: 'act', side: 'ally', actor: 'pico', cmd: 'attack' }, win()]), 'failed');
  assert.equal(run('odai.solo', [{ type: 'act', side: 'ally', actor: 'pico', cmd: 'guard' }, win()]), 'cleared', '防御は許す');
});
t('sequence(でかい順)', () => {
  const al = [{ maxHp: 40 }];
  assert.equal(run('odai.order', [{ type: 'kill', targetMaxHp: 40, aliveBefore: [{ maxHp: 40 }, { maxHp: 20 }] }, win()]), 'cleared');
  assert.equal(run('odai.order', [{ type: 'kill', targetMaxHp: 20, aliveBefore: [{ maxHp: 40 }, { maxHp: 20 }] }, win()]), 'failed');
});
t('確定後は動かない', () => { const o = inst('odai.guard'); judge(o, win(), {}); const s = o.status; judge(o, { type: 'act', cmd: 'guard' }, {}); assert.equal(o.status, s); });
t('負けたら全部失敗', () => { for (const d of catalog().filter(d => d.scope === 'battle')) { const o = new OdaiInst(d, d.star, 'x'); const r = judge(o, { type: 'end', result: 'lose', rounds: 2, hpRatio: {} }, {}); assert.ok(o.status === 'failed' || r === null && ['forbid'].includes(d.cond.kind) === false, d.id); } });
t('ボスお題(9ターン)', () => { const n = ODAI_BOSS.cond.rounds; assert.equal(n, 9); assert.equal(run('odai.boss6', [win({ rounds: n })]), 'cleared'); assert.equal(run('odai.boss6', [win({ rounds: n + 1 })]), 'failed'); });
t('お題の選択: needs と決定性', () => {
  assert.ok(!needsOk(odaiById('odai.order'), { enemyCount: 1 })); assert.ok(needsOk(odaiById('odai.order'), { enemyCount: 2 }));
  assert.ok(!needsOk(odaiById('odai.fire'), { partyElems: [] })); assert.ok(needsOk(odaiById('odai.fire'), { partyElems: ['fire'] }));
  const a = [], b = []; const r1 = new RNG(5), r2 = new RNG(5); for (let i = 0; i < 20; i++) { a.push(pickOdai(r1, { ch: 1, partyElems: ['fire'], enemyCount: 2 }, {}).id); b.push(pickOdai(r2, { ch: 1, partyElems: ['fire'], enemyCount: 2 }, {}).id); }
  assert.deepEqual(a, b); assert.ok(new Set(a).size > 4);
  for (const id of a) assert.ok(odaiById(id).scope === 'battle');
});
t('お題の報酬: ★が高いほど大きく、飽きると減る', () => {
  const L = mk({ V0: 50 }); const r1 = rewardOf(odaiById('odai.guard'), 1, { live: L }), r3 = rewardOf(odaiById('odai.guard'), 3, { live: L }), rb = rewardOf(odaiById('odai.guard'), 1, { live: L, bored: 0.5 });
  assert.ok(r3.dV > r1.dV && rb.dV < r1.dV && rb.coins < r1.coins); near(r1.dV, 0.08 * 50 + 3);
});

// ---- 設定とデータの整合
t('音楽テーブルは params.js の1箇所', () => { for (const k of ['title', 'village', 'forest', 'live', 'battle', 'boss', 'settle', 'off', 'inn', 'ending']) assert.ok(MUSIC[k], k); });
t('敵7種+ボス', () => { const E1 = chapterOf(1).enemies; assert.equal(Object.values(E1).filter(e => !e.boss).length, 8, 'アンチを含む8(通常7+アンチ)'); assert.ok(ENEMIES.doutou.boss); });
t('コメント定型に禁止語なし', () => { const all = JSON.stringify(T); for (const w of NG_WORDS) assert.ok(!all.includes(w), '禁止語: ' + w); });
console.log(`unit: ${n} tests PASS`);
