// state → stage。生き物の追加と取り除き、ポイ、となりの客、場、月、提灯、神輿、主、出来事の演出。
// stage は読み書き、state は読むだけ。
import * as THREE from '../vendor/three.min.js';
import { makeCreature, KINDS } from './gfx/creatures/index.js';
import { SAKANA } from './gfx/look.js';
import { BOWL } from './gfx/actions.js';
import { SPECIES } from './core/species.js';

// 手前の桶の中(tub.js の桶に合わせる): 水面の高さと半径
const BOWL_WATER = 0.12, BOWL_R = 1.09, BOWL_MAX = 10;

const FALLBACK = { hinata: ['tsuki', 1], tancho: ['wakin', 1], seibun: ['shubunkin', 1], pinpon: ['ranchu', 0.9], ahiru: ['kame', 1], hakuko: ['wakin', 1], ayu: ['wakin', 1], ebi: ['kani', 0.6], hone: ['wakin', 1], onibi: ['medaka', 1], dojo: ['namazu', 0.62], otama: ['medaka', 0.8], kogani: ['kani', 0.6], fuku: ['kame', 1.25], nushi: ['ryukin', 3.2] };
const RIVAL = { yuta: { color: 0x40c060, from: 'left' }, fumi: { color: 0x9a78d8, from: 'right' }, kitsune: { color: 0xf0ece0, from: 'back' } };
const FW = [0xff5030, 0x50c0ff, 0xffd040, 0x70ff90, 0xff60d0];
const MOOD = { namazu: 'yuudachi', kame: 'hirune', kaeru: 'gassho' };

// 主の変化: 芯の名前 → 絵の名前
const NUSHI_LOOK = { nishiki: 'sanshoku', gin: 'hakugin', ougon: 'ogon', ryu: 'ryu', sora: 'sora' };

export function modelOf(kind) {
  if (KINDS.includes(kind)) return [kind, 1];
  const f = FALLBACK[kind];
  return f && KINDS.includes(f[0]) ? f : ['wakin', 1];
}
export function makeModel(theme, c) {
  const [kind, k] = modelOf(c.kogani ? 'kogani' : c.kind);
  const m = makeCreature(kind, theme, { seed: c.seed, size: (c.size || 1) * k, iro: !!c.iro, variant: NUSHI_LOOK[c.variant], style: SAKANA, gara: c.gara ?? undefined });
  // 紙の上の影とたわみを、芯の当たり(体の中心)と同じ点に合わせる
  m.mid = (c.mid ?? SPECIES[c.kind]?.mid ?? 0) * (c.size || 1); m.grip = c.grip ?? SPECIES[c.kind]?.grip ?? 0;
  m.sakana = SAKANA;
  return m;
}

export function createBridge(stage, theme) {
  const live = new Map();        // id → model
  const flying = new Set();      // 桶へ飛んでいる最中
  const leaving = [];            // 客にすくわれた子
  const dying = [];              // 水槽から消える途中の子
  const held = [];               // すくった子。紙の上ではねるのを見せてから桶へ飛ばす
  const bowl = [];               // 桶の中で泳いでいる子(すくうほど、にぎやかになる)
  let catchable = 0;
  let guests = [], nushi = null, lastSet = '', lastVenue = '', lastStones = null, lastLeaves = null;
  let mood = null, full = false, swayT = 0, time = 0, tearUntil = 0, depth = 0, restT = 0;

  function drop(m) { stage.removeCreature(m); m.dispose(); }

  // ---- 出る・消える(0.25 秒) ----
  // 体と影は uAlpha で透かす。ひれは透け方を変えられないので途中から出す。群れの子は大きさだけ
  const FADE = 0.25, fades = new WeakMap();
  function fade(m, f, size) {
    let list = fades.get(m);
    if (!list) {
      list = [];
      for (const root of [m.group, m.shadow]) root?.traverse((o) => {
        const mat = o.material;
        if (mat?.uniforms?.uAlpha) list.push({ mat, base: mat.uniforms.uAlpha.value, opaque: !mat.transparent, fin: o.renderOrder === 2, drawn: false });
      });
      fades.set(m, list);
    }
    for (const p of list) {
      if (p.fin) { p.mat.visible = f > 0.5; continue; }
      p.mat.uniforms.uAlpha.value = p.base * f;
      // 透ける指定は 1 度描いてから(はじめから変えるとシェーダーを作り直して引っかかる)
      if (p.opaque) p.mat.transparent = f < 1 && p.drawn;
      p.drawn = true;
    }
    m.group.scale.setScalar(size);
  }
  const born = new Map();        // model → 出はじめてからの秒
  function appear(m, dt) {
    let t = born.get(m);
    if (t === undefined) return;
    t += dt;
    const u = Math.min(1, t / FADE);
    fade(m, u, 0.3 + 0.7 * u);
    if (u >= 1) born.delete(m); else born.set(m, t);
  }
  function settle(m) { if (born.delete(m)) fade(m, 1, 1); }

  // 客のポイ(0.8 倍と暗さは stage 側)。自分のポイに重なる時は透ける
  const addGuest = (d) => ({ p: stage.addPoi(d), alpha: 1, remove() { this.p.remove(); } });
  function buildGuests() {
    clearGuests();
    if (!stage.addPoi) return;
    guests = Object.entries(RIVAL).map(([id, d]) => ({ id, d, list: [addGuest(d)], broken: 0 }));
  }
  function clearGuests() { for (const g of guests) for (const p of g.list) p.remove(); guests = []; }

  // 自分のポイの下の、水面のやわらかい光の輪
  const ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: 0 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uA; varying vec2 vP; void main(){ float r = length(vP);
      float a = exp(-pow((r-1.2)/0.13, 2.0)) * 0.55 + exp(-pow((r-1.22)/0.36, 2.0)) * 0.22;
      gl_FragColor = vec4(vec3(1.0,0.82,0.5), a*uA*step(1.02, r)); }`,
  });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8).rotateX(-Math.PI / 2), ringMat);
  ring.renderOrder = 4; ring.visible = false;
  let ringGlow = 0.045, ringPulse = 0, ringRiding = 0;
  stage.poi.top.parent?.add(ring);

  // 紙が入る勢いの波の輪。輪の中の生き物が押し流される時は、はっきり広がる
  const waveMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: 0 }, uR: { value: 1 } },
    vertexShader: ringMat.vertexShader,
    fragmentShader: `uniform float uA, uR; varying vec2 vP; void main(){ float r = length(vP);
      float a = exp(-pow((r-uR)/0.09, 2.0)) + exp(-pow((r-uR*0.74)/0.07, 2.0)) * 0.5;
      gl_FragColor = vec4(vec3(0.72,0.9,1.0), a*uA); }`,
  });
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), waveMat);
  wave.renderOrder = 4; wave.visible = false;
  stage.poi.top.parent?.add(wave);
  let waveT = 1, waveK = 0;
  function moveWave(dt) {
    if (!wave.visible) return;
    waveT += dt / 0.5;
    wave.visible = waveT < 1;
    waveMat.uniforms.uR.value = 0.8 + 1.7 * (1 - (1 - waveT) ** 2);
    waveMat.uniforms.uA.value = waveK * (1 - waveT) ** 1.5;
  }

  // 役目を終えた紙: 獲物が桶に入ってから、ほろりと崩れて新しい紙になる(失敗には見せない)
  const flakeGeo = new THREE.CircleGeometry(0.12, 5).rotateX(-Math.PI / 2);
  const flakes = Array.from({ length: 22 }, () => {
    const f = new THREE.Mesh(flakeGeo, new THREE.MeshBasicMaterial({ color: 0xf6efd8, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    f.visible = false; f.renderOrder = 5; stage.poi.top.parent?.add(f);
    return { f, vx: 0, vz: 0, vy: 0, spin: 0 };
  });
  let spent = null, flakeT = 1;
  function crumble(x, z) {
    if (stage.poi.spend) return stage.poi.spend();         // 紙の側に崩れる絵があれば、そちら
    flakeT = 0;
    flakes.forEach((p, i) => {
      const a = i * 2.4, r = Math.sqrt((i + 0.5) / flakes.length) * 0.95;
      p.f.position.set(x + Math.cos(a) * r, 0.45, z + Math.sin(a) * r);
      p.f.material.color.set(i % 5 ? 0xf6efd8 : 0xffd870);
      p.vx = Math.cos(a) * (0.3 + Math.random() * 0.7); p.vz = Math.sin(a) * (0.3 + Math.random() * 0.7); p.vy = 0.3 + Math.random() * 0.9; p.spin = (Math.random() - 0.5) * 9;
      p.f.visible = true;
    });
  }
  function moveFlakes(dt) {
    if (spent && (spent.t -= dt) <= 0) { crumble(spent.x, spent.z); spent = null; restT = Math.max(restT, 0.8); }
    if (flakeT >= 1) return;
    flakeT += dt / 0.8;
    for (const p of flakes) {
      p.vy -= 2.2 * dt;
      p.f.position.x += p.vx * dt; p.f.position.z += p.vz * dt; p.f.position.y = Math.max(0.05, p.f.position.y + p.vy * dt);
      p.f.rotation.y += p.spin * dt; p.f.rotation.x = Math.sin(flakeT * 9 + p.spin) * 0.6;
      p.f.material.opacity = Math.max(0, 1 - flakeT * flakeT);
      p.f.visible = flakeT < 1;
    }
  }

  function toBucket(m, c, delay) {
    const fx = stage.fx;
    if (fx?.flyToBowl) { flying.add(m); fx.flyToBowl(m, { delay, onLand: () => { if (flying.delete(m)) { m.dispose(); addToBowl(c); } } }); } else { drop(m); addToBowl(c); }
  }
  function addToBowl(c) {
    while (bowl.length >= BOWL_MAX) drop(bowl.shift().m);
    const m = makeModel(theme, c);
    const n = bowlCount++;
    const len = SPECIES[c.kind]?.len ?? 1.3;
    const k = 0.5 * Math.min(1, 1.35 / len);
    const f = { m, a: n * 2.4, r: 0.08 + ((n * 0.618) % 1) * (BOWL_R - 0.36), w: (n % 4 === 3 ? -1 : 1) * (0.6 + ((n * 0.37) % 1) * 0.6), y: BOWL_WATER + 0.02 + (n % 5) * 0.012 };
    m.group.position.set(BOWL.x + Math.sin(f.a) * f.r, f.y, BOWL.z + Math.cos(f.a) * f.r);
    m.group.scale.setScalar(k);
    stage.addCreature(m);
    if (m.shadow) m.shadow.visible = false;
    bowl.push(f);
  }
  let bowlCount = 0;
  function swimBowl(dt) {
    for (const f of bowl) {
      f.a += f.w * dt;
      const r = Math.max(0, f.r + Math.sin(time * 1.3 + f.r * 20) * 0.14);
      f.m.group.position.set(BOWL.x + Math.sin(f.a) * r, f.y, BOWL.z + Math.cos(f.a) * r);
      f.m.group.rotation.y = f.a + Math.sign(f.w) * (Math.PI / 2 + Math.cos(time * 1.3 + f.r * 20) * 0.5);
      // 水の上の scene に移ってから動かす(群れで描く子は、最初の update の親に入る)
      if (f.m.group.parent && f.m.group.parent !== stage.scene) f.m.update(dt, { speed: 0.9, turn: f.w, alert: 0 });
    }
  }

  function reset() {
    for (const m of live.values()) drop(m);
    live.clear();
    for (const m of flying) drop(m);
    flying.clear();
    for (const l of leaving) drop(l.m);
    leaving.length = 0;
    for (const d of dying) drop(d.m);
    dying.length = 0; born.clear();
    for (const h of held) drop(h.m);
    held.length = 0;
    stage.fx?.clear?.();
    for (const f of bowl) drop(f.m);
    for (const m of visitors.values()) drop(m);
    visitors.clear();
    stage.setItem?.(null);
    bowl.length = 0; bowlCount = 0; ring.visible = false;
    if (nushi) { drop(nushi); nushi = null; }
    stage.setMood?.(null); mood = null; full = false; wave.visible = false; spent = null; flakeT = 1; flakes.forEach((p) => { p.f.visible = false; });
    lastSet = ''; lastVenue = ''; lastStones = lastLeaves = null; tearUntil = 0; depth = 0; swayT = 0;
    restT = 0;
    stage.lanternSway?.(0);
    buildGuests();
  }

  function creatures(state, dt) {
    const seen = new Set();
    for (const c of state.creatures) {
      seen.add(c.id);
      let m = live.get(c.id);
      if (m && m.sakana !== SAKANA) { live.delete(c.id); born.delete(m); drop(m); m = null; }   // 試し用のページで姿を選び直した時
      if (!m) { m = makeModel(theme, c); live.set(c.id, m); m.group.position.set(c.x, c.y, c.z); m.group.rotation.y = c.h; stage.addCreature(m); born.set(m, 0); fade(m, 0, 0.3); fades.get(m).forEach((p) => { p.drawn = false; }); }
      m.group.position.set(c.x, c.y, c.z);
      m.group.rotation.y = c.h;
      appear(m, dt);
      // しぐさ: 食べる(撒き餌・香り餌)、見上げる(花火玉)。0.2 秒ほどでなめらかに
      const step = Math.min(1, dt * 12);
      m.eatK = (m.eatK ?? 0) + ((c.feeding ? 1 : 0) - (m.eatK ?? 0)) * step;
      m.gazeK = (m.gazeK ?? 0) + ((state.item?.id === 'hanabi' && !c.held ? 1 : 0) - (m.gazeK ?? 0)) * step;
      m.update(dt, { speed: c.speed, turn: c.turn, alert: c.alert, mode: c.mode, eat: m.eatK, gaze: m.gazeK });
    }
    for (let i = held.length - 1; i >= 0; i--) {
      const h = held[i];
      h.m.update(dt, { speed: 3.5, turn: Math.sin(time * 28 + i) * 4, alert: 1 });
      if ((h.t -= dt) <= 0) { held.splice(i, 1); toBucket(h.m, h.c, 0); }
    }
    for (const [id, m] of live) if (!seen.has(id)) { live.delete(id); born.delete(m); dying.push({ m, t: 0, y: m.group.position.y, s: m.group.scale.x }); }
    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i]; d.t += dt;
      const u = Math.min(1, d.t / FADE);
      d.m.group.position.y = d.y - u * 0.6;
      fade(d.m, 1 - u, d.s * (1 - 0.7 * u));
      d.m.update(dt, { speed: 0.5, turn: 0, alert: 0 });
      if (u >= 1) { dying.splice(i, 1); drop(d.m); }
    }
    for (let i = leaving.length - 1; i >= 0; i--) {
      const l = leaving[i]; l.t += dt;
      const u = Math.min(1, l.t / 0.55), g = l.m.group;
      g.position.set(l.from.x + (l.to.x - l.from.x) * u, l.from.y + Math.sin(u * Math.PI) * 1.6, l.from.z + (l.to.z - l.from.z) * u);
      g.scale.setScalar(1 - u * u * 0.9);
      l.m.update(dt, { speed: 3, turn: 4, alert: 1 });
      if (u >= 1) { leaving.splice(i, 1); drop(l.m); }
    }
  }

  // ごあいさつに泳いで来る、鉢の柄のある子(取れない)
  const visitors = new Map();
  function visit(state, dt) {
    const seen = new Set();
    for (const c of state.visitors ?? []) {
      seen.add(c.id);
      let m = visitors.get(c.id);
      if (!m) { m = makeModel(theme, c); visitors.set(c.id, m); stage.addCreature(m); born.set(m, 0); fade(m, 0, 0.3); }
      m.group.position.set(c.x, c.y, c.z); m.group.rotation.y = c.h;
      appear(m, dt);
      m.update(dt, { speed: c.speed, turn: 0, alert: 0 });
    }
    for (const [id, m] of visitors) if (!seen.has(id)) { visitors.delete(id); born.delete(m); drop(m); }
  }

  function rivals(state, dt) {
    const venueI = state.venue.index;
    for (const g of guests) {
      const r = state.rivals.find((q) => q.id === g.id);
      if (!r) continue;
      while (g.list.length < r.hands) g.list.push(addGuest(g.d));
      while (g.list.length > r.hands) g.list.pop().remove();
      g.broken = Math.max(0, g.broken - dt);
      g.list.forEach((h, i) => {
        const p = h.p;
        const off = i ? (i === 1 ? -2.2 : 2.2) : 0;
        g.depth ??= 0;
        const want = r.down && r.phase !== 'lift' ? 0.85 : 0;
        if (!i) g.depth += (want - g.depth) * Math.min(1, dt * 12);
        // 水槽の外で待つあいだは出さない(提灯や水槽のふちをふさぐ)
        const inside = Math.abs(r.x) < 3.7 && r.z > -5.9;
        p.set({ x: r.x + off, z: r.z + (i ? 0.9 + Math.sin(time * 2 + i * 2 + venueI) * 0.4 : 0), depth: g.depth, wet: r.wet, broken: g.broken > 0 ? 1 : 0, visible: inside || g.broken > 0, tilt: r.down ? 0 : 0.12 });
        const me = state.poi, over = me.phase !== 'up' && Math.hypot(r.x + off - me.x, r.z - me.z) < 1.6;
        h.alpha += ((over ? 0.35 : 1) - h.alpha) * Math.min(1, dt * 10);
        p.setAlpha?.(h.alpha);
      });
    }
  }

  function playerPoi(state, dt, hide) {
    const p = state.poi;
    const active = p.phase !== 'up';
    if (active) restT = 0.9; else restT = Math.max(0, restT - dt);
    if (time < tearUntil) restT = 0;                 // 破れた紙は、垂れたまま消える(直った紙を見せない)
    const want = p.phase === 'water' ? 0.85 : 0;
    depth += (want - depth) * Math.min(1, dt * (want ? 18 : 14));
    // 上げる間と、乗った魚を見せる間は、紙を水面のすぐ上で止める。
    // 浅すぎると舞台が魚を下ろし、また飛び立つ時の跳ね(高さ 0.35)が紙より下になって、魚がすけて見える
    if (p.phase === 'lift' || held.length || flying.size) depth = Math.max(depth, 0.2);
    if (p.phase === 'water') tearUntil = 0;           // 次の 1 枚を入れた
    const torn = time < tearUntil;
    // 深さは水の側の poi に任せる(0.85 = 魚の下)。たわみは芯の値(紙の半径を 1 とした位置)を水槽の位置で渡す
    stage.poi.set({
      x: p.x, z: p.z, depth, wet: spent ? 1 : p.wet, wear: spent ? 1 : p.wear ?? 0, broken: torn ? 1 : 0, moon: state.moonT > 0 ? 1 : 0,
      sag: p.sag > 0.01 ? p.sag : null, sagAt: p.sag > 0.01 ? { x: p.x + p.sagAt.x, z: p.z + p.sagAt.z } : null,
      // 手を離してしばらくしたら片づける(手前の替えのポイが次の 1 枚)
      skin: p.skin, r: p.r, rainbow: p.rainbow,
      tilt: p.phase === 'water' ? 0 : 0.14, visible: !hide && (active || restT > 0 || torn || !!spent),
    });
    ring.visible = !hide && (active || restT > 0);
    ring.position.set(p.x, 0.05, p.z);
    // ふだんはごく薄く、魚が乗ると灯る。乗った瞬間はひと息だけ明るく
    // いま上げたら取れる子の数(芯の preview と同じ)。ふちギリギリの子では灯らない
    const riding = catchable;
    if (riding > ringRiding) ringPulse = 1;
    ringRiding = riding; ringPulse = Math.max(0, ringPulse - dt * 2.6);
    const glow = riding ? 0.14 + Math.min(0.11, p.sag * 0.18) : 0.04;
    ringGlow += (glow - ringGlow) * Math.min(1, dt * 9);
    ringMat.uniforms.uA.value = (active ? 1 : Math.min(1, restT * 2)) * (ringGlow + 0.42 * ringPulse * ringPulse);
  }

  function world(state) {
    const v = state.venue;
    if (state.venueSet !== lastSet) { stage.setFestival?.(state.venueSet); lastSet = state.venueSet; }
    const where = v.id + (v.variant ?? '');
    if (where !== lastVenue) { stage.setVenue?.(v.id, { instant: !lastVenue || state.night.turning > 0, variant: v.variant ?? null }); lastVenue = where; }   // 場替わりは、のれんの裏で一瞬で
    if (v.stones !== lastStones) { lastStones = v.stones; stage.setStones?.(v.stones); }
    if (v.leaves !== lastLeaves) { lastLeaves = v.leaves; stage.setPads?.(v.leaves); }
    const base = state.mikoshi ? 'mikoshi' : state.sawagi ? MOOD[state.sawagi.kind] : null;
    if (base !== mood) { if (mood) stage.setMood?.(mood, 0); if (base) stage.setMood?.(base, 1); mood = base; }
    const isFull = state.moonT > 0;
    if (isFull !== full) { stage.setMood?.('mangetsu', isFull ? 1 : 0); full = isFull; }
    // 満月のあいだは、残り時間のぶんだけ月が欠けていく
    stage.setMoon?.(isFull ? 3 * Math.min(1, state.moonT / 15) : state.moon);
    stage.setLanterns?.(state.mikoshi ? 5 : state.lanterns);
    if (state.mikoshi) stage.setMikoshi?.({ x: state.mikoshi.x, z: state.mikoshi.z });
  }

  function boss(state, dt) {
    const n = state.nushi;
    if (!n) { if (nushi) { born.delete(nushi); dying.push({ m: nushi, t: 0, y: nushi.group.position.y, s: nushi.group.scale.x }); nushi = null; } return; }
    if (!nushi) { nushi = makeModel(theme, { kind: 'nushi', seed: 3, size: 1, variant: n.variant }); stage.addCreature(nushi); born.set(nushi, 0); fade(nushi, 0, 0.3); fades.get(nushi).forEach((p) => { p.drawn = false; }); }
    nushi.group.position.set(n.x, n.y, n.z);
    nushi.group.rotation.y = n.h;
    nushi.group.scale.setScalar(1);
    appear(nushi, dt);
    nushi.group.scale.multiplyScalar(1 + Math.max(0, n.flash) * 0.25);
    nushi.update(dt, { speed: n.flash > 0 ? 2.6 : 1, turn: 0, alert: 0 });
    if (n.done && Math.random() < dt * 30) stage.fx?.gold(n.x, n.z, 3, 1.8);
  }

  return {
    reset,
    dispose() { reset(); clearGuests(); },
    /** 出来事ごとの演出。sync より前に呼ぶ */
    event(e, state) {
      const fx = stage.fx;
      switch (e.type) {
        case 'splash': {
          const pushed = state.creatures.some((c) => c.pushX || c.pushZ);
          stage.ripple?.(e.x, e.z, pushed ? 1 : 0.6);
          wave.position.set(e.x, 0.06, e.z); wave.visible = true; waveT = 0; waveK = pushed ? 0.75 : 0.28;
          break;
        }
        case 'cancel': stage.ripple?.(e.x, e.z, 0.4); break;
        case 'paper_spent': spent = { t: 1.05, x: e.x, z: e.z }; break;
        case 'scoop':
          stage.splash?.(e.x, e.z, 0.65);
          // はなした瞬間に紙の上の子は、縁に近い子もみなポイに付けて上げる(置き去りにしない)
          stage.poi.carry?.(state.creatures.filter((c) => c.held).map((c) => live.get(c.id)).filter(Boolean));
          break;
        case 'catch':
          e.creatures.forEach((c, i) => {
            let m = live.get(c.id);
            if (m) { live.delete(c.id); settle(m); held.push({ m, c, t: 0.42 + i * 0.04 }); }
            else { m = makeModel(theme, c); m.group.position.set(c.x, -0.5, c.z); stage.addCreature(m); toBucket(m, c, i * 0.08); }
          });
          stage.poi.carry?.(held.map((h) => h.m));   // すくった子は必ず紙の上に
          // うまく取れた時は字ではなく、金の粉で
          if (e.moon || e.count >= 3) fx?.gold(e.x, e.z, 22, 1.2);
          else if (e.ushiro) fx?.gold(e.x, e.z, 8 + 5 * Math.min(3, e.ushiroChain ?? 1), 0.8);
          break;
        case 'rival_catch': {
          const g = state.rivals.find((r) => r.id === e.by);
          const to = g?.seat === 'left' ? { x: -5, z: e.z } : g?.seat === 'right' ? { x: 5, z: e.z } : { x: e.x, z: -7.6 };
          for (const c of e.creatures) {
            const m = live.get(c.id);
            if (!m) continue;
            live.delete(c.id);
            settle(m);
            leaving.push({ m, t: 0, from: m.group.position.clone(), to });
          }
          stage.splash?.(e.x, e.z, 0.4);
          break;
        }
        case 'rival_tear': { const g = guests.find((q) => q.id === e.by); if (g) g.broken = 0.9; fx?.tear(e.x, e.z); break; }
        case 'tear':
          tearUntil = time + 1.15;                    // 裂けて垂れるのを見せてから次の紙
          stage.poi.set({ x: e.x, z: e.z });
          stage.poi.tear?.({ hole: e.hole ? { x: e.x + e.hole.x, z: e.z + e.hole.z } : null, load: e.load, wet: e.wet, seed: 1 + Math.random() * 40 });
          fx?.tear(e.x, e.z);
          break;
        case 'near_miss': {
          let near = null, nd = 9;
          for (const c of state.creatures) { const d = Math.hypot(c.x - e.x, c.z - e.z); if (d < nd) { nd = d; near = c; } }
          if (near) fx?.nearMiss([{ x: e.x, z: e.z }, { x: (e.x + near.x) / 2 + 0.3, z: (e.z + near.z) / 2 }, { x: near.x, z: near.z }]);
          break;
        }
        case 'lantern': fx?.gold(e.x, e.z, 8, 0.6); break;
        case 'moon': fx?.gold(e.x ?? 0, e.z ?? 0, 6, 1.5); break;
        case 'moon_full': fx?.gold(0, 0, 40, 3); break;
        case 'mikoshi_start': stage.splash?.(e.x, e.z, 1); fx?.gold(e.x, e.z, 30, 2); break;
        case 'kogani': stage.splash?.(e.x, e.z, 0.5); break;
        case 'beat': stage.beat?.(e.wasshoi ? 1 : 0.6); break;
        case 'nushi_appear': stage.ripple?.(e.x, e.z, 1); break;
        case 'nushi_hit': stage.splash?.(e.x, e.z, 0.7); fx?.gold(e.x, e.z, 8, 1); break;
        case 'nushi_up': stage.splash?.(e.x, e.z, 1.4); fx?.gold(e.x, e.z, 60, 2.5); break;
        case 'firework': stage.firework?.(e.x, e.z, FW[(Math.random() * FW.length) | 0]); break;
        case 'scene_warn': swayT = 3; break;
        case 'scene_change': swayT = 0; break;
        case 'special': stage.ripple?.(0, 0, 0.5); break;
        default: break;
      }
    },
    /** 毎フレーム、stage.render の前に。opt.hidePoi はタイトル用 */
    sync(state, dt, opt = {}) {
      catchable = opt.catchable ?? 0;
      time += dt; swayT = Math.max(0, swayT - dt);
      world(state);
      creatures(state, dt);
      visit(state, dt);
      stage.setItem?.(state.item ?? null);
      swimBowl(dt);
      rivals(state, dt);
      playerPoi(state, dt, opt.hidePoi);
      moveWave(dt);
      moveFlakes(dt);
      boss(state, dt);
      stage.lanternSway?.(swayT > 0 ? 1 : 0);
    },
  };
}
