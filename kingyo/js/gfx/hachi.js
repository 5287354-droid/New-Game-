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

  // ---- 鉢の内側: 白磁に藍の染付 ----
  const porcelain = /* glsl */`
    vec3 sometsuke(vec2 q){                       // 底と内側の絵付け(q は中心からの位置)
      float r = length(q), an = atan(q.y, q.x);
      vec3 c = vec3(0.52,0.60,0.68) * (0.93 + 0.12*fbm(q*1.3));
      vec3 ai = vec3(0.020,0.065,0.230);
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
      return mix(mix(c, ai, clamp(k,0.0,1.0)), vec3(0.60,0.66,0.72), eye);
    }`;
  const floorFrag = /* glsl */`${porcelain}
    uniform vec4 uShade[6];
    void main(){
      vec2 p = vW.xz;
      vec3 c = sometsuke(p);
      float r = length(p)/${FLOOR_R.toFixed(2)};
      c *= 0.34 + 0.46*(1.0 - smoothstep(0.15, 1.05, length(p - vec2(-0.9,-0.9))/4.2));
      c *= 1.0 - 0.40*smoothstep(0.55, 1.0, r);
      for(int i=0;i<6;i++){ vec4 s = uShade[i]; if(s.z > 0.0) c *= 1.0 - s.w*(1.0 - smoothstep(0.5, 1.2, length(p - s.xy)/s.z)); }
      c += vec3(0.25,0.34,0.55)*causAt(p, 0, 3.0)*0.22*(1.0 - 0.5*r);
      gl_FragColor = vec4(c, 0.0);
    }`;
  const shadeU = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) };
  mesh(new THREE.CircleGeometry(FLOOR_R + 0.02, 72).rotateX(-Math.PI / 2), mat(floorFrag, { uShade: shadeU }), under, 1).position.y = FLOOR_Y;

  // 内壁: 底の丸みから口へ。水の上下で分けて描く
  const prof = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(FLOOR_R + (HACHI.r + 0.03 - FLOOR_R) * Math.sin(t * Math.PI / 2), FLOOR_Y + (0.34 - FLOOR_Y) * (1 - Math.cos(t * Math.PI / 2)) )); }
  const wallGeo = () => new THREE.LatheGeometry(prof, 72);
  const wallFrag = /* glsl */`
    uniform float uClip;
    void main(){
      if(uClip > 0.5 && vW.y > 0.001) discard;
      if(uClip < -0.5 && vW.y < -0.001) discard;
      float an = atan(vW.z, vW.x);
      float d = clamp(vW.y/${FLOOR_Y.toFixed(1)}, 0.0, 1.0);
      vec3 c = vec3(0.50,0.58,0.67) * (0.93 + 0.12*fbm(vec2(an*5.0, vW.y*2.0)));
      float band = 1.0-smoothstep(0.05,0.08, abs(vW.y + 0.42 + 0.13*sin(an*14.0)));
      band = max(band, 1.0-smoothstep(0.02,0.04, abs(vW.y + 0.12)));
      c = mix(c, vec3(0.020,0.065,0.230), band*0.75);
      float lit = 0.5 + 0.5*dot(normalize(vec2(cos(an), sin(an))), vec2(0.6,0.8));     // 月は左奥から
      c *= (0.28 + 0.55*lit) * (1.0 - 0.40*d);
      c += vec3(0.25,0.34,0.55)*causAt(vec2(an*2.6, vW.y*1.5), 0, 3.0)*0.14;
      gl_FragColor = vec4(c, uClip > 0.5 ? 0.0 : 1.0);
    }`;
  mesh(wallGeo(), mat(wallFrag, { uClip: { value: 1 } }, { side: THREE.DoubleSide }), under);
  mesh(wallGeo(), mat(wallFrag, { uClip: { value: -1 } }, { side: THREE.DoubleSide }), above, -9);

  // 口のふち: 厚い丸い縁(白磁に藍の帯)
  const lip = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI - i / 16 * Math.PI * 1.45; lip.push(new THREE.Vector2(HACHI.r + 0.26 + 0.27 * Math.cos(a), 0.22 + 0.22 * Math.sin(a))); }
  mesh(new THREE.LatheGeometry(lip, 96), mat(/* glsl */`
    void main(){
      vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
      vec3 V = normalize(cameraPosition - vW), L = normalize(vec3(-0.5,0.8,-0.45));
      float r = length(vW.xz), an = atan(vW.z, vW.x);
      vec3 c = vec3(0.50,0.57,0.68) * (0.92 + 0.14*fbm(vW.xz*2.5));
      float band = 1.0-smoothstep(0.075,0.095, abs(r - ${(HACHI.r + 0.26).toFixed(2)}));
      float dots = step(0.55, sin(an*46.0)) * (1.0-smoothstep(0.02,0.035, abs(r - ${(HACHI.r + 0.45).toFixed(2)})));
      c = mix(c, vec3(0.018,0.055,0.215)*(0.7+0.8*fbm(vW.xz*5.0)), max(band, dots));
      c *= 0.22 + 0.80*max(dot(N,L),0.0);
      c += vec3(0.75,0.85,1.0)*pow(max(dot(N,normalize(V+L)),0.0), 60.0)*0.85;
      c += vec3(0.10,0.18,0.40)*pow(1.0-abs(dot(N,V)), 3.0);
      gl_FragColor = vec4(c, 1.0);
    }`, {}, { side: THREE.DoubleSide }), above, -8);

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
  const item = (id) => { const u = new THREE.Group(), a = new THREE.Group(); u.visible = a.visible = false; under.add(u); above.add(a); return (items[id] = { under: u, above: a, shade: null }); };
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

  return {
    under, above, setKazari,
    get kazari() { return [...list]; },
    show(on) { under.visible = above.visible = on; },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}
