// 第2章のマップ:きつね坂の宿場(48×36)、迷いの森・表(60×50)、迷いの森・奥(64×52)、室内。
// 町は坂の宿場(西に池と浮島、北の端に炎上で閉まる関所、東の高台に凸待ち広場)。形は第1章(斜めの川)と別にした。
import { RNG } from '../../rng.js';
import { G, MapB, scatter, sealPockets } from '../../mapkit.js';
import { ROOMS, ROOM_W, ROOM_H, SIDES, doorOf, SHORTCUT, OUT, LOOP_TO, OUTSIDE, solutionFromSeed, doorDest, allSolutions, printCells } from './lostdata.js';

// ----- 室内(10×8) -----
export const INTERIORS2 = {
  kinn: { name: '宿「たぬき寝入り」', things: [['inn', 4, 3, 'desk', { label: '受付' }], ['tboard', 8, 3, 'sign', { id: 'kinn.board' }], ['bed', 1, 6, null]], npcs: [['kinn.keeper', 4, 2, 'Character/Villager4', 'down']] },
  kshop: { name: '宿場の店', things: [['counter2', 5, 3, 'desk', {}], ['shelf', 1, 3, 'shelf', {}], ['shelf', 8, 3, 'shelf2', {}]], npcs: [['kshop.clerk', 5, 2, 'Character/Villager3', 'down']] },
  kA: { name: '民家(坂の中ほど)', things: [['tansu', 2, 3, 'tansu', { id: 'kA.t1', loot: { item: 'yakusou' } }], ['tansu', 7, 3, 'tansu2', { id: 'kA.t2', loot: { coins: 50 } }], ['pot', 8, 6, 'pot', { id: 'kA.p1' }], ['pot', 1, 6, 'pot2', { id: 'kA.p2' }]], npcs: [['kA.baba', 5, 4, 'Character/OldWoman', 'down']] },
  kB: { name: '民家(茶畑のそば)', things: [['tansu', 3, 3, 'tansu', { id: 'kB.t1', loot: { item: 'mizu' } }], ['tansu', 6, 3, 'tansu2', { id: 'kB.t2', loot: { item: 'kanpan' } }], ['pot', 8, 5, 'pot', { id: 'kB.p1' }], ['pot', 1, 5, 'pot2', { id: 'kB.p2' }]], npcs: [] },
  kC: { name: '民家(屋根にねこ)', things: [['tansu', 2, 3, 'tansu', { id: 'kC.t1', loot: { item: 'kitsuke' } }], ['tansu', 8, 3, 'tansu2', { id: 'kC.t2', loot: { coins: 70 } }], ['pot', 8, 6, 'pot', { id: 'kC.p1' }], ['pot', 1, 6, 'pot2', { id: 'kC.p2' }]], npcs: [['kC.boy', 6, 5, 'Character/Child', 'left']] },
  koffice: { name: '配信院の出張所(宿場)', things: [['counter', 5, 3, 'desk', {}]], npcs: [['koffice.clerk', 5, 2, 'Character/Inspector', 'down']] },
  // 化け村(奥)。化け村の家に入っても、タンスの中身は木の葉。1 軒(bv3)だけ本物
  bv1: { name: '村の家(化け)', things: [['ltansu', 2, 3, 'tansu', { id: 'bv1.t1' }], ['ltansu', 7, 3, 'tansu2', { id: 'bv1.t2' }]], npcs: [] },
  bv2: { name: '村の家(化け)', things: [['ltansu', 3, 3, 'tansu', { id: 'bv2.t1' }], ['pot', 8, 6, 'pot', { id: 'bv2.p1', leafPot: true }]], npcs: [] },
  bv3: { name: '村はずれの家(本物)', things: [['tansu', 2, 3, 'tansu', { id: 'bv3.t1', loot: { item: 'onigiri' } }], ['tansu', 7, 3, 'tansu2', { id: 'bv3.t2', loot: { coins: 120 } }], ['realorb', 5, 3, 'desk', { id: 'bv3.orb' }]], npcs: [], extra: [['orb', 5, 2]] },
  bv4: { name: '村の家(化け)', things: [['ltansu', 2, 3, 'tansu', { id: 'bv4.t1' }], ['ltansu', 8, 3, 'tansu2', { id: 'bv4.t2' }]], npcs: [] },
  bv5: { name: '村の家(化け)', things: [['ltansu', 5, 3, 'tansu', { id: 'bv5.t1' }]], npcs: [] },
  bv6: { name: '村の家(化け)', things: [['ltansu', 3, 3, 'tansu', { id: 'bv6.t1' }], ['ltansu', 7, 3, 'tansu2', { id: 'bv6.t2' }]], npcs: [] },
};

function buildInterior(id, outside) {
  const def = INTERIORS2[id], w = 10, h = 8;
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
  for (const [on, ox, oy] of def.extra || []) M.obj(on, ox, oy);
  for (const [nid, x, y, sprite, dir] of def.npcs) M.npc({ id: nid, x, y, sprite, dir });
  if (id === 'bv3') M.spot({ id: 'o.house', x: 5, y: 3, kind: 'happen', name: '本物の家', mode: 'thing' });
  return M;
}

const stump = (M, x, y, id) => { M.thing(x, y, { type: 'stump', spr: 'tstump', id }); M.setG(x, y, G.STUMP); };
const hedge = (M, x, y, rng) => { M.block(x, y); M.decal(rng.pick(['bush1', 'bush2', 'bush3', 'bush4']), x, y); };

// ----- きつね坂の宿場 48×36 -----
function buildTown() {
  const M = new MapB('kitsunezaka', 'きつね坂の宿場', 48, 36, 'village'); const rng = new RNG(20261218);
  M.rect(0, 0, 48, 36, G.GRASS);
  // 西の池と浮島(茶屋)。池は x4〜17、y14〜24
  const cx = 11, cy = 19, rx = 7, ry = 5;
  for (let y = 0; y < 36; y++) for (let x = 0; x < 48; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) { M.setG(x, y, G.WATER); M.block(x, y); M.keep[M.i(x, y)] = 1; }
  M.rect(8, 17, 6, 5, G.GRASS); for (let y = 17; y <= 21; y++) for (let x = 8; x <= 13; x++) M.block(x, y, 0);
  for (let x = 14; x <= 17; x++) { M.setG(x, 20, G.PLANK); M.block(x, 20, 0); }                 // 浮島へ渡る板の橋
  M.obj('shopH', 9, 19, { full: true }); M.keepRect(8, 17, 6, 5);                              // 浮島の茶屋(入れない)
  // 道:坂の本道(x23〜24)と、北の関所の外側のすき間、獣道
  M.road(23, 5, 23, 35, 2);                                  // 本道
  M.road(3, 33, 24, 33, 2);                                  // 南の横道
  M.road(3, 5, 3, 33, 1);                                    // 獣道(池の西岸を北へ)
  M.road(3, 2, 24, 2, 2);                                    // 関所の外側の横道
  M.road(23, 0, 23, 3, 2);                                   // 関所の外 → 森への口
  // 北の関所の壁(木)と、門(x22〜25)、獣道の口(x3)
  for (let x = 4; x <= 20; x += 2) M.obj(rng.next() < 0.5 ? 'pine' : 'tree', x, 4);
  for (let x = 26; x <= 44; x += 2) M.obj(rng.next() < 0.5 ? 'pine' : 'tree', x, 4);
  M.obj('bush1', 2, 4); M.keepRect(2, 3, 3, 3);
  for (const [x, y] of [[22, 4], [23, 4], [24, 4], [25, 4]]) { M.setG(x, y, G.PATH); M.keep[M.i(x, y)] = 1; }
  M.flameGate = { cells: [[22, 4], [23, 4], [24, 4], [25, 4]], msg: '関所は 炎上中は閉まっている。池の西の獣道なら通れそうだ。' };
  M.obj('pillar', 21, 4); M.obj('pillar', 26, 4);
  // 段々の石垣(x18〜45。階段は x22〜25 の本道・x32〜35・x42〜45)
  const gaps = [[22, 25], [32, 35], [42, 45]];
  for (const wy of [12, 22]) for (let x = 18; x <= 44; x += 2) { if (gaps.some(([a, b]) => x + 1 >= a && x <= b)) continue; M.obj(rng.next() < 0.5 ? 'rockG' : 'rockG', x, wy); }
  for (const [a, b] of gaps.slice(1)) { M.road(a + 1, 11, a + 1, 23, 2); }                          // 階段の道
  // 凸待ち広場(東の高台)
  M.rect(33, 6, 12, 5, G.PATH); M.keepRect(32, 5, 14, 7);
  stump(M, 38, 8, 'k.stump');                                                                      // 練習用の凸待ちの切り株
  M.thing(41, 6, { type: 'tboard', spr: 'sign', id: 'k.board' });
  M.road(23, 7, 45, 7, 1);
  // 建物(ドアの位置)
  M.road(19, 21, 45, 21, 1); M.road(24, 30, 45, 30, 1);
  M.house('shopH', 20, 20, { id: 'kshop', x: 5, y: 6 }, '宿場の店');
  M.house('innH', 29, 20, { id: 'kinn', x: 5, y: 6 }, '宿「たぬき寝入り」');
  M.house('houseR', 37, 20, { id: 'koffice', x: 5, y: 6 }, '配信院の出張所');
  M.house('houseA', 42, 20, { id: 'kC', x: 5, y: 6 }, '民家');
  M.house('houseB', 29, 29, { id: 'kA', x: 5, y: 6 }, '民家');
  M.house('houseC', 39, 29, { id: 'kB', x: 5, y: 6 }, '民家');
  for (const [x, y] of [[20, 21], [29, 21], [37, 21], [42, 21], [29, 30], [39, 30]]) M.keepRect(x - 1, y, 3, 2);
  // 水車と祠(南西)
  M.obj('houseA', 13, 32, { full: true }); M.keepRect(11, 28, 6, 6);
  M.thing(15, 33, { type: 'shrine', spr: 'bell', id: 'k.shrine' });
  // 茶畑(南東):低い木の畝
  for (let x = 32; x <= 44; x += 2) for (const y of [32, 34]) M.decal('bush3', x, y);
  M.keepRect(30, 31, 16, 5);
  // 点景・看板・壺
  M.thing(21, 34, { type: 'sign', spr: 'sign', id: 'k.sign.south', text: '← はじまりの村 / きつね坂の宿場 →。ここから坂。北の関所の先が「迷いの森」。' });
  M.thing(4, 33, { type: 'sign', spr: 'sign', id: 'k.sign.kemono', text: '獣道。関所が閉まっているときは、この道から。' });
  [[27, 6], [45, 14], [26, 17], [16, 28], [44, 26], [27, 26]].forEach(([x, y], i) => M.thing(x, y, { type: 'pot', spr: i % 2 ? 'pot2' : 'pot', id: 'k.p' + (i + 1), outdoors: true }));
  // 善行:看板娘の落とし物(浮島)・水車の部品 3 つ
  M.thing(8, 17, { type: 'purse', spr: null, id: 'k.purse', decal: 'tuft2' });
  [[6, 27, 'k.part1'], [30, 9, 'k.part2'], [44, 25, 'k.part3']].forEach(([x, y, id]) => M.thing(x, y, { type: 'part', spr: null, id, decal: 'bush4' }));
  M.thing(45, 20, { type: 'ladder', spr: null, id: 'k.ladder', decal: 'fern1' });
  // NPC
  M.npc({ id: 'k.musume', x: 12, y: 19, sprite: 'Character/Village6', dir: 'left' });
  M.npc({ id: 'k.yakunin', x: 21, y: 6, sprite: 'Character/Samurai', dir: 'right' });
  M.npc({ id: 'k.miller', x: 17, y: 31, sprite: 'Character/OldMan3', dir: 'down' });
  M.npc({ id: 'k.kid', x: 27, y: 18, sprite: 'Character/Child', dir: 'down' });
  M.npc({ id: 'k.tabibito', x: 36, y: 13, sprite: 'Character/Villager5', dir: 'left' });
  // 撮れ高スポット 8(街ブラ配信「宿場をぶらり」)
  M.spot({ id: 'k.sunset', x: 44, y: 5, kind: 'view', name: '見晴台の夕日', mode: 'step' });
  M.spot({ id: 'k.dango', x: 12, y: 19, kind: 'happen', name: '浮島の団子の早食い', mode: 'npc' });
  M.spot({ id: 'k.shrine', x: 15, y: 33, kind: 'hidden', name: '水車の裏の祠の鈴', mode: 'thing' });
  M.spot({ id: 'k.tanuki', x: 35, y: 33, kind: 'rare', name: '茶畑のタヌキ', mode: 'symbol' });
  M.spot({ id: 'k.sekisho', x: 21, y: 6, kind: 'happen', name: '関所の役人の昔話', mode: 'npc' });
  M.spot({ id: 'k.koi', x: 18, y: 18, kind: 'view', name: '池の鯉の行列', mode: 'step' });
  M.spot({ id: 'k.cat', x: 45, y: 20, kind: 'hidden', name: '屋根の上のねこ', mode: 'thing' });
  M.spot({ id: 'k.totsu0', x: -1, y: -1, kind: 'odai', name: '広場の初凸', mode: 'event', ev: 'totsu.good' });
  M.symbol({ id: 'k.tanuki', x: 35, y: 33, enemies: ['tanuki2'], spot: 'k.tanuki', rare: true, name: '眠る熟睡タヌキ' });
  M.antis = [[3, 10], [30, 24]];
  M.warp(23, 35, 'hajimari', 28, 48, 'up', 'はじまりの村へ'); M.warp(24, 35, 'hajimari', 29, 48, 'up', 'はじまりの村へ');
  M.warp(23, 0, 'mayoi_mae', 29, 48, 'up', '迷いの森へ'); M.warp(24, 0, 'mayoi_mae', 30, 48, 'up', '迷いの森へ');
  M.spawn = { x: 23, y: 33 };
  scatter(M, rng, { trees: 0.05, decor: 0.09, treeNames: ['tree', 'pine', 'pine'] });
  return M;
}

// ----- 迷いの森・表 60×50 -----
function buildMae() {
  const M = new MapB('mayoi_mae', '迷いの森・表', 60, 50, 'forest'); const rng = new RNG(20261219); M.dark = true;
  M.rect(0, 0, 60, 50, G.DGRASS);
  M.road(14, 14, 45, 14, 2); M.road(14, 38, 45, 38, 2); M.road(14, 14, 14, 39, 2); M.road(44, 14, 44, 39, 2);      // 環状の道
  // こだま沼と小島・飛び石
  for (let y = 21; y <= 32; y++) for (let x = 20; x <= 39; x++) { if ((x === 20 || x === 39) && (y === 21 || y === 32)) continue; M.setG(x, y, G.WATER); M.block(x, y); M.keep[M.i(x, y)] = 1; }
  M.rect(28, 24, 4, 4, G.DGRASS); for (let y = 24; y <= 27; y++) for (let x = 28; x <= 31; x++) M.block(x, y, 0);
  for (let y = 21; y <= 23; y++) { M.setG(29, y, G.PLANK); M.block(29, y, 0); }
  M.decal('flowerW', 30, 25);
  // 入口
  M.road(29, 40, 29, 49, 2);
  M.warp(29, 49, 'kitsunezaka', 23, 1, 'down', '宿場へ'); M.warp(30, 49, 'kitsunezaka', 24, 1, 'down', '宿場へ');
  M.setG(29, 49, G.PATH); M.setG(30, 49, G.PATH);
  // 小屋 2(釣り小屋・炭焼き小屋)
  M.obj('hutA', 23, 42, {}); M.keepRect(21, 38, 7, 7); M.thing(24, 42, { type: 'safe', spr: null, id: 'safe1', hut: 'safe1' }); M.safehouses.push({ id: 'safe1', x: 24, y: 42, name: '釣り小屋' });
  M.obj('hutB', 34, 11, {}); M.keepRect(32, 7, 7, 8); M.road(35, 12, 35, 13, 2); M.thing(35, 11, { type: 'safe', spr: null, id: 'safe2', hut: 'safe2' }); M.safehouses.push({ id: 'safe2', x: 35, y: 11, name: '炭焼き小屋' });
  // 化け比べの広場(中ボス)と、奥への道(1 マス幅。中ボスがふさぐ)
  M.rect(22, 3, 16, 6, G.PATH); M.keepRect(21, 2, 18, 8); M.road(29, 9, 29, 13, 2);
  for (let y = 0; y <= 3; y++) { M.setG(29, y, G.PATH); M.keep[M.i(29, y)] = 1; }
  for (let y = 0; y <= 2; y++) { M.block(28, y); M.block(30, y); M.keep[M.i(28, y)] = 1; M.keep[M.i(30, y)] = 1; }
  M.obj('mtree', 27, 2); M.obj('mtree2', 30, 2); M.keepRect(27, 0, 5, 4);
  M.warp(29, 0, 'mayoi_oku', 31, 50, 'up', '迷いの森・奥へ');
  // 6 本の枝道
  M.road(4, 10, 15, 10, 2); M.road(14, 10, 14, 14, 2); stump(M, 3, 10, 'm.s1');                    // 北西(切り株 1)
  M.road(4, 26, 14, 26, 2); M.thing(4, 28, { type: 'bamboo', spr: 'mtree', id: 'm.bamboo.t' }); M.obj('mtree2', 4, 25);   // 西(竹林)
  M.road(44, 8, 44, 14, 2);                                                                          // 北東(茸の輪)
  M.road(46, 26, 51, 26, 2); M.road(54, 26, 56, 26, 2); M.road(55, 18, 55, 34, 2);                  // 東(倒木橋の先)
  for (let y = 16; y <= 36; y++) for (const x of [52, 53]) { M.setG(x, y, G.WATER); M.block(x, y); M.keep[M.i(x, y)] = 1; }
  for (const y of [26, 27]) for (const x of [52, 53]) { M.setG(x, y, G.LOG); M.block(x, y, 0); }
  stump(M, 55, 17, 'm.s2'); M.thing(56, 35, { type: 'kama', spr: 'barrel', id: 'm.kama' });
  M.road(44, 40, 44, 47, 2); M.road(44, 46, 52, 46, 2); stump(M, 53, 46, 'm.s4');                    // 南東(鳴る石・鴉の木)
  M.road(14, 40, 14, 46, 2); M.road(4, 46, 15, 46, 2); stump(M, 3, 46, 'm.s3');                      // 南西(迷子の看板)
  M.thing(6, 45, { type: 'sign', spr: 'sign', id: 'm.lostsign', text: '「この先 迷う」。裏に 先代勇者の落書き「同接 0 の次は、迷子だった」' });
  // 撮れ高スポット 10
  M.spot({ id: 'm.bamboo', x: 5, y: 27, kind: 'view', name: '竹の上', mode: 'step' });
  M.spot({ id: 'm.ring', x: 44, y: 8, kind: 'rare', name: '光る茸の輪', mode: 'symbol' });
  M.spot({ id: 'm.kama', x: 56, y: 35, kind: 'happen', name: '狸の茶釜', mode: 'thing' });
  M.spot({ id: 'm.islet', x: 29, y: 25, kind: 'hidden', name: '沼の小島', mode: 'step' });
  M.spot({ id: 'm.log', x: 52, y: 26, kind: 'view', name: '倒木橋', mode: 'step' });
  M.spot({ id: 'm.stone', x: 51, y: 46, kind: 'odai', name: '鳴る石', mode: 'step' });
  M.spot({ id: 'm.crow', x: 45, y: 44, kind: 'rare', name: '鴉の木', mode: 'symbol' });
  M.spot({ id: 'm.lostsign', x: 6, y: 45, kind: 'happen', name: '迷子の看板', mode: 'thing' });
  M.spot({ id: 'm.totsu1', x: -1, y: -1, kind: 'odai', name: '初凸', mode: 'event', ev: 'totsu.good' });
  M.spot({ id: 'm.bake', x: -1, y: -1, kind: 'rare', name: '化けの皮', mode: 'event', ev: 'totsu.expose' });
  // シンボル
  M.symbol({ id: 'm.boss', x: 29, y: 3, enemies: ['tanuki_m'], boss: true, story: 'E27', once: 'E27', again: 'mayoi:mid', name: '大狸(化け比べ)' });
  M.symbol({ id: 'm.ring', x: 44, y: 8, enemies: ['romsen'], spot: 'm.ring', rare: true, name: 'ROM専キング' });
  M.symbol({ id: 'm.crow', x: 45, y: 44, enemies: ['matome'], spot: 'm.crow', rare: true, name: '鴉の木の巣箱' });
  [[22, 14, ['troll']], [38, 15, ['gyaku']], [44, 20, ['echo']], [45, 30, ['troll', 'gyaku']], [40, 38, ['matome']], [24, 39, ['echo', 'gyaku']], [14, 32, ['troll']],
    [15, 22, ['gyaku', 'echo']], [19, 17, ['echo']], [33, 18, ['matome']], [49, 26, ['troll']], [50, 46, ['gyaku']], [9, 26, ['matome']], [10, 10, ['troll']], [22, 20, ['echo']]]
    .forEach(([x, y, en], i) => M.symbol({ id: 'm.s' + i, x, y, enemies: en, name: '魔物' }));
  M.antis = [[29, 44], [20, 38], [44, 31]];
  M.spawn = { x: 29, y: 47 };
  scatter(M, rng, { trees: 0.15, decor: 0.06, base: G.DGRASS, treeNames: ['pine', 'tree', 'mtree', 'mtree2'], decorNames: ['tuft1', 'tuft2', 'bush1', 'bush3', 'fern1', 'fern2', 'mbush', 'mbush2'] });
  return M;
}

// ----- 迷いの森・奥 64×52 -----
function buildOku() {
  const M = new MapB('mayoi_oku', '迷いの森・奥', 64, 52, 'forest'); const rng = new RNG(20261220); M.dark = true;
  M.rect(0, 0, 64, 52, G.DGRASS);
  // 入口(南)と苔の小屋
  M.road(30, 44, 30, 51, 2); M.road(7, 44, 62, 44, 2); M.road(7, 42, 7, 44, 2);
  M.warp(30, 51, 'mayoi_mae', 29, 1, 'down', '表の森へ'); M.warp(31, 51, 'mayoi_mae', 29, 1, 'down', '表の森へ');
  M.setG(30, 51, G.PATH); M.setG(31, 51, G.PATH);
  M.obj('hutA', 26, 47, {}); M.keepRect(24, 43, 7, 7); M.thing(27, 47, { type: 'safe', spr: null, id: 'safe3', hut: 'safe3' }); M.safehouses.push({ id: 'safe3', x: 27, y: 47, name: '苔の小屋' });
  // 迷いの区画 4 部屋(14×12)
  const hedgeCell = (x, y) => hedge(M, x, y, rng);
  ROOMS.forEach(r => {
    for (let y = r.y0; y < r.y0 + ROOM_H; y++) for (let x = r.x0; x < r.x0 + ROOM_W; x++) {
      const edge = x === r.x0 || x === r.x0 + ROOM_W - 1 || y === r.y0 || y === r.y0 + ROOM_H - 1;
      M.keep[M.i(x, y)] = 1; if (!edge) { M.setG(x, y, rng.next() < 0.25 ? G.MOSS : G.DGRASS); continue; }
      hedgeCell(x, y);
    }
  });
  // ドア。区画 1 の南は、ただの開口(外とつながる)。ほかはぜんぶ「迷いの区画のドア」(行き先は配信ごとの正解で決まる)
  ROOMS.forEach((r, k) => {
    for (const s of SIDES) {
      const d = doorOf(r, s); M.setG(d.x, d.y, G.PATH); M.block(d.x, d.y, 0);
      if (k === 0 && s === 'S') { M.decal('flowerY', d.x, d.y); continue; }
      M.decal('tuft1', d.x, d.y);
      M.warp(d.x, d.y, 'mayoi_oku', d.x, d.y, 'up', '区画のドア'); M.warps[d.x + ',' + d.y].lost = { room: k, side: s };
    }
  });
  M.lost = { id: 'mayoi', rooms: ROOMS, out: OUT, loopTo: LOOP_TO, outside: OUTSIDE, shortcut: SHORTCUT, dest: doorDest, solutions: allSolutions, printCells };
  // 区画 3 の鏡池(次の部屋の景色が映る)と、部屋の飾り(部屋の中心の十字は空けておく)
  const r3 = ROOMS[2]; for (const [dx, dy] of [[2, 2], [3, 2], [2, 3], [3, 3]]) { M.setG(r3.x0 + dx, r3.y0 + dy, G.WATER); M.block(r3.x0 + dx, r3.y0 + dy); }
  M.spot({ id: 'o.mirror', x: r3.x0 + 4, y: r3.y0 + 3, kind: 'odai', name: '区画の鏡池', mode: 'step' });
  ROOMS.forEach(r => { for (const [dx, dy] of [[2, 8], [10, 8], [11, 2], [3, 9]]) { M.decal(rng.pick(['mbush', 'mbush2', 'fern1', 'tuft2']), r.x0 + dx, r.y0 + dy); } M.thing(r.x0 + 10, r.y0 + 8, { type: 'rockd', spr: 'mrock', id: 'rk' + r.id }); });
  M.npc({ id: 'o.mira', x: ROOMS[3].x0 + 9, y: ROOMS[3].y0 + 2, sprite: 'Character/Cavegirl', dir: 'down', until: 'E31' });   // 区画 4 でミラが座りこんでいる(E31)
  // 出口の先:北の村の道。抜けると開く近道の扉
  M.road(7, 22, 59, 22, 2); M.road(31, 22, 31, 27, 2);
  M.thing(SHORTCUT.a.x, SHORTCUT.a.y, { type: 'sdoor', spr: 'barrel', id: 'o.door.a' }); M.thing(SHORTCUT.b.x, SHORTCUT.b.y, { type: 'sdoor', spr: 'barrel', id: 'o.door.b' });
  M.road(12, 44, 14, 44, 2);
  // 化け村(北西):家 6 軒・街路・井戸・物置小屋
  M.road(6, 10, 31, 10, 2); M.road(7, 10, 7, 22, 2); M.road(6, 16, 31, 16, 2); M.keepRect(3, 3, 30, 17);
  M.rect(2, 3, 6, 5, G.MOSS); for (let y = 3; y <= 7; y++) for (let x = 2; x <= 7; x++) M.block(x, y, 0);
  M.house('hutA', 9, 9, { id: 'bv1', x: 5, y: 6 }, '村の家'); M.house('hutB', 15, 9, { id: 'bv2', x: 5, y: 6 }, '村の家'); M.house('bigHouse', 22, 9, { id: 'bv3', x: 5, y: 6 }, '村はずれの家');
  M.house('hutA', 9, 15, { id: 'bv4', x: 5, y: 6 }, '村の家'); M.house('hutB', 15, 15, { id: 'bv5', x: 5, y: 6 }, '村の家'); M.house('hutA', 21, 15, { id: 'bv6', x: 5, y: 6 }, '村の家');
  for (const [x, y] of [[9, 10], [15, 10], [22, 10], [9, 16], [15, 16], [21, 16]]) M.keepRect(x - 1, y, 3, 2);
  M.thing(17, 13, { type: 'well', spr: 'well', id: 'o.well.t' });
  M.obj('hutB', 29, 15, {}); M.keepRect(27, 11, 7, 8); M.thing(29, 15, { type: 'safe', spr: null, id: 'safe4', hut: 'safe4' }); M.safehouses.push({ id: 'safe4', x: 29, y: 15, name: '物置小屋' });
  const vsprites = ['Character/Villager', 'Character/Villager2', 'Character/Villager3', 'Character/Villager4', 'Character/Villager5', 'Character/Villager6', 'Character/OldWoman', 'Character/OldMan2', 'Character/Child', 'Character/Woman'];
  [[11, 11], [13, 10], [19, 11], [25, 11], [10, 13], [12, 17], [18, 16], [24, 17], [9, 18], [14, 18]].forEach(([x, y], i) => M.npc({ id: 'bv.n' + (i + 1), x, y, sprite: vsprites[i], dir: ['down', 'left', 'right', 'up'][i % 4], bake: true, vanish: true }));
  // お堂(北東)と手前の広場
  M.rect(40, 13, 17, 9, G.PATH); M.keepRect(39, 12, 19, 10); M.obj('hall', 45, 12, { full: true }); M.keepRect(44, 5, 8, 8);
  M.road(56, 11, 56, 14, 2); M.road(6, 3, 6, 9, 1);
  M.road(57, 22, 61, 22, 2);
  M.setG(60, 24, G.LOG); M.block(60, 24, 0); M.setG(60, 23, G.PATH); M.warp(60, 24, 'mayoi_mae', 26, 43, 'down', '崖の倒木(表の森へ。一方通行)');
  M.keep[M.i(60, 24)] = 1; M.keepRect(58, 21, 5, 5);
  // 撮れ高スポット 11
  M.spot({ id: 'o.moss', x: 3, y: 45, kind: 'view', name: '苔の大樹', mode: 'step' });
  M.spot({ id: 'o.cart', x: 57, y: 45, kind: 'hidden', name: '朽ちた馬車', mode: 'thing' });
  M.spot({ id: 'o.lost', x: -1, y: -1, kind: 'happen', name: '迷子になった', mode: 'event', ev: 'lost.loop' });
  M.spot({ id: 'o.lantern', x: 42, y: 18, kind: 'view', name: 'お堂の灯籠の列', mode: 'step' });
  M.spot({ id: 'o.moon', x: 4, y: 5, kind: 'view', name: '月見の丘', mode: 'step' });
  M.spot({ id: 'o.well', x: 17, y: 13, kind: 'hidden', name: '化け村の井戸', mode: 'thing' });
  M.spot({ id: 'o.cliff', x: 57, y: 11, kind: 'view', name: '崖の上', mode: 'step' });
  M.spot({ id: 'o.fall', x: 61, y: 22, kind: 'hidden', name: '枯れ滝', mode: 'step' });
  M.spot({ id: 'o.feast', x: 36, y: 21, kind: 'rare', name: '狸の宴', mode: 'symbol' });
  M.spot({ id: 'o.totsuN', x: -1, y: -1, kind: 'odai', name: '凸 5 人目', mode: 'event', ev: 'totsu.good5' });
  M.thing(57, 45, { type: 'cart', spr: 'sack', id: 'o.cart.t' });
  // シンボル
  M.symbol({ id: 'o.boss', x: 48, y: 14, enemies: ['tanuki_b'], boss: true, story: 'E33', name: '凸待ちの主・大狸' });
  M.symbol({ id: 'o.feast', x: 36, y: 21, enemies: ['bake', 'bake', 'bake'], spot: 'o.feast', rare: true, name: '宴会中の化け狸' });
  [[20, 22, ['bake']], [30, 23, ['binjo']], [38, 22, ['bake', 'bake']], [44, 23, ['matome']], [50, 22, ['gyaku']], [54, 23, ['binjo', 'bake']], [44, 17, ['bake']], [52, 18, ['gyaku']], [42, 15, ['binjo']],
    [20, 44, ['gyaku']], [45, 45, ['matome']], [35, 45, ['bake']], [12, 45, ['binjo']], [24, 12, ['bake']]].slice(0, 13)
    .forEach(([x, y, en], i) => M.symbol({ id: 'o.s' + i, x, y, enemies: en, name: '魔物' }));
  M.antis = [[25, 23], [40, 44], [10, 44]];
  M.spawn = { x: 31, y: 49 };
  scatter(M, rng, { trees: 0.15, decor: 0.06, base: G.DGRASS, treeNames: ['pine', 'tree', 'mtree', 'mtree2'], decorNames: ['tuft1', 'tuft2', 'bush1', 'bush3', 'fern1', 'fern2', 'mbush', 'mbush2'] });
  return M;
}

export function buildMaps() {
  const out = { kitsunezaka: buildTown(), mayoi_mae: buildMae(), mayoi_oku: buildOku() };
  sealPockets(out.kitsunezaka, [[23, 33]]); sealPockets(out.mayoi_mae, [[29, 47]]); sealPockets(out.mayoi_oku, [[31, 49]]);
  const outside = { kinn: [29, 21], kshop: [20, 21], kA: [29, 30], kB: [39, 30], kC: [42, 21], koffice: [37, 21] };
  for (const [id, [x, y]] of Object.entries(outside)) out[id] = buildInterior(id, { map: 'kitsunezaka', x, y });
  const oo = { bv1: [9, 10], bv2: [15, 10], bv3: [22, 10], bv4: [9, 16], bv5: [15, 16], bv6: [21, 16] };
  for (const [id, [x, y]] of Object.entries(oo)) out[id] = buildInterior(id, { map: 'mayoi_oku', x, y });
  return out;
}
void solutionFromSeed; void doorDest; void G;

// 第1章の「はじまりの村」の南に、きつね坂の宿場への出口をあける(第2章が開くまでは通れない)
export function installHajimari(MAPS) {
  const H = MAPS.hajimari; if (!H) return;
  for (const [x, tx] of [[28, 23], [29, 24]]) { H.warp(x, 49, 'kitsunezaka', tx, 34, 'up', 'きつね坂の宿場へ'); H.warps[x + ',49'].needCh = 2; H.b[H.i(x, 49)] = 0; }
}
