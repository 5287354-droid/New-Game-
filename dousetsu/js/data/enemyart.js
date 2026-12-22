// 敵の絵の引き方(1か所の表)。敵id → どの素材を使うか。色ちがいは assets/swap/index.json ができていれば差す。
// frames: 横に並んだ 16px のコマ数 / boss は [フレーム幅, 高さ, コマ数]。face は名鑑・切り抜きカードに使う 38×38 の顔(Faceset)。
// swap: swap/index.json のキー(敵idではなく、色ちがい素材のid)。差し替え先は files の「元ファイル名」で引く。
export const ENEMY_ART = {
  mugon:  { dir: 'Monster/Slime3', file: 'Slime3.png', face: 'Monster/Slime3/Faceset.png' },
  arashi: { dir: 'Monster/BlueBat', file: 'SpriteSheet.png', face: 'Monster/BlueBat/Faceset.png', swapAlt: 'enjo_bat' },
  shiji:  { dir: 'Monster/Reptile2', file: 'Reptile2.png', face: 'Monster/Reptile2/Faceset.png' },          // 指示厨ゴブリン(緑のつの鬼)。幼虫 Larva は不採用
  sutema: { dir: 'Monster/Mushroom', file: 'mushroom.png', face: 'Monster/Mushroom/Faceset.png' },
  tensai: { dir: 'Monster/Owl2', file: 'Owl2.png', face: 'Monster/Owl2/Faceset.png', swap: 'tensai_karasu' },   // 転載カラス(黒青)
  samune: { dir: 'Animal/Frog', file: 'SpriteSheet.png', face: 'Boss/GiantFrog/Faceset.png' },              // 小さなカエル+名鑑・切り抜きは GiantFrog の顔
  tanuki: { dir: 'Monster/Racoon', file: 'SpriteSheet.png', face: 'Monster/Racoon/Faceset.png' },
  anti:   { dir: 'Monster/Skull', file: 'SpriteSheet.png', face: 'Monster/Skull/Faceset.png' },
  doutou: { dir: 'Boss/GiantSlime', file: 'Idle.png', boss: [62, 52, 5], face: 'Boss/GiantSlime/Faceset.png' },
};
// まだ第1章に出ない色ちがい(登録だけ): 古参ヅラ亡霊 kosan_ghost / 炎上コウモリ enjo_bat / ROM専キング romsen_king / 砂の大蛇 sand_serpent / オススメの神 osusume_god
export const SWAP_KEYS = ['kosan_ghost', 'tensai_karasu', 'enjo_bat', 'romsen_king', 'sand_serpent', 'osusume_god'];
let SWAP = {};
export function setSwapIndex(o) { SWAP = o && typeof o === 'object' ? o : {}; }
// 仲間の絵の引き方('Character/Boy' のような素材名、または 'swap:luna' = 色ちがいの素材)。swap の表が読めていなければ元の素材
const SWAP_BASE = { luna: 'Character/Princess' };
export function charPath(sprite, file = 'SpriteSheet.png') {
  if (String(sprite).startsWith('swap:')) { const k = sprite.slice(5), sw = SWAP[k]; if (sw && sw.files && sw.files[file]) return sw.files[file]; return `Actor/${SWAP_BASE[k]}/${file}`; }
  return `Actor/${sprite}/${file}`;
}
// 大きいボスの絵の、まわりの余白をのぞいた枠 [x0, y0, x1, y1](Idle の全コマの和)。戦闘の倍率と足もとは、この枠で決める
const INK = { 'Boss/GiantBamboo': [7, 5, 55, 57], 'Boss/GiantRacoon': [2, 4, 57, 55], 'Boss/GiantRacoonGold': [2, 4, 57, 55], 'Boss/DemonCyclop': [5, 10, 44, 43], 'Boss/GiantSpirit': [4, 3, 45, 48], 'Boss/GiantSlime': [7, 23, 55, 46], 'Boss/GiantFrog2': [3, 7, 37, 33] };
// 敵 id の絵: { path(BASE からの相対), fw, fh, n, boss, facePath }
export function enemyArt(id, fallback) {
  const a = ENEMY_ART[id]; if (!a) { const [dir, file, fw, fh, n] = fallback; return { path: `Actor/${dir}/${file}`, fw: fw || 16, fh: fh || 16, n: n || 2, boss: !!fw, facePath: null }; }
  let path = `Actor/${a.dir}/${a.file}`, facePath = a.face ? `Actor/${a.face}` : null;
  const sw = a.swap && SWAP[a.swap];
  if (sw && sw.files && sw.files[a.file]) { path = sw.files[a.file]; if (sw.files['Faceset.png']) facePath = sw.files['Faceset.png']; }
  const [fw, fh, n] = a.boss || [16, 16, 2];
  const out = { path, fw, fh, n, boss: !!a.boss, facePath, ink: INK[a.dir] || [0, 0, fw, fh], vert: !!a.vert, swapped: !!(sw && sw.files && sw.files[a.file]) };
  // 部品(頭・胴・尾)を重ねて、とぐろを巻いた体にする絵(第4章の大蛇)。parts = 部品の絵のパス、coil = [部品の番号, x, y](奥から順)、size = 全体の大きさ
  if (a.parts) { out.parts = a.parts.map(f => (sw && sw.files && sw.files[f]) || `Actor/${a.dir}/${f}`); out.coil = a.coil; out.ink = [0, 0, ...a.size]; }
  return out;
}
// 画像の置き場: swap のパスは dousetsu/ からの相対(BASE を付けない)、元素材は BASE(assets/na/)つき
export const isSwapPath = p => p.startsWith('assets/');
