// 魚の形。種類は下の表で決まる(座標は前 +Z、単位は水槽の単位)
import * as THREE from '../../../vendor/three.min.js';
import { Builder, PART, curve } from './geom.js';

const S = [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1];
const prof = v => curve(S.map((s, i) => [s, v[i]]));
const DEG = Math.PI / 180;

export const FISH = {
  wakin: {
    nose: 0.66, len: 1.02, round: 0.13,
    w: [.105, .145, .178, .182, .164, .122, .072, .046, .032],
    top: [.075, .12, .158, .17, .155, .118, .078, .058, .05],
    bot: [.08, .125, .16, .17, .15, .11, .068, .05, .045],
    eye: { s: 0.13, r: 0.052, out: 0.86, y: 0.045 },
    tail: { len: 0.57, up: [-1, 40], low: [16, 64], fork: 0.55, rise: 0.09, ruffle: 0.016 },
    pec: { s: 0.3, len: 0.3, from: 45, to: 96 },
    dorsal: { a: 0.36, b: 0.7, h: 0.11 },
    vent: { s: 0.56, len: 0.17 },
  },
  ryukin: {
    nose: 0.56, len: 0.84, round: 0.12,
    w: [.07, .118, .182, .248, .255, .212, .122, .07, .045],
    top: [.065, .13, .215, .30, .29, .215, .125, .08, .062],
    bot: [.07, .125, .19, .25, .245, .18, .1, .065, .05],
    eye: { s: 0.15, r: 0.06, out: 0.88, y: 0.04 },
    tail: { len: 1.05, up: [-3, 44], low: [20, 74], fork: 0.25, rise: 0.16, ruffle: 0.05 },
    pec: { s: 0.33, len: 0.33, from: 48, to: 100 },
    dorsal: { a: 0.32, b: 0.74, h: 0.22 },
    vent: { s: 0.62, len: 0.3 },
  },
  demekin: {
    nose: 0.55, len: 0.86, round: 0.13,
    w: [.1, .148, .18, .226, .232, .188, .11, .064, .042],
    top: [.075, .125, .18, .25, .248, .19, .115, .075, .058],
    bot: [.075, .125, .18, .23, .22, .165, .095, .062, .048],
    eye: { s: 0.17, r: 0.118, out: 1.3, y: 0.065, pop: true },
    tail: { len: 0.66, up: [-2, 42], low: [18, 66], fork: 0.38, rise: 0.12, ruffle: 0.035 },
    pec: { s: 0.38, len: 0.29, from: 50, to: 102 },
    dorsal: { a: 0.36, b: 0.74, h: 0.19 },
    vent: { s: 0.62, len: 0.22 },
  },
  tsuki: {
    nose: 0.62, len: 0.95, round: 0.13,
    w: [.095, .142, .195, .218, .198, .148, .086, .052, .036],
    top: [.072, .125, .185, .225, .205, .152, .095, .068, .056],
    bot: [.076, .125, .175, .205, .19, .135, .08, .056, .048],
    eye: { s: 0.135, r: 0.055, out: 0.87, y: 0.045 },
    tail: { len: 0.7, up: [-2, 40], low: [15, 62], fork: 0.48, rise: 0.1, ruffle: 0.028 },
    pec: { s: 0.3, len: 0.31, from: 45, to: 96 },
    dorsal: { a: 0.32, b: 0.7, h: 0.2 },
    vent: { s: 0.58, len: 0.22 },
  },
  medaka: {
    // まっすぐ細い紡錘形。頭は体と同じ幅で、目が左右に張り出す
    nose: 0.22, len: 0.36, round: 0.16,
    w: [.026, .033, .039, .041, .039, .032, .022, .016, .012],
    top: [.016, .025, .031, .034, .033, .028, .022, .019, .018],
    bot: [.02, .03, .038, .042, .037, .028, .02, .017, .016],
    eye: { s: 0.13, r: 0.025, out: 1.08, y: 0.01 },
    tail: { len: 0.1, up: [-27, 27], low: null, fork: 0.0, rise: 0.0, ruffle: 0.002 },
    pec: { s: 0.34, len: 0.065, from: 40, to: 80 },
    dorsal: { a: 0.7, b: 0.82, h: 0.028 },
    vent: { s: 0.58, len: 0.035 },
  },
  shubunkin: {
    nose: 0.62, len: 0.98, round: 0.13,
    w: [.085, .125, .158, .17, .155, .115, .066, .042, .03],
    top: [.07, .115, .15, .165, .15, .112, .072, .052, .045],
    bot: [.072, .118, .148, .155, .136, .098, .062, .046, .04],
    eye: { s: 0.135, r: 0.05, out: 0.86, y: 0.042 },
    tail: { len: 0.92, up: [-2, 24], low: [7, 36], fork: 0.78, rise: 0.07, ruffle: 0.03 },
    pec: { s: 0.3, len: 0.32, from: 34, to: 76 },
    dorsal: { a: 0.34, b: 0.72, h: 0.19 },
    vent: { s: 0.57, len: 0.3 },
  },
  ranchu: {
    // 背びれの無い小判形。頭の肉瘤
    nose: 0.56, len: 0.98, round: 0.2,
    w: [.205, .27, .308, .318, .318, .308, .255, .158, .082],
    top: [.13, .175, .215, .25, .255, .235, .175, .105, .08],
    bot: [.12, .17, .22, .255, .25, .21, .13, .08, .062],
    eye: { s: 0.135, r: 0.058, out: 1.27, y: 0.045 },
    tail: { len: 0.45, up: [8, 62], low: [34, 92], fork: 0.3, rise: 0.12, ruffle: 0.03 },
    pec: { s: 0.34, len: 0.28, from: 55, to: 110 },
    dorsal: null,
    vent: { s: 0.66, len: 0.17 },
    wen: true,
  },
  chobi: {
    nose: 0.52, len: 0.82, round: 0.13,
    w: [.095, .14, .175, .218, .222, .18, .105, .062, .042],
    top: [.072, .12, .175, .24, .238, .182, .11, .072, .056],
    bot: [.072, .12, .172, .215, .205, .155, .09, .06, .046],
    eye: { s: 0.17, r: 0.1, out: 1.28, y: 0.062, pop: true },
    tail: { len: 0.82, butterfly: true, rise: 0.08, ruffle: 0.03 },
    pec: { s: 0.38, len: 0.27, from: 50, to: 100 },
    dorsal: { a: 0.34, b: 0.72, h: 0.2 },
    vent: { s: 0.62, len: 0.2 },
  },
  tosakin: {
    nose: 0.54, len: 0.82, round: 0.12,
    w: [.065, .11, .17, .235, .245, .205, .12, .075, .052],
    top: [.06, .12, .19, .26, .255, .195, .12, .08, .062],
    bot: [.065, .115, .175, .23, .225, .168, .095, .065, .05],
    eye: { s: 0.15, r: 0.055, out: 0.88, y: 0.04 },
    tail: { len: 0.86, skirt: true, rise: 0.06, ruffle: 0.065 },
    pec: { s: 0.33, len: 0.27, from: 50, to: 102 },
    dorsal: { a: 0.3, b: 0.7, h: 0.18 },
    vent: { s: 0.6, len: 0.22 },
  },
  haze: {
    nose: 0.45, len: 0.8, round: 0.12,
    w: [.11, .15, .158, .128, .105, .08, .052, .036, .028],
    top: [.045, .082, .105, .1, .088, .072, .054, .046, .042],
    bot: [.04, .068, .085, .085, .074, .06, .046, .04, .036],
    eye: { s: 0.13, r: 0.047, out: 0.5, y: 0.085, up: true },
    tail: { len: 0.22, up: [-28, 28], low: null, fork: 0.0, rise: 0.0, ruffle: 0.008 },
    pec: { s: 0.3, len: 0.33, from: 40, to: 112 },
    dorsal: { a: 0.3, b: 0.52, h: 0.12 },
    vent: { s: 0.34, len: 0.14 },
  },
  upa: {
    nose: 0.42, len: 0.82, round: 0.14,
    w: [.15, .2, .2, .135, .12, .105, .066, .042, .018],
    top: [.05, .09, .105, .09, .088, .072, .05, .036, .02],
    bot: [.045, .075, .085, .08, .076, .062, .044, .03, .018],
    eye: { s: 0.12, r: 0.027, out: 0.72, y: 0.07, up: true },
    tail: null, pec: null, dorsal: null, vent: null,
    extra: 'upa',
  },
  otama: {
    nose: 0.12, len: 0.28, round: 0.22,
    w: [.062, .078, .082, .068, .036, .022, .016, .011, .006],
    top: [.04, .058, .064, .052, .028, .02, .015, .011, .007],
    bot: [.035, .05, .056, .046, .024, .018, .013, .01, .006],
    eye: { s: 0.17, r: 0.018, out: 0.82, y: 0.035 },
    tail: { len: 0.13, up: [-15, 15], low: null, fork: -0.4, rise: 0.0, ruffle: 0.012 },
    pec: null, dorsal: null, vent: null,
  },
  nushi: {
    nose: 2.35, len: 4.3, round: 0.1,
    w: [.25, .36, .47, .54, .52, .42, .27, .17, .12],
    top: [.17, .28, .39, .46, .44, .35, .24, .18, .15],
    bot: [.18, .27, .37, .42, .4, .31, .2, .15, .12],
    eye: { s: 0.11, r: 0.1, out: 0.9, y: 0.12 },
    tail: { len: 1.45, up: [-2, 34], low: [12, 54], fork: 0.45, rise: 0.22, ruffle: 0.07 },
    pec: { s: 0.27, len: 1.05, from: 40, to: 98 },
    dorsal: { a: 0.38, b: 0.74, h: 0.17 },
    vent: { s: 0.62, len: 0.6 },
    barbels: 'koi',
  },
  hakuko: {
    // 白狐: 細身。尾は狐のように太い(brush)
    nose: 0.6, len: 0.94, round: 0.13,
    w: [.082, .128, .164, .17, .152, .112, .072, .052, .042],
    top: [.062, .108, .146, .16, .145, .112, .08, .065, .056],
    bot: [.068, .11, .144, .154, .136, .102, .07, .055, .048],
    eye: { s: 0.135, r: 0.05, out: 0.88, y: 0.045 },
    tail: { len: 0.72, brush: true, rise: 0.09, ruffle: 0.022 },
    pec: { s: 0.3, len: 0.34, from: 40, to: 92 },
    dorsal: { a: 0.34, b: 0.68, h: 0.15 },
    vent: { s: 0.57, len: 0.26 },
  },
  ayu: {
    // 鮎: 流線形。すっと細い尾の付け根と、深く切れた尾
    nose: 0.66, len: 1.06, round: 0.15,
    w: [.062, .096, .121, .126, .116, .092, .06, .036, .027],
    top: [.04, .072, .1, .11, .102, .083, .058, .042, .036],
    bot: [.048, .08, .106, .114, .102, .08, .052, .037, .032],
    eye: { s: 0.11, r: 0.035, out: 0.86, y: 0.028 },
    tail: { len: 0.3, up: [-1, 36], low: [6, 40], fork: 0.85, rise: 0.02, ruffle: 0.004 },
    pec: { s: 0.25, len: 0.2, from: 32, to: 68 },
    dorsal: { a: 0.36, b: 0.56, h: 0.11 },
    vent: { s: 0.52, len: 0.13 },
    adipose: true,
  },
  hone: {
    // 骨金魚: 琉金の形。尾は長い薄絹(破れはシェーダー)
    nose: 0.56, len: 0.84, round: 0.12,
    w: [.07, .118, .18, .24, .245, .205, .118, .07, .045],
    top: [.065, .128, .205, .28, .272, .202, .12, .078, .06],
    bot: [.07, .122, .182, .238, .232, .172, .096, .064, .048],
    eye: { s: 0.15, r: 0.064, out: 0.9, y: 0.042 },
    tail: { len: 1.12, up: [-3, 42], low: [18, 72], fork: 0.45, rise: 0.15, ruffle: 0.075 },
    pec: { s: 0.33, len: 0.38, from: 48, to: 100 },
    dorsal: { a: 0.32, b: 0.74, h: 0.24 },
    vent: { s: 0.62, len: 0.34 },
  },
  onibi: {
    // 鬼火めだか: 尾が炎
    nose: 0.22, len: 0.36, round: 0.2,
    w: [.032, .043, .051, .052, .046, .034, .022, .015, .01],
    top: [.022, .034, .042, .044, .04, .031, .022, .017, .015],
    bot: [.024, .036, .045, .048, .04, .029, .02, .015, .012],
    eye: { s: 0.14, r: 0.024, out: 1.02, y: 0.016 },
    tail: { len: 0.2, up: [-30, 30], low: null, fork: 0.0, rise: 0.02, ruffle: 0.02 },
    pec: { s: 0.34, len: 0.1, from: 38, to: 80 },
    dorsal: null, vent: null, flame: true,
  },
  dojo: {
    // 細長い体に口ひげ
    nose: 0.64, len: 1.14, round: 0.1,
    w: [.052, .068, .076, .077, .074, .068, .055, .044, .032],
    top: [.035, .052, .064, .068, .066, .062, .056, .052, .044],
    bot: [.035, .05, .06, .064, .062, .058, .052, .048, .042],
    eye: { s: 0.085, r: 0.022, out: 0.8, y: 0.045 },
    tail: { len: 0.19, up: [-24, 24], low: null, fork: -0.3, rise: 0.0, ruffle: 0.008 },
    pec: { s: 0.2, len: 0.13, from: 48, to: 98 },
    dorsal: { a: 0.56, b: 0.68, h: 0.06 },
    vent: { s: 0.6, len: 0.07 },
    barbels: 'dojo',
  },
  namazu: {
    nose: 0.86, len: 1.68, round: 0.07,
    w: [.235, .295, .31, .25, .172, .12, .072, .044, .022],
    top: [.04, .082, .128, .15, .135, .112, .085, .066, .045],
    bot: [.05, .08, .11, .13, .125, .105, .08, .062, .042],
    eye: { s: 0.085, r: 0.036, out: 0.68, y: 0.072 },
    tail: { len: 0.3, up: [-24, 26], low: null, fork: -0.2, rise: 0.0, ruffle: 0.012 },
    pec: { s: 0.22, len: 0.3, from: 55, to: 110 },
    dorsal: { a: 0.33, b: 0.42, h: 0.11 },
    vent: { s: 0.4, len: 0.14 },
    anal: true, barbels: true,
  },
};

// ---- 昼の縁日の金魚 ----
// 日の金魚: 月の金魚の昼版。尾は、まるくひらく
FISH.hinata = { ...FISH.tsuki, tail: { len: 0.66, up: [-2, 48], low: [18, 72], fork: 0.28, rise: 0.1, ruffle: 0.03 } };
// 昼の丸い体は、角が見えないように細かく割る
// 丹頂: ほどよく丸い体。頭がまるい
FISH.tancho = {
  nose: 0.58, len: 0.92, round: 0.17,
  w: [.11, .165, .205, .222, .215, .175, .105, .064, .046],
  top: [.085, .14, .19, .225, .215, .165, .108, .074, .06],
  bot: [.085, .135, .18, .205, .192, .14, .088, .062, .05],
  eye: { s: 0.15, r: 0.052, out: 0.86, y: 0.04 },
  tail: { len: 0.72, up: [-2, 40], low: [16, 62], fork: 0.45, rise: 0.11, ruffle: 0.035 },
  pec: { s: 0.33, len: 0.28, from: 48, to: 98 },
  dorsal: { a: 0.36, b: 0.72, h: 0.16 },
  vent: { s: 0.6, len: 0.2 },
};
// 青文魚: 丸い体に高い背びれ、長めの尾
FISH.seibun = {
  nose: 0.56, len: 0.86, round: 0.15,
  w: [.1, .155, .215, .262, .265, .22, .13, .076, .05],
  top: [.08, .14, .205, .262, .258, .2, .12, .08, .064],
  bot: [.08, .135, .192, .235, .228, .17, .1, .066, .052],
  eye: { s: 0.15, r: 0.055, out: 0.88, y: 0.04 },
  tail: { len: 0.9, up: [-3, 34], low: [14, 58], fork: 0.62, rise: 0.12, ruffle: 0.035 },
  pec: { s: 0.33, len: 0.3, from: 46, to: 98 },
  dorsal: { a: 0.3, b: 0.74, h: 0.25 },
  vent: { s: 0.62, len: 0.24 },
};
// ピンポンパール: まんまるの体に、とがった小さな口先と小さな尾
FISH.pinpon = {
  nose: 0.45, len: 0.72, round: 0.3,
  w: [.13, .21, .3, .372, .382, .33, .2, .085, .048],
  top: [.11, .18, .265, .33, .335, .28, .17, .08, .055],
  bot: [.11, .175, .255, .31, .31, .255, .15, .07, .05],
  eye: { s: 0.13, r: 0.048, out: 0.9, y: 0.045 },
  tail: { len: 0.3, up: [2, 44], low: [18, 62], fork: 0.35, rise: 0.08, ruffle: 0.015 },
  pec: { s: 0.34, len: 0.17, from: 52, to: 104 },
  dorsal: { a: 0.42, b: 0.68, h: 0.08 },
  vent: { s: 0.68, len: 0.09 },
};

for (const k of ['hinata', 'tancho', 'seibun', 'pinpon']) FISH[k].smooth = 1.7;

// 夜の主の黒い竜: 長いひげ、たてがみ、角
FISH.nushi_ryu = {
  ...FISH.nushi,
  pec: { s: 0.27, len: 1.3, from: 34, to: 100 },
  dorsal: { a: 0.3, b: 0.86, h: 0.3 },
  barbels: 'ryu', mane: true,
};

export function buildFish(kind, { eyeScale = 1, q = 1, shape } = {}) {
  const F = shape ?? FISH[kind];
  const W = prof(F.w), T = prof(F.top), B = prof(F.bot);
  const round = s => Math.sqrt(Math.max(0, 1 - (1 - Math.min(s / F.round, 1)) ** 2));
  const w = s => W(s) * round(s), top = s => T(s) * round(s), bot = s => B(s) * round(s);
  const zAt = s => F.nose - s * F.len;

  const body = new Builder(q);
  // 輪切りと円周の数。円周は 4 の倍数にして、いちばん幅のある点が欠けないようにする
  const more = F.smooth ?? (F.wen ? 1.7 : 1);
  const N = Math.max(9, Math.round(30 * q * more)), M = Math.max(8, Math.round(20 * q * more / 4) * 4);
  const rings = [], ss = [], puff = [];
  // らんちゅうの肉瘤: 頭の面を大きなふくらみで盛り上げる。丸い山どうしが谷でつながる
  // [s, 左右(幅に対する比), 上下(高さに対する比), 半径]
  const LUMPS = [[0.065, 0, 0.62, 0.105], [0.115, -1, 0.35, 0.115], [0.115, 1, 0.35, 0.115], [0.215, -0.55, 0.92, 0.108], [0.215, 0.55, 0.92, 0.108]];
  const wen = (x, y, z) => {
    let h = 0;
    for (const [s0, side, up, r] of LUMPS) {
      const d2 = ((x - side * w(s0)) ** 2 + (y - up * top(s0)) ** 2 + (z - zAt(s0)) ** 2) / (r * r);
      if (d2 < 1) h = Math.max(h, Math.sqrt(1.04 - d2));
    }
    return Math.min(1, h);
  };
  for (let i = 1; i <= N; i++) {
    const s = Math.pow(i / N, 1.35), ring = [];
    ss.push(s);
    for (let j = 0; j < M; j++) {
      const a = j / M * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const e = 0.92; // 1 で楕円。少し小さくして丸みを足す
      let x = Math.sign(c) * Math.pow(Math.abs(c), e) * w(s), y = Math.sign(sn) * Math.pow(Math.abs(sn), e) * (sn > 0 ? top(s) : bot(s));
      if (F.wen) {
        const h = wen(x, y, zAt(s)), l = Math.hypot(x, y) || 1;
        puff.push(h);
        x += x / l * h * 0.07; y += Math.max(y, 0) / l * h * 0.095;
      }
      ring.push([x, y, zAt(s)]);
    }
    rings.push(ring);
  }
  body.closed(rings, [0, 0, F.nose], [0, 0, zAt(1) - 0.03], (i, j) => {
    const s = i < 0 ? 0 : i >= N ? 1 : ss[i];
    // うろこの座標: 長さ方向 / 背(0)からの周りの長さ
    let a = j / M * Math.PI * 2 - Math.PI / 2;
    if (a > Math.PI) a -= Math.PI * 2;
    return { fx: [PART.BODY, i >= 0 && i < N ? puff[i * M + j] ?? 0 : 0, 0, 0], uv: [s * F.len, a * (w(s) + top(s)) * 0.5], aux: s };
  });

  // 目
  const E = F.eye, r = E.r * (E.pop ? Math.min(eyeScale, 1.12) : eyeScale);
  for (const side of [-1, 1]) {
    const x = side * w(E.s) * E.out, c = [x, E.y, zAt(E.s)];
    if (E.pop) {
      // 出目の土台(体の色)
      body.ball([side * w(E.s) * 0.9, E.y - 0.012, zAt(E.s) - 0.01], [r * 0.95, r * 0.7, r * 0.95], null, [PART.BODY, 0, side, 0]);
      body.ball(c, [r, r, r], null, [PART.EYE, 0, side, 0], [side * 0.62, 0.72, 0.34], 14, 18);
    } else {
      // デフォルメは目が大きいので、角ばらないように細かさを保つ
      const k = shape ? Math.max(1, 0.85 / q) : 1;
      body.ball(c, [r, r * 0.92, r], null, [PART.EYE, 0, side, 0], E.up ? [side * 0.3, 0.92, 0.22] : [side * 0.72, 0.68, 0.2], Math.round(12 * k), Math.round(14 * k));
    }
  }

  if (F.barbels === 'ryu') {
    for (const side of [-1, 1]) {
      // 長いひげ 2 本と短いひげ
      for (const [s0, pts, r, ph] of [
        [0.04, [[0.4, 0.05, 0.35], [0.95, 0.1, -0.1], [1.12, 0.12, -0.9], [0.95, 0.14, -1.75]], 0.05, 0],
        [0.01, [[0.2, -0.02, 0.22], [0.5, -0.04, 0.12], [0.68, -0.05, -0.28]], 0.03, 2]]) {
        const z = zAt(s0), x = side * w(s0) * 0.8;
        body.tube([[x, 0, z], ...pts.map(([dx, dy, dz]) => [x + side * dx, dy, z + dz])],
          t => r * (1 - t) + 0.006, t => r * 0.8 * (1 - t) + 0.005, 26, 7, t => [PART.BARBEL, t, side, ph]);
      }
      // 角: 目の後ろから後ろへ反る。枝が 1 本
      const z = zAt(0.16), x = side * w(0.16) * 0.55, y = top(0.16) * 0.8;
      body.tube([[x, y, z], [x + side * 0.16, y + 0.16, z - 0.2], [x + side * 0.24, y + 0.2, z - 0.55], [x + side * 0.22, y + 0.26, z - 0.85]],
        t => 0.06 * (1 - t) + 0.008, t => 0.055 * (1 - t) + 0.008, 14, 8, () => [PART.SKIN, 0, side, 0]);
      body.tube([[x + side * 0.2, y + 0.19, z - 0.36], [x + side * 0.4, y + 0.22, z - 0.46], [x + side * 0.52, y + 0.24, z - 0.68]],
        t => 0.032 * (1 - t) + 0.006, t => 0.03 * (1 - t) + 0.006, 9, 7, () => [PART.SKIN, 0, side, 0]);
    }
  } else if (F.barbels === 'koi') {
    for (const side of [-1, 1]) for (const [s, len, r] of [[0.055, 0.62, 0.038], [0.02, 0.3, 0.026]]) {
      const z = zAt(s), x = side * w(s) * 0.8;
      body.tube([[x, -0.03, z], [x + side * len * 0.45, -0.05, z + len * 0.16], [x + side * len * 0.7, -0.08, z - len * 0.45]],
        t => r * (1 - t) + 0.008, t => r * 0.8 * (1 - t) + 0.006, 12, 7, t => [PART.BARBEL, t, side, s * 9]);
    }
  } else if (F.barbels === 'dojo') {
    for (const side of [-1, 1]) [[0.01, 0.09, 0.08], [0.03, 0.115, 0.0], [0.055, 0.085, -0.05]].forEach(([s0, dx, dz], k) => {
      const z = zAt(s0), x = side * w(s0) * 0.75;
      body.tube([[x, -0.01, z], [x + side * dx * 0.6, -0.02, z + dz * 0.8 + 0.02], [x + side * dx, -0.04, z + dz]],
        t => 0.011 * (1 - t) + 0.004, t => 0.009 * (1 - t) + 0.003, 6, 5, t => [PART.BARBEL, t * 0.6, side, k]);
    });
  } else if (F.barbels) {
    for (const side of [-1, 1]) {
      const z = zAt(0.035), x = side * w(0.035) * 0.8;
      body.tube([[x, 0.01, z], [side * 0.42, 0.03, z + 0.1], [side * 0.62, 0.0, z - 0.16], [side * 0.68, -0.04, z - 0.52]],
        t => 0.019 * (1 - t) + 0.005, t => 0.015 * (1 - t) + 0.004, 18, 6, t => [PART.BARBEL, t, side, 0]);
      body.tube([[side * 0.11, -0.03, F.nose - 0.05], [side * 0.22, -0.05, F.nose + 0.08], [side * 0.34, -0.08, F.nose + 0.02]],
        t => 0.012 * (1 - t) + 0.004, t => 0.01 * (1 - t) + 0.003, 10, 5, t => [PART.BARBEL, t, side, 2]);
    }
  }

  // ---- ひれ。描く順は下 → 上 ----
  const fins = new Builder(q);
  const tz = zAt(0.95), TL = F.tail;
  // 頂点ごとの「しなり」を書き直す(根もとから先へが u の向きのひれ用)
  const flexAlongU = (from, k = 1) => { for (let v = from; v < fins.count; v++) fins.fx[v * 4 + 1] = fins.uv[v * 2] * k; };
  if (TL?.brush) {
    // 狐の尾: ふっくら太い筒と、まわりの毛ばだち
    const z0 = zAt(0.93), L = TL.len;
    const axis = t => [0.2 * t * t - 0.05 * Math.sin(t * 3.1), TL.rise * Math.sin(t * 1.9), z0 - L * t + 0.07 * t * t];
    const rad = t => 0.028 * (1 - t) + 0.112 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 1.15))), 1.15) * (1 - 0.14 * t)
      * (0.9 + 0.16 * Math.abs(Math.sin(t * 17))) + 0.006;
    body.tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(axis), rad, t => rad(t) * 0.55, 20, 16, t => [PART.TAIL, t, 0, 0]);
    // 毛の房: 筒の左右から、先へ向かって流れる三角の房を重ねる
    for (const side of [-1, 1]) for (let k = 0; k < 6; k++) {
      const t0 = 0.16 + k * 0.13, big = 0.6 + 0.4 * Math.sin(Math.PI * (k + 1) / 7.5);
      fins.sheet(10, 5, (u, v) => {
        const t = Math.min(1, t0 + u * 0.15 * (1 - v) + v * 0.24), a = axis(t);
        const out = rad(Math.min(1, t0 + u * 0.14)) * 0.82 + v * 0.14 * big;
        return [a[0] + side * out * (1 - 0.2 * v), a[1] + 0.012, a[2]];
      }, PART.TAIL, side, 0, 1);
      const n = (fins.count) - (11 * 6);
      for (let v = n; v < fins.count; v++) fins.fx[v * 4 + 1] = Math.min(1, t0 + fins.uv[v * 2 + 1] * 0.2 + 0.06);
    }
    // 先の毛先
    for (const dx of [-0.6, 0, 0.6]) {
      const from = fins.count;
      fins.sheet(10, 6, (u, v) => {
        const e = axis(0.92), d = axis(1), a = Math.atan2(e[0] - d[0], e[2] - d[2]) - dx * 0.55;
        const len = dx ? 0.15 : 0.22, w = 0.04 * (1 - v) * (u - 0.5) * 2;
        return [e[0] - Math.sin(a) * len * v + Math.cos(a) * w, e[1] + 0.014, e[2] - Math.cos(a) * len * v - Math.sin(a) * w];
      }, PART.TAIL, 0, 0, 1);
    }
    // 狐の耳
    for (const side of [-1, 1]) {
      const s = 0.25, z = zAt(s), x = side * w(s) * 0.55, y = top(s) * 0.92;
      body.paddle([[x, y - 0.02, z], [x + side * 0.035, y + 0.05, z - 0.045], [x + side * 0.075, y + 0.09, z - 0.12]],
        t => 0.045 * (1 - t) + 0.003, t => 0.014 * (1 - t) + 0.003, 8, 8, t => [PART.SKIN, t, side, 0]);
    }
  }
  if (F.adipose) fins.sheet(10, 4, (u, v) => {       // 鮎のあぶらびれ
    const s = 0.75 + 0.07 * u;
    return [0.025 * v, top(s) * 0.9 + 0.045 * v, zAt(s) - 0.05 * v];
  }, PART.DORSAL, 1, 0.8, 0.5);
  if (F.mane) for (const side of [-1, 1]) {
    // たてがみ: 首から背へ、後ろへなびく房
    fins.sheet(34, 8, (u, v) => {
      const s = 0.14 + 0.42 * u;
      const tuft = Math.pow(Math.abs(Math.sin(u * 17 + side * 0.6)), 0.6);
      const len = (0.62 - 0.28 * u) * (0.35 + 0.65 * tuft);
      return [side * (w(s) * (0.62 + 0.1 * v) + len * v * 0.55), top(s) * 0.66 + 0.1 * v, zAt(s) - len * v * 0.95];
    }, PART.DORSAL, side, side * 1.7, 1);
  }
  if (F.flame) for (let k = -1; k <= 1; k++) {
    // 炎の舌: 尾の先へ 3 本
    fins.sheet(10, 14, (u, v) => {
      const L = k ? 0.24 : 0.36, wd = 0.062 * Math.pow(1 - v, 0.8) * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, v + 0.15)));
      return [k * 0.035 * (1 + v) + (u - 0.5) * 2 * wd, 0.012 + 0.05 * v + k * 0.004, zAt(0.82) - v * L];
    }, PART.TAIL, k || 1, k * 2.1, 1);
  }
  const lobe = (side, ang, lower) => {
    const len = TL.len * (lower ? 0.82 : 1);
    fins.sheet(16, 16, (u, v) => {
      // u: 内側 0 → 外側 1
      const round_ = Math.pow(Math.sin(Math.PI * (0.1 + 0.82 * u)), 0.55);
      const R = len * (TL.fork >= 0
        ? (0.66 + 0.34 * round_) * (1 - TL.fork * 0.55 * (1 - u) ** 1.6)
        : 0.8 + 0.2 * round_)
        + TL.ruffle * 0.6 * Math.sin(u * 17 + side);
      const a = (ang[0] + (ang[1] - ang[0]) * u) * DEG * (0.35 + 0.65 * Math.pow(v, 0.7));
      const rootX = side * (-0.006 + 0.03 * u);
      const x = rootX + side * Math.sin(a) * R * v;
      const z = tz - Math.cos(a) * R * v;
      const rootY = (lower ? -1 : 1) * F.top[7] * 0.35 * (1 - u * 0.6);
      const y = rootY + (lower ? -0.45 : 1) * TL.rise * Math.sin(v * 2.4) * (1 - 0.35 * u)
        + TL.ruffle * v * v * Math.sin(u * 13 + v * 3 + side * 1.7);
      return [x, y, z];
    }, PART.TAIL, side, side * 0.5 + (lower ? 0.9 : 0));
  };
  // 腹びれ
  const vs = F.vent?.s;
  if (F.vent) for (const side of [-1, 1]) {
    fins.sheet(6, 6, (u, v) => {
      const a = (18 + 52 * u) * DEG, R = F.vent.len * (0.6 + 0.4 * Math.sin(Math.PI * (0.15 + 0.7 * u)));
      return [side * (w(vs) * 0.55 + Math.sin(a) * R * v), -bot(vs) * 0.8 - 0.3 * R * v, zAt(vs) - u * 0.05 - Math.cos(a) * R * v];
    }, PART.VENTRAL, side, side);
  }
  if (F.anal) {
    fins.sheet(30, 4, (u, v) => {
      const s = 0.46 + 0.52 * u, z = zAt(s);
      return [v * 0.075 * (1 - u * 0.3), -bot(s) * 0.8 - 0.1 * v * Math.min(1, u * 4), z - 0.07 * v];
    }, PART.DORSAL, 1, 1.3, 0.7);
    // 真上から見えるように、左右に細いへりを出す
    for (const side of [-1, 1]) fins.sheet(30, 3, (u, v) => {
      const s = 0.45 + 0.53 * u;
      return [side * (w(s) * 0.7 + v * 0.085 * Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * u)), 0.5)), -bot(s) * 0.5, zAt(s) - 0.05 * v];
    }, PART.DORSAL, side, side * 1.3, 0.6);
  }
  if (TL?.low) for (const side of [-1, 1]) lobe(side, TL.low, true);
  // 胸びれ
  const P = F.pec;
  if (P) for (const side of [-1, 1]) {
    fins.sheet(10, 8, (u, v) => {
      const a = (P.from + (P.to - P.from) * u) * DEG;
      const R = P.len * (0.62 + 0.38 * Math.pow(Math.sin(Math.PI * (0.12 + 0.76 * u)), 0.6)) * (1 - 0.18 * u);
      const s = P.s + 0.07 * (1 - u) * 0.6;
      return [side * (w(s) * 0.84 + Math.sin(a) * R * v), -bot(s) * 0.35 - 0.035 * v + 0.02 * Math.sin(v * 3), zAt(s) - Math.cos(a) * R * v];
    }, PART.PECTORAL, side, side * 0.8);
  }
  if (TL?.up) for (const side of [-1, 1]) lobe(side, TL.up, false);
  const bump = (u, c, q) => Math.exp(-(((u - c) / q) ** 2));
  // 蝶尾: 上から見て蝶の羽。前ばねと後ばねの 2 つのふくらみ
  if (TL?.butterfly) for (const side of [-1, 1]) {
    fins.sheet(22, 14, (u, v) => {
      const a = (4 + 122 * u) * DEG * (0.5 + 0.5 * Math.pow(v, 0.6));
      const R = TL.len * (0.5 + 0.5 * Math.max(bump(u, 0.24, 0.25), 0.9 * bump(u, 0.8, 0.22))) * (1 - 0.3 * bump(u, 0, 0.08));
      return [side * (0.012 + Math.sin(a) * R * v), TL.rise * Math.sin(v * 2.2) + TL.ruffle * v * v * Math.sin(u * 15 + side),
        tz + 0.02 * u - Math.cos(a) * R * v];
    }, PART.TAIL, side, side * 0.6, 0.8);
  }
  // 土佐金: 扇をいっぱいに開き、前の角が反り返って波うつ
  if (TL?.skirt) for (const side of [-1, 1]) {
    fins.sheet(30, 18, (u, v) => {
      const a = (-3 + 138 * u) * DEG * (0.42 + 0.58 * Math.pow(v, 0.6));
      const R = TL.len * (0.72 + 0.28 * Math.sin(Math.PI * (0.18 + 0.66 * u))) + 0.03 * Math.sin(u * 23);
      const k = Math.pow(Math.max(0, (u - 0.45) / 0.55), 1.4) * Math.pow(Math.max(0, (v - 0.55) / 0.45), 1.2);
      const x = side * (0.008 + Math.sin(a) * R * v) * (1 - 0.2 * k);
      const z = tz - Math.cos(a) * R * v + k * TL.len * 0.62;
      const y = TL.rise * Math.sin(v * 2.6) + k * 0.3 + TL.ruffle * v * v * v * Math.sin(u * 27 + side * 2);
      return [x, y, z];
    }, PART.TAIL, side, side * 0.5, 0.85);
  }
  // 背びれ: 高く立てて、先を少し後ろと横へ寝かせる
  const D = F.dorsal;
  if (D) fins.sheet(18, 7, (u, v) => {
    const s = D.a + (D.b - D.a) * u;
    const h = D.h * Math.pow(Math.sin(Math.PI * (0.1 + 0.8 * Math.pow(u, 0.7))), 0.7);
    return [0.2 * h * v * v, top(s) * 0.93 + h * v * (1 - 0.3 * v), zAt(s) - h * v * v * 1.1];
  }, PART.DORSAL, 1, 0.4, 0.75);

  if (F.extra === 'upa') {
    // 外えら: 左右 3 本ずつの枝と、ふさ
    for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
      const s = 0.19 + k * 0.035, a = (52 + k * 34) * DEG, L = 0.23 - 0.012 * k;
      const root = [side * w(s) * 0.85, 0.035, zAt(s)];
      const tip = [root[0] + side * Math.sin(a) * L, 0.075, root[2] - Math.cos(a) * L + 0.02];
      const mid = [root[0] + side * Math.sin(a) * L * 0.55, 0.085, root[2] - Math.cos(a) * L * 0.45 + 0.04];
      body.tube([root, mid, tip], t => 0.024 * (1 - t) + 0.007, t => 0.02 * (1 - t) + 0.006, 8, 7, t => [PART.BARBEL, t * 0.8, side, k]);
      for (const q of [-1, 1]) fins.sheet(10, 2, (u, v) => {
        const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...root), new THREE.Vector3(...mid), new THREE.Vector3(...tip));
        const p = c.getPoint(0.15 + 0.85 * u), tg = c.getTangent(0.15 + 0.85 * u);
        const nx = -tg.z * q, nz = tg.x * q, len = 0.05 * (1 - 0.4 * u) * v;
        return [p.x + nx * len + tg.x * 0.025 * v, p.y, p.z + nz * len + tg.z * 0.025 * v];
      }, PART.DORSAL, side, 5 + k * 0.1, 0.5);
    }
    // 短い手足
    for (const side of [-1, 1]) for (const front of [true, false]) {
      const s = front ? 0.3 : 0.62, z = zAt(s), dz = front ? 0.05 : -0.04, ph = (front === side > 0) ? 0 : Math.PI;
      const hand = [side * (w(s) + 0.13), -0.05, z + dz];
      body.tube([[side * w(s) * 0.7, -0.03, z], [side * (w(s) + 0.08), -0.035, z - 0.015], hand], t => 0.032 - 0.012 * t, t => 0.025 - 0.01 * t, 8, 7, t => [PART.LEG, t * 0.8, side, ph]);
      for (let f = -1; f <= 1; f++) {
        const end = [hand[0] + side * 0.045, -0.055, hand[2] + f * 0.035 + dz * 0.3];
        body.tube([hand, end], () => 0.012, () => 0.01, 3, 6, () => [PART.LEG, 0.85, side, ph]);
      }
    }
    // 尾のまわりのひれ
    for (const side of [-1, 1]) fins.sheet(18, 4, (u, v) => {
      const s = 0.56 + 0.44 * u, wd = 0.085 * Math.sin(Math.PI * Math.min(1, u * 0.78 + 0.04)) * v;
      return [side * (w(s) * 0.7 + wd), 0.0, zAt(s) - u * u * 0.12 * (0.4 + 0.6 * v)];
    }, PART.DORSAL, side, 1, 0.6);
  }

  return { body: body.build(), fins: fins.count ? fins.build() : null, nose: F.nose, len: F.len };
}
