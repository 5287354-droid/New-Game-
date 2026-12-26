// 全部をまとめる口。描く側は state を読むだけ(形は docs/STATE.md)。
import { T } from './tuning.js';
import { SPECIES, SPECIAL_SAWAGI } from './species.js';
import { makeRng, clamp, hyp } from './rng.js';
import { resolveScoop, payout, wetRate, survey, strength, tearChance, nushiTouch } from './scoop.js';
import { updateFish, updateGroups, startle } from './fish.js';
import { startVenue, planNight, updateSpawns, updateClock, updateCoins, trim, moonShy } from './night.js';
import { updateEvents, lightLantern, queueSawagi, addMoon, nushiHit } from './events.js';
import { makeRivals, updateRivals, snap } from './rivals.js';
import { sanitize, recordCatch, recordSeen, unlockedSets } from './save.js';

export function createGame({ seed = 1, save, seat = 0, venueSet = 'natsu' } = {}) {
  const sv = sanitize(save);
  if (save && typeof save === 'object') Object.assign(save, sv);    // 呼ぶ側の保存をそのまま更新する
  const store = save && typeof save === 'object' ? save : sv;
  const rng = makeRng(seed);
  const set = T.unlock.find((u) => u.id === venueSet) || T.unlock[0];
  seat = Number.isInteger(seat) && seat >= 0 && seat < 4 ? seat : 0;

  const state = {
    t: 0, seed, seat, venueSet: set.id, over: false, result: null,
    night: { clock: 0, paused: false },
    venue: { index: 0, id: '', name: '', t: 0, timeLeft: T.night.venueTime, warn: false, flow: { x: 0, z: 0 }, stones: [], leaves: [], firework: 0 },
    creatures: [], rivals: makeRivals(rng),
    poi: { x: 0, z: 3, vx: 0, vz: 0, speed: 0, down: false, wet: T.poi.freshWet, kigen: 1, strength: 1, phase: 'up', moon: false, t: 0 },
    coins: T.night.coins, omakeLeft: T.night.omake, moon: store.seats[seat].moon, moonT: 0, lanterns: 0,
    sawagi: null, mikoshi: null, nushi: null, caught: [],
  };

  const G = {
    rng, state, set, events: [], queue: [], groups: new Map(), nextId: 1, nextGid: 1,
    pending: { mikoshi: false, sawagi: null }, specials: [], regroupT: 9, fireT: 0,
    stats: { earned: 0, scoops: 0, moonScoops: 0, hits: 0, moonHits: 0, caught: 0, tears: 0, sawagi: 0, mikoshi: 0, moons: 0, nushiUp: false, nushiSeen: false, waterTime: 0, waits: 0 },
    emit(type, data = {}) { G.events.push({ type, t: state.t, ...data }); },
  };

  // 生き物が水槽からいなくなる(だれがすくっても)
  G.take = (c, by) => {
    const i = state.creatures.indexOf(c);
    if (i < 0) return;
    state.creatures.splice(i, 1); c.gone = true;
    if (c.kind === 'kani' && !c.kogani) lightLantern(G, by, c.x, c.z);
    if (SPECIAL_SAWAGI.includes(c.kind) && !c.sawagi) queueSawagi(G, c.kind);
  };

  const paper = { jitter: 0, period: rng.range(40, 70), phase: rng.range(0, 6.28) };
  const kigenNow = () => clamp(1 + T.paper.waveAmp * Math.sin(state.t * Math.PI * 2 / paper.period + paper.phase) + paper.jitter,
    T.paper.kigenMin, T.paper.kigenMax);
  const newPaper = () => { paper.jitter = rng.range(-T.paper.jitter, T.paper.jitter); state.poi.wet = state.moonT > 0 ? 0 : T.poi.freshWet; };

  const input = { x: 0, z: 3, down: false };
  let acc = 0, liftT = 0, coolT = 0, lv = { x: 0, z: 0 }, onBeat = false, free = false;

  G.endNight = (early) => {
    if (state.over) return;
    state.over = true;
    const p = state.poi; p.down = false; p.phase = 'up';
    const st = G.stats;
    const before = unlockedSets(store);
    const banked = st.scoops > 0;                       // 1 回もすくわない夜は、貯金にも夜数にも入れない
    if (banked) { store.bank += state.coins; store.bankTotal += state.coins; store.nights++; store.best = Math.max(store.best, state.coins); }
    store.seats[seat].moon = state.moon % T.moon.need;
    if (st.nushiSeen) { recordSeen(store, 'nushi'); if (st.nushiUp) recordCatch(store, { kind: 'nushi', size: 1 }); }
    state.result = {
      coins: state.coins, banked, earned: st.earned, early: !!early, scoops: st.scoops, moonScoops: st.moonScoops,
      hits: st.hits, moonHits: st.moonHits, caughtCount: st.caught, tears: st.tears, caught: state.caught.slice(),
      sawagi: st.sawagi, mikoshi: st.mikoshi, moons: st.moons, nushiUp: st.nushiUp, nushiSeen: st.nushiSeen,
      rivalTakes: state.rivals.reduce((s, r) => s + r.takes, 0), seatMoon: store.seats[seat].moon,
      waterTime: st.waterTime, waits: st.waits, duration: state.t,
      unlocked: unlockedSets(store).filter((id) => !before.includes(id)),
    };
    G.emit('night_end', { early: !!early, result: state.result });
  };

  function enterWater() {
    const p = state.poi;
    p.x = input.x; p.z = input.z; p.vx = p.vz = p.speed = 0; p.phase = 'water'; p.down = true; p.t = 0;
    const A = T.alert;
    for (const c of state.creatures) {
      const d = hyp(c.x - p.x, c.z - p.z);
      if (d < 1.8) startle(c, A.enter * (1 - d / 1.8), p.x, p.z);
    }
    G.emit('splash', { x: p.x, z: p.z, kind: 'in' });
  }

  function cancel() {
    const p = state.poi;
    input.down = false;
    if (p.phase !== 'water') return false;
    p.phase = 'up'; p.down = false; p.speed = p.vx = p.vz = 0;
    G.emit('cancel', { x: p.x, z: p.z });
    return true;
  }

  function scoop() {
    const p = state.poi;
    input.down = false;
    if (state.over || p.phase !== 'water') return false;
    if (p.z > T.CANCEL_Z) return cancel() && false;
    free = state.moonT > 0;
    if (!free) { if (state.coins <= 0) return cancel() && false; state.coins--; }
    p.phase = 'lift'; liftT = T.poi.lift; lv = { x: p.vx, z: p.vz };
    onBeat = !!(state.sawagi?.kind === 'kaeru' && state.sawagi.onBeat);
    G.stats.scoops++; if (free) G.stats.moonScoops++;
    G.stats.waterTime += p.t; G.stats.waits++;
    G.emit('scoop', { x: p.x, z: p.z, wet: p.wet, coins: state.coins, moon: free, onBeat });
    return true;
  }

  function resolve() {
    const p = state.poi;
    const unbreakable = free || state.moonT > 0;
    const res = resolveScoop({
      poi: { x: p.x, z: p.z, vx: lv.x, vz: lv.z }, creatures: state.creatures,
      kigen: p.kigen, wet: p.wet, rng, unbreakable, loadScale: onBeat ? T.sawagi.beatLoad : 1,
    });
    const nushi = nushiTouch(p, state.nushi);
    for (const c of state.creatures) {
      const d = hyp(c.x - p.x, c.z - p.z), R = T.alert.splashRange;
      if (d < R) startle(c, (res.torn ? T.alert.tearSplash : T.alert.splash) * (1 - d / R), p.x, p.z);
    }
    if (res.torn) {
      G.stats.tears++;
      G.emit('tear', { x: p.x, z: p.z, reason: res.reason, p: res.p, nearMiss: res.nearMiss, lost: res.lost.map(snap) });
      for (const c of res.lost) startle(c, 1, p.x, p.z);
    } else {
      if (res.caught.length) {
        const got = res.caught.map(snap);
        const pay = payout(res.caught, G.carry || 0);
        G.carry = pay.carry;
        state.coins += pay.coins; G.stats.earned += pay.coins;
        G.stats.hits++; if (free) G.stats.moonHits++;
        G.stats.caught += got.length;
        for (const c of res.caught) {
          G.take(c, 'you');
          recordCatch(store, c);
          state.caught.push(snap(c));
        }
        G.emit('catch', { x: p.x, z: p.z, creatures: got, coins: pay.coins, bonus: pay.bonus, count: pay.count, moon: free });
        if (pay.coins > 0) G.emit('coin', { n: pay.coins, x: p.x, z: p.z, total: state.coins });
        for (const c of res.caught) if (c.kind === 'tsuki' && !free) addMoon(G);
      } else if (!nushi) G.emit('miss', { x: p.x, z: p.z, reason: res.reason });
      if (nushi) nushiHit(G, 'you', p.x, p.z);
    }
    // 主に当てて上げられたなら「あと少し」は出さない
    if ((res.nearMiss || (res.reason === 'edge' && !res.caught.length)) && (!nushi || res.torn)) {
      G.emit('near_miss', { x: p.x, z: p.z, reason: res.reason, p: res.p });
    }
    p.phase = 'cool'; p.down = false; coolT = state.moonT > 0 ? T.poi.moonCooldown : T.poi.cooldown;
    newPaper();
    G.emit('paper', { kigen: kigenNow() });
  }

  function updatePoi(dt) {
    const p = state.poi;
    p.kigen = kigenNow();
    const ox = p.x, oz = p.z;
    if (p.phase === 'up' && input.down && (state.coins > 0 || state.moonT > 0)) enterWater();
    else if (p.phase === 'water') {
      p.t += dt;
      if (input.down) {
        const k = 1 - Math.exp(-T.poi.follow * dt);
        p.x += (input.x - p.x) * k; p.z += (input.z - p.z) * k;
      }
      const k = 1 - Math.exp(-T.poi.velSmooth * dt);
      p.vx += ((p.x - ox) / dt - p.vx) * k; p.vz += ((p.z - oz) / dt - p.vz) * k;
      p.speed = hyp(p.vx, p.vz);
      const slow = state.sawagi?.kind === 'kame' ? T.sawagi.kameWet : 1;
      if (state.moonT > 0) p.wet = 0; else p.wet = Math.min(1, p.wet + wetRate(p.speed) * slow * dt);
    } else if (p.phase === 'lift') {
      liftT -= dt;
      const k = Math.max(0, liftT / T.poi.lift);
      p.x += lv.x * k * dt; p.z += lv.z * k * dt;
      p.speed = 0;
      if (liftT <= 0) resolve();
    } else {
      p.wet = Math.max(0, p.wet - T.poi.dryRate * dt);
      if (p.phase === 'cool') { coolT -= dt; if (coolT <= 0) p.phase = 'up'; }
    }
    p.strength = strength(p.kigen, p.wet);
  }

  function tick(dt) {
    if (state.over) return;
    state.t += dt;
    updateEvents(G, dt);
    updatePoi(dt);
    const kame = state.sawagi?.kind === 'kame';
    const fdt = kame ? dt * T.sawagi.kameSlow : dt;
    const p = state.poi;
    const flow = state.venue.flow;
    const swirl = state.sawagi?.kind === 'namazu';
    const ctx = {
      rng, moonShy: moonShy(G), creatures: state.creatures, groups: G.groups, wary: set.wary,
      stones: state.venue.stones, leaves: state.venue.leaves, gather: state.sawagi?.gather || null,
      flowAt: swirl
        ? (c) => { const d = Math.max(1, hyp(c.x, c.z * 0.7)); return { x: c.z * 0.7 / d * 0.9, z: -c.x / d * 0.9 }; }
        : () => flow,
      pois: [
        { x: p.x, z: p.z, speed: p.speed, inWater: p.phase === 'water', scale: 1 },
        ...state.rivals.map((r) => ({ x: r.x, z: r.z, speed: r.speed, inWater: r.down, scale: T.alert.rivalScale })),
      ],
    };
    updateGroups(G.groups, fdt, rng, state.creatures, flow);
    for (const c of state.creatures) updateFish(c, fdt, ctx);
    updateRivals(G, dt);
    updateSpawns(G, dt);
    updateClock(G, dt);
    trim(G);
    if (!state.over) updateCoins(G);
    if (!state.over && state.t >= T.night.maxTime) G.endNight(false);
  }

  planNight(G);
  startVenue(G, 0, true);
  state.poi.kigen = kigenNow(); state.poi.strength = strength(state.poi.kigen, state.poi.wet);

  return {
    state,
    step(dt) {
      if (!(dt > 0)) return;
      acc = Math.min(acc + dt, 0.25);
      while (acc >= T.STEP - 1e-9) { acc -= T.STEP; tick(T.STEP); }
    },
    input({ x, z, down } = {}) {
      if (Number.isFinite(x)) input.x = clamp(x, -T.TANK.x, T.TANK.x);
      if (Number.isFinite(z)) input.z = clamp(z, -T.TANK.z, T.TANK.z + 1.2);
      if (down !== undefined) input.down = !!down;
    },
    scoop, cancel,
    // 夜を切り上げる(画面の「やめる」)。早じまいではなく、ふつうの結果になる
    endNight() { if (state.over) return false; G.endNight(false); return true; },
    drainEvents() { const e = G.events; G.events = []; return e; },
    // テストと開発用
    debug: G,
    // いま上げたら、の見立て(画面の手引きや自動の手が使う)
    preview() {
      const p = state.poi, s = survey({ x: p.x, z: p.z, vx: p.vx, vz: p.vz }, state.creatures);
      return { creatures: s.hits.map((h) => h.c.id), nushi: nushiTouch(p, state.nushi), risk: state.moonT > 0 ? 0 : tearChance(s.load, p.strength) };
    },
  };
}
