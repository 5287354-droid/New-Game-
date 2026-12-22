// 章の登録表。章を足すときは data/chN/index.js を作って、ここの CHAPTER_LIST に 1 行足すだけ。
//
// 章データ(chapter)の形:
//   id            章番号(1,2,…)           name   '第1章 初配信'
//   buildMaps()   → { 地図id: MapB }       kikaku { 企画key: { id, dungeon, name, maps[], start{map,x,y,dir?}, boss?, night?, unlock?(sv) } }
//   enemies       { 敵id: 数値 }           art    { 敵id: 絵の表の 1 行 }(任意)   odai [ お題 ]   odaiBoss お題 | null
//   items / equip { id: 定義 }(任意)       talk   { npcId: g=>… }                 picoInn [ … ]
//   hooks         できごとの差しこみ口(HOOK_NAMES)。無ければ何も起きない。
//   scenes        [ 締めの会話 ](scenes.js の形。精算のあとの会話・加入・章のクリアは、hooks.settled ではなくここに書く)
//   choices       { 選択id: 中身 }(choice.js の形。出すときは openChoice(g, id, ctx))
//   bgm(mapId, mode, g) → 曲の名前 | undefined(undefined なら共通の曲)
import { MAPS, ENEMIES, ODAI, ODAI_BOSSES, ITEMS, EQUIP, KIKAKU, TALK, PICO_INN, CHAPTERS, MAP_CH, BATTLE_EXT, REGULARS, SCENES } from './registry.js';
import { registerChoices } from './choice.js';
import { ENEMY_ART } from './data/enemyart.js';
import ch1 from './data/ch1/index.js';
import ch2 from './data/ch2/index.js';
import ch3 from './data/ch3/index.js';
import ch4 from './data/ch4/index.js';
import ch5 from './data/ch5/index.js';
import { REG_LINES } from './data/templates.js';
import { REG_DEF, MORE_LINES } from './data/regulars.js';
import { CREW_EQUIP, ODAI_CREW } from './data/crew.js';

export const HOOK_NAMES = ['newGame', 'goal', 'needPermit', 'planPick', 'streamStart', 'step', 'warpBlocked', 'warpEnter', 'trigger', 'settled', 'breakEnter', 'bossBump', 'bossIntro', 'previewTarget', 'home',
  // 第2章で足した口
  'thing', 'warpResolve', 'afterBoss', 'unlocked', 'fieldOdai', 'streamEnd', 'actorBump', 'battleStart', 'bossLossInfo', 'stepBlocked', 'footprints', 'gmul', 'battlePending', 'e19',
  // 拡張・段 1で足した口
  'happenCall',
  // 第4章で足した口:vmul(コラボ中の目標同接の倍率)・hud(シェアの帯の中身 {left,right,ratio})・cook(料理台)・push(流砂で押された先)・battleWon(戦闘に勝ったあと)
  'vmul', 'hud', 'cook', 'push', 'battleWon',
  // 第5章で足した口:sleep(眠気の増え方と寝落ちを章が持つ)・restore(BREAK から戻ったとき)・tension(戦闘の始まりの能力の倍率)・battleRound(戦闘 1 ラウンドの終わり)
  'sleep', 'restore', 'tension', 'battleRound',
  // 第5章(後半):band(塔の時間帯。お題用)・battleStart は第2章から。hud は戦闘中に宵闇のルナの BAN を出す
  'band',
  // 「いまの目標」の文(未クリアの章だけ)。[見出し, 行き方] を返す。無ければ core.js の表
  'objective',
  // 第5章:sideHint(階段の人のタップ:いまの階の案内板の札)
  'sideHint',
  // 「単調さを直す」第0歩で足した口(呼ぶのは core.js。使い方は docs/dousetsu/FUN.md §9)
  //   choice(g,{id,i,n}) 選んだあと / spotMul(g,spot,L0) 撮れ高の同接の倍率 / spotTaken(g,spot,{n,combo}) / vFull(g,L0) 上限の 97% に着いた / battleEnd(g,結果,b,sym) 勝ち・負け・にげたの全部
  //   pledge(g) 宣言・予告の進み { t, n, of } / chapterEnd(g,n) 章の終わりの画面に足すデータ / kanban(g,看板) 配信の始まりに看板があるとき / boardCards(g,cards) 案内板の札を足す・変える
  //   clockFace(g) 時計盤 { long, short, open } / sleepBar(g) 眠気の棒 { zz, marks, lose }
  'choice', 'spotMul', 'spotTaken', 'vFull', 'battleEnd', 'pledge', 'chapterEnd', 'kanban', 'boardCards', 'clockFace', 'sleepBar'];

export function registerChapter(ch) {
  if (!ch || !Number.isInteger(ch.id) || ch.id < 1) throw new Error('章の id が正しくない');
  if (CHAPTERS[ch.id]) throw new Error('章 ' + ch.id + ' はすでに登録済み');
  const dupe = (obj, add, what) => { for (const k of Object.keys(add || {})) if (k in obj) throw new Error(`${what} ${k} が重複(章 ${ch.id})`); };
  const maps = ch.buildMaps ? ch.buildMaps() : {};
  dupe(MAPS, maps, '地図'); dupe(ENEMIES, ch.enemies, '敵'); dupe(KIKAKU, ch.kikaku, '企画'); dupe(ITEMS, ch.items, '道具'); dupe(EQUIP, ch.equip, '装備');
  Object.assign(MAPS, maps); Object.assign(ENEMIES, ch.enemies || {}); Object.assign(ITEMS, ch.items || {}); Object.assign(EQUIP, ch.equip || {});
  for (const id of Object.keys(maps)) MAP_CH[id] = ch.id;
  Object.assign(BATTLE_EXT, ch.battleExt || {}); Object.assign(REGULARS, ch.regulars || {}); Object.assign(REG_LINES, ch.regLines || {});
  if (ch.templates) ch.templates();                                   // コメントの定型(templates.js の T に足す)
  if (ch.install) ch.install(MAPS);                                  // 前の章の地図に出入り口を足すなど
  Object.assign(ENEMY_ART, ch.art || {}); Object.assign(TALK, ch.talk || {});
  for (const [k, v] of Object.entries(ch.kikaku || {})) KIKAKU[k] = { ...v, ch: ch.id };
  for (const o of ch.odai || []) ODAI.push({ ...o, scope: o.scope || 'battle', needs: o.needs || [], minCh: o.minCh || ch.id });
  for (const b of [].concat(ch.odaiBoss || [])) ODAI_BOSSES.push({ ...b, minCh: b.minCh || ch.id });
  PICO_INN.push(...(ch.picoInn || []));
  for (const s of ch.scenes || []) { if (SCENES.some(x => x.id === s.id)) throw new Error(`締めの会話 ${s.id} が重複(章 ${ch.id})`); SCENES.push({ ...s, ch: ch.id }); }
  registerChoices(ch.choices);
  CHAPTERS[ch.id] = ch;
  return ch;
}
export const chapterIds = () => Object.keys(CHAPTERS).map(Number).sort((a, b) => a - b);
export const chapterOf = n => CHAPTERS[n] || null;
export const chapterOfKikaku = key => CHAPTERS[(KIKAKU[key] || {}).ch] || null;
export const chapterOfMap = id => CHAPTERS[MAP_CH[id]] || null;
export const hook = (ch, name, ...a) => { const f = ch && ch.hooks && ch.hooks[name]; return f ? f(...a) : undefined; };

[ch1, ch2, ch3, ch4, ch5].forEach(registerChapter);
// 常連 39 人(EXPANSION §1.3)を、名札の表と口ぐせの表に足す。章の登録(上)のあとに、追記する形で入れる
for (const d of Object.values(REG_DEF)) {
  REGULARS[d.id] = { ...(REGULARS[d.id] || {}), name: d.name, color: d.color, join: d.join.auto };
  const have = REG_LINES[d.id] || (REG_LINES[d.id] = []);
  for (const l of [...(MORE_LINES[d.id] || []), ...d.lines, ['', d.quip]]) if (!have.some(h => h[1] === l[1])) have.push(l);
}
// コラボ配信者(段 2):仲間専用の装備と予言のお題を足す(章の登録のあとに追記する形)
for (const [id, e] of Object.entries(CREW_EQUIP)) { const { grant, ...rest } = e; void grant; if (id in EQUIP) throw new Error('装備 ' + id + ' が重複'); EQUIP[id] = { ...rest, grant }; }
for (const o of ODAI_CREW) ODAI.push({ ...o, scope: 'battle', minCh: 1, needs: [...o.needs] });
export { KIKAKU, CHAPTERS };
