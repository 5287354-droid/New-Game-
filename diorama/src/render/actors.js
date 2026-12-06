// フィールドの人形: 主人公(見習いの人形)と、魔物・村人(forge の魔物)。
//
//   const A = createActors(scene, forge, { scale: 0.7 });   // forge = createForge(...) の戻り値(null なら仮の駒)
//   const pl = A.player;                       // 主人公の Mesh(scene に入れてある)。pl.position / rotation.y を動かす
//   A.walkPose(pl, t)                          // 歩きのぽよん(t = 0..1 の1歩の進み)
//   const id = A.spawn('nejiko', { pos, yaw, shiny, osagari, boss })   // フィールドの魔物(全員で1描画)
//   A.move(id, pos, yaw, { hop })              // 位置と向き(hop = 0..1 の跳ね)
//   A.show(id, v) / A.remove(id)
//   A.placeNPCs(area, D, worldPos?)            // area.objects の npc(model = 種)を置く。戻り値 { [npcId]: id }
//   A.update(dt)                               // 待機中の、ゆっくりした息(つぶれと伸び)
//   A.headOf(id) → Vector3                     // 頭の位置(UI の吹き出し・数字に使う)
//
// 主人公は「ネジマキ村の見習いの人形」: 丸い頭のソフビ人形、藍の上着、山吹のスカーフ、背中にねじ巻き。
// 目は ART_BIBLE §1-3 の規格(暗いガラス玉、半径 0.075、左右 ±0.135、正面 +Z)。forge と同じ A+ の材質で塗る。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, colored, m4 } from './materials.js';

const SLOT = { body: 0, accent: 1, eye: 2 };
const MAT = { water: 0, fire: 1, paper: 2, stone: 3, tin: 4, cloth: 5 };

// forge の材質が読む属性(aMat・aPart)をつけた形を作る
function piece(geo, color, slot, mat, mtx) {
  const g = (geo.index ? geo.toNonIndexed() : geo).clone();
  if (mtx) g.applyMatrix4(mtx);
  const n = g.attributes.position.count;
  const c = new THREE.Color(color);
  const col = new Float32Array(n * 3), am = new Float32Array(n * 4), ap = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    col.set([c.r, c.g, c.b], i * 3);
    am.set([slot, mat, 0, 0], i * 4);
    ap.set([g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i), slot === SLOT.eye ? 1 : 0], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(am, 4));
  g.setAttribute('aPart', new THREE.BufferAttribute(ap, 4));
  g.deleteAttribute('uv');
  return g;
}

export function makePlayerGeometry() {
  const BODY = '#3d6688', ACC = '#e0a526', SKIN = '#f0dcc2', SHOE = '#4a3426';
  const P = [];
  // 足の裏の平ら(台に立つ)+ 靴
  for (const sx of [-1, 1]) P.push(piece(new THREE.SphereGeometry(0.085, 12, 8), SHOE, SLOT.body, MAT.cloth, m4(sx * 0.09, 0.045, 0.02).multiply(new THREE.Matrix4().makeScale(1, 0.6, 1.3))));
  // 上着(すそが広がったつりがね形)
  const prof = [[0.0, 0.07], [0.19, 0.07], [0.23, 0.12], [0.22, 0.24], [0.18, 0.38], [0.13, 0.5], [0.0, 0.52]].map(([r, y]) => new THREE.Vector2(r, y));
  P.push(piece(new THREE.LatheGeometry(prof, 20), BODY, SLOT.body, MAT.cloth));
  // スカーフ(差し色)と、すそ結び
  P.push(piece(new THREE.TorusGeometry(0.13, 0.05, 8, 20), ACC, SLOT.accent, MAT.cloth, m4(0, 0.5, 0, 0, Math.PI / 2)));
  P.push(piece(new THREE.BoxGeometry(0.07, 0.16, 0.04), ACC, SLOT.accent, MAT.cloth, m4(0.06, 0.4, 0.15, 0, 0.2, 0.25)));
  // 腕(短い)
  for (const sx of [-1, 1]) P.push(piece(new THREE.CapsuleGeometry(0.05, 0.14, 4, 8), BODY, SLOT.body, MAT.cloth, m4(sx * 0.2, 0.33, 0.02, 0, 0, sx * 0.35)));
  // 頭(ロウのようになめらかなソフビ)
  P.push(piece(new THREE.SphereGeometry(0.25, 24, 16), SKIN, SLOT.body, MAT.fire, m4(0, 0.76, 0).multiply(new THREE.Matrix4().makeScale(1, 0.94, 0.96))));
  // ぼうし: 平たい丸ぼうしと、つまみ(差し色)
  P.push(piece(new THREE.SphereGeometry(0.22, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), BODY, SLOT.body, MAT.cloth, m4(0, 0.86, -0.02, 0, -0.18, 0).multiply(new THREE.Matrix4().makeScale(1.08, 0.55, 1.08))));
  P.push(piece(new THREE.SphereGeometry(0.045, 8, 6), ACC, SLOT.accent, MAT.cloth, m4(0, 0.99, -0.04)));
  // 目(規格)
  for (const sx of [-1, 1]) P.push(piece(new THREE.SphereGeometry(0.075, 14, 10), '#0d1424', SLOT.eye, MAT.water, m4(sx * 0.135, 0.76, 0.2)));
  // 背中のねじ巻き(真鍮)
  P.push(piece(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8), ACC, SLOT.accent, MAT.tin, m4(0, 0.34, -0.25, 0, Math.PI / 2)));
  P.push(piece(new THREE.TorusGeometry(0.07, 0.022, 6, 14), ACC, SLOT.accent, MAT.tin, m4(-0.07, 0.34, -0.33)));
  P.push(piece(new THREE.TorusGeometry(0.07, 0.022, 6, 14), ACC, SLOT.accent, MAT.tin, m4(0.07, 0.34, -0.33)));
  const g = mergeGeometries(P);
  g.computeBoundingBox();
  g.userData = { species: 'player', height: g.boundingBox.max.y, triangles: g.attributes.position.count / 3 };
  return g;
}

export function createActors(scene, forge, { scale = 0.7, max = 32 } = {}) {
  const material = forge ? forge.material('A+') : paint({ vertexColors: true, roughness: 0.4, paintAmt: 0.05 });
  const player = new THREE.Mesh(makePlayerGeometry(), material);
  player.castShadow = true; player.receiveShadow = true;
  player.name = 'player';
  player.scale.setScalar(scale);
  scene.add(player);

  const batch = forge ? forge.batch(material, { max }) : null;
  if (batch) {
    batch.mesh.name = 'fieldMonsters';
    // フィールドの魔物は影の描画をしない(三角形が倍になるため)。かわりに足もとに丸い影の札を置く(1回の描画)
    batch.mesh.castShadow = false;
    scene.add(batch.mesh);
  }
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, color: '#1c1830' }), max);
  blobs.name = 'monsterBlobs'; blobs.count = 0; blobs.renderOrder = 2; blobs.frustumCulled = false;
  if (batch) batch.mesh.add(blobs);
  const list = new Map(); // id → { geo, pos, yaw, s, hop, phase, h }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();

  function write(id) {
    const a = list.get(id);
    const breath = 1 + Math.sin(a.phase) * 0.025;
    const hop = a.hop > 0 ? Math.sin(a.hop * Math.PI) : 0;
    _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a.yaw);
    _v.set(a.s * (1 + hop * 0.06), a.s * breath * (1 + hop * 0.1 - (a.hop > 0.9 ? 0.15 : 0)), a.s * (1 + hop * 0.06));
    _m.compose(new THREE.Vector3(a.pos.x, a.pos.y + hop * 0.25 * a.s, a.pos.z), _q, _v);
    batch.move(id, _m);
    const bi = a.blob;
    _m.compose(new THREE.Vector3(a.pos.x, a.pos.y + 0.02, a.pos.z), new THREE.Quaternion(), _v.set(a.s * 0.9 * (1 - hop * 0.3), 1, a.s * 0.9 * (1 - hop * 0.3)));
    blobs.setMatrixAt(bi, _m); blobs.instanceMatrix.needsUpdate = true;
  }

  function spawn(species, { pos = new THREE.Vector3(), yaw = 0, shiny = false, osagari, boss = false, s } = {}) {
    if (!batch) return -1;
    const geo = forge.build({ species, shiny, osagari });
    const sc = (s ?? scale) * (boss ? geo.userData.scale : 1);
    const id = batch.add(geo, new THREE.Matrix4());
    list.set(id, { geo, pos: pos.clone(), yaw, s: sc, hop: 0, phase: Math.random() * 6.28, h: geo.userData.height, blob: blobs.count++ });
    write(id);
    return id;
  }

  function placeNPCs(area, D, worldPos) {
    const out = {};
    for (const o of area.objects) {
      if (o.type !== 'npc' || !o.model) continue;
      const pos = worldPos ? worldPos(o) : new THREE.Vector3(o.x, D.floorY(o.l, o.x, o.z), o.z);
      out[o.id] = spawn(o.model, { pos, yaw: Math.PI * ((o.x * 7 + o.z) % 4) / 2 });
    }
    return out;
  }

  return {
    player, material, batch, list,
    spawn, placeNPCs,
    move(id, pos, yaw, { hop = 0 } = {}) { const a = list.get(id); if (!a) return; a.pos.copy(pos); if (yaw !== undefined) a.yaw = yaw; a.hop = hop; write(id); },
    show(id, v) { batch?.show(id, v); },
    remove(id) {
      if (!list.has(id)) return;
      const a = list.get(id);
      batch.remove(id); a.geo.dispose(); list.delete(id);
      // 影の札は最後の1枚と入れかえて詰める
      const lastI = blobs.count - 1;
      for (const b of list.values()) if (b.blob === lastI) { b.blob = a.blob; write([...list].find(([, v]) => v === b)[0]); }
      blobs.count = lastI;
    },
    headOf(id, out = new THREE.Vector3()) { const a = list.get(id); return a ? out.set(a.pos.x, a.pos.y + a.h * a.s, a.pos.z) : out; },
    walkPose(mesh, t) {
      const hop = Math.sin(t * Math.PI);
      mesh.scale.set(scale * (1 + hop * 0.04), scale * (1 + hop * 0.06), scale * (1 + hop * 0.04));
      mesh.rotation.z = Math.sin(t * Math.PI * 2) * 0.08;
      return hop * 0.09;
    },
    update(dt) {
      for (const [id, a] of list) { a.phase += dt * 2.2; write(id); }
    },
  };
}
