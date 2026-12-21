// 第5章の道具と装備(CH5 §8.1)。open:'yofuke' = 夜更の町に着くまで店に並ばない
export const ITEMS = {
  coffee: { name: '夜ふかし珈琲', price: 180, zz: -20, mp: 40, open: 'yofuke' },
  energy: { name: '魔力ドリンク', price: 420, zz: -40, heat: 10, back: { min: 4, zz: 25 }, open: 'yofuke' },
  hotmilk: { name: 'ホットミルク', price: 200, zz: 20, hpAll: 150, open: 'yofuke' },
  yashokuo: { name: '夜食のおにぎり', price: 260, hp: 520, open: 'yofuke' },
  uranai: { name: 'フォーチュンクッキー', price: 300, tarot: true, atk: undefined, heat: 5, open: 'yofuke' },
  yakeimap: { name: '夜景の地図', price: 300, reveal: 'tower', open: 'yofuke' },
  hinofuda: { name: '火の札', price: 160, atk: { elem: 'fire', pw: 260 }, open: 'yofuke' },
  kitsuke5: { name: '朝の気つけ', price: 520, rev: 0.8, open: 'yofuke' },
};
delete ITEMS.uranai.atk;
export const EQUIP = {
  yako_gaitou: { name: '夜光の外套', slot: 'a', price: 1400, stat: { def: 9 }, zzNight: 0.9, text: '夜の時間帯の眠気の増え方 ×0.9', open: 'yofuke' },
  takewari_ono: { name: '竹割りの斧', slot: 'w', price: 1700, stat: { atk: 18 }, bambooMul: 1.3, text: '竹(芽・若竹・管理人)に ×1.3', open: 'yofuke' },
  hayane_omamori: { name: '早寝のお守り', slot: 'x', price: 0, stat: { ei: 3 }, zzShift: 5, text: '眠気の段の境目 +5', open: 'yofuke' },
  kin_makura: { name: '金のまくら', slot: 'x', price: 0, stat: { ei: 4 }, text: '寝落ちの同接の減り −30% → −20%', open: 'yofuke' },
  yumemi_makura: { name: '夢見の羽枕', slot: 'x', price: 0, stat: { mag: 5 }, text: '夢の層の眠気の増え方 ×2 → ×1・魔 +5', open: 'yofuke' },
  tokeiban_key: { name: '時計番の鍵', slot: 'w', price: 0, stat: { atk: 20 }, text: '攻 +20。塔時刻の正時ごとに熱量 +6', open: 'yofuke' },
  saigo_page: { name: '最後のページ', slot: 'x', price: 0, stat: { mag: 8 }, text: '魔 +8。深夜テンション・ハイの効果 ×1.2', open: 'yofuke' },
};
