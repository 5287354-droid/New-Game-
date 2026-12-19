// 第4章を自動で最後まで遊ぶ:第3章クリア → 砂時計の町(E51・E52)→ 配信 4-1(砂の海・E57・E58 ガルド加入)→ 配信 4-2(上層・陣・鉢合わせ・門番・E59〜E64)→ 配信 4-3(深部・大蛇・E65〜E68)→ 第4章クリア
import assert from 'node:assert/strict';
import { MAPS } from '../../js/maps.js';
import { goAdjacent, goTo } from './bot.mjs';
import { mkBusy, closeStream, fightSymbol, visitSpots, lv } from './ch2bot.mjs';
import { playCh3 } from './autoplay3.test.mjs';
import * as CR from '../../js/crew.js';
import { UE_JIN } from '../../js/data/ch4/maps.js';
const NAMES = { 'sunaumi:main': '砂の海で流砂と砂嵐の配信(4-1)', 'iseki:ue': '遺跡・上層でキラと同時攻略(4-2)', 'iseki:oku': '遺跡・深部で大蛇の巣へ(4-3)' };
function startPlan4(g, key, onBusy) {
  if (g.save.pos.map !== 'sinn') goTo(g, 'sinn', 5, 6, onBusy, () => true);
  if (!goAdjacent(g, 'sinn', 4, 3, onBusy)) throw new Error('宿の受付へ行けない');
  g.save.pos.dir = 'up'; g.interact(); if (process.env.DBG) console.log(g.dlg && g.dlg.lines.map(l => l.t), g.screen && g.screen.rows && g.screen.rows.map(r => r.t)); g.screen.rows.find(r => /企画会議/.test(r.t)).cb();
  const row = g.screen.rows.find(r => r.t === NAMES[key]); if (!row) throw new Error('企画がない ' + key);
  row.cb(); for (let i = 0; i < 12 && (g.dlg || g.mode !== 'LIVE_FIELD'); i++) g.autoDialog();
  if (g.mode !== 'LIVE_FIELD') throw new Error('配信が始まらない ' + g.mode);
}
const mkBusy4 = (g, style) => { const base = mkBusy(g, style); return () => { for (let i = 0; i < 3; i++) { if (g.screen && g.screen.type === 'clash') { if (style === 'good') g.screen.onFight(); else g.screen.onYield(); } base(); } }; };
export function playCh4(seed = 7, style = 'normal', { log = () => {}, g0 = null } = {}) {
  const o3 = g0 ? { g: g0, S: g0.save.sub } : playCh3(seed, style, {}); const g = o3.g; const onBusy = mkBusy4(g, style); const sv = g.save; const out = { seed, style, S3: o3.S, bossTries: 0, bossRounds: [] };
  assert.ok(sv.chapters.cleared.includes(3) && sv.chapters.unlocked >= 4, '第4章が開いている');
  assert.ok(goTo(g, 'sunadokei', 26, 38, onBusy, () => true), '砂時計の町へ行けない'); g.autoDialog(); assert.ok(sv.flags.E51, 'E51');
  // 配信 4-1:砂の海
  startPlan4(g, 'sunaumi:main', onBusy); assert.ok(sv.flags.E53, 'E53'); out.V1 = g.live.V;
  visitSpots(g, 'sunaumi', onBusy, 9);
  const rare = MAPS.sunaumi.symbols.find(s => s.id === 'sa.rare');
  for (const s of MAPS.sunaumi.symbols.filter(q => q.id !== 'sa.rare').slice(0, 6)) { if (g.mode !== 'LIVE_FIELD') break; fightSymbol(g, 'sunaumi', s, onBusy, style); }
  if (g.mode === 'LIVE_FIELD') fightSymbol(g, 'sunaumi', rare, onBusy, style);
  const r1 = closeStream(g, onBusy); for (let i = 0; i < 10 && g.dlg; i++) g.autoDialog(); log('配信 4-1 ΔS', r1.dS, 'S', r1.S0, '→', r1.S1, 'Lv', r1.lv0, '→', r1.lv1); out.S1 = sv.sub;
  assert.ok(sv.flags.E57 && sv.flags.E58 && CR.hasCrew(sv, 'gard'), 'E57/E58 ガルド加入');
  if (style !== 'lazy') { const sl = CR.slotsOf(sv); if (!sl.on.includes('gard')) CR.placeCrew(sv, 'gard', 'on', sl.on.length - 1); g.initParty && g.initParty(false); }
  // 配信 4-2:遺跡・上層(同時攻略)。本道の陣を取りながら門へ。鉢合わせは good = 競る / ほか = 譲る
  startPlan4(g, 'iseki:ue', onBusy); assert.ok(sv.flags.E59 && sv.flags.E60, 'E59/E60'); out.V2 = g.live.V;
  const want = style === 'lazy' ? [] : style === 'noodai' ? ['m1', 'm2', 'm3'] : ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 's1', 's2', 's4', 's5'];
  for (const id of want) { if (g.mode !== 'LIVE_FIELD') break; const j = UE_JIN.find(q => q[0] === id); goTo(g, 'iseki_ue', j[3], j[4], onBusy, () => true); onBusy(); g.autoDialog(); }
  for (const s of MAPS.iseki_ue.symbols.filter(q => q.id !== 'ue.boss' && !q.clash).slice(0, style === 'lazy' ? 3 : 7)) { if (g.mode !== 'LIVE_FIELD' || g.screen) break; fightSymbol(g, 'iseki_ue', s, onBusy, style); }
  if (style !== 'lazy' && g.mode === 'LIVE_FIELD') visitSpots(g, 'iseki_ue', onBusy, 8);
  const mon = MAPS.iseki_ue.symbols.find(s => s.id === 'ue.boss');
  fightSymbol(g, 'iseki_ue', mon, onBusy, style); g.autoDialog(); out.sigma = g._race ? g._race.sigma : null;
  assert.ok(sv.bossesDown && sv.bossesDown.monban, '門番を倒した'); out.monbanLv = lv(g);
  const r2 = closeStream(g, onBusy); for (let i = 0; i < 10 && g.dlg; i++) g.autoDialog(); log('配信 4-2 ΔS', r2.dS, 'S', r2.S0, '→', r2.S1, 'Lv', r2.lv0, '→', r2.lv1, 'σ', out.sigma && out.sigma.toFixed(2)); out.S2 = sv.sub; out.V2e = r2.Vavg;
  assert.ok(sv.flags.E63 && sv.flags.E64, 'E63/E64');
  // 配信 4-3:深部 → 大蛇
  for (; out.bossTries < 6 && !(sv.bossesDown && sv.bossesDown.orochi); out.bossTries++) {
    if (out.bossTries > 0) { const r = closeStream(g, onBusy); log('敗北の精算 S', r.S1); }
    startPlan4(g, 'iseki:oku', onBusy); if (out.bossTries === 0) out.V3 = g.live.V;
    if (style === 'good' || style === 'normal') { const m = MAPS.iseki_oku.things['17,43'] ; if (m && goAdjacent(g, 'iseki_oku', 17, 43, onBusy, () => true)) { g.interact(); g.autoDialog(); } }
    if (out.bossTries === 0) for (const s of MAPS.iseki_oku.symbols.filter(q => q.id !== 'ok.boss').slice(0, style === 'lazy' ? 2 : 9)) { if (g.mode !== 'LIVE_FIELD') break; fightSymbol(g, 'iseki_oku', s, onBusy, style); }
    if (out.bossTries === 0 && style !== 'lazy') visitSpots(g, 'iseki_oku', onBusy, 8);
    const boss = MAPS.iseki_oku.symbols.find(s => s.id === 'ok.boss'); out.bossLv = lv(g);
    fightSymbol(g, 'iseki_oku', boss, onBusy, style); g.autoDialog();
    if (sv.bossesDown && sv.bossesDown.orochi) { out.bossRounds.push('win'); break; }
    out.bossRounds.push('lose' + (sv.bossLoss.orochi || 0));
  }
  assert.ok(sv.bossesDown.orochi, '砂の大蛇を倒した'); for (let i = 0; i < 6 && g.mode !== 'SETTLE'; i++) g.autoDialog(); assert.equal(g.mode, 'SETTLE');
  const r3 = g.settleRes; g.finishSettle(); for (let i = 0; i < 10 && g.dlg; i++) g.autoDialog(); out.S = sv.sub; out.Lv = lv(g); out.r3 = r3;
  log('配信 4-3 ΔS', r3.dS, 'S', r3.S0, '→', r3.S1, 'Lv', r3.lv0, '→', r3.lv1, 'ボス挑戦', out.bossTries + 1);
  assert.ok(sv.flags.E68, 'E68'); assert.ok(sv.chapters.cleared.includes(4), '第4章クリア'); out.g = g;
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('autoplay4.test.mjs')) {
  const style = process.argv[2] || 'normal', seed = +(process.argv[3] || 7); const lines = [];
  const o = playCh4(seed, style, { log: (...a) => lines.push(a.join(' ')) });
  console.log(lines.join('\n')); console.log(`OK autoplay4(${style}, seed ${seed}): S=${o.S} Lv${o.Lv} ボス挑戦 ${o.bossTries + 1} 回 ${o.bossRounds.join('/')}`);
}
