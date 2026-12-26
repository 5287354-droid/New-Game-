// 効果音の作り方。SFX[name] = { n: 変化の数, db: そろえる音量, make(v, rng), rev: 残響の量, jitter: 高さの揺らし }
import { SR, TAU, buf, mix, ping, modal, noise, filter, percEnv, fade, mulberry, mtof, level, trimHead } from './dsp.js';
import { odaiko, shime, ka, kane, suzu, fue, koto, shout, croak, voice } from './instruments.js';

// ---- 水 ----
const bubble = (f, tau, up = 1.6) => ping(tau * 6, f, tau, { f1: f * up, glide: tau * 2.5, attack: 0.0015 });
function bubbles(out, rng, n, t0, span, lo, hi, g, curve = 1.6) {
  for (let i = 0; i < n; i++) {
    const f = lo * Math.pow(hi / lo, rng());
    mix(out, bubble(f, rng.range(0.006, 0.022), rng.range(1.2, 1.9)), t0 + span * Math.pow(rng(), curve), g * rng.range(0.25, 1));
  }
  return out;
}
const wash = (sec, rng, f, q, a, tau) => percEnv(filter(noise(sec, rng), 'bp', f, q), a, tau);

const poiIn = (v, rng) => {
  const out = buf(0.35);
  mix(out, wash(0.18, rng, 1300 + v * 250, 0.9, 0.008, 0.035), 0, 0.7);
  mix(out, bubble(330 + v * 45, 0.035, 1.7), 0.012, 0.7);
  return bubbles(out, rng, 7, 0.02, 0.2, 700, 2600, 0.25);
};
const poiOut = (v, rng) => {
  const out = buf(0.45);
  mix(out, fade(filter(noise(0.22, rng), 'bp', (t) => 700 + 3500 * t, 1.1), 0.09, 0.1), 0, 0.45);
  return bubbles(out, rng, 6, 0.1, 0.3, 900, 2800, 0.35);
};
const scoopSound = (v, rng) => {                                 // ザバッ
  const out = buf(0.85);
  const body = filter(noise(0.6, rng), 'bp', (t) => 500 + 3200 * Math.exp(-((t - 0.09) ** 2) / 0.006) + v * 120, 0.8);
  for (let i = 0; i < body.length; i++) { const t = i / SR; body[i] *= t < 0.06 ? (t / 0.06) ** 1.5 : Math.exp(-(t - 0.06) / 0.11); }
  mix(out, body, 0, 1.5);
  mix(out, wash(0.5, rng, 5200, 0.7, 0.05, 0.09), 0.02, 0.35);
  mix(out, wash(0.4, rng, 260, 1.1, 0.03, 0.08), 0, 0.9);
  bubbles(out, rng, 34, 0.04, 0.5, 450, 2600, 0.32);
  return bubbles(out, rng, 9, 0.3, 0.45, 1100, 3200, 0.22, 1);
};
const drip = (v, rng) => {
  const out = buf(0.22);
  const f = [1150, 1420, 980, 1700][v];
  mix(out, bubble(f, 0.022, 1.75), 0, 1);
  mix(out, wash(0.02, rng, 3500, 1, 0.001, 0.003), 0, 0.3);
  return out;
};
const plop = (v, rng) => {                                       // ぽちゃん
  const out = buf(0.5);
  mix(out, wash(0.06, rng, 2000, 0.8, 0.002, 0.01), 0, 0.5);
  mix(out, bubble(300 + v * 55, 0.045, 2.2), 0.008, 1);
  mix(out, bubble(820 + v * 90, 0.028, 1.6), 0.1 + v * 0.012, 0.45);
  return bubbles(out, rng, 5, 0.05, 0.3, 900, 2400, 0.18);
};
const heavyThud = (v, rng) => {                                  // 大物の水音の芯
  const out = buf(0.7);
  mix(out, ping(0.5, 130 - v * 10, 0.09, { f1: 55, glide: 0.05, attack: 0.004 }), 0, 1);
  mix(out, wash(0.5, rng, 420, 0.7, 0.01, 0.11), 0, 1.2);
  return bubbles(out, rng, 14, 0.04, 0.5, 250, 900, 0.3);
};

// ---- 紙 ----
const tear = (v, rng) => {
  const sec = 0.42 + v * 0.04, out = buf(sec);
  const rip = filter(noise(0.26, rng), 'hp', 1500);
  let am = 0, hold = 0;
  for (let i = 0; i < rip.length; i++) {                        // 繊維が切れるざらつき
    if (hold-- <= 0) { am = rng() ** 2.2; hold = Math.floor(rng.range(40, 240)); }
    const t = i / SR;
    rip[i] *= am * Math.min(1, t / 0.004) * Math.exp(-t / (0.09 + v * 0.01));
  }
  mix(out, filter(rip, 'bp', 3300 + v * 400, 0.6), 0, 2.4);
  for (let i = 0; i < 45; i++) {                                // ぷつぷつ
    const g = percEnv(filter(noise(0.006, rng), 'hp', rng.range(2000, 6000)), 0.0003, 0.0012);
    mix(out, g, sec * 0.75 * rng() ** 1.8, rng.range(0.2, 1));
  }
  mix(out, wash(0.08, rng, 900, 1.2, 0.001, 0.014), 0, 1.0);    // 破れはじめの「ぱつ」
  mix(out, bubble(380, 0.03, 1.5), 0.16, 0.25);
  return out;
};
const paper = (v, rng) => {                                      // 新しい紙を張る かさっ
  const out = buf(0.2);
  mix(out, fade(filter(noise(0.09, rng), 'bp', 4200 + v * 500, 1.4), 0.02, 0.05), 0, 0.6);
  mix(out, percEnv(filter(noise(0.04, rng), 'hp', 3000), 0.001, 0.006), 0.09, 0.9);
  mix(out, modal(0.08, 1500 + v * 130, [[1, 0.3, 0.012], [2.7, 0.15, 0.006]]), 0.092, 1);
  return out;
};

// ---- 銭・木・鈴 ----
const clink = (f) => modal(0.3, f, [[1, 1, 0.06], [1.52, 0.7, 0.045], [2.31, 0.55, 0.035], [3.83, 0.3, 0.02]]);
const coin = (v, rng) => {
  const out = buf(0.45);
  const n = 2 + (v % 2);
  for (let i = 0; i < n; i++) {
    const at = i * rng.range(0.045, 0.075);
    mix(out, clink(rng.range(2300, 3300)), at, 1 - i * 0.2);
    mix(out, percEnv(filter(noise(0.01, rng), 'hp', 4000), 0.0003, 0.002), at, 0.6);
  }
  return out;
};
const coins = (v, rng) => {
  const out = buf(1.0);
  for (let i = 0; i < 9 + v * 2; i++) mix(out, clink(rng.range(2000, 3600)), i * 0.055 + rng.range(0, 0.02), rng.range(0.4, 1));
  return out;
};
const wood = (f) => {
  const out = modal(0.45, f, [[1, 1, 0.045], [2.42, 0.6, 0.022], [3.9, 0.25, 0.012]]);
  mix(out, percEnv(filter(noise(0.02, mulberry(3)), 'bp', f * 3, 0.8), 0.0003, 0.003), 0, 0.9);
  return out;
};
const hyoshigi = (v) => { const out = buf(0.5); mix(out, wood(1180 + v * 60), 0, 1); mix(out, wood(1275 + v * 60), 0.004, 0.7); return out; };
const chon = (v) => { const out = buf(1.5); mix(out, hyoshigi(v), 0, 0.6); mix(out, hyoshigi(v), 0.42, 0.7); mix(out, hyoshigi(1), 0.95, 1); return out; };
const bell = (v) => suzu([88, 91, 93, 86][v], 0.7);
const arp = (notes, gap, inst, dur = 0.8, tail = 1.4) => {
  const out = buf(gap * notes.length + tail);
  notes.forEach((m, i) => mix(out, inst(m, dur), i * gap, 0.55 + 0.45 * i / notes.length));
  return out;
};
const glitter = (rng, sec, n, lo = 96, hi = 110) => {
  const out = buf(sec);
  for (let i = 0; i < n; i++) mix(out, ping(0.25, mtof(rng.range(lo, hi)), 0.05), (sec - 0.3) * rng(), rng.range(0.1, 0.4));
  return out;
};

// ---- 花火 ----
const fwLaunch = (v, rng) => {                                   // ひゅー
  const sec = 1.1 + v * 0.2, out = buf(sec);
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, f = 650 + 1100 * Math.pow(t / sec, 0.7) + 28 * Math.sin(TAU * 17 * t);
    p += TAU * f / SR;
    out[i] = Math.sin(p) * Math.sin(Math.PI * Math.min(1, t / sec)) ** 0.6 * (1 - 0.5 * t / sec);
  }
  mix(out, fade(filter(noise(sec, rng), 'bp', 1800, 3), 0.2, 0.4), 0, 0.5);
  return out;
};
const fwBurst = (v, rng) => {                                    // どーん
  const out = buf(2.2);
  mix(out, ping(1.6, 95 - v * 8, 0.34, { f1: 38, glide: 0.12, attack: 0.003 }), 0, 1.2);
  mix(out, percEnv(filter(noise(1.8, rng), 'lp', (t) => 180 + 3800 * Math.exp(-t / 0.08)), 0.002, 0.34), 0, 1.6);
  mix(out, percEnv(filter(noise(1.0, rng), 'lp', 500), 0.03, 0.22), 0.33, 0.55);   // こだま
  return fade(out, 0, 0.3);
};
const fwCrackle = (v, rng) => {                                  // ぱらぱら
  const out = buf(1.7);
  for (let i = 0; i < 130 + v * 40; i++) {
    const t = 1.5 * rng() ** 1.3;
    mix(out, percEnv(filter(noise(0.008, rng), 'bp', rng.range(1500, 6500), 1), 0.0002, 0.0016), t, rng.range(0.2, 1) * Math.exp(-t / 0.7));
  }
  return out;
};

// ---- 虫・かえる・風鈴 ----
const insect = (sec, f, pulse, duty, env) => {
  const out = buf(sec);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, ph = (t * pulse) % 1;
    const a = ph < duty ? Math.sin(Math.PI * ph / duty) ** 2 : 0;
    out[i] = a * env(t / sec) * (Math.sin(TAU * f * t) + 0.12 * Math.sin(TAU * f * 2 * t) + 0.25 * Math.sin(TAU * f * 1.012 * t));
  }
  return out;
};
export const suzumushi = (v) => insect(0.75 + v * 0.1, 4150 + v * 180, 62 + v * 5, 0.8, (u) => Math.min(1, u * 9) * Math.min(1, (1 - u) * 2.5));   // リーン
export const korogi = (v) => {                                   // コロコロリー
  const out = buf(0.95);
  const e = (u) => Math.min(1, u * 8, (1 - u) * 8);
  [0, 0.2, 0.4].forEach((t, i) => mix(out, insect(i === 2 ? 0.4 : 0.14, 3500 + v * 150 - i * 40, 31, 0.6, e), t, 1));
  return out;
};
export const frogCall = (v) => {
  const spec = [[760, 9, 42], [620, 14, 55], [980, 6, 34], [430, 11, 30]][v];
  const out = buf(0.75);
  const c = croak(spec[0], spec[1], spec[2], 20 + v);
  mix(out, c, 0, 1);
  if (v !== 3) mix(out, croak(spec[0] * 1.04, spec[1], spec[2] * 1.05, 30 + v), c.length / SR - 0.02, 0.85);
  return out;
};
export const furin = (v) => {
  const f = [2093, 2349, 2637, 1976][v], rng = mulberry(70 + v), out = buf(2.6);
  const hit = () => modal(2.2, f, [[1, 1, 0.75], [1.0035, 0.7, 0.75], [2.76, 0.3, 0.28], [2.79, 0.2, 0.28], [5.4, 0.12, 0.09]]);
  mix(out, hit(), 0, 1);
  mix(out, hit(), rng.range(0.09, 0.16), 0.5);
  if (v % 2) mix(out, hit(), rng.range(0.4, 0.55), 0.35);
  return fade(out, 0, 0.4);
};

// ---- 出来事 ----
const taikoRoll = (times, gains) => { const out = buf(times[times.length - 1] + 0.9), d = odaiko(); times.forEach((t, i) => mix(out, d, t, gains[i])); return out; };
const thunder = (v, rng) => {
  const out = buf(2.6);
  const n = filter(noise(2.5, rng), 'lp', (t) => 120 + 2500 * Math.exp(-t / 0.15), 0.8);
  let am = 1, hold = 0, sm = 1;
  for (let i = 0; i < n.length; i++) { if (hold-- <= 0) { am = rng(); hold = 1800; } sm += (am - sm) * 0.002; const t = i / SR; n[i] *= (0.35 + sm) * Math.min(1, t / 0.01) * Math.exp(-t / 0.8); }
  mix(out, n, 0, 2);
  mix(out, filter(noise(2.3, rng), 'hp', 3000), 0.3, 0.12);
  return fade(out, 0, 0.5);
};
const moonFull = () => {
  const rng = mulberry(91), out = buf(3.0);
  mix(out, arp([74, 76, 79, 81, 83, 86, 88, 91], 0.085, suzu, 1.2), 0, 1);
  mix(out, glitter(rng, 2.4, 70), 0.4, 0.8);
  mix(out, fade(filter(noise(0.8, rng), 'bp', (t) => 800 + 6000 * t * t, 3), 0.7, 0.1), 0, 0.3);
  return fade(out, 0, 0.3);
};
const lantern = (v, rng) => {                                    // ぼっ + りん
  const out = buf(1.6);
  mix(out, fade(filter(noise(0.35, rng), 'lp', (t) => 250 + 2200 * Math.sin(Math.min(1, t / 0.25) * Math.PI)), 0.08, 0.18), 0, 0.9);
  mix(out, suzu(79 + v * 2, 0.9), 0.14, 0.9);
  mix(out, suzu(86 + v * 2, 0.6), 0.22, 0.45);
  return out;
};
const nushiAppear = (v, rng) => {
  const out = buf(3.2);
  mix(out, fade(filter(noise(3.0, rng), 'lp', (t) => 90 + 380 * Math.sin(Math.PI * Math.min(1, t / 3))), 1.2, 1.2), 0, 2);
  mix(out, fade(ping(3.0, 46, 3, { f1: 58, glide: 1.5, attack: 1.2 }), 0, 1.0), 0, 0.8);
  mix(out, taikoRoll([0, 0.9, 1.5, 1.9, 2.2], [0.5, 0.6, 0.7, 0.85, 1]), 0, 0.8);
  bubbles(out, rng, 40, 0.4, 2.4, 180, 900, 0.3, 1);
  return out;
};
const nushiHit = (v, rng) => { const out = buf(1.1); mix(out, scoopSound(v, rng), 0, 0.8); mix(out, odaiko(), 0.02, 1); mix(out, heavyThud(v, rng), 0, 0.7); return out; };
const nushiUp = () => {
  const rng = mulberry(101), out = buf(4.2);
  mix(out, scoopSound(1, rng), 0, 1.4); mix(out, heavyThud(0, rng), 0, 1);
  mix(out, taikoRoll([0, 0.14, 0.28, 0.5, 0.64, 0.78, 1.1], [0.5, 0.6, 0.7, 0.6, 0.7, 0.8, 1.2]), 0, 0.9);
  [[0, 74], [0.18, 79], [0.36, 81], [0.54, 86]].forEach(([t, m], i) => mix(out, fue(m, i === 3 ? 1.6 : 0.17), 0.3 + t, 0.3));
  mix(out, shout('sore'), 1.15, 0.8);
  mix(out, coins(1, rng), 1.4, 0.45);
  mix(out, glitter(rng, 2.6, 60), 1.3, 0.6);
  return fade(out, 0, 0.3);
};
const mikoshiStart = () => {
  const out = buf(2.4);
  mix(out, taikoRoll([0, 0.12, 0.3], [0.7, 0.8, 1.2]), 0, 1);
  const k = kane(true);
  mix(out, k, 0.3, 0.35); mix(out, shout('sore'), 0.55, 0.9);
  return out;
};

const def = (n, dbv, make, o = {}) => ({ n, db: dbv, make, rev: 0.12, jitter: 0.04, ...o });
export const SFX = {
  poi_in: def(4, -20, poiIn), poi_out: def(3, -24, poiOut), scoop: def(4, -14, scoopSound),
  drip: def(4, -26, drip, { jitter: 0.12 }), plop: def(3, -18, plop), heavy: def(3, -15, heavyThud),
  tear: def(4, -14, tear, { rev: 0.06 }), paper: def(3, -28, paper, { rev: 0.04 }),
  miss: def(2, -23, (v, rng) => { const out = buf(0.7); mix(out, plop(v, rng), 0, 0.6); mix(out, koto(62 - v * 3, 0.2), 0.08, 0.35); return out.slice(0, buf(0.7).length); }),
  near_miss: def(2, -18, (v) => { const out = buf(1.0); mix(out, koto(76 - v * 2, 0.15), 0, 0.7); mix(out, koto(75 - v * 2, 0.3), 0.13, 0.8); return out; }),
  chime: def(1, -20, () => suzu(79, 0.5), { jitter: 0.003, rev: 0.25 }),       // 連続で取るほど rate が上がる
  big_catch: def(2, -16, (v) => arp(v ? [79, 83, 86, 91] : [74, 79, 81, 86], 0.075, suzu, 0.7), { jitter: 0.003, rev: 0.25 }),
  coin: def(4, -21, coin), coins: def(2, -18, coins),
  omake: def(2, -19, (v, rng) => { const out = buf(1.2); mix(out, hyoshigi(v), 0, 0.5); mix(out, coin(v, rng), 0.25, 1); mix(out, koto(74, 0.2), 0.3, 0.5); return out; }),
  lantern: def(2, -17, lantern, { rev: 0.3, jitter: 0.005 }),
  moon: def(2, -18, (v) => { const out = buf(2.0); mix(out, suzu(86 + v * 3, 1.2), 0, 1); mix(out, suzu(93 + v * 3, 1.0), 0.16, 0.6); mix(out, glitter(mulberry(55 + v), 1.2, 18), 0.1, 0.5); return out; }, { rev: 0.35, jitter: 0.005 }),
  moon_full: def(1, -15, moonFull, { rev: 0.35, jitter: 0 }),
  moon_end: def(2, -23, (v) => arp([88 - v * 2, 83 - v * 2, 79 - v * 2], 0.17, suzu, 0.5), { rev: 0.3, jitter: 0 }),
  warn: def(3, -21, hyoshigi, { rev: 0.3 }),
  scene: def(2, -18, (v) => { const out = buf(1.8); mix(out, hyoshigi(v), 0, 1); mix(out, bell(v), 0.12, 0.35); return out; }, { rev: 0.3 }),
  night_end: def(2, -16, chon, { rev: 0.4, jitter: 0 }),
  special: def(3, -20, (v, rng) => { const out = buf(0.9); bubbles(out, rng, 22, 0, 0.6, 220, 1100, 0.7, 1); mix(out, koto(69 + v * 5, 0.2), 0.3, 0.3); return out; }),
  fuku: def(1, -17, () => arp([81, 86, 88, 93], 0.14, suzu, 1.0), { rev: 0.4 }),
  thunder: def(2, -15, thunder, { rev: 0.2 }),
  hirune: def(1, -19, () => { const out = buf(2.2); mix(out, wood(520), 0, 0.8); mix(out, wood(390), 0.45, 0.8); mix(out, fue(74, 0.9), 0.8, 0.22); return out; }, { rev: 0.35 }),
  gassho: def(1, -16, () => { const out = buf(1.6), r = mulberry(8); for (let i = 0; i < 12; i++) mix(out, frogCall(i % 4), r.range(0, 0.8), r.range(0.3, 1)); return out; }),
  sawagi_end: def(2, -19, (v) => { const out = buf(1.6); mix(out, taikoRoll([0, 0.2], [0.6, 1]), 0, 1); mix(out, hyoshigi(v), 0.45, 0.5); return out; }, { rev: 0.3 }),
  don: def(2, -16, (v) => { const out = odaiko(); if (v) mix(out, ka(), 0, 0.2); return out; }, { jitter: 0.02 }),
  mikoshi_start: def(1, -14, mikoshiStart, { rev: 0.25, jitter: 0 }),
  mikoshi_end: def(1, -15, () => { const out = buf(2.4); mix(out, shout('sore'), 0, 0.8); mix(out, taikoRoll([0.2, 0.5, 0.62], [0.7, 0.7, 1.2]), 0, 1); mix(out, kane(true), 0.82, 0.35); return out; }, { rev: 0.25, jitter: 0 }),
  kogani: def(3, -22, (v) => { const out = buf(0.4); [0, 0.06, 0.12, 0.17].forEach((t, i) => mix(out, ping(0.08, 700 + v * 90 + i * 130, 0.018, { f1: 1100 + i * 160 }), t, 0.8)); return out; }, { jitter: 0.08 }),
  nushi_appear: def(1, -15, nushiAppear, { rev: 0.3, jitter: 0 }),
  nushi_hit: def(3, -13, nushiHit),
  nushi_up: def(1, -12, nushiUp, { rev: 0.3, jitter: 0 }),
  fw_launch: def(2, -25, fwLaunch, { rev: 0.35 }), fw_burst: def(3, -15, fwBurst, { rev: 0.4, jitter: 0.08 }), fw_crackle: def(2, -23, fwCrackle, { rev: 0.35 }),
  rival_in: def(2, -30, poiIn, { jitter: 0.1 }), rival_catch: def(2, -27, plop, { jitter: 0.08 }), rival_tear: def(2, -29, tear, { jitter: 0.08 }),
  furin: def(4, -26, furin, { rev: 0.25, jitter: 0.01 }), suzumushi: def(2, -31, suzumushi, { rev: 0.2 }), korogi: def(2, -32, korogi, { rev: 0.2 }),
  kaeru: def(4, -24, frogCall, { rev: 0.2, jitter: 0.06 }),
  ui_tap: def(2, -26, (v) => wood(1500 + v * 120), { rev: 0.08 }),
  ui_ok: def(2, -22, (v) => { const out = buf(0.8); mix(out, wood(1400), 0, 0.5); mix(out, suzu(84 + v * 2, 0.3), 0.03, 0.6); return out; }),
};

export function renderSfx(name, v) {
  const d = SFX[name];
  let seed = 7;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  const b = trimHead(d.make(v % d.n, mulberry(seed + v * 977)));
  return fade(level(b, d.db), 0.001, 0.012);
}
