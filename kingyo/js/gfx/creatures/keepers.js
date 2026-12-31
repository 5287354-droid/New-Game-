// 屋台の主 4 人。makeKeeper(id, theme) → { group, update(dt, { talk }), dispose, width, height }
// id: 'shikake'(仕掛け屋のかえる) / 'poi'(ポイ職人のざりがに) / 'sodate'(育て屋のらんちゅう) / 'fuda'(札所の白狐)
// 原点は台の上面の主の足元、+Y 上、+Z が客の側。高さ約 1.0、幅約 1.0。台より下は作らない。
// 光は固定(左上の白 + 下からの提灯の暖色 + 右の青い逆光)。three の Light は使わない。
import * as THREE from '../../../vendor/three.min.js';
import { Builder } from './geom.js';

export const KEEPERS = ['shikake', 'poi', 'sodate', 'fuda'];

const VERT = /* glsl */`
varying vec3 vN, vP, vW;
void main(){
  vP = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
// uPat: 0 無地 / 1 豆しぼり(手ぬぐい) / 2 青海波 / 3 市松 / 4 和紙 / 5 ざりがにの節 / 6 白い毛・鱗の細かいむら / 7 かえるの斑
const FRAG = /* glsl */`
uniform vec3 uCol, uCol2;
uniform int uPat;
uniform float uScale, uSpec, uFlat, uDouble;
varying vec3 vN, vP, vW;
float h21(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h21(i),h21(i+vec3(1,0,0)),f.x), mix(h21(i+vec3(0,1,0)),h21(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h21(i+vec3(0,0,1)),h21(i+vec3(1,0,1)),f.x), mix(h21(i+vec3(0,1,1)),h21(i+vec3(1,1,1)),f.x),f.y), f.z);
}
float cut(float v, float t){ float w = max(fwidth(v), 1e-4); return smoothstep(t - w, t + w, v); }
void main(){
  vec3 c = uCol;
  vec2 q = vec2(vP.x + vP.z*0.5, vP.y + vP.z*0.3) * uScale;
  if(uPat == 1){
    vec2 g = q; g.x += 0.5*mod(floor(g.y), 2.0);
    c = mix(c, uCol2, 1.0 - cut(length(fract(g) - 0.5), 0.24));
  } else if(uPat == 2){
    vec2 g = q; float row = floor(g.y*2.0);
    float d = 9.0, top = -9.0;
    for(float j = 0.0; j < 3.0; j++){
      float r = row - 1.0 + j;
      vec2 o = vec2(floor(g.x + 0.5*mod(r, 2.0)) + 0.5 - 0.5*mod(r, 2.0), r*0.5);
      float l = length(g - o);
      if(l < 0.62 && r > top){ top = r; d = l; }
    }
    float ring = 1.0 - cut(abs(fract(d*5.0) - 0.5), 0.2);
    c = mix(c, uCol2, ring*step(d, 9.0));
  } else if(uPat == 3){
    vec2 g = floor(q);
    c = mix(c, uCol2, mod(g.x + g.y, 2.0));
  } else if(uPat == 4){
    c *= 0.92 + 0.16*vn(vP*vec3(90.0, 30.0, 90.0));
    c = mix(c, uCol2, cut(vn(vP*38.0), 0.74)*0.6);
  } else if(uPat == 5){
    float seg = fract(vP.y*uScale);
    c *= 0.75 + 0.4*smoothstep(0.0, 0.6, seg);
    c = mix(c, uCol2, cut(vn(vP*24.0), 0.66)*0.55);
  } else if(uPat == 6){
    c = mix(c, uCol2, smoothstep(0.35, 0.75, vn(vP*uScale))*0.7);
  } else if(uPat == 7){
    c = mix(c, uCol2, cut(vn(vP*uScale), 0.66));
  }
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  if(uDouble > 0.5 && dot(N, V) < 0.0) N = -N;
  vec3 L = normalize(vec3(-0.55, 0.75, 0.55));
  float d = dot(N, L)*0.5 + 0.5;
  vec3 col = c*(0.24 + 0.86*d*d);
  col += c*vec3(1.0, 0.45, 0.14)*0.55*max(dot(N, normalize(vec3(0.3, -0.7, 0.65))), 0.0);   // 提灯の照り返し
  col += vec3(0.20, 0.34, 0.80)*pow(1.0 - max(dot(N, V), 0.0), 2.5)*0.35*max(dot(N, normalize(vec3(0.9, 0.2, -0.3))) + 0.4, 0.0);
  col += vec3(1.0, 0.92, 0.82)*pow(max(dot(N, normalize(L + V)), 0.0), 36.0)*uSpec;
  if(uFlat > 0.5) col = uCol;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

// ---- 形の道具 ----
function tubeGeo(path, r, seg, rad, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
  const f = typeof r === 'function' ? r : () => r;
  const rings = [], tg = [];
  for (let i = 0; i <= seg; i++) tg.push(curve.getTangentAt(i / seg));
  const side = new THREE.Vector3(1, 0, 0);
  if (Math.abs(side.dot(tg[0])) > 0.9) side.set(0, 1, 0);
  const q = new THREE.Quaternion(), v = new THREE.Vector3();
  const ring = (c, t, k) => {
    v.crossVectors(t, side).normalize();
    return Array.from({ length: rad }, (_, j) => {
      const a = j / rad * Math.PI * 2;
      return c.clone().addScaledVector(side, Math.cos(a) * k).addScaledVector(v, Math.sin(a) * k * flat);
    });
  };
  for (let i = 0; i <= seg; i++) {
    if (i) side.applyQuaternion(q.setFromUnitVectors(tg[i - 1], tg[i]));
    side.addScaledVector(tg[i], -side.dot(tg[i])).normalize();
    const c = curve.getPointAt(i / seg), k = f(i / seg);
    if (i === 0) for (const a of [1.3, 0.8]) rings.push(ring(c.clone().addScaledVector(tg[0], -Math.sin(a) * k * 0.8), tg[0], k * Math.cos(a)));
    rings.push(ring(c, tg[i], k));
    if (i === seg) for (const a of [0.8, 1.3]) rings.push(ring(c.clone().addScaledVector(tg[i], Math.sin(a) * k * 0.8), tg[i], k * Math.cos(a)));
  }
  const P = [], I = [];
  for (const r_ of rings) for (const p of r_) P.push(p.x, p.y, p.z);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < rad; j++) {
    const a = i * rad + j, b = i * rad + (j + 1) % rad, c = a + rad, d = b + rad;
    I.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
function kit() {
  const mats = new Map(), geos = new Set();
  const mat = (color, { pat = 0, color2 = 0xffffff, scale = 1, spec = 0.08, flat = 0, double = 0 } = {}) => {
    const key = [color, pat, color2, scale, spec, flat, double].join();
    let m = mats.get(key);
    if (!m) mats.set(key, m = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: double ? THREE.DoubleSide : THREE.FrontSide,
      uniforms: { uCol: { value: new THREE.Color(color) }, uCol2: { value: new THREE.Color(color2) }, uPat: { value: pat }, uScale: { value: scale }, uSpec: { value: spec }, uFlat: { value: flat }, uDouble: { value: double } },
    }));
    return m;
  };
  const add = (parent, geo, m, pos = [0, 0, 0], rot, scale) => {
    geos.add(geo);
    const x = new THREE.Mesh(geo, m);
    x.position.set(...pos); if (rot) x.rotation.set(...rot); if (scale) x.scale.set(...scale);
    parent.add(x);
    return x;
  };
  // 楕円体。模様がゆがまないように、大きさは形に焼きこむ
  const ball = (parent, m, pos, r, rot, seg = 28) => {
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r];
    const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)); g.scale(rx, ry, rz);
    return add(parent, g, m, pos, rot);
  };
  // 道すじにそった管。r は t(0..1) の関数か数。flat は、奥行き方向のつぶし
  const tube = (parent, m, path, r, seg = 24, rad = 12, flat = 1) => add(parent, tubeGeo(path, r, seg, rad, flat), m);
  // 曲がった面。fn(u, v) → [x, y, z]
  const sheet = (parent, m, fn, nu = 24, nv = 16) => {
    const b = new Builder(1);
    b.sheet(nu, nv, fn, 0, 0, 0);
    return add(parent, b.build(), m);
  };
  const group = (parent, pos = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g; };
  // 黒くうるんだ目。まばたきは group の縦をつぶす
  const eye = (parent, pos, r, { iris, look = [0, 0, 1] } = {}) => {
    const g = group(parent, pos);
    g.lookAt(pos[0] + look[0], pos[1] + look[1], pos[2] + look[2]);
    if (iris) ball(g, mat(iris, { spec: 0.1 }), [0, 0, 0], [r, r, r * 0.6]);
    ball(g, mat(0x120806, { spec: 0.15 }), [0, 0, iris ? r * 0.18 : 0], iris ? [r * 0.72, r * 0.78, r * 0.55] : [r, r, r * 0.7]);
    const white = mat(0xffffff, { flat: 1 });
    ball(g, white, [-r * 0.3, r * 0.34, r * 0.72], r * 0.24, null, 10);
    ball(g, white, [r * 0.28, -r * 0.28, r * 0.72], r * 0.11, null, 8);
    return g;
  };
  // 手ぬぐい・鉢巻の結び目と、たれ
  const knot = (parent, m, pos, side = 1) => {
    ball(parent, m, pos, [0.04, 0.035, 0.035]);
    for (const [dx, dy] of [[0.11, -0.02], [0.08, -0.1]]) tube(parent, m, [pos, [pos[0] + side * dx * 0.6, pos[1] + dy * 0.3, pos[2]], [pos[0] + side * dx, pos[1] + dy, pos[2] - 0.01]], t => 0.014 + 0.026 * t, 8, 10, 0.3);
  };
  return { mat, add, ball, tube, sheet, group, eye, knot, mats, geos };
}

// 同じ group の中の、同じ材質の動かない部品を 1 つにまとめる(描く回数を減らす)
function merge(root, geos) {
  const groups = [];
  root.traverse(o => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) {
    const by = new Map();
    for (const m of g.children) if (m.isMesh && !m.userData.keep) (by.get(m.material) ?? by.set(m.material, []).get(m.material)).push(m);
    for (const [material, list] of by) {
      if (list.length < 2) continue;
      const P = [], N = [], I = [];
      for (const m of list) {
        m.updateMatrix();
        const geo = m.geometry.clone().applyMatrix4(m.matrix), base = P.length / 3;
        P.push(...geo.attributes.position.array); N.push(...geo.attributes.normal.array);
        const ix = geo.index.array;
        for (let i = 0; i < ix.length; i++) I.push(ix[i] + base);
        geo.dispose(); g.remove(m);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      geo.setIndex(I);
      geos.add(geo);
      g.add(new THREE.Mesh(geo, material));
    }
  }
}

// ---- 仕掛け屋: ひょうきんなかえる。鉢巻、藍の前掛け、花火玉 ----
function frog(K, root) {
  const { mat, ball, tube, sheet, group, eye, knot } = K;
  const skin = mat(0x58a83a, { pat: 7, color2: 0x2f7426, scale: 13, spec: 0.12 });
  const green = mat(0x58a83a, { spec: 0.12 }), belly = mat(0xf2e6b4), dark = mat(0x3a1410);
  const towel = mat(0xf4efe2, { pat: 1, color2: 0x1d3f8c, scale: 17 });
  const apron = mat(0x1c3a7a, { pat: 2, color2: 0x4a72b8, scale: 6, double: 1 });
  const body = group(root);
  ball(body, skin, [0, 0.19, -0.05], [0.29, 0.24, 0.22]);
  ball(body, belly, [0, 0.17, 0.04], [0.22, 0.21, 0.16]);
  // 前掛けと、ひも
  sheet(body, apron, (u, v) => {
    const a = (u - 0.5) * (1.7 + 0.5 * v), y = 0.25 - 0.25 * v;
    return [Math.sin(a) * (0.235 + 0.03 * v), y, 0.04 + Math.cos(a) * (0.17 + 0.03 * Math.sin(v * 2.4)) + 0.012];
  });
  tube(body, mat(0xc4331f), [[-0.2, 0.25, 0.1], [-0.1, 0.26, 0.2], [0, 0.262, 0.222], [0.1, 0.26, 0.2], [0.2, 0.25, 0.1]], 0.015);
  // 前掛けの紋(花火)
  const gold = mat(0xf6c24a, { spec: 0.3 });
  ball(body, gold, [0, 0.115, 0.248], [0.03, 0.03, 0.009]);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; ball(body, gold, [Math.cos(a) * 0.072, 0.115 + Math.sin(a) * 0.072, 0.247 - Math.cos(a) * Math.cos(a) * 0.012], [0.013, 0.013, 0.006], null, 8); }

  const head = group(root, [0, 0.44, 0]);
  ball(head, skin, [0, 0.06, 0], [0.34, 0.2, 0.22], null, 40);
  ball(head, belly, [0, 0.0, 0.035], [0.3, 0.13, 0.2], null, 40);
  const eyes = [];
  for (const s of [-1, 1]) {
    ball(head, green, [s * 0.17, 0.22, 0.02], 0.125);
    ball(head, mat(0xfff6da, { spec: 0.2 }), [s * 0.17, 0.235, 0.085], [0.09, 0.095, 0.06]);
    eyes.push(eye(head, [s * 0.165, 0.232, 0.14], 0.058, { look: [s * 0.05, 0.05, 1] }));
    ball(head, mat(0xff7a86), [s * 0.235, 0.035, 0.19], [0.05, 0.032, 0.02]);   // ほっぺ
    ball(head, dark, [s * 0.038, 0.11, 0.212], 0.009, null, 8);                  // 鼻
  }
  // 大きな口
  tube(head, dark, [[-0.19, 0.055, 0.19], [-0.1, 0.012, 0.236], [0, 0.0, 0.246], [0.1, 0.012, 0.236], [0.19, 0.055, 0.19]], t => 0.005 + 0.008 * Math.sin(Math.PI * t), 32, 10);
  const mouth = ball(head, mat(0x8a1c24), [0, -0.012, 0.232], [0.07, 0.038, 0.016]);
  mouth.userData.keep = true;
  const pouch = ball(head, mat(0xf6ecc0, { spec: 0.15 }), [0, -0.085, 0.09], [0.14, 0.065, 0.11]);
  pouch.userData.keep = true;
  // 鉢巻(目の後ろを回る)と結び目
  tube(head, towel, [[-0.335, 0.09, 0.02], [-0.26, 0.155, -0.12], [0, 0.19, -0.19], [0.26, 0.155, -0.12], [0.335, 0.09, 0.02]], 0.035, 32);
  tube(head, towel, [[-0.335, 0.095, 0.02], [-0.3, 0.095, 0.12], [-0.21, 0.135, 0.17], [-0.07, 0.165, 0.2], [0.07, 0.165, 0.2], [0.21, 0.135, 0.17], [0.3, 0.095, 0.12], [0.335, 0.095, 0.02]], 0.028, 40);
  knot(head, towel, [0.34, 0.1, 0.03], 1);
  // 腕と指。右手に花火玉
  const arm = (parent, s, path) => {
    tube(parent, green, path, t => 0.062 - 0.022 * t, 16, 14);
    const h = path.at(-1);
    for (let k = -1; k <= 1; k++) {
      const tip = [h[0] + k * 0.05 - s * 0.008, h[1] - 0.012, h[2] + 0.07 - Math.abs(k) * 0.015];
      tube(parent, green, [h, tip], 0.018, 4, 8); ball(parent, green, tip, 0.024, null, 10);
    }
    ball(parent, green, h, [0.045, 0.032, 0.045]);
  };
  arm(body, -1, [[-0.21, 0.27, 0.05], [-0.34, 0.16, 0.12], [-0.27, 0.035, 0.22]]);
  const hand = group(root);
  arm(hand, 1, [[0.21, 0.27, 0.05], [0.39, 0.19, 0.11], [0.37, 0.25, 0.2]]);
  ball(hand, mat(0xc8281c, { pat: 3, color2: 0xf4d488, scale: 17, spec: 0.3 }), [0.38, 0.35, 0.21], 0.092);
  tube(hand, mat(0xe8d8a8), [[0.38, 0.44, 0.21], [0.4, 0.5, 0.21], [0.45, 0.515, 0.21]], 0.009, 10, 8);
  const spark = ball(hand, mat(0xffd070, { flat: 1 }), [0.452, 0.516, 0.21], 0.018, null, 10);
  spark.userData.keep = true;
  return (t, talk, blink) => {
    head.rotation.z = 0.06 * Math.sin(t * 0.9) + 0.03 * Math.sin(t * 2.3) * talk;
    head.position.y = 0.44 + 0.008 * Math.sin(t * 2.0);
    const puff = Math.max(0, Math.sin(t * 2.6)) ** 6;
    pouch.scale.set(1 + 0.22 * puff, 1 + 0.55 * puff, 1 + 0.3 * puff);
    mouth.scale.set(1, 0.12 + talk * (0.35 + 0.65 * Math.abs(Math.sin(t * 9))), 1);
    hand.position.y = 0.022 * Math.max(0, Math.sin(t * 1.7)) ** 3;
    spark.scale.setScalar(0.7 + 0.5 * Math.abs(Math.sin(t * 13)));
    for (const e of eyes) e.scale.y = blink;
  };
}

// ---- ポイ職人: 年よりのざりがに。丸眼鏡、白いひげ、はさみで紙を張る ----
function zari(K, root) {
  const { mat, ball, tube, sheet, group, eye, knot, add } = K;
  const shell = mat(0xa8321e, { pat: 6, color2: 0x6e1a12, scale: 14, spec: 0.3 });
  const seg = mat(0xa8321e, { pat: 5, color2: 0x6e1a12, scale: 16, spec: 0.3 });
  const red = mat(0xc04226, { spec: 0.35 }), white = mat(0xf0ece2, { pat: 6, color2: 0xbab4a8, scale: 40 });
  const apron = mat(0x5a3a24, { pat: 3, color2: 0x6e4a2e, scale: 24, double: 1 });
  const towel = mat(0xf4efe2, { pat: 1, color2: 0xa82a1c, scale: 17 });
  const body = group(root);
  ball(body, seg, [0, 0.19, -0.05], [0.2, 0.26, 0.17]);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) tube(body, red, [[s * 0.15, 0.22 - 0.07 * k, -0.02], [s * (0.3 + 0.025 * k), 0.2 - 0.075 * k, 0.03], [s * (0.33 + 0.035 * k), 0.012, 0.09 - 0.05 * k]], t => 0.022 - 0.012 * t, 14, 10);
  sheet(body, apron, (u, v) => {
    const a = (u - 0.5) * 2.0, y = 0.29 - 0.29 * v;
    return [Math.sin(a) * (0.17 + 0.04 * v), y, -0.05 + Math.cos(a) * (0.18 + 0.02 * v)];
  });
  tube(body, mat(0xe8d8b0), [[-0.16, 0.29, 0.04], [0, 0.295, 0.135], [0.16, 0.29, 0.04]], 0.013);
  // 首の手ぬぐい
  tube(body, towel, [[-0.17, 0.4, 0.02], [-0.11, 0.35, 0.13], [0, 0.32, 0.16], [0.11, 0.35, 0.13], [0.17, 0.4, 0.02]], 0.033, 30);
  tube(body, towel, [[-0.06, 0.34, 0.15], [-0.1, 0.24, 0.18], [-0.11, 0.17, 0.175]], t => 0.022 + 0.016 * t, 10, 10, 0.35);

  const head = group(root, [0, 0.5, 0.02]);
  ball(head, shell, [0, 0.02, -0.02], [0.19, 0.16, 0.16], null, 36);
  tube(head, shell, [[0, 0.11, 0.0], [0, 0.215, 0.02], [0, 0.29, 0.08]], t => 0.075 * (1 - t) + 0.006, 14, 14, 0.6);   // 額のとがり
  const eyes = [], brows = [];
  for (const s of [-1, 1]) {
    tube(head, red, [[s * 0.08, 0.07, 0.08], [s * 0.1, 0.11, 0.14]], 0.028, 6, 10);
    eyes.push(eye(head, [s * 0.102, 0.115, 0.165], 0.052, { look: [s * 0.08, 0.02, 1] }));
    add(head, new THREE.TorusGeometry(0.075, 0.009, 8, 36), mat(0xd8a83c, { spec: 0.6 }), [s * 0.103, 0.11, 0.226]);
    const brow = group(head, [s * 0.11, 0.2, 0.19]);
    tube(brow, white, [[-s * 0.055, 0.006, 0], [s * 0.01, 0.02, 0.012], [s * 0.085, -0.035, -0.02]], t => 0.006 + 0.024 * Math.sin(Math.PI * Math.pow(t, 0.7)), 14, 10);
    brows.push(brow);
    // 白いひげ(口ひげ)
    tube(head, white, [[s * 0.01, -0.02, 0.16], [s * 0.085, -0.035, 0.18], [s * 0.17, -0.055, 0.16], [s * 0.23, -0.025, 0.13]], t => 0.033 * (1 - t) + 0.004, 18, 12);
    // 長い触角
    tube(head, red, [[s * 0.07, 0.13, 0.08], [s * 0.3, 0.38, 0.02], [s * 0.47, 0.38, -0.08], [s * 0.55, 0.24, -0.12]], t => 0.013 * (1 - t) + 0.004, 30, 8);
    ball(head, mat(0xff8a74), [s * 0.14, 0.015, 0.125], [0.035, 0.024, 0.012]);
  }
  tube(head, mat(0xd8a83c, { spec: 0.6 }), [[-0.03, 0.125, 0.228], [0, 0.137, 0.232], [0.03, 0.125, 0.228]], 0.008, 8, 8);
  const beard = group(head, [0, -0.05, 0.12]);
  tube(beard, white, [[0, -0.005, 0.01], [0, -0.07, 0.055], [0.012, -0.15, 0.06], [0.035, -0.2, 0.055]], t => 0.05 * Math.sin(Math.PI * (0.22 + 0.76 * t)) + 0.003, 20, 14, 0.5);

  // はさみ: 上下の 2 枚の指
  const claw = (parent, s, at, ang, scale) => {
    const g = group(parent, at); g.rotation.z = ang; g.scale.setScalar(scale);
    ball(g, shell, [0, 0.03, 0], [0.085, 0.095, 0.058]);
    tube(g, shell, [[s * 0.03, 0.06, 0], [s * 0.075, 0.15, 0], [s * 0.015, 0.23, 0]], t => 0.048 * (1 - t) + 0.006, 16, 12, 0.7);
    const finger = group(g, [-s * 0.035, 0.07, 0]);
    tube(finger, red, [[0, 0, 0], [-s * 0.05, 0.075, 0], [s * 0.005, 0.15, 0]], t => 0.034 * (1 - t) + 0.005, 14, 12, 0.7);
    return finger;
  };
  // 左手: 枠を持つ。右手: 紙をつまんで張る
  tube(body, seg, [[-0.16, 0.3, 0.0], [-0.33, 0.21, 0.07], [-0.37, 0.14, 0.17]], 0.045, 16);
  claw(body, -1, [-0.39, 0.13, 0.2], 0.45, 1.2);
  const poi = group(root, [-0.34, 0.385, 0.23]);
  add(poi, new THREE.TorusGeometry(0.125, 0.016, 10, 48), mat(0xe8486c, { spec: 0.45 }));
  add(poi, new THREE.CircleGeometry(0.122, 48), mat(0xfbf4e2, { pat: 4, color2: 0xd8ccb0, flat: 0, double: 1 }), [0, 0, -0.006]);
  tube(poi, mat(0xe8486c, { spec: 0.45 }), [[-0.01, -0.12, 0], [-0.02, -0.2, -0.005], [-0.03, -0.29, -0.01]], 0.022, 8, 12);
  const right = group(root, [0.24, 0.27, 0.0]);
  tube(right, seg, [[-0.07, 0.04, 0], [0.16, -0.06, 0.11], [0.17, -0.01, 0.23]], 0.045, 20);
  const pinch = claw(right, 1, [0.17, 0.02, 0.25], 0.95, 1.4);
  const sheetP = group(right, [-0.06, 0.13, 0.25]);
  add(sheetP, new THREE.CircleGeometry(0.06, 4), mat(0xfbf4e2, { pat: 4, color2: 0xd8ccb0, double: 1 }), [0, 0, 0], [0, 0.3, 0.3], [1.25, 1, 1]);
  return (t, talk, blink) => {
    head.rotation.z = 0.04 * Math.sin(t * 0.7);
    head.rotation.x = 0.07 * talk * Math.sin(t * 5) + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.55));   // 手元をのぞき込む
    beard.rotation.x = -0.25 * talk * Math.abs(Math.sin(t * 8));
    const smooth = Math.sin(t * 1.5);
    right.position.x = 0.24 - 0.03 * Math.max(0, smooth);
    right.position.y = 0.27 + 0.02 * Math.sin(t * 3.0);
    pinch.rotation.z = -0.3 * Math.max(0, Math.sin(t * 4.0)) ** 6 * (smooth < 0 ? 1 : 0.2);      // ちょきん
    for (let i = 0; i < 2; i++) brows[i].position.y = 0.2 + 0.015 * talk * Math.abs(Math.sin(t * 4)) + 0.004 * Math.sin(t * 1.3);
    for (const e of eyes) e.scale.y = blink;
  };
}

// ---- 育て屋: おっとりした大きならんちゅう。頬かむりの手ぬぐい、えさの椀 ----
function ranchu(K, root) {
  const { mat, ball, tube, sheet, group, eye, knot } = K;
  const white = mat(0xfbf1e4, { pat: 6, color2: 0xf2d8c0, scale: 16, spec: 0.2 });
  const orange = mat(0xe85a18, { pat: 6, color2: 0xc8300e, scale: 11, spec: 0.2 });
  const wen = mat(0xf07a22, { pat: 6, color2: 0xe0501a, scale: 20, spec: 0.2 });
  const fin = mat(0xf28a3c, { pat: 6, color2: 0xfbe4c8, scale: 9, double: 1 });
  const apron = mat(0x1e6a50, { pat: 2, color2: 0x7ab894, scale: 6.5, double: 1 });
  const towel = mat(0xf4efe2, { pat: 3, color2: 0x24488c, scale: 22, double: 1 });
  const body = group(root);
  // 尾びれ: 後ろで扇に
  const tail = group(body, [0, 0.48, -0.24]);
  for (const s of [-1, 1]) sheet(tail, fin, (u, v) => {
    const a = s * (-0.04 + 1.15 * u), R = (0.4 + 0.11 * Math.sin(Math.PI * Math.min(1, u * 1.2)) - 0.1 * u * u + 0.014 * Math.sin(u * 38)) * v;
    return [Math.sin(a) * R * 1.15 + s * 0.01, Math.cos(a) * R + 0.03 - 0.1 * u * v * v, -0.12 * v + 0.03 * Math.sin(u * 30) * v];
  }, 48, 10);
  ball(body, white, [0, 0.3, -0.06], [0.33, 0.3, 0.25], null, 44);
  ball(body, orange, [0, 0.45, -0.1], [0.27, 0.2, 0.2], null, 36);
  sheet(body, apron, (u, v) => {
    const a = (u - 0.5) * (1.8 + 0.3 * v), y = 0.23 - 0.23 * v;
    return [Math.sin(a) * (0.305 + 0.022 * Math.sin(v * 3.14)), y, -0.06 + Math.cos(a) * (0.255 + 0.03 * v)];
  });
  tube(body, mat(0xf0c04a), [[-0.27, 0.23, 0.06], [-0.13, 0.235, 0.18], [0, 0.238, 0.2], [0.13, 0.235, 0.18], [0.27, 0.23, 0.06]], 0.016);

  const head = group(root, [0, 0.4, 0.06]);
  ball(head, white, [0, 0.02, 0.02], [0.245, 0.19, 0.19], null, 44);
  // 肉瘤: ひと続きのもこもこ
  {
    const g = new THREE.SphereGeometry(1, 96, 64), p = g.attributes.position, v = new THREE.Vector3();
    const LUMPS = [[0, 0.75, 0.65], [-0.52, 0.68, 0.5], [0.52, 0.68, 0.5], [0, 1, 0.05], [-0.55, 0.83, 0.0], [0.55, 0.83, 0.0], [-0.92, 0.35, 0.2], [0.92, 0.35, 0.2], [-0.28, 0.5, 0.83], [0.28, 0.5, 0.83], [-0.3, 0.9, -0.3], [0.3, 0.9, -0.3]].map(a => new THREE.Vector3(...a).normalize());
    for (let n = 0; n < p.count; n++) {
      v.fromBufferAttribute(p, n);
      let h = 0;
      for (const l of LUMPS) { const d = v.distanceTo(l) / 0.37; if (d < 1) h = Math.max(h, Math.sqrt(1 - d * d)); }
      v.multiplyScalar(0.93 + 0.36 * h);
      p.setXYZ(n, v.x * 0.205, v.y * 0.135, v.z * 0.165);
    }
    g.computeVertexNormals();
    K.add(head, g, wen, [0, 0.145, 0.015]);
  }
  const cheeks = [], eyes = [];
  for (const s of [-1, 1]) {
    cheeks.push(ball(head, white, [s * 0.155, -0.04, 0.08], [0.11, 0.095, 0.11]));
    eyes.push(eye(head, [s * 0.155, 0.06, 0.185], 0.052, { look: [s * 0.3, 0.05, 1] }));
    // おっとりした、まぶた
    tube(head, orange, [[s * 0.095, 0.105, 0.215], [s * 0.155, 0.122, 0.232], [s * 0.22, 0.092, 0.2]], t => 0.008 + 0.014 * Math.sin(Math.PI * t), 16, 10);
    ball(head, mat(0xff8486), [s * 0.165, -0.025, 0.182], [0.042, 0.027, 0.016]);
  }
  const mouth = group(head, [0, -0.035, 0.205]);
  ball(mouth, mat(0x9c2418), [0, 0, 0.002], [0.034, 0.03, 0.014]);
  const lip = K.add(mouth, new THREE.TorusGeometry(0.038, 0.015, 10, 32), mat(0xf06a4a, { spec: 0.3 }), [0, 0, 0.012]);
  lip.userData.keep = true;
  // 手ぬぐいのほおかむり(頭の後ろと、あごの下の結び)
  tube(head, towel, [[-0.19, -0.1, 0.11], [-0.26, 0.04, 0.04], [-0.22, 0.2, -0.03], [-0.1, 0.305, -0.04], [0.1, 0.305, -0.04], [0.22, 0.2, -0.03], [0.26, 0.04, 0.04], [0.19, -0.1, 0.11]], t => 0.028 + 0.024 * Math.sin(Math.PI * t), 44, 14, 0.7);
  tube(head, towel, [[-0.19, -0.1, 0.11], [-0.08, -0.155, 0.16], [0, -0.165, 0.175], [0.08, -0.155, 0.16], [0.19, -0.1, 0.11]], 0.022, 24, 10);
  knot(head, towel, [0.02, -0.165, 0.19], 1);
  // 胸びれの手と、えさの椀
  const hands = [];
  for (const s of [-1, 1]) {
    const h = group(root, [s * 0.25, 0.22, 0.12]);
    sheet(h, fin, (u, v) => {
      const a = (u - 0.5) * 1.5 - 2.0, R = (0.19 + 0.02 * Math.sin(u * 25) + 0.03 * Math.sin(Math.PI * u)) * v;
      return [s * Math.cos(a) * R * -1, Math.sin(a) * R * 0.55 + 0.035 * Math.sin(Math.PI * v), 0.02 + 0.14 * v + 0.012 * Math.sin(u * 19) * v];
    }, 30, 8);
    hands.push(h);
  }
  const bowl = group(root, [0, 0.015, 0.27]);
  const wood = mat(0x8a1c14, { spec: 0.5 });
  const cup = [];
  for (let i = 0; i <= 10; i++) { const k = i / 10; cup.push(new THREE.Vector2(0.05 + 0.07 * Math.sin(k * Math.PI / 2), 0.085 * k)); }
  K.add(bowl, new THREE.LatheGeometry(cup, 40), mat(0x8a1c14, { spec: 0.5, double: 1 }));
  K.add(bowl, new THREE.TorusGeometry(0.12, 0.008, 8, 40), mat(0xf0c04a, { spec: 0.5 }), [0, 0.085, 0], [Math.PI / 2, 0, 0]);
  K.add(bowl, new THREE.CircleGeometry(0.04, 20), wood, [0, 0.003, 0], [-Math.PI / 2, 0, 0]);
  for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 0.017 * Math.sqrt(i); ball(bowl, mat(0xc88a34), [Math.cos(a) * r, 0.092 - r * r * 2.0, Math.sin(a) * r], 0.02, null, 8); }
  const bubbles = [];
  for (let i = 0; i < 3; i++) {
    const b = K.add(root, new THREE.TorusGeometry(0.022, 0.0035, 6, 24), mat(0xbfe8ff, { flat: 1 }));
    b.userData.keep = true; bubbles.push(b);
  }
  return (t, talk, blink) => {
    const sway = Math.sin(t * 0.8);
    head.rotation.z = 0.07 * sway; body.rotation.z = 0.025 * sway;
    head.position.y = 0.4 + 0.012 * Math.sin(t * 1.6);
    tail.rotation.y = 0.14 * Math.sin(t * 1.3);
    const puku = Math.max(Math.max(0, Math.sin(t * 2.1)) ** 3, talk * Math.abs(Math.sin(t * 8)));
    mouth.scale.set(1 - 0.18 * puku, 0.72 + 0.45 * puku, 1 + 0.5 * puku);
    for (const c of cheeks) c.scale.setScalar(1 + 0.04 * puku);
    hands.forEach((h, i) => { h.rotation.z = (i ? -1 : 1) * 0.14 * Math.sin(t * 2.4 + i); });
    bubbles.forEach((b, i) => {
      const k = (t * 0.28 + i / 3) % 1;
      b.position.set(0.03 * Math.sin(k * 9 + i), 0.4 + k * 0.55, 0.31);
      b.scale.setScalar(0.3 + 0.9 * Math.sin(Math.PI * k));
      b.visible = k < 0.92 && k > 0.03;
    });
    for (const e of eyes) e.scale.y = blink * 0.82;
  };
}

// ---- 札所: 白狐。朱の隈取り、朱の前掛け、寄進の札 ----
function fox(K, root) {
  const { mat, ball, tube, sheet, group, eye, knot } = K;
  const fur = mat(0xf8f5ee, { pat: 6, color2: 0xdde2ee, scale: 22 });
  const red = mat(0xc8281a, { spec: 0.15 }), dark = mat(0x1a0c0c, { spec: 0.3 });
  const bib = mat(0xc8281a, { pat: 2, color2: 0xe0503a, scale: 9, double: 1 });
  const gold = mat(0xf2bc3c, { spec: 0.55 });
  const body = group(root);
  const tail = group(body, [0.14, 0.08, -0.14]);
  const axis = [[0, 0, 0], [0.24, 0.07, -0.02], [0.34, 0.3, -0.03], [0.27, 0.5, -0.02], [0.31, 0.62, -0.01]];
  const tr = t => 0.022 + 0.11 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 1.1) * 0.93 + 0.02)), 1.1);
  const tg = tubeGeo(axis, tr, 48, 28, 0.8);
  // 尾の先は朱
  K.add(tail, tg, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG.replace('vec3 c = uCol;', 'vec3 c = mix(uCol, uCol2, smoothstep(0.43, 0.5, vP.y + 0.014*sin(vP.x*90.0)));'), uniforms: { uCol: { value: new THREE.Color(0xf8f5ee) }, uCol2: { value: new THREE.Color(0xc8281a) }, uPat: { value: 0 }, uScale: { value: 1 }, uSpec: { value: 0.08 }, uFlat: { value: 0 }, uDouble: { value: 0 } } }));
  ball(body, fur, [0, 0.18, -0.06], [0.2, 0.23, 0.16]);
  for (const s of [-1, 1]) ball(body, fur, [s * 0.16, 0.075, -0.02], [0.11, 0.08, 0.13]);   // 座った後ろ脚
  // よだれかけ(朱)
  sheet(body, bib, (u, v) => {
    const a = (u - 0.5) * (2.3 - 0.9 * v), y = 0.345 - v * (0.22 - 0.07 * Math.abs(u - 0.5) * 2);
    return [Math.sin(a) * (0.15 + 0.06 * v), y, -0.04 + Math.cos(a) * (0.135 + 0.05 * v)];
  });
  tube(body, gold, [[-0.14, 0.35, 0.02], [-0.07, 0.34, 0.1], [0, 0.337, 0.115], [0.07, 0.34, 0.1], [0.14, 0.35, 0.02]], 0.015);
  ball(body, gold, [0, 0.305, 0.135], 0.03);   // 鈴
  ball(body, dark, [0, 0.29, 0.162], [0.018, 0.005, 0.006], null, 10);

  const head = group(root, [0, 0.52, 0.0]);
  ball(head, fur, [0, 0.01, 0], [0.22, 0.175, 0.17], null, 44);
  for (const s of [-1, 1]) tube(head, fur, [[s * 0.11, -0.02, 0.03], [s * 0.21, -0.055, 0.02], [s * 0.29, -0.05, 0.0]], t => 0.085 * (1 - t) + 0.004, 14, 16, 0.6);   // 頬の毛
  // 鼻すじ
  tube(head, fur, [[0, -0.01, 0.1], [0, -0.038, 0.19], [0, -0.042, 0.245]], t => 0.095 * (1 - t) + 0.03, 14, 24, 0.68);
  ball(head, dark, [0, -0.022, 0.277], [0.027, 0.019, 0.016]);
  const ears = [];
  for (const s of [-1, 1]) {
    const ear = group(head, [s * 0.12, 0.12, -0.01]);
    tube(ear, fur, [[0, -0.02, 0], [s * 0.035, 0.09, -0.005], [s * 0.08, 0.215, -0.01]], t => 0.095 * Math.pow(1 - t, 0.8) + 0.004, 18, 16, 0.45);
    tube(ear, red, [[s * 0.008, 0.015, 0.038], [s * 0.038, 0.09, 0.031], [s * 0.068, 0.17, 0.012]], t => 0.048 * Math.pow(1 - t, 0.8) + 0.003, 14, 12, 0.3);
    ears.push(ear);
  }
  const eyes = [];
  for (const s of [-1, 1]) {
    eyes.push(eye(head, [s * 0.09, 0.028, 0.158], 0.036, { iris: 0xf0b428, look: [s * 0.25, 0.08, 1] }));
    // 目尻の隈取りと、切れ長の上まぶた
    tube(head, dark, [[s * 0.05, 0.072, 0.18], [s * 0.095, 0.084, 0.181], [s * 0.14, 0.064, 0.152]], t => 0.004 + 0.006 * Math.sin(Math.PI * t), 14, 8);
    tube(head, red, [[s * 0.11, 0.015, 0.173], [s * 0.155, 0.04, 0.148], [s * 0.193, 0.095, 0.095]], t => 0.003 + 0.015 * Math.sin(Math.PI * Math.pow(t, 0.8)), 16, 10);
    ball(head, mat(0xff8a8a), [s * 0.13, -0.038, 0.14], [0.035, 0.022, 0.014], [0, s * 0.6, 0]);
    for (let k = 0; k < 2; k++) tube(head, mat(0xb8b4ac), [[s * 0.06, -0.05 - 0.016 * k, 0.21], [s * 0.19, -0.055 - 0.035 * k, 0.18]], 0.0025, 5, 5);
  }
  ball(head, red, [0, 0.11, 0.152], [0.015, 0.037, 0.01]);   // 額の印
  for (const s of [-1, 1]) ball(head, red, [s * 0.036, 0.083, 0.158], 0.011, null, 10);
  // にっこりした口もと
  for (const s of [-1, 1]) tube(head, dark, [[0, -0.045, 0.268], [s * 0.012, -0.072, 0.243], [s * 0.045, -0.07, 0.222], [s * 0.066, -0.05, 0.196]], 0.0045, 16, 8);
  const mouth = ball(head, mat(0x8a1c24), [0, -0.088, 0.212], [0.026, 0.016, 0.014]);
  mouth.userData.keep = true;
  // 前足と、寄進の札
  const plaque = group(root, [-0.03, 0.02, 0.19]);
  const wood = mat(0xd8a860, { pat: 4, color2: 0xa87838, spec: 0.1 });
  K.add(plaque, new THREE.BoxGeometry(0.135, 0.2, 0.025), wood, [0, 0.1, 0]);
  K.add(plaque, new THREE.BoxGeometry(0.155, 0.028, 0.04), mat(0x8a1c14, { spec: 0.4 }), [0, 0.212, 0]);
  const ink = mat(0x2a120a);
  // 札の印: 宝珠(字は書かない)
  ball(plaque, red, [0, 0.085, 0.014], [0.033, 0.033, 0.006]);
  tube(plaque, red, [[0, 0.11, 0.015], [0.002, 0.135, 0.015], [0.008, 0.148, 0.015]], t => 0.014 * (1 - t) + 0.002, 8, 8, 0.4);
  for (let i = 0; i < 2; i++) ball(plaque, ink, [0, 0.038 - i * 0.022, 0.014], [0.036, 0.004, 0.003], null, 10);
  for (const s of [-1, 1]) {
    tube(body, fur, [[s * 0.11, 0.24, 0.02], [s * 0.13, 0.13, 0.14], [s * 0.1 - 0.02, 0.09, 0.2]], t => 0.05 - 0.012 * t, 14, 14);
    ball(body, fur, [s * 0.09 - 0.025, 0.09, 0.212], [0.038, 0.032, 0.034]);
  }
  return (t, talk, blink) => {
    head.rotation.z = 0.05 * Math.sin(t * 0.6) + (Math.sin(t * 0.23) > 0.75 ? 0.08 : 0);
    head.rotation.x = 0.09 * talk * Math.max(0, Math.sin(t * 4));
    head.position.y = 0.52 + 0.006 * Math.sin(t * 1.8);
    tail.rotation.z = 0.09 * Math.sin(t * 1.4);
    ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * 0.35 * Math.max(0, Math.sin(t * 1.9 + i * 2.6)) ** 24; });
    mouth.scale.set(1, 0.08 + 1.1 * talk * Math.abs(Math.sin(t * 9)), 1);
    for (const e of eyes) e.scale.y = blink * 0.82;
  };
}

const BUILD = { shikake: frog, poi: zari, sodate: ranchu, fuda: fox };

export function makeKeeper(id, theme, { seed = 0 } = {}) {
  const make = BUILD[id];
  if (!make) throw new Error('unknown keeper: ' + id);
  const K = kit(), group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const animate = make(K, inner);
  merge(inner, K.geos);
  let t = seed + KEEPERS.indexOf(id) * 1.7, talk = 0;
  function update(dt = 0, o = {}) {
    t += dt;
    talk += (Math.max(0, Math.min(1, o.talk ?? 0)) - talk) * (1 - Math.exp(-dt * 10));
    // まばたき: 3.4 秒ほどに一度、ときどき二度
    const c = t % 3.4, d = Math.min(Math.abs(c - 0.12), Math.floor(t / 3.4) % 3 === 1 ? Math.abs(c - 0.4) : 9);
    animate(t, talk, Math.max(0.12, Math.min(1, d / 0.09)));
  }
  update(0);
  let dead = false;
  function dispose() {
    if (dead) return;
    dead = true;
    group.removeFromParent();
    group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    for (const g of K.geos) g.dispose();
  }
  return { group, update, dispose, width: 1.0, height: 1.0 };
}
