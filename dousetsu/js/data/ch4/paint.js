// 第4章の「動く地面」。動かない地面は scenery.js が焼きこむ。素材は Ninja Adventure。paintCh4 … 毎フレーム(流砂の矢印・扉・橋・水位・陣の縁・蜃気楼・キラの点)。
// 画面は駅の案内サイン調:太い線・影や光のにじみなし。陣の縁は ユウ=赤 / キラ=生成り(#e8dcb0)、太線 2px。
import { G } from '../../mapkit.js';
import { sandOpen } from './sand.js';
import { img, ready } from '../../assets.js';
import { SHEETS, AUTO } from '../atlas.js';
import { blob, fadedJin } from '../scenery.js';
const T = 16;
export const YU_RED = '#e0394c', KIRA_CREAM = '#e8dcb0';
const tile = (c, sh, sx, sy, x, y) => { if (ready(SHEETS[sh])) c.drawImage(img(SHEETS[sh]), sx * T, sy * T, T, T, x * T, y * T, T, T); };
// 流砂のかたまり(四角)。うずの絵を並べて流すのに使う
function sandRects(M) {
  if (M._qs) return M._qs; const q = (x, y) => M.inb(x, y) && M.g[M.i(x, y)] === G.QSAND, done = new Set(), out = [];
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { if (!q(x, y) || done.has(M.i(x, y))) continue; let w = 1, h = 1; while (q(x + w, y)) w++; const row = j => { for (let i = 0; i < w; i++) if (!q(x + i, y + j)) return false; return true; }; while (row(h)) h++; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) done.add(M.i(x + i, y + j)); out.push([x, y, w, h, (M.flow || {})[x + ',' + y]]); }
  return (M._qs = out);
}
// 流砂:パックのうず(QuickSand)が、流される向きへ動く。矢じりも同じ向き
function paintQuick(ctx, M, t) {
  for (const [x, y, w, h, f] of sandRects(M)) {
    const S = 2 * T, d = f === 'l' || f === 'u' ? -1 : 1, ver = f === 'd' || f === 'u', o = ((Math.floor(t * 14) * d) % S + S) % S, k = Math.floor(t * 8) % 8;
    ctx.save(); ctx.beginPath(); ctx.rect(x * T, y * T, w * T, h * T); ctx.clip();
    if (ready(SHEETS.qsand)) for (let b = ver ? -S + o : 0; b < h * T; b += S) for (let a = ver ? 0 : -S + o; a < w * T; a += S) ctx.drawImage(img(SHEETS.qsand), k * S, 0, S, S, x * T + a, y * T + b, S, S);
    ctx.fillStyle = '#965340';
    const L = (ver ? h : w) * T, o2 = ((Math.floor(t * 28) * d) % 48 + 48) % 48, mid = Math.floor((ver ? x + w / 2 : y + h / 2) * T);
    for (let a = o2 - 48; a < L; a += 48) for (let i = 0; i < 5; i++) for (const sg of [-1, 1]) { const u = (ver ? y : x) * T + a - d * i, v = mid + sg * i; if (ver) ctx.fillRect(v - 1, u, 2, 3); else ctx.fillRect(u, v - 1, 3, 2); }
    ctx.restore();
  }
}
// 毎フレーム:地図 M の上に、いまの状態を重ねる。ctx は地図座標(カメラ移動ずみ)
export function paintCh4(ctx, g, M, px, py, t) {
  const sv = g.save, r = g._race, sand = (sv.ch4 && sv.ch4.sand) || {}, open = sandOpen(sand);
  // 蜃気楼(砂の海):近づくまでは水に見える(影を落とさない)。近づくと砂に戻る
  if (M.mirage) { const mir = M._mir || (M._mir = new Set(M.mirage.map(c => c + ''))); for (const [x, y] of M.mirage) if (Math.hypot(x - px, y - py) > 4.5) { const [a, b] = blob((dx, dy) => mir.has((x + dx) + ',' + (y + dy)), AUTO.waterSand); tile(ctx, 'water', a, b, x, y); if ((x * 7 + y * 3 + Math.floor(t * 1.5)) % 9 === 0) tile(ctx, 'water', 11, 2, x, y); } }
  paintQuick(ctx, M, t);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const k = M.i(x, y), tt = M.g[k]; if (tt < G.JIN || tt > G.SANDLV || tt === G.MIRAGE) continue;
    const X = x * T, Y = y * T;
    if (tt === G.SBRIDGE) {   // 出ている:板の橋 / 出ていない:底の見えない穴
      const on = r && r.bridge > 0; const [a, b] = blob((dx, dy) => M.gt(x + dx, y + dy) === G.SBRIDGE, AUTO.void); tile(ctx, 'hole', a, b, x, y); if (on) tile(ctx, 'water', 5, 13, x, y);
    } else if (tt === G.SGATE) {   // 閉まっている:石の扉
      const on = r && r.gates && r.gates[M.sgate[x + ',' + y]]; if (!on) tile(ctx, 'element', 9, 13, x, y);
    } else if (tt === G.SANDLV) {   // 砂が高い:砂の山でふさがる / 低い:床が見えて、砂つぶが残る
      const ok = open[M.sandlv[x + ',' + y]], same = (dx, dy) => M.gt(x + dx, y + dy) === G.SANDLV;
      if (!ok) { const [a, b] = blob(same, AUTO.dune); tile(ctx, 'relief', a, b, x, y); } else tile(ctx, 'floorD', 3, 0, x, y);
    } else if (tt === G.JIN) {
      const own = r && r.jin && r.jin[M.jinAt[x + ',' + y]];
      if (own === 'mirage') { fadedJin((s, a, b) => tile(ctx, s, a, b, x, y), x, y); continue; }
      if (own === 'yu' || own === 'kira') { tile(ctx, 'dungeon', 3, 1, x, y); ctx.fillStyle = own === 'yu' ? YU_RED : KIRA_CREAM; ctx.fillRect(X, Y, T, 2); ctx.fillRect(X, Y + T - 2, T, 2); ctx.fillRect(X, Y, 2, T); ctx.fillRect(X + T - 2, Y, 2, T); }
    }
  }
  // キラの位置(生成りの 4px の四角。点滅しない)
  if (r && r.kindR === 'race' && r.path && M.id === 'iseki_ue') { const c = r.path[Math.min(r.path.length - 1, Math.floor(r.kira))]; if (c) { ctx.fillStyle = '#000'; ctx.fillRect(c[0] * T + 5, c[1] * T + 5, 6, 6); ctx.fillStyle = KIRA_CREAM; ctx.fillRect(c[0] * T + 6, c[1] * T + 6, 4, 4); } }
}
