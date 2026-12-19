// 深部の砂の水位(CH4 §3.5)。3 本の砂時計の柱 P1〜P3(0/1)= 8 通りで、区画 A・B・C のどれが歩けるかが決まる。DOM を知らない。
//   A … 柱 P1 が 0 のとき歩ける / B … P1 が 1 のとき歩ける(A と B は、どちらも「入口の広間 → 中の間」へつながる。いつもどちらかが開く)
//   C … P2 と P3 がちがうとき歩ける(壁画の間の道。寄り道)
export const sandOpen = s => { const P1 = s && s.P1 ? 1 : 0, P2 = s && s.P2 ? 1 : 0, P3 = s && s.P3 ? 1 : 0; return { A: !P1, B: !!P1, C: P2 !== P3 }; };
// 水位の見た目の段(1〜3):A=1+P1 のように、柱を倒すほど高い
export const levelOf = (s, zone) => { const P1 = s && s.P1 ? 1 : 0, P2 = s && s.P2 ? 1 : 0, P3 = s && s.P3 ? 1 : 0; return zone === 'A' ? 1 + P1 : zone === 'B' ? 3 - P1 : 1 + (P2 ^ P3) * 2; };
export const SAND_STATES = (() => { const out = []; for (let c = 0; c < 8; c++) out.push({ P1: c & 1, P2: (c >> 1) & 1, P3: (c >> 2) & 1 }); return out; })();
export const ZONE_NAME = { A: '区画 A', B: '区画 B', C: '区画 C(壁画の間の道)' };
