// 集計: node analyze.mjs <dir> [label] → 標準出力に JSON 要約、<dir>/summary.json、PNG は plot.py が作る
import fs from 'node:fs';
const dir = process.argv[2];
const rows = []; for (const f of fs.readdirSync(dir)) if (f.endsWith('.jsonl')) for (const l of fs.readFileSync(dir + '/' + f, 'utf8').split('\n')) if (l) rows.push(JSON.parse(l));
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const r2 = x => x == null ? null : +x.toFixed(2);
const out = {};
for (const style of ['good', 'normal', 'turtle', 'lazy', 'noodai']) {
  const R = rows.filter(r => r.style === style && !r.error); const err = rows.filter(r => r.style === style && r.error).length;
  const S = {}; S.n = R.length; S.errors = err;
  const st = (i) => R.map(r => r.streams.filter(s => s.result !== 'accident' || true)[i]).filter(Boolean);
  const s1 = R.map(r => r.streams[0]).filter(Boolean);
  const s2 = R.map(r => r.streams[1]).filter(Boolean);
  S.s1 = { peak: [q(s1.map(s => s.peak), .1), q(s1.map(s => s.peak), .5), q(s1.map(s => s.peak), .9)].map(r2), reach100: r2(s1.filter(s => s.peak >= 100).length / s1.length), final: r2(q(s1.map(s => s.graph.at(-1)), .5)), V0: r2(mean(s1.map(s => s.V0))), T: r2(mean(s1.map(s => s.T))), dS: [q(s1.map(s => s.dS), .1), q(s1.map(s => s.dS), .5), q(s1.map(s => s.dS), .9)], reachedAtMed: r2(q(s1.filter(s => s.reachedAt != null).map(s => s.reachedAt / 60), .5)), spots: r2(mean(s1.map(s => s.spots))), lvAfter: r2(mean(s1.map(s => s.lv1))) };
  S.s2 = { V0: r2(mean(s2.map(s => s.V0))), peak: [q(s2.map(s => s.peak), .1), q(s2.map(s => s.peak), .5), q(s2.map(s => s.peak), .9)].map(r2), final: r2(q(s2.map(s => s.graph.at(-1)), .5)), reach100: r2(s2.filter(s => s.peak >= 100).length / s2.length), dS: [q(s2.map(s => s.dS), .1), q(s2.map(s => s.dS), .5), q(s2.map(s => s.dS), .9)], T: r2(mean(s2.map(s => s.T))), result: r2(s2.filter(s => s.result === 'win').length / s2.length) };
  S.reach100by2 = r2(R.filter(r => r.streams.slice(0, 2).some(s => s.peak >= 100)).length / R.length);
  S.finalS = [q(R.map(r => r.S), .1), q(R.map(r => r.S), .5), q(R.map(r => r.S), .9)]; S.finalLv = r2(mean(R.map(r => r.lv))); S.lvDist = {}; for (const r of R) S.lvDist[r.lv] = (S.lvDist[r.lv] || 0) + 1;
  S.endedClear = r2(R.filter(r => r.bossDown).length / R.length); S.streamsPerRun = r2(mean(R.map(r => r.streams.length)));
  const B = R.flatMap(r => r.battles); const tr = B.filter(b => !b.boss), bo = B.filter(b => b.boss);
  S.battlesPerRun = r2(B.length / R.length); S.trash = { n: tr.length, rounds: [q(tr.map(b => b.rounds), .1), q(tr.map(b => b.rounds), .5), q(tr.map(b => b.rounds), .9)], meanRounds: r2(mean(tr.map(b => b.rounds))), win: r2(tr.filter(b => b.res === 'win').length / tr.length), lose: r2(tr.filter(b => b.res === 'lose').length / tr.length), flee: r2(tr.filter(b => b.res === 'flee').length / tr.length) };
  S.boss = { n: bo.length, win: r2(bo.filter(b => b.res === 'win').length / bo.length), winFirstTry: r2(R.filter(r => r.battles.filter(b => b.boss)[0]?.res === 'win').length / R.length), rounds: [q(bo.map(b => b.rounds), .1), q(bo.map(b => b.rounds), .5), q(bo.map(b => b.rounds), .9)], lv: r2(mean(bo.map(b => b.lv))), bossHpLeftOnLose: r2(mean(bo.filter(b => b.res === 'lose').map(b => b.bossHpLeft))), allyHpLeftOnWin: r2(mean(bo.filter(b => b.res === 'win').map(b => Math.min(...Object.values(b.hpr))))), prayer: r2(bo.filter(b => b.prayer).length / bo.length), tries: r2(mean(R.map(r => r.bossTries))), legend: r2(R.filter(r => r.streams.some(s => s.legend)).length / R.length), heatEnd: r2(mean(bo.map(b => b.heat))) };
  // お題
  S.odai = { battlesWithAccept: r2(B.filter(b => b.acc > 0).length / B.length), battlesWithCand: r2(B.filter(b => b.cand > 0).length / B.length), trashAccept: r2(tr.filter(b => b.acc > 0).length / tr.length), bossAccept: r2(bo.filter(b => b.acc > 0).length / Math.max(1, bo.length)), acc: B.reduce((a, b) => a + b.acc, 0), clr: B.reduce((a, b) => a + b.clr, 0), fail: B.reduce((a, b) => a + b.fail, 0) };
  S.odai.clearRate = r2(S.odai.clr / Math.max(1, S.odai.acc));
  const byStar = {}; for (const b of B) for (const o of b.odai) { const k = o.star; const e = byStar[k] || (byStar[k] = { acc: 0, clr: 0, dV: 0, coins: 0, pen: 0 }); e.acc++; if (o.st === 'failed') e.pen += 0.05 * o.star * Math.max(b.V, 5); if (o.st === 'cleared') { e.clr++; e.dV += o.dV; e.coins += o.coins; } }
  S.byStar = {}; for (const [k, e] of Object.entries(byStar)) S.byStar[k] = { acc: e.acc, clearRate: r2(e.clr / e.acc), dVperClear: r2(e.dV / Math.max(1, e.clr)), dVperAccept: r2(e.dV / e.acc), coinsPerAccept: r2(e.coins / e.acc), netDVperAccept: r2((e.dV - e.pen) / e.acc) };
  const byId = {}; for (const b of B) for (const o of b.odai) { const e = byId[o.id] || (byId[o.id] = { star: o.star, acc: 0, clr: 0, dV: 0, coins: 0, pen: 0 }); e.acc++; if (o.st === 'failed') e.pen += 0.05 * o.star * Math.max(b.V, 5); if (o.st === 'cleared') { e.clr++; e.dV += o.dV; e.coins += o.coins; } }
  S.byId = {}; for (const [k, e] of Object.entries(byId)) S.byId[k] = { star: e.star, acc: e.acc, clearRate: r2(e.clr / e.acc), dVperAccept: r2(e.dV / e.acc), netDVperAccept: r2((e.dV - e.pen) / e.acc), coinsPerAccept: r2(e.coins / e.acc) };
  // 祈り銭・炎上
  const SS = R.flatMap(r => r.streams);
  S.coins = { in: r2(mean(SS.map(s => s.coinsIn))), spent: r2(mean(SS.map(s => s.spent))), take: r2(mean(SS.map(s => s.coinsTake))), drops: r2(mean(SS.map(s => s.drops))), finalCoins: [q(R.map(r => r.coins), .1), q(R.map(r => r.coins), .5), q(R.map(r => r.coins), .9)], spentRate: r2(SS.filter(s => s.spent > 0).length / SS.length) };
  S.flame = { endFlame: [q(R.map(r => r.flame), .1), q(R.map(r => r.flame), .5), q(R.map(r => r.flame), .9)].map(r2), flamingAtAnyStream: r2(R.filter(r => r.streams.some(s => s.flaming)).length / R.length), flame0: r2(mean(SS.map(s => s.flame))) };
  const flat = g => { let best = 0, run = 0; for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i]; if (Math.abs(b - a) <= Math.max(1, 0.02 * a)) run++; else run = 0; best = Math.max(best, run); } return best * 10; };
  S.flat3 = { s1: r2(s1.filter(s => flat(s.graph) >= 180).length / s1.length), s2: r2(s2.filter(s => flat(s.graph) >= 180).length / s2.length), s1MaxMed: q(s1.map(s => flat(s.graph)), .5), s2MaxMed: q(s2.map(s => flat(s.graph)), .5) };
  out[style] = S;
}
// 平均同接グラフ(第1配信・ボス配信)を保存(plot 用)
out._graphs = {}; for (const style of Object.keys(out)) { if (style[0] === '_') continue; const R = rows.filter(r => r.style === style && !r.error); out._graphs[style] = [0, 1].map(i => { const G = R.map(r => r.streams[i]?.graph).filter(Boolean); const n = Math.max(...G.map(g => g.length)); const mid = [], lo = [], hi = []; for (let k = 0; k < n; k++) { const v = G.map(g => g[Math.min(k, g.length - 1)]); mid.push(q(v, .5)); lo.push(q(v, .1)); hi.push(q(v, .9)); } return { mid, lo, hi }; }); }
fs.writeFileSync(dir + '/summary.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, (k, v) => k === '_graphs' ? undefined : v));
