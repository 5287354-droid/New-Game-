// 第5章 耐久配信:百層の塔(前半:塔の地図とエンジン)。夜更の町・塔 1F・中継の階・種つきの階・25F/50F/75F/100F・塔時刻・眠気・寝落ち・テンション・案内板。
// イベント本文・敵・ボス・ルナ・歌枠は後半(CH5 §14)。
import { buildMaps, installEast } from './maps.js';
import { KIKAKU } from './kikaku.js';
import { hooks, bgm } from './flow.js';
import { TALK, PICO_INN } from './story.js';
import { ITEMS, EQUIP } from './items.js';
import { installTemplates } from './templates.js';

export default {
  id: 5, name: '第5章 百層の塔', buildMaps, kikaku: KIKAKU, talk: TALK, picoInn: PICO_INN, hooks, bgm, enemies: {}, art: {}, battleExt: {},
  odai: [], odaiBoss: [], items: ITEMS, equip: EQUIP, templates: installTemplates,
  install: MAPS => installEast(MAPS),
};
