// 歌枠(CH5 §7)の純粋な関数。DOM を知らない。輪を出すのは ui.js、拍は audio.js、威力への反映は battle.js の roundSteps。
//   judge(dtMs, opts) → 'perfect' | 'good' | 'miss'
//     opts: { band(塔の時間帯), auto(おまかせ), hamoru(0〜1 の乱数。モデのハモるがいるとき), mic(月のマイク), wide(幅の倍率。ハモるのタップ) }
//   streak(state, r) → state(完璧 5 連続で サビ = chorus)
export const PERFECT_MS = { base: 80, shinya: 90, ushi: 90, ake: 70 };
export const GOOD_MS = 160;
export const MUL = { perfect: 1.15, good: 1.0, miss: 0.9 };
export const CHORUS = 5, HEAT = 4;                    // サビまでの完璧の数・完璧 1 回の熱量
export const JOIN = { perfect: 10, good: 40 };        // ハモるの加入:完璧 10 回(おまかせの人は、良でも通算 40 回で来る)
export const WORD = { perfect: '完璧', good: '良', miss: '外し' };
const widthOf = o => (o.mic ? 1.1 : 1) * (o.wide || 1);
export const perfectMs = (o = {}) => (PERFECT_MS[o.band] || PERFECT_MS.base) * widthOf(o);
export const goodMs = (o = {}) => GOOD_MS * widthOf(o);
export function judge(dtMs, o = {}) {
  const up = o.hamoru != null && o.hamoru < 0.3;      // ハモる(モデ):良の 30% を完璧扱い
  if (o.auto) return up ? 'perfect' : 'good';         // 設定「タイミングはおまかせ」:いつも「良」(ハモるがいれば、たまに完璧)
  const d = Math.abs(dtMs);
  if (d <= perfectMs(o)) return 'perfect';
  if (d <= goodMs(o)) return up ? 'perfect' : 'good';
  return 'miss';
}
export function streak(st, r) {
  const s = { n: (st && st.n) || 0, chorus: false };
  if (r === 'perfect') { s.n++; if (s.n >= CHORUS) { s.chorus = true; s.n = 0; } } else s.n = 0;
  return s;
}
// この配信は歌枠か(企画の型「歌枠」/塔の「耐久+歌枠」/カラオケの機械で切りかえた)
export const songLive = L => !!(L && (L.songOn || (L.type && (L.type.id === 'song' || L.type.song))));
// 輪が出る行動(味方の攻撃・スキル・祈り銭技・てぇてぇ・なぎ払い)
export const RING_CMDS = new Set(['attack', 'skill', 'sweep', 'prayer', 'tete']);
export const newTally = () => ({ n: 0, combo: 0, max: 0, perfect: 0, good: 0, miss: 0, chorus: 0, st: { n: 0 } });
// 1 回の判定を数える。返り値 { r, combo, dots(サビまでの点 0〜5), chorus }。combo は「外し」でだけ切れる
export function tally(t, r) {
  t.n++; t[r]++; t.combo = r === 'miss' ? 0 : t.combo + 1; t.max = Math.max(t.max, t.combo);
  t.st = streak(t.st, r); if (t.st.chorus) t.chorus++;
  return { r, combo: t.combo, dots: t.st.chorus ? CHORUS : t.st.n, chorus: t.st.chorus };
}
// 1 曲ぶんの出来(0〜1)と評価(カラオケの機械)
export function songScore(t) { const s = t.n ? (t.perfect + t.good * 0.6) / t.n : 0; return { s, rank: s >= 0.9 ? 'アンコール!' : s >= 0.7 ? '大合唱' : s >= 0.45 ? 'いい歌' : '味がある' }; }
