// 自動プレイ用の小さな操作係。ゲームの入口(walk/interact/advance/battle*)だけを使う。
import { Game } from '../../js/core.js';
import { Store } from '../../js/save.js';
import { MAPS, DIRV, DIRS } from '../../js/maps.js';
import { SKILLS } from '../../js/params.js';

export function memStorage() { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m, get length() { return m.size; }, key: i => [...m.keys()][i] }; }
export function makeGame(seed = 42, storage = memStorage()) { let t = 0; const g = new Game({ store: new Store(storage), now: () => t * 1000 }); g.__storage = storage; g.__tick = d => { t += d; }; g.newGame('ユウ', seed); return g; }

const key = (m, x, y) => m + ':' + x + ',' + y;
// 地図をまたぐ最短経路(ワープも辺)。goal(m,x,y) が真のマスまで。symbols: 通ってよいシンボルの id
export function findPath(g, goal, { allowSym = null } = {}) {
  const p = g.save.pos, start = [p.map, p.x, p.y], seen = new Map([[key(...start), null]]), q = [start];
  while (q.length) {
    const cur = q.shift(); const [m, x, y] = cur;
    if (goal(m, x, y)) { const out = []; let k = key(...cur); while (seen.get(k)) { const [pk, d] = seen.get(k); out.push(d); k = pk; } return out.reverse(); }
    const M = MAPS[m];
    for (const d of DIRS) {
      const nx = x + DIRV[d][0], ny = y + DIRV[d][1]; if (!M.inb(nx, ny)) continue;
      const sym = g.symbolAt(m, nx, ny);
      if (sym && !(allowSym && allowSym(sym))) continue;
      if (!sym && g.isBlocked(M, nx, ny)) continue;
      let tm = m, tx = nx, ty = ny; const w = M.warps[nx + ',' + ny];
      if (w) { tm = w.to; tx = w.tx; ty = w.ty; }
      const k2 = key(tm, tx, ty); if (seen.has(k2)) continue;
      seen.set(k2, [key(m, x, y), d]); q.push([tm, tx, ty]);
    }
  }
  return null;
}
// 経路どおりに歩く。途中で会話・戦闘が起きたら onBusy に任せる
export function follow(g, path, onBusy) {
  for (const d of path) {
    g.__tick(0.4); g.tickFeed(0.4);
    if (g.busy()) { if (!onBusy || onBusy() === false) return 'again'; }
    const r = g.walk(d);
    if (r.bump) { if (onBusy) onBusy(); return 'again'; }
    if (!r.moved) { return false; }
    if (g.busy()) { if (onBusy) onBusy(); }
  }
  return true;
}
export function goAdjacent(g, mapId, tx, ty, onBusy, allowSym, depth = 0) {
  if (depth > 12) return false;
  // tx,ty の隣のマスへ行き、そちらを向く
  let best = null;
  for (const d of DIRS) { const ax = tx - DIRV[d][0], ay = ty - DIRV[d][1]; const path = findPath(g, (m, x, y) => m === mapId && x === ax && y === ay, { allowSym }); if (path && (!best || path.length < best.path.length)) best = { path, d, ax, ay }; }
  if (!best) return false;
  const r = follow(g, best.path, onBusy);
  if (r === 'again') return goAdjacent(g, mapId, tx, ty, onBusy, allowSym, (depth || 0) + 1);
  if (!r) return false;
  g.save.pos.dir = best.d; return true;
}
export function goTo(g, mapId, x, y, onBusy, allowSym, depth = 0) {
  if (depth > 12) return false;
  const path = findPath(g, (m, px, py) => m === mapId && px === x && py === y, { allowSym }); if (!path) return false;
  const r = follow(g, path, onBusy); if (r === 'again') return goTo(g, mapId, x, y, onBusy, allowSym, depth + 1); return !!r;
}

// ---- 戦闘の打ち方 ----
export function fightBattle(g, { style = 'normal', maxRounds = 60 } = {}) {
  const b = g.battle; let rounds = 0; const stat = { cleared: 0 };
  while (g.battle === b && b.phase === 'input' && rounds++ < maxRounds) {
    // コメントが流れる間、少し待つ
    for (let i = 0; i < 4; i++) { g.__tick(0.7); g.tickFeed(0.7); }
    if (style !== 'lazy') {
      for (const it of [...g.feed.items]) {
        if (it.kind === 'odai' && style !== 'noodai' && b.odai.length < 2) g.tapComment(it.id);
        else if (it.kind === 'arashi' && it.owner !== 'arashi') g.tapComment(it.id);
        else if (it.kind === 'ouen' && style === 'good') g.tapComment(it.id);
        else if (it.kind === 'shiji' && style === 'good' && it.owner !== 'shiji') g.tapComment(it.id);
        else if (it.kind === 'regular' && (it.regId === 'nanashi' || it.regId === 'haha') && style === 'good') g.tapComment(it.id);
      }
    }
    g.autoDialog();
    for (const a of b.alive('ally')) g.battleSubmit(a.id, chooseAct(g, b, a, style));
    g.battleRun(); g.autoDialog();
    if (style === 'good') { stat.cleared = b.odaiAll.filter(o => o.status === 'cleared').length; }
  }
  return stat;
}
function chooseAct(g, b, a, style) {
  const tgt = b.firstAlive();
  const needHeal = b.alive('ally').filter(x => x.hp / x.maxHp < 0.5).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
  const hasFireTarget = b.alive('enemy').some(e => e.weak.fire);
  const odaiTypes = b.odai.filter(o => o.status === 'pending').map(o => o.id);
  const boss = b.boss;
  if (style === 'turtle') { if (a.id === 'pico' && needHeal && a.mp >= 3) return { cmd: 'skill', skill: 'choi', target: needHeal.id }; if (b.cry > 0 || b.round % 3 === 0) return { cmd: 'appeal' }; if (a.id === 'yu' && b.round % 2 === 1) return { cmd: 'attack', target: tgt.id }; return { cmd: 'guard' }; }
  if (odaiTypes.includes('odai.guard') && !b.odaiAll.some(o => o.id === 'odai.guard' && o.n >= 1) && a.id === 'pico') return { cmd: 'guard' };
  if (odaiTypes.includes('odai.appeal3') && b.appealCount < 3 && a.id === 'pico') return { cmd: 'appeal' };
  if (a.id === 'pico') {
    if (needHeal && a.mp >= 3 && !odaiTypes.includes('odai.noheal')) return { cmd: 'skill', skill: 'choi', target: needHeal.id };
    if (boss && b.cry > 0) return { cmd: 'appeal' };
    if (b.live.heat < 40 && b.appealCount < 2) return { cmd: 'appeal' };
    if (needHeal && g.save.items.yakusou && !odaiTypes.includes('odai.noitem') && !odaiTypes.includes('odai.noheal')) return { cmd: 'item', item: 'yakusou', target: needHeal.id };
    return { cmd: 'attack', target: tgt };
  }
  // ユウ
  if (needHeal && needHeal.id === 'yu' && g.save.items.yakusou && !odaiTypes.includes('odai.noitem') && !odaiTypes.includes('odai.noheal') && a.hp / a.maxHp < 0.35) return { cmd: 'item', item: 'yakusou', target: 'yu' };
  const tiers = b.prayerTiers();
  if (style === 'good' && tiers[1].ok && b.alive('enemy').length >= 1 && boss) return { cmd: 'prayer', tier: 'm' };
  if (hasFireTarget && a.skills.includes('fire') && a.mp >= SKILLS.fire.mp) return { cmd: 'skill', skill: 'fire', target: tgt };
  if (a.skills.includes('ki') && a.mp >= 3 && b.enemies[tgt].hp > 30) return { cmd: 'skill', skill: 'ki', target: tgt };
  return { cmd: 'attack', target: tgt };
}
