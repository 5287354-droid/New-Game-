// 画像の読みこみ(ブラウザ専用)。補間なし。
import { BASE, SHEETS } from './data/atlas.js';
const cache = new Map();
export function img(path) {
  if (cache.has(path)) return cache.get(path).im;
  const im = new Image(); const rec = { im, ok: false }; cache.set(path, rec);
  rec.p = new Promise(r => { im.onload = () => { rec.ok = true; r(true); }; im.onerror = () => r(false); });
  im.src = BASE + path; return im;
}
export const ready = path => { const r = cache.get(path); return r && r.ok; };
export function preload(paths) { return Promise.all(paths.map(p => { img(p); return cache.get(p).p; })); }
export const sheet = n => img(SHEETS[n]);
export function allPaths() {
  const chars = ['Boy', 'Spirit', 'OldWoman', 'OldMan2', 'Villager', 'Villager2', 'Villager3', 'Monk', 'Noble', 'Pig', 'Child', 'Woman', 'Inspector'].map(c => `Actor/Character/${c}/SpriteSheet.png`);
  const faces = ['Boy', 'Spirit', 'OldMan2', 'Monk', 'Inspector'].map(c => `Actor/Character/${c}/Faceset.png`);
  const mons = [['Slime3', 'Slime3.png'], ['BlueBat', 'SpriteSheet.png'], ['Larva', 'Larva.png'], ['Mushroom', 'mushroom.png'], ['Owl2', 'Owl2.png'], ['Reptile2', 'Reptile2.png'], ['Racoon', 'SpriteSheet.png'], ['Skull', 'SpriteSheet.png']].map(([d, f]) => `Actor/Monster/${d}/${f}`);
  const boss = ['Idle.png', 'Hit.png'].map(f => `Actor/Boss/GiantSlime/${f}`);
  const fx = ['FX/Attack/Cut/SpriteSheet.png', 'FX/Elemental/Flam/SpriteSheet.png', 'FX/Magic/Spark/SpriteSheet.png'];
  const emotes = [21, 22, 23].map(n => `Ui/Emote/emote${n}.png`);
  return [...Object.values(SHEETS), ...chars, ...faces, ...mons, ...boss, ...fx, ...emotes];
}
