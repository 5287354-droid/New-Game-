// 第4章 コラボ配信:砂漠の遺跡。砂時計の町 + 砂の海 + 遺跡・上層/深部。同時攻略(シェアと陣取り)・砂嵐・料理配信・ガルド・大蛇。
import { buildMaps, installSouth } from './maps.js';
import { KIKAKU } from './kikaku.js';
import { hooks, bgm } from './flow.js';
import { TALK, PICO_INN, SCENES } from './story.js';
import { ENEMIES, ART } from './enemies.js';
import { BATTLE_EXT } from './battleext.js';
import { ODAI, ODAI_BOSS } from './odai.js';
import { ITEMS, EQUIP } from './items.js';
import { installTemplates } from './templates.js';

export default {
  id: 4, name: '第4章 コラボ配信', buildMaps, kikaku: KIKAKU, talk: TALK, picoInn: PICO_INN, scenes: SCENES, hooks, bgm, enemies: ENEMIES, art: ART, battleExt: BATTLE_EXT,
  odai: ODAI, odaiBoss: ODAI_BOSS, items: ITEMS, equip: EQUIP, templates: installTemplates,
  install: MAPS => installSouth(MAPS),
};
