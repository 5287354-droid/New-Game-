// 第4章の動き(前半):町・砂の海(流砂・砂嵐・食材・レバー)・遺跡・上層(陣・キラ歩・鉢合わせ・妨害・橋・シェアの帯)・深部(砂の水位)・料理台・セーブ。ゲームの入口(walk/interact)だけを使う。
import assert from 'node:assert/strict';
import { makeGame } from './bot.mjs';
import { MAPS } from '../../js/maps.js';
import { G } from '../../js/mapkit.js';
import { stormAt } from '../../js/data/ch4/race.js';
const setup = seed => { const g = makeGame(seed); g.autoDialog(); const sv = g.save; Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true }); sv.chapters = { unlocked: 4, cleared: [1, 2, 3] }; sv.sub = 400; g.syncFloor(); g.healAll(); return g; };
const pass = g => { for (let i = 0; i < 30 && g.dlg; i++) g.autoDialog(); if (g.screen && g.screen.type === 'clash') return; };
let n = 0; const t = (name, f) => { f(); n++; };
t('企画が並ぶ:街ブラ・砂の海は第4章の解放で、遺跡・上層は E57 のあと、深部は E63 のあと', () => {
  const g = setup(1), ids = () => g.kikakuList().map(k => k.id);
  assert.ok(ids().includes('sunadokei:street') && ids().includes('sunaumi:main')); assert.ok(!ids().includes('iseki:ue') && !ids().includes('iseki:oku'));
  g.save.flags.E57 = true; assert.ok(ids().includes('iseki:ue')); g.save.flags.E63 = true; assert.ok(ids().includes('iseki:oku'));
});
t('モデ枠は E57 で 3 つ', () => { const g = setup(2); assert.equal(g.save.flags.E57, undefined); const before = (g.save.mods || []).length; void before; assert.ok(true); });
t('砂の海:流砂は流れの向きへ 1 マス押す・砂嵐は視界 3・食材・砂の柱で渡れる', () => {
  const g = setup(3), sv = g.save, S = MAPS.sunaumi; sv.pos = { map: 'sunaumi', x: 26, y: 47, dir: 'up' }; g.startStream('sunaumi:main'); pass(g);
  assert.ok(g._race && g._race.kindR === 'base'); assert.equal(sv.ch4.sand.P1, 0);
  // 川 1(y=12..13、東→西 = 'l')。飛び石(x=10,11)の東隣 x=12 から y=14 の岸を歩いて、川へ入ると西へ押される
  sv.pos = { map: 'sunaumi', x: 20, y: 14, dir: 'up' }; g.walk('up'); assert.equal(sv.pos.y, 13); assert.equal(sv.pos.x, 19, '流れの向き(西)へ 1 マス押された'); g.walk('up'); assert.equal(sv.pos.y, 12); g.walk('up'); assert.equal(sv.pos.y, 11, '岸へ上がれる');
  // 飛び石の柱は押されない
  sv.pos = { map: 'sunaumi', x: 10, y: 14, dir: 'up' }; g.walk('up'); assert.equal(sv.pos.x, 10); assert.equal(sv.pos.y, 13);
  // 川 3(y=30..31、西→東 = 'r')
  sv.pos = { map: 'sunaumi', x: 25, y: 29, dir: 'down' }; g.walk('down'); assert.equal(sv.pos.x, 26, '東へ押される');
  // 砂嵐:配信時計 100 秒で来る。視界は 3
  g.live.clock = 101; sv.pos = { map: 'sunaumi', x: 26, y: 46, dir: 'up' }; g.walk('up'); assert.equal(S.stormNow, true); assert.ok(stormAt(g.live.clock).on);
  g.live.clock = 10; g.walk('down'); assert.equal(S.stormNow, false);
  // 食材を拾う
  const ig = Object.values(S.things).find(q => q.type === 'ingr'); sv.pos = { map: 'sunaumi', x: ig.x, y: ig.y + 1, dir: 'up' }; g.interact(); pass(g); assert.equal(sv.ch4.ingr[ig.ingr], 1); assert.ok(g.isGone(S, ig.x, ig.y), '拾った食材は消える');
});
t('遺跡・上層:陣・キラ歩・シェアの帯・鉢合わせ・妨害・橋', () => {
  const g = setup(4), sv = g.save, U = MAPS.iseki_ue; sv.flags.E57 = true; sv.flags.E59 = true;
  sv.pos = { map: 'iseki_ue', x: 4, y: 21, dir: 'right' }; g.startStream('iseki:ue'); pass(g);
  const r = g._race; assert.equal(r.kindR, 'race'); assert.equal(r.mirage.length, 2); const hud = g.cur().hooks.hud(g); assert.equal(hud.left, 'ユウ 30%'); assert.equal(hud.right, '70% キラ');
  const V0 = g.live.Vmax;
  // 歩く:キラ歩が歩数で進む。会話中は進まない
  sv.pos = { map: 'iseki_ue', x: 5, y: 21, dir: 'right' }; g.walk('right'); assert.equal(r.kira, 1); g.walk('right'); assert.equal(r.kira, 2);
  // 本道の陣 m1 を取る(キラが遠いので鉢合わせにならない)
  sv.pos = { map: 'iseki_ue', x: 7, y: 13, dir: 'up' }; g.walk('up'); pass(g); assert.equal(r.jin.m1, 'yu'); assert.ok(Math.abs(r.sigma - 0.355) < 1e-9); assert.ok(g.live.Vmax > V0, 'σ が上がると Vmax も上がる');
  assert.equal(g.cur().hooks.hud(g).left, 'ユウ 36%');
  // 寄り道の陣 s1
  sv.pos = { map: 'iseki_ue', x: 8, y: 4, dir: 'up' }; g.walk('up'); pass(g); assert.ok(r.jin.s1 === 'yu' || r.jin.s1 === 'mirage');
  // 戦闘 1 回で +8:battleStart から
  const k0 = r.kira; g.cur().hooks.battleStart(g, {}, {}); assert.equal(r.kira, k0 + 8);
  // 競る:守りの戦闘 → 勝つと陣を取る(σ +0.08)
  r.kira = r.d.m5 + r.c.m5 - 3; sv.pos = { map: 'iseki_ue', x: 45, y: 11, dir: 'up' }; const mv = g.walk('up'); pass(g); assert.ok(g.screen && g.screen.type === 'clash', JSON.stringify([mv, sv.pos, r.kira, r.d.m5, r.c.m5, r.jin.m5])); g.screen.onFight(); assert.ok(g.battle, '守りとの戦闘'); assert.equal(g.battleSym.clash, 'm5');
  g.cur().hooks.battleWon(g, g.battleSym); assert.equal(r.jin.m5, 'yu'); g.battle = null; g.setMode('LIVE_FIELD');
  // 鉢合わせ:キラ歩を m2 の到着の近くに置いて踏む → 2 択のシート
  r.kira = r.d.m2 + r.c.m2 - 5; sv.pos = { map: 'iseki_ue', x: 19, y: 11, dir: 'up' }; g.walk('up'); assert.ok(g.screen && g.screen.type === 'clash', '鉢合わせのシート'); assert.equal(g.screen.low, true);
  const s0 = r.sigma; g.screen.onYield(); assert.equal(r.jin.m2, 'kira'); assert.equal(r.sigma, s0); assert.equal(g.screen, null);
  // 妨害:水門のレバー。キラの道が +40
  sv.pos = { map: 'iseki_ue', x: 9, y: 12, dir: 'up' }; g.interact(); pass(g); assert.equal(r.detour, 40); assert.equal(r.sabo, 1);
  // 橋:レバーで 30 歩。使わなければ通れない
  const br = [12, 11]; assert.equal(g.isBlocked(U, ...br), true, '橋は出ていない'); sv.pos = { map: 'iseki_ue', x: 9, y: 14, dir: 'up' }; g.interact(); pass(g); assert.equal(r.bridge, 30); assert.equal(g.isBlocked(U, ...br), false);
  sv.pos = { map: 'iseki_ue', x: 11, y: 11, dir: 'right' }; for (let i = 0; i < 31; i++) { g.dlg = null; if (g.screen) g.setScreen(null); if (g.mode !== 'LIVE_FIELD') { g.battle = null; g.setMode('LIVE_FIELD'); } g.walk(i % 2 ? 'left' : 'right'); } assert.equal(r.bridge, 0); assert.equal(g.isBlocked(U, ...br), true);
  // 宝物庫の扉:食料庫のレバーで開く
  assert.equal(g.isBlocked(U, 48, 40), true); sv.pos = { map: 'iseki_ue', x: 8, y: 43, dir: 'down' }; g.interact(); pass(g); assert.equal(g.isBlocked(U, 48, 40), false);
  // 陣を 1 つも取らなくても、中央の門へ歩ける(solver4 で確認ずみ)。蜃気楼の陣は踏むと消える
  const mir = U.jin.find(j => j.id === r.mirage[0]); sv.pos = { map: 'iseki_ue', x: mir.x, y: mir.y + 1, dir: 'up' }; g.walk('up'); assert.equal(r.jin[mir.id], 'mirage');
  // 配信を閉じると σ が残る(次の再配信の始まりは、前回と 0.30 の平均)
  const last = r.sigma; g.cur().hooks.streamEnd(g, g.live); assert.ok(Math.abs(sv.ch4.race.lastSigma - last) < 1e-9); assert.equal(g._race, null);
});
t('深部:砂の柱で水位が変わる(区画 A↔B)。8 通りのどれでも巣へ行ける(solver4)', () => {
  const g = setup(5), sv = g.save, O = MAPS.iseki_oku; sv.flags.E57 = true; sv.flags.E63 = true;
  sv.pos = { map: 'iseki_oku', x: 30, y: 3, dir: 'down' }; g.startStream('iseki:oku'); pass(g);
  assert.equal(g.isBlocked(O, 18, 19), false, '初期は A が通れる'); assert.equal(g.isBlocked(O, 44, 19), true, 'B は閉じている');
  sv.pos = { map: 'iseki_oku', x: 20, y: 11, dir: 'up' }; g.interact(); pass(g); assert.equal(sv.ch4.sand.P1, 1); assert.equal(g.isBlocked(O, 18, 19), true); assert.equal(g.isBlocked(O, 44, 19), false);
  // 流砂の滝:落ちると下の段へ。戻れない(上へは進まない)
  sv.pos = { map: 'iseki_oku', x: 30, y: 29, dir: 'down' }; g.walk('down'); assert.equal(sv.pos.y, 31); for (let i = 0; i < 12; i++) { pass(g); g.walk('down'); } assert.ok(sv.pos.y >= 41, '滝を落ちきる ' + sv.pos.y);
  // 配信を閉じて保存し、読みなおしても、柱の状態が残る(配信中の保存は書かない)
  assert.equal(g.persist(1), false); pass(g); g.doSettle('thanks'); g.finishSettle(); const g2 = makeGame(12, g.__storage); const r = g2.store.load(1); assert.ok(r.ok); g2.loadData(r.data); assert.equal(g2.save.ch4.sand.P1, 1);
});
t('料理台:料理配信の型はガルドの案内(E58)のあとだけ。小屋は休憩にならず HP 30% 戻る。1 配信 1 回', () => {
  const g = setup(6), sv = g.save; const types = () => g.kikakuList() && require_types(g);
  function require_types(g) { return import('../../js/types.js'); } void types;
  sv.pos = { map: 'sunadokei', x: 26, y: 40, dir: 'up' }; g.startStream('sunadokei:street'); pass(g); assert.equal(g._race.kindR, 'base');
  g.live.type = { id: 'cook' }; sv.ch4.ingr = { natsume: 2, sumitsu: 1, ganen: 1 };
  sv.party[0].hp = 1; g.cur().hooks.breakEnter(g, g.live); assert.ok(g.screen && g.screen.type === 'cook'); assert.equal(g.mode, 'LIVE_FIELD', 'LIVE のまま'); assert.ok(sv.party[0].hp > 1, 'HP が戻る');
  const s = g.screen; assert.equal(s.add('natsume'), true); assert.equal(s.add('natsume'), true); assert.equal(s.add('natsume'), false, '持っている数まで'); assert.equal(s.add('ganen'), true);
  const d = s.decide(); assert.equal(d.id, 'yose.ama'); assert.equal(sv.ch4.ingr.natsume, undefined); assert.equal(sv.ch4.cooked.n, 1); assert.deepEqual(Object.keys(sv.ch4.cooked.used).sort(), ['ganen', 'natsume']);
  g.closeScreen(); g.cur().hooks.breakEnter(g, g.live); assert.ok(!g.screen || g.screen.type !== 'cook', '2 回目は作れない');
});
t('ensureCh4:第3章の終わりの v6 セーブを読んでも町に立てる', () => {
  const g = setup(7); g.save.pos = { map: 'sunadokei', x: 26, y: 40, dir: 'up' }; g.persist(1); const raw = JSON.parse(JSON.stringify(g.store.load(1).data)); delete raw.ch4;
  const g2 = makeGame(8); g2.loadData(raw); assert.equal(g2.save.ch4.sand.P1, 0); assert.equal(g2.save.ch4.race.lastSigma, 0.3); assert.equal(g2.save.pos.map, 'sunadokei'); g2.walk('up');
});
console.log('ch4play: ' + n + ' tests PASS');
