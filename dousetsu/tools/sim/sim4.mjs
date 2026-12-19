// 第4章の自動プレイ・シミュレーション: node tools/sim/sim4.mjs <style> <seed0> <seed1>   (SIM_OVR='{"P.G":...}' で params 上書き可)
import * as PR from '../../js/params.js';
import { playCh4 } from '../test/autoplay4.test.mjs';
for (const [k, v] of Object.entries(JSON.parse(process.env.SIM_OVR || '{}'))) { const p = k.split('.'); let o = PR; for (const q of p.slice(0, -1)) o = o[q]; o[p.at(-1)] = v; }
const [style, s0, s1] = [process.argv[2] || 'normal', +(process.argv[3] || 1), +(process.argv[4] || 21)];
const R = [];
for (let seed = s0; seed < s1; seed++) { try { const o = playCh4(seed, style, {}); R.push({ S3: o.S3, S1: o.S1, S2: o.S2, S: o.S, Lv: o.Lv, boss: o.bossTries + 1, first: o.bossRounds[0] === 'win', sigma: o.sigma || 0, bLv: o.bossLv, mLv: o.monbanLv }); } catch (e) { R.push({ err: String(e.message).slice(0, 80) }); } }
const ok = R.filter(r => !r.err), n = ok.length, avg = k => (ok.reduce((a, r) => a + r[k], 0) / n).toFixed(1);
console.log(`ch4 ${style} seeds ${s0}-${s1 - 1}: 完走 ${n}/${R.length}  ボス初回勝率 ${(100 * ok.filter(r => r.first).length / n).toFixed(0)}%  平均S ${avg('S')} (第3章終 ${avg('S3')} / 4-1後 ${avg('S1')} / 4-2後 ${avg('S2')})  平均Lv ${avg('Lv')}  ボス戦Lv ${avg('bLv')}  ボス挑戦平均 ${avg('boss')}  σ ${avg('sigma')}`);
R.filter(r => r.err).slice(0, 3).forEach(r => console.log('  err', r.err));
