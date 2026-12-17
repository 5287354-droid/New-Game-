// 第1章を自動で最後まで遊ぶ:出張所 → 企画会議 → 初配信(村と森の入口)→ 精算 → 宿 → 2回目(ボス)→ 精算 → エンディング
import { makeGame, goAdjacent, goTo, fightBattle, findPath, follow } from './bot.mjs';
import { MAPS } from '../../js/maps.js';
import { levelFor } from '../../js/params.js';
import assert from 'node:assert/strict';

const style = process.argv[2] || 'good';
const seed = +(process.argv[3] || 7);
const g = makeGame(seed); g.autoDialog();
const log = []; const L = (...a) => log.push(a.join(' '));
const onBusy = () => { if (g.battle) { fightBattle(g, { style }); } g.autoDialog(); if (g.screen && g.screen.type === 'break') return true; return !g.busy(); };

// E02: 出張所
assert.ok(goAdjacent(g, 'office', 5, 3, onBusy), '出張所へ行けない'); g.save.pos.dir = 'up'; g.interact(); g.autoDialog();
assert.ok(g.save.flags.E02, '配信許可');
// E03: 机
assert.ok(goAdjacent(g, 'yuhome', 4, 2, onBusy)); g.interact(); assert.equal(g.screen.type, 'list'); g.screen.rows[0].cb(); assert.equal(g.screen.type, 'plan');
g.screen.rows[0].cb(); g.autoDialog();
assert.equal(g.mode, 'LIVE_FIELD'); L('配信開始 V=', g.live.V, 'Vmax=', g.live.Vmax);
assert.equal(Math.floor(g.live.V), 3, '初回の同接は 3');

// 村の撮れ高スポット・戦闘を順にまわる
const village = MAPS.hajimari;
const todo = () => village.spots.filter(s => !g.spotsGot().includes(s.id));
let guard = 0;
for (const s of village.spots) {
  if (guard++ > 40) break; if (g.spotsGot().includes(s.id)) continue;
  if (g.mode !== 'LIVE_FIELD') break;
  let ok;
  if (s.mode === 'step') ok = goTo(g, 'hajimari', s.x, s.y, onBusy, () => true);
  else if (s.mode === 'symbol') { ok = goAdjacent(g, 'hajimari', s.x, s.y, onBusy, () => true); if (ok) { g.interact(); onBusy(); } }
  else { ok = goAdjacent(g, 'hajimari', s.x, s.y, onBusy, () => true); if (ok) { g.interact(); g.autoDialog(); } }
  if (!ok) L('スポットへ行けなかった', s.id);
  g.autoDialog();
}
L('村のスポット', g.spotsGot().length, '/', village.spots.length, 'V=', Math.floor(g.live.V), 'heat', Math.floor(g.live.heat));
assert.ok(g.spotsGot().length >= 6, '村のスポットを多く取れた');
// タンスを1つ漁る(カメラに背を向けて)
const tansu = Object.values(MAPS.h4.things).find(t => t.type === 'tansu');
if (goAdjacent(g, 'h4', tansu.x, tansu.y, onBusy)) { g.interact(); g.autoDialog(x => 1); }
// 東の出口へ:ゲートのスライム(E07)、森の入口(E09/E10)
assert.ok(goTo(g, 'uramori', 3, 24, onBusy, () => true), '森へ行けない'); g.autoDialog();
L('森の入口 V=', Math.floor(g.live.V));
assert.ok(goTo(g, 'uramori', 12, 24, onBusy, () => true)); g.autoDialog();
// 沢のセーフハウスへ
const safe1 = MAPS.uramori.safehouses[0];
let reached = false;
for (let k = 0; k < 3 && !reached; k++) { reached = goAdjacent(g, 'uramori', safe1.x, safe1.y, onBusy, () => true); }
assert.ok(reached, 'セーフハウスへ行けない');
g.interact(); g.autoDialog(); assert.equal(g.mode, 'BREAK'); assert.ok(g.screen.type === 'break', 'BREAK 画面');
L('BREAK V=', Math.floor(g.live.V));
// 休憩 → セーブ → 配信に戻る → ふたたび休憩 → 今日はここまで
g.screen.rows[0].cb(); g.screen.rows[1].cb(); assert.equal(g.store.load(1).ok, true);
g.screen.rows[3].cb(); g.autoDialog(i => 0);   // ありがとう
assert.equal(g.mode, 'SETTLE'); const r1 = g.settleRes;
L('精算1: ΔS', r1.dS, 'S', r1.S0, '→', r1.S1, 'ピーク', Math.floor(r1.peak), '切り抜き', r1.clips.length, 'Lv', r1.lv0, '→', r1.lv1);
assert.ok(r1.dS > 0 && r1.coinsTake >= 0);
g.finishSettle(); g.autoDialog(); assert.equal(g.mode, 'OFF'); assert.ok(g.save.flags.E13, 'E13 宿屋の夜');
assert.ok(g.save.bond.pico >= 30, '絆が 10 増えた');

// 2回目以降:ボス(負けたら配信事故 → 精算 → 家から再挑戦。負けるたびにボスは弱くなる。最大 5 回)
const boss = MAPS.uramori.symbols.find(s => s.id === 'f.boss');
let bossStreams = 0;
for (; bossStreams < 5 && !g.save.bossDown; bossStreams++) {
  if (bossStreams > 0) { assert.equal(g.mode, 'SETTLE', '負けたあとは精算'); g.finishSettle(); g.autoDialog(); assert.equal(g.mode, 'OFF'); }
  assert.ok(goAdjacent(g, 'yuhome', 4, 2, onBusy)); g.interact(); g.screen.rows[0].cb();
  const plan = g.screen.rows.find(r => typeof r.t === 'string' && r.t.includes('ボスがいるらしい')) || g.screen.rows[1]; plan.cb(); g.autoDialog();
  if (bossStreams === 0) { assert.equal(g.live.key, 'uramori:boss'); L('2回目 V0=', Math.floor(g.live.V), 'Vmax', g.live.Vmax, 'Lv', g.lv); assert.ok(g.save.regulars.yakin && g.save.regulars.yakin.on, 'ふくろう夜勤が加入'); }
  let tries = 0;
  while (!g.save.bossDown && tries++ < 6) {
    if (g.mode === 'SETTLE') break;
    const ok = goAdjacent(g, 'uramori', boss.x, boss.y, onBusy, s => s.id === 'f.boss' || true);
    if (!ok) { L('ボスへの道なし'); break; }
    g.save.pos.dir = 'up'; if (!g.save.bossDown && g.mode === 'LIVE_FIELD') { g.walk(g.save.pos.dir); } g.autoDialog();
    if (g.battle) { fightBattle(g, { style, maxRounds: 80 }); g.autoDialog(); }
    if (g.mode === 'ACCIDENT' || g.mode === 'SETTLE') break;
  }
  g.autoDialog();
  if (!g.save.bossDown) L('ボスに負けた', bossStreams + 1, '回目 → 再挑戦');
}
L('ボスへの挑戦', bossStreams, '回');
g.autoDialog();
L('ボス戦後 mode', g.mode, 'bossDown', g.save.bossDown, 'V', Math.floor(g.live ? g.live.V : 0));
if (g.mode === 'LIVE_FIELD' && g.save.bossDown) { g.autoDialog(); }
if (g.dlg) g.autoDialog();
assert.ok(g.save.bossDown, 'ボスを倒した'); assert.equal(g.mode, 'SETTLE');
const r2 = g.settleRes; L('精算2: ΔS', r2.dS, 'S', r2.S0, '→', r2.S1, 'Lv', r2.lv0, '→', r2.lv1, 'ピーク', Math.floor(r2.peak));
g.finishSettle(); g.autoDialog();
assert.equal(g.mode, 'END', 'エンディング画面');
assert.ok(levelFor(g.save.sub) >= 5, 'Lv5 以上');
console.log(log.join('\n')); console.log(`OK autoplay(${style}, seed ${seed}): S=${g.save.sub} Lv${levelFor(g.save.sub)} 戦闘 ${g.battleIdx}`);
