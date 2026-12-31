// 全部をまとめる口。描く側は state を読むだけ(形は docs/STATE.md)。
import { T, PAPERS } from './tuning.js';
import { SETS } from './venues.js';
import { odaiResult, odaiNushi } from './odai.js';
import { SPECIES, SPECIAL_SAWAGI, isMoon } from './species.js';
import { makeRng, clamp, hyp, wrapAngle } from './rng.js';
import { resolveScoop, payout, wetRate, survey, strength, wearOf, nushiTouch, seen } from './scoop.js';
import { updateFish, updateGroups, separate, startle, bolt } from './fish.js';
import { startVenue, planNight, updateSpawns, updateClock, updateCoins, trim, moonShy, driftStones } from './night.js';
import { updateEvents, lightLantern, queueSawagi, addMoon, nushiHit } from './events.js';
import { makeRivals, updateRivals, snap } from './rivals.js';
import { sanitize, recordCatch, recordSeen, unlockedSets } from './save.js';
import { ITEMS, POIS } from './catalog.js';
import { hatch, kifuStage } from './shop.js';
import { refuse, startItem, endItem, updateItem, updateVisitors } from './items.js';

export function createGame({ seed = 1, save, seat = 0, venueSet = 'natsu' } = {}) {
  const sv = sanitize(save);
  if (save && typeof save === 'object') Object.assign(save, sv);    // 呼ぶ側の保存をそのまま更新する
  const store = save && typeof save === 'object' ? save : sv;
  const rng = makeRng(seed);
  const set = T.unlock.find((u) => u.id === venueSet) || T.unlock[0];
  seat = Number.isInteger(seat) && seat >= 0 && seat < 4 ? seat : 0;

  const skin = store.pois.use, perk = POIS[skin], baseR = T.poi.R * (perk.r ?? 1), stage = kifuStage(store);

  const state = {
    items: store.items.slice(), item: null, visitors: [], kifuStage: stage,
    paperCost: Object.fromEntries(Object.entries(PAPERS).map(([id, P]) => [id, P.cost + (perk.cost ?? 0)])),
    t: 0, seed, seat, venueSet: set.id, over: false, result: null,
    night: { clock: 0, paused: false, turning: 0, next: null },
    venue: { index: 0, id: '', name: '', t: 0, timeLeft: T.night.venueTime, warn: false, count: 0, span: T.night.venueTime, flow: { x: 0, z: 0 }, stones: [], leaves: [], firework: 0 },
    creatures: [], rivals: makeRivals(rng),
    paper: 'nami', paperOpen: false, odai: null, odaiDone: 0, odaiTotal: T.odai.total,
    poi: { x: 0, z: 3, vx: 0, vz: 0, speed: 0, down: false, wet: T.poi.freshWet, wear: 0, used: false, warn: false, kigen: 1, strength: 1, sag: 0, sagAt: { x: 0, z: 0 }, sinking: false, travel: 0, phase: 'up', moon: false, t: 0, r: baseR, skin, rainbow: 0 },
    coins: T.night.coins + stage, omakeLeft: T.night.omake, moon: store.seats[seat].moon, moonT: 0, lanterns: 0,
    sawagi: null, mikoshi: null, nushi: null, caught: [],
  };

  const G = {
    rng, state, set: { ...set, def: SETS[set.id] }, moonKind: SETS[set.id].moonKind || 'tsuki', nights: store.nights, hinted: new Set(), events: [], queue: [], groups: new Map(), nextId: 1, nextGid: 1,
    pending: { mikoshi: false, sawagi: null }, specials: [], regroupT: 9, fireT: 0,
    baseR, friends: store.hachi.filter((c) => c.gara), friendT: 20,
    cost: (id) => state.paperCost[id],
    stats: { earned: 0, scoops: 0, moonScoops: 0, hits: 0, moonHits: 0, caught: 0, tears: 0, sawagi: 0, mikoshi: 0, moons: 0, ushiro: 0, nushiUp: false, nushiSeen: false, waterTime: 0, waits: 0 },
    emit(type, data = {}) { G.events.push({ type, t: state.t, ...data }); },
    hint(id, data = {}) { if (!G.hinted.has(id)) { G.hinted.add(id); G.emit('hint', { id, ...data }); } },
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
  // 紙は 1 枚を何度も使う。紙の種類ごとに、いま使っている 1 枚の傷みを持つ
  const fresh = () => ({ wear: 0, wet: T.poi.freshWet, used: false });
  const sheets = { nami: fresh(), atsu: fresh(), usu: fresh() };
  const newPaper = () => {
    paper.jitter = rng.range(-T.paper.jitter, T.paper.jitter);
    const p = state.poi;
    sheets[state.paper] = fresh();
    p.wear = 0; p.used = false; p.warn = false; p.wet = state.moonT > 0 ? 0 : T.poi.freshWet;
    G.emit('paper', { kigen: kigenNow() });
  };
  G.useSheet = (id) => {
    const p = state.poi;
    sheets[state.paper] = { wear: p.wear, wet: p.wet, used: p.used };
    state.paper = id;
    const o = sheets[id];
    p.wear = o.wear; p.used = o.used; p.wet = state.moonT > 0 ? 0 : o.wet; p.warn = p.wet >= T.paper.warn;
    if (state.odai?.id === 'sheet' && !state.odai.done) state.odai.n = 0;
  };
  G.paidSheet = () => Object.keys(sheets).find((id) => (id === state.paper ? state.poi.used : sheets[id].used)) || null;

  const input = { x: 0, z: 3, down: false };
  G.chain = 0;
  let turnT = 0, swapped = false, big = false;
  let acc = 0, liftT = 0, coolT = 0, lv = { x: 0, z: 0 }, onBeat = false, taken = null, turnNext = null, free = false, used = 'nami', behind = [];

  G.endNight = (early) => {
    if (state.over) return;
    state.over = true;
    const p = state.poi; p.down = false; p.phase = 'up';
    const st = G.stats;
    const before = unlockedSets(store);
    store.seats[seat].moon = state.moon % T.moon.need;
    if (st.nushiSeen) {
      recordSeen(store, 'nushi'); if (st.nushiUp) recordCatch(store, { kind: 'nushi', size: 1 });
      const z = store.zukan.nushi, vr = G.set.def.nushi;
      z.variants = z.variants || []; if (!z.variants.includes(vr)) z.variants.push(vr);
    }
    const odaiBonus = state.odaiDone >= T.odai.total ? T.odai.bonus : 0;
    if (odaiBonus) { state.coins += odaiBonus; st.earned += odaiBonus; }
    const banked = st.scoops > 0;                       // 1 回もすくわない夜は、貯金にも夜数にも入れない
    if (banked) { store.bank += state.coins; store.bankTotal += state.coins; store.nights++; store.best = Math.max(store.best, state.coins); }
    const born = banked ? hatch(store) : null;
    state.result = {
      born: born?.child ?? null, bornWaiting: !!born?.waiting,
      odai: state.odaiDone, odaiBonus, ushiro: st.ushiro, venueSet: set.id,
      coins: state.coins, banked, earned: st.earned, early: !!early, scoops: st.scoops, moonScoops: st.moonScoops,
      hits: st.hits, moonHits: st.moonHits, caughtCount: st.caught, tears: st.tears, caught: state.caught.slice(),
      sawagi: st.sawagi, mikoshi: st.mikoshi, moons: st.moons, nushiUp: st.nushiUp, nushiSeen: st.nushiSeen,
      rivalTakes: state.rivals.reduce((s, r) => s + r.takes, 0), seatMoon: store.seats[seat].moon,
      waterTime: st.waterTime, waits: st.waits, duration: state.t,
      unlocked: unlockedSets(store).filter((id) => !before.includes(id)),
    };
    G.emit('night_end', { early: !!early, result: state.result });
  };

  function scatter(p, power) {
    const A = T.alert, R = p.r ?? T.poi.R, first = state.venue.index === 0;
    for (const c of state.creatures) {
      if (c.leave) continue;
      const q = seen(c), e = hyp(q.x - p.x, q.z - p.z) - R;
      if (e > A.dropFar || c.feeding) continue;
      if (e <= 0) {                                 // 紙が入る勢いで、外へ流れる
        const d = hyp(q.x - p.x, q.z - p.z), a = d > 0.05 ? Math.atan2(q.x - p.x, q.z - p.z) : c.h;
        const k = T.push.speed * (1 - 0.3 * d / R) * power;
        c.pushX = Math.sin(a) * k; c.pushZ = Math.cos(a) * k;
      }
      const loose = first || c.kogani || c.sawagi ? A.loose : 1;
      // 蓋をした所(輪の中)の魚は、必ず散る
      const chance = e <= 0 ? 1 : (e <= A.drop ? 1 : 0.7 * (A.dropFar - e) / (A.dropFar - A.drop)) * power * (loose < 1 ? 0.4 : 1) * (c.tiredT > 0 ? A.tired : 1) * (e > 0 ? p.sneak ?? 1 : 1);
      if (rng() < chance) bolt(c, rng, Math.atan2(q.x - p.x, q.z - p.z));
      else startle(c, 0.15 * power * loose, p.x, p.z);
    }
  }

  function enterWater() {
    const p = state.poi;
    p.x = input.x; p.z = input.z; p.vx = p.vz = p.speed = 0; p.phase = 'water'; p.down = true; p.t = 0;
    p.sinking = true; p.travel = 0;
    // 水にひたした分で、すぐには満ちない(見てから 1 秒以上はある)
    p.wet = Math.max(p.wear, Math.min(p.wet, T.paper.spent - 0.01));
    for (const c of state.creatures) c.appr = null;
    // 入れた所のすぐ下・近くの魚は、散る
    scatter({ x: p.x, z: p.z, r: baseR, sneak: perk.sneak }, 1);
    G.emit('splash', { x: p.x, z: p.z, kind: 'in' });
  }

  function cancel(sink = false) {
    const p = state.poi;
    input.down = false;
    if (state.night.turning) return false;
    if (p.phase !== 'water') return false;
    p.phase = 'up'; p.down = false; p.sinking = false; p.speed = p.vx = p.vz = 0;
    G.emit('cancel', { x: p.x, z: p.z, sink });
    return true;
  }

  function scoop() {
    const p = state.poi;
    input.down = false;
    if (state.night.turning) return false;
    if (state.over || p.phase !== 'water') return false;
    if (p.z > T.CANCEL_Z) return cancel() && false;
    // 沈みきる前にはなすと「やめる」と同じ(銭は減らない)。近くの魚は散る
    if (p.sinking) { scatter({ x: p.x, z: p.z, r: baseR }, 0.6); cancel(true); return false; }
    free = state.moonT > 0;
    big = state.item?.id === 'dekapoi';
    p.phase = 'lift'; liftT = T.poi.lift; lv = { x: p.vx, z: p.vz };
    onBeat = !!(state.sawagi?.kind === 'kaeru' && state.sawagi.onBeat);
    // はなした瞬間に紙の上にいる生き物で決まる。上げるあいだは、紙に乗ったまま動く
    taken = survey({ x: p.x, z: p.z, vx: lv.x, vz: lv.z, r: p.r }, state.creatures, onBeat ? T.sawagi.beatLoad : 1, free || big ? PAPERS.nami : PAPERS[state.paper]);
    for (const h of taken.hits) { const c = h.c; c.held = true; c.leave = null; c.vx = c.vz = c.speed = 0; c.pushX = c.pushZ = 0; }
    G.stats.scoops++; if (free) G.stats.moonScoops++;
    G.stats.waterTime += p.t; G.stats.waits++;
    used = free || big ? 'nami' : state.paper;
    // 出目金に後ろから寄せたか
    behind = state.creatures.filter((c) => c.kind === 'demekin' && Math.abs(wrapAngle(Math.atan2(p.x - seen(c).x, p.z - seen(c).z) - c.h)) > 2.2).map((c) => c.id);
    G.emit('scoop', { x: p.x, z: p.z, wet: p.wet, coins: state.coins, moon: free, onBeat, paper: used, cost: 0 });
    return true;
  }

  const splashAll = (p, amount) => {
    for (const c of state.creatures) {
      const d = hyp(c.x - p.x, c.z - p.z), R = T.alert.splashRange;
      if (d < R) startle(c, amount * (1 - d / R), p.x, p.z);
    }
  };

  function resolve() {
    const p = state.poi;
    const unbreakable = free || big || state.moonT > 0;
    const res = resolveScoop({
      poi: { x: p.x, z: p.z, vx: lv.x, vz: lv.z, r: p.r }, creatures: state.creatures,
      kigen: p.kigen, wet: p.wet, unbreakable, loadScale: onBeat ? T.sawagi.beatLoad : 1,
      paper: PAPERS[used], pre: taken,
    });
    for (const h of taken.hits) h.c.held = false;
    const nushi = nushiTouch(p, state.nushi);
    splashAll(p, T.alert.splash);
    const worn = res.wear * (perk.wear ?? 1);
    if (!unbreakable) { p.wear = Math.min(1, p.wear + worn); p.wet = Math.min(1, Math.max(p.wear, p.wet + worn)); }
    const spent = !unbreakable && p.wear >= T.paper.spent - 1e-9;
    if (res.caught.length) {
      const got = res.caught.map(snap);
      const worth = (c) => (c.value ?? SPECIES[c.kind].value) * (SPECIES[c.kind].small && !c.kogani ? perk.small ?? 1 : 1);
      const pay = payout(res.caught, G.carry || 0, worth, unbreakable ? 0 : PAPERS[used].plus || 0);
      G.carry = pay.carry;
      const doubled = !unbreakable && PAPERS[used].mult > 1;
      if (doubled) pay.coins *= PAPERS[used].mult;
      // 後ろ寄せが続くほど、おひねりが増える。正面取りで切れる
      G.chain = res.ushiro ? G.chain + 1 : 0;
      const chainBonus = Math.min(T.alert.chainMax, Math.max(0, G.chain - 1));
      pay.coins += chainBonus;
      if (perk.chain && G.chain >= 2) pay.coins += perk.chain;
      let rainbow = false;
      if (perk.every) {                          // 虹: 5 回目の銭が 2 倍
        p.rainbow = (p.rainbow + 1) % perk.every;
        if (p.rainbow === 0) { rainbow = true; pay.coins *= 2; }
      }
      const fireworks = state.item?.id === 'hanabi';
      if (fireworks) pay.coins *= ITEMS.hanabi.mult;
      if (big) pay.coins *= ITEMS.dekapoi.mult;
      state.coins += pay.coins; G.stats.earned += pay.coins;
      if (onBeat) G.hint('beat');
      if (res.ushiro) G.stats.ushiro++;
      if (res.caught.some((c) => behind.includes(c.id))) G.hint('demekin_back');
      const moons = res.caught.filter((c) => isMoon(c.kind)).length;
      G.stats.hits++; if (free) G.stats.moonHits++;
      G.stats.caught += got.length;
      for (const c of res.caught) {
        G.take(c, 'you');
        recordCatch(store, c);
        state.caught.push(snap(c));
      }
      G.emit('catch', { x: p.x, z: p.z, creatures: got, coins: pay.coins, bonus: pay.bonus, count: pay.count, moon: free, ushiro: res.ushiro, ushiroChain: G.chain, chainBonus, paper: used, doubled, rainbow, hanabi: fireworks, dekapoi: big });
      if (pay.coins > 0) G.emit('coin', { n: pay.coins, x: p.x, z: p.z, total: state.coins });
      if (!free) for (let i = 0; i < moons; i++) addMoon(G);
      if (moons && !free) G.hint('moon', { left: Math.max(0, T.moon.need - state.moon) });
      odaiResult(G, {
        caught: res.caught, spent, paper: used, chain: G.chain,
        behind: res.hits.filter((h) => h.ushiro).map((h) => h.c),
        withFlow: lv.x * state.venue.flow.x + lv.z * state.venue.flow.z > 0,
      });
    } else if (!nushi) {
      G.emit('miss', { x: p.x, z: p.z, reason: res.reason });
      if (res.nearMiss) G.emit('near_miss', { x: p.x, z: p.z, reason: res.reason });
    }
    if (nushi) { nushiHit(G, 'you', p.x, p.z); odaiNushi(G); }
    p.phase = 'cool'; p.down = false; coolT = state.moonT > 0 ? T.poi.moonCooldown : T.poi.cooldown;
    if (big) { big = false; if (state.item?.id === 'dekapoi') endItem(G); }
    // 役目を終えた紙は、獲物が桶に入ってから替わる(失敗ではない)
    if (spent) {
      G.emit('paper_spent', { x: p.x, z: p.z, paper: used });
      if (res.caught.some((c) => c.kind === 'ranchu')) G.hint('ranchu_heavy');
      newPaper();
    }
    p.warn = p.wet >= T.paper.warn;
  }

  // 水の中で傷みが満ちた: ここだけが「破れる」
  function tearInWater() {
    const p = state.poi;
    const sv = p.sinking ? { hits: [], load: 0 } : survey({ x: p.x, z: p.z, vx: p.vx, vz: p.vz, r: p.r }, state.creatures, 1, PAPERS[state.paper]);
    const heavy = sv.hits.reduce((a, h) => (!a || h.load > a.load ? h : a), null);
    G.stats.tears++; G.chain = 0; used = state.paper;
    G.emit('tear', { x: p.x, z: p.z, reason: 'wet', hole: heavy ? { x: heavy.rx, z: heavy.rz } : null,
      load: Math.max(1.15, sv.load / Math.max(0.05, p.strength)), wet: 1, paper: used, lost: sv.hits.map((h) => ({ ...snap(h.c), rx: h.rx, rz: h.rz })) });
    for (const h of sv.hits) { const c = h.c, q = seen(c); c.on = false; bolt(c, rng, Math.atan2(q.x - p.x, q.z - p.z)); }
    splashAll(p, T.alert.tearSplash);
    odaiResult(G, { caught: [], torn: true });
    input.down = false;                       // 一度指をはなすまで、次の紙は入らない
    p.phase = 'cool'; p.down = false; p.sinking = false; p.speed = p.vx = p.vz = 0; p.sag = 0; coolT = T.poi.cooldown;
    newPaper();
  }

  function setPaper(id) {
    const p = state.poi;
    if (state.over || state.night.turning || !Object.hasOwn(PAPERS, id) || p.phase === 'water' || p.phase === 'lift') return false;
    if (id !== 'nami' && (!state.paperOpen || (state.paper !== id && !sheets[id].used && state.coins < G.cost(id)))) return false;
    if (state.paper !== id) { G.useSheet(id); p.strength = strengthNow(); G.emit('paper_change', { id, reason: 'set' }); }
    return true;
  }
  const strengthNow = () => strength(state.poi.kigen, state.poi.wet) * (state.moonT > 0 ? 1 : PAPERS[state.paper].strength);

  function updatePoi(dt) {
    const p = state.poi;
    p.kigen = kigenNow();
    const ox = p.x, oz = p.z;
    const deka = state.item?.id === 'dekapoi';
    if (p.phase === 'up' && input.down && (p.used || state.coins >= G.cost(state.paper) || state.moonT > 0 || deka)) enterWater();
    else if (p.phase === 'water') {
      p.t += dt;
      p.sinking = p.t < (state.moonT > 0 ? T.poi.moonSink : T.poi.sink) - 1e-9;
      if (input.down) {
        const k = 1 - Math.exp(-T.poi.follow * dt);
        p.x += (input.x - p.x) * k; p.z += (input.z - p.z) * k;
      }
      const k = 1 - Math.exp(-T.poi.velSmooth * dt);
      p.vx += ((p.x - ox) / dt - p.vx) * k; p.vz += ((p.z - oz) / dt - p.vz) * k;
      p.speed = hyp(p.vx, p.vz);
      p.travel += hyp(p.x - ox, p.z - oz);
      const slow = state.sawagi?.kind === 'kame' ? T.sawagi.kameWet : 1;
      // 新しい紙の代金は、沈みきった時に払う(その前にやめればただ)
      if (!p.used && !p.sinking && state.moonT <= 0 && !deka) {
        const n = G.cost(state.paper);
        state.coins = Math.max(0, state.coins - n); p.used = true;
        G.emit('pay', { n, paper: state.paper, coins: state.coins });
      }
      if (state.moonT > 0) p.wet = 0;
      else if (!deka) p.wet = Math.min(1, Math.max(p.wet, p.wear) + wetRate(Math.min(p.speed, T.poi.maxSoakSpeed)) * slow * PAPERS[state.paper].wet * (perk.wet ?? 1) * dt);
      if (p.t >= T.hintWait) G.hint('cancel');
      if (p.wet >= 1) tearInWater();
    } else if (p.phase === 'lift') {
      liftT -= dt;
      const k = Math.max(0, liftT / T.poi.lift);
      p.x += lv.x * k * dt; p.z += lv.z * k * dt;
      for (const h of taken.hits) { h.c.x += lv.x * k * dt; h.c.z += lv.z * k * dt; }
      p.speed = 0;
      if (liftT <= 0) resolve();
    } else {
      p.wet = state.moonT > 0 ? 0 : Math.max(p.wear, p.wet - T.poi.dryRate * dt);
      if (p.phase === 'cool') { coolT -= dt; if (coolT <= 0) p.phase = 'up'; }
    }
    p.warn = state.moonT <= 0 && p.wet >= T.paper.warn;
    p.strength = strengthNow();
    updateSag(dt);
  }

  const curPaper = () => (state.moonT > 0 || state.item?.id === 'dekapoi' ? null : PAPERS[state.paper]);

  // 紙のたわみ: 乗っている重み(丈夫さに対する割合)と、その場所(半径 1 の単位)
  function updateSag(dt) {
    const p = state.poi;
    if (p.phase === 'lift') return;
    let sag = 0, x = 0, z = 0;
    if (p.phase === 'water' && !p.sinking) {
      const s = survey({ x: p.x, z: p.z, vx: p.vx, vz: p.vz, r: p.r }, state.creatures, 1, curPaper());
      if (s.load > 0) {
        sag = clamp(s.load / Math.max(0.05, p.strength), 0, 1);
        for (const h of s.hits) { x += h.rx * h.load / s.load; z += h.rz * h.load / s.load; }
      }
    }
    const k = 1 - Math.exp(-12 * dt);
    p.sag += (sag - p.sag) * (p.phase === 'water' ? k : 1);
    if (sag > 0) { p.sagAt.x += (x - p.sagAt.x) * k; p.sagAt.z += (z - p.sagAt.z) * k; }
  }

  G.startTurn = (next) => {
    const p = state.poi, n = state.night;
    turnNext = next; n.turning = 1e-6; state.venue.count = 0; turnT = 0; swapped = false;
    if (p.phase === 'water') {                       // 入れていたポイは、銭を減らさず上がる
      p.phase = 'up'; p.down = false; p.sinking = false; p.speed = p.vx = p.vz = 0; p.sag = 0;
      G.emit('cancel', { x: p.x, z: p.z, sink: false, turn: true });
    }
    G.emit('venue_turn', { next });
  };

  // 替わる 1.2 秒: 時計・濡れ・銭・客は止まり、生き物だけが泳ぐ。まんなかで水が替わる
  function updateTurn(dt) {
    turnT += dt;
    state.night.turning = Math.min(1, turnT / T.turn);
    if (!swapped && turnT >= T.turn / 2) { swapped = true; startVenue(G, turnNext.index); }
    const flow = state.venue.flow;
    const ctx = { rng, first: false, creatures: state.creatures, groups: G.groups, wary: set.wary, stones: state.venue.stones, leaves: state.venue.leaves, flowAt: () => flow, pois: [] };
    updateGroups(G.groups, dt, rng, state.creatures, flow);
    for (const c of state.creatures) updateFish(c, dt, ctx);
    separate(state.creatures, dt);
    if (swapped) trim(G);
    for (let i = state.creatures.length - 1; i >= 0; i--) {
      const c = state.creatures[i];
      if (c.leave && (c.leave.t += dt) >= T.leaveTime) state.creatures.splice(i, 1);
    }
    if (turnT >= T.turn - 1e-9) state.night.turning = 0;
  }

  function tick(dt) {
    if (state.over) return;
    state.t += dt;
    if (state.night.turning) return updateTurn(dt);
    updateEvents(G, dt);
    updateItem(G, dt);
    updateVisitors(G, dt);
    driftStones(G);
    updatePoi(dt);
    const kame = state.sawagi?.kind === 'kame';
    const fdt = kame ? dt * T.sawagi.kameSlow : dt;
    const p = state.poi;
    const flow = state.venue.flow;
    const swirl = state.sawagi?.kind === 'namazu';
    const frozen = state.item?.id === 'hanabi';
    const bait = state.item?.id === 'esa' ? { x: state.item.x, z: state.item.z, r: ITEMS.esa.r } : null;
    const ctx = {
      rng, bait, first: state.venue.index === 0, calmMoon: G.stats.moons === 0, moonShy: moonShy(G), creatures: state.creatures, groups: G.groups, wary: set.wary,
      stones: state.venue.stones, leaves: state.venue.leaves, gather: state.sawagi?.gather || null,
      flowAt: swirl
        ? (c) => { const d = Math.max(1, hyp(c.x, c.z * 0.7)); return { x: c.z * 0.7 / d * 0.9, z: -c.x / d * 0.9 }; }
        : () => flow,
      pois: [
        { x: p.x, z: p.z, vx: p.vx, vz: p.vz, speed: p.speed, inWater: p.phase === 'water', sinking: p.sinking, travel: p.travel, lifting: p.phase === 'lift', main: true, r: baseR, sneak: perk.sneak },     // 特大ポイでも、気づかれ方はふだんと同じ
        ...state.rivals.map((r) => ({ x: r.x, z: r.z, vx: r.vx, vz: r.vz, r: r.r, speed: r.speed, inWater: r.down, main: false })),
      ],
    };
    if (!frozen) updateGroups(G.groups, fdt, rng, state.creatures, flow);
    for (const c of state.creatures) if (!c.held && (!frozen || c.leave)) updateFish(c, fdt, ctx);
    for (const c of state.creatures) {                // 紙が入る水に押される
      if (!c.pushX && !c.pushZ) continue;
      c.x = clamp(c.x + c.pushX * dt, -T.INNER.x, T.INNER.x); c.z = clamp(c.z + c.pushZ * dt, -T.INNER.z, T.INNER.z);
      const k = Math.exp(-T.push.decay * dt); c.pushX *= k; c.pushZ *= k;
      if (hyp(c.pushX, c.pushZ) < 0.05) c.pushX = c.pushZ = 0;
    }
    for (const c of state.creatures) {                // めだか: 1 匹が気づくと群れごと曲がる
      if (c.gid == null || !(c.fleeT > 0) || c.fleeAge > fdt) continue;
      const g = G.groups.get(c.gid);
      if (!g) continue;
      g.h = c.wander; g.kick = 0.8; g.timer = 1.5;
      for (const o of state.creatures) if (o.gid === c.gid && o !== c && !(o.fleeT > 0) && !o.on) { o.alert = Math.max(o.alert, T.alert.flee); o.scareX = c.scareX; o.scareZ = c.scareZ; }
    }
    if (!frozen) separate(state.creatures, fdt);
    updateRivals(G, dt);
    updateSpawns(G, dt);
    updateClock(G, dt);
    trim(G);
    if (!state.over) updateCoins(G);
    if (!state.over && state.t >= T.night.maxTime) G.endNight(false);
  }

  planNight(G);
  startVenue(G, 0, true);
  state.poi.kigen = kigenNow(); state.poi.strength = strengthNow();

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
    scoop, cancel, setPaper,
    // 仕掛けを使う。使えない時は理由を返し、無くならない
    useItem(slot, at) {
      const id = state.items[slot], reason = refuse(G, id);
      if (reason) return { ok: false, reason };
      state.items.splice(slot, 1); store.items.splice(slot, 1);
      startItem(G, id, at);
      return { ok: true, id };
    },
    // 夜を切り上げる(画面の「やめる」)。早じまいではなく、ふつうの結果になる
    endNight() { if (state.over) return false; G.endNight(false); return true; },
    drainEvents() { const e = G.events; G.events = []; return e; },
    // テストと開発用
    debug: G,
    // いま上げたら、の見立て(画面の手引きや自動の手が使う)
    preview() {
      const p = state.poi;
      const s = p.sinking || p.phase !== 'water' ? { hits: [], load: 0 } : survey({ x: p.x, z: p.z, vx: p.vx, vz: p.vz, r: p.r }, state.creatures, 1, curPaper());
      const safe = state.moonT > 0 || state.item?.id === 'dekapoi';
      const worn = wearOf(s, p.kigen, PAPERS[state.paper]) * (perk.wear ?? 1);
      const after = state.moonT > 0 ? 0 : safe ? p.wet : Math.min(1, p.wet + worn);
      return { creatures: s.hits.map((h) => h.c.id), count: s.hits.length, nushi: nushiTouch(p, state.nushi), after,
        spend: !safe && s.hits.length > 0 && p.wear + worn >= T.paper.spent - 1e-9 };
    },
  };
}
