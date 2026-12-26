// 舞台: 水中を描く → 波を進める → 水面と器を描く → 仕上げ
import * as THREE from '../../vendor/three.min.js';
import { SHARED } from './shared.js';
import { createSim, createSurface } from './water.js';
import { createTub } from './tub.js';
import { createPoi } from './poi.js';
import { createDrops } from './fx.js';
import { createPost } from './post.js';
import { createVenueState, VENUE_IDS } from './venue.js';
import { createParticles, P } from './particles.js';
import { createDecor } from './decor.js';
import { createActions } from './actions.js';

export { VENUE_IDS };
const FOV = 28, TILT = 12 * Math.PI / 180, NEAR = 10, FAR = 120;
const POI_COLOR = { real: 0xff4f74, print: 0xd8432a, candy: 0x2f9be0 };
const QUALITY = {
  high: { dpr: 2, samples: 4, under: 0.75, sim: 192, taps: 1, bloom: true },
  mid: { dpr: 1.5, samples: 2, under: 0.66, sim: 128, taps: 1, bloom: true },
  low: { dpr: 1, samples: 0, under: 0.75, sim: 96, taps: 0, bloom: false },
};
const MOODS = ['yuudachi', 'hirune', 'gassho', 'mikoshi', 'mangetsu'];
const YAW = { front: 0, left: -0.72, right: 0.72, back: Math.PI };   // 左右の客は、手が画面に入るよう斜めに
const rand = (a, b) => a + Math.random() * (b - a);

export function createStage(canvas, theme, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
  let Q = QUALITY[opts.quality] ?? QUALITY.high;

  const scene = new THREE.Scene();        // 水中(呼ぶ側の生き物もここ)
  const above = new THREE.Scene();        // 水面と、水より上の物
  const camera = new THREE.PerspectiveCamera(FOV, 0.45, NEAR, FAR);
  const clearCol = new THREE.Color(theme.water.deep);

  // 生き物が three の灯りを使う場合のため
  for (const s of [scene, above]) {
    const key = new THREE.DirectionalLight(theme.key.color, theme.key.power * 2);
    key.position.set(...theme.key.dir);
    const rim = new THREE.DirectionalLight(theme.rim.color, theme.rim.power * 2);
    rim.position.set(-0.6, 0.4, 0.7);
    s.add(key, rim, new THREE.HemisphereLight(theme.ambient.sky, theme.ambient.ground, 1.6));
  }

  const venue = createVenueState();
  const fxU = {
    uRain: { value: 0 }, uFlash: { value: 0 }, uSun: { value: 0 }, uFrog: { value: 0 }, uMiko: { value: 0 }, uFull: { value: 0 },
    uBeatAge: { value: 9 }, uBeatPow: { value: 0 },
    uFw: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uFwC: { value: [0, 1, 2].map(() => new THREE.Color()) },
  };
  let sim = createSim(renderer, Q.sim);
  const surface = createSurface(theme, SHARED, venue, fxU);
  const tub = createTub(theme, SHARED, { get texture() { return sim.texture; } }, venue);
  const poiObj = createPoi(theme, SHARED, opts.poiColor ?? POI_COLOR[theme.style]);
  const drops = createDrops(theme);
  const post = createPost(renderer, theme);
  const particles = createParticles(SHARED, venue);
  const decor = createDecor(theme, SHARED, venue, tub.uniforms, particles);
  // 夜店の小物: 手前右に重ねた替えのポイ(画面の文字が乗るので端に寄せる)
  const spares = [];
  if (theme.style === 'real') {
    for (let i = 0; i < 3; i++) {
      const sp = createPoi(theme, SHARED, opts.poiColor ?? POI_COLOR.real);
      sp.reseed(9 + i * 5.3); sp.set({ x: 0, z: 0, depth: 0.55 });
      const holder = new THREE.Group();
      holder.add(sp.top); holder.scale.setScalar(0.56);
      holder.position.set(2.45 + i * 0.16, 0.02 + i * 0.09, 8.45 - i * 0.05); holder.rotation.y = 0.95 - i * 0.22;
      spares.push({ sp, holder });
    }
  }

  scene.add(...tub.under, poiObj.under);
  above.add(surface.mesh, ...tub.top, poiObj.top, drops.points, particles.mesh, decor.group, decor.miko, ...spares.map((s) => s.holder));

  let underRT = null;
  const creatures = new Map();
  const guests = new Set();
  let width = 1, height = 1, acc = 0, disposed = false, moon = 0, time = 0;
  const moodTo = Object.fromEntries(MOODS.map((m) => [m, 0])), mood = { ...moodTo };
  let flashAt = -1, frogSpawned = false, confettiT = 0, lanternSway = 0;

  function resize(w, h) {
    width = Math.max(1, w); height = Math.max(1, h);
    const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr ?? 2, Q.dpr);
    renderer.setPixelRatio(dpr); renderer.setSize(width, height, false);
    const W = Math.round(width * dpr), H = Math.round(height * dpr);
    const us = dpr < 1.5 && Q.dpr > 1 ? 1 : Q.under;
    const uw = Math.max(2, Math.round(W * us)), uh = Math.max(2, Math.round(H * us));
    underRT?.depthTexture?.dispose(); underRT?.dispose();
    underRT = new THREE.WebGLRenderTarget(uw, uh, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(uw, uh, THREE.UnsignedIntType) });
    post.setQuality(Q.samples, Q.bloom);
    post.resize(W, H, width, height);
    // 構図: 縦長では水槽が幅いっぱい、手前の内ふちが上から 81%
    const aspect = width / height;
    const visH = Math.max(8.72 / aspect, 18.4);
    const dist = visH / (2 * Math.tan(FOV * Math.PI / 360));
    camera.aspect = aspect; camera.updateProjectionMatrix();
    const want = 1 - 2 * (visH > 18.41 ? 0.805 : 0.825);
    let tz = 2;
    const v = new THREE.Vector3();
    const place = () => { camera.position.set(0, dist * Math.cos(TILT), tz + dist * Math.sin(TILT)); camera.lookAt(0, 0, tz); camera.updateMatrixWorld(); };
    for (let i = 0; i < 8; i++) {
      place();
      v.set(0, 0, 6.5).project(camera);
      tz += (want - v.y) * visH * 0.5;       // 目標より上に写るときは注視点を奥へ
    }
    place();
    // 水中は水槽の写る四角だけ描く
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (const x of [-4.2, 4.2]) for (const z of [-6.7, 6.7]) for (const y of [0.2, -2]) {
      v.set(x, y, z).project(camera);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    const sx = Math.max(0, Math.floor((x0 * 0.5 + 0.5) * uw) - 4), sy = Math.max(0, Math.floor((y0 * 0.5 + 0.5) * uh) - 4);
    underRT.scissor.set(sx, sy, Math.min(uw, Math.ceil((x1 * 0.5 + 0.5) * uw) + 4) - sx, Math.min(uh, Math.ceil((y1 * 0.5 + 0.5) * uh) + 4) - sy);
    underRT.scissorTest = true;
    surface.uniforms.uRes.value.set(W, H);
    surface.uniforms.uVis.value.set(visH * aspect, visH);
    surface.uniforms.uNearFar.value.set(NEAR, FAR);
    surface.uniforms.uTaps.value = Q.taps;
    tub.uniforms.uTexel.value.set(1 / sim.size[0], 1 / sim.size[1]);
    drops.material.uniforms.uPx.value = H / visH;
  }

  const ripple = (x, z, power = 0.3) => sim.add(x, z, 0.16 + power * 0.2, -0.016 - power * 0.055);
  function splash(x, z, power = 0.6, color) {
    sim.add(x, z, -0.95, 0.012 + power * 0.032);
    sim.add(x, z, 0.5, -0.025 - power * 0.065);
    for (let i = 0; i < 5; i++) sim.add(x + rand(-1.1, 1.1), z + rand(-1.1, 1.1), 0.2, -0.02 * power);
    drops.burst(x, z, power, 0.9, color);
  }

  // ポイの動きから波を作る
  const tracks = new Map();
  function poiForces(obj, dt) {
    const s = obj.state, y = obj.y;
    let p = tracks.get(obj);
    if (!p) tracks.set(obj, p = { x: s.x, z: s.z, y, trail: 0 });
    const dx = s.x - p.x, dz = s.z - p.z, dist = Math.hypot(dx, dz), speed = dist / Math.max(dt, 1e-3);
    let moved = 0;
    if (s.visible) {
      if ((p.y > 0) !== (y > 0)) sim.add(s.x, s.z, -1.0, y > 0 ? 0.020 : -0.022);
      if (y <= 0.05) {
        p.trail += dist;
        if (speed > 0.25 && p.trail > 0.1) {
          p.trail = 0;
          const k = Math.min(1, speed / 6), ux = dx / dist, uz = dz / dist;
          for (const a of [-0.9, 0, 0.9]) {
            const c = Math.cos(a), n = Math.sin(a);
            sim.add(s.x + (ux * c - uz * n), s.z + (ux * n + uz * c), 0.34, 0.004 + k * 0.014);
          }
          sim.add(s.x - ux, s.z - uz, 0.25, -0.006 - k * 0.012);
        }
      }
      moved = speed;
    }
    p.x = s.x; p.z = s.z; p.y = y;
    return moved;
  }

  function creatureForces(dt) {
    for (const [c, m] of creatures) {
      if (m.flying) continue;
      const g = c.group, p = g.position;
      const host = p.y > 0.03 ? above : scene;       // 跳ねたら水の上の側で描く
      if (g.parent !== host) host.add(g);
      const sp = m.init ? Math.hypot(p.x - m.x, p.z - m.z) / Math.max(dt, 1e-3) : 0;
      m.cool -= dt;
      if (m.init && (m.y > 0) !== (p.y > 0)) splash(p.x, p.z, 0.25);
      else if (p.y > -0.6 && sp > 1.6 && m.cool <= 0) { ripple(p.x, p.z, Math.min(0.5, sp * 0.07)); m.cool = 0.16; }
      m.x = p.x; m.y = p.y; m.z = p.z; m.init = true;
    }
  }

  // 影と光の点は「主役」の alpha を変えない(水面が底と生き物を見分けるのに使う)
  function keepAlpha(obj) {
    obj?.traverse((o) => {
      const m = o.material;
      if (!m || !m.transparent || !(o.renderOrder < 0)) return;
      const additive = m.blending === THREE.AdditiveBlending;
      m.blending = THREE.CustomBlending;
      m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
      m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    });
  }

  function updatePoiShadow() {
    const s = poiObj.state, y = poiObj.y, L = theme.key.dir;
    const k = (y + 2) / L[1];
    tub.uniforms.uPoi.value.set(s.x - L[0] * k * 0.6, s.z - L[2] * k * 0.6, s.visible ? 0.30 * (1 - s.broken * 0.7) * (1 - s.wet * 0.5) : 0, 0.10 + Math.max(0, y) * 0.2);
    const up = Math.max(0, Math.min(1, y / 0.5));
    surface.uniforms.uCalm.value.set(s.x, s.z, s.visible && y < 0 ? 1 : 0);
    // 影は手前左へ大きくずらして、高さが分かるようにする
    surface.uniforms.uPoi.value.set(s.x - Math.max(0, y) * 0.75, s.z + Math.max(0, y) * 0.65, s.visible ? 0.44 * up * (1 - s.broken * 0.6) : 0, 0.08 + Math.max(0, y) * 0.14);
  }

  const actions = createActions({
    creatures, above, poi: poiObj, particles, drops, splash, ripple,
    remove: (c) => api.removeCreature(c),
  });

  function updateMoods(dt, poiSpeed) {
    for (const m of MOODS) mood[m] += Math.sign(moodTo[m] - mood[m]) * Math.min(Math.abs(moodTo[m] - mood[m]), dt * 2.0);
    const real = theme.style === 'real';
    fxU.uRain.value = mood.yuudachi; fxU.uSun.value = mood.hirune; fxU.uFrog.value = mood.gassho;
    fxU.uMiko.value = mood.mikoshi; fxU.uFull.value = mood.mangetsu;
    fxU.uBeatAge.value += dt;
    // 雨
    if (mood.yuudachi > 0.05) for (let i = 0; i < 2; i++) if (Math.random() < mood.yuudachi * dt * 30) sim.add(rand(-3.8, 3.8), rand(-6.3, 6.3), 0.09, -0.016);
    // 稲光は 1 回(2 度またたく)
    let flash = 0;
    if (flashAt >= 0) {
      const t = time - flashAt;
      if (t > 0) flash = Math.exp(-t * 14) + (t > 0.16 ? Math.exp(-(t - 0.16) * 7) * 0.8 : 0);
      if (t > 1.2) flashAt = -1;
    }
    fxU.uFlash.value = flash;
    // かえるの合唱: 葉の輪
    if (moodTo.gassho > 0 && !frogSpawned && real) {
      frogSpawned = true;
      for (const [cx, cz] of [[-1.8, -2], [1.6, 0.8], [-1.2, 3], [1.2, -3.2]]) for (let i = 0; i < 7; i++) {
        const a = i / 7 * 6.283 + cx;
        particles.add({ group: 'frog', shape: P.LEAF, x: cx + Math.sin(a) * 1.05, z: cz + Math.cos(a) * 1.05, sx: rand(0.17, 0.27), sy: rand(0.17, 0.27), rot: rand(0, 6.28), vr: rand(-0.25, 0.25), color: i % 2 ? 0x2f7a20 : 0x4c9a28, sway: 0.04 });
      }
    } else if (moodTo.gassho === 0 && frogSpawned) { frogSpawned = false; particles.fadeOut('frog'); }
    // 神輿の紙吹雪
    confettiT -= dt;
    if (moodTo.mikoshi > 0 && confettiT <= 0) {
      confettiT = 0.05;
      const cols = [0xe83018, 0xffc030, 0xfff0d8, 0xff6a80, 0xffd860];
      for (let i = 0; i < 3; i++) particles.add({ group: 'miko', shape: P.CONFETTI, x: rand(-3.9, 3.9), y: rand(1.5, 3), z: rand(-6.2, 6), vx: rand(-0.4, 0.4), vy: rand(-0.2, 0.2), vz: rand(0, 0.5), gravity: 1.6, drag: 1.3, sx: 0.085, sy: 0.055, rot: rand(0, 6.28), vr: rand(-7, 7), color: cols[(Math.random() * 5) | 0], life: rand(2.6, 4.2) });
    }
    // 満月: ポイの跡に光の粉
    if (mood.mangetsu > 0.3 && poiObj.state.visible) {
      if (Math.random() < dt * (10 + Math.min(poiSpeed, 6) * 14)) actions.fx.gold(poiObj.state.x, poiObj.state.z, 2, 1.1);
    }
  }

  function updateFireworks(dt) {
    const f = tub.uniforms.uFlash.value.setRGB(0, 0, 0);
    for (let i = 0; i < 3; i++) {
      const v = fxU.uFw.value[i];
      if (v.w <= 0) continue;
      v.z += dt;
      if (v.z > 2.2) { v.w = 0; continue; }
      const k = Math.exp(-v.z * 4) * 0.35 * v.w, c = fxU.uFwC.value[i];
      f.r += c.r * k; f.g += c.g * k; f.b += c.b * k;
    }
  }

  function step(dt) {
    SHARED.uTime.value += dt; time += dt;
    if (venue.update(dt)) {
      const front = venue.front;                        // 大波が水も押す
      if (Math.abs(front) < 6.4) for (let i = 0; i < 6; i++) sim.add(-3.4 + i * 1.35 + rand(-0.3, 0.3), front + rand(-0.2, 0.2), 0.45, 0.022);
    }
    const speed = poiForces(poiObj, dt);
    for (const g of guests) poiForces(g, dt);
    creatureForces(dt);
    actions.update(dt);
    updateMoods(dt, speed);
    updateFireworks(dt);
    decor.update(dt, mood.mikoshi, scene);
    particles.update(dt);
    drops.update(dt, (x, z) => { if (Math.random() < 0.5) sim.add(x, z, 0.12, -0.012); });
    acc = Math.min(acc + dt, 0.1);
    while (acc >= 1 / 60) { sim.step(); acc -= 1 / 60; }
    tub.sway(Math.max(lanternSway, mood.mikoshi));
    tub.update(dt);
    surface.uniforms.uLit.value = tub.uniforms.uLit.value;
    surface.uniforms.uMoon.value = mood.mangetsu > 0.3 ? 3 : moon;
  }

  function draw() {
    updatePoiShadow();
    surface.uniforms.tWave.value = sim.texture;
    tub.uniforms.tWave.value = sim.texture;
    renderer.setRenderTarget(underRT);
    renderer.setClearColor(clearCol, 0); renderer.clear();
    renderer.render(scene, camera);
    surface.uniforms.tUnder.value = underRT.texture;
    surface.uniforms.tDepth.value = underRT.depthTexture;
    renderer.setRenderTarget(post.target);
    renderer.setClearColor(clearCol, 1); renderer.clear();
    renderer.render(above, camera);
    post.render(SHARED.uTime.value % 100);
  }

  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();

  const api = {
    scene, camera, renderer, poi: poiObj, fx: actions.fx, splash, ripple, resize,
    addCreature(c) {
      creatures.set(c, { x: 0, y: 0, z: 0, cool: 0, init: false, flying: false });
      scene.add(c.group); if (c.shadow) scene.add(c.shadow);
      keepAlpha(c.group); keepAlpha(c.shadow);
    },
    removeCreature(c) {
      creatures.delete(c);
      c.group.removeFromParent(); c.shadow?.removeFromParent();
    },
    /** となりの客のポイ。from: 'left'|'right'|'back'。返り値の set() は poi.set と同じ */
    addPoi({ color = 0x40c060, from = 'left' } = {}) {
      const g = createPoi(theme, SHARED, color, { hand: true });
      g.reseed(rand(0, 40)); g.set({ yaw: YAW[from] ?? 0, depth: 0 });
      scene.add(g.under); above.add(g.top); guests.add(g);
      return {
        state: g.state, set: (o) => g.set(o), get y() { return g.y; },
        remove() { g.under.removeFromParent(); g.top.removeFromParent(); guests.delete(g); tracks.delete(g); g.dispose(); },
      };
    },
    screenToTank(px, py) {
      ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2);
      ray.setFromCamera(ndc, camera); ray.ray.intersectPlane(plane, hit);
      return { x: hit.x, z: hit.z };
    },
    /** dt 秒進めて描く。{ draw:false } なら進めるだけ(撮影の早回し用) */
    render(dt = 1 / 60, o) {
      if (disposed) return;
      step(Math.min(dt, 0.1));
      if (o?.draw !== false) draw();
    },
    setVenue(id, o) { venue.set(id, !!o?.instant); decor.syncVenue(); },
    get venue() { return venue.id; },
    /** id: yuudachi/hirune/gassho/mikoshi は入れ替わり、mangetsu は重なる。null で全部消す */
    setMood(id, k = 1) {
      const v = Math.max(0, Math.min(1, k));
      if (id == null) { for (const m of MOODS) moodTo[m] = 0; return; }
      if (!(id in moodTo)) return;
      if (id !== 'mangetsu') for (const m of MOODS) if (m !== 'mangetsu' && m !== id) moodTo[m] = 0;
      if (id === 'yuudachi' && v > 0 && moodTo.yuudachi === 0) flashAt = time + 1.4;
      moodTo[id] = v;
    },
    beat(strength = 1) {
      fxU.uBeatAge.value = 0; fxU.uBeatPow.value = strength;
      tub.beat(strength); decor.beat(strength);
      if (mood.gassho > 0.2) for (const [x, z] of [[-1.8, -2], [1.6, 0.8], [-1.2, 3], [1.2, -3.2]]) sim.add(x, z, 0.35, -0.05 * strength);
      if (mood.mikoshi > 0.2) sim.add(0, 0.2, -1.6, 0.05 * strength);
    },
    firework(x = rand(-2.5, 2.5), z = rand(-4, 3), color = 0xff8040) {
      const slot = fxU.uFw.value.reduce((a, v, i, l) => ((v.w <= 0 ? 9 : v.z) > (l[a].w <= 0 ? 9 : l[a].z) ? i : a), 0);
      fxU.uFw.value[slot].set(x, z, 0, 1); fxU.uFwC.value[slot].set(color);
    },
    lanternSway(k) { lanternSway = k; },
    setPads(list) { decor.setPads(list); },
    setStones(list) { decor.setStones(list); },
    setMikoshi(o) { decor.setMikoshi(o); },
    setQuality(level) {
      if (!QUALITY[level]) return;
      Q = QUALITY[level];
      if (sim.size[0] !== Q.sim) { sim.dispose(); sim = createSim(renderer, Q.sim); }
      resize(width, height);
    },
    setMoon(phase) { moon = Math.max(0, Math.min(3, phase | 0)); },
    setLanterns(n) { tub.setLanterns(n); },
    dispose() {
      disposed = true;
      for (const c of [...creatures.keys()]) this.removeCreature(c);
      for (const g of guests) g.dispose();
      sim.dispose(); surface.dispose(); tub.dispose(); poiObj.dispose(); spares.forEach((s) => s.sp.dispose()); drops.dispose(); post.dispose();
      particles.dispose(); decor.dispose();
      underRT?.depthTexture?.dispose(); underRT?.dispose(); renderer.dispose();
    },
  };

  resize(opts.width ?? canvas.clientWidth ?? 412, opts.height ?? canvas.clientHeight ?? 915);
  return api;
}
