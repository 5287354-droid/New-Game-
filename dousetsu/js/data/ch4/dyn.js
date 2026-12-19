// 第4章の「状態で通れる・通れない」マス(DOM を知らない)。地図の上(M.b)では歩ける扱い。ゲーム(stepBlocked)とソルバーが同じ関数を使う。
//   st = { sand:{P1,P2,P3}, bridge:残り歩数, gates:{ id:1 } }
import { G } from '../../mapkit.js';
import { sandOpen } from './sand.js';
export function cellBlocked(M, st, x, y) {
  if (!M.ch4) return false;
  const t = M.gt(x, y), k = x + ',' + y;
  if (t === G.SBRIDGE) return !(st.bridge > 0);
  if (t === G.SGATE) return !(st.gates && st.gates[M.sgate[k]]);
  if (t === G.SANDLV) return !sandOpen(st.sand)[M.sandlv[k]];
  return false;
}
// 流砂:マス (x,y) に「歩いて入った」とき、押されて着くマス。流れの向きへ 1 マス。ふさがっていれば動かない
export const FLOW = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
export function pushTo(M, st, x, y) {
  if (!M.ch4 || M.gt(x, y) !== G.QSAND) return [x, y];
  const f = FLOW[M.flow[x + ',' + y]]; if (!f) return [x, y];
  const nx = x + f[0], ny = y + f[1];
  if (!M.inb(nx, ny) || M.b[M.i(nx, ny)] || cellBlocked(M, st, nx, ny) || M.things[nx + ',' + ny]) return [x, y];
  return [nx, ny];
}
export const stOf = g => ({ sand: (g.save.ch4 && g.save.ch4.sand) || {}, bridge: (g._race && g._race.bridge) || 0, gates: (g._race && g._race.gates) || {} });
