// 提灯ガニと、かめ
import { Builder, PART, curve } from './geom.js';

export function buildKani({ eyeScale = 1, q = 1 } = {}) {
  // まず「前 = +Z」で作り、最後に 90 度回して横歩きにする(顔が +X)
  const b = new Builder(q), f = new Builder(q);
  const hw = 0.375, hl = 0.265, M = b.n(36, 20), N = b.n(14, 7);
  const outline = a => {
    // 横長で、前のふちが少し張った甲羅
    const c = Math.cos(a), s = Math.sin(a);
    const x = Math.sign(c) * Math.pow(Math.abs(c), 0.85) * hw, z = Math.sign(s) * Math.pow(Math.abs(s), 0.9) * hl;
    return [x * (1 + 0.07 * s), z];
  };
  const rings = [];
  for (let i = 1; i < N; i++) {
    const th = i / N * Math.PI, rr = Math.pow(Math.sin(th), 0.7), cy = Math.cos(th);
    rings.push(Array.from({ length: M }, (_, j) => {
      const [x, z] = outline(j / M * Math.PI * 2);
      return [x * rr, 0.02 + (cy > 0 ? 0.17 : 0.1) * Math.sign(cy) * Math.pow(Math.abs(cy), 0.85), z * rr];
    }));
  }
  b.closed(rings, [0, 0.19, 0], [0, -0.08, 0], (i, j, p) => ({ fx: [PART.SHELL, 0, 0, 0], uv: [p[0] / hw, p[2] / hl], aux: p[1] }));
  // 脚 左右 4 本ずつ
  for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
    const z0 = 0.1 - k * 0.095, spread = [0.2, 0.04, -0.14, -0.33][k], L = [0.3, 0.33, 0.31, 0.25][k];
    const root = [side * 0.27, -0.02, z0];
    const knee = [side * (0.27 + L * 0.72), 0.13, z0 + spread * 0.55];
    const foot = [side * (0.27 + L * 1.12), -0.12, z0 + spread * 1.05 - 0.04];
    const ph = k * Math.PI + (side > 0 ? Math.PI : 0) + k * 0.5;
    b.tube([root, [side * (0.27 + L * 0.42), 0.11, z0 + spread * 0.3], knee], t => 0.04 - 0.008 * t, t => 0.036 - 0.008 * t, 8, 8, t => [PART.LEG, t * 0.55, side, ph]);
    b.tube([knee, [side * (0.27 + L * 1.02), 0.06, z0 + spread * 0.85], foot], t => 0.035 * (1 - t) + 0.006, t => 0.03 * (1 - t) + 0.005, 9, 8, t => [PART.LEG, 0.55 + t * 0.45, side, ph]);
    b.ball(knee, [0.035, 0.033, 0.035], null, [PART.LEG, 0.55, side, ph], null, 8, 10);
  }
  // はさみ
  for (const side of [-1, 1]) {
    const big = side > 0 ? 1.08 : 0.94, ph = side > 0 ? 0 : 2.4;
    b.tube([[side * 0.24, -0.01, 0.16], [side * 0.45, 0.07, 0.24], [side * 0.43, 0.08, 0.38]], () => 0.045, () => 0.042, 10, 8, t => [PART.CLAW, t * 0.5, side, ph]);
    const cx = side * 0.37, cz = 0.46;
    b.ball([cx, 0.09, cz], [0.135 * big, 0.072 * big, 0.092 * big], [0, side * 0.45, 0], [PART.CLAW, 0.6, side, ph]);
    b.ball([side * 0.45, 0.07, 0.24], [0.052, 0.049, 0.052], null, [PART.CLAW, 0.25, side, ph], null, 8, 10);
    // 上下の指
    b.tube([[cx - side * 0.05, 0.095, cz + 0.035], [cx - side * 0.16 * big, 0.09, cz + 0.11], [cx - side * 0.25 * big, 0.085, cz + 0.075]],
      t => 0.044 * big * (1 - t) + 0.006, t => 0.036 * (1 - t) + 0.005, 10, 8, t => [PART.CLAW, 0.75 + 0.25 * t, side, ph]);
    b.tube([[cx - side * 0.07, 0.085, cz - 0.04], [cx - side * 0.2 * big, 0.08, cz - 0.045], [cx - side * 0.27 * big, 0.075, cz + 0.015]],
      t => 0.033 * big * (1 - t) + 0.005, t => 0.028 * (1 - t) + 0.004, 10, 8, t => [PART.CLAW, 0.75 + 0.25 * t, side, ph]);
  }
  // つき出た目
  for (const side of [-1, 1]) {
    b.tube([[side * 0.085, 0.07, 0.22], [side * 0.11, 0.17, 0.31]], () => 0.022, () => 0.022, 4, 8, () => [PART.SKIN, 0, side, 0]);
    b.ball([side * 0.115, 0.19, 0.325], [0.045 * eyeScale, 0.045 * eyeScale, 0.045 * eyeScale], null, [PART.EYE, 0, side, 0], [side * 0.2, 0.85, 0.45]);
  }
  const body = b.build(); body.rotateY(Math.PI / 2); body.computeBoundingSphere(); body.boundingSphere.radius *= 1.5;
  return { body, fins: null, nose: 0.4, len: 0.8 };
}

export function buildKame({ eyeScale = 1, q = 1 } = {}) {
  const b = new Builder(q);
  const hl = 0.625, hw = 0.5, M = b.n(48, 24), N = b.n(18, 9);
  const wz = curve([[-1, 0.8], [-0.4, 1.02], [0.2, 1.0], [1, 0.86]]);
  const outline = a => {
    const c = Math.cos(a), s = Math.sin(a);
    const z = Math.sign(s) * Math.pow(Math.abs(s), 0.92) * hl;
    return [Math.sign(c) * Math.pow(Math.abs(c), 0.9) * hw * wz(z / hl), z];
  };
  const rings = [];
  for (let i = 1; i < N; i++) {
    const th = i / N * Math.PI, rr = Math.pow(Math.sin(th), 0.62), cy = Math.cos(th);
    rings.push(Array.from({ length: M }, (_, j) => {
      const a = j / M * Math.PI * 2;
      const [x, z] = outline(a);
      const lip = i === Math.round(N * 0.45) ? 1.035 : 1;
      return [x * rr * lip, (cy > 0 ? 0.33 : 0.1) * Math.sign(cy) * Math.pow(Math.abs(cy), 0.9), z * rr * lip];
    }));
  }
  b.closed(rings, [0, 0.33, 0], [0, -0.1, 0], (i, j, p) => ({ fx: [PART.SHELL, 0, 0, 0], uv: [p[0] / hw, p[2] / hl], aux: p[1] }));
  // 首と頭
  const head = curve([[0, .105], [.35, .088], [.62, .118], [.82, .112], [1, .045]]);
  b.tube([[0, -0.01, 0.46], [0, 0.04, 0.7], [0, 0.06, 0.86], [0, 0.04, 0.99]], head, t => head(t) * 0.76, 18, 16, t => [PART.SKIN, t * 0.4, 0, 9]);
  for (const side of [-1, 1]) {
    const r = 0.036 * eyeScale;
    b.ball([side * 0.082, 0.11, 0.875], [r, r, r], null, [PART.EYE, 0.3, side, 9], [side * 0.6, 0.75, 0.25]);
  }
  // 4 本の足: 甲羅の下から出て、先が扇に広がる水かき。爪は 3〜4 本
  for (const side of [-1, 1]) for (const front of [true, false]) {
    const z = front ? 0.3 : -0.34, ph = (front === side > 0) ? 0 : Math.PI;
    const path = front
      ? [[side * 0.24, -0.075, z], [side * 0.5, -0.07, z + 0.11], [side * 0.66, -0.06, z + 0.13], [side * 0.83, -0.065, z + 0.07]]
      : [[side * 0.22, -0.075, z], [side * 0.42, -0.07, z - 0.08], [side * 0.54, -0.065, z - 0.19], [side * 0.63, -0.07, z - 0.34]];
    const k = front ? 1 : 0.94;
    const rx = curve([[0, .09], [.34, .062], [.55, .07], [.8, .125], [.93, .135], [1, .1]]);
    const ry = curve([[0, .05], [.34, .04], [.65, .028], [1, .012]]);
    const tip = b.paddle(path, t => rx(t) * k, ry, 18, 16, t => [PART.LEG, t * 0.9, side, ph]);
    const n = front ? 4 : 3;
    for (let c = 0; c < n; c++) {
      const u = (c / (n - 1) - 0.5) * 2;                    // -1..1
      const base = tip.end.clone().addScaledVector(tip.side, u * 0.085 * k);
      const out = tip.dir.clone().addScaledVector(tip.side, u * 0.55).normalize();
      const mid = base.clone().addScaledVector(out, 0.035), end = base.clone().addScaledVector(out, 0.07 - 0.01 * Math.abs(u));
      const from = b.count;
      b.tube([base.toArray(), mid.toArray(), end.toArray()], t => 0.018 * (1 - t) + 0.002, t => 0.012 * (1 - t) + 0.002, 5, 6, () => [PART.LEG, 0.92, side, ph]);
      for (let v = from; v < b.count; v++) b.aux[v] = 1;    // 爪の色
    }
  }
  // 尾
  b.tube([[0, -0.03, -0.54], [0, -0.04, -0.72], [0.01, -0.05, -0.85]], t => 0.055 * (1 - t) + 0.006, t => 0.04 * (1 - t) + 0.005, 8, 8, t => [PART.SKIN, t, 0, 8]);
  return { body: b.build(), fins: null, nose: 0.95, len: 1.8 };
}

// かえる: 後ろ足は「伸びた姿勢」と「たたんだ姿勢」を持ち、蹴って泳ぐ
export function buildKaeru({ eyeScale = 1, q = 1 } = {}) {
  const b = new Builder(q);
  const rx = curve([[0, .05], [.18, .12], [.42, .14], [.62, .12], [.78, .132], [.92, .095], [1, .045]]);
  b.tube([[0, -0.01, -0.2], [0, 0.025, -0.03], [0, 0.02, 0.14], [0, 0.015, 0.31]], rx, t => rx(t) * 0.55, 26, 20, () => [PART.BODY, 0, 0, 0]);
  for (const side of [-1, 1]) {
    b.ball([side * 0.09, 0.055, 0.205], [0.062, 0.05, 0.066], null, [PART.BODY, 0, side, 0]);
    const r = 0.042 * eyeScale;
    b.ball([side * 0.1, 0.095, 0.21], [r, r, r], null, [PART.EYE, 0, side, 0], [side * 0.55, 0.8, 0.2], 12, 14);
  }
  const limb = (to, side, p, rad, seg) => to.tube(p.map(q => [q[0] * side, q[1], q[2]]), t => rad[0] + (rad[1] - rad[0]) * t, t => (rad[0] + (rad[1] - rad[0]) * t) * 0.75, seg, 8, t => [PART.LEG, t * 0.6, side, 0]);
  const legs = (to, pose) => {
    for (const side of [-1, 1]) {
      const h = pose.hind, f = pose.front;
      limb(to, side, [h[0], h[1]], [0.076, 0.038], 10);
      limb(to, side, [h[1], h[2]], [0.048, 0.022], 9);
      to.ball([h[1][0] * side, h[1][1], h[1][2]], [0.036, 0.03, 0.036], null, [PART.LEG, 0.3, side, 0], null, 7, 9);
      const foot = (a, c, n, spread) => {
        for (let k = 0; k < n; k++) {
          const u = k / (n - 1) - 0.5;
          const dx = c[0] - a[0], dz = c[2] - a[2], L = Math.hypot(dx, dz);
          const end = [c[0] - dz / L * u * spread, c[1], c[2] + dx / L * u * spread];
          to.tube([[a[0] * side, a[1], a[2]], [end[0] * side, end[1], end[2]]], t => 0.017 * (1 - t) + 0.008, () => 0.009, 5, 6, () => [PART.LEG, 0.85, side, 0]);
        }
        // 水かき
        to.tube([[a[0] * side, a[1] - 0.006, a[2]], [(a[0] + (c[0] - a[0]) * 0.75) * side, c[1] - 0.006, a[2] + (c[2] - a[2]) * 0.75]],
          t => 0.014 + t * spread * 0.36, () => 0.005, 6, 8, () => [PART.LEG, 0.75, side, 0]);
      };
      foot(h[2], h[3], 4, 0.14);
      limb(to, side, [f[0], f[1]], [0.036, 0.024], 7);
      limb(to, side, [f[1], f[2]], [0.024, 0.016], 6);
      foot(f[2], f[3], 3, 0.085);
    }
  };
  const ext = { hind: [[0.08, -0.02, -0.14], [0.17, -0.03, -0.33], [0.13, -0.04, -0.52], [0.19, -0.05, -0.67]],
    front: [[0.11, -0.03, 0.1], [0.19, -0.05, 0.0], [0.17, -0.06, -0.09], [0.19, -0.065, -0.17]] };
  const bent = { hind: [[0.08, -0.02, -0.14], [0.31, -0.02, -0.01], [0.17, -0.04, -0.2], [0.33, -0.05, -0.22]],
    front: [[0.11, -0.03, 0.1], [0.23, -0.05, 0.09], [0.22, -0.06, 0.19], [0.24, -0.065, 0.28]] };
  const from = b.count, other = new Builder(q);
  legs(b, ext); legs(other, bent); b.morph(from, other);
  return { body: b.build(), fins: null, nose: 0.34, len: 0.9 };
}

export function buildZari({ eyeScale = 1, q = 1 } = {}) {
  const b = new Builder(q), f = new Builder(q);
  const cw = curve([[0, .085], [.3, .12], [.62, .105], [.86, .075], [1, .03]]);
  b.tube([[0, 0, -0.04], [0, 0.015, 0.12], [0, 0.01, 0.34]], cw, t => cw(t) * 0.72, 18, 18, () => [PART.BODY, 0, 0, 0]);
  // 腹の節
  for (let i = 0; i < 5; i++) {
    const k = 1 - i * 0.11;
    b.ball([0, 0.005 - i * 0.004, -0.07 - i * 0.07], [0.102 * k, 0.06 * k, 0.062], null, [PART.BODY, 0, 0, 0]);
  }
  // 扇の尾
  for (let k = -2; k <= 2; k++) {
    const a = k * 0.46, L = 0.15 - Math.abs(k) * 0.008;
    b.paddle([[k * 0.014, -0.02 - Math.abs(k) * 0.006, -0.39], [Math.sin(a) * L, -0.025 - Math.abs(k) * 0.006, -0.39 - Math.cos(a) * L]],
      t => 0.022 + 0.026 * Math.sin(t * 2.2), () => 0.009, 6, 10, () => [PART.BODY, 0, 0, 0]);
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = 0.14 - k * 0.075, ph = k * Math.PI + (side > 0 ? Math.PI : 0) + k * 0.6;
      b.tube([[side * 0.08, -0.02, z], [side * 0.2, 0.03, z + 0.03 - k * 0.022], [side * 0.27, -0.07, z + 0.06 - k * 0.06]],
        t => 0.017 * (1 - t) + 0.006, t => 0.015 * (1 - t) + 0.005, 10, 6, t => [PART.LEG, t, side, ph]);
    }
    // 大はさみ
    const ph = side > 0 ? 0 : 2.4;
    b.tube([[side * 0.08, 0, 0.22], [side * 0.22, 0.03, 0.29], [side * 0.22, 0.04, 0.45]], t => 0.024 + 0.012 * t, t => 0.022 + 0.01 * t, 10, 8, t => [PART.CLAW, t * 0.4, side, ph]);
    const cx = side * 0.21;
    b.ball([cx, 0.045, 0.54], [0.082, 0.048, 0.125], [0, side * -0.12, 0], [PART.CLAW, 0.6, side, ph]);
    b.tube([[cx + side * 0.035, 0.05, 0.62], [cx + side * 0.055, 0.048, 0.73], [cx + side * 0.005, 0.045, 0.82]], t => 0.035 * (1 - t) + 0.005, t => 0.026 * (1 - t) + 0.004, 10, 8, t => [PART.CLAW, 0.7 + 0.3 * t, side, ph]);
    b.tube([[cx - side * 0.045, 0.045, 0.61], [cx - side * 0.065, 0.043, 0.71], [cx - side * 0.012, 0.04, 0.78]], t => 0.025 * (1 - t) + 0.004, t => 0.02 * (1 - t) + 0.003, 10, 8, t => [PART.CLAW, 0.7 + 0.3 * t, side, ph]);
    b.tube([[side * 0.025, 0.05, 0.34], [side * 0.2, 0.09, 0.56], [side * 0.46, 0.06, 0.52], [side * 0.6, 0.03, 0.2]], t => 0.01 * (1 - t) + 0.004, t => 0.009 * (1 - t) + 0.003, 18, 5, t => [PART.BARBEL, t, side, 1]);
    b.ball([side * 0.052, 0.062, 0.29], [0.028 * eyeScale, 0.028 * eyeScale, 0.028 * eyeScale], null, [PART.EYE, 0, side, 0], [side * 0.5, 0.8, 0.35]);
  }
  return { body: b.build(), fins: null, nose: 0.6, len: 1.2 };
}

// 子ガニ: 丸くて、はさみを上げている。群れで描くので軽い形
export function buildKogani({ eyeScale = 1, q = 1 } = {}) {
  const b = new Builder(q);
  const M = b.n(20, 12), N = b.n(9, 6), hw = 0.25, hl = 0.21;
  const rings = [];
  for (let i = 1; i < N; i++) {
    const th = i / N * Math.PI, rr = Math.pow(Math.sin(th), 0.8), cy = Math.cos(th);
    rings.push(Array.from({ length: M }, (_, j) => {
      const a = j / M * Math.PI * 2;
      return [Math.cos(a) * hw * rr, 0.02 + (cy > 0 ? 0.14 : 0.08) * cy, Math.sin(a) * hl * rr];
    }));
  }
  b.closed(rings, [0, 0.16, 0], [0, -0.06, 0], (i, j, p) => ({ fx: [PART.SHELL, 0, 0, 0], uv: [p[0] / hw, p[2] / hl], aux: p[1] }));
  // 甲羅の下の暗いふち(固まっても 1 匹ずつ分かる)。fx の 2 番目 = 1 が目印
  b.ball([0, -0.012, -0.004], [hw * 1.24, 0.02, hl * 1.27], null, [PART.SHELL, 1, 0, 0], null, 5, 18);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const z = 0.04 - k * 0.085, ph = k * Math.PI + (side > 0 ? Math.PI : 0);
      b.tube([[side * 0.18, -0.01, z], [side * 0.34, 0.08, z - k * 0.025], [side * 0.42, -0.08, z - k * 0.055]],
        t => 0.035 * (1 - t) + 0.01, t => 0.03 * (1 - t) + 0.008, 7, 6, t => [PART.LEG, t, side, ph]);
    }
    const ph = side > 0 ? 0 : 2.4;
    b.tube([[side * 0.15, 0.02, 0.12], [side * 0.3, 0.14, 0.17], [side * 0.29, 0.22, 0.24]], () => 0.033, () => 0.033, 6, 6, t => [PART.CLAW, t * 0.5, side, ph]);
    b.ball([side * 0.28, 0.25, 0.3], [0.08, 0.055, 0.075], null, [PART.CLAW, 0.6, side, ph], null, 7, 9);
    for (const q of [-1, 1]) b.tube([[side * 0.28 + q * 0.035, 0.26, 0.35], [side * 0.28 + q * 0.065, 0.265, 0.42], [side * 0.28 + q * 0.012, 0.265, 0.47]],
      t => 0.028 * (1 - t) + 0.004, t => 0.022 * (1 - t) + 0.003, 5, 6, t => [PART.CLAW, 0.75 + 0.25 * t, side, ph]);
    b.ball([side * 0.075, 0.17, 0.2], [0.048 * eyeScale, 0.048 * eyeScale, 0.048 * eyeScale], null, [PART.EYE, 0, side, 0], [side * 0.2, 0.85, 0.45], 8, 10);
  }
  const body = b.build(); body.rotateY(Math.PI / 2); body.computeBoundingSphere(); body.boundingSphere.radius *= 1.5;
  return { body, fins: null, nose: 0.3, len: 0.5 };
}

// 大ガニと神輿(かに神輿)。前 = +Z(はさみが手前)。原点は水面の高さで、体は少し上に出る。
// 神輿の部品は部位 SKIN、aux が材質: 1 黒漆 / 2 金 / 3 朱 / 4 朱の紐 / 5 白
export function buildMikoshi({ q = 1 } = {}) {
  const b = new Builder(q);
  const hw = 1.22, hl = 0.98, M = b.n(48, 28), N = b.n(16, 9);
  const rings = [];
  for (let i = 1; i < N; i++) {
    const th = i / N * Math.PI, rr = Math.pow(Math.sin(th), 0.7), cy = Math.cos(th);
    rings.push(Array.from({ length: M }, (_, j) => {
      const a = j / M * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const x = Math.sign(c) * Math.pow(Math.abs(c), 0.85) * hw * (1 + 0.07 * s), z = Math.sign(s) * Math.pow(Math.abs(s), 0.9) * hl;
      return [x * rr, 0.08 + (cy > 0 ? 0.4 : 0.26) * Math.sign(cy) * Math.pow(Math.abs(cy), 0.85), z * rr];
    }));
  }
  b.closed(rings, [0, 0.48, 0], [0, -0.18, 0], (i, j, p) => ({ fx: [PART.SHELL, 0, 0, 0], uv: [p[0] / hw, p[2] / hl], aux: p[1] }));

  // 脚
  for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
    const z0 = 0.34 - k * 0.34, spread = [0.3, 0.05, -0.24, -0.6][k], L = [0.72, 0.8, 0.76, 0.62][k];
    const root = [side * 0.92, -0.02, z0], knee = [side * (0.92 + L * 0.7), 0.4, z0 + spread * 0.55];
    const foot = [side * (0.92 + L * 1.08), -0.26, z0 + spread * 1.05 - 0.08];
    const ph = k * Math.PI + (side > 0 ? Math.PI : 0) + k * 0.5;
    b.tube([root, [side * (0.92 + L * 0.4), 0.34, z0 + spread * 0.3], knee], t => 0.11 - 0.022 * t, t => 0.1 - 0.02 * t, 8, 10, t => [PART.LEG, t * 0.55, side, ph]);
    b.tube([knee, [side * (0.92 + L * 1.0), 0.18, z0 + spread * 0.85], foot], t => 0.095 * (1 - t) + 0.014, t => 0.08 * (1 - t) + 0.012, 9, 10, t => [PART.LEG, 0.55 + t * 0.45, side, ph]);
    b.ball(knee, [0.098, 0.092, 0.098], null, [PART.LEG, 0.55, side, ph], null, 8, 10);
  }
  // はさみ: 下ろした形と、振り上げた形
  const claws = (to, up) => {
    for (const side of [-1, 1]) {
      const P = (x, y, z) => [side * x * 1.06, y, z + 0.17];
      const sh = P(0.62, 0.05, 0.55), el = up ? P(1.42, 0.6, 0.66) : P(1.36, 0.14, 0.72), wr = up ? P(1.5, 1.05, 0.92) : P(1.2, 0.2, 1.05);
      const c = up ? [1.42, 1.34, 1.08] : [1.02, 0.22, 1.28];
      const ph = side > 0 ? 0 : 2.4;
      to.tube([sh, el, wr], () => 0.13, () => 0.12, 10, 10, t => [PART.CLAW, t * 0.4, side, ph]);
      to.ball(el, [0.15, 0.14, 0.15], null, [PART.CLAW, 0.2, side, ph], null, 8, 10);
      to.ball(P(c[0], c[1], c[2]), [0.36, 0.2, 0.26], [0, side * 0.45, 0], [PART.CLAW, 0.55, side, ph], null, 12, 16);
      const at = (dx, dy, dz) => P(c[0] + dx, c[1] + dy, c[2] + dz);
      to.tube([at(-0.14, 0.02, 0.1), at(-0.44, 0.02, 0.3), at(-0.68, 0.0, 0.2)], t => 0.12 * (1 - t) + 0.014, t => 0.1 * (1 - t) + 0.012, 10, 10, t => [PART.CLAW, 0.75 + 0.25 * t, side, ph]);
      to.tube([at(-0.2, 0, -0.1), at(-0.56, -0.01, -0.12), at(-0.74, -0.02, 0.05)], t => 0.09 * (1 - t) + 0.012, t => 0.075 * (1 - t) + 0.01, 10, 10, t => [PART.CLAW, 0.75 + 0.25 * t, side, ph]);
    }
  };
  const from = b.count, other = new Builder(q);
  claws(b, false); claws(other, true); b.morph(from, other);
  // 目
  for (const side of [-1, 1]) {
    b.tube([[side * 0.28, 0.22, 0.86], [side * 0.36, 0.5, 1.12]], () => 0.065, () => 0.065, 4, 10, () => [PART.LEG, 0, side, 0]);
    b.ball([side * 0.38, 0.56, 1.16], [0.13, 0.13, 0.13], null, [PART.EYE, 0, side, 0], [side * 0.2, 0.85, 0.45], 12, 16);
  }

  // ---- 神輿 ----
  const BLACK = 1, GOLD = 2, RED = 3, ROPE = 4, WHITE = 5;
  const paint = (mat, fn) => { const f = b.count; fn(); for (let v = f; v < b.count; v++) b.aux[v] = mat; };
  const fx = [PART.SKIN, 0, 0, 0], fxf = () => fx;
  const rod = (mat, pts, r, segs = 6, rad = 8) => paint(mat, () => b.tube(pts, typeof r === 'function' ? r : () => r, typeof r === 'function' ? r : () => r, segs, rad, fxf));
  const orb = (mat, c, r, rot = null, lat = 7, lon = 10) => paint(mat, () => b.ball(c, Array.isArray(r) ? r : [r, r, r], rot, fx, null, lat, lon));
  const box = (mat, [cx, cy, cz], [sx, sy, sz]) => paint(mat, () => {
    for (const [a, u, v] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const sg of [-1, 1]) {
      const h = [sx / 2, sy / 2, sz / 2], c = [cx, cy, cz];
      const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = [...c]; p[a] += sg * h[a]; p[u] += i * h[u]; p[v] += j * h[v]; return b.vert(p, fx); });
      if (sg > 0) { b.tri(ids[0], ids[1], ids[2]); b.tri(ids[0], ids[2], ids[3]); }
      else { b.tri(ids[0], ids[2], ids[1]); b.tri(ids[0], ids[3], ids[2]); }
    }
  });
  // 担ぎ棒(黒漆に金の金具)と、棒に巻く朱の紐
  for (const x of [-0.53, 0.53]) {
    rod(BLACK, [[x, 0.55, -1.62], [x, 0.55, 0], [x, 0.55, 1.62]], 0.078, 12, 8);
    for (const z of [-1.64, 1.64]) { rod(GOLD, [[x, 0.55, z - 0.1], [x, 0.55, z + 0.1]], 0.1, 3, 10); orb(GOLD, [x, 0.55, z * 1.075], 0.075); }
    for (const z of [-1.0, -0.91, 0.91, 1.0]) rod(ROPE, [[x, 0.55, z - 0.035], [x, 0.55, z + 0.035]], 0.098, 3, 10);
  }
  for (const z of [-1.3, 1.3]) {
    rod(BLACK, [[-0.92, 0.62, z], [0, 0.62, z], [0.92, 0.62, z]], 0.055, 8, 7);
    for (const x of [-0.93, 0.93]) orb(GOLD, [x, 0.62, z], 0.085);
    for (const x of [-0.24, 0, 0.24]) {                                   // 紙垂
      box(WHITE, [x, 0.66, z + Math.sign(z) * 0.09], [0.1, 0.025, 0.1]);
      box(WHITE, [x + 0.045, 0.64, z + Math.sign(z) * 0.17], [0.1, 0.025, 0.09]);
    }
  }
  // 台(黒漆に金の縁)と朱の胴
  box(BLACK, [0, 0.6, 0], [1.3, 0.12, 1.3]); box(GOLD, [0, 0.665, 0], [1.36, 0.035, 1.36]);
  box(BLACK, [0, 0.71, 0], [1.18, 0.07, 1.18]); box(RED, [0, 0.95, 0], [0.6, 0.42, 0.6]);
  for (const x of [-0.32, 0.32]) for (const z of [-0.32, 0.32]) rod(GOLD, [[x, 0.73, z], [x, 1.16, z]], 0.045, 3, 8);
  // 朱の欄干と、台のまわりの太い紐
  for (const s of [-1, 1]) {
    box(RED, [0, 0.83, s * 0.56], [1.14, 0.045, 0.045]); box(RED, [s * 0.56, 0.83, 0], [0.045, 0.045, 1.14]);
    for (const x of [-0.55, -0.18, 0.18, 0.55]) { orb(GOLD, [x, 0.86, s * 0.56], 0.033); orb(GOLD, [s * 0.56, 0.86, x], 0.033); }
    rod(ROPE, [[-0.66, 0.74, s * 0.66], [-0.3, 0.68, s * 0.74], [0, 0.74, s * 0.68], [0.3, 0.68, s * 0.74], [0.66, 0.74, s * 0.66]], 0.05, 20, 7);
    rod(ROPE, [[s * 0.66, 0.74, -0.66], [s * 0.74, 0.68, -0.3], [s * 0.68, 0.74, 0], [s * 0.74, 0.68, 0.3], [s * 0.66, 0.74, 0.66]], 0.05, 20, 7);
  }
  // 屋根: 四方に反った金の方形(材質 6 = 瓦の筋のある金)
  const half = t => 0.07 + 0.57 * Math.pow(1 - t, 1.5), per = 8;
  const R = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7, h = half(t), y = 1.17 + 0.38 * t, ring = [];
    for (let k = 0; k < 4; k++) for (let j = 0; j < per; j++) {
      const u = j / per * 2 - 1, corner = u * u * u * u;
      const c = Math.cos(k * Math.PI / 2), s = Math.sin(k * Math.PI / 2), flare = 1 + 0.14 * corner * (1 - t);
      ring.push([(u * h * c + h * s) * flare, y + 0.14 * corner * (1 - t) * (1 - t), (u * h * s - h * c) * flare]);
    }
    R.push(ring);
  }
  b.closed(R, [0, 1.15, 0], [0, 1.57, 0], () => ({ fx, uv: [0, 0], aux: 6 }));
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, dx = Math.cos(a) * Math.SQRT2, dz = Math.sin(a) * Math.SQRT2;
    const at = (t, up = 0) => { const h = half(t) * (1 + 0.14 * (1 - t)); return [dx * h, 1.19 + 0.38 * t + 0.14 * (1 - t) * (1 - t) + up, dz * h]; };
    rod(RED, [at(1), at(0.66), at(0.33), at(0)], 0.048, 10, 7);
    const e = at(0), o = (m, up) => [e[0] + dx * m * 0.7, e[1] + up, e[2] + dz * m * 0.7];
    rod(GOLD, [e, o(0.13, 0.02), o(0.19, 0.14), o(0.1, 0.21), o(0.05, 0.14)], t => 0.05 - 0.028 * t, 12, 7);   // 蕨手
    // 下がる鈴と、大きな朱の房
    const bell = o(0.2, -0.17);
    rod(ROPE, [e, bell], 0.022, 3, 5);
    orb(GOLD, bell, 0.095);
    rod(ROPE, [[bell[0] + dx * 0.05, bell[1] - 0.04, bell[2] + dz * 0.05], [bell[0] + dx * 0.2, bell[1] - 0.2, bell[2] + dz * 0.2]], t => 0.035 + 0.055 * t, 4, 9);
  }
  // 鳳凰: 翼を大きく広げ、先は朱
  orb(BLACK, [0, 1.58, 0], [0.15, 0.06, 0.15]); orb(GOLD, [0, 1.66, 0], 0.085);
  rod(GOLD, [[0, 1.66, 0], [0, 1.8, 0]], 0.035, 3, 6);
  orb(GOLD, [0, 1.88, -0.01], [0.12, 0.11, 0.2]);
  rod(GOLD, [[0, 1.91, 0.12], [0, 2.05, 0.24], [0, 2.09, 0.34]], t => 0.065 - 0.028 * t, 8, 8);
  orb(GOLD, [0, 2.1, 0.37], [0.062, 0.055, 0.08]);
  rod(RED, [[0, 2.1, 0.43], [0, 2.07, 0.56]], t => 0.034 * (1 - t) + 0.004, 4, 6);
  for (let i = -1; i <= 1; i++) rod(RED, [[0, 2.15, 0.35], [i * 0.06, 2.22, 0.26], [i * 0.12, 2.23, 0.17]], t => 0.024 * (1 - t) + 0.007, 5, 5);
  const blade = (mat, pts, w) => paint(mat, () => b.paddle(pts, t => w * (0.35 + 0.65 * Math.sin(Math.PI * (0.12 + 0.76 * t))), () => 0.018, 9, 8, fxf));
  for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
    const L = 0.66 - k * 0.09, a = 0.62 - k * 0.22;
    const at = f => [side * (0.08 + Math.cos(a) * L * f), 1.9 + 0.2 * Math.sin(f * 2.2) - k * 0.022, 0.06 - k * 0.05 + Math.sin(a) * L * f];
    blade(GOLD, [at(0), at(0.4), at(0.8)], 0.06);
    blade(RED, [at(0.76), at(0.9), at(1.06)], 0.05);
  }
  for (let k = -2; k <= 2; k++) {
    const x = k * 0.15, L = 0.7 - Math.abs(k) * 0.08;
    const pts = [[0, 1.88, -0.15], [x * 0.5, 2.12, -0.15 - L * 0.45], [x, 2.08, -0.15 - L * 0.85], [x * 1.25, 1.95, -0.15 - L]];
    rod(k % 2 ? RED : GOLD, pts, t => 0.033 - 0.016 * t, 10, 6);
    orb(k % 2 ? GOLD : RED, pts[3], [0.07, 0.028, 0.1], [0, -x * 1.2, 0]);
  }
  const body = b.build();
  return { body, fins: null, nose: 1.4, len: 3 };
}

// 川えび: 透ける体、節のある腹、長い腕とひげ。前 +Z。
// 基本は伸びた形で、aDelta が「腹を丸めて水を蹴る」形
export function buildEbi({ eyeScale = 1, q = 1 } = {}) {
  const draw = (b, curl) => {
    // 腹を丸める: 付け根より後ろほど下へ巻きこむ
    const bend = p => {
      const d = Math.max(0, -p[2]);
      if (!curl || d === 0) return p;
      const R = 0.24, a = d / R;
      return [p[0], (p[1] + R) * Math.cos(a) - R, -(p[1] + R) * Math.sin(a)];
    };
    const L = 0.48, M = b.n(18, 10), N = b.n(40, 24);
    const rings = [], zs = [];
    for (let i = 1; i < N; i++) {
      const t = i / N, z = 0.3 - t * (0.3 + L);
      // 頭胸部はなめらか、腹は 6 つの節
      const head = z > 0;
      const base = head ? 0.098 * Math.pow(Math.sin(Math.PI * Math.min(1, (0.3 - z) / 0.42)), 0.6) : 0.092 * (1 - 0.62 * (-z / L));
      const seg = head ? 1 : 0.86 + 0.2 * Math.pow(Math.abs(Math.sin(Math.PI * (-z / L) * 6)), 0.45);
      zs.push(z);
      rings.push(Array.from({ length: M }, (_, j) => {
        const a = j / M * Math.PI * 2;
        return bend([Math.cos(a) * base * seg, Math.sin(a) * base * seg * 0.9, z]);
      }));
    }
    b.closed(rings, [0, 0, 0.31], bend([0, 0, -L - 0.02]), i => ({ fx: [PART.SHELL, 0, 0, 0], uv: [i < 0 ? 0.3 : i >= zs.length ? -L : zs[i], 0], aux: 0 }));
    // 額の角
    b.tube([[0, 0.05, 0.22], [0, 0.075, 0.36], [0, 0.11, 0.48]], t => 0.022 * (1 - t) + 0.003, t => 0.026 * (1 - t) + 0.003, 6, 6, () => [PART.SHELL, 0, 0, 0]);
    // 尾の扇
    for (const [dx, len] of [[0, 0.17], [0.075, 0.15], [-0.075, 0.15]]) {
      const pts = [[dx * 0.2, 0, -L + 0.02], [dx * 0.7, 0, -L - len * 0.55], [dx, 0, -L - len]].map(bend);
      b.paddle(pts, t => 0.012 + 0.04 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.1)), () => 0.007, 7, 8, t => [PART.SKIN, t, 0, 0]);
    }
    for (const side of [-1, 1]) {
      // 長い腕と、はさみ
      const ph = side > 0 ? 0 : 2.4;
      b.tube([[side * 0.06, -0.03, 0.14], [side * 0.22, -0.02, 0.26], [side * 0.2, 0, 0.5]], () => 0.017, () => 0.015, 10, 6, t => [PART.CLAW, t * 0.5, side, ph]);
      b.tube([[side * 0.2, 0, 0.5], [side * 0.15, 0, 0.68]], t => 0.026 - 0.006 * t, () => 0.018, 6, 7, t => [PART.CLAW, 0.5 + 0.3 * t, side, ph]);
      for (const k of [-1, 1]) b.tube([[side * 0.15, 0, 0.67], [side * 0.15 + k * 0.028, 0, 0.73], [side * 0.14 + k * 0.006, 0, 0.79]],
        t => 0.012 * (1 - t) + 0.003, t => 0.01 * (1 - t) + 0.002, 5, 5, t => [PART.CLAW, 0.8 + 0.2 * t, side, ph]);
      // 歩く脚
      for (let k = 0; k < 4; k++) {
        const z = 0.13 - k * 0.055, lp = k * 1.7 + (side > 0 ? Math.PI : 0);
        b.tube([[side * 0.06, -0.04, z], [side * 0.17, -0.03, z + 0.02 - k * 0.012], [side * 0.22, -0.13, z - k * 0.025]],
          t => 0.011 * (1 - t) + 0.004, t => 0.01 * (1 - t) + 0.003, 6, 5, t => [PART.LEG, t, side, lp]);
      }
      // 腹の遊泳脚
      for (let k = 0; k < 4; k++) {
        const z = -0.05 - k * 0.09;
        b.tube([bend([side * 0.05, -0.05, z]), bend([side * 0.115, -0.09, z - 0.045])],
          t => 0.012 * (1 - t) + 0.004, () => 0.005, 3, 5, t => [PART.LEG, t * 0.7, side, k * 1.3]);
      }
      // ひげ: 長いのが後ろへ流れ、短いのが前へ
      b.tube([[side * 0.035, 0.04, 0.29], [side * 0.3, 0.08, 0.48], [side * 0.46, 0.09, 0.18], [side * 0.42, 0.07, -0.42]],
        t => 0.0085 * (1 - t) + 0.003, t => 0.007 * (1 - t) + 0.0025, 24, 4, t => [PART.BARBEL, t, side, 0]);
      b.tube([[side * 0.02, 0.05, 0.3], [side * 0.08, 0.1, 0.55], [side * 0.16, 0.12, 0.72]],
        t => 0.007 * (1 - t) + 0.0025, () => 0.004, 10, 4, t => [PART.BARBEL, t, side, 2]);
      b.tube([[side * 0.05, 0.05, 0.23], [side * 0.1, 0.085, 0.27]], () => 0.016, () => 0.016, 3, 6, () => [PART.SHELL, 0, side, 0]);
      const r = 0.034 * eyeScale;
      b.ball([side * 0.11, 0.092, 0.28], [r, r, r], null, [PART.EYE, 0, side, 0], [side * 0.5, 0.8, 0.3], 8, 10);
    }
  };
  const b = new Builder(q), other = new Builder(q);
  draw(b, false); draw(other, true); b.morph(0, other);
  return { body: b.build(), fins: null, nose: 0.3, len: 0.8 };
}

// あひるのおもちゃ: ゴムのまるい体と頭、くちばし。水に浮いてゆれる(aFx.w = 6 がゆれの目印)
// ひとつしか出ないので、細かさは q に関係なく高くする(角が見えないように)
export function buildAhiru({ eyeScale = 1 } = {}) {
  const b = new Builder(1);
  const R = 6, body = [PART.BODY, 0, 0, R], beak = [PART.SKIN, 0, 0, R];
  // 胴: 胸のまるい前から、上がった尾の先まで、ひと続きのなめらかな面
  const S = [0, 0.1, 0.24, 0.42, 0.6, 0.76, 0.9, 1];
  const prof = v => curve(S.map((s, i) => [s, v[i]]));
  const W = prof([.13, .25, .315, .34, .305, .215, .1, .035]);
  const T = prof([.085, .15, .17, .162, .14, .11, .06, .025]);
  const B = prof([.09, .15, .18, .19, .165, .11, .055, .025]);
  const Y = prof([0, 0, 0, 0, .012, .06, .15, .23]);          // 尾は上へ反る
  const round = s => Math.sqrt(Math.max(0, 1 - (1 - Math.min(Math.min(s, 1.03 - s) / 0.13, 1)) ** 2));
  const zAt = s => 0.33 - s * 0.86;
  const N = 34, M = 40, rings = [];
  for (let i = 1; i < N; i++) {
    const s = i / N, k = round(s);
    rings.push(Array.from({ length: M }, (_, j) => {
      const a = j / M * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      return [c * W(s) * k, Y(s) + sn * (sn > 0 ? T(s) : B(s)) * k, zAt(s)];
    }));
  }
  b.closed(rings, [0, 0, zAt(0)], [0, Y(1), zAt(1)], () => ({ fx: body, uv: [0, 0], aux: 0 }));
  b.ball([0, 0.26, 0.17], [0.205, 0.195, 0.205], null, body, null, 26, 36);      // 頭
  for (const side of [-1, 1]) {
    // 小さな羽: しずく形に少し盛り上げる。後ろの先が上がる
    b.paddle([[side * 0.25, 0.06, 0.07], [side * 0.325, 0.085, -0.06], [side * 0.305, 0.105, -0.19], [side * 0.24, 0.17, -0.31]],
      t => 0.082 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.86 * t)), 0.7) + 0.004,
      t => 0.05 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.86 * t)) + 0.004, 18, 18, () => [PART.BODY, 1, side, R]);
    const r = 0.042 * eyeScale;
    b.ball([side * 0.105, 0.39, 0.262], [r, r * 0.9, r], null, [PART.EYE, 0, side, R], [side * 0.45, 0.82, 0.35], 14, 18);
  }
  // 平たいくちばし: 上は先がまるく広い。下は少し短く
  b.paddle([[0, 0.245, 0.33], [0, 0.222, 0.44], [0, 0.228, 0.55]],
    t => (0.09 + 0.045 * Math.sin(Math.PI * t * 0.85)) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 4))) + 0.008,
    t => 0.036 * (1 - 0.6 * t) + 0.006, 18, 24, () => beak);
  b.paddle([[0, 0.19, 0.33], [0, 0.175, 0.47]], t => 0.085 * Math.sqrt(Math.max(0, 1 - t * t * t)) + 0.006, () => 0.018, 10, 18, () => [PART.SKIN, 1, 0, R]);
  return { body: b.build(), fins: null, nose: 0.5, len: 1.02 };
}

// 空くじら: 昼の主。入道雲がくじらの形になったもの。夜の主(錦鯉)と長さと中心をそろえるのは index.js
export function buildSora({ q = 1 } = {}) {
  const b = new Builder(q), f = new Builder(q);
  const nose = 2.35, len = 4.65;
  const S = [0, 0.1, 0.22, 0.36, 0.52, 0.66, 0.8, 0.9, 1];
  const prof = v => curve(S.map((s, i) => [s, v[i]]));
  const W = prof([.56, .8, .9, .84, .64, .42, .21, .12, .085]), T = prof([.27, .42, .52, .52, .42, .3, .16, .1, .07]), B = prof([.25, .36, .42, .4, .32, .22, .13, .09, .065]);
  const round = s => Math.sqrt(Math.max(0, 1 - (1 - Math.min(s / 0.11, 1)) ** 2));
  const w = s => W(s) * round(s), top = s => T(s) * round(s), bot = s => B(s) * round(s), zAt = s => nose - s * len;
  // 雲のもくもく: [s, 背から横への角度(rad), 半径, 高さ]
  const PUFFS = [[0.16, 0, 0.42, 0.07], [0.31, 0.45, 0.46, 0.1], [0.3, -0.5, 0.42, 0.09], [0.47, -0.15, 0.48, 0.12], [0.62, 0.35, 0.36, 0.08], [0.72, -0.3, 0.3, 0.06]];
  for (const [s, r, h] of [[0.2, 0.32, 0.08], [0.31, 0.42, 0.14], [0.45, 0.38, 0.13], [0.58, 0.3, 0.1], [0.69, 0.22, 0.07]]) for (const side of [-1, 1]) PUFFS.push([s + side * 0.012, side * 1.45, r, h]);
  const centers = PUFFS.map(([s, a, r, h]) => [Math.sin(a) * w(s), Math.cos(a) * top(s), zAt(s), r, h]);
  const N = b.n(70, 26), M = b.n(56, 24), rings = [], puff = [], ss = [];
  for (let i = 1; i <= N; i++) {
    const s = Math.pow(i / N, 1.2), ring = [];
    ss.push(s);
    for (let j = 0; j < M; j++) {
      const a = j / M * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      let x = c * w(s), y = sn * (sn > 0 ? top(s) : bot(s));
      const z = zAt(s);
      let push = 0, hmax = 0;
      for (const [px, py, pz, r, h] of centers) {
        const d2 = ((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2) / (r * r);
        if (d2 < 1) { const k = Math.sqrt(1 - d2); push = Math.max(push, k * h); hmax = Math.max(hmax, k); }
      }
      const l = Math.hypot(x, y) || 1;
      x += x / l * push; y += Math.max(y, -0.05) / l * push;
      puff.push(hmax);
      ring.push([x, y, z]);
    }
    rings.push(ring);
  }
  b.closed(rings, [0, 0, nose], [0, 0, zAt(1) - 0.03], (i, j) => ({ fx: [PART.BODY, i >= 0 && i < N ? puff[i * M + j] ?? 0 : 0, 0, 0], uv: [(i < 0 ? 0 : i >= N ? 1 : ss[i]) * len, j / M], aux: 0 }));
  // おだやかな小さな目
  for (const side of [-1, 1]) b.ball([side * (w(0.14) * 0.92), 0.23, zAt(0.14)], [0.105, 0.09, 0.12], null, [PART.EYE, 0, side, 0], [side * 0.55, 0.82, 0.15], 14, 16);
  for (const side of [-1, 1]) {
    // 長い胸びれ: 前のふちに雲のこぶ
    f.sheet(18, 14, (u, v) => {
      const a = (62 + 22 * v) * Math.PI / 180;
      const chord = 0.62 * Math.pow(Math.max(0, 1 - v), 0.55) + 0.05, L = 1.4 * v;
      const bumps = (1 - u) ** 3 * 0.07 * Math.abs(Math.sin(v * 13));
      return [side * (w(0.3) * 0.82 + Math.sin(a) * L), -0.12 - 0.05 * v, zAt(0.27) - Math.cos(a) * L - (u - 0.35) * chord + bumps];
    }, PART.PECTORAL, side, side * 0.8, 0.55);
    // 水平の尾びれ
    f.sheet(16, 14, (u, v) => {
      const chord = 0.68 * Math.pow(Math.max(0, 1 - v * 0.92), 0.7);
      const x = side * (1.3 * v - 0.012);
      const lead = zAt(0.95) - 0.62 * Math.pow(v, 1.5);
      return [x, 0.02 + 0.06 * Math.sin(v * 2.5), lead - u * chord - 0.14 * u * v + 0.05 * Math.sin(u * 9 + v * 11) * u];
    }, PART.TAIL, side, side * 0.5, 0.7);
  }
  return { body: b.build(), fins: f.build(), nose, len };
}
