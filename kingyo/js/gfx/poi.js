// ポイ。輪(半径 1)・持ち手・和紙。水面で切って、下は屈折する側・上はそのまま描く。
import * as THREE from '../../vendor/three.min.js';
import { NOISE } from './glsl.js';
import { createTear, makeTearUniforms } from './tear.js';
import { createArm, guestYaw, OWN, OWN_GLSL } from './guest.js';

const col = (h) => new THREE.Color(h);
const PAPER_R = 0.95;
export const PAPER_TYPES = ['nami', 'atsu', 'usu'];          // 並・厚紙・薄紙
export const PAPER_FRAME = { atsu: 0xc87a1c, usu: 0xffb4cc };  // 並は createPoi に渡した色
const FISH_MAX = 8;                                          // 紙に影が映る数
const DEEP = -1.93;                                          // 自分のポイが沈む深さ(底の少し上)。魚はいつも紙の上
const POI_Y = -0.255;                                        // 当たりの面(core の tuning.view.poiY と同じ)

export function createPoi(theme, shared, color, opts = {}) {
  const STYLE = theme.style === 'real' ? 0 : theme.style === 'print' ? 1 : 2;
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const U = {
    uTime: shared.uTime, uWet: { value: 0 }, uBroken: { value: 0 }, uMoon: { value: 0 }, uSeed: { value: 3.7 },
    uColor: { value: col(color) }, uInk: { value: col(theme.ink ?? 0x1d1a1f) }, uKey: { value: col(theme.key.color) },
    uGold: { value: col(theme.fish.gold) }, uGoldL: { value: col(theme.fish.goldLight) },
    uWater: { value: col(theme.water.mid) },
    uDim: { value: opts.hand ? 0.74 : 1 }, uAlpha: { value: 1 },      // 客のポイは少し暗い
    uType: { value: 0 },
    // 紙に落ちる魚の影: (紙の上の位置 xy, 体の向き ÷ 体の半分の長さ zw)
    uFish: { value: Array.from({ length: FISH_MAX }, () => new THREE.Vector4()) }, uFishN: { value: 0 },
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
    uniform float uClip, uMoon, uDim, uAlpha; uniform vec3 uColor, uKey, uInk, uGold; varying vec3 vW; varying vec3 vN;
    ${OWN_GLSL}
    void main(){
      if(uClip > 0.5 && vW.y > 0.0) discard;
      if(uClip < -0.5 && vW.y < 0.0) discard;
      vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
      vec3 base = mix(uColor, uGold, uMoon);
      vec3 L = normalize(vec3(0.35,1.0,-0.45));
      float d = dot(N,L)*0.5+0.5;
    #if STYLE == 1
      vec3 c = base * mix(0.62, 1.0, step(0.72, d));
      c = mix(c, vec3(1.0,0.93,0.78), step(0.975, dot(N, normalize(vec3(-0.45,1.0,-0.35)))));
    #else
      vec3 c = base * (0.16 + 0.88*d*d*d);
      vec3 H = normalize(V+L);
      c += vec3(1.0,0.93,0.82) * pow(max(dot(N,H),0.0), 90.0) * 0.90;
      c += base * pow(1.0-abs(dot(N,V)), 3.0) * 0.5;
      c += uKey * pow(max(dot(N, normalize(vec3(-0.5,0.7,0.4))),0.0), 20.0)*0.2;
    #endif
      gl_FragColor = vec4(c*uDim, uAlpha*(uClip < -0.5 ? ownMask() : 1.0));
    }`;

  const paperFrag = /* glsl */`
    uniform float uTime, uWet, uBroken, uMoon, uSeed, uClip, uDim, uAlpha, uType; uniform vec3 uColor, uInk, uGold, uGoldL, uWater, uKey;
    uniform vec4 uFish[${FISH_MAX}]; uniform int uFishN; uniform float uSag; uniform vec2 uSagAt;
    varying vec2 vP; varying vec3 vW; varying float vH; varying float vO;
    ${NOISE}
    ${OWN_GLSL}
    uniform float uTear; uniform vec2 uFib;
    #ifdef TORN
    varying vec3 vT;            // 残りの量(0 より大で紙)、舌の折れ角、根元から先への長さ
    #endif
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
      float pin = 10.0;
      if(wet > 0.70){
        float k = smoothstep(0.70, 1.0, wet);
        float n = fbm(p*4.6 + uSeed*2.0) + (vnoise(p*19.0)-0.5)*0.10;
        pin = (0.30 + 0.0*k) - n + (1.0-k)*0.10;
        pin = n - mix(0.20, 0.27, k);
        if(pin < 0.0) discard;
      }

      // ---- しわ ----  濡れた和紙の、広くやわらかい起伏(細い線は「ひび」に見えるので引かない)
      vec2 wp = p + (vec2(fbm(p*2.3+1.0), fbm(p*2.3+8.0))-0.5)*0.55;
      float ang = atan(p.y,p.x);
      vec2 wq = wp*vec2(2.4, 3.6) + uSeed;
      float relief = (fbm(wq + vec2(0.16, 0.20)) - fbm(wq)) * smoothstep(0.10, 0.80, wet);
      // ---- 濡れじみ ----
      float n = fbm(p*1.9 + uSeed) * 0.78 + fbm(p*5.5 - uSeed)*0.22;
      n += 0.10*r;                                   // ふちから染みる
      float th = 0.99 - wet*0.90;                    // 濡れるほど下がる
      float soak = smoothstep(th - 0.055, th + 0.055, n) * step(0.04, wet);
      float tide = exp(-pow((n - th)/0.045, 2.0)) * step(0.04, wet) * (1.0 - smoothstep(0.85, 1.0, wet));

      float fiber = vnoise(mat2(0.8,0.6,-0.6,0.8)*p*vec2(42.0,9.0)) * vnoise(mat2(0.3,-0.95,0.95,0.3)*p*vec2(48.0,10.0));

      vec3 dry = vec3(0.92, 0.89, 0.80) * (0.93 + 0.22*fiber);
      // 長い繊維(こうぞ)
      vec2 fp = p + 0.05*vec2(vnoise(p*7.0), vnoise(p*7.0+4.0));
      float strand = pow(1.0-abs(vnoise(mat2(0.94,0.34,-0.34,0.94)*fp*vec2(5.0,26.0))*2.0-1.0), 14.0)
                   + pow(1.0-abs(vnoise(mat2(0.26,0.97,-0.97,0.26)*fp*vec2(5.0,24.0)+9.0)*2.0-1.0), 14.0);
      dry = mix(dry, dry*0.80, clamp(strand,0.0,1.0)*0.7);
      dry *= 0.90 + 0.18*fbm(p*4.5+uSeed);
      // 乾いていても 45% ほど透ける(下の魚が見える)
      float dryA = 0.70 - 0.09*(1.0-fiber) - 0.06*wet*wet + 0.16*clamp(strand,0.0,1.0);
      if(uType > 1.5){            // 薄紙: ほんのり桜色に透ける
        dry = mix(dry, vec3(1.00,0.78,0.80) * (0.95 + 0.14*fiber), 0.75); dryA -= 0.13;
      } else if(uType > 0.5){     // 厚紙: 生成りの二重。粗い繊維の織り目
        float weave = vnoise(vec2(p.x*34.0, p.y*7.0))*0.5 + vnoise(vec2(p.x*7.0, p.y*34.0))*0.5;
        dry = vec3(0.90,0.76,0.50) * (0.80 + 0.36*weave) * (0.94 + 0.12*fiber); dryA += 0.14;
      }
    #if STYLE == 2
      dry = vec3(0.95,0.96,0.95) * (0.95 + 0.14*fiber);
    #endif
      vec3 damp = mix(uWater, vec3(0.55,0.58,0.54), 0.55) * (0.72+0.55*fiber + 0.5*strand*0.3);
      float dampA = mix(0.54, 0.42, wet) + (uType > 1.5 ? -0.06 : uType*0.16);
      damp *= 1.0 - 0.25*smoothstep(0.6,0.95,wet)*smoothstep(0.35,0.7,fbm(p*3.1+uSeed+3.0));
      vec3 c = mix(dry, damp, soak);
      float a = mix(dryA, dampA, soak);
      // しみの縁はほんのり濃い
      c = mix(c, vec3(0.26,0.25,0.21), tide*0.34);
      a = max(a, tide*0.55);
      c *= 1.0 + clamp(relief*2.6, -0.24, 0.24);
      // 破れたあとの紙は、水を吸ってよれた和紙
      if(uTear > 0.5){
        float mott = fbm(p*3.6 + uSeed*3.0);
        c = mix(c, vec3(0.66,0.65,0.59)*(0.80 + 0.42*mott) + 0.10*fiber, 0.55);
        a = max(a, 0.60 + 0.20*mott + 0.12*fiber);
      }
      // 輪に貼った所は白く残る
      float glue = smoothstep(0.86, 0.95, r/1.0);
      c = mix(c, dry*0.92, glue*0.7); a = max(a, glue*0.72);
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

      // ほつれ穴のまわりは、繊維が薄く白く残る
      if(pin < 0.05){ float e = 1.0 - smoothstep(0.0, 0.050, pin); a *= 1.0 - 0.55*e; }
      if(holeEdge < 0.09){       // 破れ目: ほぐれて白っぽく薄くなる
        float t = 1.0 - smoothstep(0.0, 0.030 + 0.060*vnoise(p*9.0), holeEdge);
        c = mix(c, vec3(0.86,0.84,0.76)*(0.82 + 0.4*fiber), t*0.70);
        a = mix(a, a*(0.70 + 0.30*fiber), t);
      }
      // ---- 満月の金紙 ----
      if(uMoon > 0.001){
        float sh = 0.5+0.5*sin((p.x*0.7+p.y)*5.0 - uTime*2.2);
        vec3 g = mix(uGold, uGoldL, pow(sh,3.0)*0.8 + 0.25*fiber);
        float md = 1.0 - smoothstep(0.40-aa, 0.40+aa, r);
        g = mix(g, vec3(1.15,1.08,0.78), md*(0.65+0.35*fbm(p*5.0)));
        float rays = pow(0.5+0.5*cos(ang*12.0 + uTime*0.6), 8.0) * smoothstep(0.45,0.6,r)*(1.0-smoothstep(0.8,0.93,r));
        g += uGoldL*rays*0.45;
        float spark = step(0.985, vnoise(p*26.0 + floor(uTime*5.0)*7.3)*1.0);
        g += vec3(0.8)*spark;
        c = mix(c, g, uMoon); a = mix(a, 0.93, uMoon);
      }
    #if STYLE == 0
      // 夜の灯り。左上が暖かい
      c *= mix(vec3(0.60,0.63,0.68), vec3(0.88,0.81,0.70), clamp(0.55 - p.y*0.35 + p.x*0.15, 0.0, 1.0));
      c *= mix(1.0, 1.25, uMoon);
    #endif
      if(uClip > 0.5){ c = mix(c, uWater, 0.07); }
      // ---- 紙の上を泳ぐ魚の影 ----  影が落ちて「乗った」と分かる
      if(uFishN > 0 && holeEdge > 0.0){
        float sh = 0.0;
        for(int i=0;i<${FISH_MAX};i++){
          if(i >= uFishN) break;
          vec2 q = p - uFish[i].xy;
          float d = length(vec2(dot(q, uFish[i].zw), dot(q, vec2(-uFish[i].w, uFish[i].z))*2.2));
          if(d < 1.5) sh = max(sh, 1.0 - smoothstep(0.45, 1.40, d));
        }
        c = mix(c, vec3(0.020,0.040,0.060), sh*0.72);
        a = max(a, sh*0.62);
      }
    #ifdef TORN
      {
        float ang2 = vT.y, w = vT.z;
        // 水を吸ってくたくたの紙: 大小のしわ
        {
          vec2 cq = p*5.5 + vec2(fbm(p*2.6 + uSeed), fbm(p*2.6 + uSeed + 5.0))*3.2;
          float cr = fbm(cq + vec2(0.20, 0.26)) - fbm(cq);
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
          if(w > 0.0){ c = mix(c, vec3(0.62,0.62,0.56)*(0.8 + 0.5*fbm(p*5.0 + uSeed)), 0.45*bent); a = mix(a, max(a, 0.86), bent); }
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
    uniform float uWet, uSag, uClip, uBias; uniform vec2 uSagAt; varying vec2 vP; varying vec3 vW; varying float vH; varying float vO;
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
      q.y -= (1.0 - r*r) * 0.10 * uWet;        // 濡れるとたわむ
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
    uniform float uClip, uBias; varying vec3 vW; varying vec3 vN;
    void main(){
      vec4 w = modelMatrix * vec4(position,1.0);
      ${LIFT}
      if(modelMatrix[3].y > -0.12 && w.y < 0.08) ${RAY('w', '0.08 + (w.y - 0.08)*0.03')}       // 水面をまたぐ瞬間に輪が割れない
      vW = w.xyz; vN = mat3(modelMatrix) * normal;
      gl_Position = projectionMatrix * viewMatrix * w;
      ${BIAS}
    }`;

  const torus = keep(new THREE.TorusGeometry(1.0, 0.062, 14, 80)); torus.rotateX(Math.PI / 2);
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
    const plastic = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip, uOwn: ownU, uBias: bias }, defines: { STYLE }, vertexShader: plasticVert, fragmentShader: plasticFrag, transparent: !!opts.hand }));
    const pm = keep(new THREE.ShaderMaterial({ uniforms: { ...U, uClip, uOwn: ownU, uBias: bias }, defines: { STYLE }, vertexShader: paperVert, fragmentShader: paperFrag, transparent: true, depthWrite: true, side: THREE.DoubleSide }));
    const g = new THREE.Group();
    // 自分の紙は魚のひれ(順 2)より先、底の影(順 -2 以下)より後に描く
    const pmesh = new THREE.Mesh(paper, pm); pmesh.renderOrder = own ? -1 : 5;
    const solid = [new THREE.Mesh(torus, plastic), new THREE.Mesh(inner, plastic), new THREE.Mesh(handle, plastic)];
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
  const under = build(1), top = build(-1);
  let arm = null;
  if (opts.hand) {                                   // 客の手と袖(持ち手の端をにぎる)
    // 手が画面に入るように、客の柄は短い
    for (const g of [under, top]) for (const e of g.children) if (e.geometry === handle) { e.scale.z = 0.45; e.position.z = 0.93 * 0.55; }
    arm = createArm(opts.from, top, U.uAlpha, keep);
  }

  const state = { x: 0, z: 2, depth: 0, wet: 0, tilt: 0, broken: 0, moon: 0, yaw: 0, visible: true, sag: null, sagAt: null };
  const cam = opts.camera ?? null;           // 自分のポイだけ: 深く沈んでも画面の位置と大きさを変えないために使う
  let autoSag = 0;
  const autoAt = { x: 0, z: 0 };             // 乗っている魚の重心(紙の座標)。舞台が入れる
  let load = 0;
  const yOf = () => cam ? 0.85 + (DEEP - 0.85) * Math.max(0, Math.min(1, state.depth / 0.85)) : 0.85 - state.depth * 1.3;
  // 指の位置(当たりの面の x,z)→ 紙の座標(半径 1)
  const toPaper = (p) => {
    const s = (opts.hand ? 0.8 : 1) * (1 + Math.max(0, yOf()) * 0.09), dx = (p.x - state.x) / s, dz = (p.z - state.z) / s;
    if (Math.hypot(dx, dz) > 1.4) return { x: Math.max(-1, Math.min(1, p.x)), z: Math.max(-1, Math.min(1, p.z)) };   // 紙の座標で渡された
    const c = Math.cos(under.rotation.y), n = Math.sin(under.rotation.y);
    return { x: (dx * c - dz * n) / PAPER_R, z: (dx * n + dz * c) / PAPER_R };
  };
  const apply = () => {
    const y = yOf();
    // 深く沈むほど、目から見た線にそって外へ・大きく(画面では同じ所・同じ大きさ)
    const k = cam && y < POI_Y ? (cam.position.y - y) / (cam.position.y - POI_Y) : 1;
    for (const g of [under, top]) {
      g.position.set(state.x, y, state.z);
      if (k !== 1) { g.position.x = cam.position.x + (state.x - cam.position.x) * k; g.position.z = cam.position.z + (state.z - cam.position.z) * k; }
      g.scale.setScalar((opts.hand ? 0.8 : 1) * (1 + Math.max(0, y) * 0.09) * k);   // 持ち上げると少し大きく。客のは 0.8 倍
      const yaw = opts.hand ? guestYaw(opts.from, state.x) + state.yaw : state.yaw;
      g.rotation.set(-state.tilt * 0.5, yaw, state.tilt * 0.22, 'YXZ');
      g.visible = state.visible && U.uAlpha.value > 0.005;
    }
    U.uWet.value = state.wet; U.uMoon.value = state.moon;
    under.visible = under.visible && y < 1.0;
    arm?.update();
  };
  const applySag = (fromTear) => {
    if (tear.active) { U.uSag.value = Math.max(fromTear, autoSag * 0.3); return; }
    U.uSag.value = state.sag ?? autoSag;
    const at = state.sagAt ? toPaper(state.sagAt) : autoAt;
    T.uSagAt.value.set(at.x, at.z);
  };
  /** 破れる。hole: 水槽の位置 {x,z}(魚の乗っていた所)、load: 重さ(0.7 軽い〜1.7 重い)、wet: 濡れ、seed: 形のたね。0.7 秒の動き */
  function startTear({ hole, load: l, wet, seed } = {}) {
    const h = hole ? toPaper(hole) : (load > 0 ? autoAt : null);
    tear.start({ hole: h, load: l ?? (load > 0 ? load : 1.15), wet: wet ?? state.wet, seed });
  }
  apply();
  return {
    under, top, state, arm: arm?.arm ?? null,
    setAlpha(k) { U.uAlpha.value = Math.max(0, Math.min(1, k)); apply(); },
    get y() { return yOf(); },
    set(o) {
      const before = state.depth;
      Object.assign(state, o);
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
    update() { applySag(tear.update()); },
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
