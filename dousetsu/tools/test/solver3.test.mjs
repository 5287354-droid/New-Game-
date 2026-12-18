// 第3章の到達性:全マスに来られて出口へ戻れる / 一方通行(穴)・はしご・トロッコ(切りかえ 8 通り)・炎上の詰所で詰まない
import { ch3Check } from '../../js/solver.js';
import { ensureCh3 } from '../../js/data/ch3/ensure.js';
import { railDest } from '../../js/data/ch3/rail.js';
import { darkStep, visionR } from '../../js/light.js';
const { problems, report } = ch3Check();
const ex = [];
// ensureCh3 は何度呼んでも同じ。旧セーブ(lantern だけ・rail 空)も整う
const old = { lantern: { fuel: 40, on: false }, rail: {}, trust: {} }; ensureCh3(old); ensureCh3(old);
if (old.lantern.fuel !== 40 || old.lantern.on !== false || typeof old.lantern.lit !== 'object' || old.rail.S2 !== 0) ex.push('ensureCh3 の整え方が違う');
const bad = { lantern: { fuel: 'x' } }; ensureCh3(bad); if (bad.lantern.fuel !== 100 || !bad.trust) ex.push('ensureCh3 が壊れた値を直さない');
// 切りかえの 8 通りで行き先が 4 つとも出る
const ds = new Set(); for (let c = 0; c < 8; c++) ds.add(railDest({ S1: c & 1, S2: (c >> 1) & 1, S3: (c >> 2) & 1 })); if (ds.size !== 4) ex.push('切りかえで 4 か所に行けない');
// 暗闇:視界は階段状(0/1/2)、ランタンで +2
const M = { dim: { r: 3 } }; const sv = { lantern: { on: true, fuel: 50 } };
if (visionR(sv, M) !== 5) ex.push('ランタンで +2 にならない'); sv.lantern.on = false; if (visionR(sv, M) !== 3) ex.push('消すと素の視界に戻らない');
if (darkStep(M, [], 3, 10, 10, 10, 13) !== 0 || darkStep(M, [], 3, 10, 10, 10, 14) !== 1 || darkStep(M, [], 3, 10, 10, 10, 20) !== 2 || darkStep(M, [{ x: 20, y: 20, r: 5 }], 3, 10, 10, 22, 20) !== 0) ex.push('暗さの階段が違う');
problems.push(...ex);
console.log('検査したマス:', report.cells, '/ 撮れ高:', JSON.stringify(report.spots));
if (problems.length) { console.log('NG', problems.length); for (const p of problems.slice(0, 40)) console.log(' -', p); process.exit(1); }
console.log('OK: 第3章 全マスに来られて出口へ戻れる(切りかえ 8 通り×炎上あり/なし)/ 縦穴・はしご・旧風穴 / 暗闇の階段');
