// 自動で遊ぶ手(測定とテスト用)。state を読み、input / scoop / cancel だけで遊ぶ。
import { T, PAPERS } from './tuning.js';
import { SPECIES, isMoon } from './species.js';
import { survey, wearOf, creatureWeight, seen, seenAt, nushiDist, payout } from './scoop.js';
import { makeRng, clamp, hyp } from './rng.js';

export const LEVELS = {
  // think: 次の 1 回まで、behind: 後ろへ回れる割合、close: 寄せる速さ(魚より)、patience: 水の中で待つ上限
  // noise: ねらいの甘さ、react: 決めてから指をはなすまで、look: 先読み
  novice: { lamp: 0.12, think: [4.5, 9], behind: 0.4, close: 2.2, speed: 6, noise: 1.2, wobble: 4.6, lag: 0.8, patience: [1.8, 4], rash: 0.9, eye: 1.95, look: 0, react: 0.42, smart: false, hold: false, beat: false },
  normal: { lamp: 0.2, think: [4.2, 7.4], behind: 0.65, close: 1.5, speed: 3.5, noise: 1.0, wobble: 3.5, lag: 0.55, patience: [2.5, 5.5], rash: 0.5, eye: 1.3, look: 0.1, react: 0.38, smart: true, hold: false, beat: false },
  expert: { lamp: 0.6, think: [2, 3.6], behind: 0.93, close: 0.9, speed: 2.8, noise: 0.35, wobble: 1.1, lag: 0.2, patience: [4, 8], rash: 0.1, eye: 0, look: 0.7, react: 0.22, smart: true, hold: true, beat: true },
};

// 紙の使い方: 'auto' は相手を見て、紙ごとの「もうけの見込み」で選ぶ。'nami' 'usu' 'atsu' は決めうち
function choosePaper(s, c, paper) {
  if (paper !== 'auto') return paper;
  if (s.poi.used) return s.paper;                  // 使いかけの紙は使いきる
  const at = seen(c), poi = { x: at.x, z: at.z, vx: c.vx || 0, vz: c.vz || 0, r: s.poi.r };
  if (!survey(poi, s.creatures).hits.length) return 'nami';
  let best = 'nami', bs = -1e9;
  for (const [id, P] of Object.entries(PAPERS)) {
    if (id !== 'nami' && (!s.paperOpen || s.coins < s.paperCost[id] + 4)) continue;
    const sv = survey(poi, s.creatures, 1, P);
    const got = payout(sv.hits.map((h) => h.c), 0, undefined, P.plus || 0).coins;
    const w = Math.min(1, Math.max(0.06, wearOf(sv, 1, P)));       // 1 回の傷み → 1 枚で何回使えるか
    const ev = got * P.mult - P.cost * w / T.paper.spent;
    if (ev > bs + (id === 'nami' ? -1e-9 : 0.5)) { bs = ev; best = id; }
  }
  return best;
}

export function makeBot(level = 'normal', seed = 7, paper = 'auto', useAt = null) {
  const L = typeof level === 'string' ? LEVELS[level] : level;
  const rng = makeRng(seed * 7919 + 13);
  let timer = rng.range(0.5, 2), target = null, wait = 0, limit = 4, nx = 0, nz = 0, fx = 0, fz = 0, goT = -1, behind = false, onT = 0, wx = 0, wz = 0, ex_ = 0, ez_ = 0;

  const look = (c, nushi) => (nushi ? seenAt(c.x + Math.sin(c.h) * 0.15, c.y, c.z + Math.cos(c.h) * 0.15) : seen(c));
  const valueOf = (c) => c.value ?? (SPECIES[c.kind].small ? SPECIES[c.kind].value / 3 : SPECIES[c.kind].value);

  function holdMoon(s) {
    return L.hold && s.moon === T.moon.need - 1 && s.moonT <= 0 && s.lanterns < 4 && !s.mikoshi && s.night.clock < 210;
  }
  function worth(s, c) {
    if (c.kogani) return c.value;
    let v = valueOf(c);
    if (isMoon(c.kind) && !(c.called > 0)) v += holdMoon(s) ? -6 : L.smart ? 3 : 0;
    if (L.smart && (c.kind === 'namazu' || c.kind === 'kame' || c.kind === 'kaeru')) v += 1.5;
    return v;
  }
  function choose(s, skip = new Set()) {
    if (s.nushi && !s.nushi.done && rng() < (L.smart ? 0.6 : 0.3)) return 'nushi';
    // 提灯ガニを追うかどうかは、ほかの魚の値打ちに左右させない(どの縁日でも同じ)
    if (rng() < L.lamp) {
      const k = s.creatures.find((c) => c.kind === 'kani' && !c.kogani && !c.leave && !(c.fleeT > 0) && !skip.has(c.id) && Math.abs(c.x) <= 3.4 && Math.abs(c.z) <= 5.8);
      if (k) return k.id;
    }
    let best = null, bs = -1e9;
    const bulk = !!s.item && ['esa', 'hanabi', 'dekapoi'].includes(s.item.id);   // まとめて取れる時は、かたまりを狙う
    for (const c of s.creatures) {
      if (c.leave || c.fleeT > 0 || Math.abs(c.x) > 3.3 || Math.abs(c.z) > 5.6 || skip.has(c.id)) continue;
      const risk = L.smart ? Math.min(0.5, T.paper.wear * creatureWeight(c)) : 0;
      let sc = L.smart ? worth(s, c) * (1 - risk) - c.alert * 2 - c.speed * 0.25 * L.look : rng() * 3;
      if (L.smart) for (const o of s.creatures) if (o !== c && hyp(o.x - c.x, o.z - c.z) < 1.1) sc += 0.5 * L.look;
      if (L.smart && c.tiredT > 0) sc += 1;
      if (bulk) for (const o of s.creatures) if (o !== c && !o.leave && hyp(o.x - c.x, o.z - c.z) < (s.item.id === 'dekapoi' ? 2 : 1)) sc += 1;
      if (s.item?.id === 'yobi' || c.called > 0) sc += isMoon(c.kind) ? 3 : 0;
      if (s.item?.id === 'esa' && c.feeding) sc += 2;
      sc -= (L.smart ? c.alert : 0) + hyp(c.x - s.poi.x, c.z - s.poi.z) * (s.poi.down ? 0.5 : 0.05) + rng() * (L.smart ? 0.6 : 0);
      if (sc > bs) { bs = sc; best = c; }
    }
    return best ? best.id : null;
  }

  // いま はなしたら(上げるあいだに魚が進むのも少し見込む)
  function appraise(s, game) {
    const p = s.poi;
    const ahead = s.creatures.map((c) => {
      const d = T.poi.lift * L.look;
      return { kind: c.kind, size: c.size, weight: c.weight, y: c.y, alert: c.alert, on: c.on, fromBack: c.fromBack, fleeT: c.fleeT, h: c.h, speed: c.speed, vx: c.vx, vz: c.vz, kogani: c.kogani, value: c.value, x: c.x + c.vx * d, z: c.z + c.vz * d, ref: c };
    });
    const sv = survey({ x: p.x + p.vx * T.poi.lift * 0.4, z: p.z + p.vz * T.poi.lift * 0.4, vx: p.vx, vz: p.vz, r: p.r }, ahead, 1, s.moonT > 0 || s.item?.id === 'dekapoi' ? null : PAPERS[s.paper]);
    let v = 0, big = 0, small = 0, held = false;
    for (const h of sv.hits) {
      let w = worth(s, h.c);
      if (isMoon(h.c.kind) && holdMoon(s)) held = true;
      v += w; if (SPECIES[h.c.kind].small) small++; else big++;
    }
    const count = big + Math.floor(small / 3);
    v += count >= 5 ? 6 : T.multiBonus[count] || 0;
    if (s.moonT <= 0) v *= PAPERS[s.paper].mult;
    // 傷みで紙が終わっても獲物は取れる。紙代の分だけ引いて考える
    const risk = 0;
    if (s.moonT <= 0) v -= wearOf(sv, p.kigen, PAPERS[s.paper]) * PAPERS[s.paper].cost;
    return { n: sv.hits.length, value: v, risk, held };
  }

  const find = (s, id) => (id === 'nushi' ? s.nushi : s.creatures.find((q) => q.id === id && !q.leave));
  const loose = (s, c) => s.venue.index === 0 || c.kogani || c.sawagi || SPECIES[c.kind]?.flees === false;
  // 後ろの入り口(魚の進む向きの逆に、紙の外へ)
  const startPoint = (c, gap) => { const q = seen(c); return { x: q.x - Math.sin(c.h) * gap, z: q.z - Math.cos(c.h) * gap }; };
  const inside = (p) => Math.abs(p.x) <= 4 && Math.abs(p.z) <= 6.45;

  function aim(s) {                                  // ねらいと入り方を決める。{id, x, z} を返す
    const skip = new Set();
    for (let k = 0; k < 6; k++) {
      const id = choose(s, skip);
      if (id == null) return null;
      const c = find(s, id);
      if (!c) return null;
      if (id === 'nushi') { behind = false; const q = look(c, true); return { id, x: q.x, z: q.z }; }
      behind = rng() < L.behind && !loose(s, c);
      if (behind) {
        const st = startPoint(c, 2.7);
        if (inside(st)) return { id, x: st.x + nx, z: st.z + nz };
        skip.add(id); continue;
      }
      const q = seen(c);                              // そのまま近くへ入れる
      return { id, x: q.x + (c.vx || 0) * 0.3 + nx, z: q.z + (c.vz || 0) * 0.3 + nz };
    }
    return null;
  }

  return function act(game, dt = T.STEP) {
    const s = game.state, p = s.poi;
    if (s.over || s.night.turning || p.phase === 'lift' || p.phase === 'cool') { if (s.night.turning) game.input({ down: false }); return; }
    const moon = s.moonT > 0, rush = s.item?.id === 'esa' || s.item?.id === 'hanabi', hot = moon || rush || (s.mikoshi && L.smart);
    if (p.phase === 'up') {
      // 仕掛け: 夜の 20 秒と 70 秒のころに使う(使えなければ、次の回にまた)
      if (s.items.length && s.t > (useAt ?? (s.items.length > 1 ? 15 : 45)) && !s.item && game.useItem(0).ok) timer = Math.max(timer, s.item?.id === 'esa' ? 1.5 : 0.5);
      timer -= dt * (moon || rush ? 2.5 : hot ? 1.15 : 1);
      if (timer > 0) return;
      nx = rng.range(-1, 1) * L.noise * 0.6; nz = rng.range(-1, 1) * L.noise * 0.6;
      const t = aim(s);
      if (!t) { timer = 0.3; return; }
      target = t.id; fx = clamp(t.x, -3.95, 3.95); fz = clamp(t.z, -6.4, 6.4);
      const c = find(s, target);
      game.setPaper(s.moonT <= 0 && target !== 'nushi' ? choosePaper(s, c, L.smart || paper !== 'auto' ? paper : 'nami') : 'nami');
      wait = 0; onT = 0; goT = -1; ex_ = c.vx || 0; ez_ = c.vz || 0; wx = wz = 0; limit = rng.range(L.patience[0], L.patience[1]) * (hot ? 0.6 : 1);
      nx = rng.range(-1, 1) * L.noise; nz = rng.range(-1, 1) * L.noise;
      game.input({ x: fx, z: fz, down: true });
      return;
    }
    wait += dt;
    let c = find(s, target);
    const a0 = appraise(s, game);
    // 逃げられた: 近くの別の相手へ
    if (target !== 'nushi' && !c) {
      const next = choose(s, new Set([target]));
      const o = next != null && next !== 'nushi' ? find(s, next) : null;
      if (o && wait < limit * 0.6) { target = next; c = o; behind = rng() < L.behind && !loose(s, o); }
      else if (!a0.n) { game.cancel(); timer = rng.range(0.4, 1.2); return; }
    }
    if (c) {
      const isNushi = target === 'nushi';
      const q = look(c, isNushi);
      let vx = c.vx || 0, vz = c.vz || 0;
      let gx = q.x + nx * 0.6, gz = q.z + nz * 0.6, close = L.close * (hot ? 2 : 1);
      if (behind && !c.on && !isNushi) {
        const dx = p.x - q.x, dz = p.z - q.z, d = hyp(dx, dz) || 1;
        const cos = -(dx * Math.sin(c.h) + dz * Math.cos(c.h)) / d;   // 1 = 真後ろ
        if (cos < 0.5 && d < 3.2) {                  // 横や前にいる: ゆっくり回りこむ
          const st = startPoint(c, 2.4); gx = st.x + nx; gz = st.z + nz; close = 1.1;
        }
      }
      if (!behind && !loose(s, c)) close = L.speed;  // 雑に寄せる
      const ex = gx - fx, ez = gz - fz, d = hyp(ex, ez) || 1;
      const k = Math.min(close, d * 3);
      if (isNushi) { vx = 0; vz = 0; }
      // 人の指: 魚の動きの読みは少し遅れ、手もとは少しふらつく
      const a = 1 - Math.exp(-dt / Math.max(0.01, L.lag));
      ex_ += (vx - ex_) * a; ez_ += (vz - ez_) * a; vx = ex_; vz = ez_;
      wx += (-wx * 3 + rng.range(-1, 1) * L.wobble * 6) * dt; wz += (-wz * 3 + rng.range(-1, 1) * L.wobble * 6) * dt;
      if (!isNushi) { vx += wx; vz += wz; }
      fx = clamp(fx + (vx + ex / d * k) * dt, -4, 4); fz = clamp(fz + (vz + ez / d * k) * dt, -6.5, 6.5);
    }
    game.input({ x: fx, z: fz, down: true });

    let go = false, quit = false;
    if (target === 'nushi') {
      go = !s.nushi || s.nushi.done || (wait > 0.25 && nushiDist(p, s.nushi) < 0.7) || wait > 3;
    } else {
      const a = appraise(s, game);
      if (a.n) onT += dt; else onT = 0;
      const riding = s.creatures.filter((o) => o.on);
      // 紙の傷みが満ちる前に上げる(うまい手ほど早めに気づく)
      const soaked = !moon && p.wet > (L.smart ? (L.hold ? 0.86 : 0.9) : 0.95);
      const restless = riding.some((o) => o.ride > o.settle * (L.hold ? 0.55 : 0.7));
      const need = Math.max(0.6, (L.hold ? 2.4 : 1.2) * (1 - onT / 1.2)) * (moon ? 0.3 : 1);
      const ev = a.value * (1 - a.risk) - a.risk * 1.2;
      // 目分量: 甘いほど、ふちの外(届かない所)でもはなしてしまう
      const eyed = L.eye > 0 && !a.n && s.creatures.some((o) => !o.leave && hyp(seen(o).x - p.x, seen(o).z - p.z) < L.eye) && wait > 0.6 && rng() < dt * 8;
      if (eyed) go = true;
      const centred = c && hyp(seen(c).x - p.x, seen(c).z - p.z) < 0.75;
      if (a.n && !a.held && (centred || restless || onT > 0.5) && (!L.smart || (ev >= need && a.risk < (L.hold ? 0.25 : 0.45)))) go = true;
      if (a.n && !a.held && restless && a.risk < 0.6) go = true;
      if ((moon || (rush && onT > 0.25)) && a.n) go = true;
      if (L.beat && s.sawagi?.kind === 'kaeru' && go && !s.sawagi.onBeat && !restless) go = false;
      if (s.item?.id === 'dekapoi' && wait < 12) { go = a.n >= (L.smart ? 5 : 3); limit = 12; }   // かたまるのを待つ
      if (soaked) { if (a.n) go = true; else quit = true; }
      if (!go && !quit && wait > limit) {
        if (a.n && !a.held && a.risk < 0.5) go = true;
        else if (rng() < L.rash) go = true;                     // あせって空振りする
        else quit = true;
      }
    }
    // 決めてから指をはなすまでの間(人の反応の遅れ)
    if (go && goT < 0 && !moon) goT = L.react * rng.range(0.5, 1.5);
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
