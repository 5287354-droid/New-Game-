// 第3章の配信企画。配信 1 = 廃坑・上層、配信 2 = 廃坑・下層(ボス:映らない女)。
const un3 = sv => (sv.chapters && sv.chapters.unlocked >= 3);
const MAPS3 = ['haikou_ue', 'haikou_shita'];
export const KIKAKU = {
  'kurogane:street': { id: 'kurogane:street', dungeon: 'kurogane', name: '村の街ブラ配信「肝だめし前夜」', maps: ['kurogane', 'gA', 'ginn', 'gshop', 'glamp', 'goffice'], start: { map: 'kurogane', x: 22, y: 37, dir: 'up' }, boss: false, unlock: un3 },
  'haikou:ue': { id: 'haikou:ue', dungeon: 'haikou_ue', name: '廃坑・上層で心霊スポット配信', maps: MAPS3, start: { map: 'haikou_ue', x: 26, y: 47, dir: 'up' }, boss: false, night: true, unlock: un3 },
  'haikou:shita': { id: 'haikou:shita', bossId: 'utsuranai', dungeon: 'haikou_shita', name: '廃坑・下層の暗闇で配信', maps: MAPS3, start: { map: 'haikou_shita', x: 6, y: 40, dir: 'up' }, boss: true, night: true, unlock: un3 },
};
