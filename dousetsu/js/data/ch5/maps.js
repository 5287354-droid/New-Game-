// 第5章のマップ:夜更の町(56×46)・塔 1F・中継の階 3 型・25F 大時計・50F 月見の庭・75F 夢の階・100F 屋上・室内 4。種つきの階と寄り道の小部屋は gen.js。
// 町は「北の頂点に塔が立つ扇形。塔から南へ一直線の堀が扇を東西に割り、放射状の道 5 本」(第1〜4章とは別の形)。塔の中は「壁で埋めてから掘る」ので、掘ったマスは必ずつながる(ソルバーが確かめる)。
import { RNG } from '../../rng.js';
import { G, MapB, sealPockets } from '../../mapkit.js';
import { ROOMS5 } from './rooms.js';
import { genFloor, buildSide } from './gen.js';

const base = (id, name, w, h) => { const M = new MapB(id, name, w, h, 'tower'); M.ch5 = true; M.kdoor = {}; M.tdoor = {}; M.flow = {}; M.hand = {}; M.moonz = {}; M.g.fill(G.TWALL); M.b.fill(1); return M; };
const room = (M, x, y, w, h, t = G.TFLOOR) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { M.setG(i, j, t); M.block(i, j, 0); } };
const tile = (M, x, y, t) => { M.setG(x, y, t); M.block(x, y, 0); };
const sp = (M, id, x, y, kind, name, mode = 'step') => M.spot({ id, x, y, kind, name, mode });
const wait = (M, x, y, id) => M.thing(x, y, { type: 'wait', spr: 'chairL', id, label: '待合の椅子' });
const hut = (M, x, y, id) => { M.obj('tent', x + 1, y + 2, {}); M.thing(x, y, { type: 'safe', spr: null, id, hut: id, label: '小屋' }); M.safehouses.push({ id, x, y, name: '小屋(仮眠)' }); M.keepRect(x - 2, y - 1, 6, 5); };
const lift = (M, x, y, id) => M.thing(x, y, { type: 'lift', spr: 'orb', id, label: '昇降機' });

// ----- 室内(10×8)-----
function buildInterior(id, outside) {
  const def = ROOMS5[id], w = 10, h = 8;
  const M = new MapB(id, def.name, w, h, 'interior'); M.rect(0, 0, w, h, G.IFLOOR);
  for (let x = 0; x < w; x++) { M.setG(x, 0, G.IWALL); M.setG(x, h - 1, G.IWALL); M.block(x, 0); M.block(x, h - 1); }
  for (let y = 0; y < h; y++) { M.setG(0, y, G.IWALL); M.setG(w - 1, y, G.IWALL); M.block(0, y); M.block(w - 1, y); }
  M.setG(5, h - 1, G.MAT); M.block(5, h - 1, 0); M.warp(5, h - 1, outside.map, outside.x, outside.y, 'down', 'でぐち'); M.spawn = { x: 5, y: h - 2 };
  for (const [type, x, y, spr, props] of def.things) {
    if (type === 'bed') { M.obj('bed', x, y); continue; }
    M.thing(x, y, { type, spr, ...props });
    if (spr === 'desk') { M.thing(x - 1, y, { type, spr: null, ...props, partOf: x + ',' + y }); M.thing(x + 1, y, { type, spr: null, ...props, partOf: x + ',' + y }); }
  }
  for (const [nid, x, y, sprite, dir] of def.npcs) M.npc({ id: nid, x, y, sprite, dir });
  return M;
}

// ----- 夜更の町 56×46 -----
const line = (M, x1, y1, x2, y2, wd = 2, t = G.PATH) => { const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)); for (let k = 0; k <= n; k++) { const x = Math.round(x1 + (x2 - x1) * k / n), y = Math.round(y1 + (y2 - y1) * k / n); for (let j = 0; j < wd; j++) for (let i = 0; i < wd; i++) if (M.gt(x + i, y + j) !== G.WATER && M.gt(x + i, y + j) !== G.PLANK) { M.setG(x + i, y + j, t); M.keepRect(x + i - 1, y + j - 1, 3, 3); } } };
export function buildTown() {
  const M = new MapB('yofuke', '夜更の町', 56, 46, 'night'); M.ch5 = true; M.night = true; M.kdoor = {}; M.tdoor = {}; M.flow = {}; M.hand = {}; M.moonz = {};
  const rng = new RNG(20261501); M.rect(0, 0, 56, 46, G.GRASS);
  // 堀:塔から南へ一直線(2 マス幅)。南の端で地下へ
  for (let y = 11; y < 46; y++) for (const x of [27, 28]) { M.setG(x, y, G.WATER); M.block(x, y); }
  // 弧の通り 3 本+橋 3 本
  for (const y of [16, 28, 38]) { line(M, 3, y, 52, y, 2); for (const x of [27, 28]) for (const yy of [y, y + 1]) { M.setG(x, yy, G.PLANK); M.block(x, yy, 0); } }
  // 放射の道 5 本(塔の根もとから扇形に)
  line(M, 27, 10, 6, 17, 2); line(M, 27, 10, 15, 30, 2); line(M, 26, 10, 25, 44, 1); line(M, 28, 10, 40, 30, 2); line(M, 28, 10, 50, 17, 2);
  for (let y = 11; y < 46; y++) for (const x of [27, 28]) { M.setG(x, y, G.WATER); M.block(x, y); }
  for (const y of [16, 28, 38]) for (const x of [27, 28]) for (const yy of [y, y + 1]) { M.setG(x, yy, G.PLANK); M.block(x, yy, 0); }
  // 塔(北の頂点)
  M.obj('tower', 26, 9, { full: true, skip: [1, 7] });
  // 見た目は石の塔を段に積む([シート, x, y, 幅, 高さ, マス x, マス y])。てっぺんは画面の外。ふさぐマスは見張り台のときと同じ
  M.objs[M.objs.length - 1].stack = [['desert', 3, 2, 3, 3, 26, 7], ...[[6, 6], [5, 8], [4, 7], [3, 6], [2, 8], [1, 7], [0, 6]].map(([y, sy]) => ['desert', 14, sy, 3, 1, 26, y])];
  M.keepRect(24, 0, 10, 12);
  for (const x of [27, 28]) { M.setG(x, 10, G.PATH); M.block(x, 10, 0); } M.setG(27, 9, G.PATH); M.block(27, 9, 0); M.warp(27, 9, 'tou_1f', 11, 15, 'up', '塔 1F へ'); M.warps['27,9'].tower = 1;
  M.thing(24, 11, { type: 'sign', spr: 'sign', id: 'yf.sign.tower', text: '↑ 百層の塔 / 夜更の町。町はいつも夜。店は 24 時間あいている。' });
  // 家(ドアは 1 マス下の道へ)
  M.house('innH', 8, 15, { id: 'yinn', x: 5, y: 6 }, '宿「よふかし亭」'); M.house('shopH', 20, 15, { id: 'ystore', x: 5, y: 6 }, '24 時間の雑貨屋');
  M.house('houseB', 34, 15, { id: 'ystall', x: 5, y: 6 }, 'チップの夜店'); M.house('houseR', 46, 15, { id: 'yoffice', x: 5, y: 6 }, '配信院の夜間窓口');
  M.obj('hutA', 8, 36, {}); M.obj('houseC', 40, 36, { full: true }); M.keepRect(5, 32, 8, 6); M.keepRect(37, 32, 8, 6);
  // 時計 5 つ(放射の道の先。時計合わせの謎)
  [[5, 19], [14, 31], [25, 42], [41, 31], [51, 19]].forEach(([x, y], i) => M.thing(x, y, { type: 'sign', spr: 'bell', id: 'yf.clock' + (i + 1), text: ['時計 1:21:40 をさしている。', '時計 2:05:10 をさしている。', '時計 3:00:00 をさしている。', '時計 4:44:00 をさしている。', '時計 5:10:30 をさしている。'][i] + '(正しい時計は、町の人が知っている)' }));
  // 停留所(南東の角)
  M.obj('tent', 49, 42, { full: true }); M.keepRect(46, 38, 8, 7); M.npc({ id: 'yf.coach', x: 47, y: 41, sprite: 'Character/OldMan3', dir: 'right' });
  M.thing(44, 41, { type: 'sign', spr: 'sign', id: 'yf.sign.coach', text: '夜行馬車の停留所。→ 砂時計の町(キャラバン停留所)行き。' });
  M.thing(22, 27, { type: 'karaoke', spr: 'mike', id: 'yf.karaoke', label: '路上のカラオケ' }); M.keepRect(21, 26, 3, 3);   // 歌枠の練習と路上ライブ(解禁は塔の「歌の階」)
  M.npc({ id: 'yf.kid', x: 22, y: 20, sprite: 'Character/Child', dir: 'down' }); M.npc({ id: 'yf.owl', x: 36, y: 20, sprite: 'Character/Villager2', dir: 'down' }); M.npc({ id: 'yf.guard', x: 30, y: 12, sprite: 'Character/Inspector', dir: 'down' });
  for (const [x, y, i] of [[12, 22, 1], [44, 24, 2], [18, 34, 3]]) M.thing(x, y, { type: 'pot', spr: 'pot', id: 'yf.p' + i, outdoors: true });
  [['yf.moat', 24, 14, 'view', '水面の塔'], ['yf.lamp', 10, 18, 'view', '夜の灯り'], ['yf.bridge1', 26, 17, 'view', '橋 1'], ['yf.bridge2', 26, 29, 'view', '橋 2'], ['yf.sq', 12, 30, 'hidden', '広場の落とし物'], ['yf.east', 46, 28, 'happen', '夜店の呼び声'], ['yf.south', 22, 40, 'view', '堀の南端'], ['yf.owl2', 40, 20, 'ghost', '誰もいない窓の灯り']].forEach(([id, x, y, kind, name]) => M.spot({ id, x, y, kind, name, mode: 'step' }));
  for (const y of [42, 43]) M.warp(55, y, 'sunadokei', 10, 4, 'down', '夜行馬車(砂時計の町へ)');
  M.spawn = { x: 46, y: 43 };
  // 外周は木
  for (let x = 0; x < 56; x += 2) { if (!M.keep[M.i(x, 0)]) M.obj('tree', x, 1); if (!M.keep[M.i(x, 45)] && !M.keep[M.i(x + 1, 44)]) M.obj('tree', x, 45); }
  for (let y = 3; y < 44; y += 2) { for (const x of [0, 54]) if (!M.keep[M.i(x, y)] && !M.keep[M.i(x, y - 1)]) M.obj('tree', x, y); }
  for (let y = 3; y < 42; y++) for (let x = 2; x < 53; x++) { if (M.keep[M.i(x, y)] || M.g[M.i(x, y)] !== G.GRASS || M.b[M.i(x, y)]) continue; const r = rng.next(); if (r < 0.04) { if (![M.i(x + 1, y), M.i(x, y - 1), M.i(x + 1, y - 1)].some(q => M.keep[q] || M.g[q] !== G.GRASS || M.b[q])) M.obj('pine', x, y); } else if (r < 0.1) M.decal(rng.pick(['tuft1', 'tuft2', 'flowerW', 'fern1']), x, y); }
  sealPockets(M, [[46, 43]]);
  // 夜の町の灯り(見た目だけ)。松 3 本をたき火に置きかえる(ふさぐマスは同じ 2×2 の下段)。glow = 夜の重ねを薄くする所
  M.glow = [[8, 16], [20, 16], [34, 16], [46, 16], [27, 10], [50, 42], [9, 36], [42, 36], [5, 19], [14, 31], [25, 42], [41, 31], [51, 19]].map(([x, y]) => ({ x, y }));
  for (const [x, y] of [[12, 20], [7, 22], [50, 13]]) { const o = M.objs.find(q => q.n === 'pine' && q.x === x && q.y === y); if (o) { o.n = 'campfire'; M.glow.push({ x: x + 0.5, y: y - 0.5, big: 1 }); } }
  return M;
}

// ----- 塔 1F 受付(24×18)-----
export function build1F() {
  const M = base('tou_1f', '塔 1F 受付', 24, 18); room(M, 1, 1, 22, 16);
  tile(M, 11, 17, G.TFLOOR); tile(M, 12, 17, G.TFLOOR); M.warp(11, 17, 'yofuke', 27, 10, 'down', '夜更の町へ'); M.warp(12, 17, 'yofuke', 27, 10, 'down', '夜更の町へ');
  M.spawn = { x: 11, y: 15 }; M.setG(11, 2, G.STAIRUP); M.setG(12, 2, G.STAIRUP); M.up = { x: 11, y: 2 }; M.up2 = { x: 12, y: 2 }; M.floor = 1;
  M.npc({ id: 'tou.old', x: 11, y: 6, sprite: 'Character/OldMan3', dir: 'down' }); M.thing(10, 6, { type: 'sign', spr: 'desk', id: 'tou.desk' }); M.thing(12, 6, { type: 'sign', spr: 'desk', id: 'tou.desk2' });
  lift(M, 3, 3, 'lift.1f'); M.thing(19, 3, { type: 'sign', spr: 'sign', id: 'tou.board1f', text: '先人の到達階:キラ 100F / ルナ 50F / 名のない配信者たち。' });
  M.thing(4, 12, { type: 'pot', spr: 'pot', id: 'tou.p1', outdoors: false }); sp(M, 'tou1.clock', 18, 12, 'view', '受付の大時計');
  M.keepRect(0, 0, 24, 18); return M;
}

// ----- 中継の階 22×16(3 型)-----
export function buildRelay(type) {
  const M = base('tou_relay' + type, `中継の階(${type})`, 22, 16); M.relayType = type; room(M, 1, 1, 20, 14);
  M.setG(10, 14, G.STAIRDN); M.setG(11, 14, G.STAIRDN); M.spawn = { x: 10, y: 13 };
  M.setG(10, 1, G.STAIRUP); M.setG(11, 1, G.STAIRUP); M.up = { x: 10, y: 1 }; M.up2 = { x: 11, y: 1 };
  if (type === 'A') { hut(M, 3, 5, 'safe_rA'); lift(M, 18, 6, 'lift.rA'); M.thing(10, 6, { type: 'counter2', spr: 'desk', id: 'rA.vend', label: '自販機' }); M.thing(9, 6, { type: 'counter2', spr: null, partOf: '10,6' }); M.thing(11, 6, { type: 'counter2', spr: null, partOf: '10,6' }); }
  if (type === 'B') {   // 吹き抜け:中央を柵でかこんで、まわりを歩く
    for (let y = 5; y <= 9; y++) for (let x = 8; x <= 13; x++) { M.setG(x, y, G.TFLOOR); M.b[M.i(x, y)] = 1; } M.thing(10, 5, { type: 'sign', spr: 'well', id: 'rB.void', text: '吹き抜けだ。柵の下に、さっきまで登ってきた階がかすかに見える。' });
    hut(M, 3, 3, 'safe_rB'); lift(M, 18, 11, 'lift.rB'); M.thing(17, 3, { type: 'counter2', spr: 'desk', id: 'rB.vend', label: '自販機' });
  }
  if (type === 'C') { hut(M, 17, 3, 'safe_rC'); lift(M, 3, 11, 'lift.rC'); for (const x of [4, 10, 16]) M.thing(x, 2, { type: 'sign', spr: 'sign', id: 'rC.win' + x, text: '窓の外に、町の灯りが小さく見える。' }); sp(M, 'rC.view', 10, 4, 'view', '物見の夜景'); M.thing(6, 8, { type: 'counter2', spr: 'desk', id: 'rC.vend', label: '自販機' }); }
  M.thing(6, 11, { type: 'relayNpc', spr: 'sign', id: 'relay.npc', label: '階の人・物' }); M.keepRect(0, 0, 22, 16); return M;
}

// ----- 25F 大時計の階 60×50 -----
export function build25() {
  const M = base('tou_25', '25F 大時計の階', 60, 50); M.floor = 25;
  room(M, 8, 37, 45, 11); room(M, 29, 25, 3, 12); room(M, 25, 12, 11, 13);                 // 南の広間・中心の軸への道・中心の軸
  room(M, 8, 28, 15, 8); room(M, 23, 31, 6, 2); room(M, 38, 28, 14, 8); room(M, 32, 31, 6, 2);   // 歯車 S・振り子の間
  room(M, 24, 2, 13, 5); room(M, 8, 2, 13, 6); room(M, 21, 3, 3, 2); room(M, 40, 2, 12, 6); room(M, 37, 3, 3, 2);   // 北の着地・歯車 N・時報の鐘 N
  room(M, 8, 12, 11, 9); room(M, 41, 12, 11, 9);                                         // 歯車 W・E
  const hand = (cells, kind, dir) => { for (const [x, y] of cells) { M.setG(x, y, G.HAND); M.block(x, y, 0); M.hand[x + ',' + y] = { kind, dir }; } };
  const col = (x, y1, y2) => { const o = []; for (let y = y1; y <= y2; y++) o.push([x, y]); return o; }, row = (y, x1, x2) => { const o = []; for (let x = x1; x <= x2; x++) o.push([x, y]); return o; };
  hand(col(29, 7, 11), 'L', 0); hand(col(31, 7, 11), 'S', 0);          // 12 の橋(長針・短針)
  hand(row(15, 19, 24), 'L', 9); hand(row(17, 19, 24), 'S', 9);          // 9 の橋
  hand(row(15, 36, 40), 'L', 3); hand(row(17, 36, 40), 'S', 3);          // 3 の橋
  M.setG(30, 47, G.STAIRDN); M.spawn = { x: 30, y: 46 }; M.setG(30, 3, G.STAIRUP); M.up = { x: 30, y: 3 };
  const pin = (x, y, k) => M.thing(x, y, { type: 'pin', spr: 'orbY', id: 'pin.' + k, pin: k, label: '止め金' });
  pin(12, 31, 'S'); pin(10, 6, 'N'); pin(13, 16, 'W'); pin(48, 16, 'E');
  M.thing(44, 4, { type: 'chime', spr: 'bell', id: 'chime', label: '時報の鐘' });
  for (const [x, y, id] of [[30, 44, 'w.s'], [30, 18, 'w.c'], [10, 14, 'w.w'], [50, 14, 'w.e'], [30, 5, 'w.n'], [15, 4, 'w.gn'], [44, 6, 'w.bn'], [14, 31, 'w.gs'], [44, 31, 'w.pe']]) wait(M, x, y, '25' + id);
  M.symbol({ id: 't25.boss', x: 30, y: 41, enemies: ['mezamashi'], name: '鳴りやまない目覚まし' });
  M.thing(40, 31, { type: 'sign', spr: 'sign', id: 't25.pend', text: '大きな振り子が、止まることなく揺れている。(寄り道:振り子の間)' }); M.thing(20, 31, { type: 'sign', spr: 'sign', id: 't25.oil', text: '油差しの棚だ。歯車の部屋は、ここから北へ。' });
  [['t25.s1', 28, 44], ['t25.s2', 12, 34], ['t25.s3', 45, 33], ['t25.s4', 30, 20], ['t25.s5', 12, 14], ['t25.s6', 48, 14], ['t25.s7', 28, 4], ['t25.s8', 12, 4], ['t25.s9', 46, 5], ['t25.s10', 20, 44]].forEach(([id, x, y], i) => sp(M, id, x, y, i % 3 === 0 ? 'view' : i % 3 === 1 ? 'hidden' : 'happen', '大時計の ' + (i + 1)));
  for (const [x, y] of [[20, 40], [40, 40], [34, 44]]) M.symbol({ id: 't25.z' + x, x, y, enemies: ['madoromi', 'oyatsu'], name: '時計の魔物' });
  M.keepRect(0, 0, 60, 50); return M;
}

// ----- 50F 月見の庭 62×52 -----
export function build50() {
  const M = base('tou_50', '50F 月見の庭', 62, 52); M.floor = 50; M.garden = true;
  room(M, 8, 41, 46, 8); room(M, 29, 32, 4, 9); room(M, 18, 19, 26, 13);                    // 入口の広場・小道・庭
  const mf = (x1, y1, x2, y2, ph) => { for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) { M.setG(x, y, G.MOONF); M.block(x, y, 0); M.moonz[x + ',' + y] = ph; } };
  room(M, 2, 19, 10, 13); mf(12, 24, 17, 25, 1);          // 西:夜の住人の東屋(三日月)
  room(M, 50, 30, 10, 8); mf(51, 38, 52, 40, 0);           // 南東:占いの部屋(新月)
  room(M, 24, 3, 14, 10); mf(30, 14, 31, 18, 3);          // 北:月の舞台(満月)
  room(M, 18, 14, 4, 5); room(M, 2, 6, 12, 10); mf(14, 14, 17, 15, 2);   // 北西:金のタヌキの寝床(半月)
  for (const x of [30, 31]) { M.setG(x, 13, G.TDOOR); M.block(x, 13, 0); M.tdoor[x + ',13'] = ['shinya', 'ushi', 'ake', 'asa', 'hiru']; } M.tdoorGate = '30,13';
  room(M, 44, 22, 8, 3); room(M, 52, 6, 8, 20); room(M, 44, 3, 16, 5);                        // 東の小道から北東の上り階段へ(門を通らない)
  M.setG(30, 49, G.STAIRDN); M.spawn = { x: 30, y: 48 }; M.setG(56, 4, G.STAIRUP); M.up = { x: 56, y: 4 };
  hut(M, 12, 44, 'safe_50'); lift(M, 18, 44, 'lift.50');
  const ped = (x, y, ph, nm) => M.thing(x, y, { type: 'pedestal', spr: 'statue', id: 'ped' + ph, phase: ph, label: nm });
  ped(21, 21, 0, '新月の台座'); ped(21, 29, 1, '三日月の台座'); ped(40, 21, 2, '半月の台座'); ped(40, 29, 3, '満月の台座');
  wait(M, 31, 25, 't50.wait'); wait(M, 31, 5, 't50.wait.stage'); wait(M, 6, 25, 't50.wait.w'); wait(M, 57, 33, 't50.wait.se'); wait(M, 6, 10, 't50.wait.nw'); wait(M, 55, 14, 't50.wait.e');
  M.thing(31, 7, { type: 'stage', spr: 'statue', id: 'stage', label: '月の舞台' });
  M.thing(5, 26, { type: 'sign', spr: 'sign', id: 't50.azumaya', text: '夜の住人の東屋だ。三日月の光のときだけ、橋がかかる。' }); M.thing(5, 8, { type: 'sign', spr: 'sign', id: 't50.tanuki', text: '金のタヌキの寝床だ。月の階(寄り道)で会えるかもしれない。' });
  [['t50.1', 30, 46], ['t50.2', 20, 44], ['t50.3', 45, 44], ['t50.4', 30, 36], ['t50.5', 24, 24], ['t50.6', 36, 24], ['t50.7', 6, 22], ['t50.8', 54, 33], ['t50.9', 6, 8], ['t50.10', 30, 4], ['t50.11', 55, 10], ['t50.12', 47, 4]].forEach(([id, x, y], i) => sp(M, id, x, y, i % 3 === 0 ? 'view' : i % 3 === 1 ? 'hidden' : 'happen', '月見の庭の ' + (i + 1)));
  for (const [x, y] of [[26, 24], [36, 28], [22, 46], [44, 46]]) M.symbol({ id: 't50.z' + x, x, y, enemies: ['yuga', 'yofukuro'], name: '庭の魔物' });
  M.keepRect(0, 0, 62, 52); return M;
}

// ----- 75F 夢の階 60×50 -----
export function build75() {
  const M = base('tou_75', '75F 夢の階', 60, 50); M.floor = 75;
  room(M, 8, 36, 44, 11); room(M, 29, 26, 3, 10, G.REALF); room(M, 22, 17, 16, 9); room(M, 29, 10, 3, 7, G.DREAMF); room(M, 24, 2, 13, 8);   // 南の広場・現の廊下・中の間・コメントの橋(夢)・上の間
  room(M, 2, 17, 8, 9); for (let x = 10; x < 22; x++) for (const y of [20, 21]) { M.setG(x, y, G.DREAMF); M.block(x, y, 0); }     // 西:羽枕の部屋(夢)
  room(M, 50, 17, 8, 9); for (let x = 38; x < 50; x++) for (const y of [20, 21]) { M.setG(x, y, G.REALF); M.block(x, y, 0); }     // 東:昔の配信部屋(現)
  room(M, 44, 26, 12, 8); for (const y of [34, 35]) { M.setG(46, y, G.DREAMF); M.block(46, y, 0); }   // 南東:過去の自分(夢)
  M.setG(30, 46, G.STAIRDN); M.spawn = { x: 30, y: 45 }; M.setG(30, 3, G.STAIRUP); M.up = { x: 30, y: 3 };
  const pillow = (x, y, id) => M.thing(x, y, { type: 'pillow', spr: 'pillowS', id: 'pil.' + id, label: '枕' }), bell = (x, y, id) => M.thing(x, y, { type: 'dbell', spr: 'bell', id: 'bel.' + id, label: '鐘' });
  pillow(20, 40, 's'); bell(40, 40, 's'); pillow(24, 20, 'h'); bell(36, 20, 'h'); bell(26, 5, 'u'); pillow(34, 5, 'u'); pillow(6, 20, 'w'); bell(54, 20, 'e'); bell(53, 30, 'se');
  M.thing(10, 40, { type: 'sheep', spr: 'desk', id: 'sheep', label: '羊の時計' }); M.thing(30, 7 + 0, { type: 'sign', spr: 'sign', id: 't75.bridge', text: '床の字が、さっきの配信のコメントになっている。「みてる」', });
  M.thing(28, 5, { type: 'gallery', spr: 'bookshelf', id: 'gallery', label: '夢の切り抜き展' }); M.thing(54, 22, { type: 'sign', spr: 'sign', id: 't75.old', text: '昔の配信部屋だ。同接 3 人の画面が、つけっぱなしになっている。' });
  [['t75.1', 30, 44], ['t75.2', 14, 40], ['t75.3', 46, 40], ['t75.4', 26, 22], ['t75.5', 34, 22], ['t75.6', 6, 22], ['t75.7', 55, 22], ['t75.8', 53, 28], ['t75.9', 27, 5], ['t75.10', 33, 5], ['t75.11', 30, 12], ['t75.12', 12, 44]].forEach(([id, x, y], i) => sp(M, id, x, y, i % 3 === 0 ? 'view' : i % 3 === 1 ? 'hidden' : 'happen', '夢の階の ' + (i + 1)));
  for (const [x, y] of [[16, 40], [44, 40], [30, 22]]) M.symbol({ id: 't75.z' + x, x, y, enemies: ['madoromi', 'yofukuro'], name: '夢の魔物' });
  M.keepRect(0, 0, 60, 50); return M;
}

// ----- 100F 屋上 40×36 -----
export function buildRoof() {
  const M = base('tou_100', '100F 屋上', 40, 36); M.floor = 100; M.roof = true; room(M, 6, 3, 28, 29, G.ROOF);
  M.setG(20, 33, G.STAIRDN); tile(M, 20, 33, G.STAIRDN); room(M, 19, 32, 3, 2); M.setG(20, 33, G.STAIRDN); M.spawn = { x: 20, y: 31 };
  room(M, 12, 22, 16, 9, G.ROOF);
  M.thing(20, 25, { type: 'spring', spr: 'well', id: 't100.spring', label: '回復の泉' }); M.thing(26, 25, { type: 'counter2', spr: 'desk', id: 't100.vend', label: '最後の自販機' }); M.thing(14, 25, { type: 'nisshidai', spr: 'sign', id: 't100.page', text: '日誌の台だ。(ここの飾りは、道の条件ではない)' });
  M.thing(20, 6, { type: 'bossdoor', spr: 'statue', id: 't100.boss', label: '管理人の部屋' }); wait(M, 18, 28, 't100.wait');
  sp(M, 't100.1', 20, 28, 'view', '朝を待つ屋上'); sp(M, 't100.2', 10, 10, 'view', '塔の縁'); sp(M, 't100.3', 30, 10, 'view', '雲の切れ間');
  M.keepRect(0, 0, 40, 36); return M;
}

export const buildMaps = () => {
  const out = { yofuke: buildTown(), tou_1f: build1F(), tou_relayA: buildRelay('A'), tou_relayB: buildRelay('B'), tou_relayC: buildRelay('C'), tou_25: build25(), tou_50: build50(), tou_75: build75(), tou_100: buildRoof(),
    tou_f: genFloor('init', 2), tou_side: buildSide('treasure') };
  for (const [id, x, y] of [['yinn', 8, 16], ['ystore', 20, 16], ['ystall', 34, 16], ['yoffice', 46, 16]]) out[id] = buildInterior(id, { map: 'yofuke', x, y });
  return out;
};

// 砂時計の町(第4章)の北の端に、夜更の町へ行く夜行馬車の乗り場を足す。第5章の解放まで通れない
export function installEast(MAPS) {
  const M = MAPS.sunadokei; if (!M || M.eastOpen) return; M.eastOpen = true;
  for (const y of [0, 1, 2, 3]) for (const x of [10, 11]) { M.setG(x, y, G.SAND); M.block(x, y, 0); }
  M.keepRect(9, 0, 4, 5);
  for (const x of [10, 11]) { M.warp(x, 0, 'yofuke', 54, 42, 'left', '夜行馬車(夜更の町へ)'); M.warps[x + ',0'].needCh = 5; }
  M.thing(12, 3, { type: 'sign', spr: 'sign', id: 'sd.sign.night', text: '↑ 夜行馬車(夜更の町・百層の塔へ)。夜の道は、第5章で開く。' });
}
