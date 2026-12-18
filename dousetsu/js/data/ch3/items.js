// 第3章の道具と装備(CH2_3 §12.3)。open:'kurogane' = くろがね村に着くまで店に並ばない
export const ITEMS = {
  abura: { name: 'ランタン油', price: 30, fuel: 50, open: 'kurogane' },
  yakusou3: { name: '特上やくそう', price: 150, hp: 260, open: 'kurogane' },
  bento: { name: '坑夫の弁当', price: 320, hpAll: 160, open: 'kurogane' },
  mizu3: { name: '地底の清水', price: 220, mp: 70, open: 'kurogane' },
  omamori: { name: '心霊よけのお守り', price: 100, cure: true, open: 'kurogane' },
  fuda_hi: { name: '灯明の札', price: 90, atk: { elem: 'light', pw: 160 }, open: 'kurogane' },
  kitsuke2: { name: '気つけの大鈴', price: 300, rev: 0.6, open: 'kurogane' },
};
export const EQUIP = {
  helmet: { name: '坑夫のヘルメット', slot: 'a', price: 480, stat: { def: 4, hp: 24 }, text: '頭を守る。暗い坑道の定番', open: 'kurogane' },
  megane: { name: '暗視のメガネ', slot: 'x', price: 420, stat: { ei: 6, spd: 1 }, text: '暗い所でも落ち着いて見える', open: 'kurogane' },
};
