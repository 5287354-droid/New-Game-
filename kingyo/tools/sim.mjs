// 自動の手で各 N 夜あそんで、数字を表にする
//   node tools/sim.mjs [夜の数] [紙: auto|nami|usu|atsu] [縁日: natsu|yoimiya|kawadoko|yako]
import { createGame } from '../js/core/game.js';
import { makeBot, playNight } from '../js/core/bot.js';
import { defaultSave } from '../js/core/save.js';

const N = +(process.argv[2] || 200), PAPER = process.argv[3] || 'auto', SET = process.argv[4] || 'natsu';
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const f = (v) => v.toFixed(1);
const rows = [];
for (const level of ['novice', 'normal', 'expert']) {
  const R = [], reasons = {};
  let spentN = 0, paidN = 0;
  for (let i = 0; i < N; i++) {
    const save = defaultSave(); save.nights = 1;                  // 2 夜目から(紙は最初から出る)
    const g = createGame({ seed: 1000 + i, seat: i % 4, venueSet: SET, save });
    let both = 0, lastPeak = 0, calm = 0, byRival = 0, peaks = 0, low = 0, lowLate = 0, lateTime = 0, total = 0;
    const papers = { nami: 0, atsu: 0, usu: 0 };
    const peak = (t) => { if (t - lastPeak >= 60) calm += t - lastPeak; lastPeak = t; };
    const { result, events } = playNight(g, makeBot(level, i + 1, PAPER), undefined, (gm, ev) => {
      const st = gm.state;
      if (st.moonT > 0 && st.mikoshi) both = 1;
      // 銭が 10 枚以下の時間(3 つ目の場から後ろで起きたか)
      total++; if (st.coins <= 10) low++;
      if (st.venue.index >= 2) { lateTime++; if (st.coins <= 10) lowLate++; }
      // 山 = さわぎ・神輿・満月・主・3 匹以上の大漁(場替わりは数えない)
      let now = !!(st.sawagi || st.mikoshi || st.moonT > 0 || (st.nushi && !st.nushi.done));
      for (const e of ev) {
        if (e.type === 'catch' && e.creatures.length >= 3) { now = true; peaks++; }
        if (['sawagi_start', 'mikoshi_start', 'moon_full', 'nushi_appear', 'scene_change'].includes(e.type)) peaks++;
        if (e.type === 'lantern' && e.by !== 'you') byRival++;
        if (e.type === 'scoop' && !e.moon) papers[e.paper]++;
        if (e.type === 'paper_spent') spentN++;
        if (e.type === 'pay') paidN += 1;
      }
      if (now) peak(st.t);
    });
    peak(result.duration);
    Object.assign(result, {
      both, calm: calm / result.duration, byRival, density: peaks / (result.duration / 60),
      low: low / total, lowLate: lowLate > 60 ? 1 : 0, ...papers,
    });
    for (const e of events) if (e.type === 'tear') reasons[e.reason] = (reasons[e.reason] || 0) + 1;
    R.push(result);
  }
  const m = (k) => R.map((r) => +r[k]);
  const sum = (k) => R.reduce((s, r) => s + +r[k], 0);
  const paid = sum('nami') + sum('atsu') + sum('usu');
  rows.push({
    手: level,
    '残り平均': f(avg(m('coins'))), '残り10/50/90%': [0.1, 0.5, 0.9].map((p) => q(m('coins'), p)).join('/'), '最大': q(m('coins'), 1),
    '稼ぎ(総)': f(avg(m('earned'))), 'すくい回': f(avg(m('scoops'))),
    '成功率%': f(100 * (sum('hits') - sum('moonHits')) / (sum('scoops') - sum('moonScoops'))),
    '破れ/夜': f(avg(m('tears'))), '役目を終えた紙/夜': f(spentN / N), '買った紙/夜': f(paidN / N),
    'すくった数': f(avg(m('caughtCount'))),
    '紙 並/厚/薄%': ['nami', 'atsu', 'usu'].map((k) => (100 * sum(k) / paid).toFixed(0)).join('/'),
    お題: f(avg(m('odai'))), '8題%': f(100 * avg(R.map((r) => +(r.odaiBonus > 0)))),
    さわぎ: f(avg(m('sawagi'))), 神輿: f(avg(m('mikoshi'))), 満月: f(avg(m('moons'))), '主%': f(100 * avg(m('nushiUp'))),
    '重ね%': f(100 * avg(m('both'))), '400枚超%': f(100 * avg(R.map((r) => +(r.coins >= 400)))),
    '客/自分': (sum('rivalTakes') / sum('caughtCount')).toFixed(2), '無風%': f(100 * avg(m('calm'))),
    '10枚以下の時間%': f(100 * avg(m('low'))), '序盤後も10以下の夜%': f(100 * avg(m('lowLate'))),
    '早じまい%': f(100 * avg(m('early'))), '分': f(avg(m('duration')) / 60),
  });
  if (process.env.VERBOSE) console.log(level, reasons);
}
console.log(`紙=${PAPER} 縁日=${SET} ${N}夜`);
for (const k of Object.keys(rows[0])) console.log(k.padEnd(14, '　'), rows.map((r) => String(r[k]).padStart(12)).join(''));
