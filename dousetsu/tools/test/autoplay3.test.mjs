// 第3章を自動で最後まで遊ぶ:第2章クリア → くろがね村(E35)→ 宿(E36)→ 配信 1(廃坑・上層)→ E43 → 宿(E44)→ 配信 2(下層・ボス)→ E50 → 第3章クリア
import assert from 'node:assert/strict';
import { MAPS } from '../../js/maps.js';
import { goAdjacent, goTo } from './bot.mjs';
import { mkBusy, closeStream, fightSymbol, visitSpots, lv } from './ch2bot.mjs';
import { playCh2 } from './autoplay2.test.mjs';
import { ensureCh3 } from '../../js/data/ch3/ensure.js';
const NAMES = { 'haikou:ue': '廃坑・上層で心霊スポット配信', 'haikou:shita': '廃坑・下層の暗闇で配信' };
function startPlan3(g, key, onBusy) {
  if (g.save.pos.map !== 'ginn') goTo(g, 'ginn', 5, 6, onBusy, () => true);
  if (!goAdjacent(g, 'ginn', 4, 3, onBusy)) throw new Error('宿の受付へ行けない');
  g.save.pos.dir = 'up'; g.interact(); g.screen.rows.find(r => /企画会議/.test(r.t)).cb();
  const row = g.screen.rows.find(r => r.t === NAMES[key]); if (!row) throw new Error('企画がない ' + key);
  row.cb(); g.autoDialog(); for (let i = 0; i < 6 && g.dlg; i++) g.autoDialog();
  if (g.mode !== 'LIVE_FIELD') throw new Error('配信が始まらない ' + g.mode);
}
export function playCh3(seed = 7, style = 'normal', { log = () => {}, g0 = null } = {}) {
  const o2 = g0 ? { g: g0, S: g0.save.sub } : playCh2(seed, style, {}); const g = o2.g; const onBusy = mkBusy(g, style); const sv = g.save; const out = { seed, style, S2: o2.S, bossTries: 0, bossRounds: [] };
  assert.ok(sv.chapters.cleared.includes(2) && sv.chapters.unlocked >= 3, '第3章が開いている');
  // 村へ(E35)→ 宿の女将(E36:かこもん)
  assert.ok(goTo(g, 'kurogane', 22, 37, onBusy, () => true), 'くろがね村へ行けない'); g.autoDialog(); assert.ok(sv.flags.E35, 'E35');
  const keeper = MAPS.ginn.npcs.find(n => n.id === 'ginn.keeper'); assert.ok(goAdjacent(g, 'ginn', keeper.x, keeper.y, onBusy, () => true)); g.interact(); g.autoDialog(); assert.ok(sv.flags.E36 && sv.regulars.kakomon, 'E36 かこもん');
  // 配信 1:上層
  startPlan3(g, 'haikou:ue', onBusy); assert.ok(sv.flags.E38, 'E38'); out.V1 = g.live.V;
  visitSpots(g, 'haikou_ue', onBusy, 9);
  for (const s of MAPS.haikou_ue.symbols.slice(0, 7)) { if (g.mode !== 'LIVE_FIELD') break; fightSymbol(g, 'haikou_ue', s, onBusy, style); }
  assert.ok(sv.flags.E39, 'E39');
  const r1 = closeStream(g, onBusy); g.autoDialog(); log('配信1 ΔS', r1.dS, 'S', r1.S0, '→', r1.S1, 'Lv', r1.lv0, '→', r1.lv1); out.S1 = sv.sub; assert.ok(sv.flags.E43, 'E43');
  g.autoDialog(); assert.ok(sv.flags.E44, 'E44(ミラの本音)');
  // 配信 2:下層 → ボス
  for (; out.bossTries < 5 && !(sv.bossesDown && sv.bossesDown.utsuranai); out.bossTries++) {
    if (out.bossTries > 0) { const r = closeStream(g, onBusy); log('敗北の精算 S', r.S1); }
    startPlan3(g, 'haikou:shita', onBusy); if (out.bossTries === 0) out.V2 = g.live.V;
    visitSpots(g, 'haikou_shita', onBusy, 5);
    const boss = MAPS.haikou_shita.symbols.find(s => s.id === 'd.boss');
    fightSymbol(g, 'haikou_shita', boss, onBusy, style); g.autoDialog();
    if (sv.bossesDown && sv.bossesDown.utsuranai) { out.bossRounds.push('win'); break; }
    out.bossRounds.push('lose' + (sv.bossLoss.utsuranai || 0));
  }
  assert.ok(sv.bossesDown.utsuranai, '映らない女を倒した'); g.autoDialog(); assert.equal(g.mode, 'SETTLE');
  const r2 = g.settleRes; g.finishSettle(); g.autoDialog(); out.S = sv.sub; out.Lv = lv(g); out.r2 = r2;
  log('配信2 ΔS', r2.dS, 'S', r2.S0, '→', r2.S1, 'Lv', r2.lv0, '→', r2.lv1, 'ボス挑戦', out.bossTries + 1);
  assert.ok(sv.flags.E50, 'E50'); assert.ok(sv.chapters.cleared.includes(3), '第3章クリア'); out.g = g; out.promise = sv.flags.promise3 ? 1 : 0;
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('autoplay3.test.mjs')) {
  const style = process.argv[2] || 'normal', seed = +(process.argv[3] || 7); const lines = [];
  const o = playCh3(seed, style, { log: (...a) => lines.push(a.join(' ')) });
  console.log(lines.join('\n')); console.log(`OK autoplay3(${style}, seed ${seed}): S=${o.S} Lv${o.Lv} ボス挑戦 ${o.bossTries + 1} 回 ${o.bossRounds.join('/')}`);
}
