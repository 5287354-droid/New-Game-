// 自動で遊ぶ手(測定とテスト用)。state を読み、input / scoop / cancel だけで遊ぶ。
import { T } from './tuning.js';
import { SPECIES } from './species.js';
import { survey, tearChance, creatureWeight, seen, seenAt, nushiDist } from './scoop.js';
import { makeRng, clamp, hyp } from './rng.js';

export const LEVELS = {
  // think: 次の 1 回まで、speed: 指の速さ、noise: ねらいの甘さ、patience: 水の中で待つ上限
  novice: { think: [3, 6], speed: 7, noise: 1.2, patience: [0.3, 1.6], look: 0, lead: 0.1, lag: 0.25, react: 0.3, smart: false, hold: false, beat: false },
  normal: { think: [3.5, 6], speed: 3.5, noise: 1.15, patience: [1, 3], look: 0.2, lead: 0.6, lag: 0.24, react: 0.36, smart: true, hold: false, beat: false },
  expert: { think: [2.8, 4.8], speed: 2.6, noise: 0.55, patience: [3, 6.5], look: 0.8, lead: 1.0, lag: 0.09, react: 0.2, smart: true, hold: true, beat: true },
};

export function makeBot(level = 'normal', seed = 7) {
  const L = typeof level === 'string' ? LEVELS[level] : level;
  const rng = makeRng(seed * 7919 + 13);
  let timer = rng.range(0.5, 2), target = null, wait = 0, limit = 2, nx = 0, nz = 0, fx = 0, fz = 0, ready = 0, goT = -1;

  // 画面で見えている位置をねらう(主は胴の中ほど)
  const look = (c, nushi) => (nushi ? seenAt(c.x + Math.sin(c.h) * 0.15, c.y, c.z + Math.cos(c.h) * 0.15) : seen(c));
  const valueOf = (c) => c.value ?? (SPECIES[c.kind].small ? SPECIES[c.kind].value / 3 : SPECIES[c.kind].value);

  function holdMoon(s) {
    return L.hold && s.moon === T.moon.need - 1 && s.moonT <= 0 && s.lanterns < 4 && !s.mikoshi && s.night.clock < 210;
  }
  function worth(s, c) {
    if (c.kogani) return c.value;
    let v = valueOf(c);
    if (c.kind === 'tsuki') v += holdMoon(s) ? -6 : L.smart ? 3 : 0;
    if (c.kind === 'kani' && L.smart) v += 1.5;
    if (L.smart && (c.kind === 'namazu' || c.kind === 'kame' || c.kind === 'kaeru')) v += 1.5;
    return v;
  }
  function choose(s) {
    if (s.nushi && !s.nushi.done && rng() < (L.smart ? 0.6 : 0.3)) return 'nushi';
    let best = null, bs = -1e9;
    for (const c of s.creatures) {
      if (c.leave || Math.abs(c.x) > 3.3 || Math.abs(c.z) > 5.6) continue;
      const risk = L.smart ? tearChance(creatureWeight(c), 0.9) : 0;
      let sc = L.smart ? worth(s, c) * (1 - risk) - c.alert * 2 - c.speed * 0.25 * L.look : rng() * 3;
      if (L.smart) for (const o of s.creatures) if (o !== c && hyp(o.x - c.x, o.z - c.z) < 1.1) sc += 0.5 * L.look;
      sc -= hyp(c.x - s.poi.x, c.z - s.poi.z) * 0.05 + rng() * (L.smart ? 0.6 : 0);
      if (sc > bs) { bs = sc; best = c; }
    }
    return best ? best.id : null;
  }

  // いま はなしたら(上げるあいだに魚が進むのも少し見込む)
  function appraise(s, game) {
    const p = s.poi;
    const ahead = s.creatures.map((c) => {
      const d = T.poi.lift * L.look;
      return { kind: c.kind, size: c.size, weight: c.weight, y: c.y, alert: c.alert, h: c.h, speed: c.speed, vx: c.vx, vz: c.vz, kogani: c.kogani, value: c.value, x: c.x + c.vx * d, z: c.z + c.vz * d, ref: c };
    });
    const sv = survey({ x: p.x + p.vx * T.poi.lift * 0.4, z: p.z + p.vz * T.poi.lift * 0.4, vx: p.vx, vz: p.vz }, ahead);
    let v = 0, big = 0, small = 0, held = false;
    for (const h of sv.hits) {
      let w = worth(s, h.c);
      if (h.c.kind === 'tsuki' && holdMoon(s)) held = true;
      if (h.c.alert > T.poi.slipAlert && h.d > T.poi.slipRing) w *= 0.5;
      v += w; if (SPECIES[h.c.kind].small) small++; else big++;
    }
    const count = big + Math.floor(small / 3);
    v += count >= 5 ? 6 : T.multiBonus[count] || 0;
    const risk = s.moonT > 0 ? 0 : tearChance(sv.load, p.strength);
    return { n: sv.hits.length, value: v, risk, held };
  }

  return function act(game, dt = T.STEP) {
    const s = game.state, p = s.poi;
    if (s.over || p.phase === 'lift' || p.phase === 'cool') return;
    const moon = s.moonT > 0, hot = moon || (s.mikoshi && L.smart);
    if (p.phase === 'up') {
      timer -= dt * (moon ? 2.5 : hot ? 1.4 : 1);
      if (timer > 0) return;
      target = choose(s);
      const c = target === 'nushi' ? s.nushi : s.creatures.find((q) => q.id === target);
      if (!c) { timer = 0.3; return; }
      nx = rng.range(-1, 1) * L.noise; nz = rng.range(-1, 1) * L.noise;
      const lead = moon ? 0.15 : L.lead;
      const vx = c.vx || 0, vz = c.vz || 0, q = look(c, target === 'nushi');
      fx = clamp(q.x + vx * lead + nx, -3.9, 3.9); fz = clamp(q.z + vz * lead + nz, -6.3, 6.3);
      if (L.smart && !moon && target !== 'nushi' && hyp(vx, vz) < 0.5) { // 止まっている相手には横から寄せる
        fx = clamp(q.x + (q.x > 0 ? -1.3 : 1.3), -3.9, 3.9); fz = q.z;
      }
      wait = 0; limit = rng.range(L.patience[0], L.patience[1]); ready = 0; goT = -1;
      game.input({ x: fx, z: fz, down: true });
      return;
    }
    wait += dt;
    const c = target === 'nushi' ? s.nushi : s.creatures.find((q) => q.id === target && !q.leave);
    if (c) {
      const big = target !== 'nushi' && creatureWeight(c) >= 0.6 && L.smart;
      const lag = L.lag + (target === 'nushi' ? 0.1 : 0);
      const q = look(c, target === 'nushi');
      let tx = q.x - (c.vx || 0) * lag + nx, tz = q.z - (c.vz || 0) * lag + nz;
      if (big) { const a = Math.atan2(p.x - q.x, p.z - q.z); tx += Math.sin(a) * 0.6; tz += Math.cos(a) * 0.6; }
      const dx = tx - fx, dz = tz - fz, d = hyp(dx, dz);
      // 上手は、魚が来るまで動かさず、入ったら向きを合わせて動かす
      let sp = L.speed * (moon ? 3 : hot ? 1.6 : 1);
      if (L.smart && !hot) {
        if (d > 1.4) sp = 1.2; else if (d < 0.9 && c.vx !== undefined) { fx += c.vx * dt * L.look; fz += c.vz * dt * L.look; sp = 0.8; }
      }
      const step = Math.min(d, sp * dt);
      if (d > 1e-3) { fx += dx / d * step; fz += dz / d * step; }
      fx = clamp(fx, -4, 4); fz = clamp(fz, -6.5, 6.5);
    }
    game.input({ x: fx, z: fz, down: true });

    let go = false, quit = false;
    if (target === 'nushi') {
      go = !s.nushi || s.nushi.done || (wait > 0.25 && nushiDist(p, s.nushi) < 0.7) || wait > 3;
    } else if (!L.smart) {
      const a = appraise(s, game);
      if (wait > 0.2 && a.n > 0) ready += dt;
      go = ready > L.lag || wait > limit;
    } else {
      const a = appraise(s, game);
      const need = Math.max(0.6, (L.hold ? 2.6 : 1.4) * (1 - wait / limit)) * (moon ? 0.3 : 1);
      const ev = a.value * (1 - a.risk) - a.risk * 1.2;
      if (wait > (moon ? 0.05 : 0.25) && a.n && !a.held && ev >= need && a.risk < (L.hold ? 0.25 : 0.45)) go = true;
      if (L.beat && s.sawagi?.kind === 'kaeru' && go && !s.sawagi.onBeat && wait < limit) go = false;
      if (!c || wait > limit) {
        if (a.n && !a.held && a.risk < 0.5) go = true; else if (p.wet < 0.4 && !moon && L.hold && rng() < 0.4 && c) { wait = limit * 0.6; } else quit = true;
      }
    }
    // 決めてから指をはなすまでの間(人の反応の遅れ)
    if (go && goT < 0 && !moon) { goT = L.react * rng.range(0.5, 1.5); }
    if (goT >= 0) { goT -= dt; go = goT < 0; quit = false; if (go) goT = -1; } else if (!moon) go = false;
    if (go) { game.scoop(); timer = rng.range(L.think[0], L.think[1]); }
    else if (quit) { game.cancel(); timer = rng.range(0.4, 0.9); }
  };
}

export function playNight(game, bot, maxSteps = 60 * 1600, onStep) {
  const events = [];
  for (let i = 0; i < maxSteps && !game.state.over; i++) {
    bot(game, T.STEP);
    game.step(T.STEP);
    const ev = game.drainEvents();
    if (onStep) onStep(game, ev);
    events.push(...ev);
  }
  return { result: game.state.result, events };
}
