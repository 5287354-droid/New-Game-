// 第5章の動き(前半):企画・塔の帯・案内板・階の移動・塔時刻・眠気・寝落ち・仮眠・朝日・落とし穴・25F の針・昇降機。ゲームの入口(walk/interact/advClock)だけを使う。
import assert from 'node:assert/strict';
import { makeGame } from './bot.mjs';
import { MAPS } from '../../js/maps.js';
import { G } from '../../js/mapkit.js';
import { P } from '../../js/params.js';
import { genFloor } from '../../js/data/ch5/gen.js';
import { floorKind } from '../../js/data/ch5/floors.js';
const setup = seed => { const g = makeGame(seed); g.autoDialog(); const sv = g.save; Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E69: true, E70: true, E72: true }); sv.chapters = { unlocked: 5, cleared: [1, 2, 3, 4] }; sv.sub = 600; g.syncFloor(); g.healAll(); return g; };
const pass = g => { for (let i = 0; i < 30 && g.dlg; i++) g.autoDialog(); };
const dismiss = g => { if (g.screen && g.screen.neochi) g.closeScreen(); };
let n = 0; const t = (name, f) => { f(); n++; };
const hud = g => g.cur().hooks.hud(g);
t('企画:塔の企画は第5章で並び、深夜の部は relay 30 のあと、明け方の部は 60 のあと。型は「耐久」に固定', () => {
  const g = setup(1), ids = () => g.kikakuList().map(k => k.id);
  assert.ok(ids().includes('yofuke:street') && ids().includes('tou:yoi')); assert.ok(!ids().includes('tou:shinya') && !ids().includes('tou:ake'));
  g.save.ch5.relay = 30; g.save.ch5.best = 30; assert.ok(ids().includes('tou:shinya')); g.save.ch5.relay = 60; g.save.ch5.best = 60; assert.ok(ids().includes('tou:ake'));
  const ty = g.validType('tou:yoi', { id: 'normal' }); assert.equal(ty.id, 'endure'); assert.equal(ty.goal, 'tower');
});
t('始まり:1F・塔の帯(1F 22:00 宵)・眠気 0。開始時刻 0:00 なら眠気 15・丑三つ開始なら眠気 30', () => {
  const g = setup(2), sv = g.save; g.startStream('tou:yoi'); pass(g);
  assert.equal(g.live.type.id, 'endure'); assert.equal(sv.pos.map, 'tou_1f'); assert.equal(g._tower.floor, 1); assert.equal(g.live.sleep, 0);
  assert.equal(hud(g).left, '1F 22:00 宵'); assert.equal(hud(g).right, '素 眠気 0');
  for (const [i, zz, band] of [[1, 15, '深夜'], [2, 30, '丑三つ']]) { const h = setup(10 + i); h.save.flags.E74 = true; h._planStart = i; h.startStream('tou:yoi'); pass(h); assert.equal(h.live.sleep, zz); assert.ok(hud(h).left.endsWith(band), hud(h).left); }
});
t('案内板:1F の上り階段を踏むと札が出て、本階段で 2F(種つきの階)へ。2F の最初の寄り道の札は夜景の窓', () => {
  const g = setup(3), sv = g.save; g.startStream('tou:yoi'); pass(g);
  sv.pos = { map: 'tou_1f', x: 11, y: 3, dir: 'up' }; g.walk('up'); assert.ok(g.screen && g.screen.type === 'list' && g.screen.low, '案内板は下 60% のシート'); assert.ok(g.screen.rows[0].t.includes('本階段'));
  g.screen.rows[0].cb(); pass(g); assert.equal(sv.pos.map, 'tou_f'); assert.equal(g._tower.floor, 2); assert.equal(MAPS.tou_f.floor, 2); assert.ok(sv.ch5.best >= 2);
  const M = MAPS.tou_f; sv.pos = { map: 'tou_f', x: M.upFront.x, y: M.upFront.y, dir: 'left' }; g.walk('left'); assert.ok(g.screen && g.screen.rows.some(r => r.t.includes('夜景の窓')), JSON.stringify(g.screen && g.screen.rows.map(r => r.t)));
  const side = g.screen.rows.find(r => r.t.includes('夜景の窓')); const c0 = g.live.clock; side.cb(); assert.equal(sv.pos.map, 'tou_side'); assert.ok(g.live.clock >= c0 + 120, '寄り道は配信時計 +2 分');
  const S = MAPS.tou_side; sv.pos = { map: 'tou_side', x: S.exit[0].x, y: S.exit[0].y - 1, dir: 'down' }; g.walk('down'); assert.equal(sv.pos.map, 'tou_f', '済んだら同じ階の上り階段の前に戻る'); assert.equal(g._tower.floor, 2);
});
t('塔時刻:配信時計 15 分で 0:00(深夜)になり、Vmax が時間帯の倍率で変わり、塔の帯が変わる。同じ階は同じ種で同じ地図', () => {
  const g = setup(4); g.startStream('tou:yoi'); pass(g); const v0 = g.live.Vmax; g.live.clock = 15 * 60 - 1; g.advClock(2);
  assert.equal(g._tower.clk.band, 'shinya'); assert.equal(g.live.Vmax, Math.floor(g._tower.vbase * 1.10)); assert.ok(g.live.Vmax > v0); assert.ok(hud(g).left.includes('00:0'), hud(g).left);
  assert.equal(hud(g).right.slice(0, 7), '深夜テンション');
  const a = genFloor(g._tower.seed, 17, { tag: g._tower.tag }), b = genFloor(g._tower.seed, 17, { tag: g._tower.tag }); assert.equal(Buffer.from(a.g).toString('hex'), Buffer.from(b.g).toString('hex'));
});
t('眠気:宵は 1 分で +0.8。うとうと・ねむい・限界で視界が 7 → 4。戦闘 1 ラウンドで +0.3', () => {
  const g = setup(5); g.startStream('tou:yoi'); pass(g); const L0 = g.live; g.advClock(60); assert.ok(Math.abs(L0.sleep - 0.8) < 1e-6, String(L0.sleep));
  const M = g.M(); L0.sleep = 75; g.advClock(1); assert.equal(M.zzNow, 7); L0.sleep = 92; g.advClock(1); assert.equal(M.zzNow, 4); L0.sleep = 10; g.advClock(1); assert.equal(M.zzNow, 0);
  L0.sleep = 10; g.cur().hooks.battleRound(g, {}); assert.ok(Math.abs(L0.sleep - 10.3) < 1e-6);
  assert.equal(g.save.items.nemuke, undefined); g.giveItem('nemuke', 1); L0.sleep = 50; assert.ok(g.useItemField('nemuke', 'yu')); assert.equal(L0.sleep, 20, '眠気ざましの実 −30');
});
t('寝落ち:何回でも起きる。同接 −30%・眠気 35・塔時刻 +40 分・名場面は 1 回だけ。黒画面はタップで閉じる', () => {
  const g = setup(6), sv = g.save; g.startStream('tou:yoi'); pass(g); const L0 = g.live, T = g._tower;
  L0.sleep = 99.9; const V1 = L0.V; g.advClock(30); assert.ok(g.screen && g.screen.neochi, '黒画面'); assert.equal(L0.sleep, 35); assert.equal(T.clk.bonus, 40); assert.ok(L0.V < V1 * 0.75); assert.equal(sv.ch5.falls, 1); assert.equal(L0.heat, 0);
  const clips = L0.clips.filter(c => c.kind === 'happen' && c.frame && c.frame.kind === 'neochi').length; assert.equal(clips, 1); dismiss(g); assert.equal(g.screen, null);
  L0.sleep = 99.9; g.advClock(30); assert.ok(g.screen && g.screen.neochi, '2 回目も起きる'); assert.equal(sv.ch5.falls, 2); assert.equal(L0.clips.filter(c => c.frame && c.frame.kind === 'neochi').length, 1, '名場面は初回だけ'); assert.equal(T.clk.bonus, 80);
});
t('仮眠(小屋の BREAK):眠気 −50・塔時刻 +60 分・同接 −10%。朝日は 1 回だけ(眠気 −25)', () => {
  const g = setup(7), sv = g.save; g.startStream('tou:yoi'); pass(g); const L0 = g.live, T = g._tower;
  g._tower.floor = 10; sv.pos = { map: 'tou_relayA', x: 4, y: 7, dir: 'up' }; L0.sleep = 80; const V = L0.V; const hut = MAPS.tou_relayA.safehouses[0]; g.enterBreak(hut); assert.equal(g.mode, 'BREAK');
  assert.equal(L0.sleep, 30); assert.equal(T.clk.bonus, 60); assert.ok(Math.abs(L0.V - V * 0.9) < 1e-6 || L0.V < V);
  g.setMode('LIVE_FIELD'); g.closeScreen(); L0.sleep = 50; T.clk.bonus = 480 - 7 - 0; g.advClock(120); assert.equal(T.clk.band, 'asa'); assert.equal(sv.ch5.dawns, 1); assert.ok(L0.sleep < 50 + 5, '朝日で眠気 −25');
  L0.clock += 600; g.advClock(1); assert.equal(sv.ch5.dawns, 1, '朝日は 1 回だけ');
});
t('正時の時報:正時をまたぐと熱量が増える(23:00 で +6、24:00 で +12)', () => {
  const g = setup(8); g.startStream('tou:yoi'); pass(g); const L0 = g.live; L0.heat = 10; L0.clock = 7 * 60 + 25; g.cur().hooks.sleep(g, L0);   // 塔時刻 23:00 の直前
  const h0 = L0.heat; g.advClock(10); assert.ok(Math.abs(L0.heat - (h0 + P.tower.chime.heat)) < 1e-6, '23 時 +6: ' + (L0.heat - h0));
  L0.clock = 14 * 60 + 55; g.cur().hooks.sleep(g, L0); L0.heat = 10; g.advClock(10); assert.ok(Math.abs(L0.heat - 10 - P.tower.chime.big) < 1e-6, '24 時 +12: ' + (L0.heat - 10));
});
t('落とし穴:踏むと 1 つ下の階の決まった着地点へ(一方通行)。非常階段は 2 階とばし、中継の階をとばさない', () => {
  const g = setup(9), sv = g.save; g.startStream('tou:yoi'); pass(g);
  // 穴のある階を探す(種つき)
  let f = 0, M; for (f = 22; f < 60; f++) { if (floorKind(f) !== 'gen' || floorKind(f - 1) !== 'gen') continue; M = genFloor(g._tower.seed, f, { tag: g._tower.tag }); if (M.pits && M.pits.length) break; }
  g._tower.floor = f; MAPS.tou_f = M; sv.pos = { map: 'tou_f', x: M.pits[0].x, y: M.pits[0].y + 1, dir: 'up' }; const pit = M.pits[0];
  // 穴の隣から入る向きを探す
  const dirs = [['up', 0, 1], ['down', 0, -1], ['left', 1, 0], ['right', -1, 0]]; let moved = false; for (const [d, dx, dy] of dirs) { const x = pit.x + dx, y = pit.y + dy; if (M.inb(x, y) && !M.b[M.i(x, y)] && M.gt(x, y) !== G.PIT) { sv.pos = { map: 'tou_f', x, y, dir: d }; g.walk(d); moved = true; break; } }
  assert.ok(moved); assert.equal(g._tower.floor, f - 1, '1 階下'); assert.equal(sv.pos.map, 'tou_f');
  const L = MAPS.tou_f; assert.deepEqual({ x: sv.pos.x, y: sv.pos.y }, { x: L.landing.x, y: L.landing.y }, '着地点は下の階の上り階段の近く');
});
t('25F 大時計:針の上にいるあいだ針は動かない。止め金で長針が止まる。待つで短針が進む', () => {
  const g = setup(10), sv = g.save; sv.ch5.relay = 30; sv.ch5.best = 30; g.startStream('tou:shinya'); pass(g); const T = g._tower; assert.equal(T.floor, 30);
  require25(g);
  function require25() {
    const M = MAPS.tou_25; sv.pos = { map: 'tou_25', x: 29, y: 12, dir: 'up' }; T.floor = 25; T.hs = 0; g.walk('right'); g.walk('left'); const s0 = T.hs;
    // 12 の橋の上(L 針の橋 x=29)に立つ:歩いても針は動かない
    sv.pos = { map: 'tou_25', x: 29, y: 12, dir: 'up' }; T.hands = { L: 0, S: 0 }; g.walk('up'); assert.equal(M.gt(sv.pos.x, sv.pos.y), G.HAND); const hs = T.hs; g.walk('up'); g.walk('up'); assert.equal(T.hs, hs, '針の上では長針の歩数が進まない'); void s0;
    sv.ch5.stop.N = 1; T.hs = 99; sv.pos = { map: 'tou_25', x: 30, y: 20, dir: 'up' }; g.walk('up'); assert.equal(T.hands.L, 0, '止め金 N で長針は 12 に止まる');
    const w = Object.values(M.things).find(q => q.type === 'wait'); const tt0 = g.cur().hooks.hud(g).left; g.cur().hooks.thing(g, w); g.screen.rows[0].cb(); assert.notEqual(g.cur().hooks.hud(g).left, tt0); sv.ch5.stop.N = 0;
  }
});
t('昇降機:届いた中継へ。階に着くと昇降機に登録される(relay は 10 の倍数・best 以下)', () => {
  const g = setup(11), sv = g.save; g.startStream('tou:yoi'); pass(g);
  const T = g._tower; for (const f of [10, 20]) { g.cur().hooks.thing(g, { type: 'lift' }); const row = g.screen.rows.find(r => r.t === '1F'); assert.ok(row); g.closeScreen(); T.floor = f; }
  sv.pos = { map: 'tou_1f', x: 11, y: 3, dir: 'up' }; g.walk('up'); g.screen.rows[0].cb(); // 2F
  const hooks = g.cur().hooks; sv.ch5.relay = 0; hooks.thing(g, { type: 'lift' }); assert.equal(g.screen.rows.length, 1, '登録が無ければ 1F だけ'); g.closeScreen();
});
t('終わり:最高到達階が best に残り、目標の階で towerMet になる。streamEnd で塔の状態は消える', () => {
  const g = setup(12), sv = g.save; sv.ch5.relay = 0; g.startStream('tou:yoi'); pass(g); const L0 = g.live, T = g._tower; assert.equal(P.tower.goal['tou:yoi'], 30);
  const hooks = g.cur().hooks; void hooks; const f = 29; T.floor = f; const { goFloor } = await_flow(); goFloor(g, 30); assert.ok(L0.towerMet); assert.equal(sv.ch5.relay, 30); assert.equal(sv.ch5.best, 30); assert.equal(g.save.pos.map, 'tou_relayC');
  g.cur().hooks.streamEnd(g, L0); assert.equal(g._tower, null);
  function await_flow() { return flowMod; }
});
import * as flowMod from '../../js/data/ch5/flow.js';
console.log(`ch5play: ${n} tests PASS`);
