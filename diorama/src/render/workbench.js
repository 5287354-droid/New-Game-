// 作業台: ジオラマの台(断面の地層)・カッターマット・机・巨大な道具。
// 卓上ランプは主光の向きの理由。かさの向きは setLamp(光の向き) でなめらかに変わる(ランプの森の東・真上・西)。
// 「現実」の層なので、ジオラマより彩度を低く(ART_BIBLE §2-3)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, colored, m4, mulberry, canvasTex } from './materials.js';

export const BASE_H = 1.8;

const nonIdx = (g) => (g.index ? g.toNonIndexed() : g);

export function buildWorkbench(root, W, D, { round = false, lightDir } = {}) {
  const g = new THREE.Group();
  g.name = 'workbench';
  root.add(g);
  const cx = (W - 1) / 2, cz = (D - 1) / 2;
  const M = 0.35;
  const deskY = -BASE_H;

  // 台の断面テクスチャ(上から: 草のフロック / 土 / 発泡材 / 合板 / 黒い額縁)
  const strata = canvasTex(64, 512, (c, w, h) => {
    const r = mulberry(5);
    const band = (y0, y1, color) => { c.fillStyle = color; c.fillRect(0, y0 * h, w, (y1 - y0) * h); };
    band(0, 0.06, '#6f8a4a');
    band(0.06, 0.3, '#7b5a3c');
    for (let i = 0; i < 400; i++) { c.fillStyle = r() < 0.5 ? '#5e432c' : '#9a7652'; c.fillRect(r() * w, (0.06 + r() * 0.24) * h, 2, 2); }
    for (let x = 0; x < w; x += 2) { c.fillStyle = '#6f8a4a'; c.fillRect(x, 0.055 * h, 2, r() * 0.03 * h); }
    band(0.3, 0.42, '#efe9dc');
    for (let i = 0; i < 120; i++) { c.fillStyle = '#d9d0bd'; c.beginPath(); c.arc(r() * w, (0.3 + r() * 0.12) * h, 1.5, 0, 7); c.fill(); }
    band(0.42, 0.9, '#a77b4f');
    for (let k = 0; k < 7; k++) band(0.42 + k * 0.068, 0.42 + k * 0.068 + 0.012, k % 2 ? '#7e5734' : '#c69a68');
    band(0.9, 1, '#2a201a');
  });
  let baseGeo;
  if (round) {
    baseGeo = new THREE.CylinderGeometry(W / 2 + 0.4, W / 2 + 0.4, BASE_H, 48);
    const uv = baseGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) if (baseGeo.attributes.normal.getY(i) !== 0) uv.setXY(i, 0.5, 0.8);
  } else {
    baseGeo = new THREE.BoxGeometry(W + M * 2, BASE_H, D + M * 2);
    const uv = baseGeo.attributes.uv;
    for (let f = 2; f <= 3; f++) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, 0.5, 0.8); // 上面 = 土の色
  }
  const base = new THREE.Mesh(baseGeo, paint({ map: strata, roughness: 0.9, paintAmt: 0.25 }));
  base.position.set(cx, -BASE_H / 2 - 0.001, cz);
  base.receiveShadow = true; base.castShadow = true;
  base.name = 'base';
  g.add(base);

  // カッターマット(くすんだ青緑。方眼・5ごとの太線・目盛りの数字・角度の線)
  const MW = Math.max(96, W + 50), MD = Math.max(76, D + 40);
  const mat = canvasTex(2048, Math.round((2048 * MD) / MW), (c, w, h) => {
    const s = w / MW;
    c.fillStyle = '#33574d'; c.fillRect(0, 0, w, h);
    for (let i = 0; i <= MW; i++) { c.fillStyle = i % 5 ? 'rgba(220,235,225,0.18)' : 'rgba(230,242,232,0.42)'; c.fillRect(i * s, 0, i % 5 ? 1 : 2.5, h); }
    for (let j = 0; j <= MD; j++) { c.fillStyle = j % 5 ? 'rgba(220,235,225,0.18)' : 'rgba(230,242,232,0.42)'; c.fillRect(0, j * s, w, j % 5 ? 1 : 2.5); }
    c.strokeStyle = 'rgba(230,242,232,0.35)'; c.lineWidth = 2;
    for (const a of [30, 45, 60]) { c.beginPath(); c.moveTo(w - 4 * s, h - 4 * s); c.lineTo(w - 4 * s - Math.cos(a * Math.PI / 180) * 40 * s, h - 4 * s - Math.sin(a * Math.PI / 180) * 40 * s); c.stroke(); }
    c.fillStyle = 'rgba(235,245,238,0.7)'; c.font = `bold ${Math.round(s * 0.9)}px "Barlow Condensed", sans-serif`;
    for (let i = 5; i < MW; i += 5) { c.fillText(String(i), i * s + 3, s * 1.2); c.fillText(String(i), i * s + 3, h - s * 0.4); }
    for (let j = 5; j < MD; j += 5) c.fillText(String(j), s * 0.3, j * s - 3);
    c.font = `bold ${Math.round(s * 1.6)}px sans-serif`;
    c.fillText('SELF HEALING  CUTTING MAT  A0', s * 4, h - s * 2);
  });
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(MW, 0.25, MD), paint({ map: mat, roughness: 0.8, paintAmt: 0.06 }));
  matMesh.position.set(cx + 6, deskY - 0.125, cz + 4);
  matMesh.receiveShadow = true;
  matMesh.name = 'cuttingMat';
  g.add(matMesh);

  // 机(木の天板)
  const wood = canvasTex(512, 512, (c, w, h) => {
    const r = mulberry(9);
    c.fillStyle = '#6e5038'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(${r() < 0.5 ? '50,30,18' : '150,110,75'},${0.15 + r() * 0.2})`; c.lineWidth = 1 + r() * 2; c.beginPath(); const y = r() * h; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 20, w * 0.6, y + (r() - 0.5) * 20, w, y); c.stroke(); }
    for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(30,18,10,0.6)'; c.fillRect(0, (k * h) / 4, w, 2); }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(10, 10);
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), paint({ map: wood, roughness: 0.6, paintAmt: 0.1 }));
  desk.position.set(cx, deskY - 0.26, cz);
  desk.receiveShadow = true;
  desk.name = 'desk';
  g.add(desk);

  // 巨大な道具(頂点色で1つにまとめる)
  const parts = [];
  const P = (geo, color, mm) => parts.push(colored(nonIdx(geo), color, mm));
  const y0 = deskY;
  // ペン立て(右奥)
  const px = cx + W * 0.5 + 13, pz = cz - D * 0.5 - 4;
  P(new THREE.CylinderGeometry(4, 3.7, 10, 24, 1, true), '#3e4a56', m4(px, y0 + 5, pz));
  P(new THREE.CylinderGeometry(3.7, 3.7, 0.4, 24), '#3e4a56', m4(px, y0 + 0.2, pz));
  P(new THREE.TorusGeometry(3.85, 0.25, 6, 24), '#2e3640', m4(px, y0 + 10, pz, 0, Math.PI / 2));
  const pens = [['#c9ad52', 0.25, 0.15], ['#a5584a', -0.2, 0.3], ['#41557f', 0.1, -0.28], ['#2d2a26', -0.3, -0.12], ['#6c8456', 0.32, -0.05]];
  pens.forEach(([c, tx, tz], i) => {
    const len = 17 + i * 1.3;
    const mm = new THREE.Matrix4().compose(new THREE.Vector3(px + tx * 4, y0 + len / 2 + 0.6, pz + tz * 4), new THREE.Quaternion().setFromEuler(new THREE.Euler(tz * 0.5, 0, -tx * 0.5)), new THREE.Vector3(1, 1, 1));
    P(new THREE.CylinderGeometry(0.55, 0.55, len, i === 0 ? 6 : 12), c, mm);
    P(new THREE.ConeGeometry(0.55, 1.2, 12), i === 0 ? '#e6d2ab' : '#e2ded4', new THREE.Matrix4().multiplyMatrices(mm, new THREE.Matrix4().makeTranslation(0, len / 2 + 0.6, 0)));
  });
  // ピンセット(左手前に置きっぱなし)
  const tx0 = cx - W * 0.5 - 7, tz0 = cz + D * 0.5 + 3;
  P(new THREE.BoxGeometry(0.9, 0.35, 22), '#c3c8cc', m4(tx0, y0 + 0.2, tz0, 0.5).multiply(new THREE.Matrix4().makeTranslation(0.55, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(0.04)));
  P(new THREE.BoxGeometry(0.9, 0.35, 22), '#b5babe', m4(tx0, y0 + 0.2, tz0, 0.5).multiply(new THREE.Matrix4().makeTranslation(-0.55, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(-0.04)));
  // プラモのランナー(右手前)
  const rnx = cx + W * 0.5 + 9, rnz = cz + D * 0.5 + 7, RG = '#d4d0c8';
  P(new THREE.BoxGeometry(14, 0.5, 0.5), RG, m4(rnx, y0 + 0.25, rnz - 4.5));
  P(new THREE.BoxGeometry(14, 0.5, 0.5), RG, m4(rnx, y0 + 0.25, rnz + 4.5));
  P(new THREE.BoxGeometry(0.5, 0.5, 9.5), RG, m4(rnx - 7, y0 + 0.25, rnz));
  P(new THREE.BoxGeometry(0.5, 0.5, 9.5), RG, m4(rnx + 7, y0 + 0.25, rnz));
  P(new THREE.BoxGeometry(14, 0.35, 0.35), RG, m4(rnx, y0 + 0.2, rnz));
  for (let i = 0; i < 4; i++) {
    P(new THREE.CylinderGeometry(1.1, 1.1, 0.4, 16), RG, m4(rnx - 5 + i * 3.3, y0 + 0.25, rnz - 2.2));
    P(new THREE.BoxGeometry(1.6, 0.4, 1.0), RG, m4(rnx - 5 + i * 3.3, y0 + 0.25, rnz + 2.2));
  }
  // 塗料のびん(左)
  const jx = cx - W * 0.5 - 8, jz = cz + 3;
  for (const [dx, dz, c] of [[0, 0, '#a95a46'], [1, 6, '#c29a45']]) {
    P(new THREE.CylinderGeometry(2.4, 2.4, 3.6, 20), '#c4d0d4', m4(jx + dx, y0 + 1.8, jz + dz));
    P(new THREE.CylinderGeometry(2.0, 2.0, 2.6, 20), c, m4(jx + dx, y0 + 1.4, jz + dz));
    P(new THREE.CylinderGeometry(2.5, 2.5, 1.0, 20), '#2a2622', m4(jx + dx, y0 + 4.1, jz + dz));
  }
  const giantMat = paint({ vertexColors: true, roughness: 0.45, paintAmt: 0.06, side: THREE.DoubleSide });
  const giants = new THREE.Mesh(mergeGeometries(parts), giantMat);
  giants.castShadow = giants.receiveShadow = true;
  giants.name = 'giants';
  g.add(giants);

  // 定規(金属。上面だけ目盛り、ほかの面は目盛りのない端の色)
  const ticks = canvasTex(128, 2048, (c, w, h) => {
    c.fillStyle = '#bcc2c6'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#1f2326';
    const n = 300;
    for (let i = 0; i <= n; i++) {
      const y = (i / n) * h;
      const len = i % 10 === 0 ? 0.42 : i % 5 === 0 ? 0.3 : 0.18;
      c.fillRect(0, y, w * len, 1.6);
      if (i % 10 === 0) { c.save(); c.translate(w * 0.5, y + 4); c.font = 'bold 20px "Barlow Condensed", sans-serif'; c.fillText(String(i / 10), 0, 14); c.restore(); }
    }
  });
  const rulerGeo = new THREE.BoxGeometry(4.2, 0.28, Math.max(56, D + 24));
  const ruv = rulerGeo.attributes.uv;
  for (let f = 0; f < 6; f++) if (f !== 2) for (let k = 0; k < 4; k++) ruv.setXY(f * 4 + k, 0.97, 0.5);
  const ruler = new THREE.Mesh(rulerGeo, paint({ map: ticks, metalness: 0.55, roughness: 0.35, paintAmt: 0.05 }));
  ruler.position.set(cx + W * 0.5 + 4.5, y0 + 0.14, cz + 2);
  ruler.rotation.y = 0.06;
  ruler.castShadow = ruler.receiveShadow = true;
  ruler.name = 'ruler';
  g.add(ruler);

  // ---- 卓上ランプ(土台・腕・かさ。光そのものなので影は落とさない) ----
  const lampMat = paint({ vertexColors: true, roughness: 0.4, paintAmt: 0.05, side: THREE.DoubleSide });
  const lx = cx, lz = cz - D * 0.5 - 14;      // 土台は台の奥のまん中
  const lampBase = new THREE.Mesh(mergeGeometries([
    colored(nonIdx(new THREE.CylinderGeometry(5.2, 6, 1.2, 28)), '#2e3a44', m4(lx, y0 + 0.6, lz)),
    colored(nonIdx(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 12)), '#c3c8cc', m4(lx, y0 + 2, lz)),
  ]), lampMat);
  lampBase.name = 'lampBase';
  g.add(lampBase);
  const elbow = new THREE.Vector3(lx, y0 + 22, lz + 3);
  const arm1 = new THREE.Mesh(colored(nonIdx(new THREE.CylinderGeometry(0.55, 0.55, 1, 10)), '#a9533d'), lampMat);
  const arm2 = arm1.clone();
  const joint = new THREE.Mesh(colored(nonIdx(new THREE.SphereGeometry(0.9, 12, 8)), '#c3c8cc'), lampMat);
  joint.position.copy(elbow);
  const head = new THREE.Group();
  head.add(new THREE.Mesh(mergeGeometries([
    colored(nonIdx(new THREE.CylinderGeometry(1.5, 6.5, 7, 28, 1, true)), '#a9533d', m4(0, -3.5, 0)),
    colored(nonIdx(new THREE.CylinderGeometry(1.6, 1.6, 1.2, 20)), '#a9533d', m4(0, 0, 0)),
  ]), lampMat));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 10), new THREE.MeshBasicMaterial({ color: '#fff4d6' }));
  bulb.position.y = -5.6;
  head.add(bulb);
  // かさの内側(明るい)
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 6.35, 6.8, 28, 1, true), new THREE.MeshBasicMaterial({ color: '#ffe9bf', side: THREE.BackSide }));
  inner.position.y = -3.5;
  head.add(inner);
  for (const o of [arm1, arm2, joint, head]) g.add(o);
  const center = new THREE.Vector3(cx, 0, cz);
  const lampPos = new THREE.Vector3();
  const baseTop = new THREE.Vector3(lx, y0 + 2.5, lz);
  const _q = new THREE.Quaternion(), _d = new THREE.Vector3();
  function placeArm(mesh, a, b) {
    _d.subVectors(b, a);
    mesh.position.copy(a).addScaledVector(_d, 0.5);
    mesh.scale.set(1, _d.length(), 1);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _d.normalize());
  }
  // 光の向き dir(地面から光源へ)に合わせて、かさを置く
  function setLamp(dir) {
    lampPos.copy(center).addScaledVector(dir, 34);
    lampPos.y = Math.max(lampPos.y, 20);
    head.position.copy(lampPos);
    _q.setFromUnitVectors(new THREE.Vector3(0, -1, 0), _d.subVectors(center, lampPos).normalize());
    head.quaternion.copy(_q);
    elbow.set((lx + lampPos.x) / 2, y0 + 26, (lz + lampPos.z) / 2 - 2);
    joint.position.copy(elbow);
    placeArm(arm1, baseTop, elbow);
    placeArm(arm2, elbow, lampPos);
  }
  setLamp(lightDir || new THREE.Vector3(-0.62, 1, -0.42).normalize());

  // カメラの前をふさぎうる物(監査 H3)。view が毎フレーム、カメラと主人公のあいだに入ったら隠す
  const occluders = [
    { obj: giants, center: new THREE.Vector3(px, y0 + 10, pz), r: 9 },
    { obj: giants, center: new THREE.Vector3(jx + 0.5, y0 + 2.5, jz + 3), r: 6 },
    // 卓上ランプは1つの組(どれか1つを隠したら全部隠す)。腕は長い棒なので、棒の上の何点かで調べる(seg。監査 R-L2)
    { obj: head, r: 7.5, group: 'lamp' }, { obj: arm1, r: 2, seg: true, group: 'lamp' }, { obj: arm2, r: 2, seg: true, group: 'lamp' }, { obj: joint, r: 2, group: 'lamp' },
  ];
  return { group: g, base, setLamp, lampHead: head, occluders };
}
