// 第2章の配信企画。unlock は ch1 を倒したあと(章が開いたあと)。
export const KIKAKU = {
  'kitsunezaka:street': { id: 'kitsunezaka:street', dungeon: 'kitsunezaka', name: '宿場の街ブラ配信', maps: ['kitsunezaka', 'kinn', 'kshop', 'kA', 'kB', 'kC', 'koffice'], start: { map: 'kitsunezaka', x: 23, y: 33, dir: 'up' }, boss: false, unlock: () => true },
  'mayoi:mid': { id: 'mayoi:mid', bossId: 'tanuki_m', dungeon: 'mayoi_mae', name: '迷いの森で凸待ち', maps: ['mayoi_mae'], start: { map: 'mayoi_mae', x: 29, y: 47, dir: 'up' }, boss: true, night: false, unlock: sv => !!sv.flags.E20 },
  'mayoi:boss': { id: 'mayoi:boss', bossId: 'tanuki_b', dungeon: 'mayoi_oku', name: '迷いの森・奥の大狸', maps: ['mayoi_oku', 'mayoi_mae', 'bv1', 'bv2', 'bv3', 'bv4', 'bv5', 'bv6'], start: { map: 'mayoi_oku', x: 31, y: 49, dir: 'up' }, boss: true, night: true, unlock: sv => !!sv.flags.E27 },
};
