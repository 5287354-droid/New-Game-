// 描画のアダプター: ゲーム本体(src/main.js)は、これ1つだけを呼べばよい。
// field(src/field/field.js)の出来事をそのまま受けとって、人形・ギミック・カメラを動かす。
//
//   import { createView } from './render/view.js';
//   const view = createView({ canvas, forge });           // forge = await createForge(...)(null でも動く。魔物は出ない)
//   view.setArea(area, { gs: field.gs, player: field.pos(), dir: field.player.dir, puppets: field.puppets, objects: field.view.objects });
//   // 毎フレーム
//   view.events(field.update(dtMs), field);                // 出来事を渡す(UI も同じ配列を読む)
//   view.frame(dtMs, { beat: audio.beat().beats });       // 描く
//
// くわしくは docs/INTERFACES.md の「render」の節。
import * as THREE from 'three';
import { createRenderer } from './renderer.js';
import { createDioramaCamera } from './camera.js';
import { createCutaway } from './cutaway.js';
import { buildDiorama, HU } from './diorama.js';
import { buildBuildings } from './buildings.js';
import { createGimmicks } from './gimmicks.js';
import { createActors } from './actors.js';
import { createBattleStage } from './battlestage.js';
import * as grid from '../core/grid.js';
import { mountViewer, setViewerForge, setViewerQuality, getViewerStats, playBreedAssembly } from './viewer.js';
import { createWorkbenchScene } from './workbenchscene.js';

const DIR_V = [[1, 0], [0, 1], [-1, 0], [0, -1]];            // field の dir(0 東 / 1 南 / 2 西 / 3 北)
const yawOfDir = (d) => Math.atan2(DIR_V[d][0], DIR_V[d][1]);
const GIMMICK_EV = new Set(['rotate', 'gearHalf', 'lamp', 'pick', 'place', 'flag', 'lost', 'exit']);
const TOD = { morning: 'morning', day: 'day', noon: 'day', evening: 'evening', night: 'night' };

function disposeTree(o) {
  o.traverse((c) => {
    c.geometry?.dispose?.();
    for (const m of [].concat(c.material || [])) { m.map?.dispose?.(); m.dispose?.(); }
  });
  o.parent?.remove(o);
}

export function createView({ canvas, forge = null, quality } = {}) {
  const R = createRenderer(canvas);
  const cam = createDioramaCamera();
  cam.attach(canvas);
  let W = canvas.clientWidth || innerWidth, H = canvas.clientHeight || innerHeight;
  function resize(w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight) { W = w; H = h; R.resize(w, h); cam.setAspect(w / h); }
  resize();
  if (quality) R.setQuality(quality);
  setViewerQuality(R.quality);
  setViewerForge(forge);
  let WB = null;   // 作業台の画面(はじめて使うときに作る)

  let S = null;           // 今のエリアの一式
  // 足もとの輪: エリアのアクセント色を明るくした輪 + 外と内の黒インクのふち(暗い森の地面・藍の谷・明るい石畳のどれの上でも読める。監査 R3-M2)
  //   頂点色で3本の輪を1つの形に焼く(1描画)
  const ringGeo = (() => {
    const parts = [[0.27, 0.3, 0], [0.3, 0.4, 1], [0.4, 0.44, 0]].map(([a, b, k]) => {
      const g = new THREE.RingGeometry(a, b, 32).rotateX(-Math.PI / 2);
      const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(k);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    });
    const pos = [], col = [], idx = [];
    let o = 0;
    for (const g of parts) {
      pos.push(...g.attributes.position.array); col.push(...g.attributes.color.array);
      idx.push(...Array.from(g.index.array, (i) => i + o)); o += g.attributes.position.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  })();
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#e0a526', vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false }));
  R.scene.add(ring);
  // アクセント色を、明るさ 0.62 以上に持ち上げる(藍の森でも地面より明るい輪に)
  const ringColor = (hex) => { const c = new THREE.Color(hex), h = {}; c.getHSL(h); return c.setHSL(h.h, Math.min(1, h.s * 1.05), Math.max(h.l, 0.62)); };

  // ---- エリア ----
  function setArea(area, { gs, player = [0, 0, 0], dir = 1, puppets = [], objects, flags = {} } = {}) {
    if (S) {
      for (const o of [S.D.root, S.stage.group, S.A.player, S.A.batch?.mesh, ...S.B.list.map((r) => r.mesh)]) if (o) disposeTree(o);
    }
    const cutaway = createCutaway();
    const D = buildDiorama(area, R.scene, cutaway);
    const B = buildBuildings(D, R.scene);
    const G = createGimmicks(D, R, { accent: area.accent });
    const A = createActors(R.scene, forge);
    const stage = createBattleStage(D, R, forge);
    ring.material.color.copy(ringColor(area.accent || '#e0a526'));
    gs = gs || grid.newGimmickState(area);
    S = {
      area, D, B, G, A, stage, cutaway, gs,
      p: { l: player[0], x: player[1], z: player[2], pos: new THREE.Vector3(), tw: null, face: yawOfDir(dir), faceGoal: yawOfDir(dir), ride: null },
      puppets: new Map(), npcs: new Map(),
    };
    S.p.pos.copy(cellPos(player));
    G.sync(gs, { snap: true });
    D.setViewLevel(player[0]);
    if (area.id !== 'forest') R.setLightDir(new THREE.Vector3(-0.62, 1.0, -0.42), true);
    R.setMood(area.id);
    for (const pu of puppets) addPuppet(pu);
    for (const o of objects || area.objects) if (o.type === 'npc' && o.model) addNpc(o);
    // ぬしの姿: 台座の上に forge の魔物を大きめに立たせる(監査 H6)。倒したあと(flags[o.flag])は台座だけ
    S.bosses = new Map();
    for (const o of area.objects) {
      if (o.type !== 'boss' || !o.species || flags[o.flag]) continue;
      const pos = cellPos([o.l, o.x, o.z]); pos.y += 0.2;
      const bid = S.A.spawn(o.species, { pos, yaw: 0, boss: true, s: 0.95 });
      S.bosses.set(o.id, { bid, pos, yaw: 0, l: o.l, x: o.x, z: o.z, tw: null, flag: o.flag });
    }
    const L0 = area.levels[0];
    cam.setBounds({ x0: 0, x1: L0.w - 1, z0: 0, z1: L0.d - 1 });
    cam.follow(S.p.pos); cam.snap();
    return S;
  }
  function cellPos([l, x, z], out = new THREE.Vector3()) {
    const c = grid.cell(S.area, S.gs, l, x, z);
    const L = S.area.levels[l];
    return out.set(x, c ? (L.y + c.h) * HU : S.D.floorY(l, x, z), z);
  }
  function addPuppet(pu) {
    if (S.puppets.has(pu.id)) return;
    const pos = cellPos([pu.l, pu.x, pu.z]);
    const bid = S.A.spawn(pu.sp, { pos, yaw: yawOfDir(pu.dir ?? 1), shiny: !!pu.shiny, boss: !!pu.boss });
    S.puppets.set(pu.id, { bid, pos, tw: null, yaw: yawOfDir(pu.dir ?? 1), l: pu.l, x: pu.x, z: pu.z, asleep: !!pu.asleep });
  }
  function addNpc(o) {
    const pos = cellPos([o.l, o.x, o.z]);
    const bid = S.A.spawn(o.model, { pos, yaw: o.face != null ? yawOfDir(o.face) : 0 });
    S.npcs.set(o.id, { bid, pos, tw: null, yaw: 0, l: o.l, x: o.x, z: o.z });
  }
  function tween(obj, from, to, ms, hop = 0.09) { obj.tw = { a: cellPos(from), b: cellPos(to), t: 0, dur: Math.max(1, ms) / 1000, hop }; }

  // ---- field の出来事 ----
  let lastField = null;
  function events(evs = [], field) {
    if (field) lastField = field;
    if (!S || !evs.length) return;
    let gsChanged = false;
    for (const e of evs) {
      const p = S.p;
      switch (e.t) {
        case 'move': p.l = e.to[0]; p.x = e.to[1]; p.z = e.to[2]; p.faceGoal = yawOfDir(e.dir); tween(p, e.from, e.to, e.dur, e.ladder ? 0 : 0.09); break;
        case 'turn': p.faceGoal = yawOfDir(e.dir); break;
        case 'stairs': p.l = e.to[0]; p.x = e.to[1]; p.z = e.to[2]; tween(p, e.from, e.to, 350, 0.2); S.D.setViewLevel(e.to[0]); break;
        case 'pushed': p.l = e.to[0]; p.x = e.to[1]; p.z = e.to[2]; tween(p, e.from, e.to, 260, 0.15); break;
        case 'fall': p.fall = { at: cellPos(e.at), back: e.back, t: 0 }; p.l = e.back[0]; p.x = e.back[1]; p.z = e.back[2]; break;
        case 'bump': p.bump = 0.18; break;
        case 'rotate': {
          const c = S.D.chunkOf(e.id);
          if (c && e.player) p.ride = { c, a0: c.pivot.rotation.y, x: p.pos.x, z: p.pos.z, y: p.pos.y, face: p.face };
          for (const pp of e.puppets || []) {
            const q = S.puppets.get(pp.id);
            if (q && c) { q.ride = { c, a0: c.pivot.rotation.y, x: q.pos.x, z: q.pos.z, y: q.pos.y, yaw: q.yaw }; q.l = pp.to[0]; q.x = pp.to[1]; q.z = pp.to[2]; }
          }
          if (e.player && field) { const [l, x, z] = field.pos(); p.l = l; p.x = x; p.z = z; }
          gsChanged = true;
          break;
        }
        case 'chest': if (!e.shelf) S.G.setChest(e.id, true); break;
        case 'spawn': addPuppet(e.puppet); break;
        case 'despawn': { const q = S.puppets.get(e.id); if (q) { S.A.remove(q.bid); S.puppets.delete(e.id); } break; }
        case 'puppetMove': { const q = S.puppets.get(e.id); if (q) { q.l = e.to[0]; q.x = e.to[1]; q.z = e.to[2]; q.yaw = yawOfDir(e.dir); tween(q, e.from, e.to, 420, 0.12); } break; }
        case 'puppetTurn': { const q = S.puppets.get(e.id); if (q) q.yaw = yawOfDir(e.dir); break; }
        case 'npcMove': { const q = S.npcs.get(e.id); if (q) { q.l = e.to[0]; q.x = e.to[1]; q.z = e.to[2]; tween(q, e.from || e.to, e.to, 600); } break; }
        case 'talk': { const q = S.npcs.get(e.id); if (q && e.face != null) q.yaw = yawOfDir(e.face); break; }
        case 'period': R.setTimeOfDay(TOD[e.tod] || 'day'); break;
        default: if (GIMMICK_EV.has(e.t)) gsChanged = true;
      }
    }
    if (gsChanged && field) { S.gs = field.gs; S.G.sync(S.gs); }
  }

  // ---- 毎フレーム ----
  const _v = new THREE.Vector3(), ndc = new THREE.Vector3();
  function stepActor(q, dt) {
    let hop = 0;
    if (q.tw) {
      q.tw.t = Math.min(1, q.tw.t + dt / q.tw.dur);
      q.pos.lerpVectors(q.tw.a, q.tw.b, q.tw.t);
      hop = Math.sin(q.tw.t * Math.PI) * q.tw.hop;
      if (q.tw.t >= 1) q.tw = null;
    }
    if (q.ride) {
      const c = q.ride.c, da = c.pivot.rotation.y - q.ride.a0, dx = q.ride.x - c.m.cx, dz = q.ride.z - c.m.cz;
      q.pos.set(c.m.cx + dx * Math.cos(da) + dz * Math.sin(da), q.ride.y, c.m.cz - dx * Math.sin(da) + dz * Math.cos(da));
      q.rideDa = da;
      if (!S.G.busy()) { q.ride = null; q.rideDa = 0; q.pos.copy(cellPos([q.l, q.x, q.z])); return { hop, da, done: true }; }
    }
    return { hop, da: q.rideDa || 0 };
  }
  function frame(dtMs = 16, { beat } = {}) {
    const dt = Math.min(0.05, dtMs / 1000);
    if (WB && WB.active) {   // 作業台の画面
      const o = WB.frame(dt, W / H);
      R.render(o.camera, { scene: o.scene, focusY: THREE.MathUtils.clamp(o.focusY, 0.25, 0.75), shadowRadius: 22, tilt: o.tilt });
      return;
    }
    if (!S) return;
    const p = S.p;
    S.G.update(dt, { player: p, beat });
    // 主人公
    const st = stepActor(p, dt);
    if (st.done) { p.face += st.da; p.faceGoal = p.face; }
    let df = p.faceGoal - p.face; df = Math.atan2(Math.sin(df), Math.cos(df)); p.face += df * Math.min(1, dt * 14);
    const pl = S.A.player;
    pl.position.copy(p.pos);
    let y = p.tw ? S.A.walkPose(pl, p.tw.t) : S.A.walkPose(pl, 0);
    if (p.fall) { // 光の谷へ落ちて、直前の足場へ戻る
      p.fall.t += dt / 0.7;
      const k = p.fall.t;
      if (k < 0.5) { pl.position.copy(p.fall.at); y = -k * 2 * 1.2; } else { p.pos.copy(cellPos(p.fall.back)); y = (1 - k) * 0.8; }
      if (k >= 1) p.fall = null;
    }
    if (p.bump) { p.bump -= dt; y += Math.sin(p.bump * 60) * 0.02; }
    pl.position.y += y;
    pl.rotation.y = p.face + (st.da || 0);
    ring.position.copy(p.pos); ring.position.y += 0.012;
    ring.visible = !S.stage.active;
    // 人形と住人
    for (const q of [...S.puppets.values(), ...S.npcs.values()]) {
      const s = stepActor(q, dt);
      if (s.done) q.yaw += s.da;
      S.A.move(q.bid, q.pos, q.yaw + (s.da || 0), { hop: q.tw ? q.tw.t : 0 });
    }
    S.A.update(dt);
    S.stage.update(dt);
    S.G.setPreview(!S.stage.active && lastField?.handlePreview ? lastField.handlePreview() : null);
    stepStarters(dt);
    stepEffects(dt);
    // カメラ
    const ps = { l: p.l, x: p.x, z: p.z, pos: p.pos };
    let shadowRadius = 22, focus = p.pos;
    const L0 = S.area.levels[0];
    if (S.stage.active) {
      const g = S.stage.cameraGoal(cam); cam.follow(g.target); cam.setZoom(g.zoom); cam.setPitch(g.pitch); cam.setBounds(null);
      shadowRadius = g.shadowRadius; focus = g.target;
      S.B.update(dt, ps, cam.camera);
    } else if (starters) {
      cam.follow(starters.focus); cam.setZoom(cam.camera.aspect > 1 ? 0.5 : 0.56); cam.setPitch(44); cam.setBounds(null); focus = starters.center;
      S.B.update(dt, ps, cam.camera);
    } else {
      cam.setPitch(52); cam.setBounds({ x0: 0, x1: L0.w - 1, z0: 0, z1: L0.d - 1 });
      cam.follow(p.pos); cam.setZoom(S.B.update(dt, ps, cam.camera));
    }
    if (shake > 0) { shake = Math.max(0, shake - dt); }
    cam.update(dt);
    if (shake > 0) { cam.camera.position.x += (Math.random() - 0.5) * shake * 0.6; cam.camera.position.y += (Math.random() - 0.5) * shake * 0.6; }
    hideOccluders(focus, S.stage.active);
    S.cutaway.update(dt, p.pos, cam.camera, S.B.forced);
    ndc.copy(focus); ndc.y += 0.35; ndc.project(cam.camera);
    R.render(cam.camera, { focusY: THREE.MathUtils.clamp((ndc.y + 1) / 2, 0.2, 0.8), target: focus, shadowRadius });
  }

  // ---- カメラの前をふさぐ巨大な道具を隠す(監査 H3) ----
  const _c = new THREE.Vector3(), _seg = new THREE.Vector3(), _q = new THREE.Vector3(), _a = new THREE.Vector3(), _up = new THREE.Vector3();
  function onScreen(_c) { _q.copy(_c).project(cam.camera); return Math.abs(_q.x) < 1.15 && Math.abs(_q.y) < 1.15 && _q.z < 1; }
  function blocks(_c, r, C, L2, focusDist, strict) {
    // 戦闘の寄り(strict): 卓上ランプは画面に少しでも入ったら隠す(縦のぬし戦で赤い腕が左上を横切った。監査 R3-L1)
    if (strict && onScreen(_c)) return true;
    // 視線(カメラ → 主人公)にいちばん近い点との距離
    const t = THREE.MathUtils.clamp(_q.subVectors(_c, C).dot(_seg) / L2, 0, 1);
    const dist = _q.copy(C).addScaledVector(_seg, t).distanceTo(_c);
    if (_c.distanceTo(C) < r + 4) return true;
    // 画面に入っていて、カメラに主人公より近く、視線に近い
    if (t > 0.02 && t < 0.98 && dist < r + 3.5) return true;
    _q.copy(_c).project(cam.camera);
    return Math.abs(_q.x) < 1.3 && Math.abs(_q.y) < 1.3 && _q.z < 1 && _c.distanceTo(C) < focusDist * 0.75;
  }
  function hideOccluders(focus, battle = false) {
    const occ = S.D.bench.occluders || [];
    const hidden = new Set(), groups = new Set();
    const C = cam.camera.position;
    _seg.subVectors(focus, C);
    const L2 = _seg.lengthSq(), fd = C.distanceTo(focus);
    for (const o of occ) {
      if (hidden.has(o.obj)) continue;
      let hit = false;
      if (o.seg) {
        // 長い棒(ランプの腕): 両はしと途中の点で調べる
        _up.set(0, o.obj.scale.y / 2, 0).applyQuaternion(o.obj.quaternion);
        o.obj.parent?.updateWorldMatrix(true, false);
        for (let i = 0; i <= 6 && !hit; i++) {
          _a.copy(o.obj.position).addScaledVector(_up, (i / 3) - 1);
          if (o.obj.parent) _a.applyMatrix4(o.obj.parent.matrixWorld);
          hit = blocks(_a, o.r, C, L2, fd, battle && o.group === 'lamp');
        }
      } else {
        if (o.center) _c.copy(o.center); else o.obj.getWorldPosition(_c);
        hit = blocks(_c, o.r, C, L2, fd, battle && o.group === 'lamp');
      }
      if (hit) { hidden.add(o.obj); if (o.group) groups.add(o.group); }
    }
    for (const o of occ) o.obj.visible = !(hidden.has(o.obj) || (o.group && groups.has(o.group)));
  }

  // ---- 最初の3体(監査 H5): 主人公の前に小さな丸台を3つ並べ、魔物がくるりと回る ----
  let starters = null, shake = 0;
  function geoOfMon(mon) {
    const osagari = {};
    for (const sl of ['head', 'back', 'tail']) { const q = mon.parts?.[sl]; if (q && q.from) osagari[sl] = { from: q.from, star: q.star, ...(q.shiny ? { shinyFrom: q.from } : {}) }; }
    return forge.build({ species: mon.sp || mon.species, shiny: !!mon.shiny, osagari });
  }
  function showStarters(mons = []) {
    hideStarters();
    if (!S || !forge) return Promise.resolve();
    const g = new THREE.Group(); g.name = 'starters';
    const toCam = new THREE.Vector2(cam.camera.position.x - S.p.pos.x, cam.camera.position.z - S.p.pos.z).normalize();
    const right = new THREE.Vector2(toCam.y, -toCam.x);
    const base = S.p.pos.clone().add(new THREE.Vector3(toCam.x * 1.6, 0, toCam.y * 1.6));
    const plateGeo = new THREE.CylinderGeometry(0.55, 0.6, 0.3, 32).translate(0, 0.15, 0);
    const plateMat = new THREE.MeshStandardMaterial({ color: '#6e655a', roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#b8873a', roughness: 0.35, metalness: 0.6 });
    // 縦長では台の間をつめる(左の台が画面の左端で切れた。監査 R3-L6)
    const gap = cam.camera.aspect > 1 ? 1.5 : 1.3;
    const items = mons.slice(0, 3).map((mon, i) => {
      const k = i - (Math.min(3, mons.length) - 1) / 2;
      const pos = base.clone().add(new THREE.Vector3(right.x * k * gap, 0, right.y * k * gap));
      const holder = new THREE.Group(); holder.position.copy(pos); g.add(holder);
      const plate = new THREE.Mesh(plateGeo, plateMat); plate.castShadow = plate.receiveShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 6, 32).rotateX(Math.PI / 2).translate(0, 0.3, 0), rimMat);
      const m = new THREE.Mesh(geoOfMon(mon), forge.material()); m.castShadow = true; m.position.y = 0.3; m.scale.setScalar(0.85);
      holder.add(plate, rim, m);
      return { holder, m, t: -i * 0.15 };
    });
    R.scene.add(g);
    // カメラの注視点: 3体が、右の選択肢の窓と下の会話の窓にかぶらないよう、画面の左上寄りに来る所
    const land = cam.camera.aspect > 1;
    const focus = base.clone().setY(base.y + 0.6)
      .add(new THREE.Vector3(right.x, 0, right.y).multiplyScalar(land ? 1.9 : 0))
      .add(new THREE.Vector3(toCam.x, 0, toCam.y).multiplyScalar(land ? 1.0 : 1.6));
    starters = { g, items, center: base.clone().setY(base.y + 0.6), focus, t: 0 };
    return new Promise((res) => (starters.done = res));
  }
  function hideStarters() {
    if (!starters) return;
    starters.g.traverse((o) => { if (o.isMesh && o.geometry.attributes.aMat) o.geometry.dispose(); });
    R.scene.remove(starters.g); starters = null;
  }
  function stepStarters(dt) {
    if (!starters) return;
    starters.t += dt;
    for (const it of starters.items) {
      it.t += dt;
      const k = THREE.MathUtils.clamp(it.t / 0.6, 0, 1), e = 1 - Math.pow(1 - k, 3);
      it.holder.position.y = starters.center.y - 0.6 - (1 - e) * 0.8;
      it.holder.scale.setScalar(Math.max(0.001, e));
      it.m.rotation.y += dt * 1.6;
    }
    if (starters.done && starters.t > 1.1) { starters.done(); starters.done = null; }
  }

  // ---- 鐘の波(エンディングの bell) ----
  const effects = [];
  function stepEffects(dt) {
    for (const e of effects) { e.t += dt; e.fn(e.t); }
    for (let i = effects.length - 1; i >= 0; i--) if (effects[i].t >= effects[i].dur) { effects[i].end?.(); effects.splice(i, 1); }
  }
  function bell() {
    if (!S) return Promise.resolve();
    shake = 0.5;
    const tower = S.area.objects.find((o) => o.type === 'clockface') || null;
    const at = tower ? cellPos([tower.l, tower.x, tower.z]) : S.p.pos.clone();
    const mat = new THREE.MeshBasicMaterial({ color: S.area.accent || '#e0a526', transparent: true, depthWrite: false });
    const rings = [0, 0.45, 0.9].map(() => { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 64).rotateX(Math.PI / 2), mat.clone()); r.position.copy(at).setY(at.y + 0.3); R.scene.add(r); return r; });
    return new Promise((res) => effects.push({ t: 0, dur: 3.0, fn: (t) => {
      rings.forEach((r, i) => { const k = THREE.MathUtils.clamp((t - i * 0.45) / 1.6, 0, 1); r.scale.setScalar(0.5 + k * 9); r.material.opacity = (1 - k) * 0.9; r.visible = k > 0 && k < 1; });
      if (S.G) S.G.spinClock?.(t);
    }, end: () => { rings.forEach((r) => { R.scene.remove(r); r.geometry.dispose(); r.material.dispose(); }); res(); } }));
  }

  // ---- 画面とマス ----
  const ray = new THREE.Raycaster();
  function pick(clientX, clientY) {
    // タップした所のマス [l,x,z](地面・床のタイルに当てる)。なければ null
    if (!S) return null;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), cam.camera);
    const targets = [];
    S.D.root.traverse((o) => { if (o.isMesh && o.name.startsWith('tiles_') && o.parent?.parent?.parent?.visible !== false) targets.push(o); });
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return null;
    let g = hit.object; while (g && !/^level\d+$/.test(g.name)) g = g.parent;
    const l = g ? +g.name.slice(5) : 0;
    return [l, Math.round(hit.point.x), Math.round(hit.point.z)];
  }
  function screenOf(world, out = {}) {
    _v.copy(world).project(cam.camera);
    out.x = (_v.x * 0.5 + 0.5) * W; out.y = (0.5 - _v.y * 0.5) * H;
    return out;
  }

  return {
    R, cam, get area() { return S?.area; }, get parts() { return S; },
    resize, setArea, events, frame, pick,
    // カメラ: 向き(Q/E)と、field の hold() に渡す向きの番号
    rotate: (d) => cam.rotate(d),
    tilt: (yaw, pitch) => cam.setTilt(yaw, pitch),
    dirFor(key) { // 'up'|'down'|'left'|'right' → field の dir 番号(カメラの向きに合わせる)
      const { up, right } = cam.gridDirs();
      const v = key === 'up' ? up : key === 'down' ? [-up[0], -up[1]] : key === 'right' ? right : [-right[0], -right[1]];
      return DIR_V.findIndex(([x, z]) => x === v[0] && z === v[1]);
    },
    setQuality: (q) => { R.setQuality(q); setViewerQuality(R.quality); }, autoQuality: () => R.autoQuality().then((r) => { setViewerQuality(R.quality); return r; }), get quality() { return R.quality; },
    setTimeOfDay: (t) => R.setTimeOfDay(TOD[t] || t),
    // 本編の数字 + 小さな3D(viewer)の数字。total は両方を足した1フレーム分(性能の上限の数え方。監査 R-M6)
    stats: () => { const r = R.stats(), v = getViewerStats(); return { ...r, viewer: v, total: { calls: r.calls + (v.active ? v.calls : 0), triangles: r.triangles + (v.active ? v.triangles : 0) } }; },
    viewerStats: () => getViewerStats(),
    // UI の吹き出し・数字の位置(画面の px)
    playerScreen: () => screenOf(_v.copy(S.p.pos).setY(S.p.pos.y + 0.8)),
    puppetScreen: (id) => { const q = S.puppets.get(id); return q ? screenOf(S.A.headOf(q.bid)) : null; },
    npcScreen: (id) => { const q = S.npcs.get(id); return q ? screenOf(S.A.headOf(q.bid)) : null; },
    // ---- 監査第1回の直しのつなぎ目(INTERFACES の末尾) ----
    mountViewer: (el, mon, o) => mountViewer(el, mon, o),
    showStarters, hideStarters,
    // ぬしを倒した(旗が立った)→ フィールドの姿を消す。台座は残る
    bossBeaten(flag) { if (!S?.bosses) return; for (const [id, q] of S.bosses) if (q.flag === flag) { S.A.remove(q.bid); S.bosses.delete(id); } },
    showWorkbench(o) { if (!WB) WB = createWorkbenchScene({ canvas, R }); WB.show(o); },
    hideWorkbench() { WB?.hide(); },
    async playEnding(step) {
      if (step === 'bell') { if (WB?.active) WB.hide(); return bell(); }
      if (!WB) WB = createWorkbenchScene({ canvas, R });
      if (step === 'lines') return WB.lines();
      if (step === 'bridge') return WB.bridge();
      if (step === 'preview') return WB.preview();
    },
    playBreedAssembly: (child, parents, el) => playBreedAssembly(child, parents, el),
    // 戦闘の場(createBattleStage の関数をそのまま)。begin で対戦台が主人公の足もとからせり上がる
    battle: {
      // 台がせり上がりきったら、まわりのギミック(宝箱・くぼみ・積み木…)と主人公(台の中に埋まる)は描かない(描画の回数を上限から離す。監査 L2・R4-L5)
      async begin() {
        if (S.A.batch) S.A.batch.mesh.visible = false;
        await S.stage.rise(S.p.pos.clone(), cam.camera);
        S.G.root.visible = false; S.A.player.visible = false;
      },
      place: (key, geo, o) => S.stage.place(key, geo, o),
      remove: (key) => S.stage.remove(key),
      hop: (k, h) => S.stage.hop(k, h), lunge: (k, t) => S.stage.lunge(k, t), fall: (k) => S.stage.fall(k),
      wobble: (k, part) => S.stage.wobble(k, part), hitStop: (ms) => S.stage.hitStop(ms),
      swap: (a, b) => S.stage.swap(a, b), setSlot: (k, s) => S.stage.setSlot(k, s),
      anchors: () => S.stage.anchors(cam.camera, W, H),
      // 台が沈みきってから、ギミックと人形をもどす(沈むあいだは台が手前をふさいでいて、見えない物を描かない。監査 R4-L5:
      // 前は沈む前にもどしていて、台 + 6体 + ギミックが重なる 0.9 秒がボス戦の描画の最大 149 回だった)
      async end() {
        S.A.player.visible = true;   // 主人公は沈む台の中から見えてくる
        await S.stage.sink();
        for (const k of [...S.stage.units.keys()]) S.stage.remove(k);
        S.G.root.visible = true;
        if (S.A.batch) S.A.batch.mesh.visible = true;
      },
      get active() { return S.stage.active; },
    },
  };
}
