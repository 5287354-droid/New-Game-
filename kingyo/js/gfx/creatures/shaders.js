import { CAUSTIC_GLSL } from '../shared.js';

// 体・ひれ・影・輪郭が同じ変形を使う
const DEFORM = /* glsl */`
uniform float uBNose, uBLen, uTime, uK;
#ifdef USE_INSTANCING
attribute vec4 iAnim;   // 位相, くねり, 旋回, 個体の位相
#define uPhase iAnim.x
#define uAmp iAnim.y
#define uTurn iAnim.z
#define uSeedPh iAnim.w
uniform float uRuffle;
#else
uniform float uPhase, uAmp, uTurn, uSeedPh, uRuffle;
#endif
uniform float uKick, uPitch, uOpen;
attribute vec3 aDelta;
attribute vec4 aFx;
attribute vec2 aUv;
attribute float aAux;
attribute vec3 aRest;
float spineX(float z, float lag){
  float s = (uBNose - z) / uBLen;
  float se = min(s, 1.0) + max(s - 1.0, 0.0) * 0.4;
  float A = uAmp * uBLen * (0.012 + 0.138 * se * se - 0.024 * se);
  float bend = uTurn * (z - uBNose + uBLen*0.45) * (z - uBNose + uBLen*0.45) * 0.4 / uBLen;
  return A * sin(uK * s - uPhase - lag) + bend;
}
void deform(inout vec3 p, inout vec3 n){
  float part = aFx.x, f = aFx.y, side = aFx.z, ph = aFx.w;
  float lag = 0.0;
  p += aDelta * uKick;
  if(part > 9.5){
    if(part < 10.5){            // 尾びれ: 体の波より遅れて、ふちがひらひら
      lag = f * 1.25;
      float open = sin(uPhase - 1.4 + ph*0.6) * 0.10 + sin(uTime*1.3 + uSeedPh + ph)*0.05;
      p.x *= 1.0 + f * open;
      p.y += f*f * uRuffle * sin(f*7.0 + aUv.x*7.0 - uPhase*0.9 + ph*2.0);
      p.x += side * f*f * uRuffle * 0.5 * sin(f*5.0 - uPhase*0.8 + aUv.x*3.0);
    } else if(part < 11.5){     // 胸びれ: いつもゆっくりかく
      float a = uTime*4.2 + uSeedPh + side*0.7;
      float w = f;
      p.z += w * 0.16 * uBLen * 0.45 * sin(a);
      p.x -= side * w * 0.05 * uBLen * (0.5 + 0.5*sin(a));
      p.y += w * 0.06 * uBLen * cos(a + aUv.x*2.0);
    } else if(part < 12.5){     // 背びれ
      lag = f * 1.1;
      p.x += f*f * 0.035 * uBLen * sin(uTime*2.3 + uSeedPh + aUv.x*5.0 - uPhase*0.5);
    } else {                    // 腹びれ
      p.y += f * 0.025 * uBLen * sin(uTime*3.0 + uSeedPh + side + aUv.x*2.0);
      lag = f * 0.6;
    }
  } else if(part > 1.5 && part < 2.5){   // ひげ
    p.x += f*f * 0.09 * sin(uTime*1.8 + uSeedPh + side*1.9 + ph - f*2.5);
    p.y += f*f * 0.04 * sin(uTime*2.4 + ph + side);
  } else if(part > 2.5 && part < 3.5){   // 脚
    float a = uPhase + ph;
    p.z += f * uRuffle * sin(a);
    p.y += f * uRuffle * 0.8 * max(0.0, cos(a));
  } else if(part > 3.5 && part < 4.5){   // はさみ
    float a = uTime*1.7 + uSeedPh + ph;
    p.y += f * 0.03 * sin(a);
    p.z += f * 0.02 * side * sin(a*0.7 + 1.0);
  } else if(ph > 5.5 && ph < 6.5){       // あひる: 水に浮いて、ゆらゆら
    float r = 0.11*sin(uTime*2.1 + uSeedPh), t = 0.05*sin(uTime*1.6 + uSeedPh*2.0);
    float c = cos(r), s = sin(r);
    p.xy = mat2(c, s, -s, c)*p.xy; n.xy = mat2(c, s, -s, c)*n.xy;
    p.y += p.z*t + 0.015*sin(uTime*2.8 + uSeedPh);
  } else if(ph > 8.5){                   // かめの首
    p.x += f * f * 0.22 * sin(uTime*0.9 + uSeedPh);
  } else if(ph > 7.5){
    p.x += f * f * 0.06 * sin(uPhase);
  }
  p.z += uOpen * 0.035 * smoothstep(uBNose - 0.16*uBLen, uBNose, p.z) * step(part, 0.5);   // 口先を突き出す
  float x0 = spineX(p.z, lag), x1 = spineX(p.z - 0.03, lag);
  float a = atan((x0 - x1) / 0.03);
  float c = cos(a), s = sin(a);
  p = vec3(x0 + p.x * c, p.y, p.z - p.x * s);
  n = vec3(n.x*c + n.z*s, n.y, -n.x*s + n.z*c);
  p.y += (p.z - (uBNose - uBLen*0.55)) * uPitch;      // 鼻先の上げ下げ
}
`;

export const VERT = DEFORM + /* glsl */`
uniform float uOutline;
varying vec3 vObj, vN, vW, vPos;
varying vec2 vUv;
varying vec4 vFx;
varying float vAux;
void main(){
  vec3 p = position, n = normal;
  vObj = aRest; vPos = position; vUv = aUv; vFx = aFx; vAux = aAux;
  deform(p, n);
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
    M = modelMatrix * instanceMatrix;
  #endif
  vN = normalize(mat3(M) * n);
  vec4 w = M * vec4(p, 1.0);
  #ifdef OUTLINE
    // 太さに強弱: 背の片側を太く、口と尾の付け根で細く
    float s = clamp((uBNose - position.z) / uBLen, 0.0, 1.0);
    float k = 0.55 + 0.75 * sin(3.14159 * pow(s, 0.8)) + 0.2*sin(position.x*23.0 + position.z*17.0);
    if(aFx.x > 0.5 && aFx.x < 1.5) k *= 0.7;
    if(aFx.x > 1.5 && aFx.x < 4.5) k *= 0.6;
    w.xyz += normalize(vN) * uOutline * k;
    w.y -= uOutline * 0.6;
  #endif
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const COMMON = /* glsl */`
uniform float uTime, uSeedPh, uNose, uLen;
uniform sampler2D uTex;
uniform float uKick, uOpen;
uniform vec3 uSeed;
uniform vec3 cRed, cRedDark, cWhite, cBlack, cGold, cGoldLight, cYellow, cBlue;
uniform vec3 uKeyDir, uKeyCol, uRimCol, uSky, uGround, uWater, uCausCol, uInk;
uniform float uKeyPow, uRimPow, uAbsorb, uCausPow, uCausScale, uCausSpeed, uCausSharp, uGrain;
uniform int uKind, uVar, uGara;      // uGara: 0 = 種の色, 1 桜 2 夜空 3 金襴 4 墨絵 5 硝子 6 虹
float gAlpha = 1.0;      // 模様が決める透け具合
uniform float uCute;     // デフォルメの度合い(0 = real)
uniform float uIro;      // 色ちがい(色を直に書いている種だけが読む)
uniform vec4 uMouth, uCheek;
varying vec3 vObj, vN, vW, vPos;
varying vec2 vUv;
varying vec4 vFx;
varying float vAux;

float hash(vec3 p){ p = fract(p*0.3183099 + vec3(0.1,0.2,0.3)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z);
}
float fbm(vec3 p){ return noise(p)*0.65 + noise(p*2.3+3.1)*0.27 + noise(p*5.1+9.4)*0.08; }
// にじまない境目
float cut(float v, float t){ float w = max(fwidth(v), 1e-4); return smoothstep(t - w, t + w, v); }

// 甲羅の六角。x = 中心までの番号、y = 境目までの距離
vec2 hexCell(vec2 p){
  vec2 r = vec2(1.0, 1.732), h = r*0.5;
  vec2 a = mod(p, r) - h, b = mod(p - h, r) - h;
  vec2 g = dot(a,a) < dot(b,b) ? a : b;
  vec2 q = abs(g);
  float d = 0.5 - max(q.x, q.x*0.5 + q.y*0.866);
  return vec2(hash(vec3(floor((p-g)*7.0+0.5), 1.0)), d);
}

// ---- ごほうびの柄(第六稿)。金魚の仲間の上に塗る。座標は上から見た体(q.x = 左右, q.y = 鼻 0 → 尾の付け根 1) ----
float flower(vec2 d, float r, float rot){        // 桜の花: 5 枚で、先に切れ込み
  float a = atan(d.x, d.y) + rot, l = abs(cos(a*2.5));
  return length(d) - r*(0.66 + 0.34*sqrt(l) - 0.2*pow(l, 24.0));
}
// 升目に散らす。戻り値: xy = 粒の中心からのずれ(升目を 1 として), z = その升の乱数
vec3 speck(vec2 q, float cell, float seed){
  vec2 g = q/cell, i = floor(g), f = fract(g) - 0.5;
  vec2 o = vec2(hash(vec3(i, seed)), hash(vec3(i.yx, seed + 3.0))) - 0.5;
  return vec3(f - o*0.45, hash(vec3(i, seed + 7.0)));
}
float fourStar(vec2 e, float r){ return max(1.0 - cut(sqrt(e.x) + sqrt(e.y), sqrt(r)), 1.0 - cut(length(vec2(e)), r*0.2)); }
vec3 garaColor(vec3 p, out vec3 glow){
  float part = vFx.x;
  bool fin = part > 9.5;
  float tip = fin ? vUv.y : 0.0;
  vec2 q = vec2(p.x, uNose - p.z)/uLen;
  vec3 c; glow = vec3(0.0);
  float seed = uSeed.x;
  if(uGara == 1){           // 桜: 淡い桜色の地に、花と花びら
    vec3 base = vec3(0.86, 0.40, 0.50), white = vec3(0.93, 0.82, 0.80), deep = vec3(0.60, 0.035, 0.16);
    c = mix(base, vec3(0.90, 0.62, 0.66), smoothstep(0.25, 0.75, fbm(p*4.0 + uSeed))*0.8);
    if(fin) c = mix(base*vec3(1.0, 0.9, 0.95), white, smoothstep(0.1, 0.8, tip));
    vec3 k = speck(q + vec2(q.y*0.3, 0.0), 0.12, seed);       // 舞う花びら
    float an = k.z*40.0; vec2 kf = mat2(cos(an), sin(an), -sin(an), cos(an))*k.xy;
    float notch = 0.12*smoothstep(0.1, 0.3, kf.x)*smoothstep(0.1, 0.0, abs(kf.y));
    float petal = 1.0 - cut(length(kf*vec2(1.0, 1.7)) + notch, 0.3);
    c = mix(c, fract(k.z*7.0) > 0.5 ? white : deep*1.3, petal*step(0.3, k.z));
    if(!fin && p.y > -0.02){      // 背の大きな花を 3 つ
      vec3 F3[3] = vec3[3](vec3(0.05, 0.17, 0.12), vec3(-0.085, 0.47, 0.16), vec3(0.07, 0.76, 0.11));
      for(int i = 0; i < 3; i++){
        vec2 d = q - F3[i].xy; float r = F3[i].z, rot = seed + float(i)*1.9;
        c = mix(c, deep, 1.0 - cut(flower(d, r*1.14, rot), 0.0));
        c = mix(c, mix(deep*1.4, white, smoothstep(0.1, 0.65, length(d)/r)), 1.0 - cut(flower(d, r, rot), 0.0));
        c = mix(c, vec3(0.95, 0.55, 0.04), 1.0 - cut(length(d), r*0.2));
      }
    }
    glow = c*0.07;
  } else if(uGara == 2){    // 夜空: 紺の地に、天の川と星
    vec3 navy = vec3(0.012, 0.022, 0.135), violet = vec3(0.09, 0.04, 0.26);
    c = mix(navy, violet, smoothstep(0.35, 0.75, fbm(p*3.0 + uSeed)));
    float d = dot(q - vec2(0.0, 0.5), vec2(0.86, 0.5)) + (fbm(p*6.0 + uSeed.zxy) - 0.5)*0.16;
    float band = exp(-d*d/0.0075);
    float cloud = smoothstep(0.3, 0.75, fbm(p*13.0 + uSeed));
    c = mix(c, vec3(0.20, 0.26, 0.75), band*0.85);
    c = mix(c, vec3(0.70, 0.66, 0.92), band*band*cloud*0.9);
    if(fin){ c = mix(c, vec3(0.05, 0.10, 0.45), smoothstep(0.2, 0.8, tip)); c = mix(c, vec3(0.30, 0.55, 0.95), smoothstep(0.82, 1.0, tip)); }
    vec3 st = speck(q, 0.065, seed);
    float star = (1.0 - smoothstep(0.08, 0.28, length(st.xy)))*step(0.62 - 0.3*band, st.z);
    float tw = 0.65 + 0.35*sin(uTime*2.6 + st.z*60.0);
    vec3 sc = st.z > 0.9 ? vec3(1.0, 0.78, 0.30) : vec3(0.85, 0.92, 1.0);
    c = mix(c, sc, star*tw);
    // 明るい星を 4 つ(十字の光)
    vec3 B4[4] = vec3[4](vec3(0.1, 0.2, 0.08), vec3(-0.1, 0.56, 0.095), vec3(0.07, 0.82, 0.065), vec3(-0.06, 1.3, 0.09));
    float big = 0.0;
    for(int i = 0; i < 4; i++) big = max(big, fourStar(abs(q - B4[i].xy), B4[i].z*(0.85 + 0.15*sin(uTime*2.0 + float(i)*2.0))));
    big *= step(-0.03, p.y);
    c = mix(c, vec3(1.0, 0.88, 0.45), big);
    glow = c*0.08 + sc*star*tw*0.45 + vec3(1.0, 0.8, 0.4)*big*0.5 + vec3(0.10, 0.13, 0.4)*band*0.3;
  } else if(uGara == 3){    // 金襴: 朱の地に、織りの金。照り返さず、糸の目で見せる
    vec3 shu = vec3(0.50, 0.030, 0.014), gold = vec3(0.68, 0.38, 0.045), cream = vec3(0.80, 0.62, 0.24);
    float cell = 0.19;                 // 七宝つなぎ
    vec2 g = fract((q + vec2(0.5*cell, 0.02))/cell) - 0.5;
    float d = 9.0;
    for(int i = 0; i < 4; i++) d = min(d, abs(length(g - vec2(float(i/2) - 0.5, float(i - i/2*2) - 0.5)) - 0.62));
    float line = 1.0 - cut(d, 0.062);
    float bloom = 1.0 - cut(sqrt(abs(g.x)) + sqrt(abs(g.y)), 0.66);      // 中の四弁の花
    float thread = 0.86 + 0.14*sin(p.z*210.0)*smoothstep(1.2, 0.3, fwidth(p.z*210.0));
    c = mix(shu, shu*0.55, smoothstep(0.5, 0.0, fbm(p*9.0 + uSeed))*0.5);
    c = mix(c, gold*thread, line);
    c = mix(c, cream*thread, bloom);
    c = mix(c, shu*0.6, 1.0 - cut(length(g), 0.05));
    if(fin){
      vec3 gr = mix(shu*1.15, gold, smoothstep(0.38, 0.8, tip));
      float bar = 1.0 - cut(abs(fract(tip*4.5 - abs(vUv.x - 0.5)*1.4) - 0.5), 0.1);
      c = mix(gr, mix(cream, shu, smoothstep(0.45, 0.6, tip)), bar*0.85);
      c = mix(c, cream, smoothstep(0.9, 0.95, tip));
    }
    glow = c*0.05;
  } else if(uGara == 4){    // 墨絵: 和紙の白に、にじむ墨の筆あと。落款をひとつ
    vec3 paper = vec3(0.78, 0.73, 0.60), ink = vec3(0.010, 0.011, 0.018);
    float fiber = noise(vec3(p.x*120.0, p.y*60.0, p.z*30.0)) - 0.5;
    c = paper*(1.0 + fiber*0.09);
    float wob = fbm(p*11.0 + uSeed) - 0.5;
    float dry = noise(vec3(q.x*140.0 + wob*6.0, q.y*7.0, seed));      // かすれ
    float cx = 0.085*sin(q.y*6.2 + seed) - 0.01;                       // 背の一筆
    float wd = 0.085*smoothstep(0.14, 0.3, q.y)*(1.0 - 0.55*smoothstep(0.45, 1.0, q.y));
    float d = abs(q.x - cx) + wob*0.09;
    float core = (1.0 - smoothstep(wd*0.55, wd*0.75 + 0.004, d))*step(0.15, q.y);
    core *= 1.0 - 0.75*smoothstep(0.5, 0.95, q.y)*cut(dry, 0.52);
    float bleed = (1.0 - smoothstep(wd*0.6, wd*1.9 + 0.01, d))*step(0.14, q.y);
    float bd = length((q - vec2(-0.075, 0.16))*vec2(1.1, 1.0)) + wob*0.11;   // 頭のにじみ
    core = max(core, 1.0 - smoothstep(0.07, 0.092, bd));
    bleed = max(bleed, 1.0 - smoothstep(0.07, 0.19, bd));
    c = mix(c, vec3(0.20, 0.20, 0.22), bleed*0.62);
    c = mix(c, ink, core);
    vec2 h = q - vec2(0.105, 0.66);                                    // 落款
    float seal = 1.0 - cut(max(abs(h.x), abs(h.y)) + wob*0.02, 0.055);
    seal *= 1.0 - 0.8*(1.0 - cut(abs(max(abs(h.x), abs(h.y)) - 0.03), 0.007));
    c = mix(c, vec3(0.62, 0.025, 0.012), seal*step(part, 0.5)*step(0.0, p.y));
    if(fin){
      c = paper*(1.0 + fiber*0.08);
      float ru = vUv.x*7.0 + wob*1.6;
      float stroke = 1.0 - smoothstep(0.12, 0.4, abs(fract(ru) - 0.5));
      c = mix(c, vec3(0.17, 0.17, 0.19), smoothstep(0.35, 0.95, tip + wob*0.7)*0.6);
      c = mix(c, ink, stroke*smoothstep(0.3, 0.75, tip + wob)*step(0.42, hash(vec3(floor(ru), part, seed))));
      // 水を含んだ墨のにじみ: 淡い輪が広がり、芯は濃い
      float blot = fbm(p*vec3(5.5, 2.0, 4.0) + uSeed.zxy) + 0.10*smoothstep(0.45, 0.0, tip);
      c = mix(c, vec3(0.19, 0.19, 0.22), smoothstep(0.43, 0.54, blot)*0.85);
      c = mix(c, vec3(0.055, 0.057, 0.072), smoothstep(0.55, 0.63, blot));
      c = mix(c, ink, smoothstep(0.64, 0.69, blot));
    }
    glow = paper*0.03*(1.0 - bleed);
  } else if(uGara == 5){    // 硝子: 透ける体に、とんぼ玉の色の渦。ふちの水色は、明るさのところで足す
    vec3 pale = vec3(0.45, 0.78, 0.90);
    c = pale;
    float span = fin ? 0.0 : smoothstep(0.2, 0.34, q.y)*smoothstep(1.0, 0.8, q.y);
    // ビー玉のひねり: 1 本のリボンが、表(紅)と裏(青)を見せながら、ゆっくり回る
    float th = q.y*8.0 + seed - uTime*0.5;
    float cx = 0.022*sin(th);
    float face = cos(th);
    float wd = (0.012 + 0.058*abs(face))*span;
    float u = (q.x - cx)/max(wd, 1e-4);
    float a = (1.0 - cut(abs(u), 1.0))*step(0.01, span);
    vec3 rib = mix(vec3(0.06, 0.30, 0.92), vec3(0.95, 0.18, 0.38), smoothstep(-0.12, 0.12, face));
    rib *= 0.75 + 0.45*(1.0 - u*u);
    rib = mix(rib, vec3(0.97), (1.0 - cut(abs(u - 0.25*face), 0.16))*0.8);
    c = mix(c, rib, a);
    float b = 0.0;
    vec3 bub = speck(q, 0.13, seed);
    float bb = fin ? 0.0 : (1.0 - cut(abs(length(bub.xy) - 0.12), 0.035))*step(0.72, bub.z);
    c = mix(c, vec3(0.95), bb);
    gAlpha = 0.34 + 0.6*max(max(a, b), bb);
    if(fin) c = mix(pale, vec3(0.88, 0.97, 1.0), smoothstep(0.6, 0.95, tip));
    glow = c*0.10;
  } else {                  // 虹: 真珠貝の内側。乳白の地に、淡い七色がゆらいで移る
    float n1 = fbm(p*vec3(4.0, 3.0, 3.0) + uSeed);
    float h = q.y*0.85 + abs(q.x)*0.5 + n1*0.55 - uTime*0.09 + seed*0.05;
    if(fin) h += tip*0.3;
    vec3 r = 0.5 + 0.5*cos(6.2831*(h + vec3(0.0, 0.67, 0.33)));
    vec3 pearl = vec3(0.66, 0.60, 0.60);
    c = mix(pearl, r*0.86 + 0.10, 0.46);
    float sheen = smoothstep(0.55, 0.9, 0.5 + 0.5*sin(h*19.0 + n1*7.0));      // 貝の細い層
    c = mix(c, vec3(0.82, 0.78, 0.76), sheen*0.4);
    if(fin) c = mix(c, vec3(0.80, 0.77, 0.80), smoothstep(0.75, 1.0, tip)*0.55);
    glow = c*0.035;
  }
  // ごほうびのしるし: ときどき、ちいさく瞬く星
  vec3 tk = speck(q, 0.16, seed + 11.0);
  float tw = pow(max(sin(uTime*2.2 + tk.z*40.0), 0.0), 10.0)*step(0.6, tk.z);
  float spark = fourStar(abs(tk.xy), 0.38)*tw;
  vec3 sc = uGara == 4 ? vec3(0.85, 0.58, 0.12) : vec3(1.0, 0.96, 0.80);
  c = mix(c, sc, spark);
  glow += sc*spark*0.55;
  if(uGara == 5) gAlpha = max(gAlpha, spark);
  return c;
}

// 模様(体とひれで共通)。p は変形前の座標
vec3 albedo(vec3 p, out vec3 glow){
  glow = vec3(0.0);
  float part = vFx.x;
  float s = (uNose - p.z) / uLen;
  float belly = smoothstep(0.02, -0.12, p.y);
  float back = smoothstep(0.0, 0.14, p.y);
  float tip = part > 9.5 ? vUv.y : 0.0;
  vec3 c;
  bool shrine = uKind == 19 && part > 5.5 && part < 6.5;
  int kd = uKind == 19 && !shrine || uKind == 21 ? 5 : uKind;      // 大ガニの体は提灯ガニと同じ色
  if(shrine){
    int m = int(vAux + 0.5);
    c = m == 1 ? cBlack*0.3 : m == 2 ? mix(cGold, cGoldLight, 0.12) : m == 5 ? cWhite : m == 4 ? mix(cRed, cRedDark, 0.25) : cRed;
    if(m == 4) c *= 0.8 + 0.35*step(0.5, fract((p.x + p.y*2.0 + p.z)*14.0));   // 紐のより目
  } else if(uKind == 20){    // どじょう: 砂茶に黒の点々
    vec3 sand = mix(mix(cYellow, cBlack, 0.38), cWhite, 0.12);
    c = mix(sand*1.05, sand*0.7, back*0.7);
    c = mix(c, cBlack*0.8, cut(noise(p*vec3(42.0,30.0,26.0) + uSeed), 0.67)*(1.0 - belly));
    c = mix(c, cBlack, (1.0 - cut(abs(p.x), 0.014))*back*cut(noise(p*14.0+uSeed.zxy), 0.45)*0.8);
    c = mix(c, mix(cWhite, cYellow, 0.3), belly);
    if(part > 9.5) c = mix(sand, mix(cBlack, cYellow, 0.3), cut(noise(p*40.0), 0.6)*0.7);
    if(part > 1.5 && part < 2.5) c = mix(sand*0.8, cWhite, vFx.y*0.5);
  } else if(kd == 0){            // 和金: 落ちついた朱赤。尾とひれは橙へ透ける
    float v = fbm(p*vec3(3.0,3.0,2.2) + uSeed);
    vec3 shu = mix(cRed, cRedDark, 0.38);
    vec3 flank = mix(mix(cRed, cRedDark, 0.12), cGold, 0.16);
    c = mix(shu, flank, smoothstep(0.02, 0.15, abs(p.x)));
    c = mix(c, mix(cRedDark, cRed, 0.12), smoothstep(0.1, 0.0, abs(p.x))*back*(0.55 + 0.45*smoothstep(0.35,0.65,v)));
    c = mix(c, mix(cRed, cGold, 0.45), belly*0.8);
    if(part > 9.5) c = mix(mix(cRed, cRedDark, 0.15), mix(cRed, cGold, 0.62), smoothstep(0.05, 0.95, tip));
  } else if(kd == 1){     // 黒出目金: 墨一色
    c = cBlack*(0.3 + 0.25*fbm(p*7.0 + uSeed));
  } else if(kd == 2){     // 更紗琉金: 頭の丸と背の大きな斑。ゆらぎで縁をくずす
    vec3 h1 = fract(uSeed*0.37), h2 = fract(uSeed*0.71);
    float wob = (fbm(p*vec3(7.0,5.0,7.0) + uSeed) - 0.5)*0.85;
    vec2 xz = vec2(p.x, p.z);
    float zHead = uNose - uLen*0.1, zMid = uNose - uLen*(0.52 + 0.16*h1.x);
    float v = 1.0 - length((xz - vec2((h1.z-0.5)*0.2, zMid - uLen*0.14))/vec2(0.36+0.05*h2.x, 0.27+0.04*h2.y));
    v = max(v, 1.0 - length((xz - vec2((h2.z-0.5)*0.26, uNose - uLen*0.93))/vec2(0.16, 0.15)));
    if(part > 9.5 && (part < 11.5 || part > 12.5)){
      float t = fbm(p*vec3(5.0,2.0,3.2) + uSeed.zxy);
      v = (t - 0.58)*3.0 + 0.4*smoothstep(0.28, 0.0, tip) - 0.12*smoothstep(0.7,1.0,tip) - wob;
      if(part > 10.5) v -= 0.3;
    }
    float red = cut(v + wob*0.5, 0.1);
    vec3 r = mix(cRed, cRedDark, 0.12 + back*0.15);
    c = mix(cWhite, r, red);
  } else if(kd == 3){     // 月の金魚: 淡い金
    vec3 pg = mix(cGoldLight, cGold, 0.3);
    c = mix(pg, mix(pg, cGold, 0.45), smoothstep(0.08, 0.2, abs(p.x))*0.7);
    c = mix(c, cGoldLight, belly*0.7);
    float streak = smoothstep(0.05, 0.008, abs(p.x)) * back * smoothstep(0.36, 0.45, s);
    c = mix(c, cGoldLight, streak);
    // 額の後ろの三日月
    vec2 m = vec2(p.x, p.z - (uNose - uLen*0.3));
    float moon = (1.0 - cut(length(m), 0.135)) * cut(length(m - vec2(0.062, 0.03)), 0.112) * step(0.02, p.y) * step(part, 0.5);
    vec3 silver = mix(cWhite, cGoldLight, 0.25);
    c = mix(c, silver, moon);
    if(part > 9.5) c = mix(pg, mix(cGoldLight, cWhite, 0.55), smoothstep(0.1, 0.95, tip));
    float pulse = 0.85 + 0.15*sin(uTime*2.0 + uSeedPh);
    glow = (c*0.3 + cGoldLight*(streak*0.35 + moon*0.55 + tip*0.14)) * pulse;
  } else if(kd == 4){     // めだか
    c = mix(cYellow, cGoldLight, 0.3);                     // 小さな金色
    c = mix(c, mix(cYellow, cBlack, 0.2), back*0.3);
    // 透ける体: 背骨と腹の中身がうっすら見える
    float mb = smoothstep(0.0, 0.022, p.y);
    float spine = smoothstep(0.02, 0.012, abs(p.x)) * mb * smoothstep(0.28, 0.4, s);
    c = mix(c, mix(cYellow, cBlack, 0.55), spine*0.7);
    float gut = 1.0 - smoothstep(0.5, 1.2, length(vec2(p.x/0.035, (s - 0.34)/0.13)));
    c = mix(c, mix(cWhite, cBlue, 0.45), gut*0.65*mb);
    // 背の銀のすじ
    float line = smoothstep(0.009, 0.003, abs(p.x)) * mb * smoothstep(0.2, 0.32, s);
    c = mix(c, mix(cGoldLight, cBlue, 0.1), line*0.55);
    glow = cWhite * line * 0.06;
    c = mix(c, cBlack, 0.55 * step(0.55, noise(p*90.0+uSeed)) * back * smoothstep(0.01, 0.022, abs(p.x)) * 0.5);
    if(part > 9.5) c = mix(cYellow, cWhite, 0.45);
  } else if(kd == 5){     // 提灯ガニ
    vec3 shell = mix(cRed, cYellow, 0.1);
    c = mix(shell, cRedDark, 0.25);
    if(part > 4.5 && part < 5.5){
      vec2 u = vUv;                    // -1..1
      float inner = 1.0 - smoothstep(0.1, 1.0, length(u*vec2(0.95,1.05)));
      // 提灯の骨: 甲羅を横切る弓なりの筋(顔の向きは +X)
      float t = u.y*3.7*(1.0 + 0.2*u.x*u.x) + 0.5;
      float rib = 1.0 - cut(abs(fract(t + 0.5) - 0.5), 0.085);
      rib *= step(0.02, vAux);
      c = mix(cRed, cRedDark, smoothstep(0.55, 1.0, length(u)));
      c = mix(c, mix(cYellow, cGoldLight, 0.35), inner*0.75*step(0.0, vAux));
      c = mix(c, cRedDark*0.55, rib*0.85);
      // 提灯の口の黒い塗り輪と金の線
      float cap = cut(abs(u.y), 0.73) * step(-0.02, vAux);
      float goldLine = (1.0 - cut(abs(abs(u.y) - 0.73), 0.028)) * step(-0.02, vAux);
      c = mix(c, cBlack*0.7, cap);
      c = mix(c, cGold, goldLine);
      rib = max(rib, max(cap, goldLine));
      float flick = 0.88 + 0.12*sin(uTime*5.0 + uSeedPh)*sin(uTime*3.1);
      glow = (mix(cRed, cGoldLight, inner*0.8)) * (0.12 + inner*inner*0.75) * flick * (1.0 - rib*0.85) * step(0.0, vAux);
      if(uKind == 19) glow *= 1.0 + 0.6*uKick;
    } else if(part > 3.5){
      c = mix(cRed, cRedDark, noise(p*14.0+uSeed)*0.5);
      c = mix(c, cWhite, smoothstep(0.86, 0.98, vFx.y));
      glow = cRed*0.1;
    } else if(part > 2.5){
      c = mix(cRedDark, cRed, smoothstep(0.0, 0.55, vFx.y));
      c = mix(c, cRedDark*0.6, smoothstep(0.07, 0.02, abs(vFx.y - 0.55)));
      c = mix(c, mix(cYellow, cWhite, 0.3), smoothstep(0.88, 1.0, vFx.y));
    }
  } else if(kd == 6 || kd == 17){     // かめと福亀
    vec3 skin = mix(mix(cBlack, cYellow, 0.28), cBlue, 0.3) * vec3(0.8, 1.08, 0.78);
    if(part > 4.5 && part < 5.5){
      vec2 u = vUv;
      float rr = length(vec2(u.x, u.y));
      vec3 base = mix(mix(cBlack, cYellow, 0.22), mix(cBlack, cBlue, 0.5), 0.45) * vec3(0.82, 1.08, 0.76);
      vec3 line = mix(cBlack, cYellow, 0.62);
      // 中の甲板(六角)と、ふちの甲板
      vec2 h = hexCell(vec2(p.x, p.z)*3.55 + vec2(0.5, 0.0));
      float inner = 1.0 - cut(rr, 0.8);
      c = base * (0.82 + 0.34*h.x);
      float g = smoothstep(0.34, 0.06, h.y);      // 甲板の中の年輪
      c = mix(c, mix(c, cYellow, 0.28), smoothstep(0.32, 0.5, h.y));
      c *= 1.0 + 0.16*sin(h.y*60.0)*g;
      c = mix(line, c, cut(h.y, 0.035));
      float ang = atan(u.x, u.y) * 22.0 / 6.2831;
      float seg = abs(fract(ang) - 0.5);
      vec3 rimc = mix(base, cYellow, 0.16) * (0.85 + 0.25*hash(vec3(floor(ang), 2.0, 1.0)));
      rimc = mix(line, rimc, 1.0 - cut(seg, 0.455));
      c = mix(rimc, c, inner);
      c = mix(c, line, 1.0 - cut(abs(rr - 0.8), 0.016));
      if(uKind == 17){
        // 金の甲羅に白金の「福」
        vec3 gold = mix(cGold, cRedDark, 0.12) * (0.8 + 0.3*h.x);
        gold = mix(gold, cGoldLight, 1.0 - cut(h.y, 0.035));
        c = mix(cGold*0.85, gold, inner);
        c = mix(c, cGoldLight, max(1.0 - cut(abs(rr - 0.8), 0.018), (1.0 - cut(seg, 0.455))*(1.0-inner)));
        vec2 tu = vec2(0.5 - p.x/0.72, 0.5 + p.z/0.72);
        vec2 t = texture2D(uTex, tu).rg;    // r = 字, g = ふちどり
        c = mix(c, cRedDark*0.8, t.g*step(0.02, vAux));
        c = mix(c, mix(cWhite, cGoldLight, 0.18), t.r*step(0.02, vAux));
        glow = c*0.1 + cGoldLight*t.r*0.3*step(0.02, vAux)*(0.85+0.15*sin(uTime*2.4));
      }
      if(vAux < -0.02) c = mix(cYellow, cBlack, 0.25);
    } else {
      float v = noise(p*19.0 + uSeed);
      c = mix(skin, skin*0.6, cut(v, 0.56));
      // 足の黄色い筋と爪
      if(part > 2.5 && part < 3.5){
        float stripe = 1.0 - cut(abs(fract(vUv.y*5.0 + 0.25) - 0.5), 0.07);
        c = mix(c, mix(cYellow, skin, 0.3), stripe*step(vFx.y, 0.6)*0.8);
        if(vAux > 0.5) c = mix(cWhite, cYellow, 0.45);
      }
      // 首と頭の黄色い筋、耳の赤
      float st = smoothstep(0.014, 0.004, abs(abs(p.x) - 0.045)) * step(0.55, p.z) * step(part, 6.5) * step(p.y, 0.3);
      c = mix(c, mix(cYellow, cWhite, 0.25), st*step(5.5, part));
      float ear = (1.0 - cut(length(vec2(abs(p.x) - 0.096, (p.z - 0.79)*0.36)), 0.017)) * step(5.5, part) * step(part, 6.5);
      c = mix(c, cRed, ear);
      if(uKind == 17){ c = mix(c, cGold, 0.6); glow = cGold*0.06; }
    }
  } else if(kd == 8){     // 朱文金: 浅葱の地に黒い点
    vec3 asagi = mix(cBlue, cWhite, 0.5) * vec3(0.78, 1.08, 1.05);
    asagi = mix(asagi, vec3(0.55, 0.36, 0.75), uIro*0.8);
    float k = fbm(p*11.0 + uSeed.zxy);
    c = mix(asagi, asagi*0.72, back*smoothstep(0.35,0.65,fbm(p*4.0 + uSeed))*0.6);
    c = mix(c, cWhite, belly*0.6);
    c = mix(c, cBlack*0.4, cut(k, 0.6));
    if(part > 9.5) c = mix(mix(asagi, cWhite, tip*0.5), cBlack*0.5, cut(fbm(p*9.0 + uSeed), 0.63));
  } else if(kd == 9){     // らんちゅう: 橙一色。頭の肉瘤は明るく
    float v = fbm(p*vec3(4.0,3.0,3.0) + uSeed);
    vec3 orange = mix(cRed, cGold, 0.46);
    c = mix(orange, mix(orange, cRed, 0.55), smoothstep(0.14, 0.0, abs(p.x))*back*(0.6 + 0.4*v));
    c = mix(c, mix(orange, cGold, 0.4), smoothstep(0.1, 0.26, abs(p.x)));
    c = mix(c, mix(orange, cGoldLight, 0.4), belly*0.7);
    if(part < 0.5){
      // ふくらみ: 頂は明るい橙、谷は濃く。ひとつずつが分かり、つながって見える
      float puffH = vFx.y, head = smoothstep(0.36, 0.27, s);
      vec3 wc = mix(mix(orange, cRedDark, 0.45), orange, smoothstep(0.1, 0.75, puffH));
      wc = mix(wc, mix(orange, cGoldLight, 0.35), smoothstep(0.7, 1.0, puffH));
      c = mix(c, wc, head);
    }
    if(part > 9.5) c = mix(mix(orange, cRed, 0.25), mix(cGold, cGoldLight, 0.65), smoothstep(0.05, 0.95, tip));
  } else if(kd == 10){    // 蝶尾: 白と墨のパンダ
    float wob = (fbm(p*9.0 + uSeed) - 0.5)*0.07;
    float z = p.z + wob;
    float saddle = 1.0 - cut(length(vec2(p.x*0.9, z - (uNose - uLen*0.55))), 0.2);
    float eyes = 1.0 - cut(length(vec2(abs(p.x) - 0.25, z - (uNose - uLen*0.17))), 0.15);
    float blk = max(saddle, eyes);
    if(part > 9.5 && part < 10.5) blk = cut(tip + wob*3.0, 0.46);
    if(part > 10.5) blk = 1.0;
    c = mix(cWhite, cBlack*0.4, blk);
  } else if(kd == 11){    // 土佐金: 濃い紅の体。反り返る尾は白が主
    vec3 beni = mix(cRedDark, cRed, 0.12);
    c = mix(beni, beni*0.7, smoothstep(0.12, 0.0, abs(p.x))*back);
    c = mix(c, cWhite, cut(belly, 0.75));
    if(part > 9.5){
      float t = tip + (noise(p*12.0)-0.5)*0.14;
      c = mix(beni, cWhite, smoothstep(0.2, 0.36, t));
      c = mix(c, beni, cut(fbm(p*3.4+uSeed.yzx), 0.7)*(1.0 - smoothstep(0.55, 0.7, t))*0.85);
    }
  } else if(kd == 12){    // かえる
    vec3 green = mix(mix(cYellow, cBlue, 0.55), cBlack, 0.08) * vec3(0.55, 1.15, 0.45);
    float v = noise(p*17.0 + uSeed);
    c = mix(green, green*0.55, cut(v, 0.66));
    float st = (1.0 - cut(abs(abs(p.x) - 0.064), 0.011)) * step(0.02, p.y) * step(part, 0.5);
    c = mix(c, mix(cYellow, cGoldLight, 0.6), st);
    c = mix(c, mix(cWhite, cYellow, 0.35), smoothstep(0.0, -0.05, p.y)*step(part, 0.5));
    if(part > 2.5 && part < 3.5){
      c = mix(green, green*0.6, smoothstep(0.45, 0.7, noise(p*24.0 + uSeed)));
      c = mix(c, mix(green, cGoldLight, 0.4), smoothstep(0.6, 0.85, vFx.y));
    }
  } else if(kd == 13){    // はぜ
    vec3 sand = mix(mix(cYellow, cWhite, 0.45), cBlack, 0.2);
    float v = fbm(p*vec3(11.0,8.0,9.0) + uSeed);
    float bar = cut(sin(p.z*26.0 + (noise(p*9.0)-0.5)*3.0), 0.55) * step(abs(p.x), 0.085);
    c = mix(sand, mix(cBlack, cRedDark, 0.45), max(cut(v, 0.59), bar*0.75));
    c = mix(c, cBlack, cut(noise(p*55.0), 0.74)*0.6);
    c = mix(c, mix(cWhite, cYellow, 0.2), belly);
    if(part > 9.5) c = mix(sand, mix(cBlack, cRedDark, 0.4), cut(sin(tip*22.0), 0.4)*0.6);
  } else if(kd == 14){    // うーぱーるーぱー
    vec3 pink = mix(cWhite, cRed, 0.13);
    c = mix(pink, mix(cWhite, cRed, 0.26), smoothstep(0.55,0.75,noise(p*14.0+uSeed))*0.5);
    // 笑った口
    float mz = uNose - 0.085 + 2.4*p.x*p.x;
    float mouth = (1.0 - cut(abs(p.z - mz), 0.006)) * step(abs(p.x), 0.085) * step(0.0, p.y) * step(part, 0.5);
    c = mix(c, mix(cRedDark, cBlack, 0.3), mouth);
    float cheek = 1.0 - smoothstep(0.015, 0.05, length(vec2(abs(p.x)-0.11, p.z - (uNose-0.13))));
    c = mix(c, mix(cRed, cWhite, 0.3), cheek*0.7*step(part, 0.5));
    bool gill = (part > 1.5 && part < 2.5) || (part > 11.5 && part < 12.5 && vFx.w > 4.5);
    if(gill) c = mix(cRed, cRedDark, 0.15) + cWhite*0.06;
    glow = c*0.07;
  } else if(kd == 15){    // ざりがに
    vec3 shell = mix(cRedDark, cBlack, 0.32);
    float v = noise(p*24.0 + uSeed);
    c = mix(shell, cRed*0.75, cut(v, 0.6)*0.6);
    c = mix(c, cBlack, (1.0 - cut(abs(p.x), 0.012))*step(part, 0.5)*0.6);
    if(part < 0.5){
      float seg = fract(-p.z*14.0);
      c *= mix(1.0, 0.55 + 0.75*smoothstep(0.0, 0.7, seg), step(p.z, -0.03));                  // 腹の節
      c = mix(c, cBlack*0.8, (1.0 - cut(abs(p.z - 0.13 - 2.0*p.x*p.x), 0.007))*0.7);           // 頭と胸の境目
      c = mix(c, mix(cRed, cGold, 0.2), smoothstep(0.045, 0.11, abs(p.x))*0.45);              // わきは明るく
    }
    if(part > 3.5 && part < 4.5){
      c = mix(mix(cRed, cRedDark, 0.55), cRed, cut(noise(p*30.0), 0.62));
      c = mix(c, mix(cYellow, cWhite, 0.3), smoothstep(0.9, 0.98, vFx.y));
    }
    if(part > 1.5 && part < 2.5) c = mix(cRedDark, cRed, vFx.y);
  } else if(kd == 16){    // おたまじゃくし
    c = mix(cBlack*0.7, mix(cBlack, cYellow, 0.18), cut(noise(p*60.0+uSeed), 0.72)*0.5);
    if(part > 9.5) c = mix(cBlack*0.8, mix(cBlack, cBlue, 0.45), tip);
  } else if(kd == 18){    // 夜の主: 昭和三色の大きな錦鯉
    vec3 q = p*vec3(1.15, 0.6, 0.85) + uSeed;
    float r = fbm(q) + 0.14*(1.0 - cut(length(vec2(p.x, (p.z - (uNose - 0.45))*0.8)), 0.33));
    float k = fbm(q*1.5 + 17.0);
    float red = cut(r, 0.56), blk = cut(k + (noise(p*7.0)-0.5)*0.05, 0.545);
    c = mix(cWhite, cRed, red);
    c = mix(c, cBlack*0.65, blk);
    c = mix(c, mix(cWhite, cGoldLight, 0.3), belly*0.5*(1.0-blk));
    if(part > 9.5){
      // 胸びれの付け根は墨(元黒)
      c = mix(mix(cWhite, cGoldLight, 0.2), c, step(part, 10.5)*(1.0 - smoothstep(0.2, 0.9, tip)));
      if(part > 10.5 && part < 11.5) c = mix(c, cBlack*0.65, 1.0 - cut(tip + (noise(p*6.0)-0.5)*0.2, 0.34));
    }
    if(part > 1.5 && part < 2.5) c = mix(cRed, cGoldLight, vFx.y);
    if(uVar == 4){          // 空くじら: 水に映った入道雲。白くやわらかく、腹は空色
      float puff = part < 0.5 ? vFx.y : 0.0;
      vec3 cloud = mix(vec3(0.80, 0.77, 0.72), vec3(0.78, 0.52, 0.48), uIro);
      vec3 shade = mix(vec3(0.30, 0.52, 0.82), vec3(0.45, 0.28, 0.56), uIro);
      vec3 sky = mix(vec3(0.16, 0.46, 0.86), vec3(0.50, 0.24, 0.60), uIro);
      // 雲の渦: ゆっくり流れる
      vec3 q = p*vec3(2.1, 2.0, 1.4) + vec3(uSeed.x, 0.0, uSeed.z + uTime*0.07);
      float w = fbm(q + fbm(q*1.7)*1.3);
      c = mix(shade, cloud, clamp(0.25 + puff*0.55 + smoothstep(0.32, 0.62, w)*0.75, 0.0, 1.0));
      c = mix(c, sky, smoothstep(0.2, -0.05, p.y)*0.8*(1.0 - 0.5*puff));      // わきから腹は空色
      // うっすら笑う口の線
      float mouth = (1.0 - smoothstep(0.012, 0.03, abs(p.z - (uNose - 0.14 - 1.1*p.x*p.x)))) * step(abs(p.x), 0.3) * step(part, 0.5);
      c = mix(c, sky*0.45, mouth*0.7);
      if(part > 9.5){
        float t = part < 10.5 ? vFx.y : tip;
        c = mix(mix(cloud, shade, 0.3 + 0.4*(1.0 - smoothstep(0.35, 0.65, w))), sky, smoothstep(0.45, 1.05, t + (w - 0.5)*0.9));
      }
      glow = c*0.04;
    } else if(uVar == 1){          // 白銀の丹頂: 頭に朱の丸が 1 つ
      vec3 silver = mix(cWhite, vec3(0.74, 0.82, 0.95), 0.45);
      c = mix(cWhite, silver, back*0.55 + noise(p*5.0 + uSeed)*0.3);
      float maru = (1.0 - cut(length(vec2(p.x, p.z - (uNose - 0.6))), 0.27))*step(part, 0.5)*step(0.0, p.y);
      c = mix(c, mix(cRed, cRedDark, 0.15), maru);
      if(part > 9.5) c = mix(silver, cWhite, tip);
      if(part > 1.5 && part < 2.5) c = silver;
      glow = silver*0.1*(1.0 - maru);
    } else if(uVar == 2){   // 黄金
      c = mix(cGold, mix(cGold, cRedDark, 0.3), back*0.5*noise(p*3.0 + uSeed));
      c = mix(c, cGoldLight, belly*0.6 + (1.0 - cut(abs(p.x), 0.03))*back*0.35);
      if(part > 9.5) c = mix(cGold, mix(cGoldLight, cWhite, 0.3), tip);
      if(part > 1.5 && part < 2.5) c = mix(cGold, cGoldLight, vFx.y);
      glow = c*0.14;
    } else if(uVar == 3){   // 黒い竜
      vec3 ink = mix(cBlack*0.55, vec3(0.05, 0.06, 0.16), 0.5);
      c = mix(ink, ink*2.0, noise(p*4.0 + uSeed)*0.5);
      c = mix(c, mix(cGold, cBlack, 0.55), belly);
      if(part > 9.5){
        c = mix(ink, mix(cBlack, vec3(0.3, 0.16, 0.45), 0.6), smoothstep(0.2, 0.75, tip));
        c = mix(c, cGold, smoothstep(0.8, 0.97, tip + (noise(p*9.0) - 0.5)*0.15));
        if(part > 11.5 && part < 12.5) c = mix(mix(cBlack, cRedDark, 0.6), mix(cRed, cGold, smoothstep(0.55, 0.95, tip)), smoothstep(0.15, 0.6, tip));
      }
      if(part > 1.5 && part < 2.5) c = mix(cGold*0.8, cGoldLight, vFx.y);
      if(part > 5.5 && part < 6.5){ c = mix(cGold, cGoldLight, 0.5*step(0.5, fract(vUv.x*11.0))); glow = cGold*0.18; }
    }
  } else if(kd == 22){    // 白狐: 白銀の体に、朱の狐面
    vec3 silver = mix(cWhite, vec3(0.78, 0.83, 0.9), 0.4);
    c = mix(cWhite, silver, back*0.6 + 0.35*noise(p*26.0 + uSeed)*back);
    if(part < 0.5){
      vec2 m = vec2(abs(p.x), s);
      // 目尻の隈取り: 目の後ろから外へ、はね上がる筋
      vec2 a0 = vec2(0.052, 0.085), a1 = vec2(0.082, 0.2), a2 = vec2(0.158, 0.285);
      vec2 pm = vec2(m.x, m.y*0.94);
      float line = 9.0;
      for(float i = 0.0; i <= 1.0; i += 0.125){
        vec2 b = mix(mix(a0, a1, i), mix(a1, a2, i), i);
        float wd = 0.041*sin(3.14159*(0.14 + 0.78*i));
        line = min(line, length(pm - vec2(b.x, b.y*0.94)) - wd);
      }
      // 額の印: しずくと、その下の 2 つの点
      vec2 f = vec2(m.x, (s - 0.16)*0.94);
      float drop = length(vec2(f.x*(1.7 + 7.0*max(-f.y, 0.0)), f.y*0.85)) - 0.046;
      float dots = length(vec2(m.x - 0.034, (s - 0.235)*0.94)) - 0.014;
      // 鼻先の朱
      float nose = length(vec2(m.x*1.6, (s - 0.01)*0.94)) - 0.038;
      float mk = 1.0 - cut(min(min(line, drop), min(dots, nose)), 0.0);
      mk *= step(0.0, p.y);
      c = mix(c, mix(cRed, cRedDark, 0.25), mk);
      // 印のふちに金
      float rim = (1.0 - cut(abs(drop - 0.012), 0.004))*step(0.0, p.y);
      c = mix(c, cGold, rim);
      glow = cRed*mk*0.12;
    }
    if(part > 9.5){
      float fur = (noise(p*vec3(38.0, 20.0, 9.0)) - 0.5)*0.2;
      bool tail = part < 10.5;
      float t = tail ? vFx.y : tip;
      float red = smoothstep(tail ? 0.66 : 0.62, tail ? 0.76 : 0.92, t + fur);
      c = mix(mix(cWhite, silver, 0.25), mix(cRed, cRedDark, 0.2), red);
      if(tail && part < 10.5){          // 毛の流れ
        float strand = noise(vec3(vUv.y*46.0 + sin(vUv.x*20.0), vUv.x*5.0, 2.0));
        c *= 0.93 - 0.26*cut(strand, 0.55)*(1.0 - 0.4*red);
      }
      if(tail) c = mix(c, cGold, (1.0 - cut(abs(t + fur - 0.67), 0.018))*0.7);
    }
    if(part > 5.5 && part < 6.5){      // 耳: 白に、内と先が朱
      c = mix(cWhite, mix(cRed, cRedDark, 0.2), smoothstep(0.3, 0.55, vFx.y));
    }
    glow += silver*0.07;
  } else if(kd == 23){    // 鮎: 背は深い緑、わきは銀、胸に黄色の斑
    vec3 olive = mix(mix(cYellow, cBlue, 0.6), cBlack, 0.34)*vec3(0.5, 1.2, 0.72);
    vec3 silver = mix(cWhite, cBlue, 0.22);
    c = mix(silver, mix(silver, olive, 0.82), smoothstep(0.01, 0.055, p.y));
    c = mix(c, olive*0.85, back * smoothstep(0.09, 0.02, abs(p.x))*0.9);
    c = mix(c, olive*0.6, cut(noise(p*vec3(34.0,30.0,18.0)+uSeed), 0.66)*back*0.5);
    float spot = length(vec2((abs(p.x) - 0.092)/0.03, (s - 0.31)/0.06));
    float y = (1.0 - smoothstep(0.6, 1.25, spot))*step(part, 0.5);
    c = mix(c, mix(cYellow, vec3(1.0, 0.92, 0.25), 0.6), y);
    float line = (1.0 - smoothstep(0.004, 0.012, abs(abs(p.x) - 0.062 - 0.02*(0.5 - abs(s - 0.5)))))*smoothstep(0.34, 0.45, s)*step(part, 0.5)*step(0.0, p.y);
    c = mix(c, cWhite, line*0.55);
    glow = cYellow*y*0.35 + silver*line*0.12;
    if(part > 9.5){
      c = mix(mix(olive, cWhite, 0.35), mix(cYellow, cWhite, 0.15), smoothstep(0.35, 0.9, tip));
      if(part > 10.5 && part < 11.5) c = mix(cYellow, cWhite, 0.35);
    }
  } else if(kd == 24){    // 川えび: 透ける体
    vec3 amber = mix(mix(cWhite, mix(cYellow, cRed, 0.25), 0.55), cBlack, 0.2);
    c = amber;
    c = mix(c, mix(cBlack, cRedDark, 0.5), cut(noise(p*48.0 + uSeed), 0.73)*0.65);
    gAlpha = 0.78;
    if(part > 4.5 && part < 5.5){
      float seg = abs(sin(3.14159 * max(-vUv.x, 0.0)/0.48*6.0));
      float band = (1.0 - smoothstep(0.08, 0.3, seg))*step(vUv.x, -0.02);
      c = mix(c, cWhite, band*0.75); gAlpha = mix(gAlpha, 0.95, band);
      float gut = (1.0 - cut(abs(p.x), 0.016))*step(p.y, 0.12);
      c = mix(c, mix(cRedDark, cBlack, 0.4), gut*0.8); gAlpha = mix(gAlpha, 0.95, gut);
      float liver = 1.0 - smoothstep(0.5, 1.1, length(vec2(p.x/0.05, (p.z - 0.1)/0.08)));
      c = mix(c, mix(cRed, cYellow, 0.5), liver*0.8);
    }
    if(part > 1.5 && part < 4.5){ c = mix(amber, mix(cRed, cYellow, 0.35), 0.4*step(0.5, fract(vFx.y*5.0))); gAlpha = 0.92; }
    if(part > 5.5){ c = mix(amber, mix(cBlue, cWhite, 0.3), smoothstep(0.5, 0.9, vFx.y)); gAlpha = 0.7; }
    if(part > 0.5 && part < 1.5) gAlpha = 1.0;
    glow = amber*0.12;
  } else if(kd == 25){    // 骨金魚: 墨色に透ける体の中に、白く光る骨
    vec3 ink = mix(cBlack, vec3(0.16, 0.22, 0.42), 0.55);
    c = mix(ink, ink*1.7, noise(p*7.0 + uSeed + vec3(0.0, 0.0, uTime*0.12))*0.6);
    vec3 bone = vec3(0.86, 0.95, 1.0);
    float pulse = 0.85 + 0.15*sin(uTime*1.7 + uSeedPh - s*5.0);
    gAlpha = 0.6;
    if(part < 0.5){
      float ax = abs(p.x), top = step(-0.02, p.y);
      // 背骨: 節のつながり
      float vert = abs(fract(s*17.0) - 0.5);
      float spine = (1.0 - cut(ax - 0.009*smoothstep(0.2, 0.42, vert) - 0.014*smoothstep(0.95, 0.4, s), 0.0))*step(0.3, s)*step(s, 0.99)*(1.0 - cut(vert, 0.43));
      // あばら: 背骨から外へ、後ろへ弓なりに
      float t = s - 2.3*ax*ax - 0.12*ax;
      float rib = 1.0 - cut(abs(fract(t*11.5 + 0.2) - 0.5), 0.13);
      float reach = 0.2*sin(3.14159*clamp((t - 0.27)/0.48, 0.0, 1.0));
      rib *= (1.0 - cut(ax, reach))*step(0.31, t)*step(t, 0.72)*step(0.012, ax);
      // 頭の骨: 丸い頭蓋と、目のまわりの輪
      vec2 h = vec2(p.x, p.z - (uNose - uLen*0.14));
      float skull = length(h*vec2(1.25, 1.0)) - 0.1;
      float cap = (1.0 - cut(skull, 0.0))*0.55 + (1.0 - cut(abs(skull), 0.009));
      cap *= 1.0 - (1.0 - cut(abs(p.x), 0.006))*step(h.y, 0.04);
      float orbit = 1.0 - cut(abs(length(vec2(ax - 0.125, p.z - (uNose - uLen*0.15))) - 0.082), 0.011);
      // 尾の骨: 扇の形
      float fan = (1.0 - cut(abs(fract(atan(p.x, uNose - uLen*0.86 - p.z)*4.0) - 0.5), 0.12))*step(0.87, s);
      float b = clamp(max(max(spine, rib), max(max(cap, orbit), fan*0.8)), 0.0, 1.0)*top;
      c = mix(c, bone, b);
      gAlpha = mix(gAlpha, 1.0, b);
      glow = vec3(0.45, 0.7, 1.0)*b*0.75*pulse;
    } else if(part > 9.5){
      // 破れた薄絹: すじと、ふちの青白さ
      float r = 1.0 - cut(abs(fract(vUv.x*7.0 + 0.5) - 0.5), 0.06);
      c = mix(ink*1.5, mix(bone, ink, 0.35), smoothstep(0.55, 1.0, tip)*0.8);
      c = mix(c, bone, r*(1.0 - tip)*0.75);
      glow = vec3(0.35, 0.55, 1.0)*(r*(1.0 - tip)*0.4 + tip*0.1)*pulse;
    }
  } else if(kd == 26){    // 鬼火めだか
    float flick = 0.8 + 0.2*sin(uTime*11.0 + uSeedPh*7.0)*sin(uTime*7.3 + uSeedPh);
    c = mix(vec3(0.16, 0.5, 1.0), vec3(0.72, 0.95, 1.0), smoothstep(0.5, 0.08, s));
    c = mix(c, vec3(0.16, 0.2, 0.85), smoothstep(0.45, 0.95, s));
    c = mix(c, vec3(0.9, 1.0, 1.0), (1.0 - smoothstep(0.006, 0.02, abs(p.x)))*smoothstep(0.62, 0.3, s));
    glow = c*0.2*flick;
    if(part > 9.5){
      float t = part < 10.5 ? vFx.y : tip;
      c = mix(vec3(0.75, 0.93, 1.0), mix(vec3(0.18, 0.4, 1.0), vec3(0.45, 0.2, 0.85), smoothstep(0.55, 1.0, t)), smoothstep(0.05, 0.5, t));
      glow = c*0.3*flick;
    }
  } else if(kd == 27){    // 日の金魚: 中心の橙から黄へ移る日だまり。まるい日が 1 つ、淡く
    vec2 m = vec2(p.x, p.z - (uNose - uLen*0.4));
    float r = length(m);
    vec3 orange = mix(cYellow, cRed, 0.6), yellow = mix(cYellow, cGoldLight, 0.45);
    c = mix(orange, yellow, smoothstep(0.1, 0.45, r));
    c = mix(c, cGoldLight, belly*0.5);
    if(part > 9.5) c = mix(mix(cYellow, cRed, 0.18), mix(cGoldLight, cWhite, 0.3), smoothstep(0.1, 0.95, tip));
    float top = step(0.02, p.y)*step(part, 0.5);
    float disc = (1.0 - smoothstep(0.075, 0.125, r))*top;
    c = mix(c, mix(cYellow, cRed, 0.85), disc*0.7);
    float halo = exp(-pow((r - 0.135)/0.03, 2.0))*top;
    c = mix(c, cGoldLight, halo*0.08);
    float pulse = 0.85 + 0.15*sin(uTime*1.8 + uSeedPh);
    glow = c*0.2*pulse;
  } else if(kd == 28){    // 丹頂: 真っ白な体に、頭の赤い帽子
    c = mix(cWhite, cWhite*vec3(0.9, 0.93, 0.98), back*0.3*fbm(p*5.0 + uSeed));
    float r = length(vec2(p.x, (p.z - (uNose - uLen*0.16))*0.92)) + (noise(p*17.0 + uSeed) - 0.5)*0.025;
    float cap = (1.0 - cut(r, 0.135))*step(0.0, p.y)*step(part, 0.5);
    c = mix(c, mix(cRed, cRedDark, 0.1), cap);
  } else if(kd == 29){    // 青文魚: 青灰〜銀青の一色
    vec3 ao = mix(vec3(0.105, 0.175, 0.30), vec3(0.27, 0.17, 0.40), uIro);
    c = mix(ao*1.35, ao*0.8, back*(0.5 + 0.5*fbm(p*5.0 + uSeed)));
    c = mix(c, mix(ao, cWhite, 0.5), belly*0.8);
    if(part > 9.5) c = mix(ao*1.1, mix(ao, cWhite, 0.45), smoothstep(0.3, 1.0, tip));
  } else if(kd == 30){    // ピンポンパール: 珊瑚色に、真珠の粒
    vec3 sango = mix(mix(vec3(0.84, 0.25, 0.42), cRed, 0.08), mix(cGold, cWhite, 0.2), uIro);   // 桜色
    float v = fbm(p*vec3(5.0,4.0,4.0) + uSeed);
    c = mix(sango, sango*0.8, back*0.35);
    c = mix(c, cWhite, max(cut(v, 0.62), belly*0.7));
    if(part > 9.5) c = mix(sango, cWhite, smoothstep(0.1, 0.8, tip));
  } else if(kd == 31){    // あひるのおもちゃ: 黄色いゴム
    c = mix(mix(cYellow, vec3(1.0, 0.72, 0.0), 0.75), vec3(1.0, 0.38, 0.55), uIro);
    if(part < 0.5){
      // 首のくびれと、羽のふちに、ゴムの濃い色(真上からでも頭と羽が分かるように)
      vec3 deep = c*vec3(0.78, 0.52, 0.3);
      float d = length(p.xz - vec2(0.0, 0.17));
      c = mix(c, deep, exp(-pow((d - 0.22)/0.03, 2.0))*(1.0 - smoothstep(0.19, 0.25, p.y))*0.85);
      float wd = length(vec2((abs(p.x) - 0.3)/0.1, (p.z + 0.12)/0.23));
      c = mix(c, deep, exp(-pow((wd - 1.0)/0.14, 2.0))*(1.0 - vFx.y)*0.7);
    }
    if(part > 5.5){ c = mix(cRed, cGold, 0.42); if(vFx.y > 0.5) c = c*0.55; }      // くちばし
    glow = c*0.06;
  } else {                   // なまず
    vec3 base = mix(mix(cBlack, cYellow, 0.3), cBlue, 0.36) * vec3(0.72, 1.06, 0.8);
    float v = fbm(p*vec3(6.0,5.0,4.2) + uSeed);
    float v2 = fbm(p*13.0 + uSeed.yzx);
    c = mix(base*1.05, base*0.45, cut(v, 0.55));
    c = mix(c, mix(base, cGoldLight, 0.28), cut(v2, 0.69)*0.6);
    c = mix(c, c*0.7, smoothstep(0.08, 0.0, abs(p.x))*back*0.5);
    c = mix(c, mix(cWhite, cYellow, 0.25)*0.8, smoothstep(0.0, -0.1, p.y));
    // 口の線
    float mouth = smoothstep(0.012, 0.004, abs(p.z - (uNose - 0.045 - p.x*p.x*1.3))) * step(-0.01, p.y) * step(part, 0.5);
    c = mix(c, cBlack*0.6, mouth*0.85);
    if(part > 1.5 && part < 2.5) c = mix(base*0.55, base*1.25, vFx.y);
    if(part > 9.5) c = mix(base*0.7, base*1.1, tip) * (0.8 + 0.4*cut(noise(p*11.0+uSeed), 0.55));
  }
  if(uKind == 21){      // 子ガニ: 明るい金の甲羅と、下の暗いふち
    if(part > 4.5 && part < 5.5){
      if(vFx.y > 0.5){ c = mix(cBlack, cRedDark, 0.3)*0.5; glow = vec3(0.0); }
      else {
        vec2 u = vUv;
        float r = length(u);
        float rib = 1.0 - cut(abs(fract(u.y*2.4 + 0.5) - 0.5), 0.09);
        c = mix(mix(cGold, cGoldLight, 0.55), cGold, smoothstep(0.1, 0.8, r));
        c = mix(c, mix(cRed, cGold, 0.35), rib*0.8);
        c = mix(c, cRed, smoothstep(0.82, 0.93, r));
        glow = c*0.22;
      }
    } else if(part > 2.5 && part < 4.5){ c = mix(c, cGold, 0.25); glow += c*0.08; }
  }
  if(uGara > 0) c = garaColor(p, glow);
  return c;
}

vec3 eyeColor(out float pupil){
  float a = vAux;
  vec3 iris = mix(cGoldLight, cWhite, 0.25);
  if(uKind == 1) iris = mix(cBlack, cGold, 0.26);
  if(uKind == 2) iris = mix(cGoldLight, cGold, 0.4);
  if(uKind == 3) iris = cWhite;
  if(uKind == 6) iris = cYellow;
  if(uKind == 10) iris = mix(cBlack, cBlue, 0.35);
  if(uKind == 12) iris = mix(cGold, cYellow, 0.5);
  if(uKind == 17) iris = cGoldLight;
  if(uKind == 22) iris = mix(cGold, cYellow, 0.3);
  if(uKind == 14) return cBlack*0.3;
  if(uKind == 18 && uVar == 4){ pupil = cut(a, 0.1); return mix(vec3(0.55, 0.75, 1.0), vec3(0.012, 0.03, 0.10), pupil); }
  if(uKind == 25 || uKind == 26){       // 青い火の目
    float f = 0.8 + 0.2*sin(uTime*9.0 + uSeedPh)*sin(uTime*5.3);
    pupil = 0.0;
    if(uKind == 26) return cut(a, 0.45) > 0.5 ? vec3(0.04, 0.08, 0.3) : vec3(0.8, 0.95, 1.0);
    return mix(vec3(0.01, 0.02, 0.16), mix(vec3(0.0, 0.32, 1.0), vec3(0.55, 0.95, 1.0), smoothstep(0.72, 0.98, a))*f, smoothstep(0.0, 0.4, a));
  }
  if(uKind == 18 && uVar == 3){ pupil = (1.0 - cut(abs(a - 0.8), 0.2))*0.0 + cut(a, 0.82); return mix(mix(cGold, cGoldLight, smoothstep(0.3, 0.8, a)), cBlack*0.2, pupil); }
  float thr = uKind == 21 ? -0.2 : uKind == 19 ? -0.2 : uKind == 1 || uKind == 10 ? 0.55 : uKind == 4 ? 0.28 : uKind == 5 ? -0.2 : uKind == 7 ? 0.45 : 0.42;
  thr = mix(thr, thr > 0.0 ? 0.14 : thr, uCute);        // 黒目を大きく
  pupil = cut(a, thr);
  vec3 c = mix(iris, cBlack*0.25, pupil);
  if(a < -0.15 && uKind != 5 && uKind != 19 && uKind != 21) c = mix(cBlack, iris, 0.3);
  return c;
}
`;

// ---- 体 ----
export const BODY_FRAG = CAUSTIC_GLSL + COMMON + /* glsl */`
uniform float uAlpha;
// 重なり合うまるいうろこ。戻り値: xy = 中心からのずれ(半径で割った値)
vec2 scaleCell(vec2 q){
  vec2 best = vec2(0.0); float bx = 1e5;
  float j0 = floor(q.y*2.0);
  for(float dj=-1.0; dj<=2.0; dj++){
    float j = j0 + dj;
    float off = mod(j, 2.0)*0.5;
    float i0 = floor(q.x - off);
    for(float di=-1.0; di<=1.0; di++){
      vec2 c = vec2(i0 + di + off + 0.5, j*0.5);
      vec2 d = (q - c) / 0.66;
      if(dot(d,d) < 1.0 && c.x < bx){ bx = c.x; best = d; }
    }
  }
  return best;
}
void main(){
  float part = vFx.x;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uKeyDir);
  vec3 H = normalize(L + V);
  vec3 glow;
  vec3 alb = albedo(vObj, glow);
  float isEye = step(0.5, part) * step(part, 1.5);
  float pupil = 0.0;
  if(isEye > 0.5){ alb = eyeColor(pupil); glow *= 0.0; }
  else if(uCute > 0.0){
    // 色を澄んで明るく
    float l = dot(alb, vec3(0.3, 0.6, 0.1));
    if(uKind != 0 && uKind != 9 && uGara == 0) alb = max(mix(vec3(l), alb, 1.0 + 0.2*uCute), 0.0) * (1.0 + 0.07*uCute);
  }

  bool scaled = uKind <= 4 || (uKind >= 8 && uKind <= 11) || uKind == 13 || (uKind == 18 && uVar != 4) || uKind == 22 || uKind == 23 || (uKind >= 27 && uKind <= 30);
  bool goldfish = uKind < 4 || (uKind >= 8 && uKind <= 11) || (uKind >= 27 && uKind <= 30);
  bool shellFish = uKind == 6 || uKind == 17;
  bool fishBody = part < 0.5 && scaled;
  vec2 sc = vec2(0.0); float scFade = 0.0;
  if(fishBody){
    float size = uKind == 2 ? 0.064 : uKind == 4 || uKind == 13 || uKind == 23 ? 0.024 : uKind == 9 ? 0.075 : uKind == 18 ? 0.19 : uKind == 30 ? 0.092 : 0.057;
    vec2 q = vUv / size;
    // (ここで q 全体を伸び縮みさせると、大きな魚でうろこが波模様にゆがむので、しない)
    sc = scaleCell(q);
    scFade = smoothstep(uLen*0.25, uLen*0.36, vUv.x) * smoothstep(uLen*1.02, uLen*0.85, vUv.x);
    scFade *= 1.0 - smoothstep(0.35, 0.9, length(fwidth(q)));
    scFade *= 1.0 - 0.7*uCute;
    if(uGara > 0) scFade *= 0.45;
    if(uKind == 4 || uKind == 23) scFade *= 0.35;
    if(uKind == 22) scFade *= 0.7;
    if(uKind == 30) scFade = smoothstep(uLen*0.2, uLen*0.3, vUv.x) * smoothstep(uLen*0.98, uLen*0.82, vUv.x);   // 粒は、はっきり
  }

  // 背びれの付け根の筋
  if(part < 0.5 && uGara == 0 && (uKind < 4 || uKind == 8 || uKind == 10 || uKind == 11 || uKind == 27)){
    float sr = (uNose - vObj.z)/uLen;
    float ridge = smoothstep(0.028, 0.004, abs(vObj.x)) * smoothstep(0.02, 0.07, vObj.y) * smoothstep(0.3, 0.42, sr) * smoothstep(0.85, 0.68, sr);
    alb *= 1.0 - 0.3*ridge;
  }

  if(uCheek.w > 0.5 && isEye < 0.5 && (part < 5.5 || uCheek.w > 2.5)){
    // ほっぺと、にっこりした口
    bool crab = uCheek.w > 1.5 && uCheek.w < 2.5;
    float skin = uCheek.w > 2.5 ? step(5.5, part)*step(part, 6.5) : 0.0;   // かめの頭
    vec2 p2 = crab ? vec2(vPos.z, vPos.x) : vPos.xz;      // x = 左右, y = 前後
    float up = smoothstep(-0.01, 0.03, vPos.y) * (crab ? step(4.5, part) : max(step(part, 0.5), skin));
    float ck = 1.0 - smoothstep(0.35, 1.0, length((vec2(abs(p2.x), p2.y) - uCheek.xy) / vec2(uCheek.z, uCheek.z*0.8)));
    alb = mix(alb, vec3(1.0, 0.42, 0.5) + vec3(0.0, 0.08, 0.08)*step(alb.g, 0.3), ck*up*(uKind == 1 ? 0.7 : 0.92));
    float u = p2.x / uMouth.y;
    float au = 2.0*abs(u) - 1.0;
    float curve = uMouth.x + uMouth.z*sqrt(max(0.0, 1.0 - au*au));   // 鼻先の「ω」
    float line = (1.0 - smoothstep(uMouth.w*0.7, uMouth.w*1.3, abs(p2.y - curve))) * step(abs(u), 1.0) * step(1e-4, uMouth.w);
    vec3 ink = uKind == 1 && uGara == 0 ? vec3(1.0, 0.55, 0.45) : mix(cRedDark, cBlack, 0.55);
    alb = mix(alb, ink, line*up*0.92);
    glow *= 1.0 - line*up;
  }
#if STYLE == 0
  // ---- 写実: ぬれた鱗 ----
  float r2 = dot(sc, sc);
  float edge = smoothstep(0.55, 1.0, r2) * step(0.0, sc.x + 0.25);
  float pale = smoothstep(0.35, 0.8, alb.g);
  alb *= 1.0 - edge*mix(0.145, 0.072, pale)*scFade;
  alb *= 1.0 + (1.0 - r2)*0.035*scFade;
  // 背は濃く、腹へ向かって明るく
  if(part < 0.5 && goldfish){
    float spine = smoothstep(0.17, 0.0, abs(vObj.x)) * smoothstep(0.0, 0.08, vObj.y);
    alb *= mix(vec3(1.0), mix(vec3(0.82,0.72,0.76), vec3(0.92,0.9,0.91), pale), spine*0.7);
    float flank = smoothstep(0.09, -0.02, vObj.y);
    alb = mix(alb, mix(alb, cGoldLight, 0.3), flank*0.2*(1.0 - pale));
  }
  vec3 T = normalize(cross(vec3(0.0,1.0,0.0), N) + vec3(1e-4));
  vec3 Ns = normalize(N + (T*sc.y - cross(N,T)*sc.x) * 0.12 * scFade);
  float diff = max(dot(Ns, L)*0.72 + 0.28, 0.0);
  float hemi = N.y*0.5 + 0.5;
  vec3 keyTint = mix(vec3(1.0), uKeyCol, 0.42);
  vec3 col = alb * (mix(uGround, uSky, hemi)*0.85 + 0.17 + keyTint * diff * uKeyPow * mix(0.66, 0.55, pale));
  // 腹は明るく、わきは落として丸みを出す
  col *= mix(0.4, 1.1, smoothstep(0.0, 0.92, N.y));
  // 光の網(体の色にだけ薄く。白は足さない)
  float ca = caustic(vW.xz, uTime*uCausSpeed*3.0, uCausScale*1.6, uCausSharp);
  col += uCausCol * ca * uCausPow * 0.3 * smoothstep(0.1, 0.9, N.y) * alb;
  // 肌は絹や真珠のように落ちついて: 広くうすい照りだけ。鋭い白い点や、空の映りこみは無い
  float gl = uKind == 7 ? 0.6 : uKind == 6 || uKind == 13 || uKind == 14 ? 0.5 : uKind == 1 ? 0.25 : 1.0;
  col += mix(alb, vec3(1.0), 0.45) * pow(max(dot(N, H), 0.0), 14.0) * 0.06 * gl;
  // 背にそって 1 本だけ、うすい照り
  if(part < 0.5 && uGara == 0 && (scaled && uKind != 4 && uKind != 13 && uKind != 30 || uKind == 7)){
    float sr = (uNose - vObj.z)/uLen;
    float wide = max(uLen, 1.0);
    float wx = (vObj.x - 0.045*wide)/wide - 0.012*sin(sr*14.0 + uSeedPh);
    float streak = exp(-wx*wx/0.0005) * smoothstep(0.14, 0.3, sr) * smoothstep(0.8, 0.5, sr) * smoothstep(0.02, 0.08, vObj.y);
    col += mix(alb, vec3(0.9, 0.93, 1.0), 0.55) * streak * 0.13 * gl;
  }
  if((uKind == 0 || uKind == 9 || uKind == 15 || uKind == 31) && isEye < 0.5){
    // 絹のような丸み: 斜めからのやわらかい陰影と、体の色をした広い照り
    float form = smoothstep(0.35, 1.0, dot(N, normalize(vec3(-0.45, 0.85, -0.3))));
    col *= mix(0.66, 1.14, form);
    col += alb * pow(max(dot(N, H), 0.0), 7.0) * 0.2;
  }
  if(uKind == 30 && part < 0.5 && uGara > 0){     // 柄の子の真珠の粒は、陰と照りだけ
    float r = length(sc - vec2(-0.05, 0.0));
    col *= 1.0 + (0.28*(1.0 - smoothstep(0.1, 0.6, r)) - 0.24*smoothstep(0.55, 1.0, r))*scFade*2.0;
  }
  if(uKind == 30 && part < 0.5 && uGara == 0){     // 真珠の粒: 1 枚ごとに盛り上がる
    float r = length(sc - vec2(-0.05, 0.0));
    col *= 1.0 - 0.22*smoothstep(0.55, 1.0, r)*scFade;
    col = mix(col, mix(col, cWhite*0.95, 0.7), (1.0 - smoothstep(0.18, 0.55, r))*scFade);
  }
  if(uKind == 31) col += vec3(1.0, 0.97, 0.85) * pow(max(dot(N, H), 0.0), 36.0) * 0.16;    // ゴムの照りは、ひとつだけ
  if(shellFish && part > 4.5 && part < 5.5){
    float rr = length(vUv);
    col *= mix(1.3, 0.72, smoothstep(0.0, 0.95, rr));             // 中央の盛り上がり
    float lip = exp(-pow((rr - 0.93)/0.035, 2.0)) * smoothstep(-0.3, 0.9, dot(normalize(vUv + 1e-4), normalize(vec2(0.6,-0.6))));
    col += (uKeyCol*0.5+0.5) * lip * 0.4 + uRimCol * exp(-pow((rr - 0.96)/0.03, 2.0)) * 0.08;
    col += vec3(0.8,0.9,1.0) * exp(-dot(vUv - vec2(0.18,-0.22), vUv - vec2(0.18,-0.22))*16.0) * 0.05;
  }
  float fr = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  col += uRimCol * fr * uRimPow * (0.9 - 0.5*N.y) * (uKind == 16 ? 1.2 : uKind == 1 ? 0.5 : shellFish ? 0.3 : 0.35);
  if(uKind == 18 && uVar == 4 && isEye < 0.5){     // 雲は、つやの無いやわらかい光
    float soft = max(dot(N, L)*0.5 + 0.5, 0.0);
    // 影は空色、右下には夕日の淡い橙金の縁(世界の向きで決めるので、泳いで向きが変わっても右下)
    col = mix(alb*vec3(0.55, 0.74, 1.0), alb*1.02, smoothstep(0.3, 0.9, soft));
    float sun = smoothstep(0.15, 0.8, dot(N.xz, vec2(0.62, 0.78)));
    col = mix(col, vec3(0.90, 0.40, 0.09), sun*0.92);
  }
  if(uKind == 18 && fishBody){
    // うろこの網目が金色に光り、光の帯が頭から尾へゆっくり渡る
    float sr = (uNose - vObj.z)/uLen;
    float wave = pow(0.5 + 0.5*sin(sr*7.0 - uTime*1.6), 6.0);
    float net = smoothstep(0.5, 0.98, r2) * scFade * smoothstep(0.0, 0.5, N.y);
    vec3 netCol = uVar == 1 ? vec3(0.45, 0.62, 0.95) : cGold;
    float netK = uVar == 2 ? 1.6 : uVar == 1 ? 0.55 : uVar == 3 ? 0.75 : 1.0;
    if(uVar == 2) netCol = cGoldLight;
    col += netCol * net * 0.7 * (0.14 + 0.55*wave + 0.3*pow(max(dot(Ns, H), 0.0), 5.0)) * netK;
  }
  if(isEye > 0.5){
    col = alb * (0.45 + 0.7*max(dot(N,L),0.0)) + uRimCol*fr*0.6*(1.0 - 0.85*uCute);
    if(uCute > 0.2) col = alb * (0.86 + 0.3*max(dot(N,L),0.0));
    if(uKind == 25 || uKind == 26) col = alb*1.15;                       // 火の目は自分で光る
    if(uKind == 18 && uVar == 3) col = alb*(0.95 + 0.25*max(dot(N,L),0.0));
  }
  if(uKind == 25 || uKind == 24) col += (uKind == 25 ? vec3(0.3, 0.5, 1.0) : vec3(0.85, 0.95, 1.0)) * fr * (uKind == 25 ? 0.55 : 0.4);
  if(uKind == 26 && isEye < 0.5) col = alb*(0.8 + 0.2*N.y) + glow*0.2;
  if(uKind == 19 && part > 5.5 && part < 6.5){
    int m = int(vAux + 0.5);
    vec3 R = reflect(-V, N);
    float env = 0.5 + 0.5*sin(R.x*7.0 + R.z*5.0 + vObj.x*5.0 - vObj.z*7.0);
    float nh = max(dot(N, H), 0.0);
    if(m == 2 || m == 6){          // 金: 映りこみの帯と、強い照り、ときどきのきらめき
      vec3 g = mix(cGold, cRedDark, 0.12);
      col = g*(0.22 + 0.5*max(dot(N, L), 0.0) + 0.55*env*env) + cGoldLight*(pow(nh, 70.0)*0.65 + pow(env, 8.0)*0.2);
      if(m == 6){       // 瓦の筋と、軒の段
        float across = min(abs(vObj.x), abs(vObj.z));
        float rib = smoothstep(0.2, 0.42, abs(fract(across*11.0) - 0.5));
        col *= 1.0 - 0.34*rib;
        col *= 1.0 - 0.4*(1.0 - cut(abs(max(abs(vObj.x), abs(vObj.z)) - 0.4), 0.014));
      }
      float tw = pow(max(sin(uTime*3.0 + hash(floor(vObj*9.0))*40.0), 0.0), 24.0) * step(0.86, hash(floor(vObj*9.0)+3.0)) * smoothstep(0.45, 0.05, length(fract(vObj.xz*9.0) - 0.5));
      col += vec3(1.0, 0.95, 0.75)*tw*0.9;
    } else if(m == 1){   // 黒漆
      col = alb*(0.5 + 0.5*max(dot(N, L), 0.0)) + vec3(1.0,0.85,0.66)*(pow(nh, 260.0)*0.7 + pow(env, 10.0)*0.07) + uRimCol*fr*0.6;
    } else {             // 朱・紐・紙
      col = alb*(0.42 + 0.62*max(dot(N, L), 0.0) + 0.16*N.y) + vec3(1.0,0.9,0.8)*pow(nh, 40.0)*0.4;
    }
  }
  if(uKind == 9 && part < 0.5){      // 肉瘤は面の向きで明暗を強くつけて、もこもこを見せる
    float head = smoothstep(0.36, 0.27, (uNose - vObj.z)/uLen);
    float d = max(dot(N, normalize(vec3(-0.65, 0.55, 0.5))), 0.0);
    col *= mix(1.0, 0.56 + 0.7*d, head);
  }
  col += glow * (uKind == 18 && uVar == 4 ? 0.0 : 0.85);
  if(uGara > 0 && isEye < 0.5){
    float side = 1.0 - max(N.y, 0.0);
    if(uGara == 5){          // 硝子: ふちは水色に光り、面の照りは細くひとすじ
      float rim = smoothstep(0.22, 0.72, side);
      col = mix(col, vec3(0.50, 0.90, 1.0), rim*0.9);
      float gl2 = smoothstep(0.955, 0.985, dot(N, normalize(vec3(-0.5, 0.85, -0.2))));
      col = mix(col, vec3(1.0), gl2*0.75);
      gAlpha = max(max(gAlpha, rim*0.95), gl2*0.85);
    } else if(uGara == 2){   // 夜空: 暗い水でも形が分かるように、青い星明かりのふち
      col = mix(col, vec3(0.16, 0.36, 0.95), smoothstep(0.35, 0.8, side)*0.85);
    }
  }
  col = mix(col, uWater, clamp(-vW.y * uAbsorb * 0.55, 0.0, 0.6) * (uKind == 18 && uVar == 4 ? 0.12 : 1.0));   // 雲の白は沈ませない
#elif STYLE == 1
  // ---- 木版: 平らな塗りと墨 ----
  float s = clamp((uNose - vObj.z)/uLen, 0.0, 1.0);
  // ぼかし摺り(頭から尾へ 1 つだけ)
  if(uKind != 1 && uKind != 5 && uKind != 6 && isEye < 0.5) alb = mix(alb*vec3(0.78,0.62,0.66), alb, smoothstep(0.02, 0.55, s));
  float d = dot(N, L);
  vec3 col = alb;
  float b1 = 1.0 - cut(d, 0.62), b2 = 1.0 - cut(d, 0.28);
  col = mix(col, col*vec3(0.84,0.8,0.86), b1);
  col = mix(col, col*vec3(0.72,0.7,0.82), b2);
  // うろこは墨の弧を背の一部だけ
  float rr = length(sc);
  float arc = (1.0 - cut(abs(rr - 0.9), 0.09)) * step(0.25, sc.x) * scFade;
  arc *= smoothstep(0.17, 0.06, abs(vObj.x)) * smoothstep(0.02, 0.08, vObj.y) * smoothstep(0.34,0.44,s) * smoothstep(0.86,0.7,s);
  col = mix(col, uKind == 1 ? cBlue : uInk, arc*(uKind == 1 ? 0.3 : 0.75));
  // 版ずれ: 片側のふちに紙の色がのぞく
  float mis = cut(dot(N, normalize(vec3(-0.8, 0.0, -0.6))), 0.86) * step(part, 0.5);
  col = mix(col, cWhite, mis*0.75);
  // 白い照り(摺り残し)
  col = mix(col, mix(col, cWhite, 0.6), cut(dot(N, H), 0.985) * step(part, 0.5) * step(0.25, noise(vObj*30.0)));
  if(isEye > 0.5){ col = alb; col = mix(col, uInk, 1.0 - cut(dot(N,V), 0.42)); }
  col += glow*0.25;
  float wash = noise(vec3(gl_FragCoord.xy*0.45, 1.0))*0.6 + noise(vec3(gl_FragCoord.xy*vec2(0.08,0.5), 4.0))*0.4;
  col *= 1.0 + (wash - 0.5) * uGrain * 2.0;
#else
  // ---- 飴細工 ----
  float nv = max(dot(N, V), 0.0);
  float d = max(dot(N, L), 0.0);
  float fr = pow(1.0 - nv, 2.0);
  // 厚いところは濃く、ふちは明るく透ける。色は白に逃がさず、あめの色のまま明るくする
  vec3 deep = alb * alb * 0.6 + alb * 0.4;
  vec3 pale = mix(alb, vec3(1.0, 0.86, 0.55)*max(alb.r, 0.35) + alb*0.45, 0.5);
  vec3 col = mix(deep, pale, smoothstep(0.08, 0.8, fr));
  col *= 0.62 + 0.46*d;
  // 中まで透ける光
  col += alb * pow(max(dot(N, normalize(vec3(-L.x, 0.75, -L.z))), 0.0), 7.0) * 0.38;
  // 白い所は、わきに水の青い影を入れて丸みを出す
  float paleW = smoothstep(0.35, 0.8, alb.g) * (1.0 - isEye);
  col *= mix(vec3(1.0), mix(vec3(0.56,0.72,0.9), vec3(0.98,0.95,0.92), smoothstep(0.4, 0.97, N.y)), paleW);
  // ごく細いふちの光
  col = mix(col, vec3(1.0), smoothstep(0.55, 0.95, fr) * uRimPow * 0.6);
  float ca = caustic(vW.xz, uTime*uCausSpeed*3.0, uCausScale*1.6, uCausSharp);
  col += alb * ca * uCausPow * 0.18 * smoothstep(0.3, 0.9, N.y);
  // 丸いつや(大きい生き物ほど絞る)
  float big = (uKind == 6 || uKind == 7) ? 1.0 : 0.0;
  float hd = dot(N, H);
  col = mix(col, vec3(1.0), smoothstep(0.982 + 0.01*big, 0.991 + 0.006*big, hd) * (0.95 - 0.25*big));
  col += vec3(1.0) * pow(max(hd,0.0), 45.0) * 0.1;
  col = mix(col, vec3(1.0), smoothstep(0.991, 0.996, dot(N, normalize(vec3(-0.45,1.0,0.5)+V))) * 0.55 * (1.0-big*0.6));
  if(isEye > 0.5) col = alb * (0.75 + 0.3*d) + 0.12*fr;
  col += glow*0.3;
  col = mix(col, uWater, clamp(-vW.y * uAbsorb * 0.4, 0.0, 0.3));
#endif
  // 目の白いハイライト
  if(isEye > 0.5 && uKind != 25){
    float h1 = cut(dot(N, normalize(vec3(0.28,1.0,-0.3) + V*0.9)), 0.968);
    float h2 = cut(dot(N, normalize(vec3(-0.5,0.9,0.45) + V)), 0.99);
    col = mix(col, vec3(1.0), max(h1, h2*0.6));
    if(uCute > 0.2){        // 大きな瞳の、もうひとつの光
      float h3 = cut(dot(N, normalize(vec3(0.05, 1.0, -0.55) + V*0.4)), 0.988);
      col = mix(col, vec3(1.0), h3*0.85);
    }
  }
  // ぱくぱくの口: 上から見える、まるい口とくちびる
  if(uOpen > 0.02 && part < 0.5 && uKind != 5){
    vec2 m = vec2(vObj.x, (uNose - vObj.z) - 0.058*uLen);
    float r = length(m*vec2(1.0, 1.15)), R = (0.022 + 0.04*uOpen)*uLen;
    float on = smoothstep(0.02, 0.15, uOpen)*step(-0.03, vObj.y);
    float lip = (1.0 - cut(r, R + 0.019*uLen))*on;
    col = mix(col, mix(col, vec3(0.95, 0.30, 0.24), 0.7), lip);
    col = mix(col, vec3(0.05, 0.003, 0.006), (1.0 - cut(r, R))*on);
  }
  // カニの黒いふちは、青い逆光をのせない(下に青い三日月が出るので)。漆の赤茶にする
  if((uKind == 5 || uKind == 21) && isEye < 0.5 && col.b > col.r*0.6 && dot(col, vec3(0.27, 0.62, 0.11)) < 0.25)
    col = vec3(0.20, 0.050, 0.022) + vec3(0.10, 0.02, 0.0)*max(dot(N, L), 0.0);
  float outA = uAlpha*gAlpha;
  if(uCute > 0.1){
    if(isEye > 0.5 && uCute > 0.2){
      // 絵として置く「うるんだ目」。映りこみや照りは入れない。
      // 目の形は上下につぶしてあるので、法線を球へ戻してから模様を置く(cute.js の EYE_FLAT)
      vec3 e = normalize(vec3(N.x, N.y*0.72, N.z));
      vec3 c = vec3(0.010, 0.004, 0.004);
      c = mix(c, vec3(0.050, 0.014, 0.006), smoothstep(0.55, 0.95, dot(e, normalize(vec3(0.25, 0.7, 0.65)))) * 0.85);   // 下側のこげ茶
      c = mix(mix(cGold, cGoldLight, 0.35), c, smoothstep(0.40, 0.48, e.y));    // 細い金の虹彩
      c = mix(vec3(0.24, 0.11, 0.025), c, smoothstep(0.16, 0.26, e.y));        // そのまわりの締め
      float big = smoothstep(0.945, 0.958, dot(e, normalize(vec3(-0.4, 0.86, -0.32))));
      float small = smoothstep(0.987, 0.992, dot(e, normalize(vec3(0.34, 0.88, 0.33))));
      col = mix(c, vec3(1.0), max(big, small*0.9));
      if(uKind == 22) col = mix(col, vec3(0.45, 0.75, 1.0), smoothstep(0.16, 0.3, e.y)*(1.0 - smoothstep(0.4, 0.5, e.y)));   // 白狐は青い虹彩
    } else if(uKind == 1 && uGara == 0 && isEye < 0.5){
      // 黒出目金: まっ黒に近い墨。ふちの外側にだけ、ほの明るい線
      float d = max(dot(N, L), 0.0);
      col = mix(vec3(0.0035, 0.0033, 0.0042), vec3(0.014, 0.013, 0.018), d*d);
      col += vec3(0.20, 0.21, 0.28) * pow(max(dot(N, H), 0.0), 30.0) * 0.16;
      col = mix(col, vec3(0.13, 0.15, 0.23), smoothstep(0.74, 0.92, 1.0 - max(N.y, 0.0)));
      col = mix(col, alb*0.85, step(0.5, uCheek.w) * smoothstep(0.12, 0.35, alb.r - alb.b));   // ほっぺは残す
    }
    else if(isEye < 0.5){
      // 輪郭の暗い所は、水面の描画の青い点々が出ないように、少し持ち上げる(色味はそのまま。真っ黒は月あかり)
      float lm = dot(col, vec3(0.27, 0.62, 0.11));
      bool warm = uKind == 5 || uKind == 19 || uKind == 21;          // カニの黒は、青くせず漆の赤茶に
      vec3 lift = lm > 0.012 ? col*(0.13/max(lm, 1e-3)) : warm ? vec3(0.34, 0.085, 0.03) : vec3(0.12, 0.20, 0.40);
      float edge = smoothstep(0.3, 0.75, 1.0 - max(N.y, 0.0));
      if(uKind == 21 && part > 4.5 && vFx.y > 0.5) edge = 1.0;       // 子ガニの甲羅の下のふち
      col = mix(col, lift, step(lm, 0.13) * edge);
    }
    // 目と体の目印(alpha 0.97、見た目は不透明のまま)。水面はこの値の所に
    // 「黒い魚の青いふち」を足さないこと(段々になり、大きな瞳も青くにごる)
    if(outA > 0.99) outA = 0.97;
  }
  gl_FragColor = vec4(col, outA);
  #include <colorspace_fragment>
}
`;

// ---- ひれ ----
export const FIN_FRAG = CAUSTIC_GLSL + COMMON + /* glsl */`
uniform float uRays;
uniform vec2 uCenter;
void main(){
  float part = vFx.x;
  float u = vUv.x, v = vUv.y;
  vec3 glow;
  vec3 alb = albedo(vObj, glow);
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  if(dot(N, V) < 0.0) N = -N;
  vec3 L = normalize(uKeyDir);
  // ひれのすじ: 根もとから放射状。先の方で枝分かれする
  float n = part < 10.5 ? uRays : part < 11.5 ? uRays*0.7 : uRays*0.8;
  float ru = u*n + sin(v*6.0 + u*9.0)*0.12;
  float w = max(fwidth(ru), 1e-4);
  float ray = 1.0 - smoothstep(0.08, 0.08 + w*1.2, abs(fract(ru) - 0.5));
  float ru2 = u*n*2.0 + 0.5;
  float ray2 = (1.0 - smoothstep(0.05, 0.05 + w*2.0, abs(fract(ru2) - 0.5))) * smoothstep(0.55, 0.8, v);
  ray = max(ray, ray2*0.7) * (1.0 - smoothstep(0.5, 1.2, w));
  float side = smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.95, u);
  float fade = smoothstep(1.0, 0.93, v);
  float alpha; vec3 col;
#if STYLE == 0
  alpha = mix(0.95, 0.42, smoothstep(0.1, 0.95, v));
  if(part > 11.5 && part < 12.5) alpha *= 0.82;
  if(uKind == 10 && part < 10.5){
    // 蝶の羽は、ふちまで濃く
    alpha = max(alpha, mix(0.93, 0.8, v));
  }
  alpha += ray * 0.28 * (1.0 - v*0.5);
  float trans = pow(max(dot(-V, -L)*0.5 + 0.5, 0.0), 2.0);
  float diff = abs(dot(N, L));
  col = alb * (0.28 + 0.5*diff + 0.42*trans) * mix(vec3(1.0), uKeyCol, 0.4) * uKeyPow * 0.86 + alb*uSky*0.6;
  col *= 1.0 + ray*0.32;
  col += alb * ray * v * 0.08;
  if(uKind == 0 || uKind == 9) col += vec3(0.9, 0.55, 0.3) * ray * v * 0.07;
  // 面の向きで光る(ひだが見える)
  col += alb * pow(max(dot(N, normalize(L+V)), 0.0), 12.0) * 0.08;
  col += uRimCol * uRimPow * smoothstep(0.82, 1.0, v) * (uKind == 1 ? 0.3 : 0.14);
  float ca = caustic(vW.xz, uTime*uCausSpeed*3.0, uCausScale*1.6, uCausSharp);
  col += uCausCol * ca * uCausPow * 0.18 * alb;
  if(part > 10.5 && part < 11.5) alpha *= 0.86;
  alpha *= mix(0.4, 1.0, side) * fade;
  if(uKind == 10 && part < 10.5) col += vec3(0.5,0.65,0.8) * smoothstep(0.88, 0.95, v) * fade * 0.22;
  // 黒い尾は、ふちに青銅の光を残して、暗い水でも形が読めるようにする
  if(uKind == 1) col += vec3(0.10, 0.10, 0.14) * smoothstep(0.78, 0.93, v) * fade * 0.25;
  col += glow;
  col = mix(col, uWater, clamp(-vW.y * uAbsorb * 0.45, 0.0, 0.55));
#elif STYLE == 1
  col = alb;
  col = mix(col, col*vec3(0.8,0.76,0.84), 1.0 - cut(dot(N, L), 0.5));
  col = mix(col, cWhite, smoothstep(0.6, 1.0, v) * 0.35 * (uKind == 1 ? 0.25 : 1.0));
  alpha = 0.97 - 0.2*smoothstep(0.35, 1.0, v);
  float ink = ray * step(0.12, v) * step(v, 0.88 + 0.07*sin(u*23.0));
  float wv = max(fwidth(v), 1e-4), wu = max(fwidth(u), 1e-4);
  float border = max(smoothstep(1.0 - wv*2.2, 1.0 - wv*1.0, v), max(1.0 - smoothstep(wu*0.6, wu*1.5, u), smoothstep(1.0-wu*1.5, 1.0-wu*0.6, u)));
  col = mix(col, uKind == 1 ? mix(uInk, cBlue, 0.7) : uInk, max(ink*0.72, border*0.95));
  alpha = max(alpha, max(ink, border));
  float wash = noise(vec3(gl_FragCoord.xy*0.45, 1.0));
  col *= 1.0 + (wash - 0.5) * uGrain * 2.0;
#else
  float fr = pow(1.0 - abs(dot(N, V)), 1.5);
  col = mix(alb, mix(alb, vec3(1.0), 0.42), smoothstep(0.35, 1.0, v));
  col *= 0.8 + 0.24*abs(dot(N, L));
  col = mix(col, vec3(1.0), ray*0.24);
  col += pow(max(dot(N, normalize(L+V)), 0.0), 30.0) * 0.3;
  col += fr*0.1;
  alpha = mix(0.95, 0.62, smoothstep(0.15, 0.9, v));
  // 白いひれは、すじに沿って水色の影を入れて、明るい水に溶けないようにする
  float pale = smoothstep(0.35, 0.8, alb.g);
  col *= mix(vec3(1.0), mix(vec3(0.57,0.74,0.95), vec3(1.0,0.97,0.96), ray), pale*(1.0 - 0.35*v));
  // ふちが光り、いちばん外にあめの色の細い線
  float rim = smoothstep(0.87, 0.93, v);
  col = mix(col, vec3(1.0), rim*0.65); alpha = mix(alpha, 0.9, rim);
  float lip = smoothstep(0.945, 0.965, v);
  col = mix(col, alb*mix(vec3(0.85), vec3(0.45,0.66,0.86), pale), lip*0.8); alpha = mix(alpha, 0.9, lip);
  alpha *= mix(0.6, 1.0, side) * smoothstep(1.0, 0.975, v);
  col += glow*0.3;
#endif
  if(uKind == 25){       // 破れた薄絹: 穴と、ほつれたふち
    float hole = noise(vec3(u*13.0, v*6.0, 3.0) + uSeed);
    float torn = 0.99 - 0.34*pow(noise(vec3(u*n*1.3, 1.0, part) + uSeed), 1.5);
    alpha *= cut(hole + (1.0 - v)*0.3, 0.4) * (1.0 - cut(v, torn)) * 0.82;
    col += vec3(0.4, 0.65, 1.0)*(1.0 - cut(hole + (1.0 - v)*0.3, 0.47))*0.45;
  }
  if(uKind == 26){       // 炎: 後ろへ流れる揺らぎで切れ切れに
    float fl = noise(vec3(u*5.0, v*5.0 - uTime*5.0 - uSeedPh, uSeedPh)) ;
    float t = part < 10.5 ? vFx.y : v;
    col = alb*(part < 10.5 ? 0.9 : 1.1) + vec3(0.1, 0.2, 0.35)*(1.0 - smoothstep(0.05, 0.4, t));
    alpha = smoothstep(1.0, 0.2, t + (fl - 0.5)*0.9) * smoothstep(0.0, 0.3, u) * smoothstep(1.0, 0.7, u) * smoothstep(0.0, 0.22, t) * 0.95;
  }
  if(uGara == 3) alpha = min(alpha + 0.18, 1.0);
  if(uGara == 4) alpha = max(alpha, (1.0 - smoothstep(0.05, 0.4, alb.g))*0.94*fade);
  if(uGara == 2){ alpha = min(alpha + 0.2, 1.0); col += vec3(0.05, 0.16, 0.45)*smoothstep(0.75, 0.97, v); }
  if(uGara == 5){
    float rim = max(smoothstep(0.84, 0.94, v), 1.0 - smoothstep(0.0, 0.07, min(u, 1.0 - u)));
    alpha = (0.22 + ray*0.38)*fade;
    col = mix(col, vec3(0.65, 0.94, 1.0), max(rim, ray*0.6));
    alpha = max(alpha, rim*0.85*fade);
  }
  if(uKind == 2 || uKind == 11 || uKind == 28) col *= mix(1.0, 0.84, smoothstep(0.45, 0.8, alb.g));   // 大きな白い尾は、白飛びさせない
  if((uKind != 1 && uKind != 10 || uGara > 0) && uCute > 0.1){        // 暗いひれも、水面の青い点々が出ない明るさに
    float lm = dot(col, vec3(0.27, 0.62, 0.11));
    if(lm > 1e-3 && lm < 0.11) col *= 0.11/lm;
  }
  if(uKind == 1 && uGara == 0 && uCute > 0.2){
    col = mix(vec3(0.0050, 0.0046, 0.0060), vec3(0.016, 0.015, 0.020), ray*0.6);     // 黒が透ける薄墨
    col = mix(col, vec3(0.11, 0.125, 0.19), smoothstep(0.90, 0.935, v)*(1.0 - smoothstep(0.95, 0.98, v))*0.5);
    alpha = (mix(0.98, 0.76, smoothstep(0.15, 0.9, v)) + ray*0.2) * mix(0.55, 1.0, side) * fade;
  }
  if(uKind == 18 && uVar == 4){      // 空くじらのひれ: 白い雲。ふちは右下の夕日
    float sun = smoothstep(-0.2, 0.5, vObj.x*0.0 + dot(normalize(vW.xz - uCenter + 1e-4), vec2(0.62, 0.78)));
    col = alb*(0.82 + 0.2*ray);
    col = mix(col, vec3(0.90, 0.40, 0.09), smoothstep(0.62, 0.95, v)*sun*0.85);
    alpha = mix(1.0, 0.86, smoothstep(0.5, 1.0, v)) * smoothstep(0.0, 0.04, u) * smoothstep(1.0, 0.96, u);
  }
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  #include <colorspace_fragment>
}
`;

export const OUTLINE_FRAG = /* glsl */`
uniform vec3 uInk;
void main(){
  gl_FragColor = vec4(uInk, 1.0);
  #include <colorspace_fragment>
}
`;

// 影は「体 → ひれ → ふちのぼけ」の順に描く。どれも画素ごとに同じ奥行きを書くので、
// 先に塗った画素は二度塗られず、重なっても濃さが変わらない
export const SHADOW_VERT = DEFORM + /* glsl */`
uniform mat4 uModel;
uniform vec3 uKeyDir;
uniform float uFloorY, uSpread;
varying float vEdge;
void main(){
  vec3 p = position, n = normal;
  deform(p, n);
  mat4 M = uModel;
  #ifdef USE_INSTANCING
    M = instanceMatrix;
  #endif
  vec4 w = M * vec4(p, 1.0);
  vec3 wn = normalize(mat3(M) * n);
  float height = max(w.y - uFloorY, 0.0);
  w.xyz += wn * uSpread * clamp(height, 0.3, 1.8);
  // 光の横向きの成分を弱めて、影を体の近くに置く
  vec3 L = normalize(uKeyDir) * vec3(0.4, 1.0, 0.4);
  w.xyz -= L * ((w.y - uFloorY - 0.02) / L.y);
  vEdge = abs(wn.y);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const SHADOW_FRAG = /* glsl */`
uniform mat4 projectionMatrix;
uniform vec3 uColor;
uniform float uAlpha, uFloorY, uSpread;
uniform vec4 uView;
varying float vEdge;
void main(){
  // 画素の位置だけから、影の面の奥行きを求める
  vec2 ndc = (gl_FragCoord.xy - uView.xy) / uView.zw * 2.0 - 1.0;
  vec3 dir = vec3((ndc.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (ndc.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
  vec3 pn = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vec3 p0 = (viewMatrix * vec4(0.0, uFloorY + 0.02, 0.0, 1.0)).xyz;
  float z = dot(pn, p0) / dot(pn, dir);
  float zv = -z;
  gl_FragDepth = 0.5 * (projectionMatrix[2][2]*zv + projectionMatrix[3][2]) / (-zv) + 0.5;
  float a = uAlpha;
  if(uSpread > 0.0) a *= smoothstep(0.0, 1.0, vEdge) * 0.42;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}
`;

// 月の金魚と提灯ガニのまわりの灯り
export const HALO_VERT = /* glsl */`
varying vec2 vUv;
uniform float uR;
void main(){
  vUv = uv*2.0 - 1.0;
  vec4 p = vec4(position*uR, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * p;
}
`;
export const HALO_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uAlpha, uTime, uSeedPh;
uniform int uRing;
varying vec2 vUv;
void main(){
  float r = length(vUv);
  float pulse = 0.88 + 0.12*sin(uTime*2.0 + uSeedPh);
  float a = pow(max(1.0 - r, 0.0), 1.7);
  if(uRing == 2){      // 大きな影: 芯は一様に濃く、ふちはぼける
    a = 1.0 - smoothstep(0.3, 1.0, r);
    pulse = 1.0;
  } else if(uRing == 1){      // 木版: 輪の線
    float w = fwidth(r)*1.2;
    float ang = atan(vUv.y, vUv.x) + uTime*0.25 + uSeedPh;
    float arc1 = smoothstep(0.1, 0.55, sin(ang*3.0));
    float arc2 = smoothstep(0.3, 0.7, sin(ang*4.0 + 2.0));
    a = (1.0 - smoothstep(0.012, 0.012+w, abs(r - 0.9*pulse - 0.015*sin(ang*11.0))))*arc1
      + (1.0 - smoothstep(0.008, 0.008+w, abs(r - 0.76)))*arc2*0.7
      + max(1.0 - r, 0.0)*0.3;
  }
  gl_FragColor = vec4(uColor, a * uAlpha * pulse);
  #include <colorspace_fragment>
}
`;
