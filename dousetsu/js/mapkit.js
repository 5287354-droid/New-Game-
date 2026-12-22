// マップの部品(全章共通):タイルの種類、マップを組み立てる MapB、飾りのまき方、閉じたすき間の封鎖。章ごとの地形は data/chN/maps.js に置く。
import { ATLAS, DOORCOL } from './data/atlas.js';

export const G = { GRASS: 0, PATH: 1, WATER: 2, PLANK: 3, IFLOOR: 4, IWALL: 5, MAT: 6, FALL: 7, DGRASS: 8, MOSS: 9, LOG: 10, STUMP: 11, RAIL: 12, CROSS: 13, WALL: 14, CFLOOR: 15, DRY: 16, SHALLOW: 17, SAND: 18, DUNE: 19, QSAND: 20, RFLOOR: 21, RWALL: 22, JIN: 23, SGATE: 24, SBRIDGE: 25, MIRAGE: 26, SANDLV: 27, TFLOOR: 28, TWALL: 29, STAIRUP: 30, STAIRDN: 31, ESTAIR: 32, PIT: 33, BELT: 34, KDOOR: 35, TDOOR: 36, HAND: 37, MOONF: 38, DREAMF: 39, REALF: 40, ROOF: 41 };   // 28〜41 は第5章(塔の床・壁・上り/下り階段・非常階段・落とし穴・動く歩道・鍵の扉・時刻の扉・時計の針の橋・月光の床・夢の床・現の床・屋上。状態で変わる 35〜40 は地図の上では歩ける扱いで、章の stepBlocked が止める)   // 8〜11 は第2章(濃い草・苔・倒木の橋・凸待ちの切り株)、12〜17 は第3章(線路・踏切・坑道の壁と床・涸れ川・浅い水)、18〜27 は第4章(砂・砂丘の崖・流砂・遺跡の床と壁・陣・石の扉・砂時計の橋・蜃気楼・砂の水位。状態で変わる 24〜27 は地図の上では歩ける扱いで、章の stepBlocked が止める)
export const DIRV = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
export const DIRS = ['down', 'up', 'left', 'right'];
export const OPP = { down: 'up', up: 'down', left: 'right', right: 'left' };

export class MapB {
  constructor(id, name, w, h, theme) {
    Object.assign(this, { id, name, w, h, theme });
    this.g = new Uint8Array(w * h); this.b = new Uint8Array(w * h); this.keep = new Uint8Array(w * h);
    this.objs = []; this.decals = []; this.things = {}; this.warps = {}; this.npcs = []; this.spots = []; this.symbols = []; this.triggers = {};
    this.safehouses = []; this.spawn = { x: 1, y: 1 }; this.anim = []; this.antis = []; this.chests = [];
  }
  i(x, y) { return y * this.w + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  gt(x, y) { return this.inb(x, y) ? this.g[this.i(x, y)] : G.GRASS; }
  setG(x, y, t) { if (this.inb(x, y)) this.g[this.i(x, y)] = t; }
  rect(x, y, w, h, t) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.setG(i, j, t); }
  block(x, y, v = 1) { if (this.inb(x, y)) this.b[this.i(x, y)] = v; }
  keepRect(x, y, w, h) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (this.inb(i, j)) this.keep[this.i(i, j)] = 1; }
  // 軸に平行な道(幅 wd)
  road(x1, y1, x2, y2, wd = 2) {
    const xa = Math.min(x1, x2), xb = Math.max(x1, x2), ya = Math.min(y1, y2), yb = Math.max(y1, y2);
    (this.roads || (this.roads = [])).push(y1 === y2 ? [xa, ya, xb - xa + 1, wd] : [xa, ya, wd, yb - ya + 1]);   // 絵だけに使う(砂漠では道が地形にならないため)
    const paint = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const t = this.gt(i, j); if (t === G.GRASS || t === G.PATH || t === G.DGRASS || t === G.MOSS) this.setG(i, j, G.PATH); } };
    if (y1 === y2) { paint(xa, ya, xb - xa + 1, wd); this.keepRect(xa - 1, ya - 1, xb - xa + 3, wd + 2); }
    else { paint(xa, ya, wd, yb - ya + 1); this.keepRect(xa - 1, ya - 1, wd + 2, yb - ya + 3); }
  }
  // 見た目つきの物。x,y は足もと左下。full=true なら全マスをふさぐ(家)
  obj(n, x, y, { full = false, skip = null } = {}) {
    const [, , , w, h] = ATLAS[n];
    this.objs.push({ n, x, y, w, h });
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const cx = x + i, cy = y - h + 1 + j;
      if (skip && skip[0] === i && skip[1] === j) continue;
      if (full || j === h - 1) this.block(cx, cy);
    }
    this.keepRect(x - 1, y - h, w + 2, h + 2);
  }
  decal(n, x, y) { this.decals.push({ n, x, y }); }
  thing(x, y, o) { this.things[x + ',' + y] = { x, y, ...o }; this.block(x, y); this.keepRect(x - 1, y - 1, 3, 3); }
  warp(x, y, to, tx, ty, dir = 'down', label = '') { this.warps[x + ',' + y] = { to, tx, ty, dir, label }; this.keepRect(x - 1, y - 1, 3, 3); }
  npc(o) { this.npcs.push(o); this.block(o.x, o.y); this.keepRect(o.x - 1, o.y - 1, 3, 3); }
  spot(o) { this.spots.push(o); this.keepRect(o.x - 1, o.y - 1, 3, 3); }
  symbol(o) { this.symbols.push(o); this.block(o.x, o.y); this.keepRect(o.x - 1, o.y - 1, 3, 3); }
  trigger(x, y, ev) { this.triggers[x + ',' + y] = ev; }
  // 家:ドアは下段の左から 1 マス目。ドアを踏むと室内へ
  house(n, doorX, doorY, to, label) {
    const x = doorX - (DOORCOL[n] ?? 1), y = doorY;
    this.obj(n, x, y, { full: true });
    this.block(doorX, doorY, 0);
    this.warp(doorX, doorY, to.id, to.x, to.y, 'up', label);
    this.keepRect(doorX - 1, doorY, 3, 2);
  }
  // 生成した地形の穴
  blocked(x, y) { return !this.inb(x, y) || this.b[this.i(x, y)] === 1; }
}

export function scatter(M, rng, { trees = 0.1, decor = 0.08, edge = 2, base = G.GRASS, treeNames = ['tree', 'pine'], decorNames = ['tuft1', 'tuft2', 'bush1', 'bush3', 'flowerY', 'flowerR', 'flowerW', 'fern1'] }) {
  // 外周は木でかこむ(2 マス幅)
  for (let x = 0; x < M.w; x += 2) { for (const y of [1, M.h - 1]) { if (M.keep[M.i(x, y)] || M.keep[M.i(x + 1, y)] || M.keep[M.i(x, y - 1)]) continue; M.obj(rng.next() < 0.5 ? treeNames[0] : treeNames[treeNames.length - 1], x, y); } }
  for (let y = 3; y < M.h - 2; y += 2) { for (const x of [0, M.w - 2]) { if (M.keep[M.i(x, y)] || M.keep[M.i(x + 1, y)] || M.keep[M.i(x, y - 1)] || M.keep[M.i(x + 1, y - 1)]) continue; M.obj(rng.next() < 0.5 ? treeNames[0] : treeNames[treeNames.length - 1], x, y); } }
  // 内側の木・飾り
  for (let y = 3; y < M.h - 3; y++) for (let x = 2; x < M.w - 3; x++) {
    const k = M.i(x, y);
    if (M.keep[k] || M.g[k] !== base || M.b[k]) continue;
    const r = rng.next();
    if (r < trees) {
      const k2 = [M.i(x + 1, y), M.i(x, y - 1), M.i(x + 1, y - 1)];
      if (k2.some(q => M.keep[q] || M.g[q] !== base || M.b[q])) continue;
      M.obj(rng.pick(treeNames), x, y);
    } else if (r < trees + decor) {
      M.decal(rng.pick(decorNames), x, y);
    }
  }
}



// 行き止まりの小さなすき間(木や水にかこまれた歩けるマス)をふさぐ。ひろい森でも「入れるのに出られない」マスをつくらない
export function sealPockets(M, starts) {
  const seen = new Uint8Array(M.w * M.h), q = [];
  for (const [x, y] of starts) { seen[M.i(x, y)] = 1; q.push([x, y]); }
  const free = (x, y) => M.inb(x, y) && !M.b[M.i(x, y)];
  // シンボルやモノのあるマスは「歩けるとみなして」つなぐ(戦う・調べるために近づける)
  const pass = (x, y) => free(x, y) || M.symbols.some(s => s.x === x && s.y === y);
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (pass(nx, ny) && !seen[M.i(nx, ny)]) { seen[M.i(nx, ny)] = 1; q.push([nx, ny]); } } }
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (!M.b[M.i(x, y)] && !seen[M.i(x, y)] && !M.warps[x + ',' + y]) { M.b[M.i(x, y)] = 1; M.sealed = (M.sealed || 0) + 1; }
}

// 歩ける? (固定物のみ。シンボルや開けた箱は別に扱う)
export function walkable(M, x, y) { return M.inb(x, y) && !M.b[M.i(x, y)]; }
