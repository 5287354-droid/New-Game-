// 効果音の作り方。SFX[name] = { n: 変化の数, db: そろえる音量, make(v, rng), rev: 残響の量, jitter: 高さの揺らし }
import { SR, TAU, buf, mix, ping, modal, noise, filter, percEnv, fade, mulberry, mtof, level, trimHead } from './dsp.js';
import { YATAI_SFX } from './yatai.js';
import { odaiko, shime, ka, kane, suzu, fue, koto, shamisen, shout, croak, voice, kagura, shizuku, yobue, mokkin } from './instruments.js';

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
// 濡れた和紙: 割れない。ぴり…(短い裂けが不規則に連なる)→ ぺしょ(垂れてはりつく)。高い音は落とす
// size 0..2 = 乗っていた重さ。重いほど長く、低く裂ける
const tear = (size) => (v, rng) => {
  const sec = [0.37, 0.47, 0.58][size], low = [1, 0.84, 0.68][size], out = buf(sec);
  const end = sec - 0.13;
  let t = 0;
  while (t < end) {
    const len = rng.range(0.008, 0.028) * (1 + size * 0.25), u = t / end;
    const g = filter(noise(len, rng), 'bp', rng.range(1100, 2700) * low, rng.range(0.7, 1.3));
    let am = 1, hold = 0;
    for (let i = 0; i < g.length; i++) { if (hold-- <= 0) { am = rng.range(0.15, 1); hold = Math.floor(rng.range(20, 90)); } g[i] *= am * Math.sin(Math.PI * i / g.length); }
    mix(out, g, t, rng.range(0.4, 1) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1))));
    t += len * 0.6 + rng.range(0.004, 0.038) * (rng() < 0.18 ? 2.2 : 1);   // ときどき間があく「ぴり…」
  }
  mix(out, fade(filter(noise(end, rng), 'bp', 520 * low, 0.8), 0.06, 0.08), 0, 0.12);         // 紙がのびる湿ったこすれ
  const slap = percEnv(filter(noise(0.12, rng), 'lp', (x) => (500 + 1100 * Math.exp(-x / 0.02)) * low), 0.004, 0.028);
  mix(out, slap, end, [0.4, 0.7, 1.0][size]);                                                                    // ぺしょ
  mix(out, ping(0.12, 240 * low, 0.024, { f1: 150 * low, glide: 0.03, attack: 0.004 }), end, 0.25);
  mix(out, bubble(rng.range(300, 420) * low, 0.018, 1.5), end + 0.05, 0.3);
  return filter(filter(filter(out, 'lp', 3000 * low + 300), 'lp', 3600), 'hp', 220);
};
// 魚が身をひるがえす 小さな水の音
const dart = (v, rng) => {
  const out = buf(0.3);
  mix(out, fade(filter(noise(0.18, rng), 'bp', (t) => 500 + 4200 * t + v * 90, 1.4), 0.035, 0.11), 0, 1);
  mix(out, bubble(560 + v * 110, 0.014, 1.5), 0.07, 0.35);
  return filter(out, 'lp', 2600);
};
// 後ろから寄せた すっ という水切り
const sui = (v, rng) => {
  const out = buf(0.45);
  mix(out, fade(filter(noise(0.3, rng), 'bp', (t) => 900 + 6500 * t + v * 150, 2.2), 0.17, 0.11), 0, 1);
  mix(out, bubble(1250 + v * 160, 0.014, 1.7), 0.27, 0.4);
  return filter(out, 'lp', 4200);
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
  mix(out, k, 0.3, 0.35);          // 掛け声は 0.6 秒後の最初の「わっしょい」にゆずる
  return out;
};

// ---- 第二稿: ふち受け・判子・紙・夜の主・新しい生き物・飾り ----
const hanko = (v, rng) => {                                      // 判子 どん
  const out = buf(0.6);
  mix(out, ping(0.35, 190 - v * 20, 0.06, { f1: 85, glide: 0.02, attack: 0.002 }), 0, 1);
  mix(out, wash(0.1, rng, 1500, 0.7, 0.001, 0.016), 0, 1.1);
  mix(out, wood(430 + v * 40), 0.002, 0.5);
  mix(out, wash(0.12, rng, 3800, 1.5, 0.02, 0.025), 0.16, 0.25);      // はがす
  return out;
};
const banzuke = (v, rng) => { const out = buf(3.0); mix(out, hanko(0, rng), 0, 1); mix(out, hanko(1, rng), 0.22, 1); mix(out, chon(v), 0.45, 0.6); mix(out, arp([79, 83, 86, 91], 0.12, suzu, 0.9), 1.3, 0.6); return out; };
const rustle = (out, rng, at, n, lo, hi, span, g) => {
  for (let i = 0; i < n; i++) mix(out, percEnv(filter(noise(0.012, rng), 'bp', rng.range(lo, hi), 1.2), 0.0005, 0.0025), at + span * rng(), g * rng.range(0.2, 1));
  return out;
};
const paperNami = (v, rng) => { const out = buf(0.3); mix(out, paper(v, rng), 0.04, 0.8); return rustle(out, rng, 0, 30, 2500, 6000, 0.16, 0.8); };
const paperAtsu = (v, rng) => {                                  // 厚い紙 ばさっ
  const out = buf(0.4);
  mix(out, fade(filter(noise(0.16, rng), 'bp', 1100 + v * 150, 0.9), 0.02, 0.1), 0, 0.9);
  rustle(out, rng, 0.01, 22, 900, 2600, 0.2, 0.9);
  mix(out, wood(300 + v * 30), 0.2, 0.55);
  return out;
};
const paperUsu = (v, rng) => {                                   // 薄い紙 さらら
  const out = buf(0.45);
  mix(out, fade(filter(noise(0.3, rng), 'bp', (t) => 4500 + 5000 * t + v * 400, 1.6), 0.12, 0.14), 0, 0.4);
  rustle(out, rng, 0.03, 26, 5000, 10000, 0.3, 0.6);
  mix(out, suzu(98 + v * 2, 0.2).slice(0, out.length - buf(0.2).length), 0.2, 0.08);
  return out;
};
const nushiYou = (v) => { const out = buf(1.4); mix(out, odaiko(), 0, 1); mix(out, kane(true), 0, 0.45); mix(out, suzu(86, 0.8), 0.04, 0.6); mix(out, suzu(93, 0.7), 0.1, 0.4); if (v) mix(out, shime(), 0.12, 0.4); return out; };
const nushiOther = (v) => { const out = buf(0.8); mix(out, filter(odaiko(), 'lp', 320), 0, 0.9); mix(out, wood(620 + v * 60), 0.03, 0.25); return out; };
const nushiRoll = () => { const out = buf(1.3), s = shime(), d = odaiko(); let t = 0, i = 0; while (t < 0.9) { mix(out, s, t, 0.25 + 0.6 * t); t += 0.11 - 0.065 * t; i++; } mix(out, d, 0.92, 0.9); return out; };
const onibi = (v, rng) => {                                      // 鬼火: ぼうっと青い火と、遠い声のようなゆれ
  const out = buf(1.6);
  mix(out, fade(filter(noise(1.2, rng), 'bp', (t) => 500 + 900 * Math.sin(Math.min(1, t / 1.2) * Math.PI) + 120 * Math.sin(t * 31), 2), 0.25, 0.6), 0, 1);
  mix(out, fade(ping(1.3, 620 + v * 70, 0.7, { f1: 930 + v * 70, glide: 0.5, attack: 0.25 }), 0, 0.4), 0.05, 0.3);
  mix(out, fade(ping(1.3, 627 + v * 70, 0.7, { f1: 938 + v * 70, glide: 0.5, attack: 0.25 }), 0, 0.4), 0.05, 0.25);
  return out;
};
const hone = (v, rng) => {                                       // 骨: からから
  const out = buf(0.9), n = 7 + v;
  for (let i = 0; i < n; i++) mix(out, modal(0.15, rng.range(700, 1900), [[1, 1, 0.022], [2.76, 0.45, 0.01], [5.2, 0.2, 0.005]]), i * 0.052 + rng.range(0, 0.018), 1 - i / (n * 1.4));
  return out;
};
const kitsune = () => { const out = buf(2.2); mix(out, kagura(), 0, 1); mix(out, kagura(), 0.3, 0.8); mix(out, fue(88, 0.25), 0.15, 0.3); mix(out, fue(93, 0.8), 0.42, 0.3); return out; };

// ---- 場が替わる合図: 柝(拍子木)・のれん・囃子の入り・鈴・水琴窟 ----
// 柝は乾いた木の澄んだ音。f: 芯の高さ、tau: 響きの長さ
const ki = (f, tau) => (v) => {
  const out = buf(tau * 6 + 0.05), k = f * (v ? 1.025 : 1);
  mix(out, modal(out.length / SR, k, [[1, 1, tau], [1.006, 0.45, tau * 0.85], [2.03, 0.42, tau * 0.45], [2.96, 0.2, tau * 0.25]]), 0, 1);
  mix(out, percEnv(filter(noise(0.012, mulberry(33 + v)), 'bp', k * 2.4, 0.9), 0.0003, 0.0018), 0, 0.9);   // 打った瞬間
  return fade(filter(out, 'lp', 6500), 0, 0.02);
};
const noren = (v, rng) => {                                      // 布の ばさっ
  const out = buf(0.65);
  const flap = (at, len, a, g) => mix(out, fade(filter(noise(len, rng), 'bp', (t) => 1500 - 1100 * t / len + v * 80, 0.7), a, len - a), at, g);
  flap(0, 0.3, 0.07, 1); flap(0.17, 0.34, 0.04, 0.75);
  mix(out, percEnv(filter(noise(0.14, rng), 'lp', 320), 0.008, 0.035), 0.18, 1.3);
  return filter(out, 'lp', 4200);
};
const line = (out, inst, notes, gap, g, at = 0, dur = gap) => notes.forEach((m, i) => mix(out, inst(m, dur), at + i * gap, g));
// 場ごとの入り(1 秒ほど)。同じ顔ぶれで、節と打ち物を変える
const JINGLE = {
  yoi: (o) => { line(o, fue, [74, 76, 79], 0.14, 0.5); mix(o, fue(81, 0.55), 0.42, 0.55); mix(o, shime(), 0, 0.5); mix(o, shime(), 0.42, 0.7); },
  hitomoshi: (o) => { line(o, koto, [67, 71, 74, 79], 0.11, 0.8, 0, 0.4); mix(o, suzu(91, 0.8), 0.46, 0.55); },
  koji: (o) => { line(o, shamisen, [67, 74, 71, 74, 79], 0.12, 0.8, 0, 0.2); mix(o, ka(), 0.48, 0.6); },
  kaze: (o) => { line(o, fue, [86, 83, 81, 79, 81], 0.1, 0.4); mix(o, fue(83, 0.5), 0.5, 0.5); mix(o, fade(filter(noise(1.0, mulberry(12)), 'bp', (t) => 700 + 1800 * Math.sin(Math.PI * t), 1.2), 0.4, 0.5), 0, 0.25); },
  chozu: (o) => { line(o, koto, [57, 64, 62], 0.2, 0.9, 0, 0.5); mix(o, shizuku(), 0.55, 0.8); mix(o, shizuku(), 0.78, 0.4); },
  hasu: (o) => { line(o, koto, [69, 74, 76, 81], 0.17, 0.7, 0, 0.5); mix(o, croak(620, 8, 40, 4), 0.72, 0.5); },
  mizukagami: (o) => { line(o, koto, [62, 63, 69], 0.24, 0.7, 0, 0.6); mix(o, suzu(86, 1.0), 0.5, 0.5); mix(o, suzu(87, 1.0), 0.72, 0.25); },
  hanabi: (o) => { const d = odaiko(); [0, 0.11, 0.22, 0.42].forEach((t, i) => mix(o, d, t, 0.45 + i * 0.18)); line(o, fue, [81, 86, 88], 0.14, 0.45, 0.1); mix(o, fue(93, 0.45), 0.52, 0.5); mix(o, kane(true), 0.42, 0.3); },
};
const akeru = (v) => { const out = buf(1.6); mix(out, suzu(91 + v * 2, 0.9), 0, 1); mix(out, suzu(95 + v * 2, 0.8), 0.09, 0.6); mix(out, suzu(98 + v * 2, 0.6), 0.18, 0.4); return out; };
const koron = (v) => {                                           // 水琴窟の ころん(瓶の中にしずく)
  const out = buf(0.9), f = [1320, 1480, 1175, 1568][v];
  const drop = (k) => modal(0.8, k, [[1, 1, 0.2], [1.005, 0.5, 0.2], [2.41, 0.18, 0.06], [3.9, 0.07, 0.03]]);
  mix(out, ping(0.05, f * 0.8, 0.012, { f1: f * 1.3, glide: 0.012 }), 0, 0.35);
  mix(out, drop(f), 0.004, 0.8);
  mix(out, drop(f * 1.19), 0.075, 0.45);
  return out;
};

// ---- 昼の縁日 ----
const glassChime = (f, sec = 2.2, tau = 0.7) => modal(sec, f, [[1, 1, tau], [1.0035, 0.6, tau], [2.76, 0.22, tau * 0.35], [5.4, 0.08, 0.08]]);
const furinNote = (v) => { const out = buf(2.4); mix(out, glassChime(1046.5), 0, 1); mix(out, glassChime(1046.5, 1.6, 0.5), 0.11 + v * 0.03, 0.4); return fade(out, 0, 0.4); };
const furinChord = () => {                                       // 五つそろう: ド ミ ソ ラ ド
  const out = buf(3.4);
  [0, 4, 7, 9, 12].forEach((s, i) => mix(out, glassChime(1046.5 * 2 ** (s / 12), 2.9, 0.95), i * 0.07, 0.6));
  [12, 16, 19].forEach((s, i) => mix(out, glassChime(1046.5 * 2 ** (s / 12), 1.6, 0.5), 0.75 + i * 0.02, 0.3));
  return fade(out, 0, 0.6);
};
const sun = (v) => { const out = buf(1.4); [84, 88, 91].forEach((m, i) => mix(out, mokkin(m + v * 2, 0.5), i * 0.07, 0.7)); mix(out, suzu(96 + v * 2, 0.6), 0.2, 0.5); return out; };
const hizakari = () => {
  const out = buf(2.6), rng = mulberry(93);
  [72, 76, 79, 81, 84, 88, 91, 96].forEach((m, i) => mix(out, mokkin(m, 0.5), i * 0.07, 0.5 + i * 0.06));
  mix(out, glitter(rng, 1.8, 40), 0.45, 0.8);
  mix(out, fade(filter(noise(1.6, rng), 'bp', (t) => 3500 + 1500 * t, 5), 0.9, 0.5), 0.2, 0.16);   // 蝉が一斉に
  return fade(out, 0, 0.3);
};
const mizufusen = (v, rng) => {                                  // 水風船 ぱしゃん
  const out = buf(0.75);
  mix(out, percEnv(filter(noise(0.08, rng), 'bp', 900 + v * 160, 0.7), 0.001, 0.012), 0, 1.4);
  mix(out, ping(0.1, 420 + v * 50, 0.02, { f1: 130, glide: 0.012 }), 0, 0.8);
  mix(out, wash(0.35, rng, 2300, 0.7, 0.012, 0.06), 0.02, 0.7);
  bubbles(out, rng, 20, 0.04, 0.4, 600, 2400, 0.35);
  return out;
};
// 空くじらの歌: 低くやさしく(小さなスピーカーでも聞こえるように倍音を足す)
const song = (path, sec) => {
  const out = buf(sec);
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    let a = path[0], f = path[path.length - 1][1];
    for (const b of path) { if (b[0] >= t) { const u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); f = a[1] + (b[1] - a[1]) * (0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, u))); break; } a = b; }
    p += TAU * f * (1 + 0.012 * Math.sin(TAU * 4.2 * t)) / SR;
    out[i] = (Math.sin(p) + 0.45 * Math.sin(2 * p) + 0.22 * Math.sin(3 * p) + 0.08 * Math.sin(4 * p)) * Math.min(1, t / 0.45, (sec - t) / 0.7);
  }
  return out;
};
const kujira = () => { const out = song([[0, 147], [0.8, 220], [1.5, 196], [2.3, 294], [3.0, 262], [3.6, 220]], 3.6); mix(out, song([[0, 221], [1.2, 330], [2.4, 392], [3.6, 330]], 3.6), 0, 0.22); return out; };
const kujiraChirp = (v) => song([[0, 260 + v * 30], [0.3, 390 + v * 40], [0.75, 300 + v * 30]], 0.95);
const ahiru = (v) => {                                           // おもちゃの ぷう
  const out = buf(0.36);
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, f = (430 + v * 35) * (1 + 0.28 * Math.sin(Math.PI * Math.min(1, t / 0.2)) - 0.15 * t / 0.36);
    p += f / SR;
    out[i] = ((p % 1) < 0.3 ? 0.7 : -0.3) * Math.min(1, t / 0.025, (0.36 - t) / 0.09);
  }
  return filter(filter(out, 'bp', 1150 + v * 90, 1.6), 'lp', 2600);
};
// 紙がきしむ: 繊維が少しずつ滑る小さな粒
const kishimi = (v, rng) => {
  const out = buf(0.34);
  let t = 0, gap = 0.028;
  while (t < 0.29) {
    const f = rng.range(950, 1500) * (1 + v * 0.08) * (1 + t);
    mix(out, modal(0.04, f, [[1, 1, 0.006], [1.63, 0.5, 0.004]]), t, rng.range(0.35, 1) * Math.sin(Math.PI * (t + 0.03) / 0.35));
    mix(out, percEnv(filter(noise(0.008, rng), 'bp', f * 1.3, 2), 0.0005, 0.0015), t, 0.8);
    t += gap * rng.range(0.7, 1.3); gap *= 0.86; if (gap < 0.009) gap = 0.026;
  }
  return filter(out, 'lp', 3200);
};
// 紙が役目を終える: ほろり(やさしく下りる二つの鈴と、紙がほどける音)
const spent = (v, rng) => {
  const out = buf(1.8);
  mix(out, fade(filter(noise(0.3, rng), 'bp', (t) => 1500 - 2500 * t, 0.9), 0.1, 0.16), 0, 0.35);
  mix(out, suzu(88 + v * 2, 0.6), 0.08, 0.6);
  mix(out, suzu(84 + v * 2, 1.0), 0.34, 0.75);
  mix(out, bubble(720 + v * 80, 0.02, 1.6), 0.55, 0.35);
  return out;
};
const kazari1 = (v) => { const out = buf(0.9); mix(out, suzu(91 + v * 2, 0.3), 0, 1); return out; };
const kazari2 = (v) => arp(v ? [91, 95, 98] : [88, 91, 96], 0.06, suzu, 0.35, 1.0);
const minmin = (v) => {                                          // ミーン ミーン(遠め)
  const out = buf(2.4), rng = mulberry(94 + v);
  for (let k = 0; k < 3; k++) {
    const sec = k === 2 ? 0.9 : 0.55, n = filter(noise(sec, rng), 'bp', (t) => 3900 + v * 250 + 700 * Math.sin(Math.PI * t / sec), 9);
    for (let i = 0; i < n.length; i++) n[i] *= (0.6 + 0.4 * Math.sin(TAU * 130 * i / SR)) * Math.sin(Math.PI * i / n.length) ** 0.6;
    mix(out, n, k * 0.68, 1 - k * 0.18);
  }
  return out;
};
const higurashi = (v) => {                                       // カナカナカナ…
  const out = buf(3.0);
  let t = 0, rate = 9;
  for (let i = 0; t < 2.7; i++) {
    const f = (3700 + v * 260) * (1 - 0.04 * t / 2.7), len = 0.75 / rate, g = Math.min(1, 0.4 + i * 0.12) * (1 - (t / 2.8) ** 2);
    const c = buf(len);
    for (let j = 0; j < c.length; j++) { const u = j / c.length; c[j] = Math.sin(Math.PI * u) ** 0.7 * (Math.sin(TAU * f * j / SR) + 0.3 * Math.sin(TAU * f * 1.015 * j / SR)) * (0.75 + 0.25 * Math.sin(TAU * 240 * j / SR)); }
    mix(out, c, t, g);
    t += 1 / rate; rate += t > 1.6 ? -0.25 : 0.18;
  }
  return out;
};
const chirin = (v) => { const out = buf(1.1), hit = () => modal(0.9, 2350 + v * 180, [[1, 1, 0.22], [1.012, 0.7, 0.22], [2.32, 0.3, 0.08]]); [0, 0.045, 0.09, 0.3, 0.345].forEach((t, i) => mix(out, hit(), t, i < 3 ? 0.5 : 0.7)); return out; };

const def = (n, dbv, make, o = {}) => ({ n, db: dbv, make, rev: 0.12, jitter: 0.04, ...o });
export const SFX = {
  poi_in: def(4, -20, poiIn), poi_out: def(3, -24, poiOut), scoop: def(4, -14, scoopSound),
  drip: def(4, -26, drip, { jitter: 0.12 }), plop: def(3, -18, plop), heavy: def(3, -15, heavyThud),
  tear_s: def(3, -16, tear(0), { rev: 0.05 }), tear_m: def(3, -15, tear(1), { rev: 0.05 }), tear_l: def(3, -14, tear(2), { rev: 0.05 }),
  dart: def(4, -30, dart, { rev: 0.08, jitter: 0.12 }), sui: def(2, -23, sui, { rev: 0.15 }), paper: def(3, -28, paper, { rev: 0.04 }),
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
  rival_in: def(2, -30, poiIn, { jitter: 0.1 }), rival_catch: def(2, -27, plop, { jitter: 0.08 }), rival_tear: def(2, -29, tear(0), { jitter: 0.08 }),
  furin: def(4, -26, furin, { rev: 0.25, jitter: 0.01 }), suzumushi: def(2, -31, suzumushi, { rev: 0.2 }), korogi: def(2, -32, korogi, { rev: 0.2 }),
  kaeru: def(4, -24, frogCall, { rev: 0.2, jitter: 0.06 }),
  hanko: def(2, -15, hanko, { rev: 0.15 }), banzuke: def(1, -15, banzuke, { rev: 0.3, jitter: 0 }),
  odai_new: def(2, -27, (v, rng) => { const out = buf(0.4); mix(out, paperNami(v, rng), 0, 0.7); mix(out, wood(900 + v * 80), 0.2, 0.5); return out; }),
  paper_nami: def(2, -22, paperNami, { rev: 0.05 }), paper_atsu: def(2, -19, paperAtsu, { rev: 0.05 }), paper_usu: def(2, -23, paperUsu, { rev: 0.1 }),
  hint: def(2, -25, (v) => { const out = buf(0.6); mix(out, wood(760 + v * 60), 0, 1); mix(out, wood(1010 + v * 60), 0.11, 0.8); return out; }),
  nushi_you: def(2, -13, nushiYou, { rev: 0.3, jitter: 0 }), nushi_other: def(2, -19, nushiOther, { jitter: 0.03 }),
  nushi_roll: def(1, -18, nushiRoll, { jitter: 0 }), nushi_rise: def(1, -21, () => suzu(74, 0.9), { jitter: 0, rev: 0.4 }),
  onibi: def(3, -19, onibi, { rev: 0.4 }), hone: def(3, -19, hone, { rev: 0.25 }), kitsune: def(1, -18, kitsune, { rev: 0.45, jitter: 0 }),
  kagura: def(2, -26, (v) => { const out = buf(1.2); mix(out, kagura(), 0, 1); if (v) mix(out, kagura(), 0.35, 0.6); return out; }, { rev: 0.45 }),
  sakabue: def(3, -30, (v) => { const out = buf(3.2); mix(out, yobue([74, 75, 69][v], 1.6), 0, 1); mix(out, yobue([70, 69, 63][v], 1.2), 1.5, 0.7); return trimHead(fade(out, 0.02, 0.3), 0.1); }, { rev: 0.8, jitter: 0.01 }),
  mikoshi_last: def(1, -15, () => { const out = buf(1.8); mix(out, taikoRoll([0, 0.1, 0.2, 0.3], [0.6, 0.7, 0.8, 1.2]), 0, 1); mix(out, kane(true), 0.3, 0.4); mix(out, kagura(), 0.3, 0.6); return out; }, { rev: 0.25, jitter: 0 }),
  kazari_suzu: def(3, -26, (v) => { const out = buf(1.8); mix(out, suzu(90 + v * 2, 1.1), 0, 1); mix(out, suzu(97 + v * 2, 0.6), 0.13, 0.35); return out; }, { rev: 0.4, jitter: 0.008 }),
  kazari_put: def(2, -22, (v) => { const out = buf(0.9); mix(out, plop(v, mulberry(77 + v)), 0, 0.8); mix(out, suzu(91 + v * 2, 0.3).slice(0, buf(0.6).length), 0.15, 0.4); return out; }),
  ki_kan: def(2, -14, ki(1180, 0.15), { rev: 0.45, jitter: 0.004 }),
  ki_chon: def(2, -13, ki(1320, 0.1), { rev: 0.35, jitter: 0.004 }),
  ki_cho: def(2, -15, ki(1380, 0.045), { rev: 0.2, jitter: 0.004 }),
  ki_turn: def(1, -12, ki(1250, 0.22), { rev: 0.55, jitter: 0 }),
  noren: def(2, -19, noren, { rev: 0.1 }),
  ...Object.fromEntries(Object.entries(JINGLE).map(([k, f]) => ['jingle_' + k, def(1, -17, () => { const out = buf(1.7); f(out); return fade(out, 0, 0.3); }, { rev: 0.3, jitter: 0 })])),
  akeru: def(2, -21, akeru, { rev: 0.4, jitter: 0.004 }),
  koron: def(4, -25, koron, { rev: 0.45, jitter: 0.03 }),
  furin_note: def(2, -18, furinNote, { rev: 0.4, jitter: 0.002 }), furin_chord: def(1, -16, furinChord, { rev: 0.45, jitter: 0 }),
  sun: def(2, -18, sun, { rev: 0.3, jitter: 0.004 }), hizakari: def(1, -15, hizakari, { rev: 0.35, jitter: 0 }),
  mizufusen: def(3, -17, mizufusen, { rev: 0.25, jitter: 0.08 }),
  kujira: def(1, -18, kujira, { rev: 0.7, jitter: 0 }), kujira_chirp: def(2, -21, kujiraChirp, { rev: 0.6, jitter: 0.02 }),
  ahiru: def(3, -22, ahiru, { rev: 0.1 }),
  kishimi: def(3, -24, kishimi, { rev: 0.04, jitter: 0.08 }), spent: def(2, -20, spent, { rev: 0.3, jitter: 0.004 }),
  kazari1: def(2, -24, kazari1, { rev: 0.3, jitter: 0.004 }), kazari2: def(2, -22, kazari2, { rev: 0.3, jitter: 0.004 }),
  minmin: def(2, -31, minmin, { rev: 0.35 }), higurashi: def(3, -29, higurashi, { rev: 0.6, jitter: 0.015 }), chirin: def(2, -29, chirin, { rev: 0.4 }),
  ...YATAI_SFX,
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
