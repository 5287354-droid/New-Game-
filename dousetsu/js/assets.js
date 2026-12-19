// 画像の読みこみ(ブラウザ専用)。補間なし。
import { BASE, SHEETS } from './data/atlas.js';
import { ENEMY_ART, enemyArt, setSwapIndex, isSwapPath, charPath } from './data/enemyart.js';
import { CREW } from './data/crew.js';
import { ENEMIES } from './params.js';
import { DEVICES } from './data/devices.js';
import { INGR } from './data/ch4/cook.js';
const cache = new Map();
export const urlOf = path => isSwapPath(path) ? path : BASE + path;
export function img(path) {
  if (cache.has(path)) return cache.get(path).im;
  const im = new Image(); const rec = { im, ok: false }; cache.set(path, rec);
  rec.p = new Promise(r => { im.onload = () => { rec.ok = true; r(true); }; im.onerror = () => r(false); });
  im.src = urlOf(path); return im;
}
export const ready = path => { const r = cache.get(path); return r && r.ok; };
export function preload(paths) { return Promise.all(paths.map(p => { img(p); return cache.get(p).p; })); }
export const sheet = n => img(SHEETS[n]);
// 色ちがいの表を読む(なければ元素材のまま)
export async function loadSwap() { try { const r = await fetch('assets/swap/index.json'); if (r.ok) setSwapIndex(await r.json()); } catch (e) { /* なし */ } }
export const eart = id => enemyArt(id, ENEMIES[id] && ENEMIES[id].sprite);
export function allPaths() {
  const chars = ['Boy', 'Spirit', 'OldWoman', 'OldMan2', 'Villager', 'Villager2', 'Villager3', 'Villager4', 'Monk', 'Noble', 'Pig', 'Child', 'Woman', 'Inspector', 'Cavegirl', 'FighterRed', 'KnightGold', 'MaskRacoon', 'MaskFrog', 'Village6', 'Samurai', 'OldMan3', 'Villager5', 'Villager6', 'Vampire'].map(c => `Actor/Character/${c}/SpriteSheet.png`);
  const faces = ['Boy', 'Spirit', 'OldMan2', 'Monk', 'Inspector', 'Woman', 'Villager', 'Villager2', 'Villager3', 'Villager4', 'OldWoman', 'Child', 'Noble', 'Cavegirl', 'FighterRed', 'KnightGold', 'MaskRacoon', 'MaskFrog', 'Villager5', 'Village6', 'Samurai', 'Vampire'].map(c => `Actor/Character/${c}/Faceset.png`);
  const ea = Object.keys(ENEMY_ART).flatMap(id => { const a = eart(id); return [a.path, a.facePath, ...(a.parts || [])].filter(Boolean); });
  const crew = Object.values(CREW).filter(c => !c.slot).flatMap(c => [charPath(c.sprite), charPath(c.sprite, 'Faceset.png')]);   // 仲間(ルナは色ちがい)
  const fx = ['FX/Attack/Cut/SpriteSheet.png', 'FX/Elemental/Flam/SpriteSheet.png', 'FX/Magic/Spark/SpriteSheet.png'];
  const emotes = [21, 22, 23].map(n => `Ui/Emote/emote${n}.png`);
  const ui = ['Ui/Arrow.png', 'Ui/Font/font24x30.png', 'Ui/Dialog/DialogBox.png', 'Ui/Dialog/FacesetBox.png'];
  const dev = [...Object.values(DEVICES).map(d => d.icon), ...Object.values(INGR).map(i => i.icon)];   // 機材と、料理の食材のアイコン(Ninja Adventure の既存の絵)   // 配信デスクの機材のアイコン(Ninja Adventure の既存の絵)
  return [...new Set([...Object.values(SHEETS), ...chars, ...faces, ...crew, ...ea, ...fx, ...emotes, ...ui, ...dev])];
}
