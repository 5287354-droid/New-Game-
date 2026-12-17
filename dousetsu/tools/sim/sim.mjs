// 第1章の自動プレイ・シミュレーション(1 プロセス = 1 つの腕前 × 種の範囲)。
// 使い方: node sim.mjs <style> <seed0> <seed1> <outfile> ; 環境変数 SIM_OVR='{"P.win":0.04,"ENEMIES.doutou.hp":500}' で params を上書き
import fs from 'node:fs';
import { makeGame, goAdjacent, goTo, fightBattle } from '../test/bot.mjs';
import { MAPS } from '../../js/maps.js';
import * as PR from '../../js/params.js';
const [style, s0, s1, out] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
for (const [k, v] of Object.entries(JSON.parse(process.env.SIM_OVR || '{}'))) { const p = k.split('.'); let o = PR; for (const q of p.slice(0, -1)) o = o[q]; o[p.at(-1)] = v; }
const GEAR = process.env.SIM_GEAR || '';   // '' なし / 'buy' = 手持ちの銭で、行商人でなるべく高い装備を買ってつける(現実的) / 'all' = 森の装備まで全員フルでつける(上限)
function gearUp(g) {
  if (!GEAR) return; const sv = g.save; sv.flags.reachedForest = true;
  const best = { yu: { w: ['tantou', 'kibou'], a: ['kawa', 'fuku'], x: ['medatsu', 'omamori'] }, pico: { w: ['hoshizue', 'kibou'], a: ['kusari', 'kawa', 'fuku'], x: ['omamori', 'medatsu'] } };
  for (const pid of ['yu', 'pico']) for (const slot of ['a', 'w', 'x']) {
    for (const id of best[pid][slot]) { if (GEAR === 'all' && !sv.gear[id]) sv.gear[id] = 1; if (g.gearFree(id) > 0 || (sv.party.find(p => p.id === pid).equip[slot] === id)) { g.equip(pid, slot, id); break; } if (GEAR === 'buy' && g.buyGear(id)) { g.equip(pid, slot, id); break; } }
  }
}
const rows = [];
for (let seed = s0; seed < s1; seed++) { try { rows.push(runOne(style, seed)); } catch (e) { rows.push({ style, seed, error: String(e.stack || e).slice(0, 300) }); } }
fs.writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n');

function runOne(style, seed) {
  const g = makeGame(seed); g.autoDialog();
  const R = { style, seed, battles: [], streams: [], bossTries: 0 };
  // 計測の差し込み(js は触らない)
  const origEnd = g.endBattle.bind(g);
  g.endBattle = function (log) {
    const b = this.battle, L0 = this.live, sv = this.save;
    const hpr = {}; for (const a of b.allies) hpr[a.id] = a.hp / a.maxHp;
    const boss = b.enemies.find(e => e.boss);
    R.battles.push({ idx: this.battleIdx, stream: sv.streams.count, boss: !!b.boss, res: b.result, rounds: b.round, hpr, bossHpLeft: boss ? boss.hp / boss.maxHp : null,
      V: L0.V, heat: L0.heat, lv: this.lv, cand: b.stats.candidates, acc: b.stats.accepted, clr: b.stats.cleared, fail: b.stats.failed, prayer: !!b.prayerUsed,
      odai: b.odaiAll.map(o => ({ id: o.id, star: o.star, st: o.status, dV: o.got ? o.got.dV : 0, coins: o.got ? o.got.coins : 0 })), clock: L0.clock, enemies: b.enemies.map(e => e.id) });
    return origEnd(log);
  };
  const origSettle = g.doSettle.bind(g);
  g.doSettle = function (closing, result, legend) {
    const L0 = this.live, sv = this.save;
    const pre = { coins: sv.coins, flame: sv.flame };
    origSettle(closing, result, legend);
    const r = this.settleRes;
    R.streams.push({ n: sv.streams.count, key: L0.key, result, legend: !!legend, V0: L0.graph[0], peak: L0.peak, avg: L0.avg(), T: L0.minutes(), reachedAt: L0.reachedAt, graph: L0.graph.map(v => Math.round(v)),
      dS: r.dS, S0: r.S0, S1: r.S1, lv0: r.lv0, lv1: r.lv1, coinsIn: L0.coinsIn, spent: L0.coinsSpent, coinsTake: r.coinsTake, drops: L0.dropCoins || 0, coinsAfter: sv.coins,
      flame: sv.flame, flaming: sv.flaming, flame0: pre.flame, spots: (sv.spots[L0.key] || []).length, odaiDone: L0.odaiDone, odaiFail: L0.odaiFail, clips: r.clips.length, score: L0.score, Vmax: L0.Vmax });
  };
  const onBusy = () => { if (g.battle) fightBattle(g, { style }); g.autoDialog(); if (g.screen && g.screen.type === 'break') return true; return !g.busy(); };
  const T = (c, m) => { if (!c) throw new Error(m); };
  T(goAdjacent(g, 'office', 5, 3, onBusy), 'office'); g.save.pos.dir = 'up'; g.interact(); g.autoDialog();
  T(goAdjacent(g, 'yuhome', 4, 2, onBusy), 'desk'); g.interact(); g.screen.rows[0].cb(); g.screen.rows[0].cb(); g.autoDialog();
  const village = MAPS.hajimari;
  for (const s of village.spots) {
    if (g.mode !== 'LIVE_FIELD') break; if (g.spotsGot().includes(s.id)) continue;
    let ok;
    if (s.mode === 'step') ok = goTo(g, 'hajimari', s.x, s.y, onBusy, () => true);
    else if (s.mode === 'symbol') { ok = goAdjacent(g, 'hajimari', s.x, s.y, onBusy, () => true); if (ok) { g.interact(); onBusy(); } }
    else { ok = goAdjacent(g, 'hajimari', s.x, s.y, onBusy, () => true); if (ok) { g.interact(); g.autoDialog(); } }
    g.autoDialog();
  }
  const tansu = Object.values(MAPS.h4.things).find(t => t.type === 'tansu');
  if (goAdjacent(g, 'h4', tansu.x, tansu.y, onBusy)) { g.interact(); g.autoDialog(x => 1); }
  T(goTo(g, 'uramori', 3, 24, onBusy, () => true), 'mori'); g.autoDialog();
  goTo(g, 'uramori', 12, 24, onBusy, () => true); g.autoDialog();
  const safe1 = MAPS.uramori.safehouses[0]; let reached = false;
  for (let k = 0; k < 3 && !reached; k++) reached = goAdjacent(g, 'uramori', safe1.x, safe1.y, onBusy, () => true);
  if (g.mode === 'LIVE_FIELD' && reached) { g.interact(); g.autoDialog(); }
  if (g.mode === 'BREAK') { g.screen.rows[0].cb(); g.screen.rows[1].cb(); g.screen.rows[3].cb(); g.autoDialog(i => 0); }
  T(g.mode === 'SETTLE' || g.mode === 'ACCIDENT', 'no settle1 ' + g.mode);
  g.finishSettle(); g.autoDialog();
  R.coins1 = g.save.coins; gearUp(g);
  // ボス:負けたら出直す(最大 5 回)
  const boss = MAPS.uramori.symbols.find(s => s.id === 'f.boss');
  while (!g.save.bossDown && R.bossTries < 5) {
    R.bossTries++;
    T(goAdjacent(g, 'yuhome', 4, 2, onBusy), 'desk2'); g.interact(); g.screen.rows[0].cb();
    const rows = g.screen.rows; rows[Math.min(1, rows.length - 2)].cb(); g.autoDialog();
    let tries = 0;
    while (!g.save.bossDown && tries++ < 6 && g.mode !== 'SETTLE') {
      if (!goAdjacent(g, 'uramori', boss.x, boss.y, onBusy, () => true)) break;
      g.save.pos.dir = 'up'; if (g.mode === 'LIVE_FIELD') g.walk('up'); g.autoDialog();
      if (g.battle) { fightBattle(g, { style, maxRounds: 80 }); g.autoDialog(); }
      if (g.mode === 'ACCIDENT') break;
    }
    g.autoDialog(); if (g.dlg) g.autoDialog();
    if (g.mode === 'SETTLE') { g.finishSettle(); g.autoDialog(); }
    if (g.mode === 'ACCIDENT') { g.autoDialog(); if (g.mode === 'SETTLE') { g.finishSettle(); g.autoDialog(); } }
  }
  R.bossDown = !!g.save.bossDown; R.S = g.save.sub; R.lv = PR.levelFor(g.save.sub); R.coins = g.save.coins; R.flame = g.save.flame; R.ending = g.mode === 'END';
  return R;
}
