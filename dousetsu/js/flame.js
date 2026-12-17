// 評判・炎上・謝罪配信(§6)
import { P, APOLOGY } from './params.js';

// 切り抜かれる確率 p = base × カメラ × 見張り × 時間帯 × 結束 × 直後
export function clipChance(base, { turned = false, mira = false, picoWatch = false, night = false, kessoku = false, afterSpot = false, gear = 1 } = {}) {
  let p = base * gear;
  if (turned) p *= P.cam.back;
  if (mira) p *= P.cam.mira;
  if (picoWatch) p *= P.cam.pico;
  if (night) p *= P.cam.night;
  if (kessoku) p *= P.cam.kessoku;
  if (afterSpot) p *= P.cam.afterSpot;
  return Math.min(1, p);
}
export function updateFlaming(save) {
  const was = save.flaming;
  save.flame = Math.max(0, Math.min(100, save.flame));
  if (!save.flaming && save.flame >= P.flame.on) save.flaming = true;
  else if (save.flaming && save.flame < P.flame.off) save.flaming = false;
  return was !== save.flaming;
}
export function shopMul(save) { return save.flaming ? P.flame.shopMul : (save.rep >= 60 ? 0.9 : 1); }

// 謝罪配信:部品を 1 枠 4 つ出す(言い訳の型を必ず 1 つ以上まぜる)
export function apologyChoices(rng) {
  return APOLOGY.map(sl => {
    const pool = sl.parts.map((p, i) => ({ ...p, i }));
    const excuses = pool.filter(p => p.f > 0), good = pool.filter(p => p.f === 0);
    const out = [rng.pick(excuses)];
    const rest = pool.filter(p => p !== out[0]);
    while (out.length < 4) { const c = rng.pick(rest); if (!out.includes(c)) out.push(c); }
    for (let i = out.length - 1; i > 0; i--) { const j = rng.int(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return { slot: sl.slot, parts: out };
  });
}
// ΔB = −(10+4Σs) + 6Σf(慣れ補正はマイナス側のみ)
export function apologyDelta(picks, count = 0) {
  let S = 0, F = 0; for (const p of picks) { S += p ? p.s : 0; F += p ? p.f : 1; }
  const neg = -(10 + 4 * S) * Math.pow(0.8, count);
  return Math.round(neg + 6 * F);
}
export function apologyVerdict(d) { return d <= -30 ? '鎮火' : d < 0 ? '小康' : '燃え広がり'; }
