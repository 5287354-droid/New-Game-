// 第3章の動き:配信を始める → 暗闇の燃料・縦穴(HP-10%)・灯り台・切りかえ・トロッコ・はしご。ゲームの入口(walk/interact)だけを使う。
import assert from 'node:assert/strict';
import { makeGame } from './bot.mjs';
import { MAPS } from '../../js/maps.js';
import { ensureCh3 } from '../../js/data/ch3/ensure.js';
const g = makeGame(11); g.autoDialog(); const sv = g.save;
Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true }); sv.chapters = { unlocked: 3, cleared: [1, 2] }; sv.sub = 150; g.syncFloor(); g.healAll();
assert.ok(g.kikakuList().some(k => k.id === 'haikou:ue'), '企画が並ぶ');
sv.pos = { map: 'kurogane', x: 22, y: 5, dir: 'up' };   // 配信なしで坑口へ → 止められる
g.setMode('OFF'); sv.pos = { map: 'kurogane', x: 22, y: 3, dir: 'up' }; g.walk('up'); g.walk('up'); g.walk('up');
assert.equal(sv.pos.map, 'kurogane', '配信なしでは入れない'); g.autoDialog();
sv.pos = { map: 'haikou_ue', x: 26, y: 47, dir: 'up' }; g.startStream('haikou:ue'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog();
assert.equal(sv.lantern.fuel, 100); sv.pos = { map: 'haikou_ue', x: 26, y: 40, dir: 'up' };
for (let i = 0; i < 5; i++) g.walk('up'); assert.equal(sv.lantern.fuel, 95, '1 歩 -1');
g.toggleLantern(); assert.equal(sv.lantern.on, false); const f = sv.lantern.fuel; g.walk('up'); assert.equal(sv.lantern.fuel, f, '消すと減らない'); g.toggleLantern();
// 縦穴:落ちて HP -10%、下層へ
const hp0 = sv.party[0].hp; sv.pos = { map: 'haikou_ue', x: 7, y: 17, dir: 'down' }; g.walk('down');
assert.equal(sv.pos.map, 'haikou_shita'); assert.deepEqual([sv.pos.x, sv.pos.y], [6, 40]); assert.ok(sv.party[0].hp < hp0 && sv.party[0].hp >= 1, 'HP が減る');
// 灯り台:燃料満タン + 灯る
sv.lantern.fuel = 10; sv.pos = { map: 'haikou_shita', x: 19, y: 41, dir: 'up' }; g.interact(); for (let i = 0; i < 5 && g.dlg; i++) g.autoDialog();
assert.equal(sv.lantern.fuel, 100); assert.ok(sv.lantern.lit['haikou_shita:d.l1']);
// 切りかえ → トロッコ
sv.pos = { map: 'haikou_shita', x: 36, y: 43, dir: 'up' }; g.interact(); g.autoDialog(); assert.equal(sv.rail.S1, 1);
sv.pos = { map: 'haikou_shita', x: 34, y: 44, dir: 'right' }; g.interact(); for (let i = 0; i < 5 && g.dlg; i++) g.autoDialog();
assert.deepEqual([sv.pos.x, sv.pos.y], [53, 21], 'S1=1,S2=0 → 東の通路');
sv.pos = { map: 'haikou_shita', x: 53, y: 21, dir: 'left' }; g.interact(); for (let i = 0; i < 5 && g.dlg; i++) g.autoDialog();
assert.deepEqual([sv.pos.x, sv.pos.y], [34, 44], '帰りは避難所');
// はしご
sv.pos = { map: 'haikou_shita', x: 5, y: 40, dir: 'up' }; g.walk('up'); assert.equal(sv.pos.map, 'haikou_ue');
// 配信を閉じて保存し、読みなおしても、燃料・切りかえが残る(配信中の保存は書かない)
assert.equal(g.persist(1), false); g.autoDialog(); g.doSettle('thanks'); g.finishSettle(); const g2 = makeGame(12, g.__storage); const r = g2.store.load(1); assert.ok(r.ok); g2.loadData(r.data); assert.equal(g2.save.rail.S1, 1); assert.equal(typeof g2.save.lantern.fuel, 'number');
// 旧セーブ(lantern/rail が欠けている)を読んでも落ちない
const o = JSON.parse(JSON.stringify(r.data)); delete o.rail; delete o.lantern; const g3 = makeGame(13); g3.loadData(o); assert.equal(g3.save.lantern.fuel, 100); assert.equal(g3.save.rail.S3, 0);
// 信用度の記録:壊れた値・旧い形を直す(セーブ移行)
{ const bad = { trust: { migihidari: 5, mayoi: { h: -3, m: 'x', rec: 'abc✓✗✓✗✓✗' }, nanashi: { h: 2, m: 1, rec: '✓✓✗', mute: 1 } } }; ensureCh3(bad);
  assert.deepEqual(bad.trust.migihidari, { h: 0, m: 0, rec: '' }); assert.deepEqual(bad.trust.mayoi, { h: 0, m: 0, rec: '✗✓✗✓✗' }); assert.equal(bad.trust.nanashi.mute, true); }
{ const o2 = JSON.parse(JSON.stringify(r.data)); o2.trust = { kakomon: { h: 3, m: 1, rec: '✓✓✓✗' } }; const g4 = makeGame(14); g4.loadData(o2); assert.equal(g4.save.trust.kakomon.h, 3); delete o2.trust; const g5 = makeGame(15); g5.loadData(o2); assert.deepEqual(g5.save.trust, {}); }
// 呼びかけ:暗い地図を歩くと、コメントに呼びかけが流れ、答えが出ると ✓ ✗ がつく。常連の記録は save.trust に残る
{ const g6 = makeGame(21); g6.autoDialog(); const s6 = g6.save; Object.assign(s6.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true }); s6.chapters = { unlocked: 3, cleared: [1, 2] }; s6.sub = 300; g6.syncFloor(); g6.healAll(); s6.regulars.migihidari = { on: true }; s6.regulars.kakomon = { on: true };
  s6.pos = { map: 'haikou_ue', x: 26, y: 47, dir: 'up' }; g6.startStream('haikou:ue'); for (let i = 0; i < 30 && g6.dlg; i++) g6.autoDialog();
  const M6 = MAPS.haikou_ue, cells = []; for (let y = 1; y < M6.h - 1; y++) for (let x = 1; x < M6.w - 1; x++) if (!M6.b[M6.i(x, y)] && !M6.warps[x + ',' + y] && !g6.symbolAt('haikou_ue', x, y)) cells.push([x, y]);
  let said = 0, marks = 0; const dirs = ['up', 'down', 'left', 'right'];
  for (let i = 0; i < 1500; i++) { const [x, y] = cells[(i * 7919) % cells.length]; s6.pos = { map: 'haikou_ue', x, y, dir: dirs[i % 4] }; g6.dlg = null; g6.stepLive(); g6.tickFeed(0.3); for (const it of g6.feed.items) if (it.callout) { said++; if (it.mark) marks++; } if (g6.mode !== 'LIVE_FIELD') break; for (let k = 0; k < 5 && g6.dlg; k++) g6.autoDialog(); }
  assert.ok(said > 20, '呼びかけが出る ' + said); assert.ok(marks > 3, '✓✗がつく ' + marks);
  const rec = Object.values(s6.trust); const mine = g6._co && Object.values(g6._co.gen);
  assert.ok(mine.length > 0 || rec.length > 0, '記録が残る'); }
// ボスを倒したあと、受け直した配信で話しかけると「再戦する?」を聞く(黙って何も起きない状態を作らない)
{ const g7 = makeGame(22); g7.autoDialog(); const s7 = g7.save; Object.assign(s7.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true }); s7.chapters = { unlocked: 3, cleared: [1, 2] }; s7.sub = 300; g7.syncFloor(); g7.healAll();
  s7.bossesDown = { doutou: true, utsuranai: true }; s7.pos = { map: 'haikou_shita', x: 6, y: 40, dir: 'up' }; g7.startStream('haikou:shita'); for (let i = 0; i < 30 && g7.dlg; i++) g7.autoDialog();
  const boss = MAPS.haikou_shita.symbols.find(s => s.id === 'd.boss'); g7.bump(boss); assert.ok(g7.dlg && !g7.battle, '再戦を聞く'); assert.ok(g7.dlg.choices || g7.dlg.ask || JSON.stringify(g7.dlg).includes('再戦'), '選べる');
  g7.dlg = null; g7.live.rematchOk = true; g7.bump(boss); assert.ok(g7.battle && g7.battle.dirs, '再戦で戦闘が始まる');
  // 全体攻撃・祈り銭・なぎ払いは、ボスには ×0.4 / 必ず当たる。方角が外れれば空振り
  const b7 = g7.battle, e7 = b7.enemies[0]; for (let i = 0; i < 20 && g7.dlg; i++) g7.autoDialog();
  const hp0 = e7.hp; b7.live.coinsIn = 99999; for (const a of b7.alive('ally')) b7.submit(a.id, a.id === 'yu' ? { cmd: 'prayer', tier: 'm' } : { cmd: 'sweep', target: 0 }); g7.battleRun(); assert.ok(e7.hp < hp0, '祈り銭(全体)・なぎ払いは当たる');
  const wrong = (e7.dirIdx + 1) % 4, hp1 = e7.hp; for (const a of b7.alive('ally')) b7.submit(a.id, { cmd: 'attack', target: wrong }); g7.battleRun(); assert.ok(hp1 - e7.hp <= 0 || e7.hp >= hp1 - 1, '外れの方角は空振り(ボスの反撃以外でHPは減らない)'); }
void MAPS; console.log('ch3play: PASS');
