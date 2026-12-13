// 対戦台の検査(監査 R4-L5・R4-L6): node --test tests/
// 1) 台そのものの描画の数(上面の印を1つに焼いたか) 2) 縦の並びで6体が重ならず、味方が画面の下・相手が上に分かれるか
//   本物のブラウザでの戦闘の描画回数は tools/audit/tech4_battle_perf.cjs(毎フレームの最大を上限と比べる)
import { register } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const map = { three: pathToFileURL(path.join(ROOT, 'vendor/three/three.module.js')).href, addons: pathToFileURL(path.join(ROOT, 'vendor/three/addons/')).href };
register('data:text/javascript,' + encodeURIComponent(`
const m = ${JSON.stringify(map)};
export async function resolve(s, c, next) {
  if (s === 'three') return { url: m.three, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: m.addons + s.slice(13), shortCircuit: true };
  return next(s, c);
}`));

async function makeStage(aspect) {
  const THREE = await import('three');
  const { createBattleStage } = await import(pathToFileURL(path.join(ROOT, 'src/render/battlestage.js')).href);
  const scene = new THREE.Scene();
  const D = { area: { accent: '#3f7fbf' }, bench: { base: { material: new THREE.MeshStandardMaterial() } } };
  const S = createBattleStage(D, { scene }, null, { material: new THREE.MeshStandardMaterial() });
  // フィールドのカメラ: 北東の上から主人公を見る(どの向きでも同じになるよう、斜めの向きで調べる)
  const camera = new THREE.PerspectiveCamera(25, aspect, 0.1, 500);
  const pos = new THREE.Vector3(10, 0, 8);
  camera.position.set(pos.x + 14, 30, pos.z + 22);
  S.rise(pos, camera);
  for (let i = 0; i < 40; i++) S.update(0.05);   // せり上がりきる
  return { THREE, S, camera, pos };
}

// 台の中の、描かれる Mesh の数(影の描画は castShadow の数)
function draws(S) {
  let main = 0, shadow = 0;
  S.group.traverseVisible((o) => { if (o.isMesh) { main++; if (o.castShadow) shadow++; } });
  return { main, shadow };
}

// 戦闘のカメラ(cameraGoal と同じ向き・距離)で、6体の頭と足の画面の位置
function project({ THREE, S, camera, pos }, units) {
  const cam = { fov: 25, camera, baseDistance: () => 40 };
  const g = S.cameraGoal(cam);
  const toCam = new THREE.Vector2(camera.position.x - pos.x, camera.position.z - pos.z).normalize();
  const d = g.zoom * 40, p = (g.pitch * Math.PI) / 180;
  const c = new THREE.PerspectiveCamera(25, camera.aspect, 0.1, 500);
  c.position.set(g.target.x + toCam.x * d * Math.cos(p), g.target.y + d * Math.sin(p), g.target.z + toCam.y * d * Math.cos(p));
  c.lookAt(g.target); c.updateMatrixWorld(); c.updateProjectionMatrix();
  S.group.updateMatrixWorld(true);
  const out = {};
  for (const [key, h] of units) {
    const m = S.units.get(key).mesh, w = new THREE.Vector3();
    m.getWorldPosition(w);
    const foot = w.clone().project(c), head = w.clone().setY(w.y + h).project(c);
    out[key] = { x: foot.x, foot: foot.y, head: head.y };
  }
  return out;
}

test('対戦台: 上面の印は1描画、台は 4 描画(影は 2)', async () => {
  for (const aspect of [844 / 390, 390 / 844]) {
    const { S } = await makeStage(aspect);
    const n = draws(S);
    assert.ok(n.main <= 4, `台の描画 ${n.main}(破線・立ち位置・帯を1つに焼いていない?)`);
    assert.ok(n.shadow <= 2, `台の影 ${n.shadow}`);
    // 上面は人形の影を受け、側面と真鍮の縁は影を落とす(まとめても見た目を落とさない)
    assert.ok(S.stage.children.find((o) => o.geometry?.type === 'CircleGeometry')?.receiveShadow, '上面が影を受けない');
    assert.equal(n.shadow, 2);
    assert.ok(S.stage.getObjectByName('stageDecals').geometry.attributes.position.count > 0);
  }
});

test('縦の戦闘: 6体(ぬし 1.6 倍こみ)が重ならず、味方は画面の下・相手は上に分かれる', async () => {
  const ctx = await makeStage(390 / 844);
  const { THREE, S } = ctx;
  // 足もとの半径 ~0.55 の人形(ぬしは 1.6 倍)。高さ 1.1
  const geo = (s = 1) => { const g = new THREE.BoxGeometry(1.1 * s, 1.1 * s, 1.1 * s).translate(0, 0.55 * s, 0); g.userData = { scale: s, height: 1.1 * s }; return g; };
  const keys = ['a0', 'a1', 'a2', 'f0', 'f1', 'f2'];
  for (const k of keys) S.place(k, geo(k === 'f0' ? 1.6 : 1), { side: k[0] === 'a' ? 'ally' : 'foe', slot: +k[1] });
  S.update(0.016);
  // 台の上で、足もとどうしの距離(ぬしは大きい分を足す)
  const R = (k) => 0.55 * 0.95 * (k === 'f0' ? 1.6 : 1);
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = S.units.get(keys[i]).base, b = S.units.get(keys[j]).base;
    const dist = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(dist > R(keys[i]) + R(keys[j]) + 0.35, `${keys[i]}-${keys[j]} が近い(${dist.toFixed(2)})`);
  }
  // 画面: 味方の足もとは、どれも相手の足もとより下
  const P = project(ctx, keys.map((k) => [k, 1.1 * 0.95 * (k === 'f0' ? 1.6 : 1)]));
  const allyTop = Math.max(...['a0', 'a1', 'a2'].map((k) => P[k].foot)), foeLow = Math.min(...['f0', 'f1', 'f2'].map((k) => P[k].foot));
  assert.ok(allyTop < foeLow, `味方の足もと(最も上 ${allyTop.toFixed(2)})が相手(最も下 ${foeLow.toFixed(2)})より下にない`);
  // 6体とも画面の横の中に入る
  for (const k of keys) assert.ok(Math.abs(P[k].x) < 0.92, `${k} が画面の横からはみ出す(${P[k].x.toFixed(2)})`);
});

test('横の戦闘: 並びと見下ろしの角度は前のまま(55° 振り・40°)', async () => {
  const { THREE, S, camera, pos } = await makeStage(844 / 390);
  assert.equal(S.cameraGoal(null).pitch, 40);
  const f = new THREE.Vector2(pos.x - camera.position.x, pos.z - camera.position.z).normalize().rotateAround(new THREE.Vector2(), (-55 * Math.PI) / 180);
  const old = [[-0.95, 0.9], [0.95, 0.9], [0, 2.05]];
  for (const side of ['ally', 'foe']) for (let k = 0; k < 3; k++) {
    const key = side[0] + k;
    S.place(key, new THREE.BoxGeometry(1, 1, 1), { side, slot: k });
    const [sx, sz] = old[k], d = side === 'ally' ? -sz : sz;
    const b = S.units.get(key).base;
    assert.ok(Math.abs(b.x - (sx * -f.y + d * f.x)) < 1e-6 && Math.abs(b.z - (sx * f.x + d * f.y)) < 1e-6, `${key} の位置が変わった`);
  }
});
