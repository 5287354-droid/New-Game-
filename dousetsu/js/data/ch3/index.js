// 第3章 心霊スポット配信:廃坑。くろがね村 + 廃坑・上層/下層。暗闇・呼びかけ・信用度・ボス「映らない女」。
import { buildMaps, installEast } from './maps.js';
import { KIKAKU } from './kikaku.js';
import { hooks, bgm } from './flow.js';
import { TALK, PICO_INN, SCENES } from './story.js';
import { ENEMIES, ART } from './enemies.js';
import { BATTLE_EXT } from './battleext.js';
import { ODAI, ODAI_BOSS } from './odai.js';
import { ITEMS, EQUIP } from './items.js';
import { installTemplates } from './templates.js';

export default {
  id: 3, name: '第3章 心霊スポット配信', buildMaps, kikaku: KIKAKU, talk: TALK, picoInn: PICO_INN, scenes: SCENES, hooks, bgm, enemies: ENEMIES, art: ART, battleExt: BATTLE_EXT,
  odai: ODAI, odaiBoss: ODAI_BOSS, items: ITEMS, equip: EQUIP, templates: installTemplates,
  install: MAPS => installEast(MAPS),
};
