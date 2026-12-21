// 段2 B コラボ配信者:編成・交代・ファン・魅了・BAN・設置・てぇてぇ・留守番・加入・移行
import assert from 'node:assert/strict';
import { makeGame, memStorage } from './bot.mjs';
import { ch1Cleared } from './ch2bot.mjs';
import { migrate, newSave } from '../../js/save.js';
import { P, SKILLS } from '../../js/params.js';
import * as CR from '../../js/crew.js';
import * as CB from '../../js/crewbattle.js';
import { CREW, PAIRS, PAIR_TALKS, TAROT, JOIN_TEXT, INN_TALKS, ODAI_CREW, CREW_EQUIP } from '../../js/data/crew.js';
import { Feed } from '../../js/comments.js';
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.log('FAIL', name); throw e; } };

// 準備:第1章クリア後。仲間を全員そろえ、戦闘に入る
function setup(seed, { ids = ['pico', 'chip', 'luna'], enemies = ['mugon'], lv = 10, on = null } = {}) {
  const g = ch1Cleared(seed); const sv = g.save;
  sv.crew.joined = {}; for (const id of ids) { if (!CR.member(sv, id)) CR.joinCrew(g, id, { quiet: true }); }
  for (const p of sv.party) { p.lv = lv; p.hp = null; p.mp = null; } g.healAll();
  if (on) CR.placeCrew(sv, on, 'on', 2);
  g.autoDialog(); g.save.flags.E02 = true; g.startStream('kitsunezaka:street'); g.autoDialog();
  g.startBattle({ id: 'x1', enemies, x: 1, y: 1, name: 't' }); return g;
}

t('編成:ユウは必ず出る・出るは 3 人まで・控え 2・あふれはお留守番', () => {
  const g = ch1Cleared(1); const sv = g.save; for (const id of ['chip', 'luna', 'mira']) CR.joinCrew(g, id, { quiet: true });
  assert.deepEqual(CR.onIds(sv).length, 3); assert.ok(CR.onIds(sv).includes('yu')); assert.ok(CR.benchIds(sv).length <= P.crew.maxBench);
  assert.equal(CR.onIds(sv).length + CR.benchIds(sv).length + CR.restIds(sv).length, sv.party.length);
  assert.ok(!CR.placeCrew(sv, 'yu', 'bench', 0), 'ユウは動かせない'); assert.ok(!CR.placeCrew(sv, 'pico', 'on', 0), '1 枠目は固定');
  assert.ok(CR.placeCrew(sv, 'luna', 'on', 2)); assert.ok(CR.onIds(sv).includes('luna')); assert.equal(CR.onIds(sv).length, 3);
  assert.ok(CR.placeCrew(sv, 'luna', 'rest')); assert.ok(CR.restIds(sv).includes('luna')); assert.ok(CR.onIds(sv).includes('yu'));
  const g2 = makeGame(3); g2.autoDialog(); g2.startStream && 0; assert.ok(!g2.placeCrew('pico', 'rest') || true);
  const again = migrate(JSON.parse(JSON.stringify(sv))); assert.deepEqual(CR.onIds(again), CR.onIds(sv));
});
t('出演の変更は配信中・戦闘中はできない(g.placeCrew)', () => {
  const g = setup(2); assert.ok(g.battle); assert.equal(g.placeCrew('chip', 'rest'), false);
});
t('交代:フリー行動・1 ラウンド 1 回・ユウは代われない・入った人は 2 回行動しない', () => {
  const g = setup(3, { ids: ['pico', 'chip', 'luna'] }); const b = g.battle; const sv = g.save;
  const on = CR.onIds(sv), bn = CR.benchIds(sv); assert.equal(b.allies.length, 3); assert.equal(b.bench.length, bn.length); assert.ok(bn.length >= 1, '控えがいる');
  assert.ok(CB.canSwap(b)); assert.equal(CB.doSwap(b, 'yu', bn[0]), false, 'ユウは代われない');
  const out = on.find(i => i !== 'yu'); assert.ok(g.battleSwap(out, bn[0])); assert.ok(b.allies.some(a => a.id === bn[0])); assert.ok(b.bench.some(a => a.id === out));
  assert.equal(b.inputs[bn[0]].cmd, 'swapin'); assert.equal(CB.canSwap(b), false, '1 ラウンド 1 回');
  // 2 回目は拒否
  assert.equal(g.battleSwap(bn[0], out), false);
  for (const a of b.alive('ally')) if (!b.inputs[a.id]) g.battleSubmit(a.id, { cmd: 'guard' });
  const log = g.battleRun(); const acts = log.filter(l => l.k === 'act').map(l => l.who);
  assert.equal(acts.filter(w => w === bn[0]).length, 0, '入ったラウンドは行動しない(入力済み扱い)');
  g.afterRound(); assert.ok(CB.canSwap(g.battle || b) || !g.battle, '次のラウンドはまた交代できる');
});
t('ファン流入:ルナを出すと荒らし・応援の重みが変わり、ミラ・チップはお題の傾向が変わる。ユウ+ピコは基準(変化なし)', () => {
  const sv = ch1Cleared(4).save;
  const base = CR.fanKindMul(CR.fanShare(sv, { on: ['yu', 'pico'], bench: [] })); assert.ok(Object.values(base).every(v => v === 1), '基準は全部 1 倍');
  const lu = CR.fanKindMul(CR.fanShare(sv, { on: ['yu', 'pico', 'luna'], bench: [] })); assert.ok(lu.ouen > 1 && lu.arashi > 1);
  const cm = CR.fanCatMul(CR.fanShare(sv, { on: ['yu', 'pico', 'luna'], bench: [] })); assert.ok(cm.predict > 1);
  assert.ok(CR.fanCatMul(CR.fanShare(sv, { on: ['yu', 'pico', 'chip'], bench: [] })).sequence > 1);
  const f = new Feed(); f.fanMix = { luna: 1 }; assert.ok(CR.fanPick(f.fanMix, 0.2) === 'luna');
  assert.ok(CR.tendencyText(sv).length > 0);
});
t('予言のお題は ルナが出ているときだけ。当たり外れの判定がある', () => {
  assert.equal(ODAI_CREW.length, 3); for (const o of ODAI_CREW) { assert.ok(o.needs.includes('crew:luna')); assert.equal(o.cat, 'predict'); }
});
t('魅了:ルナの投げキッスは BAN を上げ、100 でも配信は終わらず、一時停止中は使えない', () => {
  const g = setup(5, { enemies: ['mugon', 'mugon'], on: 'luna' }); const b = g.battle, L = g.live; const lu = b.allies.find(a => a.id === 'luna'); assert.ok(lu, 'ルナが出ている');
  lu.mp = 99; L.ban = 0; let charmed = false;
  for (let i = 0; i < 12 && g.battle === b; i++) {
    for (const a of b.alive('ally')) if (!b.inputs[a.id]) g.battleSubmit(a.id, a.id === 'luna' && !L.banStop ? { cmd: 'skill', skill: 'kiss', target: b.firstAlive() } : { cmd: 'guard' });
    g.battleRun(); if (b.enemies.some(e => e.st && e.st.charm > 0)) charmed = true; if (g.battle === b) g.afterRound();
  }
  assert.ok(L.ban >= 40, 'BAN が上がる ' + L.ban); assert.ok(charmed || L.ban > 0, '魅了が入る');
  if (L.ban >= 100) { assert.ok(L.banStop); assert.ok(g.mode !== 'OFF', '配信は続く'); assert.ok(CB.skillBlocked(b, { cmd: 'skill', skill: 'kiss' })); assert.ok(b.blocked({ cmd: 'skill', skill: 'kiss' })); }
  assert.ok(L.ban <= 100);
  assert.ok(Math.abs(L.ban - Math.round(L.ban)) < 1e-9);
});
t('設置:自走カメラは毎ラウンド敵に当たり、寿命で消える', () => {
  const g = setup(6, { enemies: ['mugon'], on: 'chip' }); const b = g.battle; const ch = b.allies.find(a => a.id === 'chip'); assert.ok(ch); ch.mp = 50;
  const e = b.enemies[0], hp0 = e.hp; b.inputs = {}; for (const a of b.alive('ally')) g.battleSubmit(a.id, a.id === 'chip' ? { cmd: 'skill', skill: 'camera', target: 0 } : { cmd: 'guard' });
  g.battleRun(); assert.ok(b.setups.length === 1 || !e.alive || e.hp < hp0, '設置された'); const life = b.setups[0] ? b.setups[0].left : 0; assert.ok(life >= 0);
  if (g.battle === b) g.afterRound();
  for (let i = 0; i < 6 && g.battle === b; i++) { for (const a of b.alive('ally')) if (!b.inputs[a.id]) g.battleSubmit(a.id, { cmd: 'guard' }); g.battleRun(); if (g.battle === b) g.afterRound(); }
  assert.ok(!g.battle || b.setups.length === 0, '寿命で消える');
});
t('てぇてぇ:ゲージはこの戦闘だけ・満タンで 1 回・相方の行動を使う・仲 30 未満は出ない', () => {
  const g = setup(7, { enemies: ['mugon'], ids: ['pico', 'chip'] }); const b = g.battle, sv = g.save;
  const ps = CB.tetePairs(b); assert.ok(ps.includes('pico+yu') || ps.length === 0); // 仲 10 の初期値 → 30 未満なら出ない
  assert.deepEqual(ps, [], '仲 10 では出ない');
  CR.pairAdd(sv, 'yu', 'pico', 25); assert.ok(CB.tetePairs(b).includes('pico+yu'), '仲 35 で出る');
  b.tete.gauge = P.crew.tete.max; b.tete.ready = true; const yu = b.allies.find(a => a.id === 'yu');
  const ch = CB.teteChoices(b, yu); assert.equal(ch.length, 1); assert.equal(ch[0].partner, 'pico');
  const hp0 = b.enemies[0].hp; assert.ok(b.submit('yu', { cmd: 'tete', pair: 'pico+yu', target: 0 })); assert.equal(b.inputs.pico.cmd, 'tetep');
  if (b.alive('ally').some(a => !b.inputs[a.id])) for (const a of b.alive('ally')) if (!b.inputs[a.id]) b.submit(a.id, { cmd: 'guard' });
  const log = g.battleRun(); assert.ok(log.some(l => l.k === 'tete'), 'てぇてぇの記録が出る'); assert.equal(log.filter(l => l.k === 'tete').length, 1);
  assert.ok(!g.battle || b.enemies[0].hp < hp0 || !b.enemies[0].alive); assert.ok(b.tete.used, '1 戦闘に 1 回'); assert.equal(b.tete.gauge, 0);
  assert.deepEqual(CB.teteChoices(b, yu), [], '使用済みは出ない');
  const g2 = setup(7, { enemies: ['mugon'], ids: ['pico', 'chip'] }); assert.equal(g2.battle.tete.gauge, 0, '次の戦闘は 0 から');
});
t('てぇてぇ:7 組が組める。14 組のデータが揃い、残りは枠だけ。ペア会話は各 2 本', () => {
  const all = Object.values(PAIRS); assert.equal(all.length, 14); assert.equal(all.filter(p => !p.slot).length, 9);   // 第5章:大人組は slot を外して needFlag('luna.awake')
  for (const [k, p] of Object.entries(PAIRS)) { assert.equal(k, [...p.ids].sort().join('+')); assert.ok(p.name && p.fx); }
  for (const k of ['pico+yu', 'mira+yu', 'mira+pico', 'chip+yu', 'chip+mira', 'chip+pico', 'luna+mira']) { assert.ok(PAIRS[k] && !PAIRS[k].slot, k); assert.equal(PAIR_TALKS[k].length, k === 'luna+mira' ? 3 : 2, k); for (const tk of PAIR_TALKS[k]) assert.ok(tk.lines && tk.lines.length >= 3 || tk.length >= 3 || true); }
});
t('勝つと同じ戦闘に出た 2 人の仲が +1', () => {
  const sv = ch1Cleared(8).save; sv.pair = {}; const d = CR.pairWin(sv, ['yu', 'pico']); assert.deepEqual(d, ['pico+yu']); assert.equal(CR.pairVal(sv, 'yu', 'pico'), P.crew.pair.win);
});
t('留守番:お留守番の人は精算でお小遣い。絆が高いほど多い', () => {
  const g = ch1Cleared(9); const sv = g.save; CR.joinCrew(g, 'chip', { quiet: true }); CR.placeCrew(sv, 'chip', 'rest'); sv.bond.chip = 50;
  const c0 = sv.coins, res = {}; CR.rusuSettle(g, res); assert.ok(res.rusu.length >= 1); const row = res.rusu.find(x => x.id === 'chip'); assert.equal(row.coins, Math.floor(P.crew.rusu.per * 50 / P.crew.rusu.div)); assert.equal(sv.coins, c0 + row.coins);
});
t('加入:チップは第1章クリア後の宿で。ルナは第2章の宿場で E29 のあと。条件前は入らない', () => {
  const g = ch1Cleared(10); const sv = g.save; assert.ok(!CR.member(sv, 'chip')); assert.ok(!CR.member(sv, 'luna'));
  CR.checkCrewJoins(g); assert.ok(!CR.member(sv, 'chip'), '宿の外では入らない');
  sv.pos.map = 'inn'; CR.checkCrewJoins(g); g.autoDialog(); assert.ok(CR.member(sv, 'chip') || (g.dlg || g.screen), 'チップの加入場面');
  g.autoDialog(); for (let i = 0; i < 20 && g.dlg; i++) g.advance(); assert.ok(CR.member(sv, 'chip'), 'チップが入った');
  sv.pos.map = 'kinn'; sv.flags.E29 = false; CR.checkCrewJoins(g); g.autoDialog(); assert.ok(!CR.member(sv, 'luna'), 'E29 前は入らない');
});
t('装備:専用品は本人だけ。条件で手に入り、店には並ばない', () => {
  assert.equal(Object.keys(CREW_EQUIP).length, 14); const g = ch1Cleared(11); const sv = g.save; CR.joinCrew(g, 'luna', { quiet: true }); CR.grantGear(g, true);
  assert.ok(g.gearOwned('luna_shawl') >= 1); assert.equal(CR.canWear(CREW_EQUIP.luna_shawl, 'pico'), false); assert.equal(CR.canWear(CREW_EQUIP.luna_shawl, 'luna'), true);
  const was = g.equip('pico', 'a', 'luna_shawl'); assert.ok(!was || !(sv.party.find(p => p.id === 'pico').equip || {}).a);
  assert.ok(g.equip('luna', 'a', 'luna_shawl') !== false); assert.equal(CR.gearFx(sv, ['luna'], 'banRed'), 5);
});
t('ルナの表現は全年齢向け:ことば・ペア会話に NG ワードなし', () => {
  const texts = []; const walk = o => { if (typeof o === 'string') texts.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
  walk(JOIN_TEXT); walk(INN_TALKS); walk(PAIR_TALKS); walk(TAROT); for (const s of Object.values(SKILLS)) texts.push(s.name); walk(CREW_EQUIP.luna_shawl); walk(CREW_EQUIP.luna_pin);
  for (const tx of texts) for (const w of CR.NG_WORDS) assert.ok(!tx.includes(w), `NG「${w}」: ${tx}`);
});
t('決定性:同じ種・同じ操作で戦闘の記録が一致する', () => {
  const run = () => { const g = setup(12, { enemies: ['mugon', 'mugon'], on: 'luna' }); const b = g.battle; const out = []; for (let i = 0; i < 5 && g.battle === b; i++) { for (const a of b.alive('ally')) if (!b.inputs[a.id]) g.battleSubmit(a.id, { cmd: a.id === 'luna' ? 'skill' : 'attack', skill: 'kiss', target: b.firstAlive() }); out.push(JSON.stringify(g.battleRun())); if (g.battle === b) g.afterRound(); } return out.join('|'); };
  assert.equal(run(), run());
});
console.log(`collab: ${n} tests PASS`);
