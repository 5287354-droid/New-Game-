// うちの金魚鉢: 縁側に置いた白磁の大鉢と、貯金で買う飾り(設計 15 章)。
// 水面は水槽と同じもの(water.js が v == 8 で丸く切る)。台(縁側)は tub.js の台が描く。
import * as THREE from '../../vendor/three.min.js';
import { WORLD_VERT } from './glsl.js';
import { NOISE_TEX, noiseUniforms } from './noise.js';
import { CAUSTIC_TEX } from './caustics.js';
import { FLOOR_Y } from './shared.js';

export const KAZARI_IDS = ['mizukusa', 'biidama', 'hashi', 'tourou', 'suzu', 'tsukiishi'];
const ALIAS = { suiso: 'mizukusa', kusa: 'mizukusa', beads: 'biidama', bridge: 'hashi', taikobashi: 'hashi', lantern: 'tourou', toro: 'tourou', bell: 'suzu', moon: 'tsukiishi', tsuki: 'tsukiishi' };
export const HACHI = { x: 0, z: 0, r: 3.75, swim: 3.0, yTop: -0.35, yBottom: -1.6 };
// すみか(設計 35 章)。pond = 水面の形 (半幅 x, 半幅 z, うねり, 番号)。r は指を受ける半径、swim は泳ぐ半径
export const SUMIKA_SHAPES = {
  hachi: { ...HACHI, pond: [3.75, 3.75, 0, 0] },
  oobachi: { ...HACHI, r: 4.2, swim: 3.4, pond: [3.80, 4.70, 0, 1] },
  ike: { ...HACHI, r: 4.6, swim: 3.55, pond: [3.95, 5.45, 0.07, 2] },
};
const FLOOR_R = 3.0;
const col = (h) => new THREE.Color(h);

export function createHachi(shared, caustics) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const under = new THREE.Group(), above = new THREE.Group();
  const base = { uTime: shared.uTime, tCaus: caustics, ...noiseUniforms() };
  const HEAD = /* glsl */`uniform float uTime; varying vec3 vW; varying vec3 vN; ${NOISE_TEX} ${CAUSTIC_TEX}`;
  const mat = (frag, uniforms = {}, params = {}) => keep(new THREE.ShaderMaterial({
    uniforms: { ...base, ...uniforms }, vertexShader: WORLD_VERT, fragmentShader: HEAD + frag, ...params,
  }));
  const mesh = (g, m, parent, order = 0) => { const x = new THREE.Mesh(keep(g), m); x.renderOrder = order; parent.add(x); return x; };
  // 器の組(鉢・大鉢は同じ形を広げて色を替える)。userData.base は飾りの絵を撮る時に隠す目じるし
  const group = (parent) => { const g = new THREE.Group(); g.userData.base = true; parent.add(g); return g; };
  const bowlU = group(under), bowlA = group(above);
  const uScale = { value: new THREE.Vector2(1, 1) }, uGlaze = { value: 0 };

  // ---- 鉢の内側: 白磁に藍の染付 ----
  const porcelain = /* glsl */`
    uniform float uGlaze; uniform vec2 uScale;
    vec3 sometsuke(vec2 q){                       // 底と内側の絵付け(q は中心からの位置)
      float r = length(q), an = atan(q.y, q.x);
      vec3 c = vec3(0.52,0.60,0.68) * (0.93 + 0.12*fbm(q*1.3));
      vec3 ai = mix(vec3(0.020,0.065,0.230), vec3(0.72,0.47,0.09), uGlaze);       // 大鉢は瑠璃に金
      c = mix(c, vec3(0.022,0.075,0.220)*(0.85 + 0.35*fbm(q*2.4)), uGlaze);
      float aa = fwidth(r)*1.2;
      float ring = max(1.0-smoothstep(0.035,0.035+aa, abs(r-2.72)), 1.0-smoothstep(0.018,0.018+aa, abs(r-2.55)));
      vec2 g = vec2(an*9.0/6.2831*2.0, (r - 1.9)/0.30);
      float row = floor(g.y); g.x += mod(row,2.0)*0.5;
      vec2 f = vec2((fract(g.x)-0.5)*1.4, fract(g.y));
      float wave = 0.0;
      if(r > 1.6 && r < 2.45){ float d = length(f*vec2(1.0,0.9)); wave = (1.0-smoothstep(0.07,0.16, abs(fract(d*3.2)-0.5)))*step(d,0.82); }
      float flower = 1.0 - smoothstep(-aa, aa, r - 0.55*(0.72 + 0.28*abs(cos(an*3.0))));
      float eye = 1.0 - smoothstep(0.14, 0.14+aa, r);
      float k = max(max(ring*0.85, wave*0.50), flower*0.45*(0.6+0.8*fbm(q*4.0)));
      return mix(mix(c, ai, clamp(k,0.0,1.0)), mix(vec3(0.60,0.66,0.72), vec3(0.10,0.24,0.42), uGlaze), eye);
    }`;
  const floorFrag = /* glsl */`${porcelain}
    uniform vec4 uShade[6];
    void main(){
      vec2 p = vW.xz / uScale;
      vec3 c = sometsuke(p);
      float r = length(p)/${FLOOR_R.toFixed(2)};
      c *= 0.34 + 0.46*(1.0 - smoothstep(0.15, 1.05, length(p - vec2(-0.9,-0.9))/4.2));
      c *= 1.0 - 0.40*smoothstep(0.55, 1.0, r);
      for(int i=0;i<6;i++){ vec4 s = uShade[i]; if(s.z > 0.0) c *= 1.0 - s.w*(1.0 - smoothstep(0.5, 1.2, length(vW.xz - s.xy)/s.z)); }
      c += vec3(0.25,0.34,0.55)*causAt(p, 0, 3.0)*0.22*(1.0 - 0.5*r);
      gl_FragColor = vec4(c, 0.0);
    }`;
  const shadeU = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) };
  mesh(new THREE.CircleGeometry(FLOOR_R + 0.02, 72).rotateX(-Math.PI / 2), mat(floorFrag, { uShade: shadeU, uScale, uGlaze }), bowlU, 1).position.y = FLOOR_Y;

  // 内壁: 底の丸みから口へ。水の上下で分けて描く
  const prof = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(FLOOR_R + (HACHI.r + 0.03 - FLOOR_R) * Math.sin(t * Math.PI / 2), FLOOR_Y + (0.34 - FLOOR_Y) * (1 - Math.cos(t * Math.PI / 2)) )); }
  const wallGeo = () => new THREE.LatheGeometry(prof, 72);
  const wallFrag = /* glsl */`
    uniform float uClip, uGlaze;
    void main(){
      if(uClip > 0.5 && vW.y > 0.001) discard;
      if(uClip < -0.5 && vW.y < -0.001) discard;
      float an = atan(vW.z, vW.x);
      float d = clamp(vW.y/${FLOOR_Y.toFixed(1)}, 0.0, 1.0);
      vec3 c = mix(vec3(0.50,0.58,0.67), vec3(0.030,0.090,0.260), uGlaze) * (0.93 + 0.12*fbm(vec2(an*5.0, vW.y*2.0)));
      float band = 1.0-smoothstep(0.05,0.08, abs(vW.y + 0.42 + 0.13*sin(an*14.0)));
      band = max(band, 1.0-smoothstep(0.02,0.04, abs(vW.y + 0.12)));
      c = mix(c, mix(vec3(0.020,0.065,0.230), vec3(0.72,0.47,0.09), uGlaze), band*0.75);
      float lit = 0.5 + 0.5*dot(normalize(vec2(cos(an), sin(an))), vec2(0.6,0.8));     // 月は左奥から
      c *= (0.28 + 0.55*lit) * (1.0 - 0.40*d);
      c += vec3(0.25,0.34,0.55)*causAt(vec2(an*2.6, vW.y*1.5), 0, 3.0)*0.14;
      gl_FragColor = vec4(c, uClip > 0.5 ? 0.0 : 1.0);
    }`;
  mesh(wallGeo(), mat(wallFrag, { uClip: { value: 1 }, uGlaze }, { side: THREE.DoubleSide }), bowlU);
  mesh(wallGeo(), mat(wallFrag, { uClip: { value: -1 }, uGlaze }, { side: THREE.DoubleSide }), bowlA, -9);

  // 口のふち: 厚い丸い縁(白磁に藍の帯)
  const lip = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI - i / 16 * Math.PI * 1.45; lip.push(new THREE.Vector2(HACHI.r + 0.26 + 0.27 * Math.cos(a), 0.22 + 0.22 * Math.sin(a))); }
  mesh(new THREE.LatheGeometry(lip, 96), mat(/* glsl */`
    uniform float uGlaze; uniform vec2 uScale;
    void main(){
      vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
      vec3 V = normalize(cameraPosition - vW), L = normalize(vec3(-0.5,0.8,-0.45));
      float r = length(vW.xz/uScale), an = atan(vW.z, vW.x);
      vec3 c = mix(vec3(0.50,0.57,0.68), vec3(0.028,0.080,0.240), uGlaze) * (0.92 + 0.14*fbm(vW.xz*2.5));
      float band = 1.0-smoothstep(0.075,0.095, abs(r - ${(HACHI.r + 0.26).toFixed(2)}));
      float dots = step(0.55, sin(an*46.0)) * (1.0-smoothstep(0.02,0.035, abs(r - ${(HACHI.r + 0.45).toFixed(2)})));
      c = mix(c, mix(vec3(0.018,0.055,0.215), vec3(0.80,0.52,0.10), uGlaze)*(0.7+0.8*fbm(vW.xz*5.0)), max(band, dots));
      c *= 0.22 + 0.80*max(dot(N,L),0.0);
      c += vec3(0.75,0.85,1.0)*pow(max(dot(N,normalize(V+L)),0.0), 60.0)*0.85;
      c += vec3(0.10,0.18,0.40)*pow(1.0-abs(dot(N,V)), 3.0);
      gl_FragColor = vec4(c, 1.0);
    }`, { uGlaze, uScale }, { side: THREE.DoubleSide }), bowlA, -8);
  // ---- 大鉢の飾り金具: 金の丸い引き手と、朱の房、ふちの金の鋲 ----
  const fine = group(above);
  fine.userData.rare = 'oobachi';       // rare: そのすみかを持つ人にだけ、夜の前に組む(stage の温め)
  {
    const gold = mat(/* glsl */`
      void main(){
        vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vW), L = normalize(vec3(-0.5,0.8,-0.45));
        vec3 c = vec3(0.52,0.30,0.035)*(0.25 + 0.95*max(dot(N,L),0.0))*(0.85 + 0.3*vnoise(vW.xz*26.0));
        c += vec3(1.0,0.85,0.45)*pow(max(dot(N,normalize(V+L)),0.0), 34.0)*0.9 + vec3(0.10,0.05,0.0);
        gl_FragColor = vec4(c, 1.0);
      }`);
    const red = mat(/* glsl */`
      void main(){ vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
        vec3 c = vec3(0.45,0.014,0.006)*(0.4 + 0.8*max(dot(N, normalize(vec3(-0.5,0.8,-0.45))),0.0))*(0.75 + 0.5*vnoise(vW.xz*40.0));
        gl_FragColor = vec4(c, 1.0); }`);
    const [rx, rz] = SUMIKA_SHAPES.oobachi.pond, sx = rx / 3.75, sz = rz / 3.75;
    const put = (geo, m, x, y, z, order = -7) => { const e = mesh(geo, m, fine, order); e.position.set(x, y, z); return e; };
    for (const s of [-1, 1]) {
      const z = s * (rz + 0.62 * sz);
      put(new THREE.SphereGeometry(0.30, 20, 14), gold, 0, 0.24, z - s * 0.06).scale.set(1.25, 0.6, 0.9);      // 獅子の座
      for (const t of [-1, 1]) put(new THREE.SphereGeometry(0.10, 10, 8), gold, t * 0.25, 0.3, z - s * 0.2);
      put(new THREE.TorusGeometry(0.34, 0.075, 12, 36).rotateX(-Math.PI / 2), gold, 0, 0.28, z + s * 0.26);
      for (const t of [-1, 1]) {
        put(new THREE.SphereGeometry(0.11, 10, 8), gold, t * 0.34, 0.25, z + s * 0.34);
        const tassel = put(new THREE.ConeGeometry(0.17, 0.62, 12).rotateX(Math.PI / 2 * (s > 0 ? -1 : 1)), red, t * 0.46, 0.18, z + s * 0.66);
        tassel.rotation.y = s * t * 0.28;
      }
    }
    for (let i = 0; i < 28; i++) {                                           // ふちの金の鋲
      const a = (i + 0.5) / 28 * Math.PI * 2;
      put(new THREE.SphereGeometry(0.062, 10, 8), gold, Math.cos(a) * (HACHI.r + 0.27) * sx, 0.45, Math.sin(a) * (HACHI.r + 0.27) * sz);
    }
  }
  const pond = createPond({ mat, mesh, keep, group, under, above, base, shared });

  // ---- 飾り ----
  const lit = (hex, { gloss = 0.3, power = 30, glow = 0, rough = 0.25, alpha = 0.85 } = {}) => mat(/* glsl */`
    uniform vec3 uC; uniform float uG, uP, uE, uR, uA;
    void main(){
      vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
      vec3 V = normalize(cameraPosition - vW), L = normalize(vec3(-0.5,0.8,-0.45));
      float d = dot(N,L)*0.5+0.5;
      vec3 c = uC*(1.0 - uR + 2.0*uR*fbm(vW.xz*4.0 + vW.y*3.0))*(0.12 + 0.95*d*d);
      c += vec3(0.80,0.90,1.0)*pow(max(dot(N,normalize(V+L)),0.0), uP)*uG;
      c += vec3(0.08,0.16,0.38)*pow(1.0-abs(dot(N,V)), 3.0);
      c += uC*uE;
      if(vW.y < 0.0) c = mix(c, vec3(0.010,0.070,0.120), clamp(-vW.y*0.16, 0.0, 0.4));
      gl_FragColor = vec4(c, uA);
    }`, { uC: { value: col(hex) }, uG: { value: gloss }, uP: { value: power }, uE: { value: glow }, uR: { value: rough }, uA: { value: alpha } }, { side: THREE.DoubleSide });

  const items = {};
  const item = (id) => { const u = new THREE.Group(), a = new THREE.Group(); u.visible = a.visible = false; under.add(u); above.add(a); u.userData.rare = a.userData.rare = id; return (items[id] = { under: u, above: a, shade: null }); };
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // 水草: 揺れる細い葉の株
  {
    const it = item('mizukusa');
    const m = keep(new THREE.ShaderMaterial({
      uniforms: { ...base }, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime; attribute float aH; varying float vH; varying vec3 vW;
        void main(){ vec4 w = modelMatrix*vec4(position,1.0); vH = aH;
          float s = aH*aH; w.x += sin(uTime*1.1 + w.z*1.7 + position.y*2.0)*0.20*s; w.z += cos(uTime*0.9 + w.x*1.3)*0.12*s;
          vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying float vH; varying vec3 vW; void main(){
        vec3 c = mix(vec3(0.004,0.050,0.014), vec3(0.075,0.330,0.050), vH) * (0.8 + 0.3*sin(vW.x*9.0 + vW.z*7.0));
        gl_FragColor = vec4(c, 0.8); }`,
    }));
    for (const [cx, cz, n] of [[-2.25, -0.9, 16], [2.05, 1.55, 14], [1.6, -2.25, 9]]) {
      const pos = [], h = [], idx = [];
      for (let b = 0; b < n; b++) {
        const a = rnd() * 6.283, len = 0.6 + rnd() * 0.85, lean = 0.25 + rnd() * 0.65, w = 0.055 + rnd() * 0.05, start = pos.length / 3;
        const ox = cx + (rnd() - 0.5) * 0.55, oz = cz + (rnd() - 0.5) * 0.55, dx = Math.sin(a), dz = Math.cos(a);
        for (let s = 0; s <= 6; s++) {
          const t = s / 6, wd = w * Math.sin(Math.PI * (0.12 + 0.88 * t * 0.96)), out = len * lean * t * t;
          const y = FLOOR_Y + len * t * (1.25 - 0.35 * t * lean);
          for (const e of [-1, 1]) { pos.push(ox + dx * out + dz * wd * e, Math.min(y, -0.12), oz + dz * out - dx * wd * e); h.push(t); }
          if (s < 6) { const k = start + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1));
      g.setIndex(idx);
      mesh(g, m, it.under);
    }
    it.shade = [-2.1, -0.7, 0.7, 0.35];
  }

  // ビー玉: 底にころがる色ガラス
  {
    const it = item('biidama');
    const ball = keep(new THREE.SphereGeometry(1, 20, 14));
    const glass = [0x1a8ad8, 0xe03a2a, 0x20b060, 0xf0b020, 0xb050d0, 0xd8f0ff].map((c) => lit(c, { gloss: 1.6, power: 140, glow: 0.22, rough: 0.05 }));
    for (let i = 0; i < 15; i++) {
      const a = 0.35 + rnd() * 1.5, rr = 1.2 + rnd() * 1.45, r = 0.11 + rnd() * 0.07;
      const e = new THREE.Mesh(ball, glass[i % 6]);
      e.position.set(-Math.sin(a) * rr, FLOOR_Y + r, Math.cos(a) * rr); e.scale.setScalar(r);
      it.under.add(e);
    }
  }

  // 赤い太鼓橋: 反りが見えるように、橋ごと向こうへ倒して手前の面を見せる
  {
    const it = item('hashi');
    const red = lit(0xc8240e, { gloss: 0.45, power: 40, rough: 0.12, alpha: 1 });
    const deep = lit(0x6a0e06, { gloss: 0.15, rough: 0.12, alpha: 1 });
    const gold = lit(0xd8a030, { gloss: 1.2, power: 50, glow: 0.1, alpha: 1 });
    const W = 1.15, H = 0.78;
    const g = new THREE.Group(); g.position.set(0.55, 0.22, -1.75); g.rotation.x = -0.85; it.above.add(g);
    const yAt = (x) => H * (1 - (x / W) ** 2);
    const box = keep(new THREE.BoxGeometry(1, 1, 1));
    const add = (m, x, y, z, sx, sy, sz, rz = 0) => { const e = new THREE.Mesh(box, m); e.position.set(x, y, z); e.scale.set(sx, sy, sz); e.rotation.z = rz; g.add(e); };
    const N = 11, step = W * 2 / N;
    for (let i = 0; i < N; i++) {
      const x = -W + step * (i + 0.5), slope = Math.atan(-2 * H * x / (W * W)), len = step / Math.cos(slope);
      add(red, x, yAt(x), 0, len * 0.88, 0.06, 0.46, slope);                     // 橋板
      for (const s of [-0.26, 0.26]) {
        add(deep, x, yAt(x) - 0.12, s * 0.9, len * 1.08, 0.13, 0.07, slope);     // 反った桁
        add(red, x, yAt(x) + 0.28, s, len * 1.08, 0.055, 0.055, slope);          // 欄干
      }
    }
    for (let i = 0; i <= 4; i++) {
      const x = -W + i * W / 2;
      for (const s of [-0.26, 0.26]) { add(red, x, yAt(x) + 0.14, s, 0.065, 0.34, 0.065); add(gold, x, yAt(x) + 0.34, s, 0.095, 0.075, 0.095); }
    }
    for (const x of [-W, W]) add(deep, x, -0.22, 0.22, 0.10, 0.40, 0.10);        // 橋脚
    it.shade = [0.75, -1.5, 0.75, 0.38];
  }

  // 石灯籠: 小さな岩の上に。窓に火
  {
    const it = item('tourou');
    const stone = lit(0x87909a, { gloss: 0.08, rough: 0.4, alpha: 1 });
    const fire = keep(new THREE.MeshBasicMaterial({ color: 0xffc060 }));
    const g = new THREE.Group(); g.position.set(-2.25, 0.05, 1.2); g.scale.setScalar(1.05); g.rotation.set(-0.75, 0.25, 0); it.above.add(g);   // 見下ろしても灯籠と分かるように傾ける
    const cyl = (rt, rb, h, seg, m, y, ry = 0) => { const e = mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, g); e.position.y = y; e.rotation.y = ry; return e; };
    const rock = mesh(new THREE.IcosahedronGeometry(0.55, 1), stone, g); rock.position.y = 0.02; rock.scale.set(1.15, 0.45, 1.0); rock.rotation.y = 0.6;
    cyl(0.20, 0.28, 0.14, 6, stone, 0.27);
    cyl(0.11, 0.13, 0.36, 10, stone, 0.50);
    cyl(0.27, 0.18, 0.10, 6, stone, 0.72);
    cyl(0.19, 0.19, 0.26, 6, fire, 0.90);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; const e = mesh(new THREE.BoxGeometry(0.045, 0.27, 0.045), stone, g); e.position.set(Math.sin(a) * 0.195, 0.90, Math.cos(a) * 0.195); }
    cyl(0.07, 0.38, 0.17, 6, stone, 1.12, 0.3);
    mesh(new THREE.SphereGeometry(0.09, 10, 8), stone, g).position.y = 1.28;
    const glow = mesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2), keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float a = max(1.0 - length(vUv-0.5)*2.0, 0.0); gl_FragColor = vec4(vec3(1.0,0.55,0.18)*a*a*0.42, 0.0); }`,
    })), g, 3);
    glow.position.y = 0.95;
  }

  // 沈んだ鈴
  {
    const it = item('suzu');
    const gold = lit(0xd89a20, { gloss: 1.5, power: 60, glow: 0.18, rough: 0.12 });
    const dark = lit(0x241004, { gloss: 0.1, alpha: 0.9 });
    const cord = lit(0xc01810, { gloss: 0.2 });
    const g = new THREE.Group(); g.position.set(1.75, FLOOR_Y + 0.34, 0.15); g.rotation.set(0.15, -0.5, 0.25); g.scale.setScalar(1.1); it.under.add(g);
    mesh(new THREE.SphereGeometry(0.34, 24, 18), gold, g);
    mesh(new THREE.TorusGeometry(0.343, 0.028, 8, 40), gold, g).rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.42, 0.06, 0.09), dark, g).position.set(0, 0.29, 0.16);
    mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 20), gold, g).position.set(0, 0.40, 0);
    const c1 = mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 30, 3.8), cord, g); c1.position.set(0.28, 0.30, -0.22); c1.rotation.x = Math.PI / 2;
    it.shade = [1.95, 0.0, 0.55, 0.45];
  }

  // 月の石: ほのかに光る
  {
    const it = item('tsukiishi');
    const stone = lit(0xbfd8e8, { gloss: 0.6, power: 20, glow: 0.45, rough: 0.35 });
    const e = mesh(new THREE.IcosahedronGeometry(0.46, 2), stone, it.under); e.position.set(-0.85, FLOOR_Y + 0.28, 2.05); e.scale.set(1.15, 0.7, 0.95); e.rotation.y = 0.8;
    const halo = mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float a = max(1.0 - length(vUv-0.5)*2.0, 0.0); gl_FragColor = vec4(vec3(0.30,0.62,0.95)*a*a*0.55, 0.0); }`,
    })), it.under, 2);
    halo.position.set(-0.85, FLOOR_Y + 0.05, 2.05);
  }

  let list = [];
  function setKazari(ids = []) {
    list = [...new Set(ids.map((i) => ALIAS[i] ?? i))].filter((i) => KAZARI_IDS.includes(i));
    let n = 0;
    shadeU.value.forEach((v) => v.set(0, 0, 0, 0));
    for (const id of KAZARI_IDS) {
      const it = items[id], on = list.includes(id);
      it.under.visible = it.above.visible = on;
      if (on && it.shade && n < 6) shadeU.value[n++].set(...it.shade);
    }
  }
  under.visible = above.visible = false;
  let sumika = 'hachi';
  function setSumika(id) {
    sumika = Object.hasOwn(SUMIKA_SHAPES, id) ? id : 'hachi';
    const s = SUMIKA_SHAPES[sumika];
    uGlaze.value = sumika === 'oobachi' ? 1 : 0;
    uScale.value.set(s.pond[0] / 3.75, s.pond[1] / 3.75);
    for (const g of [bowlU, bowlA]) { g.visible = sumika !== 'ike'; g.scale.set(uScale.value.x, 1, uScale.value.y); }
    pond.show(sumika === 'ike');
    fine.visible = sumika === 'oobachi';
  }
  setSumika('hachi');

  return {
    under, above, setKazari, setSumika,
    get sumika() { return sumika; },
    get shape() { return SUMIKA_SHAPES[sumika]; },
    get kazari() { return [...list]; },
    show(on) { under.visible = above.visible = on; },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}

// ---- 庭の池: 石組みと苔、奥の小さな滝、飛び石、睡蓮 ----
function createPond({ mat, mesh, keep, group, under, above, base }) {
  const U = group(under), A = group(above);
  U.userData.rare = A.userData.rare = 'ike';
  const [rx, rz, wob] = SUMIKA_SHAPES.ike.pond;
  const edge = (a) => 1 / (Math.hypot(Math.cos(a) / rx, Math.sin(a) / rz) * (1 + wob * (0.6 * Math.sin(3 * a + 1.2) + 0.4 * Math.sin(5 * a + 0.3))));
  let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // 底: 澄んだ水の下の玉石。大小を重ね、所どころ砂地
  mesh(new THREE.PlaneGeometry(rx * 2.6, rz * 2.6).rotateX(-Math.PI / 2), mat(/* glsl */`
    vec3 pebbles(vec2 p, float k, vec3 under){
      vec4 cb = texture2D(uNCob, p*k/16.0);
      vec2 off = cb.rg*2.0 - 1.0;
      float inside = smoothstep(0.05, 0.16, cb.b), dome = smoothstep(0.05, 0.55, cb.b);
      vec3 N = normalize(vec3(off.x*(1.0-dome)*1.1, 0.75, off.y*(1.0-dome)*1.1));
      vec3 hue = cb.a < 0.33 ? vec3(0.20,0.19,0.17) : cb.a < 0.62 ? vec3(0.115,0.135,0.145) : cb.a < 0.84 ? vec3(0.235,0.165,0.100) : vec3(0.34,0.34,0.31);
      vec3 c = hue * (0.35 + 0.85*max(dot(N, normalize(vec3(-0.5,0.75,-0.45))), 0.0)) * (0.85 + 0.3*vnoise(p*19.0));
      return mix(under, c, inside);
    }
    void main(){
      vec2 p = vW.xz;
      vec3 sand = vec3(0.105,0.095,0.070)*(0.75 + 0.5*fbm(p*2.6)) * (0.92 + 0.16*vnoise(p*31.0));
      vec3 c = pebbles(p + 3.7, 4.2, sand);
      c = mix(c, pebbles(p, 2.3, c*0.55), smoothstep(0.42, 0.56, fbm(p*0.8 + 2.0)));
      c = mix(c, sand, smoothstep(0.55, 0.70, fbm(p*0.55 + 9.0))*0.85);
      float deep = 1.0 - smoothstep(0.0, 3.4, length((p - vec2(0.2, 0.3))*vec2(1.0, 0.72)));
      c = mix(c, c*vec3(0.42,0.62,0.72), deep*0.65);
      c *= 0.56 + 0.40*(1.0 - smoothstep(0.1, 1.2, length(p - vec2(-1.2,-1.8))/5.0));
      c += vec3(0.35,0.55,0.60)*causAt(p, 0, 3.0)*0.20;
      gl_FragColor = vec4(c, 0.0);
    }`), U, 1).position.y = FLOOR_Y;

  // 庭石: 丸みのある大きな塊。上の面に苔のまだら
  const rockFrag = /* glsl */`
    uniform float uClip; uniform vec3 uC;
    void main(){
      if(uClip > 0.5 && vW.y > 0.001) discard;
      if(uClip < -0.5 && vW.y < -0.001) discard;
      vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
      vec2 q = vW.xz + vW.y*0.6;
      float h0 = fbm(q*2.3);
      N = normalize(N + vec3(fbm(q*2.3 + vec2(0.18,0.0)) - h0, 0.0, fbm(q*2.3 + vec2(0.0,0.18)) - h0)*1.3);
      vec3 L = normalize(vec3(-0.55,0.70,-0.45));
      float d = max(dot(N,L), 0.0);
      vec3 c = uC*(0.72 + 0.56*fbm(q*1.2 + 4.0));
      c *= 0.92 + 0.16*vnoise(q*26.0);
      c = mix(c, c*1.45, smoothstep(0.62, 0.72, vnoise(q*9.0))*0.5);       // 白い斑
      float moss = smoothstep(0.52, 0.60, fbm(vW.xz*1.7 + 7.0) + (vnoise(vW.xz*13.0) - 0.5)*0.16) * smoothstep(0.55, 0.9, N.y) * step(0.02, vW.y);
      c = mix(c, vec3(0.040,0.150,0.022)*(0.65 + 0.9*vnoise(vW.xz*24.0)), moss);
      c *= 0.20 + 0.34*max(N.y, 0.0) + 0.85*d;
      c *= 0.55 + 0.45*smoothstep(-0.02, 0.22, vW.y);                     // 水ぎわは濡れて暗い
      c += vec3(0.12,0.22,0.44)*pow(max(dot(N, normalize(vec3(0.5,0.45,0.75))),0.0), 6.0)*0.20*(1.0 - moss);
      if(vW.y < 0.0) c = mix(c, vec3(0.010,0.060,0.075), clamp(-vW.y*0.6, 0.0, 0.7));
      gl_FragColor = vec4(c, uClip > 0.5 ? 0.0 : 1.0);
    }`;
  const TONES = [0x6a6e70, 0x7a6e60, 0x4c545c, 0x8c8880];
  const rockMats = TONES.map((h) => [mat(rockFrag, { uClip: { value: 1 }, uC: { value: col(h) } }), mat(rockFrag, { uClip: { value: -1 }, uC: { value: col(h) } })]);
  const shapes = [0, 1, 2, 3, 4].map((k) => {
    const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position, v = new THREE.Vector3();
    const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const f = 1 + 0.17 * Math.sin(2.1 * v.x + 1.7 * v.z + ph[0]) + 0.12 * Math.sin(2.9 * v.y - 2.3 * v.x + ph[1]) + 0.09 * Math.sin(3.8 * v.z + 2.6 * v.y + ph[2]) + 0.035 * Math.sin(8.0 * v.x + 7.0 * v.z + ph[3]);
      v.multiplyScalar(f);
      if (v.y > 0.55) v.y = 0.55 + (v.y - 0.55) * 0.45;           // 天は少し平ら
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return keep(g);
  });
  const rock = (x, y, z, sx, sy, sz, ry = rnd() * 6.28, tone = (rnd() * 4) | 0) => {
    const g = shapes[(rnd() * 5) | 0];
    for (const [m, parent, order] of [[rockMats[tone][0], U, 0], [rockMats[tone][1], A, -7]]) { const e = new THREE.Mesh(g, m); e.position.set(x, y, z); e.scale.set(sx, sy, sz); e.rotation.y = ry; e.renderOrder = order; parent.add(e); }
  };
  const onEdge = (deg, out) => { const a = deg * Math.PI / 180, r = edge(a) + out; return [Math.cos(a) * r, Math.sin(a) * r, a]; };
  // 岸: 苔むした土の帯(石の間はこれが見える)
  {
    const pos = [], uv = [], idx = [], N = 120;
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, r = edge(a);
      for (const [d, t] of [[-0.03, 0], [0.62, 1]]) { pos.push(Math.cos(a) * (r + d), 0.015, Math.sin(a) * (r + d)); uv.push(i / N, t); }
      if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const bank = mat(/* glsl */`
      varying vec2 vUv;
      void main(){
        float t = vUv.y + (vnoise(vW.xz*6.0) - 0.5)*0.35;
        vec3 soil = vec3(0.040,0.032,0.022)*(0.6 + 0.9*vnoise(vW.xz*14.0));
        vec3 moss = vec3(0.020,0.085,0.018)*(0.55 + 1.3*fbm(vW.xz*5.0) + 0.7*vnoise(vW.xz*27.0));
        vec3 c = mix(soil, moss, smoothstep(0.12, 0.32, t));
        gl_FragColor = vec4(c, 1.0 - smoothstep(0.72, 1.0, t));
      }`, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    bank.vertexShader = `varying vec2 vUv; varying vec3 vW; varying vec3 vN; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = vec3(0.0,1.0,0.0); gl_Position = projectionMatrix*viewMatrix*w; }`;
    mesh(g, bank, A, -9);
  }
  // 大きな石 5 つ(向きと形を変える)
  rock(...onEdge(205, 0.36).slice(0, 1), 0.0, onEdge(205, 0.36)[1], 0.92, 0.62, 0.70, 0.5, 0);
  { const big = (deg, out, sx, sy, sz, ry, tone, y = 0) => { const [x, z] = onEdge(deg, out); rock(x, y, z, sx, sy, sz, ry, tone); };
    big(338, 0.42, 0.78, 0.66, 1.02, -0.3, 1);
    big(38, 0.40, 1.05, 0.55, 0.72, 0.9, 2);
    big(128, 0.34, 0.70, 0.52, 0.92, -0.8, 3);
    // 中くらい
    for (const [deg, s, tone] of [[180, 0.46, 3], [232, 0.40, 1], [8, 0.44, 0], [68, 0.38, 3], [98, 0.46, 0], [154, 0.36, 2], [312, 0.42, 3]]) big(deg, s * 0.62, s, s * 0.66, s * 0.82, rnd() * 6.28, tone);
    // 小石: 石の足もとに 2〜3 個ずつ
    for (const deg of [192, 218, 246, 325, 352, 22, 55, 84, 112, 142, 168, 298]) for (let i = 0; i < 3; i++) {
      const s = 0.085 + rnd() * 0.10; big(deg + (rnd() - 0.5) * 16, 0.02 + rnd() * 0.34, s * (1 + rnd() * 0.4), s * 0.6, s, rnd() * 6.28, (rnd() * 4) | 0, 0.03);
    }
  }
  // 下草: 細い葉の株
  {
    const pos = [], h = [], idx = [];
    for (const [deg, out, len] of [[196, 0.75, 0.62], [222, 0.30, 0.46], [350, 0.85, 0.66], [20, 0.35, 0.50], [52, 0.80, 0.55], [115, 0.55, 0.60], [146, 0.66, 0.45], [316, 0.30, 0.42], [262, 0.75, 0.5], [285, 0.55, 0.42], [76, 0.45, 0.44]]) {
      const [cx, cz] = onEdge(deg, out);
      for (let k = 0; k < 17; k++) {
        const a = rnd() * 6.283, l = len * (0.55 + rnd() * 0.6), w = 0.028 + rnd() * 0.022, start = pos.length / 3, dx = Math.sin(a), dz = Math.cos(a);
        for (let t = 0; t <= 5; t++) {
          const u = t / 5, wd = w * Math.sin(Math.PI * (0.15 + 0.83 * u)), o = l * u;
          for (const e of [-1, 1]) { pos.push(cx + dx * o + dz * wd * e, 0.08 + 0.42 * Math.sin(u * 2.4) * l, cz + dz * o - dx * wd * e); h.push(u); }
          if (t < 5) { const n = start + t * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
        }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); g.setIndex(idx); g.computeVertexNormals();
    const grass = mat(/* glsl */`
      varying float vH;
      void main(){ gl_FragColor = vec4(mix(vec3(0.010,0.060,0.012), vec3(0.150,0.400,0.055), vH*vH) * (0.75 + 0.5*vnoise(vW.xz*9.0)), 1.0); }`, {}, { side: THREE.DoubleSide });
    grass.vertexShader = `uniform float uTime; attribute float aH; varying float vH; varying vec3 vW; varying vec3 vN; void main(){ vH = aH; vec4 w = modelMatrix*vec4(position,1.0); w.x += sin(uTime*1.2 + w.z*2.0)*0.035*aH*aH; vW = w.xyz; vN = vec3(0.0,1.0,0.0); gl_Position = projectionMatrix*viewMatrix*w; }`;
    mesh(g, grass, A, -6);
  }
  // 雪見の石灯籠(右の奥の岸)と、足もとの明かり
  {
    const stone = mat(/* glsl */`
      void main(){
        vec3 N = normalize(vN);
        vec3 c = vec3(0.180,0.185,0.180)*(0.55 + 0.9*fbm(vW.xz*6.0 + vW.y*4.0));
        c *= 0.35 + 0.80*max(dot(N, normalize(vec3(-0.55,0.70,-0.45))), 0.0);
        gl_FragColor = vec4(c, 1.0);
      }`);
    const fire = keep(new THREE.MeshBasicMaterial({ color: 0xffc060 }));
    const g = new THREE.Group(); g.position.set(3.3, 0.25, -5.0); g.rotation.set(-1.08, 0, 0.06); A.add(g);
    const cyl = (rt, rb, hh, seg, m, y) => { const e = mesh(new THREE.CylinderGeometry(rt, rb, hh, seg), m, g); e.position.y = y; return e; };
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.5; const leg = cyl(0.09, 0.13, 0.42, 7, stone, 0.2); leg.position.set(Math.sin(a) * 0.28, 0.2, Math.cos(a) * 0.28); }
    cyl(0.40, 0.34, 0.14, 6, stone, 0.48); cyl(0.25, 0.25, 0.36, 6, fire, 0.70);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 6.283; const e = mesh(new THREE.BoxGeometry(0.06, 0.35, 0.06), stone, g); e.position.set(Math.sin(a) * 0.265, 0.70, Math.cos(a) * 0.265); }
    cyl(0.14, 0.56, 0.24, 6, stone, 0.99);
    mesh(new THREE.SphereGeometry(0.13, 12, 10), stone, g).position.y = 1.18;
    const glow = mesh(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float a = max(1.0 - length(vUv-0.5)*2.0, 0.0); gl_FragColor = vec4(vec3(1.0,0.55,0.18)*a*a*0.34, 0.0); }`,
    })), A, 3);
    glow.position.set(3.2, 0.1, -5.1);
  }
  // 奥の滝: 石を積んで、水を落とす
  const fz = -rz + 0.35;
  rock(-0.82, 0.12, fz - 0.42, 0.55, 0.62, 0.52, 0.4, 2); rock(0.02, 0.22, fz - 0.78, 0.82, 0.72, 0.55, 1.9, 0); rock(0.82, 0.05, fz - 0.34, 0.46, 0.45, 0.50, 3.1, 1);
  const fall = mesh(new THREE.PlaneGeometry(0.62, 1.15, 6, 12).rotateX(-1.12), mat(/* glsl */`
    varying vec2 vUv;
    void main(){
      float y = 1.0 - vUv.y, x = (vUv.x - 0.5)*2.0;
      float s = vnoise(vec2(vUv.x*16.0, y*5.0 - uTime*3.6))*0.6 + vnoise(vec2(vUv.x*37.0, y*11.0 - uTime*6.0))*0.4;
      float body = 1.0 - smoothstep(0.55, 1.0, abs(x) + 0.12*sin(y*9.0 - uTime*4.0));
      float foam = smoothstep(0.70, 1.0, y);
      float a = body*(0.30 + 0.60*smoothstep(0.42, 0.75, s) + 0.5*foam*s) * smoothstep(0.0, 0.10, y);
      vec3 c = mix(vec3(0.16,0.34,0.52), vec3(0.85,0.95,1.05), smoothstep(0.45, 0.85, s) + foam*0.6);
      gl_FragColor = vec4(c, clamp(a, 0.0, 0.95));
    }`, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), A, 4);
  // vUv が要るので頂点は自分で
  fall.material.vertexShader = `varying vec2 vUv; varying vec3 vW; varying vec3 vN; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix*viewMatrix*w; }`;
  fall.position.set(0.0, 0.26, fz - 0.02);
  const foam = mesh(new THREE.PlaneGeometry(2.0, 1.3).rotateX(-Math.PI / 2), mat(/* glsl */`
    void main(){
      vec2 q = (vW.xz - vec2(0.0, ${(fz + 0.54).toFixed(2)}))/vec2(0.68, 0.46);
      float d = length(q), ring = 0.5 + 0.5*sin(d*24.0 - uTime*6.0);
      float a = (1.0 - smoothstep(0.1, 0.95, d)) * (0.20 + 0.60*smoothstep(0.55, 0.9, vnoise(vW.xz*11.0 + vec2(0.0, -uTime*2.0))) + 0.18*ring);
      gl_FragColor = vec4(vec3(0.62,0.80,0.95)*a, a*0.7);
    }`, {}, { transparent: true, depthWrite: false }), A, 3);
  foam.position.set(0.0, 0.03, fz + 0.54);
  // 飛び石(水の上の平たい石)と、岸の外の石
  const stone = mat(/* glsl */`
    void main(){
      vec3 N = normalize(vN);
      vec3 c = vec3(0.165,0.170,0.178)*(0.60 + 0.8*fbm(vW.xz*4.0))*(0.85 + 0.3*vnoise(vW.xz*23.0));
      c *= 0.55 + 0.60*max(dot(N, normalize(vec3(-0.5,0.75,-0.45))), 0.0);
      gl_FragColor = vec4(c, 1.0);
    }`);
  for (const [x, z, r] of [[2.35, 1.9, 0.46], [1.75, 2.95, 0.50], [0.75, 3.75, 0.47], [-0.45, 4.25, 0.44]]) {
    const m = mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.14, 11), stone, A, -7); m.position.set(x, 0.07, z); m.rotation.y = x * 3;
  }
  for (const [x, z, s] of [[-3.3, 6.75, 0.55], [-2.55, 7.15, 0.24], [-3.5, -6.3, 0.62]]) rock(x, 0.05, z, s, s * 0.6, s * 0.85);
  // 睡蓮の葉と花
  const leaf = mat(/* glsl */`
    varying vec2 vUv;
    void main(){
      vec2 q = vUv*2.0 - 1.0; float d = length(q), an = atan(q.y, q.x);
      vec3 c = vec3(0.020,0.120,0.040)*(0.7 + 0.6*d + 0.5*pow(abs(cos(an*6.0)), 10.0)) + vec3(0.02,0.05,0.08)*smoothstep(0.8, 1.0, d);
      gl_FragColor = vec4(c, 1.0);
    }`);
  leaf.vertexShader = `varying vec2 vUv; varying vec3 vW; varying vec3 vN; uniform float uTime; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); w.y += sin(uTime*0.9 + w.x*2.0 + w.z)*0.008; vW = w.xyz; vN = vec3(0.0,1.0,0.0); gl_Position = projectionMatrix*viewMatrix*w; }`;
  const petal = mat(/* glsl */`
    uniform vec3 uC;
    void main(){ vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N; gl_FragColor = vec4(uC*(0.35 + 0.75*max(dot(N, normalize(vec3(-0.4,0.8,-0.3))), 0.0)) + uC*0.12, 1.0); }`, { uC: { value: col(0xffa0c0) } }, { side: THREE.DoubleSide });
  const pad = (x, z, r, ry) => { const m = mesh(new THREE.CircleGeometry(r, 30, 0.35, Math.PI * 2 - 0.7).rotateX(-Math.PI / 2), leaf, A, -2); m.position.set(x, 0.04, z); m.rotation.y = ry; };
  pad(-2.55, -3.0, 0.62, 0.4); pad(-2.95, -1.95, 0.40, 2.6); pad(-1.75, -3.55, 0.34, 4.4); pad(2.7, -1.6, 0.46, 3.4); pad(-2.5, 3.6, 0.55, 5.2);
  const cone = new THREE.ConeGeometry(0.085, 0.34, 5); cone.translate(0, 0.17, 0); keep(cone);
  for (const [n, tilt, k] of [[9, 1.15, 1], [7, 0.70, 0.8], [5, 0.30, 0.6]]) for (let i = 0; i < n; i++) {
    const h = new THREE.Group(), e = new THREE.Mesh(cone, petal); e.rotation.x = tilt; e.scale.set(k, k, k * 0.45); h.add(e);
    h.rotation.y = i / n * 6.283 + n; h.position.set(-2.45, 0.08, -2.92); A.add(h);
  }
  return { show(on) { U.visible = A.visible = on; } };
}
