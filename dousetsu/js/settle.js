// 配信後の精算(§5)。式だけ。状態の更新は core.js が呼ぶ。
import { P } from './params.js';
import { candidates, autoPlan, evalPlan, ensureTrend, tickTrend, slotsFor } from './edit.js';
import { devHas } from './desk.js';

export function archiveViews({ Vavg, Vpeak, Tmin, score }) {
  return Math.round(Vavg * P.settle.avgK * Math.pow(Math.max(Tmin, 0.1) / 10, P.settle.tPow) + Vpeak * P.settle.peakK + score * P.settle.scoreK);
}
export function regRate({ R = 0, flaming = false, H = 1 }) {
  return P.settle.c0 * (1 + R / 200) * (flaming ? P.settle.flameC : 1) * H;
}
export function clipSpread(score, { mira = false, R = 0, comboMax = 0 }) {
  return score * (1 + 0.3 * (mira ? 1 : 0)) * (1 + R / 200) * (1 + 0.1 * comboMax);
}
// 上位3つ + 炎上の悪い切り抜き必ず1枚
export function pickClips(clips) {
  const bad = clips.filter(c => c.bad);
  const good = clips.filter(c => !c.bad).sort((a, b) => b.score - a.score);
  const out = good.slice(0, P.clipTop);
  if (bad.length) { const b = bad.sort((a, b2) => b2.score - a.score)[0]; if (out.length >= P.clipTop) out[out.length - 1] = b; else out.push(b); }
  return out;
}
// 編集の結果から、この配信の切り抜きカードを作る(良い 3 枚 + 悪い 1 枚。悪いのは外せない)
export function buildClips(save, edit, plan, E) {
  const chosen = plan.slots.map(i => edit.good[i]).filter(Boolean), picked = [...chosen, ...edit.bad];
  return picked.map((cl, i) => {
    const D = clipSpread(cl.score, { mira: edit.mira, R: edit.R, comboMax: edit.comboMax }) * (cl.bad ? 1 : E) * (edit.green ? P.desk.green.D : 1);   // グリーンバック:切り抜きの拡散 ×1.10
    return { id: 's' + save.streams.count + 'c' + i, stream: save.streams.count + 1, kind: cl.kind, score: cl.score, D, left: 2, bad: !!cl.bad, seed: (save.seed + i * 977) >>> 0, frame: cl.frame || {}, title: cl.bad ? null : plan.title, E: cl.bad ? 1 : +E.toFixed(3) };
  });
}
// 精算のあとに編集を決める:今回の切り抜きだけ作りなおす(拡散は次の配信から効くので、登録者の数字は動かさない)
export function applyEdit(save, res, plan) {
  const ed = res.edit, ev = evalPlan(ed.good, plan, ed.trend, ed.rec);
  const mine = c => c.stream === save.streams.count && /^s\d+c\d+$/.test(c.id);
  save.clips = save.clips.filter(c => !mine(c));
  const base = save.streams.count - 1;      // buildClips は count+1 を stream に使う(精算前の値)
  const fake = { ...save, streams: { ...save.streams, count: base } };
  const clips = buildClips(fake, ed, plan, ev.E);
  save.clips.push(...clips); res.clips = clips; ed.plan = plan; ed.E = ev.E; ed.parts = ev.parts; res.E = ev.E;
  save.nextV0Clip = clips.reduce((a, c) => a + c.D, 0);
  save.flags.editN = (save.flags.editN || 0) + 1;
  return res;
}
export function takeHome(coinsIn, spent, drops) { return Math.floor(Math.max(0, coinsIn - spent) * P.upkeep) + drops; }

// 精算本体。save を更新して結果を返す
export function settleStream(save, live, opts = {}) {
  const { closing = 'thanks', result = 'close', legend = null, dsMul = 1 } = opts;
  const accident = result === 'accident';
  const V = accident ? Math.max(live.vfloor, live.V * P.accidentMul) : live.V;
  const H = (save.kikaku[live.hkey || live.key] || { H: 1 }).H;
  const flaming = save.flaming;
  let score = live.score + (closing === 'cut' ? 10 : 0);
  const A = archiveViews({ Vavg: accident ? live.avg() * 0.5 : live.avg(), Vpeak: live.peak, Tmin: live.minutes(), score });
  const c = regRate({ R: save.rep, flaming, H });
  let dS = Math.round(A * c * dsMul);
  const mira = !!(save.party || []).find(p => p.id === 'mira' && p.on);
  // 拡散(前回までの切り抜き由来)
  let fromClips = 0;
  for (const cl of save.clips) { if (cl.left > 0) { fromClips += cl.D * (cl.left === 2 ? P.settle.dMilk[0] : P.settle.dMilk[1]); cl.left--; } }
  save.clips = save.clips.filter(c2 => c2.left > 0);
  dS += Math.round(fromClips);
  let legendGain = 0;
  if (legend) { legendGain = Math.round(Math.min(dS * 1.5, legend.legendBase * 0.3)); dS = Math.min(dS, legendGain); }   // 仕様:負けて入る登録者は、勝ったときの上限まで(max だとわざと負けたほうが得になっていた)
  // 切り抜き編集(§2.3):いったん「おまかせ」(上位 3 つ・タイトルは正直)で作る。精算の画面で編集すると applyEdit が作りなおす
  const minarai = !!(save.regulars && save.regulars.minarai && save.regulars.minarai.on && (save.mods || []).includes('minarai'));
  const cand = candidates(live, minarai ? 1 : 0), trend = ensureTrend(save), nslots = slotsFor(live), plan = autoPlan(cand.good, nslots), rec = devHas(live, 'recsrv'), ev = evalPlan(cand.good, plan, trend, rec);
  const edit = { good: cand.good, bad: cand.bad, plan, E: ev.E, parts: ev.parts, trend: { tags: [...trend.tags] }, mira, R: save.rep, comboMax: live.comboMax, extra: minarai ? 1 : 0, nslots, rec, green: devHas(live, 'green') };
  const newClips = buildClips(save, edit, plan, ev.E);
  const S0 = save.sub; save.sub += dS;
  const coinsTake = takeHome(live.coinsIn, live.coinsSpent, live.dropCoins || 0);
  save.coins += coinsTake;
  save.clips.push(...newClips);
  let dB = P.settleB;
  const badAdd = Math.min(15, newClips.filter(c2 => c2.bad).reduce((a, c2) => a + c2.D * 0.1, 0)) * (mira ? P.edit.miraBad : 1) * (opts.flameMul == null ? 1 : opts.flameMul);
  dB += badAdd;
  save.flame = Math.max(0, Math.min(100, save.flame + dB));
  if (save.flame >= P.flame.on) save.flaming = true; else if (save.flame < P.flame.off) save.flaming = false;
  const clipD = newClips.reduce((a, c2) => a + c2.D, 0);
  save.nextV0Clip = clipD; save.thanks = closing === 'thanks'; save.nextAccident = accident;
  if (closing === 'preview') save.previewBonus = true;
  save.streams.count++; tickTrend(save);
  const hist = { kikaku: live.key, peak: Math.floor(live.peak), avg: Math.floor(live.avg()), T: +live.minutes().toFixed(1), dS, graph: shrink(live.graph, 60) };
  save.streams.history.push(hist); if (save.streams.history.length > 30) save.streams.history.shift();
  return { dS, A, c, S0, S1: save.sub, coinsTake, coinsIn: live.coinsIn, spent: live.coinsSpent, upkeep: live.coinsIn - live.coinsSpent - Math.floor(Math.max(0, live.coinsIn - live.coinsSpent) * P.upkeep), clips: newClips, dB, accident, graph: live.graph, peak: live.peak, avg: live.avg(), Vend: V, legendGain, H, edit, E: ev.E };
}
export function shrink(g, n) { if (g.length <= n) return g.map(v => +v.toFixed(1)); const o = []; for (let i = 0; i < n; i++) o.push(+g[Math.floor(i * (g.length - 1) / (n - 1))].toFixed(1)); return o; }
