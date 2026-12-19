// 同時攻略の bot(race.test.mjs と調整用の scratch が使う)。ユウの歩きは格子の最短経路、キラは race.js の kiraAdvance。
import { MAPS } from '../../js/maps.js';
import { G } from '../../js/mapkit.js';
import { RNG } from '../../js/rng.js';
import { raceInit, kiraAdvance, claim, clashCheck, clashResolve, stormAt, backPull } from '../../js/data/ch4/race.js';
export const U = MAPS.iseki_ue, D = U.race;
export const mkG = seed => ({ save: { seed, streams: { count: 0 }, ch4: { race: { lastSigma: 0.30 } } } });
const free = (x, y) => !U.b[U.i(x, y)] && ![G.SBRIDGE].includes(U.g[U.i(x, y)]);   // 扉は レバーを引いて通る前提(+60 歩)
const cache = new Map();
const distMap = from => { const k = from.join(','); if (cache.has(k)) return cache.get(k); const d = new Int32Array(U.w * U.h).fill(-1), q = [from]; d[U.i(...from)] = 0; for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (U.inb(nx, ny) && d[U.i(nx, ny)] < 0 && free(nx, ny)) { d[U.i(nx, ny)] = d[U.i(x, y)] + 1; q.push([nx, ny]); } } } cache.set(k, d); return d; };
export const dist = (a, b) => distMap(b)[U.i(...a)];
export const J = Object.fromEntries(D.jin.map(j => [j.id, j]));
const NEAR_SIDE = ['s1', 's2', 's4', 's3', 'xA', 'xB'];
// strategy: 'main' 本道だけ / 'side' 寄り道を全部先に回ってから本道 / 'mix' 本道と近い寄り道を混ぜる。battleP = 1 マスあたりの戦闘の確率
const SIDE_UNTIL = 130;   // 「寄り道を先に回る bot」は、配信時計 130 秒まで寄り道を回ってから本道へ向かう
export function sim(strategy, seed, { battleP = 0.02, END = 600, win = 0.7 } = {}) {
  const rng = new RNG((seed * 2654435761) >>> 0), r = raceInit(mkG(seed), U);
  let pos = [4, 21], clock = 0, mainGot = 0, sideGot = 0, sideDone = false; const left = new Set(D.jin.map(j => j.id));
  const allowed = j => strategy === 'main' ? j.kind === 'main' : strategy === 'side' ? (j.kind === 'side' && !sideDone) || (j.kind === 'main' && sideDone) : (j.kind === 'main' || NEAR_SIDE.includes(j.id));
  const pickNext = () => {
    let best = null, bd = 1e9;
    for (const id of [...left]) { const j = J[id]; if (r.jin[id]) { left.delete(id); continue; } if (!allowed(j)) continue; const d = dist(pos, [j.x, j.y]) + (id === 's7' ? 60 : 0); if (d < bd) { bd = d; best = j; } }
    if (strategy === 'side' && !sideDone && (!best || clock >= SIDE_UNTIL)) { sideDone = true; return pickNext(); }
    return best;
  };
  while (clock < END) {
    const j = pickNext(); if (!j) break;
    const d = dist(pos, [j.x, j.y]) + (j.id === 's7' ? 60 : 0); let arrived = true;
    for (let s = 0; s < d; s++) {
      clock++; const st = stormAt(clock); backPull(r, clock);
      kiraAdvance(r, st.on ? 0 : 1, !st.on && rng.next() < battleP ? 1 : 0);
      if (r.jin[j.id]) { left.delete(j.id); arrived = false; break; }
      if (clock >= END) { arrived = false; break; }
    }
    if (!arrived) continue;
    pos = [j.x, j.y]; left.delete(j.id);
    if (j.kind === 'main' && clashCheck(r, j.id, clock)) { if (rng.next() < win) { clashResolve(r, j.id, 'win'); mainGot++; } else clashResolve(r, j.id, 'yield'); }
    else { const c = claim(r, j.id, 'yu'); if (c && !c.mirage) { if (j.kind === 'main') mainGot++; else sideGot++; } }
  }
  return { sigma: r.sigma, mainGot, sideGot };
}
export function stats(strategy, N = 2000, o = {}) {
  let sg = 0, mg = 0, sd = 0, ge4 = 0, ge1 = 0; for (let i = 1; i <= N; i++) { const x = sim(strategy, i, o); sg += x.sigma; mg += x.mainGot; sd += x.sideGot; if (x.mainGot >= 4) ge4++; if (x.mainGot >= 1) ge1++; }
  return { sigma: +(sg / N).toFixed(3), main: +(mg / N).toFixed(2), side: +(sd / N).toFixed(2), ge4: ge4 / N, ge1: ge1 / N };
}
