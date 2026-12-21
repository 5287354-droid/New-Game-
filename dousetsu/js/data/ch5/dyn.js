// 第5章の「状態で通れる・通れない」マスと、動く歩道の押し(DOM を知らない)。地図の上(M.b)では歩ける扱い。
// ゲーム(stepBlocked / push)とソルバー(solver.js・gen.js の checkFloor)が同じ関数を使う。
//   st = { band, opened:{ 扉番号:1 }, hands:{ L, S }(0〜11), moon(0〜3), layer(0 現 / 1 夢) }
import { G } from '../../mapkit.js';

export const FLOW = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
export function cellBlocked5(M, st, x, y) {
  if (!M.ch5) return false;
  const t = M.gt(x, y), k = x + ',' + y;
  switch (t) {
    case G.KDOOR: return !(st.opened && st.opened[M.kdoor[k]]);
    case G.TDOOR: return !(M.tdoor[k] || []).includes(st.band) && !(st.gateOpen && M.tdoorGate === k);
    case G.HAND: { const h = M.hand[k]; return !(st.hands && st.hands[h.kind] === h.dir); }
    case G.MOONF: return !(st.moon === M.moonz[k]);
    case G.DREAMF: return st.layer !== 1;
    case G.REALF: return st.layer !== 0;
    default: return false;
  }
}
// 動く歩道:マス (x,y) に「歩いて入った」とき、押されて着くマス。ふさがっていれば動かない
export function pushTo5(M, st, x, y, extraBlocked = null) {
  if (!M.ch5 || M.gt(x, y) !== G.BELT) return [x, y];
  const f = FLOW[M.flow[x + ',' + y]]; if (!f) return [x, y];
  const nx = x + f[0], ny = y + f[1];
  if (!M.inb(nx, ny) || M.b[M.i(nx, ny)] || cellBlocked5(M, st, nx, ny) || M.things[nx + ',' + ny] || (extraBlocked && extraBlocked(nx, ny))) return [x, y];
  return [nx, ny];
}
// 25F の針:長針は歩数(20 歩で 1 目盛り、止め金があればその向きで止まる)、短針は塔時刻(1 時間で 1 目盛り)。針の上にいるあいだは動かない
export const PIN_DIR = { N: 0, E: 3, S: 6, W: 9 };
export function handsOf(steps, tt, stop = {}) {
  let L = Math.floor(steps / 20) % 12; for (const k of ['N', 'E', 'S', 'W']) if (stop[k]) { L = PIN_DIR[k]; break; }
  return { L, S: Math.floor(tt / 60) % 12 };
}
// ゲームの状態 g から st を作る(g._tower は flow.js が持つ。T.hands は flow の step が更新し、針の上にいるあいだは止める)
export const stOf5 = g => { const T = g._tower || {}, sv = g.save; return { band: T.clk ? T.clk.band : 'yoi', opened: T.opened || {}, hands: T.hands || { L: 0, S: 0 }, moon: (sv.ch5 && sv.ch5.moon) || 0, layer: T.layer || 0, gateOpen: !!(sv.flags && sv.flags.E81) }; };
