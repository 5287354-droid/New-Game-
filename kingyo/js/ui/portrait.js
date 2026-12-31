// 図鑑・鉢・番付で使う、生き物を真上から描く小さな舞台(本物の 3D)。
// 一覧の小さな絵は、遊んでいる間は描かない。tools/bake_portraits.mjs がここの snap / snapKazari で焼いて
// assets/portraits.webp に入れる。実行中に使う 3D は、図鑑の 1 枚(prepare)だけ
import * as THREE from '../../vendor/three.min.js';
import { SHARED } from '../gfx/shared.js';
import { makeModel } from '../bridge.js';
import { createHachi } from '../gfx/hachi.js';
import { createPoi } from '../gfx/poi.js';
import { createItemModel } from '../gfx/yatai.js';

const PASS = {
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
  fragmentShader: `uniform sampler2D t; varying vec2 vUv;
    void main(){ vec4 c = texture2D(t,vUv); float a = clamp(c.a,0.0,1.0);
      vec3 v = c.rgb / max(a, 0.001);
      v = mix(v, 1.0 - 0.2*exp(-(v-0.8)*5.0), step(0.8, v));
      v = mix(v*12.92, 1.055*pow(max(v,0.0), vec3(1.0/2.4))-0.055, step(0.0031308, v));
      gl_FragColor = vec4(v*a, a); }`,
};
const nap = () => new Promise((ok) => { requestAnimationFrame(() => setTimeout(ok, 0)); setTimeout(ok, 120); });   // 一度画面を描かせる

export function createPortrait(theme) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.set(0, 20, 0); camera.up.set(0, 0, -1); camera.lookAt(0, 0, 0);
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const pscene = new THREE.Scene(), pcam = new THREE.Camera();
  const mat = new THREE.ShaderMaterial({ ...PASS, uniforms: { t: { value: rt.texture } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  pscene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  let w = 0, h = 0, snaps = 0;

  function size(cw, ch, half) {
    if (cw !== w || ch !== h) { w = cw; h = ch; renderer.setSize(w, h, false); rt.setSize(w, h); }
    const a = w / h;
    camera.left = -half * Math.max(1, a); camera.right = half * Math.max(1, a);
    camera.top = half * Math.max(1, 1 / a); camera.bottom = -half * Math.max(1, 1 / a);
    camera.updateProjectionMatrix();
  }
  function draw(scene) {
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.clear(); renderer.render(pscene, pcam);
  }
  function fit(model) {
    const box = new THREE.Box3();
    model.group.traverse((o) => { if (o.isMesh && o.renderOrder >= 0) box.expandByObject(o); });
    if (box.isEmpty()) return 1;
    return Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z));
  }

  // ---- 図鑑の 1 枚の 3D ----
  // 種ごとに 1 つ作って、捨てずに持っておく(材料とシェーダーが残るので、2 回目はすぐ)
  const ready = new Map();
  let queue = Promise.resolve();
  function prepare(c) {
    const key = [c.kind, c.variant, c.gara, c.iro, c.gara ? c.seed : ''].join(':');
    let entry = ready.get(key);
    if (!entry) {
      entry = queue.then(async () => {
        await nap();
        const scene = new THREE.Scene(), model = makeModel(theme, c);
        scene.add(model.group);
        model.update(0.016, { speed: 0.9, turn: 0.4, alert: 0 });
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(rt);
        const done = renderer.compileAsync(scene, camera);
        renderer.setRenderTarget(prev);
        await Promise.race([done, new Promise((ok) => setTimeout(ok, 4000))]);
        const half = ['medaka', 'otama', 'onibi'].includes(c.kind) ? 1.4 : fit(model) || 1.2;
        return { scene, model, half };
      });
      queue = entry.catch(() => {});
      ready.set(key, entry);
    }
    return entry;
  }

  // ---- 焼き込み用 ----
  function snap(c, px) {
    snaps++;
    const scene = new THREE.Scene(), m = makeModel(theme, c);
    scene.add(m.group);
    m.group.rotation.y = Math.PI * 0.72;
    m.update(0.016, { speed: 0.8, turn: 0.4, alert: 0 });
    m.update(0.3, { speed: 0.8, turn: 0.4, alert: 0 });
    if (c.variant === 'sora') m.group.traverse((o) => { if (o.renderOrder < 0) o.visible = false; });   // 空くじらの下の濃い影は、紙の上ではしみに見える
    const half = ['medaka', 'otama'].includes(c.kind) ? 0.45 : fit(m) || 1;
    size(px, px, half * 1.04);
    draw(scene);
    scene.remove(m.group); m.dispose();
    return canvas;
  }
  // 飾りの絵: 鉢の画面で使う形そのものを、鉢を隠して 1 つずつ撮る
  let shop = null;
  function snapKazari(id, px) {
    snaps++;
    if (!shop) {
      const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1); tex.needsUpdate = true;
      shop = createHachi(SHARED, { value: tex });
    }
    shop.setKazari([id]); shop.show(true);
    // 水草は離れた 3 株なので、絵には 1 株だけ
    if (id === 'mizukusa') shop.under.children.filter((o) => o.isGroup && o.visible).forEach((g) => g.children.forEach((m, i) => { m.visible = i === 0; }));
    const scene = new THREE.Scene(), root = new THREE.Group(), box = new THREE.Box3();
    root.add(shop.under, shop.above);
    for (const g of [shop.under, shop.above]) for (const o of g.children) if (!o.isGroup || o.userData.base) o.visible = false;
    scene.add(root); root.updateMatrixWorld(true);
    for (const g of [shop.under, shop.above]) for (const item of g.children) {
      if (item.isGroup && item.visible) item.traverse((o) => { if (o.isMesh && o.visible && o.geometry.type !== 'PlaneGeometry') box.expandByObject(o); });
    }
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    root.position.set(-c.x, 0, -c.z);
    size(px, px, Math.max(s.x, s.z) / 2 * 1.08 || 1);
    draw(scene);
    return canvas;
  }

  // 仕掛けの絵(店と懐)
  function snapItem(id, px) {
    snaps++;
    const scene = new THREE.Scene(), m = createItemModel(id);
    scene.add(m.group);
    size(px, px, 0.68); camera.position.set(0, 20, 0.5); camera.lookAt(0, 0, 0.5); camera.updateMatrixWorld();
    draw(scene);
    camera.position.set(0, 20, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    scene.remove(m.group); m.dispose();
    return canvas;
  }
  // すみかの絵: 鉢の画面の器を、飾り無しで真上から
  function snapSumika(id, px) {
    snaps++;
    const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1); tex.needsUpdate = true;
    const home = createHachi(SHARED, { value: tex });
    home.setSumika(id); home.setKazari([]); home.show(true);
    const [rx, rz] = home.shape.pond, half = Math.max(rx, rz) * 1.14;
    const scene = new THREE.Scene(); scene.add(home.under, home.above);
    size(px, px, half);
    draw(scene);
    scene.remove(home.under, home.above); home.dispose(); tex.dispose();
    // 水は舞台の側が描くので、絵では器の下に水の色を敷く
    const flat = document.createElement('canvas'); flat.width = flat.height = px;
    const g = flat.getContext('2d'), k = px / 2 / half;
    const water = g.createRadialGradient(px * 0.42, px * 0.38, px * 0.05, px / 2, px / 2, Math.max(rx, rz) * k);
    water.addColorStop(0, '#5cc0d8'); water.addColorStop(1, '#1f6a84');
    g.fillStyle = water; g.beginPath(); g.ellipse(px / 2, px / 2, rx * k * 0.97, rz * k * 0.97, 0, 0, 7); g.fill();
    g.drawImage(canvas, 0, 0);
    return flat;
  }
  // ポイ 8 本の絵: 遊ぶ時の形そのものを、斜めに寝かせて撮る
  let net = null;
  function snapPoi(id, px) {
    snaps++;
    net ??= createPoi(theme, SHARED, 0xff5c7a);
    net.setKind(id); net.reseed(5.1); net.set({ x: 0, z: 0, depth: 0, yaw: -0.72, rainbow: id === 'niji' ? 5 : 0 }); net.update();
    const scene = new THREE.Scene();
    scene.add(net.top);
    net.top.updateMatrixWorld(true);
    const box = new THREE.Box3(), part = new THREE.Box3();
    net.top.traverse((o) => { if (o.isMesh && o.visible) { let shown = true; for (let n = o; n; n = n.parent) shown &&= n.visible; if (shown) box.union(part.setFromObject(o)); } });
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    size(px, px, Math.max(s.x, s.z) / 2 * 1.02 || 2);
    camera.position.set(c.x, 20, c.z + 4.3); camera.lookAt(c.x, 0, c.z); camera.updateMatrixWorld();          // 遊ぶ時と同じ傾き(真上だと柄の面が光りきる)
    draw(scene);
    camera.position.set(0, 20, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    scene.remove(net.top);
    return canvas;
  }

  return {
    canvas, size, draw, prepare, snap, snapSumika, snapKazari, snapItem, snapPoi,
    get snaps() { return snaps; },
    tick(dt) { SHARED.uTime.value += dt; },
  };
}
