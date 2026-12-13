// 戦闘の場: そのエリアの地面を丸く切りとった「対戦台」が、主人公の足もとからせり上がる(暗転しない)。
//
//   const S = createBattleStage(D, R, forge, { material });
//   await S.rise(pos, camera)            対戦台が地面からせり上がる(0.9 秒)。カメラの向きで手前 = 味方、奥 = 相手
//   S.place('a0', geo, { side: 'ally', slot: 0 })   slot 0,1 = 前列 / 2 = 後列。geo = forge.build(...)
//   S.swap('a0', 'a2') / S.setSlot('a0', 2)         並びかえ(はまりなおす動き)
//   await S.lunge('a0', 'f1')            近寄って体当たり(わざの出だし)
//   await S.hitStop(80)                  ヒットストップ(当たった瞬間に止める。UI の fx.freeze と同じ ms を渡す)
//   await S.hop('f0')                    ぽよんと跳ねる(当たった・喜ぶ)
//   await S.wobble('f0', 'head')         弱点: パーツ(head|back|tail)が外れかけて戻る
//   await S.fall('f0')                   パタンと横倒し(ソフビらしく1回はねる)
//   S.anchors(camera, w, h)              → { a0: {x, y}, f0: {x, y}, … } 画面の px(人形の頭)。そのまま bt.setAnchors へ
//   S.cameraGoal()                       → { target, zoom } 戦闘のあいだのカメラの注視点と寄り
//   await S.sink()                       対戦台が沈んで元のフィールドへ
//   S.update(dt)                         毎フレーム
import * as THREE from 'three';
import { BASE_H } from './workbench.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SLOT_POS = [[-0.95, 0.9], [0.95, 0.9], [0, 2.05]]; // [横, 中心からの奥行き](味方は手前、相手は奥へ反転)
// 並びの型(監査 R4-L6)。横は今までどおり。縦(画面の幅が狭い)は、向き合う軸をカメラの奥行きに近づけ(55° → 15°)、
// 前列を左右に広げ、後列を台のふち寄りに下げる。カメラも少し上から(40° → 50°)見て、奥行きがつぶれないようにする。
//   → 味方は画面の下半分、相手は上半分に分かれ、ぬし(1.35〜1.6 倍)でも隣と重ならない
const LAYOUT = {
  land: { slots: SLOT_POS, turn: 55, face: 30, pitch: 40 },
  port: { slots: [[-1.4, 1.2], [1.4, 1.2], [0, 2.5]], turn: 15, face: 50, pitch: 50 },
};

export function createBattleStage(D, R, forge, opts = {}) {
  const scene = R.scene;
  const group = new THREE.Group();
  group.name = 'battleStage';
  group.visible = false;
  scene.add(group);
  const material = opts.material || forge?.material('A+');
  // 台: 上面はエリアの地面の色、側面は作業台の台と同じ地層の断面
  const RADIUS = 3.4, H = 2.4;
  // 上面は塗装した木の濃い灰茶(ART_BIBLE §2-9)。白い魔物にも黒い魔物にも明るさで差がつく
  const sideMat = D.bench.base.material;
  const topMat = new THREE.MeshStandardMaterial({ color: '#6e655a', roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, H, 48, 1, true), sideMat);
  body.position.y = -H / 2;
  const top = new THREE.Mesh(new THREE.CircleGeometry(RADIUS, 48).rotateX(-Math.PI / 2), topMat);
  // 縁の真鍮の輪と、陣を分ける線(説明書の破線ふう)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(RADIUS, 0.06, 6, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#b8873a', roughness: 0.35, metalness: 0.6 }));
  // 上面の印(陣を分ける生成りの破線・立ち位置の円・アクセント色の帯)は、頂点色で1つの形に焼く(1描画。監査 R4-L5: 前は 18 描画)
  //   破線の向きと立ち位置は rise のたびに変わるので、そのときに焼きなおす
  const LINE = new THREE.Color('#efe6d2'), BAND = new THREE.Color(D.area.accent || '#e0a526');
  const decals = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  decals.name = 'stageDecals';
  function paintGeo(g, color, m) {
    g = g.index ? g.toNonIndexed() : g;
    if (m) g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([color.r, color.g, color.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }
  const _m4 = new THREE.Matrix4();
  function bakeDecals() {
    const parts = [];
    // 陣を分ける破線は、向き合う向きと直角(破線は x 軸に並べてあり、回転 θ で (cos θ, −sin θ) を向く。
    //   前は θ に +90° を足していて、破線が向き合う軸と平行 = 陣の間ではなく両陣のまん中を縦に通っていた)
    const rot = new THREE.Matrix4().makeRotationY(Math.atan2(fwd.x, fwd.y));
    for (let k = -5; k <= 5; k++) parts.push(paintGeo(new THREE.BoxGeometry(0.32, 0.01, 0.05), LINE, _m4.makeTranslation(k * 0.6, 0.006, 0).premultiply(rot)));
    parts.push(paintGeo(new THREE.RingGeometry(RADIUS - 0.2, RADIUS - 0.15, 64).rotateX(-Math.PI / 2), BAND, _m4.makeTranslation(0, 0.004, 0)));
    // 立ち位置の円(生成りの細い円、直径 0.9)
    for (const side of ['ally', 'foe']) for (let k = 0; k < 3; k++) {
      const p = slotWorld(side, k);
      parts.push(paintGeo(new THREE.RingGeometry(0.44, 0.46, 40).rotateX(-Math.PI / 2), LINE, _m4.makeTranslation(p.x, 0.005, p.z)));
    }
    const g = mergeGeometries(parts);
    for (const q of parts) q.dispose();
    decals.geometry.dispose();
    decals.geometry = g;
  }
  for (const m of [body, top, rim]) { m.castShadow = m !== top; m.receiveShadow = true; }
  decals.receiveShadow = false;   // 印は MeshBasic(影を受けない。前と同じ)
  const stage = new THREE.Group();
  stage.add(body, top, rim, decals);
  group.add(stage);

  const units = new Map(); // key → { mesh, side, slot, base, anim, h }
  let riseT = 0, riseGoal = 0, riseRes = null;
  let freeze = 0;
  const center = new THREE.Vector3();
  const fwd = new THREE.Vector2(0, -1); // 味方 → 相手の向き(水平)
  const LIFT = 1.6;                      // 地面からの高さ

  let L = LAYOUT.land;
  function slotWorld(side, slot, out = new THREE.Vector3()) {
    const [sx, sz] = L.slots[slot] || L.slots[0];
    const d = side === 'ally' ? -sz : sz;     // 味方は手前(-fwd)、相手は奥(+fwd)
    const rx = -fwd.y, rz = fwd.x;            // 横
    return out.set(sx * rx + d * fwd.x, 0, sx * rz + d * fwd.y);
  }
  const toCam = new THREE.Vector2(0, 1);   // 台の中心からカメラへの水平の向き
  function yawFor(side) { // 人形の正面(+Z)を相手へ向け、カメラ側へ 30° 回す(目と決め手が見える。§2-9)
    // 縦は向き合う軸がカメラの奥行きに近いので、味方は背中が見えやすい。50° まで回して横顔と目を見せる
    const f = side === 'ally' ? fwd : fwd.clone().negate();
    const a = Math.atan2(f.x, f.y), c = Math.atan2(toCam.x, toCam.y);
    let d = Math.atan2(Math.sin(c - a), Math.cos(c - a));
    return a + Math.sign(d) * Math.min(Math.abs(d), (L.face * Math.PI) / 180);
  }

  function rise(pos, camera) {
    center.copy(pos);
    // 画面の向きで並びの型を決める(縦 = 幅が高さの 0.8 未満)
    L = camera.aspect < 0.8 ? LAYOUT.port : LAYOUT.land;
    // 味方 → 相手の向き = カメラの前から 55°(縦は 15°)右へ振る(両方の陣が斜めから見える)
    fwd.set(pos.x - camera.position.x, pos.z - camera.position.z).normalize();
    const a = -L.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    fwd.set(fwd.x * c - fwd.y * s, fwd.x * s + fwd.y * c);
    group.position.copy(center);
    toCam.set(camera.position.x - pos.x, camera.position.z - pos.z).normalize();
    bakeDecals();
    group.visible = true;
    riseT = 0; riseGoal = 1;
    return new Promise((res) => (riseRes = res));
  }
  function sink() {
    riseGoal = 0;
    return new Promise((res) => (riseRes = res));
  }

  function place(key, geo, { side = 'ally', slot = 0 } = {}) {
    remove(key);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'battle_' + key;
    const s = 0.95 * (geo.userData?.scale || 1);
    mesh.scale.setScalar(s);
    stage.add(mesh);
    const u = { key, mesh, side, slot, s, h: (geo.userData?.height || 1) * s, anims: [], off: new THREE.Vector3(), rot: new THREE.Euler(), sq: 1, part: null };
    units.set(key, u);
    u.base = slotWorld(side, slot);
    mesh.position.copy(u.base);
    mesh.rotation.y = yawFor(side);
    return mesh;
  }
  function remove(key) {
    const u = units.get(key);
    if (!u) return;
    stage.remove(u.mesh);
    u.mesh.geometry.dispose();   // 置くたびに forge.build した形なので、ここで捨てる(監査 M7)
    if (u.part) stage.remove(u.part.mesh);
    units.delete(key);
  }

  // ---- 動き(すべて Promise) ----
  function anim(u, dur, fn) {
    return new Promise((res) => u.anims.push({ t: 0, dur, fn, res }));
  }
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function hitStop(ms = 80) { freeze = Math.max(freeze, ms / 1000); return new Promise((r) => setTimeout(r, ms)); }
  function hop(key, h = 0.35) {
    const u = units.get(key); if (!u) return Promise.resolve();
    return anim(u, 0.42, (t) => {
      const y = Math.sin(t * Math.PI) * h;
      u.off.y = y;
      u.sq = t < 0.15 ? 1 - t * 1.2 : t > 0.85 ? 1 - (1 - t) * 1.2 : 1 + y * 0.25; // 着地でつぶれる
    });
  }
  function lunge(key, toKey) {
    const u = units.get(key), v = units.get(toKey); if (!u) return Promise.resolve();
    const dir = (v ? v.base.clone() : slotWorld(u.side === 'ally' ? 'foe' : 'ally', 0)).sub(u.base).multiplyScalar(0.42);
    return anim(u, 0.5, (t) => { const k = Math.sin(Math.min(1, t * 1.15) * Math.PI); u.off.set(dir.x * k, Math.sin(t * Math.PI) * 0.15, dir.z * k); });
  }
  function fall(key) {
    const u = units.get(key); if (!u) return Promise.resolve();
    // 横倒し: 進む向きの横の軸で 90°、最後に1回はねる
    return anim(u, 0.7, (t) => {
      const a = t < 0.55 ? ease(t / 0.55) : 1;
      const bounce = t > 0.55 ? Math.sin(((t - 0.55) / 0.45) * Math.PI) * 0.12 : 0;
      u.rot.z = a * (Math.PI / 2) * (u.side === 'ally' ? 1 : -1) - bounce * 0.6;
      u.off.y = bounce * 0.4 + a * 0.12 * u.s;
    });
  }
  // 弱点: パーツを別の形に切り分けて、外れかけて戻す
  const PART_ID = { head: 1, back: 2, tail: 3 };
  function wobble(key, part = 'head') {
    const u = units.get(key); if (!u) return Promise.resolve();
    const geo = u.mesh.geometry, ap = geo.attributes.aPart;
    if (!ap || !geo.index) return hop(key);
    const want = PART_ID[part] ?? 1;
    const I = geo.index.array, a = [], b = [];
    for (let i = 0; i < I.length; i += 3) (Math.round(ap.getW(I[i])) === want ? a : b).push(I[i], I[i + 1], I[i + 2]);
    if (!a.length) return hop(key);
    const mk = (idx) => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(idx); return g; };
    const partGeo = mk(a), restGeo = mk(b);
    const orig = u.mesh.geometry;
    u.mesh.geometry = restGeo;
    const pm = new THREE.Mesh(partGeo, material);
    pm.castShadow = true;
    u.mesh.add(pm);
    // 外れる向き = パーツの中心の向き
    partGeo.computeBoundingSphere();
    const dir = partGeo.boundingSphere.center.clone().setY(partGeo.boundingSphere.center.y - (u.h / u.s) * 0.45).normalize();
    return anim(u, 0.75, (t) => {
      const k = t < 0.3 ? ease(t / 0.3) : 1 - ease((t - 0.3) / 0.7) * 1.0;
      const shake = t > 0.3 ? Math.sin(t * 40) * 0.06 * (1 - t) : 0;
      pm.position.copy(dir).multiplyScalar(0.22 * k);
      pm.rotation.set(0.35 * k + shake, 0, -0.25 * k);
      if (t >= 1) { u.mesh.remove(pm); u.mesh.geometry = orig; partGeo.dispose(); restGeo.dispose(); }
    });
  }
  function setSlot(key, slot) {
    const u = units.get(key); if (!u) return Promise.resolve();
    const from = u.base.clone(), to = slotWorld(u.side, slot);
    u.slot = slot;
    return anim(u, 0.45, (t) => { const k = ease(t); u.base.lerpVectors(from, to, k); u.off.y = Math.sin(t * Math.PI) * 0.4; });
  }
  function swap(k1, k2) {
    const a = units.get(k1), b = units.get(k2);
    if (!a || !b) return Promise.resolve();
    const s1 = a.slot, s2 = b.slot;
    return Promise.all([setSlot(k1, s2), setSlot(k2, s1)]);
  }

  // ---- 毎フレーム ----
  const _v = new THREE.Vector3();
  function update(dt) {
    if (freeze > 0) { freeze -= dt; return; }
    if (riseT !== riseGoal) {
      riseT += Math.sign(riseGoal - riseT) * dt / 0.9;
      if ((riseGoal === 1 && riseT >= 1) || (riseGoal === 0 && riseT <= 0)) { riseT = riseGoal; riseRes?.(); riseRes = null; if (riseGoal === 0) group.visible = false; }
    }
    // せり上がり: 少し行きすぎてから止まる
    const k = riseT;
    const e = k < 1 ? 1 - Math.pow(1 - k, 3) + Math.sin(k * Math.PI) * 0.06 : 1;
    stage.position.y = -H - BASE_H + (H + BASE_H + LIFT) * e - (riseGoal === 0 ? 0 : 0);
    stage.rotation.y = (1 - e) * 0.6;
    for (const u of units.values()) {
      for (const an of u.anims) { an.t = Math.min(1, an.t + dt / an.dur); an.fn(an.t); if (an.t >= 1) an.res(); }
      u.anims = u.anims.filter((an) => an.t < 1);
      if (!u.anims.length) { u.off.multiplyScalar(0.8); u.sq += (1 - u.sq) * 0.3; }
      u.mesh.position.copy(u.base).add(u.off);
      u.mesh.rotation.set(u.rot.x, yawFor(u.side), u.rot.z, 'YXZ');
      u.mesh.scale.set(u.s / Math.sqrt(u.sq), u.s * u.sq, u.s / Math.sqrt(u.sq));
    }
  }

  function anchors(camera, w, h) {
    const out = {};
    for (const [key, u] of units) {
      u.mesh.getWorldPosition(_v);
      _v.y += u.h * 1.05;
      _v.project(camera);
      out[key] = { x: (_v.x * 0.5 + 0.5) * w, y: (0.5 - _v.y * 0.5) * h };
    }
    return out;
  }

  return {
    group, stage, units, rise, sink, place, remove, hop, lunge, fall, wobble, hitStop, swap, setSlot, update, anchors,
    get active() { return group.visible; },
    // 戦闘のカメラ(監査 H1): 浅い見下ろし(40°)で、台と6体が画面のまん中の帯に収まる距離にし、
    // 台が画面の少し上に来るよう注視点を手前へずらす(下は UI の札とコマンドの欄)
    cameraGoal(cam) {
      const t = center.clone().setY(center.y + LIFT + 0.45);
      const pitch = L.pitch;
      if (!cam) return { target: t, zoom: 0.42, shadowRadius: 7, pitch };
      const vf = (cam.fov * Math.PI) / 180, asp = cam.camera.aspect, p = (pitch * Math.PI) / 180;
      const hf = 2 * Math.atan(Math.tan(vf / 2) * asp);
      const portrait = asp < 0.8;
      const needH = portrait ? 8.6 : 7.6 / 0.48;        // 台の大きさ(人形の高さこみ)が画面の高さの 48%
      const needW = portrait ? 8.2 : 9.5;               // 縦: 台の幅(6.8)+ 両はしの人形の半分
      const d = Math.max((needH * Math.sin(p)) / (2 * Math.tan(vf / 2)), needW / (2 * Math.tan(hf / 2)));
      const visH = (d * 2 * Math.tan(vf / 2)) / Math.sin(p);
      const shift = visH * (portrait ? 0.06 : 0.11);   // 画面の上へ
      t.x += toCam.x * shift; t.z += toCam.y * shift;
      return { target: t, zoom: d / cam.baseDistance(), shadowRadius: 7, pitch };
    },
  };
}
