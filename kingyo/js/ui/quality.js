// 画質の自動調整。実機の速さは読めないので、スマホは「中」から始める。夜の画面だけで測る。
//  上げる: 中で 5 秒続けて 57fps 以上なら「高」へ。上げて 50 を切ったら戻して、その夜はもう上げない
//  下げる: 3 秒の区切りで 2 回続けて 50fps を切ったら 1 段。30fps で安定している端末は中で止める
//  切りかえは場替わりの波の瞬間だけ(wave)。引っかかりを見せない
export const LEVELS = ['high', 'mid', 'low'];

export function createAutoQuality(apply, { phone = false } = {}) {
  let level = 0, want = null, noUp = false;
  let skip = 0, t = 0, n = 0, at30 = 0, slow = 0, ut = 0, un = 0, fast = 0;
  const clear = () => { t = n = at30 = slow = ut = un = fast = 0; };
  const go = (k) => { level = k; want = null; clear(); apply(LEVELS[k]); };
  return {
    get level() { return LEVELS[level]; },
    get pending() { return want === null ? null : LEVELS[want]; },
    /** 自動のはじめの段 */
    get initial() { return phone ? 'mid' : 'high'; },
    set(name) { go(LEVELS.indexOf(name)); },
    /** 夜のはじめ。スマホは中から、それ以外は 1 段上げて試す */
    night() { noUp = false; skip = 1.5; go(phone ? 1 : Math.max(0, level - 1)); },
    /** 場替わりの波の瞬間 */
    wave() { if (want !== null) { skip = 1; go(want); } },
    /** 毎フレーム。playing は夜の画面で遊んでいる時だけ true */
    frame(real, playing) {
      if (!playing) { clear(); return; }
      if (real > 0.5) return;                  // 引っかかり 1 回は数えない
      if (skip > 0) { skip -= real; return; }
      t += real; n++; ut += real; un++;
      if (Math.abs(real - 1 / 30) < 0.006) at30++;
      if (ut >= 1) {                           // 上げる見立ては 1 秒きざみ
        fast = un / ut >= 57 ? fast + 1 : 0;
        ut = un = 0;
        if (fast >= 5 && level === 1 && !noUp && want === null) want = 0;
      }
      if (t < 3) return;
      const low = n / t < 50, steady30 = at30 / n > 0.85;
      slow = low ? slow + 1 : 0;
      t = n = at30 = 0;
      if (low && want !== null && want < level) want = null;   // 上げる前に遅くなったら取りやめ
      if (slow >= 2 && level < (steady30 ? 1 : 2)) {
        if (level === 0) noUp = true;
        want = level + 1;
      }
    },
  };
}
