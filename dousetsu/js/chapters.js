// 章の登録表。章を足すときは data/chN/index.js を作って、ここの CHAPTER_LIST に 1 行足すだけ。
//
// 章データ(chapter)の形:
//   id            章番号(1,2,…)           name   '第1章 初配信'
//   buildMaps()   → { 地図id: MapB }       kikaku { 企画key: { id, dungeon, name, maps[], start{map,x,y,dir?}, boss?, night?, unlock?(sv) } }
//   enemies       { 敵id: 数値 }           art    { 敵id: 絵の表の 1 行 }(任意)   odai [ お題 ]   odaiBoss お題 | null
//   items / equip { id: 定義 }(任意)       talk   { npcId: g=>… }                 picoInn [ … ]
//   hooks         できごとの差しこみ口(HOOK_NAMES)。無ければ何も起きない。
//   bgm(mapId, mode, g) → 曲の名前 | undefined(undefined なら共通の曲)
import { MAPS, ENEMIES, ODAI, ODAI_BOSSES, ITEMS, EQUIP, KIKAKU, TALK, PICO_INN, CHAPTERS } from './registry.js';
import { ENEMY_ART } from './data/enemyart.js';
import ch1 from './data/ch1/index.js';

export const HOOK_NAMES = ['newGame', 'goal', 'needPermit', 'planPick', 'streamStart', 'step', 'warpBlocked', 'warpEnter', 'trigger', 'settled', 'breakEnter', 'bossBump', 'bossIntro', 'previewTarget', 'home'];

export function registerChapter(ch) {
  if (!ch || !Number.isInteger(ch.id) || ch.id < 1) throw new Error('章の id が正しくない');
  if (CHAPTERS[ch.id]) throw new Error('章 ' + ch.id + ' はすでに登録済み');
  const dupe = (obj, add, what) => { for (const k of Object.keys(add || {})) if (k in obj) throw new Error(`${what} ${k} が重複(章 ${ch.id})`); };
  const maps = ch.buildMaps ? ch.buildMaps() : {};
  dupe(MAPS, maps, '地図'); dupe(ENEMIES, ch.enemies, '敵'); dupe(KIKAKU, ch.kikaku, '企画'); dupe(ITEMS, ch.items, '道具'); dupe(EQUIP, ch.equip, '装備');
  Object.assign(MAPS, maps); Object.assign(ENEMIES, ch.enemies || {}); Object.assign(ITEMS, ch.items || {}); Object.assign(EQUIP, ch.equip || {});
  Object.assign(ENEMY_ART, ch.art || {}); Object.assign(TALK, ch.talk || {});
  for (const [k, v] of Object.entries(ch.kikaku || {})) KIKAKU[k] = { ...v, ch: ch.id };
  for (const o of ch.odai || []) ODAI.push({ ...o, scope: o.scope || 'battle', needs: o.needs || [], minCh: o.minCh || ch.id });
  if (ch.odaiBoss) ODAI_BOSSES.push({ ...ch.odaiBoss, minCh: ch.odaiBoss.minCh || ch.id });
  PICO_INN.push(...(ch.picoInn || []));
  CHAPTERS[ch.id] = ch;
  return ch;
}
export const chapterIds = () => Object.keys(CHAPTERS).map(Number).sort((a, b) => a - b);
export const chapterOf = n => CHAPTERS[n] || null;
export const chapterOfKikaku = key => CHAPTERS[(KIKAKU[key] || {}).ch] || null;
export const hook = (ch, name, ...a) => { const f = ch && ch.hooks && ch.hooks[name]; return f ? f(...a) : undefined; };

[ch1].forEach(registerChapter);
export { KIKAKU, CHAPTERS };
