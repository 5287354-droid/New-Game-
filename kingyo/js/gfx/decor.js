// 場の目じるし(蓮の葉と花・笹・短冊・ほたる・葉の輪・紙吹雪)と、かに神輿
import * as THREE from '../../vendor/three.min.js';
import { NOISE, WORLD_VERT } from './glsl.js';
import { VENUE_GLSL, venueIndex } from './venue.js';
import { P } from './particles.js';
import { mergeMeshes } from './merge.js';
import { makeCreature } from './creatures/index.js';

const rand = (a, b) => a + Math.random() * (b - a);
const DEFAULT_PADS = [{ x: -2.3, z: -3.5, r: 1.25 }, { x: 2.1, z: -0.8, r: 1.35 }, { x: -1.9, z: 3.0, r: 1.15 }];
const EXTRA_PADS = [{ x: 3.15, z: -5.3, r: 0.72 }, { x: 3.3, z: 4.9, r: 0.66 }, { x: -3.4, z: 0.3, r: 0.52 }];
const DEFAULT_STONES = [{ x: -2.2, z: -2.6, r: 0.9 }, { x: 2.3, z: 1.2, r: 0.8 }, { x: -0.4, z: 4.2, r: 0.6 }];

export function createDecor(theme, shared, venue, tubU, particles) {
  const real = theme.style === 'real';
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const group = new THREE.Group();

  // ---- 蓮の葉と花 ----
  const padMat = keep(new THREE.ShaderMaterial({
    uniforms: { ...venue.uniforms, uTime: shared.uTime }, transparent: true,
    vertexShader: `uniform float uTime; varying vec2 vP; varying vec3 vW; void main(){ vP = position.xz;
      vec4 w = modelMatrix*vec4(position,1.0); w.y += 0.04*dot(position.xz,position.xz) + 0.012*sin(uTime*1.4 + w.x*2.0 + w.z);
      vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime; varying vec2 vP; varying vec3 vW; ${NOISE} ${VENUE_GLSL}
      void main(){
        if(venueAt(vW.xz, uTime) != 5) discard;
        float r = length(vP), an = atan(vP.y, vP.x);
        float edge = 0.985 + 0.015*sin(an*9.0);
        if(r > edge) discard;
        vec3 c = mix(vec3(0.020,0.095,0.022), vec3(0.085,0.215,0.040), smoothstep(0.1,1.0,r) * (0.5+0.7*fbm(vP*2.5 + vW.x)));
        float vein = pow(abs(cos(an*7.5 + 0.25*sin(r*6.0))), 40.0) * smoothstep(0.08,0.3,r) * (1.0 - 0.6*r);
        c = mix(c, vec3(0.22,0.38,0.10), vein*0.8);
        c *= 0.75 + 0.45*clamp(0.5 + (vP.x*0.35 - vP.y*0.5), 0.0, 1.0);
        c += vec3(0.30,0.40,0.12) * exp(-pow((r-0.965)/0.022, 2.0)) * (0.5 + 0.5*sin(an - 1.0));
        float drop = step(0.93, vnoise(vP*7.0 + vW.z));
        c += vec3(0.5,0.65,0.55)*drop*0.25;
        gl_FragColor = vec4(c, 0.96);
      }`,
  }));
  const padGeo = keep(new THREE.CircleGeometry(1, 56, 0.22, Math.PI * 2 - 0.44)); padGeo.rotateX(-Math.PI / 2);
  const pads = Array.from({ length: 12 }, (_, i) => { const m = new THREE.Mesh(padGeo, padMat); m.renderOrder = 12; m.rotation.y = i * 2.3; m.visible = false; group.add(m); return m; });

  const petalMat = (hex, tip) => keep(new THREE.ShaderMaterial({
    uniforms: { ...venue.uniforms, uTime: shared.uTime, uA: { value: new THREE.Color(hex) }, uB: { value: new THREE.Color(tip) } },
    side: THREE.DoubleSide, vertexShader: `varying vec3 vW; varying vec2 vP; void main(){ vP = position.xz; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uA, uB; varying vec3 vW; varying vec2 vP; ${VENUE_GLSL}
      void main(){ if(venueAt(vW.xz, uTime) != 5) discard;
        float k = clamp(length(vP), 0.0, 1.0); vec3 c = mix(uA, uB, smoothstep(0.35,1.0,k));
        c *= 0.82 + 0.3*exp(-pow(vP.x*9.0,2.0)); gl_FragColor = vec4(c,1.0); }`,
  }));
  // 花びら: 中心から +z へのびる先のとがった形
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0); petalShape.quadraticCurveTo(0.34, 0.45, 0, 1); petalShape.quadraticCurveTo(-0.34, 0.45, 0, 0);
  const petalGeo = keep(new THREE.ShapeGeometry(petalShape, 10)); petalGeo.rotateX(Math.PI / 2);
  { const a = petalGeo.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, a.getZ(i) * a.getZ(i) * 0.4 + Math.abs(a.getX(i)) * 0.35); }
  const flower = new THREE.Group();
  const outer = petalMat(0xfff0f0, 0xe86a98), inner = petalMat(0xffd0dc, 0xd83c78), heart = petalMat(0xffc830, 0xffe890);
  for (const [n, len, lift, off, m] of [[9, 0.82, 0, 0, outer], [7, 0.58, 0.1, 0.35, inner], [6, 0.24, 0.24, 0.1, heart]]) {
    for (let i = 0; i < n; i++) { const p = new THREE.Mesh(petalGeo, m); p.scale.setScalar(len); p.rotation.y = (i / n) * Math.PI * 2 + off; p.position.y = lift; flower.add(p); }
  }
  mergeMeshes(flower, [...flower.children], keep);
  flower.visible = false; group.add(flower);

  let logicPads = DEFAULT_PADS, stones = DEFAULT_STONES;
  function layoutPads() {
    const v = venue.uniforms, on = (v.uVA.value === 5 || v.uVB.value === 5) && real;
    const all = [...logicPads, ...EXTRA_PADS].slice(0, 12);
    pads.forEach((m, i) => { const d = all[i]; m.visible = on && !!d; if (d) { m.position.set(d.x, 0.035, d.z); m.scale.set(d.r, d.r, d.r); } });
    // 影は場が蓮の池になってから
    const shade = v.uVB.value === 5 && venue.progress === 0 && real;
    tubU.uPadN.value = shade ? all.length : 0;
    if (shade) all.forEach((d, i) => tubU.uPads.value[i].set(d.x, d.z, d.r));
    flower.visible = on;
    const f = all[1] || all[0];
    if (f) flower.position.set(f.x + f.r * 0.55, 0.12, f.z - f.r * 0.55);
  }
  function setStones(list) {
    stones = list?.length ? list : DEFAULT_STONES;
    stones.slice(0, 6).forEach((s, i) => tubU.uStones.value[i].set(s.x, s.z, s.r));
    tubU.uStoneN.value = Math.min(6, stones.length);
  }
  setStones(DEFAULT_STONES);

  // ---- 場に浮かぶ物 ----
  let ambient = new Set();
  function spawnVenue(i) {
    if (!real || ambient.has(i)) return;
    ambient.add(i);
    const g = 'venue' + i;
    if (i === venueIndex('kaze')) {
      for (let k = 0; k < 16; k++) particles.add({ group: g, only: i, shape: P.SASA, x: rand(-3.8, 3.8), z: rand(-6, 6), vx: -rand(0.6, 1.25), sx: rand(0.11, 0.17), sy: rand(0.42, 0.66), rot: Math.PI / 2 + rand(-0.5, 0.5), vr: rand(-0.15, 0.15), color: k % 3 ? 0x5f9a3a : 0x8cb04a, wrap: true, sway: 0.12 });
      const cols = [0xd8432a, 0x3a6fc8, 0xe8c040, 0xf0ead8, 0x7a4aa8];
      for (let k = 0; k < 5; k++) particles.add({ group: g, only: i, shape: P.TANZAKU, x: -3.4 + k * 1.7, z: -4.6 + (k % 3) * 3.6, vx: -rand(0.45, 0.7), sx: 0.19, sy: 0.62, rot: rand(-0.7, 0.7), vr: rand(-0.12, 0.12), color: cols[k], wrap: true, sway: 0.1 });
    } else if (i === venueIndex('hasu')) {
      for (let k = 0; k < 26; k++) particles.add({ group: g, only: i, shape: P.GLOW, x: rand(-4, 4), y: rand(0.2, 1), z: rand(-6.4, 6.4), vx: rand(-0.12, 0.12), vz: rand(-0.12, 0.12), sx: 0.24, sy: 0.24, color: 0xc8ff40, sway: 0.45, blink: rand(1, 2.4), wrap: true });
    }
  }
  function syncVenue() {
    const v = venue.uniforms;
    spawnVenue(v.uVA.value); spawnVenue(v.uVB.value);
    for (const i of [...ambient]) if (i !== v.uVA.value && i !== v.uVB.value) { particles.clear('venue' + i); ambient.delete(i); }
    layoutPads();
  }

  // ---- かに神輿 ----
  const miko = new THREE.Group(); miko.visible = false;
  let crab = null;
  const lit = (hex, gloss = 1) => keep(new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(hex) }, uG: { value: gloss } }, vertexShader: WORLD_VERT,
    fragmentShader: `uniform vec3 uC; uniform float uG; varying vec3 vW; varying vec3 vN;
      void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(vec3(-0.35,1.0,0.45));
        float d = max(dot(N,L),0.0); vec3 c = uC*(0.22 + 0.95*d);
        c += mix(uC, vec3(1.0,0.95,0.8), 0.5) * pow(max(dot(N, normalize(L+V)),0.0), 30.0) * uG;
        c += uC*vec3(1.0,0.6,0.3)*pow(1.0-abs(dot(N,V)), 2.0)*0.6;
        gl_FragColor = vec4(c,1.0); }`,
  }));
  const red = lit(0xc81e10, 0.8), gold = lit(0xf0b428, 1.6), black = lit(0x241410, 0.7), white = lit(0xf4ecd8, 0.4), purple = lit(0x5a2a9a, 0.6);
  const add = (geo, m, x, y, z, parent = miko) => { const e = new THREE.Mesh(keep(geo), m); e.position.set(x, y, z); parent.add(e); return e; };
  for (const z of [-0.82, 0.82]) {
    add(new THREE.BoxGeometry(5.0, 0.14, 0.17), black, 0, 0, z);
    for (const x of [-2.5, 2.5]) add(new THREE.BoxGeometry(0.22, 0.17, 0.21), gold, x, 0, z);
  }
  add(new THREE.BoxGeometry(1.9, 0.18, 1.9), black, 0, 0.12, 0);
  add(new THREE.BoxGeometry(2.05, 0.07, 2.05), gold, 0, 0.23, 0);
  add(new THREE.BoxGeometry(1.25, 0.55, 1.25), red, 0, 0.53, 0);
  for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) add(new THREE.CylinderGeometry(0.075, 0.075, 0.66, 10), gold, x, 0.56, z);
  const roof = add(new THREE.ConeGeometry(1.42, 0.62, 4, 1), red, 0, 1.13, 0); roof.rotation.y = Math.PI / 4;
  add(new THREE.BoxGeometry(2.04, 0.07, 2.04), gold, 0, 0.83, 0);
  for (let i = 0; i < 4; i++) {                        // 屋根の金の稜線と、先の飾り
    const a = Math.PI / 4 + i * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a);
    const r = add(new THREE.BoxGeometry(0.09, 0.07, 1.56), gold, dx * 0.70, 1.16, dz * 0.70); r.rotation.set(0.41, a, 0, 'YXZ');
    add(new THREE.SphereGeometry(0.13, 12, 8), gold, dx * 1.44, 0.84, dz * 1.44);
    add(new THREE.SphereGeometry(0.11, 12, 8), i % 2 ? purple : white, dx * 1.44, 0.66, dz * 1.44 + 0.05);
  }
  add(new THREE.CylinderGeometry(0.50, 0.55, 0.12, 24), gold, 0, 1.33, 0);
  add(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 24), black, 0, 1.36, 0);
  add(new THREE.SphereGeometry(0.21, 16, 12), gold, 0, 1.52, 0);
  add(new THREE.SphereGeometry(0.11, 10, 8), gold, 0, 1.74, -0.10);
  for (const s of [-1, 1]) { const w = add(new THREE.ConeGeometry(0.11, 0.66, 8), gold, s * 0.34, 1.75, 0); w.rotation.z = -s * 1.15; }
  const tail = add(new THREE.ConeGeometry(0.13, 0.62, 8), gold, 0, 1.72, 0.30); tail.rotation.x = 1.25;

  mergeMeshes(miko, [...miko.children], keep);
  let mikoK = 0, mikoPos = { x: 0, z: 0.2, h: 0 }, bob = 0, clock = 0;
  return {
    group,
    miko,
    setPads(list) { logicPads = list?.length ? list : DEFAULT_PADS; layoutPads(); },
    setStones,
    setMikoshi(o) { mikoPos = { ...mikoPos, ...o }; },
    beat(k) { bob = Math.max(bob, k); },
    /** 呼ぶ側の水中 scene に大ガニを足すために返す */
    crabFor(under) {
      if (!crab) { crab = makeCreature('kani', theme, { seed: 7, size: 3.5 }); under.add(crab.group); if (crab.shadow) under.add(crab.shadow); }
      return crab;
    },
    syncVenue,
    update(dt, k, under) {
      clock += dt; bob = Math.max(0, bob - dt * 3);
      syncVenue();
      mikoK = k;
      const on = mikoK > 0.01;
      miko.visible = on;
      if (on) this.crabFor(under);
      if (crab) {
        crab.group.visible = on; if (crab.shadow) crab.shadow.visible = on;
        const back = 1 + 2.2 * Math.pow(mikoK - 1, 3) + 1.2 * Math.pow(mikoK - 1, 2);   // 少し行きすぎて戻る
        const s = Math.max(0.001, back);
        const step = Math.sin(clock * 6.5);
        const x = mikoPos.x + step * 0.10, z = mikoPos.z;
        miko.position.set(x, 0.16 + Math.abs(step) * 0.10 + bob * 0.22, z);
        miko.rotation.set(0, mikoPos.h + step * 0.045, step * 0.035);
        miko.scale.setScalar(s * 0.86);
        if (on) {
          crab.group.position.set(x, -0.55, z + 0.15); crab.group.rotation.y = mikoPos.h;
          crab.group.scale.setScalar(s);
          crab.update(dt, { speed: 1.2, turn: 0, alert: 0 });
        }
      }
    },
    dispose() { crab?.dispose(); disposables.forEach((d) => d.dispose()); },
  };
}
