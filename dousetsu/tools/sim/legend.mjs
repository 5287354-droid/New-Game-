// 伝説の負け配信の悪用余地: 2 回目(ボス配信)でわざと「熱量70以上・ボス HP 半分以下」で全滅し、そのあと勝つ。
// 使い方: node legend.mjs <回数> <outfile>    (通常ルートと最終 S・時間を比べる)
import fs from 'node:fs';
import { makeGame, goAdjacent, goTo, fightBattle } from '../test/bot.mjs';
import { MAPS } from '../../js/maps.js';
import * as PR from '../../js/params.js';
for (const [k, v] of Object.entries(JSON.parse(process.env.SIM_OVR || '{}'))) { const p = k.split('.'); let o = PR; for (const q of p.slice(0, -1)) o = o[q]; o[p.at(-1)] = v; }
const N = +process.argv[2], out = process.argv[3]; const rows = [];
for (let seed = 1; seed <= N; seed++) { for (const mode of ['win', 'legend']) { try { rows.push(run(seed, mode)); } catch (e) { rows.push({ seed, mode, error: String(e).slice(0, 200) }); } } }
fs.writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
function run(seed, mode) {
  const g = makeGame(seed); g.autoDialog(); const R = { seed, mode, streams: [] };
  const os = g.doSettle.bind(g);
  g.doSettle = function (c, res, legend) { const L0 = this.live; os(c, res, legend); R.streams.push({ key: L0.key, res, legend: !!legend, dS: this.settleRes.dS, S1: this.settleRes.S1, V0: L0.graph[0], T: L0.minutes(), peak: L0.peak, heat: L0.heat }); };
  const onBusy = () => { if (g.battle) fightBattle(g, { style: 'good' }); g.autoDialog(); if (g.screen && g.screen.type === 'break') return true; return !g.busy(); };
  goAdjacent(g, 'office', 5, 3, onBusy); g.save.pos.dir = 'up'; g.interact(); g.autoDialog();
  goAdjacent(g, 'yuhome', 4, 2, onBusy); g.interact(); g.screen.rows[0].cb(); g.screen.rows[0].cb(); g.autoDialog();
  for (const s of MAPS.hajimari.spots) { if (g.mode !== 'LIVE_FIELD') break; let ok; if (s.mode === 'step') ok = goTo(g, 'hajimari', s.x, s.y, onBusy, () => true); else { ok = goAdjacent(g, 'hajimari', s.x, s.y, onBusy, () => true); if (ok) { g.interact(); if (s.mode === 'symbol') onBusy(); g.autoDialog(); } } g.autoDialog(); }
  goTo(g, 'uramori', 3, 24, onBusy, () => true); g.autoDialog(); goTo(g, 'uramori', 12, 24, onBusy, () => true); g.autoDialog();
  const sh = MAPS.uramori.safehouses[0]; for (let k = 0; k < 3; k++) if (goAdjacent(g, 'uramori', sh.x, sh.y, onBusy, () => true)) break;
  g.interact(); g.autoDialog(); g.screen.rows[0].cb(); g.screen.rows[1].cb(); g.screen.rows[3].cb(); g.autoDialog(i => 0); g.finishSettle(); g.autoDialog();
  const boss = MAPS.uramori.symbols.find(s => s.id === 'f.boss'); let attempts = 0;
  while (!g.save.bossDown && attempts++ < 4) {
    goAdjacent(g, 'yuhome', 4, 2, onBusy); g.interact(); g.screen.rows[0].cb(); const rows = g.screen.rows; rows[Math.min(1, rows.length - 2)].cb(); g.autoDialog();
    let tries = 0;
    while (!g.save.bossDown && tries++ < 6 && g.mode !== 'SETTLE') {
      if (!goAdjacent(g, 'uramori', boss.x, boss.y, onBusy, () => true)) break;
      g.save.pos.dir = 'up'; if (g.mode === 'LIVE_FIELD') g.walk('up'); g.autoDialog();
      if (g.battle) {
        if (mode === 'legend' && !g.save.legendLoss.doutou) {
          const b = g.battle; let rounds = 0;
          while (g.battle === b && b.phase === 'input' && rounds++ < 80) {
            const e = b.enemies.find(x => x.boss);
            if (e.hp <= e.maxHp * 0.45 && g.live.heat >= 70) { e.atk = 9999; e.mag = 9999; }
            else if (e.hp <= e.maxHp * 0.45) { for (let k = 0; k < 3; k++) g.live.addHeat(30); }
            for (let i = 0; i < 4; i++) { g.__tick(0.7); g.tickFeed(0.7); }
            g.autoDialog(); for (const a of b.alive('ally')) g.battleSubmit(a.id, { cmd: e.atk > 999 ? 'guard' : 'attack', target: b.firstAlive() }); g.battleRun(); g.autoDialog();
          }
        } else fightBattle(g, { style: 'good', maxRounds: 80 });
        g.autoDialog();
      }
      if (g.mode === 'ACCIDENT') break;
    }
    g.autoDialog(); if (g.mode === 'SETTLE') { g.finishSettle(); g.autoDialog(); }
  }
  R.S = g.save.sub; R.lv = PR.levelFor(g.save.sub); R.bossDown = !!g.save.bossDown; R.attempts = attempts; return R;
}
