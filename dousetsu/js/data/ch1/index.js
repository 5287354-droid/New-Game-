// 第1章 初配信:はじまりの村と裏の森。章のデータはすべてここから出る。
import { buildMaps } from './maps.js';
import { KIKAKU } from './kikaku.js';
import { ENEMIES } from './enemies.js';
import { ODAI, ODAI_BOSS } from './odai.js';
import { ITEMS } from './items.js';
import { EQUIP } from './equip.js';
import { hooks } from './flow.js';
import { TALK, PICO_INN, SCENES } from './story.js';
import { MUSIC } from '../../params.js';

export default {
  id: 1, name: '第1章 初配信', buildMaps, kikaku: KIKAKU, enemies: ENEMIES, odai: ODAI, odaiBoss: ODAI_BOSS, items: ITEMS, equip: EQUIP,
  talk: TALK, picoInn: PICO_INN, scenes: SCENES, hooks,
  bgm: (mapId, mode) => (mode === 'field' && mapId === 'uramori') ? MUSIC.forest : undefined,
  art: {},
};
