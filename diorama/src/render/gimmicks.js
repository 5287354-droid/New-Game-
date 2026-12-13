// ギミックの見た目と動き。grid.js のギミックの状態 gs をそのまま受けとって、見た目を追いつかせる。
//
//   const G = createGimmicks(D, R, { accent });
//   G.sync(gs, { snap })            状態が変わったら呼ぶ(回転台・輪・ランプ・物の置き場所・振り子のくさび)
//   G.update(dt, { player, held, near, beat })
//        player: { l, x, z, pos }   主人公(ピンセットの点線・手元の物に使う)
//        held:   gs.held と同じ(物の名前)。手元に浮かせる
//        beat:   拍(小数。audio が返す拍をそのまま)。省略すると内部の時計で 96 BPM
//   G.discAngle(id) / G.ringAngle(id)   今の見た目の回転(ラジアン。上から見て時計回りが負)
//   G.worldPos(o, out?)          物の、今の見た目の世界の位置(回転台・輪の上の物は回っている途中の位置)
//   G.setChest(id, open)         宝箱のふた
//   G.busy()                     回転などの動きが終わっていなければ true(入力を止める目安)
//
// 見た目の規則
//   回転台・外周の輪: 台ごとに 0.75 秒で 90° 回る(上の物・木・柵もいっしょ)。ハンドルは 90° で1回転
//   ランプ(森): 主光の向きと、作業台の卓上ランプのかさが、東・真上・西へ動く。
//     影の規則(grid.shadowSet)と同じマスに、谷の上は「影の橋」(濃いすみれ色の板)、地面は影の色を落とす。
//     影は光の反対側へ、マスごとに少しずつ伸びる/縮む
//   ピンセット: 物にはランナーのタグ(四角い札)。手が空いていてタグの物の近く、または持っている物に合うくぼみの近くで、点線が光る
//   塔: 文字盤の針は輪の回転と同じだけ回る。はまった歯車は、つながった輪の回転で回る(大きい歯車は半分)
//   振り子: 拍に合わせてゆれる。grid.pendulumBlocks がふさいでいる間は通路の上にぶら下がり、空いている間は横へ振れている
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, colored, m4 } from './materials.js';
import { HU } from './diorama.js';
import { indexObjects, socketContent, shadowSet, casterCells, fits, pendulumBlocks, allDiscLinks } from '../core/grid.js';

const nonIdx = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (parts) => mergeGeometries(parts.map(([g, c, m]) => colored(nonIdx(g), c, m)));

// ランプの向き → 光の向き(地面から光源へ)
export const LAMP_DIRS = [
  new THREE.Vector3(0.9, 0.78, 0.12).normalize(),   // 0 東
  new THREE.Vector3(0.06, 1, 0.18).normalize(),     // 1 真上
  new THREE.Vector3(-0.9, 0.78, 0.12).normalize(),  // 2 西
];

// ---- 形(原点は足もとの中心) ----
function geoChestBody() {
  return merge([
    [new THREE.BoxGeometry(0.7, 0.4, 0.5), '#7a4e2e', m4(0, 0.2, 0)],
    [new THREE.BoxGeometry(0.72, 0.06, 0.52), '#b8873a', m4(0, 0.36, 0)],
    [new THREE.BoxGeometry(0.1, 0.12, 0.04), '#b8873a', m4(0, 0.3, 0.27)],
  ]);
}
function geoChestLid() { // ちょうつがい(奥のふち)が原点
  return merge([
    [new THREE.BoxGeometry(0.72, 0.16, 0.52), '#8a5a36', m4(0, 0.08, 0.26)],
    [new THREE.BoxGeometry(0.74, 0.05, 0.12), '#b8873a', m4(0, 0.13, 0.26)],
  ]);
}
function geoHandle(accent = '#e0a526') {
  return merge([
    [new THREE.CylinderGeometry(0.32, 0.36, 0.08, 16), '#2d2a26', m4(0, 0.04, 0)],
    [new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), '#2d2a26', m4(-0.18, 0.75, 0)],
    [new THREE.BoxGeometry(0.02, 0.32, 0.46), accent, m4(-0.18, 1.32, 0.23)],   // ハンドルのしるしの旗(監査 M5)
    [new THREE.CylinderGeometry(0.09, 0.12, 0.7, 8), '#3a2c22', m4(0, 0.35, 0)],
    [new THREE.BoxGeometry(0.46, 0.07, 0.09), '#b8873a', m4(0.2, 0.72, 0)],
    [new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), '#a9533d', m4(0.42, 0.85, 0)],
    [new THREE.SphereGeometry(0.08, 8, 6), '#a9533d', m4(0.42, 0.99, 0)],
  ]);
}
function geoStation() {
  return merge([
    [new THREE.CylinderGeometry(0.42, 0.46, 0.1, 20), '#3e4a56', m4(0, 0.05, 0)],
    [new THREE.CylinderGeometry(0.3, 0.3, 0.02, 20), '#d9b860', m4(0, 0.105, 0)],
    [new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), '#c3c8cc', m4(0.25, 0.37, 0)],
  ]);
}
function geoStationShade() { // 小さなランプのかさ(原点 = 首。-Y が光の向き)
  return merge([
    [new THREE.CylinderGeometry(0.05, 0.17, 0.2, 12, 1, true), '#a9533d', m4(0, -0.1, 0)],
    [new THREE.SphereGeometry(0.05, 8, 6), '#fff1c6', m4(0, -0.16, 0)],
  ]);
}
function geoDialFace(r = 2.2, rim = '#b8873a') {
  const parts = [
    [new THREE.CylinderGeometry(r, r, 0.06, 40), '#efe5cf', m4(0, 0.03, 0)],
    [new THREE.TorusGeometry(r, 0.09, 6, 40), rim, m4(0, 0.07, 0, 0, Math.PI / 2)],
  ];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const big = k % 3 === 0;
    parts.push([new THREE.BoxGeometry(big ? 0.12 : 0.06, 0.02, big ? 0.42 : 0.24), '#2a2420', m4(Math.sin(a) * r * 0.8, 0.07, -Math.cos(a) * r * 0.8, -a)]);
  }
  parts.push([new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12), rim, m4(0, 0.1, 0)]);
  return merge(parts);
}
function geoHand(len) { // 北(-z)を指す針
  return merge([
    [new THREE.BoxGeometry(0.2, 0.06, len), '#b8873a', m4(0, 0.13, -len / 2 + 0.15)],
    [new THREE.ConeGeometry(0.24, 0.46, 4), '#b8873a', m4(0, 0.13, -len, 0, -Math.PI / 2)],
    [new THREE.CylinderGeometry(0.22, 0.22, 0.1, 16), '#8a6a42', m4(0, 0.13, 0)],
  ]);
}
function geoPendulum(len) { // 原点 = 支点。下へ len
  return merge([
    [new THREE.BoxGeometry(0.5, 0.12, 0.2), '#3a2c22', m4(0, 0.06, 0)],
    [new THREE.BoxGeometry(0.06, len, 0.06), '#b8873a', m4(0, -len / 2, 0)],
    [new THREE.CylinderGeometry(0.56, 0.56, 0.14, 28), '#c8a04a', m4(0, -len, 0, 0, 0, Math.PI / 2)],
    [new THREE.CylinderGeometry(0.4, 0.4, 0.16, 28), '#c8462c', m4(0, -len, 0, 0, 0, Math.PI / 2)],
    [new THREE.TorusGeometry(0.56, 0.05, 6, 28), '#8a6a42', m4(0, -len, 0, Math.PI / 2)],
  ]);
}
function geoGear(r) {
  const parts = [[new THREE.CylinderGeometry(r, r, 0.12, 20), '#c8a04a', m4(0, 0.06, 0)], [new THREE.CylinderGeometry(r * 0.35, r * 0.35, 0.16, 12), '#8a6a42', m4(0, 0.08, 0)]];
  const n = Math.round(r * 24);
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; parts.push([new THREE.BoxGeometry(0.1, 0.12, 0.1), '#c8a04a', m4(Math.cos(a) * (r + 0.04), 0.06, Math.sin(a) * (r + 0.04), -a)]); }
  return merge(parts);
}
const ITEM_GEO = {
  ladder: () => { // 立てた形(高さ1)。寝かせるときは回す
    const p = [[new THREE.BoxGeometry(0.07, 1, 0.07), '#9a6a3e', m4(-0.24, 0.5, 0)], [new THREE.BoxGeometry(0.07, 1, 0.07), '#9a6a3e', m4(0.24, 0.5, 0)]];
    for (let k = 0; k < 5; k++) p.push([new THREE.BoxGeometry(0.48, 0.05, 0.05), '#b8875a', m4(0, 0.12 + k * 0.19, 0)]);
    return merge(p);
  },
  plank: () => merge([[new THREE.BoxGeometry(0.9, 0.08, 1.15), '#a77748', m4(0, 0.04, 0)], [new THREE.BoxGeometry(0.92, 0.02, 0.06), '#6a452d', m4(0, 0.09, -0.3)], [new THREE.BoxGeometry(0.92, 0.02, 0.06), '#6a452d', m4(0, 0.09, 0.3)]]),
  gear_small: () => geoGear(0.34),
  gear_large: () => geoGear(0.58),
  block: () => merge([[new THREE.BoxGeometry(0.86, 0.86, 0.86), '#e0b23a', m4(0, 0.43, 0)], [new THREE.BoxGeometry(0.88, 0.04, 0.88), '#c9962f', m4(0, 0.86, 0)]]),
  cutout: () => {
    const s = new THREE.Shape();
    s.moveTo(-0.06, 0); s.lineTo(-0.06, 0.45); s.lineTo(-0.45, 0.45); s.lineTo(-0.16, 0.8); s.lineTo(-0.35, 0.8); s.lineTo(0, 1.45);
    s.lineTo(0.35, 0.8); s.lineTo(0.16, 0.8); s.lineTo(0.45, 0.45); s.lineTo(0.06, 0.45); s.lineTo(0.06, 0); s.closePath();
    const a = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025);
    return merge([[a, '#2f2b3a'], [a.clone().rotateY(Math.PI / 2), '#2f2b3a']]);
  },
  wedge: () => {
    const s = new THREE.Shape(); s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(-0.3, 0.3); s.closePath();
    return merge([[new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false }).translate(0, 0, -0.2), '#b8873a']]);
  },
};
function geoTag() { // ランナーのタグ: ゲート(細い棒)+ 四角い札(生成りに黒いふち)
  return merge([
    [new THREE.BoxGeometry(0.03, 0.03, 0.18), '#d4d0c8', m4(0, 0, 0.09)],
    [new THREE.BoxGeometry(0.2, 0.02, 0.2), '#1a1714', m4(0, 0, 0.27)],
    [new THREE.BoxGeometry(0.16, 0.03, 0.16), '#f4f1ea', m4(0, 0, 0.27)],
  ]);
}
function geoSocket(kind) {
  const p = [
    [new THREE.BoxGeometry(0.84, 0.02, 0.84), '#2b2420', m4(0, 0.012, 0)],
    [new THREE.BoxGeometry(0.92, 0.03, 0.06), '#5a3f2c', m4(0, 0.02, 0.44)], [new THREE.BoxGeometry(0.92, 0.03, 0.06), '#5a3f2c', m4(0, 0.02, -0.44)],
    [new THREE.BoxGeometry(0.06, 0.03, 0.92), '#5a3f2c', m4(0.44, 0.02, 0)], [new THREE.BoxGeometry(0.06, 0.03, 0.92), '#5a3f2c', m4(-0.44, 0.02, 0)],
  ];
  if (kind === 'gear') p.push([new THREE.CylinderGeometry(0.07, 0.07, 0.75, 10), '#b8873a', m4(0, 0.375, 0)], [new THREE.CylinderGeometry(0.16, 0.18, 0.08, 12), '#5a3f2c', m4(0, 0.04, 0)]);
  if (kind === 'cutout') p.push([new THREE.CylinderGeometry(0.3, 0.34, 0.08, 16), '#5a3f2c', m4(0, 0.04, 0)]);
  return merge(p);
}

export function createGimmicks(D, R, opts = {}) {
  const area = D.area;
  const idx = indexObjects(area);
  const root = new THREE.Group();
  root.name = 'gimmicks';
  D.root.add(root);
  const mat = paint({ vertexColors: true, roughness: 0.6, paintAmt: 0.08 });
  const accent = new THREE.Color(opts.accent || area.accent || '#e0a526');
  let gs = null;
  const insts = [];
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _e = new THREE.Euler();
  function inst(name, geo, n, { shadow = true, material = mat } = {}) {
    if (!n) return null;
    const m = new THREE.InstancedMesh(geo, material, n);
    m.name = 'g_' + name;
    m.castShadow = shadow; m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 画面(と影の範囲)の外なら描かない。包む球は毎フレーム、生きているインスタンスだけで測りなおす(fitBounds。監査 R4-L5)
    m.frustumCulled = true;
    root.add(m);
    insts.push(m);
    return m;
  }
  const P2 = [0, 0];
  function chunkOfObj(o) { return D.chunkOf(D.chunkKeyOfObj(o)); }
  function worldPos(o, out = new THREE.Vector3()) {
    const c = chunkOfObj(o);
    D.chunkWorld(c, o.x, o.z, P2);
    return out.set(P2[0], D.floorY(o.l, o.x, o.z) + (c ? c.pivot.position.y : 0), P2[1]);
  }
  const yawOf = (o) => { const c = chunkOfObj(o); return c && c.m ? c.pivot.rotation.y : 0; };
  const setM = (mesh, i, pos, yaw = 0, rx = 0, rz = 0, s = 1, sy = s) => {
    _e.set(rx, yaw, rz, 'YXZ'); _q.setFromEuler(_e); _s.set(s, sy, s);
    _m.compose(pos, _q, _s); mesh.setMatrixAt(i, _m);
  };
  const hide = (mesh, i) => { _m.makeScale(0, 0, 0); mesh.setMatrixAt(i, _m); };
  const visLevel = (o) => !D.dungeon || o.l <= D.viewLevel;

  // ---- 物の一覧 ----
  const objs = (t) => area.objects.filter((o) => o.type === t);
  const chests = objs('chest'), handles = objs('handle'), stations = objs('lampStation'), dials = objs('dial'), clocks = objs('clockface');
  const items = objs('item'), sockets = objs('socket'), pends = objs('pendulum');
  const chestOpen = new Map();
  const mChest = inst('chest', geoChestBody(), chests.length), mLid = inst('chestLid', geoChestLid(), chests.length);
  const mHandle = inst('handle', geoHandle('#' + accent.getHexString()), handles.length);
  // ---- 回転台の手がかり(監査 M5): つながった橋は光る帯と矢印、ハンドルの前では回したあとの腕の向きを点線の矢印で予告 ----
  const discs = area.discs || [];
  const DIRV = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const glowMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const chev = (() => { const sh = new THREE.Shape(); sh.moveTo(-0.3, 0.15); sh.lineTo(0, -0.15); sh.lineTo(0.3, 0.15); sh.lineTo(0.3, 0.32); sh.lineTo(0, 0.02); sh.lineTo(-0.3, 0.32); sh.closePath(); return new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2); })();
  const nBr = discs.length * 4;
  const mLinkBar = inst('linkBar', new THREE.BoxGeometry(1, 0.02, 1), nBr, { shadow: false, material: glowMat });
  const mLinkArrow = inst('linkArrow', chev, nBr, { shadow: false, material: glowMat });
  const prevMat = new THREE.MeshBasicMaterial({ color: '#f4f1ea', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const mPrev = inst('turnPreview', chev, 4, { shadow: false, material: prevMat });
  if (mLinkBar) mLinkBar.renderOrder = 3; if (mLinkArrow) mLinkArrow.renderOrder = 3; if (mPrev) mPrev.renderOrder = 4;
  let links = [], preview = null;
  const mStation = inst('station', geoStation(), stations.length), mShade = inst('stationShade', geoStationShade(), stations.length, { shadow: false });
  // ランプ台のかさの内側は明るい(発光はかさの内側だけ。ブルームなし)
  const mShadeIn = inst('stationShadeIn', new THREE.CylinderGeometry(0.045, 0.16, 0.19, 12, 1, true).translate(0, -0.1, 0), stations.length, { shadow: false, material: new THREE.MeshBasicMaterial({ color: '#ffe3a8', side: THREE.BackSide }) });
  const mDial = inst('dial', geoDialFace(), dials.length, { shadow: false }), mHand = inst('dialHand', geoHand(1.6), dials.length + clocks.length);
  const mClock = inst('clockface', geoDialFace(2.9, '#d9b860'), clocks.length, { shadow: false });
  const mSock = {};
  for (const k of [...new Set(sockets.map((s) => s.kind))]) mSock[k] = { list: sockets.filter((s) => s.kind === k), mesh: inst('socket_' + k, geoSocket(k), sockets.filter((s) => s.kind === k).length, { shadow: false }) };
  const itemKey = (it) => (it.kind === 'gear' ? 'gear_' + (it.size || 'small') : it.kind);
  const mItem = {};
  for (const k of [...new Set(items.map(itemKey))]) mItem[k] = { list: items.filter((i) => itemKey(i) === k), mesh: inst('item_' + k, (ITEM_GEO[k] || ITEM_GEO.block)(), items.filter((i) => itemKey(i) === k).length) };
  const mTag = inst('tag', geoTag(), items.length, { shadow: false });
  // ピンセット(持っているときだけ。手元の物の上)
  const mTweezers = inst('tweezers', merge([
    [new THREE.BoxGeometry(0.03, 0.5, 0.05), '#c3c8cc', m4(-0.05, 0.25, 0, 0, 0, 0.12)],
    [new THREE.BoxGeometry(0.03, 0.5, 0.05), '#c3c8cc', m4(0.05, 0.25, 0, 0, 0, -0.12)],
  ]), items.length ? 1 : 0, { shadow: false });
  // 点線(光る)。MeshBasic = 影も光もうけない
  const dashMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.9, depthWrite: false });
  const MAX_HI = 6, DASH = 12;
  const mDash = inst('dash', new THREE.BoxGeometry(0.17, 0.04, 0.055), (items.length + sockets.length) ? MAX_HI * DASH : 0, { shadow: false, material: dashMat });
  if (mDash) mDash.renderOrder = 3;
  // 振り子
  const pendInfo = pends.map((o) => {
    const cells = o.cells || [[o.x, o.z]];
    let sx = 0, sz = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of cells) { sx += x; sz += z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const cx = sx / cells.length, cz = sz / cells.length;
    const floor = Math.max(...cells.map(([x, z]) => D.floorY(o.l, x, z)));
    const top = D.levelY(o.l) + 2.4;
    return { o, cx, cz, floor, top, len: top - floor - 0.55, alongX: x1 - x0 >= z1 - z0, theta: 0 };
  });
  const mPend = pendInfo.length ? inst('pendulum', geoPendulum(pendInfo.reduce((a, p) => a + p.len, 0) / pendInfo.length), pendInfo.length) : null;

  // ---- ランプの森: 影の橋と、地面に落ちる影(すみれ。ART_BIBLE §2-8) ----
  // 影のマスの集まりごとに、角を丸めた輪郭(樹冠の形)で1つの形を作って持っておき、ランプの向きが変わったら入れかえる(0.5 秒でうつる)
  let shade = null;
  if ((area.casters && area.casters.length) || sockets.some((s) => s.kind === 'cutout')) {
    const W0 = area.levels[0].w;
    const VIOLET = new THREE.Color('#3a3150'), SIDE = new THREE.Color('#2a2338'), RIM = new THREE.Color('#a597d6');
    // 橋の上面は、画面で #3a3150 より少し明るいすみれに見えるよう、地の色を明るめに置き、少し自分で光らせる(谷の藍より明るく、日なたの草より暗い。監査 R3-M2)
    const TOP = new THREE.Color('#5a4c7e');
    const cache = new Map();
    const decode = (k) => { const l = Math.floor(k / 1e6), r = k - l * 1e6; return [l, r % W0, Math.floor(r / W0)]; };
    function cellShape(x, z, has) {
      // マスの四角。となり(縦・横・斜め)が影でない角は丸める = 樹冠の輪郭
      const s = new THREE.Shape(), R = 0.34, h = 0.5;
      const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const rad = C.map(([sx, sz]) => (!has(x + sx, z) && !has(x, z + sz) ? R : 0));
      for (let i = 0; i < 4; i++) {
        const [cx, cz] = C[i].map((v) => v * h), [px, pz] = C[(i + 3) % 4].map((v) => v * h), [nx, nz] = C[(i + 1) % 4].map((v) => v * h);
        const r = rad[i];
        const inx = Math.sign(cx - px), inz = Math.sign(cz - pz), outx = Math.sign(nx - cx), outz = Math.sign(nz - cz);
        const bx = cx - inx * r, bz = cz - inz * r;
        if (i === 0) s.moveTo(bx, bz); else s.lineTo(bx, bz);
        if (r) s.quadraticCurveTo(cx, cz, cx + outx * r, cz + outz * r);
      }
      s.closePath();
      return s;
    }
    function build(set) {
      const has = (x, z) => set.has(z * W0 + x);
      const bridge = [], decal = [];
      for (const k of set) {
        const [l, x, z] = decode(k);
        const t = area.levels[l].t[z * W0 + x];
        if (t === 'x') continue;
        const y = D.floorY(l, x, z);
        const shape = cellShape(x, z, has);
        if (t === 'c') {
          // 谷の上: 影の橋(厚み 0.08)。上面すみれ・側面は暗いすみれ
          const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2).translate(x, y, z);
          const n = g.attributes.normal, cc = new Float32Array(n.count * 3);
          for (let i = 0; i < n.count; i++) { const c = Math.abs(n.getY(i)) > 0.5 ? TOP : SIDE; cc.set([c.r, c.g, c.b], i * 3); }
          g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
          g.deleteAttribute('uv');
          bridge.push(g.index ? g.toNonIndexed() : g);
          // 影の外に面した辺: 明るいすみれの細い縁
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (has(x + dx, z + dz)) continue;
            const e = new THREE.BoxGeometry(dx ? 0.09 : 1.0, 0.035, dz ? 0.09 : 1.0).translate(x + dx * 0.455, y + 0.018, z + dz * 0.455);
            const ec = new Float32Array(e.attributes.position.count * 3);
            for (let i = 0; i < e.attributes.position.count; i++) ec.set([RIM.r, RIM.g, RIM.b], i * 3);
            e.setAttribute('color', new THREE.BufferAttribute(ec, 3)); e.deleteAttribute('uv');
            bridge.push(e.toNonIndexed());
          }
        } else {
          decal.push(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2).translate(x, y + 0.014, z));
        }
      }
      const grp = new THREE.Group();
      let mb = null, md = null;
      if (bridge.length) {
        mb = new THREE.Mesh(mergeGeometries(bridge), paint({ vertexColors: true, roughness: 0.95, paintAmt: 0.05, side: THREE.DoubleSide, emissive: new THREE.Color('#3a3150').multiplyScalar(0.55) }));
        mb.name = 'shadowBridge'; mb.renderOrder = 2; mb.castShadow = true; grp.add(mb);   // 谷の底に橋の影が落ちて、浮いた板だと分かる(監査 R-M8)
      }
      if (decal.length) {
        // 地の色に すみれ を 45% 乗算(dst × (0.55 + 0.45 × すみれ))
        const dm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide,
          blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendEquation: THREE.AddEquation });
        md = new THREE.Mesh(mergeGeometries(decal.map((g) => (g.index ? g.toNonIndexed() : g))), dm);
        md.name = 'shadowDecal'; md.renderOrder = 2; grp.add(md);
      }
      grp.name = 'shade';
      return { grp, mb, md, f: 0 };
    }
    function setF(e, f) {
      e.f = f;
      e.grp.visible = f > 0.01;
      if (e.mb) {
        const tr = f < 0.995;
        if (e.mb.material.transparent !== tr) { e.mb.material.transparent = tr; e.mb.material.needsUpdate = true; }
        e.mb.material.opacity = tr ? f : 1; e.mb.material.depthWrite = f > 0.95;
      }
      if (e.md) e.md.material.color.setRGB(1, 1, 1).lerp(new THREE.Color(0.55 + 0.45 * VIOLET.r, 0.55 + 0.45 * VIOLET.g, 0.55 + 0.45 * VIOLET.b), f);
    }
    shade = {
      get(set, key) {
        let e = cache.get(key);
        if (!e) { e = build(set); setF(e, 0); root.add(e.grp); cache.set(key, e); }
        return e;
      },
      cur: null, all: cache, setF,
    };
  }

  // ---- 回転台・輪 ----
  const movers = D.chunks.filter((c) => c.m);
  const turnState = new Map(); // id → { turn, from, to, t }
  function moverTurn(c) { return (c.kind === 'disc' ? gs.disc[c.m.id] : gs.ring[c.m.id]) || 0; }

  let lampNow = -1;
  function sync(next, { snap = false } = {}) {
    const first = !gs;
    gs = next;
    for (const c of movers) {
      const turn = moverTurn(c);
      let st = turnState.get(c.key);
      if (!st || snap || first) {
        st = { turn, from: -turn * Math.PI / 2, to: -turn * Math.PI / 2, t: 1 };
        turnState.set(c.key, st);
        c.pivot.rotation.y = st.to;
        continue;
      }
      if (turn !== st.turn) {
        const d = (turn - st.turn + 4) % 4;
        st.from = c.pivot.rotation.y; st.to = st.to - d * Math.PI / 2; st.t = 0; st.turn = turn;
      }
    }
    if (gs.lamp !== lampNow && (area.casters?.length || area.id === 'forest')) {
      lampNow = gs.lamp;
      const dir = LAMP_DIRS[gs.lamp] || LAMP_DIRS[1];
      R.setLightDir(dir, snap || first);
      D.bench.setLamp(dir);
    }
    if (discs.length) links = allDiscLinks(area, gs);
    if (shade) {
      const set = shadowSet(area, gs);
      const key = [...set].sort().join(',');
      shade.cur = shade.get(set, key);
      if (snap || first) for (const e of shade.all.values()) shade.setF(e, e === shade.cur ? 1 : 0);
    }
  }

  function busy() {
    for (const st of turnState.values()) if (st.t < 1) return true;
    return false;
  }

  let clock = 0;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  function update(dt, ctx = {}) {
    if (!gs) return;
    clock += dt;
    const beat = ctx.beat ?? clock * (96 / 60);
    const player = ctx.player;
    // 回る
    for (const c of movers) {
      const st = turnState.get(c.key);
      if (st.t < 1) { st.t = Math.min(1, st.t + dt / 0.75); c.pivot.rotation.y = st.from + (st.to - st.from) * ease(st.t); }
    }
    // 宝箱
    chests.forEach((o, i) => {
      if (!visLevel(o)) { hide(mChest, i); hide(mLid, i); return; }
      const p = worldPos(o, tmp), y = yawOf(o);
      setM(mChest, i, p, y);
      const st = chestOpen.get(o.id) || { a: 0, t: 0 };
      st.a += ((st.t ? -1.9 : 0) - st.a) * (1 - Math.exp(-dt * 8));
      chestOpen.set(o.id, st);
      tmp2.set(0, 0.4, -0.26).applyAxisAngle(THREE.Object3D.DEFAULT_UP, y).add(p);
      setM(mLid, i, tmp2, y, st.a);
    });
    // ハンドル(台が 90° 回るあいだに1回転)
    handles.forEach((o, i) => {
      const c = D.chunkOf(o.disc);
      const spin = c ? c.pivot.rotation.y * 4 : 0;
      setM(mHandle, i, worldPos(o, tmp), spin);
    });
    // ランプ台(小さなかさが、今のランプの向きを指す)
    const ld = LAMP_DIRS[gs.lamp] || LAMP_DIRS[1];
    stations.forEach((o, i) => {
      const p = worldPos(o, tmp);
      setM(mStation, i, p);
      tmp2.set(p.x + 0.25, p.y + 0.66, p.z);
      _q.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-ld.x, -ld.y, -ld.z));
      _m.compose(tmp2, _q, _s.set(1.6, 1.6, 1.6)); mShade.setMatrixAt(i, _m); mShadeIn?.setMatrixAt(i, _m);
    });
    // 文字盤と針(輪の回転と同じだけ)
    dials.forEach((o, i) => {
      if (!visLevel(o)) { hide(mDial, i); hide(mHand, i); return; }
      const p = worldPos(o, tmp);
      setM(mDial, i, p);
      const ring = D.chunkOf(o.ring);
      setM(mHand, i, p, ring ? ring.pivot.rotation.y : 0);
    });
    clocks.forEach((o, i) => {
      if (!visLevel(o)) { hide(mClock, i); hide(mHand, dials.length + i); return; }
      const p = worldPos(o, tmp);
      setM(mClock, i, p);
      setM(mHand, dials.length + i, p, -clock * 0.15, 0, 0, 1.4);
    });
    // くぼみ
    for (const k in mSock) mSock[k].list.forEach((o, i) => { if (!visLevel(o)) return hide(mSock[k].mesh, i); setM(mSock[k].mesh, i, worldPos(o, tmp), yawOf(o)); });
    // ピンセットで動かす物: 元の場所 / くぼみの中 / 手元
    const held = gs.held;
    const highlights = [];
    let tagI = 0;
    for (const k in mItem) mItem[k].list.forEach((it, i) => {
      const where = gs.items[it.item];
      const mesh = mItem[k].mesh;
      if (where === 'home') {
        if (!visLevel(it)) { hide(mesh, i); return; }
        const p = worldPos(it, tmp), y = yawOf(it) + 0.3;
        if (it.kind === 'ladder') setM(mesh, i, p.setY(p.y + 0.05), y, -Math.PI / 2, 0, 1, 1.4);
        else if (it.kind === 'cutout') setM(mesh, i, p.setY(p.y + 0.02), y + Math.PI / 4, 0, 0, 1.0);   // 置かれた木は必ず立てる
        else setM(mesh, i, p, y);
        // タグ
        tmp2.set(0.3, 0.12, 0.2).applyAxisAngle(THREE.Object3D.DEFAULT_UP, y).add(p);
        setM(mTag, tagI++, tmp2, y + 0.6);
        if (player && ctx.tweezers !== false && !held && near(player, it, 2.2)) highlights.push(p.clone());
      } else if (where === 'held') {
        if (!player) { hide(mesh, i); return; }
        const bob = Math.sin(clock * 3) * 0.05;
        const p = tmp.copy(player.pos).add(tmp2.set(0.3, 0.85 + bob, 0.1));
        setM(mesh, i, p, clock * 0.6, it.kind === 'ladder' ? -Math.PI / 2 : 0, 0, 0.55);
        tmp2.copy(p); tmp2.y += 0.25;
        if (mTweezers) setM(mTweezers, 0, tmp2, clock * 0.6);
        setM(mTag, tagI++, p.clone().add(new THREE.Vector3(0.12, 0.08, 0)), clock * 0.6, 0, 0, 0.6);
      } else {
        const s = idx.byId[where];
        if (!s || !visLevel(s)) { hide(mesh, i); return; }
        const p = worldPos(s, tmp), y = yawOf(s);
        placeInSocket(mesh, i, it, s, p, y);
      }
    });
    for (; tagI < (mTag ? mTag.count : 0); tagI++) hide(mTag, tagI);
    if (mTweezers && !held) hide(mTweezers, 0);
    // 持っている物に合うくぼみ(または空でない、つまみ直せるくぼみ)
    if (player) for (const s of sockets) {
      if (!visLevel(s) || !near(player, s, 2.6)) continue;
      const inside = socketContent(gs, s.id);
      if (held ? (!inside && fits(area, held, s)) : false) highlights.push(worldPos(s, new THREE.Vector3()));
    }
    // 点線(ゆっくり明滅しながら回る)
    if (mDash) {
      let n = 0;
      dashMat.opacity = 0.65 + 0.3 * Math.sin(clock * 5);
      for (const p of highlights.slice(0, MAX_HI)) {
        for (let k = 0; k < DASH; k++) {
          const t = (k / DASH + clock * 0.08) % 1;
          const side = Math.floor(t * 4), f = (t * 4) % 1;
          const e = 0.56, a = -e + 2 * e * f;
          const [dx, dz, yaw] = [[a, -e, 0], [e, a, Math.PI / 2], [-a, e, 0], [-e, -a, Math.PI / 2]][side];
          tmp2.set(p.x + dx, p.y + 0.05, p.z + dz);
          setM(mDash, n++, tmp2, yaw);
        }
      }
      for (; n < mDash.count; n++) hide(mDash, n);
    }
    // 振り子
    pendInfo.forEach((pi, i) => {
      if (!visLevel(pi.o)) { hide(mPend, i); return; }
      const o = pi.o;
      let target;
      if (o.jamSocket) {
        target = socketContent(gs, o.jamSocket) ? 0.95 : Math.sin(clock * 9) * 0.04; // くさびがはさまると、横に止まる
      } else {
        const p = o.period || 4;
        const s = ((((beat + (o.phase || 0)) % p) + p) % p) / p;
        const blocking = pendulumBlocks(gs, o, beat);
        const swing = Math.max(0, -Math.sin(s * Math.PI * 2));
        target = blocking ? Math.sin(s * Math.PI * 4) * 0.05 : 1.05 * Math.pow(swing, 0.55);
      }
      pi.theta += (target - pi.theta) * (1 - Math.exp(-dt * 18));
      tmp.set(pi.cx, pi.top, pi.cz);
      // 通路の向きにそって振れる(通路が x 向きなら、z のまわりに回す)
      setM(mPend, i, tmp, pi.alongX ? 0 : Math.PI / 2, pi.theta);
    });
    // 影
    if (mLinkBar) {
      glowMat.opacity = 0.6 + 0.25 * Math.sin(clock * 3);
      const ready = !busy();
      let n = 0;
      if (ready) for (const lk of links) {
        const [dx, dz] = DIRV[lk.dir];
        const y = D.floorY(0, lk.x, lk.z) + 0.03;
        tmp.set(lk.x, y, lk.z);
        _s.set(dx ? 1 : 0.22, 1, dz ? 1 : 0.22);
        _m.compose(tmp, _q.identity(), _s); mLinkBar.setMatrixAt(n, _m);
        // 矢印は橋の上を台へ向かって流れる
        const f = (clock * 0.8) % 1;
        tmp.set(lk.x + dx * (0.4 - f * 0.8), y + 0.01, lk.z + dz * (0.4 - f * 0.8));
        setM(mLinkArrow, n, tmp, Math.atan2(dx, dz));
        n++;
      }
      for (; n < mLinkBar.count; n++) { hide(mLinkBar, n); hide(mLinkArrow, n); }
    }
    if (mPrev) {
      let n = 0;
      const pv = ctx.preview ?? preview;
      const d = pv && discs.find((q) => q.id === pv.disc);
      if (d && !busy()) {
        prevMat.opacity = 0.55 + 0.4 * Math.sin(clock * 6);
        const y = D.floorY(d.l, d.cx, d.cz) + 0.35;
        for (const dir of pv.next) {
          const [dx, dz] = DIRV[dir];
          tmp.set(d.cx + dx * (d.r + 0.3), y, d.cz + dz * (d.r + 0.3));
          setM(mPrev, n++, tmp, Math.atan2(-dx, -dz), 0, 0, 1.6);
        }
      }
      for (; n < 4; n++) hide(mPrev, n);
    }
    if (shade) {
      const k = 1 - Math.exp(-dt * 6);
      for (const e of shade.all.values()) {
        const want = e === shade.cur ? 1 : 0;
        if (Math.abs(e.f - want) > 0.002) shade.setF(e, e.f + (want - e.f) * k);
      }
    }
    for (const m of insts) { m.instanceMatrix.needsUpdate = true; fitBounds(m); }
  }

  // インスタンスを包む球(大きさ 0 で隠したものは数えない。全部隠れていたら描かない)
  //   three の computeBoundingSphere は、隠したインスタンス(原点)まで包んで大きな球になるので、自前で測る
  const _bb = new THREE.Box3(), _bp = new THREE.Vector3(), _bm = new THREE.Matrix4();
  function fitBounds(m) {
    const g = m.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const c0 = g.boundingSphere.center, r0 = g.boundingSphere.radius, a = m.instanceMatrix.array;
    _bb.makeEmpty();
    let rMax = 0;
    for (let i = 0; i < m.count; i++) {
      _bm.fromArray(a, i * 16);
      const sc = _bm.getMaxScaleOnAxis();
      if (sc < 1e-5) continue;
      _bb.expandByPoint(_bp.copy(c0).applyMatrix4(_bm));
      rMax = Math.max(rMax, r0 * sc);
    }
    m.visible = !_bb.isEmpty();
    if (!m.visible) return;
    if (!m.boundingSphere) m.boundingSphere = new THREE.Sphere();
    _bb.getBoundingSphere(m.boundingSphere);
    m.boundingSphere.radius += rMax;
  }

  function near(player, o, r) {
    if (player.l !== o.l) return false;
    const p = worldPos(o, tmp2);
    return Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < r;
  }

  // くぼみに置いたときの形
  function placeInSocket(mesh, i, it, s, p, y) {
    const L = area.levels[s.l];
    const floor = D.floorY(s.l, s.x, s.z);
    switch (it.kind) {
      case 'ladder': {
        // 一番高いとなりのマスへ立てかける
        let best = null, bh = -1;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = D.floorY(s.l, s.x + dx, s.z + dz); if (h > bh) { bh = h; best = [dx, dz]; } }
        const h = Math.max(0.8, bh - floor + 0.3);
        const yaw = Math.atan2(best[0], best[1]);
        tmp2.set(best[0] * 0.3, 0, best[1] * 0.3);
        setM(mesh, i, p.clone().add(tmp2), yaw + y, -0.22, 0, 1, h);
        break;
      }
      case 'plank': setM(mesh, i, p.setY(((L.y + (s.h ?? L.h[s.z * L.w + s.x])) * HU) - 0.08), y); break;
      case 'block': {
        const top = (L.y + (s.h ?? L.h[s.z * L.w + s.x] + 1)) * HU;
        setM(mesh, i, p.setY(Math.min(floor, top - 0.86)), y, 0, 0, 1.0, (top - Math.min(floor, top - 0.86)) / 0.86);
        break;
      }
      case 'gear': {
        // 軸の上で回る。つながった輪の回転で回る(大きい歯車は半分)
        const ring = s.link ? D.chunkOf(s.link.from) : null;
        const ratio = it.size === 'large' ? -1 : -2;
        setM(mesh, i, p.setY(floor + 0.45), (ring ? ring.pivot.rotation.y : 0) * ratio);
        break;
      }
      case 'cutout': setM(mesh, i, p.setY(floor + 0.08), y + Math.PI / 4, 0, 0, 1.4); break;
      case 'wedge': setM(mesh, i, p, y); break;
      default: setM(mesh, i, p, y);
    }
  }

  return {
    root, sync, update, busy, worldPos,
    discAngle: (id) => D.chunkOf(id)?.pivot.rotation.y ?? 0,
    ringAngle: (id) => D.chunkOf(id)?.pivot.rotation.y ?? 0,
    setPreview(p) { preview = p; },   // field.handlePreview() の結果(null で消す)
    setChest(id, open) { const st = chestOpen.get(id) || { a: 0, t: 0 }; st.t = open ? 1 : 0; chestOpen.set(id, st); },
    meshes: insts,
  };
}
