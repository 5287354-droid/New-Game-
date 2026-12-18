// 第2章の到達性:迷いの区画の全 81 通りの正解・詰みなし・一方通行・関所(CH2_3 §15.1)
import { ch2Check } from '../../js/solver.js';
const { problems, report } = ch2Check();
console.log('正解の並び:', report.solutions, '通り / 検査したマス:', report.cells);
if (problems.length) { console.log('NG', problems.length); for (const p of problems.slice(0, 40)) console.log(' -', p); process.exit(1); }
console.log('OK: 迷いの区画 81 通りすべて、全マスに来られて出口へ戻れる / 倒木の一方通行 / 炎上中の獣道');
