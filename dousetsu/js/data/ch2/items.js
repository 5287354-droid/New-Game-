// 第2章の道具と装備(CH2_3 §8.3)。open:'kitsunezaka' = 宿場に着くまで行商人に並ばない
export const ITEMS = {
  yakusou2: { name: '上やくそう', price: 60, hp: 120, open: 'kitsunezaka' },
  onigiri: { name: '宿場のおにぎり', price: 150, hpAll: 80, open: 'kitsunezaka' },
  mizu2: { name: '森の湧き水', price: 120, mp: 40, open: 'kitsunezaka' },
  konoha: { name: '狸よけの葉', price: 80, reveal: true, open: 'kitsunezaka' },
  fuda_rai: { name: '雷鳴の札', price: 70, atk: { elem: 'thunder', pw: 140 }, open: 'kitsunezaka' },
  fuda_hyo: { name: '氷室の札', price: 70, atk: { elem: 'ice', pw: 140 }, open: 'kitsunezaka' },
};
export const EQUIP = {
  tsuji:  { name: '凸待ちの看板', slot: 'x', price: 300, stat: { ei: 4, spd: 1 }, totsuMul: 1.2, text: '凸が来やすくなる', open: 'kitsunezaka' },
  tanuke: { name: '狸の毛皮のマント', slot: 'a', price: 520, stat: { def: 6, hp: 18, ei: 6 }, tell: 1, text: '化け狸の手がかりがひとつ多く見える', open: 'kitsunezaka' },
};
