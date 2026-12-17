// 炎上のモンテカルロ: タンス8・壺12 をぜんぶ漁る人が、どのくらい炎上するか(第1章、村=初配信の中)
import { P } from '../../js/params.js';
import { clipChance } from '../../js/flame.js';
import { RNG } from '../../js/rng.js';
if (process.env.BACK) P.cam.back = +process.env.BACK;
const N = 20000, rng = new RNG(12345);
const out = {};
for (const [name, opt] of Object.entries({ ふつうに全部: {}, 背を向ける: { turned: true }, ピコ見張り: { picoWatch: true }, "背とピコ": { turned: true, picoWatch: true }, 半分だけ漁る: { half: true } })) {
  let on = 0, peak = [], over = 0;
  for (let i = 0; i < N; i++) {
    let B = 0, R = 0, nT = opt.half ? 4 : 8, nP = opt.half ? 6 : 12, flamedAt = false;
    const things = [...Array(nT).fill('t'), ...Array(nP).fill('p')];
    for (const t of things) {
      const base = t === 't' ? P.ransack.base : P.pot.base;
      const p = clipChance(base, opt);
      if (rng.next() < p) { B += t === 't' ? P.ransack.B : P.pot.B; R += t === 't' ? P.ransack.R : P.pot.R; }
      if (B >= P.flame.on) flamedAt = true;
    }
    if (flamedAt) on++; peak.push(B);
  }
  peak.sort((a, b) => a - b); out[name] = { flamedRate: +(on / N).toFixed(3), Bmedian: peak[N >> 1], Bp90: peak[Math.floor(N * .9)], Bmax: peak.at(-1) };
}
console.log(JSON.stringify(out, null, 1));
