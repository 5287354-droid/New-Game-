// 泳ぎの AI(操舵)。h は体の向き。実際に進む向きは mh = h + off
// (ふつうは off=0、かにの横歩きは ±π/2、ざりがにの後ろはねは π)。どちらもなめらかにしか変わらない。
import { T } from './tuning.js';
import { SPECIES, isMoon } from './species.js';
import { clamp, wrapAngle, hyp } from './rng.js';
import { formTarget } from './venues.js';
import { seen } from './scoop.js';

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
    on: false, ride: 0, settle: 1, alarm: 0, fromBack: false, sideT: 0, avoid: null,
    h, off, mh: h + off, speed: at.speed ?? sp.speed * 0.6, turn: 0, alert: 0, mode: 'swim', vx: 0, vz: 0,
    wander: h + off, timer: rng.range(0, 1.2), beatT: rng.range(0, 1.5), target: sp.speed,
    fleeT: 0, fleeN: 0, fleeAge: 0, tiredT: 0, since: null, form: at.form || null, formT: 0, formLife: rng.range(11, 16),
    leave: null, gid: at.gid ?? null, baseY: sp.y, age: 0,
  };
}

// ポイが見える向きか(前と横は見える。後ろの blind 度は見えない)
export function canSee(c, px, pz) {
  const q = seen(c);
  const a = Math.abs(wrapAngle(Math.atan2(px - q.x, pz - q.z) - c.h));
  return a <= Math.PI - (SPECIES[c.kind].blind * Math.PI / 180) / 2;
}

export function startle(c, amount, fromX, fromZ) {
  const k = c.tiredT > 0 ? T.alert.tired : 1;
  c.alert = clamp(c.alert + amount * SPECIES[c.kind].wary * k, 0, 1);
  c.scareX = fromX; c.scareZ = fromZ;
}

// 身をひるがえして蹴り出す。かに・かめは逃げずに横へずれる
export function bolt(c, rng, dir) {
  const sp = SPECIES[c.kind], A = T.alert;
  c.on = false; c.alarm = 0;
  if (c.kind === 'kani' && !c.kogani) return;            // かには自分で走る(scuttle)
  if (!sp.flees) { c.sideT = 0.6; c.sideDir = dir; c.alert = Math.min(c.alert, 0.4); return; }
  const dull = c.tiredT > 0;                     // 1 回逃げた後は、鈍い
  c.fleeT = A.flee_ * rng.range(0.85, 1.15) * (dull ? 0.75 : 1); c.fleeAge = 0; c.form = null; c.mode = 'flee';
  c.burst = clamp(sp.speed * A.burstRate, A.burst, A.burstMax) * (dull ? A.dullBurst : 1);
  c.appr = null;
  c.wander = dir + rng.range(-0.3, 0.3); c.alert = 0.9;
  if (sp.style === 'zari') { c.off = Math.PI; c.mh = c.h + Math.PI; c.mode = 'back'; c.speed = 2.6; c.wander = c.mh; }
  if (sp.style === 'frog') c.jumpT = 0;
}

function endFlee(c) {
  if (SPECIES[c.kind].style === 'zari') { c.off = 0; c.mh = c.h; c.speed = 0; c.wander = c.mh; }
  c.mode = 'swim'; c.alert = Math.min(c.alert, 0.3); c.tiredT = T.alert.tiredTime;
  if (c.to) { c.to = null; c.mode = 'hide'; c.timer = T.crab.tired; c.tiredT = T.crab.tired; c.speed = 0; }
}

// 提灯ガニ: 横へ素早く走って、石や縁のかげで止まる。走った後しばらくは鈍い(追いつめれば取れる)
function scuttle(c, rng, p, ctx) {
  const K = T.crab, spots = [{ x: -3.35, z: -4 }, { x: 3.35, z: -4 }, { x: -3.35, z: 4 }, { x: 3.35, z: 4 }, { x: -3.35, z: 0 }, { x: 3.35, z: 0 }, { x: 0, z: -5.8 }];
  for (const s of ctx.stones) { const d = hyp(s.x - p.x, s.z - p.z) || 1; spots.push({ x: s.x + (s.x - p.x) / d * (s.r + 0.4), z: s.z + (s.z - p.z) / d * (s.r + 0.4) }); }
  let best = null, bs = -1e9;
  for (const o of spots) {
    const far = hyp(o.x - p.x, o.z - p.z), run = hyp(o.x - c.x, o.z - c.z);
    if (run < 1.2) continue;
    const s = Math.min(far, 5) - run * 0.5 + rng() * 1.5;
    if (s > bs) { bs = s; best = o; }
  }
  c.to = best; c.on = false; c.alarm = 0; c.fleeAge = 0; c.form = null; c.mode = 'flee';
  c.fleeT = Math.min(K.time, hyp(best.x - c.x, best.z - c.z) / K.speed);
  c.burst = K.speed; c.wander = Math.atan2(best.x - c.x, best.z - c.z);
}

// この生き物の、いまの警戒のゆるさ
function easeOf(c, ctx) {
  let k = 1;
  if (ctx.first || c.kogani || c.sawagi) k *= T.alert.loose;
  if (c.tiredT > 0) k *= T.alert.tired;
  if (c.hidden) k *= 0.8;
  if (isMoon(c.kind) && !ctx.moonShy) k *= ctx.calmMoon ? T.moon.firstEase : T.moon.ease;
  return k;
}

// ポイの感じ方(設計 18 章)
function sense(c, dt, ctx) {
  const A = T.alert, sp = SPECIES[c.kind], rng = ctx.rng, q = seen(c);
  const ease = easeOf(c, ctx), moon = ctx.moonShy && isMoon(c.kind) ? T.moon.lastWary : 1;
  let calm = true;
  c.avoid = null;
  for (const p of ctx.pois) {
    if (!p.inWater) { if (p.main && !p.lifting) { c.on = false; c.appr = null; } continue; }
    const R = p.r ?? T.poi.R, dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz), e = d - R;
    const vx = p.vx || 0, vz = p.vz || 0;
    const rel = hyp((c.vx || 0) - vx, (c.vz || 0) - vz);
    const lat = A.lat * sp.lat / Math.sqrt(ease) / moon / (p.sneak ?? 1);
    const face = p.main ? Math.abs(wrapAngle(Math.atan2(p.x - q.x, p.z - q.z) - c.h)) : 0;
    if (c.kind === 'kani' && !c.kogani && c.fleeT <= 0 && c.tiredT <= 0 && !c.on && e < T.crab.react * (p.main ? 1 : A.rival)) { scuttle(c, rng, p, ctx); calm = false; continue; }
    if (p.main) {
      // 寄せ始めの向き: 輪がまだ遠かった時に、ポイが魚のどちら側にいたか
      if (!c.on && (c.appr == null || e > 1.2)) c.appr = face;
    }
    if (p.main && !p.sinking && !c.on && d < R * A.onIn && c.fleeT <= 0 && c.y < 0.15) {
      c.on = true; c.ride = 0; c.alarm = 0;
      c.settle = rng.range(A.ride[0], A.ride[1]) * sp.ride / Math.sqrt(ease);
      c.fromBack = (p.travel ?? 9) >= A.ushiroTravel
        && ((c.appr > A.ushiroStart && face > A.ushiroBoard) || face > A.ushiroBehind);
    }
    if (p.main && c.on) {                          // 紙の上: はじめは落ち着いている
      if (d > R * A.onOut) c.on = false;
      else {
        c.ride += dt * (rel < A.together ? A.togetherRate : 1) * moon;
        const jerk = hyp(vx, vz) > lat && rel > lat * 2.2;
        if (sp.flees && !c.feeding && (c.ride >= c.settle || jerk)) bolt(c, rng, c.h);
        calm = c.ride < c.settle * 0.65;
        continue;
      }
    }
    if (c.fleeT > 0 || c.feeding) continue;
    const len = sp.len * c.size;
    let react = len * A.notice * sp.notice * ease * ctx.wary * moon * (p.main ? p.sneak ?? 1 : A.rival);
    const ang = Math.abs(wrapAngle(Math.atan2(p.x - q.x, p.z - q.z) - c.h));
    if (sp.side) react *= ang < 0.6 ? 0.55 : 1.2;   // 出目金: 前が見えにくく横が広い
    const visible = ang <= Math.PI - (sp.blind * Math.PI / 180) / 2;
    const toward = d > 1e-3 ? (vx * dx + vz * dz) / d : 0;
    // 寄ってくる: 前からは少しでも。横(斜め後ろ)からは、速さの差があるときだけ
    const closing = d > 1e-3 ? ((vx - (c.vx || 0)) * dx + (vz - (c.vz || 0)) * dz) / d : 0;
    const need = ang < 1.6 ? A.approach : lat * 0.85;
    if (visible) {
      if (e < react * 2) {                          // 落ち着きをなくす(ひれを張る)
        calm = false;
        c.alert = Math.max(c.alert, Math.min(0.62, (react * 2 - e) / react * 0.62));
        c.scareX = p.x; c.scareZ = p.z;
      }
      const lead = 1 + Math.min(1.2, Math.max(0, closing - 1) * 0.3);   // 速く迫る物には早めに気づく
      if (e < react * lead && toward > A.approach && closing > need) {
        c.alarm += dt;
        if (c.alarm * lead >= A.delay * sp.delay / Math.sqrt(ease) * (c.tiredT > 0 ? A.dullDelay : 1)) bolt(c, rng, Math.atan2(dx, dz));
      } else {
        c.alarm = Math.max(0, c.alarm - dt);
        if (e < react * 0.8) c.avoid = Math.atan2(dx, dz);   // 止まっているポイはよけて通る
      }
    } else if (hyp(vx, vz) > lat * 0.8 && rel > lat && e < Math.max(react, len * 0.5) * 1.8) {
      calm = false;                                  // 後ろ: 速さの差が大きいと、水の動きで気づく
      c.alert = clamp(c.alert + (rel - lat) * 2.2 * ease * sp.wary * dt + (A.decay * dt), 0, 1);
      c.scareX = p.x; c.scareZ = p.z;
    }
  }
  if (calm) c.alert = Math.max(0, c.alert - A.decay * dt);
  if (c.fleeT <= 0 && c.alert >= A.flee && !c.on) bolt(c, rng, Math.atan2(q.x - (c.scareX ?? 0), q.z - (c.scareZ ?? 0)));
}

export function updateFish(c, dt, ctx) {
  const sp = SPECIES[c.kind], rng = ctx.rng;
  c.age += dt; c.timer -= dt; c.beatT -= dt; c.fleeAge += dt;
  if (c.since != null) c.since += dt;
  if (c.sideT > 0) c.sideT -= dt;
  if (c.tiredT > 0) c.tiredT -= dt;
  if (c.fleeT > 0) {
    c.fleeT -= dt;
    if (c.fleeT <= 0) endFlee(c);
  }
  const b = ctx.bait;                              // 撒き餌: 集まって、食べるあいだは警戒しない
  c.feeding = !!(b && !c.leave && !c.kogani && sp.style !== 'crab' && hyp(b.x - c.x, b.z - c.z) < b.r);
  if (c.feeding) { c.fleeT = 0; c.alert = 0; if (c.mode === 'flee') c.mode = 'swim'; c.to = null; }
  if (!c.leave) sense(c, dt, ctx);
  if (!c.on && (c.mode === 'ride' || c.mode === 'fidget')) c.mode = 'swim';

  const fleeing = c.fleeT > 0;
  let dx = 0, dz = 0, want = sp.speed * 0.7, maxTurn = sp.turn, accel = sp.accel;
  const dirOf = (a, w = 1) => { dx += Math.sin(a) * w; dz += Math.cos(a) * w; };

  if (c.leave) {                                   // 場の切りかわり: 近い端から出ていく
    dirOf(c.leave.a); want = Math.max(4.5, sp.speed * 2); accel = 14; maxTurn = Math.max(3.5, sp.turn); c.mode = 'leave';
  } else if (fleeing && c.to) {                     // かにの横走り
    dirOf(Math.atan2(c.to.x - c.x, c.to.z - c.z)); want = T.crab.speed; accel = 30; maxTurn = 11;
    if (hyp(c.to.x - c.x, c.to.z - c.z) < 0.25) c.fleeT = 1e-9;
  } else if (fleeing) {                             // 蹴って、すーっと滑って、止まる
    dirOf(c.wander);
    if (c.fleeAge < T.alert.kick) { want = c.burst ?? T.alert.burst; accel = 22; maxTurn = 11; }
    else { want = 0.25; accel = T.alert.glide; maxTurn = sp.turn; }
  } else if (c.on) {                                // 紙の上: そのままゆっくり。そわそわしたら前へ
    c.mode = c.ride > c.settle * 0.65 ? 'fidget' : 'ride';
    c.wander = c.mh; dirOf(c.mh);
    want = Math.min(sp.style === 'crab' ? 0.6 : 1.1, sp.speed * 0.6) * (c.mode === 'fidget' ? 1.35 : 1);
  } else if (c.feeding) {
    const d = hyp(b.x - c.x, b.z - c.z);
    dirOf(Math.atan2(b.x - c.x, b.z - c.z));
    want = clamp((d - 0.35) * 1.4, 0.1, Math.max(1.6, sp.speed)); maxTurn = Math.max(4, sp.turn); accel = 6; c.mode = 'swim'; c.form = null;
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
          c.timer = rng.range(0.8, 2.2); if (c.fast) want = T.mikoshi.speed2;
          const r = rng();
          if (r < 0.25) c.mode = 'rest';
          else { c.mode = 'walk'; if (r > 0.7) c.wander += Math.PI; else c.wander += rng.range(-0.7, 0.7); }
        }
        want = c.mode === 'rest' || c.mode === 'hide' ? 0 : c.fast ? T.mikoshi.speed2 : sp.speed * 0.7; break;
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

  if (ctx.moonShy && isMoon(c.kind) && !c.leave) want *= T.moon.lastSpeed;
  if (c.tiredT > 0 && !c.leave && !c.to) want *= 0.55;
  if (!fleeing && !c.leave && !c.on) {
    if (c.sideT > 0) { dirOf(c.sideDir, 3); want = Math.max(want, sp.speed * 1.1); maxTurn = Math.max(maxTurn, 4); }
    else if (c.avoid != null) { dirOf(c.avoid, 3); maxTurn = Math.max(maxTurn, 4); }
  }
  // 重なりすぎないように少しだけ離れる(2〜3 匹の重なりは残す)
  if (!c.form && !sp.small && !c.kogani && !c.on) {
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
  const wantTurn = clamp(diff * (fleeing ? 10 : 4), -maxTurn, maxTurn), maxDT = maxTurn * (fleeing ? 20 : 8) * dt;
  c.turn += clamp(wantTurn - c.turn, -maxDT, maxDT);
  c.turn = clamp(c.turn, -11.5, 11.5);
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




// 重なって 1 匹に見えないように、近すぎる同士を必ず離す(向きは変えない)。
// 同じ種は 0.45(小魚は 0.2)、和金より大きい者どうしは種がちがっても 0.45
export function separate(creatures, dt) {
  const max = 1.6 * dt;
  for (let i = 0; i < creatures.length; i++) {
    const a = creatures[i], sa = SPECIES[a.kind];
    if (a.held) continue;
    for (let j = i + 1; j < creatures.length; j++) {
      const b = creatures[j];
      if (b.held) continue;
      let min = 0;
      if (a.kind === b.kind) min = sa.small ? T.sep.small : T.sep.min;
      else if (sa.len >= T.sep.bigLen && SPECIES[b.kind].len >= T.sep.bigLen) min = T.sep.min;
      if (!min) continue;
      let dx = b.x - a.x, dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-4) { dx = Math.sin(a.id); dz = Math.cos(a.id); d = 1; }
      const push = Math.min((min - d) / 2 + 0.002, a.fleeT > 0 || b.fleeT > 0 ? max * 2 : max);   // 逃げて突っ込む子は、強めに分ける
      const px = (dx / d) * push, pz = (dz / d) * push;
      a.x = clamp(a.x - px, -T.INNER.x, T.INNER.x); a.z = clamp(a.z - pz, -T.INNER.z, T.INNER.z);
      b.x = clamp(b.x + px, -T.INNER.x, T.INNER.x); b.z = clamp(b.z + pz, -T.INNER.z, T.INNER.z);
    }
  }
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
