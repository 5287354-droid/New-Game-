// 毎画素の手続きノイズの代わりになる、始めに 1 回だけ作るタイル状のテクスチャ。
//   uNLat 256² … 格子の乱数 4 本。vnoise は 1 回読むだけ(元の 4 回の hash + mix と同じ形)
//   uNFbm 512² … 4 段の fbm(32 で一周)
//   uNCob 512² … 丸石: rg = 中心からのずれ, b = 境目までの距離, a = 石ごとの乱数(16 で一周)
import * as THREE from '../../vendor/three.min.js';

function tex(data, n, format = THREE.RGBAFormat) {
  const t = new THREE.DataTexture(data, n, n, format, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
let cache = null;
export function noiseUniforms() {
  if (cache) return cache;
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const lat = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < lat.length; i++) lat[i] = rnd() * 256;

  const N = 512;
  const fbm = new Uint8Array(N * N);
  const layers = [[32, 0.5], [64, 0.25], [128, 0.125], [256, 0.0625]];   // [一周の格子数, 振幅]
  for (const [P, a] of layers) {
    const g = new Float32Array(P * P); for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let j = 0, o = 0; j < N; j++) {
      const y = (j + 0.5) / N * P, y0 = y | 0, y1 = (y0 + 1) % P; let fy = y - y0; fy = fy * fy * (3 - 2 * fy);
      for (let i = 0; i < N; i++, o++) {
        const x = (i + 0.5) / N * P, x0 = x | 0, x1 = (x0 + 1) % P; let fx = x - x0; fx = fx * fx * (3 - 2 * fx);
        const u = g[y0 * P + x0] + (g[y0 * P + x1] - g[y0 * P + x0]) * fx;
        const v = g[y1 * P + x0] + (g[y1 * P + x1] - g[y1 * P + x0]) * fx;
        fbm[o] += Math.round((u + (v - u) * fy) * a * 255);
      }
    }
  }

  const C = 16, pt = new Float32Array(C * C * 3);
  for (let i = 0; i < C * C; i++) pt.set([rnd() * 0.75 + 0.12, rnd() * 0.75 + 0.12, rnd()], i * 3);
  const cob = new Uint8Array(N * N * 4);
  for (let j = 0, o = 0; j < N; j++) {
    const y = (j + 0.5) / N * C, iy = y | 0, fy = y - iy;
    for (let i = 0; i < N; i++, o += 4) {
      const x = (i + 0.5) / N * C, ix = x | 0, fx = x - ix;
      let a = 81, b = 81, bx = 0, by = 0, id = 0;
      for (let gy = -1; gy <= 1; gy++) for (let gx = -1; gx <= 1; gx++) {
        const k = (((iy + gy + C) % C) * C + ((ix + gx + C) % C)) * 3;
        const rx = gx + pt[k] - fx, ry = gy + pt[k + 1] - fy, d = rx * rx + ry * ry;
        if (d < a) { b = a; a = d; bx = -rx; by = -ry; id = pt[k + 2]; } else if (d < b) b = d;
      }
      cob[o] = (bx * 0.5 + 0.5) * 255; cob[o + 1] = (by * 0.5 + 0.5) * 255;
      cob[o + 2] = Math.min(1, Math.sqrt(b) - Math.sqrt(a)) * 255; cob[o + 3] = id * 255;
    }
  }
  cache = { uNLat: { value: tex(lat, 256) }, uNFbm: { value: tex(fbm, N, THREE.RedFormat) }, uNCob: { value: tex(cob, N) } };
  return cache;
}

export const NOISE_TEX = /* glsl */`
uniform sampler2D uNLat, uNFbm, uNCob;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec4 vnoise4(vec2 p){ vec2 i=floor(p), f=p-i; return textureLod(uNLat, (i + f*f*(3.0-2.0*f) + 0.5)/256.0, 0.0); }
float vnoise(vec2 p){ return vnoise4(p).r; }
float fbm(vec2 p){ return textureLod(uNFbm, p/32.0, 0.0).r; }
vec4 cobble(vec2 p){ vec4 t = textureLod(uNCob, p/16.0, 0.0); return vec4(t.rg*2.0-1.0, t.b, t.a); }
`;
