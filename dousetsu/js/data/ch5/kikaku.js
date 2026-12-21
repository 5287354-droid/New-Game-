// 第5章の配信企画。5-1 宵の部(1F→30F)/5-2 深夜の部(30〜50F から→60F)/5-3 明け方の部(60〜90F から→100F)/屋上へ(再挑戦)/街ブラ・歌枠は夜更の町。
// 塔の企画は型を「耐久」に固定(types.js の typesFor)。夜(night: true)。開始の階は streamStart が届いた中継から決める(start は 1F の仮)。
const un5 = sv => (sv.chapters && sv.chapters.unlocked >= 5);
const TOWER = ['tou_1f', 'tou_relayA', 'tou_relayB', 'tou_relayC', 'tou_f', 'tou_side', 'tou_25', 'tou_50', 'tou_75', 'tou_100'];
const TOWN = ['yofuke', 'yinn', 'ystore', 'ystall', 'yoffice'];
const st = { map: 'tou_1f', x: 11, y: 15, dir: 'up' };
export const KIKAKU = {
  'yofuke:street': { id: 'yofuke:street', dungeon: 'yofuke', name: '夜更の町の街ブラ配信(歌枠もここで)', maps: TOWN, start: { map: 'yofuke', x: 46, y: 43, dir: 'up' }, boss: false, night: true, unlock: un5 },
  'tou:yoi': { id: 'tou:yoi', dungeon: 'tou', name: '塔の宵の部で 30F まで登る(5-1)', maps: TOWER, start: st, boss: false, night: true, tower: true, unlock: un5 },
  'tou:shinya': { id: 'tou:shinya', dungeon: 'tou', name: '塔の深夜の部で 60F まで登る(5-2)', maps: TOWER, start: st, boss: false, night: true, tower: true, unlock: sv => un5(sv) && sv.ch5 && sv.ch5.relay >= 30 },
  'tou:ake': { id: 'tou:ake', dungeon: 'tou', name: '塔の明け方の部で 100F の屋上へ(5-3)', maps: TOWER, start: st, boss: true, bossId: 'kanrinin', night: true, tower: true, unlock: sv => un5(sv) && sv.ch5 && sv.ch5.relay >= 60 },
  'tou:okujo': { id: 'tou:okujo', dungeon: 'tou', name: '屋上へ(90F から再挑戦)', maps: TOWER, start: st, boss: true, bossId: 'kanrinin', night: true, tower: true, unlock: sv => un5(sv) && sv.ch5 && sv.ch5.best >= 100 },
};
export const START_FLOOR = (key, relay) => key === 'tou:yoi' ? 1 : key === 'tou:shinya' ? Math.max(30, Math.min(50, relay)) : key === 'tou:ake' ? Math.max(60, Math.min(90, relay)) : key === 'tou:okujo' ? 90 : 1;
