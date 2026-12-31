// デフォルメ(makeCreature の style: 'a' | 'b' | 'c')。'real' はそのまま。
// 作った形の頂点を「ずらす」だけで、模様はずらす前の座標(aRest)で塗る。全長は real と同じにそろえる。
import * as THREE from '../../../vendor/three.min.js';
import { PART, curve } from './geom.js';
import { buildFish, FISH } from './fish.js';

export const STYLES = ['real', 'a', 'b', 'c'];
// eye: 目の倍率 / head: 頭の倍率 / len: 胴の長さ / wide: 太さ / drop: しずく形へ寄せる強さ
// tail, pec, dorsal: ひれの倍率 / fork: 尾の切れ込み(小さいほど丸い) / amp: 体のくねり / cute: 色と顔の表現
export const LOOKS = {
  a: { eye: 1.35, head: 1.15, len: 0.9, wide: 1.12, drop: 0.2, tail: 1.1, spread: 1.05, pec: 1.08, dorsal: 1.0, fork: 0.85, amp: 0.95, cute: 0.35, face: 0, lump: 0.012, eyeS: 0.15, eyeOut: 0.93, round: 0.15, profile: 'b' },
  b: { eye: 1.7, head: 1.25, len: 0.84, wide: 1.3, drop: 0.7, tail: 1.02, spread: 1.22, pec: 1.3, dorsal: 1.15, fork: 0.5, amp: 0.78, cute: 0.8, face: 1, lump: 0.024, eyeS: 0.18, eyeOut: 0.94, round: 0.24, profile: 'b' },
  c: { eye: 2.1, head: 1.35, len: 0.74, wide: 1.45, drop: 0.9, tail: 0.92, spread: 1.34, pec: 0.85, dorsal: 0.8, fork: 0.35, amp: 0.68, cute: 1.0, face: 1, lump: 0.036, eyeS: 0.23, eyeOut: 0.9, round: 0.32, profile: 'c' },
};
// 稚魚(生まれたばかりの子): 頭と目が大きく、胴は短く、ひれは小さい。姿の案ではないので STYLES には入れない
LOOKS.fry = { ...LOOKS.a, eye: 1.7, head: 1.5, len: 0.72, wide: 1.2, drop: 0.4, tail: 0.58, spread: 1.0, pec: 0.7, dorsal: 0.55, fork: 0.7, lump: 0.008, eyeS: 0.19, round: 0.22 };
// 種ごとの崩し具合。k: 体の崩し(0 = 本物のまま)/ e: 目の大きさの崩し / paint: 絵の目と顔を使うか
// 長い魚・大きな主・骨や鬼火は、可愛くしすぎると値打ちが下がるので控えめに
const FISH_CUTE = {
  chobi: { k: 1 }, tosakin: { k: 0.85 }, pinpon: { k: 0.4, e: 0.9 }, hakuko: { k: 0.6, e: 0.85 }, ayu: { k: 0.4, e: 0.8 },
  haze: { k: 0.6 }, upa: { k: 0.45, e: 0.9 }, otama: { k: 0.55, e: 0.9 }, dojo: { k: 0.2, e: 0.9 }, namazu: { k: 0.35, e: 0.7 },
  nushi: { k: 0.22, e: 0.45, paint: false }, hone: { k: 0.4, e: 0.45, paint: false }, onibi: { k: 0.4, e: 0.5, paint: false },
};
function lookFor(kind, look, F) {
  const B = LOOKS[look], c = FISH_CUTE[kind === 'nushi_ryu' ? 'nushi' : kind] ?? {};
  const k = c.k ?? 1, e = c.e ?? 1, paint = c.paint ?? true, mix = v => 1 + (v - 1) * k;
  return {
    ...B, paint, eye: 1 + (B.eye - 1) * e, head: mix(B.head), len: mix(B.len), wide: mix(B.wide), drop: B.drop * k,
    tail: mix(B.tail), spread: mix(B.spread), pec: mix(B.pec), dorsal: mix(B.dorsal), fork: mix(B.fork),
    lump: B.lump * k, round: F.round + (B.round - F.round) * k, face: paint ? B.face : 0,
  };
}
// 案ごとの「見せ方」の値(色の澄み具合・くねり)。絵の目を使わない種は、色の加工もごく弱く
export function tone(kind, look) {
  const c = FISH_CUTE[kind] ?? {}, B = LOOKS[look];
  if (!B) return { cute: 0, amp: 1 };
  return { cute: (c.paint ?? kind !== 'mikoshi') ? B.cute : 0.15, amp: 1 + (B.amp - 1) * (c.k ?? 1) };
}

// 上から見た形の中心(面積の重心)。当たりは原点なので、ここを real と合わせる
export function centroid(g) {
  const p = g.attributes.position, fx = g.attributes.aFx, ix = g.index;
  let A = 0, X = 0, Z = 0;
  const n = ix ? ix.count : p.count;
  for (let t = 0; t < n; t += 3) {
    const a = ix ? ix.getX(t) : t, b = ix ? ix.getX(t + 1) : t + 1, c = ix ? ix.getX(t + 2) : t + 2;
    if (Math.round(fx.getX(a)) === PART.BARBEL) continue;
    const w = Math.abs((p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getX(c) - p.getX(a)) * (p.getZ(b) - p.getZ(a)));
    A += w; X += w * (p.getX(a) + p.getX(b) + p.getX(c)) / 3; Z += w * (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
  }
  return A ? [X / A, Z / A] : [0, 0];
}

// 種ごとの加減: 琉金はまるさを強く、尾の長い種は伸ばさない
const KIND_WIDE = { ryukin: 1.06, ranchu: 0.93, demekin: 0.96, shubunkin: 0.86 };
const EYE_FLAT = 0.72;   // shaders.js の目の塗り(法線を戻して絵を置く)と対
const STATIONS = [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1];
const table = v => curve(STATIONS.map((s, i) => [s, v[i]]));
// 胴の輪郭(最大幅を 1 として)。b はしずく形、c は大福(頭と胴が同じ太さ)
const PROFILE = {
  b: table([0.5, 0.78, 0.98, 1.0, 0.94, 0.8, 0.58, 0.4, 0.28]),
  c: table([0.6, 0.88, 1.03, 1.02, 0.96, 0.82, 0.52, 0.32, 0.22]),
};

const zRange = geos => {
  let lo = Infinity, hi = -Infinity;
  for (const g of geos) {
    if (!g) continue;
    const p = g.attributes.position, fx = g.attributes.aFx;
    for (let i = 0; i < p.count; i++) {
      if (Math.round(fx.getX(i)) === PART.BARBEL) continue;
      const z = p.getZ(i);
      if (z < lo) lo = z; if (z > hi) hi = z;
    }
  }
  return [lo, hi];
};

// 尾が胴より目立つ種は、尾を控えて胴(まるさ)を大きく見せる
const KIND_TAIL = { ryukin: 0.76, tsuki: 0.88, demekin: 0.92 };
function finsOf(F, L, kind) {
  // 尾はふっくら: 長さより開きを大きく。もともと長い尾は伸ばしすぎない
  const lobe = a => a && [a[0], a[1] * L.spread];
  const tail = (F.tail && F.tail.len > 0.8 ? Math.min(1, L.tail) : L.tail) * (L.cute > 0.5 ? KIND_TAIL[kind] ?? 1 : 1);
  return {
    ...F,
    tail: F.tail && { ...F.tail, len: F.tail.len * tail, up: lobe(F.tail.up), low: lobe(F.tail.low), fork: F.tail.fork > 0 ? F.tail.fork * L.fork : F.tail.fork, ruffle: F.tail.ruffle * L.spread },
    pec: F.pec && { ...F.pec, len: F.pec.len * L.pec },
    vent: F.vent && { ...F.vent, len: F.vent.len * L.pec },
    dorsal: F.dorsal && { ...F.dorsal, h: F.dorsal.h * L.dorsal },
  };
}

// 目(と出目の土台)の中心を左右ごとに求める
function eyeCenters(g) {
  const p = g.attributes.position, fx = g.attributes.aFx, c = { '-1': [0, 0, 0, 0], 1: [0, 0, 0, 0] };
  for (let i = 0; i < p.count; i++) if (Math.round(fx.getX(i)) === PART.EYE) {
    const e = c[fx.getZ(i) < 0 ? -1 : 1];
    e[0] += p.getX(i); e[1] += p.getY(i); e[2] += p.getZ(i); e[3]++;
  }
  for (const e of Object.values(c)) for (let k = 0; k < 3; k++) e[k] /= e[3] || 1;
  return c;
}

function finish(g) {
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.boundingSphere.radius *= 1.5;
}

export function buildCuteFish(kind, look, { eyeScale = 1, q = 1 } = {}) {
  const F = FISH[kind], L = lookFor(kind, look, F);
  const real = buildFish(kind, { eyeScale, q });
  const geo = buildFish(kind, { eyeScale, q, shape: finsOf(F, L, kind) });

  const W = table(F.w), T = table(F.top), B = table(F.bot);
  const rd = (s, r) => Math.sqrt(Math.max(0, 1 - (1 - Math.min(Math.max(s, 0) / r, 1)) ** 2));
  const cl = s => Math.min(1, Math.max(0, s));
  const w0 = s => W(cl(s)) * rd(cl(s), F.round);
  let Wmax = 0;
  for (let s = 0; s <= 1; s += 0.02) Wmax = Math.max(Wmax, w0(s));
  // 横に広がりすぎると前後が分からなくなるので、幅は胴の長さの 0.82 倍まで
  const wide = Math.min(L.wide * (L.cute > 0.5 ? KIND_WIDE[kind] ?? 1 : 1), Math.max(1.05, 0.82 * F.len * L.len / (2 * Wmax)));
  // 胴の後ろの端は、尾の付け根の太さへ戻す
  const w1 = s => {
    const c = cl(s), own = W(c), drop = Wmax * PROFILE[L.profile](c);
    return Math.max(own * (1 - L.drop) + drop * L.drop, own * 0.9) * wide * rd(c, L.round);
  };
  const ratio = s => { const a = w0(Math.max(s, 0.02)); return a > 1e-4 ? w1(Math.max(s, 0.02)) / a : wide; };
  const zmap = z => {
    const s = (F.nose - z) / F.len;
    if (s <= 0) return z;
    const k = 0.3, head = k * L.len * L.head;
    const d = s < k ? s / k * head : s < 1 ? head + (s - k) / (1 - k) * (L.len - head) : L.len + (s - 1);
    return F.nose - d * F.len;
  };
  const pop = F.eye.pop;
  const eyeS = !L.paint || F.eye.up ? F.eye.s : pop ? Math.max(L.eyeS, F.eye.s + 0.02) : L.eyeS;
  // 小さい種は、左右の目がくっつかない大きさまで
  const eyeK = F.eye.up && L.paint ? Math.min(L.eye, Math.max(1, w1(eyeS) * F.eye.out * 0.88 / F.eye.r)) : pop ? 1 + (L.eye - 1) * (kind === 'demekin' ? 0.85 : 0.42) : !L.paint ? L.eye : Math.min(L.eye, Math.max(1, w1(eyeS) * 0.62 / F.eye.r));
  const flat = L.paint ? EYE_FLAT : 1;
  const centers = eyeCenters(geo.body);
  const topAt = s => T(cl(s)) * rd(cl(s), F.round) * (1 + (ratio(s) - 1) * 0.7);
  const rad = F.eye.r * (pop ? Math.min(eyeScale, 1.12) : eyeScale) * eyeK;    // 目(出目は土台)の半径
  const eyeAt = side => {
    if (!L.paint || F.eye.up) {                      // 本来の場所のまま(体の太ったぶんだけ外へ)
      const c = centers[side], s = (F.nose - c[2]) / F.len;
      return [c[0] * ratio(s), c[1] * (L.paint ? 1.15 : 1 + (ratio(s) - 1) * 0.7) + (L.paint ? rad * 0.2 : 0), zmap(c[2])];
    }
    // ふつうの目は、ふちから半径の半分だけ外へ。高さは頭の表面(= 半分うまる)
    const w = w1(eyeS) + (F.wen ? L.lump * 1.5 : 0), x = pop ? w * (L.cute > 0.9 ? 1.02 : 1.08) : Math.max(w - rad * 0.55, Math.min(rad * 0.95, w * 0.85));
    const surf = topAt(eyeS) * Math.sqrt(1 - Math.min(x / w, 0.9) ** 2);
    return [side * x, pop ? Math.max(F.eye.y, topAt(eyeS) * 0.42) : surf + rad * 0.22 + (F.wen ? L.lump * 2.5 + rad * 0.25 : 0), zmap(F.nose - eyeS * F.len)];
  };
  const eyes = { '-1': eyeAt(-1), 1: eyeAt(1) };

  for (const g of [geo.body, geo.fins]) {
    if (!g) continue;
    const p = g.attributes.position, fx = g.attributes.aFx, aux = g.attributes.aAux;
    g.setAttribute('aRest', p.clone());
    for (let i = 0; i < p.count; i++) {
      const part = Math.round(fx.getX(i)), side = fx.getZ(i) < 0 ? -1 : 1;
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (g === geo.body && (part === PART.EYE || (part === PART.BODY && fx.getZ(i) !== 0))) {
        const c = centers[side], n = eyes[side];
        const dx = x - c[0], dy = y - c[1], dz = z - c[2];
        if (part === PART.EYE) {
          const len = Math.hypot(dx, dy, dz) || 1, gz = [side * 0.5, 0.82, 0.28];
          aux.setX(i, (dx * gz[0] + dy * gz[1] + dz * gz[2]) / len / Math.hypot(...gz));
        }
        if (part !== PART.EYE) {                 // 出目の土台(体の色のふくらみ)
          p.setXYZ(i, n[0] + dx * eyeK, n[1] + dy * eyeK * 0.9, n[2] + dz * eyeK);
        } else if (pop) {                        // 黒い目は、ふくらみの外寄りの上にのせる
          const k = eyeK * 0.78;
          p.setXYZ(i, n[0] + side * rad * 0.38 + dx * k, n[1] + rad * 0.62 + dy * k * flat, n[2] + dz * k);
        } else p.setXYZ(i, n[0] + dx * eyeK, n[1] + dy * eyeK * flat, n[2] + dz * eyeK);
        continue;
      }
      const s = (F.nose - z) / F.len;
      const k = ratio(s), a = w0(Math.max(s, 0.02)), t = (y > 0 ? T : B)(cl(s)) * rd(Math.max(cl(s), 0.02), F.round);
      // 胴の中は比例して、外へ出ているひれは胴の太ったぶんだけ外へ
      x += Math.sign(x) * (k - 1) * a * Math.min(1, Math.abs(x) / Math.max(a, 1e-3));
      y += Math.sign(y) * (k - 1) * 0.7 * t * Math.min(1, Math.abs(y) / Math.max(t, 1e-3));
      if (F.wen && part === PART.BODY && fx.getY(i) > 0) {      // らんちゅうの肉瘤は、さらに盛る
        const h = fx.getY(i) * L.lump, l = Math.hypot(x, y) || 1;
        x += x / l * h; y += Math.max(y, 0) / l * h * 1.3;
      }
      p.setXYZ(i, x, y, zmap(z));
    }
    finish(g);
  }

  // 全長を real にそろえる
  for (const g of [real.body, real.fins]) g && g.setAttribute('aRest', g.attributes.position);
  const [r0, r1] = zRange([real.body, real.fins]), [s0, s1] = zRange([geo.body, geo.fins]);
  const f = (r1 - r0) / (s1 - s0), mid = (r0 + r1) / 2 - (s0 + s1) / 2 * f;
  for (const g of [geo.body, geo.fins]) {
    if (!g) continue;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f + mid);
    finish(g);
  }
  // 体の見た目の中心を real と合わせる(当たりの中心とずれないように)
  const shift = centroid(real.body)[1] - centroid(geo.body)[1];
  for (const g of [geo.body, geo.fins]) if (g) { g.translate(0, 0, shift); finish(g); }
  real.body.dispose(); real.fins?.dispose();

  const Z = s => zmap(F.nose - s * F.len) * f + mid + shift;
  const mouth = [Z(0.055), w1(0.13) * 0.3 * f, Math.min(0.028, F.len * 0.026) * f, Math.max(0.0038, w1(0.2) * 0.027) * f];
  const cheekS = eyeS + 0.12;
  const cheek = [w1(cheekS) * 0.64 * f, Z(cheekS), w1(cheekS) * 0.33 * f];
  if (F.extra === 'upa') mouth[3] = 0;        // うーぱーは、もとの口がある
  return {
    body: geo.body, fins: geo.fins,
    nose: F.nose * f + mid + shift, len: F.len * L.len * f,
    patNose: F.nose, patLen: F.len,
    face: L.face ? { mouth, cheek } : null,
  };
}

// 提灯ガニ: 甲羅をまるく大きく、脚は短くふっくら、目を大きく。横幅は real と同じ
export function buildCuteCrab(build, look, opts) {
  const L = LOOKS[look];
  const geo = build(opts), g = geo.body;
  const p = g.attributes.position, fx = g.attributes.aFx, aux = g.attributes.aAux;
  g.setAttribute('aRest', p.clone());
  const shell = { a: 1.1, b: 1.24, c: 1.42 }[look], leg = { a: 0.94, b: 0.84, c: 0.68 }[look], claw = { a: 1.08, b: 1.2, c: 1.2 }[look];
  const before = span(g);
  const centers = eyeCenters(g);
  // この中では「前 = +Z」で考える(できあがりは顔が +X)
  const eyeAt = side => [side * (0.115 + 0.03 * (shell - 1) * 4), 0.19 + 0.05 * (shell - 1), 0.265 * shell + 0.04];
  for (let i = 0; i < p.count; i++) {
    const part = Math.round(fx.getX(i)), side = fx.getZ(i) < 0 ? -1 : 1;
    let x = -p.getZ(i), y = p.getY(i), z = p.getX(i);
    if (part === PART.EYE) {
      // 目の左右は部品の fx と、回したあとの座標で同じ
      const c = centers[side], n = eyeAt(side);
      const dx = x + c[2], dy = y - c[1], dz = z - c[0];
      const len = Math.hypot(dx, dy, dz) || 1, gz = [side * 0.2, 0.85, 0.45];
      aux.setX(i, (dx * gz[0] + dy * gz[1] + dz * gz[2]) / len / Math.hypot(...gz));
      x = n[0] + dx * L.eye; y = n[1] + dy * L.eye * EYE_FLAT; z = n[2] + dz * L.eye;
    } else if (part === PART.SHELL) {
      x *= 1 + (shell - 1) * 0.55; z *= shell; y *= shell;
    } else if (part === PART.LEG) {
      const r = 0.27, ax = Math.abs(x);
      const out = ax > r ? r * (1 + (shell - 1) * 0.55) + (ax - r) * leg : ax * (1 + (shell - 1) * 0.55);
      x = side * out; z *= 1 + (shell - 1) * 0.5; y *= 1.05;
    } else if (part === PART.CLAW) {
      const c = [side * 0.37, 0.09, 0.46], near = fx.getY(i) > 0.55;
      const n = [c[0] * (1 + (shell - 1) * 0.4), c[1], c[2] * (1 + (shell - 1) * 0.55)];
      if (near) { x = n[0] + (x - c[0]) * claw; y = n[1] + (y - c[1]) * claw; z = n[2] + (z - c[2]) * claw; }
      else { const t = fx.getY(i) / 0.55; x += (n[0] - c[0]) * t + x * (shell - 1) * 0.4 * (1 - t); z *= 1 + (shell - 1) * 0.55; }
    } else { z += 0.265 * (shell - 1); x *= 1 + (shell - 1) * 0.4; y *= shell; }   // 目の柄
    p.setXYZ(i, z, y, -x);
  }
  finish(g);
  const f = before / span(g);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
  finish(g);
  const real = build(opts), rc = centroid(real.body), gc = centroid(g);
  real.body.dispose();
  const sx = rc[0] - gc[0], sz = rc[1] - gc[1];
  g.translate(sx, 0, sz); finish(g);
  geo.nose *= f; geo.len *= f;
  geo.patNose = 0.4; geo.patLen = 0.8;
  geo.face = L.face ? { crab: true, offset: [sx, sz], mouth: [0.265 * shell * 0.78 * f + sx, 0.065 * shell * f, 0.022 * f, 0.009 * f], cheek: [0.17 * shell * f, 0.265 * shell * 0.62 * f + sx, 0.065 * shell * f] } : null;
  return geo;
}
// 横(脚を広げた向き = Z)の広がり
function span(g) {
  const p = g.attributes.position;
  let m = 0;
  for (let i = 0; i < p.count; i++) m = Math.max(m, Math.abs(p.getZ(i)));
  return m;
}

// ---- 魚とカニ以外(かめ・かえる・ざりがに・えび・子ガニ・神輿) ----
// b の値。a は控えめ、c は強めに同じ向きへ。wide: 胴の太さ / squash: 前後の詰め / leg: 脚の長さ
// claw: はさみ / head: 頭(かめ)/ eye: 目 / hw: 胴の半幅(脚の付け根の目安)
const OTHER = {
  kame:    { wide: 1.1, squash: 0.9, leg: 0.92, head: 1.55, eye: 1.7, hw: 0.45, cheek: [0.085, 0.93, 0.045], mouth: [0.975, 0.03, 0.022, 0.006] },
  fuku:    { wide: 1.1, squash: 0.9, leg: 0.92, head: 1.55, eye: 1.7, hw: 0.45, cheek: [0.085, 0.93, 0.045], mouth: [0.975, 0.03, 0.022, 0.006] },
  kaeru:   { wide: 1.16, squash: 0.95, leg: 0.95, eye: 1.35, hw: 0.13, cheek: [0.1, 0.13, 0.042], mouth: [0.29, 0.035, 0.015, 0.006] },
  zari:    { wide: 1.22, squash: 0.9, leg: 0.9, claw: 1.2, eye: 1.7, hw: 0.1 },
  ebi:     { wide: 1.22, squash: 0.93, leg: 0.95, claw: 1.1, eye: 1.6, hw: 0.09 },
  kogani:  { wide: 1.18, squash: 1.1, leg: 0.85, claw: 1.15, eye: 1.5, hw: 0.25, turned: true, cheek: [0.15, 0.09, 0.052] },
  ahiru:   { wide: 1.0, squash: 1.0, leg: 1, eye: 1.15, hw: 0.3 },
  mikoshi: { wide: 1.05, squash: 1.0, leg: 0.96, claw: 1.08, eye: 1.2, hw: 1.2, paint: false },
};
const AMOUNT = { a: 0.45, b: 1, c: 1.45 };
export function buildCuteOther(kind, build, look, opts) {
  const C = OTHER[kind], n = AMOUNT[look], mix = v => 1 + ((v ?? 1) - 1) * n, paint = C.paint ?? true;
  const geo = build(opts), g = geo.body, real = build(opts);
  const p = g.attributes.position, fx = g.attributes.aFx, aux = g.attributes.aAux, delta = g.attributes.aDelta;
  g.setAttribute('aRest', p.clone());
  const wide = mix(C.wide), squash = mix(C.squash), leg = mix(C.leg), claw = mix(C.claw), head = mix(C.head), eye = mix(C.eye);
  // 作りの向き: 前 = +Z(子ガニは回してあるので戻す)
  const to = (x, y, z) => C.turned ? [-z, y, x] : [x, y, z];
  const back = (x, y, z) => C.turned ? [z, y, -x] : [x, y, z];
  // 目とはさみの中心(左右ごと)
  const center = part => {
    const c = { '-1': [0, 0, 0, 0], 1: [0, 0, 0, 0] };
    for (let i = 0; i < p.count; i++) if (Math.round(fx.getX(i)) === part && (part !== PART.CLAW || fx.getY(i) > 0.55)) {
      const e = c[fx.getZ(i) < 0 ? -1 : 1], v = to(p.getX(i), p.getY(i), p.getZ(i));
      e[0] += v[0]; e[1] += v[1]; e[2] += v[2]; e[3]++;
    }
    for (const e of Object.values(c)) for (let k = 0; k < 3; k++) e[k] /= e[3] || 1;
    return c;
  };
  const eyes = center(PART.EYE), claws = center(PART.CLAW);
  let R = 0;
  for (let i = 0; i < p.count; i++) if (Math.round(fx.getX(i)) === PART.EYE) {
    const s = fx.getZ(i) < 0 ? -1 : 1, v = to(p.getX(i), p.getY(i), p.getZ(i));
    R = Math.max(R, Math.abs(v[0] - eyes[s][0]));
  }
  // 左右の目がくっつかない大きさまで
  const ek = Math.min(eye, Math.max(1, Math.abs(eyes[1][0]) * 0.92 / (R || 1)));
  const HEAD = [0, 0.05, 0.86];
  const warp = (i, v) => {
    const part = Math.round(fx.getX(i)), side = fx.getZ(i) < 0 ? -1 : 1, marked = fx.getZ(i) !== 0;
    let [x, y, z] = v;
    const eyeLike = part === PART.EYE || (marked && ((kind === 'kaeru' && part === PART.BODY) || (kind === 'ebi' && part === PART.SHELL)));
    const isHead = C.head && Math.round(fx.getW(i)) === 9;
    if (eyeLike) {
      const c = eyes[side], f = paint && part === PART.EYE ? EYE_FLAT : 1;
      let nx = c[0] * wide, ny = c[1] + R * (ek - 1) * 0.3, nz = c[2];
      if (isHead) { nx = c[0] * head; ny = HEAD[1] + (c[1] - HEAD[1]) * head + R * (ek - 1) * 0.3; nz = HEAD[2] + (c[2] - HEAD[2]) * head; }
      x = nx + (x - c[0]) * ek; y = ny + (y - c[1]) * ek * f; z = nz + (z - c[2]) * ek;
    } else if (isHead) {
      x *= head; y = HEAD[1] + (y - HEAD[1]) * head; z = HEAD[2] + (z - HEAD[2]) * head;
    } else if (part === PART.LEG || part === PART.CLAW || part === PART.BARBEL) {
      const ax = Math.abs(x), r = C.hw;
      if (part === PART.CLAW && fx.getY(i) > 0.55) {          // はさみの先は形ごと大きく
        const c = claws[side];
        x = c[0] * wide + (x - c[0]) * claw; y = c[1] + (y - c[1]) * claw; z = c[2] + (z - c[2]) * claw;
      } else {
        x = Math.sign(x) * (ax > r ? r * wide + (ax - r) * (part === PART.LEG ? leg : 1) : ax * wide);
      }
    } else if (!(kind === 'mikoshi' && part === PART.SKIN)) { x *= wide; y *= 1 + (wide - 1) * 0.6; }
    return [x, y, z * squash];
  };
  for (let i = 0; i < p.count; i++) {
    const v = to(p.getX(i), p.getY(i), p.getZ(i));
    const d = delta ? to(delta.getX(i), delta.getY(i), delta.getZ(i)) : null;
    const a = back(...warp(i, v));
    p.setXYZ(i, ...a);
    if (d) {                                                   // 形の切り替え(蹴る足・丸める腹)も同じようにずらす
      const t = back(...warp(i, [v[0] + d[0], v[1] + d[1], v[2] + d[2]]));
      delta.setXYZ(i, t[0] - a[0], t[1] - a[1], t[2] - a[2]);
    }
    if (Math.round(fx.getX(i)) === PART.EYE) {
      const side = fx.getZ(i) < 0 ? -1 : 1, c = eyes[side], dx = v[0] - c[0], dy = v[1] - c[1], dz = v[2] - c[2];
      const gz = [side * 0.35, 0.85, 0.35];
      aux.setX(i, (dx * gz[0] + dy * gz[1] + dz * gz[2]) / (Math.hypot(dx, dy, dz) || 1) / Math.hypot(...gz));
    }
  }
  finish(g);
  // 全長(子ガニは横幅)を real にそろえ、中心を合わせる
  const [r0, r1] = zRange([real.body]), [s0, s1] = zRange([g]);
  const f = (r1 - r0) / (s1 - s0);
  g.scale(f, f, f);
  const rc = centroid(real.body), gc = centroid(g), sx = rc[0] - gc[0], sz = rc[1] - gc[1];
  g.translate(sx, 0, sz);
  if (delta) for (let i = 0; i < delta.count; i++) delta.setXYZ(i, delta.getX(i) * f, delta.getY(i) * f, delta.getZ(i) * f);
  finish(g);
  real.body.dispose();
  const patNose = geo.nose, patLen = geo.len;
  geo.nose = geo.nose * squash * f + sz; geo.len *= squash * f;
  geo.patNose = patNose; geo.patLen = patLen;
  // ほっぺと口(座標は、できあがりのもの)
  let face = null;
  if (paint && look !== 'a' && C.cheek) {
    const headZ = z => (C.head ? HEAD[2] + (z - HEAD[2]) * head : z) * squash * f;
    const headX = x => x * (C.head ? head : wide) * f;
    const m = C.mouth;
    face = C.turned
      ? { crab: true, offset: [sx, sz], mouth: [0, 1, 0, 0], cheek: [C.cheek[0] * wide * f, C.cheek[1] * wide * f, C.cheek[2] * f] }
      : { other: true, offset: [sx, sz], mouth: m ? [headZ(m[0]), headX(m[1]), m[2] * f, m[3] * f] : [0, 1, 0, 0], cheek: [headX(C.cheek[0]), headZ(C.cheek[1]), C.cheek[2] * head * f] };
  }
  if (face) {
    if (face.crab) face.cheek[1] += sx;
    else { face.cheek[1] += sz; if (face.mouth[3]) face.mouth[0] += sz; }
  }
  geo.face = face;
  return geo;
}
