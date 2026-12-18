// 第2章の自動プレイ(autoplay2 と sim が共有)。ゲームの入口(walk/interact/advance/battle*)だけを使う。
import { makeGame, goAdjacent, goTo, fightBattle, cardPolicy } from './bot.mjs';
import { MAPS } from '../../js/maps.js';
import { levelFor } from '../../js/params.js';

// 第1章をクリアした直後の状態(S0 = 登録者。第1章の自動プレイの終わりは S=90〜130 / Lv6〜7)
export function ch1Cleared(seed, { S0 = 108 } = {}) {
  const g = makeGame(seed); g.autoDialog(); const sv = g.save;
  Object.assign(sv.flags, { E02: true, E03: true, E04: true, E05: true, E08: true, E12: true, E13: true, E15: true, E16: true, E18: true, odaiFirst: true, tutBattle: true, reachedForest: true });
  sv.bossDown = true; sv.bossesDown = { doutou: true }; sv.chapters = { unlocked: 2, cleared: [1] }; sv.streams.count = 2; sv.legendLoss = { doutou: false };
  sv.regulars.migihidari = { on: true }; sv.regulars.odaijin = { on: true }; sv.regulars.yakin = { on: true }; sv.sub = S0; sv.coins = 300; sv.items = { yakusou: 3 }; sv.bond.pico = 40;
  sv.kikaku['hajimari:none'] = { H: 0.55, last: 1 }; sv.kikaku['uramori:boss'] = { H: 0.55, last: 2 };
  g.syncFloor(); g.healAll(); sv.pos = { map: 'hajimari', x: 9, y: 44, dir: 'down' };
  return g;
}
export const mkBusy = (g, style) => () => { if (g.battle) { fightBattle(g, { style, maxRounds: 80 }); } cardPolicy(g, style); g.autoDialog(boardPolicy); if (g.screen && g.screen.type === 'break') return true; return !g.busy(); };
const boardPolicy = d => (d.lines[0] && /募集文/.test(d.lines[0].t)) ? 1 : 0;

// 計測用(SIM_DESK):机に機材を置いて配信する。未設定なら何もしない(ゴールデンは動かない)。
//   shop = 第 2 章で買える宿の機材だけ / all = 第 2 章までに手に入る機材をぜんぶ(上限)
import * as DKM from '../../js/desk.js';
function deskFor(g) {
  const m = process.env.SIM_DESK; if (!m || g.live) return; const sv = g.save; DKM.ensureDesk(sv);
  const ids = m === 'all' ? ['mic', 'ring', 'alarm', 'hpmon', 'drone', 'win2', 'soundproof', 'speaker', 'vote', 'voice', 'yoyaku', 'green'] : ['mic', 'ring', 'alarm', 'hpmon'];
  for (const id of ids) sv.devices[id] = true; g.deskAuto({ vote: false, endure: false, night: false });
}
export function startPlan(g, key, onBusy) {
  if (g.save.pos.map !== 'kinn') goTo(g, 'kinn', 5, 6, onBusy, () => true);
  if (!goAdjacent(g, 'kinn', 4, 3, onBusy)) throw new Error('宿の受付へ行けない');
  g.save.pos.dir = 'up'; g.interact(); const rows = g.screen.rows; rows.find(r => /企画会議/.test(r.t)).cb();
  const row = g.screen.rows.find(r => r.t === require_name(key)); if (!row) throw new Error('企画がない ' + key);
  deskFor(g); row.cb(); g.autoDialog(boardPolicy);
  if (g.mode !== 'LIVE_FIELD') throw new Error('配信が始まらない ' + g.mode);
}
const NAMES = { 'kitsunezaka:street': '宿場の街ブラ配信', 'mayoi:mid': '迷いの森で凸待ち', 'mayoi:boss': '迷いの森・奥の大狸' };
const require_name = k => NAMES[k];

export function spotsOf(g, mapId) { return MAPS[mapId].spots.filter(s => s.mode !== 'event'); }
export function visitSpots(g, mapId, onBusy, maxN = 99) {
  let n = 0;
  for (const s of spotsOf(g, mapId)) {
    if (n >= maxN || g.mode !== 'LIVE_FIELD') break; if (g.spotsGot().includes(s.id)) continue;
    let ok;
    if (s.mode === 'step') ok = goTo(g, mapId, s.x, s.y, onBusy, () => true);
    else { ok = goAdjacent(g, mapId, s.x, s.y, onBusy, () => true); if (ok) { g.interact(); onBusy(); } }
    if (ok) n++; g.autoDialog(boardPolicy);
  }
  return n;
}
export function waitStumps(g, mapId, onBusy, max = 4) {
  let n = 0;
  for (const t of Object.values(MAPS[mapId].things).filter(t => t.type === 'stump')) {
    if (n >= max || g.mode !== 'LIVE_FIELD') break;
    if (goAdjacent(g, mapId, t.x, t.y, onBusy, () => true)) { for (let k = 0; k < 2 && g.mode === 'LIVE_FIELD'; k++) { g.interact(); g.autoDialog(); cardPolicy(g, 'normal'); onBusy(); g.autoDialog(); if (g.mode !== 'LIVE_FIELD') break; } n++; }
  }
  return n;
}
export function closeStream(g, onBusy) {
  g.autoDialog(); if (g.mode === 'LIVE_FIELD') { g.closeMenu(); g.autoDialog(); }
  if (g.mode !== 'SETTLE') throw new Error('精算に入らない ' + g.mode);
  const r = g.settleRes; g.finishSettle(); g.autoDialog(); onBusy && g.autoDialog(); return r;
}
export function fightSymbol(g, mapId, sym, onBusy, style) {
  if (!goAdjacent(g, mapId, sym.x, sym.y, onBusy, s => s.id === sym.id || true)) return 'noroute';
  const dir = ['up', 'down', 'left', 'right'].find(d => { const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d]; return g.save.pos.x + v[0] === sym.x && g.save.pos.y + v[1] === sym.y; }) || g.save.pos.dir;
  g.save.pos.dir = dir; g.walk(dir); g.autoDialog();
  if (g.battle) { const b = g.battle; fightBattle(g, { style, maxRounds: 90 }); if (process.env.DBG) console.log('battle', b.enemies.map(e => e.id).join('+'), 'rounds', b.round, b.result, 'allyHP', b.allies.map(a => Math.round(100 * a.hp / a.maxHp)).join('/')); g.autoDialog(); }
  return g.mode;
}
export const lv = g => levelFor(g.save.sub);
