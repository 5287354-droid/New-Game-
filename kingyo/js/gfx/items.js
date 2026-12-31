// 仕掛けの絵(設計 33 章)と、ポイの水の跡(34 章)。水の上の小さな物(particles)と波で描く。
// setItem(state.item) を毎フレーム呼ぶ。始まりと終わりは差を見て分かる
import { P } from './particles.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[(Math.random() * l.length) | 0];

export function createItems({ particles, ripple, splash, sim, firework, balloon, gold, isDay }) {
  let cur = null, t = 0, acc = 0, rockets = [], trailAcc = 0, lastX = 0, lastZ = 0, hue = 0;
  const add = (o) => particles.add(o);

  // ---- 撒き餌: 粒が弧を描いて散り、水面で小さな輪を立てて沈む ----
  const PELLET = [0xc8802a, 0xe0a040, 0xa85a20, 0xf0c060];
  function pellets(x, z, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * spread, tf = rand(0.28, 0.55), s = rand(0.075, 0.125);
      const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
      add({ group: 'item', shape: P.BLOT, x, y: 1.3, z: z + 0.5, vx: (tx - x) / tf, vz: (tz - z - 0.5) / tf, vy: -1.3 / tf + 1.6 * tf * 2, gravity: 6.4, sx: s * 1.25, sy: s, rot: rand(0, 6.28), color: pick(PELLET), life: tf });
      // 着いた粒: ゆっくり沈んで消える
      add({ group: 'item', shape: P.BLOT, x: tx, y: 0.03, z: tz, delay: tf, vx: rand(-0.04, 0.04), vz: rand(-0.04, 0.04), sx: s, sy: s, color: pick(PELLET), life: rand(2.4, 6.0), sway: 0.05, grow: -0.006 });
      if (i % 4 === 0) add({ group: 'item', shape: P.RING, x: tx, y: 0.04, z: tz, delay: tf, sx: 0.06, sy: 0.06, grow: 0.55, color: 0xbfe0ff, alpha: 0.45, life: 0.6 });
    }
  }
  // ---- 香り餌: 桃と金の輪が広がり、香の煙がのぼる ----
  function scent(x, z) {
    add({ group: 'item', shape: P.RING, x, y: 0.06, z, sx: 0.25, sy: 0.25, grow: 1.05, color: pick([0xff86b4, 0xffb45a, 0xd890ff]), alpha: 0.32, life: 2.6 });
    for (let i = 0; i < 3; i++) add({ group: 'item', shape: P.BLOT, x: x + rand(-0.2, 0.2), y: 0.2, z: z + rand(-0.15, 0.15), vx: rand(-0.12, 0.12), vz: rand(-0.45, -0.2), sx: 0.12, sy: 0.12, grow: 0.22, color: pick([0xc87898, 0xb088c0, 0xd0a078]), alpha: 0.28, life: 2.0, sway: 0.18 });
  }
  // ---- 呼び鈴: 澄んだ波紋と、奥の月からのびる光の道 ----
  function moonPath(x, z) {
    const warm = isDay() ? 0xffd870 : 0xfff0b0, x0 = x * 0.25 + 0.6, z0 = -6.2;
    for (let i = 0; i < 16; i++) {
      const k = i / 15;
      add({ group: 'item', shape: P.GLOW, x: x0 + (x - x0) * k + Math.sin(k * 7) * 0.25, y: 0.03, z: z0 + (z - z0) * k, delay: k * 0.9, sx: 0.5 + 0.5 * k, sy: 0.9, color: warm, alpha: 0.16, life: 3.0 });
    }
    add({ group: 'item', shape: P.GLOW, x: x0, y: 0.05, z: z0, sx: 1.1, sy: 1.1, color: warm, alpha: 0.55, life: 3.2 });
    for (let i = 0; i < 130; i++) {
      const k = Math.random(), w = 0.12 + 0.55 * k;
      add({ group: 'item', shape: i % 9 ? P.GLOW : P.STAR, x: x0 + (x - x0) * k + rand(-w, w) * 0.6 + Math.sin(k * 7) * 0.25, y: 0.05, z: z0 + (z - z0) * k + rand(-0.15, 0.15), delay: (1 - k) * 0.1 + k * 0.9 + rand(0, 3.0), sx: i % 9 ? rand(0.10, 0.27) : 0.36, sy: i % 9 ? 0.07 : 0.36, color: warm, alpha: 0.85, blink: rand(5, 11), life: rand(1.0, 2.2) });
    }
  }
  function chime(x, z) {
    ripple(x, z, 0.8);
    for (let i = 0; i < 2; i++) add({ group: 'item', shape: P.RING, x, y: 0.07, z, delay: i * 0.22, sx: 0.2, sy: 0.2, grow: 2.1, color: 0xfff0b8, alpha: 0.7, life: 1.3 });
  }
  // ---- 花火玉: 手元から火の玉が上がり、水の上で開く。昼は水風船 ----
  const FW = [0xff5030, 0xffc030, 0x50b8ff, 0xff60a0, 0x70ff90, 0xb070ff];
  function launch(x, z, delay, color) {
    if (isDay()) { rockets.push({ wait: delay, k: 1, x, z, day: true }); return; }
    rockets.push({ wait: delay, k: 0, x0: rand(-0.6, 0.6), z0: 6.4, x, z, color });
  }
  function burstAt(x, z, color) {
    firework(x, z, color);                      // 水に大きく映る色
    splash(x, z, 0.35);
    const n = 30;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283, v = i % 2 ? 3.4 : 2.3;
      add({ group: 'item', shape: i % 5 ? P.GLOW : P.STAR, x, y: 1.2, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, drag: 2.2, sx: i % 5 ? 0.14 : 0.34, sy: i % 5 ? 0.14 : 0.34, color, life: rand(0.8, 1.25), blink: i % 3 ? 0 : 14 });
    }
    add({ group: 'item', shape: P.GLOW, x, y: 1.1, z, sx: 1.1, sy: 1.1, color: 0xfff0d0, alpha: 0.5, life: 0.35 });
    add({ group: 'item', shape: P.RING, x, y: 0.1, z, sx: 0.3, sy: 0.3, grow: 3.4, color, alpha: 0.45, life: 0.8 });
  }
  function rocketsUpdate(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      if (r.wait > 0) { r.wait -= dt; continue; }
      if (r.day) { balloon(r.x, r.z); rockets.splice(i, 1); continue; }
      r.k += dt / 0.55;
      const e = 1 - (1 - Math.min(1, r.k)) ** 2, x = r.x0 + (r.x - r.x0) * e, z = r.z0 + (r.z - r.z0) * e;
      add({ group: 'item', shape: P.GLOW, x, y: 1.2, z, sx: 0.24, sy: 0.24, color: 0xffd890, life: 0.12 });
      add({ group: 'item', shape: P.GLOW, x: x + rand(-0.05, 0.05), y: 1.1, z: z + 0.1, vz: 0.5, vx: rand(-0.2, 0.2), sx: 0.09, sy: 0.09, color: 0xff8030, alpha: 0.8, life: 0.35 });
      if (r.k >= 1) { burstAt(r.x, r.z, r.color); rockets.splice(i, 1); }
    }
  }

  function start(it) {
    t = 0; acc = 0;
    const { id, x, z } = it;
    if (id === 'esa') { pellets(x, z, 46, 1.25); splash(x, z, 0.2); }
    else if (id === 'nioi') { scent(x, z); ripple(x, z, 0.5); }
    else if (id === 'yobi') { chime(x, z); moonPath(x, z); }
    else if (id === 'hanabi') { launch(x, z, 0, pick(FW)); launch(x - 1.9, z - 2.2, 0.4, pick(FW)); launch(x + 1.8, z - 1.4, 0.75, pick(FW)); }
    else if (id === 'dekapoi') { gold(x, z, 34, 1.9); for (let i = 0; i < 2; i++) add({ group: 'item', shape: P.RING, x, y: 0.6, z, delay: i * 0.14, sx: 1.0, sy: 1.0, grow: 3.2, color: 0xffd060, alpha: 0.6, life: 0.7 }); }
  }
  function during(it, dt) {
    t += dt; acc -= dt;
    const { id, x, z } = it;
    if (acc > 0) return;
    if (id === 'esa') { acc = 1.1; pellets(x, z, 7, 1.0); }                // こぼれ餌
    else if (id === 'nioi') { acc = 0.75; scent(x, z); ripple(x, z, 0.15); }
    else if (id === 'yobi') { acc = 1.6; chime(x, z); if (t < 7) moonPath(x, z); }
    else if (id === 'hanabi') { acc = 1.15; launch(rand(-2.6, 2.6), rand(-4.2, 2.6), 0, pick(FW)); }
    else acc = 1;
  }

  return {
    setItem(it) {
      const id = it?.id ?? null;
      if (id && (!cur || cur.id !== id)) start(it);
      cur = it ? { id: it.id, x: it.x, z: it.z } : null;
    },
    update(dt) {
      if (cur) during(cur, dt);
      rocketsUpdate(dt);
    },
    /** ポイの水の跡。kind: ポイの id、wet: 水の中か */
    trail(dt, kind, x, z, speed, wet) {
      const moved = Math.hypot(x - lastX, z - lastZ); lastX = x; lastZ = z;
      if (kind === 'momo' || moved > 1.5) return;
      trailAcc += moved * (wet ? 1 : 0.35) + (kind === 'hotaru' || kind === 'kitsune' ? dt * 0.8 : 0);
      const step = { take: 0.55, ai: 0.14, suzu: 0.28, hotaru: 0.22, oban: 0.22, kitsune: 0.3, niji: 0.18 }[kind];
      if (!step) return;
      let n = 0;
      while (trailAcc > step && n++ < 4) {
        trailAcc -= step;
        const px = x + rand(-0.75, 0.75), pz = z + rand(-0.75, 0.75);
        const base = { group: 'trail', x: px, y: 0.04, z: pz };
        if (kind === 'take') add({ ...base, shape: P.SASA, sx: 0.07, sy: 0.20, rot: rand(0, 6.28), vr: rand(-1.2, 1.2), vx: rand(-0.2, 0.2), vz: rand(-0.2, 0.2), color: pick([0x4a9a20, 0x78b830]), drag: 0.6, life: rand(1.0, 1.8) });
        else if (kind === 'ai') add({ ...base, x: x + rand(-0.35, 0.35), z: z + rand(-0.35, 0.35), shape: P.BLOT, sx: 0.22, sy: 0.22, grow: 0.30, color: pick([0x0c2a80, 0x14409c, 0x081c5c]), alpha: 0.42, life: rand(0.9, 1.5) });
        else if (kind === 'suzu') add({ ...base, shape: P.STAR, y: 0.3, sx: rand(0.16, 0.3), sy: rand(0.16, 0.3), color: 0xffd860, blink: rand(8, 14), life: rand(0.5, 0.9) });
        else if (kind === 'hotaru') add({ ...base, shape: P.GLOW, y: 0.15, sx: rand(0.09, 0.15), sy: rand(0.09, 0.15), color: 0xb8ff40, vx: rand(-0.15, 0.15), vz: rand(-0.3, 0.05), sway: 0.25, blink: rand(2, 5), life: rand(1.4, 2.6) });
        else if (kind === 'oban') add({ ...base, shape: P.CONFETTI, y: 0.2, sx: 0.045, sy: 0.033, rot: rand(0, 6.28), vr: rand(-6, 6), color: pick([0xffc830, 0xffe070, 0xd83818]), vx: rand(-0.3, 0.3), vz: rand(-0.3, 0.3), drag: 1.5, life: rand(0.6, 1.1) });
        else if (kind === 'kitsune') add({ ...base, shape: P.GLOW, y: 0.2, sx: rand(0.14, 0.24), sy: rand(0.2, 0.34), color: pick([0x2878ff, 0x40b0ff]), vz: rand(-0.6, -0.25), vx: rand(-0.12, 0.12), sway: 0.08, grow: -0.12, alpha: 0.85, life: rand(0.5, 0.9) });
        else if (kind === 'niji') { hue += 0.09; add({ ...base, shape: P.GLOW, sx: 0.16, sy: 0.16, color: [0xff4060, 0xffa020, 0xffe830, 0x40e070, 0x30a0ff, 0xa060ff][((hue * 6) | 0) % 6], vx: rand(-0.1, 0.1), vz: rand(-0.1, 0.1), alpha: 0.7, life: rand(0.6, 1.1) }); }
      }
    },
    clear() { cur = null; rockets = []; particles.clear('item'); particles.clear('trail'); },
  };
}
