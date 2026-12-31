// 金魚夜行の生き物。使い方は ../shared.js の取り決めのとおり。
// 呼ぶ側は、group の位置と向きを決めてから update() を呼ぶ(影はその時の位置に落ちる)。
// めだか・鬼火めだか・おたま・子ガニ・どじょうは群れ用: 同じ親(scene)にいる仲間をまとめて InstancedMesh で描く。
// 使い方は同じだが、消すときは必ず dispose() を呼ぶこと。
import * as THREE from '../../../vendor/three.min.js';
import { SHARED } from '../shared.js';
import { buildFish } from './fish.js';
import { buildKani, buildKame, buildKaeru, buildZari, buildKogani, buildMikoshi, buildEbi, buildAhiru, buildSora } from './others.js';
import { buildCuteFish, buildCuteCrab, buildCuteOther, centroid, tone, LOOKS, STYLES } from './cute.js';
import { VERT, BODY_FRAG, FIN_FRAG, OUTLINE_FRAG, SHADOW_VERT, SHADOW_FRAG, HALO_VERT, HALO_FRAG } from './shaders.js';

// pat: シェーダーの模様番号 / beat: [止まっているときの振り, 速さ 1 あたりの追加](Hz)
// amp: 体のくねり / k: 体にのる波の数 / ruffle: ひれのひらひら(leg のものは足の振り幅)
// size: 大きさの係数 / build: 形の作り方(無ければ魚の表) / halo: まわりの灯り / swarm: 群れで描く
const MOTION = {
  wakin:     { pat: 0, beat: [0.9, 1.25], amp: 1.0, k: 5.2, ruffle: 0.035, rays: 13 },
  demekin:   { pat: 1, beat: [0.7, 1.0], amp: 0.8, k: 4.2, ruffle: 0.075, rays: 14 },
  ryukin:    { pat: 2, beat: [0.7, 0.95], amp: 0.82, k: 4.0, ruffle: 0.11, rays: 17, size: 1.06 },
  shubunkin: { pat: 8, beat: [0.9, 1.2], amp: 1.0, k: 5.0, ruffle: 0.07, rays: 15 },
  ranchu:    { pat: 9, beat: [0.8, 1.1], amp: 0.55, k: 3.6, ruffle: 0.05, rays: 12 },
  chobi:     { pat: 10, beat: [0.7, 0.95], amp: 0.72, k: 4.0, ruffle: 0.07, rays: 20 },
  tosakin:   { pat: 11, beat: [0.65, 0.9], amp: 0.65, k: 3.8, ruffle: 0.09, rays: 26 },
  tsuki:     { pat: 3, beat: [0.8, 1.1], amp: 0.92, k: 4.8, ruffle: 0.065, rays: 15, halo: { color: 'gold', r: 1.05, a: 0.34, z: -0.1 } },
  medaka:    { pat: 4, beat: [1.4, 1.8], amp: 0.42, k: 3.8, ruffle: 0.008, rays: 8, size: 1.25, swarm: true },
  kani:      { pat: 5, beat: [0.45, 1.8], leg: true, ruffle: 0.075, build: buildKani, halo: { color: 'lantern', r: 0.95, a: 0.45, z: 0 } },
  kame:      { pat: 6, beat: [0.3, 0.85], leg: true, ruffle: 0.15, build: buildKame },
  namazu:    { pat: 7, beat: [0.45, 0.85], amp: 1.15, k: 6.6, ruffle: 0.025, rays: 14 },
  kaeru:     { pat: 12, beat: [0.35, 0.75], leg: true, kick: true, ruffle: 0.0, build: buildKaeru, size: 1.12 },
  haze:      { pat: 13, beat: [0.6, 1.5], amp: 0.7, k: 4.6, ruffle: 0.02, rays: 11 },
  upa:       { pat: 14, beat: [0.5, 0.9], amp: 0.7, k: 4.4, ruffle: 0.04, rays: 9 },
  zari:      { pat: 15, beat: [0.5, 1.5], leg: true, ruffle: 0.05, build: buildZari },
  otama:     { pat: 16, beat: [2.2, 2.0], amp: 1.5, k: 6.0, ruffle: 0.015, rays: 7, swarm: true },
  fuku:      { pat: 17, beat: [0.35, 0.85], leg: true, ruffle: 0.15, build: buildKame, halo: { color: 'gold', r: 1.5, a: 0.55, z: 0 } },
  nushi:     { pat: 18, detail: 'high', beat: [0.22, 0.32], amp: 0.85, k: 4.2, ruffle: 0.16, rays: 24, halo: { color: 'gold', r: 3.4, a: 0.16, z: 0 } },
  hakuko:    { pat: 22, beat: [0.75, 1.0], amp: 0.85, k: 4.4, ruffle: 0.055, rays: 15, halo: { color: 0xf4f8ff, r: 1.15, a: 0.16, z: -0.2 } },
  ayu:       { pat: 23, beat: [1.0, 1.5], amp: 0.9, k: 5.4, ruffle: 0.01, rays: 12 },
  ebi:       { pat: 24, beat: [0.8, 1.6], leg: true, ruffle: 0.035, build: buildEbi, curl: true },
  hone:      { pat: 25, beat: [0.6, 0.85], amp: 0.8, k: 4.0, ruffle: 0.13, rays: 16, halo: { color: 0x3a6cff, r: 1.25, a: 0.3, z: -0.15 } },
  onibi:     { pat: 26, beat: [1.6, 1.8], amp: 0.6, k: 4.2, ruffle: 0.035, rays: 6, size: 1.35, swarm: true, halo: { color: 0x3f7dff, r: 0.42, a: 0.55, z: -0.08 } },
  dojo:      { pat: 20, beat: [1.2, 1.6], amp: 1.45, k: 7.6, ruffle: 0.01, rays: 7, swarm: true },
  mikoshi:   { pat: 19, detail: 'high', beat: [0.7, 1.2], leg: true, ruffle: 0.13, build: buildMikoshi, halo: { color: 'lantern', r: 2.7, a: 0.3, z: 0 } },
  kogani:    { pat: 21, beat: [1.2, 2.2], leg: true, ruffle: 0.07, build: buildKogani, size: 0.82, swarm: true },
  // ---- 昼の縁日 ----
  hinata:    { pat: 27, beat: [0.8, 1.1], amp: 0.92, k: 4.8, ruffle: 0.06, rays: 15, halo: { color: 0xffa62a, r: 1.05, a: 0.24, z: -0.1 } },
  tancho:    { pat: 28, beat: [0.75, 1.05], amp: 0.85, k: 4.4, ruffle: 0.06, rays: 15 },
  seibun:    { pat: 29, beat: [0.7, 1.0], amp: 0.82, k: 4.2, ruffle: 0.08, rays: 16 },
  pinpon:    { pat: 30, beat: [1.1, 1.3], amp: 0.5, k: 3.6, ruffle: 0.025, rays: 9 },
  ahiru:     { pat: 31, beat: [0.3, 0.5], leg: true, ruffle: 0.0, build: buildAhiru, halo: { color: 0xffe27a, r: 1.0, a: 0.2, z: 0 } },
};
export const KINDS = Object.keys(MOTION);
// style: 'real'(いまの形)と、デフォルメの 3 案(全種で使える)
export { STYLES };
export const CUTE_KINDS = KINDS;
// 夜の主の 3 変化: makeCreature('nushi', theme, { variant })
// sora は昼の主(空くじら)。姿は別だが、長さと中心は錦鯉と同じ
export const NUSHI_VARIANTS = ['sanshoku', 'hakugin', 'ogon', 'ryu', 'sora'];
const NUSHI_HALO = { hakugin: 0xbcd4ff, ryu: 0x7a4cff, sora: 0xcfe9ff };
// ごほうびの柄(育て屋で生まれる子)。makeCreature(kind, theme, { gara })。金魚の仲間だけに付く
export const GARA = ['sakura', 'yozora', 'kinran', 'sumie', 'garasu', 'niji'];
export const GARA_NAMES = { sakura: '桜', yozora: '夜空', kinran: '金襴', sumie: '墨絵', garasu: '硝子', niji: '虹' };
export const GARA_KINDS = ['wakin', 'demekin', 'ryukin', 'shubunkin', 'ranchu', 'chobi', 'tosakin', 'tsuki', 'hakuko', 'hinata', 'tancho', 'seibun', 'pinpon'];
// これより小さい金魚は、稚魚の姿になる(遊びの中の大きさは 0.85..1.2)。opts.fry で直接も指定できる
export const FRY_SIZE = 0.75;
// まわりの淡い光。柄の子が、ひと目で特別に見えるように
const GARA_HALO = { sakura: [0xff86b0, 0.2], yozora: [0x3f6bff, 0.42], kinran: [0xffb030, 0.22], sumie: [0xfff0d0, 0.14], garasu: [0x66dcff, 0.3], niji: [0xf2e4ff, 0.15] };

// 福亀の字の書体。差し替えたいときは createStage の前にここを変える
export const FUKU = { font: '900 200px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Noto Serif JP", serif', char: '福' };

const cache = new Map();
// 分割の細かさ: 大写し用 / ふつう / 群れ / 影
const Q_HIGH = 1, Q_LOW = 0.6, Q_SWARM = 0.5, Q_SHADOW = 0.4;
function getGeometry(kind, style, q, look = 'real') {
  const eyeScale = style === 'candy' ? 1.32 : 1;
  const key = kind + ':' + eyeScale + ':' + q + ':' + look;
  let g = cache.get(key);
  if (!g) {
    const build = MOTION[kind]?.build, opts = { eyeScale, q };
    g = kind === 'nushi_sora' ? soraGeometry(opts) : look === 'real' ? (build ? build(opts) : buildFish(kind, opts))
      : kind === 'kani' ? buildCuteCrab(build, look, opts) : build ? buildCuteOther(kind, build, look, opts) : buildCuteFish(kind, look, opts);
    // 模様を塗る座標。デフォルメでは、ずらす前の位置が入っている
    for (const x of [g.body, g.fins]) if (x && !x.attributes.aRest) x.setAttribute('aRest', x.attributes.position.clone());
    g.users = 0; g.key = key;
    cache.set(key, g);
  }
  g.users++;
  return g;
}
// 空くじら: 錦鯉(real)と、前後の長さと見た目の中心をそろえる(当たりは同じ線分)
function soraGeometry(opts) {
  const koi = buildFish('nushi', opts), g = buildSora(opts);
  const range = list => {
    let lo = Infinity, hi = -Infinity;
    for (const x of list) if (x) { const p = x.attributes.position, fx = x.attributes.aFx; for (let i = 0; i < p.count; i++) if (Math.round(fx.getX(i)) !== 2) { lo = Math.min(lo, p.getZ(i)); hi = Math.max(hi, p.getZ(i)); } }
    return [lo, hi];
  };
  const [r0, r1] = range([koi.body, koi.fins]), [s0, s1] = range([g.body, g.fins]);
  const k = (r1 - r0) / (s1 - s0), dz = r0 - s0 * k;
  for (const x of [g.body, g.fins]) {
    x.setAttribute('aRest', x.attributes.position.clone());
    x.scale(k, k, k); x.translate(0, 0, dz);
    x.computeBoundingSphere(); x.boundingSphere.radius *= 1.5;
  }
  g.patNose = g.nose; g.patLen = g.len;
  g.nose = g.nose * k + dz; g.len *= k;
  koi.body.dispose(); koi.fins?.dispose();
  return g;
}
function release(geo) {
  if (--geo.users === 0) { geo.body.dispose(); geo.fins?.dispose(); cache.delete(geo.key); }
}

function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const col = hex => ({ value: new THREE.Color(hex) });
// 影の奥行き計算に使う、いま描いている先の大きさ
const uView = { value: new THREE.Vector4(0, 0, 1, 1) };
const readView = renderer => renderer.getCurrentViewport(uView.value);
let haloGeo = null, fukuTex = null, blankTex = null;

function fukuTexture() {
  if (fukuTex) return fukuTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256);
  c.font = FUKU.font; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = 'round'; c.lineWidth = 18; c.strokeStyle = '#0f0'; c.strokeText(FUKU.char, 128, 138);
  c.fillStyle = '#f00'; c.fillText(FUKU.char, 128, 138);
  fukuTex = new THREE.CanvasTexture(cv);
  return fukuTex;
}

// 1 匹ぶん(群れなら全員ぶん)の uniforms
function makeUniforms(kind, theme, geo, rand) {
  const M = MOTION[kind], F = theme.fish;
  const tint = (hex, a) => {
    const c = new THREE.Color(hex);
    c.offsetHSL((rand() - 0.5) * 0.018 * a, 0, (rand() - 0.5) * 0.04 * a);
    return { value: c };
  };
  return {
    uTime: SHARED.uTime,
    uPhase: { value: rand() * 6.28 }, uAmp: { value: 0.5 * (M.amp ?? 0) }, uTurn: { value: 0 }, uKick: { value: 0 },
    uNose: { value: geo.patNose ?? geo.nose }, uLen: { value: geo.patLen ?? geo.len }, uBNose: { value: geo.nose }, uBLen: { value: geo.len },
    uCute: { value: 0 }, uMouth: { value: new THREE.Vector4(...(geo.face?.mouth ?? [0, 1, 0, 0])) },
    uCheek: { value: new THREE.Vector4(...(geo.face?.cheek ?? [0, 0, 1]), geo.face ? (geo.face.crab ? 2 : geo.face.other ? 3 : 1) : 0) },
    uK: { value: M.k ?? 1 }, uRuffle: { value: M.ruffle },
    uSeedPh: { value: rand() * 6.28 }, uSeed: { value: new THREE.Vector3(rand() * 20, rand() * 20, rand() * 20) },
    uKind: { value: M.pat }, uVar: { value: 0 }, uGara: { value: 0 }, uOpen: { value: 0 }, uPitch: { value: 0 }, uIro: { value: theme.name.endsWith('#iro') ? 1 : 0 }, uRays: { value: M.rays ?? 1 },
    uTex: { value: kind === 'fuku' ? fukuTexture() : (blankTex ||= new THREE.DataTexture(new Uint8Array(4), 1, 1)) },
    cRed: tint(F.red, 1), cRedDark: tint(F.redDark, 1), cWhite: col(F.white), cBlack: col(F.black),
    cGold: tint(F.gold, 0.5), cGoldLight: col(F.goldLight), cYellow: tint(F.yellow, 1), cBlue: col(F.blue),
    uKeyDir: { value: new THREE.Vector3(...theme.key.dir).normalize() }, uKeyCol: col(theme.key.color), uKeyPow: { value: theme.key.power },
    uRimCol: col(theme.rim.color), uRimPow: { value: theme.rim.power },
    uSky: col(theme.ambient.sky), uGround: col(theme.ambient.ground),
    uWater: col(theme.water.mid), uAbsorb: { value: theme.water.absorb },
    uCausCol: col(theme.caustics.color), uCausPow: { value: theme.caustics.power }, uCausScale: { value: theme.caustics.scale },
    uCausSpeed: { value: theme.caustics.speed }, uCausSharp: { value: theme.caustics.sharp },
    uInk: col(theme.ink ?? 0x1d1a1f), uGrain: { value: theme.grain ?? 0 },
    uOutline: { value: theme.inkWidth ?? 0.025 },
    uModel: { value: new THREE.Matrix4() }, uFloorY: SHARED.uFloorY,
    uCenter: { value: new THREE.Vector2() },
    uColor: col(theme.shadow.color), uBlur: { value: theme.shadow.blur },
    uAlpha: { value: 1 },
  };
}

// 体・ひれ・影の mesh を作る。群れは InstancedMesh
function makeMeshes(kind, theme, geo, shade, u, capacity) {
  const M = MOTION[kind];
  const style = theme.style === 'print' ? 1 : theme.style === 'candy' ? 2 : 0;
  const materials = [], meshes = [];
  const mat = (opts, extra = {}) => {
    const m = new THREE.ShaderMaterial({ uniforms: { ...u, ...extra }, ...opts, defines: { STYLE: style, ...opts.defines } });
    materials.push(m);
    return m;
  };
  const mesh = (g, m, parent, order) => {
    const x = capacity ? new THREE.InstancedMesh(g, m, capacity) : new THREE.Mesh(g, m);
    if (capacity) { x.frustumCulled = false; x.count = 0; }
    x.renderOrder = order;
    parent.add(x); meshes.push(x);
    return x;
  };
  const inner = new THREE.Group(), shadow = new THREE.Group();

  const glass = u.uGara.value === 5;
  const clear = glass || ((kind === 'medaka' && !u.uCute.value) || kind === 'ebi' || kind === 'hone' || kind === 'onibi') && style !== 1;
  mesh(geo.body, mat({ vertexShader: VERT, fragmentShader: BODY_FRAG, transparent: clear }, { uAlpha: { value: clear && (kind === 'medaka' || kind === 'onibi') ? 0.9 : 1 } }), inner, 0);
  if (style === 1) {
    const small = kind === 'medaka' || kind === 'otama' || kind === 'onibi' ? 0.4 : 1;
    mesh(geo.body, mat({ vertexShader: VERT, fragmentShader: OUTLINE_FRAG, side: THREE.BackSide, defines: { OUTLINE: 1 } },
      { uOutline: { value: (theme.inkWidth ?? 0.028) * small * 0.66 } }), inner, 0);
  }
  if (geo.fins) {
    mesh(geo.fins, mat({ vertexShader: VERT, fragmentShader: FIN_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }), inner, 2);
  }

  const sm = (side, alpha, spread) => {
    const m = mat(
      { vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, transparent: true, depthWrite: true, depthFunc: THREE.LessDepth, side },
      { uAlpha: { value: alpha }, uSpread: { value: spread }, uView });
    // 群れの影は舞台の addCreature を通らないので、「描いた先の alpha を変えない」をここで指定する
    if (capacity) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    return m;
  };
  const sa = theme.shadow.alpha * (glass ? 0.45 : 1) * (kind === 'medaka' || kind === 'otama' ? 0.65 : kind === 'ebi' || kind === 'hone' ? 0.6 : kind === 'onibi' ? 0.25 : 1);
  const cast = (g, m, order) => {
    const x = mesh(g, m, shadow, order);
    x.frustumCulled = false;
    x.onBeforeRender = readView;
  };
  cast(shade.body, sm(THREE.FrontSide, sa, 0), -4);
  if (shade.fins) cast(shade.fins, sm(THREE.DoubleSide, sa * 0.55, 0), -3);
  // ふちのぼけ(群れは小さいので省く)
  if (theme.shadow.blur > 0 && !capacity) cast(shade.body, sm(THREE.FrontSide, sa, theme.shadow.blur * 0.32), -2);
  return { inner, shadow, materials, meshes };
}

// まわりの灯り。color: 'gold' | 'lantern' | 色の数値
function makeHalo(theme, u, H) {
  haloGeo ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const style = theme.style === 'print' ? 1 : theme.style === 'candy' ? 2 : 0, F = theme.fish;
  const color = typeof H.color === 'number' ? H.color : H.color === 'lantern' ? (style === 2 ? F.red : theme.lanterns.color)
    : style === 0 || style === 2 ? F.gold : F.goldLight;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: SHARED.uTime, uSeedPh: u.uSeedPh, uRing: { value: style === 1 ? 1 : 0 }, uR: { value: H.r },
      uColor: col(color), uAlpha: { value: style === 1 ? 0.8 : style === 2 ? 0.7 : H.a },
    },
    vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false,
    blending: style === 0 ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return { material };
}

// 泳ぎの数字を進める
function makeAnim(M, rand) {
  const a = { phase: rand() * 6.28, amp: 0.5 * (M.amp ?? 0), turn: 0, ruffle: M.ruffle, kick: 1, beat: 0, open: 0, pitch: 0 };
  let eat = 0, gaze = 0, clock = rand() * 6.28;
  let speed = 0, turn = 0, alert = 0, started = false;
  a.step = (dt, o) => {
    const k = started ? 1 - Math.exp(-dt * 6) : 1;
    started = dt > 0;
    speed += ((o.speed ?? 0) - speed) * k;
    turn += ((o.turn ?? 0) - turn) * k;
    alert += ((o.alert ?? 0) - alert) * k;
    eat += (Math.max(0, Math.min(1, o.eat ?? 0)) - eat) * k;
    gaze += (Math.max(0, Math.min(1, o.gaze ?? 0)) - gaze) * (started && dt > 0 ? 1 - Math.exp(-dt * 3) : 1);
    clock += dt;
    const sp = Math.min(Math.abs(speed), 4) * (1 - gaze);
    const hz = (M.beat[0] + M.beat[1] * sp + alert * (M.pat === 18 ? 0.3 : 2.2) + eat * 1.8) * (1 - 0.45 * gaze);
    // ぱくぱく: 口を開けては閉じ、頭をつつくように下げる / 見とれる: 鼻先を上げて、口をまるくあける
    const bite = Math.max(0, Math.sin(clock * 11));
    a.open = Math.max(eat * bite, gaze * (0.88 + 0.12 * Math.sin(clock * 2.1)));
    a.pitch = gaze * 0.5 - eat * (1 - gaze) * 0.16 * bite;
    a.phase = (a.phase + dt * hz * Math.PI * 2) % (Math.PI * 2000);
    a.amp = (M.amp ?? 0) * (0.42 + 0.34 * Math.min(sp, 2.6)) * (1 - 0.4 * alert) * (1 + 0.55 * eat) * (1 - 0.65 * gaze);
    a.turn = M.leg ? 0 : Math.max(-1.4, Math.min(1.4, turn * 0.6));
    if (M.leg) a.ruffle = M.ruffle * (0.4 + 0.6 * Math.min(sp, 1)); // 脚は速さに合わせて大きく動く
    a.beat = Math.max(0, Math.min(1, o.beat ?? 0));
    if (M.kick) {
      // 蹴るのは速く、足を戻すのはゆっくり
      const t = (a.phase / (Math.PI * 2)) % 1;
      const ext = t < 0.18 ? t / 0.18 : t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
      a.kick = 1 - ext * ext * (3 - 2 * ext) * Math.min(1, 0.15 + sp);
    }
  };
  return a;
}

// デフォルメは胴が短いので、くねりを控えめに
function tuned(kind, look) {
  const M = MOTION[kind], L = LOOKS[look];
  return L && !M.leg ? { ...M, amp: M.amp * tone(kind, look).amp } : M;
}

// ---- 群れ ----
const herds = new WeakMap();      // 親の Object3D → Map(名前 → [群れ])
const CAPACITY = 48;
function joinHerd(parent, kind, theme, look) {
  let byName = herds.get(parent);
  if (!byName) herds.set(parent, byName = new Map());
  const name = kind + ':' + theme.name + ':' + look;
  let list = byName.get(name);
  if (!list) byName.set(name, list = []);
  let h = list.find(x => x.members.length < CAPACITY);
  if (!h) {
    const geo = getGeometry(kind, theme.style, Q_SWARM, look), shade = getGeometry(kind, theme.style, Q_SHADOW, look);
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
    anim.setUsage(THREE.DynamicDrawUsage);
    const owned = [];
    const copy = g => { if (!g) return null; const c = g.clone(); c.setAttribute('iAnim', anim); owned.push(c); return c; }; // 個体属性を付けるので複製
    const g = { ...geo, body: copy(geo.body), fins: copy(geo.fins) };
    const sg = { body: copy(shade.body), fins: copy(shade.fins) };
    const u = makeUniforms(kind, theme, g, rng(MOTION[kind].pat * 101 + 7));
    u.uCute.value = tone(kind, look).cute;
    const m = makeMeshes(kind, theme, g, sg, u, CAPACITY);
    const M = MOTION[kind];
    if (M.halo) {
      const hm = makeHalo(theme, u, M.halo).material;
      // 舞台の keepAlpha が届かないので、ここで「描いた先の alpha を変えない」にする
      Object.assign(hm, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor,
        blendDst: theme.style === 'print' || theme.style === 'candy' ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      const x = new THREE.InstancedMesh(haloGeo, hm, CAPACITY);
      x.frustumCulled = false; x.count = 0; x.renderOrder = -1; x.position.set(0, -0.05, 0);
      m.inner.add(x); m.meshes.push(x); m.materials.push(hm);
    }
    const root = new THREE.Group();
    root.add(m.inner, m.shadow);
    parent.add(root);
    h = { parent, members: [], anim, u, root, ...m };
    h.drop = () => {
      root.removeFromParent();
      for (const x of h.meshes) x.dispose();
      for (const x of h.materials) x.dispose();
      for (const x of owned) x.dispose();
      release(geo); release(shade);
      list.splice(list.indexOf(h), 1);
    };
    list.push(h);
  }
  return h;
}
const tmpS = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function writeMember(h, i) {
  const c = h.members[i];
  for (const x of h.meshes) {
    x.setMatrixAt(i, x.parent === h.shadow && !c.shadowOn ? ZERO : c.matrix);
    x.instanceMatrix.needsUpdate = true;
  }
  h.anim.setXYZW(i, c.anim.phase, c.anim.amp, c.anim.turn, c.seedPh);
  h.anim.needsUpdate = true;
}
function makeSwarmer(kind, theme, seed, size, look) {
  const M = tuned(kind, look);
  const rand = rng(seed + M.pat * 101);
  const scale = size * (M.size ?? 1) * (0.9 + rand() * 0.2);
  const group = new THREE.Group(), shadow = new THREE.Group();
  const me = { matrix: new THREE.Matrix4(), anim: makeAnim(M, rand), seedPh: rand() * 6.28, shadowOn: true };
  let herd = null, dead = false;
  function leave() {
    if (!herd) return;
    const i = herd.members.indexOf(me), last = herd.members.pop();
    if (last !== me) { herd.members[i] = last; writeMember(herd, i); }
    for (const x of herd.meshes) x.count = herd.members.length;
    if (!herd.members.length) herd.drop();
    herd = null;
  }
  function update(dt, o = {}) {
    if (dead) return;
    me.anim.step(dt, o);
    // 跳ねたりすくわれたりして親が替わったら、そちらの群れへ移る
    if (herd && group.parent && herd.parent !== group.parent) leave();
    if (!herd) {
      if (!group.parent) return;
      herd = joinHerd(group.parent, kind, theme, look);
      herd.members.push(me);
      for (const x of herd.meshes) x.count = herd.members.length;
    }
    group.updateWorldMatrix(true, false);
    me.matrix.multiplyMatrices(group.matrixWorld, tmpS.makeScale(scale, scale, scale));
    if (!group.visible || !group.parent) me.matrix.copy(ZERO);
    me.shadowOn = shadow.visible;
    // 脚の振り幅は群れで共通
    if (M.leg) herd.u.uRuffle.value = me.anim.ruffle;
    writeMember(herd, herd.members.indexOf(me));
  }
  function dispose() {
    if (dead) return;
    dead = true;
    group.removeFromParent(); shadow.removeFromParent();
    leave();
  }
  return { group, shadow, update, dispose };
}

// 色ちがい: 魚の色を入れかえたテーマ。名前に '#iro' が付くので、群れも別になる
const iroCache = new WeakMap();
function iroOf(theme) {
  if (theme.name.endsWith('#iro')) return theme;      // 呼ぶ側ですでに入れかえ済み
  let t = iroCache.get(theme);
  if (!t) {
    const F = theme.fish;
    iroCache.set(theme, t = { ...theme, name: theme.name + '#iro',
      fish: { ...F, red: F.gold, redDark: 0x9a6a10, black: 0x5a2d55, white: 0xe8f4ff, yellow: F.blue, gold: F.white } });
  }
  return t;
}

// variant: 夜の主の変化(NUSHI_VARIANTS)
// detail: 'high' は図鑑の大写し用(夜の主と神輿はいつも細かい)。
// update の opts.beat(0..1)は神輿の拍: はずんで、はさみを振り上げる
export function makeCreature(kind, theme, { seed = 1, size = 1, detail, iro = false, variant = 'sanshoku', style: shapeStyle = 'real', gara, fry } = {}) {
  if (iro) theme = iroOf(theme);
  if (!MOTION[kind]) throw new Error('unknown creature: ' + kind);
  // 小さい金魚(size < FRY_SIZE)は、稚魚の姿
  const young = (fry ?? size < FRY_SIZE) && GARA_KINDS.includes(kind) && LOOKS[shapeStyle];
  const look = young ? 'fry' : CUTE_KINDS.includes(kind) && LOOKS[shapeStyle] ? shapeStyle : 'real';
  const M = tuned(kind, look);
  if (M.swarm) return makeSwarmer(kind, theme, seed, size, look);
  const high = (detail ?? M.detail) === 'high';
  const vi = kind === 'nushi' ? Math.max(0, NUSHI_VARIANTS.indexOf(variant)) : 0;
  const shape = vi === 3 ? 'nushi_ryu' : vi === 4 ? 'nushi_sora' : kind;
  const geo = getGeometry(shape, theme.style, high ? Q_HIGH : Q_LOW, look);
  const shade = getGeometry(shape, theme.style, Q_SHADOW, look);
  const rand = rng(seed + M.pat * 101);
  const style = theme.style === 'print' ? 1 : theme.style === 'candy' ? 2 : 0;
  const u = makeUniforms(kind, theme, geo, rand);
  u.uVar.value = vi;
  u.uCute.value = tone(kind, look).cute;
  const gi = GARA_KINDS.includes(kind) ? GARA.indexOf(gara) : -1;
  u.uGara.value = gi + 1;
  const { inner: body, shadow, materials } = makeMeshes(kind, theme, geo, shade, u, 0);

  const group = new THREE.Group();
  const inner = body;
  const scale = size * (M.size ?? 1) * (0.94 + rand() * 0.12);
  inner.scale.setScalar(scale);
  // 飴細工は、ころんと丸い比率にする
  if (style === 2) inner.scale.set(scale * 1.12, scale * 1.12, scale * 0.97);
  group.add(inner);

  // 灯り
  const gh = gi >= 0 && { color: GARA_HALO[gara][0], a: GARA_HALO[gara][1], r: 1.05, z: -0.1 };
  if (M.halo || gh) {
    const tone = NUSHI_HALO[variant], H = gh || (tone ? { ...M.halo, color: tone } : M.halo), h = makeHalo(theme, u, H);
    materials.push(h.material);
    const mesh = new THREE.Mesh(haloGeo, h.material);
    mesh.renderOrder = -1; mesh.position.set(0, -0.3, H.z);
    if (vi === 4) {
      // 空くじら: 光の輪ではなく、深い藍の大きな影。底から上がってきた大きさが、明るい水でも分かる
      const m = h.material;
      m.blending = THREE.NormalBlending; m.uniforms.uRing.value = 2; m.uniforms.uColor.value.set(0x0c1248); m.uniforms.uAlpha.value = 0.8;
      mesh.position.set(-0.12, -0.14, -0.15); mesh.scale.set(0.9, 1, 1.15);
    }
    inner.add(mesh);
  }

  const anim = makeAnim(M, rand);
  let lean = 1, last = 0;
  function update(dt, o = {}) {
    anim.step(dt, o);
    u.uPhase.value = anim.phase; u.uAmp.value = anim.amp * (vi === 4 ? 0.5 : 1); u.uTurn.value = anim.turn;
    u.uRuffle.value = anim.ruffle; u.uKick.value = M.kick ? anim.kick : 0;
    u.uOpen.value = anim.open; u.uPitch.value = anim.pitch;
    if (M.curl) {
      // えび: 速いときや驚いたときに、腹を丸めて水を蹴る
      const burst = Math.max(0, Math.min(1, ((o.speed ?? 0) - 0.6) / 1.4 + (o.alert ?? 0)));
      u.uKick.value = burst * Math.pow(0.5 + 0.5 * Math.sin(anim.phase * 1.5), 2);
    }
    if (kind === 'mikoshi') {
      // わっしょい: 拍ではずんで、左右に一度ずつ傾き、はさみを振り上げる
      const b = anim.beat;
      if (b > last + 0.3) lean = -lean;
      last = b;
      u.uKick.value = b;
      inner.position.y = b * 0.3 * scale;
      inner.rotation.z = lean * b * 0.07;
    }
    group.updateWorldMatrix(true, true);
    u.uModel.value.copy(inner.matrixWorld);
    u.uCenter.value.set(inner.matrixWorld.elements[12], inner.matrixWorld.elements[14]);
  }
  update(0, {});

  let dead = false;
  function dispose() {
    if (dead) return;
    dead = true;
    materials.forEach(m => m.dispose());
    group.removeFromParent();
    shadow.removeFromParent();
    release(geo); release(shade);
  }
  return { group, shadow, update, dispose };
}
