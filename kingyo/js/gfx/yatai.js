// 屋台通り(設計 32・36 章): 夜の縁日の一本道に屋台が 4 つ。寄進の段で通りが育つ。
// 舞台の新しい見え方 'yatai'。自分の場面と透視カメラを持ち、舞台が post.target に描く(にじみは共通)。
//   setStage(0..6) / setX(0..1) / focus(id|null) / at(px,py) → id|null / spots() / update(dt)
//   release() は GPU の形と絵だけ手放す(プログラムと CPU の形は残るので、戻ればすぐ)
import * as THREE from '../../vendor/three.min.js';
import { NOISE } from './glsl.js';
import { noiseUniforms } from './noise.js';

export const YATAI_IDS = ['shikake', 'poi', 'sodate', 'fuda'];
export const YATAI_NAMES = { shikake: '仕掛け屋', poi: 'ポイ職人', sodate: '金魚の育て屋', fuda: '寄進の札所' };
const SPACING = 5.2, XS = [-7.8, -2.6, 2.6, 7.8];
// 店の主は生き物の班(creatures/keepers.js)。読めない時は主なしで開く
let makeKeeper = null;
const keeperMod = import('./creatures/keepers.js').then((m) => { makeKeeper = m.makeKeeper; }).catch(() => {});
const NL = 16;                       // 灯りの数
const col = (h) => new THREE.Color(h);
const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// ---- 字と絵の 1 枚(看板・のれん・提灯・のぼり) ----
const ATLAS = 1024;
let brushFont = null;
function loadBrush() {
  if (brushFont) return brushFont;
  if (typeof FontFace === 'undefined') return (brushFont = Promise.resolve());
  const face = (file, range) => new FontFace('YataiBrush', `url(${new URL('../../assets/fonts/' + file, import.meta.url)})`, range ? { unicodeRange: range } : {});
  brushFont = Promise.all([face('yuji-jp.woff2'), face('yuji-latin.woff2', 'U+0000-00FF')].map((f) => { document.fonts.add(f); return f.load(); })).catch(() => {});
  return brushFont;
}
function makeAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS;
  const rect = {};
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
  const paint = () => {
    g.clearRect(0, 0, ATLAS, ATLAS);
    const brush = "'YataiBrush', 'Yuji', serif";
    const text = (key, x, y, w, h, str, color, size, vertical = false) => {
      rect[key] = [x / ATLAS, 1 - (y + h) / ATLAS, w / ATLAS, h / ATLAS];
      g.save(); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (vertical) {
        const step = Math.min(size * 1.04, h / str.length);
        g.font = `${Math.min(size, step)}px ${brush}`;
        [...str].forEach((c, i) => g.fillText(c, x + w / 2, y + h / 2 + (i - (str.length - 1) / 2) * step));
      } else {
        let s = size; g.font = `${s}px ${brush}`;
        const m = g.measureText(str).width; if (m > w * 0.92) g.font = `${s * w * 0.92 / m}px ${brush}`;
        g.fillText(str, x + w / 2, y + h / 2);
      }
      g.restore();
    };
    // 看板 4 枚
    ['shikake', 'poi', 'sodate', 'fuda'].forEach((id, i) => text('sign_' + id, 0, i * 112, 512, 112, YATAI_NAMES[id], '#ffd986', 82));
    // のれんの字
    text('nr_shikake', 512, 0, 256, 128, '仕掛', '#f6ecd4', 104); text('nr_poi', 768, 0, 256, 128, 'ポイ', '#fff2dc', 104);
    text('nr_sodate', 512, 128, 256, 128, '金魚', '#12604e', 104); text('nr_fuda', 768, 128, 256, 128, '寄進', '#8a1c10', 104);
    // 提灯の 1 字
    ['仕', '掛', '掬', '育', '寄', '祭', '金', '魚'].forEach((c, i) => text('ch' + i, 512 + i % 4 * 128, 256 + (i >> 2) * 128, 128, 128, c, '#2a0805', 104));
    // のぼり(縦)
    text('nb_kin', 0, 448, 128, 576, '金魚すくい', '#fff4e0', 100, true);
    text('nb_ki', 128, 448, 128, 576, '奉納 金魚夜行', '#2a0c06', 80, true);
    text('nb_na', 256, 448, 128, 576, '名は残さず', '#2a0c06', 96, true);
    // 寄進の札(縦の小さな板)
    ['壱', '弐', '参', '志', '縁', '灯', '福', '夜'].forEach((c, i) => text('fd' + i, 384 + i * 64, 512, 64, 128, c, '#1c0c06', 52, true));
    // 紋: 丸に金魚
    const crest = (x, y, color) => {
      g.save(); g.translate(x + 64, y + 64); g.strokeStyle = g.fillStyle = color; g.lineWidth = 7;
      g.beginPath(); g.arc(0, 0, 54, 0, 7); g.stroke();
      g.beginPath(); g.ellipse(-2, -10, 17, 27, 0.5, 0, 7); g.fill();
      g.beginPath(); g.moveTo(-8, 10); g.bezierCurveTo(-44, 14, -40, 46, -18, 40); g.quadraticCurveTo(-18, 24, -2, 16);
      g.bezierCurveTo(8, 48, 38, 42, 30, 20); g.quadraticCurveTo(18, 24, 4, 8); g.fill(); g.restore();
    };
    rect.crest = [640 / ATLAS, 1 - (640 + 128) / ATLAS, 128 / ATLAS, 128 / ATLAS]; crest(640, 640, '#f6ecd4');
    tex.needsUpdate = true;
  };
  paint();                                    // 字の場所(rect)は先に決まる
  const ready = loadBrush().then(paint);      // 書体が届いてから描き直す
  return { tex, rect, ready };
}

// ---- 形をためて、材質ごとに 1 つへまとめる ----
// mat: 0 木 1 布 2 紙の灯り 3 漆 4 金 5 字の板 6 字の提灯 7 光る物 8 影の人 9 石
function createBuilder() {
  const P = [], N = [], UV = [], C = [], M = [], A = [];
  const m4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), n3 = new THREE.Matrix3();
  function add(geo, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, c = 0xffffff, mat = 0, rect = null, sway = 0, pivot = null, spin = 0, uvw = null } = o;
    m4.compose(pos.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), v.set(sx, sy, sz));
    n3.getNormalMatrix(m4);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, color = col(c);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m4); P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z);
      let U = uv ? uv.getX(i) : 0, V = uv ? uv.getY(i) : 0;
      if (rect) {       // uvw: 形の uv のうち字を置く範囲 [u0,v0,幅,高さ]。外は地の色
        if (uvw) { U = (U - uvw[0]) / uvw[2]; V = (V - uvw[1]) / uvw[3]; }
        const inside = U >= -0.001 && U <= 1.001 && V >= -0.001 && V <= 1.001;
        if (uvw && !inside) { UV.push(-1 - U, V); } else UV.push(rect[0] + U * rect[2], rect[1] + V * rect[3]);
      } else UV.push(U, V);
      C.push(color.r, color.g, color.b); M.push(mat);
      // A: 風車は xy = 軸、z = 向き、w = -速さ。ほかは w = 揺れの大きさ
      if (pivot) A.push(pivot[0], pivot[1], Math.sign(spin), -Math.abs(spin));     // z は回る向き
      else A.push(0, 0, 0, typeof sway === 'function' ? sway(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0) : sway);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    const set = (name, arr, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(arr, size));
    set('position', P, 3); set('normal', N, 3); set('uv', UV, 2); set('aCol', C, 3); set('aMat', M, 1); set('aAnim', A, 4);
    g.computeBoundingSphere();
    return g;
  }
  const box = (w, h, d, o) => add(new THREE.BoxGeometry(w, h, d), o);
  const cyl = (rt, rb, h, o, seg = 12, open = false) => add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), o);
  const ball = (r, o, ws = 14, hs = 10) => add(new THREE.SphereGeometry(r, ws, hs), o);
  const plane = (w, h, o, ws = 1, hs = 1) => add(new THREE.PlaneGeometry(w, h, ws, hs), o);
  const torus = (r, t, o, rs = 8, ts = 24, arc) => add(new THREE.TorusGeometry(r, t, rs, ts, arc), o);
  return { add, box, cyl, ball, plane, torus, geometry, get count() { return P.length / 3; } };
}

// 提灯: 胴(紙)と上下の黒い輪。glyph があれば正面に 1 字
function chochin(b, x, y, z, r, o = {}) {
  const { c = 0xff5a22, glyph = null, sway = 0.02, h = 1.25, pivot = null } = o;
  const prof = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, a = (t - 0.5) * Math.PI * 0.86; prof.push(new THREE.Vector2(r * Math.cos(a) * 1.02, r * h * Math.sin(a) / Math.sin(0.43 * Math.PI))); }
  // LatheGeometry の u は +Z から。正面(u=0)の継ぎ目を後ろへ回す
  b.add(new THREE.LatheGeometry(prof, 18, Math.PI, Math.PI * 2), { x, y, z, c, mat: glyph ? 6 : 2, rect: glyph, uvw: glyph ? [0.34, 0.2, 0.32, 0.6] : null, sway });
  for (const s of [1, -1]) b.cyl(r * 0.52, r * 0.52, r * 0.2, { x, y: y + s * r * h * 1.02, z, c: 0x140a08, mat: 3, sway }, 12);
}

function stall(b, glass, i, atlas) {
  const X = XS[i], id = YATAI_IDS[i], R = atlas.rect, rnd = rng(31 + i * 977);
  const wood = 0x6e3a1c, woodD = 0x3a1d10;
  const cloth = [0x1d3466, 0xa82414, 0x14544a, 0xb8ae98][i];
  const roofA = [0x22406e, 0xb22a14, 0x1c5e50, 0x5a2a6a][i];
  const noren = [0x9a2614, 0x1b2c5c, 0xb4ab94, 0xb4ab94][i];       // のれんは屋根と違う色
  // 柱
  for (const sx of [-1.78, 1.78]) for (const z of [0.72, -0.95]) b.box(0.13, 4.0, 0.13, { x: X + sx, y: 2.0, z, c: wood, mat: 0 });
  // 台: 腰板・前掛けの布・天板
  b.box(3.5, 1.14, 0.08, { x: X, y: 0.57, z: 0.62, c: woodD, mat: 0 });
  b.plane(3.56, 0.82, { x: X, y: 0.74, z: 0.69, c: cloth, mat: 1, sway: (u, v) => (1 - v) * 0.02 }, 16, 3);
  b.plane(0.66, 0.66, { x: X, y: 0.74, z: 0.715, c: i === 3 ? 0x8a1c10 : cloth, mat: 5, rect: R.crest });
  b.box(3.72, 0.1, 0.92, { x: X, y: 1.2, z: 0.34, c: 0x8a1a0e, mat: 3 });
  b.box(3.74, 0.035, 0.05, { x: X, y: 1.235, z: 0.81, c: 0xd9a441, mat: 4 });
  // 奥の板壁と棚
  for (let k = 0; k < 9; k++) b.box(0.385, 3.5, 0.06, { x: X - 1.55 + k * 0.388, y: 1.95, z: -1.0, c: rnd() < 0.5 ? 0x4a2614 : 0x3e2011, mat: 0 });
  for (const y of [1.95, 2.72]) b.box(3.45, 0.07, 0.34, { x: X, y, z: -0.82, c: wood, mat: 0 });
  // 屋根: 天幕の縞と、前の垂れ(丸いひだ)
  for (let k = 0; k < 10; k++) b.box(0.405, 0.05, 2.3, { x: X - 1.824 + k * 0.405, y: 4.12, z: 0.02, rx: 0.2, c: k % 2 ? 0xe9dfc6 : roofA, mat: 1 });
  for (let k = 0; k < 10; k++) {
    const x = X - 1.824 + k * 0.405, c = k % 2 ? 0xe9dfc6 : roofA;
    b.plane(0.405, 0.24, { x, y: 3.78, z: 1.165, c, mat: 1, sway: 0.008 });
    b.add(new THREE.CircleGeometry(0.2025, 10, Math.PI, Math.PI), { x, y: 3.66, z: 1.166, c, mat: 1, sway: 0.012 });
  }
  b.box(4.1, 0.09, 0.09, { x: X, y: 3.91, z: 1.17, c: woodD, mat: 0 });
  // 看板
  b.box(2.86, 0.72, 0.1, { x: X, y: 4.38, z: 1.0, c: woodD, mat: 3 });
  b.box(2.72, 0.6, 0.02, { x: X, y: 4.38, z: 1.055, c: 0x1c0d08, mat: 3 });
  for (const s of [-1, 1]) { b.box(0.05, 0.66, 0.04, { x: X + s * 1.37, y: 4.38, z: 1.07, c: 0xd9a441, mat: 4 }); }
  for (const s of [-1, 1]) b.box(2.79, 0.04, 0.04, { x: X, y: 4.38 + s * 0.325, z: 1.07, c: 0xd9a441, mat: 4 });
  b.plane(2.6, 0.57, { x: X, y: 4.38, z: 1.075, c: 0x1c0d08, mat: 5, rect: R['sign_' + id] });
  // のれん: 5 枚。下ほど揺れる
  b.cyl(0.035, 0.035, 3.6, { x: X, y: 3.6, z: 0.8, rz: Math.PI / 2, c: woodD, mat: 0 }, 8);
  const nw = 0.7;
  for (let k = 0; k < 5; k++) {
    const x = X + (k - 2) * (nw + 0.012), short = k === 2 ? 0.30 : 0.52;
    b.plane(nw, short, { x, y: 3.57 - short / 2, z: 0.82, c: noren, mat: 1, sway: (u, v) => (1 - v) * (0.07 + 0.02 * Math.sin(k * 2.3)) }, 3, 6);
  }
  // 両端の布の字
  for (const s of [-1, 1]) b.plane(0.66, 0.34, { x: X + s * 0.72, y: 3.29, z: 1.0, c: noren, mat: 5, rect: R['nr_' + id], sway: 0.03 });     // 揺れる布と紙垂より手前
  // 提灯(前の柱)
  chochin(b, X - 1.92, 2.96, 1.05, 0.29, { glyph: R['ch' + [0, 2, 3, 4][i]], c: i === 3 ? 0xffe2b0 : 0xff5a22 });
  chochin(b, X + 1.92, 2.96, 1.05, 0.29, { glyph: R['ch' + [1, 5, 6, 7][i]], c: i === 3 ? 0xffe2b0 : 0xff5a22 });
  for (const s of [-1, 1]) b.cyl(0.008, 0.008, 0.5, { x: X + s * 1.92, y: 3.55, z: 1.05, c: 0x100806, mat: 0 }, 4);
  goods[id](b, glass, X, rnd, atlas);
}

// ---- 店ごとの品 ----
const bag = (b, glass, x, y, z, fish) => {                   // 金魚袋
  glass.ball(0.17, { x, y, z, sy: 1.15, c: 0xbfe6ff, mat: 1 }, 14, 10);
  glass.cyl(0.03, 0.1, 0.14, { x, y: y + 0.23, z, c: 0xbfe6ff, mat: 1 }, 10, true);
  b.torus(0.035, 0.012, { x, y: y + 0.3, z, rx: Math.PI / 2, c: 0xd02818, mat: 3 });
  b.cyl(0.004, 0.004, 0.5, { x, y: y + 0.55, z, c: 0xd02818, mat: 1 }, 4);
  for (const [dx, dy, c, a] of fish) {
    b.ball(0.05, { x: x + dx, y: y + dy, z: z + 0.05, sx: 1.45, rz: a, c, mat: 7 }, 8, 6);
    b.add(new THREE.ConeGeometry(0.045, 0.09, 4), { x: x + dx - 0.095 * Math.cos(a), y: y + dy - 0.095 * Math.sin(a), z: z + 0.05, rz: a - Math.PI / 2, sz: 0.3, c, mat: 7 });
  }
};
const jar = (b, x, y, z, c, lid = 0x8a1a0e) => {
  b.add(new THREE.LatheGeometry([[0, 0], [0.13, 0.01], [0.17, 0.12], [0.15, 0.26], [0.08, 0.31], [0.09, 0.35]].map((p) => new THREE.Vector2(...p)), 14), { x, y, z, c, mat: 3 });
  b.cyl(0.1, 0.1, 0.04, { x, y: y + 0.365, z, c: lid, mat: 1 }, 12);
};
const goods = {
  shikake(b, glass, X, rnd) {
    const cs = [0x8a5a2a, 0x2a5a6a, 0x6a2a50, 0x50601e, 0x8a3018];
    for (let k = 0; k < 7; k++) jar(b, X - 1.35 + k * 0.45, 1.985, -0.82, cs[k % 5]);
    // 花火玉: 紙を貼った丸玉
    for (let k = 0; k < 6; k++) {
      const x = X - 1.3 + k * 0.52;
      b.ball(0.17, { x, y: 2.93, z: -0.8, c: [0xc8321c, 0xe0a828, 0x2a4a9a][k % 3], mat: 1 });
      b.torus(0.173, 0.012, { x, y: 2.93, z: -0.8, rx: Math.PI / 2, c: 0xf0e2bc, mat: 1 });
      b.torus(0.173, 0.012, { x, y: 2.93, z: -0.8, ry: 0.6, c: 0xf0e2bc, mat: 1 });
      b.cyl(0.012, 0.012, 0.09, { x: x + 0.03, y: 3.13, z: -0.8, rz: -0.5, c: 0xd8b060, mat: 0 }, 5);
    }
    // 吊るした鈴
    for (let k = 0; k < 4; k++) {
      const x = X - 1.5 + k * 0.17, y = 2.66 - (k % 2) * 0.2;
      b.cyl(0.005, 0.005, 3.5 - y, { x, y: (3.5 + y) / 2, z: 0.45, c: 0xc02818, mat: 1 }, 4);
      b.ball(0.072, { x, y, z: 0.45, c: 0xe8b848, mat: 4 });
      b.box(0.1, 0.012, 0.012, { x, y: y - 0.045, z: 0.515, c: 0x3a2408, mat: 0 });
    }
    // 台の上: 撒き餌の袋と香の壺(湯気)、水風船
    for (let k = 0; k < 3; k++) {
      const x = X + 0.75 + k * 0.33, z = 0.45 - (k % 2) * 0.2;
      b.ball(0.15, { x, y: 1.36, z, sy: 0.85, c: 0xc8a870, mat: 1 });
      b.cyl(0.05, 0.09, 0.12, { x, y: 1.52, z, c: 0xc8a870, mat: 1 }, 8, true);
      b.torus(0.06, 0.012, { x, y: 1.48, z, rx: Math.PI / 2, c: 0xa02010, mat: 3 });
    }
    jar(b, X - 1.25, 1.25, 0.45, 0x2a3a40, 0x3a2408);
    b.cyl(0.42, 0.34, 0.16, { x: X - 0.62, y: 1.33, z: 0.45, c: 0x6a3416, mat: 0 }, 20, true);
    for (let k = 0; k < 6; k++) b.ball(0.11, { x: X - 0.62 + Math.cos(k * 1.05) * 0.22, y: 1.36 + (k % 3) * 0.02, z: 0.45 + Math.sin(k * 1.05) * 0.2, c: [0xe83828, 0x2878d0, 0xf0b020, 0x30a060, 0xe85890, 0x8050c0][k], mat: 3 });
  },
  poi(b, glass, X, rnd) {
    // 8 本のポイを並べた板
    const looks = [0xff6a86, 0x6fae3a, 0x2a50b0, 0xf0b838, 0x9affb0, 0xc82a10, 0xf6f0e0, 0x9ad8ff];
    for (let k = 0; k < 8; k++) {
      const x = X + [-1.42, -0.9, 0.9, 1.42][k % 4], y = k < 4 ? 2.74 : 1.98, z = -0.58, big = k === 5 ? 1.12 : 1;
      b.torus(0.235 * big, 0.026, { x, y, z, c: looks[k], mat: k === 3 ? 4 : k === 4 ? 7 : 3 }, 8, 28);
      b.add(new THREE.CircleGeometry(0.225 * big, 24), { x, y, z: z - 0.01, c: k === 7 ? 0xaebcd2 : 0xc4b89e, mat: 1 });
      b.box(0.06, 0.34, 0.03, { x, y: y - 0.39 * big, z, c: k === 1 ? 0x8ab050 : k === 6 ? 0xe8dcc0 : looks[k], mat: k === 6 ? 0 : 3 });
    }
    // 台の上: 輪の束と紙、削りかけの竹
    for (let k = 0; k < 4; k++) b.torus(0.25, 0.022, { x: X - 1.15, y: 1.28 + k * 0.045, z: 0.42, rx: Math.PI / 2, rz: k, c: 0xc89858, mat: 0 });
    for (let k = 0; k < 6; k++) b.box(0.6, 0.012, 0.42, { x: X + 1.1, y: 1.262 + k * 0.013, z: 0.4, ry: (k % 3) * 0.07, c: 0xf2ecdc, mat: 1 });
    b.cyl(0.02, 0.02, 0.8, { x: X - 0.45, y: 1.28, z: 0.6, rz: Math.PI / 2, ry: 0.3, c: 0xa8b860, mat: 0 }, 8);
  },
  sodate(b, glass, X, rnd) {
    const red = 0xff4a20, white = 0xffe8d8, gold = 0xffb838, black = 0x20141c;
    [[-1.45, 2.66, red], [-1.0, 2.46, gold], [1.05, 2.5, white], [1.48, 2.7, black]].forEach(([dx, y, c], k) => bag(b, glass, X + dx, y, 0.5, [[-0.03, -0.03, c, 0.3], [0.05, 0.06, k % 2 ? red : white, 2.8]]));
    for (let k = 0; k < 4; k++) {                               // 棚の金魚鉢
      const x = X - 1.25 + k * 0.83;
      glass.ball(0.29, { x, y: 2.24, z: -0.8, sy: 0.9, c: 0xa8dcff, mat: 1 }, 18, 12);
      b.torus(0.17, 0.028, { x, y: 2.49, z: -0.8, rx: Math.PI / 2, c: 0x2a60b0, mat: 3 });
      for (let j = 0; j < 2; j++) {
        const fx = x - 0.08 + j * 0.15, fy = 2.2 + j * 0.09, c = [red, white, gold, black][(k + j) % 4];
        b.ball(0.06, { x: fx, y: fy, z: -0.66, sx: 1.4, c, mat: 7 }, 8, 6);
        b.add(new THREE.ConeGeometry(0.055, 0.1, 4), { x: fx - (j ? -0.11 : 0.11), y: fy, z: -0.66, rz: j ? Math.PI / 2 : -Math.PI / 2, sz: 0.3, c, mat: 7 });
      }
      jar(b, x, 2.755, -0.82, [0x2a5a6a, 0x8a5a2a][k % 2]);
    }
    // 台の上の盥(たらい)と水草
    b.cyl(0.56, 0.48, 0.24, { x: X + 0.98, y: 1.37, z: 0.38, c: 0x8a5428, mat: 0 }, 24, true);
    for (const y of [1.29, 1.46]) b.torus(0.53, 0.018, { x: X + 0.98, y, z: 0.38, rx: Math.PI / 2, c: 0x2a1a10, mat: 3 }, 6, 32);
    glass.add(new THREE.CircleGeometry(0.53, 28), { x: X + 0.98, y: 1.45, z: 0.38, rx: -Math.PI / 2, c: 0x3090c0, mat: 1 });
    for (let k = 0; k < 9; k++) b.add(new THREE.ConeGeometry(0.035, 0.42 + rnd() * 0.3, 5), { x: X - 1.3 + rnd() * 0.3, y: 1.5, z: 0.35 + rnd() * 0.2, rz: (rnd() - 0.5) * 0.6, c: 0x2e7a38, mat: 1 });
    jar(b, X - 1.17, 1.25, 0.42, 0x6a3a20, 0x3a2408);
  },
  fuda(b, glass, X, rnd, atlas) {
    // 寄進の札
    for (let r = 0; r < 2; r++) for (let k = 0; k < 8; k++) {
      const x = X - 1.43 + k * 0.41, y = 2.34 + r * 0.66;
      b.box(0.33, 0.58, 0.05, { x, y, z: -0.9 + r * 0.02, c: 0xd8b076, mat: 0 });
      b.plane(0.26, 0.52, { x, y, z: -0.86 + r * 0.02, c: 0xd8b076, mat: 5, rect: atlas.rect['fd' + ((k + r * 3) % 8)] });
    }
    // 賽銭箱と鈴の緒、紙垂
    b.box(1.1, 0.46, 0.55, { x: X + 0.92, y: 1.48, z: 0.36, c: 0x5a2c14, mat: 0 });
    for (let k = 0; k < 6; k++) b.box(0.09, 0.05, 0.57, { x: X + 0.47 + k * 0.18, y: 1.74, z: 0.36, c: 0x7a4020, mat: 0 });
    for (const s of [-1, 1]) b.box(0.06, 0.5, 0.57, { x: X + 0.92 + s * 0.53, y: 1.48, z: 0.36, c: 0xd9a441, mat: 4 });
    b.cyl(0.035, 0.035, 3.5, { x: X, y: 3.42, z: 0.93, rz: Math.PI / 2, c: 0xc8a860, mat: 1 }, 8);
    for (const sx of [-1.45, -0.13, 0.05, 1.4]) for (let j = 0; j < 2; j++) b.plane(0.12, 0.13, { x: X + sx + (j % 2) * 0.07, y: 3.36 - j * 0.125, z: 0.945, c: 0xfdfaf0, mat: 1, sway: 0.02 + j * 0.012 });
    // 三方に盛った小判
    b.box(0.5, 0.2, 0.4, { x: X - 1.05, y: 1.35, z: 0.45, c: 0xd8b880, mat: 0 });
    for (let k = 0; k < 14; k++) b.cyl(0.075, 0.075, 0.018, { x: X - 1.05 + (rnd() - 0.5) * 0.34, y: 1.465 + k * 0.006, z: 0.45 + (rnd() - 0.5) * 0.24, sz: 1.35, ry: rnd() * 3, c: 0xffc840, mat: 4 }, 12);
  },
};

// ---- 寄進の段で増える物 ----
function lanternRows(b, atlas) {
  const rows = [[-4.1, 6.8, 0.22], [-6.8, 8.1, 0.25], [-10.8, 9.3, 0.3]];
  rows.forEach(([z, y0, r], k) => {
    for (let s = -5; s < 5; s++) {
      const a = s * 5.2, n = 5;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = a + t * 5.2, y = y0 - Math.sin(t * Math.PI) * 0.55;
        chochin(b, x, y, z, r, { c: (i + k) % 3 === 2 ? 0xffd9a0 : 0xff4a1c, sway: 0.05, h: 1.15 });
        b.box(5.2 / n, 0.014, 0.014, { x, y: y + r * 1.45, z, rz: -Math.cos(t * Math.PI) * 0.3, c: 0x140c0a, mat: 0 });
      }
    }
  });
}
function banners(b, atlas) {
  const R = atlas.rect, rnd = rng(77);
  [-10.4, -5.2, 0, 5.2, 10.4].forEach((x, i) => {
    const z = -0.55, c = [0xb01c10, 0xf2e8d0, 0x1c3a78, 0xf2e8d0, 0xb01c10][i];
    b.cyl(0.04, 0.05, 5.2, { x: x - 0.36, y: 2.6, z, c: 0x7a5a30, mat: 0 }, 8);
    b.cyl(0.025, 0.025, 0.74, { x, y: 5.1, z, rz: Math.PI / 2, c: 0x7a5a30, mat: 0 }, 6);
    b.plane(0.66, 3.5, { x, y: 3.32, z, c, mat: 1, sway: (u, v) => u * 0.09 + (1 - v) * 0.03 }, 6, 20);
    b.plane(0.5, 3.1, { x, y: 3.32, z: z + 0.012, c, mat: 5, rect: R[c === 0xf2e8d0 ? 'nb_ki' : 'nb_kin'], sway: 0.05 }, 3, 16);
  });
  // 風車: 屋台のあいだの棒に 3 つずつ
  [-5.2, 0, 5.2, -10.4, 10.4].forEach((x) => {
    const z = 1.0;
    b.cyl(0.02, 0.025, 2.1, { x, y: 1.05, z: z - 0.06, c: 0x8a6a38, mat: 0 }, 6);
    [[0, 2.14], [-0.34, 1.66], [0.34, 1.5]].forEach(([dx, y], k) => {
      if (dx) b.cyl(0.012, 0.012, 0.4, { x: x + dx / 2, y: y - 0.1, z: z - 0.05, rz: Math.PI / 2 - Math.sign(dx) * 0.5, c: 0x8a6a38, mat: 0 }, 5);
      const pivot = [x + dx, y, z], spin = (1.4 + rnd()) * (k % 2 ? -1 : 1);
      for (let p = 0; p < 6; p++) {
        const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.27, 0.03); s.quadraticCurveTo(0.21, 0.19, 0.08, 0.17); s.lineTo(0, 0);
        const g = new THREE.ShapeGeometry(s, 4);
        g.rotateZ(p / 6 * Math.PI * 2); g.translate(x + dx, y, z + p * 0.002);
        b.add(g, { c: [0xff3a20, 0xffc830, 0x2a90e0, 0xf8f0e0, 0x30b060, 0xff6a90][(p + k * 2) % 6], mat: 1, pivot, spin });
      }
      b.ball(0.035, { x: x + dx, y, z: z + 0.04, c: 0xe8b848, mat: 4 }, 8, 6);
    });
  });
}
function yagura(b, atlas) {
  const wood = 0x8a4a22;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(0.13, 0.17, 7.0, { x: sx * 1.45, y: 3.4, z: sz * 1.0, rz: sx * 0.05, c: wood, mat: 0 }, 10);
  for (const y of [2.2, 4.2]) for (const sz of [-1, 1]) for (const s of [-1, 1]) b.box(3.4, 0.11, 0.11, { x: 0, y, z: sz * 1.05, rz: s * 0.55, c: wood, mat: 0 });
  b.box(3.9, 0.22, 2.7, { x: 0, y: 6.0, z: 0, c: wood, mat: 0 });
  for (let k = 0; k < 12; k++) b.plane(0.33, 0.95, { x: -1.815 + k * 0.33, y: 5.45, z: 1.37, c: k % 2 ? 0xf2ead6 : 0xc01c10, mat: 1, sway: (u, v) => (1 - v) * 0.05 }, 2, 4);
  // 欄干
  b.box(3.9, 0.1, 0.1, { x: 0, y: 6.7, z: 1.3, c: 0xb02414, mat: 3 });
  for (let k = 0; k < 9; k++) b.box(0.09, 0.62, 0.09, { x: -1.9 + k * 0.475, y: 6.4, z: 1.3, c: 0xb02414, mat: 3 });
  // 太鼓(正面向き)とたたき手
  b.add(new THREE.LatheGeometry([[0.5, -0.45], [0.66, -0.25], [0.7, 0], [0.66, 0.25], [0.5, 0.45]].map((p) => new THREE.Vector2(...p)), 24), { x: 0, y: 7.15, z: 0.25, rx: Math.PI / 2, c: 0x8a2410, mat: 3 });
  b.add(new THREE.CircleGeometry(0.5, 28), { x: 0, y: 7.15, z: 0.7, c: 0xe8d8b0, mat: 1 });
  b.torus(0.3, 0.035, { x: 0, y: 7.15, z: 0.71, c: 0x20100a, mat: 3 });
  for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; b.ball(0.035, { x: Math.cos(a) * 0.55, y: 7.15 + Math.sin(a) * 0.55, z: 0.65, c: 0xd9a441, mat: 4 }, 6, 4); }
  // 屋根と四隅の柱
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.12, 2.4, 0.12, { x: sx * 1.7, y: 7.3, z: sz * 1.1, c: wood, mat: 0 });
  b.add(new THREE.ConeGeometry(2.9, 1.25, 4), { x: 0, y: 9.1, z: 0, ry: Math.PI / 4, sz: 0.72, c: 0x2a3058, mat: 3 });
  b.box(4.2, 0.14, 3.0, { x: 0, y: 8.48, z: 0, c: 0xb02414, mat: 3 });
  b.ball(0.2, { x: 0, y: 9.85, z: 0, c: 0xffc840, mat: 4 });
  for (let k = 0; k < 9; k++) chochin(b, -1.84 + k * 0.46, 8.15, 1.45, 0.2, { c: k % 2 ? 0xffd9a0 : 0xff4a1c, sway: 0.03 });
}
function torii(b, atlas) {
  const red = 0xd23410;
  for (const s of [-1, 1]) {
    b.cyl(0.34, 0.42, 10.6, { x: s * 3.6, y: 5.3, z: 0, rz: s * 0.025, c: red, mat: 3 }, 20);
    b.cyl(0.5, 0.56, 0.6, { x: s * 3.72, y: 0.3, z: 0, c: 0x14100e, mat: 3 }, 20);
  }
  b.box(8.6, 0.46, 0.42, { x: 0, y: 9.0, z: 0, c: red, mat: 3 });
  b.box(0.5, 0.9, 0.3, { x: 0, y: 9.7, z: 0, c: red, mat: 3 });
  const beam = (w, h, d, y, c, mat, lift) => {
    const g = new THREE.BoxGeometry(w, h, d, 24, 1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + lift * Math.pow(Math.abs(p.getX(i)) / (w / 2), 3));
    g.computeVertexNormals(); b.add(g, { y, c, mat });
  };
  beam(10.2, 0.42, 0.62, 10.35, red, 3, 0.55); beam(10.6, 0.34, 0.8, 10.74, 0x18100e, 3, 0.62);
  for (const s of [-1, 1]) b.box(0.6, 0.12, 0.06, { x: s * 3.62, y: 9.0, z: 0.45, c: 0xffc840, mat: 4 });
  // 大提灯
  b.cyl(0.03, 0.03, 0.4, { x: 0, y: 9.15, z: 0.6, c: 0x14100e, mat: 0 }, 6);
  chochin(b, 0, 7.9, 0.6, 0.98, { c: 0xff3a14, glyph: atlas.rect.ch5, sway: 0.04, h: 1.18 });
  for (let k = 0; k < 14; k++) b.plane(0.06, 0.5, { x: -0.4 + k * 0.062, y: 6.48, z: 0.95, c: 0xffc840, mat: 1, sway: (u, v) => (1 - v) * 0.07 }, 1, 3);
}
function dashi(b, atlas) {
  const gold = 0xffc23c;
  b.box(3.0, 1.1, 1.6, { x: 0, y: 1.4, z: 0, c: 0x6a2a12, mat: 0 });
  for (const s of [-1, 1]) for (const z of [0.86, -0.86]) {                  // 車輪
    b.torus(0.66, 0.13, { x: s * 1.1, y: 0.79, z, c: 0x2a160c, mat: 0 }, 8, 28);
    for (let k = 0; k < 4; k++) b.box(1.3, 0.09, 0.08, { x: s * 1.1, y: 0.79, z, rz: k * Math.PI / 4, c: 0x6a3a1c, mat: 0 });
    b.cyl(0.15, 0.15, 0.2, { x: s * 1.1, y: 0.79, z, rx: Math.PI / 2, c: gold, mat: 4 }, 12);
  }
  for (let tier = 0; tier < 2; tier++) {
    const y = 2.1 + tier * 2.0, w = 2.8 - tier * 0.6;
    b.box(w + 0.3, 0.14, 1.8 - tier * 0.3, { x: 0, y, z: 0, c: 0xb02414, mat: 3 });
    b.box(w + 0.34, 0.05, 1.84 - tier * 0.3, { x: 0, y: y + 0.09, z: 0, c: gold, mat: 4 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.11, 1.7, 0.11, { x: sx * w / 2, y: y + 0.9, z: sz * (0.75 - tier * 0.12), c: 0xb02414, mat: 3 });
    b.box(w - 0.1, 1.5, 0.06, { x: 0, y: y + 0.85, z: -0.7 + tier * 0.1, c: tier ? 0x1c2a60 : 0x8a1a10, mat: 1 });
    for (let k = 0; k < 6 - tier; k++) chochin(b, -w / 2 + 0.2 + k * (w - 0.4) / (5 - tier), y + 1.38, 0.98 - tier * 0.14, 0.18, { c: k % 2 ? 0xffd9a0 : 0xff4a1c, sway: 0.04 });
    for (let k = 0; k < 14; k++) b.add(new THREE.CircleGeometry((w + 0.3) / 28, 8, Math.PI, Math.PI), { x: -(w + 0.3) / 2 + (k + 0.5) * (w + 0.3) / 14, y: y - 0.07, z: 0.92 - tier * 0.15, c: k % 2 ? gold : 0xd83820, mat: k % 2 ? 4 : 1 });
  }
  const roof = new THREE.ConeGeometry(2.0, 1.0, 4);
  b.add(roof, { x: 0, y: 6.55, z: 0, ry: Math.PI / 4, sz: 0.66, c: 0x18100e, mat: 3 });
  b.box(2.9, 0.1, 1.9, { x: 0, y: 6.05, z: 0, c: gold, mat: 4 });
  b.ball(0.24, { x: 0, y: 7.2, z: 0, c: gold, mat: 4 });
  b.add(new THREE.ConeGeometry(0.1, 0.55, 8), { x: 0, y: 7.6, z: 0, c: gold, mat: 4 });
  // 「名は残さず」の札
  b.box(0.76, 2.55, 0.08, { x: -0.3, y: 5.55, z: 1.08, c: 0xe8cc96, mat: 0 });
  b.box(0.88, 0.11, 0.12, { x: -0.3, y: 6.87, z: 1.08, c: gold, mat: 4 });
  b.plane(0.66, 2.45, { x: -0.3, y: 5.55, z: 1.13, c: 0xe8cc96, mat: 5, rect: atlas.rect.nb_na });
}

// 人の影: 浴衣の形を板に描く。u,v の中で形を作る(mat 8)。色の r は模様の種類
function crowd(b, list) {
  for (const [x, z, s, kind] of list) b.plane(1.15 * s, 2.5 * s, { x, y: 1.25 * s, z, c: new THREE.Color().setRGB((kind % 4 + 0.5) / 4, 0, 0), mat: 8 });
}
function crowdList(seed, n, zNear, zFar, x0 = -15, x1 = 15) {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => [x0 + (x1 - x0) * (i + r() * 0.8) / n, zNear + (zFar - zNear) * r(), 0.78 + r() * 0.3, (r() * 4) | 0]);
}

// ---- 材質 ----
const COMMON = /* glsl */`
uniform float uTime, uDim; uniform vec4 uL[${NL}]; uniform vec3 uLC[${NL}];
uniform vec3 uFog;
vec3 lamps(vec3 p, vec3 n, float wrap){
  vec3 s = vec3(0.0);
  for(int i=0;i<${NL};i++){
    vec3 d = uL[i].xyz - p; float d2 = dot(d,d);
    float k = max((dot(n, d*inversesqrt(d2+1e-4)) + wrap)/(1.0+wrap), 0.0);
    s += uLC[i] * (uL[i].w * k / (1.0 + d2*0.9));
  }
  return s;
}
vec3 fogged(vec3 c, vec3 p){ float f = clamp((-p.z - 1.5)/52.0, 0.0, 0.72); return mix(c, uFog, f); }
`;

function createMaterials(U) {
  const vert = /* glsl */`
    uniform float uTime;
    attribute vec3 aCol; attribute float aMat; attribute vec4 aAnim;
    varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vC; varying float vM;
    void main(){
      vec3 p = position;
      vec4 w = modelMatrix * vec4(p,1.0);
      if(aAnim.w < 0.0){                      // 風車
        float a = uTime * -aAnim.w * aAnim.z * (1.0 + 0.3*sin(uTime*0.4 + aAnim.x));
        float c = cos(a), s = sin(a); vec2 q = p.xy - aAnim.xy;
        p.xy = aAnim.xy + mat2(c, s, -s, c)*q; w = modelMatrix * vec4(p,1.0);
      } else if(aAnim.w > 0.0){
        float ph = uTime*1.7 + w.x*1.3 + w.y*0.7;
        w.z += sin(ph)*aAnim.w; w.x += sin(ph*0.63 + 1.1)*aAnim.w*0.45;
      }
      vW = w.xyz; vN = mat3(modelMatrix)*normal; vUv = uv; vC = aCol; vM = aMat;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const solid = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: vert, side: THREE.DoubleSide,
    fragmentShader: COMMON + NOISE + /* glsl */`
      uniform sampler2D uAtlas;
      varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vC; varying float vM;
      void main(){
        int m = int(vM + 0.5);
        vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
        if(dot(N,V) < 0.0) N = -N;
        vec3 base = vC; vec3 emit = vec3(0.0); float spec = 0.0, pw = 30.0, wrap = 0.25;
        if(m == 8){                                   // 人の影: 頭・肩・浴衣
          vec2 q = vec2((vUv.x - 0.5)*1.15, vUv.y*2.5);
          float kind = floor(vC.r*3.99);
          float head = length((q - vec2(0.0, 2.02))*vec2(1.12, 1.0)) - 0.21;
          float bun = length(q - vec2(mod(kind,2.0)*0.2 - 0.1, 2.24)) - 0.1*step(1.5, kind);
          float sh = clamp((q.y - 1.0)/0.72, 0.0, 1.0);
          float w = mix(0.30, 0.40, sh) * (1.0 - smoothstep(1.55, 1.82, q.y)*0.6);
          float body = max(abs(q.x) - w, max(q.y - 1.82, -q.y));
          float arm = length(vec2(max(abs(q.x) - 0.36, 0.0), q.y - 1.25) * vec2(2.0, 0.6)) - 0.22;
          float d = min(min(head, bun), min(body, arm));
          float aa = fwidth(d) + 0.001;
          if(d > aa) discard;
          float rim = smoothstep(-0.10, 0.0, d);
          vec3 cl = vec3(0.020,0.022,0.050);
          float obi = step(1.0, q.y)*step(q.y, 1.2)*step(d, -0.02);
          cl += obi*(kind < 2.0 ? vec3(0.10,0.015,0.008) : vec3(0.10,0.07,0.015));
          vec3 lit = lamps(vW + vec3(0.0,0.0,0.8), vec3(0.0,0.0,1.0), 0.6);
          cl += rim*(vec3(0.34,0.13,0.035) + lit*0.25)*smoothstep(0.6, 2.0, q.y) + lit*0.03;
          gl_FragColor = vec4(fogged(cl, vW)*uDim, 1.0);
          return;
        }
        if(m == 0){                                   // 木: 長い方向の木目
          vec2 g = abs(N.z) > 0.7 ? vW.xy : abs(N.x) > 0.7 ? vW.zy : vW.xz;
          vec3 an = abs(N);
          float along = fract(vUv.x*0.0);             // (uv は使わない)
          vec2 gg = g*vec2(9.0, 1.1);
          float grain = vnoise(gg + vnoise(g*2.3)*2.0);
          base *= 0.72 + 0.56*grain + 0.10*sin(gg.x*4.0 + vnoise(g*1.7)*6.0);
          spec = 0.10; pw = 16.0;
        } else if(m == 1){                            // 布: 織り目とひだ
          base *= 0.90 + 0.20*vnoise(vW.xy*38.0);
          base *= 0.92 + 0.16*sin(vW.x*14.0 + sin(vW.y*3.0));
          wrap = 0.7;
        } else if(m == 2 || m == 6){                  // 紙の提灯
          vec3 paper = vC;
          float rib = 0.80 + 0.20*smoothstep(0.1, 0.5, abs(fract(vUv.y*11.0) - 0.5));
          if(m == 6 && vUv.x >= 0.0){ vec4 t = texture2D(uAtlas, vUv); paper = vC; emit = vec3(0.0); base = t.rgb; spec = t.a; }
          float face = max(dot(N,V), 0.0);
          float flick = 0.94 + 0.06*sin(uTime*7.0 + vW.x*3.1) * sin(uTime*4.3 + vW.y*5.0);
          vec3 glow = paper*(0.55 + 0.85*face*face) * rib * flick;
          glow += vec3(1.0,0.62,0.22)*pow(face, 4.0)*0.34*rib;
          if(m == 6 && vUv.x >= 0.0) glow = mix(glow, base*0.5, spec);
          gl_FragColor = vec4(fogged(glow, vW*vec3(1.0,1.0,0.45))*uDim, 1.0);
          return;
        } else if(m == 3){ spec = 0.9; pw = 60.0; base *= 0.95 + 0.1*vnoise(vW.xy*3.0); }
        else if(m == 4){ spec = 1.4; pw = 24.0; base *= 0.8 + 0.3*vnoise(vW.xy*14.0 + vW.z*9.0); emit = base*0.10; }
        else if(m == 5){
          vec4 t = texture2D(uAtlas, vUv);
          if(t.a < 0.05) discard;                     // 板や布の上に字だけを描く
          base = t.rgb; emit = base*(t.r > 0.7 && t.b < 0.7 ? 0.42 : 0.14);
          wrap = 0.7;
          vec3 l5 = vec3(0.10,0.14,0.28)*(0.4 + 0.6*max(N.y,0.0)) + lamps(vW, N, wrap)*1.35;
          gl_FragColor = vec4(fogged(base*l5 + emit, vW)*uDim, t.a);
          return;
        } else if(m == 7){ emit = base*0.55; wrap = 0.6; spec = 0.5; }
        vec3 L = normalize(vec3(-0.45, 0.75, 0.5));
        vec3 light = vec3(0.055,0.075,0.170) + vec3(0.14,0.20,0.42)*max(dot(N,L), 0.0) + vec3(0.04,0.02,0.015)*max(-N.y,0.0);
        light += lamps(vW, N, wrap)*1.25;
        vec3 c = base*light + emit;
        if(spec > 0.0){
          vec3 R = reflect(-V, N);
          vec3 s = vec3(0.0);
          for(int i=0;i<${NL};i++){ vec3 d = uL[i].xyz - vW; float d2 = dot(d,d); s += uLC[i]*(uL[i].w*pow(max(dot(R, d*inversesqrt(d2+1e-4)), 0.0), pw)/(1.0 + d2*0.35)); }
          c += (m == 4 ? base*3.0 : vec3(1.0)) * s * spec * 0.5;
          c += vec3(0.05,0.08,0.20)*pow(1.0 - abs(dot(N,V)), 3.0)*spec;
        }
        // 屋台の奥は暗く沈める
        c *= mix(1.0, 0.72, smoothstep(-0.5, -1.0, vW.z)*step(-1.2, vW.z));
        gl_FragColor = vec4(fogged(c, vW)*uDim, 1.0);
      }`,
  });
  const glass = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: vert, transparent: true, depthWrite: false,
    fragmentShader: COMMON + /* glsl */`
      varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vC; varying float vM;
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        if(dot(N,V) < 0.0) N = -N;
        float f = pow(1.0 - max(dot(N,V), 0.0), 2.0);
        vec3 R = reflect(-V, N); float s = 0.0;
        for(int i=0;i<${NL};i++){ vec3 d = uL[i].xyz - vW; s += uL[i].w*pow(max(dot(R, normalize(d)), 0.0), 90.0)/(1.0 + dot(d,d)*0.2); }
        vec3 c = vC*(0.22 + 0.55*f) + vec3(1.0,0.85,0.6)*s*0.9 + vec3(0.5,0.7,0.9)*pow(max(dot(N, normalize(vec3(-0.5,0.6,0.6))),0.0), 40.0)*0.7;
        gl_FragColor = vec4(c*uDim, clamp(0.13 + 0.6*f + s*0.5, 0.0, 0.85));
      }`,
  });
  // 石畳: ぬれた石に灯りが縦に長く映る
  const floor = new THREE.ShaderMaterial({
    uniforms: { ...U, ...noiseUniforms() },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: COMMON + NOISE + /* glsl */`
      uniform sampler2D uNCob;
      varying vec3 vW;
      void main(){
        vec2 p = vW.xz;
        // 自然な石畳: 焼いた丸石の模様(16 で一周)。少し横長で、大きさは不ぞろい
        vec2 q = p*vec2(1.75, 2.25) + (vec2(vnoise(p*2.3), vnoise(p*2.3 + 5.0)) - 0.5)*0.35;
        vec4 cb = texture2D(uNCob, q/16.0);
        vec2 off = cb.rg*2.0 - 1.0;                  // 石の中心からのずれ
        float e = cb.b, h = cb.a;
        float aa = fwidth(q.x)*0.6 + 0.015;
        float stone = smoothstep(0.05, 0.05 + aa, e);
        float dome = smoothstep(0.05, 0.45, e);
        vec2 slope = off*(1.0 - dome)*0.34 + (vec2(vnoise(p*9.0), vnoise(p*9.0 + 9.0)) - 0.5)*0.06;
        vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
        vec3 alb = mix(vec3(0.060,0.066,0.090), vec3(0.120,0.104,0.104), h) * (0.80 + 0.40*vnoise(p*17.0));
        alb *= mix(0.30, 1.0, stone) * (0.80 + 0.20*dome);
        vec3 c = alb*(vec3(0.10,0.15,0.34) + lamps(vW, N, 0.3)*1.5);
        // 打ち水: ところどころしっとり。灯りが淡く縦に伸びる
        float wet = 0.30 + 0.70*smoothstep(0.38, 0.68, vnoise(p*0.55 + 4.0));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, normalize(vec3(slope.x*0.25, 1.0, slope.y*0.25)));
        vec3 refl = vec3(0.0);
        for(int i=0;i<${NL};i++){
          vec3 d = uL[i].xyz - vW; float t = max(dot(d,R), 0.0); vec3 qq = d - R*t;
          refl += uLC[i]*(uL[i].w*(exp(-(qq.x*qq.x*4.0 + (qq.y*qq.y + qq.z*qq.z)*0.35)) + 0.12*exp(-(qq.x*qq.x*0.8 + (qq.y*qq.y + qq.z*qq.z)*0.08))));
        }
        c += refl * wet * (0.35 + 0.65*stone) * 0.17;
        c += vec3(0.018,0.030,0.075)*wet*stone*pow(1.0 - max(V.y, 0.0), 3.0);
        // 屋台の下の影
        float sh = 0.0;
        for(int i=0;i<4;i++){ float x = ${XS[0].toFixed(2)} + float(i)*${SPACING.toFixed(2)}; vec2 q = abs(p - vec2(x, -0.15)) - vec2(1.75, 0.8); sh = max(sh, 1.0 - smoothstep(-0.2, 0.35, length(max(q,0.0)))); }
        c *= 1.0 - 0.62*sh;
        c *= mix(1.0, 0.38, smoothstep(1.6, 5.4, p.y));        // 手前は札が重なるので落とす
        gl_FragColor = vec4(fogged(c, vW)*uDim, 1.0);
      }`,
  });
  // 空: 月と星、遠くの木立と屋根、祭りの照り返し、遠花火。z=-30 の面に写して、横に流すと奥だけゆっくり動く
  const sky = new THREE.ShaderMaterial({
    uniforms: U, depthWrite: false, depthTest: false,
    vertexShader: `uniform mat4 uInvVP; varying vec3 vP; void main(){ vec4 f = uInvVP*vec4(position.xy, 1.0, 1.0); vec3 dir = f.xyz/f.w - cameraPosition; vP = cameraPosition + dir*((-30.0 - cameraPosition.z)/dir.z); gl_Position = vec4(position.xy, 0.999, 1.0); }`,
    fragmentShader: COMMON + NOISE + /* glsl */`
      uniform float uStage; uniform vec4 uFw[3]; uniform vec3 uFwC[3]; uniform float uCamX;
      varying vec3 vP;
      void main(){
        vec2 p = vP.xy;
        float h = clamp(p.y/26.0, 0.0, 1.0);
        vec3 c = mix(vec3(0.030,0.030,0.090), vec3(0.004,0.008,0.040), sqrt(h));
        // 祭りの照り返し(段が上がるほど町が明るい)
        c += vec3(0.11,0.035,0.012)*exp(-max(p.y - 1.0, 0.0)/(3.0 + uStage*0.7))*(0.55 + 0.11*uStage);
        // 星
        vec2 g = p*1.7; vec2 id = floor(g); float r = hash12(id);
        if(r > 0.90){ vec2 q = fract(g) - 0.5 - (vec2(hash12(id+3.0), hash12(id+5.0)) - 0.5)*0.6; c += vec3(0.55,0.65,0.95)*smoothstep(0.09, 0.0, length(q))*(0.4 + 0.6*sin(uTime*1.3 + r*90.0)*0.5 + 0.3)*smoothstep(6.0, 12.0, p.y); }
        // 月
        vec2 mq = p - vec2(uCamX*0.9 - 4.4, 17.6);
        float md = length(mq);
        float moon = smoothstep(1.02, 0.94, md);
        c = mix(c, vec3(1.0,0.93,0.70)*(0.82 + 0.3*vnoise(mq*2.2+3.0)), moon);
        c += vec3(0.30,0.34,0.55)*exp(-max(md - 0.95, 0.0)*1.1)*0.42;
        // 遠花火
        for(int i=0;i<3;i++){
          vec4 f = uFw[i];
          if(f.w <= 0.0) continue;
          vec2 q = p - vec2(f.x, f.y); float t = f.z;
          float rad = (1.0 - exp(-t*2.6))*f.w; float fade = exp(-t*1.25)*smoothstep(0.0, 0.08, t);
          float d = length(q); q.y += t*t*0.35;
          d = length(q);
          if(d < rad*1.35){
            float a = atan(q.y, q.x);
            for(int k=0;k<2;k++){
              float n = k == 0 ? 26.0 : 14.0, rr = rad*(k == 0 ? 1.0 : 0.56);
              float s = (floor(a/6.2832*n + 0.5) )*6.2832/n;
              vec2 tip = rr*vec2(cos(s), sin(s));
              c += mix(uFwC[i], vec3(1.0,0.9,0.7), float(k)) * (smoothstep(0.17, 0.0, length(q - tip)) + 0.35*smoothstep(0.07,0.0, abs((a - s)*d))*smoothstep(rr*0.35, rr*0.9, d)*step(d, rr)) * fade * 1.5;
            }
            c += uFwC[i]*exp(-d*d/(rad*rad*0.5+0.1))*fade*0.16;
          }
          c += uFwC[i]*fade*0.012;
        }
        // 遠くの山と木立、屋根
        // 薄い雲
        float cl = vnoise(vec2(p.x*0.16 + uTime*0.012, p.y*0.75)) * 0.65 + vnoise(vec2(p.x*0.45 + uTime*0.02, p.y*1.9)) * 0.35;
        cl = smoothstep(0.52, 0.86, cl) * smoothstep(10.5, 13.5, p.y) * (1.0 - smoothstep(17.0, 21.0, p.y));
        c = mix(c, vec3(0.055,0.062,0.130) + vec3(0.20,0.21,0.30)*exp(-md*0.32), cl*0.55);
        float ridge = 10.2 + 1.7*vnoise(vec2(p.x*0.16, 2.0)) + 0.5*vnoise(vec2(p.x*0.7, 5.0));
        c = mix(c, vec3(0.010,0.012,0.034) + vec3(0.05,0.018,0.008)*(0.5+uStage*0.1), smoothstep(0.08, -0.08, p.y - ridge));
        c += vec3(0.025,0.035,0.085)*smoothstep(0.30, 0.0, abs(p.y - ridge + 0.08));
        float trees = 3.4 + 2.2*vnoise(vec2(p.x*0.55, 9.0)) + 0.9*vnoise(vec2(p.x*2.1, 1.0));
        c = mix(c, vec3(0.006,0.010,0.022), smoothstep(0.08, -0.08, p.y - trees));
        // 丘の町の灯の粒(遠い家と屋台)。下ほど多い
        if(p.y < ridge - 0.15 && p.y > 3.0){
          vec2 lg = p*vec2(2.6, 3.0); vec2 li = floor(lg); float lr = hash12(li + 21.0);
          float dens = smoothstep(ridge, ridge - 2.6, p.y)*(0.20 + 0.025*uStage) + 0.05 + 0.16*smoothstep(0.55, 0.8, vnoise(p*0.6));
          if(lr > 1.0 - dens){
            vec2 q = fract(lg) - 0.5 - (vec2(hash12(li), hash12(li + 7.0)) - 0.5)*0.5;
            vec3 lc = hash12(li + 3.0) < 0.75 ? vec3(1.0,0.50,0.14) : vec3(1.0,0.82,0.55);
            c += lc*(exp(-dot(q,q)*70.0)*0.95 + exp(-dot(q,q)*9.0)*0.10)*(0.75 + 0.25*sin(uTime*2.0 + lr*90.0));
          }
          c += vec3(0.075,0.030,0.010)*smoothstep(ridge - 0.5, ridge - 3.0, p.y);
        }
        gl_FragColor = vec4(c*uDim, 1.0);
      }`,
  });
  // 湯気・灯の粉
  const puff = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime, uPx; attribute vec3 aSeed; varying float vA; varying float vKind;
      void main(){
        float kind = aSeed.z; vKind = kind;
        float t = fract(uTime*(kind < 0.5 ? 0.22 : 0.06) + aSeed.x);
        vec3 p = position;
        if(kind < 0.5){ p.y += t*1.5; p.x += sin(t*5.0 + aSeed.y*6.0)*0.14*t; vA = sin(t*3.14159)*0.15; }
        else { p.y += t*3.0 + sin(uTime + aSeed.y*9.0)*0.1; p.x += sin(uTime*0.5 + aSeed.y*6.0)*0.6; vA = sin(t*3.14159)*(0.4 + 0.4*sin(uTime*3.0 + aSeed.y*20.0)); }
        vec4 mv = viewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = (kind < 0.5 ? 0.30 + t*0.45 : 0.055) * uPx / -mv.z;
      }`,
    fragmentShader: /* glsl */`
      uniform float uDim; varying float vA; varying float vKind;
      void main(){ vec2 q = gl_PointCoord - 0.5; float a = max(1.0 - length(q)*2.0, 0.0); a *= a;
        gl_FragColor = vec4((vKind < 0.5 ? vec3(0.8,0.82,0.95) : vec3(1.0,0.6,0.2)*1.4) * a * vA * uDim, 1.0); }`,
  });
  return { solid, glass, floor, sky, puff };
}

export function createYatai(theme) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 0.45, 0.5, 90);
  const atlas = makeAtlas();
  const U = {
    uTime: { value: 0 }, uDim: { value: 1 }, uAtlas: { value: atlas.tex }, uFog: { value: col(0x0a0a22) }, uStage: { value: 0 }, uPx: { value: 800 },
    uL: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -50, 0, 0)) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Color()) },
    uInvVP: { value: new THREE.Matrix4() }, uCamX: { value: 0 },
    uFw: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uFwC: { value: [0, 1, 2].map(() => new THREE.Color()) },
  };
  const M = createMaterials(U);
  const geos = [];
  const mesh = (builder, mat, parent = scene, order = 0) => {
    if (!builder.count) return null;
    const g = builder.geometry(); geos.push(g);
    const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.frustumCulled = false; parent.add(m); return m;
  };
  // 空
  { const g = new THREE.PlaneGeometry(2, 2); geos.push(g); const m = new THREE.Mesh(g, M.sky); m.renderOrder = -10; m.frustumCulled = false; scene.add(m); }
  // 石畳
  { const g = new THREE.PlaneGeometry(90, 40).rotateX(-Math.PI / 2); g.translate(0, 0, -8); geos.push(g); const m = new THREE.Mesh(g, M.floor); m.renderOrder = -9; scene.add(m); }
  // 屋台
  {
    const b = createBuilder(), glass = createBuilder();
    for (let i = 0; i < 4; i++) stall(b, glass, i, atlas);
    // 道の端の灯籠と植え込み
    for (const x of [-11.2, 11.2]) { b.box(0.5, 1.0, 0.5, { x, y: 0.5, z: 0.2, c: 0x55565e, mat: 0 }); b.box(0.62, 0.55, 0.62, { x, y: 1.3, z: 0.2, c: 0xffb45a, mat: 2 }); b.add(new THREE.ConeGeometry(0.62, 0.42, 4), { x, y: 1.8, z: 0.2, ry: Math.PI / 4, c: 0x4a4c56, mat: 0 }); }
    crowd(b, crowdList(5, 9, -3.2, -9, -14, 14));
    mesh(b, M.solid); mesh(glass, M.glass, scene, 5);
  }
  // 段ごとの物。grow[n] は段 n 以上で出る
  const grow = [null];
  const group = (fn, mats = M.solid) => { const g = new THREE.Group(), b = createBuilder(); fn(b); mesh(b, mats, g); g.visible = false; scene.add(g); grow.push(g); return g; };
  group((b) => lanternRows(b, atlas));
  group((b) => { banners(b, atlas); crowd(b, [...crowdList(9, 14, -2.6, -12), ...crowdList(23, 6, -1.9, -3, -11, 11)]); });
  const yag = group((b) => yagura(b, atlas)); yag.position.z = -7.5;
  const tor = group((b) => torii(b, atlas)); tor.position.z = -12.5;
  grow.push(null);                                   // 段 5 は空の花火
  const float = group((b) => { dashi(b, atlas); }); float.position.z = -2.15; float.scale.setScalar(1.12);
  // 湯気と灯の粉
  {
    const r = rng(3), pos = [], seed = [];
    for (const [x, y, z, n] of [[XS[0] - 1.25, 1.65, 0.45, 9], [XS[1] + 0.2, 1.4, 0.5, 4], [XS[2] - 1.17, 1.65, 0.42, 6], [XS[3] - 0.5, 1.5, 0.5, 4]]) for (let i = 0; i < n; i++) { pos.push(x + r() * 0.1, y, z); seed.push(r(), r(), 0); }
    for (let i = 0; i < 70; i++) { pos.push(-13 + r() * 26, 0.6 + r() * 4, -5 + r() * 7); seed.push(r(), r(), 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3)); geos.push(g);
    const pts = new THREE.Points(g, M.puff); pts.renderOrder = 8; pts.frustumCulled = false; scene.add(pts);
  }
  // 店の主(生き物の班)
  const keepers = [];
  let disposed = false;
  const ready = Promise.all([keeperMod, atlas.ready]).then(() => {
    if (disposed || !makeKeeper) return;
    YATAI_IDS.forEach((id, i) => {
      const k = makeKeeper(id, theme, {});
      if (!k) return;
      k.group.position.set(XS[i], 1.25, -0.28); k.group.scale.setScalar(1.6); scene.add(k.group);
      k.update(0.016, { talk: 0 }); keepers[i] = k;
    });
  });

  // ---- 灯り ----
  let rise = null, stage = 0, time = 0, xU = 0.0, camX = XS[0], camY = 2.9, camD = 12, width = 412, height = 915, focused = null, talk = 0;
  const FOV = 50, TAN = Math.tan(FOV * Math.PI / 360);
  const fitD = () => { const a = width / height; return a < 1 ? Math.max(4.68 / (2 * TAN * a), 9.4 / (2 * TAN)) : 7.4 / (2 * TAN); };
  const range = () => Math.max(0, 9.9 - fitD() * TAN * (width / height));      // 端の屋台が画面の端から切れない所まで
  const targetX = () => { const r = range(); return -r + 2 * r * xU; };
  const lampSpec = [];
  function lights() {
    lampSpec.length = 0;
    const near = XS.map((x, i) => [Math.abs(x - camX), i]).sort((a, b) => a[0] - b[0]).slice(0, 3);
    for (const [, i] of near) {
      const x = XS[i], warm = [1.0, 0.45, 0.14], pale = [1.0, 0.74, 0.42];
      lampSpec.push([x - 1.92, 2.96, 1.3, 1.5, i === 3 ? pale : warm], [x + 1.92, 2.96, 1.3, 1.5, i === 3 ? pale : warm], [x, 3.3, 0.45, 2.3, [1.0, 0.66, 0.32]], [x, 1.9, 1.5, 0.55, [1.0, 0.6, 0.3]]);
    }
    if (stage >= 1) lampSpec.push([camX - 2.4, 5.6, -2.8, 1.5 + 0.1 * stage, [1.0, 0.36, 0.1]], [camX + 2.4, 5.6, -2.8, 1.5 + 0.1 * stage, [1.0, 0.36, 0.1]]);
    if (stage >= 3) lampSpec.push([yag.position.x, 7.6, -5.6, 3.2, [1.0, 0.5, 0.18]]);
    else lampSpec.push([camX + 3, 3.0, -6, 1.0, [1.0, 0.5, 0.2]]);
    if (stage >= 4) lampSpec.push([tor.position.x, 7.8, -10.4, 6.0, [1.0, 0.3, 0.08]]);
    if (stage >= 6) lampSpec.push([float.position.x, 5.6, -1.4, 2.2, [1.0, 0.55, 0.2]]);
    for (let i = 0; i < NL; i++) {
      const s = lampSpec[i], v = U.uL.value[i];
      if (!s) { v.set(0, -50, 0, 0); U.uLC.value[i].setRGB(0, 0, 0); continue; }
      const fl = 0.93 + 0.07 * Math.sin(time * 6.3 + i * 2.1) * Math.sin(time * 3.7 + i);
      v.set(s[0], s[1], s[2], s[3] * fl); U.uLC.value[i].setRGB(...s[4]);
    }
  }
  // 遠花火(段 5 から)
  let fwAt = 0.3, fwN = 0;
  const FW = [0xff5a30, 0xffc040, 0x60c8ff, 0xff60a0, 0x80ff90, 0xb080ff];
  function fireworks(dt) {
    for (const v of U.uFw.value) if (v.w > 0) { v.z += dt; if (v.z > 2.8) v.w = 0; }
    fwAt -= dt;
    if ((stage >= 5 || (rise && rise.t < 3.0)) && fwAt <= 0) {
      const i = fwN++ % 3;
      U.uFw.value[i].set(camX * 0.72 + [-3.4, 3.6, 0.4][i] + Math.random() * 1.6, [14.5, 17, 19.5][i] + Math.random(), 0, 2.6 + Math.random() * 1.6);
      U.uFwC.value[i].set(FW[(Math.random() * FW.length) | 0]);
      fwAt = 0.7 + Math.random() * 1.3;
    }
  }

  function place() {
    const d = fitD(), a = width / height;
    let tx = targetX(), ty = a < 1 ? 3.05 : 3.0, td = d;
    if (rise && rise.t < 3.6) return { tx, ty: ty + 0.9, td: td * 1.28 };       // 通りを見渡して、増えた物を見せる
    if (focused != null) {
      td = a < 1 ? 4.7 / (2 * TAN * a) : 5.6 / (2 * TAN);
      if (a < 1 && win) td = Math.max(td, 3.6 / ((win[1] - win[0]) * 2 * TAN));   // 看板から主の顔までが、窓に入る遠さ
      tx = XS[focused] + (a < 1 ? 0 : 1.6);
      ty = a < 1 ? 3.05 - td * TAN * 0.46 : 2.6;
      // 画面が知らせた窓(上下の割合)に看板の上端を合わせる。余った分は少し下げる
      if (a < 1 && win) { const H = 2 * td * TAN, spare = Math.max(0, (win[1] - win[0]) * H - 3.6); ty = 5.2 - (0.5 - win[0]) * H + spare * 0.3; }       // 縦長では屋台を画面の上へ(下は店の品書き)
    }
    return { tx, ty, td };
  }
  function apply() {
    camera.position.set(camX, camY + 0.35, camD); camera.lookAt(camX, camY, 0); camera.updateMatrixWorld();
    camera.aspect = width / height; camera.updateProjectionMatrix();
    U.uInvVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    U.uCamX.value = camX * 0.1;
    // 遠い物は、横に流してもゆっくりしか動かない
    yag.position.x = camX * 0.85 - 2.7; tor.position.x = camX * 0.95;
  }
  function snap() { const t = place(); camX = t.tx; camY = t.ty; camD = t.td; apply(); }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
  const boxes = XS.map((x) => new THREE.Box3(new THREE.Vector3(x - 2.1, 0, -1), new THREE.Vector3(x + 2.1, 4.75, 1.15)));
  const v = new THREE.Vector3();
  const screen = (x, y, z) => { v.set(x, y, z).project(camera); return { x: (v.x * 0.5 + 0.5) * width, y: (0.5 - v.y * 0.5) * height }; };

  let win = null;
  return {
    scene, camera, ready,
    /** 寄った時に店を収める縦の範囲 [上, 下](画面の高さを 1)。null で元の寄り方 */
    setWindow(top, bottom) { win = top == null ? null : [top, Math.max(top + 0.2, bottom)]; },
    get stage() { return stage; },
    get focused() { return focused == null ? null : YATAI_IDS[focused]; },
    /** 寄進の段 0..6 */
    setStage(n, show) {
      const before = stage;
      stage = Math.max(0, Math.min(6, n | 0)); U.uStage.value = stage;
      grow.forEach((g, i) => { if (g) { g.visible = stage >= i; g.scale.y = g.userData.h ??= g.scale.y; } });
      if (show && stage > before) { rise = { t: 0, from: before }; fwAt = 0.15; }
      lights();
    },
    get rising() { return rise != null; },
    /** 横の位置 0(左の端)..1(右の端) */
    setX(u, instant) { xU = Math.max(0, Math.min(1, +u || 0)); if (instant) snap(); },
    get x() { return xU; },
    /** 画面の横 1px が setX の幾つ分か(指の流しに使う) */
    get dragScale() { const r = range(); return r > 0 ? (2 * camD * TAN * (width / height) / width) / (2 * r) : 0; },
    /** その店を真ん中にする setX の値 */
    xOf(id) { const i = YATAI_IDS.indexOf(id), r = range(); return r > 0 ? Math.max(0, Math.min(1, (XS[i] + r) / (2 * r))) : 0.5; },
    focus(id, instant) { const i = YATAI_IDS.indexOf(id); focused = i < 0 ? null : i; if (i >= 0) talk = 2.2; if (instant) snap(); },
    at(px, py) {
      ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2); ray.setFromCamera(ndc, camera);
      let best = null, bd = 1e9;
      boxes.forEach((b, i) => { if (ray.ray.intersectBox(b, hit)) { const d = hit.distanceTo(camera.position); if (d < bd) { bd = d; best = YATAI_IDS[i]; } } });
      return best;
    },
    /** 画面の上の店の位置(CSS px)。[{id, name, x, y(看板の中心), rect:{x,y,w,h}, visible}] */
    spots() {
      return YATAI_IDS.map((id, i) => {
        const s = screen(XS[i], 4.38, 1.05), a = screen(XS[i] - 2.1, 4.75, 1.1), b = screen(XS[i] + 2.1, 0, 1.1);
        return { id, name: YATAI_NAMES[id], x: s.x, y: s.y, rect: { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }, visible: s.x > 0 && s.x < width };
      });
    },
    resize(w, h, bufH) { width = Math.max(1, w); height = Math.max(1, h); U.uPx.value = (bufH ?? h) / (2 * TAN); snap(); },
    update(dt) {
      time += dt; U.uTime.value = time;
      const t = place(), k = 1 - Math.exp(-dt * 7);
      camX += (t.tx - camX) * k; camY += (t.ty - camY) * k; camD += (t.td - camD) * k;
      apply();
      // 山車: ゆっくり行き来する
      float.position.x = camX + 2.0 + Math.sin(time * 0.11) * 0.45;
      talk = Math.max(0, talk - dt);
      if (rise) {                                   // 増えた物が地面から立ち上がる
        rise.t += dt;
        grow.forEach((g, i) => {
          if (!g || i <= rise.from || i > stage) return;
          const u = Math.max(0, Math.min(1, (rise.t - 0.45 - (i - rise.from - 1) * 0.35) / 1.1));
          const c = 1.7, back = 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2;          // 少し行き過ぎて戻る
          g.scale.y = (g.userData.h ??= 1) * Math.max(0.001, u <= 0 ? 0 : back);
        });
        if (rise.t < 3.0) fwAt = Math.min(fwAt, 0.3);
        if (rise.t > 4.2) rise = null;
      }
      keepers.forEach((kp, i) => kp?.update(dt, { talk: focused === i ? Math.min(1, talk) : 0 }));
      fireworks(dt);
      lights();
    },
    /** GPU の形と絵を手放す(次に描く時に自動で送り直される) */
    release() { geos.forEach((g) => g.dispose()); atlas.tex.dispose(); atlas.tex.needsUpdate = true; },
    dispose() { disposed = true; geos.forEach((g) => g.dispose()); Object.values(M).forEach((m) => m.dispose()); atlas.tex.dispose(); keepers.forEach((k) => k?.dispose()); },
  };
}

// ---- 仕掛け 5 つの小さな絵の形(焼き込みと店の品)。正面が +z、大きさは半径 0.6 くらい ----
let iconKit = null;
function kit() {
  if (!iconKit) {
    const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1); tex.needsUpdate = true;
    const U = {
      uTime: { value: 1 }, uDim: { value: 1 }, uAtlas: { value: tex }, uFog: { value: col(0x0a0a22) },
      uL: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -50, 0, 0)) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Color()) },
    };
    // 真上から撮る。左上の手前から暖かい灯り、右下から青い返し
    U.uL.value[0].set(-1.6, 2.4, 0.4, 7.5); U.uLC.value[0].setRGB(1.0, 0.82, 0.60);
    U.uL.value[1].set(1.8, 1.0, 3.6, 3.0); U.uLC.value[1].setRGB(0.35, 0.55, 1.0);
    U.uL.value[2].set(0.4, 3.0, 2.6, 2.5); U.uLC.value[2].setRGB(1.0, 0.95, 0.90);
    iconKit = createMaterials(U);
    iconKit.U = U;
  }
  return iconKit;
}
export function createItemModel(id) {
  kit();
  const b = createBuilder(), R = Math.PI / 2;
  const dots = (list, c, r = 0.05) => list.forEach(([x, y, z = 0.3]) => b.ball(r, { x, y, z, c, mat: 7 }, 8, 6));
  if (id === 'esa') {
    b.ball(0.38, { x: -0.04, y: -0.1, z: 0, sy: 0.95, sz: 0.7, c: 0xd8b478, mat: 1 }, 20, 14);
    b.cyl(0.2, 0.13, 0.24, { x: -0.04, y: 0.34, c: 0xd8b478, mat: 1 }, 14, true);
    b.torus(0.14, 0.035, { x: -0.04, y: 0.24, rx: R, c: 0xc0200c, mat: 3 });
    b.torus(0.19, 0.02, { x: -0.04, y: 0.45, rx: R, c: 0xe0c090, mat: 1 });
    b.cyl(0.19, 0.19, 0.02, { x: -0.04, y: -0.08, z: 0.265, rx: R, c: 0x8a1a0e, mat: 3 }, 20);
    b.ball(0.07, { x: -0.04, y: -0.08, z: 0.29, sx: 1.5, c: 0xffd070, mat: 7 });
    dots([[0.38, -0.36], [0.5, -0.24], [0.26, -0.46], [0.46, -0.44], [0.55, -0.02], [0.36, -0.2, 0.34]], 0xe09028, 0.065);
  } else if (id === 'nioi') {
    b.add(new THREE.LatheGeometry([[0, -0.52], [0.22, -0.5], [0.4, -0.34], [0.42, -0.14], [0.28, 0.0], [0.3, 0.05]].map((p) => new THREE.Vector2(...p)), 24), { c: 0x2a6a6a, mat: 3 });
    b.torus(0.29, 0.04, { y: 0.05, rx: R, c: 0xd9a441, mat: 4 });
    b.torus(0.415, 0.025, { y: -0.23, rx: R, c: 0xd9a441, mat: 4 });
    for (const s of [-1, 1]) b.ball(0.08, { x: s * 0.24, y: -0.52, z: 0.1, c: 0x1a4040, mat: 3 });
    for (const [x, y, r, c] of [[0.05, 0.22, 0.13, 0xff8ac0], [-0.12, 0.40, 0.17, 0xd890ff], [0.1, 0.56, 0.12, 0xffc080]]) b.torus(r, 0.026, { x, y, z: 0.05, rx: 0.5, c, mat: 7 }, 8, 32);
    dots([[0.34, 0.34], [-0.36, 0.18], [0.3, 0.6]], 0xffc8e0, 0.035);
  } else if (id === 'yobi') {
    b.ball(0.38, { y: -0.08, c: 0xf0b838, mat: 4 }, 28, 20);
    b.torus(0.385, 0.032, { y: -0.08, rx: R, c: 0xd09020, mat: 4 }, 8, 40);
    b.box(0.5, 0.07, 0.05, { y: -0.3, z: 0.29, c: 0x2a1604, mat: 0 });
    b.ball(0.07, { x: -0.22, y: -0.29, z: 0.28, c: 0x2a1604, mat: 0 }); b.ball(0.07, { x: 0.22, y: -0.29, z: 0.28, c: 0x2a1604, mat: 0 });
    b.torus(0.1, 0.035, { y: 0.34, c: 0xf0b838, mat: 4 });
    b.torus(0.2, 0.04, { x: -0.13, y: 0.50, rz: 0.6, sy: 0.6, c: 0xd01c10, mat: 3 });
    b.torus(0.2, 0.04, { x: 0.13, y: 0.50, rz: -0.6, sy: 0.6, c: 0xd01c10, mat: 3 });
    dots([[-0.52, 0.12], [0.52, 0.12], [-0.45, -0.3], [0.45, -0.3]], 0xfff0b0, 0.035);
  } else if (id === 'hanabi') {
    b.ball(0.40, { y: -0.08, c: 0xc8301a, mat: 1 }, 28, 20);
    for (const [rx, ry] of [[R, 0], [0, 0.6], [0, -0.75]]) b.torus(0.405, 0.028, { y: -0.08, rx, ry, c: 0xf0e2bc, mat: 1 }, 8, 40);
    b.cyl(0.09, 0.09, 0.09, { x: 0.02, y: 0.34, c: 0xd9a441, mat: 4 }, 12);
    b.torus(0.17, 0.022, { x: 0.19, y: 0.38, c: 0xd8b060, mat: 1 }, 6, 16, Math.PI * 0.85);
    b.ball(0.075, { x: 0.36, y: 0.44, z: 0.05, c: 0xfff0a0, mat: 7 });
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + 0.2; b.box(0.13, 0.022, 0.022, { x: 0.36 + Math.cos(a) * 0.17, y: 0.44 + Math.sin(a) * 0.17, z: 0.05, rz: a, c: 0xffb030, mat: 7 }); }
  } else {                                           // dekapoi: 特大の金ぶちポイ
    b.torus(0.40, 0.055, { y: 0.14, c: 0xd02810, mat: 3 }, 12, 48);
    b.torus(0.40, 0.018, { y: 0.14, z: 0.055, c: 0xffd050, mat: 4 }, 8, 48);
    b.add(new THREE.CircleGeometry(0.39, 40), { y: 0.14, z: -0.01, c: 0xd8cfb8, mat: 1 });
    b.box(0.15, 0.42, 0.06, { y: -0.46, c: 0xd02810, mat: 3 });
    for (const y of [-0.36, -0.56]) b.box(0.16, 0.035, 0.07, { y, c: 0xffd050, mat: 4 });
    for (const [x, y, s] of [[-0.48, 0.52, 1], [0.5, 0.44, 0.75], [0.46, -0.24, 0.6]]) for (const rz of [0, R]) b.box(0.22 * s, 0.035 * s, 0.03, { x, y, z: 0.2, rz, c: 0xffe070, mat: 7 });
  }
  const g = new THREE.Group(), geo = b.geometry(), m = new THREE.Mesh(geo, iconKit.solid);
  m.frustumCulled = false; g.add(m); g.rotation.x = -Math.PI / 2; g.position.z = 0.5;
  return { group: g, dispose: () => geo.dispose() };
}

// ---- 題名と水槽のまわり: 手前の台に、段ごとの縁起物が 1 つずつ増える ----
// 上から見るので、立った形(x, y = 奥, z = 手前)で作って寝かせる。場所 (wx, wz) は model の (wx, -wz)
export function createTownTrim() {
  const k = kit(), root = new THREE.Group(), steps = [null], geos = [];
  const step = (fn) => {
    const b = createBuilder(); fn(b);
    const g = b.geometry(), m = new THREE.Mesh(g, k.solid); m.frustumCulled = false; m.visible = false; geos.push(g); root.add(m); steps.push(m);
  };
  const atlas = makeAtlas();
  step((b) => {                                   // 1: 手前の小さな提灯の列
    for (let i = 0; i < 6; i++) {
      const x = -1.15 + i * 0.5, y = -9.55 - 0.08 * Math.sin(i / 5 * Math.PI);
      b.ball(0.17, { x, y, z: 0.1, sy: 1.15, c: i % 2 ? 0xffd9a0 : 0xff4a1c, mat: 2 });
      for (const s of [-1, 1]) b.cyl(0.09, 0.09, 0.05, { x, y: y + s * 0.2, z: 0.1, c: 0x140a08, mat: 3 }, 10);
      b.box(0.52, 0.015, 0.015, { x, y: y + 0.24, z: 0.1, c: 0x2a1c14, mat: 0 });
    }
  });
  step((b) => {                                   // 2: 風車 2 本
    for (const [x, y, sp] of [[-0.98, -8.12, 1.6], [-0.66, -8.66, -2.1]]) {
      b.box(0.05, 0.75, 0.03, { x: x + 0.12, y: y - 0.34, z: 0.02, rz: 0.32, c: 0x9a7a40, mat: 0 });
      for (let p = 0; p < 6; p++) {
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.30, 0.03); sh.quadraticCurveTo(0.23, 0.21, 0.09, 0.19); sh.lineTo(0, 0);
        const g = new THREE.ShapeGeometry(sh, 4); g.rotateZ(p / 6 * Math.PI * 2); g.translate(x, y, 0.1 + p * 0.002);
        b.add(g, { c: [0xff3a20, 0xffc830, 0x2a90e0, 0xf8f0e0, 0x30b060, 0xff6a90][p], mat: 1, pivot: [x, y, 0], spin: sp });
      }
      b.ball(0.05, { x, y, z: 0.14, c: 0xe8b848, mat: 4 }, 8, 6);
    }
  });
  step((b) => {                                   // 3: 小太鼓とばち
    const x = -0.08, y = -8.16;
    b.cyl(0.36, 0.36, 0.3, { x, y, z: 0.1, rx: Math.PI / 2, c: 0x8a2410, mat: 3 }, 24);
    b.add(new THREE.CircleGeometry(0.33, 28), { x, y, z: 0.26, c: 0xe8d8b0, mat: 1 });
    b.torus(0.19, 0.022, { x, y, z: 0.265, c: 0x20100a, mat: 3 });
    for (let i = 0; i < 12; i++) b.ball(0.028, { x: x + Math.cos(i / 12 * 6.283) * 0.36, y: y + Math.sin(i / 12 * 6.283) * 0.36, z: 0.24, c: 0xd9a441, mat: 4 }, 6, 4);
    for (const s of [-1, 1]) b.cyl(0.032, 0.022, 0.5, { x: x + s * 0.12, y: y - 0.44, z: 0.12, rz: Math.PI / 2 + s * 0.28, c: 0xd8b070, mat: 0 }, 8);
  });
  step((b) => {                                   // 4: 朱の小鳥居
    const x = 1.18, y = -8.3, red = 0xd23410;
    for (const s of [-1, 1]) { b.box(0.085, 0.78, 0.08, { x: x + s * 0.27, y, z: 0.08, c: red, mat: 3 }); b.box(0.13, 0.11, 0.1, { x: x + s * 0.27, y: y - 0.39, z: 0.09, c: 0x14100e, mat: 3 }); }
    b.box(0.76, 0.08, 0.08, { x, y: y + 0.2, z: 0.1, c: red, mat: 3 });
    b.box(0.94, 0.09, 0.1, { x, y: y + 0.38, z: 0.12, c: red, mat: 3 });
    b.box(1.02, 0.07, 0.11, { x, y: y + 0.46, z: 0.13, c: 0x18100e, mat: 3 });
    b.box(0.12, 0.18, 0.06, { x, y: y + 0.29, z: 0.12, c: 0xffc840, mat: 4 });
  });
  steps.push(null);                               // 5: 花火(舞台が水に映す)
  step((b) => {                                   // 6: 小さな山車
    const x = 0.45, y = -8.92, gold = 0xffc23c;
    b.box(0.8, 0.34, 0.18, { x, y: y - 0.02, z: 0.1, c: 0x6a2a12, mat: 0 });
    for (const s of [-1, 1]) { b.torus(0.15, 0.045, { x: x + s * 0.28, y: y - 0.2, z: 0.2, c: 0x2a160c, mat: 0 }, 8, 20); b.ball(0.05, { x: x + s * 0.28, y: y - 0.2, z: 0.21, c: gold, mat: 4 }, 8, 6); }
    b.box(0.92, 0.07, 0.24, { x, y: y + 0.18, z: 0.12, c: 0xb02414, mat: 3 });
    b.box(0.56, 0.3, 0.1, { x, y: y + 0.36, z: 0.1, c: 0x1c2a60, mat: 1 });
    for (let i = 0; i < 4; i++) b.ball(0.07, { x: x - 0.3 + i * 0.2, y: y + 0.38, z: 0.24, sy: 1.2, c: i % 2 ? 0xffd9a0 : 0xff4a1c, mat: 2 }, 10, 8);
    b.box(0.84, 0.07, 0.2, { x, y: y + 0.55, z: 0.14, c: gold, mat: 4 });
    b.add(new THREE.ConeGeometry(0.34, 0.22, 4), { x, y: y + 0.69, z: 0.12, ry: Math.PI / 4, sz: 0.5, c: 0x18100e, mat: 3 });
    b.ball(0.06, { x, y: y + 0.85, z: 0.14, c: gold, mat: 4 }, 8, 6);
  });
  root.rotation.x = -Math.PI / 2; root.position.y = 0.02;
  return {
    group: root,
    set(n) { steps.forEach((m, i) => { if (m) m.visible = n >= i; }); },
    update(t) { k.U.uTime.value = t; },
    dispose() { geos.forEach((g) => g.dispose()); atlas.tex.dispose(); },
  };
}
