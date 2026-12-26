// 画面だけの覚え書き(core の保存とは別の鍵)
const KEY = 'kingyo.ui';
const DEF = { seat: 0, set: 'natsu', volume: 0.8, lefty: false, quality: 'auto', moonHint: false };
export function loadPrefs() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const p = { ...DEF, ...raw };
  if (![0, 1, 2, 3].includes(p.seat)) p.seat = 0;
  if (!['auto', 'high', 'mid', 'low'].includes(p.quality)) p.quality = 'auto';
  if (!(p.volume >= 0 && p.volume <= 1)) p.volume = 0.8;
  return p;
}
export function savePrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} }
export function clearPrefs() { try { localStorage.removeItem(KEY); } catch {} }
