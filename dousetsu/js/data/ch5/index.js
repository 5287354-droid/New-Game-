// 第5章 耐久配信:百層の塔(前半:塔の地図とエンジン)。夜更の町・塔 1F・中継の階・種つきの階・25F/50F/75F/100F・塔時刻・眠気・寝落ち・テンション・案内板。
// 後半:イベント E69〜E88・敵 15 種・中ボス・覚醒戦・ボス・お題・道具・定型。歌枠は song.js(判定)・battle.js の roundSteps・ui.js の輪・audio.js の拍。管理人の放送は rules.js。
import { buildMaps, installEast } from './maps.js';
import { KIKAKU } from './kikaku.js';
import { hooks, bgm } from './flow.js';
import { TALK, PICO_INN, SCENES } from './story.js';
import { ITEMS, EQUIP } from './items.js';
import { installTemplates } from './templates.js';
import { ENEMIES, ART } from './enemies.js';
import { BATTLE_EXT } from './battleext.js';
import { ODAI, ODAI_BOSS } from './odai.js';

export default {
  id: 5, name: '第5章 百層の塔', buildMaps, kikaku: KIKAKU, talk: TALK, picoInn: PICO_INN, scenes: SCENES, hooks, bgm, enemies: ENEMIES, art: ART, battleExt: BATTLE_EXT,
  odai: ODAI, odaiBoss: ODAI_BOSS, items: ITEMS, equip: EQUIP, templates: installTemplates,
  install: MAPS => installEast(MAPS),
};
