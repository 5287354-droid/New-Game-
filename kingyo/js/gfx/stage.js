// 舞台: 水中を描く → 波を進める → 水面と器を描く → 仕上げ
import * as THREE from '../../vendor/three.min.js';
import { SHARED } from './shared.js';
import { createSim, createSurface } from './water.js';
import { createTub } from './tub.js';
import { createPoi, PAPER_TYPES, setPoiLook, GLARE } from './poi.js';
import { createHachi, KAZARI_IDS } from './hachi.js';
import { createYatai, createTownTrim, YATAI_IDS } from './yatai.js';
import { OWN } from './guest.js';
import { createDrops } from './fx.js';
import { createPost } from './post.js';
import { createDay } from './day.js';
import { createVenueState, VENUE_IDS } from './venue.js';
import { createParticles, P } from './particles.js';
import { createDecor } from './decor.js';
import { createActions } from './actions.js';
import { createItems } from './items.js';
import { createCaustics } from './caustics.js';
import { makeCreature } from './creatures/index.js';
import { SAKANA } from './look.js';

// のれんの紋: 丸の中に、ふくよかな体とひらひらの三つ尾の金魚(白い形だけ。色は布の側で付ける)
function goldfishCrest() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 11; g.beginPath(); g.arc(128, 128, 119, 0, Math.PI * 2); g.stroke();
  g.translate(128, 128); g.rotate(0.62);                     // 右上へ泳ぐ
  const path = (d) => { g.beginPath(); const p = new Path2D(d); g.fill(p); };
  const cut = (d, w) => { g.save(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = w; g.stroke(new Path2D(d)); g.restore(); };
  // 三つ尾: まん中と左右。付け根は細く、先は大きくひるがえる
  path('M -7 8 C -22 28 -70 26 -82 62 C -88 80 -80 92 -72 98 C -72 80 -58 76 -50 82 C -46 62 -22 56 -6 22 Z');
  path('M 7 8 C 22 28 70 22 84 52 C 92 70 88 84 80 92 C 78 74 66 70 56 76 C 52 58 24 52 6 22 Z');
  path('M -5 14 C -14 40 -34 62 -24 100 C -16 92 -6 90 0 104 C 4 86 16 82 28 92 C 30 62 14 40 5 14 Z');
  cut('M -10 24 C -28 44 -54 48 -66 76', 4); cut('M 10 24 C 28 42 56 42 70 68', 4); cut('M -1 28 C -6 50 -10 66 -8 82', 4);
  // 胸びれ
  path('M -30 -34 C -50 -34 -64 -20 -66 0 C -52 -8 -40 -8 -30 -10 Z');
  path('M 30 -34 C 50 -34 64 -20 66 0 C 52 -8 40 -8 30 -10 Z');
  // 体: 丸くふくらんだ腹から、尾の付け根へきゅっと細く
  path('M 0 -96 C 20 -96 30 -80 30 -66 C 46 -48 44 -14 24 4 C 14 12 9 20 8 30 L -8 30 C -9 20 -14 12 -24 4 C -44 -14 -46 -48 -30 -66 C -30 -80 -20 -96 0 -96 Z');
  // 目(大きく外へ)
  g.beginPath(); g.arc(-27, -70, 13, 0, Math.PI * 2); g.arc(27, -70, 13, 0, Math.PI * 2); g.fill();
  g.save(); g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(-28, -71, 6, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(28, -71, 6, 0, Math.PI * 2); g.fill(); g.restore();
  // 背びれの筋と、うろこ
  cut('M 0 -54 C 4 -34 3 -14 0 4', 5);
  cut('M -26 -40 Q -18 -30 -10 -40', 3.5); cut('M 10 -40 Q 18 -30 26 -40', 3.5); cut('M -22 -18 Q -15 -9 -8 -18', 3.5); cut('M 8 -18 Q 15 -9 22 -18', 3.5);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}

export { VENUE_IDS, KAZARI_IDS };
const FOV = 28, TILT = 12 * Math.PI / 180, NEAR = 10, FAR = 120;
const POI_COLOR = { real: 0xff4f74, print: 0xd8432a, candy: 0x2f9be0 };
const QUALITY = {
  high: { dpr: 2, samples: 2, under: 0.75, sim: 192, taps: 1, bloom: true },
  mid: { dpr: 1.5, samples: 2, under: 0.66, sim: 128, taps: 1, bloom: true },
  low: { dpr: 1, samples: 0, under: 0.75, sim: 96, taps: 0, bloom: false },
};
const MOODS = ['yuudachi', 'hirune', 'gassho', 'mikoshi', 'mangetsu'];
const rand = (a, b) => a + Math.random() * (b - a);

export function createStage(canvas, theme, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
  let Q = QUALITY[opts.quality] ?? QUALITY.high;
  // ポイの透けときらめきの段階(0 控えめ / 1 ほどよい / 2 たっぷり)。ユーザーが選んだのは 0。?poi= で切り替えられる
  setPoiLook(Number(new URLSearchParams(globalThis.location?.search ?? '').get('poi') ?? 0));

  const scene = new THREE.Scene();        // 水中(呼ぶ側の生き物もここ)
  const above = new THREE.Scene();        // 水面と、水より上の物
  const camera = new THREE.PerspectiveCamera(FOV, 0.45, NEAR, FAR);
  const clearCol = new THREE.Color(theme.water.deep);

  // 生き物が three の灯りを使う場合のため
  for (const s of [scene, above]) {
    const key = new THREE.DirectionalLight(theme.key.color, theme.key.power * 2);
    key.position.set(...theme.key.dir);
    const rim = new THREE.DirectionalLight(theme.rim.color, theme.rim.power * 2);
    rim.position.set(-0.6, 0.4, 0.7);
    s.add(key, rim, new THREE.HemisphereLight(theme.ambient.sky, theme.ambient.ground, 1.6));
  }

  const venue = createVenueState();
  const fxU = {
    uRain: { value: 0 }, uFlash: { value: 0 }, uSun: { value: 0 }, uFrog: { value: 0 }, uMiko: { value: 0 }, uFull: { value: 0 },
    uBeatAge: { value: 9 }, uBeatPow: { value: 0 },
    uFw: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uFwC: { value: [0, 1, 2].map(() => new THREE.Color()) },
  };
  let sim = createSim(renderer, Q.sim);
  const surface = createSurface(theme, SHARED, venue, fxU);
  const tub = createTub(theme, SHARED, { get texture() { return sim.texture; } }, venue);
  const poiObj = createPoi(theme, SHARED, opts.poiColor ?? POI_COLOR[theme.style], { camera });
  const drops = createDrops(theme);
  const post = createPost(renderer, theme);
  const particles = createParticles(SHARED, venue);
  const decor = createDecor(theme, SHARED, venue, tub.uniforms, particles);
  const caustics = theme.style === 'real' ? createCaustics(renderer, SHARED) : null;
  const causU = { value: null };
  const hachi = createHachi(SHARED, causU);
  const inHachi = () => venue.uniforms.uVB.value === 8;
  // 屋台通り: 自分の場面とカメラを持つ別の見え方。初めて要る時に組む
  let yatai = null, onYatai = false, kifu = 0;
  const getYatai = () => {
    if (!yatai) { yatai = createYatai(theme); yatai.resize(width, height, height * renderer.getPixelRatio()); yatai.setStage(kifu); }
    return yatai;
  };
  // 寄進の段が題名と水槽のまわりにも少しずつ出る(手前の台の上)
  let trim = null, trimFw = 4;
  // 置き場は画面の側が知らせる(札・懐・お題の無い所)。小物は横 1 列に並べ直して、その枠に収める
  let trimBox = null;
  const TRIM_AT = [[-0.05, 10.4], [-0.65, 8.45], [-0.42, 8.35], [-0.73, 8.25], [1.0, 8.6]];   // 提灯の列、風車、太鼓、鳥居、山車
  function buildTrim() {
    trim = createTownTrim(); above.add(trim.group);
    trim.group.children.forEach((m, i) => m.position.set(TRIM_AT[i][0], TRIM_AT[i][1], 0));
  }
  function setTrim(n) {
    if (!trim && n > 0) buildTrim();
    trim?.set(n);
  }
  const tP = new THREE.Vector3(), tQ = new THREE.Vector3();
  const onFloor = (px, py, out) => { ray.setFromCamera(ndc.set(px / width * 2 - 1, -(py / height * 2 - 1)), camera); return ray.ray.intersectPlane(plane, out); };
  function placeTrim() {
    const r = trimBox, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    if (!onFloor(cx, cy, tP) || !onFloor(cx + 100, cy, tQ)) return;
    const unit = Math.abs(tQ.x - tP.x) / 100, k = Math.min(r.w / 3.8, r.h / 1.75) * unit;   // 並びは幅 3.8・高さ 1.75
    trim.group.scale.setScalar(k);
    trim.group.position.set(tP.x - 0.05 * k, 0.02, tP.z + 0.25 * k);
  }
  // 昼の縁日の器と水(昼の場の間だけ見える)
  const day = createDay(SHARED, { surface: surface.uniforms, tub: tub.uniforms });
  const DAY_CLOTH = { left: 0x58b4dc, right: 0x86b4ec, back: 0xf6f4ea };     // 客の袖は昼の浴衣の色
  function dressGuest(g) {
    g.arm.traverse((o) => {
      const u = o.material?.uniforms;
      if (!u?.uKind || !(u.uKind.value > 0.5)) return;
      o.material.userData.night ??= u.uColor.value.getHex();
      u.uColor.value.setHex(venue.day ? DAY_CLOTH[g.from] : o.material.userData.night);
    });
  }

  // 夜店の小物: 手前右に、紙のちがう 3 本を 1 本ずつ立てかける。いまの 1 本が大きく前に出る
  const spares = [];
  let paperNow = 'nami', paperList = [...PAPER_TYPES];
  const spareGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; void main(){ float d = length(vUv-0.5)*2.0; float a = max(1.0-d,0.0);
      gl_FragColor = vec4(vec3(1.0,0.66,0.28)*a*a*0.55, 0.0); }`,
  }));
  spareGlow.renderOrder = -6; spareGlow.position.y = -0.2;
  if (theme.style === 'real') {
    PAPER_TYPES.forEach((id, i) => {
      const sp = createPoi(theme, SHARED, opts.poiColor ?? POI_COLOR.real, { plain: true });
      sp.reseed(9 + i * 5.3); sp.setPaper(id); sp.setPlain(0.25); sp.set({ x: 0, z: 0, depth: 0.65 });
      const holder = new THREE.Group();
      holder.add(sp.top);
      spares.push({ id, sp, holder });
    });
  }
  function layoutSpares() {
    spares.forEach((s, i) => {
      const on = s.id === paperNow, x = 2.08 + i * 0.72;
      s.holder.visible = paperList.includes(s.id);
      s.holder.scale.setScalar(on ? 0.56 : 0.40);
      s.holder.position.set(x, on ? 0.30 : 0.02, on ? 8.12 : 8.48);
      s.holder.rotation.y = 0.30 - i * 0.14;
      s.sp.setDim(on ? 1.06 : 0.66);
      if (on) spareGlow.position.set(x, -0.2, 8.12);
    });
    spareGlow.visible = spares.length > 0;
  }
  layoutSpares();

  // 場の替わりののれん: 画面いっぱいの布が右から左へ通る。画面の座標で描くので、どの場でも同じに見える
  const curtainU = { uX: { value: 2 }, uPhase: { value: 0 }, uAsp: { value: 0.45 }, uDay: { value: 0 }, uColor: { value: new THREE.Color(0x1f3a6e) }, uCrest: { value: goldfishCrest() } };
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: curtainU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform float uX, uPhase, uAsp, uDay; uniform vec3 uColor; uniform sampler2D uCrest; varying vec2 vUv;
      void main(){
        float y = vUv.y, down = 1.0 - y;
        // 布は下ほど大きく波打ち、進む向きに遅れてなびく
        float wave = sin(y*7.0 + uPhase*14.0)*0.022 + sin(y*17.0 - uPhase*23.0)*0.007;
        float x = vUv.x - uX - wave*(0.4 + down) - 0.09*down*down;
        const float W = 1.60;                       // 布の幅(画面の幅を 1 として)
        float ax = 0.004;
        float body = smoothstep(-ax, ax, x) * (1.0 - smoothstep(W - ax, W + ax, x));
        float shade = (1.0 - smoothstep(0.0, 0.10, -x)) * step(x, 0.0) + (1.0 - smoothstep(0.0, 0.10, x - W)) * step(W, x);
        if(body < 0.001 && shade < 0.001) discard;
        // 縦のひだ
        float fx = x*13.0 + sin(y*3.0 + uPhase*9.0)*0.9*down;
        float fold = sin(fx)*0.65 + sin(fx*2.3 + 1.7)*0.35;
        vec3 base = mix(uColor, vec3(0.82, 0.86, 0.84), uDay);      // 昼の柄は白地
        vec3 c = base * (0.92 + 0.24*fold*(0.35 + 0.65*down)*(1.0 - 0.6*uDay));
        c += vec3(1.0, 0.82, 0.55) * pow(max(fold, 0.0), 2.5) * 0.022;
        // 織りの目
        c *= 0.96 + 0.08*fract(sin(dot(floor(vec2(x*260.0, y*560.0)), vec2(12.9, 78.2)))*43758.5);
        // 裾の青海波と、白い帯
        vec2 g = vec2(x*uAsp, y)*26.0; g.x += step(1.0, mod(g.y, 2.0))*0.5;
        float d = length(vec2(fract(g.x) - 0.5, fract(g.y)*0.5))*2.0;
        float ring = smoothstep(0.55, 0.9, 0.5 + 0.5*cos(d*18.85)) * step(d, 1.0);
        vec3 ivory = vec3(0.93, 0.88, 0.76) * (0.90 + 0.14*fold);
        vec3 wink = mix(ivory, uColor, uDay);
        c = mix(c, wink, ring*mix(0.42, 0.85, uDay)*(1.0 - smoothstep(0.13, 0.19, y)));
        c = mix(c, wink, (1.0 - smoothstep(0.0025, 0.004, abs(y - 0.20)))*0.8);
        if(uDay > 0.5){                   // 朝顔: 青と紫の花と葉を散らす
          vec2 ag = vec2((x - 0.02)*uAsp, y)*9.0; vec2 ai = floor(ag);
          float h = fract(sin(dot(ai, vec2(41.3, 17.9)))*4321.7);
          vec2 q = fract(ag) - 0.5 - (vec2(fract(h*7.1), fract(h*13.7)) - 0.5)*0.35;
          float r = length(q), an = atan(q.y, q.x) + h*6.0;
          float area = step(0.26, y)*step(y, 0.91)*step(0.42, h)*(1.0 - step(0.52, y)*step(y, 0.88));
          float lf = (1.0 - smoothstep(0.17, 0.20, length((q - vec2(0.22, -0.16))*vec2(1.0, 1.5))))*area;
          c = mix(c, vec3(0.10, 0.34, 0.08)*(0.9 + 0.2*fold), lf);
          float fl = (1.0 - smoothstep(0.0, 0.02, r - 0.25 - 0.015*cos(an*5.0)))*area;
          vec3 petal = h > 0.72 ? vec3(0.24, 0.10, 0.52) : vec3(0.04, 0.20, 0.66);
          float star = pow(abs(cos(an*2.5)), 14.0)*(1.0 - smoothstep(0.05, 0.22, r));
          c = mix(c, mix(petal, vec3(0.92), max(star, 1.0 - smoothstep(0.05, 0.09, r))), fl);
        }
        // 紋: 丸に三つ尾の金魚
        for(int i=0;i<2;i++){
          vec2 q = vec2((x - (0.60 + float(i)*0.40))*uAsp, y - 0.70)/0.180 + 0.5;
          if(q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) c = mix(c, mix(ivory, vec3(0.74, 0.04, 0.015), uDay), texture2D(uCrest, q).a*0.95);
        }
        // 4 枚の布の割れ目: 下の方がゆれて開き、奥の布がのぞく(向こうは透かさない)
        float id = floor(x/0.4 + 0.5);
        if(id > 0.5 && id < 3.5){
          float low = smoothstep(0.62, 0.02, y);
          float dx = x - id*0.4 - sin(uPhase*11.0 + id*1.7 + y*3.0)*0.018*low;
          float open = low*(0.020 + 0.016*sin(uPhase*14.0 + id*2.3));
          c *= 1.0 - 0.38*exp(-pow((dx - open - 0.012)/0.020, 2.0))*smoothstep(0.90, 0.55, y);     // 手前の布が落とす影
          c *= 1.0 + 0.30*exp(-pow((dx + open + 0.006)/0.006, 2.0))*smoothstep(0.92, 0.60, y);     // 布の縁
          float gap = (1.0 - smoothstep(open - 0.002, open + 0.002, abs(dx))) * step(0.001, open);
          c = mix(c, base*(mix(0.20, 0.62, uDay) + 0.22*smoothstep(-open, open, dx)), gap);
        }
        // 上の竹の棒と、通し紐
        float rod = smoothstep(0.952, 0.955, y);
        float loop = step(fract(x*6.0), 0.22) * smoothstep(0.925, 0.928, y);
        c = mix(c, uColor*0.55, loop);
        float roll = (y - 0.955)/0.045;
        c = mix(c, vec3(0.46, 0.33, 0.13)*(0.40 + 0.95*max(1.0 - pow((roll - 0.55)*1.9, 2.0), 0.0)), rod*step(0.955, y));
        gl_FragColor = vec4(mix(vec3(0.0), c, body), max(body, shade*0.45));
      }`,
  }));
  curtain.renderOrder = 1000; curtain.frustumCulled = false; curtain.visible = false;
  above.add(curtain);
  let warn = 0;

  // 自分のポイの輪は、神輿や葉の下に入っても必ず見えるように、上からもう一度うすく描く
  const ghostMat = new THREE.MeshBasicMaterial({ color: opts.poiColor ?? POI_COLOR[theme.style], transparent: true, opacity: 0.8, depthTest: false, depthWrite: false });
  const ghost = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.05, 8, 80).rotateX(Math.PI / 2), ghostMat);
  ghost.renderOrder = 30; ghost.visible = false;
  const hv = new THREE.Vector3();
  // 紙の上を泳ぐ魚: 影を紙に落とし、重さと重心を数える。上げる時は、その魚を紙で受けて一緒に運ぶ
  const fv = new THREE.Vector3(), fd = new THREE.Vector3(), onPaper = [];
  const pool = Array.from({ length: 24 }, () => ({ c: null, x: 0, z: 0, sx: 0, sz: 0, dx: 0, dz: 0, half: 1, d: 0, len: 0 }));
  const carried = new Map();      // model → {x, z(紙の座標), h, t}
  const dropped = [];             // 紙から外れて、本来の所へ戻る途中 {c, from, t}
  let prevDepth = 0, carryOn = false, upT = 0, dripT = 0, wasUp = true;
  // 当たりの点と同じ「見た目の体の中心」: 原点から頭の向きへ c.mid(世界の長さ。模型を作る側が入れる。無ければ原点)
  const center = (c, out) => {
    const m = (c.mid ?? 0) * c.group.scale.x, h = c.group.rotation.y;
    return out.set(c.group.position.x + Math.sin(h) * m, c.group.position.y, c.group.position.z + Math.cos(h) * m);
  };
  const fc = new THREE.Vector3();
  function paperFish() {
    onPaper.length = 0;
    const s = poiObj.state, y = poiObj.y, g = poiObj.under, L = theme.key.dir;
    if (!s.visible || y > -0.6 || carryOn || poiObj.tearing) return;      // 水に沈んでいる時だけ
    g.updateMatrixWorld(true);
    const cam = camera.position;
    for (const [c, m] of creatures) {
      const p = center(c, fc);
      if (m.flying || p.y < y - 0.1 || p.y > 0.1 || Math.abs(p.x - s.x) > 2.4 || Math.abs(p.z - s.z) > 2.4 || onPaper.length >= pool.length) continue;
      const f = pool[onPaper.length];
      // 目から見て紙のどこに重なるか
      fv.copy(p).sub(cam).multiplyScalar((cam.y - y) / (cam.y - p.y)).add(cam);
      g.worldToLocal(fv).multiplyScalar(1 / 0.95);
      f.x = fv.x; f.z = fv.z; f.d = Math.hypot(fv.x, fv.z); f.c = c; f.len = m.len * c.group.scale.x;
      if (f.d > 1.5) continue;
      f.grip = c.grip ?? 0;
      // 影: 灯りの向きにそって紙の面まで
      const k = Math.max(0, p.y - y) / L[1] * 0.8, h = c.group.rotation.y;
      fv.set(p.x - L[0] * k, y, p.z - L[2] * k);
      g.worldToLocal(fv).multiplyScalar(1 / 0.95);
      f.sx = fv.x; f.sz = fv.z;
      fd.set(p.x - L[0] * k + Math.sin(h) * 0.5, y, p.z - L[2] * k + Math.cos(h) * 0.5);
      g.worldToLocal(fd).multiplyScalar(1 / 0.95);
      const l = Math.hypot(fd.x - f.sx, fd.z - f.sz) || 1;
      f.dx = (fd.x - f.sx) / l; f.dz = (fd.z - f.sz) / l;
      f.half = f.len * 0.46 / (0.95 * g.scale.x);
      onPaper.push(f);
    }
    onPaper.sort((a, b) => a.d - b.d);
  }
  const onHit = (f) => f.d <= 0.90 + (f.grip ?? 0) / 0.95;   // core の当たり((0.85 + grip)R)と同じ範囲(紙の座標 = R/0.95)
  /** 乗っている魚をポイに付ける。list を渡さなければ、紙の当たりの範囲の魚 */
  function carry(list) {
    const g = poiObj.under;
    g.updateMatrixWorld(true);
    const models = list ?? onPaper.filter(onHit).map((f) => f.c);
    for (const c of models) {
      if (!creatures.has(c) || carried.has(c)) continue;
      const p = c.group.position, cam = camera.position, y = poiObj.y;
      const onto = (v) => g.worldToLocal(v.sub(cam).multiplyScalar((cam.y - y) / (cam.y - p.y)).add(cam));
      onto(center(c, fc)); onto(fv.copy(p));
      // 紙の内側へ寄せるのは体の中心で測る(原点は中心からのずれを保つ)
      const r = Math.hypot(fc.x, fc.z);
      if (r > 0.72) { fv.x -= fc.x * (1 - 0.72 / r); fv.z -= fc.z * (1 - 0.72 / r); }
      carried.set(c, { x: fv.x, z: fv.z, t: 0, ph: Math.random() * 6.28, set: null, live: false });
    }
    carryOn = carried.size > 0;
  }
  function release(only) {
    const h = poiObj.tearing ? poiObj.holeAt : null;           // 破れた時は、穴を通って落ちる
    const via = h ? poiObj.paperPoint(h.x, h.z, 0.1) : null;
    for (const [c, o] of carried) {
      if (only && !only(o)) continue;
      carried.delete(c);
      const m = creatures.get(c); if (m && !m.flying) dropped.push({ c, from: c.group.position.clone(), via, t: 0, pitch: c.group.rotation.x, dir: Math.random() < 0.7 ? 1 : -1 });
    }
    carryOn = carried.size > 0; if (!carryOn) upT = 0;
  }
  // 呼ぶ側が位置を入れた後、描く前に上書きする
  function moveCarried(dt) {
    const s = poiObj.state, y = poiObj.y, g = poiObj.top;
    const falling = s.depth < prevDepth - 0.004 && prevDepth > 0.55 && s.visible;
    if (falling && !carryOn && !(s.broken > 0)) carry();
    if (poiObj.tearing && poiObj.tearAge > 0.46 && carried.size) release();                  // 破れた: 穴からするりと落ちる
    if (carried.size) {
      g.updateMatrixWorld(true);
      upT = s.depth < 0.1 ? upT + dt : 0;
      // 呼ぶ側が位置を入れ続けている子(すくえていない子)は 0.3 秒で下ろす。
      // 位置を入れなくなった子は、桶へ飛び立つ(flyToBowl)まで紙に乗せておく
      if (!s.visible || s.depth > prevDepth + 0.02 || upT > 1.6) release();
      else if (upT > 0.3 && !(poiObj.tearing && poiObj.tearAge <= 0.46)) release((o) => o.live || !o.set);
      for (const [c, o] of carried) {
        const m = creatures.get(c);
        if (!m || m.flying) { carried.delete(c); continue; }
        o.t += dt;
        const p = c.group.position, lift = y + 0.16;
        if (o.set && p.distanceToSquared(o.set) > 1e-6) o.live = true;
        if (lift < p.y) continue;                        // 紙がまだ届いていない
        const flop = Math.min(1, Math.max(0, y + 0.1) * 3);          // 水から出たら紙の上ではねる
        fv.set(o.x, 0, o.z); g.localToWorld(fv);
        p.set(fv.x, lift + Math.abs(Math.sin(o.t * 19 + o.ph)) * 0.16 * flop, fv.z);
        c.group.rotation.y += Math.sin(o.t * 27 + o.ph) * 0.45 * flop;
        (o.set ??= new THREE.Vector3()).copy(p);
      }
      carryOn = carried.size > 0;
    }
    for (let i = dropped.length - 1; i >= 0; i--) {
      const d = dropped[i], p = d.c.group.position;
      d.t += dt / (d.via ? 0.40 : 0.28);
      // 穴からは頭(ときどき尾)を先に、するりと
      d.c.group.rotation.x = d.t < 1 && d.via ? d.pitch + d.dir * 1.15 * Math.sin(Math.min(1, d.t) * Math.PI) : d.pitch;
      if (d.t >= 1 || !creatures.has(d.c)) { if (d.via && creatures.has(d.c)) { drops.burst(d.via.x, d.via.z, 0.05, 0.3, null, 0.05, 0.6); sim.add(d.via.x, d.via.z, 0.35, -0.007); } dropped.splice(i, 1); continue; }
      if (d.via && d.t < 0.45) { p.lerpVectors(d.from, d.via, d.t / 0.45); continue; }
      const a = d.via || d.from, t = d.via ? (d.t - 0.45) / 0.55 : d.t;
      p.set(a.x + (p.x - a.x) * t, a.y + (p.y - a.y) * t * t, a.z + (p.z - a.z) * t);
    }
    // 水面を切る: ざっと
    const up = y > 0;
    if (up && !wasUp && s.visible) { drops.burst(s.x, s.z, carryOn ? 0.35 : 0.15, 1.0, null, 0.05, 0.55); sim.add(s.x, s.z, -1.0, 0.008); sim.add(s.x, s.z, 0.6, -0.008); }
    wasUp = up;
    prevDepth = s.depth;
    // 飛び立った子が紙の下にすけないように、飛んでいる間も「乗せている」扱い
    let flyingFish = false;
    for (const m of creatures.values()) if (m.flying) { flyingFish = true; break; }
    poiObj.setCarrying(carryOn || flyingFish);
  }
  // 重さと重心、破れた紙のしずく
  function poiLoad(dt) {
    paperFish();
    poiObj.setFish(onPaper);
    let n = 0, x = 0, z = 0, top = 0;
    for (const f of onPaper) if (onHit(f)) { const w = f.len * f.len * 0.55 + 0.12; n += w; if (w > top) { top = w; x = f.x; z = f.z; } }
    if (!carryOn && !poiObj.tearing) poiObj.setLoad(n, x, z);        // 穴はいちばん重い魚の真下
    else if (poiObj.tearing) poiObj.setLoad(0);
    poiObj.update();
    for (const g of guests) g.update();
    dripT -= dt;
    if (poiObj.tearing && poiObj.tearAge > 0.45 && poiObj.tearAge < 2.0 && poiObj.state.visible && poiObj.y > 0 && dripT <= 0) {
      dripT = 0.07 + Math.random() * 0.12;
      const d = poiObj.dripPoint(), g = poiObj.top;
      if (d) { g.updateMatrixWorld(true); fv.set(d.x * 0.95, d.y * 0.95 - 0.03, d.z * 0.95); g.localToWorld(fv); drops.drip(fv.x, fv.y, fv.z); }
    }
  }
  // 生き物の体の長さ(模型の胴の奥行き)。群れの子は形を持たないので小さめの決め打ち
  function bodyLength(c) {
    let len = 0;
    c.group.traverse((o) => {
      if (!o.isMesh || o.renderOrder !== 0 || o.geometry.type === 'PlaneGeometry') return;
      o.geometry.boundingBox || o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      len = Math.max(len, (b.max.z - b.min.z) * (o.parent === c.group ? o.scale.z : o.parent.scale.z * o.scale.z));
    });
    return len || 0.55;
  }
  function updateOwnPoi() {
    const s = poiObj.state, g = poiObj.top;
    const miko = mood.mikoshi > 0.01;
    ghost.visible = s.visible && (miko || decor.padsOver(s.x, s.z));
    // 水の中のポイは魚の下なので、輪の写しは水の上の物(葉・神輿)の上にだけ描く
    if (ghost.visible) { ghost.position.copy(g.position); ghost.quaternion.copy(g.quaternion); ghost.scale.copy(g.scale); }
    decor.hole.set(0, 0, 0);
    OWN.value.set(0, 0, 0);
    if (!s.visible) return;
    const W = post.target.width, H = post.target.height;
    const oy = Math.max(poiObj.y, -0.255);
    hv.set(s.x, oy, s.z).project(camera);
    const x = (hv.x * 0.5 + 0.5) * W, y = (hv.y * 0.5 + 0.5) * H;
    hv.set(s.x + 1.2, oy, s.z).project(camera);
    const r = Math.abs((hv.x * 0.5 + 0.5) * W - x) / 1.2;
    OWN.value.set(x, y, r * (1 + Math.max(0, poiObj.y) * 0.09));
    if (miko) decor.hole.set(x, y, r * 1.2);
  }

  poiObj.carry = carry;       // 乗った魚をポイに付けて運ぶ: poi.carry([creature, ...])。呼ばなくても自動で付く
  scene.add(...tub.under, poiObj.under, hachi.under, day.under);
  above.add(ghost, surface.mesh, ...tub.top, poiObj.top, drops.points, particles.mesh, decor.group, decor.miko, spareGlow, hachi.above, day.above, ...spares.map((s) => s.holder));

  let underRT = null;
  const creatures = new Map();
  const guests = new Set();
  let width = 1, height = 1, acc = 0, disposed = false, moon = 0, time = 0;
  const moodTo = Object.fromEntries(MOODS.map((m) => [m, 0])), mood = { ...moodTo };
  let flashAt = -1, frogSpawned = false, confettiT = 0, lanternSway = 0;

  function resize(w, h) {
    width = Math.max(1, w); height = Math.max(1, h);
    const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr ?? 2, Q.dpr);
    renderer.setPixelRatio(dpr); renderer.setSize(width, height, false);
    const W = Math.round(width * dpr), H = Math.round(height * dpr);
    const us = dpr < 1.5 && Q.dpr > 1 ? 1 : Q.under;
    const uw = Math.max(2, Math.round(W * us)), uh = Math.max(2, Math.round(H * us));
    yatai?.resize(width, height, H);
    underRT?.depthTexture?.dispose(); underRT?.dispose();
    underRT = new THREE.WebGLRenderTarget(uw, uh, { depthTexture: new THREE.DepthTexture(uw, uh, THREE.UnsignedIntType) });
    underRT.texture.colorSpace = THREE.SRGBColorSpace;
    // 水面が「まわりに生き物がいるか」を読むための縮小版(映りこみをよけ、底との明るさの差を付ける)
    underRT.texture.generateMipmaps = true; underRT.texture.minFilter = THREE.LinearMipmapNearestFilter;
    post.setQuality(Q.samples, Q.bloom);
    post.resize(W, H, width, height);
    // 構図: 縦長では水槽が幅いっぱい、手前の内ふちが上から 81%
    const aspect = width / height;
    const visH = Math.max(8.72 / aspect, 18.4);
    const dist = visH / (2 * Math.tan(FOV * Math.PI / 360));
    camera.aspect = aspect; camera.updateProjectionMatrix();
    const want = 1 - 2 * (visH > 18.41 ? 0.805 : 0.825);
    let tz = 2;
    const v = new THREE.Vector3();
    const place = () => { camera.position.set(0, dist * Math.cos(TILT), tz + dist * Math.sin(TILT)); camera.lookAt(0, 0, tz); camera.updateMatrixWorld(); };
    for (let i = 0; i < 8; i++) {
      place();
      v.set(0, 0, 6.5).project(camera);
      tz += (want - v.y) * visH * 0.5;       // 目標より上に写るときは注視点を奥へ
    }
    place();
    // 水中は水槽の写る四角だけ描く
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (const x of [-4.2, 4.2]) for (const z of [-6.7, 6.7]) for (const y of [0.2, -2]) {
      v.set(x, y, z).project(camera);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    const sx = Math.max(0, Math.floor((x0 * 0.5 + 0.5) * uw) - 4), sy = Math.max(0, Math.floor((y0 * 0.5 + 0.5) * uh) - 4);
    underRT.scissor.set(sx, sy, Math.min(uw, Math.ceil((x1 * 0.5 + 0.5) * uw) + 4) - sx, Math.min(uh, Math.ceil((y1 * 0.5 + 0.5) * uh) + 4) - sy);
    underRT.scissorTest = true;
    surface.uniforms.uRes.value.set(W, H);
    surface.uniforms.uVis.value.set(visH * aspect, visH);
    surface.uniforms.uNearFar.value.set(NEAR, FAR);
    surface.uniforms.uTaps.value = Q.taps;
    tub.uniforms.uTexel.value.set(1 / sim.size[0], 1 / sim.size[1]);
    drops.material.uniforms.uPx.value = H / visH;
  }

  const ripple = (x, z, power = 0.3) => sim.add(x, z, 0.16 + power * 0.2, -0.016 - power * 0.055);
  function splash(x, z, power = 0.6, color) {
    sim.add(x, z, -0.95, 0.012 + power * 0.032);
    sim.add(x, z, 0.5, -0.025 - power * 0.065);
    for (let i = 0; i < 5; i++) sim.add(x + rand(-1.1, 1.1), z + rand(-1.1, 1.1), 0.2, -0.02 * power);
    drops.burst(x, z, power, 0.9, color);
  }

  // ポイの動きから波を作る
  const tracks = new Map();
  function poiForces(obj, dt) {
    const s = obj.state, y = obj.y;
    let p = tracks.get(obj);
    if (!p) tracks.set(obj, p = { x: s.x, z: s.z, y, trail: 0 });
    const dx = s.x - p.x, dz = s.z - p.z, dist = Math.hypot(dx, dz), speed = dist / Math.max(dt, 1e-3);
    let moved = 0;
    if (s.visible) {
      if ((p.y > 0) !== (y > 0)) sim.add(s.x, s.z, -1.0, y > 0 ? 0.020 : -0.022);
      if (y <= 0.05) {
        p.trail += dist;
        if (speed > 0.25 && p.trail > 0.1) {
          p.trail = 0;
          const k = Math.min(1, speed / 6), ux = dx / dist, uz = dz / dist;
          for (const a of [-0.9, 0, 0.9]) {
            const c = Math.cos(a), n = Math.sin(a);
            sim.add(s.x + (ux * c - uz * n), s.z + (ux * n + uz * c), 0.34, 0.004 + k * 0.014);
          }
          sim.add(s.x - ux, s.z - uz, 0.25, -0.006 - k * 0.012);
        }
      }
      moved = speed;
    }
    p.x = s.x; p.z = s.z; p.y = y;
    return moved;
  }

  function creatureForces(dt) {
    for (const [c, m] of creatures) {
      if (m.flying) continue;
      const g = c.group, p = g.position;
      const host = p.y > 0.03 ? above : scene;       // 跳ねたら水の上の側で描く
      if (g.parent !== host) host.add(g);
      const sp = m.init ? Math.hypot(p.x - m.x, p.z - m.z) / Math.max(dt, 1e-3) : 0;
      m.cool -= dt;
      // ポイに乗っている・こぼれている魚は、水面をまたいでも大きなしぶきを立てない(ポイの側で水を切る)
      if (carried.has(c) || dropped.some((d) => d.c === c)) { m.x = p.x; m.y = p.y; m.z = p.z; m.init = true; continue; }
      if (m.init && (m.y > 0) !== (p.y > 0)) splash(p.x, p.z, 0.25);
      else if (p.y > -0.6 && sp > 1.6 && m.cool <= 0) { ripple(p.x, p.z, Math.min(0.5, sp * 0.07)); m.cool = 0.16; }
      m.x = p.x; m.y = p.y; m.z = p.z; m.init = true;
    }
  }

  // 影と光の点は「主役」の alpha を変えない(水面が底と生き物を見分けるのに使う)
  function keepAlpha(obj) {
    obj?.traverse((o) => {
      const m = o.material;
      if (m?.uniforms?.uCausPow) m.uniforms.uCausPow.value = 0;       // 光の網は底だけ(設計 29 章)
      if (!m || !m.transparent || !(o.renderOrder < 0)) return;
      const additive = m.blending === THREE.AdditiveBlending;
      m.blending = THREE.CustomBlending;
      m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
      m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    });
  }

  function updatePoiShadow() {
    const s = poiObj.state, y = poiObj.y, L = theme.key.dir;
    const k = (y + 2) / L[1];
    tub.uniforms.uPoi.value.set(s.x - L[0] * k * 0.6, s.z - L[2] * k * 0.6, s.visible ? 0.30 * (1 - s.broken * 0.7) * (1 - s.wet * 0.5) : 0, 0.10 + Math.max(0, y) * 0.2);
    const up = Math.max(0, Math.min(1, y / 0.5));
    surface.uniforms.uCalm.value.set(s.x, s.z, s.visible ? (poiObj.tearing ? 1.32 : y < 0.15 ? 1 : 0) : 0);
    const gs = [...guests];
    surface.uniforms.uCalmG.value.forEach((v, i) => {
      const g = gs[i];
      if (g) v.set(g.state.x, g.state.z, g.state.visible && g.y < 0.15 ? 1 : 0); else v.z = 0;
    });
    // 影は手前左へ大きくずらして、高さが分かるようにする
    surface.uniforms.uPoi.value.set(s.x - Math.max(0, y) * 0.75, s.z + Math.max(0, y) * 0.65, s.visible ? 0.44 * up * (1 - s.broken * 0.6) : 0, 0.08 + Math.max(0, y) * 0.14);
  }

  const handles = new Set();
  let guestHands = 1;
  function makeGuest(color, from) {
    const g = createPoi(theme, SHARED, color, { hand: true, from });
    g.reseed(rand(0, 40)); g.set({ depth: 0 });
    g.from = from; dressGuest(g);
    scene.add(g.under); above.add(g.top, g.arm); guests.add(g);
    return g;
  }
  function dropGuest(g) { g.under.removeFromParent(); g.top.removeFromParent(); g.arm.removeFromParent(); guests.delete(g); tracks.delete(g); g.dispose(); }

  const actions = createActions({
    creatures, above, poi: poiObj, particles, drops, splash, ripple,
    remove: (c) => api.removeCreature(c),
  });

  // 仕掛けの絵とポイの水の跡
  const items = createItems({
    particles, ripple, splash, gold: (...a) => actions.fx.gold(...a), isDay: () => venue.day,
    balloon: (x, z) => day.balloon(x, z),
    firework: (x, z, color) => {
      const slot = fxU.uFw.value.reduce((a, v, i, l) => ((v.w <= 0 ? 9 : v.z) > (l[a].w <= 0 ? 9 : l[a].z) ? i : a), 0);
      fxU.uFw.value[slot].set(x, z, 0, 1.15); fxU.uFwC.value[slot].set(color);
    },
  });

  function updateMoods(dt, poiSpeed) {
    for (const m of MOODS) mood[m] += Math.sign(moodTo[m] - mood[m]) * Math.min(Math.abs(moodTo[m] - mood[m]), dt * 2.0);
    const real = theme.style === 'real';
    fxU.uRain.value = mood.yuudachi; fxU.uSun.value = mood.hirune; fxU.uFrog.value = mood.gassho;
    fxU.uMiko.value = mood.mikoshi; fxU.uFull.value = mood.mangetsu;
    fxU.uBeatAge.value += dt;
    // 雨
    if (mood.yuudachi > 0.05) for (let i = 0; i < 2; i++) if (Math.random() < mood.yuudachi * dt * 30) sim.add(rand(-3.8, 3.8), rand(-6.3, 6.3), 0.09, -0.016);
    // 稲光は 1 回(2 度またたく)
    let flash = 0;
    if (flashAt >= 0) {
      const t = time - flashAt;
      if (t > 0) flash = Math.exp(-t * 14) + (t > 0.16 ? Math.exp(-(t - 0.16) * 7) * 0.8 : 0);
      if (t > 1.2) flashAt = -1;
    }
    fxU.uFlash.value = flash;
    // かえるの合唱: 葉の輪
    if (moodTo.gassho > 0 && !frogSpawned && real) {
      frogSpawned = true;
      for (const [cx, cz] of [[-1.8, -2], [1.6, 0.8], [-1.2, 3], [1.2, -3.2]]) for (let i = 0; i < 7; i++) {
        const a = i / 7 * 6.283 + cx;
        particles.add({ group: 'frog', shape: P.LEAF, x: cx + Math.sin(a) * 1.05, z: cz + Math.cos(a) * 1.05, sx: rand(0.17, 0.27), sy: rand(0.17, 0.27), rot: rand(0, 6.28), vr: rand(-0.25, 0.25), color: i % 2 ? 0x2f7a20 : 0x4c9a28, sway: 0.04 });
      }
    } else if (moodTo.gassho === 0 && frogSpawned) { frogSpawned = false; particles.fadeOut('frog'); }
    // 神輿の紙吹雪
    confettiT -= dt;
    if (moodTo.mikoshi > 0 && confettiT <= 0) {
      confettiT = 0.05;
      const cols = [0xe83018, 0xffc030, 0xfff0d8, 0xff6a80, 0xffd860];
      for (let i = 0; i < 3; i++) particles.add({ group: 'miko', shape: P.CONFETTI, x: rand(-3.9, 3.9), y: rand(1.5, 3), z: rand(-6.2, 6), vx: rand(-0.4, 0.4), vy: rand(-0.2, 0.2), vz: rand(0, 0.5), gravity: 1.6, drag: 1.3, sx: 0.085, sy: 0.055, rot: rand(0, 6.28), vr: rand(-7, 7), color: cols[(Math.random() * 5) | 0], life: rand(2.6, 4.2) });
    }
    // 満月: ポイの跡に光の粉
    if (mood.mangetsu > 0.3 && poiObj.state.visible) {
      if (Math.random() < dt * (10 + Math.min(poiSpeed, 6) * 14)) actions.fx.gold(poiObj.state.x, poiObj.state.z, 2, 1.1);
    }
  }

  function updateFireworks(dt) {
    const f = tub.uniforms.uFlash.value.setRGB(0, 0, 0);
    for (let i = 0; i < 3; i++) {
      const v = fxU.uFw.value[i];
      if (v.w <= 0) continue;
      v.z += dt;
      if (v.z > 2.2) { v.w = 0; continue; }
      const k = Math.exp(-v.z * 4) * 0.35 * v.w, c = fxU.uFwC.value[i];
      f.r += c.r * k; f.g += c.g * k; f.b += c.b * k;
    }
  }

  // 水風船がはじけた: しぶきと虹の輪
  function burst(x, z, color) {
    const slot = fxU.uFw.value.reduce((a, v, i, l) => ((v.w <= 0 ? 9 : v.z) > (l[a].w <= 0 ? 9 : l[a].z) ? i : a), 0);
    fxU.uFw.value[slot].set(x, z, 0, 1); fxU.uFwC.value[slot].set(color);
    splash(x, z, 0.8, color);
  }

  function step(dt) {
    SHARED.uTime.value += dt; time += dt;
    if (onYatai) { yatai.update(dt); return; }
    if (venue.update(dt)) {
      const front = venue.front;                        // 大波が水も押す
      if (Math.abs(front) < 6.4) for (let i = 0; i < 6; i++) sim.add(-3.4 + i * 1.35 + rand(-0.3, 0.3), front + rand(-0.2, 0.2), 0.45, 0.022);
    }
    moveCarried(dt);
    poiLoad(dt);
    const speed = poiForces(poiObj, dt);
    for (const g of guests) poiForces(g, dt);
    creatureForces(dt);
    actions.update(dt);
    updateMoods(dt, speed);
    updateFireworks(dt);
    decor.update(dt, mood.mikoshi, scene, keepAlpha);
    items.update(dt);
    if (trim) {
      trim.group.visible = !!trimBox && !inHachi() && !venue.day;
      if (trim.group.visible) placeTrim();
      trim.update(time);
      if (kifu >= 5 && !venue.day && !inHachi() && (trimFw -= dt) <= 0) {      // 段 5: ときどき遠花火が水に映る
        trimFw = rand(7, 12);
        const slot = fxU.uFw.value.reduce((a, v, i, l) => ((v.w <= 0 ? 9 : v.z) > (l[a].w <= 0 ? 9 : l[a].z) ? i : a), 0);
        fxU.uFw.value[slot].set(rand(-2.5, 2.5), rand(-5.2, -3.5), 0, 0.55); fxU.uFwC.value[slot].set([0xff6040, 0xffc040, 0x60b0ff, 0xff70b0][(Math.random() * 4) | 0]);
      }
    }
    if (poiObj.state.visible && !inHachi()) items.trail(dt, poiObj.kind, poiObj.state.x, poiObj.state.z, speed, poiObj.state.depth > 0.05);
    particles.update(dt);
    drops.update(dt, (x, z) => { if (Math.random() < 0.5) sim.add(x, z, 0.12, -0.012); });
    acc = Math.min(acc + dt, 0.1);
    while (acc >= 1 / 60) { sim.step(); acc -= 1 / 60; }
    tub.sway(Math.max(lanternSway, mood.mikoshi, warn));
    day.sway(Math.max(lanternSway, mood.mikoshi, warn));
    { const h = venue.uniforms.uVFloor.value[venue.index].getHex(); const l = (0.3*(h >> 16) + 0.6*((h >> 8) & 255) + 0.1*(h & 255))/255; GLARE.value = Math.max(0, Math.min(1, (l - 0.4)/0.35)); }
    tub.update(dt);
    day.update(dt, venue.day ? venue.index : -1, burst);
    surface.mesh.visible = !venue.day;
    post.setDay(venue.day);
    if (venue.day) GLARE.value = Math.max(0, Math.min(1, (day.glare() - 0.4) / 0.35));
    surface.uniforms.uLit.value = tub.uniforms.uLit.value;
    const home = inHachi();
    hachi.show(home);
    if (spares.length && spares[0].sp.kind !== poiObj.kind) spares.forEach((s) => s.sp.setKind(poiObj.kind));
    spares.forEach((s) => { s.holder.visible = !home && paperList.includes(s.id); });
    spareGlow.visible = !home && !venue.day && spares.length > 0;
    surface.uniforms.uMoon.value = home ? (hachi.kazari.includes('tsukiishi') ? 3 : 0) : moon;
  }

  function draw() {
    if (onYatai) {
      post.setDay(false);
      renderer.setRenderTarget(post.target);
      renderer.setClearColor(0x04040c, 1); renderer.clear();
      renderer.render(yatai.scene, yatai.camera);
      post.render(SHARED.uTime.value % 100);
      return;
    }
    updatePoiShadow();
    updateOwnPoi();
    surface.uniforms.tWave.value = sim.texture;
    tub.uniforms.tWave.value = sim.texture;
    tub.bake(renderer);
    if (venue.day) day.bake(renderer);
    if (caustics) {
      const u = venue.uniforms;
      caustics.render(u.uVA.value === 3 || u.uVB.value === 3);
      tub.uniforms.tCaus.value = surface.uniforms.tCaus.value = causU.value = caustics.texture;
    }
    surface.select();
    renderer.setRenderTarget(underRT);
    renderer.setClearColor(clearCol, 0); renderer.clear();
    renderer.render(scene, camera);
    surface.uniforms.tUnder.value = underRT.texture;
    surface.uniforms.tDepth.value = underRT.depthTexture;
    renderer.setRenderTarget(post.target);
    renderer.setClearColor(clearCol, 1); renderer.clear();
    renderer.render(above, camera);
    post.render(SHARED.uTime.value % 100);
    surface.warm(renderer, camera, above, post.target);
  }

  // ---- 始めの温め ----
  // 組み立て(シェーダー)は素材の種類ごとに 1 回。題名の水槽に見える物だけを先に作り、
  // 残り(客・鉢・神輿・群れ・破れ紙など)は題名を出した後で、1 こまに 1 つずつ作る。
  // 作るたびに 1 画素だけ描いて、初めて使う時の引っかかりも先に済ませる
  const WARM_LAYER = 31;
  for (const s of [scene, above]) s.traverse((o) => { if (o.isLight) o.layers.enable(WARM_LAYER); });
  let warming = null, resting = null, rested = false, hurried = false, progress = 0;
  // 屋台通りの支度は夜の支度の後。遊んでいる間(held)は止めて待つ
  let townWarming = null, townDone = false, held = false, own = new Set();
  const gated = [];
  const gate = () => (held && !hurried && !disposed ? new Promise((r) => gated.push(r)) : Promise.resolve());
  const openGate = () => gated.splice(0).forEach((r) => r());
  const listeners = new Set();
  const warmModels = [];       // 生き物や客のプログラムは、素材を持っている間は消えないので、捨てずに持っておく
  const built = new Set();
  const report = (k) => { progress = Math.max(progress, k); listeners.forEach((f) => f(progress)); };
  const idle = () => new Promise((r) => { const go = () => setTimeout(r, 0); if (!hurried) requestAnimationFrame(go); setTimeout(go, hurried ? 0 : 120); });
  // 端末が「できた」を返さなくても、画面は先へ進める
  const soon = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 6000))]);
  const parallel = () => renderer.extensions.has('KHR_parallel_shader_compile');
  function listJobs(root, target, visibleOnly, skip) {
    const out = [];
    const walk = (o, shown) => {
      if (skip?.(o)) return;
      const v = shown && o.visible, m = o.material;
      if (m && (!visibleOnly || v)) {
        const key = (target === underRT ? 'u' : 'a') + (m.vertexShader ? m.vertexShader + m.fragmentShader + JSON.stringify(m.defines) : m.type) + [m.transparent, m.side, m.blending, !!o.isInstancedMesh];
        if (!built.has(key)) { built.add(key); out.push({ o, root, target }); }
      }
      for (const c of o.children) walk(c, v);
    };
    walk(root, true);
    return out;
  }
  async function compileJob({ o, root, target }) {
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    // 並列で組めない端末で compileAsync を使うと、できていても次のこまを待たされる
    const p = parallel() ? renderer.compileAsync(o, camera, root) : void renderer.compile(o, camera, root);
    renderer.setRenderTarget(prev);
    if (p) await soon(p);
  }
  function touch({ o, root, target }) {
    if (disposed) return;
    const chain = [];
    for (let n = o; n && n !== root; n = n.parent) { chain.push([n, n.visible]); n.visible = true; }
    const culled = o.frustumCulled, prev = renderer.getRenderTarget();
    o.frustumCulled = false; o.layers.enable(WARM_LAYER); camera.layers.set(WARM_LAYER);
    target.scissor.set(0, 0, 1, 1); target.scissorTest = true;
    renderer.setRenderTarget(target);
    renderer.render(root, camera);
    target.scissorTest = false;
    renderer.setRenderTarget(prev);
    camera.layers.set(0); o.layers.disable(WARM_LAYER); o.frustumCulled = culled;
    for (const [n, v] of chain) n.visible = v;
  }
  async function build(jobs, from, to, pausable) {
    // 並列で組める端末は、まとめて頼んでから 1 つずつ確かめる(途中で止める支度は、1 つずつ頼む)
    const all = parallel() && !pausable ? jobs.map(compileJob) : null;
    for (let i = 0; i < jobs.length && !disposed; i++) {
      if (pausable) await gate();
      const had = renderer.info.programs.length;
      await (all ? all[i] : compileJob(jobs[i]));
      if (pausable) await gate();
      touch(jobs[i]);
      report(from + (to - from) * (i + 1) / jobs.length);
      // 新しく組んだ時だけ 1 こま譲る(あるプログラムを使い回すだけの仕事は続けて片づける)
      if (all || renderer.info.programs.length > had) await idle();
    }
  }
  // 見本の素材にもプログラムを持たせる(同じ種類を先に別の物で作っていても)。
  // 持たせないと、遊んでいた客や魚を捨てた時にプログラムも消えて、夜に作り直しになる
  const hold = (o, root, target) => compileJob({ o, root, target });
  function sample(kind, parent) {
    const c = makeCreature(kind, theme, { seed: 1, size: 1, style: SAKANA }), hold = new THREE.Group();
    hold.add(c.group); c.update(0, {});
    keepAlpha(c.group); if (c.shadow) { hold.add(c.shadow); keepAlpha(c.shadow); }
    parent.add(hold); warmModels.push(c);
    return hold;
  }
  async function runWarmup() {
    try {
      report(0.05); await idle();
      const fish = sample('wakin', scene);
      await build([...listJobs(scene, underRT, true), ...listJobs(above, post.target, true)], 0.05, 0.8);
      await hold(fish, scene, underRT);
      scene.remove(fish);
      if (!disposed) draw();                     // 床の焼き付け、波、にじみ、仕上げ
    } catch (e) {
      console.warn('warmup', e);      // 失敗しても遊べる(初めて使う時に作られる)
    }
    report(1);
  }
  async function runRest() {
    await (warming ??= runWarmup());
    const temp = [];
    try {
      for (const kind of ['wakin', 'medaka', 'kani', 'kogani', 'onibi']) {      // 群れは透ける物と透けない物で別のプログラム
        temp.push(sample(kind, scene));
        temp.push(sample(kind, above));          // 桶へ飛ぶ時は水の上で描く
      }
      decor.crabFor(scene, keepAlpha);
      day.bake(renderer);                     // 昼の底を焼くプログラムも先に作る
      // となりの客の見本(舞台の客には数えない)
      for (const from of ['left', 'right', 'back']) {
        const g = createPoi(theme, SHARED, 0x40c060, { hand: true, from }), under = new THREE.Group(), top = new THREE.Group();
        under.add(g.under); top.add(g.top, g.arm); scene.add(under); above.add(top);
        temp.push(under, top); warmModels.push(g);
      }
      for (const h of temp) h.visible = false;
      const rare = (o) => o.userData.rare != null && !own.has(o.userData.rare);     // 持っていないすみか・飾りは後で
      await build([...listJobs(scene, underRT, false, rare), ...listJobs(above, post.target, false, rare)], 1, 1);
      for (const h of temp) await hold(h, h.parent, h.parent === scene ? underRT : post.target);
    } catch (e) {
      console.warn('warmup', e);
    }
    for (const h of temp) h.removeFromParent();
    rested = true;
    hurried = false;                       // 待っていた人の分は済んだ。残りはまた間を空けて
  }
  // 屋台通りと、持っていないすみかの分(初めて開く時に引っかからないように)
  async function runTown() {
    await (resting ??= runRest());
    await idle();                          // 夜に出られるようになったことを、先に画面へ返す
    try {
      await gate();
      await build([...listJobs(scene, underRT, false), ...listJobs(above, post.target, false)], 1, 1, true);
      await gate();
      const y = getYatai();
      await y.ready;
      if (!disposed) {
        await gate();
        const was = y.stage;
        y.setStage(6);
        const jobs = listJobs(y.scene, post.target, false);
        y.setStage(was);
        await build(jobs, 1, 1, true);
        // 水槽のまわりの品(光の当たり方は屋台と同じ素材。水槽の場面で 1 度描いておく)
        if (!trim) { buildTrim(); trim.set(kifu); }
        const made = [];
        trim.group.traverse((o) => { if (o.material) made.push({ o, root: above, target: post.target }); });
        await build(made.slice(0, 1), 1, 1, true);
        if (!onYatai) y.release();
      }
    } catch (e) {
      console.warn('warmup', e);
    }
    townDone = true;
    hurried = false;
  }

  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();

  const api = {
    scene, camera, renderer, poi: poiObj, fx: actions.fx, splash, ripple, resize,
    addCreature(c) {
      creatures.set(c, { x: 0, y: 0, z: 0, cool: 0, init: false, flying: false, len: bodyLength(c) });
      scene.add(c.group); if (c.shadow) scene.add(c.shadow);
      keepAlpha(c.group); keepAlpha(c.shadow);
    },
    removeCreature(c) {
      creatures.delete(c);
      c.group.removeFromParent(); c.shadow?.removeFromParent();
    },
    /** となりの客のポイと手。from: 'left'|'right'|'back'(人はこれで決まる)。返り値の set() は poi.set と同じ。
     *  0.8 倍・少し暗いのは自動。setAlpha(k) で薄くできる */
    addPoi({ color = 0x40c060, from = 'left' } = {}) {
      const main = makeGuest(color, from);
      const extra = [];      // setGuestHands で増えた手
      let alpha = 1;
      const all = () => [main, ...extra];
      const follow = () => extra.forEach((g, i) => {
        const s = main.state, off = i === 0 ? -2.1 : 2.1;
        g.set({ ...s, x: s.x + off, z: s.z + 0.7 + Math.sin(time * 2 + i * 2.4) * 0.4 });
      });
      const handle = {
        from, state: main.state, set(o) { main.set(o); follow(); }, get y() { return main.y; },
        setAlpha(k) { alpha = k; all().forEach((g) => g.setAlpha(k)); },
        hands(n) {
          while (extra.length < n - 1) { const g = makeGuest(color, from); g.setAlpha(alpha); extra.push(g); }
          while (extra.length > n - 1) dropGuest(extra.pop());
          follow();
        },
        remove() { all().forEach(dropGuest); extra.length = 0; handles.delete(handle); },
      };
      handles.add(handle);
      if (from === 'back') handle.hands(guestHands);
      return handle;
    },
    /** 狐面の子(奥の客)の手の数 1〜3。増えた手は元の手に付いて動く(addPoi を何度も呼ぶ代わり) */
    setGuestHands(n) {
      guestHands = Math.max(1, Math.min(3, n | 0));
      for (const h of handles) if (h.from === 'back') h.hands(guestHands);
    },
    screenToTank(px, py) {
      ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2);
      ray.setFromCamera(ndc, camera); ray.ray.intersectPlane(plane, hit);
      return { x: hit.x, z: hit.z };
    },
    /** dt 秒進めて描く。{ draw:false } なら進めるだけ(撮影の早回し用) */
    render(dt = 1 / 60, o) {
      if (disposed) return;
      step(Math.min(dt, 0.1));
      if (o?.draw !== false) draw();
    },
    /** 題名の水槽に要る物を温める。onProgress(0..1) */
    warmup(onProgress) {
      warming ??= runWarmup();
      if (onProgress) { listeners.add(onProgress); onProgress(progress); }
      return warming.finally(() => listeners.delete(onProgress));
    },
    /** 残り(夜・鉢に要る物)を裏で 1 こまに 1 つずつ作る。hurry: 待っている人がいるので間を空けない */
    warmRest(hurry) {
      if (hurry && !rested) hurried = true;
      return (resting ??= runRest());
    },
    get warmed() { return rested; },
    /** 屋台通りの支度(夜の支度の後に続ける) */
    warmYatai(hurry) {
      if (hurry && !townDone) { hurried = true; openGate(); }
      return (townWarming ??= runTown());
    },
    get warmedYatai() { return townDone; },
    /** 遊んでいる間は、屋台通りの支度を止める */
    holdWarm(on) { held = !!on; if (!held) openGate(); },
    /** 持っているすみかと飾り。その分は夜の前に組む */
    setWarmOwn(ids) { own = new Set(ids); },
    /** 縁日: 'natsu' | 'yoimiya' | 'kawadoko' | 'yako'。提灯・台・映り込み・水の色が替わる(場とは独立) */
    setFestival(id) { venue.setFestival(id); tub.setFestival(venue.festivalIndex); },
    get festival() { return venue.festival; },
    /** 金魚鉢の飾り: ['mizukusa','biidama','hashi','tourou','suzu','tsukiishi'] の中から */
    setKazari(ids) { hachi.setKazari(ids); },
    /** 仕掛け: state.item をそのまま毎フレーム渡す(無い時は null)。始まりと終わりは舞台が見分ける */
    setItem(it) { items.setItem(it); },
    /** ポイの見た目 'momo'..'niji'(stage.poi.set の skin でも同じ)。手前右の立てかけも同じ柄になる */
    setPoiKind(id) { poiObj.setKind(id); spares.forEach((s) => s.sp.setKind(id)); },
    /** 寄進の段 0..6。屋台通りと、題名・水槽のまわりに出る */
    setKifu(n) {
      kifu = Math.max(0, Math.min(6, n | 0));
      yatai?.setStage(kifu, onYatai && kifu > yatai.stage);        // 通りを見ている時に上がったら、立ち上がる演出
      setTrim(kifu);
    },
    get kifu() { return kifu; },
    /** 水槽のまわりの小物の置き場(画面の px の {x,y,w,h})。null で出さない */
    setTrimBox(r) { trimBox = r; },
    /** 屋台通り(setVenue('yatai') の時)。u: 0(左の端)..1(右の端) */
    setYataiX(u, instant) { getYatai().setX(u, instant); },
    get yataiX() { return yatai?.x ?? 0; },
    get yatai() { return yatai; },
    /** 指の横の動き 1px あたりの setYataiX の量 */
    get yataiDrag() { return yatai?.dragScale ?? 0; },
    /** さわった所の店: 'shikake'|'poi'|'sodate'|'fuda'、なければ null(px,py は canvas の左上からの CSS px) */
    yataiAt(px, py) { return onYatai ? yatai.at(px, py) : null; },
    /** 店へ寄る。null で通りへ戻る。縦長では屋台が画面の上半分に来る(下は品書きの場所) */
    focusYatai(id, instant) { const y = getYatai(); if (id && YATAI_IDS.includes(id)) y.setX(y.xOf(id)); y.focus(id, instant); },
    yataiSpots() { return onYatai ? yatai.spots() : []; },
    /** 金魚鉢の形(setVenue('hachi') の時): 中心 x,z・水面の半径 r・泳げる半径 swim と深さ */
    get hachi() { return hachi.shape; },
    /** 金魚のすみか: 'hachi' | 'oobachi' | 'ike' */
    setSumika(id) { hachi.setSumika(id); venue.uniforms.uPond.value.set(...hachi.shape.pond); },
    setVenue(id, o) {
      if (id === 'yatai') {
        const y = getYatai();
        if (!onYatai) { onYatai = true; y.focus(null); y.resize(width, height, height * renderer.getPixelRatio()); }
        return;
      }
      if (onYatai) { onYatai = false; yatai.release(); }
      const was = venue.day;
      venue.set(id, !!o?.instant); decor.syncVenue();
      if (venue.day !== was) for (const g of guests) dressGuest(g);
    },
    get venue() { return onYatai ? 'yatai' : venue.id; },
    /** id: yuudachi/hirune/gassho/mikoshi は入れ替わり、mangetsu は重なる。null で全部消す */
    setMood(id, k = 1) {
      const v = Math.max(0, Math.min(1, k));
      if (id == null) { for (const m of MOODS) moodTo[m] = 0; return; }
      if (!(id in moodTo)) return;
      if (id !== 'mangetsu') for (const m of MOODS) if (m !== 'mangetsu' && m !== id) moodTo[m] = 0;
      if (id === 'yuudachi' && v > 0 && moodTo.yuudachi === 0) flashAt = time + 1.4;
      if (id === 'mangetsu' && v > 0 && moodTo.mangetsu === 0) moon = 3;
      moodTo[id] = v;
    },
    beat(strength = 1) {
      fxU.uBeatAge.value = 0; fxU.uBeatPow.value = strength;
      tub.beat(strength); decor.beat(strength); day.beat(strength);
      if (mood.gassho > 0.2) for (const [x, z] of [[-1.8, -2], [1.6, 0.8], [-1.2, 3], [1.2, -3.2]]) sim.add(x, z, 0.35, -0.05 * strength);
      if (mood.mikoshi > 0.2) sim.add(0, 0.2, -1.6, 0.05 * strength);
    },
    firework(x = rand(-2.5, 2.5), z = rand(-4, 3), color = 0xff8040) {
      if (venue.day) { day.balloon(x, z); return; }       // 昼は水風船
      const slot = fxU.uFw.value.reduce((a, v, i, l) => ((v.w <= 0 ? 9 : v.z) > (l[a].w <= 0 ? 9 : l[a].z) ? i : a), 0);
      if (venue.uniforms.uFest.value === 3) color = [0x3a86ff, 0x60e0ff, 0x8a6cff, 0x40ffd0][(Math.random() * 4) | 0];   // 夜行は青い花火
      fxU.uFw.value[slot].set(x, z, 0, 1); fxU.uFwC.value[slot].set(color);
    },
    /** 紙: 'nami' | 'atsu' | 'usu'。手元のポイと、手前右の立てかけが替わる */
    setPaper(id) { if (!PAPER_TYPES.includes(id)) return; paperNow = id; poiObj.setPaper(id); layoutSpares(); },
    get paper() { return paperNow; },
    /** 立てかけに並べる紙(はじめの夜は ['nami'] だけ、など) */
    setPoiLook,
    setPaperChoices(list) { paperList = PAPER_TYPES.filter((id) => list.includes(id) || id === paperNow); layoutSpares(); },
    /** 立てかけの画面上の位置(CSS px、canvas の左上が 0)。[{id, x, y(輪の中心), r(輪の半径), rect:{x,y,w,h}(柄まで含む押せる四角), selected}] */
    paperSpots() {
      return spares.filter((s) => s.holder.visible).map((s) => {
        s.holder.updateMatrixWorld(true);
        const at = (x, z) => { hv.set(x, 0, z); s.sp.top.localToWorld(hv).project(camera); return { x: (hv.x * 0.5 + 0.5) * width, y: (0.5 - hv.y * 0.5) * height }; };
        const c = at(0, 0), e = at(1, 0), tip = at(0, 3.08);
        const r = Math.hypot(e.x - c.x, e.y - c.y);
        const w = 0.72 * r / s.holder.scale.x / s.sp.top.scale.x;       // となりと重ならない幅
        return { id: s.id, x: c.x, y: c.y, r, rect: { x: c.x - w / 2, y: c.y - r - 6, w, h: tip.y - c.y + r + 12 }, selected: s.id === paperNow };
      });
    },
    lanternSway(k) { lanternSway = k; },
    /** 場の替わりののれん。k: 0(右の外)→1(左へ抜けた)。0.4〜0.6 は画面全体が隠れる(ここで場を替える)。color: 布の色 */
    curtain(k, color) {
      const t = +k || 0;
      curtain.visible = t > 0.001 && t < 0.999;
      if (!curtain.visible) return;
      const ease = (v) => v*v*(3 - 2*v), mix = (a, b, v) => a + (b - a)*v;
      // 布の左の端の位置(画面の幅を 1 として)。0.4〜0.6 の間は画面をすっかり覆ったまま、ゆっくり進む
      curtainU.uX.value = t < 0.4 ? mix(1.06, -0.18, ease(t/0.4)*0.35 + (t/0.4)*0.65) : t < 0.6 ? mix(-0.18, -0.40, (t - 0.4)/0.2) : mix(-0.40, -1.82, (t - 0.6)/0.4*0.65 + ease((t - 0.6)/0.4)*0.35);
      curtainU.uPhase.value = t;
      curtainU.uDay.value = venue.day ? 1 : 0;
      curtainU.uAsp.value = width / height;
      if (color != null) curtainU.uColor.value.set(color);
    },
    /** 場が替わる前ぶれ(0〜1)。大きいほど提灯が大きくゆれる */
    setWarn(k) { warn = Math.max(0, Math.min(1, +k || 0)); },
    setPads(list) { decor.setPads(list); day.setPads(list); },
    setStones(list) { decor.setStones(list); day.setStones(list); },
    setMikoshi(o) { decor.setMikoshi(o); },
    setQuality(level) {
      if (!QUALITY[level]) return;
      Q = QUALITY[level];
      if (sim.size[0] !== Q.sim) { sim.dispose(); sim = createSim(renderer, Q.sim); }
      resize(width, height);
    },
    /** 0(なし)〜3(満月)。小数でよい。満月のさわぎの間もこの値で欠ける(さわぎが始まる時に 3 に戻る) */
    setMoon(phase) { moon = Math.max(0, Math.min(3, +phase || 0)); },
    setLanterns(n) { tub.setLanterns(n); day.setLanterns(n); },
    dispose() {
      disposed = true;
      for (const c of [...creatures.keys()]) this.removeCreature(c);
      for (const g of guests) g.dispose();
      openGate();
      for (const c of warmModels) c.dispose();
      sim.dispose(); surface.dispose(); tub.dispose(); poiObj.dispose(); spares.forEach((s) => s.sp.dispose()); spareGlow.geometry.dispose(); spareGlow.material.dispose(); drops.dispose(); post.dispose();
      particles.dispose(); decor.dispose(); day.dispose(); curtain.geometry.dispose(); curtain.material.dispose(); curtainU.uCrest.value.dispose(); hachi.dispose(); caustics?.dispose(); yatai?.dispose(); trim?.dispose(); ghost.geometry.dispose(); ghostMat.dispose();
      underRT?.depthTexture?.dispose(); underRT?.dispose(); renderer.dispose();
    },
  };

  resize(opts.width ?? canvas.clientWidth ?? 412, opts.height ?? canvas.clientHeight ?? 915);
  return api;
}
