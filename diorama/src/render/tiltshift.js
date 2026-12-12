// ティルトシフト(画面の上下をぼかす)+ 安い SSAO 近似 + 仕上げ(トーンマップ・彩度・周辺減光)。
// ぼけの半径は画面の高さ(y)だけで決まるので、横 → 縦の2回に分けたガウスぼかし(分離可能)で正しく近似できる。
// 点の円盤を使わないので、ぼけの中に粒が出ない(ART_REVIEW §3-1)。
//
//   ピントの帯: 主人公を中心に画面の高さの ±18%、そこから 18% かけて最大までぼける(ART_BIBLE §2-4)
//   最大のぼけ: 半径 6 CSS px(ガウスの σ = 3 px)。縦も横も同じ px
//
//   const post = createTiltShift(renderer);
//   post.setSize(w, h, pixelRatio);
//   post.render(scene, camera, { focusY, ao, tilt });   // focusY: 画面の下から 0..1
import * as THREE from 'three';

const VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const COMMON = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uRes;
uniform float uFocusY, uBand, uRange, uMaxR, uTilt;
float blurRadius(float y) {
  float dy = y - uFocusY;
  float k = smoothstep(uBand, uBand + uRange, dy > 0.0 ? dy : -dy * 1.1);
  return uMaxR * k * uTilt;   // ピクセル(σ)
}
// 壊れた値(NaN・Inf・負)がぼかしで広がらないように、読むたびに直す
vec3 tex(vec2 uv) {
  vec3 c = texture2D(tColor, uv).rgb;
  if (any(isnan(c)) || any(isinf(c))) return vec3(0.0);
  return clamp(c, 0.0, 64.0);
}
vec3 gauss(vec2 uv, vec2 dir, float r) {
  // 13点のガウス(σ = r ピクセル、点の間隔 σ/2 = 縞が出ない)。r が小さいときは1点
  if (r < 0.3) return tex(uv);
  vec2 st = dir * (r * 0.5) / uRes;
  vec3 c = tex(uv);
  float ws = 1.0;
  for (int k = 1; k <= 6; k++) {
    float fk = float(k);
    float w = exp(-0.125 * fk * fk);
    c += (tex(uv + st * fk) + tex(uv - st * fk)) * w;
    ws += 2.0 * w;
  }
  return c / ws;
}
`;

const FS_H = COMMON + /* glsl */`
void main() { gl_FragColor = vec4(gauss(vUv, vec2(1.0, 0.0), blurRadius(vUv.y)), 1.0); }
`;

const FS_V = /* glsl */`
#include <packing>
` + COMMON + /* glsl */`
uniform sampler2D tDepth;
uniform float uAO;
uniform float uNear, uFar;
uniform float uExposure;
uniform float uSat;
uniform float uVignette;
uniform float uTime;

vec3 dioRRT(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 dioAces(vec3 color) {
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color *= uExposure / 0.6;
  color = O * dioRRT(I * color);
  return clamp(color, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, step(0.0031308, c)); }
float viewZ(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  float r = blurRadius(vUv.y);
  vec3 col = gauss(vUv, vec2(0.0, 1.0), r);
#ifdef USE_AO
  if (uAO > 0.0) {
    // すき間の暗がり: まわりの深度が手前にあるほど暗く(8点。ピントの帯の中だけ効かせる)
    float z0 = viewZ(vUv);
    float rad = clamp(140.0 / z0, 3.0, 22.0) * (uRes.y / 900.0);
    float occ = 0.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i) + 0.5;
      float a = fi * 2.39996;
      vec2 o = vec2(cos(a), sin(a)) * rad * sqrt(fi / 8.0) / uRes;
      float dz = z0 - viewZ(vUv + o);
      occ += smoothstep(0.03, 0.25, dz) * (1.0 - smoothstep(0.9, 2.2, dz));
    }
    float ao = 1.0 - occ / 8.0 * uAO;
    col *= mix(ao, 1.0, clamp(r / max(uMaxR, 0.001), 0.0, 1.0));
  }
#endif
  col = dioAces(col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  vec2 v = vUv - 0.5;
  col *= 1.0 - uVignette * dot(v, v) * 1.6;
  col = toSRGB(clamp(col, 0.0, 1.0));
  col += (hash(gl_FragCoord.xy + uTime) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createTiltShift(renderer) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const uniforms = {
    tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
    uFocusY: { value: 0.45 }, uBand: { value: 0.18 }, uRange: { value: 0.18 }, uMaxR: { value: 6 },
    uTilt: { value: 1 }, uAO: { value: 0 }, uNear: { value: 1 }, uFar: { value: 400 },
    uExposure: { value: 1 }, uSat: { value: 1.04 }, uVignette: { value: 0.22 }, uTime: { value: 0 },
  };
  // 横のパスは tColor だけ別(ほかの uniform は同じ物を共有)
  const uH = { ...uniforms, tColor: { value: null } };
  const matH = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS_H, uniforms: uH, depthTest: false, depthWrite: false });
  const matV = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS_V, uniforms, depthTest: false, depthWrite: false });
  const matVAO = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS_V, uniforms, depthTest: false, depthWrite: false, defines: { USE_AO: '' } });
  const quad = new THREE.Mesh(geo, matV);
  quad.frustumCulled = false;
  const qScene = new THREE.Scene();
  qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let rt = null, rt2 = null, rtKey = '';
  function ensureRT(w, h, ao) {
    const key = w + 'x' + h + (ao ? 'd' : 'm');
    if (key === rtKey) return;
    rt?.depthTexture?.dispose(); rt?.dispose(); rt2?.dispose();
    rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: ao ? 0 : 4,              // 高: 深度テクスチャを読むので MSAA なし(ピクセル比2で補う)
      depthTexture: ao ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null,
    });
    rt2 = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    rtKey = key;
  }

  let W = 1, H = 1;
  return {
    uniforms,
    setSize(w, h, pr) {
      W = Math.max(1, Math.floor(w * pr)); H = Math.max(1, Math.floor(h * pr));
      uniforms.uRes.value.set(W, H);
      uniforms.uMaxR.value = 3 * pr;   // σ = 3 CSS px(ぼけの見た目の半径 ≒ 6 CSS px)
    },
    render(scene, camera, o = {}) {
      const ao = !!o.ao;
      ensureRT(W, H, ao);
      uniforms.uFocusY.value = o.focusY ?? 0.45;
      uniforms.uTilt.value = o.tilt === false ? 0 : typeof o.tilt === 'number' ? o.tilt : 1;   // 数なら ぼかしの強さの倍率
      uniforms.uAO.value = ao ? (o.aoStrength ?? 0.7) : 0;
      uniforms.uNear.value = camera.near; uniforms.uFar.value = camera.far;
      uniforms.uExposure.value = renderer.toneMappingExposure;
      uniforms.uTime.value = (uniforms.uTime.value + 1.618) % 100;
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      uH.tColor.value = rt.texture;                 // 横
      quad.material = matH;
      renderer.setRenderTarget(rt2);
      renderer.render(qScene, qCam);
      renderer.setRenderTarget(null);               // 縦 + AO + 仕上げ
      uniforms.tColor.value = rt2.texture;
      uniforms.tDepth.value = rt.depthTexture;
      quad.material = ao ? matVAO : matV;
      renderer.render(qScene, qCam);
    },
    dispose() { rt?.dispose(); rt2?.dispose(); geo.dispose(); matH.dispose(); matV.dispose(); matVAO.dispose(); },
  };
}
