// 塔の見た目の表(素材の置き方だけ。DOM を知らない)。10 階ごとの区と、階の型・寄り道の部屋で「床・壁の面・ふち・外の景色・壁ぎわの物」を変える。
// 素材は Ninja Adventure のまま(絵は描かない)。書き方は [シート, x, y](16px マス。シート名は atlas.js の SHEETS)。
// 床の自動つなぎ:左上 (ox,oy) から 3×3 のふち・細い道・点・内側の角・無地(TilesetInteriorFloor と TilesetFloor は同じ並び)
const blob = (sheet, ox, oy, fill = null) => ({ sheet, b3: [ox, oy], v: [ox + 3, oy], h: [ox, oy + 3], dot: [ox + 3, oy + 3], inner: [ox + 4, oy], fill: fill || [ox + 1, oy + 1] });
export const FLOOR = {
  cream: blob('ifloor', 11, 0), brickW: blob('ifloor', 0, 0), brickO: blob('ifloor', 0, 6), moss: blob('ifloor', 11, 6), stoneY: blob('ifloor', 0, 12), stoneK: blob('ifloor', 11, 12),
  plank: blob('water', 0, 12), snow: blob('floor', 0, 14), taupe: blob('floor', 11, 14), pinkS: blob('floor', 11, 0), water: blob('water', 0, 6), waterD: blob('waterD', 0, 6), waterP: blob('water', 13, 6),
  flag: { sheet: 'temple', pair: [5, 0] },                                  // 割れた敷石
  flagL: { sheet: 'temple', pair: [8, 0] },                                              // 藤色の敷石
  chasm: blob('hole', 0, 0),                                                                                                  // 橋がないときの穴(針・夢・現)
  ornate: { sheet: 'temple', big: [5, 3, 3] }, ornateL: { sheet: 'temple', big: [8, 3, 3] },                                  // 3×3 の飾り床
  grass: { sheet: 'floor', fills: [[11, 12], [11, 12], [11, 12], [12, 12], [13, 12], [14, 12]] },
};
export const FACE = { brickW: [['ifloor', 1, 1]], brickO: [['ifloor', 1, 7]], brown: [['temple', 5, 7], ['temple', 5, 7], ['temple', 7, 9]], moss: [['ifloor', 11, 10]], stoneK: [['ifloor', 12, 13]], cream: [['ifloor', 11, 4]], panel: [['temple', 2, 7]] };
export const RIM = { cream: [0, 0], orange: [5, 0], mauve: [0, 6], green: [5, 6] };
export const PANEL = { cream: ['ifloor', 15, 0, 4, 4], brickW: ['ifloor', 4, 0, 4, 4], brickO: ['ifloor', 4, 6, 4, 4], moss: ['ifloor', 15, 6, 4, 4], stoneY: ['ifloor', 4, 12, 4, 4], stoneK: ['ifloor', 15, 12, 4, 4], ornate: ['temple', 5, 3, 3, 3], ornateL: ['temple', 8, 3, 3, 3], mat: ['element', 13, 4, 3, 3] };
// 壁ぎわの物:[シート, x, y, 幅, 高さ](足もとは壁の面の下。壁のマスの中だけなので道はふさがない)
export const PROP = {
  banR: ['house', 23, 20, 1, 2], banT: ['house', 22, 20, 1, 2], banG: ['house', 25, 20, 1, 2], banB: ['house', 24, 20, 1, 2], banP: ['house', 27, 20, 1, 2], banY: ['house', 28, 20, 1, 2], banK: ['house', 26, 20, 1, 2],
  winA: ['temple', 5, 10, 1, 2], winB: ['temple', 6, 10, 1, 2], win1: ['temple', 8, 9, 1, 1], pillar: ['temple', 0, 0, 1, 3], pillarM: ['aband', 2, 3, 1, 2], statue: ['house', 1, 15, 2, 3], statueG: ['house', 1, 19, 2, 3],
  pot: ['element', 4, 0, 1, 1], pot2: ['element', 1, 0, 1, 1], barrel: ['element', 2, 1, 1, 1], sack: ['element', 3, 0, 1, 1], crate: ['element', 9, 2, 1, 1], crate2: ['element', 10, 2, 1, 1], rack: ['house', 14, 10, 2, 2], barrels: ['house', 18, 11, 1, 2],
  shelfA: ['element', 3, 7, 1, 2], shelfB: ['element', 4, 7, 1, 2], shelfL: ['element', 8, 7, 2, 2], shelfW: ['element', 10, 7, 2, 2], chestD: ['element', 6, 7, 2, 2],
  fern: ['nature', 4, 11, 1, 1], bush: ['nature', 1, 10, 1, 1], bush2: ['nature', 3, 10, 1, 1], mrock: ['aband', 0, 3, 2, 2], stoneP: ['aband', 3, 3, 1, 2], bamboo: ['nature', 11, 8, 1, 3], bamboo2: ['nature', 12, 9, 1, 2],
  sakura: ['nature', 0, 18, 3, 3], tree: ['nature', 3, 18, 3, 3], crysB: ['nature', 1, 14, 1, 1], crysP: ['nature', 2, 14, 1, 1], oreB: ['nature', 7, 16, 2, 2], lamp: ['dungeon', 2, 2, 1, 1], candle: ['camp', 13, 7, 1, 1],
  bellP: ['element', 13, 0, 1, 1], curtain: ['element', 7, 9, 1, 1], curtainW: ['element', 9, 9, 1, 1], vase: ['desert', 14, 10, 1, 1], vase2: ['desert', 14, 11, 1, 1], skull: ['desert', 18, 11, 1, 1], drum: ['house', 6, 3, 1, 1], plant: ['element', 0, 7, 1, 2],
};
// 床に寝かせる飾り(踏める)
export const FLAT = { petals: ['fdetail', 2, 0], dust: ['fdetail', 3, 0], pebble: ['fdetail', 4, 0], twig: ['fdetail', 7, 0], cobble: ['fdetail', 9, 0], skull: ['fdetail', 13, 0], bone: ['fdetail', 14, 0], mossW: ['fdetail', 0, 1], sprout: ['fdetail', 0, 2], leaf: ['fdetail', 4, 2], mush: ['fdetail', 5, 2], clover: ['fdetail', 7, 2], blade: ['fdetail', 3, 2], sproutW: ['fdetail', 0, 3], flowW: ['fdetail', 7, 3], rub1: ['temple', 12, 11], rub2: ['temple', 13, 11], rub3: ['temple', 15, 11] };
// 10 の区。void:外の景色(#色 / water / waterP / sky)。day = 区の合言葉(案内用)
export const ZONES = [null,
  { floor: 'cream', panel: 'cream', face: 'brickW', rim: 'cream', void: '#141b1b', stair: 7, props: ['banR', 'pot', 'win1', 'banR', 'pillar', 'pot2'], flats: ['dust'], pd: 0.24, fd: 0.02 },            // 1〜10 宵の広間:赤い旗
  { floor: 'stoneY', panel: 'stoneY', face: 'brickO', rim: 'orange', void: '#141b1b', stair: 8, props: ['barrel', 'crate', 'sack', 'barrels', 'rack', 'crate2', 'pot'], flats: ['twig', 'pebble'], pd: 0.42, fd: 0.02 },   // 11〜20 倉
  { floor: 'plank', panel: 'mat', face: 'brown', rim: 'cream', void: '#141b1b', stair: 6, props: ['shelfL', 'shelfA', 'shelfB', 'shelfL', 'plant', 'win1'], flats: ['dust'], pd: 0.5, fd: 0.01 },             // 21〜30 書庫
  { floor: 'moss', panel: 'moss', face: 'moss', rim: 'green', void: '#2b3631', stair: 7, props: ['fern', 'mrock', 'bush', 'stoneP', 'pillarM', 'fern'], flats: ['clover', 'sprout', 'mush', 'blade'], pd: 0.45, fd: 0.08 },   // 31〜40 苔の廃階
  { floor: 'grass', panel: 'brickW', face: 'brown', rim: 'green', void: '#2b3631', stair: 6, props: ['bamboo', 'bamboo', 'bamboo2', 'fern', 'bush2', 'bamboo'], flats: ['leaf', 'blade', 'sprout'], pd: 0.6, fd: 0.1 },      // 41〜50 竹の庭
  { floor: 'flag', panel: 'ornate', face: 'brown', rim: 'mauve', void: 'water', stair: 7, props: ['winA', 'winB', 'pillar', 'vase', 'vase2', 'winA'], flats: ['rub3'], pd: 0.36, fd: 0.04 },         // 51〜60 水の回廊
  { floor: 'stoneK', panel: 'stoneK', face: 'brown', rim: 'mauve', void: '#3b3643', stars: 0.16, stair: 6, props: ['candle', 'winA', 'banP', 'candle', 'crysB', 'winA'], flats: ['dust'], pd: 0.36, fd: 0.02 },              // 61〜70 星見の階
  { floor: 'brickW', panel: 'brickW', face: 'panel', rim: 'mauve', void: 'waterP', stair: 6, props: ['crysP', 'banP', 'pillar', 'crysP', 'vase'], flats: ['petals', 'flowW'], pd: 0.3, fd: 0.05 },      // 71〜80 夢のふち
  { floor: 'ornateL', panel: null, face: 'panel', rim: 'cream', void: 'sky', stair: 7, props: ['banB', 'pillar', 'winB', 'banB'], flats: [], pd: 0.3, fd: 0 },                                       // 81〜90 雲の上
  { floor: 'brickO', panel: 'brickO', face: 'panel', rim: 'orange', void: 'sky', stair: 7, props: ['banY', 'pillar', 'banY', 'statue'], flats: ['petals'], pd: 0.32, fd: 0.02 },                     // 91〜99 夜明けの回廊
];
// 塔時刻の空の色(窓・雲の上の階・屋上)。[空, 雲の暗さ]
export const SKY = { yoi: ['#4a5270', 0.35], shinya: ['#3b3643', 0.5], ushi: ['#2b3631', 0.6], ake: ['#8f3e56', 0.35], asa: ['#ffad5d', 0], hiru: ['#79b8ce', 0] };
// 階の型ごとの上書き。add = 足す物、hedge = 壁を生け垣に、flip = 壁の物を上下さかさまに
export const TYPES = {
  key: { props: ['chestD', 'lamp'] }, belt: { props: ['crate', 'crate2', 'barrel'] }, dark: { void: '#141b1b', stars: 0, props: ['candle'], pd: 0.1 }, maze: { hedge: true },
  pit: { flats: ['rub1', 'rub2', 'rub3', 'pebble'], fd: 0.14, props: ['stoneP', 'skull'] }, broadcast: { props: ['bellP', 'banR', 'bellP', 'drum'], pd: 0.5 }, bamboo: { props: ['bamboo', 'bamboo', 'bamboo2', 'bamboo'], flats: ['leaf', 'sprout', 'leaf'], pd: 0.85, fd: 0.16 },
  twin: { twin: true, pd: 0.5 }, star: { void: '#3b3643', stars: 0.34, props: ['winA', 'candle', 'crysB'], flats: ['dust'], fd: 0.05 }, reverse: { flip: true, pd: 0.55 }, clock: { hours: true, props: ['hour', 'bellP', 'hour'], pd: 0.4 },
};
// 寄り道の部屋 12 型。区の色は床と壁に残し、置く物で何の部屋かを見せる(top = 奥の壁の物 [名前, x]。x は壁の面の左端、flat = 床の飾り [名前, x, y])
export const SIDES = {
  treasure: { floor: 'ornate', face: 'brickO', rim: 'orange', rugs: [['mat', 2, 3], ['mat', 7, 3]], top: [['chestD', 3], ['banY', 1], ['banY', 10], ['chestD', 7]] },
  lair: { floor: 'stoneK', face: 'stoneK', rim: 'mauve', top: [['stoneP', 1], ['skull', 4], ['mrock', 8], ['skull', 10]], flat: [['skull', 2, 5], ['bone', 3, 5], ['bone', 9, 4], ['bone', 8, 7], ['rub1', 1, 7], ['rub2', 10, 6]] },
  rest: { floor: 'plank', face: 'brown', rim: 'cream', rugs: [['mat', 5, 4]], top: [['shelfA', 1], ['plant', 4], ['win1', 6], ['shelfB', 10]] },
  night: { sky: true, rugs: [['ornate', 2, 5], ['ornate', 7, 5]], floor: 'plank', face: 'brown', rim: 'cream', bigwin: true, moon: true }, nagare: { sky: true, floor: 'stoneK', face: 'brown', rim: 'mauve', bigwin: true, shoot: true, rugs: [['ornateL', 5, 4]] }, asayake: { sky: 'asa', floor: 'cream', face: 'panel', rim: 'orange', bigwin: true, sun: true, rugs: [['ornate', 2, 5], ['ornate', 7, 5]] },
  tsuki: { floor: 'grass', face: 'brown', rim: 'green', pond: true, moonT: true, top: [['bamboo', 1], ['fern', 3], ['fern', 8], ['bamboo', 10]], flat: [['petals', 3, 6], ['petals', 9, 3]] },
  uta: { floor: 'plank', face: 'brickO', rim: 'orange', rugs: [['mat', 5, 3]], top: [['curtain', 2], ['curtain', 3], ['note', 5], ['note', 7], ['curtain', 8], ['curtain', 9], ['drum', 1], ['drum', 10]] },
  graffiti: { floor: 'brickW', face: 'brickW', rim: 'cream', scrawl: true }, uranai: { floor: 'flagL', face: 'stoneK', rim: 'mauve', rugs: [['ornateL', 5, 2]], top: [['banP', 1], ['crysP', 3], ['candle', 5], ['candle', 7], ['crysB', 8], ['banP', 10]], stars: true },
  nisshi: { floor: 'plank', face: 'brown', rim: 'green', rugs: [['mat', 5, 2]], top: [['shelfL', 1], ['shelfL', 3], ['bamboo2', 6], ['shelfL', 7], ['shelfL', 9]], flat: [['dust', 3, 5], ['leaf', 8, 6]] },
  senjin: { floor: 'flag', face: 'moss', rim: 'green', top: [['shelfB', 1], ['mrock', 4], ['chestD', 7], ['stoneP', 10]], flat: [['rub2', 3, 4], ['clover', 8, 5], ['clover', 2, 7], ['rub1', 9, 3], ['mush', 1, 5], ['dust', 5, 5]] },
};
// 針・月光・夢と現の色(どれが動くかを色で合わせる。旗・台座・止め金と同じ色)
export const HANDC = { L: ['dungeon', 1, 3], S: ['dungeon', 0, 2] };                // 長針=黄色の石、短針=青い石
export const MOONFLAG = ['flagK', 'flagB', 'flagW', 'flagY'];                         // 新月=黒、三日月=青、半月=白、満月=黄
