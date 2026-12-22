// 戦闘の背景(塔のほかの全部。塔は ch5/paint.js の towerBattleBg)。その場所の地図と同じ素材(Ninja Adventure)のタイルと小物を並べる。
//   奥 … 壁や林や家並み(いちばん暗い) / 地平 … 小物を並べる線 / 床 … 地図と同じ地面 / 足場 … 敵の足もとの、色のちがう地面
// 1 枚に焼いて使い回す。乱数は使わず、場所から決まる模様(hash)だけ。絵はすべて ×1 の画素。
import { G } from '../mapkit.js';
import { MAPS } from '../maps.js';
import { ATLAS, AUTO, SHEETS } from './atlas.js';
import { ready, sheet } from '../assets.js';
import { blob } from './scenery.js';

const T = 16, INK = '#141b1b';
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const inR = (p, x, y, w, h) => p.x >= x && p.y >= y && p.x < x + w && p.y < y + h;

// ---------- どこで戦っているか → 場面の名前 ----------
export function sceneOf(M, p) {
  switch (M.id) {
    case 'hajimari': return inR(p, 22, 2, 16, 11) ? 'shinden' : 'mura';
    case 'uramori': return inR(p, 44, 0, 16, 14) ? 'moriOku' : 'mori';
    case 'kitsunezaka': return 'shukuba';
    case 'mayoi_mae': return inR(p, 14, 18, 30, 16) ? 'mayoiIke' : 'mayoi';
    case 'mayoi_oku': return inR(p, 36, 5, 28, 21) ? 'odou' : p.y < 26 ? 'bakemura' : 'mayoiKoke';
    case 'kurogane': return 'tankou';
    case 'haikou_ue': return p.y < 11 ? 'suisho' : 'haikou';
    case 'haikou_shita': return inR(p, 20, 0, 26, 11) ? 'suisho' : inR(p, 2, 13, 24, 24) ? 'suibotsu' : 'haikou';
    case 'sunadokei': return 'sunamachi';
    case 'sunaumi': return inR(p, 46, 0, 16, 11) ? 'oasis' : 'sabaku';
    case 'iseki_ue': return inR(p, 26, 24, 9, 12) ? 'mon' : M.court && inR(p, ...(Array.isArray(M.court) ? M.court : [M.court.x, M.court.y, M.court.w, M.court.h])) ? 'nakaniwa' : 'iseki';
    case 'iseki_oku': return p.y >= 46 ? 'su' : 'shinbu';
    case 'yofuke': return 'yofuke';
  }
  return { mine: 'haikou', desert: 'sabaku', ruins: 'iseki', night: 'yofuke' }[M.theme] || (M.dark ? 'mayoi' : M.theme === 'forest' ? 'mori' : 'mura');
}

// ---------- 床 ----------
const tuft = (row, col0) => (x, y) => { const r = hash(x, y), n = r < 0.78 ? 0 : 1 + Math.floor((r - 0.78) / 0.22 * 4); return ['floor', col0 + n, row]; };
const FLOOR = {
  grass: tuft(12, 0), deep: tuft(12, 11), ash: tuft(19, 11), sandD: tuft(5, 0),
  sand: () => ['floor', 1, 1], mine: () => ['floor', 12, 15],
  ruin: (x, y) => ['temple', 5 + (x & 1), hash(x, y) < 0.06 ? 2 : y & 1], ruinD: (x, y) => ['temple', 8 + (x & 1), hash(x, y) < 0.06 ? 2 : y & 1],
};
const MINE_BITS = [[1, 0], [0, 1], [5, 0], [6, 0], [14, 0], [13, 0]];
// ---------- 小物([シート, x, y, 幅, 高さ])。部品を重ねる物は配列の配列 ----------
const A = n => ATLAS[n], P = {
  houseO: A('houseA'), houseW: A('houseB'), houseR: A('houseR'), shop: A('shopH'), inn: A('innH'), onsenW: ['house', 26, 0, 3, 3], onsenB: ['house', 23, 0, 3, 3], flagR: ['house', 23, 20, 1, 2], flagG: ['house', 24, 20, 1, 2], flagP: ['house', 27, 20, 1, 2],
  tree: A('tree'), pine: A('pine'), treeB: A('bigtree'), pineB: A('bigpine'), cherry: ['nature', 14, 0, 2, 2], cherryB: ['nature', 0, 18, 3, 3], dead: A('dead'), deadB: ['nature', 0, 5, 4, 3], stump: A('stump'),
  mtree: A('mtree'), mtreeB: A('mtreeBig'), mtreeB2: A('mtreeBig2'), mhut: A('hutA'), mhut2: A('hutB'), mhouse: A('bigHouse'), hall: ['aband', 16, 5, 4, 5], frog: A('frogStat'), mrock: A('mrock2'), bigStump: A('bigStump'), log: A('logV'),
  bush: A('bush2'), bushL: A('bush1'), fern: A('fern1'), flowerR: A('flowerR'), flowerY: A('flowerY'), flowerW: A('flowerW'),
  pillar: A('pillar'), pillarG: A('pillarG'), statF: A('statueFrog'), statG: ['house', 3, 19, 2, 2], lampS: ['house', 7, 15, 1, 2], fire: A('campfire'),
  woodHut: ['house', 19, 19, 3, 3], hutBig: ['house', 29, 0, 4, 4], cart: ['element', 0, 3, 2, 2], ore: ['nature', 7, 14, 2, 2], oreB: ['nature', 7, 16, 2, 2], rockG: ['nature', 15, 14, 2, 2], rockGB: ['nature', 17, 14, 4, 3], rockGT: ['nature', 21, 14, 2, 3], peb: ['nature', 17, 17, 1, 1],
  cryB: ['nature', 1, 14, 1, 1], cryP: ['nature', 2, 14, 1, 1], cubB: ['nature', 1, 16, 1, 1], cubP: ['nature', 2, 16, 1, 1], box: ['element', 0, 2, 1, 1], barrel: A('barrel'), grave: ['element', 4, 2, 1, 1],
  palm: ['desert', 10, 10, 2, 2], palm2: ['desert', 12, 10, 2, 2], palms: ['desert', 10, 4, 4, 3], thorn: ['desert', 8, 10, 2, 2], bone: ['desert', 17, 11, 1, 1], skull: ['desert', 18, 11, 1, 1], bone2: ['desert', 19, 11, 1, 1], stower: ['desert', 14, 4, 3, 6], dome: ['desert', 0, 0, 3, 3], dome2: ['desert', 3, 0, 3, 5], flat: ['desert', 6, 0, 4, 3], stall: ['desert', 2, 10, 2, 2], stallY: ['desert', 4, 10, 2, 2], lion: ['desert', 0, 9, 2, 3], rockS: ['nature', 15, 10, 2, 2], rockSB: ['nature', 17, 10, 4, 3],
  col: ['temple', 0, 0, 1, 3], colB: ['temple', 1, 1, 1, 2], colC: ['temple', 2, 0, 1, 3], gate: ['temple', 8, 6, 3, 3], stat: ['temple', 1, 12, 2, 3], arch: ['temple', 5, 10, 1, 2], archG: ['temple', 6, 10, 1, 2], niche: ['temple', 7, 10, 1, 2], pool: ['temple', 11, 12, 3, 3], slab: ['temple', 8, 13, 3, 2], rub: ['temple', 12, 11, 1, 1], rub2: ['temple', 13, 11, 1, 1], tent: ['camp', 7, 0, 3, 3],
};
// ---------- 場面。items / side = [小物, 横の位置(0〜1。画面の幅に対する中央), 下へずらす画素] ----------
//   wood … 奥に重ねる木の帯 / wall … 岩や石の壁 / pad … 足場 / dim … 暗幕の濃さ / side … 左右の手前(せまい画面では出さない)
const S = {
  mura: { floor: 'grass', wood: ['tree', 'pine', 'tree'], items: [['houseO', 0.2, 0], ['flowerR', 0.42, 6], ['houseW', 0.8, 0], ['tree', 0.5, -4], ['flowerY', 0.58, 8]], side: [['bush', 0.03, 0], ['flowerW', 0.95, 4]], pad: AUTO.path },
  shinden: { floor: 'grass', wood: ['pine', 'tree'], items: [['pillar', 0.08, 2], ['pillarG', 0.27, 0], ['statF', 0.5, 2], ['pillarG', 0.73, 0], ['pillar', 0.92, 2]], side: [['bushL', 0.04, 0], ['fern', 0.96, 2]], pad: AUTO.path },
  mori: { floor: 'grass', wood: ['pine', 'pine', 'tree'], items: [['pineB', 0.14, 4], ['tree', 0.45, 0], ['stump', 0.62, 6], ['pineB', 0.9, 4]], side: [['bush', 0.03, 0], ['fern', 0.96, 5]], pad: AUTO.path },
  moriOku: { floor: 'grass', wood: ['pine', 'pine', 'pine'], items: [['pineB', 0.1, 4], ['pineB', 0.36, 0], ['pineB', 0.64, 0], ['pineB', 0.9, 4]], side: [['fern', 0.03, 0], ['bushL', 0.96, 5]], pad: AUTO.path },
  shukuba: { floor: 'deep', wood: ['cherry', 'tree', 'cherry'], items: [['onsenW', 0.17, 0], ['flagR', 0.31, 4], ['cherryB', 0.52, -2], ['flagP', 0.7, 4], ['onsenB', 0.85, 0]], side: [['bush', 0.03, 0], ['flowerW', 0.95, 4]], pad: AUTO.pathDark },
  mayoi: { floor: 'deep', wood: ['mtree', 'tree', 'mtree'], items: [['mtreeB', 0.12, 4], ['pine', 0.4, 0], ['bigStump', 0.62, 6], ['mtreeB2', 0.9, 4]], side: [['log', 0.03, 0], ['fern', 0.96, 5]], pad: AUTO.pathDark, dim: 0.42 },
  mayoiIke: { floor: 'deep', wood: ['mtree', 'tree', 'mtree'], items: [['mtreeB', 0.08, 0], ['mtreeB2', 0.93, 0]], water: AUTO.waterDark, side: [['fern', 0.04, 0], ['bush', 0.95, 5]], pad: AUTO.pathDark, dim: 0.42 },
  mayoiKoke: { floor: 'deep', wood: ['mtree', 'mtree', 'tree'], items: [['mrock', 0.1, 4], ['mtreeB', 0.36, 0], ['frog', 0.62, 6], ['mtreeB2', 0.9, 2]], moss: true, side: [['log', 0.03, 0], ['fern', 0.96, 5]], pad: AUTO.pathDark, dim: 0.44 },
  bakemura: { floor: 'deep', wood: ['mtree', 'tree', 'mtree'], items: [['mhut', 0.14, 2], ['mrock', 0.4, 5], ['mhut2', 0.62, 0], ['mtree', 0.9, 4]], side: [['log', 0.03, 0], ['fern', 0.96, 5]], pad: AUTO.pathDark, dim: 0.42 },
  odou: { floor: 'deep', wood: ['mtree', 'tree', 'mtree'], items: [['mtreeB', 0.08, 2], ['pillarG', 0.27, 6], ['hall', 0.5, 2], ['pillarG', 0.73, 6], ['mtreeB2', 0.92, 2]], side: [['fern', 0.03, 0], ['bush', 0.96, 5]], pad: AUTO.pathDark, dim: 0.42 },
  tankou: { floor: 'ash', wood: ['dead', 'dead', 'pine'], items: [['woodHut', 0.16, 0], ['cart', 0.42, 6], ['hutBig', 0.8, 0]], side: [['barrel', 0.04, 0], ['box', 0.95, 4]], pad: AUTO.pathAsh },
  haikou: { floor: 'mine', wall: 'rock', items: [['ore', 0.1, 4], ['cryB', 0.3, 2], ['cart', 0.52, 9], ['oreB', 0.76, 3], ['cryP', 0.93, 5]], rail: true, side: [['rockG', 0.02, 0], ['peb', 0.95, 4]], dim: 0.3 },
  suisho: { floor: 'mine', wall: 'rock', items: [['oreB', 0.07, 5], ['cubB', 0.2, 4], ['cryB', 0.3, 7], ['ore', 0.44, 3], ['cryP', 0.57, 6], ['cubP', 0.68, 3], ['oreB', 0.82, 5], ['cryB', 0.95, 8]], glint: true, side: [['cryP', 0.03, 0], ['cryB', 0.97, 5]], dim: 0.3 },
  suibotsu: { floor: 'mine', wall: 'rock', items: [['rockG', 0.08, 4], ['cryB', 0.94, 3]], pond: AUTO.waterAsh, side: [['rockG', 0.02, 0], ['peb', 0.95, 4]], dim: 0.34 },
  sabaku: { floor: 'sandD', wall: 'dune', items: [['rockSB', 0.12, 4], ['thorn', 0.44, 5], ['stower', 0.66, -2], ['palm', 0.92, 5]], side: [['bone', 0.05, 0], ['skull', 0.94, 6]], pad: AUTO.sand, dim: 0.4 },
  oasis: { floor: 'sandD', wall: 'dune', items: [['palms', 0.1, 2], ['palms', 0.92, 2]], water: AUTO.waterSand, side: [['palm2', 0.02, 0], ['thorn', 0.97, 5]], pad: AUTO.sand, dim: 0.4 },
  sunamachi: { floor: 'sandD', wall: 'dune', items: [['dome', 0.14, 2], ['stall', 0.38, 5], ['flat', 0.62, 0], ['palm', 0.9, 5]], side: [['bone', 0.05, 0], ['skull', 0.94, 6]], pad: AUTO.sand, dim: 0.4 },
  iseki: { floor: 'ruin', wall: 'brick', deco: ['arch', 'niche', 'archG', 'niche'], items: [['col', 0.09, 4], ['col', 0.36, 4], ['colC', 0.64, 4], ['col', 0.91, 4]], side: [['rub2', 0.04, 0], ['rub', 0.95, 5]], medal: 8, dim: 0.46 },
  nakaniwa: { floor: 'ruin', wall: 'brick', deco: ['arch', 'arch'], items: [['stat', 0.12, 4], ['colB', 0.32, 6], ['pool', 0.52, 10], ['colC', 0.74, 4], ['stat', 0.9, 4]], side: [['rub', 0.04, 0], ['rub2', 0.95, 5]], medal: 8, dim: 0.46 },
  mon: { floor: 'ruin', wall: 'brick', deco: ['niche', 'gate', 'niche'], items: [['stat', 0.14, 4], ['stat', 0.86, 4]], side: [['rub2', 0.04, 0], ['rub', 0.95, 5]], medal: 8, dim: 0.46 },
  shinbu: { floor: 'ruinD', wall: 'brick', deco: ['niche', 'archG', 'niche', 'arch'], items: [['colC', 0.08, 4], ['stat', 0.33, 4], ['colB', 0.66, 6], ['col', 0.92, 4]], side: [['rub', 0.04, 0], ['rub2', 0.95, 5]], medal: 5, dim: 0.5 },
  su: { floor: 'ruinD', wall: 'brick', deco: ['niche', 'niche'], items: [['colC', 0.1, 2], ['bone', 0.24, 9], ['slab', 0.5, -14], ['skull', 0.76, 9], ['colB', 0.9, 4]], side: [['bone2', 0.04, 0], ['bone', 0.95, 5]], pad: AUTO.sand, dim: 0.5 },
  yofuke: { floor: 'grass', wood: ['tree', 'pine', 'tree'], items: [['houseO', 0.17, 0], ['fire', 0.44, 9], ['shop', 0.62, 0], ['pine', 0.88, 2]], side: [['bush', 0.03, 0], ['flowerW', 0.95, 4]], pad: AUTO.path, night: true, glow: 0.44 },
};
export const SCENES = S, BG_PARTS = P;   // テスト用(切り出しがシートの中か、名前の打ちまちがいがないか)

// 足場:敵の足もとをかこむ、角の丸い 1 枚。中央ほど広い 3〜4 段
function padAt(x, y, foot, nx, H) { const r0 = Math.round((foot - (foot > H - 30 ? 52 : 24)) / T), r1 = Math.max(r0 + 3, Math.floor((H - 1) / T)); return y >= r0 && (y > r0 || (x > 1 && x < nx - 3)) && y <= r1 + 1 && x >= 1 && x < nx - 2; }

function bake(ctx, name, W, H, foot, opt, rail) {
  const s = S[name], im = sheet, nx = Math.ceil(W / T) + 1, ny = Math.ceil(H / T) + 1, top = Math.max(3, Math.round(H * 0.26 / T)), Y0 = top * T;
  const put = (sn, a, b, x, y, w = 1, h = 1) => ctx.drawImage(im(sn), a * T, b * T, w * T, h * T, Math.round(x * T), Math.round(y * T), w * T, h * T);
  const veil = (c, al, y, h) => { ctx.globalAlpha = al; ctx.fillStyle = c; ctx.fillRect(0, y, W, h); ctx.globalAlpha = 1; };
  const spr = (n, cx, fy) => { const [sn, a, b, w, h] = P[n], x = Math.round(cx - w * T / 2), y = Math.round(fy); ctx.globalAlpha = 0.3; ctx.fillStyle = INK; ctx.fillRect(x + 2, y - 3, w * T - 4, 4); ctx.fillRect(x + 5, y + 1, w * T - 10, 2); ctx.globalAlpha = 1; put(sn, a, b, x / T, y / T - h, w, h); };
  // 床
  const fl = FLOOR[s.floor];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const [sn, a, b] = fl(x, y); put(sn, a, b, x, y); if (s.floor === 'mine' && hash(x, y) < 0.09) { const d = MINE_BITS[Math.floor(hash(y, x) * 6)]; put('floorD', d[0], d[1], x, y); } if (s.moss && y > top && hash(x + 9, y) < 0.16) put('aband', 7 + Math.floor(hash(y, x) * 3), 3, x, y); }
  // 奥
  if (s.wood) {   // 林:奥ほど暗い 3 列
    const [sn, a, b] = fl(0, 0); for (let y = 0; y < top; y++) for (let x = 0; x < nx; x++) put(sn, a, b, x, y);
    veil(INK, 0.45, 0, Y0);
    for (let r = 2; r >= 0; r--) { const fy = Y0 - 6 - r * 17; for (let x = r % 2 ? -14 : 0, i = r; x < W + 16; x += 27, i++) spr(s.wood[i % s.wood.length], x, fy + (hash(i, r) < 0.5 ? 0 : 2)); veil(INK, r === 2 ? 0.4 : r === 1 ? 0.3 : 0.18, 0, Y0 - 4); }
  } else if (s.wall === 'rock') {   // 廃坑:暗がりの下に、岩の正面 3 段
    for (let x = 0; x < nx; x++) { for (let y = 0; y < top; y++) put('hole', 1, 1, x, y); const w0 = Math.max(0, top - 3); for (let j = 0; j < 3; j++) put('volcan', 4 + (x % 3 === 0 ? 0 : x % 3 === 2 ? 2 : 1), j, x, w0 + j); if (hash(x, 5) < 0.3) put('nature', 4 + Math.floor(hash(x, 8) * 3), hash(x, 2) < 0.5 ? 14 : 16, x, top - 1 - (x & 1)); }
    veil(INK, 0.25, 0, Y0 - 10);
  } else if (s.wall === 'dune') {   // 砂漠:赤い崖の上に、遠い砂地
    for (let x = 0; x < nx; x++) { for (let y = 0; y < top; y++) put('floor', 1, 1, x, y); const c = x === 0 ? 0 : x % 4 === 3 ? 2 : x % 4 === 0 ? 0 : 1; put('relief', 1 + c, 5, x, top - 3); put('relief', 1 + c, 7, x, top - 2); if (top > 3) put('relief', 1 + (x % 5 === 0 ? 0 : x % 5 === 4 ? 2 : 1), 7, x, top - 4); }
    veil('#cf736d', 0.18, 0, Y0 - T); veil(INK, 0.16, 0, Y0 - T);
  } else if (s.wall === 'brick') {   // 遺跡:石の壁。上の段は天井の暗がり
    for (let x = 0; x < nx; x++) for (let y = 0; y < top; y++) put('temple', 5, y === top - 1 ? 8 : y === 0 ? 6 : 7, x, y);
    if (s.deco) { const n = s.deco.length; for (let i = 0; i < n; i++) { const q = P[s.deco[i]]; put(...q.slice(0, 3), ((i + 0.5) / n * W - q[3] * 8) / T, top - q[4], q[3], q[4]); } }
    veil(INK, 0.3, 0, T); veil(INK, 0.18, 0, Y0);
  }
  // 地平の線の影
  if (s.wall !== 'dune') { veil(INK, 0.35, Y0, 4); veil(INK, 0.18, Y0 + 4, 4); }
  // 円い模様の床
  if (s.medal) for (const cx of [W / 2 - 64, W / 2, W / 2 + 64]) put('temple', s.medal, 3, (cx - 24) / T, (foot - 30) / T, 3, 3);
  // 水(池・水没・オアシス):地平のすぐ手前
  const pool = (cfg, x0, x1, y0, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const [a, b] = blob((i, j) => x + i >= x0 && x + i < x1 && y + j >= y0 && y + j < y1, cfg); put(cfg.sheet, a, b, x, y); } };
  const wr = Math.max(2, Math.min(3, Math.floor((foot - Y0) / T) - 1));
  if (s.water) pool(s.water, 2, nx - 3, top - 1, top - 1 + wr); if (s.pond) pool(s.pond, -1, nx + 1, top, top + wr);
  if (s.rail && rail) for (let x = 0; x < nx; x++) rail(ctx, x, top);
  for (const [n, fx, dy] of [...s.items].sort((a, b) => a[2] - b[2])) spr(n, fx * W, Y0 + dy + (s.wood ? 2 : 4));
  if (s.glint) for (let i = 0; i < 7; i++) ctx.drawImage(im('sparkP'), 0, 0, im('sparkP').height, im('sparkP').height, Math.floor(hash(i, 21) * W), Math.floor(hash(i, 22) * (Y0 - 14)), im('sparkP').height, im('sparkP').height);
  veil(INK, 0.12, 0, Y0 + 2);
  // 足場
  if (s.pad) { const f = (x, y) => padAt(x, y, foot, nx, H); for (let y = top + 1; y < ny; y++) for (let x = 0; x < nx; x++) if (f(x, y)) { const [a, b] = blob((i, j) => f(x + i, y + j), s.pad); put(s.pad.sheet, a, b, x, y); } }
  // 左右の手前
  if (s.side && foot - Y0 > 60) s.side.forEach(([n, fx, dy], i) => spr(n, fx * W, foot - 34 + dy - i * 9));
  // 暗幕(遠くの景色)と、夜・灯り・砂嵐
  veil(INK, s.dim || 0.35, 0, H);
  if (s.night || opt.night) veil('#060c30', s.night ? 0.42 : 0.34, 0, H);
  if (s.glow) { const gx = Math.round(s.glow * W), gy = Y0 + 2; ctx.fillStyle = '#ffad5d'; for (const [r, h, al] of [[34, 10, 0.10], [24, 8, 0.12], [14, 5, 0.16]]) { ctx.globalAlpha = al; ctx.fillRect(gx - r, gy - h, r * 2, h * 2); ctx.fillRect(gx - r + 6, gy - h - 4, r * 2 - 12, h * 2 + 8); } ctx.globalAlpha = 1; spr('fire', gx, Y0 + 11); }
  if (opt.storm) { veil('#d2b37d', 0.34, 0, H); veil('#a3754e', 0.22, 0, Y0 + 8); }
}

// ---------- 呼び口:render.js の drawBattle から。foot = 敵の足もとの y ----------
let last = null;
export function drawBattleBg(ctx, g, W, H, foot, now, rail) {
  const p = g.save.pos, M = MAPS[p.map] || {}, name = sceneOf(M, p), night = !!(g.live && g.live.night), storm = !!M.stormNow;
  if (!Object.values(SHEETS).every(ready)) { ctx.fillStyle = '#2b3631'; ctx.fillRect(0, 0, W, H); return; }
  const key = [name, W, H, foot, night, storm].join('|');
  if (!last || last.key !== key) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; bake(x, name, W, H, foot, { night, storm }, rail); last = { key, c, fire: S[name].glow ? [Math.round(S[name].glow * W), Math.max(3, Math.round(H * 0.26 / T)) * T] : null }; }
  ctx.drawImage(last.c, 0, 0);
  if (last.fire) for (let i = 0; i < 3; i++) ctx.drawImage(sheet('fireP'), (1 + (Math.floor(now / 125) + i * 2) % 5) * 8, 0, 8, 12, last.fire[0] - 11 + i * 7, last.fire[1] - 16 - (i === 1 ? 4 : 0), 8, 12);   // たき火(地図と同じ火)
  if (storm) { const im = sheet('cloud'), t = now / 1000; ctx.globalAlpha = 0.16; for (let i = 0; i < 5; i++) { const v = 60 + i * 22, sp = W + 160; ctx.drawImage(im, Math.round(sp - ((t * v + i * 97) % sp)) - 80, Math.round(hash(i, 4) * (H - 30))); } ctx.globalAlpha = 1; }   // 砂嵐:砂けむりが右から左へ流れる
}
// 足もとの影(3 段。ぼかさない)
export function footShadow(ctx, cx, y, w) { const al = ctx.globalAlpha; ctx.fillStyle = INK; ctx.globalAlpha = al * 0.32; const h = Math.max(1, Math.round(w / 18)); for (const [k, d] of [[0.84, -1], [1, 0], [0.7, 1]]) ctx.fillRect(Math.round(cx - w * k / 2), y - h + d * h, Math.round(w * k), h); ctx.globalAlpha = al; }
