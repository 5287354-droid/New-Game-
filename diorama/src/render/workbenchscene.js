// 作業台の画面(エリアを選ぶ・エンディング)。机の上の作業台を見下ろし、ジオラマの箱が並ぶ。
//   開いていない箱には布がかかる。いちばん奥のちぎれた橋の先に「ペン立て山脈」(次の箱の予告)。
//
//   const WB = createWorkbenchScene({ canvas, R });
//   WB.show({ boxes:[{id,label,locked,cleared,current}], onPick(id) })   箱をタップ(布の箱は選べない)
//   WB.hide()
//   await WB.lines()   箱どうしのあいだに、光の線がつながっていく(エンディング)
//   await WB.bridge()  カメラがちぎれた橋へ寄る
//   await WB.preview() カメラがペン立て山脈へ寄る(次の箱の予告)
//   WB.frame(dt) → { scene, camera, focusY }(view が描く)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, colored, m4, mulberry, canvasTex } from './materials.js';
import { buildWorkbench } from './workbench.js';

const nonIdx = (g) => (g.index ? g.toNonIndexed() : g);
const AREA_LOOK = {
  village: { top: '#d3c39f', accent: '#e0a526' },
  tsumiki: { top: '#7f9c50', accent: '#9cc43a' },
  forest: { top: '#5b7444', accent: '#34508a' },
  tower: { top: '#5e4636', accent: '#c8462c' },
};
// 画面の上で同じ大きさに見える札(Sprite・sizeAttenuation なし)。高さは frame() が画面の px から決める
function makeLabel(text, accent, dashed) {
  const font = '900 64px "Hiragino Kaku Gothic StdN", "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", sans-serif';
  const meas = document.createElement('canvas').getContext('2d'); meas.font = font;
  const tw = Math.ceil(meas.measureText(text).width), h = 112, band = accent ? 26 : 0;
  const w = Math.max(200, tw + band + 64);
  const tex = canvasTex(w, h, (c) => {
    c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, h);
    if (accent) { c.fillStyle = accent; c.fillRect(0, 0, band, h); }
    c.strokeStyle = '#1a1714'; c.lineWidth = 8;
    if (dashed) c.setLineDash([20, 12]);
    c.strokeRect(4, 4, w - 8, h - 8);
    c.fillStyle = '#1a1714'; c.font = font; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.fillText(text, band + (w - band) / 2, h / 2 + 4);
  });
  tex.anisotropy = 1; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthTest: false, depthWrite: false, toneMapped: false }));
  sp.center.set(0.5, 1);   // 札の上のふちを置き場所に(箱の手前に下がる)
  sp.renderOrder = 20;
  sp.userData.aspect = w / h;
  return sp;
}
const lookOf = (id) => AREA_LOOK[Object.keys(AREA_LOOK).find((k) => String(id).includes(k))] || { top: '#8a8a70', accent: '#e0a526' };

// 箱の上の小さなジオラマ(エリアごとの目印の形)
function miniTop(id, rnd) {
  const P = [];
  const B = (w, h, d, x, y, z, c, ry = 0) => P.push(colored(nonIdx(new THREE.BoxGeometry(w, h, d)), c, m4(x, y + h / 2, z, ry)));
  const C = (r1, r2, h, x, y, z, c, seg = 8) => P.push(colored(nonIdx(new THREE.CylinderGeometry(r1, r2, h, seg)), c, m4(x, y + h / 2, z)));
  const k = String(id);
  if (k.includes('village')) {
    for (const [x, z, c] of [[-1.4, -0.8, '#a9533d'], [1.3, -0.9, '#4f6d8f'], [-1.2, 1.0, '#6c8f4f']]) {
      B(1.0, 0.55, 0.8, x, 0, z, '#efdcbc');
      P.push(colored(nonIdx(new THREE.ConeGeometry(0.75, 0.5, 4).rotateY(Math.PI / 4)), c, m4(x, 0.8, z)));
    }
    B(0.6, 1.9, 0.6, 0.6, 0, 0.7, '#efdcbc'); P.push(colored(nonIdx(new THREE.ConeGeometry(0.5, 0.7, 4).rotateY(Math.PI / 4)), '#b04a35', m4(0.6, 2.25, 0.7)));
    C(0.22, 0.22, 0.04, 0.6, 1.5, 1.01, '#f3ead6', 16);
  } else if (k.includes('tsumiki')) {
    const cols = ['#c4513a', '#d9a53a', '#3e5f8f', '#3f8a7a', '#ece2cc', '#c9a06a'];
    C(1.3, 1.3, 0.12, 0, 0, 0, '#c9a06a', 24);
    for (let i = 0; i < 9; i++) B(0.42, 0.42, 0.42, -1.7 + (i % 3) * 0.5 + (i > 5 ? 2.6 : 0), (i % 2) * 0.42, -1.2 + Math.floor(i / 3) * 0.5, cols[i % 6]);
  } else if (k.includes('forest')) {
    B(4.4, 0.02, 0.7, 0, 0, 0.2, '#2c3956');
    for (let i = 0; i < 9; i++) {
      const x = -1.9 + (i % 5) * 0.95, z = i < 5 ? -1.0 : 1.2;
      C(0.05, 0.07, 0.4, x, 0, z, '#5a3f2c', 5);
      P.push(colored(nonIdx(new THREE.ConeGeometry(0.32, 0.8, 6)), '#4c7a3b', m4(x, 0.75, z)));
    }
  } else if (k.includes('tower')) {
    C(1.5, 1.6, 0.4, 0, 0, 0, '#dcc9a2', 24);
    C(0.6, 0.7, 2.6, 0, 0.4, 0, '#efdcbc', 12);
    P.push(colored(nonIdx(new THREE.ConeGeometry(0.75, 0.9, 12)), '#c8462c', m4(0, 3.45, 0)));
  } else {
    for (let i = 0; i < 6; i++) B(0.5, 0.3 + rnd() * 0.5, 0.5, -1.5 + i * 0.6, 0, rnd() - 0.5, '#9a958b');
  }
  return mergeGeometries(P);
}

export function createWorkbenchScene({ canvas, R }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a211c');
  const hemi = new THREE.HemisphereLight('#d6e6ff', '#8a6648', 1.1);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 });
  sun.position.set(-30, 60, -24); sun.target.position.set(10, -2, 6);
  const fill = new THREE.DirectionalLight('#c4d8ff', 0.35); fill.position.set(20, 25, 40);
  scene.add(hemi, sun, sun.target, fill);
  const root = new THREE.Group(); scene.add(root);
  // 机・カッターマット・定規・ペン立て・卓上ランプ(ジオラマの台は使わない)
  const bench = buildWorkbench(root, 28, 16);
  bench.base.visible = false;
  bench.group.position.set(-13.5, 0, -7.5);   // 作業台のまん中を原点に
  const Y = -1.8;   // 机(マット)の上面
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 500);
  const camNow = { pos: new THREE.Vector3(10, 40, 50), look: new THREE.Vector3(10, Y, 4) };
  const camGoal = { pos: camNow.pos.clone(), look: camNow.look.clone() };
  let active = false, opts = null, boxes = [], clock = 0, lineAnim = null, labels = [], viewShift = 0, viewShiftGoal = 0;
  const group = new THREE.Group(); root.add(group);
  const strata = bench.base.material;
  const rnd = mulberry(3);

  function clear() {
    group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== strata) o.material.map?.dispose?.(); } if (o.isSprite) { o.material.map?.dispose(); o.material.dispose(); } });
    group.clear();
    boxes = []; labels = [];
  }

  let portrait = false;
  function build(list) {
    clear();
    portrait = (canvas.clientWidth || 1) / (canvas.clientHeight || 1) < 0.8;
    const n = list.length;
    const W = 5.2, Dd = 4.2, H = 1.4, gap = 2.6;
    list.forEach((b, i) => {
      const L = lookOf(b.id);
      // 横長: 左から右へ1列 / 縦長: 手前(下)から奥(上)へ、左右にずらして並べる(縦でも箱が小さくならない)
      const x = portrait ? (i % 2 ? 1.7 : -1.7) : (i - (n - 1) / 2) * (W + gap);
      const z = portrait ? ((n - 1) / 2 - i) * (Dd + 2.4) : (i % 2 ? -1.4 : 1.0);
      const g = new THREE.Group(); g.position.set(x, Y, z); group.add(g);
      const box = new THREE.Mesh(new THREE.BoxGeometry(W, H, Dd).translate(0, H / 2, 0), strata);
      box.castShadow = box.receiveShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.06, Dd - 0.1).translate(0, H + 0.03, 0), paint({ color: L.top, roughness: 0.9 }));
      top.receiveShadow = true;
      const mini = new THREE.Mesh(miniTop(b.id, rnd), paint({ vertexColors: true, roughness: 0.8, paintAmt: 0.1 }));
      mini.position.y = H + 0.06; mini.castShadow = mini.receiveShadow = true;
      // 名札(監査 R-M2): 箱の手前に下がる札。いつもカメラを向き、画面の上で同じ大きさ(文字 ≈ 16px)に描く。
      //   生成りの紙・黒インクのふち・エリアの色の帯。布の箱は破線のふちで「? ? ?」
      const plate = makeLabel(b.locked ? '? ? ?' : b.label || b.id, b.locked ? null : L.accent, b.locked);
      plate.position.set(0, b.locked ? 0.1 : 0.25, Dd / 2 + (b.locked ? 1.15 : 0.35));
      g.add(box, top, mini, plate);
      labels.push(plate);
      const it = { b, g, box, H, W, Dd, pick: [box, top, mini] };
      if (b.locked) {
        // 布: 箱の上に平らに乗り、ふちから垂れる(ふちにしわ)
        const geo = new THREE.PlaneGeometry(W + 2.2, Dd + 2.2, 40, 32).rotateX(-Math.PI / 2);
        const P = geo.attributes.position;
        for (let k = 0; k < P.count; k++) {
          const px = P.getX(k), pz = P.getZ(k);
          const ox = Math.max(0, Math.abs(px) - W / 2), oz = Math.max(0, Math.abs(pz) - Dd / 2), out = Math.hypot(ox, oz);
          const wr = Math.sin(px * 3.1 + pz * 1.7) * 0.06 + Math.sin(px * 7.3) * 0.03;
          P.setY(k, H + 0.12 - out * 1.15 + wr * (0.4 + out * 2));
          if (out > 0) { P.setX(k, px - Math.sign(px) * ox * 0.35); P.setZ(k, pz - Math.sign(pz) * oz * 0.35); }
        }
        geo.computeVertexNormals();
        const cloth = new THREE.Mesh(geo, paint({ color: '#e6dcc6', roughness: 0.95, paintAmt: 0.25, side: THREE.DoubleSide }));
        cloth.castShadow = cloth.receiveShadow = true;
        g.add(cloth); it.pick.push(cloth);
        mini.visible = false;
      }
      if (b.cleared) {
        const flag = new THREE.Mesh(mergeGeometries([
          colored(nonIdx(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6)), '#2d2a26', m4(0, 0.7, 0)),
          colored(nonIdx(new THREE.BoxGeometry(0.7, 0.42, 0.02)), L.accent, m4(0.36, 1.18, 0)),
        ]), paint({ vertexColors: true }));
        flag.position.set(W / 2 - 0.4, H, -Dd / 2 + 0.4); flag.castShadow = true;
        g.add(flag);
      }
      if (b.current) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(W * 0.62, W * 0.62 + 0.18, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: L.accent, transparent: true }));
        ring.position.y = 0.02; g.add(ring); it.ring = ring;
      }
      for (const m of it.pick) m.userData.boxId = b.id;
      boxes.push(it);
    });
    // ちぎれた橋と、その先の「ペン立て山脈」(次の箱の予告)
    const last = boxes[boxes.length - 1];
    const lx = last ? last.g.position.x + (portrait ? 0 : W / 2) : 0;
    const mx = portrait ? 0 : lx + 13, mz = portrait ? (last ? last.g.position.z : 0) - Dd / 2 - 11 : -3;
    const mount = new THREE.Group(); mount.position.set(mx, Y, mz); group.add(mount);
    const MW = 7.6;   // 山脈の箱の幅
    const mbox = new THREE.Mesh(new THREE.BoxGeometry(MW, 1.4, 5).translate(0, 0.7, 0), strata); mbox.castShadow = mbox.receiveShadow = true;
    // 色鉛筆を寄せて立て、鉛筆の先で山の形を作る(監査 R-L4)。峰ごとに、まん中ほど長い鉛筆 → 先の高さが円すい = 山の稜線。
    //   主峰・二の峰・小さな峰の3つ(高さのいちばん高い峰を採る)。低い所は鉛筆を立てない(峰のあいだの谷・すそ野)。
    //   削った木の部分(生成り)が雪をかぶった峰に見える。芯は鉛筆の色
    const peaks = [];
    const pc = ['#41557f', '#a5584a', '#c9ad52', '#6c8456', '#3e4a56', '#8a5a8c', '#c8462c', '#3f8a7a'];
    const PEAKS = [[-0.9, -0.4, 2.2, 6.6], [2.0, 0.1, 1.55, 4.4], [-2.85, 0.5, 1.15, 2.7]];   // [x, z, 半径, 高さ]
    const heightAt = (x, z) => Math.max(...PEAKS.map(([px, pz, r, h]) => h * (1 - Math.hypot(x - px, (z - pz) * 1.15) / r)));
    const sp = 0.5;
    let ci = 0;
    for (let row = 0; row * sp * 0.866 < 4.5; row++) {
      const z = -2.2 + row * sp * 0.866;
      for (let x = -MW / 2 + 0.3 + (row % 2) * sp / 2; x < MW / 2 - 0.25; x += sp) {
        const jx = x + (rnd() - 0.5) * 0.06, jz = z + (rnd() - 0.5) * 0.06;
        const h0 = heightAt(jx, jz);
        if (h0 < 0.35) continue;
        const h = h0 + 0.35 + (rnd() - 0.5) * 0.3;
        const col = pc[(ci++ * 5) % pc.length];
        const r = 0.23;
        peaks.push(colored(nonIdx(new THREE.CylinderGeometry(r, r, h, 6)), col, m4(jx, 1.4 + h / 2, jz, rnd() * 1.0)));
        peaks.push(colored(nonIdx(new THREE.ConeGeometry(r, 0.56, 6)), '#efe3cc', m4(jx, 1.4 + h + 0.28, jz)));
        peaks.push(colored(nonIdx(new THREE.ConeGeometry(r * 0.32, 0.18, 6)), col, m4(jx, 1.4 + h + 0.47, jz)));
      }
    }
    const pk = new THREE.Mesh(mergeGeometries(peaks), paint({ vertexColors: true, roughness: 0.5 })); pk.castShadow = true;
    // 霧の代わりの、まだ開いていない「布」を半分だけ
    mount.add(mbox, pk);
    // 橋: 手前の箱から伸びて、まん中でちぎれている(垂れ下がった板2枚)
    const planks = [];
    const bx0 = lx, bx1 = portrait ? mx : mx - MW / 2, bz0 = last ? last.g.position.z - (portrait ? Dd / 2 : 0) : 0, bz1 = portrait ? mz + 2.5 : mz, by = Y + 1.3;
    const N = 16;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      if (t > 0.42 && t < 0.62) continue;
      const x = bx0 + (bx1 - bx0) * t, z = bz0 + (bz1 - bz0) * t;
      let y = by + Math.sin(t * Math.PI) * 0.4, rx = 0, rz = 0;
      if (t > 0.36 && t <= 0.42) { y -= 0.6; rz = -0.9; }     // ちぎれて垂れた板
      if (t >= 0.62 && t < 0.68) { y -= 0.7; rz = 0.8; }
      planks.push(colored(nonIdx(new THREE.BoxGeometry(0.5, 0.08, 1.3)), i % 2 ? '#946640' : '#a77748', m4(x, y, z, Math.atan2(bx1 - bx0, bz1 - bz0) + Math.PI / 2, rx, rz)));
    }
    if (!portrait) for (const sgn of [-1, 1]) planks.push(colored(nonIdx(new THREE.CylinderGeometry(0.02, 0.02, (bx1 - bx0) * 0.4, 4)), '#d9cfb6', m4(bx0 + (bx1 - bx0) * 0.2, by + 0.45, bz0 + sgn * 0.6 + (mz - bz0) * 0.2, 0, 0, Math.PI / 2)));
    const bridge = new THREE.Mesh(mergeGeometries(planks), paint({ vertexColors: true, roughness: 0.85 })); bridge.castShadow = true;
    group.add(bridge);
    const mplate = makeLabel('ペン立て山脈', null, true);
    mplate.position.set(0, 0.2, 2.9); mount.add(mplate); labels.push(mplate);
    // 光の線(エンディング)
    const lines = [];
    for (let i = 0; i + 1 < boxes.length; i++) {
      const a = boxes[i].g.position.clone().setY(Y + boxes[i].H + 1.2), b2 = boxes[i + 1].g.position.clone().setY(Y + boxes[i + 1].H + 1.2);
      const mid = a.clone().add(b2).multiplyScalar(0.5); mid.y += 2.2;
      const geo = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b2), 48, 0.09, 6);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffd77a' }));
      geo.setDrawRange(0, 0); m.visible = false; group.add(m); lines.push(m);
    }
    const span = boxes.length ? boxes[boxes.length - 1].g.position.x - boxes[0].g.position.x : 0;
    const zs = boxes.map((q) => q.g.position.z).concat([mz]);
    const xs = boxes.map((q) => q.g.position.x);
    return { span, portrait, xMin: Math.min(...xs, 0) - W / 2 - 1, xMax: mx + MW / 2 + 0.5, zMin: Math.min(...zs) - 3, zMax: Math.max(...zs, 0) + Dd / 2 + 2.6,   // 手前の箱の名札のぶん(監査 R-M2)
 bridgeAt: new THREE.Vector3((bx0 + bx1) / 2, by, (bz0 + mz) / 2), mountAt: new THREE.Vector3(mx, Y + 3, mz), lines };
  }

  let info = null;
  function fitCamera() {
    const asp = camera.aspect, span = (info?.span || 20) + 12;
    const vf = (camera.fov * Math.PI) / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * asp);
    if (info?.portrait) {
      // 縦: 奥行き(箱の列 + 山脈)が画面の高さに、幅 13 マスが画面の幅に収まる距離
      const depth = info.zMax - info.zMin, cz = (info.zMax + info.zMin) / 2, p = 0.95;
      const d = Math.max(13 / (2 * Math.tan(hf / 2)), (depth * Math.sin(p) + 4) / (2 * Math.tan(vf / 2)));
      camGoal.look.set(0, Y + 1, cz + 1);
      for (const o of bench.occluders || []) o.obj.visible = false;   // 縦は卓上ランプと巨大な道具が箱の列にかぶる
      const lb = bench.group.getObjectByName('lampBase'); if (lb) lb.visible = false;
      camGoal.pos.set(0, Y + 1 + d * Math.sin(p), cz + d * Math.cos(p));
      return;
    }
    for (const o of bench.occluders || []) o.obj.visible = true;
    { const lb = bench.group.getObjectByName('lampBase'); if (lb) lb.visible = true; }
    // 横: 箱の列と、ちぎれた橋の先のペン立て山脈まで、まとめて画面の幅に収める
    const wspan = info?.xMax != null ? info.xMax - info.xMin : span;
    const d = Math.max(wspan / (2 * Math.tan(hf / 2)), 20 / (2 * Math.tan(vf / 2))) * 1.12;
    const cx = info?.xMax != null ? (info.xMax + info.xMin) / 2 : 1.5;
    camGoal.look.set(cx, Y + 1, -0.5);
    camGoal.pos.set(cx, Y + 1 + d * Math.sin(0.95), -0.5 + d * Math.cos(0.95));
  }

  // タップで箱を選ぶ(ドラッグは選ばない)
  const ray = new THREE.Raycaster();
  let down = null;
  function onDown(e) { if (active) down = { x: e.clientX, y: e.clientY }; }
  function onUp(e) {
    if (!active || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down = null; return; }
    down = null;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(boxes.flatMap((b) => b.pick), false)[0];
    if (!hit) return;
    const it = boxes.find((b) => b.b.id === hit.object.userData.boxId);
    if (!it || it.b.locked) { if (it) it.wiggle = 0.4; return; }
    it.hop = 0.35;
    opts?.onPick?.(it.b.id);
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  // エンディングの寄りの絵(監査 R-L5): 下の会話の窓に入らないよう、絵を画面の上へずらす(view offset)。
  //   寄りのあいだは巨大な道具(ペン立て・ランプ)を隠し、ペン立て山脈と見まちがえないようにする
  function showProps(on) {
    for (const o of bench.occluders || []) o.obj.visible = on && !(info?.portrait);
    const lb = bench.group.getObjectByName('lampBase'); if (lb) lb.visible = on && !(info?.portrait);
  }
  // 寄りのカメラの位置: 向きは off のまま、幅 needW が画面の幅に収まるまで離す(縦の画面で寄りすぎない)
  function closeOffset(off, needW) {
    const hf = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    const d = Math.max(off.length(), needW / (2 * Math.tan(hf / 2)));
    return off.clone().setLength(d);
  }
  function closeUp() { viewShiftGoal = 0.17; showProps(false); }
  function move(pos, look, ms) {
    camGoal.pos.copy(pos); camGoal.look.copy(look);
    return new Promise((r) => setTimeout(r, ms));
  }

  return {
    get active() { return active; },
    show(o = {}) {
      opts = o; info = build(o.boxes || []); active = true; viewShiftGoal = 0; showProps(true); fitCamera();
      camNow.pos.copy(camGoal.pos).add(new THREE.Vector3(0, 6, 8)); camNow.look.copy(camGoal.look);
    },
    hide() { active = false; opts = null; clear(); },
    // エンディング
    async lines() {
      if (!active) this.show({ boxes: [{ id: 'village', label: 'ネジマキ村', cleared: true }, { id: 'tsumiki', label: 'つみき野', cleared: true }, { id: 'forest', label: 'ランプの森', cleared: true }, { id: 'tower', label: 'ゼンマイ時計塔', cleared: true, current: true }] });
      fitCamera();
      lineAnim = { t: 0 };
      for (const l of info.lines) l.visible = true;
      await new Promise((r) => setTimeout(r, 600 + info.lines.length * 700 + 400));
    },
    async bridge() {
      if (!active) this.show({ boxes: [] });
      closeUp();
      const a = info.bridgeAt;
      await move(a.clone().add(closeOffset(new THREE.Vector3(-2, 9, 13), 11)), a, 2600);
    },
    async preview() {
      if (!active) this.show({ boxes: [] });
      closeUp();
      const a = info.mountAt;
      // 正面のやや低い所から、鉛筆の先の稜線が空(マット)を背に見えるように
      await move(a.clone().add(closeOffset(new THREE.Vector3(-3, 5.6, 25), 10)), a.clone().add(new THREE.Vector3(0, 1.4, 0)), 3000);
    },
    frame(dt, aspect) {
      clock += dt;
      if (camera.aspect !== aspect) {
        camera.aspect = aspect; camera.updateProjectionMatrix();
        // 縦横が入れかわったら並べなおす
        if (active && opts && (aspect < 0.8) !== portrait) { info = build(opts.boxes || []); }
        if (!lineAnim || !lineAnim.moved) fitCamera();
      }
      const k = 1 - Math.exp(-dt * 2.2);
      camNow.pos.lerp(camGoal.pos, k); camNow.look.lerp(camGoal.look, k);
      camera.position.copy(camNow.pos).add(new THREE.Vector3(Math.sin(clock * 0.3) * 0.4, 0, 0));
      camera.lookAt(camNow.look);
      viewShift += (viewShiftGoal - viewShift) * k;
      if (Math.abs(viewShift) > 0.002) camera.setViewOffset(1000 * aspect, 1000, 0, 1000 * viewShift, 1000 * aspect, 1000);
      else if (camera.view?.enabled) camera.clearViewOffset();
      // 名札: 画面の高さの px で決める(縦 844 で 36px、横 390 で 27px。文字はその 6 割)。sizeAttenuation なしの Sprite の
      //   scale 1 は、画面の高さの 1 / P[1][1] × 1/2 にあたる
      const Hpx = canvas.clientHeight || 600, px = THREE.MathUtils.clamp(Hpx * 0.06, 27, 36);
      const sy = (px / Hpx) * 2 / camera.projectionMatrix.elements[5];
      for (const l of labels) l.scale.set(sy * l.userData.aspect, sy, 1);
      for (const it of boxes) {
        if (it.ring) it.ring.material.opacity = 0.55 + 0.4 * Math.sin(clock * 3);
        it.hop = Math.max(0, (it.hop || 0) - dt); it.wiggle = Math.max(0, (it.wiggle || 0) - dt);
        it.g.position.y = Y + Math.sin(((0.35 - it.hop) / 0.35) * Math.PI) * (it.hop > 0 ? 0.6 : 0);
        it.g.rotation.y = Math.sin(it.wiggle * 40) * 0.03;
      }
      if (lineAnim && info) {
        lineAnim.t += dt;
        info.lines.forEach((l, i) => {
          const f = THREE.MathUtils.clamp((lineAnim.t - 0.4 - i * 0.7) / 0.7, 0, 1);
          l.geometry.setDrawRange(0, Math.floor(l.geometry.index.count * f / 6) * 6);
        });
      }
      _p.copy(camNow.look).project(camera);
      // 箱を選ぶ間は、ぼかしを弱く(名札が読めるように)。エンディングの寄りはふつうの強さ
      return { scene, camera, focusY: (_p.y + 1) / 2, tilt: viewShiftGoal > 0 ? 1 : 0.4 };
    },
  };
}
const _p = new THREE.Vector3();
