// 屋台通りの品書き(設計 33〜36 章)。値段と強さはここ
export const ITEMS = {
  esa: { name: '撒き餌', price: 40, dur: 12, r: 6 },
  nioi: { name: '香り餌', price: 30, dur: 1, value: 30 },        // 呼んだ子の銭
  yobi: { name: '呼び鈴', price: 30, dur: 1, n: 3, stay: 20, value: 20 },
  hanabi: { name: '花火玉', price: 45, dur: 12, mult: 4 },
  dekapoi: { name: '特大ポイ', price: 35, dur: null, r: 2, mult: 3 },
};
export const BAG = 2;                       // 懐に入る数
export const POIS = {
  momo: { name: '桃', price: 0, perk: 'なし' },
  take: { name: '青竹', price: 200, perk: '紙の傷みが少ない', wear: 0.7 },
  ai: { name: '藍染', price: 350, perk: '水ぬれがおそい', wet: 0.6 },
  suzu: { name: '鈴', price: 500, perk: '後ろから続けて取ると銭 +1', chain: 1 },
  hotaru: { name: '蛍', price: 600, perk: '小さい子の銭が 3 倍', small: 3 },
  oban: { name: '大判', price: 800, perk: 'ひとまわり大きい。紙代 +1', r: 1.15, cost: 1 },
  kitsune: { name: '狐', price: 1000, perk: '魚が気づきにくい', sneak: 0.7 },
  niji: { name: '虹', price: 1200, perk: '5 回取るごとに、その回の銭が 2 倍', every: 5 },
};
export const SUMIKA = {
  hachi: { name: '鉢', price: 0, cap: 8, grow: 0.065 },
  oobachi: { name: '大鉢', price: 300, cap: 14, grow: 0.075 },
  ike: { name: '庭の池', price: 1200, cap: 24, grow: 0.085 },
};
export const FOOD = { price: 3, max: 1.7 };                 // 育つ刻みは SUMIKA の grow(一夜に 1 回)
export const NEST = { price: 60, need: 1.25, child: 0.6 };  // 生まれた子は稚魚の姿(0.75 未満)
export const GARA = {                        // 並びは珍しさの順
  sakura: { name: '桜', hint: '赤い子と、白い子で' },
  sumie: { name: '墨絵', hint: '黒い子と、白い子で' },
  kinran: { name: '金襴', hint: '赤い子と、黒い子で' },
  yozora: { name: '夜空', hint: '黒い子と、灯りの子で' },
  garasu: { name: '硝子', hint: '桜の子と、墨絵の子で' },
  niji: { name: '虹', hint: '硝子の子と、夜空の子で' },
};
export const KIFU_STEPS = [100, 300, 700, 1400, 2400, 3800];
