// 第1章の道具(§8.5)。`open:'町id'` をつけると、その場所に着くまで行商人に並ばない。
export const ITEMS = {
  yakusou: { name: 'やくそう', price: 20, hp: 40 },
  kanpan: { name: '差し入れの乾パン', price: 60, hpAll: 30 },
  mizu: { name: '魔力の湧き水', price: 50, mp: 15 },
  kitsuke: { name: '気つけの鈴', price: 120, rev: 0.3 },
  dokukeshi: { name: 'どくけし草', price: 15, cure: true },
  nemuke: { name: '眠気ざましの実', price: 40, heat: 15, zz: -30, open: 'mori' },
};
