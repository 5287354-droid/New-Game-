// 自動プレイ用の小さな操作係。ゲームの入口(walk/interact/advance/battle*)だけを使う。
import { Game } from '../../js/core.js';
import { Store } from '../../js/save.js';
import { MAPS, DIRV, DIRS } from '../../js/maps.js';
import { SKILLS } from '../../js/params.js';
import * as CB from '../../js/crewbattle.js';
import { solutionFromSeed, doorDest } from '../../js/data/ch2/lostdata.js';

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
      let tm = m, tx = nx, ty = ny; let w = M.warps[nx + ',' + ny];
      if (w && w.needCh && g.unlockedCh() < w.needCh) continue;        // まだ開いていない出口
      if (w && w.lost) { const ex = g.live && g.live.ext; if (!ex) continue; const dd = doorDest(w.lost.room, w.lost.side, solutionFromSeed(ex.seed)); w = { to: dd.map, tx: dd.x, ty: dd.y }; }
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
    if (!r.moved) { return /^(sunaumi|iseki_oku)$/.test(g.save.pos.map) ? 'again' : false; }   // 流砂で押されて道がずれた(第4章)→ 道を引きなおす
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
    if (b.dirs) bossPre(g, b, style);
    for (const a of b.alive('ally')) {
      if (b.inputs[a.id]) continue;
      const tc = style === 'noTete' || (b.endure > 1) ? [] : CB.teteChoices(b, a); if (tc.length && b.boss) { g.battleSubmit(a.id, { cmd: 'tete', pair: tc[0].key, target: b.firstAlive() }); continue; }
      g.battleSubmit(a.id, chooseAct(g, b, a, style));
    }
    g.battleRun(); g.autoDialog();
    if (g.battle === b) { g.afterRound(); cardPolicy(g, style); g.autoDialog(); }
    if (style === 'good') { stat.cleared = b.odaiAll.filter(o => o.status === 'cleared').length; }
  }
  return stat;
}
// 凸カードの選び方(ふつうの人):悪い凸は断る。手がかり(しっぽ・名前の二重)があれば見破る。それ以外は迎える。
export function cardPolicy(g, style = 'normal') {
  let n = 0;
  while (g.screen && g.screen.type === 'totsu' && n++ < 8) {
    const c = g.screen.card, bad = c.bad, clue = c.tail || c.clues.some(k => k.true) || c.leaf || c.revealed === 'bake';
    let id;
    if (style === 'lazy') id = 'tt-refuse'; else if (bad) id = style === 'good' ? 'tt-fight' : 'tt-refuse'; else if (c.revealed === 'real') id = 'tt-accept'; else if (clue && c.canExpose) id = 'tt-expose'; else id = style === 'turtle' ? 'tt-refuse' : 'tt-accept';
    g.screen.act(id); g.autoDialog();
    if (g.battle && g.mode === 'LIVE_BATTLE' && !g.battle.__seen) { g.battle.__seen = true; return; }
  }
}
// ---- 第3章のボス「映らない女」(方角の札)の打ち方。見える情報だけを使う:コメントの向き(e.calls の d だけ)、照らした結果、自分の信用度 ----
const bossOf = b => b.enemies.find(e => e.id === 'utsuranai' && e.alive);
const majority = calls => { const n = [0, 0, 0, 0]; for (const c of calls) n[c.d]++; const m = Math.max(...n); return m ? n.indexOf(m) : null; };
export function bossPre(g, b, style) {
  const e = bossOf(b); if (!e) return;
  if (e.ph === 3 && style === 'good') { const it = g.feed.items.find(i => i.owner === 'mie'); if (it) g.tapComment(it.id); }
  if (style === 'good' && e.ph < 3 && !e.lit && !e.fixed && e.scanFor !== b.round) {
    const calls = e.calls || [];
    if (!calls.some(c => c.who !== 'gen')) { const g1 = majority(calls), order = g1 == null ? [0, 1, 2, 3] : [g1, ...[0, 1, 2, 3].filter(d => d !== g1)]; for (const d of order.slice(0, 2)) { if (e.lit || !b.canFlash()) break; if (!(b.checked && b.checked.has(d))) b.flash(d); } }
  }
}
export function bossDir(b, e, hedge = 0) {
  if (e.fixed || e.lit) return e.dirIdx;
  if (e.scanFor === b.round) return e.scanDir;
  const calls = e.calls || [], reg = calls.filter(c => c.who !== 'gen'), left = [0, 1, 2, 3].filter(d => !(b.checked && b.checked.has(d)));
  let first = reg.length ? reg[0].d : majority(calls); if (first == null || !left.includes(first)) first = left[0];
  if (!hedge) return first; const rest = left.filter(d => d !== first); return rest[(hedge - 1) % Math.max(1, rest.length)] ?? first;
}
function dirAct(g, b, a, style) {
  const e = bossOf(b); if (!e) return { cmd: 'attack', target: 0 };
  if (style === 'lazy') { const nh = b.alive('ally').filter(x => x.hp / x.maxHp < 0.5).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0]; if (a.id === 'pico' && nh && a.mp >= 3) return { cmd: 'skill', skill: 'choi', target: nh.id }; return { cmd: 'sweep', target: 0 }; }
  const hedge = style === 'good' && a.id === 'mira' ? 1 : 0, d = bossDir(b, e, hedge);
  const needHeal = b.alive('ally').filter(x => x.hp / x.maxHp < 0.45).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
  if (a.id === 'pico') {
    if (needHeal && a.mp >= 3) return { cmd: 'skill', skill: 'choi', target: needHeal.id };
    if (style === 'good' && b.round % 2 === 1 && e.ph < 3 && e.lastScan !== b.round - 1 && !e.fixed) return { cmd: 'skill', skill: 'kaku', target: d };
    if (b.live.heat < 40 && b.appealCount < 2) return { cmd: 'appeal' };
    return { cmd: 'attack', target: d };
  }
  if (a.id === 'yu' && e.lit && a.skills.includes('fire') && a.mp >= SKILLS.fire.mp) return { cmd: 'skill', skill: 'fire', target: d };
  if (a.id === 'yu' && needHeal && needHeal.id === 'yu' && g.save.items.yakusou && a.hp / a.maxHp < 0.35) return { cmd: 'item', item: 'yakusou', target: 'yu' };
  if (a.id === 'mira' && a.skills.includes('haya') && a.mp >= SKILLS.haya.mp) return { cmd: 'skill', skill: 'haya', target: d };
  return { cmd: 'attack', target: d };
}
// 第5章:管理人の「夜明けまで耐えろ」(b.endure > 0)の打ち方 = 防御・回復・芽を刈る。眠気が高ければ道具
function endureAct(g, b, a, style) {
  const need = b.alive('ally').filter(x => x.hp / x.maxHp < 0.55).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0], L = b.live;
  if (a.id === 'pico' && need && a.mp >= 3) return { cmd: 'skill', skill: 'choi', target: need.id };
  if ((L.sleep || 0) >= 75 && style !== 'noZZ') { for (const it of ['coffee', 'nemuke']) if (g.save.items[it] > 0) return { cmd: 'item', item: it, target: a.id }; }
  if (need && need.id === a.id && g.save.items.yakusou && a.hp / a.maxHp < 0.4) return { cmd: 'item', item: 'yakusou', target: a.id };
  const sp = b.enemies.find(e => e.id === 'take' && e.alive); if (sp && a.id !== 'pico') return { cmd: 'attack', target: sp.idx };
  return { cmd: 'guard' };
}
function chooseAct(g, b, a, style) {
  if (b.endure > 0) return endureAct(g, b, a, style);
  if (a.id === 'luna' && style === 'persuade' && b.enemies.some(e => e.id === 'kageluna' && e.alive)) return { cmd: 'skill', skill: 'soukao', target: 'luna' };
  if (b.dirs) return dirAct(g, b, a, style);
  if (a.id === 'mira') { const ts = b.enemies.filter(e => e.alive && !e.decoy); const tg = ts.length ? ts[0].idx : b.firstAlive(); if (!b.enemies[tg].stolenFrom && !b.boss && !a.did) { a.did = true; return { cmd: 'skill', skill: 'nusumu', target: tg }; } if (a.mp >= SKILLS.haya.mp) return { cmd: 'skill', skill: 'haya', target: tg }; return { cmd: 'attack', target: tg }; }
  if (a.id === 'yu' && b.enemies.some(e => e.id === 'tanuki_b' && e.alive && e.p3 && !e.noAttack)) return { cmd: 'totsuru' };
  const tgt = b.firstAlive();
  // 段2の仲間(チップ・ルナ)。てぇてぇが撃てるなら撃つ(ルナは style 'kiss' で投げキッス連打=BAN の検証用)
  if (a.id === 'chip') {
    if (a.skills.includes('camera') && a.mp >= SKILLS.camera.mp && !b.setups.some(x => x.owner === 'chip' && x.kind === 'camera')) return { cmd: 'skill', skill: 'camera', target: tgt };
    if (a.skills.includes('noise') && a.mp >= SKILLS.noise.mp && b.live.micOff) return { cmd: 'skill', skill: 'noise', target: tgt };
    return { cmd: 'attack', target: tgt };
  }
  if (a.id === 'luna') {
    if (style === 'kiss' && a.mp >= SKILLS.kiss.mp && !b.live.banStop) return { cmd: 'skill', skill: 'kiss', target: tgt };
    if (a.skills.includes('tarot') && a.mp >= SKILLS.tarot.mp && b.round % 3 === 1) return { cmd: 'skill', skill: 'tarot', target: tgt };
    if (a.skills.includes('kiss') && a.mp >= SKILLS.kiss.mp && b.boss && (b.live.ban || 0) < 40 && b.round % 2 === 0) return { cmd: 'skill', skill: 'kiss', target: tgt };
    return { cmd: 'attack', target: tgt };
  }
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
