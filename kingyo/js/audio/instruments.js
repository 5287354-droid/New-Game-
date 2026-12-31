// 楽器。太鼓・鉦・笛・三味線・箏・鈴・掛け声・かえる
import { SR, TAU, buf, mix, ping, modal, noise, filter, percEnv, fade, mtof, mulberry } from './dsp.js';

// Karplus-Strong の弦。bright: はじきの明るさ、sawari: 三味線のびりつき
function string(f, sec, rng, { decay = 0.996, bright = 0.6, sawari = 0, pick = 0.18 } = {}) {
  const out = buf(sec);
  const period = SR / f - 0.5, n = Math.max(2, Math.floor(period)), frac = period - n;
  const line = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) { lp += bright * ((rng() * 2 - 1) - lp); line[i] = lp; }
  const k = Math.max(1, Math.round(n * pick));                 // はじく位置で倍音が抜ける
  const ex = Float32Array.from(line);
  for (let i = 0; i < n; i++) line[i] = ex[i] - ex[(i + k) % n] * 0.9;
  let idx = 0, prev = 0, ap = 0, apx = 0;
  const c = (1 - frac) / (1 + frac);                           // 端数の遅れ(音程を合わせる)
  for (let i = 0; i < out.length; i++) {
    const y = line[idx];
    let v = (y + prev) * 0.5 * decay; prev = y;
    const a = c * v + apx - c * ap; apx = v; ap = a; v = a;
    if (sawari && v > 0.12) v = 0.12 + (v - 0.12) * (1 - sawari);
    line[idx] = v; idx = (idx + 1) % n;
    out[i] = y;
  }
  return out;
}

export function shamisen(m, dur) {
  const rng = mulberry(m * 31 + 7), sec = Math.min(1.1, dur + 0.25);
  const s = string(mtof(m), sec, rng, { decay: 0.992, bright: 0.85, sawari: 0.35, pick: 0.11 });
  const skin = filter(noise(0.05, rng), 'bp', 1900, 1.2);      // ばちが皮を打つ音
  percEnv(skin, 0.001, 0.008);
  mix(s, skin, 0, 0.9);
  mix(s, ping(0.12, 190, 0.025), 0, 0.25);
  return fade(filter(s, 'hp', 140), 0.001, 0.08);
}
export function koto(m, dur) {
  const rng = mulberry(m * 17 + 3), sec = Math.min(2.6, dur + 1.2);
  const s = string(mtof(m), sec, rng, { decay: 0.998, bright: 0.45, pick: 0.22 });
  return fade(filter(s, 'lp', 4200), 0.001, 0.3);
}

// 篠笛: 倍音 + 息の雑音。立ち上がりに指打ちの揺れ
export function fue(m, dur) {
  const rng = mulberry(m * 13 + Math.round(dur * 100)), f = mtof(m), sec = dur + 0.12;
  const out = buf(sec);
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const vib = 1 + 0.006 * Math.sin(TAU * 5.4 * t) * Math.min(1, Math.max(0, (t - 0.18) / 0.25));
    const scoop = 1 - 0.03 * Math.exp(-t / 0.025);
    p += TAU * f * vib * scoop / SR;
    out[i] = Math.sin(p) + 0.22 * Math.sin(2 * p) + 0.11 * Math.sin(3 * p) + 0.03 * Math.sin(4 * p);
  }
  const br = filter(noise(sec, rng), 'bp', Math.min(9000, f * 2), 2.5);
  mix(out, br, 0, 0.35);
  const chiff = percEnv(filter(noise(0.08, rng), 'bp', Math.min(9000, f * 3), 1.5), 0.004, 0.018);
  mix(out, chiff, 0, 0.9);
  const a = 0.035 * SR, r = 0.1 * SR;
  for (let i = 0; i < out.length; i++) {
    const left = out.length - i;
    out[i] *= Math.min(1, i / a) * Math.min(1, left / r) * (0.86 + 0.14 * Math.exp(-i / (0.3 * SR)));
  }
  return out;
}

// 太鼓: 音程の落ちる正弦 + 皮の雑音
function drum(sec, f0, f1, tau, skinF, skin, seed) {
  const rng = mulberry(seed);
  const out = ping(sec, f0, tau, { f1, glide: 0.035, attack: 0.0015 });
  mix(out, ping(sec, f0 * 1.59, tau * 0.45, { f1: f1 * 1.59, glide: 0.035 }), 0, 0.35);
  const n = percEnv(filter(noise(0.12, rng), 'lp', skinF), 0.001, 0.018);
  mix(out, n, 0, skin);
  return fade(out, 0, 0.05);
}
export const odaiko = () => drum(0.9, 150, 62, 0.22, 1400, 1.3, 11);
export const shime = () => drum(0.22, 420, 300, 0.05, 5200, 1.4, 12);
export function ka() {                                          // ふち打ち(カッ)
  const out = modal(0.1, 900, [[1, 0.8, 0.012], [2.31, 0.6, 0.008], [4.1, 0.3, 0.005]]);
  mix(out, percEnv(filter(noise(0.03, mulberry(5)), 'hp', 2500), 0.0005, 0.004), 0, 0.7);
  return out;
}
// 当り鉦: open = コン、閉じ = チ・キ
export function kane(open) {
  const t = open ? 0.28 : 0.035;
  const out = modal(open ? 0.7 : 0.12, 1180, [[1, 1, t], [1.006, 0.6, t], [2.14, 0.8, t * 0.8], [3.37, 0.55, t * 0.6], [4.82, 0.35, t * 0.45], [6.6, 0.2, t * 0.3]]);
  mix(out, percEnv(filter(noise(0.02, mulberry(9)), 'hp', 5000), 0.0003, 0.003), 0, 0.8);
  return fade(out, 0, 0.02);
}
export function suzu(m, dur = 0.8) {                            // 澄んだ鈴(りん)
  const f = mtof(m);
  return fade(modal(Math.min(1.8, dur + 0.7), f, [[1, 1, 0.5], [1.003, 0.6, 0.5], [2.76, 0.28, 0.16], [5.4, 0.1, 0.07]]), 0.001, 0.1);
}
export function pad(m, dur) {                                   // 水鏡の底に敷く音
  const f = mtof(m), out = buf(dur + 0.8);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, e = Math.min(1, t / 0.9) * Math.min(1, (out.length - i) / (0.8 * SR));
    out[i] = e * (Math.sin(TAU * f * t) + 0.7 * Math.sin(TAU * f * 1.004 * t) + 0.18 * Math.sin(TAU * f * 2 * t) + 0.06 * Math.sin(TAU * f * 3 * t));
  }
  return out;
}

// 声(母音の共鳴)。path: [時刻, F1, F2, F3, 声の大きさ]
export function voice(f0, sec, path, seed = 1, breath = 0.05) {
  const rng = mulberry(seed);
  const src = buf(sec);
  let p = rng(), lastJ = 0, j = 0;
  for (let i = 0; i < src.length; i++) {
    const t = i / SR;
    if ((i & 511) === 0) { lastJ = j; j = rng.range(-0.02, 0.02); }
    const f = f0 * (1 + lastJ + (j - lastJ) * ((i & 511) / 512)) * (1.06 - 0.1 * t / sec);
    p = (p + f / SR) % 1;
    src[i] = (p < 0.6 ? Math.sin(Math.PI * p / 0.6) ** 2 - 0.3 : -0.3) + (rng() * 2 - 1) * breath;
  }
  const at = (t, k) => {
    let a = path[0];
    for (const b of path) { if (b[0] >= t) { const u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[k] + (b[k] - a[k]) * Math.max(0, u); } a = b; }
    return a[k];
  };
  const out = buf(sec);
  [[1, 7, 1], [2, 10, 0.6], [3, 12, 0.3]].forEach(([k, q, g]) => mix(out, filter(Float32Array.from(src), 'bp', (t) => at(t, k), q), 0, g));
  for (let i = 0; i < out.length; i++) out[i] *= at(i / SR, 4);
  return fade(out, 0.004, 0.02);
}
// 子どもと大人の混じった掛け声
export function shout(kind) {
  const U = [350, 800, 2400], A = [850, 1300, 2700], O = [520, 900, 2500], I = [330, 2300, 3100], E = [520, 1900, 2700];
  const out = buf(0.75);
  const rng = mulberry(kind === 'wasshoi' ? 41 : 43);
  const n = 5;
  for (let v = 0; v < n; v++) {
    const f0 = [150, 196, 233, 262, 311][v] * rng.range(0.97, 1.03), d = rng.range(0, 0.018);
    if (kind === 'wasshoi') {                                   // わっ(拍)しょい(次の拍)
      mix(out, voice(f0 * 1.12, 0.2, [[0, ...U, 0.3], [0.04, ...A, 1], [0.15, ...A, 0.9], [0.2, ...A, 0]], 50 + v), d);
      const sh = fade(filter(noise(0.09, mulberry(60 + v)), 'bp', 2900, 1.6), 0.03, 0.03);
      mix(out, sh, 0.27 + d, 0.11);
      mix(out, voice(f0, 0.36, [[0, ...O, 0], [0.03, ...O, 1], [0.17, ...O, 0.9], [0.3, ...I, 0.7], [0.36, ...I, 0]], 70 + v), 0.34 + d);
    } else {                                                    // それ!
      mix(out, fade(filter(noise(0.07, mulberry(80 + v)), 'bp', 5200, 2), 0.02, 0.02), d, 0.08);
      mix(out, voice(f0 * 1.15, 0.14, [[0, ...O, 0], [0.02, ...O, 1], [0.14, ...O, 0.5]], 90 + v), 0.05 + d);
      mix(out, voice(f0 * 1.2, 0.24, [[0, ...E, 0.4], [0.03, ...E, 1], [0.24, ...E, 0]], 95 + v), 0.2 + d);
    }
  }
  return out;
}
// かえる: 喉の粒々(パルス列)を口の共鳴に通す
export function croak(f, pulses, rate, seed = 1) {
  const rng = mulberry(seed), out = buf(pulses / rate + 0.08);
  for (let i = 0; i < pulses; i++) {
    const e = Math.sin(Math.PI * (i + 0.7) / (pulses + 0.6));
    const g = ping(0.03, f * rng.range(0.98, 1.02), 0.006, { attack: 0.0008 });
    mix(g, ping(0.03, f * 2.15, 0.004), 0, 0.55);
    mix(g, ping(0.03, f * 0.5, 0.008), 0, 0.3);
    mix(out, g, i / rate, e);
  }
  return out;
}

// 神楽鈴: 小さな鈴がたくさん振れる しゃん
export function kagura() {
  const rng = mulberry(61), out = buf(0.7);
  for (let i = 0; i < 26; i++) {
    const f = rng.range(3600, 7200);
    mix(out, modal(0.3, f, [[1, 1, 0.05], [1.47, 0.5, 0.035]]), 0.22 * rng() ** 1.6, rng.range(0.2, 1));
  }
  return fade(out, 0.001, 0.1);
}
export function shizuku() {                                     // 曲に混ぜるしずく
  const out = buf(0.35);
  mix(out, ping(0.2, 880, 0.035, { f1: 1700, glide: 0.06 }), 0, 1);
  mix(out, ping(0.2, 1320, 0.03, { f1: 2500, glide: 0.06 }), 0.09, 0.45);
  return out;
}
// 逆さの笛: ふくらんで、ふっと切れる。ゆっくり下がる
export function yobue(m, dur) {
  const rng = mulberry(m * 7 + 5), f = mtof(m), sec = dur + 0.15, out = buf(sec);
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, u = t / sec;
    p += TAU * f * (1.012 - 0.012 * u + 0.004 * Math.sin(TAU * 3.8 * t)) / SR;
    out[i] = (Math.sin(p) + 0.12 * Math.sin(2 * p) + 0.06 * Math.sin(3 * p)) * Math.pow(u, 1.6) * Math.min(1, (sec - t) / 0.04);
  }
  const br = filter(noise(sec, rng), 'bp', Math.min(9000, f * 2), 3);
  for (let i = 0; i < br.length; i++) br[i] *= (i / br.length) ** 1.6 * Math.min(1, (br.length - i) / (0.04 * SR));
  return mix(out, br, 0, 0.3);
}

// ---- 昼の縁日 ----
export function mokkin(m, dur) {                                 // 木琴: 澄んだ木の打音
  const f = mtof(m), out = modal(Math.min(1.1, dur + 0.45), f, [[1, 1, 0.22], [3.93, 0.22, 0.045], [9.2, 0.07, 0.015]]);
  mix(out, percEnv(filter(noise(0.012, mulberry(m)), 'bp', Math.min(9000, f * 4), 1), 0.0004, 0.0016), 0, 0.5);
  return fade(out, 0.0008, 0.08);
}
export function takebue(m, dur) {                                // 竹笛: 息の少ない、丸い笛
  const f = mtof(m), out = buf(dur + 0.1), rng = mulberry(m * 3 + 1);
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    p += TAU * f * (1 + 0.005 * Math.sin(TAU * 4.8 * t) * Math.min(1, Math.max(0, (t - 0.2) / 0.3))) / SR;
    out[i] = (Math.sin(p) + 0.08 * Math.sin(2 * p) + 0.07 * Math.sin(3 * p)) * Math.min(1, t / 0.045, (out.length - i) / (0.09 * SR));
  }
  return mix(out, filter(noise(dur + 0.1, rng), 'bp', Math.min(9000, f * 2), 5).map((v, i) => v * Math.min(1, i / (0.05 * SR), (out.length - i) / (0.09 * SR))), 0, 0.2);
}
export const pon = () => fade(mix(ping(0.25, 260, 0.06, { f1: 185, glide: 0.03, attack: 0.002 }), percEnv(filter(noise(0.04, mulberry(14)), 'lp', 1800), 0.001, 0.007), 0, 0.8), 0, 0.03);   // 小さな太鼓
export const mokugyo = (f) => () => fade(modal(0.16, f, [[1, 1, 0.035], [2.7, 0.25, 0.012]]), 0.001, 0.02);   // 木の拍
export const shaka = () => percEnv(filter(noise(0.09, mulberry(15)), 'bp', 6200, 1.4), 0.012, 0.018);
