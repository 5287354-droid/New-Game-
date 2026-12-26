// 手続きで形を組み立てる道具。
// 属性: aFx = (部位, しなり 0..1, 左右 ±1, 位相) / aUv = 模様の座標 / aAux = 目の中心からの向き など
import * as THREE from '../../../vendor/three.min.js';

export const PART = {
  BODY: 0, EYE: 1, BARBEL: 2, LEG: 3, CLAW: 4, SHELL: 5, SKIN: 6,
  TAIL: 10, PECTORAL: 11, DORSAL: 12, VENTRAL: 13,
};

export class Builder {
  // q: 分割の細かさ(1 が大写し用)
  constructor(q = 1) { this.q = q; this.p = []; this.fx = []; this.uv = []; this.aux = []; this.idx = []; this.d = new Map(); }
  get count() { return this.p.length / 3; }
  n(x, min) { return Math.max(Math.min(x, min), Math.round(x * this.q)); }
  vert(pos, fx, uv = [0, 0], aux = 0) {
    this.p.push(pos[0], pos[1], pos[2]); this.fx.push(fx[0], fx[1], fx[2], fx[3]); this.uv.push(uv[0], uv[1]); this.aux.push(aux);
    return this.count - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  // rows × cols の格子。fn(i,j) は vert の番号。wrap で円周を閉じる
  grid(rows, cols, ids, wrap) {
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < (wrap ? cols : cols - 1); j++) {
      const a = ids[i][j], b = ids[i][(j + 1) % cols], c = ids[i + 1][j], d = ids[i + 1][(j + 1) % cols];
      this.tri(a, c, b); this.tri(b, c, d);
    }
  }
  // 閉じた立体の向きを外向きにそろえる(体積の符号で判定)
  orient(from) {
    let vol = 0; const P = this.p, I = this.idx, o = I[from] * 3;
    for (let k = from; k < I.length; k += 3) {
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      const ax = P[a] - P[o], ay = P[a + 1] - P[o + 1], az = P[a + 2] - P[o + 2];
      const bx = P[b] - P[o], by = P[b + 1] - P[o + 1], bz = P[b + 2] - P[o + 2];
      const cx = P[c] - P[o], cy = P[c + 1] - P[o + 1], cz = P[c + 2] - P[o + 2];
      vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    }
    if (vol < 0) for (let k = from; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
  }
  // 輪を順に並べ、両端を点で閉じた立体。rings: [[pos...]...]
  closed(rings, start, end, meta) {
    const from = this.idx.length;
    const ids = rings.map((r, i) => r.map((p, j) => { const m = meta(i, j, p); return this.vert(p, m.fx, m.uv, m.aux); }));
    const n = rings[0].length;
    const m0 = meta(-1, 0, start), m1 = meta(rings.length, 0, end);
    const s = this.vert(start, m0.fx, m0.uv, m0.aux), e = this.vert(end, m1.fx, m1.uv, m1.aux);
    this.grid(rings.length, n, ids, true);
    for (let j = 0; j < n; j++) {
      this.tri(s, ids[0][j], ids[0][(j + 1) % n]);
      this.tri(e, ids[rings.length - 1][(j + 1) % n], ids[rings.length - 1][j]);
    }
    this.orient(from);
  }
  // 平たい水かき。道すじにそって幅 rx・厚み ry の輪を並べ、先は扇のふちで閉じる
  paddle(path, rx, ry, segs, rad, fx) {
    segs = this.n(segs, 5); rad = this.n(rad, 6);
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
    const rings = [], up = new THREE.Vector3(0, 1, 0);
    let side, tg, c;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      c = curve.getPointAt(t); tg = curve.getTangentAt(t);
      side = new THREE.Vector3().crossVectors(up, tg).normalize();
      const v = new THREE.Vector3().crossVectors(tg, side);
      rings.push(Array.from({ length: rad }, (_, j) => {
        const a = j / rad * Math.PI * 2;
        const q = c.clone().addScaledVector(side, Math.cos(a) * rx(t)).addScaledVector(v, Math.sin(a) * ry(t));
        return [q.x, q.y, q.z];
      }));
    }
    const s = curve.getPointAt(0), e = c.clone().addScaledVector(tg, rx(1) * 0.3);
    this.closed(rings, [s.x, s.y, s.z], [e.x, e.y, e.z], (i, j) => {
      const t = Math.min(1, Math.max(0, i / segs));
      return { fx: fx(t), uv: [t * 0.5, j / rad], aux: 0 };
    });
    return { end: c, dir: tg, side };
  }
  // 道すじ path にそった管。rx, ry は t(0..1) の関数
  tube(path, rx, ry, segs, rad, fx, uvScale = 1) {
    segs = this.n(segs, 3); rad = this.n(rad, 4);
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
    const rings = [], up = new THREE.Vector3(0, 1, 0);
    let len = curve.getLength();
    for (let i = 0; i <= segs; i++) {
      const t = 0.02 + 0.96 * i / segs, c = curve.getPointAt(t), tg = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(up, tg);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      const v = new THREE.Vector3().crossVectors(tg, side);
      const ring = [];
      for (let j = 0; j < rad; j++) {
        const a = j / rad * Math.PI * 2;
        const q = c.clone().addScaledVector(side, Math.cos(a) * rx(t)).addScaledVector(v, Math.sin(a) * ry(t));
        ring.push([q.x, q.y, q.z]);
      }
      rings.push(ring);
    }
    const s = curve.getPointAt(0), e = curve.getPointAt(1);
    this.closed(rings, [s.x, s.y, s.z], [e.x, e.y, e.z], (i, j) => {
      const t = Math.min(1, Math.max(0, i / segs));
      return { fx: fx(t), uv: [t * len * uvScale, j / rad], aux: 0 };
    });
  }
  // 楕円体。gaze を渡すと aux = 目の正面との内積
  ball(c, r, rot, fx, gaze, lat = 10, lon = 14) {
    lat = this.n(lat, gaze ? 6 : 4); lon = this.n(lon, gaze ? 8 : 5);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0])));
    const g = gaze ? new THREE.Vector3(...gaze).normalize() : null;
    // 目のときは極を正面に向ける
    if (g) q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), g);
    const at = (th, ph) => {
      const d = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
      const v = new THREE.Vector3(d.x * r[0], d.y * r[1], d.z * r[2]).applyQuaternion(q);
      return [c[0] + v.x, c[1] + v.y, c[2] + v.z];
    };
    const rings = [];
    for (let i = 1; i < lat; i++) rings.push(Array.from({ length: lon }, (_, j) => at(i / lat * Math.PI, j / lon * Math.PI * 2)));
    this.closed(rings, at(0, 0), at(Math.PI, 0), (i, j, p) => ({
      fx: fx, uv: [p[2], p[0]], aux: g ? Math.cos(Math.min(lat, Math.max(0, i + 1)) / lat * Math.PI) : 0,
    }));
  }
  // 薄いひれ。fn(u,v) → 座標。u は横、v は根もと 0 → 先 1
  sheet(nu, nv, fn, type, side, phase, flex = 1) {
    nu = this.n(nu, 10); nv = this.n(nv, 4);
    const ids = [];
    for (let j = 0; j <= nv; j++) {
      ids.push([]);
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv;
        ids[j].push(this.vert(fn(u, v), [type, v * flex, side, phase], [u, v]));
      }
    }
    this.grid(nv + 1, nu + 1, ids, false);
  }
  // from 以降の頂点について、同じ手順で作った other の姿勢との差を持たせる
  morph(from, other) {
    for (let i = from; i < this.count; i++) {
      const j = (i - from) * 3;
      this.d.set(i, [other.p[j] - this.p[i * 3], other.p[j + 1] - this.p[i * 3 + 1], other.p[j + 2] - this.p[i * 3 + 2]]);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.fx, 4));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aAux', new THREE.Float32BufferAttribute(this.aux, 1));
    const d = new Float32Array(this.count * 3);
    for (const [i, v] of this.d) d.set(v, i * 3);
    g.setAttribute('aDelta', new THREE.BufferAttribute(d, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.boundingSphere.radius *= 1.5;
    return g;
  }
}

// 制御点 [s, 値] を、行きすぎない 3 次曲線でつなぐ
export function curve(pts) {
  const n = pts.length, d = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  const m = pts.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return s => {
    if (s <= pts[0][0]) return pts[0][1];
    if (s >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (s > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (s - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return pts[i][1] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + pts[i + 1][1] * (-2 * t3 + 3 * t2) + m[i + 1] * h * (t3 - t2);
  };
}
