// 昼の縁日「夏休みの昼さがり」の 8 つの場(設計 31 章)。夜の絵とは別の器・底・水面・まわりを持ち、
// 昼の間だけ見える(夜の描画は何も重くならない)。場の番号は夜と同じ 0..7 の席を借りる。
import * as THREE from '../../vendor/three.min.js';
import { WORLD_VERT, SWELL } from './glsl.js';
import { NOISE_TEX, noiseUniforms } from './noise.js';
import { CAUSTIC_TEX } from './caustics.js';
import { FLOOR_Y } from './shared.js';

const col = (h) => new THREE.Color(h);
// 場ごと:  底の色     水の色    器(主)    器(差し色)  まわりの床
const DAY = [
  { floor: 0x4f9fc8, water: 0x2f8fc8, rim: 0x2468b8, edge: 0xf4f8ff, ground: 0, round: false },  // 朝顔棚: 青い桶
  { floor: 0x5cb0c0, water: 0x48b8d0, rim: 0x9fe0e8, edge: 0xffffff, ground: 1, round: false },  // ラムネ水: ガラス
  { floor: 0x82ac62, water: 0x4aa890, rim: 0xf2b81c, edge: 0xfff0b0, ground: 2, round: false },  // ひまわり小路: 黄の縁
  { floor: 0x5a9e86, water: 0x2a7868, rim: 0x8a5a30, edge: 0xd8b078, ground: 3, round: false },  // 木かげ: 丸太
  { floor: 0x6f908e, water: 0x3a8090, rim: 0x98a0a0, edge: 0x5a6466, ground: 4, round: false },  // 井戸水: 石
  { floor: 0x86aa6c, water: 0x4aa090, rim: 0x88b040, edge: 0xd8c060, ground: 5, round: false },  // 流しそうめん: 竹の樋
  { floor: 0x74aeb6, water: 0x4ab0c0, rim: 0xf4f4f0, edge: 0x2a54a0, ground: 6, round: true },   // 虹の水: 白い陶器
  { floor: 0x8c84a6, water: 0x8a6a86, rim: 0xb8421c, edge: 0x2a1c18, ground: 7, round: false },  // 夕焼け: 夕焼けの桶
];

// ---- 絵の札(朝顔・ひまわり・風鈴・すいか・とんぼ・水風船)。1 枚の画布に描いて、まとめて 1 回で描く ----
const CELL = 256, COLS = 4;
const S = { chime: 0, lit: 1, tan: 2, glow: 3, asagao: 4, leaf: 5, sun: 6, melon: 7, dragon: 8, balloon: 9, bubble: 10, hydrangea: 11 };
function atlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = CELL * COLS;
  const g = cv.getContext('2d');
  const cell = (i, draw) => { g.save(); g.translate((i % COLS) * CELL + CELL / 2, ((i / COLS) | 0) * CELL + CELL / 2); draw(); g.restore(); };
  const circle = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); };
  const radial = (x, y, r, stops) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([k, c]) => gr.addColorStop(k, c)); return gr; };
  // 風鈴の鉢(下の口が開いた丸いガラス)
  const bowl = (painted) => {
    g.strokeStyle = 'rgba(70,80,90,0.9)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -124); g.lineTo(0, -82); g.stroke();
    const path = () => { g.beginPath(); g.moveTo(-84, 62); g.bezierCurveTo(-116, -30, -70, -90, 0, -90); g.bezierCurveTo(70, -90, 116, -30, 84, 62);
      for (let i = 0; i <= 6; i++) g.lineTo(84 - i * 28, 62 + (i % 2) * 9); g.closePath(); };
    path(); g.fillStyle = painted ? radial(-30, -40, 150, [[0, '#c8c8c8'], [0.55, '#a8a8a8'], [1, '#808080']]) : radial(-30, -40, 150, [[0, 'rgba(255,255,255,0.80)'], [0.6, 'rgba(200,225,235,0.42)'], [1, 'rgba(140,180,200,0.62)']]); g.fill();
    g.lineWidth = 6; g.strokeStyle = painted ? '#ffffff' : 'rgba(90,120,140,0.85)'; path(); g.stroke();
    if (painted) {                                   // 絵付けの金魚(白抜き)と水の線
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(18, -2, 36, 22, -0.3, 0, 7); g.fill();
      g.beginPath(); g.moveTo(-10, 8); g.bezierCurveTo(-40, -30, -74, -14, -58, 4); g.bezierCurveTo(-78, 20, -58, 46, -10, 16); g.fill();
      g.fillStyle = '#404040'; g.beginPath(); g.arc(40, -12, 4.5, 0, 7); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 6; for (const y of [36, 52]) { g.beginPath(); g.moveTo(-70, y); g.quadraticCurveTo(-35, y - 13, 0, y); g.quadraticCurveTo(35, y + 13, 70, y); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(-44, -36, 13, 28, 0.6, 0, 7); g.fill();
  };
  cell(S.chime, () => bowl(false));
  cell(S.lit, () => bowl(true));
  cell(S.tan, () => {                                // 短冊
    g.strokeStyle = 'rgba(70,80,90,0.9)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -126); g.lineTo(0, -70); g.stroke();
    g.fillStyle = '#ffffff'; g.fillRect(-34, -70, 68, 190);
    g.fillStyle = '#909090'; g.fillRect(-34, -70, 68, 16); g.fillRect(-34, 104, 68, 16);
    g.strokeStyle = '#505050'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(4, -36); g.bezierCurveTo(-16, -8, 18, 10, -4, 34); g.bezierCurveTo(-18, 52, 14, 66, 0, 88); g.stroke();
  });
  cell(S.glow, () => circle(0, 0, 126, radial(0, 0, 126, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']])));
  cell(S.asagao, () => {                             // 朝顔: 五角の丸い花、白い喉と星の筋
    const path = () => { g.beginPath(); for (let i = 0; i <= 80; i++) { const a = i / 80 * 6.2832, r = 112 + 9 * Math.cos(a * 5); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
    path(); g.fillStyle = radial(0, 0, 118, [[0, '#ffffff'], [0.22, '#ffffff'], [0.45, '#b0b0b0'], [0.85, '#d0d0d0'], [1, '#f4f4f4']]); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 9; g.lineCap = 'round';
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 92, Math.sin(a) * 92); g.stroke(); }
    circle(0, 0, 13, '#fff6b0');
  });
  cell(S.leaf, () => {                               // ハート形の葉
    g.beginPath(); g.moveTo(0, 118); g.bezierCurveTo(-60, 70, -126, 20, -108, -50); g.bezierCurveTo(-90, -112, -22, -100, 0, -60);
    g.bezierCurveTo(22, -100, 90, -112, 108, -50); g.bezierCurveTo(126, 20, 60, 70, 0, 118); g.closePath();
    g.fillStyle = radial(-30, -30, 160, [[0, '#ffffff'], [1, '#a8a8a8']]); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(0, -55); g.lineTo(0, 108);
    for (const k of [-1, 1]) { g.moveTo(0, -20); g.quadraticCurveTo(k * 40, -40, k * 82, -46); g.moveTo(0, 26); g.quadraticCurveTo(k * 40, 16, k * 76, 10); }
    g.stroke();
  });
  cell(S.sun, () => {                                // ひまわり
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 18; i++) {
      g.save(); g.rotate((i + ring * 0.5) / 18 * 6.2832);
      g.beginPath(); g.moveTo(34, -17); g.quadraticCurveTo(92 - ring * 8, -26, 124 - ring * 18, 0); g.quadraticCurveTo(92 - ring * 8, 26, 34, 17); g.closePath();
      g.fillStyle = ring ? '#ffd81a' : '#f2a80c'; g.fill(); g.restore();
    }
    circle(0, 0, 50, radial(-12, -12, 62, [[0, '#8a5418'], [1, '#3a1e08']]));
    g.fillStyle = 'rgba(255,200,90,0.55)'; for (let i = 0; i < 90; i++) { const r = 5.0 * Math.sqrt(i), a = i * 2.39996; circle(Math.cos(a) * r, Math.sin(a) * r, 2.6, g.fillStyle); }
  });
  cell(S.melon, () => {                              // すいか
    circle(0, 0, 118, radial(-40, -44, 190, [[0, '#8ad04a'], [0.45, '#3f9a2a'], [1, '#14501a']]));
    g.save(); g.beginPath(); g.arc(0, 0, 118, 0, 7); g.clip();
    g.strokeStyle = 'rgba(6,40,10,0.92)'; g.lineWidth = 19; g.lineJoin = 'miter';
    for (let k = -3; k <= 3; k++) { g.beginPath(); for (let i = 0; i <= 14; i++) { const y = -128 + i * 18.3, b = Math.sqrt(Math.max(0, 1 - (y / 124) ** 2)); g.lineTo(k * 40 * b + (i % 2 ? 9 : -9) * b, y); } g.stroke(); }
    g.restore();
    circle(0, 0, 118, radial(-46, -52, 196, [[0, 'rgba(255,255,255,0.45)'], [0.18, 'rgba(255,255,255,0.06)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(0,20,30,0.5)']]));
    g.strokeStyle = '#7a5a20'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(16, -26, 30, -20); g.stroke();
  });
  cell(S.dragon, () => {                             // 赤とんぼ(頭が上)
    g.fillStyle = 'rgba(255,240,220,0.62)'; g.strokeStyle = 'rgba(150,80,50,0.8)'; g.lineWidth = 3;
    for (const [x, y, rx, ry, a] of [[-60, -40, 64, 17, 0.12], [60, -40, 64, 17, -0.12], [-56, -2, 58, 17, -0.14], [56, -2, 58, 17, 0.14]]) { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = '#e02808'; g.beginPath(); g.moveTo(-10, -30); g.lineTo(10, -30); g.lineTo(5, 112); g.lineTo(-5, 112); g.fill();
    circle(0, -34, 17, '#d03408'); circle(0, -60, 14, '#b82000'); circle(-11, -66, 9, '#401008'); circle(11, -66, 9, '#401008');
  });
  cell(S.balloon, () => {                            // 水風船: 縞もようと輪ゴム
    circle(0, 10, 104, radial(-34, -26, 170, [[0, '#ffffff'], [0.5, '#d8d8d8'], [1, '#808080']]));
    g.save(); g.beginPath(); g.arc(0, 10, 104, 0, 7); g.clip(); g.lineWidth = 13;
    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(0, 4, 108, 34, -0.2, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(60,60,60,0.55)'; g.beginPath(); g.ellipse(0, 46, 100, 30, -0.2, 0, 7); g.stroke(); g.restore();
    circle(-36, -30, 17, 'rgba(255,255,255,0.9)');
    g.fillStyle = '#b0b0b0'; g.beginPath(); g.moveTo(-9, -90); g.lineTo(9, -90); g.lineTo(16, -118); g.lineTo(-16, -118); g.fill();
  });
  cell(S.bubble, () => {                             // ビー玉
    circle(0, 0, 112, radial(30, 34, 170, [[0, '#ffffff'], [0.4, '#c8c8c8'], [1, '#585858']]));
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 17; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-48, 40); g.bezierCurveTo(-10, -10, 0, 50, 54, -34); g.stroke();
    circle(-38, -44, 22, 'rgba(255,255,255,0.95)');
  });
  cell(S.hydrangea, () => {                          // あじさい
    for (let i = 0; i < 26; i++) {
      const r = 19 * Math.sqrt(i), a = i * 2.39996, x = Math.cos(a) * r, y = Math.sin(a) * r;
      g.save(); g.translate(x, y); g.rotate(a);
      for (let k = 0; k < 4; k++) { g.rotate(1.5708); g.beginPath(); g.ellipse(13, 0, 15, 11, 0, 0, 7); g.fillStyle = i % 3 ? '#d8d8d8' : '#ffffff'; g.fill(); g.strokeStyle = 'rgba(80,80,80,0.4)'; g.lineWidth = 2; g.stroke(); }
      circle(0, 0, 5, '#fff8c0'); g.restore();
    }
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 札をまとめて描く(1 描画)。色は掛け算、add=1 は光の足し算
function sprites(tex, max, order) {
  const quad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
  const attr = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
  const aPos = attr('iPos', 3), aBox = attr('iBox', 4), aCol = attr('iCol', 3), aMeta = attr('iMeta', 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { tA: { value: tex } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 iPos, iCol; attribute vec4 iBox; attribute vec2 iMeta; varying vec2 vUv; varying vec3 vC; varying vec2 vA;
      void main(){
        float c = cos(iBox.z), s = sin(iBox.z); vec2 q = vec2(position.x, -position.y)*iBox.xy;
        vec3 w = iPos + vec3(c*q.x - s*q.y, 0.0, s*q.x + c*q.y);
        float id = iMeta.x; vUv = (vec2(mod(id, ${COLS}.0), ${COLS - 1}.0 - floor(id/${COLS}.0)) + uv*0.992 + 0.004)/${COLS}.0;
        vC = iCol; vA = vec2(iBox.w, iMeta.y); gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0);
      }`,
    fragmentShader: `uniform sampler2D tA; varying vec2 vUv; varying vec3 vC; varying vec2 vA;
      void main(){ vec4 t = texture2D(tA, vUv); float a = t.a*vA.x; if(a < 0.01) discard;
        gl_FragColor = vec4(t.rgb*vC*a, a*(1.0 - vA.y)); }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = order;
  let n = 0; const c = new THREE.Color();
  return {
    mesh, geo, mat, quad,
    begin() { n = 0; },
    put(cellId, x, y, z, sx, sy, rot = 0, color = 0xffffff, alpha = 1, add = 0) {
      if (n >= max) return;
      c.set(color);
      aPos.array.set([x, y, z], n * 3); aBox.array.set([sx, sy, rot, alpha], n * 4); aCol.array.set([c.r, c.g, c.b], n * 3); aMeta.array.set([cellId, add], n * 2);
      n++;
    },
    end() { geo.instanceCount = n; for (const a of [aPos, aBox, aCol, aMeta]) a.needsUpdate = true; },
  };
}

const HEAD = /* glsl */`
uniform float uTime; uniform int uDV; uniform vec3 uFloor, uWater, uRimA, uRimB;
varying vec3 vW; varying vec3 vN;
${NOISE_TEX}
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return min(max(q.x,q.y),0.0)+length(max(q,0.0))-r; }
`;

// ---- 底の柄(場が決まった時に 1 回だけ焼く)。魚より淡く ----
const BAKE = /* glsl */`
void main(){
  vec2 p = vW.xz; float aa = fwidth(p.x)*1.2;
  vec3 b = uFloor;
  vec3 c = b*(0.93 + 0.14*fbm(p*0.8));
  if(uDV == 0){            // 青い桶: 白い波紋の輪がいくつか
    vec2 g = p/2.6; vec2 id = floor(g); vec2 q = (fract(g)-0.5)*2.6 - (vec2(hash12(id), hash12(id+3.1))-0.5)*0.9;
    float r = length(q);
    c = mix(c, b*1.5 + 0.08, (1.0-smoothstep(0.03,0.03+aa,abs(r-0.62)))*0.35 + (1.0-smoothstep(0.02,0.02+aa,abs(r-0.36)))*0.25);
  } else if(uDV == 1){     // ラムネ: すりガラスの市松と気泡
    vec2 g = p/1.3; float k = mod(floor(g.x)+floor(g.y), 2.0);
    c *= 0.95 + 0.09*k;
    vec2 h = p*2.4; vec2 id = floor(h); vec2 q = fract(h)-0.5 - (vec2(hash12(id), hash12(id+7.0))-0.5)*0.6;
    c = mix(c, b*1.45+0.1, (1.0-smoothstep(0.015,0.015+aa*2.4,abs(length(q)-0.10)))*step(0.8,hash12(id+2.0))*0.6);
    vec2 m = p/1.45 + 0.37; vec2 mi = floor(m);        // 底のビー玉
    if(hash12(mi+4.0) > 0.72){
      vec2 mq = (fract(m)-0.5 - (vec2(hash12(mi+1.0), hash12(mi+2.0))-0.5)*0.55)*1.45;
      float r = length(mq), R = 0.25 + 0.05*hash12(mi+6.0);
      vec3 hue = clamp(abs(fract(vec3(0.0,0.66,0.33) + hash12(mi+8.0))*6.0-3.0)-1.0, 0.0, 1.0)*0.35 + 0.30;
      c *= 1.0 - 0.14*(1.0-smoothstep(R*0.8, R*1.5, length(mq - vec2(0.07,0.09))));
      vec3 glass = hue*(0.7 + 0.8*smoothstep(-R, R, mq.x+mq.y)) + vec3(0.25)*(1.0-smoothstep(R*0.12, R*0.34, length(mq+vec2(R*0.34))));
      c = mix(c, glass*mix(vec3(1.0), b*1.4, 0.4), (1.0-smoothstep(R*0.75, R+aa*3.0, r))*0.42);
    }
  } else if(uDV == 2){     // 若草の底: 丸い小石
    vec4 cb = cobble(p*1.7);
    c = b*(0.86 + 0.26*cb.w) * mix(0.82, 1.0, smoothstep(0.02, 0.16, cb.z));
  } else if(uDV == 3){     // 浅葱: 苔の石
    vec4 cb = cobble(p*1.05 + 5.0);
    c = b*(0.82 + 0.30*cb.w) * mix(0.72, 1.0, smoothstep(0.02, 0.22, cb.z));
    c = mix(c, vec3(0.10,0.26,0.07), smoothstep(0.52,0.72,fbm(p*0.9+2.0))*0.45);
  } else if(uDV == 4){     // 井戸: 四角い石畳
    vec2 g = p/vec2(1.5,1.1); g.x += 0.5*mod(floor(g.y),2.0); vec2 id = floor(g), f = fract(g);
    vec2 d = min(f, 1.0-f)*vec2(1.5,1.1);
    c = b*(0.86 + 0.24*hash12(id)) * (0.9 + 0.2*fbm(p*3.0));
    c *= mix(0.74, 1.0, smoothstep(0.02, 0.07, min(d.x,d.y)));
  } else if(uDV == 5){     // 竹の樋の底: 流れの向きに竹を並べる
    float row = p.y/1.05, f = fract(row)-0.5, id = floor(row);
    c = b*(0.80 + 0.34*sqrt(max(0.25 - f*f, 0.0))*2.0) * (0.92 + 0.14*hash12(vec2(id,2.0)));
    float node = abs(fract(p.x/3.1 + hash12(vec2(id,5.0))) - 0.5)*3.1;
    c *= mix(0.80, 1.0, smoothstep(0.02, 0.09, node));
    c *= 0.95 + 0.08*vnoise(vec2(p.x*1.2, p.y*26.0));
  } else if(uDV == 6){     // 白い陶器: 藍の染付の水草と輪
    float r = length(p*vec2(1.0, 0.62));
    float ring = 1.0-smoothstep(0.035,0.035+aa,abs(r-3.45)); ring = max(ring, 1.0-smoothstep(0.015,0.015+aa,abs(r-3.20)));
    c = mix(c, vec3(0.05,0.16,0.44), ring*0.45);
    vec2 g = p/2.2; vec2 id = floor(g); vec2 q = (fract(g)-0.5)*2.2;
    float an = atan(q.y,q.x) + hash12(id)*6.0, rr = length(q);
    float leaf = 1.0 - smoothstep(0.0, aa*2.0, rr - 0.42*pow(abs(cos(an*2.5)), 4.0));
    c = mix(c, vec3(0.08,0.22,0.50), leaf*step(0.55, hash12(id+9.0))*0.30);
  } else {                 // 夕焼けの桶: 藤色の底に、茜の雲がうっすら
    float cl = fbm(p*vec2(0.55,1.3) + 4.0);
    c = mix(c, vec3(0.78,0.36,0.18), smoothstep(0.45,0.72,cl)*0.45);
    c *= 0.95 + 0.08*vnoise(vec2(p.x*9.0, p.y*0.7));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// ---- 底(焼いた柄を少しぼかして読み、日ざしと影をのせる)----
const FLOOR = /* glsl */`
uniform sampler2D tFloor, tWave; uniform vec2 uTexel; uniform vec4 uPoi;
uniform vec3 uStones[2], uPads[6]; uniform int uStoneN, uPadN;
uniform float uFlow;
${CAUSTIC_TEX}
vec3 floorAt(vec2 p){ return textureLod(tFloor, (p - vec2(-6.6,-9.2))/vec2(11.0,16.0), 1.7).rgb; }
vec2 waveSlope(vec2 p){
  vec2 uv = vec2((p.x+4.0)/8.0, (p.y+6.5)/13.0);
  return vec2(texture2D(tWave,uv+vec2(uTexel.x,0)).r - texture2D(tWave,uv-vec2(uTexel.x,0)).r,
              texture2D(tWave,uv+vec2(0,uTexel.y)).r - texture2D(tWave,uv-vec2(0,uTexel.y)).r)*12.0;
}
void main(){
  vec2 p = vW.xz; vec2 ws = waveSlope(p);
  vec3 c = floorAt(p + ws*0.12);
  // 日ざしは左上から。右と奥の壁ぎわは涼しい影
  float wallS = smoothstep(-0.1, 1.3, p.y+6.15) * smoothstep(-0.2, 1.0, 3.66-p.x);
  c *= mix(vec3(0.66,0.74,0.88), vec3(1.0), wallS);
  c *= 0.92 + 0.14*exp(-dot(p*vec2(0.24,0.17), p*vec2(0.24,0.17)));
  // 光の網は底だけ。淡く、太くぼかす(白い子の尾とまぎれないように)
  vec2 cq = p + ws*0.35;
  float cs = 0.5*(causAt(cq + vec2(0.07,0.045), 0, 1.7) + causAt(cq - vec2(0.07,0.045), 0, 1.7));
  c += vec3(0.55,0.85,0.85) * cs * 0.064 * wallS;
  if(uDV == 5){            // 流れは底で見せる: ゆっくり流れる淡い明暗の帯
    float x = p.x + uTime*uFlow*1.6;
    float n = vnoise(vec2(x*0.55, p.y*2.2 + 1.2*vnoise(vec2(x*0.45, p.y*0.6))));
    c *= 0.89 + 0.22*smoothstep(0.25, 0.75, n);
  }
  if(uDV == 2){            // ひまわりの影がゆれる
    for(int i=0;i<4;i++){
      float fi = float(i);
      vec2 o = vec2((mod(fi,2.0)*2.0-1.0)*3.1, -4.6 + fi*2.9);
      vec2 q = p - o - vec2(0.18*sin(uTime*0.9+fi*2.0), 0.10*sin(uTime*1.3+fi)) + ws*0.25;
      float r = length(q), an = atan(q.y,q.x) + 0.12*sin(uTime*0.7+fi);
      float m = 1.0 - smoothstep(-0.10, 0.14, r - (0.92 + 0.28*abs(cos(an*7.0))));
      c *= 1.0 - 0.18*m;
    }
  } else if(uDV == 3){     // 木もれ日と、葉の影(魚が集まる所)
    float d = fbm(p*0.9 + vec2(sin(uTime*0.23), cos(uTime*0.19))*0.7);
    float sunny = smoothstep(0.50, 0.62, d);
    c *= 0.78 + 0.34*sunny;
    c += vec3(0.16,0.15,0.05)*sunny*smoothstep(0.50,0.70, vnoise(p*3.2 + uTime*0.15));
    for(int i=0;i<6;i++){
      if(i>=uPadN) break;
      vec3 pd = uPads[i];
      vec2 q = p - pd.xy + 0.10*vec2(sin(uTime*0.8 + pd.x*3.0), cos(uTime*0.6 + pd.y)) + ws*0.3;
      float an = atan(q.y,q.x), r = length(q)/pd.z + 0.16*vnoise(q*4.0) + 0.07*sin(an*9.0 + pd.x);
      float m = 1.0 - smoothstep(0.92, 1.18, r);
      c *= mix(vec3(1.0), vec3(0.36,0.52,0.60), m);
    }
  } else if(uDV == 4){     // 浮いたすいかの影
    for(int i=0;i<2;i++){
      if(i>=uStoneN) break;
      vec3 st = uStones[i];
      c *= 1.0 - 0.34*(1.0 - smoothstep(0.80, 1.20, length(p - st.xy - vec2(0.35,0.50) + ws*0.3)/st.z));
    }
  }
  if(uPoi.z > 0.001){
    float d = length(p - uPoi.xy);
    c *= 1.0 - uPoi.z*0.8*(1.0-smoothstep(1.0-uPoi.w, 1.0+uPoi.w, d));
  }
  gl_FragColor = vec4(c, 0.0);      // alpha 0 = 底
}`;

const WALL = /* glsl */`
uniform sampler2D tFloor; uniform float uClip;
void main(){
  if(uClip > 0.5 && vW.y > 0.001) discard;
  if(uClip < -0.5 && vW.y < -0.001) discard;
  bool side = abs(vN.x) > 0.5;
  vec2 p = side ? vec2(vW.y*1.2 + vW.x, vW.z) : vec2(vW.x, vW.y*1.2 + vW.z);
  vec3 c = textureLod(tFloor, (p - vec2(-6.6,-9.2))/vec2(11.0,16.0), 1.7).rgb;
  float d = clamp(vW.y/${FLOOR_Y.toFixed(1)}, 0.0, 1.0);
  c *= (side ? 0.66 : 0.86)*(1.0 - 0.22*d);
  c = mix(c, uRimB, smoothstep(-0.10, 0.10, vW.y)*0.6);
  gl_FragColor = vec4(c, uClip > 0.5 ? 0.0 : 1.0);
}`;

// ---- 器のふち ----
const RIM = /* glsl */`
uniform float uRound;
void main(){
  vec2 p = vW.xz; vec3 N = normalize(vN);
  float inner = sdBox(p, vec2(4.01,6.51), uRound > 0.5 ? 1.15 : 0.14);
  bool vertical = abs(p.x)-4.0 > abs(p.y)-6.5;
  vec2 g = vertical ? vec2(p.y, p.x) : vec2(p.x+31.0, p.y);
  float aa = fwidth(p.x)*1.1;
  vec3 V = normalize(cameraPosition - vW), L = normalize(vec3(-0.45,1.0,-0.35)), H = normalize(V+L);
  float dif = max(dot(N,L),0.0), sp = max(dot(N,H),0.0);
  float across = clamp((inner + 0.06)/0.66, 0.0, 1.0);
  vec3 c = uRimA*(0.50 + 0.62*dif);
  if(uDV == 0){            // 青い桶: 白い縁取りと、板の合わせ目
    c *= 0.93 + 0.12*fbm(vec2(g.x*0.6, g.y*5.0));
    c *= mix(0.72, 1.0, smoothstep(0.006, 0.03, abs(fract(g.x/1.1)-0.5)*1.1));
    c = mix(c, uRimB, (1.0-smoothstep(0.05-aa,0.05+aa,abs(inner-0.10))) + (1.0-smoothstep(0.03-aa,0.03+aa,abs(inner-0.52))));
    c += vec3(pow(sp, 40.0)*0.35);
  } else if(uDV == 1){     // ラムネ瓶の色のガラス
    float t = 0.5+0.5*sin(g.x*1.7 + inner*9.0 + 2.0*vnoise(g*1.3));
    c = mix(uRimA*0.55, uRimA*1.05, t) * (0.60 + 0.55*dif);
    c += vec3(1.0)*(pow(sp, 30.0)*0.75 + (1.0-smoothstep(0.012,0.035,abs(inner-0.13)))*0.65 + (1.0-smoothstep(0.008,0.022,abs(inner-0.44)))*0.35);
    vec2 bp = g*3.0; vec2 id = floor(bp); float d = length(fract(bp)-0.5 - (vec2(hash12(id), hash12(id+5.0))-0.5)*0.6);
    c += vec3(0.7)*(1.0-smoothstep(0.02,0.05,abs(d-0.12)))*step(0.7,hash12(id+2.0));
  } else if(uDV == 2){     // 黄色い縁
    c *= 0.95 + 0.10*fbm(vec2(g.x*0.5, g.y*9.0));
    c = mix(c, vec3(1.0,0.88,0.45), 1.0-smoothstep(0.05-aa,0.05+aa,abs(inner-0.10)));
    c = mix(c, vec3(0.10,0.30,0.07), (1.0-smoothstep(0.035-aa,0.035+aa,abs(inner-0.46))));
    c += vec3(1.0,0.95,0.7)*pow(sp, 40.0)*0.35;
  } else if(uDV == 3){     // 丸太: 皮と木目
    float u = fract(across*0.999), round_ = sqrt(max(1.0 - pow(u*2.0-1.0, 2.0), 0.0));
    float bark = fbm(vec2(g.x*1.1, g.y*9.0 + 2.0*fbm(g*2.0)));
    c = mix(uRimA*0.45, uRimB*0.75, smoothstep(0.35,0.70,bark)) * (0.45 + 0.75*round_);
    c = mix(c, vec3(0.09,0.20,0.04), smoothstep(0.62,0.74,fbm(p*1.7))*0.8);
  } else if(uDV == 4){     // 石の井筒: 切り石
    float n = fract(g.x/1.9 + 0.13);
    float gap = smoothstep(0.006, 0.030, min(n, 1.0-n)*1.9);
    float bevel = smoothstep(0.0, 0.16, min(min(n,1.0-n)*1.9, min(across, 1.0-across)*0.66));
    c = uRimA*(0.74 + 0.44*fbm(p*3.5))*(0.75 + 0.35*bevel)*(0.55+0.55*dif);
    c *= mix(0.40, 1.0, gap);
    c *= 0.90 + 0.20*vnoise(p*26.0);
    c = mix(c, vec3(0.10,0.21,0.06), smoothstep(0.60,0.74,fbm(p*1.3+9.0))*0.75);
  } else if(uDV == 5){     // 竹を 2 本
    float u = fract(across*1.999), round_ = sqrt(max(1.0 - pow(u*2.0-1.0, 2.0), 0.0));
    float node = abs(fract(g.x/2.35 + step(0.5,across)*0.45) - 0.5)*2.35;
    c = mix(uRimA*0.8, uRimB*0.9, fbm(vec2(g.x*0.6, floor(across*2.0)*7.0))) * (0.30 + 0.85*round_);
    c += vec3(1.0,0.98,0.80)*pow(max(1.0 - abs(u-0.34)*2.8, 0.0), 6.0)*0.35;
    c *= mix(0.55, 1.0, smoothstep(0.015, 0.05, node));
    c += vec3(0.30,0.26,0.10)*(1.0-smoothstep(0.02,0.04,abs(node-0.075)));
  } else if(uDV == 6){     // 白い陶器に藍の線
    c = uRimA*(0.62 + 0.36*dif);
    c = mix(c, uRimB, (1.0-smoothstep(0.04-aa,0.04+aa,abs(inner-0.12))) + (1.0-smoothstep(0.015-aa,0.015+aa,abs(inner-0.24))));
    vec2 q = vec2((fract(g.x/0.62)-0.5)*0.62, inner-0.62);
    c = mix(c, uRimB, (1.0-smoothstep(0.02,0.02+aa*1.5,abs(length(q)-0.17)))*step(inner,0.62)*0.8);
    c += vec3(pow(sp, 60.0)*0.55 + pow(sp, 8.0)*0.08);
  } else {                 // 夕焼けの桶: 朱の木に黒いたが
    float ring = fract(g.y*8.0 + fbm(vec2(g.x*0.5, g.y*2.0))*5.0);
    c *= (0.82 + 0.30*smoothstep(0.0,0.3,ring)*(1.0-smoothstep(0.55,0.95,ring))) * (0.85+0.3*fbm(g*vec2(0.4,3.0)));
    c = mix(c, uRimB, (1.0-smoothstep(0.06-aa,0.06+aa,abs(inner-0.30))));
    c *= mix(0.6, 1.0, smoothstep(0.008, 0.035, abs(fract(g.x/1.4)-0.5)*1.4));
    c += vec3(1.0,0.55,0.20)*pow(sp, 14.0)*0.35;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// ---- まわり(台・縁側・庭)。奥の上は青空と生け垣 ----
const GROUND = /* glsl */`
void main(){
  vec2 p = vW.xz; float aa = fwidth(p.x)*1.1;
  float d = sdBox(p - vec2(0.30, 0.40), vec2(4.62,7.12), 0.6);
  float sh = smoothstep(-0.1, 0.6, d);
  vec3 c;
  if(uDV == 4){            // 井戸端の石だたみ
    vec4 cb = cobble(p*1.15);
    c = vec3(0.34,0.33,0.30)*(0.75+0.5*cb.w)*(0.9+0.2*fbm(p*4.0));
    c *= mix(0.45, 1.0, smoothstep(0.02,0.13,cb.z));
  } else if(uDV == 3){     // 苔の庭と飛び石
    c = vec3(0.075,0.175,0.040)*(0.6+0.8*fbm(p*2.6));
    vec4 cb = cobble(p*0.8+1.0);
    c = mix(c, vec3(0.30,0.30,0.27)*(0.8+0.4*fbm(p*5.0)), (1.0-smoothstep(0.30,0.42,length(cb.xy)))*step(0.55,cb.w)*smoothstep(0.06,0.16,cb.z));
    c *= 0.82 + 0.45*smoothstep(0.48,0.66,fbm(p*0.8 + uTime*0.05));
  } else if(uDV == 2){     // 庭の土の小道と草
    c = vec3(0.45,0.30,0.14)*(0.75+0.45*fbm(p*2.2));
    float grass = smoothstep(0.46,0.58,fbm(p*0.75+3.0));
    c = mix(c, vec3(0.13,0.34,0.05)*(0.6+0.9*vnoise(vec2(p.x*16.0+p.y*4.0, p.y*5.0))), grass);
  } else if(uDV == 5){     // すだれ
    float row = p.y/0.20, f = fract(row)-0.5;
    c = vec3(0.56,0.40,0.16)*(0.62+0.9*sqrt(max(0.25-f*f,0.0)))*(0.88+0.24*hash12(vec2(floor(row),1.0)));
    c *= mix(0.55,1.0, smoothstep(0.02,0.05,abs(fract(p.x/1.7)-0.5)*1.7));
  } else if(uDV == 1){     // 白と水色の格子の布
    vec2 g = step(0.5, fract(p/0.9));
    c = mix(vec3(0.82,0.88,0.90), vec3(0.16,0.46,0.68), (g.x+g.y)*0.5);
    c *= 0.94 + 0.10*vnoise(p*vec2(30.0,6.0)) - 0.02;
    c *= 0.90 + 0.18*fbm(p*0.6);
  } else if(uDV == 6){     // 打ち水をした石
    vec4 cb = cobble(p*0.9+6.0);
    c = vec3(0.22,0.26,0.28)*(0.7+0.6*cb.w)*mix(0.4,1.0,smoothstep(0.02,0.14,cb.z));
    c += vec3(0.30,0.45,0.60)*smoothstep(0.55,0.75,fbm(p*1.1))*0.35;
    c += vec3(0.8)*step(0.985, vnoise(p*14.0))*0.5;
  } else {                 // 縁側の板
    float id = floor(p.y/1.05);
    float grain = fbm(vec2(p.x*0.35 + hash12(vec2(id,1.0))*20.0, p.y*6.0 + 1.4*fbm(p*vec2(0.5,1.4))));
    c = mix(vec3(0.34,0.19,0.08), vec3(0.55,0.34,0.16), smoothstep(0.3,0.7,grain)) * (0.9+0.18*hash12(vec2(id,3.0)));
    float gap = abs(fract(p.y/1.05)-0.5)*1.05;
    c *= 1.0 - 0.5*smoothstep(0.490, 0.518, gap);
    if(uDV == 7) c *= vec3(1.20,0.78,0.55);
  }
  c *= mix(vec3(0.52,0.56,0.72), vec3(1.0), sh);
  // 奥: 青空と入道雲、生け垣、縁側の端
  if(p.y < -7.0){
    float h = clamp((-p.y - 7.55)/1.7, 0.0, 1.0);
    vec3 sky = mix(vec3(0.46,0.70,0.90), vec3(0.06,0.27,0.72), h);
    float cl = fbm(vec2(p.x*0.55 + uTime*0.02, p.y*0.9) + 0.5*fbm(p*1.7));
    float puff = smoothstep(0.46, 0.60, cl + (1.0-h)*0.10);
    sky = mix(sky, mix(vec3(0.62,0.70,0.82), vec3(0.98), smoothstep(0.50,0.70,cl)), puff);
    if(uDV == 7){          // 夕焼けの空
      sky = mix(vec3(1.00,0.66,0.14), vec3(0.95,0.34,0.06), h);
      sky = mix(sky, mix(vec3(0.82,0.20,0.08), vec3(1.0,0.82,0.36), smoothstep(0.55,0.75,cl)), puff*0.8);
    }
    float bush = -7.62 + 0.30*(fbm(vec2(p.x*1.6, 3.0))-0.5) + 0.07*sin(p.x*9.0);
    vec3 hedge = vec3(0.035,0.150,0.035)*(0.6+1.3*fbm(p*6.0));
    if(uDV == 7) hedge *= vec3(0.9,0.55,0.6);
    vec3 v = mix(sky, hedge, smoothstep(bush-aa, bush+aa, p.y));
    float e = smoothstep(-7.36-aa, -7.36+aa, p.y);
    c = mix(v, c, e);
    c = mix(c, vec3(0.20,0.10,0.04), (1.0-smoothstep(0.035,0.035+aa,abs(p.y+7.32)))*0.9);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// ---- 水面 ----
const WATER = /* glsl */`
uniform float uDistort;
uniform sampler2D tUnder, tDepth, tWave; uniform vec2 uRes, uVis, uNearFar;
uniform vec4 uPoi; uniform vec3 uCalm, uCalmG[4];
uniform float uMoon, uRain, uFlash, uSun, uFrog, uMiko, uFull, uBeatAge, uBeatPow, uRound, uFlow;
uniform vec4 uFw[3]; uniform vec3 uFwC[3];
${SWELL}
float viewZ(float d){ return uNearFar.x*uNearFar.y/(uNearFar.y - d*(uNearFar.y-uNearFar.x)); }
float waveH(vec2 p){ return texture2D(tWave, vec2((p.x+4.0)/8.0, (p.y+6.5)/13.0)).r; }
float lum(vec3 c){ return dot(c, vec3(0.27,0.62,0.11)); }
void main(){
  vec2 p = vW.xz; float t = uTime;
  vec3 sw = swell(p, t);
  vec2 e = vec2(0.042, 0.0);
  vec2 simS = vec2(waveH(p+e.xy)-waveH(p-e.xy), waveH(p+e.yx)-waveH(p-e.yx)) / (2.0*e.x);
  vec2 slope = sw.yz + simS*0.55;
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 off = vec2(slope.x, -slope.y) * (uDistort*16.0) / uVis;
  float calm = uCalm.z*(1.0 - smoothstep(1.1, 1.8, length(p - uCalm.xy - vec2(0.0, max(p.y-uCalm.y,0.0)*0.6))));
  for(int i=0;i<4;i++) calm = max(calm, uCalmG[i].z*(1.0 - smoothstep(1.0, 1.6, length(p - uCalmG[i].xy))));
  off *= 1.0 - min(calm, 1.0);
  float inner = uCalm.z*(1.0 - smoothstep(0.7, 1.05, length(p - uCalm.xy)));
  slope *= 1.0 - 0.88*min(inner, 1.0);
  vec2 ruv = clamp(uv + off, vec2(0.002), vec2(0.998));
  float surfZ = 1.0/gl_FragCoord.w;
  float th = viewZ(texture2D(tDepth, ruv).x) - surfZ;
  if(th < 0.0){ ruv = uv; th = viewZ(texture2D(tDepth, ruv).x) - surfZ; }
  th = clamp(th, 0.0, 3.0);
  vec4 us = texture2D(tUnder, ruv);
  vec3 under = us.rgb;
  float fm = smoothstep(0.02, 0.85, us.a);
  float cover = smoothstep(0.02, 0.30, us.a);
  vec2 hr = vec2(0.14)/uVis;
  vec4 nb4 = 0.25*(textureLod(tUnder, ruv + vec2(hr.x, hr.y*0.5), 4.0) + textureLod(tUnder, ruv + vec2(-hr.x*0.5, hr.y), 4.0) + textureLod(tUnder, ruv + vec2(-hr.x, -hr.y*0.5), 4.0) + textureLod(tUnder, ruv + vec2(hr.x*0.5, -hr.y), 4.0));
  // 生き物の近くだけ、もう一回り外も拾う(明るさの輪が段々にならないように)
  if(nb4.a > 0.002) nb4 = 0.6*nb4 + 0.1*(textureLod(tUnder, ruv + vec2(hr.x*1.5, -hr.y*0.6), 4.0) + textureLod(tUnder, ruv + vec2(hr.x*0.6, hr.y*1.5), 4.0) + textureLod(tUnder, ruv + vec2(-hr.x*1.5, hr.y*0.6), 4.0) + textureLod(tUnder, ruv + vec2(-hr.x*0.6, -hr.y*1.5), 4.0));
  cover = max(cover, smoothstep(0.10, 0.42, nb4.a));
  float near = smoothstep(0.0, 0.24, nb4.a)*(1.0 - fm);
  float facing = dot(slope, vec2(-0.55, -0.83));

  // 底: 澄んだ水。深いほど水の色
  float fog = 1.0 - exp(-0.55*th);
  vec3 floorC = mix(under, uWater*0.62, fog*0.22);
  floorC *= 1.0 + clamp(facing*1.8, -0.16, 0.20);
  // 生き物のまわり: 白い子や赤い子のまわりは涼しい影、黒い子のまわりは明るく
  float fl = lum(under);
  // 生き物がまばらな所は底の明るさに寄せる(小さな alpha で割ると、かけら状になる)
  float nl = (lum(nb4.rgb) - fl*(1.0 - nb4.a) + fl*max(0.30 - nb4.a, 0.0))/max(nb4.a, 0.30);
  float black = 1.0 - smoothstep(0.035, 0.13, nl);
  float darker = max(black, smoothstep(-0.02, 0.05, fl - nl));
  floorC = mix(floorC, mix(floorC*vec3(0.62,0.68,0.78), floorC*(1.22 + 0.18*black) + 0.03 + 0.03*black, darker), near);
  // 主役: すっきりした日の光
  float l = lum(under);
  vec3 subj = max(mix(vec3(l), under, 1.14), 0.0) * vec3(1.02,1.05,1.08);
  subj *= 1.0 + clamp(facing*0.8, -0.06, 0.14);
  vec3 c = mix(floorC, subj, fm);
  float open = 1.0 - cover;                       // 映りこみは主役の上に重ねない

  // 空の映り込みと入道雲: 奥のふちの細い帯だけ
  float top = 1.0 - smoothstep(-5.9, -4.3, p.y + slope.y*3.0 + slope.x);
  if(top > 0.001){
    float cl = smoothstep(0.50, 0.72, fbm(p*vec2(0.55,1.1) + slope*3.0 + vec2(t*0.03, 0.0)));
    vec3 sky = uDV == 7 ? mix(vec3(1.0,0.40,0.12), vec3(1.0,0.70,0.40), cl) : mix(vec3(0.22,0.52,0.90), vec3(0.95,0.98,1.0), cl);
    c = mix(c, sky, top*(0.14 + 0.22*cl)*open);
  }
  // さざなみの白い照り(細く、まばらに)
  float crest = smoothstep(0.045, 0.12, facing)*smoothstep(0.55, 0.85, vnoise(p*2.1 + vec2(t*0.3, -t*0.4)));
  c += vec3(0.75,0.90,1.0)*crest*0.16*open;
  // ポイの波の輪
  c += vec3(1.0)*smoothstep(0.08, 0.55, -simS.y*0.8+simS.x*0.35)*0.30*(1.0 - 0.8*cover);
  c *= 1.0 - smoothstep(0.08, 0.5, simS.y)*0.14;
  // きらきら(小さな十字)
  vec2 gp = p*2.4 + slope*3.0; vec2 gi = floor(gp); float h = hash12(gi);
  if(h > 0.955){ vec2 q = fract(gp)-0.5; float tw = max(sin(t*2.4 + h*90.0), 0.0);
    c += vec3(1.0)*(exp(-abs(q.x)*34.0)*exp(-abs(q.y)*8.0) + exp(-abs(q.y)*34.0)*exp(-abs(q.x)*8.0))*tw*tw*0.55*open; }

  if(uDV == 1){          // ラムネの泡がのぼる
    for(int i=0;i<2;i++){
      float fi = float(i);
      vec2 bp = (p + vec2(0.12*sin(t*1.3+p.y*2.0+fi), t*(0.55+0.25*fi)))*(1.25+fi*0.9) + fi*5.1; vec2 id = floor(bp);
      float hh = hash12(id+fi*13.0);
      if(hh > 0.90){ vec2 q = fract(bp)-0.5 - (vec2(hash12(id+2.2), hash12(id+6.1))-0.5)*0.5;
        float R = 0.05+0.09*hash12(id+8.8), rd = length(q);
        c += vec3(0.80,0.95,1.0)*(exp(-pow((rd-R)/0.018,2.0))*0.42 + exp(-dot(q+R*0.4,q+R*0.4)*900.0)*0.7)*open; }
    }
  } else if(uDV == 5){   // そうめんの樋: 流れていく泡(白い筋は魚とまぎれるので出さない)
    vec2 bp = vec2((p.x + t*uFlow*1.6)*1.3, p.y*3.2 + 0.4*sin(p.x*1.4)); vec2 id = floor(bp);
    if(hash12(id+4.0) > 0.91){
      vec2 q = (fract(bp)-0.5 - (vec2(hash12(id+2.2), hash12(id+6.1))-0.5)*0.5)/vec2(1.3,3.2);
      float R = 0.022+0.030*hash12(id+8.8);
      c += vec3(0.85,1.0,0.95)*exp(-pow((length(q)-R)/0.012,2.0))*0.34*(1.0 - smoothstep(0.0, 0.08, nb4.a))*open;
    }
  } else if(uDV == 6){   // 打ち水の虹(魚の下)
    vec2 q = p - vec2(3.2, 2.6) + slope*1.2;
    float r = (length(q) - 5.2)/0.95;
    if(r > -0.6 && r < 1.6){
      vec3 hue = clamp(abs(fract(vec3(0.0,0.66,0.33) + (0.82 - r*0.78))*6.0 - 3.0) - 1.0, 0.0, 1.0);
      float band = smoothstep(-0.12, 0.12, r)*(1.0 - smoothstep(0.86, 1.10, r))*smoothstep(1.5, -1.5, q.x + q.y*0.4);
      c = mix(c, hue*0.9 + 0.12, band*0.14*open*(1.0 - smoothstep(0.0, 0.10, nb4.a)));
    }
  } else if(uDV == 7){   // 夕焼けの照り返し
    float w = smoothstep(0.45, 0.75, fbm(p*vec2(0.45,1.5) + slope*4.0 + vec2(t*0.04, -t*0.03)));
    c = mix(c, vec3(1.0,0.42,0.14), w*0.26*open*smoothstep(3.0, -4.0, p.y));
  }

  // 水に映る日(月の代わり)。奥の上のふち寄りに、淡くにじんだ光の丸。主役の下に
  // 日の金魚を取るたびに、下から光が満ちていく
  {
    vec2 q = p - vec2(1.7,-5.35) + slope*0.9;
    float d = length(q);
    float k = clamp(uMoon/3.0, 0.0, 1.0);
    float R = 0.46 + 0.14*uFull;
    float disc = 1.0 - smoothstep(R*0.62, R*1.25, d);
    float fill = smoothstep(-0.14, 0.14, q.y - mix(R+0.12, -R-0.12, k))*step(0.5, uMoon);
    c = mix(c, vec3(1.0,0.92,0.60), disc*(0.10 + 0.60*fill + 0.10*uFull)*open);
    float ring = exp(-pow((d-R)/0.13, 2.0));
    c += vec3(1.0,0.90,0.62)*(ring*(uMoon < 0.5 ? 0.13 : 0.08) + exp(-max(d-R,0.0)*3.4)*(1.0-disc)*(0.10*k + 0.10*uFull))*open;
  }

  // 水風船: 水面に広がる虹の輪
  for(int i=0;i<3;i++){
    float age = uFw[i].z;
    if(uFw[i].w <= 0.0 || age > 2.2) continue;
    float r = length(p - uFw[i].xy + slope*1.6);
    float R = 0.3 + 2.6*(1.0 - exp(-age*2.4));
    float k = (r - R)/0.28;
    if(abs(k) < 1.4){
      vec3 hue = clamp(abs(fract(vec3(0.0,0.66,0.33) + k*0.36 + 0.4)*6.0 - 3.0) - 1.0, 0.0, 1.0);
      c = mix(c, hue + 0.15, exp(-k*k*1.6)*exp(-age*1.6)*0.75*uFw[i].w*(1.0 - 0.85*cover));
    }
  }

  // ---- さわぎ ----
  if(uRain > 0.001){     // 夕立: 空が陰り、雨の輪
    c = mix(c, vec3(lum(c))*vec3(0.55,0.66,0.86), uRain*0.55*(1.0 - 0.7*cover));
    for(int i=0;i<2;i++){
      float fi = float(i);
      vec2 g2 = p*(0.80+fi*0.55) + fi*7.7; vec2 id = floor(g2); float hh = hash12(id+fi*31.0);
      float ph = fract(t*(0.9+0.6*hh) + hh*9.0);
      float rd = length(fract(g2)-0.5 - (vec2(hash12(id+1.7), hash12(id+5.3))-0.5)*0.3), R = 0.03 + ph*0.42;
      c += vec3(0.80,0.90,1.0)*exp(-pow((rd-R)/0.018,2.0))*(1.0-ph)*(1.0-ph)*step(0.3,hh)*0.75*uRain*(1.0 - 0.6*cover);
    }
    c += vec3(0.7,0.8,1.0)*uFlash*0.5;
  }
  if(uSun > 0.001){      // かめの昼寝: 金色の木もれ日
    float dap = smoothstep(0.50,0.70,fbm(p*0.8 + vec2(sin(t*0.17), cos(t*0.13))*0.8 + slope*1.5));
    c = mix(c, c*vec3(1.30,1.05,0.62), uSun*0.7*(1.0-fm*0.8));
    c += vec3(0.55,0.36,0.06)*dap*uSun*0.5*open;
  }
  if(uFrog > 0.001){     // かえるの合唱: 若葉色と拍の輪
    c = mix(c, c*vec3(0.62,1.22,0.55), uFrog*0.6*(1.0-fm*0.85));
    vec2 cs[4]; cs[0]=vec2(-1.8,-2.0); cs[1]=vec2(1.6,0.8); cs[2]=vec2(-1.2,3.0); cs[3]=vec2(1.2,-3.2);
    for(int i=0;i<4;i++){
      float d = length(p + slope*0.4 - cs[i]), R = 0.15 + uBeatAge*2.3;
      c += vec3(0.75,1.00,0.45)*(exp(-pow((d-R)/0.05,2.0))*exp(-uBeatAge*2.6)*uBeatPow + exp(-pow((d-1.05)/0.035,2.0))*0.35)*uFrog*open;
    }
  }
  if(uMiko > 0.001){     // かに神輿: 昼は明るいまま、水を少し濃い青緑にして、金の光
    float rr = length((p - vec2(0.0,0.2))*vec2(1.0,0.8));
    float an = atan(p.y - 0.2, p.x);
    c = mix(c, c*vec3(0.62,0.93,0.92) + vec3(0.0,0.012,0.014), uMiko*(1.0 - fm));
    float rays = smoothstep(0.55, 1.0, sin(an*14.0 + t*0.55 + slope.x*6.0))*exp(-rr*0.22);
    float ring = pow(max(sin(rr*5.2 - t*5.0 + slope.x*8.0),0.0), 24.0)*exp(-rr*0.20);
    float beat = exp(-pow((rr-0.3-uBeatAge*5.0)/0.14, 2.0))*exp(-uBeatAge*2.2)*uBeatPow;
    c += vec3(1.0,0.68,0.14)*(rays*0.11 + ring*0.28 + beat*0.45)*uMiko*open;
  }
  if(uFull > 0.001){     // 日ざかり: 白金の日ざし
    c = mix(c, c*vec3(1.28,1.10,0.70) + vec3(0.06,0.035,0.0), uFull*0.7*(1.0-fm*0.85));
    vec2 g3 = p*vec2(2.6,4.0) + slope*vec2(4.0,2.0); vec2 id = floor(g3); float hh = hash12(id+2.0);
    if(hh > 0.82){ vec2 q = fract(g3)-0.5; float tw = max(sin(t*2.6 + hh*80.0), 0.0);
      c += vec3(1.1,0.95,0.55)*exp(-(q.x*q.x*30.0 + q.y*q.y*90.0))*tw*tw*uFull*open; }
  }

  // ふちの水ぎわ
  vec2 bq = abs(p) - vec2(4.0, 6.5) + uRound;
  float edge = -(min(max(bq.x,bq.y),0.0) + length(max(bq,0.0)) - uRound);
  float lip = edge + 0.022*sin((p.x+p.y)*4.0 + t*2.2) + slope.x*0.3;
  c *= mix(vec3(0.70,0.80,0.92), vec3(1.0), max(smoothstep(0.0, 0.5, edge), fm*0.5));
  c = mix(c, vec3(0.95,0.99,1.0), (1.0-smoothstep(0.010, 0.046, abs(lip-0.03)))*(0.30 + 0.45*smoothstep(0.35,0.8,vnoise(p*1.6+t*0.35))));
  if(uPoi.z > 0.001){
    vec2 q = p - uPoi.xy; float d = length(q), blur = uPoi.w;
    float shp = 1.0 - smoothstep(1.0-blur, 1.05+blur, d);
    float hx = (1.0-smoothstep(0.1, 0.16+blur, abs(q.x)))*smoothstep(0.9,1.1,q.y)*(1.0-smoothstep(2.4,3.0,q.y));
    c *= 1.0 - max(shp, hx)*uPoi.z*0.7;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// ---- 手前の桶(ここまで引いてはなすと、やめる。すくった魚もここへ)----
const BUCKET = /* glsl */`
void main(){
  vec2 q = vW.xz - vec2(-2.55, 8.55); float r = length(q)/1.25, aa = fwidth(r)*1.3;
  if(r > 1.02) discard;
  float a = atan(q.y,q.x);
  vec3 wood = vec3(0.56,0.34,0.15)*(0.75+0.45*fbm(vec2(a*16.0, r*9.0))) * mix(0.55,1.0,smoothstep(0.02,0.09,0.5-abs(fract(a*14.0/6.2832)-0.5)));
  wood *= 0.85 - 0.30*dot(normalize(q+0.001), vec2(0.6,0.8));
  wood = mix(wood, vec3(0.06,0.20,0.44), 1.0-smoothstep(0.022,0.022+aa,abs(r-0.945)));
  vec3 w = mix(vec3(0.22,0.60,0.76), vec3(0.06,0.30,0.52), smoothstep(0.2,0.86,r));
  w += vec3(0.5,0.7,0.8)*smoothstep(0.80,1.0,sin(r*19.0 - uTime*1.8 + 3.0*vnoise(q*3.0)))*(1.0-r)*0.35;
  w *= 0.62 + 0.38*smoothstep(-0.1,0.45, 0.86 - length(q/1.25 - vec2(-0.07,-0.09)));
  vec3 c = mix(w, wood, smoothstep(0.85-aa, 0.85+aa, r));
  gl_FragColor = vec4(c, 1.0 - smoothstep(1.0-aa, 1.0+aa, r));
}`;

const GAP = 1.42;
const CHIME = [0x3a9cff, 0xff5a6a, 0x46c060, 0xffa81c, 0xa66ae8];
const BALLOON = [0xff4a68, 0x2ab0ff, 0xffc020, 0x50d070, 0xc070f0];

/** base: { surface: 水面の uniforms, tub: 器の uniforms } を共有する */
export function createDay(shared, base) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const U = {
    ...noiseUniforms(), uTime: shared.uTime, uDV: { value: 0 }, uFloor: { value: col(DAY[0].floor) }, uWater: { value: col(DAY[0].water) },
    uRimA: { value: col(DAY[0].rim) }, uRimB: { value: col(DAY[0].edge) },
  };
  const mat = (frag, extra = {}, params = {}) => keep(new THREE.ShaderMaterial({
    uniforms: { ...U, ...extra }, vertexShader: WORLD_VERT, fragmentShader: HEAD + frag, ...params,
  }));
  const under = new THREE.Group(), above = new THREE.Group();
  under.visible = above.visible = false;

  // ---- 底の焼き付け ----
  const rt = keep(new THREE.WebGLRenderTarget(880, 1280, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const bakeScene = new THREE.Scene(), bakeCam = new THREE.Camera();
  const bakeMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), mat(BAKE, {}, {
    vertexShader: `varying vec3 vW; varying vec3 vN;
      void main(){ vW = vec3(-6.6 + 11.0*uv.x, 0.0, -9.2 + 16.0*uv.y); vN = vec3(0.0,1.0,0.0); gl_Position = vec4(position.xy,0.0,1.0); }`,
    depthTest: false, depthWrite: false,
  }));
  bakeMesh.frustumCulled = false; bakeScene.add(bakeMesh);
  let baked = -1;

  const floorU = {
    tFloor: { value: rt.texture }, tWave: base.tub.tWave, tCaus: base.tub.tCaus, uTexel: base.tub.uTexel, uPoi: base.tub.uPoi,
    uStones: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uStoneN: { value: 0 },
    uPads: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uPadN: { value: 0 },
    uFlow: { value: 1 },
  };
  const floorGeo = keep(new THREE.PlaneGeometry(8, 13)); floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, mat(FLOOR, floorU)); floor.position.y = FLOOR_Y; floor.renderOrder = 1;
  under.add(floor);

  // 側面
  const pos = [], nrm = [], idx = [];
  const cornersAt = (y) => { const k = y >= 0 ? 0 : 0.34 * (y / FLOOR_Y); return [[-4.04 + k, -6.54 + k], [4.04 - k, -6.54 + k], [4.04 - k, 6.54 - k], [-4.04 + k, 6.54 - k]]; };
  const inward = [[0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0]], ys = [FLOOR_Y, 0, 0.12];
  for (let s = 0; s < 4; s++) for (let j = 0; j < 2; j++) {
    const lo = cornersAt(ys[j]), hi = cornersAt(ys[j + 1]), b = pos.length / 3;
    const a = lo[s], c = lo[(s + 1) % 4], d = hi[(s + 1) % 4], e = hi[s];
    pos.push(a[0], ys[j], a[1], c[0], ys[j], c[1], d[0], ys[j + 1], d[1], e[0], ys[j + 1], e[1]);
    for (let i = 0; i < 4; i++) nrm.push(...inward[s]);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const wallGeo = keep(new THREE.BufferGeometry());
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  wallGeo.setIndex(idx);
  under.add(new THREE.Mesh(wallGeo, mat(WALL, { tFloor: floorU.tFloor, uClip: { value: 1 } }, { side: THREE.DoubleSide })));
  above.add(new THREE.Mesh(wallGeo, mat(WALL, { tFloor: floorU.tFloor, uClip: { value: -1 } }, { side: THREE.DoubleSide })));

  // 水面(夜と同じ波・屈折の uniforms を借りる)
  const su = base.surface;
  const waterU = { uRound: { value: 0.05 }, uFlow: floorU.uFlow };
  for (const k of ['uDistort', 'tUnder', 'tDepth', 'tWave', 'uRes', 'uVis', 'uNearFar', 'uPoi', 'uCalm', 'uCalmG', 'uMoon', 'uRain', 'uFlash', 'uSun', 'uFrog', 'uMiko', 'uFull', 'uBeatAge', 'uBeatPow', 'uFw', 'uFwC']) waterU[k] = su[k];
  const waterGeo = keep(new THREE.PlaneGeometry(8.04, 13.04)); waterGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeo, mat(WATER, waterU));
  water.renderOrder = -10; above.add(water);

  // ふち
  const rr = (w, h, r) => {
    const s = new THREE.Shape();
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r);
    s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h);
    s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    return s;
  };
  const rims = [[0.55, 0.22, 0], [1.5, 1.2, 1]].map(([o, i, round]) => {
    const shape = rr(4.54, 7.04, o); shape.holes.push(rr(4.11, 6.61, i));
    const g = keep(new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.11, bevelSize: 0.1, bevelSegments: 4, curveSegments: 10 }));
    g.rotateX(-Math.PI / 2); g.translate(0, 0.13, 0);
    const m = new THREE.Mesh(g, mat(RIM, { uRound: { value: round } })); m.renderOrder = -9; above.add(m);
    return m;
  });
  const groundGeo = keep(new THREE.PlaneGeometry(70, 60)); groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, mat(GROUND)); ground.position.y = -0.35; ground.renderOrder = -8; above.add(ground);
  const bucketGeo = keep(new THREE.PlaneGeometry(2.6, 2.6)); bucketGeo.rotateX(-Math.PI / 2);
  const bucket = new THREE.Mesh(bucketGeo, mat(BUCKET, {}, { transparent: true })); bucket.position.set(-2.55, 0.10, 8.55); bucket.renderOrder = -7; above.add(bucket);

  // ---- 札: 器の飾り(動かない)と、動く物 ----
  const tex = keep(atlas());
  const deco = sprites(tex, 96, -6), live = sprites(tex, 48, 14);
  for (const s of [deco, live]) { keep(s.geo); keep(s.mat); keep(s.quad); above.add(s.mesh); }

  const rand = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  function dress(i) {
    deco.begin();
    const put = (...a) => deco.put(...a);
    // ふちの飾りは、水にかからないように外側へ
    if (i === 0) {                                     // 朝顔棚: つると葉と花を四すみと上に
      const spots = [[-4.2, -6.7], [-3.4, -7.0], [-4.35, -5.7], [3.7, -6.95], [4.2, -6.5], [4.35, -4.8], [-4.35, -2.6], [-4.35, 0.9], [4.35, 2.4], [-4.25, 6.6], [-3.3, 7.05], [3.4, 7.1], [4.25, 6.5], [4.35, -1.4]];
      spots.forEach(([x, z], k) => {
        for (let j = 0; j < 3; j++) put(S.leaf, x + (rand(k, j) - 0.5) * 1.1, 0.62, z + (rand(k, j + 5) - 0.5) * 0.7, 0.34, 0.34, rand(k, j + 9) * 6.28, j % 2 ? 0x3f9a34 : 0x5cb848);
        const r = 0.30 + 0.12 * rand(k, 20);
        put(S.asagao, x + (rand(k, 21) - 0.5) * 0.5, 0.68, z + (rand(k, 22) - 0.5) * 0.4, r, r, rand(k, 23) * 6.28, [0x6a5ae8, 0xd0489a, 0x3a86e0, 0x9a54d8][k % 4]);
      });
    } else if (i === 1) {                              // ラムネ: ふちのそばにビー玉
      for (let k = 0; k < 18; k++) {
        const top = k < 6, x = top ? -3.9 + k * 1.55 + rand(k, 1) * 0.5 : -0.7 + rand(k, 2) * 2.4, z = top ? -6.95 : 7.3 + rand(k, 3) * 1.7;
        const r = 0.13 + 0.09 * rand(k, 4);
        put(S.bubble, x, 0.62, z, r, r, rand(k, 5) * 6.28, [0x40c0ff, 0x60e0a0, 0xffd040, 0xff7090, 0x9080ff, 0xffffff][k % 6]);
      }
    } else if (i === 2) {                              // ひまわり
      [[-4.1, -6.7, 0.72], [-3.0, -7.15, 0.52], [4.1, -6.75, 0.72], [-4.35, -2.0, 0.46], [4.35, 0.8, 0.46], [-4.35, 4.2, 0.42], [4.15, 6.8, 0.66], [-4.25, 7.0, 0.50], [0.5, 7.55, 0.46], [1.4, 8.2, 0.36]].forEach(([x, z, r], k) => {
        for (let j = 0; j < 3; j++) put(S.leaf, x + (rand(k, j) - 0.5) * r * 2.0, 0.60, z + (rand(k, j + 3) - 0.5) * r * 1.6, r * 0.62, r * 0.62, rand(k, j + 6) * 6.28, 0x4a9a2a);
        put(S.sun, x, 0.66, z, r, r, rand(k, 9) * 6.28);
      });
    } else if (i === 3) {                              // 木かげ: 上と横に枝の葉
      for (let k = 0; k < 46; k++) {
        const top = k < 26, x = top ? -4.6 + rand(k, 1) * 9.2 : (k % 2 ? 4.5 : -4.5) + (rand(k, 2) - 0.5) * 0.5, z = top ? -7.25 + (rand(k, 3) - 0.5) * 0.9 : -6 + rand(k, 4) * 12.6;
        const r = top ? 0.34 + 0.22 * rand(k, 5) : 0.20 + 0.14 * rand(k, 5);
        put(S.leaf, x, 0.60 + rand(k, 7) * 0.1, z, r * 0.8, r, rand(k, 6) * 6.28, [0x2a6a20, 0x3c8a2a, 0x58a838, 0x1e5220][k % 4]);
      }
    } else if (i === 4) {                              // 井戸: ふちに小さな葉
      for (let k = 0; k < 12; k++) put(S.leaf, (k % 2 ? 4.3 : -4.3) + (rand(k, 1) - 0.5) * 0.3, 0.62, -6 + k * 1.1, 0.16, 0.19, rand(k, 2) * 6.28, 0x4a8a30);
    } else if (i === 5) {                              // そうめん: 笹
      for (let k = 0; k < 26; k++) {
        const x = k % 2 ? 4.3 : -4.3, z = -7.0 + (k >> 1) * 1.15;
        put(S.leaf, x + (rand(k, 1) - 0.5) * 0.3, 0.62, z, 0.10, 0.52, (k % 2 ? 0.9 : -0.9) + (rand(k, 2) - 0.5), k % 3 ? 0x5a9a30 : 0x84b848);
      }
    } else if (i === 6) {                              // あじさい
      [[-4.1, -6.7, 0.75], [-3.0, -7.15, 0.52], [4.1, -6.75, 0.68], [4.2, 6.85, 0.62], [-4.2, 7.0, 0.55], [0.7, 7.65, 0.44]].forEach(([x, z, r], k) => {
        for (let j = 0; j < 4; j++) put(S.leaf, x + (rand(k, j) - 0.5) * r * 2.1, 0.60, z + (rand(k, j + 4) - 0.5) * r * 1.6, r * 0.55, r * 0.66, rand(k, j + 8) * 6.28, 0x2f7a34);
        put(S.hydrangea, x, 0.66, z, r, r, k * 1.3, [0x6a8aee, 0xa87ae0, 0x50a8e8][k % 3]);
      });
    }
    deco.end();
  }

  let cur = -1, stones = null, clock = 0, sway = 0, bounce = 0, lit = 0, shown = false;
  const level = [0, 0, 0, 0, 0], pop = [0, 0, 0, 0, 0], falls = [];
  function setDay(i) {
    cur = i;
    const d = DAY[i];
    U.uDV.value = i; U.uFloor.value.set(d.floor); U.uWater.value.set(d.water); U.uRimA.value.set(d.rim); U.uRimB.value.set(d.edge);
    rims[0].visible = !d.round; rims[1].visible = d.round; waterU.uRound.value = d.round ? 1.15 : 0.05;
    dress(i);
  }

  return {
    under, above,
    get shown() { return shown; },
    /** 底の色の明るさ(0..1。ポイの紙の濃さを決めるのに使う) */
    glare() { const h = DAY[Math.max(0, cur)].floor; return (0.3 * (h >> 16) + 0.6 * ((h >> 8) & 255) + 0.1 * (h & 255)) / 255; },
    bake(renderer) {
      const i = Math.max(0, cur);
      if (baked === i) return;
      baked = i;
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); renderer.render(bakeScene, bakeCam); renderer.setRenderTarget(prev);
    },
    setStones(list) { stones = list; },          // すいかは毎こま動くので、並びをそのまま持つ
    setPads(list) {
      const n = Math.min(6, list?.length ?? 0);
      for (let i = 0; i < n; i++) floorU.uPads.value[i].set(list[i].x, list[i].z, list[i].r);
      floorU.uPadN.value = n;
    },
    setLanterns(n) { const t = Math.max(0, Math.min(5, n | 0)); for (let i = lit; i < t; i++) pop[i] = 1; lit = t; },
    sway(k) { sway = Math.max(0, Math.min(1, k)); },
    beat(k) { bounce = Math.max(bounce, k); },
    /** 水風船を落とす。落ちたら onBurst(x, z, 色) */
    balloon(x, z) { if (falls.length < 6) falls.push({ x, z, t: 0, color: BALLOON[(Math.random() * BALLOON.length) | 0] }); },
    update(dt, dayIndex, onBurst) {
      shown = dayIndex >= 0;
      under.visible = above.visible = shown;
      if (!shown) { falls.length = 0; return; }
      if (dayIndex !== cur) setDay(dayIndex);
      clock += dt; bounce = Math.max(0, bounce - dt * 2.5);
      const flow = stones;
      const sn = cur === 4 && flow?.length ? Math.min(2, flow.length) : 0;
      floorU.uStoneN.value = sn;
      if (cur !== 3) floorU.uPadN.value = 0;
      for (let i = 0; i < sn; i++) floorU.uStones.value[i].set(flow[i].x, flow[i].z, flow[i].r);

      live.begin();
      // すいか: 水に浮いて、ゆっくり回る
      for (let i = 0; i < sn; i++) {
        const s = flow[i], bob = Math.sin(clock * 1.4 + i * 2) * 0.02;
        live.put(S.glow, s.x + 0.1, 0.02, s.z + 0.16, s.r * 1.45, s.r * 1.45, 0, 0x04283a, 0.55);
        live.put(S.melon, s.x, 0.05 + bob, s.z, s.r * 1.08, s.r * 1.08, clock * (i ? -0.16 : 0.2) + i * 2);
      }
      // 風鈴(提灯の代わり)。ともると色づいて大きく揺れ、光る
      for (let i = 0; i < 5; i++) {
        const want = i < lit ? 1 : 0;
        level[i] += Math.sign(want - level[i]) * Math.min(Math.abs(want - level[i]), dt * 5);
        pop[i] = Math.max(0, pop[i] - dt * 1.4);
        const on = level[i], fl = pop[i] * pop[i];
        const sw = Math.sin(clock * 1.7 + i * 1.9) * (0.05 + 0.10 * on) + (sway * Math.sin(clock * 7 + i * 0.9) + bounce * 0.6 * Math.sin(clock * 15 + i) + fl * Math.sin(clock * 18)) * 0.42;
        const x = (i - 2) * GAP, z = -7.72, k = 1 + bounce * 0.07 + fl * 0.3;
        const hang = (len, a) => [x + Math.sin(a) * len, z - 0.66 + Math.cos(a) * len];       // 吊り元を中心に振る
        const [bx, bz] = hang(0.66, -sw), [tx, tz] = hang(1.28, -sw * 1.9 - Math.sin(clock * 2.6 + i) * 0.12);
        if (on > 0.01) live.put(S.glow, bx, 0.60, bz, 0.95 * k, 0.95 * k, 0, CHIME[i], on * (0.55 + 0.45 * fl), 0.55);
        live.put(S.tan, tx, 0.62, tz, 0.34, 0.40, sw * 1.9, on > 0.5 ? CHIME[i] : 0xf4f6f0);
        live.put(S.chime, bx, 0.66, bz, 0.52 * k, 0.52 * k, sw, 0xffffff, 1 - on * 0.85);
        if (on > 0.01) live.put(S.lit, bx, 0.67, bz, 0.52 * k, 0.52 * k, sw, CHIME[i], on);
        if (fl > 0.02) live.put(S.glow, bx, 0.69, bz, 0.5 + fl, 0.5 + fl, 0, 0xffffff, fl * 0.8, 1);
      }
      // 赤とんぼ(夕焼け): 奥の空と器の横を行き来する
      if (cur === 7) for (let i = 0; i < 4; i++) {
        const a = clock * (0.23 + i * 0.045) + i * 1.9;
        const x = Math.sin(a) * 4.0, z = i < 3 ? -6.9 + Math.sin(a * 2.3 + i) * 0.7 : 7.4 + Math.sin(a * 2.0) * 0.4;
        const dir = Math.atan2(Math.cos(a) * 4.0, -Math.cos(a * 2.3 + i) * 1.6);
        live.put(S.dragon, x, 0.9, z, 0.40, 0.40, dir, 0xffffff, 1);
      }
      // 水風船: 上から落ちて、はじける
      for (let i = falls.length - 1; i >= 0; i--) {
        const f = falls[i];
        f.t += dt / 0.42;
        if (f.t >= 1) { falls.splice(i, 1); onBurst?.(f.x, f.z, f.color); continue; }
        const h = 1 - f.t * f.t;
        live.put(S.glow, f.x + h * 0.5, 0.03, f.z + h * 0.7, 0.5 - h * 0.18, 0.5 - h * 0.18, 0, 0x04283a, 0.5 * f.t);
        live.put(S.balloon, f.x, 0.3 + h * 1.4, f.z - h * 2.4, 0.36 + h * 0.16, (0.36 + h * 0.16) * (1 + f.t * 0.22), Math.sin(clock * 9) * 0.15, f.color);
      }
      live.end();
    },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}