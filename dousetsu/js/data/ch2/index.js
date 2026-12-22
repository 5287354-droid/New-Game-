// 第2章 凸待ち配信:迷いの森。きつね坂の宿場 + 迷いの森・表/奥。章のデータはすべてここから出る。
import { buildMaps, installHajimari } from './maps.js';
import { KIKAKU } from './kikaku.js';
import { ENEMIES, ART } from './enemies.js';
import { ODAI, ODAI_BOSS } from './odai.js';
import { ITEMS, EQUIP } from './items.js';
import { hooks, bgm } from './flow.js';
import { TALK, PICO_INN, SCENES } from './story.js';
import { BATTLE_EXT } from './battleext.js';
import { installTemplates, REG_LINES_2, REGULARS_2 } from './templates.js';

export default {
  id: 2, name: '第2章 凸待ち配信', buildMaps, kikaku: KIKAKU, enemies: ENEMIES, odai: ODAI, odaiBoss: ODAI_BOSS, items: ITEMS, equip: EQUIP,
  talk: TALK, picoInn: PICO_INN, scenes: SCENES, hooks, bgm, art: ART, battleExt: BATTLE_EXT, templates: installTemplates, regulars: REGULARS_2, regLines: REG_LINES_2,
  install: MAPS => installHajimari(MAPS),
};
