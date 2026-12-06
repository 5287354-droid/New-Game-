// 描画のアダプター。ゲーム(src/app/game.js)は描画をすべてここ経由で呼ぶ。
// いまは技術美術班の Phase 0 版(src/render/*)をつないでいる。Phase 2 版が届いたら、このファイルの中だけ差しかえる。
//
//   const R = await createRenderAdapter(canvas, { monsters })   // WebGL がなければ R.ok = false(全部なにもしない)
//   R.showArea(area, gs, opts)   エリアを組み立てる(ギミックの今の状態で)
//   R.refresh(gs, opened)        ギミックが動いた・宝箱を開けた → 地面と小物を組みなおす
//   R.setPlayer([l,x,z], dir, dur) / R.setPuppets(list) / R.rotateCam(±1) / R.gridDirs()
//   R.enterBattle(slots) / R.setBattleSlots(slots) / R.battleFx(type, key) / R.anchors() / R.leaveBattle()
//   R.frame(dt)                  毎フレーム
import * as THREE from 'three';
import * as G from '../core/grid.js';

const MAT_COLOR = { water: '#3f74b8', fire: '#e0562a', paper: '#eadfc4', stone: '#8f8b82', tin: '#a9b6c0', cloth: '#cf8aa8' };
const MARK = {
  chest: ['#8a5a32', [0.62, 0.42, 0.46]], chestOpen: ['#6b6258', [0.62, 0.18, 0.46]],
  item: ['#e0a526', [0.42, 0.3, 0.42]], socket: ['#1b1915', [0.7, 0.05, 0.7]],
  handle: ['#c0452f', [0.18, 0.7, 0.18]], dial: ['#f6f1e4', [0.7, 0.7, 0.12]], lampStation: ['#f2d06b', [0.3, 0.9, 0.3]],
  goal: ['#e0a526', [0.5, 1.1, 0.5]], clockface: ['#f6f1e4', [1.0, 1.0, 0.15]], exit: ['#ffffff', [0.8, 0.04, 0.8]],
  sign: ['#9a6a3e', [0.5, 0.55, 0.08]], pendulum: ['#c8a04a', [0.2, 1.4, 0.2]], post: ['#5a3f2c', [0.25, 0.8, 0.25]],
};

export async function createRenderAdapter(canvas, opts = {}) {
  const none = makeNull();
  let mods;
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) throw new Error('webgl2 がない');
    mods = await Promise.all([
      import('../render/renderer.js'), import('../render/camera.js'), import('../render/cutaway.js'),
      import('../render/diorama.js'), import('../render/buildings.js'), import('../render/materials.js'),
    ]);
  } catch (e) {
    console.warn('描画なしで動かす:', e.message);
    return none;
  }
  const [{ createRenderer }, { createDioramaCamera }, { createCutaway }, { buildDiorama, makePawnGeometry }, { buildBuildings }, { paint }] = mods;
  const R = createRenderer(canvas);
  const cam = createDioramaCamera();
  cam.attach(canvas);
  const species = Object.fromEntries((opts.monsters?.species || []).map((s) => [s.id, s]));

  // モンスター工房(戦闘の人形)。読めなければ駒で代わりにする
  let forge = null, forgeMat = null;
  try {
    const { createForge } = await import('../forge/forge.js');
    forge = await createForge({ url: 'assets/models/parts.glb', monsters: opts.monsters });
    forgeMat = forge.material('A');
  } catch (e) { console.warn('工房なし(駒で代わりにする):', e.message); }

  const pawnGeo = makePawnGeometry({ key: true });
  const st = {
    area: null, gs: null, D: null, B: null, cut: null, extra: [], markers: null, shadowMesh: null,
    player: { from: new THREE.Vector3(), to: new THREE.Vector3(), pos: new THREE.Vector3(), t: 1, dur: 0.2, dir: 3, face: Math.PI, l: 0, x: 0, z: 0 },
    puppets: new Map(), pupMesh: null, mode: 'field', battle: null, time: 0,
  };
  const playerMesh = new THREE.Mesh(pawnGeo, paint({ vertexColors: true, color: '#e0a526', roughness: 0.4, paintAmt: 0.06 }));
  playerMesh.castShadow = true; playerMesh.name = 'player';
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e0a526', transparent: true, opacity: 0.85, depthWrite: false }));
  const heldMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), paint({ color: '#e0a526', roughness: 0.5 }));
  heldMesh.visible = false;
  R.scene.add(playerMesh, ring, heldMesh);

  const floorY = (l, x, z) => {
    if (!st.area) return 0;
    const c = G.cell(st.area, st.gs, l, x, z);
    const L = st.area.levels[l];
    return ((L?.y || 0) + (c ? c.h : 0)) * 0.5;
  };
  const world = (l, x, z) => new THREE.Vector3(x, floorY(l, x, z), z);

  function disposeObj(o) {
    o.traverse?.((m) => { m.geometry?.dispose?.(); const ms = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []; ms.forEach((q) => q.dispose?.()); });
  }
  function clearArea() {
    for (const o of st.extra) { R.scene.remove(o); disposeObj(o); }
    st.extra = [];
  }

  // ギミックの今の状態で、地面の文字と高さを焼いたエリアの写し(回転台・ランプの影・置いた橋板)
  function bake(area, gs) {
    const levels = area.levels.map((L, l) => {
      const t = [...L.t], h = L.h.slice();
      for (let z = 0; z < L.d; z++) for (let x = 0; x < L.w; x++) {
        const i = z * L.w + x;
        const c = G.cell(area, gs, l, x, z);
        if (!c) continue;
        t[i] = c.t === 'C' ? 'x' : c.t === 'e' ? 'X' : c.t === 'v' ? 'x' : c.t;
        h[i] = c.h;
      }
      return { ...L, t: t.join(''), h };
    });
    return { ...area, levels };
  }

  function build(area, gs, opened) {
    clearArea();
    const before = new Set(R.scene.children);
    const cut = createCutaway();
    const baked = bake(area, gs);
    const D = buildDiorama(baked, R.scene, cut);
    const B = buildBuildings(D, R.scene);
    for (const c of R.scene.children) if (!before.has(c)) st.extra.push(c);
    st.D = D; st.B = B; st.cut = cut;
    buildMarkers(area, gs, opened);
  }

  function buildMarkers(area, gs, opened = []) {
    if (st.markers) { R.scene.remove(st.markers); disposeObj(st.markers); st.extra = st.extra.filter((o) => o !== st.markers); }
    const list = [];
    for (const o of area.objects) {
      let kind = o.type;
      if (kind === 'chest' && opened.includes(o.id)) kind = 'chestOpen';
      if (!MARK[kind]) continue;
      if (o.type === 'item') {
        const where = gs.items[o.item];
        if (where === 'held') continue;
        if (where && where !== 'home') {
          const s = area.objects.find((q) => q.id === where);
          if (s) { const [sx, sz] = G.objPos(area, gs, s); list.push({ kind, l: s.l, x: sx, z: sz }); }
          continue;
        }
      }
      if (o.type === 'exit' && area.objects.some((q) => q.type === 'exit' && q.to === o.to && q.id < o.id && Math.abs(q.x - o.x) + Math.abs(q.z - o.z) === 1)) continue;
      let p;
      try { p = G.objPos(area, gs, o); } catch { p = [o.x, o.z]; }
      list.push({ kind, l: o.l, x: p[0], z: p[1] });
    }
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(geo, paint({ roughness: 0.6, paintAmt: 0.15 }), Math.max(1, list.length));
    const m = new THREE.Matrix4(), c = new THREE.Color();
    list.forEach((it, i) => {
      const [col, s] = MARK[it.kind];
      m.makeScale(...s).setPosition(it.x, floorY(it.l, it.x, it.z) + 0.01, it.z);
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set(col));
    });
    mesh.count = list.length;
    mesh.castShadow = true; mesh.name = 'markers';
    R.scene.add(mesh); st.extra.push(mesh); st.markers = mesh;
  }

  function puppetMesh() {
    if (st.pupMesh) return st.pupMesh;
    const m = new THREE.InstancedMesh(pawnGeo, paint({ vertexColors: true, roughness: 0.45, paintAmt: 0.08 }), 32);
    m.castShadow = true; m.count = 0; m.name = 'puppets';
    R.scene.add(m);
    st.pupMesh = m;
    return m;
  }

  // ---------- 戦闘の台 ----------
  const STAGE = new THREE.Vector3(-200, 0, -200);
  const stage = new THREE.Group();
  stage.position.copy(STAGE);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.4, 0.8, 48), paint({ color: '#7c9f4b', roughness: 0.9, paintAmt: 0.4 }));
  disc.position.y = -0.4; disc.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(6.45, 6.6, 0.5, 48), paint({ color: '#5a3f2c', roughness: 0.8 }));
  rim.position.y = -0.7;
  const mat = new THREE.Mesh(new THREE.BoxGeometry(40, 0.2, 40), paint({ color: '#2f5d4a', roughness: 0.95 }));
  mat.position.y = -1.05; mat.receiveShadow = true;
  stage.add(disc, rim, mat);
  stage.visible = false;
  R.scene.add(stage);
  const bCam = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const SLOT_POS = { a0: [-1.4, 2.2], a1: [1.4, 2.2], a2: [0, 4.2], e0: [-1.4, -2.2], e1: [1.4, -2.2], e2: [0, -4.2] };

  function monMesh(mon) {
    if (forge) {
      try {
        const osagari = {};
        for (const s of ['head', 'back', 'tail']) { const p = mon.parts?.[s]; if (p) osagari[s] = { from: p.from, star: p.star, ...(p.shiny ? { shinyFrom: p.from } : {}) }; }
        const geo = forge.build({ species: mon.sp, shiny: !!mon.shiny, osagari });
        const mesh = new THREE.Mesh(geo, forgeMat);
        const sc = (geo.userData.scale || 1) * 1.6;
        mesh.scale.setScalar(sc);
        mesh.castShadow = true;
        mesh.userData.h = (geo.userData.height || 1) * sc;
        return mesh;
      } catch (e) { console.warn('工房で組めない', mon.sp, e.message); }
    }
    const mesh = new THREE.Mesh(pawnGeo, paint({ vertexColors: true, color: MAT_COLOR[species[mon.sp]?.mat] || '#999', roughness: 0.45 }));
    mesh.scale.setScalar(mon.isBoss ? 2.4 : 1.6);
    mesh.castShadow = true;
    mesh.userData.h = 0.8 * mesh.scale.x;
    return mesh;
  }

  function placeSlots(slots) {
    const b = st.battle;
    for (const [slot, info] of Object.entries(slots)) {
      let e = b.meshes.get(slot);
      if (!info) { if (e) { stage.remove(e.mesh); b.meshes.delete(slot); } continue; }
      if (!e || e.uid !== info.id) {
        if (e) stage.remove(e.mesh);
        e = { uid: info.id, mesh: monMesh(info.mon), hop: 0, shake: 0, down: false };
        b.meshes.set(slot, e);
        stage.add(e.mesh);
      }
      const [x, z] = SLOT_POS[slot];
      e.base = new THREE.Vector3(x, 0, z);
      e.mesh.position.copy(e.base);
      e.mesh.rotation.y = slot[0] === 'a' ? Math.PI : 0;
      e.down = !info.alive;
    }
  }

  const api = {
    ok: true, R, cam,
    get quality() { return R.quality; },
    setQuality(q) { R.setQuality(q); },
    showArea(area, gs, o = {}) {
      st.area = area; st.gs = gs;
      build(area, gs, o.opened || []);
      ring.material.color.set(area.accent || '#e0a526');
      for (const [, p] of st.puppets) p.dead = true;
      st.puppets.clear();
      if (o.player) api.setPlayer(o.player, o.dir ?? 3, 0);
      cam.snap();
    },
    refresh(gs, opened) { if (!st.area) return; st.gs = gs; build(st.area, gs, opened || []); api.setPlayer([st.player.l, st.player.x, st.player.z], st.player.dir, 0); },
    refreshMarkers(gs, opened) { if (st.area) { st.gs = gs; buildMarkers(st.area, gs, opened || []); } },
    setHeld(item) { heldMesh.visible = !!item; },
    setPlayer([l, x, z], dir, durMs = 0) {
      const P = st.player;
      P.l = l; P.x = x; P.z = z; P.dir = dir;
      P.from.copy(P.pos); P.to.copy(world(l, x, z));
      P.dur = Math.max(0.001, durMs / 1000); P.t = durMs ? 0 : 1;
      if (!durMs) P.pos.copy(P.to);
    },
    setPuppets(list) {
      const seen = new Set();
      for (const p of list) {
        seen.add(p.id);
        let q = st.puppets.get(p.id);
        const to = world(p.l, p.x, p.z);
        if (!q) { q = { pos: to.clone(), from: to.clone(), to: to.clone(), t: 1, sp: p.sp, rare: p.rare }; st.puppets.set(p.id, q); }
        else if (!q.to.equals(to)) { q.from.copy(q.pos); q.to.copy(to); q.t = 0; }
        q.dir = p.dir;
      }
      for (const k of [...st.puppets.keys()]) if (!seen.has(k)) st.puppets.delete(k);
    },
    rotateCam(d) { cam.rotate(d); },
    gridDirs() { return cam.gridDirs(); },
    // 戦闘: slots = { a0:{id, mon, alive}, a1, a2, e0, e1, e2 }
    enterBattle(slots, accent) {
      st.mode = 'battle';
      st.battle = { meshes: new Map() };
      disc.material.color.set(accent || '#7c9f4b');
      stage.visible = true;
      placeSlots(slots);
    },
    setBattleSlots(slots) { if (st.battle) placeSlots(slots); },
    battleFx(type, slot) {
      const e = st.battle?.meshes.get(slot);
      if (!e) return;
      if (type === 'act') e.hop = 1;
      if (type === 'hit') e.shake = 1;
      if (type === 'faint') e.down = true;
      if (type === 'revive') e.down = false;
    },
    anchors() {
      if (!st.battle) return {};
      const out = {}, v = new THREE.Vector3();
      const { w, h } = R.size();
      for (const [slot, e] of st.battle.meshes) {
        v.copy(e.mesh.position).add(stage.position); v.y += (e.mesh.userData.h || 1.2) + 0.2;
        v.project(bCam);
        out[slot] = { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h };
      }
      return out;
    },
    leaveBattle() {
      if (!st.battle) return;
      for (const [, e] of st.battle.meshes) { stage.remove(e.mesh); e.mesh.geometry !== pawnGeo && e.mesh.geometry.dispose(); }
      st.battle = null; stage.visible = false; st.mode = 'field';
    },
    resize() {
      const w = innerWidth, h = innerHeight;
      R.resize(w, h); cam.setAspect(w / h);
      bCam.aspect = w / h; bCam.updateProjectionMatrix();
    },
    frame(dt) {
      st.time += dt;
      if (st.mode === 'battle') {
        const portrait = bCam.aspect < 1;
        bCam.position.set(STAGE.x + Math.sin(st.time * 0.15) * 1.2, STAGE.y + (portrait ? 13 : 8.5), STAGE.z + (portrait ? 17 : 13));
        bCam.lookAt(STAGE.x, STAGE.y + 0.6, STAGE.z - 0.3);
        for (const [, e] of st.battle.meshes) {
          e.hop = Math.max(0, e.hop - dt * 3); e.shake = Math.max(0, e.shake - dt * 4);
          e.mesh.position.copy(e.base);
          e.mesh.position.y += Math.sin(e.hop * Math.PI) * 0.6;
          e.mesh.position.x += Math.sin(st.time * 60) * e.shake * 0.15;
          e.mesh.rotation.z += ((e.down ? Math.PI / 2 : 0) - e.mesh.rotation.z) * Math.min(1, dt * 8);
        }
        R.render(bCam, { focusY: 0.5, target: STAGE });
        return;
      }
      if (!st.area) { R.render(cam.camera, {}); return; }
      const P = st.player;
      if (P.t < 1) { P.t = Math.min(1, P.t + dt / P.dur); P.pos.lerpVectors(P.from, P.to, P.t); }
      const goal = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][P.dir] ?? 0;
      let df = goal - P.face; df = Math.atan2(Math.sin(df), Math.cos(df)); P.face += df * Math.min(1, dt * 14);
      playerMesh.position.copy(P.pos); playerMesh.position.y += P.t < 1 ? Math.sin(P.t * Math.PI) * 0.08 : 0; playerMesh.rotation.y = P.face;
      ring.position.copy(P.pos); ring.position.y += 0.012;
      heldMesh.position.copy(P.pos); heldMesh.position.y += 1.05; heldMesh.rotation.y += dt;
      // 人形
      const pm = puppetMesh();
      let i = 0;
      const m = new THREE.Matrix4(), c = new THREE.Color();
      for (const [, q] of st.puppets) {
        if (i >= 32) break;
        if (q.t < 1) { q.t = Math.min(1, q.t + dt / 0.35); q.pos.lerpVectors(q.from, q.to, q.t); }
        const s = q.rare ? 1.25 : 1;
        m.makeRotationY([Math.PI / 2, 0, -Math.PI / 2, Math.PI][q.dir] ?? 0).scale(new THREE.Vector3(s, s, s)).setPosition(q.pos.x, q.pos.y + (q.t < 1 ? Math.sin(q.t * Math.PI) * 0.1 : 0), q.pos.z);
        pm.setMatrixAt(i, m); pm.setColorAt(i, c.set(species[q.sp]?.color || MAT_COLOR[species[q.sp]?.mat] || '#999'));
        i++;
      }
      pm.count = i; pm.instanceMatrix.needsUpdate = true; if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
      cam.follow(P.pos);
      const ps = { l: P.l, x: P.x, z: P.z, pos: P.pos };
      const zoom = st.B ? st.B.update(dt, ps, cam.camera) : 1;
      cam.setZoom(zoom);
      cam.update(dt);
      st.cut?.update(dt, P.pos, cam.camera, st.B?.forced);
      const ndc = P.pos.clone(); ndc.y += 0.35; ndc.project(cam.camera);
      R.render(cam.camera, { focusY: THREE.MathUtils.clamp((ndc.y + 1) / 2, 0.15, 0.85), target: P.pos });
    },
    // 画面の点 → マス [l, x, z](主人公の階の床の高さで)
    pick(cx, cy, l) {
      if (!st.area) return null;
      const { w, h } = R.size();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((cx / w) * 2 - 1, -(cy / h) * 2 + 1), cam.camera);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -st.player.pos.y);
      const hit = new THREE.Vector3();
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      const x = Math.round(hit.x), z = Math.round(hit.z);
      const L = st.area.levels[l];
      if (!L || x < 0 || z < 0 || x >= L.w || z >= L.d) return null;
      return [l, x, z];
    },
    stats() { return { ...R.stats(), quality: R.quality, mode: st.mode }; },
    insideBuilding() { return !!st.B?.list.find((r) => st.B.inside(r.b, { l: st.player.l, x: st.player.x, z: st.player.z })); },
  };
  return api;
}

function makeNull() {
  const noop = () => {};
  return {
    ok: false, quality: 'low', setQuality: noop, showArea: noop, refresh: noop, refreshMarkers: noop, setHeld: noop, setPlayer: noop, setPuppets: noop,
    pick: () => null, rotateCam: noop, gridDirs: () => ({ up: [0, -1], right: [1, 0] }), enterBattle: noop, setBattleSlots: noop, battleFx: noop, anchors: () => ({}),
    leaveBattle: noop, resize: noop, frame: noop, stats: () => ({ calls: 0, triangles: 0, quality: 'none' }), insideBuilding: () => false,
  };
}
