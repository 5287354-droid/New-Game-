// 迷いの区画(CH2_3 §6)の形と、正解の並びの計算。DOM も core も知らない(ソルバーとゲームで同じ関数を使う)。
// 4 部屋(区画 1〜4)。各部屋は 14×12 の木の壁の箱で、北・東・南・西に出口がある。入ってきた側をのぞく 3 つのうち 1 つが正解。
export const SIDES = ['N', 'E', 'S', 'W'];
export const OPPSIDE = { N: 'S', S: 'N', E: 'W', W: 'E' };
export const SIDE_JP = { N: '北', E: '東', S: '南', W: '西' };
export const ROOM_W = 14, ROOM_H = 12;
export const ROOMS = [{ id: 'r1', x0: 1, y0: 30 }, { id: 'r2', x0: 17, y0: 30 }, { id: 'r3', x0: 33, y0: 30 }, { id: 'r4', x0: 49, y0: 30 }];
export const OUT = { x: 31, y: 27, dir: 'up' };          // 区画 4 の正解の出口 → 北の村の道
export const LOOP_TO = { x: 7, y: 40, dir: 'up' };       // まちがい → 区画 1 の入口(部屋の中)
export const OUTSIDE = { x: 7, y: 43 };                  // 区画 1 の南の口の外
export const SHORTCUT = { a: { x: 13, y: 44 }, b: { x: 33, y: 26 } };   // 抜けたあとに開く近道の扉(区画 1 の手前 ⇄ 出口のそば)
// 部屋のドアのマスと、入ってすぐのマス(ドアの内側)
export const doorOf = (r, s) => s === 'N' ? { x: r.x0 + 6, y: r.y0 } : s === 'S' ? { x: r.x0 + 6, y: r.y0 + 11 } : s === 'E' ? { x: r.x0 + 13, y: r.y0 + 5 } : { x: r.x0, y: r.y0 + 5 };
export const entryOf = (r, s) => s === 'N' ? { x: r.x0 + 6, y: r.y0 + 1, dir: 'down' } : s === 'S' ? { x: r.x0 + 6, y: r.y0 + 10, dir: 'up' } : s === 'E' ? { x: r.x0 + 12, y: r.y0 + 5, dir: 'left' } : { x: r.x0 + 1, y: r.y0 + 5, dir: 'right' };
// 部屋の中心から各出口へ向かう足あとのマス(ゲームの飾りと、ソルバーの「歩ける所に置いてある」確認で同じものを使う)
export const printCells = (r, s) => {
  const c = { x: r.x0 + 6, y: r.y0 + 5 };
  if (s === 'N') return [[c.x, c.y - 1], [c.x, c.y - 2], [c.x, c.y - 3], [c.x, c.y - 4]];
  if (s === 'S') return [[c.x, c.y + 1], [c.x, c.y + 2], [c.x, c.y + 3], [c.x, c.y + 4]];
  if (s === 'W') return [[c.x - 1, c.y], [c.x - 2, c.y], [c.x - 3, c.y], [c.x - 4, c.y]];
  return [[c.x + 1, c.y], [c.x + 2, c.y], [c.x + 3, c.y], [c.x + 4, c.y]];
};
// 正解の並び(出口の方角 4 つ)。部屋 k の入口の側 = 前の部屋の出口の反対側(区画 1 は南)
export function entrySides(sol) { const e = ['S']; for (let k = 0; k < 3; k++) e.push(OPPSIDE[sol[k]]); return e; }
export function validSolution(sol) { const es = entrySides(sol); return sol.length === 4 && sol.every((s, k) => SIDES.includes(s) && s !== es[k]); }
export function allSolutions() {
  const out = [];
  for (const a of SIDES) for (const b of SIDES) for (const c of SIDES) for (const d of SIDES) { const sol = [a, b, c, d]; if (validSolution(sol)) out.push(sol); }
  return out;
}
// 種(配信ごと)から正解の並びを決める。同じ種なら同じ並び
export function solutionFromSeed(seed) {
  let s = (seed >>> 0) || 1; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sol = []; let en = 'S';
  for (let k = 0; k < 4; k++) { const ch = SIDES.filter(x => x !== en); const pick = ch[Math.floor(rnd() * ch.length)]; sol.push(pick); en = OPPSIDE[pick]; }
  return sol;
}
// ドア 1 つの行き先。sol = 正解の並び。返り値: { map, x, y, dir, kind: 'next'|'wrong'|'out'|'back'|'start' }
export function doorDest(roomIdx, side, sol) {
  const es = entrySides(sol);
  if (side === es[roomIdx]) {                                   // 入ってきた側の戸口:ひとつ前へ戻る(区画 1 は外へ)
    if (roomIdx === 0) return { map: 'mayoi_oku', x: OUTSIDE.x, y: OUTSIDE.y, dir: 'down', kind: 'start' };
    const p = ROOMS[roomIdx - 1], ps = sol[roomIdx - 1], e = entryOf(p, ps);
    return { map: 'mayoi_oku', x: e.x, y: e.y, dir: e.dir, kind: 'back', backTo: roomIdx - 1 };
  }
  if (side === sol[roomIdx]) {
    if (roomIdx === 3) return { map: 'mayoi_oku', x: OUT.x, y: OUT.y, dir: OUT.dir, kind: 'out' };
    const n = ROOMS[roomIdx + 1], e = entryOf(n, OPPSIDE[side]);
    return { map: 'mayoi_oku', x: e.x, y: e.y, dir: e.dir, kind: 'next' };
  }
  return { map: 'mayoi_oku', x: LOOP_TO.x, y: LOOP_TO.y, dir: LOOP_TO.dir, kind: 'wrong' };
}
