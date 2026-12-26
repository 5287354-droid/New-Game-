// 濡れた和紙の破れ(設計 19 章)。割れない: たわむ → のびる → 小さな穴 → 曲がった裂け目が輪へ走る → 舌が根元で折れて垂れる。
// 紙の板そのものを、穴を中心にした扇(4 枚)の格子に作り直して動かす。舌は紙の一部なので、宙に浮くかけらは出ない。
import * as THREE from '../../vendor/three.min.js';

const SEC = 4, COLS = 22, ROWS = 30;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function makeTearUniforms() {
  return {
    uTear: { value: 0 }, uFib: { value: new THREE.Vector2(1, 0) },           // 紙の繊維の向き
    uSag: { value: 0 }, uSagAt: { value: new THREE.Vector2() },
  };
}

export function createTear(shared, T, paperR, keep) {
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let info = null, builtAt = -1;

  const NV = SEC * (COLS + 1) * (ROWS + 1);
  const pos = new Float32Array(NV * 3), aP = new Float32Array(NV * 2), aT = new Float32Array(NV * 3), idx = [];
  for (let k = 0; k < SEC; k++) {
    const base = k * (COLS + 1) * (ROWS + 1);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const a = base + j * (COLS + 1) + i, b = a + COLS + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = keep(new THREE.BufferGeometry());
  const mk = (arr, n, name) => { const at = new THREE.BufferAttribute(arr, n); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, at); return at; };
  const attrs = [mk(pos, 3, 'position'), mk(aP, 2, 'aP'), mk(aT, 3, 'aT')];
  geo.setIndex(idx);

  const meshes = [];                     // { flat, torn }
  function attach(group, flat, material, order) {
    const torn = new THREE.Mesh(geo, material); torn.frustumCulled = false; torn.visible = false; torn.renderOrder = order;
    group.add(torn);
    meshes.push({ flat, torn });
  }
  const show = (on) => meshes.forEach((m) => { m.torn.visible = on; m.flat.visible = !on; });

  /** hole: 紙の上の位置(半径 1)= 魚の重みの真下、load: 重さ(0.7 軽い〜1.7 重い)、wet: 濡れ */
  function start({ hole, load = 1.1, wet = 0.5, seed: s }) {
    seed = (Math.floor((s ?? Math.random() * 1e6) * 7919) % 2147483646) + 1; rnd(); rnd();
    let hx = hole?.x ?? (rnd() - 0.5) * 0.7, hz = hole?.z ?? (rnd() - 0.5) * 0.7;
    const hl = Math.hypot(hx, hz);
    if (hl > 0.66) { hx *= 0.66 / hl; hz *= 0.66 / hl; }
    const sev = clamp((load - 0.75) / 0.85 + Math.max(0, wet - 0.55) * 0.7);
    const phi = rnd() * Math.PI;
    const D = (a) => { const d = hx * Math.cos(a) + hz * Math.sin(a); return -d + Math.sqrt(Math.max(0, d * d + 1 - hx * hx - hz * hz)); };
    // 大きく残って垂れる 1 枚は、紙が広く残っている側に
    const big = (hl > 0.12 ? Math.atan2(-hz, -hx) : rnd() * 6.283) + (rnd() - 0.5) * 0.9;
    const span = 2.0 + rnd() * 0.45, rest = Math.PI * 2 - span;
    const w = [0.7 + rnd(), 0.5 + rnd() * 0.7, 0.8 + rnd()], sum = w[0] + w[1] + w[2];
    const b = [big - span / 2, big + span / 2];
    b.push(b[1] + rest * w[0] / sum); b.push(b[2] + rest * w[1] / sum);
    // 裂け目: 曲がりながら輪へ。軽いと 2 本は短いまま
    const lenK = [1.0, 0.82, 0.55, 0.70], weak = [1, 1, sev * sev, clamp(sev * 1.4)];
    const slits = b.map((a, j) => ({
      a, bend: (rnd() - 0.5) * 0.75, len: D(a) * clamp(lenK[j] * (0.34 + 0.80 * sev) * weak[j] + (j < 2 ? 0.08 : 0), 0, 1),
      w: (0.030 + 0.050 * sev) * (0.65 + 0.7 * rnd()) * (j < 2 ? 1 : 0.7 * weak[j]), wig: rnd() * 9, when: j * 0.05,
    }));
    const secs = [];
    for (let k = 0; k < SEC; k++) {
      const a0 = b[k], a1 = k === SEC - 1 ? b[0] + Math.PI * 2 : b[k + 1], mid = (a0 + a1) / 2;
      const room = D(mid);
      const L = Math.min(room - 0.09, k === 0 ? room * (0.26 + 0.62 * sev) : room * (0.14 + 0.66 * sev * (0.6 + 0.5 * rnd())));
      secs.push({
        a0, a1, mid, L: Math.max(0.10, L), phi: k === 0 ? 0.80 + 0.25 * sev : 0.42 + rnd() * 0.75,
        tip: k === 0 ? 0.02 + 0.06 * rnd() : 0.03 + 0.20 * rnd(), twist: (rnd() - 0.5) * 0.35, wig: rnd() * 9,
      });
    }
    info = { hx, hz, sev, secs, slits, r0: 0.055 + 0.050 * sev, t0: shared.uTime.value, fx: Math.cos(phi), fz: Math.sin(phi) };
    T.uFib.value.set(info.fx, info.fz); T.uSagAt.value.set(hx, hz); T.uTear.value = 1;
    builtAt = -1; show(true); build(0);
    return info;
  }

  const tips = [];
  function build(t) {
    const { hx, hz, secs, slits, r0 } = info;
    const open = ss(0.13, 0.30, t), run = 0.45 * ss(0.29, 0.44, t) + 0.55 * ss(0.50, 0.70, t);
    const droop = ss(0.33, 0.80, t) + 0.06 * Math.sin(Math.max(0, t - 0.72) * 12) * Math.exp(-Math.max(0, t - 0.72) * 4);
    const slitLen = slits.map((s) => s.len * (0.5 * ss(0.24 + s.when, 0.42 + s.when, t) + 0.5 * ss(0.46 + s.when, 0.68 + s.when, t)));
    const slitW = slits.map((s) => s.w * (0.35 * ss(0.24, 0.40, t) + 0.65 * ss(0.42, 0.75, t)));
    const gap = (j, d) => {
      const len = slitLen[j];
      if (len < 0.02 || d >= len) return 0;
      return slitW[j] * Math.pow(1 - d / len, 0.8) * (0.15 + 0.85 * ss(0.02, 0.42, d)) + 0.002;
    };
    tips.length = 0;
    let v = 0;
    for (let k = 0; k < SEC; k++) {
      const S = secs[k], j0 = k, j1 = (k + 1) % SEC, s0 = slits[j0], s1 = slits[j1];
      const span = S.a1 - S.a0;
      const L = S.L * run, phiM = S.phi * droop;
      const mx = Math.cos(S.mid), mz = Math.sin(S.mid);
      const tipD = r0 * open + (S.L * S.tip) * run;
      // 折れ曲がりの表: 根元から先へ w 進んだ所の(前への長さ, 下がり, 角度)
      const N = 16, step = Math.max(L, 0.001) / N, tx = [0], ty = [0], tf = [0];
      for (let i = 1; i <= N; i++) {
        const w = (i - 0.5) * step, f = phiM * ss(0, 0.085, w) * (0.80 + 0.45 * w / Math.max(L, 0.001));
        tx.push(tx[i - 1] + Math.cos(f) * step); ty.push(ty[i - 1] + Math.sin(f) * step); tf.push(f);
      }
      // 根元(折れ目)は直線にしない: 端ほど中心寄り、少し波打つ
      const hinge = (b) => { const u = b / Math.max(L, 0.1); return L * (1 - 0.20 * u * u + 0.11 * Math.sin(u * 4.2 + S.wig)) + 0.03 * Math.sin(b * 17 + S.wig * 2); };
      const fold = (a, b, out) => {
        const Lh = hinge(b), w = Lh - a;
        if (L < 0.02 || w <= 0) { out[0] = a; out[1] = 0; out[2] = b; out[3] = 0; out[4] = w; return out; }
        const x = Math.min(w, L) / step, i = Math.min(N - 1, Math.floor(x)), u = x - i, q = Math.min(1, w / L);
        out[0] = Lh - (tx[i] + (tx[i + 1] - tx[i]) * u) - Math.max(0, w - L) * Math.cos(tf[N]);
        out[1] = -(ty[i] + (ty[i + 1] - ty[i]) * u) - Math.max(0, w - L) * Math.sin(tf[N]) * 0.5;
        out[2] = b * (1 - 0.34 * q * droop) + S.twist * q * q * droop * L;       // 先ほど細くよじれる
        out[3] = tf[i] + (tf[i + 1] - tf[i]) * u; out[4] = w;
        out[1] -= 0.05 * droop * q * Math.abs(b) / Math.max(L, 0.1);             // ふちも少し下がる
        return out;
      };
      const o = [0, 0, 0, 0, 0];
      for (let jr = 0; jr <= ROWS; jr++) {
        const tr = jr / ROWS;
        for (let ic = 0; ic <= COLS; ic++, v++) {
          const c = ic / COLS, sc = 0.45 * c + 0.55 * c * c * (3 - 2 * c);        // 裂け目の近くを細かく
          const zig = (s, r) => s.bend * r * r + (Math.sin(r * 11 + s.wig) * 0.085 + Math.sin(r * 23 + s.wig * 3) * 0.035) * ss(0.05, 0.3, r);
          const a0 = S.a0 + zig(s0, tr), a1 = S.a1 + zig(s1, tr);
          const th = a0 + (a1 - a0) * sc;
          const dc = hx * Math.cos(th) + hz * Math.sin(th);
          const Dm = -dc + Math.sqrt(Math.max(0, dc * dc + 1 - hx * hx - hz * hz));
          const d = tr * Dm;
          const px = hx + Math.cos(th) * d, pz = hz + Math.sin(th) * d;
          // 残っている量(0 より大きいと紙)。穴・裂け目の両側
          let e = 1;
          const wob = Math.sin(th * 3 + S.wig) * 0.34 + Math.sin(th * 7 + S.wig * 2) * 0.22 + Math.sin(th * 13 + S.wig) * 0.12;
          if (tipD > 0.004) e = Math.min(e, d - tipD * (1 + wob));
          const g0 = gap(j0, d), g1 = gap(j1, d), arc = (a1 - a0) * d;
          // 舌は先へ行くほど細く: 裂け目が開くにつれて両わきが縮む
          const slim = L > 0.02 && d < L ? (k === 0 ? 0.22 : 0.40) * arc * Math.pow(1 - d / L, 0.35) * ss(0.05, 0.7, droop) : 0;
          if (g0 > 0 || slim > 0.002) e = Math.min(e, sc * arc - g0 * (1 + 0.45 * Math.sin(d * 19 + s0.wig)) - slim * (1 + 0.45 * Math.sin(d * 13 + s0.wig * 2)));
          if (g1 > 0 || slim > 0.002) e = Math.min(e, (1 - sc) * arc - g1 * (1 + 0.45 * Math.sin(d * 19 + s1.wig)) - slim * (1 + 0.45 * Math.sin(d * 13 + s1.wig * 2)));
          const rx = px - hx, rz = pz - hz;
          fold(rx * mx + rz * mz, -rx * mz + rz * mx, o);
          let x = hx + mx * o[0] - mz * o[2], z = hz + mz * o[0] + mx * o[2], y = o[1];
          // 輪に貼った所は動かない
          const glue = ss(0.80, 0.95, Math.hypot(px, pz));
          x += (px - x) * glue; z += (pz - z) * glue; y *= 1 - glue;
          pos[v * 3] = x * paperR; pos[v * 3 + 1] = y * paperR + 0.004 * k; pos[v * 3 + 2] = z * paperR;
          aP[v * 2] = px; aP[v * 2 + 1] = pz;
          aT[v * 3] = e; aT[v * 3 + 1] = o[3] * (1 - glue); aT[v * 3 + 2] = L > 0.02 ? o[4] : -1;
        }
      }
      if (L > 0.08) {
        fold(tipD + 0.02, 0, o);
        tips.push({ x: hx + mx * o[0] - mz * o[2], z: hz + mz * o[0] + mx * o[2], y: o[1] });
      }
    }
    attrs.forEach((a) => { a.needsUpdate = true; });
  }

  function stop() { info = null; T.uTear.value = 0; show(false); }

  /** いまの時刻に合わせて形を作る。戻り値: たわみ 0..1 */
  function update() {
    if (!info) return 0;
    const t = shared.uTime.value - info.t0;
    if (t < 1.6 || builtAt < 1.6) { build(Math.min(t, 1.6)); builtAt = t; }
    // たわみは破れるまで増え、裂けたら力が抜ける
    return 0.8 * ss(0, 0.15, t) * (1 - 0.75 * ss(0.3, 0.75, t));
  }

  return {
    attach, start, stop, update,
    get active() { return !!info; },
    get age() { return info ? shared.uTime.value - info.t0 : 0; },
    get hole() { return info ? { x: info.hx, z: info.hz } : null; },
    /** しずくが落ちる所(紙の座標): 舌の先 */
    dripPoint() { return info && tips.length ? tips[Math.floor(Math.random() * tips.length)] : null; },
  };
}
