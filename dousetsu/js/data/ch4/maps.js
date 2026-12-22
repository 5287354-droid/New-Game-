// 第4章のマップ:砂時計の町(52×44)・砂の海(62×50)・遺跡・上層(60×50)・遺跡・深部(64×56)・室内 5。
// 町は「中央のオアシスを環状の道が囲む」形(第1章=斜めの川、第2章=坂の宿場、第3章=線路が割る町 とは別)。
// 遺跡は「壁で埋めてから掘る」作り方なので、掘ったマスは必ず全部つながる(ソルバーが確かめる)。状態で通れるマス(24〜27)は M.b では歩ける扱い。
import { RNG } from '../../rng.js';
import { G, MapB, sealPockets } from '../../mapkit.js';
import { ROOMS4 } from './rooms.js';

const wallAll = M => { M.rect(0, 0, M.w, M.h, G.RWALL); M.b.fill(1); };
const carve = (M, x, y, w, h, t = G.RFLOOR) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { M.setG(i, j, t); M.block(i, j, 0); } };
const setT = (M, x, y, t, b = 0) => { M.setG(x, y, t); M.block(x, y, b); };
const border = (M, n = 2) => { for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (x < n || y < n || x >= M.w - n || y >= M.h - n) setT(M, x, y, G.DUNE, 1); };
const gap = (M, x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) setT(M, i, j, G.SAND, 0); };
const ingr = (M, x, y, id, name) => M.thing(x, y, { type: 'ingr', spr: null, id: 'ig.' + M.id + '.' + id + x, ingr: id, label: name });
const sprinkle = (M, rng, p, keepNear = 0) => {   // 砂の飾り:枯れ木と岩(足もとだけふさぐ。道や物のまわりには置かない)
  for (let y = 4; y < M.h - 4; y++) for (let x = 4; x < M.w - 5; x++) {
    if (rng.next() >= p) continue;
    const cells = [[x, y], [x + 1, y], [x, y - 1], [x + 1, y - 1]];
    if (cells.some(([a, b]) => M.keep[M.i(a, b)] || M.g[M.i(a, b)] !== G.SAND || M.b[M.i(a, b)])) continue;
    M.obj(rng.next() < 0.6 ? 'dead' : 'rockB', x, y); void keepNear;
  }
};
const mark = (M, k, x, y, o = {}) => { (M.marks || (M.marks = [])).push({ k, x, y, ...o }); };

// ----- 室内(10×8)-----
function buildInterior(id, outside) {
  const def = ROOMS4[id], w = 10, h = 8;
  const M = new MapB(id, def.name, w, h, 'interior'); M.rect(0, 0, w, h, G.IFLOOR);
  for (let x = 0; x < w; x++) { M.setG(x, 0, G.IWALL); M.setG(x, h - 1, G.IWALL); M.block(x, 0); M.block(x, h - 1); }
  for (let y = 0; y < h; y++) { M.setG(0, y, G.IWALL); M.setG(w - 1, y, G.IWALL); M.block(0, y); M.block(w - 1, y); }
  M.setG(5, h - 1, G.MAT); M.block(5, h - 1, 0);
  M.warp(5, h - 1, outside.map, outside.x, outside.y, 'down', 'でぐち');
  M.spawn = { x: 5, y: h - 2 };
  for (const [type, x, y, spr, props] of def.things) {
    if (type === 'bed') { M.obj('bed', x, y); continue; }
    M.thing(x, y, { type, spr, ...props });
    if (spr === 'desk') { M.thing(x - 1, y, { type, spr: null, ...props, partOf: x + ',' + y }); M.thing(x + 1, y, { type, spr: null, ...props, partOf: x + ',' + y }); }
  }
  for (const [nid, x, y, sprite, dir] of def.npcs) M.npc({ id: nid, x, y, sprite, dir });
  return M;
}

// ----- 砂時計の町 52×44 -----
function buildTown() {
  const M = new MapB('sunadokei', '砂時計の町', 52, 44, 'desert'); const rng = new RNG(20261401);
  M.rect(0, 0, 52, 44, G.SAND); M.ch4 = true;
  border(M, 2);
  M.rect(44, 36, 6, 6, G.DUNE); for (let y = 36; y < 42; y++) for (let x = 44; x < 50; x++) M.block(x, y);   // 南東の砂丘の崖
  // 出口:西(くろがね村)・南(砂の海)・北東(遺跡の道)
  gap(M, 0, 23, 2, 2); gap(M, 25, 42, 2, 2); gap(M, 50, 4, 2, 2);
  // 道:北のキャラバン停留所への轍、環状の道、出口への道
  M.road(2, 4, 49, 4, 2);                                      // 轍(停留所の前)
  M.road(2, 12, 40, 12, 2); M.road(2, 33, 40, 33, 2);          // 環の上・下(2 マス幅)
  M.road(12, 12, 12, 34, 2); M.road(39, 12, 39, 34, 2);        // 環の左・右
  M.road(2, 23, 12, 23, 2); M.road(25, 34, 25, 42, 2);         // 西の道・南の道
  M.road(39, 4, 39, 12, 2); M.road(25, 4, 25, 12, 2);          // 北東の道・停留所への縦道
  for (let y = 12; y < 35; y++) for (let x = 12; x < 41; x++) if (M.g[M.i(x, y)] === G.PATH && M.g[M.i(x, y)] !== G.SAND) M.keep[M.i(x, y)] = 1;
  // オアシスの池と中島の祠(北の岸から板の飛び石)
  for (let y = 17; y <= 29; y++) for (let x = 18; x <= 34; x++) setT(M, x, y, G.WATER, 1);
  for (let y = 22; y <= 24; y++) for (let x = 25; x <= 27; x++) setT(M, x, y, G.SAND, 0);
  for (let y = 17; y <= 21; y++) setT(M, 26, y, G.PLANK, 0);
  M.keepRect(17, 16, 19, 15);
  M.thing(26, 23, { type: 'sign', spr: 'statue', id: 'sd.shrine', text: '中島の小さな祠だ。砂時計の形をした石が供えてある。' });
  // 北の並び(家のドアは 1 マス下の道へ)
  M.house('innH', 9, 9, { id: 'sinn', x: 5, y: 6 }, '宿「砂時計亭」');
  M.house('shopH', 16, 9, { id: 'smarket', x: 5, y: 6 }, '市場');
  M.house('houseB', 22, 9, { id: 'sstall', x: 5, y: 6 }, 'チップの露店');
  M.house('houseC', 28, 9, { id: 'stent', x: 5, y: 6 }, 'キラ事務所のテント');
  M.house('houseR', 34, 9, { id: 'soffice', x: 5, y: 6 }, '配信院の出張所');
  for (const x of [9, 16, 22, 28, 34]) M.keepRect(x - 2, 9, 5, 4);
  M.obj('tent', 5, 8, { full: true }); M.obj('tent', 44, 8, { full: true }); M.keepRect(2, 5, 7, 5); M.keepRect(42, 5, 8, 5);   // 停留所の天幕
  // 南の並び
  M.obj('houseA', 6, 40, { full: true }); M.obj('houseC', 36, 40, { full: true }); M.keepRect(4, 36, 8, 6); M.keepRect(34, 36, 8, 6);
  M.thing(23, 36, { type: 'sign', spr: 'sign', id: 'sd.sign.south', text: '↓ 砂の海 / ↑ 砂時計の町。砂嵐は 2 分おき。嵐のあいだは、そこから動かないか、慎重に。' });
  M.thing(41, 6, { type: 'sign', spr: 'sign', id: 'sd.sign.ne', text: '→ 遺跡の道。案内人が見つかるまで、崩れた岩で通れない。' });
  M.thing(3, 21, { type: 'sign', spr: 'sign', id: 'sd.sign.west', text: '← くろがね村(涸れ川の下流)' });
  M.thing(32, 31, { type: 'sign', spr: 'statue', id: 'sd.clock', text: '日時計だ。北・東・南・西の柱の影が、ばらばらの向きに伸びている。' });
  for (const [x, y, i] of [[8, 14, 1], [44, 22, 2], [8, 30, 3]]) M.thing(x, y, { type: 'pot', spr: i % 2 ? 'pot2' : 'pot', id: 'sd.p' + i, outdoors: true });
  ingr(M, 10, 15, 'natsume', 'なつめやし'); ingr(M, 42, 15, 'natsume', 'なつめやし'); ingr(M, 14, 41, 'tougarashi', '砂唐辛子');
  M.npc({ id: 'sd.caravan', x: 6, y: 6, sprite: 'Character/OldMan3', dir: 'right' });
  M.npc({ id: 'sd.kid', x: 20, y: 14, sprite: 'Character/Child', dir: 'down' });
  M.npc({ id: 'sd.merchant', x: 30, y: 14, sprite: 'Character/Villager2', dir: 'down' });
  M.npc({ id: 'sd.guard', x: 38, y: 6, sprite: 'Character/Inspector', dir: 'left' });
  // 撮れ高 8(街ブラ・料理配信)
  [['sd.oasis', 20, 15, 'view', 'オアシスの水面'], ['sd.station', 10, 6, 'view', 'キャラバン停留所'], ['sd.palm', 15, 22, 'hidden', 'ヤシの木かげの昼寝'], ['sd.island', 26, 21, 'view', '中島の祠'],
    ['sd.dune', 40, 31, 'hidden', '砂丘の貝がら'], ['sd.rut', 30, 4, 'view', '轍の地平線'], ['sd.camel', 36, 22, 'happen', 'ラクダの行列'], ['sd.clock2', 33, 32, 'ghost', '日時計の影が、少し動いた']].forEach(([id, x, y, kind, name]) => M.spot({ id, x, y, kind, name, mode: 'step' }));
  // 出入り口
  for (const y of [23, 24]) M.warp(0, y, 'kurogane', 48, y - 3, 'left', 'くろがね村へ');
  for (const x of [25, 26]) M.warp(x, 43, 'sunaumi', x, 47, 'up', '砂の海へ');
  for (const y of [4, 5]) { M.warp(51, y, 'iseki_ue', 2, y + 16, 'right', '遺跡の道へ'); M.warps['51,' + y].needFlag = 'E59'; }
  M.spawn = { x: 26, y: 40 };
  sprinkle(M, rng, 0.012);
  sealPockets(M, [[26, 40]]);
  return M;
}

// ----- 砂の海 62×50 -----
function buildSunaumi() {
  const M = new MapB('sunaumi', '砂の海', 62, 50, 'desert'); const rng = new RNG(20261402);
  M.rect(0, 0, 62, 50, G.SAND); M.ch4 = true; M.flow = {}; M.storm = true; border(M, 2);
  gap(M, 26, 48, 2, 2);
  // 流砂の川 3 本:行 [y0,y1]・流れ。飛び石(2 マス幅の砂の柱)で渡れる
  const rivers = [[12, 13, 'l', [10, 30, 50]], [20, 21, 'l', [20, 40]], [30, 31, 'r', [14, 36, 54]]];
  for (const [y0, y1, f, stones] of rivers) for (let y = y0; y <= y1; y++) for (let x = 2; x < 60; x++) {
    if (stones.some(s => x === s || x === s + 1)) continue;
    setT(M, x, y, G.QSAND, 0); M.flow[x + ',' + y] = f;
  }
  M.keepRect(2, 11, 58, 4); M.keepRect(2, 19, 58, 4); M.keepRect(2, 29, 58, 4);
  // 北西の砂竜の巣(砂丘の輪。入口は東)
  for (let x = 3; x <= 10; x++) for (const y of [3, 9]) setT(M, x, y, G.DUNE, 1);
  for (let y = 3; y <= 9; y++) { setT(M, 3, y, G.DUNE, 1); if (y !== 6) setT(M, 10, y, G.DUNE, 1); }
  M.keepRect(3, 3, 9, 8);
  // 蜃気楼のオアシス(北東)
  M.mirage = []; for (let y = 3; y <= 7; y++) for (let x = 50; x <= 56; x++) { setT(M, x, y, G.MIRAGE, 0); M.mirage.push([x, y]); }
  M.keepRect(49, 2, 9, 7);
  // ガルドの見張り塔(北の中ほど)
  M.obj('tower', 30, 9, { full: true }); M.keepRect(28, 1, 7, 10);
  M.npc({ id: 'sa.gard', x: 31, y: 10, sprite: 'Character/Inspector', dir: 'down' });
  // 小屋 2
  M.obj('hutA', 8, 25, {}); M.thing(9, 25, { type: 'safe', spr: null, id: 'safe5', hut: 'safe5' }); M.safehouses.push({ id: 'safe5', x: 9, y: 25, name: '小屋(西)' }); M.keepRect(6, 22, 7, 5);
  M.obj('hutB', 48, 25, {}); M.thing(49, 25, { type: 'safe', spr: null, id: 'safe6', hut: 'safe6' }); M.safehouses.push({ id: 'safe6', x: 49, y: 25, name: '小屋(東)' }); M.keepRect(46, 22, 7, 5);
  // 食材 7(砂蜜の巣・サボテン・隊商の残骸・井戸ほか。寄り道に多く置く)
  ingr(M, 5, 8, 'sumitsu', '砂蜜'); ingr(M, 22, 16, 'saboten', 'サボテンの実'); ingr(M, 8, 36, 'hoshiuo', '干し魚'); ingr(M, 16, 37, 'ganen', '岩塩');
  ingr(M, 40, 36, 'tokage', '火トカゲの尾'); ingr(M, 56, 38, 'lemon', 'オアシスレモン'); ingr(M, 52, 4, 'shinkirou', '蜃気楼の実');
  M.thing(24, 35, { type: 'sign', spr: 'sign', id: 'sa.wreck', text: '隊商の残骸だ。割れた樽に、干し魚が少し残っている。' });
  M.thing(30, 36, { type: 'sign', spr: 'statue', id: 'sa.statue', text: '砂の中の石像だ。半分埋まっていて、顔だけが空を見ている。' });
  M.thing(56, 40, { type: 'sign', spr: 'well', id: 'sa.well', text: '干上がった井戸だ。底に、人の足あとが残っている。' });
  M.thing(28, 46, { type: 'sign', spr: 'sign', id: 'sa.sign', text: '↑ 砂の川(流砂)は、飛び石の砂の柱で渡る。流されても、岸へ上がれば戻れる。' });
  // 敵(仮:第3章の魔物)
  const E = ['hyena', 'shinkiro', 'sunakake', 'pakuri', 'sunamushi'];
  [[16, 8], [24, 8], [44, 9], [36, 16], [14, 26], [34, 26], [54, 28], [20, 34], [44, 34], [10, 42], [34, 42], [50, 44]].forEach(([x, y], i) => M.symbol({ id: 'sa.s' + i, x, y, enemies: [E[i % E.length]], name: '砂漠の魔物' }));
  M.symbol({ id: 'sa.rare', x: 6, y: 6, enemies: ['ougon'], name: '黄金の砂竜', rare: true });
  // 撮れ高 11(うち 2 つは砂嵐のあいだだけ=event)
  [['sa.tower', 31, 11, 'view', '見張り塔'], ['sa.mirage', 53, 6, 'hidden', '蜃気楼のオアシス'], ['sa.nest', 6, 8, 'view', '砂竜の巣'], ['sa.stone', 12, 11, 'view', '流砂の飛び石'], ['sa.river', 42, 19, 'happen', '流砂に流される'],
    ['sa.wreckS', 25, 36, 'hidden', '隊商の残骸'], ['sa.stat', 29, 37, 'view', '砂の中の石像'], ['sa.wellS', 55, 40, 'ghost', '干上がった井戸の足あと'], ['sa.oasis', 36, 24, 'view', '砂の海の夕景'], ['sa.camp', 8, 27, 'hidden', '小屋のそばの焚き火あと']]
    .forEach(([id, x, y, kind, name]) => M.spot({ id, x, y, kind, name, mode: 'step' }));
  M.spot({ id: 'sa.pillar', x: 34, y: 26, kind: 'rare', name: '砂から立ちあがる柱(砂嵐のあいだだけ)', mode: 'event', ev: 'storm.pillar', storm: true });
  M.spot({ id: 'sa.buried', x: 18, y: 41, kind: 'rare', name: '砂に埋もれた像(砂嵐のあいだだけ)', mode: 'event', ev: 'storm.buried', storm: true });
  M.spawn = { x: 26, y: 47 };
  for (const x of [26, 27]) M.warp(x, 49, 'sunadokei', x - 1, 41, 'up', '砂時計の町へ');
  sprinkle(M, rng, 0.01);
  sealPockets(M, [[26, 47]]);
  return M;
}

// ----- 遺跡・上層「双子の回廊」60×50 -----
const UE = {
  YU: [2, 18, 6, 6], KI: [52, 18, 6, 6], M1: [4, 10, 6, 5], M3: [4, 28, 6, 5], M2: [16, 8, 6, 5], COURT: [26, 10, 10, 9], M5: [42, 8, 6, 5], M6: [52, 3, 6, 5], M4: [52, 28, 6, 5],
  GATE: [26, 26, 8, 7], S1: [6, 2, 6, 4], S2: [22, 2, 6, 4], S3: [44, 1, 6, 4], S4: [14, 20, 6, 5], S5: [42, 20, 6, 5], S6: [4, 42, 6, 5], S7: [46, 42, 6, 5],
  A: [12, 36, 5, 4], B: [22, 36, 5, 4], C: [36, 36, 5, 4], D: [46, 36, 5, 4],
};
export const UE_ROOMS = Object.entries(UE).map(([id, [x, y, w, h]]) => ({ id, x, y, w, h }));
const ctr = r => [r[0] + (r[2] >> 1), r[1] + (r[3] >> 1)];
const L = (M, a, b) => { const [x1, y1] = ctr(UE[a]), [x2, y2] = ctr(UE[b]); carve(M, Math.min(x1, x2), y1, Math.abs(x2 - x1) + 2, 2); carve(M, x2, Math.min(y1, y2), 2, Math.abs(y2 - y1) + 2); };
export const UE_JIN = [   // [id, 陣の種類, 部屋, x, y, 蜃気楼候補?]
  ['m1', 'main', 'M1', 7, 12], ['m2', 'main', 'M2', 19, 10], ['m3', 'main', 'M3', 7, 30], ['m4', 'main', 'M4', 55, 30], ['m5', 'main', 'M5', 45, 10], ['m6', 'main', 'M6', 55, 5],
  ['s1', 'side', 'S1', 8, 3], ['s2', 'side', 'S2', 24, 3], ['s3', 'side', 'S3', 46, 2], ['s4', 'side', 'S4', 16, 22], ['s5', 'side', 'S5', 44, 22], ['s7', 'side', 'S7', 48, 44],
  ['xA', 'side', 'A', 14, 38, true], ['xB', 'side', 'B', 24, 38, true], ['xC', 'side', 'C', 38, 38, true], ['xD', 'side', 'D', 48, 38, true],
];
export const KIRA_WAY = ['KI', 'M4', 'M6', 'M5', 'COURT', 'M2', 'M1', 'M3', 'GATE'];
// 床の格子の最短経路(キラ用。橋・扉は使わない)。from,to = [x,y]。道は配列で返す
export function gridPath(M, from, to, passable) {
  const k = (x, y) => y * M.w + x, prev = new Map([[k(...from), null]]), q = [from];
  while (q.length) { const [x, y] = q.shift(); if (x === to[0] && y === to[1]) break; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (!M.inb(nx, ny) || prev.has(k(nx, ny)) || !passable(nx, ny)) continue; prev.set(k(nx, ny), [x, y]); q.push([nx, ny]); } }
  if (!prev.has(k(...to))) return null; const out = []; let c = to; while (c) { out.push(c); c = prev.get(k(...c)); } return out.reverse();
}
function buildUe() {
  const M = new MapB('iseki_ue', '遺跡・上層', 60, 50, 'ruins'); const rng = new RNG(20261403);
  wallAll(M); M.ch4 = true; M.sgate = {}; M.storm = true;
  for (const [id, r] of Object.entries(UE)) { void id; carve(M, ...r); }
  [['YU', 'M1'], ['YU', 'M3'], ['YU', 'S4'], ['M1', 'S1'], ['M2', 'S2'], ['S1', 'S2'], ['M2', 'COURT'], ['COURT', 'M5'], ['M5', 'S3'], ['M5', 'M6'], ['M6', 'M4'], ['M4', 'KI'], ['KI', 'S5'], ['S5', 'COURT'],
    ['COURT', 'GATE'], ['M3', 'GATE'], ['M3', 'A'], ['A', 'B'], ['GATE', 'C'], ['M4', 'D'], ['C', 'D'], ['M3', 'S6']].forEach(([a, b]) => L(M, a, b));
  // 砂時計の橋(M1 → M2 の近道):橋のマスは、レバーを引いて 30 歩のあいだだけ歩ける(歩数で数える)。使わない遠回り(M1 → 星見 → 隠し → M2)がある
  carve(M, 10, 11, 6, 2); for (const x of [12, 13]) for (const y of [11, 12]) setT(M, x, y, G.SBRIDGE, 0);
  // 宝物庫の石の扉(食料庫のレバー)
  carve(M, 48, 40, 2, 2);
  for (const x of [48, 49]) { setT(M, x, 40, G.SGATE, 0); M.sgate[x + ',40'] = 'treasure'; }
  // 出入り口:西の入口(遺跡の道)・中央の門の南の階段(深部へ)
  carve(M, 1, 20, 1, 2); for (const y of [20, 21]) M.warp(1, y, 'sunadokei', 49, y - 16, 'left', '遺跡の道を戻る');
  carve(M, 30, 32, 2, 1); for (const x of [30, 31]) M.warp(x, 32, 'iseki_oku', x, 2, 'down', '深部への階段');
  // 陣 16(うち蜃気楼候補 4 のうち 2 は、配信ごとに蜃気楼)
  M.jin = []; M.jinAt = {};
  for (const [id, kind, room, x, y, cand] of UE_JIN) { setT(M, x, y, G.JIN, 0); M.jin.push({ id, kind, room, x, y, ...(cand ? { cand: true } : {}) }); M.jinAt[x + ',' + y] = id; }
  M.keepRect(0, 0, 60, 50);
  // 小屋 2
  M.obj('hutA', 3, 19, {}); M.thing(4, 19, { type: 'safe', spr: null, id: 'safe7', hut: 'safe7' }); M.safehouses.push({ id: 'safe7', x: 4, y: 19, name: '小屋(ユウ側の入口)' });
  M.obj('hutB', 54, 19, {}); M.thing(55, 19, { type: 'safe', spr: null, id: 'safe8', hut: 'safe8' }); M.safehouses.push({ id: 'safe8', x: 55, y: 19, name: '小屋(キラ側の入口)' });
  // レバー:橋(M1)・妨害 L1〜L3(水門。キラの道が +40)・宝物庫の扉(食料庫)
  M.thing(9, 13, { type: 'lever', spr: null, id: 'bridge', lv: 'bridge' });
  M.thing(9, 11, { type: 'lever', spr: null, id: 'L1', lv: 'L1' }); M.thing(33, 30, { type: 'lever', spr: null, id: 'L2', lv: 'L2' }); M.thing(46, 12, { type: 'lever', spr: null, id: 'L3', lv: 'L3' });
  M.thing(8, 44, { type: 'lever', spr: null, id: 'treasure', lv: 'treasure' });
  M.thing(50, 42, { type: 'chest', spr: 'chest', id: 'ue.haori', loot: { flag: 'got.haori' } });   // 宝物庫:ガルドの「砂除けの陣羽織」
  // 食材 6(寄り道の先に多く)
  ingr(M, 8, 45, 'kinoko', '遺跡キノコ'); ingr(M, 5, 43, 'hoshiniku', '干し肉'); ingr(M, 17, 24, 'ganen', '岩塩'); ingr(M, 50, 44, 'sumitsu', '砂蜜'); ingr(M, 45, 22, 'saboten', 'サボテンの実'); ingr(M, 22, 4, 'tougarashi', '砂唐辛子');
  // 敵(仮)・撮れ高 12
  const E = ['sekizou', 'saisei', 'hyena', 'shinkiro', 'pakuri', 'sunakake', 'sunamushi'];
  [['M1', 8, 13], ['M2', 20, 12], ['M3', 8, 31], ['M4', 56, 31], ['M5', 46, 12], ['M6', 56, 7], ['COURT', 28, 13], ['COURT', 33, 16], ['S4', 18, 24], ['S5', 46, 24], ['GATE', 28, 29], ['C', 39, 39]]
    .forEach(([r, x, y], i) => M.symbol({ id: 'ue.s' + i, x, y, enemies: i === 6 ? ['pakuri', 'sunakake'] : [E[i % E.length]], name: r === 'COURT' ? '中庭の守り' : '遺跡の魔物', ...(M.jinAt[x + ',' + y] ? {} : {}) }));
  [['ue.hall', 27, 17, 'view', '回廊の灯'], ['ue.star', 8, 4, 'view', '星見の間の天井'], ['ue.hide', 24, 4, 'hidden', '隠し部屋の隠し扉'], ['ue.mirror', 46, 3, 'view', '鏡の間'], ['ue.book', 16, 23, 'view', '砂の書庫'],
    ['ue.libra', 44, 24, 'hidden', '天秤の間'], ['ue.court', 30, 14, 'view', '中庭の砂の流れ'], ['ue.gate', 29, 28, 'view', '中央の門'], ['ue.bridge', 12, 11, 'happen', '砂時計の橋'], ['ue.food', 6, 44, 'hidden', '食料庫'],
    ['ue.treasure', 48, 45, 'view', '宝物庫'], ['ue.mir', 23, 39, 'ghost', '蜃気楼の部屋']].forEach(([id, x, y, kind, name]) => M.spot({ id, x, y, kind, name, mode: 'step' }));
  M.spot({ id: 'ue.stormcol', x: 28, y: 16, kind: 'rare', name: '中庭の砂から出る柱(砂嵐のあいだだけ)', mode: 'event', ev: 'storm.col', storm: true });
  M.symbol({ id: 'ue.boss', x: 30, y: 31, enemies: ['monban'], name: '遺跡の門番', mid: true });
  M.spawn = { x: 4, y: 21 };
  // キラの道順と、本道の陣へ着く歩数 d、仕掛けの遅れ c
  const free = (x, y) => !M.b[M.i(x, y)] && ![G.SBRIDGE, G.SGATE].includes(M.g[M.i(x, y)]);
  const pts = KIRA_WAY.map(r => ctr(UE[r])), path = [pts[0]], d = {};
  const at = {}; KIRA_WAY.forEach((r, i) => { at[r] = i; });
  for (let i = 1; i < pts.length; i++) { const seg = gridPath(M, pts[i - 1], pts[i], free); if (!seg) throw new Error('キラの道順がつながらない ' + KIRA_WAY[i]); path.push(...seg.slice(1)); }
  const room2idx = {}; { let acc = 0; for (let i = 1; i < pts.length; i++) { const seg = gridPath(M, pts[i - 1], pts[i], free); acc += seg.length - 1; room2idx[KIRA_WAY[i]] = acc; } room2idx.KI = 0; }
  const mainRoom = { m1: 'M1', m2: 'M2', m3: 'M3', m4: 'M4', m5: 'M5', m6: 'M6' };
  for (const [id, r] of Object.entries(mainRoom)) d[id] = room2idx[r];
  M.race = { jin: M.jin.map(j => ({ id: j.id, kind: j.kind, x: j.x, y: j.y, ...(j.cand ? { cand: true } : {}) })), order: ['m4', 'm6', 'm5', 'm2', 'm1', 'm3'], d, c: { m4: 25, m6: 25, m5: 25, m2: 25 }, path, LK: path.length - 1, kiraStart: pts[0], rooms: UE_ROOMS };
  M.court = UE.COURT;
  void at; void rng;
  return M;
}

// ----- 遺跡・深部「大蛇の巣」64×56 -----
export const OKU = { E: [26, 1, 10, 6], H: [16, 8, 32, 8], J: [14, 24, 36, 6], T3: [14, 41, 36, 6], BR: [22, 48, 20, 6], MR: [54, 6, 8, 8] };
function buildOku() {
  const M = new MapB('iseki_oku', '遺跡・深部', 64, 56, 'ruins'); const rng = new RNG(20261404);
  wallAll(M); M.ch4 = true; M.sandlv = {}; M.flow = {};
  for (const r of Object.values(OKU)) carve(M, ...r);
  carve(M, 30, 7, 2, 1);                                           // 入口 → 広間
  for (const [x0, zone] of [[18, 'A'], [44, 'B']]) { carve(M, x0, 16, 2, 8); for (let y = 18; y <= 21; y++) for (const x of [x0, x0 + 1]) { setT(M, x, y, G.SANDLV, 0); M.sandlv[x + ',' + y] = zone; } }
  carve(M, 48, 11, 6, 2); for (let x = 49; x <= 50; x++) for (let y = 11; y <= 12; y++) { setT(M, x, y, G.SANDLV, 0); M.sandlv[x + ',' + y] = 'C'; }
  carve(M, 30, 30, 2, 11, G.QSAND); for (let y = 30; y <= 40; y++) for (const x of [30, 31]) M.flow[x + ',' + y] = 'd';   // 流砂の滝(一方通行)
  carve(M, 48, 30, 2, 11);                                          // 戻り道(東の縦穴の階段)
  carve(M, 30, 47, 2, 1);                                          // 祭壇 → 巣
  // 入口の階段(上層へ)
  for (const x of [30, 31]) M.warp(x, 1, 'iseki_ue', x, 31, 'up', '上層への階段');
  // 砂時計の柱 P1〜P3(広間)
  [[20, 10, 'P1'], [31, 10, 'P2'], [42, 10, 'P3']].forEach(([x, y, id]) => M.thing(x, y, { type: 'pillar', spr: null, id, sw: id }));
  // 小屋・安全地帯(祭壇=料理台)
  M.obj('hutA', 20, 27, {}); M.thing(21, 27, { type: 'safe', spr: null, id: 'safe9', hut: 'safe9' }); M.safehouses.push({ id: 'safe9', x: 21, y: 27, name: '小屋(中の間)' });
  M.thing(25, 44, { type: 'safe', spr: 'bell', id: 'safeA', hut: 'safeA' }); M.safehouses.push({ id: 'safeA', x: 25, y: 44, name: '灯りのない祭壇(安全地帯)' });
  M.thing(35, 44, { type: 'cooktable', spr: 'campfire', id: 'cook1' });
  // 食材 6 と寄り道
  ingr(M, 58, 8, 'kodai', '古代の種'); ingr(M, 60, 12, 'kinoko', '遺跡キノコ'); ingr(M, 40, 27, 'lemon', 'オアシスレモン'); ingr(M, 16, 28, 'hoshiuo', '干し魚'); ingr(M, 18, 44, 'natsume', 'なつめやし'); ingr(M, 46, 44, 'tokage', '火トカゲの尾');
  M.thing(57, 10, { type: 'sign', spr: 'bookshelf', id: 'oku.mural', text: '壁画の間だ。砂時計を持つ人影と、うねる大蛇の絵。秘伝のレシピらしき模様もある。' });
  M.thing(17, 43, { type: 'sign', spr: 'sack', id: 'oku.memo', text: '台本の切れ端が落ちている。「4 ラウンド目:回線」。(拾えるのは後半のイベントで)' });
    const E = ['sekizou', 'saisei', 'hyena', 'shinkiro', 'pakuri', 'sunakake', 'sunamushi'];
  [[24, 12], [38, 12], [30, 26], [40, 26], [18, 26], [22, 44], [40, 44], [58, 10], [34, 14], [46, 28]].forEach(([x, y], i) => M.symbol({ id: 'ok.s' + i, x, y, enemies: [E[(i + 2) % E.length]], name: '遺跡の魔物' }));
  [['ok.hall', 24, 14, 'view', '砂時計の広間'], ['ok.mural', 58, 9, 'hidden', '壁画の間(秘伝レシピ)'], ['ok.zoneA', 18, 23, 'view', '区画 A の砂'], ['ok.zoneB', 44, 23, 'view', '区画 B の砂'], ['ok.fall', 30, 29, 'happen', '流砂の滝'],
    ['ok.mid', 36, 27, 'view', '中の間'], ['ok.memo', 17, 44, 'hidden', 'キラの忘れ物'], ['ok.altar', 30, 44, 'view', '灯りのない祭壇'], ['ok.stair', 48, 36, 'view', '戻りの階段'], ['ok.pillar', 31, 12, 'view', '砂時計の柱'],
    ['ok.tier', 24, 28, 'hidden', '壁の落書き'], ['ok.door', 31, 47, 'view', '大蛇の巣の入口']].forEach(([id, x, y, kind, name]) => M.spot({ id, x, y, kind, name, mode: 'step' }));
  M.bossRoom = { x: 31, y: 51 }; M.symbol({ id: 'ok.boss', x: 31, y: 51, enemies: ['orochi'], name: '砂の大蛇', boss: true });
  M.spawn = { x: 30, y: 3 };
  M.keepRect(0, 0, 64, 56); void rng;
  return M;
}

export const buildMaps = () => {
  const out = { sunadokei: buildTown(), sunaumi: buildSunaumi(), iseki_ue: buildUe(), iseki_oku: buildOku() };
  for (const [id, x, y] of [['sinn', 9, 10], ['smarket', 16, 10], ['sstall', 22, 10], ['stent', 28, 10], ['soffice', 34, 10]]) out[id] = buildInterior(id, { map: 'sunadokei', x, y });
  return out;
};

// くろがね村(第3章)の東の端に、砂時計の町への道を足す(CLAUDE.md:町ごとに出口の位置を変える)。第4章の解放まで通れない
export function installSouth(MAPS) {
  const M = MAPS.kurogane; if (!M || M.southOpen) return; M.southOpen = true;
  M.objs = M.objs.filter(o => { const hit = o.x >= 44 && o.y - o.h + 1 <= 21 && o.y >= 19; if (hit) for (let i = 0; i < o.w; i++) M.block(o.x + i, o.y, 0); return !hit; });
  M.decals = M.decals.filter(d => !(d.x >= 44 && (d.y === 20 || d.y === 21)));
  for (let x = 42; x <= 49; x++) for (const y of [20, 21]) { if (M.things[x + ',' + y]) continue; M.setG(x, y, G.PATH); M.block(x, y, 0); }
  M.keepRect(41, 19, 9, 4);
  for (const y of [20, 21]) { M.warp(49, y, 'sunadokei', 1, y + 3, 'right', '砂時計の町へ'); M.warps['49,' + y].needCh = 4; }
  M.thing(45, 19, { type: 'sign', spr: 'sign', id: 'k.sign.south', text: '→ 砂時計の町(砂漠の遺跡の入口)。第3章の先の道。' });
}
