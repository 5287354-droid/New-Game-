// となりの客の手と袖。from で人が決まる: left = ゆうた(子の手・じんべえ)、
// right = ふみさん(藤色の浴衣・しわのある手)、back = 狐面の子(白い袖に赤い紐。手だけ)
import * as THREE from '../../vendor/three.min.js';
import { WORLD_VERT } from './glsl.js';
import { mergeMeshes } from './merge.js';

const WHO = {
  //        肌        布        柄      手の大きさ 指の太さ しわ 腕を出す長さ 袖の長さ
  left: { skin: 0xd9956c, cloth: 0x1f6a5c, kind: 1, size: 0.90, finger: 0.070, wrinkle: 0, bare: 0.62, len: 24 },
  right: { skin: 0xc58d70, cloth: 0x8f72c4, kind: 2, size: 1.05, finger: 0.056, wrinkle: 1, bare: 0.10, len: 24 },
  back: { skin: 0xe9cdbb, cloth: 0xdedad0, kind: 3, size: 1.00, finger: 0.052, wrinkle: 0, bare: 0.06, len: 0.8 },
};
export const GRIP = new THREE.Vector3(0, 0.55, 1.68);   // ポイの柄を握る所(ポイの座標)

// 自分のポイの写る所(画面の px: 中心 x,y・輪の半径)。客のポイと手は、そこだけ透けて自分のポイが上に出る
export const OWN = { value: new THREE.Vector3(0, 0, 0) };
export const OWN_GLSL = /* glsl */`
uniform vec3 uOwn;
float ownMask(){
  if(uOwn.z <= 0.0) return 1.0;
  vec2 q = (gl_FragCoord.xy - uOwn.xy)/uOwn.z;
  float d = min(length(q) - 1.08, max(abs(q.x) - 0.22, max(q.y, -q.y - 3.1)));
  return mix(0.10, 1.0, smoothstep(0.0, 0.12, d));
}`;

const FRAG = /* glsl */`
uniform vec3 uColor; uniform float uAlpha, uFade, uKind, uWrinkle, uLen; varying vec3 vW; varying vec3 vN; varying vec2 vU;
${OWN_GLSL}
void main(){
  vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vW), L = normalize(vec3(-0.35,1.0,0.35));
  float d = dot(N,L)*0.5+0.5;
  vec3 c = uColor; float a = uAlpha*uFade;
  if(uKind < 0.5){                 // 肌
    if(uWrinkle > 0.5){ float l = smoothstep(0.86, 1.0, sin(vW.z*38.0 + 2.0*sin(vW.x*23.0))) + smoothstep(0.90,1.0,sin((vW.x+vW.z)*29.0));
      c *= 1.0 - 0.22*clamp(l,0.0,1.0); }
    c = c*(0.16 + 0.78*d*d) + vec3(0.14,0.03,0.01)*(1.0-d);
  } else {
    vec2 u = vec2(vU.x*24.0, vU.y*9.0);
    if(uKind < 1.5){               // じんべえ: 白い細い縦じま
      c = mix(c, vec3(0.62,0.72,0.66), (1.0-smoothstep(0.05,0.11,abs(fract(u.x*0.5)-0.5)))*0.75);
      c *= 0.9 + 0.1*step(0.5, fract(u.y*2.0));
    } else if(uKind < 2.5){        // 浴衣: 白い小花
      vec2 g = u*vec2(0.42,0.5); g.x += 0.5*mod(floor(g.y),2.0); vec2 q = fract(g)-0.5;
      float an = atan(q.y,q.x); float fl = 1.0 - smoothstep(0.0, 0.05, length(q) - (0.17 + 0.07*cos(an*5.0)));
      c = mix(c, vec3(0.86,0.80,0.92), fl*0.85); c = mix(c, vec3(0.80,0.55,0.12), (1.0-smoothstep(0.03,0.07,length(q))));
    } else {                       // 白い袖: ふちに赤い筋
      c = mix(c, vec3(0.62,0.015,0.01), 1.0-smoothstep(0.10, 0.13, abs(vU.y - 0.24)));
      a *= 1.0 - smoothstep(uLen*0.30, uLen*0.95, vU.y);      // 奥の提灯にかからない長さで消える
    }
    c *= (0.20 + 0.80*d*d) * (0.90 + 0.10*sin(vU.x*6.2831*7.0 + vU.y*2.0));   // ひだ
    if(!gl_FrontFacing) c *= 0.30;
    c *= 1.0 - 0.35*(1.0-smoothstep(0.0, 0.10, vU.y));
  }
  c += vec3(0.55,0.32,0.16)*pow(1.0-abs(dot(N,V)), 3.0)*0.35;               // 提灯の照り返し
  gl_FragColor = vec4(c, a*ownMask());
}`;
const VERT = WORLD_VERT.replace('varying vec3 vN;', 'varying vec3 vN; varying vec2 vU;').replace('vW = w.xyz;', 'vW = w.xyz; vU = uv;');

// 袖: +z へのびる筒。袖口から少しで広がり、下がたもとになって垂れる
function sleeveGeo(w) {
  const S = 28, zs = [0, 0.04, 0.2, 0.45, 0.75, 1.1, 1.6, 2.4, 3.5, 5, 7, 10, 14, 19].filter((z) => z < w.len).concat(w.len);
  const pos = [], uv = [], idx = [];
  for (const z of zs) {
    const k = Math.min(1, z / 1.1), e = k * k * (3 - 2 * k);
    const rx = w.kind === 2 ? 0.25 + 0.27 * e : w.kind === 1 ? 0.27 + 0.10 * e : 0.21 + 0.19 * e;
    const ry = w.kind === 2 ? 0.17 + 0.14 * e : 0.16 + 0.08 * e;
    const hang = w.kind === 2 ? 0.34 * e : w.kind === 3 ? 0.16 * e : 0;
    const body = w.kind === 3 ? 1 : 1 + Math.min(2.4, Math.max(0, z - 2.5) * 0.16);   // 画面が広い時: 肩へ向かって太くなる
    for (let i = 0; i <= S; i++) {
      const a = i / S * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const fold = 1 + 0.07 * e * Math.sin(a * 5 + z * 2.1);
      pos.push(c * rx * fold * body, s * ry * fold * body - (s < 0 ? s * s * hang * body : 0), z); uv.push(i / S, z);
    }
  }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < S; i++) {
    const a = j * (S + 1) + i, b = a + S + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** top: ポイの水より上の group。返り値の arm は above の scene に足し、update() でポイに付いていく */
export function createArm(from, top, uAlpha, keep) {
  const w = WHO[from] ?? WHO.left, m = from === 'right' ? -1 : 1;
  const mat = (color, kind, uFade = { value: 1 }) => keep(new THREE.ShaderMaterial({
    uniforms: { uOwn: OWN, uFade, uColor: { value: new THREE.Color(color) }, uAlpha, uKind: { value: kind }, uWrinkle: { value: w.wrinkle }, uLen: { value: w.len } },
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide,
  }));
  const skin = mat(w.skin, 0), cloth = mat(w.cloth, w.kind);
  const reach = { value: 1 };                          // 伸ばした腕は薄くなる
  const armSkin = mat(w.skin, 0, reach);

  const hand = new THREE.Group(); hand.position.copy(GRIP); hand.scale.setScalar(w.size);
  const ball = keep(new THREE.SphereGeometry(1, 16, 12));
  const caps = new Map();
  const cap = (r, len) => { const k = r + ':' + len; if (!caps.has(k)) caps.set(k, keep(new THREE.CapsuleGeometry(r, len, 4, 10))); return caps.get(k); };
  const parts = [];
  const put = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => { const e = new THREE.Mesh(geo, skin); e.position.set(x * m, y, z); e.rotation.set(rx, ry * m, rz * m); hand.add(e); parts.push(e); return e; };
  put(ball, 0.10, 0.09, 0.10, 0.1, 0, -0.25).scale.set(0.21, 0.13, 0.27);            // 甲
  const r = w.finger;
  for (let i = 0; i < 4; i++) {
    const z = -0.15 + i * 0.125, s = i === 3 ? 0.8 : 1;
    put(cap(r, 0.16), -0.02, 0.14 - i * 0.004, z, 0, -0.08, Math.PI / 2 - 0.12).scale.set(s, 1, s);   // 指の付け根
    put(cap(r, 0.12), -0.17, 0.05, z + 0.005, 0, 0, -0.38).scale.set(s * 0.92, 1, s * 0.92);          // 曲げた先
  }
  put(cap(r * 1.25, 0.20), 0.17, 0.0, -0.10, Math.PI / 2, 0.45, 0);                     // 親指
  put(cap(0.145, 0.30), 0.14, 0.07, 0.42, Math.PI / 2, 0.12, 0);                        // 手首
  mergeMeshes(hand, parts, keep);
  top.add(hand);

  // 腕と袖(ポイの大きさや傾きに引きずられないよう、別に置く)
  // 腕は手首からいちばん近いふちへ。袖は水槽の外にほぼ収め、遠い時は腕だけが伸びて薄くなる
  const arm = new THREE.Group();
  const fore = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.135, 0.11, 1, 12, 1, true).rotateX(Math.PI / 2)), armSkin);
  arm.add(fore);
  const sleeve = new THREE.Mesh(keep(sleeveGeo(w)), cloth); sleeve.position.z = w.bare; arm.add(sleeve);
  if (w.kind !== 3) sleeve.scale.set(0.82, 0.82, 1);
  if (w.kind === 3) {                                  // 手首の赤い紐と、垂れた房
    const red = mat(0x8a0604, 0);
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.19, 0.028, 8, 28)), red); ring.position.z = 0.12; ring.scale.y = 0.82;
    const t1 = new THREE.Mesh(cap(0.026, 0.55), red); t1.position.set(0.21, -0.02, 0.34); t1.rotation.set(Math.PI / 2 - 0.2, 0, 0.3);
    const t2 = new THREE.Mesh(cap(0.026, 0.42), red); t2.position.set(0.27, -0.04, 0.26); t2.rotation.set(Math.PI / 2, 0.5, 0);
    arm.add(ring, t1, t2);
    mergeMeshes(arm, [ring, t1, t2], keep);
  }
  const wrist = new THREE.Vector3(), aim = new THREE.Vector3(), off = new THREE.Vector3(0.13 * m * w.size, 0.07 * w.size, 0.52 * w.size);
  const side = from === 'right' ? 1 : -1;
  return {
    arm,
    update() {
      top.updateMatrix();
      wrist.copy(GRIP).add(off).applyMatrix4(top.matrix);
      let len = w.bare;
      if (from === 'back') aim.set(wrist.x * 0.04, 0.07, -1);
      else {
        aim.set(side, 0.16, 0.30);
        aim.normalize();
        // 袖口は内ふちの少し内側(|x| = 3.3)
        len = Math.max(w.bare, (3.3 - side * wrist.x) / (side * aim.x));
      }
      aim.normalize().add(wrist);
      arm.position.copy(wrist); arm.lookAt(aim);
      sleeve.position.z = len;
      const thin = 1 / (1 + 0.10 * Math.max(0, len - 0.6));
      fore.position.z = len / 2; fore.scale.set(w.size * thin, w.size * thin, len + 0.12);
      reach.value = Math.max(0.35, Math.min(1, 1.2 - 0.16 * len));
      armSkin.depthWrite = reach.value > 0.95;
      arm.visible = top.visible;
    },
  };
}

/** 左右の客は、画面の脇の下の方から手を伸ばす。奥の客は奥から */
export function guestYaw(from, x) {
  if (from === 'back') return Math.PI - x * 0.08;
  const side = from === 'right' ? 1 : -1;
  // 脇に寄るほど、下へ向けて持つ(端にいても袖が画面に残る)
  return side * (0.30 + 0.80 * Math.max(0, Math.min(1, (3.0 - side * x) / 3.0)));
}
