// 泳ぎの AI(操舵)。h は体の向き。実際に進む向きは mh = h + off
// (ふつうは off=0、かにの横歩きは ±π/2、ざりがにの後ろはねは π)。どちらもなめらかにしか変わらない。
import { T } from './tuning.js';
import { SPECIES } from './species.js';
import { clamp, wrapAngle, hyp } from './rng.js';
import { formTarget } from './venues.js';

export function makeFish(id, kind, rng, at = {}) {
  const sp = SPECIES[kind];
  const h = at.h ?? rng.range(-Math.PI, Math.PI);
  const off = sp.style === 'crab' ? rng.sign() * Math.PI / 2 : 0;
  return {
    id, kind, seed: rng.int(1, 2147483646), size: Math.round(rng.range(0.85, 1.2) * 100) / 100,
    iro: rng() < 0.03,
    x: clamp(at.x ?? rng.range(-3, 3), -T.INNER.x, T.INNER.x),
    z: clamp(at.z ?? rng.range(-5, 5), -T.INNER.z, T.INNER.z),
    y: sp.y + (sp.style === 'crab' || sp.style === 'zari' ? 0 : rng.range(-0.12, 0.12)),
    h, off, mh: h + off, speed: at.speed ?? sp.speed * 0.6, turn: 0, alert: 0, mode: 'swim', vx: 0, vz: 0,
    wander: h + off, timer: rng.range(0, 1.2), beatT: rng.range(0, 1.5), target: sp.speed,
    fleeT: 0, fleeN: 0, fleeAge: 0, tiredT: 0, form: at.form || null, formT: 0, formLife: rng.range(11, 16),
    leave: null, gid: at.gid ?? null, baseY: sp.y, age: 0,
  };
}

// ポイの見えやすさ: 前 1、横 0.7、後ろ 0.25。出目金は横がよく見えて後ろは見えない
export function visibility(c, px, pz) {
  const a = Math.abs(wrapAngle(Math.atan2(px - c.x, pz - c.z) - c.h));
  if (SPECIES[c.kind].side) return a < 0.6 ? 0.6 : a < 2.2 ? 1.0 : 0.08;
  return a < 0.9 ? 1.0 : a < 2.2 ? 0.7 : 0.25;
}

export function startle(c, amount, fromX, fromZ) {
  const sp = SPECIES[c.kind];
  const k = c.tiredT > 0 ? T.alert.tiredScale : 1;
  c.alert = clamp(c.alert + amount * sp.wary * k, 0, 1);
  c.scareX = fromX; c.scareZ = fromZ;
}

function senseAlert(c, dt, ctx) {
  const A = T.alert, sp = SPECIES[c.kind];
  let gain = 0, near = false;
  for (const p of ctx.pois) {
    if (!p.inWater) continue;
    const d = hyp(p.x - c.x, p.z - c.z);
    if (d < A.lingerRange) near = true;
    if (d >= A.range) continue;
    const vis = visibility(c, p.x, p.z), prox = 1 - d / A.range;
    let g = A.speedGain * Math.max(0, Math.min(8, p.speed) - A.calmSpeed) * prox;
    if (d < A.lingerRange) g += A.linger;
    g *= vis * p.scale;
    if (g > 0.02) { gain += g; c.scareX = p.x; c.scareZ = p.z; }
  }
  if (ctx.moonShy && c.kind === 'tsuki') gain *= T.moon.lastWary;
  gain *= sp.wary * ctx.wary * (c.tiredT > 0 ? A.tiredScale : 1) * (c.hidden ? 0.6 : 1);
  c.alert = clamp(c.alert + gain * dt - (near ? 0 : A.decay * dt), 0, 1);
}

function startFlee(c, ctx) {
  const sp = SPECIES[c.kind], rng = ctx.rng;
  c.fleeT = rng.range(T.alert.fleeTime[0], T.alert.fleeTime[1]);
  c.fleeAge = 0; c.fleeN++; c.mode = 'flee'; c.form = null;
  c.wander = Math.atan2(c.x - (c.scareX ?? 0), c.z - (c.scareZ ?? 0)) + rng.range(-0.5, 0.5);
  if (sp.style === 'zari') { c.off = Math.PI; c.mh = c.h + Math.PI; c.mode = 'back'; c.speed = 2.6; c.wander = c.mh; }
  if (sp.style === 'frog') { c.jumpT = 0; }
}

function endFlee(c) {
  if (SPECIES[c.kind].style === 'zari') { c.off = 0; c.mh = c.h; c.speed = 0; c.wander = c.mh; }
  c.mode = 'swim'; c.alert = Math.min(c.alert, 0.35);
  if (c.fleeN >= T.alert.tiredAfter) { c.fleeN = 0; c.tiredT = T.alert.tiredTime; }
}

export function updateFish(c, dt, ctx) {
  const sp = SPECIES[c.kind], rng = ctx.rng;
  c.age += dt; c.timer -= dt; c.beatT -= dt; c.fleeAge += dt;
  if (c.tiredT > 0) c.tiredT -= dt;
  if (c.fleeN && c.fleeAge > 6 && c.fleeT <= 0) c.fleeN = 0;
  senseAlert(c, dt, ctx);
  if (c.fleeT > 0) {
    c.fleeT -= dt;
    if (c.fleeT <= 0) endFlee(c);
  } else if (c.alert >= T.alert.flee) startFlee(c, ctx);

  const fleeing = c.fleeT > 0;
  let dx = 0, dz = 0, want = sp.speed * 0.7, maxTurn = sp.turn, accel = sp.accel;
  const dirOf = (a, w = 1) => { dx += Math.sin(a) * w; dz += Math.cos(a) * w; };

  if (c.leave) {                                   // 場の切りかわり: 近い端から出ていく
    dirOf(c.leave.a); want = Math.max(4.5, sp.speed * 2); accel = 14; maxTurn = Math.max(3.5, sp.turn); c.mode = 'leave';
  } else if (fleeing) {
    dirOf(c.wander);
    want = sp.style === 'idle' ? sp.speed * 2.0 : sp.style === 'zari' ? 2.4 : sp.speed * (sp.style === 'straight' ? 2.1 : 1.75);
    if (sp.style === 'crab') want = sp.speed * 1.9;
    maxTurn = Math.min(9, sp.turn * 2); accel = sp.accel * 3;
  } else if (ctx.gather && !c.kogani) {            // かえるの合唱: 拍で集まる
    const g = ctx.gather, gx = g.x + Math.sin(c.seed) * 0.7, gz = g.z + Math.cos(c.seed * 1.7) * 0.7;
    const d = hyp(gx - c.x, gz - c.z);
    dirOf(Math.atan2(gx - c.x, gz - c.z));
    want = Math.min(d * 2, g.pulse < 0.25 ? 2.8 : 0.5); accel = 9; maxTurn = 6; c.mode = 'swim';
  } else if (c.form) {
    c.formT += dt;
    const t = formTarget(c.form, c.formT);
    const d = hyp(t.x - c.x, t.z - c.z);
    dirOf(Math.atan2(t.x - c.x, t.z - c.z));
    want = clamp(c.form.v + (d - 0.35) * 1.6, 0.2, Math.max(c.form.v * 1.6, sp.speed));
    maxTurn = Math.max(3.5, sp.turn); c.mode = 'form';
    if (c.formT > c.formLife) { c.form = null; c.wander = c.mh; }
  } else {
    switch (sp.style) {
      case 'kick':                                 // ひと蹴り → すーっと → ときどき休む
        if (c.timer <= 0) {
          c.timer = rng.range(0.8, 2.0);
          if (rng() < 0.16) { c.target = 0.12; c.mode = 'rest'; } else { c.target = sp.speed * 1.25; c.mode = 'dash'; c.kickT = 0.4; }
          c.wander += rng.range(-1.0, 1.0);
        }
        if (c.mode === 'dash') { c.kickT -= dt; if (c.kickT <= 0) c.mode = 'glide'; }
        if (c.mode === 'glide') c.target = Math.max(sp.speed * 0.45, c.target - sp.speed * 0.6 * dt);
        want = c.target; break;
      case 'idle':
        if (c.timer <= 0) {
          c.timer = rng.range(1.2, 3.5); c.mode = rng() < 0.35 ? 'rest' : 'swim';
          c.wander += rng.range(-0.8, 0.8);
        }
        want = c.mode === 'rest' ? 0.08 : sp.speed; break;
      case 'straight':
        if (c.timer <= 0) { c.timer = rng.range(2, 4); c.wander += rng.range(-0.5, 0.5); }
        c.mode = 'swim'; want = sp.speed * 0.8; break;
      case 'dart':                                 // はぜ: 止まって走る
        if (c.timer <= 0) {
          if (c.mode === 'dash') { c.mode = 'rest'; c.timer = rng.range(0.9, 2.4); }
          else { c.mode = 'dash'; c.timer = rng.range(0.3, 0.7); c.wander += rng.range(-1.6, 1.6); }
        }
        want = c.mode === 'dash' ? sp.speed : 0; break;
      case 'school': {
        const g = ctx.groups.get(c.gid);
        if (g) { dirOf(Math.atan2(g.x - c.x, g.z - c.z), clamp(hyp(g.x - c.x, g.z - c.z) - 0.3, 0, 1.2)); c.wander = g.h; }
        c.mode = 'swim'; want = sp.speed * (g && g.kick > 0 ? 0.9 : 0.45); break;
      }
      case 'crab':
        if (c.timer <= 0) {
          c.timer = rng.range(0.8, 2.2);
          const r = rng();
          if (r < 0.25) c.mode = 'rest';
          else { c.mode = 'walk'; if (r > 0.7) c.wander += Math.PI; else c.wander += rng.range(-0.7, 0.7); }
        }
        want = c.mode === 'rest' ? 0 : sp.speed * 0.7; break;
      case 'zari':
        if (c.timer <= 0) { c.timer = rng.range(1, 3); c.mode = rng() < 0.4 ? 'rest' : 'walk'; c.wander += rng.range(-0.9, 0.9); }
        want = c.mode === 'rest' ? 0 : sp.speed * 0.45; break;
      case 'frog':
        if (c.jumpT == null && c.timer <= 0) { c.jumpT = 0; c.wander += rng.range(-1.4, 1.4); }
        want = c.jumpT != null ? sp.speed : 0; if (c.jumpT == null) c.mode = 'rest'; break;
    }
    dirOf(c.wander);
    if (sp.school === 'loose') {                    // ゆるい群れ
      let cx = 0, cz = 0, ax = 0, az = 0, n = 0;
      for (const o of ctx.creatures) {
        if (o === c || o.kind !== c.kind) continue;
        const d = hyp(o.x - c.x, o.z - c.z);
        if (d < 2.6) { cx += o.x; cz += o.z; ax += Math.sin(o.mh); az += Math.cos(o.mh); n++; }
      }
      if (n) {
        const d = hyp(cx / n - c.x, cz / n - c.z);
        if (d > 0.9) dirOf(Math.atan2(cx / n - c.x, cz / n - c.z), 0.25);
        dx += ax / n * 0.25; dz += az / n * 0.25;
      }
    }
    for (const l of ctx.leaves) {                   // 葉の下にかくれる
      const d = hyp(l.x - c.x, l.z - c.z);
      if (d < 3 && d > l.r * 0.5 && (c.seed & 1)) dirOf(Math.atan2(l.x - c.x, l.z - c.z), 0.35);
      if (d < l.r * 0.8) want *= 0.7;
    }
  }

  if (ctx.moonShy && c.kind === 'tsuki' && !c.leave) want *= T.moon.lastSpeed;
  // 重なりすぎないように少しだけ離れる(2〜3 匹の重なりは残す)
  if (!c.form && !sp.small && !c.kogani) {
    for (const o of ctx.creatures) {
      if (o === c || o.kogani) continue;
      const ex = c.x - o.x, ez = c.z - o.z, d2 = ex * ex + ez * ez;
      if (d2 < 0.2 && d2 > 1e-4) { const d = Math.sqrt(d2); dx += ex / d * (0.45 - d); dz += ez / d * (0.45 - d); }
    }
  }
  // 端では早めに曲がる
  if (!c.leave) {
    const look = Math.max(0.7, c.speed * 0.8);
    const lx = c.x + Math.sin(c.mh) * look, lz = c.z + Math.cos(c.mh) * look;
    const wx = T.INNER.x - 0.55, wz = T.INNER.z - 0.7;
    let px = 0, pz = 0;
    if (Math.abs(lx) > wx) px = -Math.sign(lx) * (0.8 + (Math.abs(lx) - wx) * 2);
    if (Math.abs(lz) > wz) pz = -Math.sign(lz) * (0.8 + (Math.abs(lz) - wz) * 2);
    if (px || pz) {
      dx += px; dz += pz;
      if (!fleeing) c.wander = Math.atan2(px || Math.sin(c.wander), pz || Math.cos(c.wander));
      else c.wander += wrapAngle(Math.atan2(px || Math.sin(c.wander), pz || Math.cos(c.wander)) - c.wander) * Math.min(1, dt * 5);
      maxTurn = Math.max(maxTurn, 3);
    }
  }
  for (const s of ctx.stones) {
    const lx = c.x + Math.sin(c.mh) * 0.5, lz = c.z + Math.cos(c.mh) * 0.5, d = hyp(lx - s.x, lz - s.z);
    if (d < s.r + 0.3 && d > 1e-3) { dx += (lx - s.x) / d * 1.6; dz += (lz - s.z) / d * 1.6; maxTurn = Math.max(maxTurn, 3); }
  }

  // 曲がる速さと、その変化に上限
  let diff = 0;
  if (dx * dx + dz * dz > 1e-6) diff = wrapAngle(Math.atan2(dx, dz) - c.mh);
  const wantTurn = clamp(diff * 4, -maxTurn, maxTurn), maxDT = maxTurn * 8 * dt;
  c.turn += clamp(wantTurn - c.turn, -maxDT, maxDT);
  c.turn = clamp(c.turn, -10, 10);
  c.mh = wrapAngle(c.mh + c.turn * dt);
  c.h = wrapAngle(c.mh - c.off);
  c.speed += clamp(want - c.speed, -accel * dt, accel * dt);
  c.speed = Math.max(0, c.speed);

  if (sp.style === 'frog') {
    if (c.jumpT != null) {
      c.jumpT += dt; const u = c.jumpT / 0.6;
      c.y = c.baseY + Math.sin(Math.PI * Math.min(1, u)) * 0.8; c.mode = 'jump';
      if (u >= 1) { c.jumpT = null; c.y = c.baseY; c.timer = rng.range(1.0, 2.6); c.mode = 'rest'; }
    }
  }

  const ox = c.x, oz = c.z;
  const flow = c.leave ? { x: 0, z: 0 } : ctx.flowAt(c);
  const drift = sp.y < -1.6 ? 0.2 : 0.55;           // 流れは底の生き物には弱い
  c.x += (Math.sin(c.mh) * c.speed + flow.x * drift) * dt;
  c.z += (Math.cos(c.mh) * c.speed + flow.z * drift) * dt;
  c.x = clamp(c.x, -T.INNER.x, T.INNER.x);
  c.z = clamp(c.z, -T.INNER.z, T.INNER.z);
  c.vx = (c.x - ox) / dt; c.vz = (c.z - oz) / dt;
  c.hidden = ctx.leaves.some((l) => hyp(l.x - c.x, l.z - c.z) < l.r);
}




export function updateGroups(groups, dt, rng, creatures, flow = { x: 0, z: 0 }) {
  const sum = new Map();
  for (const c of creatures) if (c.gid != null) {
    const s = sum.get(c.gid) || { x: 0, z: 0, n: 0 }; s.x += c.x; s.z += c.z; s.n++; sum.set(c.gid, s);
  }
  for (const [id, g] of groups) {
    const s = sum.get(id);
    if (!s) { groups.delete(id); continue; }
    g.x = s.x / s.n; g.z = s.z / s.n; g.timer -= dt; g.kick -= dt;
    if (g.timer <= 0) { g.timer = rng.range(1.4, 3); g.h = wrapAngle(g.h + rng.range(-2, 2)); g.kick = 0.6; }
    if (Math.abs(g.x) > 2.3 || Math.abs(g.z) > 4.6) g.h = Math.atan2(-g.x, -g.z);
    g.x += Math.sin(g.h) * 0.6 + flow.x * 0.2; g.z += Math.cos(g.h) * 0.6;
  }
}
