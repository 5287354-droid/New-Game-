// 迷いの区画(CH2_3 §6):4 部屋 × 出口 4 つ。正解の並びは配信ごとの種で決まり、まちがえると区画 1 に戻る。4 回迷えば足あとが光る。
import { P } from '../../params.js';
import { ROOMS, ROOM_W, ROOM_H, SIDES, SIDE_JP, OPPSIDE, OUT, SHORTCUT, printCells, entrySides, solutionFromSeed, doorDest } from './lostdata.js';
import { ext } from './totsu.js';

const L = (who, t) => ({ who, t });
const PICO = 'ピコ';
export const solutionOf = g => solutionFromSeed(ext(g).seed);
export const roomAt = (map, x, y) => map !== 'mayoi_oku' ? -1 : ROOMS.findIndex(r => x >= r.x0 && x < r.x0 + ROOM_W && y >= r.y0 && y < r.y0 + ROOM_H);

// 戸口の warp(w.lost = {room, side})が踏まれたとき。行き先を返す(null で何もしない)
export function resolveWarp(g, w) {
  const e = ext(g), sol = e ? solutionOf(g) : solutionFromSeed(g.save.seed), sv = g.save;
  const d = doorDest(w.lost.room, w.lost.side, sol);
  if (g.live && e) {
    e.lostEntered = true;
    if (d.kind === 'wrong') loop(g, e);
    else if (d.kind === 'out') out(g, e);
  }
  return { to: d.map, tx: d.x, ty: d.y, dir: d.dir, kind: d.kind };
}
function loop(g, e) {
  const sv = g.save, L0 = g.live; e.lostLoops++; sv.lost.loops++; L0.boredom = 0;
  g.fieldEvent('lost.loop'); g.gtag('lost.loop', 12); g.sfx('move');
  const n = e.lostLoops;
  if (n === 1) { L0.gainU(0.05, 0, { why: 'lost.loop' }); g.say([L('コメント', '迷子回きた!'), L('コメント', '戻ってない?')]); }
  else if (n === 2) g.say([L(PICO, '足あと、2 種類ありますね。細いほうが人の靴です。')]);
  else if (n === 3) g.say([L('名無しの村人', 'ほそい あし')]);
  else if (n === 4) { e.glow = true; g.say([L(PICO, '足あと、光らせますね。')]); }
}
function out(g, e) {
  const sv = g.save; e.lostOut = true; e.glow = false; sv.lost.cleared = true; g.fieldEvent('lost.out'); g.gtag('lost.out', 12);
  g.feed.say({ name: 'ゆるふわ', text: '抜けたー!!', shown: '抜けたー!!', kind: 'ouen', life: 7 });
  g.toast('迷いの区画を 抜けた(近道の扉が開いた)');
}
// 描く足あと: 現在の部屋の、各出口へ向かう足あと(ミラの靴=正解、狸の足=まちがい)
export function footprints(g) {
  if (!g.live || g.save.pos.map !== 'mayoi_oku') return null;
  const p = g.save.pos, k = roomAt('mayoi_oku', p.x, p.y); if (k < 0) return null;
  const e = ext(g), sol = solutionOf(g), es = entrySides(sol), room = ROOMS[k], out = [];
  for (const s of SIDES) { if (s === es[k]) continue; const ok = s === sol[k]; for (const [x, y] of printCells(room, s)) out.push({ x, y, k: ok ? 'boot' : 'paw', s, glow: ok && !!e.glow }); }
  return out;
}
// 部屋に入るたび・歩数ごとに、コメント・道案内が出口を言う
export function stepLost(g, L0) {
  const p = g.save.pos, k = roomAt(g.save.pos.map, p.x, p.y); if (k < 0) return;
  const e = ext(g), sol = solutionOf(g), es = entrySides(sol); e.lostEntered = true;
  if (e.lastRoom !== k) {
    e.lastRoom = k;
    const gu = g.save.guest;
    if (gu && gu.kind === 'guide') {
      const ok = gu.real !== 'bake'; const cands = SIDES.filter(s => s !== es[k] && s !== sol[k]);
      const side = ok ? sol[k] : g.rng.pick(cands); g.toast(`${gu.name}「${SIDE_JP[side]}です! こっちです!」`);
      g.feed.say({ name: gu.name, color: '#ffd35c', text: `${SIDE_JP[side]}のドアだよ`, shown: `${SIDE_JP[side]}のドアだよ`, kind: 'ouen', life: 8 });
    }
    if (k === 2) g.toast('池の水面に、次の部屋が映っている(鏡池)');
  }
  if (L0.steps % 9 === 0) {
    const lie = g.rng.next() < P.lost.liePct, cands = SIDES.filter(s => s !== es[k] && s !== sol[k]);
    const side = lie ? g.rng.pick(cands) : sol[k], txt = `${SIDE_JP[side]}だって!${SIDE_JP[side]}!`;
    g.feed.say({ name: '指示厨', kind: 'shiji', text: txt, shown: txt, act: 'any', life: 9, hold: false });
    if (g.save.regulars.migihidari && L0.steps % 18 === 0) { const t = `${SIDE_JP[sol[k]]}、ほんとに`; g.feed.say({ name: 'みぎひだり', color: '#ffd35c', kind: 'regular', regId: 'migihidari', text: t, shown: t, life: 9, hold: false }); }
  }
}
// 近道の扉(§6.3)。抜けたあと、区画 1 の手前 ⇄ 出口のそばを行き来できる
export function useShortcut(g, t) {
  const e = ext(g), sv = g.save;
  if (!(e && e.lostOut) && !sv.lost.cleared) return g.say([L('', '内側から鍵のかかった扉だ。区画を抜ければ、開きそうだ。')]);
  const to = t.x === SHORTCUT.a.x && t.y === SHORTCUT.a.y ? { x: SHORTCUT.b.x, y: SHORTCUT.b.y + 1 } : { x: SHORTCUT.a.x, y: SHORTCUT.a.y - 1 };
  sv.pos = { map: 'mayoi_oku', x: to.x, y: to.y, dir: 'down' }; g.emit('map', 'mayoi_oku'); g.sfx('move');
}
export { OUT, OPPSIDE, ROOM_H };
