import { checkAll } from '../../js/solver.js';
import { MAPS } from '../../js/maps.js';
const { problems, report } = checkAll();
console.log('マップ:', Object.keys(MAPS).join(','));
console.log('歩けるマスの到達数:', JSON.stringify(report.cells));
console.log('スポット数:', JSON.stringify(report.spots));
for (const c of report.combos) console.log('鎮火手段', c.lab, '→', c.meth.join(' / '));
if (problems.length) { console.log('NG', problems.length); for (const p of problems.slice(0, 60)) console.log(' -', p); process.exit(1); }
console.log('OK: 全マップ全組み合わせで到達可能');
