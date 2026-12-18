// 下層のトロッコ(CH2_3 §9.6)。切りかえ S1〜S3(0/1)で、本線の行き先が 4 か所のどれかに決まる。DOM を知らない。
//   S1=0: S3=0 → A(水没区画の祭壇) / S3=1 → B(中央の部屋)      S1=1: S2=0 → C(東の通路) / S2=1 → D(大空洞の前)
// 切りかえの行き先 4 + 始発(避難所)。cart=トロッコの位置、land=降りる(着く)マス
export const CART_STOPS = {
  P0: { cart: [35, 44], land: [34, 44], name: '避難所の乗り場' },
  A: { cart: [24, 26], land: [23, 26], name: '水没区画の祭壇' },
  B: { cart: [36, 28], land: [37, 28], name: '中央の部屋' },
  C: { cart: [52, 21], land: [53, 21], name: '東の通路' },
  D: { cart: [36, 8], land: [35, 8], name: '大空洞の前' },
};

export const railDest = r => (r && r.S1) ? (r.S2 ? 'D' : 'C') : (r && r.S3) ? 'B' : 'A';
// トロッコに乗る:乗り場 stop から降りるマス [x, y]。始発(P0)は切りかえで決まる。ほかの乗り場からは必ず避難所(P0)へ戻る
export const rideTo = (stop, r) => CART_STOPS[stop === 'P0' ? railDest(r) : 'P0'].land;
export const LOOP_LAND = (M, loop) => M.loopLand[loop];
