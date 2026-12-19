// 第4章の到達性:流砂の一方通行・砂の水位 8 通り・橋・扉・陣・蜃気楼・撮れ高・食材・砂嵐の周期(CH4 §12 の 1〜13)
import { ch4Check } from '../../js/solver.js';
import { ensureCh4 } from '../../js/data/ch4/ensure.js';
import { sandOpen, SAND_STATES } from '../../js/data/ch4/sand.js';
const { problems, report } = ch4Check();
const ex = [];
// 砂の水位:8 通り全部で、A か B のどちらかが開く(入口の広間 → 中の間はいつもつながる)。C は P2≠P3 のとき
for (const s of SAND_STATES) { const o = sandOpen(s); if (!(o.A || o.B) || (o.A && o.B)) ex.push('砂の水位 ' + JSON.stringify(s) + ' で A/B が排他でない'); if (o.C !== (s.P2 !== s.P3)) ex.push('区画 C の条件が違う'); }
if (SAND_STATES.length !== 8) ex.push('水位が 8 通りでない');
// ensureCh4:壊れた値を直す・2 回呼んでも同じ
{ const a = { ch4: { ingr: { natsume: 99, x: -3, y: 'a' }, recipes: [], cooked: 'x', race: { lastSigma: 9 }, sand: [], gates: 3 } }; ensureCh4(a); const j = JSON.stringify(a); ensureCh4(a);
  if (JSON.stringify(a) !== j) ex.push('ensureCh4 が冪等でない'); if (a.ch4.ingr.natsume !== 9 || a.ch4.ingr.x || a.ch4.race.lastSigma !== 0.85 || a.ch4.sand.P1 !== 0 || a.ch4.gates.rot.NW !== 0) ex.push('ensureCh4 が壊れた値を直さない'); }
problems.push(...ex);
console.log('検査した状態:', report.states, '/ キラの道 LK:', report.LK, '/ 蜃気楼の組:', report.mirageCombos, '/ 撮れ高:', JSON.stringify(report.spots));
if (problems.length) { console.log('NG', problems.length); for (const p of problems.slice(0, 40)) console.log(' -', p); process.exit(1); }
console.log('OK: 第4章 全マスに来られて戻れる(橋×宝物庫×砂の水位 32 状態)/ 蜃気楼 6 通り / 陣 14 / 撮れ高 / 食材 12 / 砂嵐');
