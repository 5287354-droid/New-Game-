// 第2章を自動で最後まで遊ぶ:宿場(E19・練習)→ 街ブラ → 迷いの森・表(凸・中ボス)→ 宿(E29)→ 奥(迷いの区画・ミラ・化け村)→ 大狸 → E34
import * as CR from '../../js/crew.js';
import assert from 'node:assert/strict';
import { MAPS } from '../../js/maps.js';
import { goAdjacent, goTo, cardPolicy } from './bot.mjs';
import { ch1Cleared, mkBusy, startPlan, visitSpots, waitStumps, closeStream, fightSymbol, lv } from './ch2bot.mjs';
export function playCh2(seed = 7, style = 'normal', { S0 = 108, log = () => {}, bossOnly = false } = {}) {
  const g = ch1Cleared(seed, { S0 }); const onBusy = mkBusy(g, style); const out = { seed, style, bossTries: 0, bossRounds: [] };
  // E19:宿に入ると第2章の予告
  g.save.flags.E19 = false; assert.ok(goTo(g, 'inn', 5, 6, onBusy, () => true), '宿へ'); g.autoDialog(); assert.ok(g.save.flags.E19, 'E19'); log('E19 ok');
  // 村の南の出口 → 宿場。E20:切り株の練習(良い凸 → 悪い凸)
  assert.ok(goTo(g, 'kitsunezaka', 23, 33, onBusy, () => true), '宿場へ行けない'); g.autoDialog(); assert.ok(g.save.flags['open.kitsunezaka'], '宿場に着いた');
  const stump = Object.values(MAPS.kitsunezaka.things).find(t => t.id === 'k.stump');
  assert.ok(goAdjacent(g, 'kitsunezaka', stump.x, stump.y, onBusy, () => true)); g.interact(); g.autoDialog(); assert.equal(g.screen && g.screen.type, 'totsu', '練習の凸カード');
  g.screen.act('tt-accept'); g.autoDialog(); assert.equal(g.screen && g.screen.type, 'totsu'); g.screen.act('tt-refuse'); g.autoDialog(); assert.ok(g.save.flags.E20, 'E20'); log('E20 ok');
  // 街ブラ配信(戦闘なし、G×0.6)
  if (!bossOnly) {
    startPlan(g, 'kitsunezaka:street', onBusy); assert.equal(g.live.key, 'kitsunezaka:street'); const vmax = g.live.Vmax;
    visitSpots(g, 'kitsunezaka', onBusy, 6); const r0 = closeStream(g, onBusy); log('街ブラ ΔS', r0.dS, 'Vmax', vmax); out.streetVmax = vmax; assert.ok(g.save.regulars.sanpo, 'さんぽ');
  }
  // 配信 1:迷いの森・表(凸 → 中ボス)。負けて事故になったら、精算してもう一度配信する
  out.midTries = 0; let r1;
  for (; out.midTries < 4 && !g.save.flags.E27; out.midTries++) {
    if (out.midTries > 0) { const r = closeStream(g, onBusy); log('中ボス敗北の精算 S', r.S1); }
    startPlan(g, 'mayoi:mid', onBusy); assert.equal(g.live.key, 'mayoi:mid');
    waitStumps(g, 'mayoi_mae', onBusy, 4); visitSpots(g, 'mayoi_mae', onBusy, 7);
    const mb = MAPS.mayoi_mae.symbols.find(s => s.id === 'm.boss');
    let guard = 0; while (!g.save.flags.E27 && g.mode === 'LIVE_FIELD' && guard++ < 4) { fightSymbol(g, 'mayoi_mae', mb, onBusy, style); }
  }
  assert.ok(g.save.flags.E27, '中ボスを倒した(化け比べ)'); g.autoDialog(); out.midV = g.live ? g.live.V : 0;
  r1 = closeStream(g, onBusy); out.S1 = g.save.sub; log('配信1 精算 ΔS', r1.dS, 'S', r1.S0, '→', r1.S1, 'Lv', r1.lv0, '→', r1.lv1, '凸', g.save.totsu.met, '見破り', g.save.totsu.exposed);
  g.autoDialog(); assert.ok(g.save.flags.E29, 'E29');
  // 配信 2:奥(迷いの区画 → 化け村 → ミラ → 大狸)
  if (process.env.SIM_ON) for (const id of process.env.SIM_ON.split(',')) CR.placeCrew(g.save, id, 'on', 2);   // 検証用:出す人を指定(例 SIM_ON=luna)
  for (; out.bossTries < 5 && !(g.save.bossesDown && g.save.bossesDown.tanuki_b); out.bossTries++) {
    if (out.bossTries > 0) { const r = closeStream(g, onBusy); log('敗北の精算 S', r.S1); }
    startPlan(g, 'mayoi:boss', onBusy); assert.equal(g.live.key, 'mayoi:boss'); if (out.bossTries === 0) out.V0b = g.live.V;
    if (!g.save.flags.E31) {
      const mira = MAPS.mayoi_oku.npcs.find(n => n.id === 'o.mira');
      for (let k = 0; k < 6 && !g.save.flags.E31; k++) { goAdjacent(g, 'mayoi_oku', mira.x, mira.y, onBusy, () => true); if (g.mode === 'LIVE_FIELD') { g.interact(); g.autoDialog(); } }
      assert.ok(g.save.flags.E31, 'ミラに会った(区画を抜けた)'); assert.ok(g.save.party.some(p => p.id === 'mira'), 'ミラが仲間に');
    } else { for (const k of ['o.moss']) void k; }
    visitSpots(g, 'mayoi_oku', onBusy, 6);
    const boss = MAPS.mayoi_oku.symbols.find(s => s.id === 'o.boss'); const b0 = g.save.bossLoss.tanuki_b || 0;
    fightSymbol(g, 'mayoi_oku', boss, onBusy, style); g.autoDialog();
    if (g.save.bossesDown && g.save.bossesDown.tanuki_b) { out.bossRounds.push('win'); break; }
    out.bossRounds.push('lose' + (g.save.bossLoss.tanuki_b || 0)); void b0;
  }
  assert.ok(g.save.bossesDown.tanuki_b, '大狸を倒した'); g.autoDialog(); assert.equal(g.mode, 'SETTLE');
  const r2 = g.settleRes; g.finishSettle(); g.autoDialog(); out.S = g.save.sub; out.Lv = lv(g); out.r2 = r2;
  log('配信2 精算 ΔS', r2.dS, 'S', r2.S0, '→', r2.S1, 'Lv', r2.lv0, '→', r2.lv1, 'ボス挑戦', out.bossTries + 1);
  assert.ok(g.save.flags.E34, 'E34'); assert.ok(g.save.chapters.cleared.includes(2), '第2章クリア'); assert.ok(g.save.regulars.kaeru && g.save.regulars.sanpo, '常連'); out.g = g;
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('autoplay2.test.mjs')) {
  const style = process.argv[2] || 'normal', seed = +(process.argv[3] || 7); const lines = [];
  const o = playCh2(seed, style, { log: (...a) => lines.push(a.join(' ')) });
  console.log(lines.join('\n')); console.log(`OK autoplay2(${style}, seed ${seed}): S=${o.S} Lv${o.Lv} 中ボス挑戦 ${o.midTries} 回 ボス挑戦 ${o.bossTries + 1} 回 ${o.bossRounds.join('/')}`);
}
