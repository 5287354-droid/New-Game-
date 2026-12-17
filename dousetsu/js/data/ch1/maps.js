// 第1章のマップ:はじまりの村(60×50)、裏の森(60×50)、民家などの室内。手で置く部分は座標で書き、飾りは種つき乱数でまく。
import { ATLAS, DOORCOL } from '../atlas.js';
import { RNG } from '../../rng.js';
import { G, MapB, scatter, sealPockets } from '../../mapkit.js';

// ----- 室内 -----
export const INTERIORS = {
  yuhome: { name: 'ユウの家', things: [['desk', 4, 2, 'desk', { label: '配信の机' }], ['bed', 7, 5, null], ['shelf', 1, 3, 'shelf', {}], ['shelf', 8, 3, 'shelf2', {}]], npcs: [['pico.home', 4, 6, 'Character/Spirit', 'right']], extra: [['orb', 4, 1]] },
  h4: { name: '民家(パン屋のとなり)', things: [['tansu', 2, 3, 'tansu', { id: 'h4.t1', loot: { item: 'yakusou' } }], ['tansu', 7, 3, 'tansu2', { id: 'h4.t2', loot: { coins: 40 } }], ['pot', 8, 6, 'pot', { id: 'h4.p1' }], ['pot', 1, 6, 'pot2', { id: 'h4.p2' }]], npcs: [['h4.obaa', 5, 4, 'Character/OldWoman', 'down']] },
  h5: { name: '民家(川ぞい)', things: [['tansu', 3, 3, 'tansu', { id: 'h5.t1', loot: { item: 'mizu' } }], ['tansu', 6, 3, 'tansu2', { id: 'h5.t2', loot: { item: 'dokukeshi' } }], ['pot', 8, 5, 'pot', { id: 'h5.p1' }]], npcs: [] },
  h6: { name: '民家(北の通り)', things: [['tansu', 2, 3, 'tansu', { id: 'h6.t1', loot: { item: 'kanpan' } }], ['tansu', 8, 3, 'tansu2', { id: 'h6.t2', loot: { coins: 60 } }], ['pot', 1, 6, 'pot2', { id: 'h6.p1' }]], npcs: [['h6.boy', 6, 5, 'Character/Child', 'left']] },
  h7: { name: '民家(風見鶏の家)', things: [['tansu', 5, 3, 'tansu', { id: 'h7.t1', loot: { item: 'kitsuke' } }], ['pot', 8, 6, 'pot', { id: 'h7.p1' }]], npcs: [] },
  h8: { name: '村長の家', things: [['tansu', 3, 3, 'tansu', { id: 'h8.t1', loot: { item: 'yakusou' } }], ['pot', 7, 6, 'pot2', { id: 'h8.p1' }], ['shelf', 6, 3, 'shelf', {}]], npcs: [] },
  inn: { name: '宿屋「ひとやすみ」', things: [['inn', 4, 3, 'desk', { label: '受付' }], ['board', 8, 3, 'sign', {}], ['bed', 1, 6, null]], npcs: [['inn.keeper', 4, 2, 'Character/Villager4', 'down']] },
  office: { name: '配信院の出張所', things: [['counter', 5, 3, 'desk', {}]], npcs: [['office.clerk', 5, 2, 'Character/Inspector', 'down']] },
};

function buildInterior(id, outside) {
  const def = INTERIORS[id], w = 10, h = 8;
  const M = new MapB(id, def.name, w, h, 'interior'); M.rect(0, 0, w, h, G.IFLOOR);
  for (let x = 0; x < w; x++) { M.setG(x, 0, G.IWALL); M.setG(x, h - 1, G.IWALL); M.block(x, 0); M.block(x, h - 1); }
  for (let y = 0; y < h; y++) { M.setG(0, y, G.IWALL); M.setG(w - 1, y, G.IWALL); M.block(0, y); M.block(w - 1, y); }
  M.setG(5, h - 1, G.MAT); M.block(5, h - 1, 0);   // 出口: 床と同じ柄のマス(足もとに矢印は render が描く)
  M.warp(5, h - 1, outside.map, outside.x, outside.y, 'down', 'でぐち');
  M.spawn = { x: 5, y: h - 2 };
  for (const [type, x, y, spr, props] of def.things) {
    if (type === 'bed') { M.obj('bed', x, y); continue; }
    M.thing(x, y, { type, spr, ...props });
    if (spr === 'desk') { M.thing(x - 1, y, { type, spr: null, ...props, partOf: x + ',' + y }); M.thing(x + 1, y, { type, spr: null, ...props, partOf: x + ',' + y }); }
  }
  for (const [on, ox, oy] of def.extra || []) M.obj(on, ox, oy);
  for (const [nid, x, y, sprite, dir] of def.npcs) M.npc({ id: nid, x, y, sprite, dir });
  return M;
}

// ----- はじまりの村 -----
const riverV = x => 8 + 0.6 * x;
function buildVillage() {
  const M = new MapB('hajimari', 'はじまりの村', 60, 50, 'village'); const rng = new RNG(20261217);
  M.rect(0, 0, 60, 50, G.GRASS);
  // 川(斜め)と橋 3 本
  const water = (x, y) => Math.abs(y - riverV(x)) <= 2.0;
  for (let y = 0; y < 50; y++) for (let x = 0; x < 60; x++) if (water(x, y)) { M.setG(x, y, G.WATER); M.block(x, y); M.keep[M.i(x, y)] = 1; }
  // 中州(ひみつの小島): 36..38 x 29..31、南から飛び石 1 マス
  M.rect(36, 29, 3, 3, G.GRASS); for (let y = 29; y <= 31; y++) for (let x = 36; x <= 38; x++) M.block(x, y, 0);
  M.setG(37, 32, G.PLANK); M.block(37, 32, 0); M.setG(36, 28, G.GRASS);
  const bridges = [[13, 2], [29, 2], [47, 2]];
  for (const [bx, bw] of bridges) for (let x = bx; x < bx + bw; x++) for (let y = 0; y < 50; y++) if (M.gt(x, y) === G.WATER) { M.setG(x, y, G.PLANK); M.block(x, y, 0); }
  // 道
  M.road(6, 45, 52, 45, 2);                         // 南の通り
  M.road(13, 12, 13, 45, 2);                        // 西の橋の道
  M.road(29, 12, 29, 45, 2);                        // 中の橋の道
  M.road(47, 12, 47, 45, 2);                        // 東の橋の道
  M.road(13, 11, 55, 11, 2);                        // 北の通り
  M.road(47, 22, 58, 22, 1);                        // 東の出口(1 マス幅、ここにスライム)
  // 建物(ドア位置)
  M.house('houseA', 9, 43, { id: 'yuhome', x: 5, y: 6 }, 'ユウの家');
  M.house('houseB', 18, 43, { id: 'h4', x: 5, y: 6 }, '民家');
  M.house('houseR', 24, 43, { id: 'office', x: 5, y: 6 }, '配信院の出張所');
  M.house('innH', 36, 43, { id: 'inn', x: 5, y: 6 }, '宿屋');
  M.house('houseC', 44, 43, { id: 'h5', x: 5, y: 6 }, '民家');
  M.house('houseA', 17, 9, { id: 'h6', x: 5, y: 6 }, '民家');
  M.house('houseB', 37, 9, { id: 'h7', x: 5, y: 6 }, '民家(風見鶏)');
  M.house('houseC', 22, 9, { id: 'h8', x: 5, y: 6 }, '村長の家');
  M.obj('houseC', 43, 9, { full: true }); M.keepRect(43, 9, 4, 3);                         // パン屋(中には入れない)
  // 戸口の前
  for (const [x, y] of [[9, 44], [18, 44], [24, 44], [36, 44], [44, 44], [17, 10], [37, 10], [22, 10]]) M.keepRect(x - 1, y, 3, 2);
  // 神殿跡(北):かたい飾り
  M.road(29, 5, 29, 11, 2); M.rect(24, 3, 12, 6, G.PATH); M.keepRect(23, 2, 14, 8);
  M.obj('pillar', 25, 5); M.obj('pillar', 34, 5); M.obj('pillarG', 27, 8); M.obj('pillarG', 32, 8); M.obj('statueFrog', 30, 4);
  M.thing(30, 7, { type: 'bell', spr: 'bell', id: 'bell' });
  // 迷子ブタ、井戸、見張り台、畑
  M.thing(21, 39, { type: 'well', spr: 'well', id: 'well' });
  M.obj('tower', 49, 8); M.keepRect(48, 0, 5, 10);
  M.rect(50, 14, 8, 6, G.PATH); M.keepRect(49, 13, 10, 8);      // 畑(土)
  M.keepRect(33, 27, 7, 8);
  // 点景・看板
  M.thing(7, 44, { type: 'sign', spr: 'sign', id: 'sign.home', text: 'ここは はじまりの村。川のむこうは 神殿のあと。' });
  M.thing(56, 21, { type: 'sign', spr: 'sign', id: 'sign.east', text: '→ 裏の森。魔物に注意。配信の準備をしてから。' });
  // NPC
  M.npc({ id: 'elder', x: 24, y: 12, sprite: 'Character/OldMan2', dir: 'down' });
  M.npc({ id: 'baker', x: 44, y: 10, sprite: 'Character/Villager3', dir: 'left', call: 'パンが焼けたよ、勇者さま!' });
  M.npc({ id: 'farmer', x: 54, y: 13, sprite: 'Character/Villager2', dir: 'down', call: 'おーい、ちょっと手を貸してくれんか!' });
  M.npc({ id: 'priest', x: 31, y: 10, sprite: 'Character/Monk', dir: 'down' });
  M.npc({ id: 'peddler', x: 28, y: 47, sprite: 'Character/Noble', dir: 'up' });
  M.npc({ id: 'pig', x: 20, y: 36, sprite: 'Character/Pig', dir: 'down', quest: true });
  M.npc({ id: 'villager1', x: 33, y: 46, sprite: 'Character/Villager', dir: 'left', call: '勇者さま、ちょっといいかい?' });
  M.npc({ id: 'child1', x: 15, y: 46, sprite: 'Character/Child', dir: 'right', call: 'ねえねえ、ユウ兄ちゃん!' });
  // 外の壺(6)
  [[20, 44], [6, 44], [26, 44], [38, 44], [15, 10], [40, 10]].forEach(([x, y], i) => M.thing(x, y, { type: 'pot', spr: i % 2 ? 'pot2' : 'pot', id: 'out.p' + (i + 1), outdoors: true }));
  // ゴミ(神殿跡の掃除)
  [[26, 6], [33, 3], [30, 3]].forEach(([x, y], i) => M.thing(x, y, { type: 'leaf', spr: null, id: 'leaf' + (i + 1), decal: 'tuft2' }));
  // 撮れ高スポット 8
  M.spot({ id: 'v.cat', x: 12, y: 45, kind: 'happen', name: 'ひなたぼっこの猫', mode: 'step' });   // 家の前から 4 歩。配信が始まってすぐ撮れ高を 2 つ
  M.spot({ id: 'v.hill', x: 16, y: 44, kind: 'view', name: '村はずれの見晴らし', mode: 'step' });   // 7 歩
  M.spot({ id: 'v.tower', x: 49, y: 9, kind: 'view', name: '見張り台の上', mode: 'step' });
  M.spot({ id: 'v.nakasu', x: 37, y: 30, kind: 'hidden', name: '川の中州', mode: 'step' });
  M.spot({ id: 'v.bell', x: 30, y: 7, kind: 'happen', name: '割れた鐘', mode: 'thing' });
  M.spot({ id: 'v.bread', x: 44, y: 10, kind: 'happen', name: 'パン屋の焼き上がり', mode: 'npc' });
  M.spot({ id: 'v.well', x: 21, y: 39, kind: 'hidden', name: '井戸の底', mode: 'thing' });
  M.spot({ id: 'v.rooster', x: 36, y: 12, kind: 'view', name: '風見鶏の屋根', mode: 'step' });
  M.spot({ id: 'v.turnip', x: 55, y: 17, kind: 'rare', name: '畑の巨大カブ', mode: 'symbol' });
  M.spot({ id: 'v.elder', x: 24, y: 12, kind: 'happen', name: '村長の昔話', mode: 'npc' });
  // 敵のシンボル(配信中だけ)
  M.symbol({ id: 'v.gate', x: 55, y: 22, enemies: ['mugon'], story: 'E07', name: 'スライム' });
  M.symbol({ id: 'v.s2', x: 40, y: 25, enemies: ['mugon'], name: 'スライム' });
  M.symbol({ id: 'v.s3', x: 20, y: 28, enemies: ['mugon', 'mugon'], name: 'スライム' });
  M.symbol({ id: 'v.turnip', x: 55, y: 17, enemies: ['samune'], name: '畑の巨大カブ', spot: 'v.turnip', rare: true });
  M.antis = [[16, 33], [30, 40], [52, 30]];
  // 出入り口
  M.warp(59, 22, 'uramori', 2, 24, 'right', '裏の森へ');
  M.setG(59, 22, G.PATH); M.setG(58, 22, G.PATH);
  M.spawn = { x: 9, y: 44 };
  M.trigger(20, 44, 'E08'); // (将来用)
  delete M.triggers['20,44'];
  scatter(M, rng, { trees: 0.07, decor: 0.1 });
  // 出口の道の両わきに木(1 マス幅の通路をつくる)
  for (let x = 51; x < 58; x++) { for (const y of [21, 23]) { M.b[M.i(x, y)] = 1; M.g[M.i(x, y)] = G.GRASS; } }
  M.obj('bush2', 52, 21); M.obj('bush3', 54, 23);
  return M;
}

// ----- 裏の森 -----
const creekY = x => 31 + Math.round(3 * Math.sin(x / 9));
function buildForest() {
  const M = new MapB('uramori', '裏の森', 60, 50, 'forest'); const rng = new RNG(17122026);
  M.rect(0, 0, 60, 50, G.GRASS);
  // 沢(西から東へ、3 マス幅)
  for (let x = 0; x < 60; x++) for (let d = -1; d <= 1; d++) { const y = creekY(x) + d; M.setG(x, y, G.WATER); M.block(x, y); M.keep[M.i(x, y)] = 1; }
  // 道
  M.road(2, 23, 12, 23, 2);                  // 入口から
  M.road(12, 8, 12, 24, 2);                  // 北の道
  M.road(12, 8, 46, 8, 2);
  M.road(46, 8, 46, 26, 2);
  M.road(12, 23, 46, 23, 2);                 // 真ん中の道
  M.road(12, 24, 12, 41, 2);                 // 南の道
  M.road(12, 41, 49, 41, 2);
  M.road(48, 25, 48, 42, 2);
  M.road(46, 17, 53, 17, 2);                 // 遺跡の前
  // 橋(板橋 2 つ):南の道と東の道
  const plank = (xs, y0, y1) => { for (const x of xs) for (let y = y0; y <= y1; y++) { if (M.gt(x, y) === G.WATER) { M.setG(x, y, G.PLANK); M.block(x, y, 0); } } };
  plank([12, 13], 28, 40); plank([48, 49], 24, 40);
  M.road(12, 25, 12, 40, 2); M.road(48, 24, 48, 41, 2);
  for (const x of [12, 13]) for (let y = 25; y <= 40; y++) if (M.gt(x, y) === G.WATER) { M.setG(x, y, G.PLANK); M.block(x, y, 0); }
  for (const x of [48, 49]) for (let y = 24; y <= 41; y++) if (M.gt(x, y) === G.WATER) { M.setG(x, y, G.PLANK); M.block(x, y, 0); }
  // 倒木の橋(1 マス幅):x=20
  for (let y = 0; y < 50; y++) if (M.gt(20, y) === G.WATER) { M.setG(20, y, G.PLANK); M.block(20, y, 0); }
  // 飛び石:x=34 の水の 3 マスのうち、まん中を石に
  for (let d = -1; d <= 1; d++) { const y = creekY(34) + d; M.setG(34, y, G.PLANK); M.block(34, y, 0); }
  // 滝と池(中央)。滝のうしろ(x=30..31,y=15)は通りぬけできる
  M.rect(26, 18, 8, 3, G.WATER); for (let y = 18; y <= 20; y++) for (let x = 26; x <= 33; x++) M.block(x, y);
  for (let y = 12; y <= 17; y++) for (let x = 30; x <= 31; x++) { M.setG(x, y, G.FALL); M.block(x, y); }
  M.setG(30, 15, G.FALL); M.setG(31, 15, G.FALL); M.block(30, 15, 0); M.block(31, 15, 0);
  M.anim.push({ kind: 'fall', x: 30, y: 12, h: 6, w: 2 });
  // 岩のかべ(滝の左右)
  for (const x of [26, 28, 32, 34]) M.obj('rockG', x, 13);
  M.obj('rockGbig', 24, 14); M.obj('rockGbig', 34, 14);
  M.keepRect(28, 14, 6, 4);
  M.setG(32, 15, G.GRASS); M.setG(33, 15, G.GRASS);
  M.keepRect(28, 14, 6, 3);
  // 苔の遺跡(北東)。入り口は南(51..52, 13)
  M.rect(46, 2, 12, 11, G.PATH); M.keepRect(45, 1, 14, 14);
  for (let x = 46; x <= 57; x += 1) { if (x === 51 || x === 52) continue; M.obj('pillarG', x, 13); }
  for (const x of [46, 57]) for (const y of [4, 7, 10]) M.obj('pillarG', x, y);
  M.obj('statueFrog', 49, 4); M.obj('statueFrog', 55, 4);
  M.rect(51, 13, 2, 4, G.PATH);
  // セーフハウス(2)
  M.obj('tent', 22, 29, {}); M.keepRect(20, 25, 7, 8);
  M.safehouses.push({ id: 'safe1', x: 23, y: 29, name: '沢のほとりの小屋' });
  M.obj('tent', 51, 21, {}); M.keepRect(49, 17, 7, 7);
  M.safehouses.push({ id: 'safe2', x: 52, y: 21, name: '遺跡の手前の小屋' });
  M.thing(23, 29, { type: 'safe', spr: null, id: 'safe1', hut: 'safe1' }); M.thing(52, 21, { type: 'safe', spr: null, id: 'safe2', hut: 'safe2' });
  M.decal('campfire', 25, 30); M.block(25, 30); M.block(26, 30);
  // 宝箱 3
  [[22, 11, 'mizu'], [44, 37, 'kanpan'], [10, 44, 'yakusou']].forEach(([x, y, it], i) => M.thing(x, y, { type: 'chest', spr: 'chest', id: 'chest' + (i + 1), loot: { item: it } }));
  // 看板・枯れ井戸・高い木
  M.thing(6, 39, { type: 'sign', spr: 'sign', id: 'old.sign', text: '先代勇者の落書き「ここで 同接 0 になった」' });
  M.thing(8, 12, { type: 'well', spr: 'well', id: 'dry.well' });
  M.obj('bigtree', 55, 36); M.keepRect(53, 32, 7, 7);
  M.thing(27, 7, { type: 'nest', spr: null, id: 'nest', decal: 'bush1' });
  M.decal('stump', 41, 46); M.keepRect(38, 40, 6, 8);
  M.decal('flowerW', 14, 37);
  // 撮れ高スポット 10
  M.spot({ id: 'f.fall', x: 32, y: 15, kind: 'hidden', name: '滝の裏', mode: 'step' });
  M.spot({ id: 'f.log', x: 20, y: creekY(20), kind: 'view', name: '倒木の橋', mode: 'step' });
  M.spot({ id: 'f.ring', x: 15, y: 38, kind: 'rare', name: '光るキノコの輪', mode: 'symbol' });
  M.spot({ id: 'f.dry', x: 8, y: 12, kind: 'hidden', name: '枯れ井戸', mode: 'thing' });
  M.spot({ id: 'f.stones', x: 34, y: creekY(34), kind: 'odai', name: '沢の飛び石', mode: 'step' });
  M.spot({ id: 'f.sign', x: 6, y: 39, kind: 'happen', name: '古い看板', mode: 'thing' });
  M.spot({ id: 'f.window', x: 45, y: 12, kind: 'view', name: '苔の遺跡の天窓', mode: 'step' });
  M.spot({ id: 'f.tanuki', x: 41, y: 44, kind: 'rare', name: 'タヌキの寝床', mode: 'symbol' });
  M.spot({ id: 'f.nest', x: 27, y: 7, kind: 'rare', name: 'カラスの巣', mode: 'symbol' });
  M.spot({ id: 'f.tree', x: 55, y: 37, kind: 'view', name: '森の一番高い木', mode: 'step' });
  // シンボル
  M.symbol({ id: 'f.e10', x: 9, y: 24, enemies: ['arashi'], story: 'E10', name: '荒らしコウモリ' });
  M.symbol({ id: 'f.ring', x: 15, y: 39, enemies: ['sutema', 'sutema'], spot: 'f.ring', rare: true, name: '光るキノコ' });
  M.symbol({ id: 'f.tanuki', x: 41, y: 45, enemies: ['tanuki'], spot: 'f.tanuki', rare: true, name: '寝ているタヌキ' });
  M.symbol({ id: 'f.nest', x: 27, y: 8, enemies: ['tensai'], spot: 'f.nest', rare: true, name: 'カラスの巣' });
  [[14, 16, ['mugon']], [22, 8, ['shiji']], [38, 6, ['sutema']], [43, 10, ['mugon', 'arashi']], [30, 25, ['arashi']], [40, 21, ['mugon', 'shiji']], [26, 40, ['mugon']], [37, 43, ['shiji']], [46, 36, ['arashi', 'sutema']], [20, 17, ['arashi']]]
    .forEach(([x, y, en], i) => M.symbol({ id: 'f.s' + i, x, y, enemies: en, name: '魔物' }));
  M.symbol({ id: 'f.boss', x: 52, y: 6, enemies: ['doutou'], boss: true, story: 'E16', name: '同接泥棒スライム' });
  M.antis = [[18, 20], [36, 26], [30, 44]];
  // 出入り口・ストーリー踏み
  M.warp(0, 23, 'hajimari', 57, 22, 'left', '村へ'); M.warp(0, 24, 'hajimari', 57, 22, 'left', '村へ');
  M.trigger(5, 23, 'E09'); M.trigger(5, 24, 'E09'); M.trigger(7, 23, 'E10'); M.trigger(7, 24, 'E10');
  M.spawn = { x: 2, y: 24 };
  M.keepRect(0, 22, 6, 4);
  scatter(M, rng, { trees: 0.14, decor: 0.07, treeNames: ['tree', 'pine', 'pine'] });
  for (let y = 22; y <= 25; y++) for (let x = 1; x < 6; x++) { const k = M.i(x, y); M.b[k] = M.b[k]; }
  return M;
}

export function buildMaps() {
  const out = {};
  out.hajimari = buildVillage(); out.uramori = buildForest();
  sealPockets(out.hajimari, [[9, 44]]); sealPockets(out.uramori, [[2, 24]]);
  const outside = { yuhome: [9, 44], h4: [18, 44], office: [24, 44], inn: [36, 44], h5: [44, 44], h6: [17, 10], h7: [37, 10], h8: [22, 10] };
  for (const id of Object.keys(INTERIORS)) { const [x, y] = outside[id]; out[id] = buildInterior(id, { map: 'hajimari', x, y }); }
  return out;
}
