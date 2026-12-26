// 自動の手で各 N 夜あそんで、数字を表にする: node tools/sim.mjs [夜の数]
import { createGame } from '../js/core/game.js';
import { makeBot, playNight } from '../js/core/bot.js';

const N = +(process.argv[2] || 200);
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const f = (v) => v.toFixed(1);
const rows = [];
for (const level of ['novice', 'normal', 'expert']) {
  const R = [], reasons = {};
  for (let i = 0; i < N; i++) {
    const g = createGame({ seed: 1000 + i, seat: i % 4 });
    let both = 0, lastPeak = 0, calm = 0, byRival = 0, peaks = 0;
    const peak = (t) => { if (t - lastPeak >= 60) calm += t - lastPeak; lastPeak = t; };
    const { result, events } = playNight(g, makeBot(level, i + 1), undefined, (gm, ev) => {
      const st = gm.state;
      if (st.moonT > 0 && st.mikoshi) both = 1;
      // 山 = さわぎ・神輿・満月・主・3 匹以上の大漁(場替わりは数えない)
      let now = !!(st.sawagi || st.mikoshi || st.moonT > 0 || (st.nushi && !st.nushi.done));
      for (const e of ev) {
        if (e.type === 'catch' && e.creatures.length >= 3) { now = true; peaks++; }
        if (['sawagi_start', 'mikoshi_start', 'moon_full', 'nushi_appear', 'scene_change'].includes(e.type)) peaks++;
        if (e.type === 'lantern' && e.by !== 'you') byRival++;
      }
      if (now) peak(st.t);
    });
    peak(result.duration);
    result.calm = calm / result.duration; result.byRival = byRival; result.density = peaks / (result.duration / 60);
    result.both = both;
    for (const e of events) if (e.type === 'tear') reasons[e.reason] = (reasons[e.reason] || 0) + 1;
    R.push(result);
  }
  const m = (k) => R.map((r) => +r[k]);
  const sum = (k) => R.reduce((s, r) => s + +r[k], 0);
  rows.push({
    手: level,
    '残り平均': f(avg(m('coins'))), '残り10/50/90%': [0.1, 0.5, 0.9].map((p) => q(m('coins'), p)).join('/'), '最大': q(m('coins'), 1),
    '稼ぎ(総)': f(avg(m('earned'))),
    'すくい回': f(avg(m('scoops'))),
    '成功率%': f(100 * (sum('hits') - sum('moonHits')) / (sum('scoops') - sum('moonScoops'))),
    '破れ%': f(100 * sum('tears') / (sum('scoops') - sum('moonScoops'))),
    'すくった数': f(avg(m('caughtCount'))),
    さわぎ: f(avg(m('sawagi'))), 神輿: f(avg(m('mikoshi'))), 満月: f(avg(m('moons'))), '主%': f(100 * avg(m('nushiUp'))), '重ね%': f(100 * avg(m('both'))), '400枚超%': f(100 * avg(R.map((r) => +(r.coins >= 400)))),
    '待ち秒': (sum('waterTime') / sum('waits')).toFixed(2), '客が取った': f(avg(m('rivalTakes'))), '客/自分': (sum('rivalTakes') / sum('caughtCount')).toFixed(2), '客の提灯': f(avg(m('byRival'))), '山/分': f(avg(m('density'))), '無風%': f(100 * avg(m('calm'))),
    '早じまい%': f(100 * avg(m('early'))), '分': f(avg(m('duration')) / 60),
  });
  if (process.env.VERBOSE) console.log(level, reasons);
}
for (const k of Object.keys(rows[0])) console.log(k.padEnd(14, '　'), rows.map((r) => String(r[k]).padStart(12)).join(''));
