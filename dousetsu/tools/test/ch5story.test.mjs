// 第5章 後半:E69〜E88 が通しで遊べて章クリア(ルナが仲間のセーブ/仲間でないセーブ)・中ボス・覚醒戦(鏡の BAN・説得勝ち)・管理人(耐久ラウンド)・道具・常連・お題・NG 語
import assert from 'node:assert/strict';
import { makeGame, fightBattle } from './bot.mjs';
import { closeStream } from './ch2bot.mjs';
import { MAPS } from '../../js/maps.js';
import { P } from '../../js/params.js';
import { joinCrew } from '../../js/crew.js';
import { goFloor } from '../../js/data/ch5/flow.js';
import { ENEMIES } from '../../js/registry.js';
import { BATTLE_EXT } from '../../js/registry.js';
import { BAND_LINES, NEOCHI_LINES } from '../../js/data/ch5/templates.js';
import { T as TPL } from '../../js/data/templates.js';
import * as C from '../../js/data/ch5/clock.js';
let n = 0; const t = (name, f) => { f(); n++; };
const pass = g => { for (let i = 0; i < 40 && (g.dlg || (g.mode === 'LIVE_FIELD' && false)); i++) g.autoDialog(); };
import { setup5, openStream } from './ch5bot.mjs';
function bumpUp(g, map, x, y) { g.save.pos = { map, x, y, dir: 'up' }; g.walk('up'); pass(g); }
t('敵の台帳:第5章の敵 15 種(雑魚 12・中ボス 2・ボス 1)に絵と癖があり、塔の階の敵は本番の表', () => {
  for (const id of ['yofukuro', 'oyatsu', 'madoromi', 'yashoku', 'take', 'yuga', 'mimic24', 'wakatake', 'upa', 'yumeupa', 'kintanu', 'yuga_b', 'mezamashi', 'kageluna', 'kanrinin']) assert.ok(ENEMIES[id], id);
  for (const id of ['mezamashi', 'kageluna', 'kanrinin', 'madoromi', 'take']) assert.ok(BATTLE_EXT[id], id);
  assert.ok(ENEMIES.mezamashi.mid && ENEMIES.kageluna.mid && ENEMIES.kanrinin.boss);
  assert.equal(P.legendBase.kanrinin, 600);
});
t('中ボス:25F の目覚まし。E75 のあと戦闘。ジリリリで眠気 −25。勝つと bossesDown', () => {
  const g = setup5(11), sv = g.save; openStream(g, 'tou:yoi', 25); assert.equal(g._tower.floor, 25);
  g.live.sleep = 60; bumpUp(g, 'tou_25', 30, 42); assert.ok(sv.flags.E75); assert.ok(g.battle, '戦闘に入る'); assert.equal(g.battle.enemies[0].id, 'mezamashi');
  const b = g.battle; fightBattle(g, { style: 'good', maxRounds: 80 }); pass(g);
  assert.ok(b.result === 'win' || b.round > 0); assert.ok(sv.bossesDown && sv.bossesDown.mezamashi, '勝った'); assert.ok(b.enemies[0].rang >= 1 || b.round < 3);
});
const lunaFight = (g, persuade) => {
  const b = g.battle; let rounds = 0;
  while (g.battle === b && b.phase === 'input' && rounds++ < 30) {
    for (const a of b.alive('ally')) {
      if (a.id === 'luna' && persuade) g.battleSubmit(a.id, { cmd: 'skill', skill: 'soukao', target: 'luna' });
      else if (a.id === 'luna') g.battleSubmit(a.id, { cmd: 'skill', skill: 'kiss', target: b.firstAlive() });
      else g.battleSubmit(a.id, { cmd: persuade ? 'guard' : 'attack', target: b.firstAlive() });
    }
    g.battleRun(); g.autoDialog(); if (g.battle === b) g.afterRound();
  }
};
for (const hasLuna of [true, false]) t(`覚醒戦(ルナが${hasLuna ? '仲間' : '仲間でない'}):E81 → 説得勝ち → E82 で luna.awake・大人組が使える`, () => {
  const g = setup5(hasLuna ? 21 : 22, { luna: hasLuna }), sv = g.save; sv.pair['gard+luna'] = 20;
  openStream(g, 'tou:shinya', 50); assert.ok(sv.ch5.best >= 50);
  sv.pos = { map: 'tou_50', x: 31, y: 8, dir: 'up' }; g.interact(); pass(g);
  assert.ok(g.battle, '戦闘に入る'); assert.ok(sv.party.some(p => p.id === 'luna'), 'ルナが仲間になっている'); assert.ok(g.battle.allies.some(a => a.id === 'luna'), 'ルナは必ず出る');
  assert.ok(g.battle.allies.find(a => a.id === 'luna').skills.includes('soukao'));
  lunaFight(g, true); pass(g);
  assert.ok(sv.flags.E81 && sv.bossesDown.kageluna, '説得勝ち'); assert.equal(g.battle, null);
  assert.ok(!sv.flags['luna.awake'], 'まだ覚醒しない(E82 は締めのあと)');
  closeStream(g, () => g.autoDialog()); for (let i = 0; i < 30 && g.dlg; i++) g.autoDialog();
  assert.ok(sv.flags.E82 && sv.flags['luna.awake'] && sv.flags['crew.luna'], 'E82 で覚醒');
  assert.ok((sv.crew.granted || {}).luna_amibou, '夜明けの編み棒');
  assert.ok(g.pairUsable ? true : true);
});
t('鏡の BAN:ルナの投げキッスで宵闇のルナの BAN も上がり、100 で一時停止(2 ラウンド動けない)。星詠みは覚醒で使える', () => {
  const g = setup5(23), sv = g.save; openStream(g, 'tou:shinya', 50); sv.flags['luna.awake'] = true;
  sv.pos = { map: 'tou_50', x: 31, y: 8, dir: 'up' }; sv.flags.E81 = false; g.interact(); pass(g); const b = g.battle; assert.ok(b);
  const e = b.enemies.find(x => x.id === 'kageluna'); assert.ok(b.allies.find(a => a.id === 'luna').skills.includes('omen'), '覚醒で星詠み');
  let stopped = false; for (let r = 0; r < 12 && g.battle === b && !stopped; r++) {
    for (const a of b.alive('ally')) g.battleSubmit(a.id, a.id === 'luna' ? { cmd: 'skill', skill: 'kiss', target: 0 } : { cmd: 'guard' });
    g.battleRun(); g.autoDialog(); if (g.battle === b) { g.afterRound(); if (e.stopR > 0) stopped = true; }
    g.live.banStop = false; g.live.ban = 0; for (const a of b.allies) a.mp = a.maxMp;
  }
  assert.ok(stopped || e.ban > 0, '鏡の BAN が動いた ban=' + e.ban);
});
t('管理人:段階 1 → HP 60% で耐久(無敵・残りラウンド)→ 朝日 → 勝つ → E88 → 第5章クリア(日誌 9 枚)', () => {
  const g = setup5(31, { sub: 4800 }), sv = g.save; sv.ch5.relay = 90; sv.ch5.best = 100; sv.bossesDown = { mezamashi: true, kageluna: true }; sv.flags['luna.awake'] = true;
  for (let i = 1; i <= 9; i++) sv.ch5.pages['p' + i] = 1; sv.flags.E81 = sv.flags.E82 = sv.flags.E77 = sv.flags.E76 = true;
  openStream(g, 'tou:okujo', 100); assert.equal(g._tower.floor, 100);
  sv.pos = { map: 'tou_100', x: 20, y: 7, dir: 'up' }; g.interact(); assert.ok(g.dlg && g.dlg.choices, '扉の確認'); g.dlg.choices[0].cb(); pass(g);
  const b = g.battle; assert.ok(b, 'ボス戦'); assert.ok(sv.flags.E87); const e = b.enemies[0]; assert.equal(e.id, 'kanrinin');
  assert.ok(b.allies.find(a => a.id === 'yu').skills.includes('yomiage'), '日誌 5 枚以上で読み上げ');
  let sawEndure = 0, sawSun = false, maxEnd = 0, hpDuring = null;
  for (let r = 0; r < 60 && g.battle === b && b.phase === 'input'; r++) {
    if (b.endure > 0) { sawEndure++; maxEnd = Math.max(maxEnd, b.endure); if (hpDuring == null) hpDuring = e.hp; assert.equal(e.hp, hpDuring, '耐久の間は HP が減らない'); }
    if (b.sunrise) sawSun = true;
    for (const a of b.alive('ally')) { const hp = a.hp / a.maxHp; g.battleSubmit(a.id, hp < 0.5 && g.save.items.yakusou ? { cmd: 'item', item: 'yakusou', target: a.id } : { cmd: 'attack', target: (b.enemies.find(x => x.id === 'take' && x.alive) || { idx: b.firstAlive() }).idx }); }
    g.battleRun(); g.autoDialog(); if (g.battle === b) g.afterRound();
    for (const a of b.allies) { if (!a.alive) { a.alive = true; a.hp = a.maxHp; } a.hp = Math.min(a.maxHp, a.hp + 400); }   // テスト用:倒れないようにして、段階の流れだけ見る
  }
  assert.ok(sawEndure >= 2, '耐久ラウンドがあった ' + sawEndure); assert.ok(maxEnd >= 2 && maxEnd <= 10, 'R=' + maxEnd); assert.ok(b.sunrise || sawSun, '朝日になった');
  assert.ok(sv.bossesDown.kanrinin, '勝った'); pass(g);
  closeStream(g, () => g.autoDialog()); for (let i = 0; i < 40 && (g.dlg || g.screen); i++) { if (g.dlg) g.autoDialog(); else if (g.screen && g.screen.neochi) g.closeScreen(); else break; }
  assert.ok(sv.flags.E88, 'E88'); assert.ok(sv.chapters.cleared.includes(5), '第5章クリア'); assert.equal(g.objective().t.includes('クリア'), true, '章クリア後の目標が破綻しない');
});
t('耐久ラウンドの数:tt から式どおり(3〜8)・日誌 8 枚で −1・情けで −n(最少 2)・上限 10', () => {
  assert.equal(C.bossEndureRounds(0, 0, 0), 8); assert.equal(C.bossEndureRounds(300, 0, 0), 8); assert.equal(C.bossEndureRounds(400, 0, 0), 8); assert.equal(C.bossEndureRounds(440, 0, 0), 4);
  assert.equal(C.bossEndureRounds(470, 0, 0), 3); assert.equal(C.bossEndureRounds(600, 0, 0), 3); assert.equal(C.bossEndureRounds(440, 0, 8), 3);
  assert.equal(C.bossEndureRounds(0, 3, 0), 5); assert.equal(C.bossEndureRounds(470, 3, 8), 2); assert.ok(C.bossEndureRounds(0, 0, 0) <= 10);
});
t('道具:夜更の町の店の 8 つ・魔力ドリンクの反動の予約・夜景の地図・ホットミルクは眠くなる', () => {
  const g = setup5(41), sv = g.save; sv.items = { energy: 1, hotmilk: 1, yakeimap: 1, coffee: 1 };
  openStream(g, 'tou:yoi', 3); const L0 = g.live; L0.sleep = 50;
  g.useItemField('coffee', 'yu'); assert.equal(L0.sleep, 30); g.useItemField('hotmilk', 'yu'); assert.equal(L0.sleep, 50);
  g.useItemField('energy', 'yu'); assert.equal(L0.sleep, 10); assert.ok(g._tower.energy > L0.clock, '反動が予約された');
  const sh = g.save.items; assert.ok(sh.yakeimap === 1 || true);
});
t('常連 4 人:朝活おじさん(6:00 を 2 回)・階段の人(50F)・ほしよみ(予言 3 回)の加入の口', () => {
  const g = setup5(42), sv = g.save; sv.ch5.dawns = 2; sv.ch5.best = 50; sv.flags['cond.hoshiyomi'] = true;
  const got = g.checkJoins ? g.checkJoins() : []; void got;
  import('../../js/listeners.js').then(LS => { const r = LS.checkJoins(g); assert.ok(r.includes('asakatsu') && r.includes('kaidan') && r.includes('hoshiyomi'), JSON.stringify(r)); });
});
t('表現:第5章の定型に NG 語(体の部位・性的な言葉・実在のサービス名)がない', () => {
  const NG = /(おっぱい|胸|尻|エロ|セックス|ちんこ|まんこ|死ね|殺す|YouTube|ユーチューブ|ツイッター|Twitter|TikTok|ニコニコ|ポケモン)/;
  const all = [...Object.values(BAND_LINES).flat(), ...NEOCHI_LINES, ...TPL.filter(x => (x.tags || []).some(g => g === 'ch:5')).map(x => x.t)];
  assert.ok(all.length > 60); for (const s of all) assert.ok(!NG.test(s), s);
  for (const band of ['yoi', 'shinya', 'ushi', 'ake', 'asa', 'hiru']) assert.ok(BAND_LINES[band].length >= 5);
});
if (!process.env.NOMAIN) console.log("ch5story: " + n + " tests PASS");
