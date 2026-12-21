// 歌枠(CH5 §7)の純粋な関数。DOM を知らない。縮む輪の UI・戦闘の行動の瞬間との結びつきは未実装(申し送り)。
//   judge(dtMs, opts) → 'perfect' | 'good' | 'miss'    opts: { band, auto, hamoru(0〜1 の乱数で渡す), mic(月のマイク) }
//   streak(state, r) → state(完璧 5 連続で サビ = chorus)
export const PERFECT_MS = { base: 80, shinya: 90, ushi: 90, ake: 70 };
export const GOOD_MS = 160;
export const MUL = { perfect: 1.15, good: 1.0, miss: 0.9 };
export function judge(dtMs, o = {}) {
  if (o.auto) return 'good';                         // 設定「タイミングはおまかせ」:常に「良」
  const d = Math.abs(dtMs), mic = o.mic ? 1.1 : 1, pw = (PERFECT_MS[o.band] || PERFECT_MS.base) * mic, gw = GOOD_MS * mic;
  if (d <= pw) return 'perfect';
  if (d <= gw) return o.hamoru != null && o.hamoru < 0.3 ? 'perfect' : 'good';   // ハモる(モデ):良の 30% を完璧扱い
  return 'miss';
}
export function streak(st, r) {
  const s = { n: (st && st.n) || 0, chorus: false };
  if (r === 'perfect') { s.n++; if (s.n >= 5) { s.chorus = true; s.n = 0; } } else s.n = 0;
  return s;
}
