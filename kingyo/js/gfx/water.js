// 波(高さの場を GPU で往復)と水面。
import * as THREE from '../../vendor/three.min.js';
import { SWELL, WORLD_VERT } from './glsl.js';
import { NOISE_TEX, noiseUniforms } from './noise.js';
import { CAUSTIC_TEX } from './caustics.js';
import { VENUE_GLSL } from './venue.js';

const MAXD = 24;
const QUAD_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

export function createSim(renderer, SW = 192) {
  const SH = Math.round(SW * 13 / 8);
  const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  let a = new THREE.WebGLRenderTarget(SW, SH, opt), b = new THREE.WebGLRenderTarget(SW, SH, opt);
  const drops = Array.from({ length: MAXD }, () => new THREE.Vector4());
  const mat = new THREE.ShaderMaterial({
    uniforms: { tPrev: { value: null }, uDrops: { value: drops }, uN: { value: 0 } },
    vertexShader: QUAD_VERT,
    fragmentShader: /* glsl */`
      uniform sampler2D tPrev; uniform vec4 uDrops[${MAXD}]; uniform int uN; varying vec2 vUv;
      void main(){
        vec2 e = vec2(1.0/${SW}.0, 1.0/${SH}.0);
        vec2 c = texture2D(tPrev, vUv).rg;           // r = 今の高さ, g = 前の高さ
        float s = texture2D(tPrev, vUv+vec2(e.x,0)).r + texture2D(tPrev, vUv-vec2(e.x,0)).r
                + texture2D(tPrev, vUv+vec2(0,e.y)).r + texture2D(tPrev, vUv-vec2(0,e.y)).r;
        float h = (s*0.5 - c.g) * 0.986;
        h = mix(h, s*0.25, 0.03);
        vec2 p = vec2(vUv.x*8.0-4.0, vUv.y*13.0-6.5);
        for(int i=0;i<${MAXD};i++){
          if(i>=uN) break;
          vec4 d = uDrops[i];
          float r = length(p-d.xy);
          // z<0 なら輪の形(半径 -z)
          float x = d.z<0.0 ? abs(r+d.z)/0.12 : r/max(d.z,0.05);
          if(x<1.0) h += d.w * (0.5+0.5*cos(3.14159*x));
        }
        gl_FragColor = vec4(clamp(h,-0.5,0.5), c.r, 0.0, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false; scene.add(mesh);
  const queue = [];
  const clear = () => { renderer.setRenderTarget(a); renderer.setClearColor(0, 0); renderer.clear(); renderer.setRenderTarget(b); renderer.clear(); };
  clear();
  return {
    get texture() { return a.texture; },
    size: [SW, SH],
    add(x, z, radius, strength) { if (queue.length < 96) queue.push([x, z, radius, strength]); },
    step() {
      const n = Math.min(MAXD, queue.length);
      for (let i = 0; i < n; i++) drops[i].set(...queue[i]);
      queue.splice(0, n);
      mat.uniforms.uN.value = n; mat.uniforms.tPrev.value = a.texture;
      renderer.setRenderTarget(b); renderer.render(scene, cam);
      [a, b] = [b, a];
    },
    dispose() { a.dispose(); b.dispose(); mat.dispose(); mesh.geometry.dispose(); },
  };
}

const col = (h) => new THREE.Color(h);

export function createSurface(theme, shared, venue, fxU) {
  const style = theme.style === 'real' ? 0 : theme.style === 'print' ? 1 : 2;
  const uniforms = {
    ...venue.uniforms, ...fxU, ...noiseUniforms(), tCaus: { value: null },
    uTime: shared.uTime,
    uTaps: { value: 1 }, uRimC: { value: col(theme.rim.color) },
    tUnder: { value: null }, tDepth: { value: null }, tWave: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) }, uVis: { value: new THREE.Vector2(9, 19) },
    uNearFar: { value: new THREE.Vector2(10, 90) },
    uDeep: { value: col(theme.water.deep) }, uMid: { value: col(theme.water.mid) },
    uAbsorb: { value: theme.water.absorb }, uDistort: { value: theme.water.distort }, uGloss: { value: theme.water.gloss },
    uLine: { value: col(theme.water.lineColor ?? 0xffffff) }, uInk: { value: col(theme.ink ?? 0x1d1a1f) },
    uLan: { value: col(theme.lanterns.color) }, uLanCore: { value: col(theme.lanterns.core) }, uLanPow: { value: theme.lanterns.power },
    uKey: { value: col(theme.key.color) }, uKeyDir: { value: new THREE.Vector3(...theme.key.dir).normalize() },
    uSky: { value: col(theme.ambient.sky) },
    uMoon: { value: 0 }, uLit: { value: 0 },
    uPoi: { value: new THREE.Vector4(0, 0, 0, 0) }, // x, z, 影の濃さ, ぼけ
    uCalm: { value: new THREE.Vector3(0, 0, 0) },     // 沈んだポイの上は屈折を弱める(紙の状態が読めるように)
    uCalmG: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 0)) },   // 客のポイの上も(輪の形がぐにゃりと崩れないように)
    uGold: { value: col(theme.fish.goldLight) },
  };
  const STYLE_VENUE = style === 0 ? VENUE_GLSL + CAUSTIC_TEX : '';
  const fragmentShader = /* glsl */`
    uniform float uTime, uAbsorb, uDistort, uGloss, uLanPow, uMoon, uLit;
    uniform sampler2D tUnder, tDepth, tWave; uniform vec2 uRes, uVis, uNearFar;
    uniform vec3 uDeep, uMid, uLine, uInk, uLan, uLanCore, uKey, uKeyDir, uSky, uGold;
    uniform vec4 uPoi; uniform vec3 uCalm, uCalmG[4];
    uniform float uTaps, uRain, uFlash, uSun, uFrog, uMiko, uFull, uBeatAge, uBeatPow; uniform vec3 uRimC;
    uniform vec4 uFw[3]; uniform vec3 uFwC[3];
    varying vec3 vW;
    ${NOISE_TEX}
    ${SWELL}
    ${STYLE_VENUE}
    float viewZ(float d){ return uNearFar.x*uNearFar.y/(uNearFar.y - d*(uNearFar.y-uNearFar.x)); }
    float waveH(vec2 p){ return texture2D(tWave, vec2((p.x+4.0)/8.0, (p.y+6.5)/13.0)).r; }

    // 提灯 1 つぶんの映り込み。縦に長く、波の帯でちぎれる
    // 戻り値 x = 朱の光, y = 芯の明るい所
    vec2 streak(vec2 p, vec2 slope, vec2 c, vec2 size, float seed){
      vec2 q = p - c;
      float yy = p.y + slope.y*1.2;
      float row = vnoise(vec2(yy*5.2 - uTime*1.1, seed*3.1));        // 帯ごとの横ずれ
      q.x += slope.x*2.6 + 0.07*sin(yy*3.3 + uTime*1.6 + seed) + (row-0.5)*0.34*(0.5 + abs(q.y)/size.y);
      q.y += slope.y*1.2;
      float ny = q.y/size.y;
      float len = exp(-pow(abs(ny), 4.0)*1.3);
      float n = vnoise(vec2(seed*7.0, yy*2.6 - uTime*0.55));
      float w = size.x*(0.55 + 0.8*n)*(1.0 - 0.35*min(ny*ny, 1.0));
      float body = exp(-pow(abs(q.x)/w, 4.0)*1.4) * len;
      // 横のさざなみで不ぞろいに切れる。根もとは太くつながり、両はしはちぎれて散る
      float n1 = vnoise(vec2(q.x*2.2 + seed, yy*8.5 - uTime*1.3));
      float n2 = vnoise(vec2(q.x*4.0 - seed, yy*17.0 + uTime*0.9));
      float m = n1*0.68 + n2*0.32;
      float cut = smoothstep(-0.05, 0.10, m - 0.30 - 0.36*abs(ny));
      float v = body*(0.07 + 0.93*cut);
      float core = exp(-pow(abs(q.x)/(w*0.40), 2.0)) * len * smoothstep(0.50, 0.72, m) * smoothstep(0.30, 0.70, row) * max(1.0 - 0.55*abs(ny), 0.0);
      return vec2(v, core*1.4);
    }
    // 版画の映り込み: 横長の平らな札を縦に重ねた形
    float slabs(vec2 p, vec2 slope, vec2 c, float W, float H, float seed, float aa){
      float row = (p.y - c.y + slope.y*0.6)/0.21;
      float i = floor(row + 0.5);
      float k = 1.0 - abs(i*0.21)/H;
      if(k <= 0.0) return 0.0;
      float wid = W*1.45*k*(0.70 + 0.50*sin(i*2.7 + seed*5.0 + uTime*1.3));
      float x = p.x - c.x + slope.x*1.2 + 0.11*sin(i*1.9 + uTime*1.8 + seed);
      float y = (row - i)*0.21;
      float u = x/max(wid, 0.001);
      float d = abs(y) - 0.075*(0.55+0.45*k)*max(1.0-u*u, 0.0);      // 両はしがとがる摺りの形
      return (1.0 - smoothstep(-aa, aa, d))*step(0.02, wid)*step(abs(u), 1.0);
    }
    // 欠け際は半楕円。c=0.62 三日月 / 0 半月 / -1 満月
    float moonMask(vec2 q, float r, float phase, float aa){
      if(phase < 0.01) return 0.0;
      q = mat2(0.940, -0.342, 0.342, 0.940)*q;
      float d = length(q);
      float disc = 1.0 - smoothstep(r-aa, r+aa, d);
      // 1 三日月 / 2 半月 / 3 満月。あいだはなめらかにつなぐ
      float c = phase < 1.0 ? mix(1.0, 0.58, phase) : (phase < 2.0 ? mix(0.58, 0.0, phase-1.0) : mix(0.0, -1.15, phase-2.0));
      float term = c*sqrt(max(r*r - q.y*q.y, 0.0));
      return disc * smoothstep(-aa, aa, q.x - term);
    }
    void main(){
      vec2 p = vW.xz;
      float t = uTime;
      vec3 sw = swell(p, t);
      vec2 e = vec2(0.042, 0.0);
      float hC = waveH(p);
      float hL = waveH(p-e.xy), hR = waveH(p+e.xy), hD = waveH(p-e.yx), hU = waveH(p+e.yx);
      vec2 simS = vec2(hR-hL, hU-hD) / (2.0*e.x);
      vec2 slope = sw.yz + simS*0.55;
      // ごく細かいさざなみ(きらめき用)
      vec2 fine = vnoise4(p*5.0+vec2(t*0.9,t*0.4)).rg - vnoise4(p*5.0-vec2(t*0.7,-t*0.8)+9.1).ba;
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 off = vec2(slope.x, -slope.y) * (uDistort*16.0) / uVis;
      float calm = uCalm.z*(1.0 - smoothstep(1.1, 1.8, length(p - uCalm.xy - vec2(0.0, max(p.y-uCalm.y,0.0)*0.6))));
      for(int i=0;i<4;i++) calm = max(calm, uCalmG[i].z*(1.0 - smoothstep(1.0, 1.6, length(p - uCalmG[i].xy))));
      off *= 1.0 - min(calm, 1.0);             // 輪が水面をまたいでも、上と下がずれない
      // 輪の内側は波の照りも静める(穴があいた瞬間に青白く光らないように)
      float inner = uCalm.z*(1.0 - smoothstep(0.7, 1.05, length(p - uCalm.xy)));
      for(int i=0;i<4;i++) inner = max(inner, uCalmG[i].z*(1.0 - smoothstep(0.6, 0.9, length(p - uCalmG[i].xy))));
      slope *= 1.0 - 0.88*min(inner, 1.0);
      vec2 ruv = clamp(uv + off, vec2(0.002), vec2(0.998));
      float surfZ = 1.0/gl_FragCoord.w;
      float th = viewZ(texture2D(tDepth, ruv).x) - surfZ;
      if(th < 0.0){ ruv = uv; th = viewZ(texture2D(tDepth, ruv).x) - surfZ; }
      vec4 us = texture2D(tUnder, ruv);
      vec3 under = us.rgb;
      th = clamp(th, 0.0, 3.0);

      // 水槽のふちからの距離
      float edge = min(4.0-abs(p.x), 6.5-abs(p.y));
      vec3 c = under;

    #if STYLE == 0
      // ---- 夜店の水面 ----
    #if VID >= 0
      const int v = VID;
    #else
      int v = venueAt(p, t);
    #endif
      if(v == 8 && length(p) > 3.75) discard;              // 金魚鉢は丸い水面
      // under の alpha は「主役」(生き物・ポイ)。底は暗く、主役は色を保つ
      float fm = smoothstep(0.02, 0.85, us.a);
      // 映りこみは生き物の上に重ねない。cover = 生き物とそのふち
      float cover = smoothstep(0.02, 0.30, us.a);
      // まわりに生き物がいるか(水中の絵のぼけた写し)。底との明るさの差をここで付ける
      vec2 hr = vec2(0.12)/uVis;
      vec4 nb4 = 0.25*(textureLod(tUnder, ruv + vec2(hr.x, hr.y*0.5), 4.0) + textureLod(tUnder, ruv + vec2(-hr.x*0.5, hr.y), 4.0) + textureLod(tUnder, ruv + vec2(-hr.x, -hr.y*0.5), 4.0) + textureLod(tUnder, ruv + vec2(hr.x*0.5, -hr.y), 4.0));
      // 生き物の近くだけ、もう一回り外も拾う(明るさの輪が段々にならないように)
      if(nb4.a > 0.002) nb4 = 0.6*nb4 + 0.1*(textureLod(tUnder, ruv + vec2(hr.x*1.5, -hr.y*0.6), 4.0) + textureLod(tUnder, ruv + vec2(hr.x*0.6, hr.y*1.5), 4.0) + textureLod(tUnder, ruv + vec2(-hr.x*1.5, hr.y*0.6), 4.0) + textureLod(tUnder, ruv + vec2(-hr.x*0.6, -hr.y*1.5), 4.0));
      cover = max(cover, smoothstep(0.10, 0.42, nb4.a));
      float near = smoothstep(0.0, 0.42, nb4.a)*(1.0 - fm);
      vec2 lq = (p - vec2(0.0, 0.6))*vec2(0.25, 0.155);
      float lamp = exp(-dot(lq,lq)*1.15);
      vec3 lampT = mix(uVLampE[v], uVLampC[v], lamp);
      float fog = 1.0 - exp(-0.55*th);
      vec3 waterCol = mix(uVMid[v], uVDeep[v], smoothstep(0.3, 2.2, th));
      vec3 floorC = mix(under, waterCol, fog*uVFog[v]) * lampT * uTint * 0.90;
      // 暗い夜空の映り: うねる所が黒くつやめく
      float dk = fbm(p*vec2(0.62,0.40) + slope*4.0 + vec2(t*0.035, -t*0.055));
      floorC *= 1.0 - smoothstep(0.46, 0.78, dk)*0.30;
      float facing = dot(slope, vec2(-0.55, -0.83));
      floorC *= 1.0 + clamp(facing*2.2, -0.28, 0.32);
      // 生き物のまわりの底: 明るい子のまわりは少し沈め、黒い子のまわりは淡く照らす(境目はぼける)
      {
        float fl = dot(under, vec3(0.27,0.62,0.11));
        // 生き物がまばらな所は底の明るさに寄せる(小さな alpha で割ると、かけら状になる)
        float nl = (dot(nb4.rgb, vec3(0.27,0.62,0.11)) - fl*(1.0 - nb4.a) + fl*max(0.30 - nb4.a, 0.0))/max(nb4.a, 0.30);
        // まわりに子がほとんど無い所は「黒ではない」とみなす(暗い底で、どの子にも白い輪が付かないように)
        float nlK = (dot(nb4.rgb, vec3(0.27,0.62,0.11)) - fl*(1.0 - nb4.a) + 0.2*max(0.12 - nb4.a, 0.0))/max(nb4.a, 0.12);
        float black = 1.0 - smoothstep(0.035, 0.13, nlK);
        // 蓮・水鏡・花火は、黒のまわりを明るくしない(丸いかたまりに見えるので、月あかりの細い線で出す)
        bool silver = v == 5 || v == 6 || v == 7;
        if(silver){ near *= 1.0 - black; black = 0.0; }
        float darker = max(black, smoothstep(-0.02, 0.04, fl - nl));         // 底より暗い子のまわりは、底を明るく
        // 黒は墨色のまま(青いふちは足さない)。暗い底ほど、まわりを明るくして形を出す
        float deep = 1.0 - smoothstep(0.02, 0.16, fl);
        vec3 lift = mix(floorC*1.30 + 0.012, floorC*1.40 + 0.022 + vec3(0.044,0.050,0.056)*deep, black);
        floorC = mix(floorC, mix(floorC*0.62, lift, darker), near);
      }
      // 主役: 彩度と明るさを立てる。四すみでも沈ませない
      float lum = dot(under, vec3(0.27,0.62,0.11));
      vec3 subj = max(mix(vec3(lum), under, 1.16), 0.0) * 1.14 * mix(vec3(0.82,0.82,0.90), vec3(1.08,1.03,0.98), lamp);
      subj *= 1.0 + clamp(facing*1.2, -0.10, 0.22);
      subj = mix(subj, waterCol, 0.035*clamp(th, 0.0, 1.5));
      c = mix(floorC, subj, fm);
      // 黒い子の輪郭に、月あかりの銀の線を 1 本(外がわだけ。左上ほど明るい)
      if((v == 5 || v == 6 || v == 7) && nb4.a > 0.002 && us.a < 0.9){
        vec2 r = vec2(0.036)/uVis;
        float line = 0.0;
        for(int i=0;i<4;i++){
          vec2 d = i == 0 ? vec2(0.7,-0.7) : (i == 1 ? vec2(-0.7,0.7) : (i == 2 ? vec2(0.7,0.7) : vec2(-0.7,-0.7)));
          vec4 s = texture2D(tUnder, ruv + d*r);
          float dark = smoothstep(0.55, 0.85, s.a)*(1.0 - smoothstep(0.014, 0.040, dot(s.rgb, vec3(0.27,0.62,0.11))));
          line = max(line, dark*(i == 0 ? 1.0 : (i == 1 ? 0.45 : 0.7)));       // uv は上が +y
        }
        c = mix(c, vec3(0.50,0.60,0.76), line*(1.0 - smoothstep(0.35, 0.9, us.a))*0.80);
      }
      // 川床: 緑の水に沈む魚に、背の明るい縁(灯りは左上)
      if(uFest == 2 && fm > 0.05){
        float a1 = texture2D(tUnder, ruv + vec2(-0.050, 0.060)/uVis).a;
        float a2 = texture2D(tUnder, ruv + vec2(-0.025, 0.030)/uVis).a;
        c += vec3(0.62,0.82,0.55) * fm * (1.0 - smoothstep(0.1, 0.8, min(a1, a2))) * 0.42;
      }
      float open = 1.0 - 0.85*cover;              // さわぎの水の表情は、主役の上では弱く
      float refl = 0.30*(1.0 - cover);            // 映りこみ(灯・金の点・月)は主役の上に重ねず、強さも 3 割
      c += uSky * clamp(facing*1.3 - 0.03, 0.0, 0.35) * 0.30 * (1.0 - cover);

      // ---- 場ごとの水面 ----
      if(v == 0){          // 宵の口: 暮れ残りの空の帯(茜から藍へ)
        float yy = p.y + slope.y*5.0 + slope.x*2.0 + 0.5*sin(p.x*0.7 + 1.0);
        float rip = 0.62 + 0.38*sin(yy*8.0 + 4.0*vnoise(p*vec2(0.8,2.0) + t*0.2));
        float red = exp(-pow((yy + 3.3)/1.15, 2.0));
        float vio = exp(-pow((yy + 1.2)/1.6, 2.0));
        vec3 bandC = vec3(0.80,0.185,0.035)*red + vec3(0.130,0.055,0.190)*vio;
        if(uFest == 3) bandC = vec3(0.04,0.30,0.42)*red + vec3(0.20,0.03,0.36)*vio;      // 夜行の空は青緑と紫
        c += bandC * rip * refl * 0.90;
        c += vec3(0.55,0.30,0.06)*exp(-pow((yy + 4.1)/0.45, 2.0)) * rip * refl * 0.6 * (uFest == 3 ? 0.15 : 1.0);
      } else if(v == 2){   // 金魚小路: 金のきらめき
        vec2 gp = p*2.2 + slope*2.0; vec2 gi = floor(gp); float h = hash12(gi);
        if(h > 0.90){ vec2 q = fract(gp) - 0.5; float tw = max(sin(t*2.2 + h*60.0), 0.0);
          float st = exp(-abs(q.x)*40.0)*exp(-abs(q.y)*7.0) + exp(-abs(q.y)*40.0)*exp(-abs(q.x)*7.0);
          c += vec3(1.3,0.85,0.30)*st*tw*refl; }
      } else if(v == 3){   // 風の場: 右から左へ流れるさざ波
        float a1 = (p.x + t*1.7)*3.4 + p.y*1.3 + 3.5*vnoise(vec2((p.x + t*1.7)*0.5, p.y*1.1));
        float ln = pow(max(sin(a1), 0.0), 14.0) * smoothstep(0.35, 0.75, vnoise(vec2((p.x+t*1.7)*0.8, p.y*2.4)));
        c += vec3(0.30,0.85,0.72)*ln*0.34*refl;
      } else if(v == 5){   // 蓮の池: ほたるの映り
        vec2 gp = p*0.85 + vec2(sin(p.y+t*0.3), cos(p.x-t*0.2))*0.2; vec2 gi = floor(gp); float h = hash12(gi+4.0);
        if(h > 0.72){ vec2 q = fract(gp) - 0.5 - 0.3*vec2(sin(t*0.7+h*30.0), cos(t*0.9+h*50.0)) + slope*1.5;
          float bl = 0.5 + 0.5*sin(t*1.8 + h*40.0);
          c += vec3(0.55,0.95,0.12)*exp(-dot(q*vec2(1.0,0.6),q*vec2(1.0,0.6))*260.0)*bl*0.9*refl; }
      } else if(v == 6){   // 水鏡: 星と天の川
        vec2 sp = p + slope*1.4;
        float d = dot(sp - vec2(-0.3,-0.5), normalize(vec2(0.80,0.52)));
        float band = exp(-d*d*0.55);
        float neb = fbm(sp*1.3 + 5.0);
        c += (vec3(0.030,0.050,0.130)*neb + vec3(0.085,0.060,0.135)*smoothstep(0.45,0.75,neb) + vec3(0.05,0.07,0.11)*fbm(sp*4.0)) * band * 1.25 * refl;
        for(int k=0;k<2;k++){
          float sc = k==0 ? 2.6 : 6.5; vec2 gp = sp*sc + float(k)*13.0; vec2 gi = floor(gp); float h = hash12(gi);
          float lim = (k==0 ? 0.86 : 0.90) - band*0.22;
          if(h > lim){ vec2 q = fract(gp) - 0.5 - (vec2(hash12(gi+1.0), hash12(gi+2.0))-0.5)*0.6;
            float tw = 0.6 + 0.4*sin(t*2.0 + h*90.0);
            c += mix(vec3(0.7,0.85,1.3), vec3(1.3,1.0,0.7), hash12(gi+3.0)) * exp(-dot(q,q)*(k==0 ? 240.0 : 160.0)) * tw * (k==0 ? 1.3 : 0.55) * refl; }
        }
      } else if(v == 7){   // 花火: 水面に散った色の名残
        vec2 gp = p*vec2(1.7,3.4) + slope*vec2(5.0,3.0); vec2 gi = floor(gp); float h = hash12(gi+9.0);
        if(h > 0.78){ vec2 q = fract(gp) - 0.5; float tw = max(sin(t*1.3 + h*70.0), 0.0);
          vec3 hue = 0.5 + 0.5*cos(6.2831*(vec3(0.0,0.33,0.67) + h*7.3));
          c += hue*hue*exp(-(q.x*q.x*14.0 + q.y*q.y*80.0))*tw*0.55*refl; }
      }

      if(v == 8){          // 金魚鉢: 月明かりと、夜空の映り
        float sheen = fbm(p*vec2(0.45,0.75) + slope*3.5 + vec2(t*0.025, -t*0.018));
        c += vec3(0.055,0.105,0.230)*smoothstep(0.48,0.80,sheen)*refl;
        c += vec3(0.16,0.24,0.42)*smoothstep(0.35, 1.0, length(p - vec2(0.7,0.9))/3.75)*smoothstep(0.55,0.75,sheen)*refl;
        vec2 gp = p*3.0 + slope*2.0; vec2 gi = floor(gp); float h = hash12(gi+11.0);
        if(h > 0.95){ vec2 q = fract(gp) - 0.5; c += vec3(0.7,0.85,1.2)*exp(-dot(q,q)*220.0)*(0.6+0.4*sin(t*2.0+h*80.0))*0.8*refl; }
      }

      // ---- 縁日ごとの映り込み ----
      if(uFest == 1){        // 神社の宵宮: 水に揺れる朱の鳥居
        vec2 q = p - vec2(0.0, -2.3) + vec2(slope.x*1.8 + 0.07*sin(p.y*6.0 + t*1.7), slope.y*0.9);
        if(abs(q.x) < 2.8 && q.y > -2.6 && q.y < 2.8){
          float ax = abs(q.x);
          float kasa = max(ax - 2.35, abs(q.y + 1.80 + 0.055*q.x*q.x - 0.12) - 0.17);    // 笠木(はしが反る)
          float nuki = max(ax - 1.95, abs(q.y + 1.05) - 0.095);
          float post = max(abs(ax - 1.45) - (0.15 + 0.012*q.y), max(-1.8 - q.y, q.y - 2.6));
          float mid = max(ax - 0.11, abs(q.y + 1.42) - 0.30);
          float m = 1.0 - smoothstep(-0.04, 0.07, min(min(kasa, nuki), min(post, mid)));
          float band = vnoise(vec2(q.x*1.6, q.y*9.0 - t*1.4));
          m *= (0.45 + 0.55*smoothstep(0.10, 0.36, band)) * (1.0 - smoothstep(1.2, 2.6, q.y)*0.85);
          c = mix(c, vec3(0.90,0.060,0.012)*(0.75 + 0.6*band), m*0.82*refl);
          c += vec3(0.25,0.03,0.0)*exp(-dot(q*vec2(0.55,0.7), q*vec2(0.55,0.7)))*0.25*refl;
        }
      } else if(uFest == 2){ // 川床: いつも右から左へ流れる筋と、青竹の照り
        float x = p.x + t*1.15;
        float n = vnoise(vec2(x*0.55, p.y*3.3 + 1.5*vnoise(vec2(x*0.4, p.y*0.7)) + slope.y*3.0));
        float ln = pow(1.0 - abs(n*2.0 - 1.0), 12.0) * smoothstep(0.35, 0.8, vnoise(vec2(x*0.9, p.y*1.3 + 7.0)));
        c += vec3(0.32,0.66,0.46)*ln*0.22*refl;
        c += vec3(0.02,0.07,0.035)*smoothstep(3.0, 4.0, abs(p.x))*refl;
      } else if(uFest == 3){ // 夜行: 紫の靄と、水の下をさまよう鬼火
        float veil = fbm(p*vec2(0.38,0.62) + vec2(t*0.045 + 0.25*sin(p.y*0.8 + t*0.3), -t*0.03) + slope*2.0);
        c = mix(c, vec3(0.085,0.040,0.215), smoothstep(0.48,0.76,veil)*0.38*(1.0 - cover));
        c += vec3(0.10,0.20,0.34)*smoothstep(0.66,0.80,veil)*0.5*refl;
        for(int i=0;i<4;i++){
          float fi = float(i);
          vec2 o = vec2(2.7*sin(t*(0.11+0.03*fi) + fi*2.4), 4.6*sin(t*(0.083+0.017*fi) + fi*4.1 + 1.0));
          vec2 q = p - o + slope*2.0;
          q.y *= q.y > 0.0 ? 1.8 : 0.75;               // 上(奥)へ尾を引く
          q.x += 0.10*sin(q.y*9.0 - t*6.0 + fi)*smoothstep(0.0, -0.8, q.y);
          float d2 = dot(q,q);
          if(d2 < 2.0){
            float fl = 0.75 + 0.25*sin(t*9.0 + fi*3.0);
            c += (vec3(0.10,0.34,0.95)*exp(-d2*5.5)*0.65 + vec3(0.75,0.95,1.0)*exp(-d2*55.0)*0.8)*fl*refl;
          }
        }
      }

      // ---- 提灯や灯籠の映り込み: 光の柱が、横のさざなみでちぎれる ----
      float a = 0.0, k = 0.0, halo = 0.0;
      #define LAN(X,Z,W,H,S,I) { if(abs(p.x-(X)) < (W)*2.4+0.75 && abs(p.y-(Z)) < (H)*1.75+0.3){ vec2 sv = streak(p, slope, vec2(X,Z), vec2(W,H), S); a += sv.x*(I); k += sv.y*(I); } \
        vec2 g = (p - vec2(X,Z) + vec2(slope.x*2.0, 0.0))/vec2((W)*2.6, (H)*1.15); halo += exp(-dot(g,g)*1.6)*(I); }
      float nL = uVLanN[v];
      if(nL > 5.0){
        LAN(-3.05,-3.80, 0.27, 2.45, 1.0, 1.00)
        LAN(-1.55,-4.95, 0.21, 1.60, 2.3, 0.92)
        LAN(-0.05,-5.45, 0.17, 1.15, 3.9, 0.80)
        LAN( 2.70,-4.15, 0.27, 2.35, 5.1, 1.00)
        LAN( 3.40, 0.35, 0.18, 1.85, 6.4, 0.72)
        LAN(-3.45, 2.05, 0.19, 1.95, 7.7, 0.72)
        LAN( 2.75, 4.55, 0.19, 1.45, 8.8, 0.55)
      } else if(nL > 2.0){
        LAN(-3.00,-3.90, 0.22, 2.00, 1.0, 0.90)
        LAN( 2.90,-4.20, 0.22, 2.00, 5.1, 0.90)
        LAN(-3.45, 2.60, 0.16, 1.40, 7.7, 0.55)
      } else if(nL > 0.5){
        LAN(-3.00,-3.00, 0.36, 3.00, 2.0, 0.85)
      }
      float P = uVLanI[v];
      vec3 lanC = uVLan[v];
      c += lanC * halo * 0.070 * P * refl;
      c = mix(c, lanC*1.45, clamp(a*0.85*P, 0.0, 0.90)*refl);
      c += uVCore[v] * k * 0.95 * P * refl;
      // 灯った提灯の数だけ、奥に暖かい照り返し
      c += uLan * uLit*0.022 * exp(-(p.y+6.5)*0.6) * (0.7+0.6*sin(p.x*3.0+slope.x*20.0+t));
      // きらめき
      vec3 n = normalize(vec3(-slope.x - fine.x*0.16, 1.0, -slope.y - fine.y*0.16));
      vec3 V = normalize(cameraPosition - vW);
      vec3 H = normalize(V + normalize(vec3(-0.12, 1.0, -0.62)));
      float spec = pow(max(dot(n,H),0.0), 1100.0);
      float tw = smoothstep(0.55, 0.9, vnoise(p*2.3 + vec2(t*0.35, -t*0.5)));
      c += uKey * spec * (0.10 + 2.0*tw) * uGloss * (1.0 - 0.6*lamp) * (v == 6 ? 0.3 : 1.0) * 0.5*(1.0 - cover);
      // ポイの波の輪を読ませる
      c += mix(uSky*1.8, uKey, 0.45) * smoothstep(0.05, 0.55, -simS.y*0.8+simS.x*0.35) * 0.45*(1.0 - 0.8*cover);
      c *= 1.0 - smoothstep(0.05, 0.5, simS.y)*0.26;

      // ---- さわぎ ----
    #if MK == -1 || MK == 1
      if(uRain > 0.001){     // 夕立: 鉛色の空、雨の輪、渦の筋、稲光
        float l = dot(c, vec3(0.27,0.62,0.11));
        c = mix(c, vec3(l)*vec3(0.82,0.95,1.15), uRain*0.55*(1.0-fm*0.75));
        float cloud = fbm(p*0.45 + vec2(t*0.12, -t*0.09) + slope*3.0);
        c = mix(c, vec3(0.135,0.170,0.225), smoothstep(0.35,0.8,cloud)*0.55*uRain*open);
        vec2 q = p*vec2(1.0, 0.68); float rr = length(q), an = atan(q.y, q.x);
        float sw1 = sin(an*3.0 + rr*2.6 - t*3.2 + 2.5*vnoise(vec2(rr*1.5 - t, an*2.0)));
        c += vec3(0.35,0.50,0.66) * pow(max(sw1,0.0), 7.0) * smoothstep(0.6,1.8,rr) * smoothstep(0.30,0.75,vnoise(vec2(rr*3.0, an*5.0 - t*2.0))) * 0.55*uRain*open;
        for(int i=0;i<2;i++){                       // 雨の輪: 大小まばらに広がる
          float fi = float(i);
          vec2 gp = p*(0.80+fi*0.55) + fi*7.7; vec2 gi = floor(gp);
          float h = hash12(gi+fi*31.0);
          float ph = fract(t*(0.9+0.6*h) + h*9.0);
          vec2 d = fract(gp) - 0.5 - (vec2(hash12(gi+1.7), hash12(gi+5.3))-0.5)*0.30;
          float rd = length(d), R = 0.03 + ph*0.42;
          float fa = (1.0-ph)*(1.0-ph)*step(0.30, h);
          c += vec3(0.60,0.74,0.95) * (exp(-pow((rd-R)/0.016, 2.0)) + 0.5*exp(-pow((rd-R*0.55)/0.014, 2.0))) * fa * 0.80*uRain;
          c += vec3(0.8,0.9,1.0) * exp(-rd*rd*700.0) * step(ph, 0.10) * uRain;
        }
        {                                             // 斜めに落ちる雨の筋
          vec2 rp = vec2(p.x + p.y*0.22, p.y - t*13.0);
          vec2 gp = rp*vec2(5.5, 0.55); vec2 gi = floor(gp); float h = hash12(gi+40.0);
          if(h > 0.62){ vec2 q = fract(gp) - vec2(0.2 + 0.6*hash12(gi+2.0), 0.5);
            c += vec3(0.55,0.68,0.88) * exp(-q.x*q.x*220.0) * smoothstep(0.42, 0.0, abs(q.y)) * 0.38*uRain; }
        }
        c += vec3(0.55,0.68,0.95) * uFlash * (0.35 + 0.65*smoothstep(0.3,0.8,cloud));
      }
    #endif
    #if MK == -1 || MK == 2
      if(uSun > 0.001){      // かめの昼寝: 金色の木もれ日と泡
        float dap = fbm(p*0.80 + vec2(sin(t*0.17), cos(t*0.13))*0.8 + slope*1.5);
        float bright = smoothstep(0.18, 0.55, dot(c, vec3(0.27,0.62,0.11)));   // 白い床では足さない
        c = mix(c, mix(c*vec3(1.55,1.20,0.62) + vec3(0.040,0.024,0.000), c*vec3(0.86,0.66,0.34), bright), uSun*0.75*(1.0-fm*0.8));
        c += vec3(0.62,0.40,0.07) * smoothstep(0.48,0.72,dap) * uSun * 0.55 * open * (1.0 - 0.7*bright);
        c += vec3(0.90,0.62,0.16) * causAt(p*0.607 + slope*0.3, 0, 2.6) * 0.13 * uSun * open * (1.0 - 0.7*bright);
        for(int i=0;i<2;i++){
          float fi = float(i);
          vec2 gp = (p + vec2(0.15*sin(t*0.6+p.y), t*(0.22+0.1*fi)))*(1.1+fi*0.9) + fi*3.3; vec2 gi = floor(gp);
          float h = hash12(gi+fi*17.0);
          if(h > 0.86){
            vec2 d = fract(gp) - 0.5 - (vec2(hash12(gi+2.2), hash12(gi+6.1))-0.5)*0.55;
            float R = 0.06 + 0.17*hash12(gi+8.8), rd = length(d);
            float ring = exp(-pow((rd-R)/0.018, 2.0));
            float hi = exp(-dot(d - vec2(-0.4,-0.4)*R, d - vec2(-0.4,-0.4)*R)*1400.0);
            c += (vec3(1.0,0.86,0.50)*ring*0.60 + vec3(1.0)*hi*0.9 + vec3(0.10,0.07,0.01)*step(rd,R)) * uSun;
          }
        }
      }
    #endif
    #if MK == -1 || MK == 3
      if(uFrog > 0.001){     // かえるの合唱: 緑の灯、拍の同心の輪
        c = mix(c, c*vec3(0.55,1.35,0.55) + vec3(0.0,0.022,0.004), uFrog*0.75*(1.0-fm*0.85));
        vec2 cs[4]; cs[0]=vec2(-1.8,-2.0); cs[1]=vec2(1.6,0.8); cs[2]=vec2(-1.2,3.0); cs[3]=vec2(1.2,-3.2);
        for(int i=0;i<4;i++){
          float d = length(p + slope*0.4 - cs[i]);
          c += vec3(0.35,0.95,0.28) * exp(-pow((d-1.05)/0.035, 2.0)) * (0.20 + 0.5*exp(-uBeatAge*5.0)) * uFrog * open;
          float R = 0.15 + uBeatAge*2.3;
          c += vec3(0.60,1.00,0.35) * exp(-pow((d-R)/0.05, 2.0)) * exp(-uBeatAge*2.6) * uBeatPow * uFrog * open;
          c += vec3(0.60,1.00,0.35) * exp(-pow((d-R*0.62)/0.035, 2.0)) * exp(-uBeatAge*3.2) * uBeatPow * uFrog * 0.6 * open;
          c += vec3(0.20,0.55,0.08) * exp(-d*d*1.1) * (0.10 + 0.35*exp(-uBeatAge*6.0)) * uFrog * open;
        }
      }
    #endif
    #if MK == -1 || MK == 4
      if(uMiko > 0.001){     // かに神輿: 主役は子ガニ。水は深い臙脂から濃紺、金の筋はひかえめに
        float rr = length((p - vec2(0.0,0.2))*vec2(1.0,0.8));
        float an = atan(p.y - 0.2, p.x);
        float rays = smoothstep(0.0, 0.5, sin(an*16.0 + t*0.55 + slope.x*8.0));
        vec3 water = mix(vec3(0.085,0.006,0.022), vec3(0.010,0.010,0.055), smoothstep(1.0, 4.6, rr));
        water += vec3(0.085,0.038,0.003)*rays*(0.45 + 0.55*exp(-rr*rr*0.05));
        float wv = sin(rr*5.2 - t*5.0 + slope.x*10.0);
        water += vec3(0.45,0.27,0.05) * pow(max(wv,0.0), 18.0) * 0.30 * exp(-rr*0.18);
        water += vec3(0.50,0.30,0.06) * exp(-pow((rr-0.3-uBeatAge*5.0)/0.14, 2.0)) * exp(-uBeatAge*2.2) * uBeatPow * 0.6;
        c = mix(c, water + c*vec3(0.22,0.14,0.12), uMiko*0.86*(1.0-fm*0.96));
        // 子ガニや魚のまわりに、影と金色のふちを付けて浮かせる
        float nb = 0.0;          // まわりの平均 = ふちほど濃く、外へなめらかに消える
        for(int i=0;i<6;i++){
          float g = float(i)*1.0472;
          nb += texture2D(tUnder, ruv + vec2(cos(g), sin(g))*0.052/uVis).a;
        }
        nb /= 6.0;
        float shadowA = texture2D(tUnder, ruv + vec2(-0.16, 0.20)/uVis).a;
        c *= 1.0 - 0.55*smoothstep(0.3, 0.9, shadowA)*(1.0-fm)*uMiko;
        c += vec3(0.42,0.27,0.09) * smoothstep(0.02, 0.55, nb)*(1.0-fm)*uMiko;
      }
    #endif
    #if MK == -1 || MK == 5
      if(uFull > 0.001){     // 満月: 濃紺の水に、締まった銀の照り
        float l = min(dot(c, vec3(0.27,0.62,0.11)), 0.55);
        // 明暗を立てる: 暗い所は濃紺へ沈め、明るい所だけが銀になる
        vec3 silver = vec3(0.0025,0.0085,0.050) + vec3(0.30,0.50,0.95)*pow(l, 1.35)*0.62;
        float veil = fbm(p*vec2(0.7,1.6) + slope*5.0 + vec2(t*0.08, -t*0.05));
        silver += vec3(0.20,0.34,0.66) * smoothstep(0.56,0.74,veil) * 0.55 + vec3(0.60,0.74,1.00) * smoothstep(0.70,0.80,veil) * 0.45;
        silver += vec3(0.55,0.70,1.00) * smoothstep(0.05, 0.22, facing) * 0.22;      // 波の背が銀に光る
        c = mix(c, silver, uFull*0.90*(1.0-fm*0.92)*(1.0-0.65*uMiko));
        vec2 gp = p*vec2(2.6,5.0) + slope*vec2(4.0,2.0); vec2 gi = floor(gp); float h = hash12(gi+2.0);
        if(h > 0.80){ vec2 q = fract(gp) - 0.5; float g = max(sin(t*2.6 + h*80.0), 0.0);
          c += vec3(0.9,1.0,1.25)*exp(-(q.x*q.x*20.0 + q.y*q.y*110.0))*g*g*0.45*uFull*(1.0 - cover)*(1.0 - min(abs(p.x)/5.0, 0.7)); }
      }

    #endif
      // ---- 花火 ----
    #if VID == -1 || VID == 7
      for(int i=0;i<3;i++){
        float age = uFw[i].z;
        if(uFw[i].w <= 0.0 || age > 2.2) continue;
        vec2 q = p - uFw[i].xy + slope*0.9;          // 輪郭のはっきりした細い光
        q.y += age*age*0.22;
        float r = length(q), an = atan(q.y, q.x);
        float R = 3.0*(1.0 - exp(-age*3.2));
        float fade = (2.6*exp(-age*4.5) + 0.35*exp(-age*1.3)) * smoothstep(0.0, 0.05, age) * uFw[i].w;   // 開いた直後だけ明るい
        float seg = an*22.0/6.2831; float id = floor(seg + 0.5); float h = hash12(vec2(id, float(i)+3.0));
        float across = (seg - id)*6.2831/22.0*r;
        float Ri = R*(0.86 + 0.24*h);
        float tail = exp(-pow(across/0.022, 2.0)) * smoothstep(Ri*0.45, Ri, r) * step(r, Ri);
        float head = exp(-(across*across + (r-Ri)*(r-Ri))/0.0030);
        float in2 = exp(-pow(across/0.024, 2.0)) * exp(-pow((r-R*0.45)/0.09, 2.0)) * step(0.45, h);
        c += uFwC[i] * (tail*0.9 + head*2.4 + in2*1.0) * fade * refl;
        c += uFwC[i] * 0.05 * exp(-age*6.0) * uFw[i].w * (1.0 - cover);   // 全体が一瞬だけ、ほのかに照る
      }

    #endif
      // ふちの水ぎわ
      float rad = (v == 2) ? 1.15 : 0.05;
      vec2 bq = abs(p) - vec2(4.0, 6.5) + rad;
      edge = -(min(max(bq.x,bq.y),0.0) + length(max(bq,0.0)) - rad);
      if(v == 8) edge = 3.75 - length(p);
      float lip = edge + 0.022*sin((p.x+p.y)*4.0 + t*2.2) + slope.x*0.3;
      c *= mix(0.45 + 0.55*smoothstep(0.0, 0.65, edge), 1.0, fm*0.5);
      c += mix(uKey, lanC, 0.35) * (1.0-smoothstep(0.010, 0.048, lip)) * (0.05 + 0.45*smoothstep(0.35,0.8,vnoise(p*1.6+t*0.35)));

      // 場の替わり目の大波
    #if VID == -1
      if(uFront > -50.0){
        float fd = frontDist(p, t);
        float crest = exp(-pow(fd/0.16, 2.0)) + 0.5*exp(-pow((fd-0.6)/0.22, 2.0));
        c = mix(c, vec3(0.75,0.90,0.95), clamp(crest,0.0,1.0)*(0.35 + 0.65*smoothstep(0.35,0.75,vnoise(p*4.0 + vec2(0.0, t*3.0)))) * 0.9);
        c *= 1.0 - 0.35*exp(-pow((fd+0.5)/0.3, 2.0));
      }
    #endif

    #elif STYLE == 1
      // ---- 動く木版画 ----
      c = under;
      vec2 wp = p + slope*1.2;
      float aa = fwidth(p.x)*1.1;
      // 流水紋: 場所を決めて数本ずつ、両はしが細る筆の線
      float flow = 0.0;
      #define FLOW(CX,CZ,LX,LZ,PH,N) { vec2 q = wp - vec2(CX,CZ); q.x -= 0.18*sin(t*0.35+PH); \
        float u = q.x/(LX); if(abs(u)<1.0){ float bend = 0.20*sin(q.x*2.1 + PH + t*0.55) + 0.06*sin(q.x*4.7 - t*0.8); \
        float v = (q.y - bend)/(LZ); float idx = floor(v+0.5); if(abs(idx) <= N){ float d = abs(v-idx)*(LZ); \
        float taper = (1.0-u*u) * (1.0 - abs(idx)/(N+1.6)); \
        float wdt = 0.040*taper*(0.55+0.45*sin(q.x*1.7+idx*2.0+PH)); \
        flow = max(flow, (1.0-smoothstep(wdt-aa*0.6, wdt+aa*0.6, d))*step(0.006,wdt)); } } }
      FLOW(-2.3,-4.3, 2.0, 0.26, 0.3, 2.0)
      FLOW( 2.6,-1.6, 1.7, 0.24, 2.1, 1.0)
      FLOW(-2.8, 1.9, 1.5, 0.23, 4.0, 1.0)
      FLOW( 1.7, 4.7, 2.2, 0.25, 5.2, 2.0)
      FLOW( 0.6,-5.7, 1.5, 0.20, 1.4, 1.0)
      c = mix(c, uLine, flow*0.92);
      // 提灯: 朱の平らな形
      float a = 0.0, core = 0.0;
      #define LAN(X,Z,W,H,S) { a = max(a, slabs(p, slope, vec2(X,Z), W, H, S, aa*0.6)); core = max(core, slabs(p, slope, vec2(X,Z), (W)*0.42, (H)*0.62, S, aa*0.6)); }
      LAN(-3.10,-4.9, 0.36, 1.10, 1.0)
      LAN(-1.30,-5.7, 0.26, 0.70, 2.3)
      LAN( 2.95,-5.0, 0.36, 1.25, 5.1)
      LAN( 3.45,-0.2, 0.22, 0.80, 6.4)
      LAN(-3.50, 0.3, 0.22, 0.75, 7.7)
      LAN( 0.90,-6.0, 0.22, 0.45, 3.3)
      c = mix(c, uLan, a*0.95);
      c = mix(c, uLanCore, core*0.95);
      // 波の等高線。太さに強弱。高さがほぼ 0 の所には引かない
      float h = waveH(wp);
      float lv = h/0.022;
      float f = abs(fract(lv) - 0.5);                 // 0 が線の中心
      float g = max(length(simS)*e.x/0.022*0.0 + fwidth(lv), 1e-4);
      float press = smoothstep(0.25, 0.85, vnoise(p*1.7 + vec2(3.0, t*0.4)));
      float wid = (0.7 + 2.6*press) * smoothstep(0.35, 1.2, abs(lv));
      float line = (1.0 - smoothstep(wid-0.7, wid+0.7, f/g)) * step(0.05, wid) * smoothstep(0.007, 0.016, abs(h)) * (1.0 - smoothstep(0.14, 0.28, fwidth(lv)))
                 * smoothstep(0.010, 0.022, fwidth(lv))          // 平らな山の頂は塗りつぶれるので引かない
                 * (1.0 - 0.75*uCalm.z*(1.0 - smoothstep(0.85, 1.25, length(p-uCalm.xy))));
      c = mix(c, uInk, smoothstep(0.02, 0.06, -h)*0.10);
      c = mix(c, uLine, line);
      // 水ぎわ: 生成りの波線と墨
      float wl = edge - 0.10 - 0.045*sin((p.x - p.y)*5.5 + t*1.3) - 0.025*sin((p.x+p.y)*11.0 - t);
      float w1 = 0.022 + 0.026*vnoise(p*2.2);
      c = mix(c, uLine, 1.0-smoothstep(w1-aa, w1+aa, abs(wl)));
      c = mix(c, uDeep, (1.0-smoothstep(0.0, 0.07, wl))*step(wl,-w1)*0.9);

    #else
      // ---- ラムネの昼 ----
      float fog = 1.0 - exp(-th*0.55);
      c = under*mix(vec3(1.0), vec3(0.48,0.84,0.95), fog);
      c = mix(c, mix(uMid, uDeep, smoothstep(0.9, 2.2, th)), fog*0.42);
      // 空の白い映り込み(入道雲の切れはし)
      vec2 cp = p*vec2(0.42,0.30) + slope*2.6 + vec2(t*0.025, t*0.012);
      float cl = fbm(cp + 0.6*fbm(cp*1.7));
      float cloud = smoothstep(0.56, 0.80, cl) * smoothstep(1.0, -5.5, p.y + p.x*0.6);
      c = mix(c, vec3(0.93,0.98,1.0), cloud*0.50);
      // 窓のような細い光の帯
      float band = (p.x*0.55 + p.y*0.35) + slope.x*4.0 + slope.y*2.0;
      c += vec3(1.0) * (exp(-pow((band+2.6)*3.2,2.0))*0.20 + exp(-pow((band+1.85)*8.0,2.0))*0.18)*0.75;
      float crest = -slope.x*0.55 - slope.y*0.83;
      c += vec3(1.0)*smoothstep(0.035, 0.12, crest)*0.16;
      c += vec3(1.0)*smoothstep(0.10, 0.45, -simS.y*0.8+simS.x*0.35)*0.6;
      c *= 1.0 - smoothstep(0.08, 0.5, simS.y)*0.20;
      // 丸いきらきら(まれに十字)
      vec2 gp = p*1.6 + slope*3.0; vec2 gi = floor(gp);
      float r0 = hash12(gi);
      if(r0 > 0.80){
        vec2 q = fract(gp) - 0.5 - (vec2(hash12(gi+3.1), hash12(gi+7.7))-0.5)*0.55;
        float ph = sin(t*(1.6+2.0*hash12(gi+1.3)) + r0*40.0);
        float tw = smoothstep(0.1, 1.0, ph);
        float dot_ = 1.0 - smoothstep(0.05*tw, 0.075*tw+0.002, length(q));
        float star = step(0.93, r0) * max(exp(-abs(q.x)*90.0)*exp(-abs(q.y)*11.0), exp(-abs(q.y)*90.0)*exp(-abs(q.x)*11.0)) * tw;
        c = mix(c, vec3(1.2), clamp(dot_+star, 0.0, 1.0));
      }
      // ふち: 影と白い水ぎわ
      float shade = smoothstep(0.0, 0.85, min(p.y+6.5 + 0.1*sin(p.x*3.0+t), 4.0-p.x+0.25));
      c *= mix(vec3(0.50,0.72,0.86), vec3(1.0), shade);
      float lip = edge - 0.035 + 0.022*sin((p.x+p.y)*4.5 + t*2.4) + slope.x*0.2;
      c = mix(c, vec3(1.0), (1.0-smoothstep(0.012, 0.04, abs(lip)))*0.8);
    #endif

      // ---- 水に映る月 ----(金魚鉢では「月の石」を置いた時だけ)
    #if STYLE == 0
      vec3 cNoMoon = c;
    #endif
    #if STYLE == 0
      if(v != 8 || uMoon > 0.5)
    #endif
      {
        vec2 q = p - mix(vec2(1.35, -3.35), vec2(0.6, -2.7), uFull);
      #if STYLE == 0
        if(v == 8) q = p - vec2(-1.75, -1.85);
      #endif
        float br = sin(q.y*10.0 + t*1.5 + slope.x*9.0 + 1.6*sin(q.y*3.3 - t*0.9));
        q.x += slope.x*0.35 + (0.020*sin(q.y*9.0 + t*2.0) + 0.014*sin(q.y*23.0 - t*2.6)) * (0.5 + abs(q.y));
        q.y += slope.y*0.2;
        float R = 0.78 + 0.55*uFull;
      #if STYLE == 0
        if(v == 8) R = 0.52;
      #endif
        float d = length(q), aa = fwidth(p.x)*1.2;
        float m = moonMask(q, R, uMoon, aa);
        float disc = 1.0 - smoothstep(R-aa, R+aa, d);
        vec3 moonC = uGold*1.25;
      #if STYLE == 0
        if(uFest == 3) moonC = vec3(0.45,1.0,0.92);
      #endif
      #if STYLE == 1
        float tear = smoothstep(0.955, 0.985, br) * step(R*0.2, abs(q.y));
        float ringW = 0.028;
        if(uMoon < 0.5) c = mix(c, uLine, (1.0-smoothstep(ringW-aa, ringW+aa, abs(d-R)))*0.7*smoothstep(-0.6,0.2,br));
        c = mix(c, uLine, disc*(1.0-m)*0.07*step(0.5,uMoon));
        c = mix(c, moonC*0.95, m*(1.0-tear));
        float m2 = moonMask(q, R+0.06, uMoon, aa);
        c = mix(c, uInk, clamp(m2 - m, 0.0, 1.0)*0.8*step(0.5,uMoon));
      #else
        float brk = 0.55 + 0.45*smoothstep(-0.99, -0.72, br);
        float halo = exp(-max(d-R*0.7,0.0)*2.6);
      #if STYLE == 0
        float mare = smoothstep(0.42, 0.72, fbm(q*2.6 + 4.0));
        vec3 face = mix(vec3(0.96,0.82,0.50), vec3(0.55,0.44,0.26), mare) * (0.90 + 0.18*vnoise(q*11.0));
        face = mix(face, vec3(0.66,0.72,0.86)*(1.0 - 0.45*mare), uFull);
        float glow = exp(-max(d-R,0.0)*2.3) * (1.0 - disc*0.8);
        vec3 glowC = mix(vec3(0.95,0.78,0.42), vec3(0.55,0.72,1.0), uFull);
        if(uFest == 3){ face = mix(vec3(0.62,0.95,0.90), vec3(0.20,0.40,0.52), mare); glowC = vec3(0.30,0.85,0.90); }   // この世でない月
        float mk = (1.0 - cover)*mix(0.44, 0.62, uFull);          // 月も主役の下に、控えめに
        c += glowC * (glow*(0.030 + 0.042*uMoon + 0.10*uFull) + exp(-max(d-R,0.0)*9.0)*(1.0-disc)*0.05*uMoon) * mk;
        c += glowC * disc * (1.0-m) * 0.030 * mk;                 // 地球照
        c = mix(c, face, m*mix(brk, 1.0, 0.7*uFull)*0.95*mk);
        c += glowC * exp(-pow((d-R)*13.0,2.0)) * (uMoon<0.5 ? 0.20 : 0.0) * brk * mk;
      #else
        c = mix(c, vec3(1.0,0.96,0.72), halo*0.06*uMoon);
        c = mix(c, vec3(0.62,0.80,0.95), disc*(1.0-m)*0.18);
        c = mix(c, vec3(1.0,0.78,0.16), m*brk*0.92);
        c = mix(c, vec3(1.0), exp(-pow((d-R)*16.0,2.0)) * (uMoon<0.5 ? 0.55 : 0.25)*brk);
      #endif
      #endif
      }
    #if STYLE == 0
      if(v == 8) c = mix(cNoMoon, c, 0.42);      // 鉢では月は薄く、端に
    #endif

      // ---- 水の上のポイの影 ----
      if(uPoi.z > 0.001){
        vec2 q = p - uPoi.xy;
        float d = length(q);
        float blur = uPoi.w;
        float sh = (1.0 - smoothstep(1.0-blur, 1.05+blur, d));
        float hx = (1.0-smoothstep(0.1, 0.16+blur, abs(q.x))) * smoothstep(0.9,1.1,q.y) * (1.0-smoothstep(2.4,3.0,q.y));
        c *= 1.0 - max(sh, hx)*uPoi.z;
      }
      gl_FragColor = vec4(c, 1.0);
    }`;
  // VID = 場(-1 はどの場も)、MK = さわぎ(-1 は全部、0 なし、1 夕立 2 昼寝 3 合唱 4 神輿 5 満月)
  const make = (vid, mk) => new THREE.ShaderMaterial({ uniforms, defines: { STYLE: style, VID: vid, MK: mk }, vertexShader: WORLD_VERT, fragmentShader });
  const uber = make(-1, -1);
  const ready = new Map(), made = [uber];
  const geo = new THREE.PlaneGeometry(8.04, 13.04); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, uber); mesh.renderOrder = -10;

  // 場が 1 つに決まっていて、さわぎが 1 つ以下なら、専用のプログラムに替える(まだ出来ていなければ全部入り)
  const MOODU = [fxU.uRain, fxU.uSun, fxU.uFrog, fxU.uMiko, fxU.uFull];
  function select() {
    if (style !== 0) return;
    let mk = 0;
    for (let i = 0; i < 5; i++) if (MOODU[i].value > 0.001) mk = mk ? -1 : i + 1;
    const v = venue.uniforms.uVB.value;
    const fw = v !== 7 && fxU.uFw.value.some((f) => f.w > 0);
    const m = mk >= 0 && !fw && venue.progress === 0 ? ready.get(v * 8 + mk) : null;
    mesh.material = m ?? uber;
  }
  // 次に作るもの: 今の場 → 次の場 → 残り。さわぎ無しが先
  function nextKey() {
    const v0 = venue.uniforms.uVB.value;
    if (v0 === 8 && !ready.has(64)) return [8, 0];
    for (const [dv, mks] of [[0, [0]], [1, [0]], [0, [5, 4, 1, 2, 3]], [1, [5, 4, 1, 2, 3]], [2, [0, 5, 4, 1, 2, 3]], [3, [0, 5, 4, 1, 2, 3]], [4, [0, 5, 4, 1, 2, 3]], [5, [0, 5, 4, 1, 2, 3]], [6, [0, 5, 4, 1, 2, 3]], [7, [0, 5, 4, 1, 2, 3]]]) {
      const v = (v0 + dv) % 8;
      for (const mk of mks) if (!ready.has(v * 8 + mk)) return [v, mk];
    }
    return null;
  }
  let busy = null, gone = false;
  /** 専用プログラムを 1 つ裏で作る。並列コンパイルが無い端末では作らない(止まるので) */
  function warm(renderer, camera, scene, target) {
    if (style !== 0 || gone || venue.day) return null;
    if (busy) return busy;
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) return null;
    const key = nextKey();
    if (!key) return null;
    const m = make(...key);
    made.push(m);
    const dummy = new THREE.Mesh(geo, m);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(target);          // 描く先によってプログラムが変わる
    const p = renderer.compileAsync(dummy, camera, scene);
    renderer.setRenderTarget(prev);
    return (busy = p.then(() => { ready.set(key[0] * 8 + key[1], m); busy = null; return true; }));
  }
  return { mesh, uniforms, select, warm, get programs() { return ready.size; }, dispose() { gone = true; geo.dispose(); made.forEach((m) => m.dispose()); } };
}
