// 小さな3Dの枠: DOM の枠(タイトル title-art・図鑑 dex-viewer・配合 breed-child / breed-child-final)に、魔物1体を描く。
//   指やマウスで回せる。描画の上限(本編の renderer.info)には数えない、別の小さな renderer を1つだけ使いまわす。
//   同時に動くのは1つまで: 新しく mountViewer すると、前の枠は止まる(最後の絵は残らない)。
//
//   import { mountViewer, setViewerForge, playBreedAssembly } from './render/viewer.js';
//   setViewerForge(forge)                                  // view.js の createView が自分で呼ぶ
//   const v = mountViewer(el, mon, { spin: true, drag: true })   // mon = stats の個体 {sp, parts, shiny} か {species, parts, shiny}
//   v.set(mon) / v.dispose()
//   await playBreedAssembly(child, parents, el?)           // 配合: ①ランナーから切りはなす ②組み合わせる ③パチッとはまる
import * as THREE from 'three';

let forge = null;
let shared = null;   // { renderer, canvas }
let current = null;  // 今動いている枠

export function setViewerForge(f) { forge = f; }

function ensureRenderer() {
  if (shared) return shared;
  const canvas = document.createElement('canvas');
  canvas.className = 'dio-viewer';
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  shared = { renderer, canvas };
  return shared;
}

export function geoOfMon(mon) {
  const osagari = {};
  for (const s of ['head', 'back', 'tail']) {
    const p = mon.parts?.[s];
    if (p && p.from) osagari[s] = { from: p.from, star: p.star, ...(p.shiny ? { shinyFrom: p.from } : {}) };
    else if (typeof p === 'string') osagari[s] = p;
  }
  return forge.build({ species: mon.sp || mon.species, shiny: !!mon.shiny, osagari });
}

function makeStage() {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#d6e6ff', '#8a6648', 1.1));
  const key = new THREE.DirectionalLight('#fff1dc', 2.4);
  key.position.set(-2.2, 3.5, 2.0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 10 });
  const fill = new THREE.DirectionalLight('#c4d8ff', 0.45); fill.position.set(2.5, 1.2, 2.5);
  scene.add(key, fill);
  // 丸い台(塗装した木の濃い灰茶 + 真鍮の縁)
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.12, 48).translate(0, -0.06, 0), new THREE.MeshStandardMaterial({ color: '#6e655a', roughness: 0.9 }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.02, 6, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#b8873a', roughness: 0.35, metalness: 0.6 }));
  plate.receiveShadow = true;
  scene.add(plate, rim);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const pivot = new THREE.Group(); scene.add(pivot);
  return { scene, camera, pivot };
}

export function mountViewer(el, mon, { spin = true, drag = true } = {}) {
  if (!el || !forge) return { set() {}, dispose() {} };
  const { renderer, canvas } = ensureRenderer();
  if (current) current.stop();
  el.appendChild(canvas);
  el.classList?.add('is-live');
  const st = makeStage();
  let mesh = null, yaw = 0.5, pitch = 0.12, vel = 0, raf = 0, alive = true, last = performance.now();
  let extra = null;   // 配合の組み立ての動き
  function set(m) {
    if (mesh) { st.pivot.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    if (!m) return;
    try {
      const geo = geoOfMon(m);
      mesh = new THREE.Mesh(geo, forge.material());
      mesh.castShadow = true;
      // 形の大きさに合わせて、台(直径 1.3)に収まる大きさにする。足もとを台の上(y=0)にそろえる
      geo.computeBoundingBox();
      const bb = geo.boundingBox, sz = bb.getSize(new THREE.Vector3());
      const s = Math.min(1.05 / Math.max(0.01, sz.y), 1.25 / Math.max(0.01, sz.x, sz.z));
      mesh.scale.setScalar(s);
      mesh.position.set(-(bb.min.x + bb.max.x) / 2 * s, -bb.min.y * s, -(bb.min.z + bb.max.z) / 2 * s);
      mesh.userData.fitScale = s;
      st.pivot.add(mesh);
    } catch (e) { console.warn('viewer: 組めない', e.message); }
  }
  set(mon);
  // 回す
  let dragging = null;
  const onDown = (e) => { if (!drag) return; dragging = { x: e.clientX, y: e.clientY, yaw, pitch }; canvas.setPointerCapture?.(e.pointerId); };
  const onMove = (e) => { if (!dragging) return; const ny = dragging.yaw + (e.clientX - dragging.x) * 0.012; vel = ny - yaw; yaw = ny; pitch = THREE.MathUtils.clamp(dragging.pitch + (e.clientY - dragging.y) * 0.006, -0.25, 0.6); };
  const onUp = () => { dragging = null; };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  function loop(now) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (!el.isConnected) { handle.dispose(); return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const w = el.clientWidth || 160, h = el.clientHeight || 160;
    if (w < 2 || h < 2) return;    // 隠れている枠は描かない
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
    st.camera.aspect = w / h; st.camera.updateProjectionMatrix();
    if (!dragging) { if (spin) yaw += dt * 0.6; yaw += vel; vel *= 0.92; }
    st.pivot.rotation.y = yaw;
    extra?.(dt);
    const d = 3.1 / Math.min(1, st.camera.aspect + 0.15);
    st.camera.position.set(0, 0.55 + Math.sin(pitch) * d, Math.cos(pitch) * d);
    st.camera.lookAt(0, 0.42, 0);
    renderer.render(st.scene, st.camera);
  }
  raf = requestAnimationFrame(loop);
  const handle = {
    set,
    stop() { alive = false; cancelAnimationFrame(raf); canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); if (current === handle) current = null; },
    dispose() { handle.stop(); set(null); if (canvas.parentNode === el) el.removeChild(canvas); el.classList?.remove('is-live'); },
    get stage() { return st; },
    setExtra(fn) { extra = fn; },
    get mesh() { return mesh; },
  };
  current = handle;
  return handle;
}

// 配合の組み立て(3D): ① 子のパーツ(胴・頭・背中・しっぽ)がランナーの枠につながって並ぶ → ゲートが切れる
// ② パーツが飛んで組み合わさる ③ パチッとはまって、くるっと回る。UI の ①②③ の番号の演出と同時に呼ぶ(約 3.6 秒)
export function playBreedAssembly(child, parents = [], el) {
  el = el || document.querySelector('[data-slot="breed-child-final"]') || document.querySelector('[data-slot="breed-child"]');
  if (!el || !forge || !child) return new Promise((r) => setTimeout(r, 3600));
  const v = mountViewer(el, null, { spin: false, drag: false });
  const st = v.stage;
  let geo;
  try { geo = geoOfMon(child); } catch (e) { v.dispose(); return Promise.resolve(); }
  geo.computeBoundingBox();
  const bb0 = geo.boundingBox, sz0 = bb0.getSize(new THREE.Vector3());
  const s = Math.min(1.05 / Math.max(0.01, sz0.y), 1.25 / Math.max(0.01, sz0.x, sz0.z));
  const off = new THREE.Vector3(-(bb0.min.x + bb0.max.x) / 2, -bb0.min.y, -(bb0.min.z + bb0.max.z) / 2);
  // aPart.w(0胴 1頭 2背中 3しっぽ)でパーツに切り分ける
  const ap = geo.attributes.aPart, I = geo.index.array, groups = [[], [], [], []];
  for (let i = 0; i < I.length; i += 3) groups[Math.min(3, Math.round(ap.getW(I[i])))].push(I[i], I[i + 1], I[i + 2]);
  const parts = groups.map((idx, k) => {
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]);
    g.setIndex(idx); g.computeBoundingBox();
    const m = new THREE.Mesh(g, forge.material()); m.castShadow = true;
    const c = g.boundingBox.getCenter(new THREE.Vector3());
    const holder = new THREE.Group(); holder.add(m); m.position.copy(c).negate(); holder.userData.home = c.clone().add(off);
    holder.scale.setScalar(s); st.pivot.add(holder);
    return holder;
  }).filter(Boolean);
  // ランナー(プラモの枠): 灰色の棒の枠 + 各パーツへのゲート
  const runner = new THREE.Group();
  const RG = new THREE.MeshStandardMaterial({ color: '#cfcac0', roughness: 0.55 });
  const bar = (w, h, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), RG); b.position.set(x, y, 0); runner.add(b); return b; };
  bar(1.8, 0.04, 0, 1.25); bar(1.8, 0.04, 0, -0.05); bar(0.04, 1.3, -0.9, 0.6); bar(0.04, 1.3, 0.9, 0.6);
  const slots = [[-0.45, 0.85], [0.45, 0.85], [-0.45, 0.25], [0.45, 0.25]];
  const gates = parts.map((p, i) => { const [x, y] = slots[i]; return bar(0.04, 0.22, x, y + 0.24); });
  runner.position.set(0, 0, -0.2);
  st.scene.add(runner);
  const T = { lay: 0.9, cut: 0.4, fly: 1.2, snap: 0.6, spin: 0.5 };
  let t = 0;
  const ease = (k) => 1 - Math.pow(1 - k, 3);
  return new Promise((resolve) => {
    v.setExtra((dt) => {
      t += dt;
      st.pivot.rotation.y = 0;
      parts.forEach((h, i) => {
        const [x, y] = slots[i] || [0, 0.5];
        const runnerPos = new THREE.Vector3(x, y, -0.15), home = h.userData.home.clone().multiplyScalar(s);
        let k = 0;
        if (t > T.lay + T.cut) k = ease(THREE.MathUtils.clamp((t - T.lay - T.cut - i * 0.12) / T.fly, 0, 1));
        h.position.lerpVectors(runnerPos, home, k);
        h.rotation.set((1 - k) * 0.6, (1 - k) * (i - 1.5) * 0.8, 0);
      });
      // ① ゲートが切れる(短くなって消える)
      gates.forEach((g) => { g.scale.y = 1 - THREE.MathUtils.clamp((t - T.lay) / T.cut, 0, 1); g.visible = g.scale.y > 0.02; });
      runner.position.z = -0.2 - THREE.MathUtils.clamp((t - T.lay - T.cut) / T.fly, 0, 1) * 1.2;
      runner.visible = t < T.lay + T.cut + T.fly;
      // ③ パチッ: 少しつぶれて戻る、くるっと回る
      const ts = t - (T.lay + T.cut + T.fly + 0.3);
      if (ts > 0) {
        const k = THREE.MathUtils.clamp(ts / T.snap, 0, 1);
        st.pivot.scale.set(1 + Math.sin(k * Math.PI) * 0.08, 1 - Math.sin(k * Math.PI) * 0.1, 1 + Math.sin(k * Math.PI) * 0.08);
        st.pivot.rotation.y = ease(THREE.MathUtils.clamp((ts - T.snap * 0.5) / T.spin, 0, 1)) * Math.PI * 2;
      }
      if (t > T.lay + T.cut + T.fly + 0.3 + T.snap + T.spin) {
        v.setExtra(null);
        // 組み上がった子を、ふつうのビューアとして回しつづける
        st.scene.remove(runner);
        parts.forEach((h) => { st.pivot.remove(h); h.children[0].geometry.dispose(); });
        st.pivot.scale.set(1, 1, 1);
        v.set(child);
        resolve(v);
      }
    });
  });
}
