// 8 つの場の数字(夜店の水面)。水面・底・ふち・台が同じ uniforms を見る。
// 場の替わり目は「大きな波」: 波の手前(uFront より +z)が次の場。
import * as THREE from '../../vendor/three.min.js';

/** 金魚のすみかの水面の形を読む GLSL */
export const POND_GLSL = /* glsl */`
uniform vec4 uPond;
float pondEdge(vec2 p){                       // 水面のふちまでの距離(内が正)
  float a = atan(p.y, p.x);
  float k = length(p/uPond.xy) * (1.0 + uPond.z*(0.6*sin(3.0*a + 1.2) + 0.4*sin(5.0*a + 0.3)));
  return (1.0 - k)*min(uPond.x, uPond.y);
}`;
export const VENUE_IDS = ['yoi', 'hitomoshi', 'koji', 'kaze', 'chozu', 'hasu', 'mizukagami', 'hanabi', 'hachi'];
const HACHI_I = 8;
// 昼の 8 場(設計 31 章)。場の番号は夜と同じ 0..7 の席を借りて、day の印で分ける(絵は day.js)
export const DAY_IDS = ['asagao', 'ramune', 'himawari', 'kokage', 'suika', 'somen', 'niji', 'yuyake'];
const ALIAS = { komichi: 'koji', tsukubai: 'chozu' };
export const venueIndex = (id) => (DAY_IDS.includes(id) ? DAY_IDS.indexOf(id) : VENUE_IDS.indexOf(ALIAS[id] ?? id));

//        深い色    浅い色    水の濁り  真ん中の光         四すみ             映り込み  芯        強さ  柱の型  光の網            底
const T = [
  [0x13203f, 0x2a6678, 0.50, [1.22, 1.02, 0.90], [0.48, 0.34, 0.52], 0xe0603a, 0xffc08a, 0.60, 7, 0xffc290, 0.20, 0x1d768c], // yoi
  [0x04182a, 0x0a4156, 0.66, [1.08, 0.98, 0.90], [0.22, 0.28, 0.46], 0xff4a18, 0xffd9a0, 1.20, 7, 0xffd9a0, 0.16, 0x176a80], // hitomoshi
  [0x10606a, 0x4fb8b0, 0.08, [1.06, 1.02, 0.96], [0.95, 0.80, 0.76], 0xff3418, 0xffe6c0, 0.55, 7, 0xc8fff0, 0.11, 0x45948c], // koji
  [0x06343a, 0x1b7c72, 0.42, [1.10, 1.12, 1.00], [0.40, 0.52, 0.58], 0x6fe8d0, 0xe8fff8, 0.42, 3, 0xd8ffe0, 0.26, 0x587c5e], // kaze
  [0x021a14, 0x0c4030, 0.30, [1.20, 1.10, 0.86], [0.22, 0.32, 0.30], 0xffb828, 0xfff0b0, 0.80, 1, 0xd8f0b0, 0.20, 0x55665a], // chozu
  [0x06241c, 0x184a36, 0.55, [1.00, 1.08, 0.84], [0.24, 0.36, 0.30], 0xb8d858, 0xf0ffb0, 0.26, 3, 0xb8d890, 0.10, 0x3e684a], // hasu
  [0x0a1236, 0x14245c, 0.80, [1.00, 1.00, 1.05], [0.70, 0.72, 0.90], 0x6070c0, 0xd0e0ff, 0.00, 0, 0x6070a0, 0.00, 0x14225a], // mizukagami
  [0x04083a, 0x0c1668, 0.45, [1.05, 1.02, 1.05], [0.34, 0.34, 0.60], 0xff8a40, 0xffe0b0, 0.45, 3, 0x90a8ff, 0.05, 0x1a2a78], // hanabi
  [0x06182e, 0x1c5a74, 0.16, [1.02, 1.08, 1.16], [0.55, 0.62, 0.90], 0x000000, 0x000000, 0.00, 0, 0xbcd8ff, 0.20, 0x8aa0b0], // hachi(金魚鉢)
];

// 縁日ごとの色(設計 14 章)。場の数字 T に混ぜる: [混ぜる色, 割合]。夏祭りはそのまま
export const FESTIVAL_IDS = ['natsu', 'yoimiya', 'kawadoko', 'yako'];
const FEST = [
  {},
  { deep: [0x1a0c1c, 0.30], mid: [0x3a3050, 0.25], lan: [0xffe6c8, 0.85], core: [0xffffff, 0.8], lanI: 0.85, lampC: [1.06, 1.02, 1.02], tint: [1.04, 0.96, 0.94] },
  { deep: [0x043028, 0.45], mid: [0x22806a, 0.45], lan: [0xa8f070, 0.80], core: [0xf4ffd0, 0.7], lanI: 0.70, lampC: [0.98, 1.12, 1.04], fog: -0.08, tint: [0.92, 1.08, 1.00] },
  { deep: [0x160630, 0.82], mid: [0x3c1a78, 0.70], lan: [0x4a9cff, 0.92], core: [0xdaf6ff, 0.95], lanI: 1.10, lampC: [0.86, 0.84, 1.18], lampE: [0.32, 0.20, 0.62], caus: [0x8a6cff, 0.75], fog: 0.10, tint: [0.70, 0.56, 1.10] },
];

export function createVenueState() {
  const col = (h) => new THREE.Color(h);
  const vec = (a) => new THREE.Vector3(...a);
  const uniforms = {
    uPond: { value: new THREE.Vector4(3.75, 3.75, 0, 0) },
    uVA: { value: 0 }, uVB: { value: 0 }, uFront: { value: -100 },
    uVDeep: { value: T.map((t) => col(t[0])) }, uVMid: { value: T.map((t) => col(t[1])) }, uVFog: { value: T.map((t) => t[2]) },
    uVLampC: { value: T.map((t) => vec(t[3])) }, uVLampE: { value: T.map((t) => vec(t[4])) },
    uVLan: { value: T.map((t) => col(t[5])) }, uVCore: { value: T.map((t) => col(t[6])) },
    uVLanI: { value: T.map((t) => t[7]) }, uVLanN: { value: T.map((t) => t[8]) },
    uVCaus: { value: T.map((t) => col(t[9]).multiplyScalar(t[10])) }, uVFloor: { value: T.map((t) => col(t[11])) },
    uFest: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
  };
  const mixC = (c, m) => (m ? c.lerp(col(m[0]), m[1]) : c);
  let fest = 0, day = false;
  // 金魚鉢は縁日の外(うち)なので、縁日の色は掛けない
  const applyFest = () => {
    const i = uniforms.uVB.value === HACHI_I ? 0 : fest;
    uniforms.uFest.value = i; uniforms.uTint.value.set(...(FEST[i].tint ?? [1, 1, 1]));
  };
  function setFestival(id) {
    fest = Math.max(0, FESTIVAL_IDS.indexOf(id));
    const f = FEST[fest], u = uniforms;
    applyFest();
    T.slice(0, HACHI_I).forEach((t, k) => {
      mixC(u.uVDeep.value[k].set(t[0]), f.deep);
      mixC(u.uVMid.value[k].set(t[1]), f.mid);
      u.uVFog.value[k] = Math.max(0, Math.min(0.9, t[2] + (f.fog ?? 0)));
      u.uVLampC.value[k].set(...t[3]).multiply(new THREE.Vector3(...(f.lampC ?? [1, 1, 1])));
      u.uVLampE.value[k].set(...t[4]); if (f.lampE) u.uVLampE.value[k].lerp(new THREE.Vector3(...f.lampE), 0.6);
      mixC(u.uVLan.value[k].set(t[5]), f.lan);
      mixC(u.uVCore.value[k].set(t[6]), f.core);
      u.uVLanI.value[k] = t[7] * (f.lanI ?? 1);
      mixC(u.uVCaus.value[k].set(t[9]), f.caus).multiplyScalar(t[10]);
    });
  }
  let trans = 0; // 0 = 替わり目でない
  return {
    uniforms, setFestival,
    get festival() { return FESTIVAL_IDS[fest]; },
    get festivalIndex() { return fest; },
    get id() { return (day ? DAY_IDS : VENUE_IDS)[uniforms.uVB.value]; },
    get day() { return day; },
    get index() { return uniforms.uVB.value; },
    get progress() { return trans; },
    get front() { return uniforms.uFront.value; },
    set(id, instant) {
      const i = venueIndex(id), d = DAY_IDS.includes(id);
      if (i >= 0 && d !== day) { day = d; instant = true; }
      if (i < 0 || (i === uniforms.uVB.value && !instant)) return false;
      if (d) instant = true;                 // 昼の場替わりは、のれんの裏で一瞬
      // 金魚鉢との行き来は、大波を使わず切り替える
      if (instant || i === HACHI_I || uniforms.uVB.value === HACHI_I) { uniforms.uVA.value = uniforms.uVB.value = i; uniforms.uFront.value = -100; trans = 0; applyFest(); return false; }
      uniforms.uVA.value = uniforms.uVB.value; uniforms.uVB.value = i; trans = 1e-6; uniforms.uFront.value = 11;
      return true;
    },
    update(dt) {
      if (trans <= 0) return false;
      trans += dt / 1.2;
      if (trans >= 1) { trans = 0; uniforms.uVA.value = uniforms.uVB.value; uniforms.uFront.value = -100; return false; }
      uniforms.uFront.value = 11 - 22 * trans;       // 手前から奥へ
      return true;
    },
  };
}

export const VENUE_GLSL = /* glsl */`
uniform int uVA, uVB, uFest; uniform float uFront; uniform vec3 uTint;
uniform vec3 uVDeep[9], uVMid[9], uVLampC[9], uVLampE[9], uVLan[9], uVCore[9], uVCaus[9], uVFloor[9];
uniform float uVFog[9], uVLanI[9], uVLanN[9];
float frontDist(vec2 p, float t){ return p.y + 0.45*sin(p.x*1.45 + t*4.0) + 0.18*sin(p.x*3.7 - t*6.0) - uFront; }
int venueAt(vec2 p, float t){ return frontDist(p, t) > 0.0 ? uVB : uVA; }
`;
