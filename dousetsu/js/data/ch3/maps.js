// 第3章のマップ:くろがね村(50×40)、廃坑・上層(60×50)、廃坑・下層(64×56)、室内。
// 町は線路が縦に割る形(第1章=斜めの川、第2章=坂の宿場とは別)。道は踏切 3 か所でまたぐ。東は涸れ川。
// ダンジョンは「壁で埋めてから掘る」作り方なので、掘ったマスは必ず全部つながる(ソルバーが確かめる)。
import { RNG } from '../../rng.js';
import { G, MapB, scatter } from '../../mapkit.js';
import { ROOMS3 } from './rooms.js';
import { CART_STOPS } from './rail.js';

const wallAll = M => { M.rect(0, 0, M.w, M.h, G.WALL); M.b.fill(1); };
const carve = (M, x, y, w, h, t = G.CFLOOR) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { M.setG(i, j, t); M.block(i, j, 0); } };
const mark = (M, k, x, y, o = {}) => { (M.marks || (M.marks = [])).push({ k, x, y, ...o }); };
const pit = (M, x, y, to, tx, ty) => { M.warp(x, y, to, tx, ty, 'down', '縦穴'); M.warps[x + ',' + y].pit = true; mark(M, 'pit', x, y); };
const ladder = (M, x, y, to, tx, ty, label = 'はしご') => { M.warp(x, y, to, tx, ty, 'up', label); M.warps[x + ',' + y].ladder = true; mark(M, 'ladder', x, y); };
const lamp = (M, x, y, id) => M.thing(x, y, { type: 'lamp', spr: null, id });
const crystals = (M, rng, p) => { M.crystal = new Set(); for (let y = 1; y < M.h - 1; y++) for (let x = 1; x < M.w - 1; x++) if (M.g[M.i(x, y)] === G.WALL && rng.next() < p) { const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => M.g[M.i(x + a, y + b)] === G.CFLOOR); if (near) M.crystal.add(x + ',' + y); } };

// ----- 室内(10×8)-----
function buildInterior(id, outside) {
  const def = ROOMS3[id], w = 10, h = 8;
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
  for (const s of def.spots || []) M.spot(s);
  return M;
}

// ----- くろがね村 50×40 -----
function buildTown() {
  const M = new MapB('kurogane', 'くろがね村', 50, 40, 'village'); const rng = new RNG(20261301);
  M.rect(0, 0, 50, 40, G.GRASS);
  // 東の涸れ川(x42〜46 をゆるく蛇行。歩ける)
  for (let y = 2; y <= 37; y++) { const k = Math.round(Math.sin(y / 5) * 1.4); for (let x = 42 + k; x <= 46 + k; x++) { M.setG(x, y, G.DRY); } }
  M.keepRect(39, 1, 10, 38);
  // 道
  M.road(22, 0, 22, 39, 2);                                  // 坑口 → 積み出し場 → 街道
  M.road(0, 3, 22, 3, 2);                                    // 北の横道(西の端が旧風穴)
  M.road(27, 9, 27, 38, 2);                                  // 線路の東の縦道
  M.road(22, 38, 28, 38, 2);                                 // 南のつなぎ
  for (const y of [9, 17, 27]) M.road(5, y, 41, y, 2);       // 踏切をわたる 3 本の横道
  // 線路(x=25)。北の端 y4〜南の端 y36。踏切は 3 か所(2 マス)
  for (let y = 4; y <= 36; y++) { M.setG(25, y, G.RAIL); M.block(25, y); M.keep[M.i(25, y)] = 1; }
  for (const y of [9, 10, 17, 18, 27, 28]) { M.setG(25, y, G.CROSS); M.block(25, y, 0); }
  // 北の坑口:詰所(炎上で閉まる)と、坑口への門
  M.decal('bush1', 29, 2); M.block(29, 2);
  for (let x = 0; x <= 48; x += 2) { if (x >= 22 && x <= 22 || x === 26 || x === 28 || x === 22) continue; M.obj(x % 4 ? 'pine' : 'dead', x, 2); }   // 北の岩場の木(門のほかは通れない)
  M.obj('hutB', 26, 3, { full: true }); M.keepRect(21, 0, 9, 4);
  M.flameGate = { cells: [[22, 2], [23, 2]], msg: '詰所は 炎上中は閉まっている。西の端の「旧風穴」なら入れそうだ。' };
  // 家(ドアは道の 1 マス上)
  M.obj('houseA', 7, 8, { full: true }); M.obj('houseC', 18, 8, { full: true });                  // 空き家(入れない)
  M.house('houseB', 14, 8, { id: 'gA', x: 5, y: 6 }, '空き家');
  M.house('innH', 33, 8, { id: 'ginn', x: 5, y: 6 }, '宿「坑夫の湯」');
  M.house('shopH', 38, 8, { id: 'gshop', x: 5, y: 6 }, '雑貨店');
  M.obj('hall', 12, 16, { full: true });                                                          // 廃校
  M.house('houseB', 31, 16, { id: 'glamp', x: 5, y: 6 }, '灯り守りの家');
  M.house('houseR', 36, 16, { id: 'goffice', x: 5, y: 6 }, '配信院の出張所');
  M.obj('bigHouse', 32, 26, { full: true });                                                      // 選鉱場
  M.obj('houseA', 8, 26, { full: true }); M.obj('houseC', 17, 26, { full: true });                // 空き家
  for (const [x, y] of [[14, 9], [33, 9], [38, 9], [31, 17], [36, 17]]) M.keepRect(x - 1, y, 3, 2);
  // 墓地(南西)
  for (const [x, y] of [[5, 21], [7, 22], [9, 21], [11, 23], [6, 24], [10, 25], [13, 22]]) { M.obj('rockG', x, y, {}); }
  M.thing(8, 23, { type: 'sign', spr: 'statue', id: 'g.grave', text: '古い墓石だ。「坑夫たちよ、安らかに」と刻まれている。' }); M.keepRect(3, 19, 12, 8);
  // 積み出し場(南):樽と袋と小屋
  M.obj('hutA', 15, 36, { full: true }); M.keepRect(13, 32, 6, 6);
  M.thing(19, 33, { type: 'sign', spr: 'barrel', id: 'g.barrel', text: '空の樽だ。「くろがね鉱業」の焼き印がある。' });
  M.thing(20, 33, { type: 'sign', spr: 'sack', id: 'g.sack', text: '水晶くずの袋だ。夕日にかざすと、きらきら光る。' });
  M.thing(31, 34, { type: 'sign', spr: 'sign', id: 'g.sign.south', text: '← きつね坂の宿場 / くろがね村 →。北の坑口は、詰所の先。' });
  M.thing(21, 4, { type: 'sign', spr: 'sign', id: 'g.sign.north', text: '【立入注意】廃坑は暗い。ランタンの燃料に気をつけること。灯り台を灯すと満タンになる。' });
  M.thing(3, 5, { type: 'sign', spr: 'sign', id: 'g.sign.vent', text: '旧風穴。炎上で詰所が閉まっているときは、ここから入れる。灯り台は無い。' });
  [[30, 12], [8, 13], [38, 21], [20, 22], [30, 31]].forEach(([x, y], i) => M.thing(x, y, { type: 'pot', spr: i % 2 ? 'pot2' : 'pot', id: 'g.p' + (i + 1), outdoors: true }));
  // NPC
  M.npc({ id: 'g.kid', x: 29, y: 12, sprite: 'Character/Child', dir: 'down' });
  M.npc({ id: 'g.miner', x: 20, y: 6, sprite: 'Character/OldMan3', dir: 'right' });
  M.npc({ id: 'g.teacher', x: 17, y: 19, sprite: 'Character/OldWoman', dir: 'down' });
  M.npc({ id: 'g.guard', x: 24, y: 5, sprite: 'Character/Inspector', dir: 'down' });
  // 撮れ高(街ブラ配信「肝だめし前夜」)8
  M.spot({ id: 'g.organ', x: 14, y: 18, kind: 'ghost', name: '廃校の音楽室(ひとりでに鳴るオルガン)', mode: 'step' });
  M.spot({ id: 'g.shadow', x: 13, y: 24, kind: 'hidden', name: '墓地の白い影(ただの洗濯物)', mode: 'step' });
  M.spot({ id: 'g.fossil', x: 44, y: 22, kind: 'hidden', name: '涸れ川の化石', mode: 'step' });
  M.spot({ id: 'g.crystal', x: 36, y: 28, kind: 'view', name: '選鉱場の水晶くず', mode: 'step' });
  M.spot({ id: 'g.cross', x: 25, y: 17, kind: 'view', name: '踏切の通過', mode: 'step' });
  M.spot({ id: 'g.vent', x: 2, y: 3, kind: 'hidden', name: '旧風穴の手形', mode: 'step' });
  M.spot({ id: 'g.letter', x: -1, y: -1, kind: 'odai', name: '空き家の手紙', mode: 'event', ev: 'g.letter' });
  // 出入り口:南の街道(きつね坂の宿場へ)・北の坑口・西の旧風穴
  M.warp(22, 39, 'kitsunezaka', 46, 16, 'left', 'きつね坂の宿場へ'); M.warp(23, 39, 'kitsunezaka', 46, 17, 'left', 'きつね坂の宿場へ');
  M.warp(22, 0, 'haikou_ue', 26, 47, 'up', '廃坑・上層へ'); M.warp(23, 0, 'haikou_ue', 27, 47, 'up', '廃坑・上層へ');
  M.warp(0, 3, 'haikou_ue', 2, 23, 'right', '旧風穴(廃坑・上層の西端)へ'); M.warp(0, 4, 'haikou_ue', 2, 24, 'right', '旧風穴(廃坑・上層の西端)へ');
  M.spawn = { x: 22, y: 37 };
  scatter(M, rng, { trees: 0.04, decor: 0.07, treeNames: ['dead', 'pine', 'dead'] });
  return M;
}

// ----- 廃坑・上層 60×50(格子の坑道:横 4 本×縦 5 本、北に水晶の広間)-----
export const UE_V = [6, 16, 26, 36, 46], UE_H = [14, 22, 30, 38];
function buildUe() {
  const M = new MapB('haikou_ue', '廃坑・上層', 60, 50, 'mine'); const rng = new RNG(20261302);
  wallAll(M); M.dim = { r: 3 };
  carve(M, 4, 3, 51, 7);                                                       // 水晶の広間(北)
  for (const x of UE_V) carve(M, x, 10, 2, 35);                               // 縦の坑道(幅 2)
  for (const y of UE_H) carve(M, UE_V[0], y, UE_V[4] - UE_V[0] + 2, 2);       // 横の坑道(幅 2)
  for (const x of UE_V) for (const y of UE_H) carve(M, x - 1, y - 1, 4, 4);   // 交差の部屋 4×4
  carve(M, 2, 21, 5, 6);                                                        // 旧風穴の小部屋(西の端)
  carve(M, 22, 44, 10, 5);                                                      // 坑口の広場(南)
  // 出入り口
  for (const x of [26, 27]) { M.setG(x, 48, G.CFLOOR); M.block(x, 48, 0); }
  M.warp(26, 48, 'kurogane', 22, 1, 'down', '村へ'); M.warp(27, 48, 'kurogane', 23, 1, 'down', '村へ');
  for (const y of [23, 24]) { M.setG(1, y, G.CFLOOR); M.block(1, y, 0); M.warp(1, y, 'kurogane', 1, y - 20, 'right', '旧風穴から村へ'); }
  // 環状線(トロッコ):上層の中央、y=22〜30 の x=16〜36 の外まわり。見た目の線路。乗り場は 2 つ
  for (let x = 17; x <= 36; x++) for (const y of [22, 30]) if (M.g[M.i(x, y)] === G.CFLOOR) M.setG(x, y, G.RAIL);
  for (let y = 23; y <= 29; y++) for (const x of [16, 36]) if (M.g[M.i(x, y)] === G.CFLOOR) M.setG(x, y, G.RAIL);
  // 縦穴 4 → 下層の着地点(縦穴は 2 マス幅の坑道の片側だけ。反対側を歩けば避けられる)
  pit(M, 7, 18, 'haikou_shita', 6, 40); pit(M, 27, 34, 'haikou_shita', 17, 40); pit(M, 37, 26, 'haikou_shita', 44, 30); pit(M, 47, 41, 'haikou_shita', 56, 22);
  // 灯り台 6(交差の部屋の角)
  const used = new Set(), cor = (vi, hi, c) => { const x = UE_V[vi] + (c & 1 ? 2 : -1), y = UE_H[hi] + (c & 2 ? 2 : -1); if (used.has(x + ',' + y)) throw new Error('角の重なり ' + x + ',' + y); used.add(x + ',' + y); return [x, y]; };
  [[0, 0, 0], [2, 1, 0], [4, 2, 0], [1, 3, 0], [3, 0, 0], [4, 0, 3]].forEach((q, i) => { const [x, y] = cor(...q); lamp(M, x, y, 'u.l' + (i + 1)); });
  // 小屋 2:坑口の「休憩所」、水晶の広間の手前「詰所跡」
  M.obj('hutA', 29, 46, {}); M.keepRect(28, 43, 5, 5); M.thing(30, 46, { type: 'safe', spr: null, id: 'safe1', hut: 'safe1' }); M.safehouses.push({ id: 'safe1', x: 30, y: 46, name: '休憩所' });
  M.obj('hutB', 12, 7, {}); M.thing(13, 7, { type: 'safe', spr: null, id: 'safe2', hut: 'safe2' }); M.safehouses.push({ id: 'safe2', x: 13, y: 7, name: '詰所跡' });
  // 光の井戸 5(天井の割れ目。まわり半径 5 は明るい)
  M.lights = [];
  for (const [x, y] of [[9, 6], [21, 18], [34, 34], [49, 20], [49, 6]]) { M.lights.push({ x, y, r: 5 }); mark(M, 'well', x, y); }
  for (const s of M.safehouses) M.lights.push({ x: s.x, y: s.y, r: 4 });
  // 敵(仮:第2章の敵)。交差の部屋の角に置く(坑道はふさがない)
  const E = ['kosan_g', 'me', 'yarase', 'kumo', 'mogura', 'koe', 'echo2'];
  [[0, 2, 2], [3, 0, 1], [4, 1, 3], [2, 3, 3], [1, 2, 0], [3, 2, 3], [2, 0, 1], [4, 3, 3], [0, 0, 3], [0, 3, 1]].forEach((q, i) => { const [x, y] = cor(...q); const grp = i === 3 ? ['me', 'me', 'me'] : [E[i % E.length]]; M.symbol({ id: 'u.s' + i, x, y, enemies: grp, name: i === 3 ? 'ネタバレ眼の群れ' : '坑道の魔物' }); });
  // 撮れ高 10(仮は step。心霊は後半で kind を足す)
  [['u.hall', 28, 6, 'view', '水晶の広間'], ['u.well1', 9, 8, 'view', '光の井戸'], ['u.hand', 17, 18, 'ghost', '手形の壁'], ['u.helmet', 3, 25, 'hidden', '坑夫のヘルメット'],
    ['u.voice', 37, 22, 'happen', '坑道の声'], ['u.cart', 26, 24, 'happen', '動くトロッコ'], ['u.crystal', 47, 18, 'hidden', '水晶の芽'], ['u.eye', 46, 31, 'ghost', '見つめる目'],
    ['u.mirror', 7, 38, 'ghost', '坑道の鏡'], ['u.odai', 40, 6, 'odai', '「奥に光見えない?」']].forEach(([id, x, y, kind, name]) => M.spot({ id, x, y, kind, name, mode: 'step' }));
  M.spot({ id: 'u.hallDark', x: -1, y: -1, kind: 'rare', name: '水晶の広間でランタンを消す(水晶が自分で光る)', mode: 'event', ev: 'hall.dark' });
  M.spawn = { x: 26, y: 47 };
  crystals(M, rng, 0.06);
  // トロッコ(環状線)の乗り場 2 つ:西は交差の部屋(16,22)の角、東は(36,30)の角。乗ると反対の乗り場の脇へ
  { const w = [UE_V[1] + 2, UE_H[1] + 2], e = [UE_V[3] - 1, UE_H[2] - 1]; used.add(w + ''); used.add(e + '');
    M.thing(w[0], w[1], { type: 'cart', spr: null, id: 'u.cartW', loop: 'E' }); M.thing(e[0], e[1], { type: 'cart', spr: null, id: 'u.cartE', loop: 'W' });
    M.loopLand = { W: [w[0] - 1, w[1]], E: [e[0] + 1, e[1]] }; }
  return M;
}

// ----- 廃坑・下層 64×56(完全な暗闇。西は水没区画、中央にトロッコの本線)-----
export const SHITA = { refuge: [4, 38, 16, 14], water: [3, 14, 22, 22], trunk: [32, 8, 2, 40] };
function buildShita() {
  const M = new MapB('haikou_shita', '廃坑・下層', 64, 56, 'mine'); const rng = new RNG(20261303);
  wallAll(M); M.dim = { r: 2 };
  carve(M, ...SHITA.refuge);                                                    // 避難所(南西)
  carve(M, ...SHITA.water); for (let y = 14; y < 36; y++) for (let x = 3; x < 25; x++) M.setG(x, y, G.SHALLOW);   // 水没区画(浅い水)
  carve(M, 10, 36, 2, 2);                                                       // 避難所 → 水没区画
  carve(M, 20, 46, 13, 2);                                                      // 避難所 → 本線
  carve(M, ...SHITA.trunk);                                                     // トロッコの本線(縦)
  carve(M, 25, 30, 8, 2);                                                       // 水没区画 → 本線
  carve(M, 28, 12, 10, 6);                                                      // 灯り守りの部屋(本線の上のほう)
  carve(M, 22, 2, 22, 8);                                                       // 水晶の大空洞(ボス)
  carve(M, 34, 26, 12, 8);                                                      // 中央の部屋
  carve(M, 34, 20, 20, 2);                                                      // 東の通路
  carve(M, 50, 14, 12, 12);                                                     // 東の部屋
  carve(M, 34, 42, 8, 6);                                                       // 避難所の乗り場の部屋
  // 本線の線路(見た目。歩ける)
  for (let y = 9; y <= 47; y++) if (M.g[M.i(32, y)] === G.CFLOOR) M.setG(32, y, G.RAIL);
  // はしご 3(上層へ):避難所・東の部屋・水没区画の西
  ladder(M, 5, 39, 'haikou_ue', 24, 46, 'はしご(休憩所のそば)'); ladder(M, 60, 15, 'haikou_ue', 45, 15, 'はしご(灯り台のそば)'); ladder(M, 4, 15, 'haikou_ue', 5, 5, 'はしご(水晶の広間)');
  // 切りかえ(レバー)3 と トロッコ
  for (const [i, x] of [36, 38, 40].entries()) M.thing(x, 42, { type: 'lever', spr: null, id: 'S' + (i + 1), sw: 'S' + (i + 1) });
  for (const [k, s] of Object.entries(CART_STOPS)) M.thing(s.cart[0], s.cart[1], { type: 'cart', spr: null, id: 'd.cart' + k, stop: k });
  // 小屋 2:避難所、灯り守りの部屋
  M.obj('hutA', 9, 43, {}); M.thing(10, 43, { type: 'safe', spr: null, id: 'safe3', hut: 'safe3' }); M.safehouses.push({ id: 'safe3', x: 10, y: 43, name: '避難所' });
  M.obj('hutB', 29, 16, {}); M.thing(30, 16, { type: 'safe', spr: null, id: 'safe4', hut: 'safe4' }); M.safehouses.push({ id: 'safe4', x: 30, y: 16, name: '灯り守りの部屋' });
  M.lights = []; for (const s of M.safehouses) M.lights.push({ x: s.x, y: s.y, r: 4 });
  // 灯り台 5
  [[19, 40, 'd.l1'], [5, 20, 'd.l2'], [44, 27, 'd.l3'], [58, 24, 'd.l4'], [40, 3, 'd.l5']].forEach(([x, y, id]) => lamp(M, x, y, id));
  // ボスの部屋(空):大空洞の奥(前半は空。後半でボスを置く)
  M.bossRoom = { x: 33, y: 4 }; M.symbol({ id: 'd.boss', x: 33, y: 4, enemies: ['utsuranai'], name: '映らない女', boss: true });
  // 敵(仮)
  const E = ['kosan_g', 'me', 'yarase', 'kumo', 'mogura', 'koe', 'echo2'];
  [[13, 40], [7, 47], [18, 49], [10, 28], [20, 20], [6, 32], [41, 29], [44, 21], [58, 18], [38, 46], [30, 13], [26, 5]].forEach(([x, y], i) => { const grp = i === 9 ? ['yarase', 'yarase'] : i === 4 ? ['kumo', 'kumo'] : [E[(i + 2) % E.length]]; M.symbol({ id: 'd.s' + i, x, y, enemies: grp, name: i === 9 ? 'やらせ骸骨の楽屋' : i === 4 ? '切り取りグモの巣' : '暗闇の魔物' }); });
  // 撮れ高 12(仮は step)
  [['d.altar', 12, 22, 'view', '沈んだ祭壇'], ['d.water1', 8, 30, 'happen', '水没区画の泡'], ['d.water2', 20, 17, 'hidden', '水没した手形'], ['d.cart', 33, 30, 'happen', '暴走トロッコ'], ['d.crys', 40, 5, 'view', '大水晶'],
    ['d.frame', 35, 14, 'ghost', '灯り守りの写真立て'], ['d.east', 56, 21, 'view', '東の通路の光'], ['d.mid', 40, 30, 'hidden', '中央の部屋の落書き'], ['d.refuge', 14, 47, 'ghost', '避難所の落書き'],
    ['d.hand', 36, 46, 'ghost', '本線の手形'], ['d.skull', 60, 20, 'hidden', '古い髑髏'], ['d.odai', 24, 8, 'odai', '「奥に何かいる?」']].forEach(([id, x, y, kind, name]) => M.spot({ id, x, y, kind, name, mode: 'step' }));
  M.spawn = { x: 6, y: 40 };
  crystals(M, rng, 0.05);
  return M;
}

export const buildMaps = () => {
  const out = { kurogane: buildTown(), haikou_ue: buildUe(), haikou_shita: buildShita() };
  for (const [id, x, y] of [['gA', 14, 9], ['ginn', 33, 9], ['gshop', 38, 9], ['glamp', 31, 17], ['goffice', 36, 17]]) out[id] = buildInterior(id, { map: 'kurogane', x, y });
  return out;
};

// きつね坂の宿場(第2章)の東の出口に、くろがね村への道を足す(CLAUDE.md:町ごとに出口の位置を変える)
export function installEast(MAPS) {
  const M = MAPS.kitsunezaka; if (!M || M.eastOpen) return; M.eastOpen = true;
  M.objs = M.objs.filter(o => { const hit = o.x >= 44 && o.y - o.h + 1 <= 17 && o.y >= 16; if (hit) for (let i = 0; i < o.w; i++) M.block(o.x + i, o.y, 0); return !hit; });
  M.decals = M.decals.filter(d => !(d.x >= 44 && (d.y === 16 || d.y === 17)));
  for (let x = 40; x <= 47; x++) for (const y of [16, 17]) { if (M.things[x + ',' + y]) continue; M.setG(x, y, G.PATH); M.block(x, y, 0); }
  M.keepRect(39, 15, 9, 4);
  M.warp(47, 16, 'kurogane', 22, 38, 'up', 'くろがね村へ'); M.warp(47, 17, 'kurogane', 23, 38, 'up', 'くろがね村へ');
  M.warps['47,16'].needCh = 3; M.warps['47,17'].needCh = 3;
  M.thing(44, 15, { type: 'sign', spr: 'sign', id: 'k.sign.east', text: '→ くろがね村(廃坑の村)。第2章の先の道。' });
}
