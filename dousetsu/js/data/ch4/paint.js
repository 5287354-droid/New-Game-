// 第4章の地面の手続き描画(外部の絵は使わない)。bakeDesert … 地図の焼きこみ(動かないもの)/ paintCh4 … 毎フレーム(流砂の矢印・扉・橋・水位・陣の縁・蜃気楼・キラの点)。
// 画面は駅の案内サイン調:太い線・影や光のにじみなし。陣の縁は ユウ=赤 / キラ=生成り(#e8dcb0)、太線 2px。
import { G } from '../../mapkit.js';
import { sandOpen } from './sand.js';
const T = 16;
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const YU_RED = '#e0394c', KIRA_CREAM = '#e8dcb0';
const sandBase = (c, x, y) => { const X = x * T, Y = y * T, r = hash(x, y), q = hash(y + 7, x + 3); c.fillStyle = r < 0.5 ? '#d9bb7b' : '#dfc487'; c.fillRect(X, Y, T, T); c.fillStyle = '#c4a468'; c.fillRect(X + Math.floor(r * 12), Y + Math.floor(q * 12), 3, 1); c.fillRect(X + Math.floor(q * 11) + 2, Y + Math.floor(r * 11) + 3, 2, 1); c.fillStyle = '#ecd9a4'; c.fillRect(X + Math.floor(q * 13), Y + Math.floor(r * 13), 2, 1); };
const stone = (c, x, y, hi) => { const X = x * T, Y = y * T, r = hash(x, y); c.fillStyle = r < 0.5 ? '#8a8576' : '#928d7e'; c.fillRect(X, Y, T, T); c.fillStyle = '#6d695d'; c.fillRect(X, Y + 7, T, 1); c.fillRect(X + (r < 0.5 ? 7 : 4), Y, 1, 8); c.fillRect(X + (r < 0.5 ? 3 : 11), Y + 8, 1, 8); if (hi) { c.fillStyle = '#a49e8d'; c.fillRect(X, Y, T, 1); } };
export function bakeDesert(c, M, t, x, y, put) {
  void put; const X = x * T, Y = y * T, r = hash(x, y), isW = (a, b) => !M.inb(a, b) || M.g[M.i(a, b)] === G.RWALL;
  switch (t) {
    case G.SAND: case G.MIRAGE: case G.SGATE: case G.SBRIDGE: case G.SANDLV: sandBase(c, x, y); break;
    case G.DUNE: {   // 砂丘の崖:暗い砂の帯に明るい稜線
      c.fillStyle = '#b48f55'; c.fillRect(X, Y, T, T); c.fillStyle = '#8e6f3f'; c.fillRect(X, Y + 9, T, 7); c.fillStyle = '#e8cf94'; c.fillRect(X, Y, T, 2); c.fillStyle = '#9d7b48'; c.fillRect(X + Math.floor(r * 9), Y + 5, 5, 1); break;
    }
    case G.QSAND: { sandBase(c, x, y); c.fillStyle = 'rgba(120,88,40,0.28)'; c.fillRect(X, Y, T, T); break; }
    case G.RFLOOR: case G.JIN: stone(c, x, y, !isW(x, y - 1) && false); break;
    case G.RWALL: {   // 遺跡の壁:暗い石。南が床なら正面の面を明るく
      c.fillStyle = r < 0.5 ? '#2c2a25' : '#302e28'; c.fillRect(X, Y, T, T); c.fillStyle = '#3c3a33'; c.fillRect(X + 2, Y + 3, 5, 2); c.fillRect(X + 9, Y + 10, 5, 2);
      if (!isW(x, y + 1)) { c.fillStyle = '#5b574c'; c.fillRect(X, Y + 7, T, 9); c.fillStyle = '#7a7567'; c.fillRect(X, Y + 7, T, 1); c.fillStyle = '#46433a'; c.fillRect(X + 3, Y + 11, 4, 1); c.fillRect(X + 10, Y + 13, 4, 1); }
      if (!isW(x, y - 1)) { c.fillStyle = '#4a473e'; c.fillRect(X, Y, T, 1); }
      break;
    }
  }
  if (t === G.JIN) { c.fillStyle = '#c8b27a'; c.fillRect(X + 3, Y + 3, 10, 10); c.fillStyle = '#6d695d'; c.fillRect(X + 4, Y + 4, 8, 8); c.fillStyle = '#c8b27a'; c.fillRect(X + 7, Y + 5, 2, 6); c.fillRect(X + 5, Y + 7, 6, 2); }
}
// 毎フレーム:地図 M の上に、いまの状態を重ねる。ctx は地図座標(カメラ移動ずみ)
export function paintCh4(ctx, g, M, px, py, t) {
  const sv = g.save, r = g._race, sand = (sv.ch4 && sv.ch4.sand) || {}, open = sandOpen(sand);
  // 蜃気楼(砂の海):近づくまでは水に見える(影を落とさない)。近づくと砂に戻る
  if (M.mirage) for (const [x, y] of M.mirage) if (Math.hypot(x - px, y - py) > 4.5) { const X = x * T, Y = y * T; ctx.fillStyle = '#3f7fb0'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = '#6fb3d8'; ctx.fillRect(X, Y + 4 + Math.floor(Math.sin(t * 2 + x) * 1.5), T, 2); ctx.fillRect(X + 4, Y + 11, 8, 1); }
  const vis = (a, b) => true; void vis;
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const k = M.i(x, y), tt = M.g[k]; if (tt < G.QSAND || tt > G.SANDLV || tt === G.RFLOOR || tt === G.RWALL || tt === G.MIRAGE || tt === G.DUNE) { if (tt !== G.JIN) continue; }
    const X = x * T, Y = y * T;
    if (tt === G.QSAND) {   // 流れの向きの矢じり(砂の色の濃淡。流れて見えるよう 1 マスずつずらす)
      const f = (M.flow || {})[x + ',' + y], o = Math.floor(t * 4) % T; ctx.fillStyle = '#9d7b48';
      if (f === 'l' || f === 'r') { const d = f === 'l' ? -1 : 1, cx = (((X + (d > 0 ? o : T - o)) % T) + T) % T; ctx.fillRect(X + cx, Y + 7, 3, 2); ctx.fillRect(X + cx + d * -1, Y + 6, 1, 4); }
      else { const cy = (o % T); ctx.fillRect(X + 7, Y + cy, 2, 3); ctx.fillRect(X + 6, Y + cy - 1, 4, 1); }
    } else if (tt === G.SBRIDGE) {
      const on = r && r.bridge > 0; if (on) { ctx.fillStyle = '#8a6a43'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = '#6a4f2f'; for (const o of [0, 5, 10, 15]) ctx.fillRect(X + o, Y, 1, T); }
      else { ctx.fillStyle = '#2a2824'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = '#0c0b09'; ctx.fillRect(X + 2, Y + 2, 12, 12); }   // 橋が出ていないあいだは、砂の落ちる穴
    } else if (tt === G.SGATE) {
      const on = r && r.gates && r.gates[M.sgate[x + ',' + y]]; if (!on) { ctx.fillStyle = '#4d4a42'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = '#8c8777'; ctx.fillRect(X, Y, T, 2); ctx.fillRect(X + 7, Y, 2, T); ctx.fillStyle = '#c8b27a'; ctx.fillRect(X + 6, Y + 6, 4, 4); }
    } else if (tt === G.SANDLV) {
      const z = M.sandlv[x + ',' + y], ok = open[z]; if (!ok) { ctx.fillStyle = '#d9bb7b'; ctx.fillRect(X, Y, T, T); ctx.fillStyle = '#b48f55'; ctx.fillRect(X, Y, T, 6); ctx.fillStyle = '#8e6f3f'; ctx.fillRect(X, Y + 6, T, 1); ctx.fillRect(X + 4, Y + 11, 8, 1); }
      else { ctx.fillStyle = 'rgba(120,88,40,0.18)'; ctx.fillRect(X, Y + 12, T, 4); }
    } else if (tt === G.JIN) {
      const own = r && r.jin && r.jin[M.jinAt[x + ',' + y]];
      if (own === 'mirage') { ctx.fillStyle = '#8a8576'; ctx.fillRect(X, Y, T, T); continue; }
      if (own === 'yu' || own === 'kira') { ctx.fillStyle = own === 'yu' ? YU_RED : KIRA_CREAM; ctx.fillRect(X, Y, T, 2); ctx.fillRect(X, Y + T - 2, T, 2); ctx.fillRect(X, Y, 2, T); ctx.fillRect(X + T - 2, Y, 2, T); }
    }
  }
  // キラの位置(生成りの 4px の四角。点滅しない)
  if (r && r.kindR === 'race' && r.path && M.id === 'iseki_ue') { const c = r.path[Math.min(r.path.length - 1, Math.floor(r.kira))]; if (c) { ctx.fillStyle = '#000'; ctx.fillRect(c[0] * T + 5, c[1] * T + 5, 6, 6); ctx.fillStyle = KIRA_CREAM; ctx.fillRect(c[0] * T + 6, c[1] * T + 6, 4, 4); } }
}
