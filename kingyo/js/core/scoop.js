// 設計書 4 章の式。プレイヤーも客も自動の手も、この関数を使う。
import { T } from './tuning.js';
import { SPECIES } from './species.js';
import { clamp, smoothstep, hyp } from './rng.js';

export const strength = (kigen, wet) => kigen * (1 - T.paper.wetLoss * clamp(wet, 0, 1));

export const wetRate = (speed) => T.poi.wetRate + T.poi.wetSpeed * (speed / 6);

export const closeness = (d) => clamp(1 - d / (T.poi.reach * T.poi.R), 0, 1);

export function loadOf(weight, d, relSpeed) {
  const L = T.load;
  return weight * (L.base + L.center * closeness(d)) * (1 + L.rel * Math.min(1, relSpeed / L.relFull));
}

export const tearChance = (load, S) => smoothstep(T.paper.lo, T.paper.hi, load / Math.max(0.05, S));

export const creatureVel = (c) => ({ x: (c.vx ?? Math.sin(c.h) * c.speed), z: (c.vz ?? Math.cos(c.h) * c.speed) });

export const creatureWeight = (c) => (c.weight ?? SPECIES[c.kind].weight) * (0.6 + 0.4 * (c.size ?? 1));

// poi: {x,z,vx,vz}。あたりの範囲にいる生き物と、重さを返す(乱数は使わない)
export function survey(poi, creatures, loadScale = 1) {
  const hits = [], edge = [];
  let load = 0, relMax = 0, closeMax = 0;
  for (const c of creatures) {
    if (c.gone || c.y > 0.15) continue;            // 跳んでいる最中はすくえない
    const d = hyp(c.x - poi.x, c.z - poi.z);
    if (d > T.poi.reach * T.poi.R) { if (d < 1.3 * T.poi.R) edge.push(c); continue; }
    const v = creatureVel(c);
    const rel = hyp(v.x - (poi.vx || 0), v.z - (poi.vz || 0));
    const l = loadOf(creatureWeight(c), d, rel) * loadScale;
    load += l; relMax = Math.max(relMax, rel); closeMax = Math.max(closeMax, closeness(d));
    hits.push({ c, d, rel, load: l });
  }
  return { hits, edge, load, relMax, closeMax };
}

// 実際の「上げ」。rng を使うのは すり抜け と 破れ の 2 つだけ。
export function resolveScoop({ poi, creatures, kigen, wet, rng, unbreakable = false, loadScale = 1 }) {
  const pre = survey(poi, creatures, loadScale);
  const slipped = [];
  if (!unbreakable) {
    for (const h of pre.hits) {
      if (h.c.alert > T.poi.slipAlert && h.d > T.poi.slipRing * T.poi.R && rng() < T.poi.slipChance) slipped.push(h.c);
    }
  }
  const caughtHits = pre.hits.filter((h) => !slipped.includes(h.c));
  const load = caughtHits.reduce((s, h) => s + h.load, 0);
  const S = strength(kigen, wet);
  const p = unbreakable ? 0 : tearChance(load, S);
  const torn = caughtHits.length > 0 && !unbreakable && rng() < p;
  let reason = null;
  if (torn) reason = wet > 0.45 ? 'wet' : pre.relMax > 1.8 ? 'speed' : pre.closeMax > 0.45 ? 'center' : 'heavy';
  else if (!caughtHits.length) reason = slipped.length ? 'slip' : pre.edge.length ? 'edge' : 'empty';
  return {
    caught: torn ? [] : caughtHits.map((h) => h.c),
    lost: torn ? caughtHits.map((h) => h.c) : [],
    slipped, edge: pre.edge, torn, p, load, strength: S, reason,
    nearMiss: (torn && p < T.nearMissP) || (!torn && !caughtHits.length && slipped.length > 0),
  };
}

// 銭と数え方。small は 3 匹で 1 匹・1 枚。carry は端数の持ちこし。
export function payout(caught, carry = 0, valueOf = (c) => c.value ?? SPECIES[c.kind].value) {
  let coins = 0, small = 0, big = 0;
  for (const c of caught) {
    if (SPECIES[c.kind].small) small++; else { big++; coins += valueOf(c); }
  }
  const s = carry + small;
  coins += Math.floor(s / 3);
  const count = big + Math.floor(small / 3);
  const bonus = count >= 5 ? T.multiBonus[5] : (T.multiBonus[count] || 0);
  return { coins: coins + bonus, bonus, count, carry: s % 3 };
}
