// 第4章の道具と装備(CH4 §8.1)。open:'sunadokei' = 砂時計の町に着くまで店に並ばない
export const ITEMS = {
  natsume: { name: 'なつめやしの干し菓子', price: 220, hp: 380, open: 'sunadokei' },
  hiyamizu: { name: '冷えたオアシスの水', price: 300, mp: 100, open: 'sunadokei' },
  ryoshoku: { name: '隊商の携帯食', price: 520, hpAll: 240, open: 'sunadokei' },
  sunayoke: { name: '砂よけの布', price: 140, cure: true, open: 'sunadokei' },
  jishaku: { name: '方位磁石', price: 180, reveal: 'mirage', open: 'sunadokei' },
  mizudama: { name: '水の札', price: 150, atk: { elem: 'water', pw: 220 }, open: 'sunadokei' },
  kitsuke3: { name: '気つけの角笛', price: 420, rev: 0.7, open: 'sunadokei' },
};
export const EQUIP = {
  sabaku_gaitou: { name: '砂漠の外套', slot: 'a', price: 900, stat: { def: 6 }, clip: 0.8, text: '砂よけの厚い外套。切り抜かれにくい', open: 'sunadokei' },
  shamshir: { name: '曲刀シャムシール', slot: 'w', price: 1200, stat: { atk: 14 }, text: '砂漠の商人の曲刀', open: 'sunadokei' },
  hidokei_omamori: { name: '日時計のお守り', slot: 'x', price: 0, stat: { ei: 4 }, stormView: 1, text: '砂嵐の視界が 3 → 4 マスになる', open: 'sunadokei' },
  iseki_ken: { name: '遺跡の剣', slot: 'w', price: 0, stat: { atk: 18 }, text: '遺跡の宝物庫の剣。攻 +18', open: 'sunadokei' },
};
