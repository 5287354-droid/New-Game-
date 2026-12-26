// 音を作る部品(純粋な計算だけ。WebAudio も DOM も使わないので node でも動く)
export const SR = 32000;
export const TAU = Math.PI * 2;

export function mulberry(seed = 1) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.pick = (a2) => a2[Math.floor(r() * a2.length)];
  return r;
}

export const buf = (sec, sr = SR) => new Float32Array(Math.max(1, Math.round(sec * sr)));
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(s) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
  return 12 * (+m[3] + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

// src を dst の at 秒から足す
export function mix(dst, src, at = 0, gain = 1, sr = SR) {
  const o = Math.round(at * sr);
  for (let i = Math.max(0, -o); i < src.length && i + o < dst.length; i++) dst[i + o] += src[i] * gain;
  return dst;
}

// はじまりは attack 秒で立ち上がり、時定数 tau で消える
export function percEnv(b, attack, tau, sr = SR) {
  const a = Math.max(1, attack * sr);
  for (let i = 0; i < b.length; i++) b[i] *= (i < a ? i / a : Math.exp(-(i - a) / (tau * sr)));
  return b;
}
export function fade(b, fin = 0.002, fout = 0.01, sr = SR) {
  const a = Math.min(b.length, Math.round(fin * sr)), z = Math.min(b.length, Math.round(fout * sr));
  for (let i = 0; i < a; i++) b[i] *= i / a;
  for (let i = 0; i < z; i++) b[b.length - 1 - i] *= i / z;
  return b;
}
export function noise(sec, rng, sr = SR) {
  const b = buf(sec, sr);
  for (let i = 0; i < b.length; i++) b[i] = rng() * 2 - 1;
  return b;
}

// 2 次フィルタ(RBJ)。freq は数か、時刻(秒)→ Hz の関数
export function filter(b, type, freq, q = 0.707, sr = SR) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  const fn = typeof freq === 'function';
  const set = (f) => {
    const w = TAU * Math.min(sr * 0.45, Math.max(10, f)) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
  };
  if (!fn) set(freq);
  for (let i = 0; i < b.length; i++) {
    if (fn && (i & 31) === 0) set(freq(i / sr));
    const x = b[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; b[i] = y;
  }
  return b;
}

// 減衰する正弦。f1 を与えると周波数が f → f1 へ(時定数 glide 秒)
export function ping(sec, f, tau, { f1 = f, glide = 0.03, attack = 0.001, phase = 0, sr = SR } = {}) {
  const b = buf(sec, sr);
  let p = phase;
  for (let i = 0; i < b.length; i++) {
    const t = i / sr;
    p += TAU * (f1 + (f - f1) * Math.exp(-t / glide)) / sr;
    b[i] = Math.sin(p) * Math.exp(-t / tau) * Math.min(1, t / attack);
  }
  return b;
}
// 金属・ガラス・木: 部分音 [倍率, 音量, 時定数] の重ね
export function modal(sec, f, parts, sr = SR) {
  const out = buf(sec, sr);
  for (const [r, g, tau] of parts) if (f * r < sr * 0.45) mix(out, ping(sec, f * r, tau, { sr }), 0, g, sr);
  return out;
}

export function peak(b) { let p = 0; for (const v of b) { const a = Math.abs(v); if (a > p) p = a; } return p; }
// いちばん大きい win 秒の RMS
export function loudRms(b, win = 0.1, sr = SR) {
  const n = Math.min(b.length, Math.round(win * sr));
  let sum = 0, best = 0;
  for (let i = 0; i < b.length; i++) {
    sum += b[i] * b[i];
    if (i >= n) sum -= b[i - n] * b[i - n];
    if (i >= n - 1 && sum > best) best = sum;
  }
  return Math.sqrt(best / n);
}
export const db = (x) => 20 * Math.log10(Math.max(1e-9, x));
export const undb = (d) => Math.pow(10, d / 20);
// 音量をそろえる: 大きい所の RMS を target dB に。ピークは ceil を超えない(超える分はやわらかく丸める)
export function level(b, target, ceil = 0.89, sr = SR) {
  const r = loudRms(b, 0.1, sr);
  if (r < 1e-7) return b;
  const g = undb(target) / r, knee = ceil * 0.7;
  for (let i = 0; i < b.length; i++) {
    const v = b[i] * g, a = Math.abs(v);
    b[i] = a <= knee ? v : Math.sign(v) * (knee + (ceil - knee) * Math.tanh((a - knee) / (ceil - knee)));
  }
  return b;
}
// 頭の無音を落とす
export function trimHead(b, th = 0.004, keep = 0.002, sr = SR) {
  const p = peak(b) * th;
  let i = 0;
  while (i < b.length - 1 && Math.abs(b[i]) <= p) i++;
  i = Math.max(0, i - Math.round(keep * sr));
  return i ? b.slice(i) : b;
}
// ループ用: 末尾の xf 秒を頭に重ねて、つなぎ目をなくす(定パワー)
export function seamless(b, xf = 0.5, sr = SR) {
  const n = Math.round(xf * sr), len = b.length - n, out = b.slice(0, len);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    out[i] = b[i] * Math.sin(k * Math.PI / 2) + b[len + i] * Math.cos(k * Math.PI / 2);
  }
  return out;
}
