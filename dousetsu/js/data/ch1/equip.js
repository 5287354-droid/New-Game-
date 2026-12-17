// 第1章の装備(§8.3)。武器 w / 防具 a / 飾り x。stat は能力値への足し引き(hp mp atk mag def spd ei)、clip は「切り抜かれる確率」の倍率。
// 数値は控えめ:Lv1 の攻 12 に対し +2〜+5、守 8 に対し +2〜+5(BALANCE.md の線を崩さない)。
export const EQUIP = {
  kibou:   { name: '木の棒', slot: 'w', price: 80, stat: { atk: 2 }, text: '軽い。ないよりまし' },
  tantou:  { name: '鉄の短剣', slot: 'w', price: 220, stat: { atk: 4, spd: 1 }, text: '映える、ほどではない' },
  hoshizue:{ name: '星くずの杖', slot: 'w', price: 320, stat: { atk: 2, mag: 4, mp: 4 }, text: '魔法寄り。ピコ向き', open: 'mori' },
  fuku:    { name: '旅の服', slot: 'a', price: 90, stat: { def: 2, hp: 5 }, text: '洗いたて' },
  kawa:    { name: '革の胴着', slot: 'a', price: 240, stat: { def: 4, hp: 10 }, text: 'ほどよく硬い' },
  kusari:  { name: '鎖かたびら', slot: 'a', price: 400, stat: { def: 5, hp: 14, spd: -1 }, text: '重いぶん安心', open: 'mori' },
  medatsu: { name: '目立つマント', slot: 'x', price: 150, stat: { ei: 8, def: -2 }, text: '映えるが、守りは薄い' },
  jimi:    { name: '地味な外套', slot: 'x', price: 150, stat: { ei: -5 }, clip: 0.8, text: '切り抜かれにくい' },
  omamori: { name: '同接のお守り', slot: 'x', price: 180, stat: { spd: 2, mp: 6 }, text: '見守られている気がする' },
};
