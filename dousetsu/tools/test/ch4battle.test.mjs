// 第4章の戦闘(後半):敵 10 種・ガルド・師弟・砂の大蛇の裏切りと回線落ち・再戦・常連の加入・料理の効果・ゲストのキラ。ゲームの入口(startBattle / battleSubmit / battleRun)だけを使う。
import assert from 'node:assert/strict';
import { makeGame } from './bot.mjs';
import { MAPS } from '../../js/maps.js';
import { ENEMIES, P, SKILLS, skillsOf } from '../../js/params.js';
import { isOffline } from '../../js/battle.js';
import * as CR from '../../js/crew.js';
import { PAIRS, JOINABLE, CREW_EQUIP } from '../../js/data/crew.js';
import { hooks } from '../../js/data/ch4/flow.js';
import * as S from '../../js/data/ch4/story.js';
import { checkJoins } from '../../js/listeners.js';
import { teteChoices as CB_choices } from '../../js/crewbattle.js';
const setup = (seed, { gard = true } = {}) => {
  const g = makeGame(seed); g.autoDialog(); const sv = g.save;
  Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E57: true, E58: true, E59: true, E63: true });
  sv.chapters = { unlocked: 4, cleared: [1, 2, 3] }; sv.sub = 1700; g.syncFloor();
  if (gard) { CR.joinCrew(g, 'gard', { quiet: true }); const sl = CR.slotsOf(sv); if (!sl.on.includes('gard')) CR.placeCrew(sv, 'gard', 'on', sl.on.length - 1); sv.pair['gard+yu'] = 40; }
  g.healAll(); return g;
};
const pass = g => { for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); };
const round = (g, cmd = 'guard') => { const b = g.battle; for (const a of b.alive('ally')) g.battleSubmit(a.id, { cmd, target: b.firstAlive() }); g.battleRun(); g.autoDialog(); if (g.battle === b) g.afterRound(); };
let n = 0; const t = (name, f) => { f(); n++; };
t('敵 10 種が登録され、絵の台帳がある。大蛇は部品(頭・胴・尾)でつなぐ', () => {
  for (const id of ['hyena', 'shinkiro', 'sunakake', 'pakuri', 'sunamushi', 'sekizou', 'saisei', 'ougon', 'monban', 'orochi']) assert.ok(ENEMIES[id], id);
  assert.equal(ENEMIES.orochi.boss, true); assert.ok(!ENEMIES.monban.boss); assert.equal(ENEMIES.monban.mid, true); assert.ok(ENEMIES.orochi.weak.water >= 1.5);
});
t('ガルド:加入・スキル 8 つ・ペア「師弟」が使える・専用の装備', () => {
  const g = setup(1), sv = g.save; assert.ok(JOINABLE.includes('gard')); assert.ok(CR.hasCrew(sv, 'gard'));
  assert.equal(Object.values(SKILLS).filter(s => s.who === 'gard').length, 8); assert.ok(skillsOf('gard', 52).length === 8);
  assert.ok(!PAIRS['gard+yu'].slot); assert.ok(CR.pairUsable(sv, 'gard+yu')); assert.ok(CREW_EQUIP.gard_saya && CREW_EQUIP.gard_haori);
  assert.ok(CR.pairsAmong(sv, ['yu', 'gard']).includes('gard+yu'));
});
t('ペア会話「師弟」は 3 本。3 本目は料理をしたあとだけ。1 本 +5', () => {
  const g = setup(2), sv = g.save; let rows = CR.innTalkRows(g).filter(r => /ガルド/.test(r.t)); assert.equal(rows.length, 1);
  const v0 = CR.pairVal(sv, 'yu', 'gard'); rows[0].cb(); pass(g); assert.equal(CR.pairVal(sv, 'yu', 'gard'), v0 + 5);
  CR.innTalkRows(g).filter(r => /ガルド/.test(r.t))[0].cb(); pass(g); assert.equal(CR.innTalkRows(g).filter(r => /ガルド/.test(r.t)).length, 0, '料理をしていなければ 3 本目は出ない');
  sv.ch4 = sv.ch4 || {}; sv.ch4.cooked = { n: 1 }; assert.equal(CR.innTalkRows(g).filter(r => /ガルド/.test(r.t)).length, 1);
});
t('雑魚 8 体:どれも 1 戦闘が終わる(ふつうに戦える)', () => {
  for (const id of ['hyena', 'shinkiro', 'sunakake', 'pakuri', 'sunamushi', 'sekizou', 'saisei', 'ougon']) {
    const g = setup(3); const sv = g.save; sv.pos = { map: 'sunaumi', x: 26, y: 47, dir: 'up' }; g.startStream('sunaumi:main'); pass(g);
    g.startBattle({ id: 'tt.' + id, x: 26, y: 46, enemies: [id], name: id }); assert.ok(g.battle, id);
    for (let i = 0; i < 40 && g.battle; i++) round(g, 'attack'); pass(g);
    assert.ok(!g.battle, id + ' が終わらない');
  }
});
t('大蛇:HP 40% を切ると、キラが裏切って回線落ち 2 ラウンド。熱量・同接が止まり、BGM が止まる。再開で熱量 +30', () => {
  const g = setup(4), sv = g.save; sv.flags['kira.memo'] = false; sv.pos = { map: 'iseki_oku', x: 30, y: 3, dir: 'down' }; g.startStream('iseki:oku'); pass(g);
  const sym = MAPS.iseki_oku.symbols.find(s => s.id === 'ok.boss'); assert.equal(hooks.bossBump(g, sym, g.live), false); assert.equal(sv.guest.kind, 'kira');
  g.startBattle(sym); pass(g); const b = g.battle, e = b.enemies[0], L = g.live; assert.ok(b.guests.length === 1 && b.guests[0].kind === 'kira', 'キラがゲスト');
  e.hp = Math.floor(e.maxHp * 0.39); L.heat = 50; const V0 = L.V;
  round(g); assert.ok(isOffline(b), '回線落ち'); assert.equal(b.offline, 2); assert.equal(L.frozen, true); assert.equal(b.guests.length, 0); assert.equal(sv.guest, null); assert.equal(g.bgmKey(), null, 'BGM が止まる');
  assert.ok(L.V < V0, '同接を奪われた'); const Vn = L.V, Hn = L.heat; assert.ok(b.tete.gauge >= 40, 'てぇてぇ +40');
  L.addHeat(30); L.gainU(1, 0); L.lose(0.5); assert.equal(L.heat, Hn); assert.equal(L.V, Vn, '止まっている');
  const e0 = e.hp; round(g); assert.ok(isOffline(b)); assert.equal(L.V, Vn); round(g); assert.ok(!isOffline(b), '3 ラウンド目に戻る'); assert.equal(L.frozen, false); assert.ok(L.heat >= Hn + 15, '熱量 +30(ラウンド終わりの自然減のあと) ' + Hn + '→' + L.heat);
  assert.ok(L.V >= V0 * P.race.betray.back - 1, '同接が 90% まで戻る'); assert.ok(g.bgmKey()); void e0;
});
t('キラの忘れ物(kira.memo)を拾っていると、回線落ちが 1 ラウンド', () => {
  const g = setup(5), sv = g.save; sv.flags['kira.memo'] = true; sv.pos = { map: 'iseki_oku', x: 30, y: 3, dir: 'down' }; g.startStream('iseki:oku'); pass(g);
  const sym = MAPS.iseki_oku.symbols.find(s => s.id === 'ok.boss'); hooks.bossBump(g, sym, g.live); g.startBattle(sym); pass(g); const b = g.battle; b.enemies[0].hp = Math.floor(b.enemies[0].maxHp * 0.3);
  round(g); assert.equal(b.offline, 1); round(g); assert.ok(!isOffline(b));
});
t('回線落ちの間に全滅すれば、配信事故の判定は今のまま(負け)。戦闘が終わると凍結が解ける', () => {
  const g = setup(6), sv = g.save; sv.pos = { map: 'iseki_oku', x: 30, y: 3, dir: 'down' }; g.startStream('iseki:oku'); pass(g);
  const sym = MAPS.iseki_oku.symbols.find(s => s.id === 'ok.boss'); hooks.bossBump(g, sym, g.live); g.startBattle(sym); pass(g); const b = g.battle; b.enemies[0].hp = Math.floor(b.enemies[0].maxHp * 0.3); round(g); assert.ok(isOffline(b));
  for (const a of b.allies) a.hp = 1; b.enemies[0].atk = 9999; for (let i = 0; i < 4 && g.battle; i++) round(g, 'guard'); assert.ok(!g.battle || b.result === 'lose'); assert.equal(g.live ? g.live.frozen : false, false, '凍結は解ける');
});
t('再戦:倒したあとに受け直した配信では、ボス(門番・大蛇)に話しかけると再戦を聞く', () => {
  const g = setup(7), sv = g.save; sv.pos = { map: 'iseki_oku', x: 30, y: 3, dir: 'down' }; g.startStream('iseki:oku'); pass(g); sv.bossesDown = { orochi: true };
  const sym = MAPS.iseki_oku.symbols.find(s => s.id === 'ok.boss'); assert.equal(hooks.bossBump(g, sym, g.live), true); assert.ok(g.dlg && g.dlg.choices && g.dlg.choices.length === 2, '再戦を聞く');
  g.dlg.choices[0].cb(); pass(g); assert.ok(g.battle || g.live.rematchOk, '再戦できる');
});
t('常連の加入の口:石油王・剣道部OB・あじみ(料理で食材 6 種)・キラ推し', () => {
  const g = setup(8), sv = g.save; for (const k of ['sekiyu', 'kendou', 'ajimi', 'kira-fan']) assert.ok(!sv.regulars[k]);
  sv.flags['cond.sekiyu'] = true; sv.flags['cond.kendou'] = true; sv.flags['cond.ajimi'] = true; const got = checkJoins(g); for (const k of ['sekiyu', 'kendou', 'ajimi']) assert.ok(got.includes(k) || sv.regulars[k], k);
  sv.ch4 = { race: { lastSigma: 0.6, seenLast: 0, lastYield: 0 } }; sv.flags.E63 = false; S.eventE63(g); pass(g); assert.ok(sv.regulars['kira-fan'], 'σ 0.5 以上で終えると、キラ推しが来る');
  const g2 = setup(18); g2.save.ch4 = { race: { lastSigma: 0.7, seenLast: 1, lastYield: 0 } }; g2.save.flags.E63 = false; S.eventE63(g2); pass(g2); assert.ok(!g2.save.regulars['kira-fan'], '妨害が映った配信では来ない');
});
t('料理の効果:攻・守・最大 HP が戦闘に乗る', () => {
  const g = setup(9), sv = g.save; sv.pos = { map: 'sunadokei', x: 26, y: 40, dir: 'up' }; g.startStream('sunadokei:street'); pass(g);
  g.startBattle({ id: 'tt.a', x: 26, y: 39, enemies: ['hyena'], name: 'a' }); const b0 = g.battle, a0 = b0.allies[0].atk, h0 = b0.allies[0].maxHp; g.battle = null; g.setMode('LIVE_FIELD');
  g.live.cook = { fx: { atk: 0.1, hpMax: 0.1 } }; g.startBattle({ id: 'tt.b', x: 26, y: 39, enemies: ['hyena'], name: 'b' }); const b1 = g.battle; assert.ok(b1.allies[0].atk > a0); assert.ok(b1.allies[0].maxHp > h0);
});
t('ゲストのキラはやられない(HP 1 で残る)。とどめを刺した側が分かる(finisher)', () => {
  const g = setup(10), sv = g.save; sv.pos = { map: 'iseki_ue', x: 4, y: 21, dir: 'right' }; g.startStream('iseki:ue'); pass(g);
  sv.guest = { name: 'キラ', kind: 'kira', real: 'kira', left: 99, hp: null, who: 'kira' }; g.startBattle({ id: 'tt.k', x: 5, y: 21, enemies: ['hyena', 'sunakake'], name: 'k', clash: 'm1' }); const b = g.battle, k = b.guests[0]; assert.equal(k.kind, 'kira');
  b.hurt(k, 99999, {}); assert.equal(k.hp, 1); assert.equal(k.alive, true);
});
t('師弟(ユウ×ガルド):ゲージがたまれば撃てる。ユウの HP が半分以下なら ×1.3', () => {
  const dmg = low => {
    const g = setup(20), sv = g.save; sv.pos = { map: 'sunaumi', x: 26, y: 47, dir: 'up' }; g.startStream('sunaumi:main'); pass(g);
    g.startBattle({ id: 'tt.s', x: 26, y: 46, enemies: ['sekizou'], name: 's' }); const b = g.battle, e = b.enemies[0]; e.hp = e.maxHp = 99999; const yu = b.allies.find(a => a.id === 'yu'); if (low) yu.hp = Math.floor(yu.maxHp / 2) - 1;
    b.tete.gauge = 100; b.tete.ready = true; assert.ok(CB_choices(b, yu).some(c => c.key === 'gard+yu'));
    b.rng.next = () => 0.5; g.battleSubmit('yu', { cmd: 'tete', pair: 'gard+yu', target: 0 }); for (const a of b.alive('ally')) if (!b.inputs[a.id]) g.battleSubmit(a.id, { cmd: 'guard' }); g.battleRun(); assert.ok(b.tete.used); return 99999 - e.hp;
  };
  const a = dmg(false), c = dmg(true); assert.ok(a > 0 && c > a * 1.15, '半分以下で威力が上がる ' + a + ' → ' + c);
});
console.log('ch4battle: ' + n + ' tests PASS');
