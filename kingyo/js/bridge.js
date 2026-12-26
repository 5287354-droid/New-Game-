// state → stage。生き物の追加と取り除き、ポイ、となりの客、場、月、提灯、神輿、主、出来事の演出。
// stage は読み書き、state は読むだけ。
import { makeCreature, KINDS } from './gfx/creatures/index.js';

const FALLBACK = { dojo: ['namazu', 0.62], otama: ['medaka', 0.8], kogani: ['kani', 0.6], fuku: ['kame', 1.25], nushi: ['ryukin', 3.2] };
const RIVAL = { yuta: { color: 0x40c060, from: 'left' }, fumi: { color: 0x9a78d8, from: 'right' }, kitsune: { color: 0xf0ece0, from: 'back' } };
const FW = [0xff5030, 0x50c0ff, 0xffd040, 0x70ff90, 0xff60d0];
const MOOD = { namazu: 'yuudachi', kame: 'hirune', kaeru: 'gassho' };

export function modelOf(kind) {
  if (KINDS.includes(kind)) return [kind, 1];
  const f = FALLBACK[kind];
  return f && KINDS.includes(f[0]) ? f : ['wakin', 1];
}
// 色ちがいは、色を入れかえた theme を使う
let iroTheme = null;
export function themeFor(theme, iro) {
  if (!iro) return theme;
  if (!iroTheme || iroTheme.base !== theme) {
    const F = theme.fish;
    iroTheme = { base: theme, t: { ...theme, name: theme.name + '#iro', fish: { ...F, red: F.gold, redDark: 0x9a6a10, black: 0x5a2d55, white: 0xe8f4ff, yellow: F.blue, gold: F.white } } };
  }
  return iroTheme.t;
}
export function makeModel(theme, c) {
  const [kind, k] = modelOf(c.kogani ? 'kogani' : c.kind);
  return makeCreature(kind, themeFor(theme, c.iro), { seed: c.seed, size: (c.size || 1) * k });
}

export function createBridge(stage, theme) {
  const live = new Map();        // id → model
  const flying = new Set();      // 桶へ飛んでいる最中
  const leaving = [];            // 客にすくわれた子
  let guests = [], nushi = null, lastVenue = '', lastStones = null, lastLeaves = null;
  let mood = null, full = false, swayT = 0, time = 0, tearUntil = 0, depth = 0, restT = 0;

  function drop(m) { stage.removeCreature(m); m.dispose(); }

  function buildGuests() {
    clearGuests();
    if (!stage.addPoi) return;
    guests = Object.entries(RIVAL).map(([id, d]) => ({ id, d, list: [stage.addPoi(d)], broken: 0 }));
  }
  function clearGuests() { for (const g of guests) for (const p of g.list) p.remove(); guests = []; }

  function reset() {
    for (const m of live.values()) drop(m);
    live.clear();
    for (const m of flying) drop(m);
    flying.clear();
    for (const l of leaving) drop(l.m);
    leaving.length = 0;
    if (nushi) { drop(nushi); nushi = null; }
    stage.setMood?.(null); mood = null; full = false;
    lastVenue = ''; lastStones = lastLeaves = null; tearUntil = 0; depth = 0; swayT = 0;
    restT = 0;
    stage.lanternSway?.(0);
    buildGuests();
  }

  function creatures(state, dt) {
    const seen = new Set();
    for (const c of state.creatures) {
      seen.add(c.id);
      let m = live.get(c.id);
      if (!m) { m = makeModel(theme, c); live.set(c.id, m); m.group.position.set(c.x, c.y, c.z); m.group.rotation.y = c.h; stage.addCreature(m); }
      m.group.position.set(c.x, c.y, c.z);
      m.group.rotation.y = c.h;
      m.update(dt, { speed: c.speed, turn: c.turn, alert: c.alert });
    }
    for (const [id, m] of live) if (!seen.has(id)) { live.delete(id); drop(m); }
    for (let i = leaving.length - 1; i >= 0; i--) {
      const l = leaving[i]; l.t += dt;
      const u = Math.min(1, l.t / 0.55), g = l.m.group;
      g.position.set(l.from.x + (l.to.x - l.from.x) * u, l.from.y + Math.sin(u * Math.PI) * 1.6, l.from.z + (l.to.z - l.from.z) * u);
      g.scale.setScalar(1 - u * u * 0.9);
      l.m.update(dt, { speed: 3, turn: 4, alert: 1 });
      if (u >= 1) { leaving.splice(i, 1); drop(l.m); }
    }
  }

  function rivals(state, dt) {
    const venueI = state.venue.index;
    for (const g of guests) {
      const r = state.rivals.find((q) => q.id === g.id);
      if (!r) continue;
      while (g.list.length < r.hands) g.list.push(stage.addPoi(g.d));
      while (g.list.length > r.hands) g.list.pop().remove();
      g.broken = Math.max(0, g.broken - dt);
      g.list.forEach((p, i) => {
        const off = i ? (i === 1 ? -2.2 : 2.2) : 0;
        g.depth ??= 0;
        const want = r.down && r.phase !== 'lift' ? 0.85 : 0;
        if (!i) g.depth += (want - g.depth) * Math.min(1, dt * 12);
        // 水槽の外で待つあいだは出さない(提灯や水槽のふちをふさぐ)
        const inside = Math.abs(r.x) < 3.7 && r.z > -5.9;
        p.set({ x: r.x + off, z: r.z + (i ? 0.9 + Math.sin(time * 2 + i * 2 + venueI) * 0.4 : 0), depth: g.depth, wet: r.wet, broken: g.broken > 0 ? 1 : 0, visible: inside || g.broken > 0, tilt: r.down ? 0 : 0.12 });
      });
    }
  }

  function playerPoi(state, dt, hide) {
    const p = state.poi;
    const active = p.phase !== 'up';
    if (active) restT = 0.9; else restT = Math.max(0, restT - dt);
    const want = p.phase === 'water' ? 0.85 : 0;
    depth += (want - depth) * Math.min(1, dt * (want ? 18 : 14));
    const torn = time < tearUntil;
    stage.poi.set({
      x: p.x, z: p.z, depth, wet: torn ? 0.6 : p.wet, broken: torn ? 1 : 0, moon: state.moonT > 0 ? 1 : 0,
      // 手を離してしばらくしたら片づける(手前の替えのポイが次の 1 枚)
      tilt: p.phase === 'water' ? 0 : 0.14, visible: !hide && (active || restT > 0),
    });
  }

  function world(state) {
    const v = state.venue;
    if (v.id !== lastVenue) { stage.setVenue?.(v.id, { instant: !lastVenue }); lastVenue = v.id; }
    if (v.stones !== lastStones) { lastStones = v.stones; stage.setStones?.(v.stones); }
    if (v.leaves !== lastLeaves) { lastLeaves = v.leaves; stage.setPads?.(v.leaves); }
    const base = state.mikoshi ? 'mikoshi' : state.sawagi ? MOOD[state.sawagi.kind] : null;
    if (base !== mood) { if (mood) stage.setMood?.(mood, 0); if (base) stage.setMood?.(base, 1); mood = base; }
    const isFull = state.moonT > 0;
    if (isFull !== full) { stage.setMood?.('mangetsu', isFull ? 1 : 0); full = isFull; }
    // 満月の残り 1/3 は、月を欠けさせて見せる
    if (isFull && state.moonT < 5) stage.setMood?.('mangetsu', 0.29);
    stage.setMoon?.(isFull ? Math.max(1, Math.ceil(state.moonT / 5 * 3)) : state.moon);
    stage.setLanterns?.(state.mikoshi ? 5 : state.lanterns);
    if (state.mikoshi) stage.setMikoshi?.({ x: state.mikoshi.x, z: state.mikoshi.z });
  }

  function boss(state, dt) {
    const n = state.nushi;
    if (!n) { if (nushi) { drop(nushi); nushi = null; } return; }
    if (!nushi) { nushi = makeModel(theme, { kind: 'nushi', seed: 3, size: 1 }); stage.addCreature(nushi); }
    nushi.group.position.set(n.x, n.y, n.z);
    nushi.group.rotation.y = n.h;
    nushi.group.scale.setScalar(1 + Math.max(0, n.flash) * 0.25);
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
        case 'splash': stage.ripple?.(e.x, e.z, 0.6); break;
        case 'cancel': stage.ripple?.(e.x, e.z, 0.4); break;
        case 'scoop': stage.splash?.(e.x, e.z, 0.65); break;
        case 'catch':
          e.creatures.forEach((c, i) => {
            let m = live.get(c.id);
            if (m) live.delete(c.id);
            else { m = makeModel(theme, c); m.group.position.set(c.x, -0.5, c.z); stage.addCreature(m); }
            if (fx?.flyToBowl) { flying.add(m); fx.flyToBowl(m, { delay: i * 0.08, onLand: () => { if (flying.delete(m)) m.dispose(); } }); } else drop(m);
          });
          if (e.moon || e.count >= 3) fx?.gold(e.x, e.z, 22, 1.2);
          break;
        case 'rival_catch': {
          const g = state.rivals.find((r) => r.id === e.by);
          const to = g?.seat === 'left' ? { x: -5, z: e.z } : g?.seat === 'right' ? { x: 5, z: e.z } : { x: e.x, z: -7.6 };
          for (const c of e.creatures) {
            const m = live.get(c.id);
            if (!m) continue;
            live.delete(c.id);
            leaving.push({ m, t: 0, from: m.group.position.clone(), to });
          }
          stage.splash?.(e.x, e.z, 0.4);
          break;
        }
        case 'rival_tear': { const g = guests.find((q) => q.id === e.by); if (g) g.broken = 0.9; fx?.tear(e.x, e.z); break; }
        case 'tear': tearUntil = time + 0.5; fx?.tear(e.x, e.z); break;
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
      time += dt; swayT = Math.max(0, swayT - dt);
      world(state);
      creatures(state, dt);
      rivals(state, dt);
      playerPoi(state, dt, opt.hidePoi);
      boss(state, dt);
      stage.lanternSway?.(swayT > 0 ? 1 : 0);
    },
  };
}
