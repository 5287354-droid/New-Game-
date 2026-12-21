// 第5章ソルバー(CH5 §12 #1〜#8・#12・#13):種つきの階・案内板・寄り道 12 型・25F 針・50F 月と門・75F 夢と現・100F。
// 種の数は既定 30(速い版)。夜間の検査は SEEDS=200 node tools/test/solver5.test.mjs
import { ch5Check } from '../../js/solver.js';
const seeds = +(process.env.SEEDS || 30), t0 = Date.now();
const { problems, report } = ch5Check({ seeds });
console.log(`階 ${report.floors} 枚(作り直し失敗 ${report.fallback}、平均 ${(report.tries / Math.max(1, report.floors)).toFixed(2)} 回)、型の分布`, JSON.stringify(report.types));
console.log(`25F の状態 ${report.states25} / 50F ${report.states50} / 75F ${report.states75} / 撮れ高 ${JSON.stringify(report.spots)} / ${Date.now() - t0}ms`);
if (problems.length) { console.log('NG', problems.length); for (const p of problems.slice(0, 20)) console.log(' - ' + p); process.exit(1); }
console.log('OK: 第5章の塔は、種つきの階・25F・50F・75F・100F・寄り道 12 型のすべてで詰まない');
