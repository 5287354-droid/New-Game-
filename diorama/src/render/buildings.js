// 建物の屋根と「中に入る」演出。読みこみも画面の切り替えもなし。
//   - 主人公が建物の中(戸口を含む)に入ると、屋根がふわっと持ち上がって横(画面の右)にずれ、少し傾く
//   - 手前(カメラ側)の壁は根もとで切れて、断面が見える(cutaway の forced)
//   - カメラが少し寄る(戻り値 zoom)
//   - 2階建て: 1階にいるときは、2階の床がカメラ側からめくれるようにはがれ、2階の壁も消える。2階にいるときは2階の手前の壁だけ切る
//   - 外にいて屋根の陰に入ったときは、屋根が消える。画面の下 20% の帯に入った手前の屋根は、半分だけ持ち上げてずらす
//   - 屋根の色は ART_BIBLE §2-2 のくすんだ5色にそろえる(エリアのアクセント色の屋根は1棟だけ)
//   - 塔(ダンジョン)は、壁をぜんぶ床から 0.95 の高さで切った「平面の断面図」にし、奥の外壁だけ残す
//
//   const B = buildBuildings(D, scene);
//   const zoom = B.update(dt, player, camera);  // player = { l, x, z, pos:Vector3 }
//   cutaway.update(dt, feet, camera, B.forced);
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, colored, m4 } from './materials.js';

const OV = 0.35; // 軒の出

// くすんだ5色(ART_BIBLE §2-2)。データの屋根の色を、色相のいちばん近いものに置きかえる
const ROOF_PALETTE = ['#a9533d', '#4f6d8f', '#6c8f4f', '#b8873a', '#6a452d'];
const ACCENT_ROOF = { village: '#c9962f' };
export function roofColor(hex) {
  const c = new THREE.Color(hex), h = {};
  c.getHSL(h);
  let best = ROOF_PALETTE[0], bd = 9;
  for (const p of ROOF_PALETTE) {
    const q = {}; new THREE.Color(p).getHSL(q);
    let d = Math.abs(q.h - h.h); d = Math.min(d, 1 - d);
    d += Math.abs(q.l - h.l) * 0.3;
    if (h.h > 0.7 && h.h < 0.95) d = p === '#a9533d' ? 0 : d + 1; // 紫・赤紫 → 朱土
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function roofGeometry(b, rnd) {
  const parts = [];
  const P = (g, c, mm) => parts.push(colored(g.index ? g.toNonIndexed() : g, c, mm));
  const wx = b.x1 - b.x0 + 1, wz = b.z1 - b.z0 + 1;
  const ridgeX = wx >= wz;
  const Lw = ridgeX ? wx : wz;        // 棟の向きの長さ(壁)
  const Ww = ridgeX ? wz : wx;        // 棟と直角の幅(壁)
  const roofC = new THREE.Color(b.roof);
  const dark = roofC.clone().offsetHSL(0, 0, -0.1);
  const rot = ridgeX ? 0 : Math.PI / 2;
  const R = (x, y, z, rx = 0, rz = 0) => m4(0, 0, 0, rot).multiply(m4(x, y, z, 0, rx, rz));

  if (b.tall) {
    // 時計塔: 細くなった塔の胴 + 4面の文字盤 + 四角すいの屋根 + てっぺんの風見
    // ほかの建物の2倍以上の高さ。朱の屋根と真鍮の文字盤(ART_REVIEW §3-8)
    const s = Math.min(wx, wz, 6) - 1.6, H = 6.8;
    // ホールの屋根(寄棟)。これがないと、外から見て塔の下が「空き箱」に見える(ART_REVIEW 第3回 §1-8)
    const hip = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    P(hip, '#a9533d', new THREE.Matrix4().makeScale(wx + OV * 2, 1.5, wz + OV * 2));
    P(new THREE.BoxGeometry(wx + OV * 2, 0.12, wz + OV * 2), '#5a3f2c', m4(0, 0.06, 0));
    P(new THREE.BoxGeometry(s, H, s), '#efdcbc', m4(0, H / 2, 0));
    for (const yy of [H * 0.32, H * 0.9]) P(new THREE.BoxGeometry(s + 0.16, 0.16, s + 0.16), '#5a3f2c', m4(0, yy, 0));
    for (const [cx2, cz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P(new THREE.BoxGeometry(0.28, H, 0.28), '#5a3f2c', m4(cx2 * s / 2, H / 2, cz2 * s / 2));
    P(new THREE.BoxGeometry(s + 0.2, 0.2, s + 0.2), '#5a3f2c', m4(0, 0.1, 0));
    P(new THREE.BoxGeometry(s + 0.3, 0.25, s + 0.3), '#5a3f2c', m4(0, H, 0));
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const face = new THREE.Matrix4().multiplyMatrices(m4(0, H * 0.62, 0, a), new THREE.Matrix4().makeTranslation(0, 0, s / 2 + 0.03));
      const R0 = s * 0.4;
      P(new THREE.CylinderGeometry(R0, R0, 0.1, 28), '#f3ead6', face.clone().multiply(m4(0, 0, 0, 0, Math.PI / 2)));
      P(new THREE.TorusGeometry(R0, 0.12, 6, 28), '#b8873a', face.clone().multiply(m4(0, 0, 0.05)));
      for (let k2 = 0; k2 < 12; k2++) P(new THREE.BoxGeometry(0.06, 0.2, 0.04), '#3a2c22', face.clone().multiply(m4(0, 0, 0.07, 0, 0, (k2 * Math.PI) / 6)).multiply(m4(0, R0 * 0.8, 0)));
      P(new THREE.BoxGeometry(0.1, R0 * 0.75, 0.06), '#1d1a17', face.clone().multiply(m4(0, R0 * 0.33, 0.1)));
      P(new THREE.BoxGeometry(0.08, R0 * 0.55, 0.06), '#1d1a17', face.clone().multiply(m4(0.15, -0.1, 0.1, 0, 0, 2.1)));
    }
    P(new THREE.BoxGeometry(s + 0.5, 0.3, s + 0.5), '#5a3f2c', m4(0, H + 0.15, 0));
    P(new THREE.ConeGeometry(s * 0.86, 3.6, 4), '#b04a35', m4(0, H + 0.3 + 1.8, 0, Math.PI / 4));
    P(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), '#2d2a26', m4(0, H + 4.3, 0));
    P(new THREE.BoxGeometry(0.7, 0.3, 0.04), '#b8873a', m4(0.2, H + 4.6, 0));
    return { geo: mergeGeometries(parts), height: H + 4.8, width: Math.max(wx, wz) };
  }

  const halfW = Ww / 2 + OV;
  const Hr = Math.max(1.2, Ww * 0.36);
  // 妻壁(屋根裏の三角柱。中が詰まっている)
  const tri = new THREE.Shape();
  tri.moveTo(-Ww / 2, 0); tri.lineTo(Ww / 2, 0); tri.lineTo(0, Hr - 0.05); tri.closePath();
  const prism = new THREE.ExtrudeGeometry(tri, { depth: Lw, bevelEnabled: false }).translate(0, 0, -Lw / 2).rotateY(Math.PI / 2);
  P(prism, '#e6d8bb', m4(0, 0, 0, rot));
  // 屋根の板(2枚)と、瓦の段
  const slope = Math.atan2(Hr, Ww / 2);
  const sl = Math.hypot(halfW, Hr * (halfW / (Ww / 2)));
  for (const side of [-1, 1]) {
    const cxp = (side * halfW) / 2, cyp = Hr - (Hr * (halfW / (Ww / 2))) / 2;
    const plate = R(0, cyp + 0.06, cxp, side * slope);
    P(new THREE.BoxGeometry(Lw + OV * 2, 0.12, sl + 0.05), b.roof, plate);
    // 瓦の段: 板の上に細い帯を並べる
    const rows = Math.max(3, Math.round(sl / 0.45));
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows - 0.5;
      const c = (r % 2 ? dark : roofC).clone().offsetHSL(0, 0, (rnd() - 0.5) * 0.04);
      P(new THREE.BoxGeometry(Lw + OV * 2 + 0.02, 0.07, (sl / rows) * 0.62), c, plate.clone().multiply(m4(0, 0.08, t * sl)));
    }
  }
  // 棟の飾り
  P(new THREE.CylinderGeometry(0.11, 0.11, Lw + OV * 2 + 0.1, 8), '#3a2c22', R(0, Hr + 0.08, 0, 0, Math.PI / 2));
  // 煙突
  if (b.id === 'home' || b.id === 'inn' || b.id === 'workshop') {
    P(new THREE.BoxGeometry(0.5, 1.4, 0.5), '#9c5a45', R(Lw * 0.25, Hr * 0.55 + 0.4, halfW * 0.35));
    P(new THREE.BoxGeometry(0.62, 0.12, 0.62), '#3a2c22', R(Lw * 0.25, Hr * 0.55 + 1.12, halfW * 0.35));
  }
  return { geo: mergeGeometries(parts), height: Hr + 0.3, width: Ww };
}

export function buildBuildings(D, scene, opts = {}) {
  let seed = 77;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // アクセントの屋根は1棟: 塔にいちばん近い、塔でない建物
  const towerB = D.blds.find((b) => b.tall);
  let accentId = null;
  if (ACCENT_ROOF[D.area.id] && towerB) {
    let bd = 1e9;
    for (const b of D.blds) { if (b === towerB) continue; const d = Math.hypot(b.cx - towerB.cx, b.cz - towerB.cz); if (d < bd) { bd = d; accentId = b.id; } }
  }
  const list = D.blds.map((b) => {
    const color = b.id === accentId ? ACCENT_ROOF[D.area.id] : roofColor(b.roof);
    const { geo, height, width } = roofGeometry({ ...b, roof: color }, rnd);
    const mat = paint({ vertexColors: true, roughness: 0.8, paintAmt: 0.18 });
    const mesh = new THREE.Mesh(geo, mat);
    const top = b.top;
    const home = new THREE.Vector3(b.cx, top, b.cz);
    mesh.position.copy(home);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = 'roof_' + b.id;
    mesh.renderOrder = 1;
    scene.add(mesh);
    const ups = b.upper !== undefined ? D.upperChunks(b.id) : [];
    return { b, mesh, mat, home, top, height, width, open: 0, vel: 0, fade: 1, peel: 0, peelVel: 0, ups, color };
  });
  const byId = Object.fromEntries(list.map((r) => [r.b.id, r]));

  let player = { l: 0, x: 0, z: 0 };
  const camU = new THREE.Vector2(0, 1); // 注視点からカメラへの水平の向き

  function inside(b, p) {
    if (p.x < b.x0 || p.x > b.x1 || p.z < b.z0 || p.z > b.z1) return false;
    return p.l === b.l || p.l === b.upper;
  }

  // 建物の手前側(カメラ側)の壁か
  function nearSide(b, x, z, margin = 0.75) {
    // カメラを向いた辺(主な向き)。斜めから見ているときは、もう1辺も
    const ax = Math.abs(camU.x), az = Math.abs(camU.y);
    const onZ = camU.y > 0 ? z >= b.z1 - margin + 0.5 : z <= b.z0 + margin - 0.5;
    const onX = camU.x > 0 ? x >= b.x1 - margin + 0.5 : x <= b.x0 + margin - 0.5;
    if (az >= ax) return onZ || (ax > 0.38 && onX);
    return onX || (az > 0.38 && onZ);
  }

  // cutaway に渡す: 建物の中にいるときの、切る高さ
  function forced(it) {
    if (D.dungeon) {
      if (it.cutLow === undefined) return undefined;
      // 奥(カメラと反対側)の外壁だけ残し、ほかは床から 0.95 で切る = 平面の断面図
      // 外壁(半径 11.4 以上)の手前の半分だけ、床から 0.95 で切る = 塔の断面。内側の壁は低いので切らない
      const dx = it.x - 12, dz = it.z - 12;
      if (dx * dx + dz * dz < 11.4 * 11.4) return undefined;
      if (dx * camU.x + dz * camU.y < -1.5) return undefined;
      return it.cutLow;
    }
    if (!it.bid) return undefined;
    const r = byId[it.bid];
    if (!r || r.open < 0.02) return undefined;
    const b = r.b;
    if (player.l === b.l) {
      if (it.level === b.l && nearSide(b, it.x, it.z)) return it.stub;
    } else if (player.l === b.upper) {
      if (it.level === b.upper && nearSide(b, it.x, it.z)) return it.stub;
      if (it.level === b.l && nearSide(b, it.x, it.z, 0.2)) return Math.min(it.top, b.floorUp - 0.14);
    }
    return undefined;
  }

  const _s = new THREE.Vector3(), _off = new THREE.Vector3(), _t = new THREE.Matrix4();
  const _q = new THREE.Quaternion(), _ax = new THREE.Vector3(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _hinge = new THREE.Vector3();

  function spring(r, key, velKey, target, dt, k = 70, c = 11) {
    // ふわっと: 少しだけ行きすぎて戻るばね
    const a = (target - r[key]) * k - r[velKey] * c;
    r[velKey] += a * dt;
    r[key] += r[velKey] * dt;
  }

  function update(dt, p, camera) {
    player = p;
    dt = Math.min(dt, 1 / 30);
    camU.set(camera.position.x - p.pos.x, camera.position.z - p.pos.z).normalize();
    // 画面の右 = (カメラの前) × (上)。前 = -camU なので 右 = (camU.y, 0, -camU.x)
    const right = new THREE.Vector3(camU.y, 0, -camU.x);
    let anyOpen = false;
    const eye = p.pos.clone(); eye.y += 0.45;
    const slope = (camera.position.y - eye.y) / Math.max(0.01, Math.hypot(camera.position.x - eye.x, camera.position.z - eye.z));
    for (const r of list) {
      const b = r.b;
      const isIn = inside(b, p);
      if (isIn) anyOpen = true;
      // 画面の下 20% の帯に入った手前の屋根は、半分だけ持ち上げてずらす(ART_REVIEW §3-3)
      // 屋根の手前の下の角を画面に写して、下 30% の帯にかかるかを見る(監査 H3)
      let front = false;
      if (!isIn) {
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
          _v.set(sx ? (sx < 0 ? b.x0 - 0.5 : b.x1 + 0.5) : b.cx, r.top, sz ? (sz < 0 ? b.z0 - 0.5 : b.z1 + 0.5) : b.cz).project(camera);
          if (_v.y < -0.4 && _v.y > -1.3 && Math.abs(_v.x) < 1.2) { front = true; break; }
        }
      }
      spring(r, 'open', 'vel', isIn ? 1 : 0, dt);
      const o = Math.max(0, r.open);
      // 屋根: 持ち上げて、画面の右へずらし、少し傾ける
      const exploded = b.upper !== undefined && p.l === b.l ? 1 : 0;
      r.ex = (r.ex ?? 0) + (exploded - (r.ex ?? 0)) * (1 - Math.exp(-dt * 5));
      const lift = o * (2.6 + r.height * 0.6 + r.ex * 2.6);
      const slide = o * (r.width * 0.7 + 1.8 + r.ex * r.width * 0.3);
      r.mesh.position.set(r.home.x + right.x * slide, r.home.y + lift, r.home.z + right.z * slide);
      _ax.set(camU.x, 0, camU.y);
      r.mesh.quaternion.setFromAxisAngle(_ax, -o * 0.22);
      r.mesh.castShadow = o < 0.3;
      // 外で、屋根の陰に入ったら透かす
      let occl = front;   // 画面の下 20% の帯の手前の屋根も消す(ART_REVIEW §3-3)
      if (!isIn && !occl) {
        for (let t = 0.4; t < 14; t += 0.4) {
          const x = eye.x + camU.x * t, z = eye.z + camU.y * t, y = eye.y + slope * t;
          if (x > b.x0 - 0.5 - OV && x < b.x1 + 0.5 + OV && z > b.z0 - 0.5 - OV && z < b.z1 + 0.5 + OV && y < r.top + r.height) { occl = true; break; }
        }
      }
      // 持ち上がった屋根は、上がりきるころに消す(画面の前をふさがない。監査 H3)
      const openFade = 1 - THREE.MathUtils.smoothstep(o, 0.35, 0.85);
      r.fade += ((occl ? 0 : openFade) - r.fade) * (1 - Math.exp(-dt * 8));
      // 透かすのは消えていく途中だけ(ずっと半透明の扱いだと、後処理の HalfFloat で色がこわれる所があった)
      const tr = r.fade < 0.995;
      if (r.mat.transparent !== tr) { r.mat.transparent = tr; r.mat.needsUpdate = true; }
      r.mat.opacity = tr ? Math.max(0, Math.min(1, r.fade)) : 1;
      r.mat.depthWrite = r.fade > 0.95;
      r.mesh.visible = r.fade > 0.04;
      if (r.fade < 0.9) r.mesh.castShadow = false;

      // 2階建て: 1階にいるときは、2階(床・壁・家具)のチャンクがまるごと、手前のふちからめくれるように持ち上がり、右上の奥へ浮く(分解図)
      if (r.ups.length) {
        const want = isIn && p.l === b.l ? 1 : 0;
        spring(r, 'peel', 'peelVel', want, dt, 38, 10);
        const pe = THREE.MathUtils.clamp(r.peel, 0, 1.08);
        const e = pe * pe * (3 - 2 * Math.min(1, pe));
        const ext = Math.abs(((b.x1 - b.x0) / 2 + 0.5) * camU.x) + Math.abs(((b.z1 - b.z0) / 2 + 0.5) * camU.y);
        const lift2 = 1.8, slide2 = r.width * 0.6 + 0.6, back2 = ext * 0.9;
        const curl = Math.sin(Math.min(1, pe) * Math.PI) * 0.35; // 動いているあいだだけ、手前のふちが反る
        _ax.set(-camU.y, 0, camU.x);
        for (const c of r.ups) {
          c.pivot.position.set((right.x * slide2 - camU.x * back2) * e, lift2 * e, (right.z * slide2 - camU.y * back2) * e);
          // 奥の辺を軸に、手前を持ち上げる(pivot の位置は世界の原点なので、軸のまわりの回転を位置で補う)
          _hinge.set(b.cx - camU.x * ext, b.floorUp, b.cz - camU.y * ext);
          _q.setFromAxisAngle(_ax, curl);
          c.pivot.quaternion.copy(_q);
          _v.copy(_hinge).applyQuaternion(_q).sub(_hinge);
          c.pivot.position.sub(_v);
          c.lift = e > 0.002 ? lift2 * e + 4 : 0;   // 切り抜きの高さを上げるだけ(大きめでよい)
        }
      }
    }
    // 分解図を見せているときは、寄りすぎない
    const ex = list.some((r) => r.b.upper !== undefined && inside(r.b, p) && p.l === r.b.l);
    return anyOpen ? (ex ? 1.0 : 0.8) : 1;
  }

  return { list, update, forced, inside };
}
