// 小さな演出: 桶へ飛ぶ・紙が破れる・金の粉・「あと少し」の軌跡
import * as THREE from '../../vendor/three.min.js';
import { P } from './particles.js';

export const BOWL = { x: -2.55, y: 0.3, z: 8.55 };
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (u) => u * u * (3 - 2 * u);

export function createActions({ creatures, above, poi, particles, drops, splash, ripple, remove }) {
  const flying = [];
  const fx = {
    /** 飛んでいる途中のものを忘れる(外すのは呼ぶ側) */
    clear() { flying.length = 0; },
    /** すくった生き物がポイの上で跳ねて、手前の桶へ弧を描いて飛ぶ。着いたら舞台から外して onLand(c)。飛ぶ間、呼ぶ側は動かさない */
    flyToBowl(c, { delay = 0, onLand } = {}) {
      const m = creatures.get(c);
      if (m) m.flying = true;
      flying.push({ c, t: -delay, onLand, from: null, h: c.group.rotation.y, s: c.group.scale.x });
    },
    splash(x, z, { power = 0.6, color } = {}) { splash(x, z, power, color); },
    tear(x, z) {
      for (let i = 0; i < 22; i++) {
        const a = rand(0, 6.28), v = rand(0.6, 2.8), s = rand(0.06, 0.20);
        particles.add({ shape: P.SHARD, x: x + Math.cos(a) * 0.4, y: 0.2, z: z + Math.sin(a) * 0.4, vx: Math.cos(a) * v, vy: rand(0.5, 2), vz: Math.sin(a) * v, gravity: 6, drag: 1.6, sx: s, sy: s * rand(0.6, 1.3), rot: rand(0, 6.28), vr: rand(-6, 6), color: 0xf2ecda, life: rand(1.1, 1.9) });
      }
      splash(x, z, 0.45);
    },
    gold(x, z, n = 18, spread = 0.9) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * spread, s = rand(0.08, 0.24);
        particles.add({ shape: i % 3 ? P.GLOW : P.STAR, x: x + Math.cos(a) * r, y: rand(0.05, 0.6), z: z + Math.sin(a) * r, vx: Math.cos(a) * 0.3, vy: rand(0.1, 0.7), vz: Math.sin(a) * 0.3, drag: 1, sx: i % 3 ? s * 0.6 : s, sy: i % 3 ? s * 0.6 : s, color: 0xffc848, blink: rand(6, 14), life: rand(0.6, 1.4) });
      }
    },
    /** from → to(途中の点は points で渡してもよい)を、光の点が追いかける */
    nearMiss(points) {
      const pts = points.map((p) => new THREE.Vector3(p.x, 0.12, p.z));
      if (pts.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(pts), n = 16, q = new THREE.Vector3();
      for (let i = 0; i <= n; i++) {
        curve.getPoint(i / n, q);
        const s = 0.09 + 0.20 * (i / n);
        particles.add({ shape: i === n ? P.STAR : P.GLOW, x: q.x, y: 0.12, z: q.z, sx: i === n ? 0.55 : s, sy: i === n ? 0.55 : s, color: 0x9fe8ff, alpha: 0.45 + 0.55 * (i / n), delay: i * 0.022, life: 0.75 });
      }
      ripple(pts[pts.length - 1].x, pts[pts.length - 1].z, 0.6);
    },
  };
  function update(dt) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], g = f.c.group;
      f.t += dt;
      if (f.t < 0) continue;
      if (!f.from) {
        const s = poi.state, near = Math.hypot(g.position.x - s.x, g.position.z - s.z) < 2;
        f.from = g.position.clone(); f.on = new THREE.Vector3(near ? s.x + (f.from.x - s.x) * 0.45 : f.from.x, 0.35, near ? s.z + (f.from.z - s.z) * 0.45 : f.from.z);
        above.add(g); if (f.c.shadow) f.c.shadow.visible = false;
        splash(f.from.x, f.from.z, 0.3);
      }
      const hop = 0.45, fly = 0.65;
      if (f.t < hop) {                    // ポイの上でぴちっと跳ねる
        g.position.lerpVectors(f.from, f.on, ease(Math.min(1, f.t / 0.15)));
        g.position.y += Math.abs(Math.sin(f.t * 16)) * 0.25;
        g.rotation.y = f.h + Math.sin(f.t * 34) * 0.55;
        g.rotation.z = Math.sin(f.t * 27) * 0.5;
        g.scale.setScalar(f.s * (1.12 + 0.06 * Math.sin(f.t * 34)));
      } else {
        const u = Math.min(1, (f.t - hop) / fly), e = ease(u), arc = Math.sin(Math.PI * u);
        g.position.lerpVectors(f.on, new THREE.Vector3(BOWL.x + 0.1, 0.45, BOWL.z), e);
        g.position.x -= arc * 1.1; g.position.y += arc * 2.6;
        g.rotation.y = f.h + e * 7.0; g.rotation.z = Math.sin(f.t * 22) * 0.35;
        g.scale.setScalar(f.s * (1.12 + arc * 0.55 - e * 0.55));
      }
      f.c.update(dt, { speed: 3.5, turn: Math.sin(f.t * 30) * 5, alert: 1 });
      if (f.t >= hop + fly) {
        flying.splice(i, 1);
        drops.burst(BOWL.x, BOWL.z, 0.35, 0.35, null, 0.35);
        g.rotation.z = 0; g.scale.setScalar(f.s); if (f.c.shadow) f.c.shadow.visible = true;
        remove(f.c);
        f.onLand?.(f.c);
      }
    }
  }
  return { fx, update };
}
