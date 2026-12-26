// おやじのお題(設計 12 章)。その場で必ずできる物だけを出す。
import { T } from './tuning.js';
import { SPECIES } from './species.js';
import { spawn, spawnSchool, edgePoint, venueDef } from './night.js';

export function newOdai(G) {
  const s = G.state, v = venueDef(G), rng = G.rng;
  const list = [['double', 2.5], ['fuchi', 2], ['streak', 1.5]];
  const kinds = [v.formKind === 'tsuki' ? 'wakin' : v.formKind];
  list.push(['kind', 4]);
  if (v.school) list.push(['school', 1.5]);
  if (s.paperOpen) list.push(['usu', 1.5]);
  let r = rng() * list.reduce((a, [, w]) => a + w, 0), id = list[0][0];
  for (const [k, w] of list) { r -= w; if (r <= 0) { id = k; break; } }
  if (s.odai && id === s.odai.id && id !== 'kind') id = 'kind';
  const o = { id, kind: null, n: 0, need: 1, done: false };
  if (id === 'double') o.need = 2;
  if (id === 'streak') o.need = 4;
  if (id === 'kind') { o.kind = kinds[0]; o.need = 2; }
  if (id === 'school') { o.kind = v.school; o.need = 5; }
  s.odai = o;
  G.emit('odai_new', { odai: { ...o } });
}

// お題の生き物がいなくならないように
export function supplyOdai(G) {
  const s = G.state, o = s.odai;
  if (!o || o.done || !o.kind || s.sawagi) return;
  const small = SPECIES[o.kind].small;
  const have = s.creatures.filter((c) => c.kind === o.kind && !c.leave).length;
  if (small) {
    if (have < o.need && !s.mikoshi) spawnSchool(G, o.kind, G.rng.int(6, 8));
  } else if (have < o.need) spawn(G, o.kind, edgePoint(G.rng));
}

function progress(G, n) {
  const s = G.state, o = s.odai;
  o.n = Math.min(o.need, n);
  if (o.n < o.need) return;
  o.done = true; s.odaiDone++;
  s.coins += T.odai.coins; G.stats.earned += T.odai.coins;
  G.emit('odai_done', { id: o.id, kind: o.kind, count: s.odaiDone, coins: T.odai.coins });
  G.emit('coin', { n: T.odai.coins, x: s.poi.x, z: s.poi.z, total: s.coins });
}

// 自分のすくいの結果を数える
export function odaiResult(G, { caught, torn, fuchi, paper }) {
  const o = G.state.odai;
  if (!o || o.done) return;
  if (o.id === 'streak') { if (torn) o.n = 0; else if (caught.length) progress(G, o.n + 1); return; }
  if (!caught.length) return;
  const ofKind = o.kind ? caught.filter((c) => c.kind === o.kind).length : 0;
  if (o.id === 'kind' && ofKind) progress(G, o.n + ofKind);
  else if (o.id === 'school') progress(G, Math.max(o.n, ofKind));
  else if (o.id === 'double') progress(G, Math.max(o.n, caught.length));
  else if (o.id === 'fuchi' && fuchi) progress(G, 1);
  else if (o.id === 'usu' && paper === 'usu') progress(G, 1);
}
