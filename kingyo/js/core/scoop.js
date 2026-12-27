// 設計書 4 章の式。プレイヤーも客も自動の手も、この関数を使う。
import { T } from './tuning.js';
import { SPECIES } from './species.js';
import { clamp, smoothstep, hyp } from './rng.js';

// 画面で見えている位置(ポイの面の上)。当たりの判定は、すべてこれを通す
export function seenAt(x, y, z) {
  const { H, zc, poiY } = T.view, k = (H - poiY) / (H - (y ?? poiY));
  return { x: x * k, z: zc + (z - zc) * k };
}
// 当たりの点は、見た目の体の中心(原点から頭の向きへ mid だけ前)
export function seen(c) {
  const m = (c.mid ?? SPECIES[c.kind].mid) * (c.size ?? 1), h = c.h ?? 0;
  return seenAt(c.x + Math.sin(h) * m, c.y, c.z + Math.cos(h) * m);
}
// 体の太い生き物は、体の半分が紙に乗っていれば入る(届く半径を少し足す。R の倍数)
export const reachOf = (c, R = T.poi.R) => (T.poi.reach + (c.grip ?? SPECIES[c.kind].grip)) * R;

// ポイから、主の体(向き h にそった線分)までの距離
export function nushiDist(poi, n) {
  const sx = Math.sin(n.h), sz = Math.cos(n.h), N = T.nushi;
  const a = seenAt(n.x + sx * N.tail, n.y, n.z + sz * N.tail), b = seenAt(n.x + sx * N.head, n.y, n.z + sz * N.head);
  const dx = b.x - a.x, dz = b.z - a.z;
  const u = clamp(((poi.x - a.x) * dx + (poi.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return hyp(poi.x - a.x - dx * u, poi.z - a.z - dz * u);
}
export const nushiTouch = (poi, n) => !!n && !n.done && nushiDist(poi, n) <= T.nushi.reach * (poi.r ?? T.poi.R);

export const strength = (kigen, wet) => kigen * (1 - T.paper.wetLoss * clamp(wet, 0, 1));

export const wetRate = (speed) => T.poi.wetRate + T.poi.wetSpeed * (speed / 6);

export const closeness = (d, R = T.poi.R) => clamp(1 - d / (T.poi.reach * R), 0, 1);

export function loadOf(weight, d, relSpeed, R = T.poi.R) {
  const L = T.load;
  return weight * (L.base + L.center * closeness(d, R)) * (1 + L.rel * Math.min(1, relSpeed / L.relFull));
}

export const tearChance = (load, S) => smoothstep(T.paper.lo, T.paper.hi, load / Math.max(0.05, S));

export const creatureVel = (c) => ({ x: (c.vx ?? Math.sin(c.h) * c.speed), z: (c.vz ?? Math.cos(c.h) * c.speed) });

export const creatureWeight = (c) => (c.weight ?? SPECIES[c.kind].weight) * (0.6 + 0.4 * (c.size ?? 1));

// poi: {x,z,vx,vz}。あたりの範囲にいる生き物と、重さを返す(乱数は使わない)
export const isBig = (c) => SPECIES[c.kind].weight >= SPECIES.demekin.weight;

// paper: PAPERS の 1 つ。見えている生き物は、逃げていても全部数える
export function survey(poi, creatures, loadScale = 1, paper = null) {
  const R = poi.r ?? T.poi.R;                        // 客のポイは小さい(r = 0.8)
  const hits = [], edge = [];
  let load = 0, relMax = 0, closeMax = 0;
  for (const c of creatures) {
    if (c.gone || c.held || c.y > 0.15) continue;   // 跳んでいる最中と、だれかの紙の上はすくえない
    const q = seen(c), d = hyp(q.x - poi.x, q.z - poi.z);
    if (d > reachOf(c, R) + 1e-9) { if (d < 1.3 * R) edge.push(c); continue; }
    const v = creatureVel(c);
    const rel = hyp(v.x - (poi.vx || 0), v.z - (poi.vz || 0));
    // 後ろ寄せ: 寄せ始めと乗った時の向きで決まる(fish.js)。少し止まっても消えない
    const ushiro = !!(c.on && c.fromBack);
    const l = loadOf(creatureWeight(c), d, rel, R) * loadScale * (ushiro ? T.alert.ushiro : 1) * (paper?.big && isBig(c) ? paper.big : 1);
    load += l; relMax = Math.max(relMax, rel); closeMax = Math.max(closeMax, closeness(d, R));
    hits.push({ c, d, rel, load: l, ushiro, rx: (q.x - poi.x) / R, rz: (q.z - poi.z) / R });
  }
  if (paper?.multi && hits.length >= 2) {            // 薄紙に 2 匹は重すぎる
    for (const h of hits) h.load *= paper.multi;
    load *= paper.multi;
  }
  return { hits, edge, load, relMax, closeMax };
}

// 乾いた紙の守り: 軽い生き物 1〜2 匹のときの上限
export function safeCap(sv, wet, paper) {
  const S = T.safe;
  if (wet >= S.wet || !sv.hits.length || sv.hits.length > 2 || sv.hits.some((h) => SPECIES[h.c.kind].weight > S.weight)) return 1;
  return sv.hits.length === 1 ? 0 : paper?.multi ? 1 : S.two;
}
export const tearRisk = (sv, strengthNow, wet, paper) => Math.min(safeCap(sv, wet, paper), tearChance(sv.load, strengthNow));

// 実際の「上げ」。rng を使うのは破れだけ。pre は、はなした瞬間の survey
export function resolveScoop({ poi, creatures, kigen, wet, rng, unbreakable = false, loadScale = 1, paper = null, pre = null }) {
  pre = pre || survey(poi, creatures, loadScale, paper);
  const caughtHits = pre.hits.filter((h) => !h.c.gone);
  const load = caughtHits.reduce((s, h) => s + h.load, 0);
  const S = strength(kigen, wet) * (paper?.strength ?? 1);
  const p = unbreakable ? 0 : tearRisk({ hits: caughtHits, load }, S, wet, paper);
  const torn = caughtHits.length > 0 && !unbreakable && rng() < p;
  let reason = null;
  if (torn) reason = wet > 0.45 ? 'wet' : caughtHits.length > 1 ? 'over' : pre.relMax > 1.8 ? 'speed' : 'heavy';
  else if (!caughtHits.length) reason = pre.edge.length ? 'edge' : 'empty';
  const heavy = caughtHits.reduce((a, h) => (!a || h.load > a.load ? h : a), null);
  return {
    ushiro: !torn && caughtHits.some((h) => h.ushiro),
    hole: heavy ? { x: heavy.rx, z: heavy.rz } : null, ratio: load / Math.max(0.05, S), hits: caughtHits,
    caught: torn ? [] : caughtHits.map((h) => h.c),
    lost: torn ? caughtHits.map((h) => h.c) : [],
    fuchi: !torn && isFuchi(caughtHits, poi.r ?? T.poi.R),
    edge: pre.edge, torn, p, load, strength: S, reason,
    nearMiss: torn && p < T.nearMissP,
  };
}

// 銭と数え方。small は 3 匹で 1 匹と数え、銭は「species の value」を 3 匹ぶんで受け取る。
// carry は端数(銭の 1/3 単位)の持ちこし。
export function payout(caught, carry = 0, valueOf = (c) => c.value ?? SPECIES[c.kind].value, plus = 0) {
  let coins = 0, small = 0, units = carry, big = 0;
  for (const c of caught) {
    if (SPECIES[c.kind].small) { small++; units += valueOf(c); } else { big++; coins += valueOf(c); }
  }
  coins += Math.floor(units / 3);
  const count = big + Math.floor(small / 3);
  const bonus = (count >= 5 ? T.multiBonus[5] : (T.multiBonus[count] || 0)) + (count >= 2 ? plus : 0);
  return { coins: coins + bonus, bonus, count, carry: units % 3 };
}

// ふち受け: すくった全部が、ふち(0.6R 以上)だったか
export const isFuchi = (hits, R = T.poi.R) => hits.length > 0 && hits.every((h) => h.d >= T.fuchi.ring * R);
