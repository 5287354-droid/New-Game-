// 音のアダプター。ゲームは音をすべてここ経由で鳴らす(音響班の src/audio/audio.js)。
// 読みこめないとき(古いブラウザ・テスト)は何もしない関数になる。
let A = null;
export async function initSound() {
  try { A = await import('../audio/audio.js'); A.initAudio({ target: window }); }
  catch (e) { console.warn('音なし:', e.message); A = null; }
  return !!A;
}
const safe = (fn) => (...a) => { try { return A ? fn(...a) : undefined; } catch (e) { return undefined; } };
export const bgm = safe((name, o) => A.playBgm(name, o));
export const sfx = safe((name, o) => A.sfx(name, o));
export const jingle = safe((name, o) => A.jingle(name, o));
export const setLevels = safe(({ bgm: b, se }) => { if (b != null) A.setBgmLevel(b); if (se != null) A.setSeLevel(se); });
export const getLevels = () => { try { return A ? A.getLevels() : { bgm: 3, se: 3 }; } catch { return { bgm: 3, se: 3 }; } };
// 拍の番号(振り子)。音がなくても 120 BPM の時計
const t0 = performance.now();
export function beatNo() {
  try { if (A) return Math.floor(A.beat().beats); } catch { /* なし */ }
  return Math.floor((performance.now() - t0) / 500);
}
// UI の効果音の名前 → 音響班の名前
const UI_SFX = { cursor: 'cursor', ok: 'ok', cancel: 'cancel', open: 'ok', close: 'cancel', snap: 'place', cut: 'cursor', slide: 'cursor', pop: 'ok', coin: 'buy', type: null, hit: 'hit', crit: 'hitWeak', heal: 'heal', miss: 'miss', fanfare: 'victory' };
export function uiSfx(name, opt) { const n = UI_SFX[name]; if (n) sfx(n, opt); }
// 拍(小数)。描画の振り子のゆれに使う
export function beatFloat() {
  try { if (A) return A.beat().beats; } catch { /* なし */ }
  return (performance.now() - t0) / 500;
}
