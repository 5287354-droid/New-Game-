// 第5章の自動プレイ・シミュレーション(CH5 §10.2):中ボス・覚醒戦・管理人の勝率とラウンド。node tools/sim/sim5.mjs <style> <seed0> <seed1> [boss|mid|luna|all]
//   style: normal(ふつう)/ good(うまい)/ turtle(亀)/ bare(眠気の対策なし・日誌 0・てぇてぇなし・ルナなし・道具 0)
//   SIM_SUB='3350' のように、戦闘のときの S(配信の累計)を上書きできる。SIM_OVR で params を上書き。
import * as PR from '../../js/params.js';
import { makeGame, fightBattle } from '../test/bot.mjs';
import { setup5, openStream, pass } from '../test/ch5bot.mjs';
import { MAPS } from '../../js/maps.js';
import { levelFor } from '../../js/params.js';
import { ENEMIES } from '../../js/registry.js';
for (const [k, v] of Object.entries(JSON.parse(process.env.SIM_EN || '{}'))) Object.assign(ENEMIES[k], v);   // 敵の数値の上書き(例 SIM_EN='{"mezamashi":{"hp":2400}}')
for (const [k, v] of Object.entries(JSON.parse(process.env.SIM_OVR || '{}'))) { const p = k.split('.'); let o = PR; for (const q of p.slice(0, -1)) o = o[q]; o[p.at(-1)] = v; }
const [style, s0, s1, what] = [process.argv[2] || 'normal', +(process.argv[3] || 1), +(process.argv[4] || 21), process.argv[5] || 'all'];
const SUB = { mid: +(process.env.SIM_MID || 3050), luna: +(process.env.SIM_LUNA || 3700), boss: +(process.env.SIM_BOSS || 4300) };
const fstyle = style === 'bare' ? 'noTete' : style === 'turtle' ? 'turtle' : style;
function fight(g, st) { const b = g.battle; if (!b) return null; fightBattle(g, { style: st, maxRounds: 90 }); return b; }
function runMid(seed) {
  const g = setup5(seed, { sub: SUB.mid, luna: false }); const sv = g.save; openStream(g, 'tou:yoi', 25);
  sv.flags.E75 = true; if (style === 'bare') sv.items = {};
  g.live.sleep = 30 + (seed % 5) * 8; sv.pos = { map: 'tou_25', x: 30, y: 42, dir: 'up' }; g.walk('up'); pass(g); const b = fight(g, fstyle);
  return { win: b && b.result === 'win', rounds: b ? b.round : 0, lv: levelFor(g.save.sub) };
}
function runLuna(seed) {
  const lunaIn = seed % 2 === 0; const g = setup5(seed, { sub: SUB.luna, luna: lunaIn, on: ['gard', 'luna'] }); const sv = g.save; openStream(g, 'tou:shinya', 50); sv.flags.E80 = true;
  g.live.sleep = 20 + (seed % 5) * 8; sv.pos = { map: 'tou_50', x: 31, y: 8, dir: 'up' }; g.interact(); pass(g);
  const b = g.battle; if (!b) return { win: false, rounds: 0, err: 'no battle' };
  const e = b.enemies.find(x => x.id === 'kageluna'); fightBattle(g, { style: style === 'turtle' ? 'persuade' : (seed % 3 === 0 ? 'persuade' : fstyle), maxRounds: 60 });
  return { win: b.result === 'win', rounds: b.round, persuaded: !!(e && e.persuaded), lv: levelFor(g.save.sub) };
}
function runBoss(seed) {
  const withLuna = process.env.SIM_WITHLUNA === '1'; const g = setup5(seed, { sub: SUB.boss, luna: withLuna, on: withLuna ? ['pico', 'luna'] : ['gard', 'pico'] }); /* ルナを出す組はガルドのかわり(ほかの 2 人 = ガルド+ピコ で基準を測る) */ const sv = g.save; sv.ch5.relay = 90; sv.ch5.best = 100; sv.bossesDown = { mezamashi: true, kageluna: true };
  const pages = style === 'bare' ? 0 : style === 'good' ? 9 : 5; for (let i = 1; i <= pages; i++) sv.ch5.pages['p' + i] = 1;
  if (style === 'bare') { sv.items = {}; } else sv.items = { ...sv.items, coffee: 3, nemuke: 3 }; if (style === 'turtle') sv.bossLoss = { kanrinin: +(process.env.SIM_LOSS || 0) };
  if (style === 'bare') sv.flags['luna.awake'] = false; else sv.flags['luna.awake'] = true;
  openStream(g, 'tou:okujo', 100); g.live.sleep = [30, 50, 70][seed % 3]; g._tower.clk.bonus = [380, 420, 440, 460][seed % 4];
  sv.pos = { map: 'tou_100', x: 20, y: 7, dir: 'up' }; g.interact(); if (g.dlg && g.dlg.choices) g.dlg.choices[0].cb(); pass(g);
  const b = g.battle; if (!b) return { win: false, rounds: 0, err: 'no battle' };
  fightBattle(g, { style: fstyle, maxRounds: 120 });
  return { win: b.result === 'win', rounds: b.round, lv: levelFor(g.save.sub) };
}
const run = { mid: runMid, luna: runLuna, boss: runBoss };
for (const k of what === 'all' ? ['mid', 'luna', 'boss'] : [what]) {
  const R = []; for (let seed = s0; seed < s1; seed++) { try { R.push(run[k](seed)); } catch (e) { R.push({ err: String(e.stack).split('\n').slice(0, 3).join(' | '), win: false, rounds: 0 }); } }
  const ok = R.filter(r => !r.err), n = ok.length || 1, wins = ok.filter(r => r.win).length, avg = (a, f) => (a.reduce((s, r) => s + f(r), 0) / (a.length || 1)).toFixed(1);
  const med = a => { const s = a.map(r => r.rounds).sort((x, y) => x - y); return s[Math.floor(s.length / 2)] || 0; };
  console.log(`ch5 ${k} ${style} seeds ${s0}-${s1 - 1}: 勝率 ${(100 * wins / n).toFixed(0)}%  ラウンド平均 ${avg(ok, r => r.rounds)} 中央 ${med(ok.filter(r => r.win))}  Lv ${ok[0] ? ok[0].lv : '-'}${k === 'luna' ? '  説得勝ち ' + (100 * ok.filter(r => r.persuaded).length / n).toFixed(0) + '%' : ''}  err ${R.length - ok.length}`);
  R.filter(r => r.err).slice(0, 2).forEach(r => console.log('  err', r.err));
}
