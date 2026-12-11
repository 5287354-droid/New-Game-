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

  let S = null;           // 今のエリアの一式
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e0a526', transparent: true, opacity: 0.85, depthWrite: false }));
  R.scene.add(ring);

  // ---- エリア ----
  function setArea(area, { gs, player = [0, 0, 0], dir = 1, puppets = [], objects } = {}) {
    if (S) {
      for (const o of [S.D.root, S.stage.group, S.A.player, S.A.batch?.mesh, ...S.B.list.map((r) => r.mesh)]) if (o) disposeTree(o);
    }
    const cutaway = createCutaway();
    const D = buildDiorama(area, R.scene, cutaway);
    const B = buildBuildings(D, R.scene);
    const G = createGimmicks(D, R, { accent: area.accent });
    const A = createActors(R.scene, forge);
    const stage = createBattleStage(D, R, forge);
    ring.material.color.set(area.accent || '#e0a526');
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
  function events(evs = [], field) {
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
    if (!S) return;
    const dt = Math.min(0.05, dtMs / 1000);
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
    // カメラ
    const ps = { l: p.l, x: p.x, z: p.z, pos: p.pos };
    let shadowRadius = 22;
    if (S.stage.active) { const g = S.stage.cameraGoal(); cam.follow(g.target); cam.setZoom(g.zoom); shadowRadius = g.shadowRadius; }
    else { cam.follow(p.pos); cam.setZoom(S.B.update(dt, ps, cam.camera)); }
    cam.update(dt);
    S.cutaway.update(dt, p.pos, cam.camera, S.B.forced);
    const focus = S.stage.active ? S.stage.cameraGoal().target : p.pos;
    ndc.copy(focus); ndc.y += 0.35; ndc.project(cam.camera);
    R.render(cam.camera, { focusY: THREE.MathUtils.clamp((ndc.y + 1) / 2, 0.2, 0.8), target: focus, shadowRadius });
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
    setQuality: (q) => R.setQuality(q), autoQuality: () => R.autoQuality(), get quality() { return R.quality; },
    setTimeOfDay: (t) => R.setTimeOfDay(TOD[t] || t),
    stats: () => R.stats(),
    // UI の吹き出し・数字の位置(画面の px)
    playerScreen: () => screenOf(_v.copy(S.p.pos).setY(S.p.pos.y + 0.8)),
    puppetScreen: (id) => { const q = S.puppets.get(id); return q ? screenOf(S.A.headOf(q.bid)) : null; },
    npcScreen: (id) => { const q = S.npcs.get(id); return q ? screenOf(S.A.headOf(q.bid)) : null; },
    // 戦闘の場(createBattleStage の関数をそのまま)。begin で対戦台が主人公の足もとからせり上がる
    battle: {
      async begin() { if (S.A.batch) S.A.batch.mesh.visible = false; await S.stage.rise(S.p.pos.clone(), cam.camera); },
      place: (key, geo, o) => S.stage.place(key, geo, o),
      remove: (key) => S.stage.remove(key),
      hop: (k, h) => S.stage.hop(k, h), lunge: (k, t) => S.stage.lunge(k, t), fall: (k) => S.stage.fall(k),
      wobble: (k, part) => S.stage.wobble(k, part), hitStop: (ms) => S.stage.hitStop(ms),
      swap: (a, b) => S.stage.swap(a, b), setSlot: (k, s) => S.stage.setSlot(k, s),
      anchors: () => S.stage.anchors(cam.camera, W, H),
      async end() { await S.stage.sink(); for (const k of [...S.stage.units.keys()]) S.stage.remove(k); if (S.A.batch) S.A.batch.mesh.visible = true; },
      get active() { return S.stage.active; },
    },
  };
}
