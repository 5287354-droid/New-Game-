// 素材の切り出し表:名前 → [シート, x, y, w, h](すべて 16px マス単位)
export const BASE = 'assets/na/';
export const SHEETS = {
  floor: 'Backgrounds/Tilesets/TilesetFloor.png',
  water: 'Backgrounds/Tilesets/TilesetWater.png',
  nature: 'Backgrounds/Tilesets/TilesetNature.png',
  house: 'Backgrounds/Tilesets/TilesetHouse.png',
  element: 'Backgrounds/Tilesets/TilesetElement.png',
  ifloor: 'Backgrounds/Tilesets/Interior/TilesetInteriorFloor.png',
  camp: 'Backgrounds/Tilesets/tileset_camp.png',
  bed: 'Backgrounds/Tilesets/tileset_bed.png',
  dungeon: 'Backgrounds/Tilesets/TilesetDungeon.png',
  iwallS: 'Backgrounds/Tilesets/Interior/TilesetWallSimple.png',
  aband: 'Backgrounds/Tilesets/TilesetVillageAbandoned.png',
  wtop: 'Backgrounds/Animated/Waterfall/TopSheet16x16.png',
  wmid: 'Backgrounds/Animated/Waterfall/MiddleSheet16x16.png',
  wbot: 'Backgrounds/Animated/Waterfall/BottomSheet16x16.png',
  // 第5章(塔・夜更の町)。data/ch5/look.js と paint.js が使う
  temple: 'Backgrounds/Tilesets/TilesetTemple.png', desert: 'Backgrounds/Tilesets/TilesetDesert.png', logic: 'Backgrounds/Tilesets/TilesetLogic.png', hole: 'Backgrounds/Tilesets/TilesetHole.png', fdetail: 'Backgrounds/Tilesets/TilesetFloorDetail.png',
  beltL: 'Backgrounds/Animated/Conveyor Belt/Left.png', beltM: 'Backgrounds/Animated/Conveyor Belt/Middle.png', beltR: 'Backgrounds/Animated/Conveyor Belt/Right.png',
  flagR: 'Backgrounds/Animated/Flag/FlagRed16x16.png', flagB: 'Backgrounds/Animated/Flag/FlagBlue16x16.png', flagY: 'Backgrounds/Animated/Flag/FlagYellow16x16.png', flagK: 'Backgrounds/Animated/Flag/FlagBlack16x16.png', flagW: 'Backgrounds/Animated/Flag/FlagWhite16x16.png', flagG: 'Backgrounds/Animated/Flag/FlagGreen16x16.png',
  ripple: 'Backgrounds/Animated/Water Ripples/SpriteSheet16x16.png', rippleP: 'Backgrounds/Animated/Water Ripples/SpriteSheetPurple.png',
  cloud: 'FX/Particle/Clouds.png', sparkP: 'FX/Particle/Spark.png', fireP: 'FX/Particle/Fire.png', numfont: 'Ui/Font/font24x30.png',
  moonI: 'Items/Other/Moon.png', sunI: 'Items/Symbol/Sun.png', noteI: 'Items/Symbol/Note.png', hourI: 'Items/Object/Hourglass.png', bookI: 'Items/Object/Book.png', mirrorI: 'Items/Object/Mirror.png',
  waterD: 'assets/swap/water_dark/TilesetWater.png',   // 濃い草の縁の水(草色だけ置きかえ。迷いの森・月見の庭)
};
export const ATLAS = {
  // 木・草・岩
  tree: ['nature', 0, 0, 2, 2], pine: ['nature', 2, 0, 2, 2], dead: ['nature', 4, 0, 2, 2], bigtree: ['nature', 4, 2, 4, 3], bigpine: ['nature', 0, 2, 4, 3],
  bush1: ['nature', 0, 10, 1, 1], bush2: ['nature', 1, 10, 1, 1], bush3: ['nature', 2, 10, 1, 1], bush4: ['nature', 3, 10, 1, 1],
  tuft1: ['nature', 4, 10, 1, 1], tuft2: ['nature', 5, 10, 1, 1], fern1: ['nature', 4, 11, 1, 1], fern2: ['nature', 5, 11, 1, 1],
  flowerY: ['nature', 0, 11, 1, 1], flowerY2: ['nature', 1, 11, 1, 1], flowerR: ['nature', 3, 11, 1, 1], flowerW: ['nature', 6, 11, 1, 1],
  stump: ['nature', 0, 8, 2, 2], rockG: ['nature', 16, 8, 2, 2], rockGbig: ['nature', 16, 5, 4, 3], rockB: ['nature', 13, 8, 2, 2], rockBbig: ['nature', 12, 5, 4, 3],
  // 建物
  houseA: ['house', 0, 0, 4, 3], houseB: ['house', 4, 0, 4, 3], houseC: ['house', 8, 0, 4, 3], houseR: ['house', 12, 0, 4, 3], shopH: ['house', 16, 0, 3, 3], innH: ['house', 19, 0, 4, 3],
  tower: ['house', 16, 3, 3, 8], statue: ['house', 3, 15, 2, 2], statueFrog: ['house', 3, 17, 2, 2], pillar: ['house', 0, 15, 1, 3], pillarG: ['house', 0, 19, 1, 3],
  // 小物(element)
  sign: ['element', 8, 0, 1, 1], pot: ['element', 4, 0, 1, 1], pot2: ['element', 1, 0, 1, 1], tansu: ['element', 1, 7, 1, 2], tansu2: ['element', 2, 7, 1, 2],
  well: ['element', 6, 1, 1, 1], shelf: ['element', 3, 7, 1, 2], shelf2: ['element', 4, 7, 1, 2], desk: ['element', 2, 10, 3, 1], table: ['element', 5, 9, 1, 1], chairL: ['element', 0, 9, 1, 1],
  bell: ['element', 13, 0, 1, 1], barrel: ['element', 2, 1, 1, 1], sack: ['element', 3, 0, 1, 1],
  orb: ['dungeon', 4, 2, 1, 1], bookshelf: ['element', 8, 7, 2, 2],
  bed: ['bed', 0, 3, 2, 3], bedB: ['bed', 7, 3, 2, 3],
  // 第2章:苔むした廃村(VillageAbandoned)。化け村・お堂・苔の木・凸待ちの切り株
  mtreeBig: ['aband', 0, 6, 4, 3], mtreeBig2: ['aband', 0, 9, 4, 3], mtree: ['aband', 4, 6, 2, 2], mtree2: ['aband', 4, 9, 2, 2],
  logV: ['aband', 6, 6, 1, 2], logStump: ['aband', 6, 8, 1, 1], tstump: ['aband', 8, 7, 1, 1], tstump2: ['aband', 7, 7, 1, 1], bigStump: ['aband', 7, 8, 2, 3],
  frogStat: ['aband', 9, 5, 2, 2], mrock: ['aband', 3, 3, 1, 2], mrock2: ['aband', 0, 3, 2, 2], mbush: ['aband', 4, 5, 1, 1], mbush2: ['aband', 5, 5, 1, 1],
  hutA: ['aband', 11, 0, 3, 3], hutB: ['aband', 11, 3, 3, 3], bigHouse: ['aband', 12, 6, 4, 5], hall: ['aband', 16, 5, 4, 6], stiltHut: ['aband', 14, 0, 3, 6],
  // キャンプ
  tent: ['camp', 4, 0, 3, 3], campfire: ['camp', 10, 3, 2, 2], chest: ['camp', 4, 8, 1, 1], chest2: ['camp', 5, 8, 1, 1], logs: ['camp', 0, 0, 3, 1],
  // 第5章:塔の仕掛けと小部屋の物(どれも 1 マスか、上にはみ出すだけ。通れる・通れないは変えない)
  keyY: ['logic', 2, 1, 1, 1], keyB: ['logic', 0, 1, 1, 1], btn: ['dungeon', 0, 1, 1, 1], vend: ['element', 4, 7, 1, 2], orbW: ['dungeon', 5, 2, 1, 1], orbY: ['dungeon', 7, 2, 1, 1], orbR: ['dungeon', 6, 2, 1, 1],
  mike: ['house', 19, 18, 1, 1], nbook: ['camp', 7, 8, 1, 1], pillowS: ['camp', 9, 8, 1, 1],
};
export const DOORCOL = { innH: 2 };
export const TILE = {
  grass: ['floor', 0, 12], grass2: ['floor', 1, 12], grass3: ['floor', 2, 12], grass4: ['floor', 3, 12], grass5: ['floor', 4, 12],
  dirt: ['floor', 1, 8], plank: ['water', 5, 13], plank2: ['water', 6, 13],
  dgrass: ['floor', 11, 12], dgrass2: ['floor', 12, 12], dgrass3: ['floor', 13, 12], dgrass4: ['floor', 14, 12], dgrass5: ['floor', 15, 12],
  mossA: ['aband', 7, 3], mossB: ['aband', 8, 3], mossC: ['aband', 9, 3], mossD: ['aband', 7, 4], mossE: ['aband', 10, 3],
  iwood: ['ifloor', 14, 1], iwood2: ['ifloor', 16, 4], iwall: ['ifloor', 12, 12], imat: ['floor', 1, 4],
};
// 自動つなぎ(オートタイル)の配置:3x3 の外ぶち、細い道、点、内側の角
export const AUTO = {
  pathDark: { sheet: 'floor', b3: [11, 7], v: [14, 7], h: [11, 10], dot: [14, 10], inner: [15, 7], fill: [12, 8] },   // 第2章の森の道(濃い草の縁の土)
  path: { sheet: 'floor', b3: [0, 7], v: [3, 7], h: [0, 10], dot: [3, 10], inner: [4, 7], fill: [1, 8] },
  waterDark: { sheet: 'waterD', b3: [0, 6], v: [3, 6], h: [0, 9], dot: [3, 9], inner: [4, 6], fill: [1, 7] },   // 濃い草の縁の水(第2章の森)
  water: { sheet: 'water', b3: [0, 6], v: [3, 6], h: [0, 9], dot: [3, 9], inner: [4, 6], fill: [1, 7] },
};

// ===== 第1〜4章の町・室内・ダンジョンの見た目(scenery.js が使う。座標は 16px マス。ここより上には足さず、末尾にまとめる) =====
Object.assign(SHEETS, {
  desert: 'Backgrounds/Tilesets/TilesetDesert.png', temple: 'Backgrounds/Tilesets/TilesetTemple.png', relief: 'Backgrounds/Tilesets/TilesetRelief.png', reliefD: 'Backgrounds/Tilesets/TilesetReliefDetail.png',
  volcan: 'Backgrounds/Tilesets/TilesetVolcan.png', hole: 'Backgrounds/Tilesets/TilesetHole.png', floorD: 'Backgrounds/Tilesets/TilesetFloorDetail.png', qsand: 'Backgrounds/Animated/QuickSand/QuickSand32x32.png',
  waterD: 'assets/swap/tile_water_dark/TilesetWater.png', waterA: 'assets/swap/tile_water_ash/TilesetWater.png', floorA: 'assets/swap/tile_floor_ash/TilesetFloor.png',
});
const block = (sheet, x, y) => ({ sheet, b3: [x, y], v: [x + 3, y], h: [x, y + 3], dot: [x + 3, y + 3], inner: [x + 4, y], fill: [x + 1, y + 1] });   // パックの地形の並び(3×3・縦・横・点・内側の角)は、どのシートも同じ
Object.assign(AUTO, {
  sand: block('floor', 0, 0), pathAsh: block('floor', 11, 14), dryBed: block('floorA', 0, 0), waterSand: block('water', 0, 0), waterDark: block('waterD', 0, 6), waterAsh: block('waterA', 0, 6), void: block('hole', 0, 0),
  dune: { sheet: 'relief', b3: [1, 5], v: [0, 5], h: [1, 7], dot: [0, 7], fill: [2, 6], corner: { nw: [0, 8], ne: [1, 8], sw: [0, 9], se: [1, 9] } },
  ibrick: block('ifloor', 0, 0), iorange: block('ifloor', 0, 6), ibeige: block('ifloor', 11, 0), igreen: block('ifloor', 11, 6), istone: block('ifloor', 0, 12), idark: block('ifloor', 11, 12),
});
