// 第4章の配信企画。4-1 = 砂の海、4-2 = 遺跡・上層(同時攻略)、4-3 = 遺跡・深部(共闘。ボスは後半)。街ブラ・料理配信は砂時計の町。
const un4 = sv => (sv.chapters && sv.chapters.unlocked >= 4);
const MAPS4 = ['sunadokei', 'sunaumi', 'iseki_ue', 'iseki_oku'];
const IN = ['sinn', 'smarket', 'sstall', 'soffice', 'stent'];
export const KIKAKU = {
  'sunadokei:street': { id: 'sunadokei:street', dungeon: 'sunadokei', name: '砂時計の町の街ブラ配信(料理配信もここで)', maps: ['sunadokei', ...IN], start: { map: 'sunadokei', x: 26, y: 40, dir: 'up' }, boss: false, unlock: un4 },
  'sunaumi:main': { id: 'sunaumi:main', dungeon: 'sunaumi', name: '砂の海で流砂と砂嵐の配信(4-1)', maps: ['sunaumi'], start: { map: 'sunaumi', x: 26, y: 47, dir: 'up' }, boss: false, unlock: un4 },
  'iseki:ue': { id: 'iseki:ue', dungeon: 'iseki_ue', name: '遺跡・上層でキラと同時攻略(4-2)', maps: ['iseki_ue'], start: { map: 'iseki_ue', x: 4, y: 21, dir: 'right' }, boss: false, unlock: sv => un4(sv) && !!sv.flags.E57 },
  'iseki:oku': { id: 'iseki:oku', bossId: 'orochi', dungeon: 'iseki_oku', name: '遺跡・深部で大蛇の巣へ(4-3)', maps: ['iseki_oku'], start: { map: 'iseki_oku', x: 30, y: 3, dir: 'down' }, boss: true, unlock: sv => un4(sv) && !!sv.flags.E63 },
};
void MAPS4;
