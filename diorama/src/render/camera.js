// 模型をのぞきこむカメラ。狭い画角(25°)の透視投影で、斜め上から見下ろす。
//   - 向きは 90° ずつ4方向(rotate(±1))。なめらかに補間する
//   - ドラッグで ±15° だけ傾く(左右 = 向き、上下 = 見下ろす角度)。ダブルクリックで戻る
//   - 注視点は主人公を追う。建物の中では少し寄る(setZoom)
//   - 画面の縦横に合わせて距離を変え、縦でも横でも同じくらいのマス数が見えるようにする
import * as THREE from 'three';

const D2R = Math.PI / 180;

export function createDioramaCamera({ fov = 25, pitch = 52 } = {}) {
  const camera = new THREE.PerspectiveCamera(fov, 1, 1, 400);
  const s = {
    k: 0,                 // 向きの番号(0..3 を超えてもよい。表示は k*90°)
    yaw: 0,               // 今の向き(度)
    pitch,                // 基本の見下ろし角
    dragYaw: 0, dragPitch: 0,
    zoom: 1, zoomTarget: 1,
    target: new THREE.Vector3(),
    targetGoal: new THREE.Vector3(),
    aspect: 1,
    first: true,
  };

  function rotate(dir) { s.k += dir; }
  function setZoom(z) { s.zoomTarget = z; }
  function follow(v) { s.targetGoal.copy(v); if (s.first) { s.target.copy(v); s.first = false; } }
  function setAspect(a) { s.aspect = a; camera.aspect = a; camera.updateProjectionMatrix(); }

  // 見えるマス数から距離を決める: 横は約 11 マス、縦は約 15 マス(どちらか厳しい方)
  function baseDistance() {
    const vf = fov * D2R;
    const hf = 2 * Math.atan(Math.tan(vf / 2) * s.aspect);
    const p = (s.pitch + s.dragPitch) * D2R;
    // 縦画面は横 8 マス(主人公が小さくなりすぎないように。監査 M4・R-M7)、横画面は 13 マス
    const byH = (s.aspect < 0.8 ? 8 : 13) / (2 * Math.tan(hf / 2));   // 縦は 8 マス(監査 R-M7: 主人公をもう一回り大きく)
    const byV = (19 * Math.sin(p)) / (2 * Math.tan(vf / 2));
    return Math.max(byH, byV);
  }

  function update(dt) {
    const a = 1 - Math.exp(-dt * 7);
    s.yaw += (s.k * 90 - s.yaw) * (1 - Math.exp(-dt * 9));
    s.zoom += (s.zoomTarget - s.zoom) * (1 - Math.exp(-dt * 4));
    // エリアの外(カッターマット)ばかり映らないよう、注視点をエリアの中へ寄せる(台のふちは 2 マスまで見せる)
    const goal = s.targetGoal.clone();
    if (s.bounds) {
      const vf = fov * D2R, hf = 2 * Math.atan(Math.tan(vf / 2) * s.aspect);
      const p0 = (s.pitch + s.dragPitch) * D2R, d0 = baseDistance() * s.zoomTarget;
      const halfW = d0 * Math.tan(hf / 2), halfD = (d0 * Math.tan(vf / 2)) / Math.sin(p0);
      const k = ((Math.round(s.yaw / 90) % 4) + 4) % 4;
      const [hx, hz] = k % 2 ? [halfD, halfW] : [halfW, halfD];
      const b = s.bounds, m = 2;
      const clampAx = (v, lo, hi, h) => (hi - lo + 2 * m <= 2 * h ? (lo + hi) / 2 : Math.min(Math.max(v, lo - m + h), hi + m - h));
      // 縦: 画面の下には A・B ボタンと会話の窓がある。注視点を主人公より奥(画面の上)へ少し上げておき、
      //     端の寄せのあとでも主人公が画面の下 25% に入らないよう、主人公と注視点のずれを画面の縦の 0.2 までにする(監査 R-M7)
      const portrait = s.aspect < 0.8;
      const yr = k * Math.PI / 2, fx = -Math.sin(yr), fz = -Math.cos(yr);   // 地面の上の「画面の上」の向き
      const halfV = k % 2 ? hx : hz, halfH = k % 2 ? hz : hx;
      if (portrait) { goal.x += fx * halfV * 0.12; goal.z += fz * halfV * 0.12; }
      goal.x = clampAx(goal.x, b.x0, b.x1, hx);
      goal.z = clampAx(goal.z, b.z0, b.z1, hz);
      if (portrait) {
        const px = s.targetGoal.x - goal.x, pz = s.targetGoal.z - goal.z;
        const up = THREE.MathUtils.clamp(px * fx + pz * fz, -halfV * 0.2, halfV * 0.5);    // − = 主人公が画面のまん中より下
        const rt = THREE.MathUtils.clamp(px * -fz + pz * fx, -halfH * 0.62, halfH * 0.62);
        goal.x = s.targetGoal.x - (up * fx + rt * -fz);
        goal.z = s.targetGoal.z - (up * fz + rt * fx);
      }
    }
    s.target.lerp(goal, a);
    const yaw = (s.yaw + s.dragYaw) * D2R;
    const p = (s.pitch + s.dragPitch) * D2R;
    const d = baseDistance() * s.zoom;
    camera.position.set(
      s.target.x + Math.sin(yaw) * Math.cos(p) * d,
      s.target.y + Math.sin(p) * d,
      s.target.z + Math.cos(yaw) * Math.cos(p) * d,
    );
    camera.lookAt(s.target);
  }

  // 画面の「上」にいちばん近いマスの向き(矢印キーをマスの向きに直す)
  function gridDirs() {
    const k = ((s.k % 4) + 4) % 4;
    // k=0: カメラは +z 側から -z を見る。上 = (0,-1)
    const up = [[0, -1], [-1, 0], [0, 1], [1, 0]][k];
    return { up, right: [-up[1] || 0, up[0] || 0] };
  }

  // カメラから注視点への水平の向き(単位ベクトル)。切り抜きや屋根の向きに使う
  function forward() {
    const yaw = (s.yaw + s.dragYaw) * D2R;
    return new THREE.Vector2(-Math.sin(yaw), -Math.cos(yaw));
  }

  function attach(dom) {
    let drag = null;
    dom.addEventListener('pointerdown', (e) => { if (e.isPrimary) drag = { x: e.clientX, y: e.clientY, yaw: s.dragYaw, pitch: s.dragPitch }; });
    window.addEventListener('pointermove', (e) => {
      if (!drag || !e.isPrimary) return;
      s.dragYaw = THREE.MathUtils.clamp(drag.yaw - (e.clientX - drag.x) * 0.18, -15, 15);
      s.dragPitch = THREE.MathUtils.clamp(drag.pitch + (e.clientY - drag.y) * 0.18, -15, 15);
    });
    window.addEventListener('pointerup', () => (drag = null));
    dom.addEventListener('dblclick', () => { s.dragYaw = 0; s.dragPitch = 0; });
  }

  return {
    camera, state: s, rotate, setZoom, follow, setAspect, update, gridDirs, forward, attach,
    setBounds(b) { s.bounds = b; },
    setPitch(deg) { s.pitch = deg; },                 // 基本の見下ろし角(戦闘は浅く)
    baseDistance: () => baseDistance(),
    get fov() { return fov; },   // { x0, x1, z0, z1 } か null
    setTilt(yaw, p) { s.dragYaw = THREE.MathUtils.clamp(yaw, -15, 15); s.dragPitch = THREE.MathUtils.clamp(p, -15, 15); },
    snap() { s.yaw = s.k * 90; s.zoom = s.zoomTarget; s.target.copy(s.targetGoal); update(0.0001); s.target.copy(s.targetGoal); const b = s.bounds; if (b) { for (let i = 0; i < 60; i++) update(0.2); } },
  };
}
