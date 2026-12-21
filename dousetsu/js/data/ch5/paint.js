// 第5章の地面の描画(手続き。素材は塔の床・壁の色の組を M.paint で変える)。bakeTower = 床焼き込み / paintCh5 = 状態で変わるマスの上塗り。画面は「駅の案内サイン調」:影・にじみなし。
import { G } from '../../mapkit.js';
import { cellBlocked5, stOf5 } from './dyn.js';

const T = 16, ACC = '#71ddee';
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const isWall = (M, x, y) => !M.inb(x, y) || M.g[M.i(x, y)] === G.TWALL;

export function bakeTower(c, M, t, x, y, put) {
  void put;
  const X = x * T, Y = y * T, r = hash(x, y), pf = (M.paint && M.paint.fl) || '#3b3a4a', pw = (M.paint && M.paint.wl) || '#1b1c26';
  const floor = () => { c.fillStyle = pf; c.fillRect(X, Y, T, T); c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(X, Y, T, 1); c.fillRect(X, Y, 1, T); c.fillStyle = 'rgba(0,0,0,0.25)'; if (r < 0.3) c.fillRect(X + 3 + Math.floor(r * 30), Y + 5, 3, 1); };
  if (t === G.TWALL) {
    c.fillStyle = pw; c.fillRect(X, Y, T, T);
    if (!isWall(M, x, y + 1)) { c.fillStyle = '#4b4f63'; c.fillRect(X, Y + 8, T, 8); c.fillStyle = '#6a6f88'; c.fillRect(X, Y + 8, T, 1); c.fillStyle = '#383b4c'; c.fillRect(X + 3, Y + 12, 4, 1); c.fillRect(X + 10, Y + 14, 4, 1); }
    if (!isWall(M, x, y - 1)) { c.fillStyle = '#5a5f78'; c.fillRect(X, Y, T, 1); }
    return;
  }
  if (t === G.ROOF) { c.fillStyle = r < 0.5 ? '#434a58' : '#3d4452'; c.fillRect(X, Y, T, T); c.fillStyle = '#586071'; c.fillRect(X, Y + 7, T, 1); c.fillRect(X + (y % 2 ? 4 : 11), Y, 1, 7); c.fillRect(X + (y % 2 ? 11 : 4), Y + 8, 1, 8); return; }
  if (t === G.DREAMF) { c.fillStyle = '#7d86b5'; c.fillRect(X, Y, T, T); c.fillStyle = '#a9b2de'; c.fillRect(X + 2 + Math.floor(r * 8), Y + 3, 5, 2); c.fillRect(X + 6, Y + 10, 6, 2); return; }
  if (t === G.REALF) { c.fillStyle = '#4d4338'; c.fillRect(X, Y, T, T); c.fillStyle = '#5f5446'; c.fillRect(X, Y, T, 1); c.fillRect(X, Y, 1, T); return; }
  if (t === G.MOONF) { c.fillStyle = '#6aa8c8'; c.fillRect(X, Y, T, T); c.fillStyle = '#b9e6f6'; c.fillRect(X + 2, Y + 4 + Math.floor(r * 6), 5, 1); c.fillRect(X + 8, Y + 10, 5, 1); return; }
  floor();
  if (t === G.STAIRUP || t === G.STAIRDN) {
    // 逆さの階では、見た目だけ入れかわる(本物の上りは「下り」の絵、着く所と偽物は「上り」の絵)
    let up = t === G.STAIRUP; if (M.reverse) up = t === G.STAIRDN || !!(M.fake && x === M.fake.x && y === M.fake.y);
    c.fillStyle = up ? '#dfe6f2' : '#222638'; c.fillRect(X + 1, Y + 1, 14, 14); c.fillStyle = up ? '#aab3c8' : '#3a3f58'; for (let i = 0; i < 4; i++) c.fillRect(X + 1, Y + 2 + i * 4, 14, 1);
    c.fillStyle = up ? '#14161f' : ACC; c.beginPath(); if (up) { c.moveTo(X + 8, Y + 3); c.lineTo(X + 13, Y + 10); c.lineTo(X + 3, Y + 10); } else { c.moveTo(X + 8, Y + 13); c.lineTo(X + 13, Y + 6); c.lineTo(X + 3, Y + 6); } c.fill(); return;
  }
  if (t === G.ESTAIR) { c.fillStyle = '#c4452e'; c.fillRect(X + 2, Y + 1, 12, 14); c.fillStyle = '#f2f2f2'; c.fillRect(X + 4, Y + 6, 8, 2); c.fillRect(X + 9, Y + 4, 2, 6); c.fillRect(X + 10, Y + 5, 2, 4); return; }
  if (t === G.PIT) { c.fillStyle = '#12141c'; c.fillRect(X + 1, Y + 1, 14, 14); c.fillStyle = '#05060a'; c.fillRect(X + 3, Y + 3, 10, 10); return; }
  if (t === G.BELT) {
    const f = M.flow[x + ',' + y]; c.fillStyle = '#1f3a46'; c.fillRect(X, Y, T, T); c.fillStyle = ACC;
    const dx = f === 'r' ? 1 : f === 'l' ? -1 : 0, dy = f === 'd' ? 1 : f === 'u' ? -1 : 0;
    for (const o of [3, 10]) { const cx = X + 8 + dx * (o - 7) * 0 + (dx ? (o - 7) : 0), cy = Y + 8 + (dy ? (o - 7) : 0); c.fillRect(cx - (dx ? 0 : 3), cy - (dy ? 0 : 3), dx ? 2 : 6, dy ? 2 : 6); c.fillRect(cx + dx * 2 - (dx ? 0 : 2), cy + dy * 2 - (dy ? 0 : 2), dx ? 2 : 4, dy ? 2 : 4); }
    return;
  }
  if (t === G.KDOOR) { c.fillStyle = '#7a5a22'; c.fillRect(X + 1, Y + 1, 14, 14); c.fillStyle = '#e0b341'; c.fillRect(X + 7, Y + 6, 2, 4); return; }
  if (t === G.TDOOR) { c.fillStyle = '#2a3a52'; c.fillRect(X + 1, Y + 1, 14, 14); c.fillStyle = ACC; c.fillRect(X + 7, Y + 4, 2, 6); c.fillRect(X + 7, Y + 9, 4, 1); return; }
  if (t === G.HAND) { c.fillStyle = '#c9b27a'; c.fillRect(X, Y + 3, T, 10); c.fillStyle = '#6b5a33'; c.fillRect(X, Y + 3, T, 1); c.fillRect(X, Y + 12, T, 1); return; }
}

// 状態で変わるマス(扉・針の橋・月光の床・夢と現の床)の「いま通れるか」を上から重ねる
export function paintCh5(ctx, g, M) {
  if (!M.dyn5) { M.dyn5 = []; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const t = M.g[M.i(x, y)]; if (t === G.KDOOR || t === G.TDOOR || t === G.HAND || t === G.MOONF || t === G.DREAMF || t === G.REALF) M.dyn5.push([x, y, t]); } }
  if (!M.dyn5.length) return; const st = stOf5(g);
  for (const [x, y, t] of M.dyn5) {
    if (!cellBlocked5(M, st, x, y)) continue;
    const X = x * T, Y = y * T;
    if (t === G.KDOOR) { ctx.fillStyle = '#5a3f14'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = '#e0b341'; ctx.fillRect(X + 6, Y + 5, 4, 6); ctx.fillStyle = '#2a1c08'; ctx.fillRect(X + 7, Y + 7, 2, 2); }
    else if (t === G.TDOOR) { ctx.fillStyle = '#1a2436'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = ACC; ctx.fillRect(X + 3, Y + 3, 10, 10); ctx.fillStyle = '#1a2436'; ctx.fillRect(X + 5, Y + 5, 6, 6); ctx.fillStyle = ACC; ctx.fillRect(X + 7, Y + 6, 2, 3); ctx.fillRect(X + 7, Y + 8, 3, 1); }
    else if (t === G.HAND) { ctx.fillStyle = '#0b0c12'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = '#23252f'; ctx.fillRect(X, Y + 7, T, 2); }
    else if (t === G.MOONF) { ctx.fillStyle = '#10161f'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = '#1f2c3a'; ctx.fillRect(X + 3, Y + 5, 4, 1); ctx.fillRect(X + 9, Y + 10, 4, 1); }
    else { ctx.fillStyle = t === G.DREAMF ? 'rgba(10,12,24,0.9)' : 'rgba(8,8,10,0.85)'; ctx.fillRect(X, Y, T, T); }
  }
}
