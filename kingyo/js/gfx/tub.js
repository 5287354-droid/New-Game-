// 器(底・側面・ふち)、台、提灯。
import * as THREE from '../../vendor/three.min.js';
import { WORLD_VERT } from './glsl.js';
import { NOISE_TEX, noiseUniforms } from './noise.js';
import { CAUSTIC_TEX } from './caustics.js';
import { CAUSTIC_GLSL, FLOOR_Y } from './shared.js';
import { VENUE_GLSL, POND_GLSL } from './venue.js';

const col = (h) => new THREE.Color(h);
const styleOf = (t) => (t.style === 'real' ? 0 : t.style === 'print' ? 1 : 2);
const SLOPE = 0.34; // 側面が底へ向かってすぼむ量
const GAP = 1.42;   // 提灯の間隔(360×640 でも右上の札に隠れない幅)

export function createTub(theme, shared, sim, venue) {
  const STYLE = styleOf(theme);
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const base = {
    ...venue.uniforms,
    ...noiseUniforms(),
    tCaus: { value: null }, tFA: { value: null }, tFB: { value: null }, uBakeV: { value: 0 },
    uStones: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uStoneN: { value: 0 },
    uPads: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) }, uPadN: { value: 0 },
    uFlash: { value: new THREE.Color(0, 0, 0) }, uTexel: { value: new THREE.Vector2(1 / 192, 1 / 312) },
    uTime: shared.uTime, tWave: { value: null }, uClip: { value: 0 },
    uBase: { value: col(theme.floor.base) }, uPat: { value: col(theme.floor.pattern) }, uLine: { value: col(theme.floor.line) },
    uCaus: { value: col(theme.caustics.color) }, uCausP: { value: theme.caustics.power },
    uCausS: { value: theme.caustics.scale }, uCausV: { value: theme.caustics.speed }, uCausK: { value: theme.caustics.sharp },
    uKey: { value: col(theme.key.color) }, uRim: { value: col(theme.rim.color) },
    uWood: { value: col(theme.wall.wood) }, uEdge: { value: col(theme.wall.edge) },
    uInk: { value: col(theme.ink ?? 0x1d1a1f) }, uLan: { value: col(theme.lanterns.color) },
    uPoi: { value: new THREE.Vector4(0, 0, 0, 0) },
    uLit: { value: 0 },
  };
  const mat = (frag, extra = {}, params = {}) => keep(new THREE.ShaderMaterial({
    uniforms: { ...base, ...extra }, defines: { STYLE }, vertexShader: WORLD_VERT, ...params,
    fragmentShader: /* glsl */`
      uniform float uTime, uClip, uCausP, uCausS, uCausV, uCausK, uLit; uniform sampler2D tWave;
      uniform vec3 uBase, uPat, uLine, uCaus, uKey, uRim, uWood, uEdge, uInk, uLan; uniform vec4 uPoi;
      uniform vec3 uStones[6], uPads[12], uFlash; uniform int uStoneN, uPadN; uniform vec2 uTexel;
      varying vec3 vW; varying vec3 vN;
      ${NOISE_TEX}
      ${CAUSTIC_GLSL}
      ${CAUSTIC_TEX}
      ${VENUE_GLSL}
      uniform sampler2D tFA, tFB; uniform int uBakeV;
      // 床の柄(側面でも同じ物を使う)
      vec3 floorColor(vec2 p, int v){
        float aa = fwidth(p.x)*1.1;
      #if STYLE == 0
        vec3 vb = uVFloor[v];
        if(v == 2){          // 朱塗りのたらい: 青磁の底に、同じ色の少し濃い梅と淡い輪
          vec3 c = vb*(0.95 + 0.09*fbm(p*1.4));
          vec2 g = p/2.3; float row = floor(g.y); g.x += mod(row,2.0)*0.5; vec2 id = floor(g);
          vec2 q = (fract(g) - 0.5)*2.3; float h = hash12(id);
          float r = length(q), an = atan(q.y, q.x);
          float flower = 1.0 - smoothstep(-aa, aa, r - (0.30 + 0.09*cos(an*5.0 + h*6.0))*(0.7+0.6*h));
          c = mix(c, vb*vec3(0.30,0.48,0.56), flower*step(0.40,h));      // 赤い花は和金とまぎれるので、影の色で
          c = mix(c, vb*1.35, (1.0-smoothstep(0.020,0.020+aa,abs(r-0.62)))*step(h,0.45)*0.6);
          c = mix(c, vb*1.35, (1.0-smoothstep(0.07,0.07+aa,r))*step(0.45,h)*0.6);
          return c;
        }
        if(v == 3){          // 淡い緑の砂。風紋が右から左へ
          float w = fbm(p*0.7)*3.0;
          float rip = sin(p.x*5.5 + p.y*1.4 + w*2.5);
          vec3 c = vb*(0.80 + 0.20*smoothstep(-0.8,0.9,rip));
          c *= 0.86 + 0.28*vnoise(p*26.0);
          c = mix(c, vec3(0.55,0.62,0.40), step(0.90, vnoise(p*13.0+3.0))*0.6);
          return c;
        }
        if(v == 4){          // 玉砂利
          vec4 cb = cobble(p*2.6);
          vec3 tone = cb.w < 0.55 ? vb : (cb.w < 0.80 ? vb*vec3(0.55,0.60,0.62) : (cb.w < 0.93 ? vec3(0.28,0.22,0.13) : vec3(0.36,0.40,0.36)));
          float round_ = clamp(1.0 - dot(cb.xy,cb.xy)*2.2, 0.0, 1.0);
          float lit = clamp(dot(cb.xy, vec2(0.6,-0.8))*1.5 + 0.75, 0.3, 1.5);
          vec3 c = tone*(0.35 + 0.85*sqrt(round_))*lit*(0.85+0.3*vnoise(p*18.0));
          return c*mix(0.18, 1.0, smoothstep(0.02, 0.20, cb.z));
        }
        if(v == 5){          // 泥の深い底。沈んだ葉と根
          vec3 c = vb*(0.45 + 0.9*fbm(p*1.3));
          c = mix(c, vec3(0.010,0.022,0.008), smoothstep(0.45,0.75,fbm(p*0.6+7.0)));
          vec4 cb = cobble(p*0.9 + 3.0);
          float leaf = 1.0 - smoothstep(0.20,0.30, length(cb.xy*vec2(1.0,1.9)));
          c = mix(c, vec3(0.080,0.055,0.012)*(0.6+cb.w), leaf*step(0.6,cb.w)*0.8);
          float root = pow(1.0 - abs(vnoise(p*vec2(1.3,3.5) + fbm(p)*3.0)*2.0-1.0), 22.0);
          return c + vec3(0.050,0.075,0.020)*root;
        }
        if(v == 6){          // 黒い漆: 底は見えない
          return vb*(0.6 + 0.8*fbm(p*0.5));
        }
        if(v == 7){          // 夜の川の川石(流れの筋は floorAt で)。焼くときだけ通る
          vec4 cb = cobble(p*1.3);
          return mix(vec3(0.0), vec3(0.030,0.040,0.070)*(0.5+cb.w+cb.y), (1.0-smoothstep(0.30,0.46,length(cb.xy)))*step(0.55,cb.w));
        }
        // 塩ビの青海波(宵の口)と水玉(灯ともし)。白抜きは薄く、ところどころすれている
        vec2 g = p/vec2(1.5, 0.375);
        float best = -1.0; vec2 bc = vec2(0.0);
        float row = floor(g.y);
        for(int j=2;j>=-1;j--){
          float r = row + float(j);
          float off = mod(r,2.0)*0.5;
          float cx = floor(g.x - off + 0.5) + off;
          vec2 q = vec2((g.x-cx)*1.5, (g.y-r)*0.375);
          if(length(q) < 0.75){ best = length(q); bc = q; }
        }
        float ringv = 0.0;
        if(best >= 0.0){ float k = best/0.75*3.6; ringv = 1.0 - smoothstep(0.10, 0.10+aa*7.0, abs(fract(k)-0.5)); ringv *= step(0.6,k); }
        float wear = 0.35 + 0.65*smoothstep(0.3, 0.7, fbm(p*0.8+4.0));
        vec3 c = mix(vb, vb*vec3(1.35,1.25,1.20), 0.25*fbm(p*1.6));
        if(v == 1){
          vec2 g1 = p/1.05; float rw = floor(g1.y); g1.x += mod(rw,2.0)*0.5;
          vec2 q = (fract(g1)-0.5)*1.05;
          float dots = 1.0 - smoothstep(0.23-aa, 0.23+aa, length(q));
          c = mix(c, vec3(0.50,0.76,0.74), dots*0.30*wear);
          c = mix(c, uLine, smoothstep(0.55,0.8,fbm(p*0.45+11.0))*0.4);
          return c;
        }
        c = mix(c, vec3(0.45,0.75,0.72), ringv*0.20*wear);
        c = mix(c, uLine, smoothstep(0.55,0.8,fbm(p*0.45+11.0))*0.4);
        return c;
      #elif STYLE == 1
        // 藍のぼかし摺り(手前が淡く奥が濃い)と版木の木目
        float z = clamp((p.y+6.5)/13.0, 0.0, 1.0);
        z += (vnoise(vec2(p.x*0.5, p.y*5.0))-0.5)*0.045;
        vec3 c = mix(uLine, uPat, smoothstep(0.02, 0.36, z));
        c = mix(c, uBase, smoothstep(0.34, 0.66, z));
        c = mix(c, mix(uBase, vec3(0.80,0.76,0.60), 0.55), smoothstep(0.70, 1.02, z));
        float grain = vnoise(vec2(p.x*0.7 + 3.0*vnoise(p*0.35), p.y*0.12)*vec2(9.0,1.0));
        c *= 0.93 + 0.11*smoothstep(0.35,0.65,grain);
        c *= 0.95 + 0.08*fbm(p*3.0);
        return c;
      #else
        // 小さなタイル。白と水色
        vec2 g = p/0.62; vec2 id = floor(g), f = fract(g);
        float h = hash12(id);
        vec3 c = h < 0.55 ? mix(uBase, uLine, 0.55) : (h < 0.86 ? mix(uBase, uLine, 0.18) : mix(uBase, uLine, 1.0)*0.94);
        vec2 d = min(f, 1.0-f);
        float m = min(d.x, d.y);
        c *= 0.96 + 0.09*smoothstep(0.0,0.35, (f.x*0.5+(1.0-f.y)*0.5));
        c = mix(vec3(0.72,0.92,0.95), c, smoothstep(0.035-aa, 0.035+aa*1.5, m));
        return c;
      #endif
      }
    #if STYLE == 0
      // 場ごとの床は、場が決まったときに 1 回だけ焼いた絵を読む
      vec3 floorAt(vec2 p, int v){
        vec2 uv = (p - vec2(-6.6, -9.2)) / vec2(11.0, 16.0);
        // 少しぼかして読む(底の柄は魚より淡く、やわらかく)
        vec4 t = v == uVB ? textureLod(tFB, uv, 1.7) : textureLod(tFA, uv, 1.7);
        if(v == 7){
          float f1 = fbm(vec2(p.x*0.8 + uTime*0.10, p.y*2.2 + fbm(p*0.9)*2.0));
          vec3 c = mix(uVFloor[v]*(0.75 + 0.5*f1), t.rgb/max(t.a, 0.004), t.a*0.6);
          return c + vec3(0.02,0.04,0.12)*pow(max(sin(f1*26.0 - uTime*1.2),0.0),10.0);      // 流れの筋は淡く
        }
        return t.rgb;
      }
    #else
      #define floorAt floorColor
    #endif
      vec2 waveSlope(vec2 p){
        vec2 uv = vec2((p.x+4.0)/8.0, (p.y+6.5)/13.0);
        vec2 e = uTexel;
        return vec2(texture2D(tWave,uv+vec2(e.x,0)).r - texture2D(tWave,uv-vec2(e.x,0)).r,
                    texture2D(tWave,uv+vec2(0,e.y)).r - texture2D(tWave,uv-vec2(0,e.y)).r) * 12.0;
      }
      ${frag}`,
  }));

  // ---- 底 ----
  const floorMat = mat(/* glsl */`
    void main(){
      vec2 p = vW.xz;
      vec2 ws = waveSlope(p);
      int v = venueAt(p, uTime);
      vec3 c = floorAt(p + ws*0.12, v);
      // かべぎわの影(光は右奥から)
      float wallS = smoothstep(-0.1, 1.5, p.y+6.15) * smoothstep(-0.2, 1.1, 3.66-p.x) * (0.45 + 0.55*smoothstep(0.0, 0.8, min(p.x+3.66, 6.16-p.y)));
    #if STYLE == 0
      float cs = uCausP > 0.0 ? causAt(p + ws*0.35, v, uCausK) : 0.0;
    #else
      float cs = uCausP > 0.0 ? caustic(p + ws*0.35, uTime*uCausV*2.0, uCausS, uCausK) : 0.0;
    #endif
    #if STYLE == 0
      float pool = exp(-dot(p*vec2(0.24,0.17), p*vec2(0.24,0.17)));
      c *= 0.55 + 0.62*pool;
      c *= 0.45 + 0.55*wallS;
      c += uVCaus[v] * cs * (0.14 + 0.60*pool) * wallS;
      c += uLan * 0.020 * exp(-(p.y+6.2)*0.6);
      // 石の手水鉢: 大きな石(物かげ)
      if(v == 4){
        for(int i=0;i<6;i++){
          if(i>=uStoneN) break;
          vec3 st = uStones[i];
          vec2 q = p - st.xy;
          float ang = atan(q.y,q.x);
          float r = length(q)/(st.z*(1.0 + 0.10*sin(ang*3.0+st.x*5.0) + 0.06*sin(ang*7.0)));
          c *= 1.0 - 0.65*(1.0 - smoothstep(0.85, 1.55, length(q - vec2(-0.25,0.30))/st.z));
          if(r < 1.0){
            float h = sqrt(1.0 - r*r);
            vec3 n = normalize(vec3(q/st.z, h*0.9).xzy);
            float dif = max(dot(n, normalize(vec3(0.45,0.8,-0.45))), 0.0);
            vec3 rock = vec3(0.240,0.260,0.235)*(0.40+1.2*fbm(q*4.0+st.x));
            rock = mix(rock, vec3(0.085,0.230,0.030), smoothstep(0.45,0.68,fbm(q*2.6+9.0))*smoothstep(0.2,0.8,n.y));
            c = rock*(0.25 + 1.5*dif) + vec3(0.30,0.22,0.06)*pow(max(n.y,0.0),6.0)*0.10;
          }
        }
      }
    #elif STYLE == 1
      c *= 0.80 + 0.20*step(0.45, wallS);
    #else
      c *= mix(vec3(0.62,0.80,0.90), vec3(1.0), wallS);
      c = mix(c, uCaus*1.05, clamp(cs*uCausP*0.60*wallS, 0.0, 0.85));
    #endif
      // 浮き葉の影
      for(int i=0;i<12;i++){
        if(i>=uPadN) break;
        vec3 pd = uPads[i];
        float d = length(p - pd.xy - vec2(-0.45, 0.60) + ws*0.3);
        c *= 1.0 - 0.55*(1.0 - smoothstep(pd.z*0.92, pd.z*1.08, d));
      }
      c += c*uFlash*2.5 + uFlash*0.02;
      // ポイの影
      if(uPoi.z > 0.001){
        float d = length(p - uPoi.xy);
        c *= 1.0 - uPoi.z*(1.0-smoothstep(1.0-uPoi.w, 1.0+uPoi.w, d))*(0.6+0.4*smoothstep(0.78,0.98,d));
      }
      gl_FragColor = vec4(c, 0.0);      // alpha 0 = 底(主役ではない)
    }`);
  const floorGeo = keep(new THREE.PlaneGeometry(8, 13)); floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, floorMat); floor.position.y = FLOOR_Y; floor.renderOrder = 1;

  // ---- 床の焼き付け(STYLE 0)。使うのは 2 場ぶんまで ----
  const bakeMat = STYLE === 0 ? mat(/* glsl */`
    void main(){
      vec3 c = floorColor(vW.xz, uBakeV);
      // 柄の濃さ(1 = 元のまま)。地の色に寄せて、魚より目立たないように
      if(uBakeV < 7){
        float k = uBakeV == 2 ? 0.85 : (uBakeV == 4 || uBakeV == 6 ? 0.55 : 0.60);
        c = mix(uVFloor[uBakeV], c, uBakeV == 6 ? 1.0 : k);
      }
      float a = 1.0;
      if(uBakeV == 7){ vec4 cb = cobble(vW.xz*1.3); a = (1.0-smoothstep(0.30,0.46,length(cb.xy)))*step(0.55,cb.w); }
      gl_FragColor = vec4(c, a);
    }`, {}, { vertexShader: `varying vec3 vW; varying vec3 vN;
      void main(){ vW = vec3(-6.6 + 11.0*uv.x, 0.0, -9.2 + 16.0*uv.y); vN = vec3(0.0,1.0,0.0); gl_Position = vec4(position.xy,0.0,1.0); }`,
    depthTest: false, depthWrite: false }) : null;
  const slots = [];
  let bakeScene = null, bakeCam = null, stamp = 0;
  function slotFor(renderer, v, keepV) {
    let e = slots.find((x) => x.v === v);
    if (!e) {
      if (slots.length < 2) {
        const rt = new THREE.WebGLRenderTarget(880, 1280, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
        rt.texture.colorSpace = THREE.SRGBColorSpace;      // 暗い場でも段が出ないように
        slots.push(e = { rt, v: -1, stamp: 0 });
      } else e = slots.filter((x) => x.v !== keepV).sort((a, b) => a.stamp - b.stamp)[0];
      if (!bakeScene) {
        bakeScene = new THREE.Scene(); bakeCam = new THREE.Camera();
        const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), bakeMat); m.frustumCulled = false; bakeScene.add(m);
      }
      base.uBakeV.value = e.v = v;
      renderer.setRenderTarget(e.rt); renderer.render(bakeScene, bakeCam);
    }
    e.stamp = ++stamp;
    return e.rt.texture;
  }
  /** 描く前に呼ぶ: 今の場(と替わり目の次の場)の床を用意する */
  function bake(renderer) {
    if (!bakeMat || venue.day) return;
    const a = venue.uniforms.uVA.value, b = venue.uniforms.uVB.value;
    base.tFA.value = slotFor(renderer, a, b);
    base.tFB.value = slotFor(renderer, b, a);
  }

  // ---- 側面(底へ向かってすぼむ)----
  const top = 0.12, pos = [], nrm = [], idx = [];
  const cornersAt = (y) => {
    const k = y >= 0 ? 0 : SLOPE * (y / FLOOR_Y);
    return [[-4.04 + k, -6.54 + k], [4.04 - k, -6.54 + k], [4.04 - k, 6.54 - k], [-4.04 + k, 6.54 - k]];
  };
  const inward = [[0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0]];
  const ys = [FLOOR_Y, 0, top];
  for (let s = 0; s < 4; s++) {
    for (let j = 0; j < 2; j++) {
      const lo = cornersAt(ys[j]), hi = cornersAt(ys[j + 1]), b = pos.length / 3;
      const a = lo[s], c = lo[(s + 1) % 4], d = hi[(s + 1) % 4], e = hi[s];
      pos.push(a[0], ys[j], a[1], c[0], ys[j], c[1], d[0], ys[j + 1], d[1], e[0], ys[j + 1], e[1]);
      for (let i = 0; i < 4; i++) nrm.push(...inward[s]);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const wallGeo = keep(new THREE.BufferGeometry());
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  wallGeo.setIndex(idx);
  const wallFrag = /* glsl */`
    void main(){
      if(uClip > 0.5 && vW.y > 0.001) discard;
      if(uClip < -0.5 && vW.y < -0.001) discard;
      bool side = abs(vN.x) > 0.5;
      vec2 p = side ? vec2(vW.y*1.2 + vW.x, vW.z) : vec2(vW.x, vW.y*1.2 + vW.z);
      int v = venueAt(vW.xz, uTime);
      vec3 c = floorAt(p, v);
      float d = clamp(vW.y/${FLOOR_Y.toFixed(1)}, 0.0, 1.0);
    #if STYLE == 0
      if(v == 2) c = mix(vec3(0.30,0.012,0.006), c, smoothstep(0.55,0.95,d));       // 朱塗りの内側
      if(v == 5) c = mix(vec3(0.018,0.045,0.010)*(0.4+2.0*fbm(p*vec2(5.0,1.5))), c, d);
      c *= (side ? 0.60 : 0.82) * (1.0 - 0.35*d);
      c += uVCaus[v] * causAt(p*0.804, 0, uCausK) * 0.30;
      c += uEdge*0.08*smoothstep(-0.06, 0.08, vW.y);
      c += c*uFlash*2.0;
    #elif STYLE == 1
      c = mix(uLine, uPat, side ? 0.12 : 0.45);
      c = mix(c, uInk, 1.0 - smoothstep(0.02, 0.05, abs(vW.y - ${FLOOR_Y.toFixed(1)})));
    #else
      c *= side ? vec3(0.78,0.92,0.97) : vec3(0.95,1.0,1.0);
      c += uCaus * uCausP * caustic(p, uTime*uCausV*2.0, uCausS, uCausK) * 0.22;
      c = mix(c, vec3(1.0), smoothstep(-0.14, 0.02, vW.y)*0.7);
    #endif
      gl_FragColor = vec4(c, uClip > 0.5 ? 0.0 : 1.0);
    }`;
  const wallUnder = new THREE.Mesh(wallGeo, mat(wallFrag, { uClip: { value: 1 } }, { side: THREE.DoubleSide }));
  const wallTop = new THREE.Mesh(wallGeo, mat(wallFrag, { uClip: { value: -1 } }, { side: THREE.DoubleSide }));

  // ---- ふち ----
  const rr = (w, h, r) => {
    const s = new THREE.Shape();
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r);
    s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h);
    s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    return s;
  };
  const rimGeoFor = (outerR, innerR) => {
    const shape = rr(4.54, 7.04, outerR); shape.holes.push(rr(4.11, 6.61, innerR));
    const g = keep(new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.11, bevelSize: 0.1, bevelSegments: 4, curveSegments: 10 }));
    g.rotateX(-Math.PI / 2); g.translate(0, 0.13, 0);
    return g;
  };
  const rimFrag = /* glsl */`
    uniform float uRound;
    float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return min(max(q.x,q.y),0.0)+length(max(q,0.0))-r; }
    void main(){
      vec2 p = vW.xz; vec3 N = normalize(vN);
      int v = venueAt(p, uTime);
    #if STYLE == 0
      if((v == 2 ? 1.0 : 0.0) != uRound) discard;          // まるい角の器は形ちがい
    #endif
      float inner = sdBox(p, vec2(4.01,6.51), uRound > 0.5 ? 1.15 : 0.14);        // 内ふちからの距離
      float outer = -sdBox(p, vec2(4.64,7.14), uRound > 0.5 ? 1.5 : 0.6);
      bool vertical = abs(p.x)-4.0 > abs(p.y)-6.5;
      vec2 g = vertical ? vec2(p.y, p.x) : vec2(p.x+31.0, p.y);   // x が木目の向き
      float aa = fwidth(p.x)*1.1;
      vec3 V = normalize(cameraPosition - vW);
      vec3 L = normalize(vec3(0.3,1.0,-0.55));
      float dif = max(dot(N,L),0.0);
      vec3 H = normalize(V+L);
      vec3 c;
    #if STYLE == 0
      if(v == 2){            // 朱塗りと金の縁取り
        c = vec3(0.27,0.006,0.002)*(0.85+0.3*fbm(p*1.3)) * (0.35 + 0.80*dif);
        c += vec3(1.0,0.55,0.34) * pow(max(dot(N,H),0.0), 90.0) * 0.50;
        c += vec3(1.0,0.40,0.20) * pow(max(dot(N,normalize(V+vec3(-0.5,0.7,0.5))),0.0), 14.0) * 0.12;
        float gd = max(1.0-smoothstep(0.050-aa,0.050+aa,abs(inner-0.085)), 1.0-smoothstep(0.035-aa,0.035+aa,abs(inner-0.50)));
        float sh = 0.5+0.5*sin((p.x+p.y)*3.0 + uTime*1.3);
        c = mix(c, mix(vec3(0.55,0.28,0.025), vec3(1.25,0.85,0.25), sh*sh*dif), gd);
      } else if(v == 3){     // 竹
        float across = clamp((inner + 0.06)/0.66, 0.0, 1.0);          // 2 本の竹を並べる
        float u = fract(across*1.999);
        float round_ = sqrt(max(1.0 - pow(u*2.0-1.0, 2.0), 0.0));
        float node = abs(fract(g.x/2.35 + step(0.5,across)*0.45) - 0.5)*2.35;
        c = mix(vec3(0.20,0.22,0.040), vec3(0.45,0.36,0.085), fbm(vec2(g.x*0.6, floor(across*2.0)*7.0)));
        c *= 0.88 + 0.22*vnoise(vec2(g.x*1.5, g.y*60.0));
        c *= 0.22 + 0.90*round_;
        c += vec3(1.0,0.92,0.65) * pow(max(1.0 - abs(u-0.36)*2.6, 0.0), 6.0) * 0.30;
        c *= mix(0.40, 1.0, smoothstep(0.015, 0.05, node));
        c += vec3(0.30,0.24,0.08) * (1.0-smoothstep(0.02,0.04,abs(node-0.075)));
      } else if(v == 4){     // 苔むした石
        vec4 cb = cobble(vec2(g.x*0.85, g.y*1.6) + 2.0);
        float gap = smoothstep(0.01, 0.10, cb.z);
        c = vec3(0.115,0.120,0.115)*(0.45 + 1.1*fbm(p*4.0))*(0.7+0.6*cb.w);
        c *= clamp(0.85 + dot(cb.xy, vec2(0.5,-0.8))*0.9, 0.4, 1.4);
        float moss = smoothstep(0.46, 0.66, fbm(p*1.9+4.0) + (1.0-gap)*0.15);
        c = mix(c, mix(vec3(0.012,0.055,0.006), vec3(0.11,0.20,0.015), vnoise(p*22.0)), moss);
        c *= mix(0.25, 1.0, gap) * (0.45+0.65*dif);
        c += vec3(0.5,0.33,0.07) * exp(-dot(p - vec2(-3.6,-5.8), p - vec2(-3.6,-5.8))*0.10) * 0.12;
      } else if(v == 5){     // 草の岸
        c = vec3(0.030,0.024,0.010)*(0.5+1.2*fbm(p*3.0));
        for(int i=0;i<3;i++){
          float fi = float(i);
          vec2 bp = vec2(g.x*(9.0+fi*2.0) + sin(g.y*9.0+fi*2.0)*1.2, g.y*(3.4+fi) + fi*5.0);
          bp.x += (bp.y - floor(bp.y))*(hash12(vec2(floor(bp.y), fi))-0.5)*5.0;
          vec2 id = floor(bp), f = fract(bp); float h = hash12(id + fi*13.0);
          float blade = (1.0 - smoothstep(0.05, 0.42, abs(f.x-0.5) + f.y*0.36)) * step(0.30, h);
          c = mix(c, mix(vec3(0.014,0.065,0.008), vec3(0.13,0.24,0.025), h*(0.4+f.y)), blade);
        }
        c *= 0.55+0.55*dif;
      } else if(v == 6){     // 黒い漆の盆
        c = vec3(0.004,0.003,0.004);
        c += vec3(0.20,0.28,0.55) * pow(max(dot(N,H),0.0), 40.0) * 0.06;
        c += vec3(0.60,0.70,1.00) * pow(max(dot(N,H),0.0), 400.0) * 0.45;
        c += vec3(0.020,0.024,0.055) * smoothstep(0.55,0.85,fbm(vec2(g.x*0.5, g.y*2.0)));
        c += vec3(0.30,0.010,0.004) * (1.0-smoothstep(0.02-aa,0.02+aa,abs(inner-0.52)));
        float line_ = 1.0-smoothstep(0.014-aa,0.014+aa,abs(inner-0.11));
        c = mix(c, vec3(0.50,0.33,0.07)*(0.5+dif), line_);
      } else {               // 木の枠(宵・灯ともし)と川床の板(花火)
        bool deck = v == 7;
        vec2 gg = deck ? vec2(p.x, p.y) : g;
        float warp = fbm(vec2(gg.x*0.55, gg.y*2.2))*3.2 + 0.25*sin(gg.x*1.7);
        float ring = fract(gg.y*(deck ? 5.0 : 9.0) + warp*2.0);
        float line = smoothstep(0.0, 0.30, ring) * (1.0 - smoothstep(0.55, 0.95, ring));
        float tone = fbm(vec2(gg.x*0.35 + 3.0, gg.y*3.0));
        vec3 wood = deck ? vec3(0.27,0.135,0.050) : uWood;
        if(deck) tone = fbm(vec2(gg.x*0.3, floor(gg.y/0.55)*5.3));
        c = wood * (0.50 + 0.85*tone);
        c *= 0.70 + 0.45*line;
        c *= 0.90 + 0.18*vnoise(vec2(gg.x*3.5, gg.y*55.0));
        float worn = smoothstep(0.55,0.85,fbm(gg*vec2(1.3,4.0)+7.0)) * smoothstep(0.98, 0.6, N.y);
        c = mix(c, uEdge*0.55, worn*0.45);
        c *= 0.36 + 0.66*dif;
        if(deck){
          float seam = abs(fract(p.y/0.55)-0.5)*0.55;
          c *= 1.0 - 0.75*smoothstep(0.245, 0.270, seam);
        } else {
          float j = abs((abs(p.x)-4.0) - (abs(p.y)-6.5));
          c *= mix(0.30, 1.0, smoothstep(0.006, 0.030, j + step(min(abs(p.x)-3.9, abs(p.y)-6.4),0.0)));
        }
        c += uVLan[v] * (0.026 + 0.008*uLit) * exp(-(p.y+7.0)*0.34) * (0.4+line) * uVLanI[v];
        // ぬれた照りは、なめらかな帯だけ(点は汚れに見えるので置かない)
        float wet = smoothstep(0.35, 0.75, fbm(p*0.7+2.0));
        c += uKey * pow(max(dot(N,H),0.0), 90.0) * (0.20 + 0.60*wet);
        c += mix(uKey,uVLan[v],0.5) * (1.0-smoothstep(0.0, 0.028, abs(inner-0.085))) * (0.10 + 0.30*wet);
        // 四すみの鉄の金具と鋲
        vec2 cq = abs(p) - vec2(4.0, 6.5);
        float iron = step(-0.55, min(cq.x, cq.y)) * max(step(-0.12, min(cq.x,cq.y)), step(-0.02, max(cq.x,cq.y)));
        if(iron > 0.0 && !deck){
          vec3 m = vec3(0.020,0.017,0.018)*(0.7+0.8*vnoise(p*14.0)) + uKey*pow(max(dot(N,H),0.0), 25.0)*0.28;
          vec2 ap = abs(p);
          float riv = min(min(length(ap - vec2(4.30,6.80)), length(ap - vec2(4.30,6.22))), length(ap - vec2(3.72,6.80)));
          m += vec3(0.55,0.34,0.14) * (1.0-smoothstep(0.045,0.065,riv)) * (0.35 + 0.9*(1.0-smoothstep(0.0,0.05,riv)));
          c = m;
        }
      }
      c += c*uFlash*3.0;
    #elif STYLE == 1
      c = uWood * (0.93 + 0.12*fbm(vec2(g.x*0.5, g.y*9.0)));
      c *= 0.86 + 0.16*step(0.55, N.y);
      float wob = 0.012*sin(g.x*3.1) + 0.02*(vnoise(g*vec2(3.0,1.0))-0.5);
      float ink = 1.0 - smoothstep(0.075-aa, 0.075+aa, inner + wob);
      ink = max(ink, 1.0 - smoothstep(0.022-aa, 0.022+aa, abs(inner-0.17+wob)));
      ink = max(ink, 1.0 - smoothstep(0.085-aa, 0.085+aa, outer + wob));
      c = mix(c, uInk, ink);
      float red = (1.0 - smoothstep(0.075, 0.075+aa*2.0, abs(inner-0.34))) ;
      c = mix(c, uLan, red*0.9);
    #else
      c = uWood * (0.66 + 0.30*dif + 0.10*N.y);
      c = mix(c, vec3(0.55,0.75,0.9), (1.0-N.y)*0.35);
      float stripe = 1.0 - smoothstep(0.065-aa, 0.065+aa, abs(inner-0.19));
      float stripe2 = 1.0 - smoothstep(0.02-aa, 0.02+aa, abs(inner-0.33));
      c = mix(c, uEdge, max(stripe, stripe2));
      c = mix(c, uEdge, 1.0 - smoothstep(0.075-aa, 0.075+aa, outer));
      c += vec3(1.0) * pow(max(dot(N,H),0.0), 50.0) * 0.55;
      c += vec3(0.35) * (1.0-smoothstep(0.0, 0.03, abs(inner-0.075)));
    #endif
      gl_FragColor = vec4(c, 1.0);
    }`;
  const rim = new THREE.Group();
  const rimSquare = new THREE.Mesh(rimGeoFor(0.55, 0.22), mat(rimFrag, { uRound: { value: 0 } }));
  const rimRound = new THREE.Mesh(rimGeoFor(1.5, 1.2), mat(rimFrag, { uRound: { value: 1 } }));
  rimSquare.renderOrder = rimRound.renderOrder = -9;
  rimRound.visible = false;
  rim.add(rimSquare, rimRound);

  // ---- 台 ----
  const tableGeo = keep(new THREE.PlaneGeometry(70, 60)); tableGeo.rotateX(-Math.PI / 2);
  const table = new THREE.Mesh(tableGeo, mat(/* glsl */`
    ${POND_GLSL}
    float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return min(max(q.x,q.y),0.0)+length(max(q,0.0))-r; }
    void main(){
      vec2 p = vW.xz; float aa = fwidth(p.x)*1.1;
      float d = sdBox(p - vec2(-0.25, 0.3), vec2(4.62,7.12), 0.6);  // 器の落とす影
    #if STYLE == 0
      if(venueAt(p, uTime) == 8) d = -pondEdge(p - vec2(0.45, 0.55)) - 0.45;      // すみかの影(月は左奥)
    #endif
      float sh = smoothstep(-0.1, 0.9, d);
      vec3 c;
    #if STYLE == 0
      // 台は場ごとに: 紺の布 / 緋毛氈 / 砂利 / 土と草 / 黒塗り / 川床
      int v = venueAt(p, uTime);
      float weave = vnoise(p*vec2(30.0,5.0))*0.5 + vnoise(p*vec2(5.0,30.0))*0.5;
      float fold = fbm(p*vec2(0.55,0.28) + 3.0);
      if(v == 2){
        c = vec3(0.115,0.006,0.004) * (0.65 + 0.7*weave) * (0.6 + 0.9*fold);
        c = mix(c, vec3(0.40,0.22,0.03), (1.0-smoothstep(0.02,0.02+aa, abs(abs(p.y-8.0)-0.0)))*0.8);
      } else if(v == 3){
        float slat = abs(fract(p.y*1.6)-0.5);
        c = vec3(0.070,0.085,0.022) * (0.5 + 0.9*fbm(vec2(p.x*0.4, floor(p.y*1.6)*3.1))) * (0.45 + 1.1*sqrt(max(0.25-slat*slat,0.0))*2.0);
        c *= 1.0 - 0.6*(1.0 - smoothstep(0.02,0.05,abs(fract(p.x*0.42)-0.5)*2.4));
      } else if(v == 4){
        vec4 cb = cobble(p*3.2);
        c = vec3(0.040,0.046,0.044)*(0.3+1.5*cb.w)*clamp(0.8+dot(cb.xy,vec2(0.5,-0.8)),0.3,1.4)*smoothstep(0.0,0.15,cb.z);
        c = mix(c, vec3(0.010,0.038,0.006), smoothstep(0.5,0.72,fbm(p*1.1)));
      } else if(v == 5){
        c = vec3(0.006,0.020,0.004)*(0.4+2.2*fbm(p*2.2));
        c += vec3(0.020,0.055,0.006)*pow(vnoise(vec2(p.x*14.0 + p.y*3.0, p.y*3.0)), 3.0);
      } else if(v == 6){
        c = vec3(0.0022,0.0022,0.0050)*(0.6+weave) + vec3(0.006,0.008,0.020)*fold;
      } else if(v == 7){
        float id = floor(p.y/0.75);
        float grain = fbm(vec2(p.x*0.35 + id*7.0, p.y*8.0 + 1.5*fbm(p*0.8)));
        c = vec3(0.070,0.032,0.014)*(0.35+1.4*grain)*(0.7+0.6*hash12(vec2(id,2.0)));
        c *= 1.0 - 0.8*smoothstep(0.34, 0.37, abs(fract(p.y/0.75)-0.5)*0.75);
        c += vec3(0.02,0.03,0.09)*smoothstep(0.4,0.8,fold);
      } else {
        c = vec3(0.006,0.009,0.026) * (0.55 + 0.9*weave) * (0.45 + 1.3*fold);
        vec2 k = vec2(p.x+p.y, p.x-p.y)*0.8; vec2 f = abs(fract(k)-0.5);
        float lat = 1.0 - smoothstep(0.008, 0.008+aa*1.3, 0.5-max(f.x,f.y));
        c += vec3(0.008,0.012,0.028)*lat*(0.4+weave);
        float board = step(10.05, p.y);
        float grain = fbm(vec2(p.x*0.4, p.y*9.0 + 1.5*fbm(p*0.8)));
        c = mix(c, vec3(0.085,0.030,0.011)*(0.4+1.2*grain), board);
        c += vec3(0.28,0.10,0.03)*(1.0-smoothstep(0.015, 0.015+aa, abs(p.y-10.07)));
      }
      // 縁日ごとの台
      if(v == 8){              // うちの縁側: 月の光が差す板の間と、奥の庭
        float id = floor(p.y/1.05);
        float grain = fbm(vec2(p.x*0.30 + hash12(vec2(id,8.0))*20.0, p.y*6.0 + 1.3*fbm(p*vec2(0.5,1.2))));
        c = mix(vec3(0.040,0.026,0.020), vec3(0.105,0.070,0.048), grain) * (0.8 + 0.35*hash12(vec2(id,3.0)));
        float gap = abs(fract(p.y/1.05)-0.5)*1.05;
        c *= 1.0 - 0.75*smoothstep(0.490, 0.520, gap);
        float moonl = p.x*0.75 + p.y*0.66;                              // 斜めに差す月明かり
        c += vec3(0.028,0.050,0.105)*(0.5+grain)*(smoothstep(-8.5,-5.5,moonl) - smoothstep(1.5,4.5,moonl));
        float garden = smoothstep(-7.3, -7.45, p.y);                    // 庭: 苔と飛び石
        vec4 cb = cobble(p*0.85);
        vec3 gd = vec3(0.004,0.014,0.010)*(0.5+2.0*fbm(p*3.0));
        gd = mix(gd, vec3(0.040,0.055,0.075)*(0.5+fbm(p*5.0)), (1.0-smoothstep(0.26,0.40,length(cb.xy)))*step(0.6,cb.w));
        c = mix(c, gd, garden);
        c += vec3(0.070,0.080,0.110)*(1.0-smoothstep(0.02,0.07,abs(p.y+7.35)));
        if(uPond.w > 0.5 && uPond.w < 1.5){      // 大鉢: 緋毛氈の上に据える
          vec2 q = p - vec2(0.0, 0.2);
          float m = sdBox(q, vec2(4.18, 6.45), 0.12);
          vec3 felt = vec3(0.230,0.008,0.006)*(0.72 + 0.50*fbm(p*5.0)) * (0.9 + 0.2*vnoise(p*34.0));
          felt *= 0.55 + 0.60*(1.0 - smoothstep(1.0, 8.0, length(p - vec2(-2.0,-3.0))));
          felt *= 0.45 + 0.55*smoothstep(-0.1, 0.9, d);                     // 鉢の影
          float gold = max(1.0-smoothstep(0.035,0.035+aa, abs(m + 0.22)), 1.0-smoothstep(0.012,0.012+aa, abs(m + 0.36)));
          felt = mix(felt, vec3(0.42,0.26,0.045)*(0.7 + 0.7*vnoise(p*9.0)), gold);
          c = mix(c, c*(0.5 + 0.5*smoothstep(0.0, 0.35, m)), step(0.0, m));
          c = mix(c, felt, 1.0 - smoothstep(-aa, aa, m));
        }
        if(uPond.w > 1.5){        // 庭の池: 苔と白砂の掃き目、石
          vec3 moss = vec3(0.006,0.024,0.012)*(0.45 + 1.6*fbm(p*3.4) + 0.8*vnoise(p*14.0));
          float rake = 0.5 + 0.5*sin((length(p - vec2(3.6, 8.2)) + 0.12*vnoise(p*1.3))*17.0);
          vec3 sand = vec3(0.060,0.064,0.082)*(0.70 + 0.55*rake) * (0.85 + 0.3*vnoise(p*30.0));
          c = mix(moss, sand, smoothstep(0.05, -0.05, length(p - vec2(3.6, 8.2)) - 2.7 + 0.5*fbm(p*1.7)));
          c += vec3(0.018,0.032,0.070)*smoothstep(1.5, -4.0, moonl);
        }
      } else if(uFest == 1){          // 宵宮: 白木の台に、朱の布の帯
        float id = floor(p.x/1.3);
        float grain = fbm(vec2(p.x*6.0 + hash12(vec2(id,4.0))*20.0, p.y*0.45));
        c = mix(vec3(0.090,0.058,0.036), vec3(0.165,0.118,0.074), grain);
        c *= 1.0 - 0.6*smoothstep(0.62, 0.645, abs(fract(p.x/1.3)-0.5)*1.3);
        float red = max(step(8.0, p.y), step(p.y, -8.55));
        c = mix(c, vec3(0.200,0.010,0.005)*(0.6 + 0.8*weave)*(0.65 + 0.8*fold), red);
        c = mix(c, vec3(0.62,0.50,0.30), (1.0-smoothstep(0.03,0.03+aa, min(abs(p.y-7.93), abs(p.y+8.48))))*0.8);
      } else if(uFest == 2){   // 川床: 竹の簀の子。すき間の下を川が流れる
        float row = p.x/0.42, f = fract(row) - 0.5, id = floor(row);
        float rnd_ = hash12(vec2(id, 7.0));
        float node = abs(fract(p.y/2.6 + rnd_) - 0.5)*2.6;
        float rd = sqrt(max(0.21 - f*f, 0.0))*2.2;
        c = mix(vec3(0.052,0.070,0.016), vec3(0.135,0.115,0.030), rnd_) * (0.25 + rd) * (0.85 + 0.3*vnoise(vec2(p.x*20.0, p.y*1.2)));
        c += vec3(0.10,0.12,0.06)*pow(max(1.0 - abs(f+0.14)*6.0, 0.0), 3.0);
        c *= mix(0.45, 1.0, smoothstep(0.02, 0.06, node));
        float gap = smoothstep(0.425, 0.455, abs(f));
        float wn = vnoise(vec2(p.x*2.0 + uTime*1.4, p.y*4.0));
        c = mix(c, vec3(0.004,0.030,0.034) + vec3(0.06,0.17,0.16)*pow(wn, 5.0), gap);
      } else if(uFest == 3){   // 夜行: 闇色の布に、彼岸花
        c = vec3(0.0075,0.0030,0.0180)*(0.6 + 0.8*weave)*(0.5 + 1.1*fold);
        vec2 gp = p/1.35; vec2 gi = floor(gp);
        float h = hash12(gi + 5.0);
        vec2 q = (fract(gp) - 0.5 - (vec2(hash12(gi+1.0), hash12(gi+2.0))-0.5)*0.35)*1.35;
        float r = length(q), an = atan(q.y, q.x) + h*6.0;
        if(h > 0.52 && r < 0.62){
          float petal = pow(abs(cos(an*4.5 + r*5.0)), 3.0 + r*22.0) * smoothstep(0.58, 0.20, r);
          float stamen = pow(abs(cos(an*6.0 - r*3.0 + 0.4)), 60.0) * smoothstep(0.62, 0.45, r) * step(0.22, r);
          vec3 red = vec3(0.36,0.003,0.016)*(0.55 + 0.9*smoothstep(0.55,0.0,r));
          c = mix(c, red, clamp(petal + stamen*0.8, 0.0, 1.0));
          c += vec3(0.20,0.008,0.02)*exp(-r*r*14.0);
        }
        float wisp = fbm(p*0.35 + vec2(uTime*0.05, -uTime*0.02));
        c += vec3(0.015,0.030,0.085)*smoothstep(0.45,0.75,wisp);
      }
      float warm = exp(-max(d,0.0)*1.1);
      c += uVLan[v] * (0.018 + 0.006*uLit) * warm * (0.6+weave) * uVLanI[v];
      // 手前は裸電球の光がこぼれる
      vec2 bq = (p - vec2(0.0, 8.6))*vec2(0.30, 0.75);
      c += (uFest == 3 ? vec3(0.012,0.030,0.090) : vec3(0.075,0.040,0.016)) * exp(-dot(bq,bq)) * (0.5+weave) * (v == 6 ? 0.15 : (v == 8 ? 0.0 : 1.0));
      c *= 0.25 + 0.75*sh;
      c += c*uFlash*3.0;
    #elif STYLE == 1
      // 紺紙に青海波の摺り
      c = uLine*0.55;
      vec2 g = p/vec2(1.0, 0.25); float row = floor(g.y); float best=-1.0;
      for(int j=2;j>=-1;j--){ float r=row+float(j); float off=mod(r,2.0)*0.5; float cx=floor(g.x-off+0.5)+off;
        vec2 q=vec2((g.x-cx)*1.0,(g.y-r)*0.25); if(length(q)<0.5) best=length(q); }
      if(best>=0.0){ float k=best/0.5*3.0; c = mix(c, uWood, (1.0-smoothstep(0.09,0.09+aa*7.0,abs(fract(k)-0.5)))*step(0.5,k)*0.20); }
      c *= 0.9 + 0.2*fbm(p*vec2(2.0,0.4));
      c = mix(c, uInk, (1.0-sh)*0.75);
    #else
      // 縁側の白木
      float id = floor(p.y/1.15);
      float grain = fbm(vec2(p.x*0.35 + hash12(vec2(id,1.0))*20.0, p.y*7.0 + 1.6*fbm(p*vec2(0.5,1.5))));
      c = mix(vec3(0.62,0.38,0.17), vec3(0.80,0.56,0.29), smoothstep(0.3,0.7,grain));
      c *= 0.90 + 0.18*hash12(vec2(id,3.0));
      float gap = abs(fract(p.y/1.15)-0.5)*1.15;
      c *= 1.0 - 0.45*smoothstep(0.545, 0.57, gap);
      c += 0.10*smoothstep(0.50, 0.545, gap)*step(0.5, fract(p.y/1.15));
      c *= mix(vec3(0.55,0.52,0.55), vec3(1.0), sh);
    #endif
      gl_FragColor = vec4(c, 1.0);
    }`));
  table.position.y = -0.35; table.renderOrder = -8;

  // ---- 提灯 5 つ ----
  const lanterns = new THREE.Group();
  const prof = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; prof.push(new THREE.Vector2(0.19 + 0.19 * Math.pow(Math.sin(Math.PI * t), 0.6), (t - 0.5) * 0.74)); }
  const bodyGeo = keep(new THREE.LatheGeometry(prof, 24)); bodyGeo.rotateX(Math.PI / 2);
  const capGeo = keep(new THREE.CylinderGeometry(0.215, 0.215, 0.12, 20)); capGeo.rotateX(Math.PI / 2);
  const capMat = keep(new THREE.MeshBasicMaterial({ color: STYLE === 2 ? 0x2f8fd0 : STYLE === 1 ? (theme.ink) : 0x0d0807 }));
  const hullMat = keep(new THREE.MeshBasicMaterial({ color: STYLE === 2 ? 0x2f8fd0 : STYLE === 1 ? theme.ink : 0x1a0c08, side: THREE.BackSide }));
  const hullGeo = keep(bodyGeo.clone()); hullGeo.scale(1.11, 1.11, 1.05);
  const glowGeo = keep(new THREE.PlaneGeometry(2.3, 2.3)); glowGeo.rotateX(-Math.PI / 2);
  const stringGeo = keep(new THREE.BoxGeometry(12, 0.03, 0.04));
  const string = new THREE.Mesh(stringGeo, capMat); string.position.set(0, 0.62, -8.02); lanterns.add(string);
  // 縁日ごとの形: 0 丸提灯(朱)/ 1 長提灯(白)/ 2 青竹の灯 / 3 鬼火
  const lathe = (fn, len) => {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(Math.max(0.001, fn(t)), (t - 0.5) * len)); }
    const g = keep(new THREE.LatheGeometry(pts, 22)); g.rotateX(Math.PI / 2);
    return g;
  };
  const bodies = [bodyGeo,
    lathe((t) => 0.17 + 0.12 * Math.min(1, Math.sin(Math.PI * t) * 2.2), 0.88),
    lathe((t) => 0.215 + ((t > 0.07 && t < 0.11) || (t > 0.89 && t < 0.93) ? 0.03 : 0), 0.84),
    lathe((t) => 0.34 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.9) * Math.pow(t, 0.75) + 0.001, 1.15)];   // t=1 が下(手前)
  const hulls = bodies.map((b) => { const h = keep(b.clone()); h.scale(1.11, 1.11, 1.04); return h; });
  const kindU = { value: 0 };
  const bodyList = [], hullList = [], capList = [], glowCols = [];
  const units = [], groups = [];
  const pop = [0, 0, 0, 0, 0];
  let sway = 0, bounce = 0, clock = 0;
  for (let i = 0; i < 5; i++) {
    const on = { value: 0 };
    const g = new THREE.Group(); g.position.set((i - 2) * GAP, 0.66, -7.55 + Math.abs(i - 2) * -0.03);
    const body = new THREE.Mesh(bodyGeo, mat(/* glsl */`
      uniform float uOn; uniform vec3 uCore, uOff, uOnCol; uniform float uZ; uniform int uKind;
      void main(){
        vec3 N = normalize(vN);
        float z = (vW.z - uZ)/0.37;                       // -1..1
        float rib = smoothstep(0.55, 1.0, abs(sin(z*15.0)));
        float face = clamp(N.y*0.8+0.2, 0.0, 1.0);
        float flick = 0.94 + 0.06*sin(uTime*7.0 + vW.x*3.0);
      #if STYLE == 0
        vec3 off = uOff * (0.25 + 0.75*face);
        vec3 lit = mix(uOnCol, uCore, pow(face,3.0)*(1.0-z*z)) * (1.25*flick);
        vec3 c = mix(off, lit, uOn) * (1.0 - 0.30*rib);
        float cx = floor((vW.x)/1.42 + 0.5)*1.42;
        if(uKind == 1){          // 白い長提灯に朱の丸
          vec3 white = mix(vec3(0.20,0.17,0.15)*(0.35 + 0.75*face), mix(vec3(1.0,0.80,0.56), vec3(1.15,1.08,0.95), pow(face,3.0)*(1.0-z*z*0.8))*flick, uOn);
          float mon = 1.0 - smoothstep(0.125, 0.140, length(vec2(vW.x - cx, (vW.z - uZ)*0.9)));
          c = mix(white, mix(vec3(0.20,0.012,0.006), vec3(0.95,0.10,0.02), uOn), mon) * (1.0 - 0.22*rib);
        } else if(uKind == 2){   // 青竹の灯: くりぬいた窓から光
          float u = (vW.x - cx)/0.21, w = (vW.z - uZ)/0.42;
          vec3 bam = vec3(0.075,0.155,0.030)*(0.35 + 1.0*face)*(0.85 + 0.3*vnoise(vec2(u*9.0, w*1.5)));
          bam += vec3(0.20,0.26,0.12)*pow(max(1.0 - abs(u + 0.35)*3.0, 0.0), 3.0);
          bam *= 1.0 - 0.5*(1.0 - smoothstep(0.02, 0.05, abs(abs(w) - 0.66)));
          float win = 1.0 - smoothstep(0.92, 1.05, length(vec2(u/0.56, (w - 0.02)/0.52)));
          float slat = smoothstep(0.10, 0.20, abs(fract(u*2.6) - 0.5));
          vec3 light = mix(vec3(0.030,0.035,0.012), vec3(1.15,0.95,0.45)*flick*(1.0 - 0.45*length(vec2(u,w*1.2))), uOn*slat);
          c = mix(bam + vec3(0.10,0.12,0.02)*uOn, light, win);
        }
      #elif STYLE == 1
        vec3 c = mix(uOff, uOnCol, uOn);
        c = mix(c, uCore, uOn*step(length(vec2(N.x*1.3, z)), 0.55));
        c *= mix(1.0, 0.72, step(N.x, -0.45));
        c = mix(c, uInk, rib*0.30);
      #else
        vec3 c = mix(uOff, mix(uOnCol, uCore, pow(face,3.0)*(1.0-z*z)*0.7), uOn) * (0.72+0.35*face) * (1.0-0.16*rib);
        c += vec3(1.0)*pow(max(dot(N, normalize(vec3(-0.35,1.0,-0.2))),0.0), 30.0)*0.7;
      #endif
        gl_FragColor = vec4(c, 1.0);
      }`, {
      uOn: on, uZ: { value: g.position.z }, uKind: kindU,
      uCore: { value: STYLE === 2 ? col(theme.fish.goldLight) : col(theme.lanterns.core) },
      uOnCol: { value: STYLE === 2 ? col(theme.fish.gold) : col(theme.lanterns.color) },
      uOff: { value: STYLE === 0 ? col(0x6e3a2c) : STYLE === 1 ? col(0x8d8a86) : col(0xd9ecf4) },
    }));
    const hull = new THREE.Mesh(hullGeo, hullMat);
    g.add(body, hull);
    for (const s of [-1, 1]) { const c = new THREE.Mesh(capGeo, capMat); c.position.z = s * 0.41; g.add(c); capList.push(c); }
    bodyList.push(body); hullList.push(hull);
    const glowMat = keep(new THREE.ShaderMaterial({
      uniforms: { uOn: on, uC: { value: STYLE === 2 ? col(theme.fish.gold) : col(theme.lanterns.color) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uOn; uniform vec3 uC; varying vec2 vUv;
        void main(){ float d = length(vUv-0.5)*2.0; float a = pow(max(1.0-d,0.0), 2.2)*uOn; gl_FragColor = vec4(uC*a*${STYLE === 0 ? '0.55' : '0.30'}, ${STYLE === 0 ? '0.0' : 'a*0.3'}); }`,
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    glowCols.push(glowMat.uniforms.uC.value);
    const glow = new THREE.Mesh(glowGeo, glowMat); glow.position.y = 0.42;
    if (STYLE !== 1) g.add(glow);
    lanterns.add(g); units.push(on); groups.push(g);
  }

  // ---- 夜店の小物: 手前の桶(ここまで引いてはなすと、やめる。すくった魚もここへ)----
  const props = new THREE.Group();
  if (STYLE === 0) {
    const bucket = new THREE.Group(); bucket.position.set(-2.55, -0.4625, 8.55); bucket.scale.setScalar(1.25);   // 中の水面は y=0.10、半径 1.09
    const wood = mat(/* glsl */`
      uniform float uCx, uCz;
      void main(){
        vec3 N = normalize(vN); vec2 q = vW.xz - vec2(uCx, uCz);
        float a = atan(q.y, q.x); float r = length(q);
        float stave = abs(fract(a*14.0/6.2832)-0.5);
        float grain = fbm(vec2(a*16.0, r*9.0 + vW.y*2.0));
        vec3 c = uWood*(0.45+1.1*grain) * (0.55 + 0.45*smoothstep(0.02, 0.09, 0.5-stave));
        vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(vec3(-0.4,1.0,0.35));
        c *= 0.30 + 0.95*max(dot(N,L),0.0);
        c += uKey*pow(max(dot(N,normalize(V+L)),0.0), 40.0)*0.35;
        gl_FragColor = vec4(c,1.0);
      }`, { uCx: { value: -2.55 }, uCz: { value: 8.55 } }, { side: THREE.DoubleSide });
    const side = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.0, 0.88, 0.62, 48, 1, true)), wood); side.position.y = 0.31;
    const lipG = keep(new THREE.RingGeometry(0.86, 1.0, 48)); lipG.rotateX(-Math.PI / 2);
    const lip = new THREE.Mesh(lipG, wood); lip.position.y = 0.625;
    const hoopG = keep(new THREE.TorusGeometry(0.995, 0.034, 8, 64)); hoopG.rotateX(Math.PI / 2);
    const hoopM = keep(new THREE.MeshBasicMaterial({ color: 0x8a5a22 }));
    const hoop = new THREE.Mesh(hoopG, hoopM); hoop.position.y = 0.54;
    const wg = keep(new THREE.CircleGeometry(0.87, 48)); wg.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(wg, mat(/* glsl */`
      uniform float uCx, uCz;
      void main(){
        vec2 q = vW.xz - vec2(uCx, uCz); float r = length(q)/1.0875;
        vec3 c = mix(vec3(0.010,0.085,0.115), vec3(0.002,0.012,0.028), smoothstep(0.3,1.0,r));
        float rip = sin(r*19.0 - uTime*1.8 + 3.0*vnoise(q*3.0));
        c += vec3(0.02,0.08,0.10)*smoothstep(0.75,1.0,rip)*(1.0-r);
        vec2 s = (q - vec2(-0.30,-0.28) + 0.04*vec2(sin(q.y*14.0+uTime*2.0), 0.0))*vec2(7.0,2.8);
        c += uLan*exp(-dot(s,s))*(0.5+0.5*step(0.0, sin(q.y*34.0+uTime*1.5)));
        c *= 0.5 + 0.5*smoothstep(1.0, 0.75, r);
        gl_FragColor = vec4(c,1.0);
      }`, { uCx: { value: -2.55 }, uCz: { value: 8.55 } }));
    water.position.y = 0.45;
    bucket.add(side, lip, hoop, water); props.add(bucket);
  }

  // ---- 鬼火(夜行の提灯)。水の上に浮き、炎の形でゆらめく ----
  const flameMat = keep(new THREE.ShaderMaterial({
    uniforms: { ...noiseUniforms(), uTime: shared.uTime, uOn: { value: 0 } }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute float aOn; uniform float uTime; varying vec2 vP; varying float vOn, vS;
      void main(){ vP = vec2(position.x, -position.z); vOn = aOn; vS = instanceMatrix[3].x;
        gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vP; varying float vOn, vS; ${NOISE_TEX}
      void main(){
        vec2 q = vP; float t = uTime*1.7 + vS*3.0;
        float h = clamp((q.y + 0.25)/1.15, 0.0, 1.0);             // 下の丸みから上の舌先へ
        q.x += (vnoise(vec2(q.y*3.0 - t*2.2, vS)) - 0.5)*0.55*h;
        float d = length(vec2(q.x/(1.0 - 0.72*h), (q.y > 0.0 ? q.y*0.48 : q.y*1.25)));
        float body = 1.0 - smoothstep(0.18, 0.46, d + (vnoise(q*5.0 - vec2(0.0, t*3.0)) - 0.5)*0.22*h);
        float core = exp(-dot(q*vec2(5.5,4.0), q*vec2(5.5,4.0)));
        float glow = exp(-dot(q*vec2(1.7,1.4), q*vec2(1.7,1.4)));
        float on = clamp(vOn, 0.0, 1.6);
        vec3 c = mix(vec3(0.015,0.10,0.55), vec3(0.16,0.62,1.0), body)*body*0.95 + vec3(0.85,1.0,1.0)*core + vec3(0.04,0.13,0.55)*glow*0.65;
        gl_FragColor = vec4(c*(0.14 + 0.86*min(on,1.0))*(0.8 + 0.4*on), body*0.45*min(on,1.0));
      }`,
  }));
  const flameGeo = keep(new THREE.PlaneGeometry(2, 2)); flameGeo.rotateX(-Math.PI / 2);
  const flameOn = new THREE.InstancedBufferAttribute(new Float32Array(5), 1); flameOn.setUsage(THREE.DynamicDrawUsage);
  flameGeo.setAttribute('aOn', flameOn);
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, 5); flames.frustumCulled = false; flames.visible = false; flames.renderOrder = 6;
  lanterns.add(flames);
  const fm4 = new THREE.Matrix4();
  let fest = 0;
  function setFestival(i) {
    fest = i; kindU.value = i;
    for (let k = 0; k < 5; k++) {
      const flame = i === 3;
      bodyList[k].visible = hullList[k].visible = !flame;
      if (!flame) { bodyList[k].geometry = bodies[i]; hullList[k].geometry = hulls[i]; }
      glowCols[k].set(i === 0 ? theme.lanterns.color : [0, 0xffd8b0, 0xb8e860, 0x3a78ff][i]);
    }
    for (let k = 0; k < capList.length; k++) { capList[k].visible = i !== 3; capList[k].position.z = (k % 2 ? 1 : -1) * [0.41, 0.48, 0.45, 0.41][i]; }
    capMat.color.set([0x0d0807, 0x5c0a06, 0x1c2408, 0x0d0807][i]);
    flames.visible = i === 3; string.visible = i !== 3;
    base.uLan.value.set(i === 0 ? theme.lanterns.color : [0, 0xffd8b0, 0xa8d860, 0x3a78ff][i]);
  }

  let target = 0; const level = [0, 0, 0, 0, 0];
  return {
    setFestival,
    under: [floor, wallUnder], top: [table, wallTop, rim, lanterns, props], uniforms: base, bake,
    setLanterns(n) {
      const t = Math.max(0, Math.min(5, n | 0));
      for (let i = target; i < t; i++) pop[i] = 1;          // ぽっと灯る
      target = t;
    },
    sway(k) { sway = Math.max(0, Math.min(1, k)); },
    beat(k) { bounce = Math.max(bounce, k); },
    update(dt) {
      clock += dt;
      base.tWave.value = sim.texture;
      const home = venue.uniforms.uVB.value === 8;           // 金魚鉢では水槽の器と夜店の小物を片づける
      table.visible = !venue.day;
      if (venue.day) { floor.visible = wallUnder.visible = wallTop.visible = rim.visible = lanterns.visible = props.visible = false; return 0; }   // 昼は day.js が描く
      floor.visible = wallUnder.visible = wallTop.visible = rim.visible = lanterns.visible = props.visible = !home;
      rimRound.visible = venue.uniforms.uVA.value === 2 || venue.uniforms.uVB.value === 2;
      rimSquare.visible = venue.uniforms.uVA.value !== 2 || venue.uniforms.uVB.value !== 2;
      bounce = Math.max(0, bounce - dt * 2.5);
      let sum = 0;
      for (let i = 0; i < 5; i++) {
        const want = i < target ? 1 : 0;
        level[i] += Math.sign(want - level[i]) * Math.min(Math.abs(want - level[i]), dt * 5);
        pop[i] = Math.max(0, pop[i] - dt * 1.8);
        const flash = pop[i] * pop[i];
        units[i].value = level[i] * (1 + flash * 1.6);
        const g = groups[i];
        const sw = sway * Math.sin(clock * 7 + i * 0.9) + bounce * 0.5 * Math.sin(clock * 16 + i);
        g.rotation.y = sw * 0.45; g.position.x = (i - 2) * GAP + sw * 0.22;
        g.scale.setScalar(1 + Math.sin(Math.min(1, (1 - pop[i]) * 2.2) * Math.PI) * 0.32 * (pop[i] > 0 ? 1 : 0) + bounce * 0.08);
        sum += level[i];
        if (fest === 3) {
          const k = 0.60 + 0.20 * level[i] + flash * 0.25;
          fm4.makeScale(k, 1, k * (1 + 0.08 * Math.sin(clock * 11 + i * 2.2)));
          fm4.setPosition(g.position.x + Math.sin(clock * 0.9 + i * 2.1) * 0.10, 0.72 + Math.sin(clock * 1.6 + i * 1.3) * 0.12, -7.50 + Math.sin(clock * 1.3 + i) * 0.07);
          flames.setMatrixAt(i, fm4); flameOn.array[i] = units[i].value;
        }
      }
      if (fest === 3) { flames.instanceMatrix.needsUpdate = true; flameOn.needsUpdate = true; }
      base.uLit.value = sum;
      return sum;
    },
    snap() { for (let i = 0; i < 5; i++) { level[i] = i < target ? 1 : 0; pop[i] = 0; } },
    dispose() { disposables.forEach((d) => d.dispose()); slots.forEach((e) => e.rt.dispose()); },
  };
}
