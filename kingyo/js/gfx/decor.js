// 場の目じるし(蓮の葉と花・笹・短冊・ほたる・葉の輪・紙吹雪)と、かに神輿
import * as THREE from '../../vendor/three.min.js';
import { NOISE } from './glsl.js';
import { VENUE_GLSL, venueIndex } from './venue.js';
import { P } from './particles.js';
import { mergeMeshes } from './merge.js';
import { makeCreature } from './creatures/index.js';
import { SAKANA } from './look.js';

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
    if (!real || venue.day || ambient.has(i)) return;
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
    group.visible = !venue.day;
    if (venue.day) { for (const i of ambient) particles.clear('venue' + i); ambient.clear(); tubU.uPadN.value = 0; return; }
    spawnVenue(v.uVA.value); spawnVenue(v.uVB.value);
    for (const i of [...ambient]) if (i !== v.uVA.value && i !== v.uVB.value) { particles.clear('venue' + i); ambient.delete(i); }
    layoutPads();
  }

  // ---- かに神輿(生き物班の模型。前は +Z、拍のはずみは模型の中で付く) ----
  const miko = new THREE.Group(); miko.visible = false;
  let crab = null;
  const MIKO_Y = 0.16;          // 脚先だけが水に浸かる高さ
  const MIKO_S = 0.8, MIKO_BACK = 1.2;   // 少し小さく、論理の位置より奥へ(子ガニが手前に見えるように)
  const hole = { value: new THREE.Vector3(0, 0, 0) };   // 自分のポイのまわりを丸く透かす(描く先の px: x, y, 半径)
  function holed(mat) {
    mat.uniforms.uHole = hole;
    mat.fragmentShader = mat.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, `uniform vec3 uHole;
void main(){
  if(uHole.z > 0.0){
    float hd = length(gl_FragCoord.xy - uHole.xy)/uHole.z;
    // 内側は 4 画素に 3 画素を抜く。ふちはなめらかに戻す
    vec2 hq = mod(floor(gl_FragCoord.xy), 2.0);
    if(hd < 1.0 - 0.12*hq.y && (hq.x + hq.y > 0.5 || hd < 0.0)) discard;
  }`);
    mat.needsUpdate = true;
  }
  let mikoK = 0, mikoPos = { x: 0, z: 0.2, h: 0 }, bob = 0, clock = 0;
  return {
    group,
    miko,
    setPads(list) { logicPads = list?.length ? list : DEFAULT_PADS; layoutPads(); },
    setStones,
    setMikoshi(o) { mikoPos = { ...mikoPos, ...o }; },
    beat(k) { bob = Math.max(bob, k); },
    /** 大ガニを作る。体は水の上(miko)、底に落ちる影は水中の scene(under)へ */
    crabFor(under, keepAlpha) {
      if (!crab) {
        crab = makeCreature('mikoshi', theme, { seed: 7, style: SAKANA });
        miko.add(crab.group); under.add(crab.shadow);
        crab.shadow.visible = false;
        crab.group.traverse((o) => { if (o.isMesh) holed(o.material); });
        keepAlpha?.(crab.shadow);
        // 灯りの板は、水面のすぐ上に浮かせる
        crab.group.traverse((o) => { if (o.isMesh && o.renderOrder === -1) { o.position.y = (0.02 - MIKO_Y) / (o.parent.scale.y || 1); o.material.uniforms.uAlpha.value *= 0.4; } });   // 子ガニより目立たせない
      }
      return crab;
    },
    syncVenue,
    hole: hole.value,
    /** (x, z) のポイに蓮の葉がかぶりうるか */
    padsOver(x, z) { return pads.some((m) => m.visible && Math.hypot(x - m.position.x, z - m.position.z) < m.scale.x + 1.0); },
    update(dt, k, under, keepAlpha) {
      clock += dt; bob = Math.max(0, bob - dt * 3);
      syncVenue();
      mikoK = k;
      const on = mikoK > 0.01;
      miko.visible = on;
      if (on) this.crabFor(under, keepAlpha);
      if (!crab) return;
      crab.shadow.visible = on;
      if (!on) return;
      const back = 1 + 2.2 * Math.pow(mikoK - 1, 3) + 1.2 * Math.pow(mikoK - 1, 2);   // 少し行きすぎて戻る
      const step = Math.sin(clock * 3.25);
      miko.position.set(mikoPos.x + step * 0.10, MIKO_Y, mikoPos.z - MIKO_BACK);
      miko.rotation.y = mikoPos.h + step * 0.045;
      miko.scale.setScalar(Math.max(0.001, back) * MIKO_S);
      crab.update(dt, { speed: 1.2, turn: 0, alert: 0, beat: bob });
    },
    dispose() { crab?.dispose(); disposables.forEach((d) => d.dispose()); },
  };
}
