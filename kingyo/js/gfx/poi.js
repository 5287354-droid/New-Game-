// ポイ。輪(半径 1)・持ち手・和紙。水面で切って、下は屈折する側・上はそのまま描く。
import * as THREE from '../../vendor/three.min.js';
import { NOISE } from './glsl.js';
import { createTear, makeTearUniforms } from './tear.js';
import { createArm, guestYaw, OWN, OWN_GLSL } from './guest.js';

const col = (h) => new THREE.Color(h);
const PAPER_R = 0.95;
export const PAPER_TYPES = ['nami', 'atsu', 'usu'];          // 並・厚紙・薄紙
// ポイ 8 本(設計 34 章)。番号はシェーダーの uKind
export const POI_KINDS = ['momo', 'take', 'ai', 'suzu', 'hotaru', 'oban', 'kitsune', 'niji'];
export const PAPER_FRAME = { atsu: 0xc87a1c, usu: 0xffb4cc };  // 並は createPoi に渡した色
const FISH_MAX = 8;                                          // 紙に影が映る数
const DEEP = -1.93;                                          // 自分のポイが沈む深さ(底の少し上)。魚はいつも紙の上
const POI_Y = -0.255;                                        // 当たりの面(core の tuning.view.poiY と同じ)

export const LOOK = { value: new THREE.Vector3(1, 1, 1) };     // x: 紙の濃さ, y: 粉と光の筋, z: 輪の透け
const LOOKS = [new THREE.Vector3(1.6, 0.4, 0.55), new THREE.Vector3(1.05, 1, 1), new THREE.Vector3(0.50, 1.8, 1.15)];
export const GLARE = { value: 0 };   // 底の明るさ(0 暗い〜1 明るい)。明るい底では紙の白と光を控えて、底を透かす
export function setPoiLook(level) { LOOK.value.copy(LOOKS[Math.max(0, Math.min(2, level | 0))]); }

// 和紙の繊維。R: こうぞの長い繊維(太さがゆらぎ、ゆるく曲がり、ところどころ束)、G: 短く細い繊維
let washiTex = null;
function washi() {
  if (washiTex) return washiTex;
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.globalCompositeOperation = 'lighter';
  let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const stroke = (rgb, len, w0, alpha, x, y, a, bend) => {
    const bx = x + Math.cos(a) * len * 0.33, by = y + Math.sin(a) * len * 0.33;
    const c1x = bx - Math.sin(a) * bend, c1y = by + Math.cos(a) * bend;
    const c2x = x + Math.cos(a) * len * 0.66 + Math.sin(a) * bend * 0.6, c2y = y + Math.sin(a) * len * 0.66 - Math.cos(a) * bend * 0.6;
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    const at = (t, p0, p1, p2, p3) => (1-t)**3*p0 + 3*(1-t)**2*t*p1 + 3*(1-t)*t*t*p2 + t**3*p3;
    // 1 本は塗りつぶした細長い形にする(短い線をつなぐと、継ぎ目が数珠や羽根に見える)
    const L = [], R = [], ph = rnd() * 6.28;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, qx = at(t, x, c1x, c2x, ex), qy = at(t, y, c1y, c2y, ey);
      const dx = at(Math.min(1, t + 0.02), x, c1x, c2x, ex) - at(Math.max(0, t - 0.02), x, c1x, c2x, ex);
      const dy = at(Math.min(1, t + 0.02), y, c1y, c2y, ey) - at(Math.max(0, t - 0.02), y, c1y, c2y, ey);
      const n = 0.5 * w0 * Math.sin(Math.PI * t) ** 0.7 * (1 + 0.28 * Math.sin(ph + t * 11)) / (Math.hypot(dx, dy) || 1);
      L.push([qx - dy * n, qy + dx * n]); R.push([qx + dy * n, qy - dx * n]);
    }
    g.fillStyle = `rgba(${rgb},${alpha})`; g.beginPath();
    for (const [px, py] of L.concat(R.reverse())) g.lineTo(px, py);
    g.closePath(); g.fill();
  };
  for (let i = 0; i < 56; i++) {
    const x = rnd() * N, y = rnd() * N, a = rnd() * Math.PI * 2, len = 130 + rnd() * 140, bend = (rnd() < 0.5 ? -1 : 1) * (18 + rnd() * 42);
    const bundle = rnd() < 0.10 ? 2 : 1;
    for (let k = 0; k < bundle; k++) stroke('255,0,0', len * (0.85 + 0.15 * rnd()), 2.6 + rnd() * 4.0, 0.24 + rnd() * 0.42, x - Math.sin(a) * 4 * k, y + Math.cos(a) * 4 * k, a, bend);
  }
  for (let i = 0; i < 700; i++) stroke('0,255,0', 10 + rnd() * 30, 1.4 + rnd() * 1.6, 0.2 + rnd() * 0.4, rnd() * N, rnd() * N, rnd() * Math.PI * 2, (rnd() - 0.5) * 12);
  // B: すきむらと光むら(端がつながる雲)。シェーダーで fbm を重ねる代わりに読む
  const img = g.getImageData(0, 0, N, N), lat = [12, 24, 48].map((m) => ({ m, v: Float32Array.from({ length: m * m }, rnd) }));
  const ease = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let sum = 0, amp = 0.571;
    for (const { m, v } of lat) {
      const fx = x / N * m, fy = y / N * m, ix = fx | 0, iy = fy | 0, tx = ease(fx - ix), ty = ease(fy - iy), jx = (ix + 1) % m, jy = (iy + 1) % m;
      const a = v[iy * m + ix] + (v[iy * m + jx] - v[iy * m + ix]) * tx, b = v[jy * m + ix] + (v[jy * m + jx] - v[jy * m + ix]) * tx;
      sum += (a + (b - a) * ty) * amp; amp *= 0.5;
    }
    img.data[(y * N + x) * 4 + 2] = Math.round(sum * 255);
  }
  g.putImageData(img, 0, 0);
  washiTex = new THREE.CanvasTexture(cv);
  washiTex.colorSpace = THREE.NoColorSpace; washiTex.wrapS = washiTex.wrapT = THREE.RepeatWrapping; washiTex.minFilter = THREE.LinearMipmapNearestFilter;
  return washiTex;
}

export function createPoi(theme, shared, color, opts = {}) {
  const STYLE = theme.style === 'real' ? 0 : theme.style === 'print' ? 1 : 2;
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const U = {
    uTime: shared.uTime, uWet: { value: 0 }, uWear: { value: 0 }, uBroken: { value: 0 }, uMoon: { value: 0 }, uSeed: { value: 3.7 },
    uColor: { value: col(color) }, uInk: { value: col(theme.ink ?? 0x1d1a1f) }, uKey: { value: col(theme.key.color) },
    uGold: { value: col(theme.fish.gold) }, uGoldL: { value: col(theme.fish.goldLight) },
    uWater: { value: col(theme.water.mid) },
    uDim: { value: opts.hand ? 0.74 : 1 }, uAlpha: { value: 1 },      // 客のポイは少し暗い
    uType: { value: 0 }, uLook: LOOK, uGlare: GLARE, uFine: { value: 1 }, uTravel: { value: 0 }, uFibre: { value: washi() }, uGlint: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },       // uTravel: 動いた道のり(光の筋と粉のきらめきが走る)
    // 紙に落ちる魚の影: (紙の上の位置 xy, 体の向き ÷ 体の半分の長さ zw)
    uFish: { value: Array.from({ length: FISH_MAX }, () => new THREE.Vector4()) }, uFishN: { value: 0 },
    uKind: { value: 0 }, uFill: { value: 0 },
  };
  // 自分のポイ(水の外)は、客のポイや神輿より手前に写るように奥行きを手前へずらす。
  // 水の中の側はずらさない(魚が必ず紙と輪の上を泳ぐ)。魚を乗せている間もずらさない
  const bias = { value: opts.hand ? 0 : 0.032 };
  const ownU = opts.hand ? OWN : { value: new THREE.Vector3() };       // 客だけが自分のポイの上で薄くなる
  const BIAS = 'gl_Position.z -= (uClip < -0.5 ? uBias : 0.0)*gl_Position.w;';
  const own = !opts.hand;
  const T = makeTearUniforms();
  Object.assign(U, T);

  const plasticFrag = /* glsl */`
    uniform float uClip, uMoon, uDim, uAlpha, uTime, uTravel, uGlare; uniform vec3 uColor, uKey, uInk, uGold, uLook; varying vec3 vW; varying vec3 vN;
    #ifdef RING
    varying float vS;          // 管の断面の向き: -1 内側、+1 外側
    #endif
    ${NOISE}
    ${OWN_GLSL}
    uniform float uKind, uFill; varying vec3 vL;
    // ---- 8 本の輪と柄。戻り値 a は透け具合 ----
    vec4 kindLook(vec3 N, vec3 V){
      int k = int(uKind + 0.5);
      vec3 L = normalize(vec3(-0.45,0.85,-0.30));
      float d = dot(N,L)*0.5+0.5, ndv = max(dot(N,V), 0.0);
      float nh = max(dot(N, normalize(V + normalize(vec3(-0.50,0.72,-0.48)))), 0.0);
      bool ring = length(vL.xz) < 1.10 && vL.y < 0.09 && vL.y > -0.09;
      float an = atan(vL.z, vL.x), rr = length(vL.xz) - 1.0;
      // along: 輪なら一周、柄なら手元への長さ。across: 断面の向き
      float along = ring ? an : vL.z*1.9, across = ring ? atan(vL.y, rr)/3.14159 : vL.x*5.0;
      vec3 c; float a = 1.0, gloss = 0.3, pw = 30.0, glow = 0.0;
      if(k == 1){                  // 青竹: 縦の繊維と節
        float fib = 0.5 + 0.5*sin(across*24.0 + sin(along*3.0)*1.5);
        c = mix(vec3(0.075,0.215,0.030), vec3(0.230,0.420,0.060), 0.35 + 0.35*fib + 0.3*sin(along*1.3 + 1.0));
        float nq = ring ? abs(fract(an/6.2832*5.0 + 0.11) - 0.5)*6.2832/5.0 : abs(fract(vL.z*1.25 + 0.2) - 0.5)/1.25;
        float node = 1.0 - smoothstep(0.015, 0.045, nq), lip = 1.0 - smoothstep(0.012, 0.026, abs(nq - 0.066));
        c = mix(c, vec3(0.055,0.090,0.012), node*0.85); c = mix(c, vec3(0.62,0.66,0.26), lip*0.8);
        gloss = 0.35; pw = 18.0;
      } else if(k == 2){           // 藍染: 鹿の子しぼりの藍の布を巻く
        vec2 g = vec2(along*(ring ? 6.0*6.0/6.2832*2.0 : 4.2), across*(ring ? 4.0 : 1.3));
        g.x += step(1.0, mod(g.y, 2.0))*0.5;
        vec2 f = fract(g) - 0.5; float q = max(abs(f.x + f.y), abs(f.x - f.y))*0.707;
        float kanoko = smoothstep(0.17, 0.22, q) * (1.0 - smoothstep(0.27, 0.34, q)) + (1.0 - smoothstep(0.04, 0.09, q));
        c = mix(vec3(0.006,0.028,0.165), vec3(0.62,0.70,0.82), clamp(kanoko, 0.0, 1.0));
        c *= 0.86 + 0.28*vnoise(vec2(along*9.0, across*7.0));
        gloss = 0.08; pw = 10.0;
      } else if(k == 3){           // 鈴: 深紅の漆に金の線
        c = vec3(0.30,0.012,0.006);
        float line = 1.0 - smoothstep(0.03, 0.07, abs(abs(across) - (ring ? 0.30 : 0.36)));
        c = mix(c, vec3(1.0,0.66,0.16), line*(ring ? 0.85 : 0.6));
        gloss = 1.0; pw = 70.0; glow = 0.12*line;
      } else if(k == 4){           // 蛍: ほのかに光るすりガラス
        float pulse = 0.72 + 0.28*sin(uTime*2.1 + along*2.0);
        float core = pow(ndv, 1.6);
        c = mix(vec3(0.020,0.22,0.035), vec3(0.62,0.92,0.10), core*core*pulse);
        glow = 0.22 + 0.30*pulse; a = 0.62 + 0.36*core; gloss = 0.6; pw = 50.0;
      } else if(k == 5){           // 大判: 朱漆を厚く塗り、金の覆輪
        c = vec3(0.56,0.050,0.006);
        float rim = ring ? 1.0 - smoothstep(0.035, 0.07, abs(abs(across) - 0.14)) : 1.0 - smoothstep(0.02,0.05, abs(fract(vL.z*1.6) - 0.5) - 0.02);
        if(!ring) rim *= step(1.7, vL.z);
        vec3 gold = vec3(1.0,0.64,0.10)*(0.75 + 0.5*vnoise(vec2(along*30.0, across*9.0)));
        c = mix(c, gold, rim); gloss = 1.1; pw = 60.0; glow = 0.16*rim;
      } else if(k == 6){           // 狐: 白木に朱の焔の紋
        float grain = vnoise(vec2(along*2.5, across*11.0));
        c = vec3(0.80,0.71,0.55)*(0.86 + 0.24*grain);
        float u = fract(along*(ring ? 8.0/6.2832 : 0.75) + 0.1);
        float tongue = 0.5 - abs(across)*(ring ? 1.0 : 0.6);
        float flame = smoothstep(0.0, 0.05, tongue*1.5 - u - 0.10*sin(across*11.0)) * step(0.02, u);
        if(!ring) flame = max(flame*step(1.4, vL.z), step(2.82, vL.z));
        c = mix(c, vec3(0.62,0.035,0.004), flame); gloss = 0.35; pw = 26.0;
      } else if(k == 7){           // 虹: ガラスの輪。5 つの色が順に満ちる
        float f = pow(1.0 - ndv, 1.6);
        float u = ring ? fract((an - 1.5708)/6.2832) : fract(vL.z*0.35);
        float seg = floor(u*5.0), edge = abs(fract(u*5.0) - 0.5);
        vec3 hue = 0.5 + 0.5*cos(6.2832*(seg/5.0*0.86 + vec3(0.0, 0.67, 0.33)));
        vec3 iri = 0.5 + 0.5*cos(6.2832*(an/6.2832*2.0 + ndv*1.2 + uTime*0.08 + vec3(0.0, 0.67, 0.33)));
        float on = ring ? step(seg + 0.5, uFill) : 0.0;
        c = mix(vec3(0.62,0.78,0.92)*0.75 + iri*f*0.8, hue*hue*1.25, on*0.92);
        a = mix(0.20 + 0.65*f, 0.96, on);
        glow = on*(0.30 + 0.12*sin(uTime*3.0 + seg));
        float joint = ring ? smoothstep(0.455, 0.49, edge) : 0.0;
        c = mix(c, vec3(1.0,0.80,0.34), joint); a = max(a, joint*0.95);
        gloss = 1.2; pw = 80.0;
      } else if(k == 8){           // 金の鈴
        c = vec3(0.86,0.52,0.06)*(0.85 + 0.3*vnoise(vL.xz*30.0));
        gloss = 1.6; pw = 30.0; glow = 0.14;
      } else {                     // 青い鬼火
        float f = pow(ndv, 1.4);
        c = mix(vec3(0.004,0.05,0.60), vec3(0.10,0.55,1.0), f);
        glow = 0.55; a = 0.35 + 0.6*f; gloss = 0.0;
      }
      vec3 o = c*(0.20 + 0.85*d*d) + c*glow;
      o += (k == 8 || k == 5 ? vec3(1.0,0.82,0.45) : vec3(1.0,0.97,0.92)) * (smoothstep(0.965, 0.995, nh)*gloss + pow(nh, pw)*0.22*gloss);
      o += c*pow(1.0 - ndv, 3.0)*0.35;
      return vec4(o, clamp(a, 0.0, 1.0));
    }
    void main(){
      if(uClip > 0.5 && vW.y > 0.0) discard;
      if(uClip < -0.5 && vW.y < 0.0) discard;
      vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
      if(uKind > 0.5){
        vec4 lk = kindLook(N, V);
        gl_FragColor = vec4(mix(lk.rgb, lk.rgb*uGold*1.3, uMoon*0.7)*uDim, uAlpha*lk.a*(uClip < -0.5 ? ownMask() : 1.0));
        return;
      }
      vec3 base = mix(uColor, uGold, uMoon);
      vec3 L = normalize(vec3(0.35,1.0,-0.45));
      float d = dot(N,L)*0.5+0.5;
    #if STYLE == 1
      vec3 c = base * mix(0.62, 1.0, step(0.72, d));
      c = mix(c, vec3(1.0,0.93,0.78), step(0.975, dot(N, normalize(vec3(-0.45,1.0,-0.35)))));
    #else
      float fres = 1.0 - abs(dot(N,V));
      float k = uLook.z;
      // 中は明るく澄み、ふちに光が回る
      vec3 candy = mix(base, vec3(1.0,0.82,0.62), 0.14*k);
      vec3 c = base * (0.24 + 0.70*d*d);
      c = mix(c, candy*1.08, (1.0 - fres)*0.34*k);
      c += mix(base, vec3(1.0), 0.35) * smoothstep(0.55, 0.98, fres) * (0.14 + 0.22*k);
      // 通り抜けた光: 灯りと反対の側(右下)が内側から温かく灯る
      float thr = pow(max(dot(N, normalize(vec3(0.55, 0.45, 0.70))), 0.0), 5.0);
      c += (base*0.9 + vec3(0.30,0.20,0.08)) * thr * 0.55 * k;
      // 左上の鋭いハイライトと、その下の細い映り込み
      vec3 H = normalize(V + normalize(vec3(-0.50,0.72,-0.48)));
      float nh = max(dot(N,H),0.0);
      c += vec3(1.0,0.97,0.92) * (smoothstep(0.975, 0.995, nh)*1.0 + pow(nh, 30.0)*0.14);
      c += uKey * pow(max(dot(N, normalize(vec3(-0.5,0.55,0.68))),0.0), 40.0)*0.35;
      // 動かすと光が走る
      c += vec3(1.0,0.92,0.80) * pow(0.5+0.5*sin((vW.x + vW.z*0.7)*3.2 - uTravel*3.0 - uTime*0.7), 14.0) * 0.28 * uLook.y;
    #endif
    #if STYLE == 1
      float al = 1.0;
    #else
      float al = 1.0 - 0.14*clamp(k, 0.0, 1.2);
    #ifdef RING
      // 飴細工の輪: 胴は向こうが透け、内側の縁が明るく光り、外側は濃い
      float ndv = max(dot(N,V), 0.0);
      vec3 body = mix(base, vec3(1.0, 0.80, 0.62), 0.08) * (0.72 + 0.40*d);
      body += (base*0.7 + vec3(0.34,0.24,0.10)) * thr * 0.8;
      float outer = smoothstep(-0.05, 0.50, vS);
      float inn = exp(-pow((vS + 0.62)/0.18, 2.0));
      c = mix(body, base*base*0.35 + base*(0.30 + 0.45*d), outer);
      al = mix(0.44 + 0.16*uGlare, 0.98, outer);
      c = mix(c, mix(base, vec3(1.0, 0.97, 0.93), 0.78)*1.08, inn);
      al = max(al, inn*0.90);
      float spec = smoothstep(0.970, 0.995, nh) + pow(nh, 26.0)*0.16;
      c += vec3(1.0,0.97,0.92) * spec; al = max(al, clamp(spec, 0.0, 1.0));
      float run = pow(0.5+0.5*sin((vW.x + vW.z*0.7)*3.2 - uTravel*3.0 - uTime*0.7), 14.0) * uLook.y;
      c += vec3(1.0,0.92,0.80) * run*0.30; al = max(al, clamp(run*0.45, 0.0, 0.9));
      al = mix(1.0, al, clamp(k, 0.0, 1.15));
      // 輪郭の 1 画素はなめらかに
      al *= smoothstep(0.0, clamp(fwidth(ndv)*1.7, 0.04, 0.75), ndv);
    #endif
    #endif
      gl_FragColor = vec4(c*uDim, uAlpha*al*(uClip < -0.5 ? ownMask() : 1.0));
    }`;

  const paperFrag = /* glsl */`
    uniform float uTime, uWet, uWear, uBroken, uMoon, uSeed, uClip, uDim, uAlpha, uType; uniform vec4 uGlint[5]; uniform vec3 uColor, uInk, uGold, uGoldL, uWater, uKey;
    uniform vec4 uFish[${FISH_MAX}]; uniform int uFishN; uniform float uSag, uKind; uniform vec2 uSagAt;
    varying vec2 vP; varying vec3 vW; varying float vH; varying float vO;
    ${NOISE}
    ${OWN_GLSL}
    uniform float uTear; uniform vec2 uFib; uniform vec3 uLook; uniform float uTravel, uFine, uGlare; uniform sampler2D uFibre;
    #ifdef TORN
    varying vec3 vT;            // 残りの量(0 より大で紙)、舌の折れ角、根元から先への長さ
    #endif
    // 雲の値ノイズ(fbm の代わりに、焼いた模様の B を読む。目盛りは fbm と同じ)
    float tn(vec2 q){ return texture2D(uFibre, q/12.0).b*0.9375; }
    float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d*clamp(dot(p - a, d)/dot(d, d), 0.0, 1.0)); }
    void main(){
      if(uClip > 0.5 && vW.y > 0.0) discard;
      if(uClip < -0.5 && (vW.y < 0.0 || vO < 0.004)) discard;
      vec2 p = vP;                       // 半径 1 の中の位置
      float r = length(p);
      if(r > 1.0) discard;
      float aa = fwidth(p.x)*1.2;

      // ---- 破れ穴 ----  ふちはやわらかくほつれる(1 画素のぎざぎざは出さない)
      float holeEdge = 10.0, cover = 1.0, fringe = 0.0;
    #ifdef TORN
      {
        vec2 fc = vec2(dot(p, uFib), dot(p, vec2(-uFib.y, uFib.x)));
        float e = vT.x;
        // 裂け口は大小にうねる: なめらかな所と、ほつれて引きちぎれた所
        float rough = smoothstep(0.35, 0.65, vnoise(p*3.3 + uSeed*3.0));
        e += ((vnoise(fc*vec2(6.0, 11.0) + uSeed) - 0.5)*(0.035 + 0.075*rough) + (vnoise(fc*vec2(17.0, 34.0)) - 0.5)*0.026*rough + (vnoise(p*40.0) - 0.5)*0.006) * smoothstep(-0.09, 0.02, e);
        float soft = max(fwidth(vT.x), 0.008);
        cover = smoothstep(-soft, soft, e);
        if(e < 0.0){
          float h = vnoise(fc*vec2(13.0, 46.0) + uSeed)*0.65 + vnoise(mat2(0.8,0.6,-0.6,0.8)*p*vec2(40.0,15.0))*0.45;
          fringe = 0.68*smoothstep(-0.060, 0.0, e)*smoothstep(0.40, 0.76, h);
        }
        if(cover < 0.01 && fringe < 0.02) discard;
        holeEdge = e;
      }
    #endif
      float wet = clamp(uWet, 0.0, 1.0);
      // 濡れすぎの紙には、小さなほつれ穴があく(あぶない合図)
      float pin = 10.0, pinW = 0.0;
      if(wet > 0.70){
        float k = smoothstep(0.70, 1.0, wet);
        float n = tn(p*4.6 + uSeed*2.0);
        pin = (0.30 + 0.0*k) - n + (1.0-k)*0.10;
        pin = n - mix(0.20, 0.27, k);
        pinW = max(fwidth(pin), 0.006);
        if(pin < -pinW) discard;
      }

      // ---- しわ ----  濡れた和紙の、広くやわらかい起伏(細い線は「ひび」に見えるので引かない)
      float ang = atan(p.y,p.x);
      float relief = 0.0;
      if(wet > 0.11){
        vec2 wq = p*vec2(2.4, 3.6) + uSeed + p.yx*p.x*1.3;
        relief = (tn(wq + vec2(0.16, 0.20)) - tn(wq)) * smoothstep(0.10, 0.80, wet);
      }
      // 長い繊維(こうぞ)と細かい繊維: 焼いた模様を、ポイごとに向きを変えて貼る
      float cs = cos(uSeed*1.7), sn = sin(uSeed*1.7);
      vec2 fib = texture2D(uFibre, mat2(cs, sn, -sn, cs)*p*0.47 + 0.5 + uSeed*0.13).rg;
      float fiber = 0.12 + fib.g*0.55;
      // ---- 濡れじみ ----
      float n = 0.0;
      if(wet >= 0.04) n = tn(p*1.9 + uSeed)*0.78 + tn(p*5.5 - uSeed)*0.22;
      n += 0.10*r + (fiber - 0.22)*0.12;          // ふちから染みる。縁は繊維でけば立つ
      float th = 0.99 - wet*0.90;                    // 濡れるほど下がる
      float soak = smoothstep(th - 0.055, th + 0.055, n) * step(0.04, wet);
      float tide = exp(-pow((n - th)/0.045, 2.0)) * step(0.04, wet) * (1.0 - smoothstep(0.85, 1.0, wet));


      vec3 dry = vec3(1.04, 0.950, 0.835) * (0.96 + 0.08*fiber);
      float strand = clamp(fib.r*1.15 + fib.g*0.45, 0.0, 1.0);
      float cloud = tn(p*3.0 + uSeed);              // すきむら
      dry *= 0.95 + 0.09*cloud;
      // 薄い和紙: 明るい底はよく透け、暗い底では灯りを受けた紙に見える
      float dryA = (mix(0.20, 0.17, uGlare) + 0.10*(cloud-0.5)) * uLook.x;
      float warm = smoothstep(0.62, 0.93, r);      // 縁の近くは温かい白が残る(紙だと分かる)
      if(uType > 1.5){            // 薄紙: ほんのり桜色に透ける
        dry = mix(dry, vec3(1.00,0.80,0.83) * (0.97 + 0.10*fiber), 0.75); dryA -= 0.08;
      } else if(uType > 0.5){     // 厚紙: 生成りの二重。粗い繊維の織り目
        float weave = vnoise(vec2(p.x*34.0, p.y*7.0))*0.5 + vnoise(vec2(p.x*7.0, p.y*34.0))*0.5;
        dry = vec3(1.00,0.87,0.60) * (0.84 + 0.30*weave) * (0.95 + 0.10*fiber); dryA += 0.20;
      }
    #if STYLE == 2
      dry = vec3(0.95,0.96,0.95) * (0.95 + 0.14*fiber);
    #endif
      dry = mix(dry, vec3(1.08,1.03,0.92), strand*0.75); dryA = clamp(dryA + strand*0.34 + warm*0.22, 0.0, 0.95);
      dry = mix(dry, vec3(1.08,0.94,0.74), warm*0.45);
      vec3 damp = mix(uWater, vec3(0.74,0.74,0.70), 0.60) * (0.82+0.40*fiber + 0.45*strand);
      // 濡れた所は乾いた所よりさらに透ける
      float dampA = mix(0.07, 0.05, wet) * uLook.x + (uType > 1.5 ? -0.03 : uType*0.12);
      damp *= 1.0 - 0.25*smoothstep(0.6,0.95,wet)*smoothstep(0.35,0.7,tn(p*3.1+uSeed+3.0));
      vec3 c = mix(dry, damp, soak);
      float a = mix(dryA, dampA, soak);
      // しみの縁はほんのり濃い
      c = mix(c, vec3(0.20,0.27,0.27), tide*0.50);
      a = max(a, tide*0.52);
      // つや: 濡れた面が灯りを返す(じみのふちの内側と、ゆっくり動く照り)
      float gl = 0.0;
      gl = smoothstep(0.54, 0.72, tn(p*2.4 + vec2(uTime*0.10 + uTravel*0.5, -uTime*0.07) + uSeed*5.0)) * soak;
      float lip = exp(-pow((n - th - 0.070)/0.022, 2.0)) * step(0.04, wet) * (1.0 - smoothstep(0.88, 1.0, wet));
      c = mix(c, vec3(1.02,1.05,1.04), clamp(gl*0.75 + lip*0.65, 0.0, 1.0));
      a = max(a, gl*0.44 + lip*0.40);
      c *= 1.0 + clamp(relief*2.6, -0.24, 0.24);
      // 破れたあとの紙は、水を吸ってよれた和紙
      if(uTear > 0.5){
        float mott = tn(p*3.6 + uSeed*3.0);
        c = mix(c, vec3(0.76,0.70,0.59)*(0.80 + 0.42*mott) + 0.10*fiber, 0.55);
        a = max(a, 0.60 + 0.20*mott + 0.12*fiber);
      }
      // 輪に貼った所は白く残る
      float glue = smoothstep(0.91, 0.955, r/1.0);
      c = mix(c, dry*0.92, glue*0.6); a = max(a, glue*0.55);
      if(uType > 0.5 && uType < 1.5){      // 厚紙は二重: 内側にもう 1 枚のふちと、とじ目
        float in2 = exp(-pow((r - 0.775)/0.022, 2.0));
        float stitch = step(0.45, fract(ang*5.0)) * exp(-pow((r - 0.835)/0.016, 2.0));
        c = mix(c, vec3(0.99,0.90,0.66), in2); a = max(a, in2*0.85);
        c = mix(c, vec3(0.45,0.20,0.04), stitch); a = max(a, stitch*0.9);
      }
    #if STYLE == 1
      c *= vec3(0.99,0.97,0.91);
      float edgeInk = exp(-pow((n-th)/0.012, 2.0)) * step(0.04,wet) * (1.0-smoothstep(0.85,1.0,wet));
      c = mix(c, uInk, edgeInk*0.6); a = max(a, edgeInk*0.7);
    #endif

      // ---- 灯りを受けた紙: やわらかい光と、真珠のつや ----
      {
        float lamp = exp(-dot(p - vec2(-0.30,-0.34), p - vec2(-0.30,-0.34))*2.2);
        float see = 1.0 - 0.45*soak;
        c += vec3(0.075,0.052,0.020) * lamp * (1.0 - 0.75*uGlare) * see;
        // 水ごしにゆれる、ぼんやりした明るみ
        vec2 w1 = mat2(0.80,0.60,-0.60,0.80)*p*2.2 + vec2(uTime*0.16, -uTime*0.11);
        float soft = 0.0;
        if(wet < 0.5) soft = smoothstep(0.47, 0.72, tn(w1))*(1.0 - smoothstep(0.3, 0.5, wet));   // 濡れた紙では省く(重さのため)
        c += vec3(0.075,0.065,0.040) * soft * (1.0 - 0.7*uGlare) * see;
        // 桃・水色・金の、淡い虹の帯。動かすと紙の上をすべる
        float warp = cloud*0.9;
        float hue = fract(dot(p, vec2(0.62, 0.78))*0.55 + warp*0.5 + uTravel*0.45 + uTime*0.06);
        vec3 pearl = vec3(0.82,0.80,0.66) + vec3(0.20,0.18,0.34)*cos(6.2832*(hue + vec3(0.0, 0.62, 0.30)));   // 桃 → 水色 → 金
        float band = 0.5 + 0.5*sin(dot(p, vec2(0.80, 0.50))*3.4 + warp*2.0 - uTravel*2.6 - uTime*0.45);
        float pw = (0.12 + 0.88*band*band) * 0.52 * uLook.y * see * (0.4 + 0.6*uFine);
        c = mix(c, pearl * (1.0 - 0.06*uGlare), clamp(pw, 0.0, 0.72));
        a = clamp(a + pw*0.10, 0.0, 1.0);
        // 紙の張りのつや
        float sheen = exp(-pow((dot(p, vec2(0.78, 0.62)) + 0.55 - 0.25*sin(uTravel*1.7 + uTime*0.3))/0.20, 2.0)) * (1.0 - 0.8*uGlare);
        c += vec3(0.05,0.045,0.035) * sheen; a = clamp(a + 0.05*sheen, 0.0, 1.0);
        c *= mix(vec3(1.0), vec3(0.93,0.915,0.88), uGlare);
      }

      // ---- たわみとのび ----  重い所が下へくぼみ、紙がのびて薄くなる
      if(uSag > 0.001){
        vec2 q = p - uSagAt;
        float fall = max(1.0 - dot(p,p), 0.0);
        float g = uSag * exp(-dot(q,q)/(0.09 + 0.09*uSag)) * smoothstep(0.0, 0.35, fall);
        float sh = dot(q, vec2(0.62, 0.78)) * g * 6.0;                    // くぼみ: 手前の斜面は明るく、奥は影
        a *= 1.0 - 0.30*g*g;
        c *= 1.0 + clamp(sh, -0.42, 0.45) - 0.22*g*g;
        float lip = exp(-pow((length(q) - 0.40)/0.09, 2.0))*uSag*smoothstep(0.0, 0.35, fall);
        c *= 1.0 + 0.30*lip*clamp(dot(normalize(q + 0.001), vec2(0.62, 0.78)), -1.0, 1.0);
        // 張った紙のすじ: くぼみから輪へ、幅のある明暗が放射状に走る(重いほど強く、本数も見える)
        float an = atan(q.y, q.x), d = length(q);
        vec2 ring = vec2(cos(an), sin(an));
        float st = vnoise(ring*5.5 + uSeed + vnoise(q*4.0)*0.5) - 0.5 + (vnoise(ring*13.0 + 7.0) - 0.5)*0.55;
        float reach = smoothstep(0.08, 0.30, d) * (1.0 - smoothstep(0.92, 1.0, length(p)));
        float s2 = smoothstep(0.08, 0.42, abs(st)) * sign(st) * reach * smoothstep(0.03, 0.55, uSag);
        c *= 1.0 + s2*0.24;
        a = clamp(a + max(s2, 0.0)*0.10, 0.0, 1.0);
      }

    #ifndef TORN
      // ---- 傷み(すくった重さの分。乾かない)----  濡れの透けとは別に、たわみ・張りすじ・縁のほつれで見せる
      if(uWear > 0.02){
        float wk = clamp(uWear/0.8, 0.0, 1.0);                 // 芯は 0.8 で使い切り
        float danger = smoothstep(0.70, 0.84, wk);             // 次で終わり
        // たわんだ紙の陰: 中ほどが沈み、手前の斜面が明るい
        float bowl = max(1.0 - r*r, 0.0);
        c *= 1.0 + dot(p, vec2(0.62, 0.78))*bowl*0.30*wk - 0.10*bowl*bowl*wk;
        // 細かい張りすじ: 中ほどから輪へ走る
        vec2 dir = p/max(r, 0.001);
        float s1 = vnoise(dir*13.0 + uSeed + vnoise(p*5.0)*0.7), s2 = vnoise(dir*23.0 - uSeed);
        float reach = smoothstep(0.16, 0.45, r)*(1.0 - smoothstep(0.90, 0.99, r));
        float on = smoothstep(0.08, 0.35, wk);
        float line = (1.0 - smoothstep(0.0, 0.085, abs(s1 - 0.5)))*reach*on*smoothstep(0.62 - 0.55*wk, 0.90 - 0.55*wk, s2 + 0.25*r);
        float shade = (1.0 - smoothstep(0.0, 0.085, abs(s1 - 0.62)))*reach*on*wk;
        c = mix(c, vec3(1.06,1.05,0.98), line*0.75); a = max(a, line*(0.35 + 0.40*wk));
        c *= 1.0 - 0.24*shade; a = max(a, shade*0.34);
        // 縁のほつれ: 輪ぎわの紙が毛羽立って浮き、すき間があく
        float rim = smoothstep(0.80 - 0.07*wk, 0.90, r);
        float fz = vnoise(vec2(ang*14.0 + uSeed*3.0, r*9.0)), loose = smoothstep(0.90 - 0.42*wk, 0.96 - 0.42*wk, vnoise(vec2(ang*4.2 + uSeed*5.0, r*3.0)));
        float gap = rim*loose*smoothstep(0.30, 0.55, fz)*on;
        float hairs = rim*loose*on*(1.0 - smoothstep(0.0, 0.09, abs(vnoise(vec2(ang*30.0 + uSeed, r*5.0)) - 0.5)));
        a *= 1.0 - 0.88*gap;
        c = mix(c, vec3(1.08,1.04,0.94), hairs); a = max(a, hairs*0.85);
        // 次で終わり: 輪ぎわから裂け目が口を開け、白くささくれる
        if(danger > 0.0){
          for(int i=0;i<3;i++){
            float fi = float(i);
            float a0 = uSeed*2.3 + fi*2.2 + 0.5*sin(uSeed*5.0 + fi*3.0);
            float da = atan(sin(ang - a0), cos(ang - a0));
            float len = (i == 0 ? 0.50 : 0.30)*danger;
            float u = clamp((r - (0.99 - len))/len, 0.0, 1.0);           // 0 = 裂け目の先、1 = 輪ぎわ
            float jag = (vnoise(vec2(r*17.0, fi*7.0 + uSeed)) - 0.5)*0.09 + (vnoise(vec2(r*43.0, fi)) - 0.5)*0.03;
            float e = abs(da*r + jag*(1.0 - 0.3*u)) - 0.085*u*danger;
            float in_ = step(0.99 - len, r)*(1.0 - smoothstep(0.955, 0.985, r));
            float hole = (1.0 - smoothstep(-0.008, 0.008, e))*in_;
            float lipW = (1.0 - smoothstep(0.012, 0.040, abs(e - 0.018)))*in_;
            float lipD = (1.0 - smoothstep(0.010, 0.035, abs(e - 0.065)))*in_*u;
            c = mix(c, vec3(1.10,1.07,0.98), lipW); a = max(a, lipW*0.95);
            c = mix(c, vec3(0.30,0.20,0.14), lipD*0.75); a = max(a, lipD*0.70);
            a *= 1.0 - hole*0.97;
          }
        }
      }
    #endif

      // ほつれ穴のまわりは、繊維が薄く白く残る
      if(pin < 0.075){ float e = 1.0 - smoothstep(0.0, 0.075, pin); c = mix(c, vec3(1.0,1.02,0.98), e*0.8); a = max(a, e*0.72); }   // 穴のふちは白く光る(透けた紙でも見える)
      if(pinW > 0.0){ float e = exp(-pow((pin - 0.09)/max(0.028, pinW*1.3), 2.0)); c = mix(c, vec3(0.12,0.22,0.26), e*0.70); a = max(a, e*0.55); }      // その外は濃い(明るい底でも見える)
      if(holeEdge < 0.09){       // 破れ目: ほぐれて白っぽく薄くなる
        float t = 1.0 - smoothstep(0.0, 0.030 + 0.060*vnoise(p*9.0), holeEdge);
        c = mix(c, vec3(0.86,0.84,0.76)*(0.82 + 0.4*fiber), t*0.70);
        a = mix(a, a*(0.70 + 0.30*fiber), t);
      }
      // ---- 繊維に混じる細かい金銀の粒。一度に光るのは 1〜2 割 ----
      {
        vec2 g = p*6.0 + uSeed*3.0, id = floor(g);
        float h = hash12(id);
        if(h < (0.30 + 0.30*uLook.y + 0.10*uMoon)*uFine){
          vec2 q = fract(g) - 0.5 - (vec2(hash12(id + 7.0), hash12(id + 19.0)) - 0.5)*0.60;
          float tw = smoothstep(0.78, 0.97, sin(uTime*(1.3 + 2.2*hash12(id + 3.0)) + hash12(id + 5.0)*40.0 + uTravel*7.0));
          float big = hash12(id + 29.0);
          float rad = (0.075 + 0.085*big*big + 0.030*tw) * (0.80 + 0.20*uLook.y);
          float soft = fwidth(p.x)*6.0*0.6;
          float dot_ = 1.0 - smoothstep(rad - soft, rad + soft, length(q));
          bool gold = hash12(id + 11.0) < 0.62;
          vec3 metal = gold ? mix(vec3(0.76,0.48,0.06), vec3(1.30,1.04,0.40), tw) : mix(vec3(0.48,0.56,0.76), vec3(1.22,1.28,1.45), tw);
          float m = dot_ * (0.82 + 0.18*tw);
          c = mix(c, metal, m); a = max(a, m*0.92);
        }
      }
      // ---- きらっ: 3〜5 個だけが、やわらかい十字ににじんで光って消える ----
      if(uFine > 0.5){
        for(int i=0;i<5;i++){
          vec4 gn = uGlint[i];                       // 位置 xy、明るさ z、大きさ w
          if(gn.z <= 0.0) continue;
          vec2 aq = abs(p - gn.xy)/gn.w;
          if(max(aq.x, aq.y) > 0.45) continue;
          float env = gn.z;
          float arm = exp(-aq.x*aq.x*2600.0)*exp(-aq.y*8.0) + exp(-aq.y*aq.y*2600.0)*exp(-aq.x*8.0);
          float gl2 = (arm*0.95 + exp(-dot(aq,aq)*2400.0) + exp(-dot(aq,aq)*55.0)*0.36) * env;
          float m = clamp(gl2, 0.0, 1.0);
          c = mix(c, mix(vec3(1.05,0.74,0.26), vec3(1.22,1.18,1.05), smoothstep(0.25, 0.80, m)), m);
          a = max(a, m);
        }
      }
      // ---- 満月の金紙 ----
      if(uMoon > 0.001){
        float sh = 0.5+0.5*sin((p.x*0.7+p.y)*5.0 - uTime*2.2);
        vec3 g = mix(uGold, uGoldL, pow(sh,3.0)*0.8 + 0.25*fiber);
        float md = 1.0 - smoothstep(0.40-aa, 0.40+aa, r);
        g = mix(g, vec3(1.15,1.08,0.78), md*(0.65+0.35*tn(p*5.0)));
        float rays = pow(0.5+0.5*cos(ang*12.0 + uTime*0.6), 8.0) * smoothstep(0.45,0.6,r)*(1.0-smoothstep(0.8,0.93,r));
        g += uGoldL*rays*0.45;
        float spark = step(0.985, vnoise(p*26.0 + floor(uTime*5.0)*7.3)*1.0);
        g += vec3(0.8)*spark;
        c = mix(c, g, uMoon); a = mix(a, clamp(0.56*uLook.x + 0.45*spark + 0.20*rays + 0.15*md, 0.0, 0.95), uMoon);
      }
    #if STYLE == 0
      // 夜の灯り。左上が暖かい
      c *= mix(vec3(0.95,0.93,0.92), vec3(1.04,1.00,0.92), clamp(0.55 - p.y*0.35 + p.x*0.15, 0.0, 1.0));
      c *= mix(1.0, 1.25, uMoon);
    #endif
      if(uClip > 0.5){ c = mix(c, uWater, 0.035); }
      // ---- 透かし(ポイごと)。紙がうすく白く浮く。魚の邪魔にならない濃さで ----
      if(uKind > 0.5 && uMoon < 0.5){
        int k = int(uKind + 0.5);
        vec2 q = p; float m = 0.0; vec3 ink = vec3(1.05,1.03,0.96);
        float w = fwidth(p.x)*1.5;
        if(k == 1){                  // 笹の葉 3 枚
          for(int i=0;i<3;i++){
            float an2 = -0.5 + float(i)*0.85;
            vec2 v = mat2(cos(an2), sin(an2), -sin(an2), cos(an2))*(q - vec2(-0.12, 0.14));
            float x = (v.x - 0.30)/0.30;
            m = max(m, 1.0 - smoothstep(-w, w, abs(v.y) - 0.085*max(1.0 - x*x, 0.0)*(1.0 - 0.3*x)));
          }
          ink = vec3(0.14,0.42,0.06);
        } else if(k == 2){           // 青海波(下の半分)
          vec2 g = q*4.2; g.x += step(1.0, mod(g.y, 2.0))*0.5;
          float dd = length(vec2(fract(g.x) - 0.5, fract(g.y)*0.5))*2.0;
          m = smoothstep(0.5, 0.85, 0.5 + 0.5*cos(dd*18.85))*step(dd, 1.0)*smoothstep(-0.05, 0.35, p.y)*(1.0 - smoothstep(0.75, 0.9, r));
          ink = vec3(0.02,0.09,0.40);
        } else if(k == 3){           // 鈴の紋
          q *= 1.0;
          float body = abs(length(q - vec2(0.0, 0.06)) - 0.30) - 0.028;
          float slit = max(abs(q.y - 0.16) - 0.025, abs(q.x) - 0.20);
          float hole = min(length(q - vec2(-0.20, 0.16)), length(q - vec2(0.20, 0.16))) - 0.05;
          float eye = abs(length(q - vec2(0.0, -0.29)) - 0.08) - 0.025;
          float belt = max(abs(q.y - 0.02) - 0.018, abs(q.x) - 0.28);
          m = 1.0 - smoothstep(-w, w, min(min(body, slit), min(min(hole, eye), belt)));
          ink = vec3(0.82,0.46,0.04);
        } else if(k == 4){           // 蛍の点
          for(int i=0;i<7;i++){
            float fi = float(i);
            vec2 at = vec2(sin(fi*2.4 + 1.0), cos(fi*2.4 + 1.0))*(0.22 + 0.09*fi) + 0.04*vec2(sin(uTime*0.9 + fi), cos(uTime*0.7 + fi*2.0));
            float bl = 0.55 + 0.45*sin(uTime*2.3 + fi*1.9);
            float dd = length(q - at);
            m = max(m, (exp(-dd*dd*900.0) + 0.45*exp(-dd*dd*90.0))*bl);
          }
          ink = vec3(0.80,1.10,0.20);
        } else if(k == 5){           // 大判
          vec2 v = q/vec2(0.34, 0.50); float l = length(v);
          float ringm = 1.0 - smoothstep(0.035, 0.07, abs(l - 1.0));
          float rows = step(0.45, fract(q.y*13.0))*(1.0 - smoothstep(0.78, 0.84, l));
          float crest = 1.0 - smoothstep(-w, w, min(length(q - vec2(0.0,-0.24)), length(q - vec2(0.0, 0.24))) - 0.075);
          m = max(ringm, max(rows*0.45, crest));
          ink = vec3(1.0,0.62,0.06);
        } else if(k == 6){           // 狐の面: 輪郭の線と、つり目
          vec2 v = vec2(abs(q.x), q.y);
          float dl = min(min(seg(v, vec2(0.0,0.42), vec2(0.38,0.02)), seg(v, vec2(0.38,0.02), vec2(0.43,-0.50))),
                         min(seg(v, vec2(0.43,-0.50), vec2(0.16,-0.24)), seg(v, vec2(0.16,-0.24), vec2(0.0,-0.24))));
          float eye = seg(v, vec2(0.09,0.02), vec2(0.24,-0.07)) - 0.028;
          float nose = length(q - vec2(0.0, 0.30)) - 0.045;
          float brow = seg(v, vec2(0.0,-0.16), vec2(0.0,-0.04)) - 0.016;
          m = 1.0 - smoothstep(-w, w, min(min(dl - 0.020, eye), min(nose, brow)));
          ink = vec3(0.72,0.045,0.01);
        } else if(k == 7){           // 虹の紙
          float u = fract(atan(p.y, p.x)/6.2832 + 0.25 + uTime*0.02);
          ink = 0.62 + 0.45*cos(6.2832*(u + vec3(0.0, 0.67, 0.33)));
          m = (0.35 + 0.65*smoothstep(0.2, 0.85, r))*(0.75 + 0.25*sin(r*22.0 - uTime*1.2));
        }
        float soft2 = k == 4 ? 0.95 : k == 7 ? 0.50 : 0.80;
        c = mix(c, ink, clamp(m, 0.0, 1.0)*soft2);
        a = max(a, clamp(m, 0.0, 1.0)*soft2*(k == 7 ? 0.75 : 0.85)*(holeEdge < 0.05 ? 0.3 : 1.0));
      }
      // ---- 紙の上を泳ぐ魚の影 ----  影が落ちて「乗った」と分かる
      if(uFishN > 0 && holeEdge > 0.0){
        float sh = 0.0, halo = 0.0;
        for(int i=0;i<${FISH_MAX};i++){
          if(i >= uFishN) break;
          vec2 q = p - uFish[i].xy;
          float d = length(vec2(dot(q, uFish[i].zw), dot(q, vec2(-uFish[i].w, uFish[i].z))*2.2));
          if(d < 1.5) sh = max(sh, 1.0 - smoothstep(0.45, 1.40, d));
          if(d < 2.3) halo = max(halo, 1.0 - smoothstep(0.9, 2.3, d));
        }
        c = mix(c, vec3(1.04,1.00,0.92), halo*0.35); a = max(a, halo*0.34);
        c = mix(c, vec3(0.020,0.040,0.060), sh*0.72);
        a = max(a, sh*0.62);
      }
    #ifdef TORN
      {
        float ang2 = vT.y, w = vT.z;
        // 水を吸ってくたくたの紙: 大小のしわ
        {
          vec2 cq = p*5.5 + vec2(tn(p*2.6 + uSeed), tn(p*2.6 + uSeed + 5.0))*3.2;
          float cr = tn(cq + vec2(0.20, 0.26)) - tn(cq);
          c *= 1.0 + clamp(cr*2.3, -0.26, 0.30)*smoothstep(0.0, 0.2, ang2 + 0.12);
          a = clamp(a + abs(cr)*0.5, 0.0, 1.0);
        }
        // 舌: 折れ目に濡れた光、その先は影。下へ向くほど暗く、先は透ける
        if(w > -0.5){
          float bent = smoothstep(0.02, 0.30, ang2);
          // 水を吸った舌は寄り集まって、厚く不透明に
          if(w > 0.0){
            float deep = smoothstep(0.0, 0.30, w)*bent;
            c = mix(c, uWater*1.15, 0.34*deep);
            c += vec3(0.20,0.20,0.17)*(1.0 - smoothstep(0.0, 0.030, vT.x))*bent;
          }
          if(w > 0.0){ c = mix(c, vec3(0.62,0.62,0.56)*(0.8 + 0.5*tn(p*5.0 + uSeed)), 0.45*bent); a = mix(a, max(a, 0.86), bent); }
          c *= 1.0 + 0.55*exp(-pow((w + 0.016)/0.026, 2.0))*bent;
          c *= 1.0 - 0.52*exp(-pow((w - 0.050)/0.045, 2.0))*bent;
          c *= 1.0 - 0.38*smoothstep(0.35, 1.45, ang2);
          if(w > 0.0){
            vec2 fc = vec2(dot(p, uFib), dot(p, vec2(-uFib.y, uFib.x)));
            c *= 1.0 + (vnoise(fc*vec2(4.0, 15.0) + uSeed*2.0) - 0.5)*0.42*bent;      // よれたひだ
            a *= 1.0 - 0.12*smoothstep(0.05, 0.4, w);
          }
        }
        // 垂れた舌: 折れた面の向きで明暗(灯りは左上)。根元に影、ふちは濡れて光る
        if(w > 0.0){
          float bent = smoothstep(0.05, 0.45, ang2);
          vec3 hw = vec3(vW.x, vH, vW.z);
          vec3 fn = normalize(cross(dFdx(hw), dFdy(hw)));
          if(fn.y < 0.0) fn = -fn;
          float lit = dot(fn.xz, vec2(-0.55, -0.83));
          c = mix(c, c*vec3(0.64,0.69,0.72), bent) * (1.0 + clamp(lit*0.9, -0.34, 0.62)*bent);
          c *= 1.0 - 0.30*exp(-pow((w - 0.035)/0.035, 2.0))*bent;
          c += vec3(0.19,0.18,0.15)*(1.0 - smoothstep(0.004, 0.030, vT.x))*bent;
          a = max(a, 0.88*bent);
        }
        a = max(a*cover, fringe);
        c = mix(c, vec3(0.80,0.79,0.72), step(cover, 0.3)*0.8);
      }
    #endif
      if(pinW > 0.0) a *= smoothstep(-pinW, pinW*1.5, pin);      // ほつれ穴の縁は 1〜2 画素かけて消える
      gl_FragColor = vec4(c*uDim, clamp(a, 0.0, 1.0)*uAlpha*(uClip < -0.5 ? ownMask() : 1.0));
      if(uClip < -0.5) gl_FragColor.a *= vO;
    }`;

  // 高さを変える時は、目から見た線にそって動かす(画面の位置は変わらず、輪はいつも丸い)。
  // 壁ぎわ(水面に写した位置がふちに近い所)は水より上へ出す: 壁の屈折で歪まず、壁や底にも欠けない
  const RAY = (w, ny) => `{ float ny_ = ${ny}; ${w}.xz = cameraPosition.xz + (${w}.xz - cameraPosition.xz)*((cameraPosition.y - ny_)/(cameraPosition.y - ${w}.y)); ${w}.y = ny_; }`;
  const liftOf = (w) => `{ vec2 sx = cameraPosition.xz + (${w}.xz - cameraPosition.xz)*(cameraPosition.y/(cameraPosition.y - ${w}.y));
      // 奥の壁は目に見える面があるので、手前より早く持ち上げる
      float t = max(max(smoothstep(3.20, 3.55, abs(sx.x)), smoothstep(5.75, 6.22, sx.y)), smoothstep(4.65, 5.30, -sx.y));
      ${RAY(w, `max(max(${w}.y, mix(${w}.y, 0.5, t)), -1.975)`)} }`;
  const LIFT = liftOf('w');
  // 紙は、水の中なら水面すれすれ(見た目は水中のまま、壁にも底にも欠けない)。水面の外へ出る分だけ上へ
  const PLIFT = `{ vec2 sx = cameraPosition.xz + (w.xz - cameraPosition.xz)*(cameraPosition.y/(cameraPosition.y - w.y));
      float t = max(max(smoothstep(2.7, 3.55, abs(sx.x)), smoothstep(5.2, 6.1, sx.y)), smoothstep(3.9, 5.2, -sx.y));
      float o = max(max(smoothstep(3.45, 3.92, abs(sx.x)), smoothstep(5.9, 6.3, sx.y)), smoothstep(6.0, 6.6, -sx.y));
      vO = 1.0;
      if(w.y < -0.02 && modelMatrix[3].y <= -0.12){      // 上げる途中は下の枝(水面の上に描く)
        // 水中の像は水面すれすれのまま。壁に隠れる縁は、水上の像を少しずつ重ねて継ぎ目をなくす
        if(uClip > 0.5) ${RAY('w', 'max(mix(w.y, -0.02, t), -1.975)')}
        else { vO = o; if(o > 0.0) ${RAY('w', '0.5')} }
      } else ${RAY('w', 'mix(w.y, max(w.y, 0.5), o)')} }`;
  const paperVert = /* glsl */`
    uniform float uWet, uWear, uSag, uClip, uBias; uniform vec2 uSagAt; varying vec2 vP; varying vec3 vW; varying float vH; varying float vO;
    #ifdef TORN
    attribute vec2 aP; attribute vec3 aT; varying vec3 vT;
    #endif
    void main(){
    #ifdef TORN
      vP = aP; vT = aT;
    #else
      vP = position.xz / ${PAPER_R.toFixed(2)};
    #endif
      vec3 q = position; float r = length(vP);
      q.y -= (1.0 - r*r) * (0.10*uWet + 0.12*uWear);   // 濡れと傷みでたわむ
      q.y -= uSag * exp(-dot(vP-uSagAt, vP-uSagAt)/0.17) * max(1.0 - r*r, 0.0) * 0.55;   // 重みのくぼみ
      vec4 w = modelMatrix * vec4(q,1.0); ${PLIFT}
      vH = w.y;
      // 輪が水面から出ている間は、たわんだ紙の底も水の上に描く(水面で切れると黒い穴に見える)
      if(modelMatrix[3].y > -0.12 && w.y < 0.08){ vO = 1.0; ${RAY('w', '0.08 + (w.y - 0.08)*0.03')} }
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
      ${BIAS}
    }`;
  const plasticVert = /* glsl */`
    uniform float uClip, uBias; varying vec3 vW; varying vec3 vN; varying vec3 vL;
    #ifdef RING
    varying float vS;
    #endif
    void main(){
      vec4 w = modelMatrix * vec4(position,1.0);
      vL = position;
      ${LIFT}
      if(modelMatrix[3].y > -0.12 && w.y < 0.08) ${RAY('w', '0.08 + (w.y - 0.08)*0.03')}       // 水面をまたぐ瞬間に輪が割れない
      vW = w.xyz; vN = mat3(modelMatrix) * normal;
    #ifdef RING
      vS = dot(normal.xz, normalize(position.xz));
    #endif
      gl_Position = projectionMatrix * viewMatrix * w;
      ${BIAS}
    }`;

  const torus = keep(new THREE.TorusGeometry(1.0, 0.062, 18, 128)); torus.rotateX(Math.PI / 2);
  const inner = keep(new THREE.TorusGeometry(0.952, 0.018, 8, 80)); inner.rotateX(Math.PI / 2);
  // 持ち手: 輪から手前へ、少し持ち上がる平たい柄
  const hs = new THREE.Shape();
  hs.moveTo(-0.40, 0.93); hs.quadraticCurveTo(-0.11, 1.12, -0.095, 1.55);
  hs.bezierCurveTo(-0.09, 2.1, -0.17, 2.5, -0.165, 2.88); hs.quadraticCurveTo(-0.15, 3.08, 0, 3.08);
  hs.quadraticCurveTo(0.15, 3.08, 0.165, 2.88); hs.bezierCurveTo(0.17, 2.5, 0.09, 2.1, 0.095, 1.55);
  hs.quadraticCurveTo(0.11, 1.12, 0.40, 0.93); hs.quadraticCurveTo(0, 1.10, -0.40, 0.93);
  const hole = new THREE.Path();
  hole.moveTo(0, 1.10); hole.quadraticCurveTo(0.06, 1.14, 0, 1.30); hole.quadraticCurveTo(-0.06, 1.14, 0, 1.10);
  hs.holes.push(hole);
  const handle = keep(new THREE.ExtrudeGeometry(hs, { depth: 0.07, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 12 }));
  handle.rotateX(Math.PI / 2);                     // shape の y → +z
  {
    const a = handle.attributes.position;
    for (let i = 0; i < a.count; i++) { const z = a.getZ(i); a.setY(i, a.getY(i) + Math.max(0, z - 1.0) * 0.30 + 0.035); }
    handle.computeVertexNormals();
  }
  const paper = keep(new THREE.RingGeometry(0.0001, PAPER_R, 64, 20)); paper.rotateX(-Math.PI / 2);

  const tear = createTear(shared, T, PAPER_R, keep);
  U.uBias = bias;
  const build = (clip) => {
    const uClip = { value: clip };
    const plastic = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip, uOwn: ownU, uBias: bias }, defines: { STYLE }, vertexShader: plasticVert, fragmentShader: plasticFrag, transparent: true }));
    const pm = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip, uOwn: ownU, uBias: bias }, defines: { STYLE }, vertexShader: paperVert, fragmentShader: paperFrag, transparent: true, depthWrite: true, side: THREE.DoubleSide }));
    const g = new THREE.Group();
    // 自分の紙は魚のひれ(順 2)より先、底の影(順 -2 以下)より後に描く
    const pmesh = new THREE.Mesh(paper, pm); pmesh.renderOrder = own ? -1 : 5;
    const candy = STYLE === 1 ? plastic : keep(new THREE.ShaderMaterial({ uniforms: plastic.uniforms, defines: { STYLE, RING: 1 }, vertexShader: plasticVert, fragmentShader: plasticFrag, transparent: true }));
    const solid = [new THREE.Mesh(torus, candy), new THREE.Mesh(handle, plastic)];
    if (STYLE === 1) solid.push(new THREE.Mesh(inner, plastic));    // 内ふちの管は版画だけ(透ける輪では中の線になる)
    g.add(pmesh, ...solid);
    const tm = keep(new THREE.ShaderMaterial({ uniforms: pm.uniforms, defines: { STYLE, TORN: 1 }, vertexShader: paperVert, fragmentShader: paperFrag, transparent: true, depthWrite: true, side: THREE.DoubleSide }));
    tear.attach(g, pmesh, tm, own ? -1 : 5);
    if (STYLE === 1) {
      const hm = keep(new THREE.ShaderMaterial({
        uniforms: { ...U, uClip }, side: THREE.BackSide,
        vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position + normal*0.032, 1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `uniform float uClip; uniform vec3 uInk; varying vec3 vW; void main(){ if(uClip>0.5&&vW.y>0.0) discard; if(uClip<-0.5&&vW.y<0.0) discard; gl_FragColor=vec4(uInk,1.0); }`,
      }));
      g.add(new THREE.Mesh(torus, hm), new THREE.Mesh(handle, hm));
    }
    return g;
  };
  // ---- 輪に付く物: 金の鈴 3 つ(鈴ポイ)と青い鬼火 2 つ(狐ポイ)。輪と同じシェーダー ----
  const bellGeo = keep(new THREE.SphereGeometry(0.155, 16, 12));
  const slitGeo = keep(new THREE.TorusGeometry(0.157, 0.016, 6, 24, Math.PI * 2)); slitGeo.rotateX(Math.PI / 2);
  const flameGeo = keep(new THREE.LatheGeometry([[0, -0.11], [0.085, -0.075], [0.11, 0], [0.075, 0.10], [0.03, 0.21], [0, 0.34]].map((v) => new THREE.Vector2(...v)), 14));
  const BELLS = [0.42, 0.10, -0.24];          // 輪の上の角度(手前右側)
  const extras = [];
  const attach = (g, clip) => {
    const make = (kind) => keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip: { value: clip }, uOwn: ownU, uBias: bias, uKind: { value: kind } }, defines: { STYLE }, vertexShader: plasticVert, fragmentShader: plasticFrag, transparent: true }));
    const gold = make(8), dark = make(3), fire = make(9);
    const bells = BELLS.map((an) => {
      const h = new THREE.Group(), ball = new THREE.Mesh(bellGeo, gold), slit = new THREE.Mesh(slitGeo, dark);
      slit.position.y = -0.035;
      const tie = new THREE.Mesh(slitGeo, dark); tie.scale.setScalar(0.34); tie.position.y = 0.165; tie.rotation.x = Math.PI / 2;
      h.add(ball, slit, tie); g.add(h);
      return { h, an };
    });
    const flames = [0, 1].map((i) => { const f = new THREE.Mesh(flameGeo, fire); f.renderOrder = 6; g.add(f); return { f, i }; });
    extras.push({ bells, flames });
  };
  const under = build(1), top = build(-1);
  if (!opts.hand && !opts.plain) { attach(under, 1); attach(top, -1); }          // 立てかけには鈴や鬼火を付けない
  let swingX = 0, swingZ = 0, velX = 0, velZ = 0;
  // 鈴は手の動きにゆれ、鬼火は輪のまわりを回る
  function extrasStep() {
    const kind = U.uKind.value, t = U.uTime.value;
    velX = velX * 0.90 - swingX * 0.14; velZ = velZ * 0.90 - swingZ * 0.14; swingX += velX; swingZ += velZ;
    for (const e of extras) {
      for (const { h, an } of e.bells) {
        h.visible = kind === 3;
        h.position.set(Math.cos(an) * 1.14 + swingX * 0.5, 0.0, Math.sin(an) * 1.14 + swingZ * 0.5);
      }
      for (const { f, i } of e.flames) {
        f.visible = kind === 6;
        const an = t * 0.9 + i * Math.PI, fl = 1 + 0.18 * Math.sin(t * 9 + i * 2);
        f.position.set(Math.cos(an) * 1.32, 0.22 + 0.06 * Math.sin(t * 3 + i), Math.sin(an) * 1.32);
        // 尾が上へ、少し進む向きの後ろへなびく
        f.rotation.set(-0.9, 0, 0.35 * Math.sin(t * 2.2 + i * 3)); f.scale.set(1, fl, 1);
      }
    }
  }
  let arm = null;
  if (opts.hand) {                                   // 客の手と袖(持ち手の端をにぎる)
    // 手が画面に入るように、客の柄は短い
    for (const g of [under, top]) for (const e of g.children) if (e.geometry === handle) { e.scale.z = 0.45; e.position.z = 0.93 * 0.55; }
    arm = createArm(opts.from, top, U.uAlpha, keep);
  }

  const state = { x: 0, z: 2, depth: 0, wet: 0, wear: 0, tilt: 0, broken: 0, moon: 0, yaw: 0, visible: true, sag: null, sagAt: null, r: 1, skin: 'momo', rainbow: 0 };
  let sizeNow = 1, full = 0, lastRain = 0;          // 大きさ(大判 1.12・特大 2)と、虹が満ちた直後の見せ時間
  const cam = opts.camera ?? null;           // 自分のポイだけ: 深く沈んでも画面の位置と大きさを変えないために使う
  let autoSag = 0;
  const autoAt = { x: 0, z: 0 };             // 乗っている魚の重心(紙の座標)。舞台が入れる
  let load = 0, lastX = 0, lastZ = 0;
  const yOf = () => cam ? 0.85 + (DEEP - 0.85) * Math.max(0, Math.min(1, state.depth / 0.85)) : 0.85 - state.depth * 1.3;
  // 指の位置(当たりの面の x,z)→ 紙の座標(半径 1)
  const toPaper = (p) => {
    const s = sizeNow * (opts.hand ? 0.8 : 1) * (1 + Math.max(0, yOf()) * 0.09), dx = (p.x - state.x) / s, dz = (p.z - state.z) / s;
    if (Math.hypot(dx, dz) > 1.4) return { x: Math.max(-1, Math.min(1, p.x)), z: Math.max(-1, Math.min(1, p.z)) };   // 紙の座標で渡された
    const c = Math.cos(under.rotation.y), n = Math.sin(under.rotation.y);
    return { x: (dx * c - dz * n) / PAPER_R, z: (dx * n + dz * c) / PAPER_R };
  };
  const apply = () => {
    const y = yOf();
    // 深く沈むほど、目から見た線にそって外へ・大きく(画面では同じ所・同じ大きさ)
    const k = cam && y < POI_Y ? (cam.position.y - y) / (cam.position.y - POI_Y) : 1;
    const moved = Math.hypot(state.x - lastX, state.z - lastZ);
    if (moved < 1.5) { U.uTravel.value += moved; swingX -= (state.x - lastX) * 0.12; swingZ -= (state.z - lastZ) * 0.12; swingX = Math.max(-0.3, Math.min(0.3, swingX)); swingZ = Math.max(-0.3, Math.min(0.3, swingZ)); }          // 飛んで置き直した時は数えない
    lastX = state.x; lastZ = state.z;
    for (const g of [under, top]) {
      g.position.set(state.x, y, state.z);
      if (k !== 1) { g.position.x = cam.position.x + (state.x - cam.position.x) * k; g.position.z = cam.position.z + (state.z - cam.position.z) * k; }
      g.scale.setScalar(sizeNow * (opts.hand ? 0.8 : 1) * (1 + Math.max(0, y) * 0.09) * k);   // 持ち上げると少し大きく。客のは 0.8 倍
      const yaw = opts.hand ? guestYaw(opts.from, state.x) + state.yaw : state.yaw;
      g.rotation.set(-state.tilt * 0.5, yaw, state.tilt * 0.22, 'YXZ');
      g.visible = state.visible && U.uAlpha.value > 0.005;
    }
    U.uWet.value = state.wet; U.uWear.value = state.wear ?? 0; U.uMoon.value = state.moon;
    under.visible = under.visible && y < 1.0;
    arm?.update();
  };
  const applySag = (fromTear) => {
    if (tear.active) { U.uSag.value = Math.max(fromTear, autoSag * 0.3); return; }
    U.uSag.value = state.sag ?? autoSag;
    const at = state.sagAt ? toPaper(state.sagAt) : autoAt;
    T.uSagAt.value.set(at.x, at.z);
  };
  // 「きらっ」の 3〜5 個: 時間と動いた道のりで、場所を変えながら光って消える
  const rand01 = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  function glint() {
    const y = LOOK.value.y, t0 = U.uTime.value;
    U.uGlint.value.forEach((v, i) => {
      const t = t0 * (0.55 + 0.07 * i) + U.uTravel.value * 0.40 + i * 0.37, n = Math.floor(t), f = t - n;
      if (i >= 2.3 + 1.55 * y || f > 0.72) { v.z = 0; return; }
      const an = rand01(n, i + 1) * Math.PI * 2, rr = Math.sqrt(rand01(n + 9, i + 4)) * 0.76, env = Math.sin(f / 0.72 * Math.PI) ** 2;
      v.set(Math.cos(an) * rr, Math.sin(an) * rr, env, (0.48 + 0.48 * y) * (0.6 + 0.4 * env));
    });
  }
  /** 破れる。hole: 水槽の位置 {x,z}(魚の乗っていた所)、load: 重さ(0.7 軽い〜1.7 重い)、wet: 濡れ、seed: 形のたね。0.7 秒の動き */
  function startTear({ hole, load: l, wet, seed } = {}) {
    const h = hole ? toPaper(hole) : (load > 0 ? autoAt : null);
    tear.start({ hole: h, load: l ?? (load > 0 ? load : 1.15), wet: wet ?? state.wet, seed });
  }
  apply();
  return {
    under, top, state, arm: arm?.arm ?? null,
    setPlain(k) { U.uFine.value = k; },
    setAlpha(k) { U.uAlpha.value = Math.max(0, Math.min(1, k)); apply(); },
    get y() { return yOf(); },
    set(o) {
      const before = state.depth;
      Object.assign(state, o);
      if (o.skin !== undefined) U.uKind.value = Math.max(0, POI_KINDS.indexOf(o.skin));
      if (o.r !== undefined && !(Math.abs(state.r - sizeNow) < 0.3)) sizeNow += (state.r - sizeNow) * 0.25;       // 特大はぐいと広がる
      else if (o.r !== undefined) sizeNow = state.r;
      if (o.r !== undefined) apply();
      apply();
      // 次の 1 枚: 水に入れ直した、または破れの絵が終わって broken が下りた
      if (tear.active && ((before < 0.05 && state.depth > before + 0.02) || (!(state.broken > 0) && tear.age > 1.1))) tear.stop();
      if (state.broken > 0 && !tear.active) startTear({ load: 0.7 + state.broken * 0.75 });
    },
    tear: startTear,
    get tearing() { return tear.active; },
    get tearAge() { return tear.age; },
    dripPoint: () => tear.dripPoint(),
    /** 紙の座標(半径 1)→ 水槽の位置 */
    paperPoint(x, z, lift = 0) { top.updateMatrixWorld(true); return top.localToWorld(new THREE.Vector3(x * PAPER_R, lift, z * PAPER_R)); },
    get holeAt() { return tear.hole; },
    /** 毎フレーム(舞台が呼ぶ): 破れとたわみを進める */
    update() {
      applySag(tear.update()); glint();
      const want = state.rainbow | 0;
      if (want === 0 && lastRain === 4) full = 100;       // 5 つ目は、満ちた輪をしばらく見せる
      lastRain = want; if (full > 0) full--;
      U.uFill.value = full > 0 ? 5 : want;
      extrasStep();
      if (Math.abs(state.r - sizeNow) > 0.002) { sizeNow += (state.r - sizeNow) * 0.18; apply(); }
    },
    /** ポイの見た目: POI_KINDS の id */
    setKind(id) { U.uKind.value = Math.max(0, POI_KINDS.indexOf(id)); state.skin = POI_KINDS[U.uKind.value]; extrasStep(); apply(); },
    get kind() { return POI_KINDS[U.uKind.value]; },
    /** 大きさを今すぐ合わせる(見本・店の絵) */
    setSize(r) { state.r = sizeNow = r; apply(); },
    /** 乗っている魚の重さと重心(舞台が入れる)。n: 重さ(0 で無し) */
    setLoad(n, x = 0, z = 0) {
      load = n; const want = Math.max(0, Math.min(0.85, (n - 0.35) * 0.7));
      autoSag += (want - autoSag) * 0.2;
      if (n > 0) { autoAt.x = x; autoAt.z = z; }
    },
    /** 魚を乗せている間は true(奥行きをずらさない) */
    setCarrying(on) { bias.value = on ? 0 : 0.032; },
    reseed(s) { U.uSeed.value = s; },
    setDim(k) { U.uDim.value = k; },
    setPlain(k) { U.uFine.value = k; },        // 網と粉の量(小さな替えのポイは控える)
    /** 紙の種類: 'nami' | 'atsu' | 'usu'。輪の色も替わる */
    setPaper(id) {
      const i = Math.max(0, PAPER_TYPES.indexOf(id));
      U.uType.value = i; U.uColor.value.set(PAPER_FRAME[PAPER_TYPES[i]] ?? color);
    },
    /** 紙の上の魚の影。list: [{sx, sz(影の位置、紙の半径を 1), dx, dz(向き), half(体の半分の長さ)}] */
    setFish(list) {
      const n = Math.min(FISH_MAX, list.length);
      for (let i = 0; i < n; i++) { const f = list[i]; U.uFish.value[i].set(f.sx, f.sz, f.dx / f.half, f.dz / f.half); }
      U.uFishN.value = n;
    },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}
