// 第1〜4章の「景色」:地図ごとの見た目の組(床・壁・家・木・小物)。素材は Ninja Adventure だけ。
// 地図の形(M.g / M.b)は読むだけで変えない。家や木の「ふさぐマス」は atlas.js の元の大きさのまま、絵だけを差しかえる。
import { G } from '../mapkit.js';
import { MAP_CH } from '../registry.js';
import { ATLAS, AUTO, TILE } from './atlas.js';
import { INGR } from './ch4/cook.js';

export const LOOK = { kitsunezaka: 'onsen', mayoi_mae: 'deep', mayoi_oku: 'deep', kurogane: 'ash', haikou_ue: 'mine', haikou_shita: 'mine', sunadokei: 'desert', sunaumi: 'desert', iseki_ue: 'ruins', iseki_oku: 'ruins' };
export const lookOf = M => LOOK[M.id] || '';
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// 地形の自動つなぎ。f(dx,dy) = となりが同じ地形か
export function blob(f, cfg) {
  const N = f(0, -1), S = f(0, 1), W = f(-1, 0), E = f(1, 0);
  if (N && S && W && E) {
    const c = cfg.corner, [ix, iy] = cfg.inner || [0, 0];
    if (!f(-1, -1)) return c ? c.nw : [ix + 2, iy + 2];
    if (!f(1, -1)) return c ? c.ne : [ix + 1, iy + 2];
    if (!f(-1, 1)) return c ? c.sw : [ix + 2, iy + 1];
    if (!f(1, 1)) return c ? c.se : [ix + 1, iy + 1];
    return cfg.fill;
  }
  if (!N && !S) return !W && !E ? cfg.dot : [cfg.h[0] + (!W ? 0 : !E ? 2 : 1), cfg.h[1]];
  if (!W && !E) return [cfg.v[0], cfg.v[1] + (!N ? 0 : !S ? 2 : 1)];
  return [cfg.b3[0] + (!W ? 0 : !E ? 2 : 1), cfg.b3[1] + (!N ? 0 : !S ? 2 : 1)];
}
const near = (M, x, y, ok) => (dx, dy) => { const a = x + dx, b = y + dy; return !M.inb(a, b) || ok(a, b, M.g[M.i(a, b)]); };
const lay = (put, M, x, y, cfg, ok) => { const [a, b] = blob(near(M, x, y, ok), cfg); put(cfg.sheet, a, b, x, y); };
const isWater = (a, b, t) => t === G.WATER || t === G.PLANK || t === G.FALL || t === G.LOG;

// ---------- 地面(焼きこみ)。描いたら true。false なら元の描き方 ----------
export function bakeGround(M, t, x, y, put, shade) {
  const L = lookOf(M);
  if (M.theme === 'interior') return bakeRoom(M, t, x, y, put);
  if (L === 'onsen' || L === 'deep') {   // 第2章:濃い草。水のふちも濃い草に(明るい四角が残らない)
    if (L === 'onsen' && t === G.GRASS) { const r = hash(x, y), n = r < 0.74 ? 0 : 1 + Math.floor((r - 0.74) / 0.26 * 4); put('floor', 11 + n, 12, x, y); return true; }
    if (L === 'onsen' && t === G.PATH) { lay(put, M, x, y, { ...AUTO.pathDark, sheet: 'floor' }, (a, b, k) => k === G.PATH || k === G.PLANK); return true; }
    if (isWater(x, y, t)) { lay(put, M, x, y, AUTO.waterDark, isWater); if (t === G.PLANK || t === G.LOG) { const [s, a, b] = TILE[t === G.PLANK ? 'plank' : 'plank2']; put(s, a, b, x, y); } return true; }
    return false;
  }
  if (L === 'ash') {   // 第3章の村:灰まじりの地面、黒い土の道、白く乾いた川床
    if (t === G.GRASS) { const r = hash(x, y), n = r < 0.8 ? 0 : 1 + Math.floor((r - 0.8) / 0.2 * 4); put('floor', 11 + n, 19, x, y); return true; }
    if (t === G.PATH) { lay(put, M, x, y, AUTO.pathAsh, (a, b, k) => k === G.PATH || k === G.CROSS); return true; }
    if (t === G.DRY) { lay(put, M, x, y, AUTO.dryBed, (a, b, k) => k === G.DRY); const r = hash(y, x + 5); if (r < 0.2) put('nature', 15 + Math.floor(r * 20), 18, x, y); return true; }
    if (t === G.RAIL || t === G.CROSS) put('floor', 12, 15, x, y);
    return false;
  }
  if (L === 'mine' || L === 'ruins') {
    if (t === G.WALL || t === G.RWALL) { bakeRock(M, x, y, put, L); return true; }
    if (L === 'mine') {
      if (t === G.SHALLOW) { put('floor', 12, 15, x, y); lay(put, M, x, y, AUTO.waterAsh, (a, b, k) => k === G.SHALLOW || k === G.WATER); const r = hash(x, y); if (r < 0.05) put('water', 11, 4, x, y); return true; }
      if (t === G.CFLOOR || t === G.RAIL || t === G.CROSS) { put('floor', 12, 15, x, y); const r = hash(x, y); if (t === G.CFLOOR && r < 0.09) { const d = [[1, 0], [0, 1], [5, 0], [6, 0], [14, 0], [13, 0]][Math.floor(r / 0.09 * 5.2)]; put('floorD', d[0], d[1], x, y); } return t === G.CFLOOR; }
      return false;
    }
    return bakeRuin(M, t, x, y, put);
  }
  if (L === 'desert') return bakeSand(M, t, x, y, put, shade);
  return false;
}

// ---------- 岩壁:床の北側は 2 段の正面、ほかは底の見えない暗がり(床のふちが落ちこむ) ----------
const ROCK = { mine: { sheet: 'volcan', x: 4, top: 0, bot: 2, one: [1, 2] }, ruins: { sheet: 'temple', x: 4, top: 6, bot: 8, one: [1, 8] } };
const isRock = t => t === G.WALL || t === G.RWALL;
function rockMap(M) {   // 0=床 1=暗がり 2=正面の下 3=正面の上 4=1 段だけの正面
  if (M._rock) return M._rock; const o = new Uint8Array(M.w * M.h), R = (x, y) => !M.inb(x, y) || isRock(M.g[M.i(x, y)]);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { if (!R(x, y)) continue; o[M.i(x, y)] = !R(x, y + 1) ? (R(x, y - 1) ? 2 : 4) : !R(x, y + 2) ? 3 : 1; }
  return (M._rock = o);
}
function bakeRock(M, x, y, put, L) {
  const m = rockMap(M), k = m[M.i(x, y)], A = ROCK[L], at = (a, b) => M.inb(a, b) ? m[M.i(a, b)] : 1;
  if (k === 1) {
    put('hole', 1, 1, x, y); lay(put, M, x, y, AUTO.void, (a, b, t) => isRock(t) && at(a, b) === 1);
    if (M.crystal && M.crystal.has(x + ',' + y)) put('nature', 1 + Math.floor(hash(x, y) * 2), 14, x, y);
    return;
  }
  const same = a => at(a, y) === k, c = !same(x - 1) ? 0 : !same(x + 1) ? 2 : 1;
  if (k === 4) put(A.sheet, A.one[0] + c, A.one[1], x, y); else put(A.sheet, A.x + c, k === 2 ? A.bot : A.top, x, y);
  if (L === 'ruins' && c === 1 && k !== 4) {   // 正面のかざり:アーチの窓・石像のくぼみ・つた・ひび(上下 2 マスで 1 組)
    const r = hash(x, 77 + (k === 2 ? y : y + 1)), q = x % 4;
    if (q === 1 && r < 0.75) put('temple', r < 0.3 ? 5 : r < 0.5 ? 6 : 7, k === 2 ? 11 : 10, x, y); else if (q === 3 && r < 0.3 && k === 2) put('temple', 7, 9, x, y);
  }
  if (L === 'mine' && k !== 3 && M.crystal && M.crystal.has(x + ',' + y)) put('nature', 1 + Math.floor(hash(x, y) * 2), 14, x, y);
  else if (L === 'mine' && k === 2 && hash(x + 3, y) < 0.12) put('nature', 4 + Math.floor(hash(y, x) * 3), hash(x, y) < 0.5 ? 14 : 16, x, y);
}

// ---------- 遺跡 ----------
function medals(M) {   // 円い模様の床(3×3)。陣は必ず真ん中に置く。広間は中央に大きく
  if (M._med) return M._med; const o = new Map(), fl = (x, y) => M.inb(x, y) && (M.g[M.i(x, y)] === G.RFLOOR || M.g[M.i(x, y)] === G.JIN);
  const add = (cx, cy, jin) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (cx + i) + ',' + (cy + j); if (o.has(k) || (!jin && !fl(cx + i, cy + j))) return; } for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (fl(cx + i, cy + j)) o.set((cx + i) + ',' + (cy + j), [i + 1, j + 1, jin]); };
  for (const j of M.jin || []) add(j.x, j.y, true);
  const halls = M.id === 'iseki_ue' ? [[30, 14], [33, 11], [27, 11], [33, 17], [27, 17], [30, 29]] : [[31, 4], [24, 12], [31, 12], [38, 12], [45, 12], [18, 27], [31, 27], [44, 27], [31, 44], [24, 44], [38, 44], [31, 51], [27, 51], [35, 51], [58, 10]];
  for (const [x, y] of halls) add(x, y, false);
  return (M._med = o);
}
function ruinFloor(M, x, y, put) {
  const deep = M.id === 'iseki_oku', m = medals(M).get(x + ',' + y);
  if (m) { put('temple', (m[2] !== deep ? 8 : 5) + m[0], 3 + m[1], x, y); return; }
  const a = deep ? 8 : 5, r = hash(x, y); put('temple', a + (x & 1), r < 0.06 ? 2 : (y & 1), x, y);
  if (r > 0.965) put('temple', 15, 11, x, y);
}
function bakeRuin(M, t, x, y, put) {
  if (t === G.QSAND) { put('floor', 0, 5, x, y); return true; }
  if (![G.RFLOOR, G.JIN, G.SGATE, G.SBRIDGE, G.SANDLV].includes(t)) return false;
  const w = M.warps[x + ',' + y]; if (w && /階段/.test(w.label || '')) { put('temple', 3, 10, x, y); return true; }
  ruinFloor(M, x, y, put); if (t === G.JIN) put('dungeon', 2, 1, x, y);
  return true;
}
export const fadedJin = (put, x, y) => put('temple', 5, 0, x, y);

// ---------- 砂漠:明るい砂の地面に、こい砂の道と水ぎわ・風の吹きだまり。まわりは赤い崖 ----------
function sandMap(M) {   // 1=明るい砂 0=こい砂
  if (M._sand) return M._sand; const o = new Uint8Array(M.w * M.h).fill(1), dark = (x, y) => { if (M.inb(x, y)) o[M.i(x, y)] = 0; };
  for (const [x, y, w, h] of M.roads || []) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) dark(i, j);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const t = M.g[M.i(x, y)]; if (t === G.QSAND) dark(x, y);
    if (isWater(x, y, t)) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) dark(x + i, y + j);
    if (M.id === 'sunaumi' && t === G.SAND && Math.sin(x * 0.42 + Math.sin(y * 0.5) * 1.6) + Math.sin(y * 0.55 + x * 0.12) > 1.25 && ![-1, 0, 1].some(j => [-1, 0, 1].some(i => M.gt(x + i, y + j) === G.QSAND)) && !(M.mirage || []).some(c => Math.abs(c[0] - x) < 2 && Math.abs(c[1] - y) < 2)) dark(x, y);
  }
  return (M._sand = o);
}
function sandAt(M, x, y, put) {
  const m = sandMap(M), r = hash(x, y);
  if (!m[M.i(x, y)]) { put('floor', r < 0.72 ? 0 : 1 + Math.floor((r - 0.72) / 0.28 * 4), 5, x, y); return; }
  lay(put, M, x, y, AUTO.sand, (a, b) => m[M.i(a, b)] === 1);
}
function bakeSand(M, t, x, y, put, shade) {
  if (isWater(x, y, t)) { lay(put, M, x, y, AUTO.waterSand, isWater); if (t === G.PLANK) { const [s, a, b] = TILE.plank; put(s, a, b, x, y); } return true; }
  if (t === G.DUNE) { put('floor', 1, 1, x, y); lay(put, M, x, y, AUTO.dune, (a, b, k) => k === G.DUNE); if (M.gt(x, y + 1) === G.DUNE || y === M.h - 1) shade(x, y, 0.2); return true; }
  if (t === G.SAND || t === G.MIRAGE || t === G.QSAND) {
    sandAt(M, x, y, put); const r = hash(x + 31, y);
    if (t === G.SAND && M.id === 'sunaumi' && r < 0.012 && !M.b[M.i(x, y)]) { const d = [[17, 11], [18, 11], [19, 11]][Math.floor(r / 0.012 * 3)]; put('desert', d[0], d[1], x, y); }
    return true;
  }
  return false;
}

// ---------- 室内:章ごとに床と壁の組、部屋の役目ごとに敷物とのれん ----------
//   wall = TilesetWallSimple の 4 色の左上 / floor = 床の組 / alt = 店・出張所の床
const ROOM = {
  1: { wall: [0, 0], floor: 'iorange', alt: 'ibrick' }, 2: { wall: [5, 6], floor: 'ibeige', alt: 'igreen' }, 3: { wall: [0, 6], floor: 'idark', alt: 'idark' },
  4: { wall: [0, 0], floor: 'istone', alt: 'istone' }, 5: { wall: [5, 6], floor: 'igreen', alt: 'idark' },
};
export function roomKind(M) { if (M._kind) return M._kind; const t = Object.values(M.things).map(q => q.type); return (M._kind = t.includes('inn') ? 'inn' : t.includes('counter2') ? 'shop' : t.includes('counter') ? 'office' : 'home'); }
const chOf = M => MAP_CH[M.id] || 1;
const rug = n => (put, x, y) => put('ifloor', AUTO[n].b3[0], AUTO[n].b3[1], x, y, 3, 3);   // 床の組の 3×3 を敷物に見立てる
const RUGS = { 1: { home: 'igreen', shop: 'igreen', office: 'igreen' }, 2: { shop: 'iorange', office: 'ibeige' }, 3: { shop: 'iorange', office: 'igreen' }, 4: { office: 'iorange' }, 5: { shop: 'ibeige', office: 'igreen' } };
const RUG = { straw: (put, x, y) => put('element', 13, 4, x, y, 3, 3), check: (put, x, y) => put('camp', 8, 5, x, y, 2, 2), cloth: (put, x, y) => put('camp', 10, 5, x, y, 2, 2) };
function bakeRoom(M, t, x, y, put) {
  const R = ROOM[chOf(M)] || ROOM[1], cfg = AUTO[roomKind(M) === 'shop' || roomKind(M) === 'office' ? R.alt : R.floor];
  if (t === G.MAT) { put(cfg.sheet, cfg.fill[0], cfg.fill[1], x, y); return true; }
  if (t === G.IFLOOR) { const [a, b] = blob((dx, dy) => { const u = x + dx, v = y + dy; return M.inb(u, v) && M.g[M.i(u, v)] === G.IFLOOR; }, cfg); put(cfg.sheet, a, b, x, y); return true; }
  if (t === G.IWALL) { const l = x === 0, r = x === M.w - 1, u = y === 0, d = y === M.h - 1; put('iwallS', R.wall[0] + (l ? 0 : r ? 4 : 3), R.wall[1] + (u ? 0 : d ? 4 : 2), x, y); return true; }
  return false;
}
export function bakeOver(M, put) {   // 床の上に敷く物(歩ける。ふさがない)
  if (M.theme !== 'interior' || !(ROOM[chOf(M)])) return; const k = roomKind(M), ch = chOf(M);
  const n = (RUGS[ch] || {})[k];
  if (n) rug(n)(put, 4, 4); else if (k === 'shop') { RUG.cloth(put, 4, 4); RUG.check(put, 6, 5); } else if (k === 'home' && ch === 3) RUG.cloth(put, 4, 4); else RUG.straw(put, 4, 4);
  if (k === 'shop' || k === 'inn') put('element', 8.5, 9, 4, 0.25, 2, 1);
}

// ---------- 家・木・小物の差しかえ ----------
// 部品 = [シート, x, y, 幅, 高さ, 右へずらす, 上へずらす](足もとの左下が基準)。並べた候補から場所で 1 つ選ぶ
const at = (n, dx = 0, up = 0) => { const [s, x, y, w, h] = ATLAS[n]; return [s, x, y, w, h, dx, up]; };
const TOWER = [['house', 16, 6, 3, 5, 0, 0], ['house', 16, 3, 3, 3, 0, 3.6]];   // 見張り台:胴の上に屋根をかさねる
const HALL = [['aband', 16, 5, 4, 5, 0, 0]];   // 苔の家:下の段(瓦れきの切れ端)を外す
const banner = (i, dx) => ['house', 22 + i, 20, 1, 2, dx, 0];
const palm = [['desert', 10, 10, 2, 2, 0, 0]], palm2 = [['desert', 12, 10, 2, 2, 0, 0]], thorn = [['desert', 8, 10, 2, 2, 0, 0]];
const woodHut = [['house', 19, 19, 3, 3, 0, 0]], bigTent = [['camp', 7, 0, 3, 3, 0, 0]];
const SKIN = {
  '': { tower: [TOWER], hall: [HALL] },
  onsen: {
    tree: [[['nature', 14, 0, 2, 2, 0, 0]], [['nature', 14, 0, 2, 2, 0, 0]], [at('tree')]],
    houseB: [[['house', 26, 0, 3, 3, 0, 0], banner(1, 3)]], houseC: [[['house', 23, 0, 3, 3, 0, 0], banner(2, 3)]], houseA: [[['house', 26, 0, 3, 3, 0, 0], banner(5, 3)]],
  },
  ash: {
    houseA: [[...woodHut, ['camp', 4, 6, 2, 2, 2.6, 0]]], houseB: [[['house', 29, 0, 4, 4, 0, 0]]], houseC: [[['house', 0, 7, 3, 3, 0, 0], ['element', 2, 1, 1, 1, 3, 0]]], hutA: [woodHut], hutB: [woodHut],
    rockG: [[['element', 0, 5, 1, 2, 0.5, 0]], [['element', 4, 2, 1, 1, 0.5, 0]], [['element', 3, 2, 1, 1, 0.5, 0]], [['element', 5, 2, 1, 1, 0.5, 0]]],
  },
  mine: { hutA: [woodHut], hutB: [woodHut] },
  ruins: { hutA: [bigTent], hutB: [bigTent] },
  desert: {
    hutA: [bigTent], hutB: [bigTent], tower: [[['desert', 14, 4, 3, 6, 0, 0]]],
    dead: [palm, palm2, thorn], rockB: [[['nature', 15, 10, 2, 2, 0, 0]], [['nature', 15, 12, 2, 2, 0, 0]]],
  },
};
// 場所を決めて差しかえる家(砂時計の町。扉の列は元の家と同じ)
const flat = [['desert', 6, 0, 4, 3, 0, 0]];
const SKIN_AT = {
  'sunadokei:7,9': [['desert', 0, 0, 3, 3, 1, 0], ['desert', 14, 10, 1, 2, 0, 0]],                                      // 宿:丸屋根
  'sunadokei:15,9': [['desert', 6, 0, 2, 3, 0, 0], ['desert', 9, 0, 1, 3, 2, 0], ['desert', 2, 10, 2, 1, 0.5, 1]],    // 市場:赤と青の日よけ
  'sunadokei:21,9': [['desert', 16, 0, 4, 4, 0, 0]],                                                                     // チップの露店:緑の幕
  'sunadokei:27,9': [['camp', 4, 0, 3, 3, 0, 0], ['house', 28, 20, 1, 2, 3, 0]],                                       // キラ事務所:天幕と黄の幟
  'sunadokei:33,9': [['desert', 6, 3, 4, 4, 0, 0]],                                                                      // 出張所:2 階建て
  'sunadokei:6,40': [...flat], 'sunadokei:36,40': [['desert', 3, 0, 3, 5, 0, 0], ['desert', 14, 10, 1, 2, 3, 0]],
};
// 通れないマスの上だけに足す飾り(道をふさがない。test/scenery.test.mjs が確かめる)
export const PROPS = {
  sunadokei: [[palm, 0, 9], [palm2, 0, 15], [palm, 0, 19], [palm2, 0, 30], [palm, 0, 37], [palm, 50, 11], [palm2, 50, 17], [palm, 50, 24], [palm2, 50, 31], [[['desert', 10, 7, 4, 3, 0, 0]], 45, 39],
    [[['water', 11, 3, 1, 1, 0, 0]], 20, 20], [[['water', 11, 3, 1, 1, 0, 0]], 21, 27], [[['water', 11, 4, 1, 1, 0, 0]], 30, 20], [[['water', 11, 3, 1, 1, 0, 0]], 32, 26], [[['water', 11, 4, 1, 1, 0, 0]], 23, 25], [[['water', 12, 0, 1, 1, 0, 0]], 31, 27]],
  sunaumi: [[thorn, 0, 8], [palm2, 0, 26], [thorn, 0, 40], [palm, 60, 10], [thorn, 60, 24], [palm, 60, 36], [thorn, 60, 44]],
};
const DECAL = {
  ash: { tuft1: ['floorD', 0, 3], tuft2: ['floorD', 3, 3], bush1: ['floorD', 1, 0], bush3: ['floorD', 2, 3], flowerY: ['floorD', 5, 3], flowerR: ['floorD', 5, 0], flowerW: ['floorD', 0, 1], fern1: ['floorD', 6, 3] },
};
export const decalOf = (M, n) => { const d = (DECAL[lookOf(M)] || {})[n]; return d ? [d[0], d[1], d[2], 1, 1] : ATLAS[n]; };
export function objParts(M, o) {
  const a = SKIN_AT[`${M.id}:${o.x},${o.y}`]; if (a) return a;
  const v = (SKIN[lookOf(M)] || {})[o.n] || SKIN[''][o.n]; if (!v) return [at(o.n)];
  if (M.id === 'sunadokei' && o.n === 'dead') return v[o.x & 1];
  return v[Math.floor(hash(o.x, o.y) * v.length)];
}
// 絵のついていなかった物(食材・レバー・柱・トロッコ)と、章に合わない小物。null なら元の spr を描く
const THING = { 'sd.clock': [['temple', 0, 0, 1, 3, 0, 0]], 'sa.wreck': [['element', 2, 3, 2, 2, -0.5, 0]], 'oku.mural': [['temple', 8, 13, 3, 2, -1, 0]] };
export function thingParts(M, th, sv, race) {
  if (THING[th.id]) return THING[th.id];
  switch (th.type) {
    case 'ingr': return INGR[th.ingr] ? [lookOf(M) === 'ruins' ? ['temple', 0, 13, 1, 1, 0, 0] : ['desert', 8, 9, 1, 1, 0, 0], ['@' + INGR[th.ingr].icon, 0, 0, 1, 1, 0, 0.3]] : null;
    case 'lamp': { const lit = !!(sv.lantern && sv.lantern.lit && sv.lantern.lit[M.id + ':' + th.id]); return [['dungeon', 2, lit ? 2 : 3, 1, 1, 0, 0]]; }
    case 'lever': { const on = th.sw ? !!(sv.rail && sv.rail[th.sw]) : !!(race && (th.lv === 'bridge' ? race.bridge > 0 : race.gates && race.gates[th.lv])); return [['dungeon', on ? 4 : 3, 3, 1, 1, 0, 0]]; }
    case 'pillar': return sv.ch4 && sv.ch4.sand && sv.ch4.sand[th.sw] ? [['temple', 1, 1, 1, 1, 0, 0]] : [['temple', 0, 0, 1, 3, 0, 0]];
    case 'cart': return th.spr ? null : [['element', 0, 3, 2, 2, -0.5, 0]];
  }
  return null;
}
