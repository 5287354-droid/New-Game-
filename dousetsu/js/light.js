// 暗闇(第3章)の明るさ。DOM を知らない純粋な関数。描画(render.js)と、見えないものを隠す判定が同じ式を使う。
//   M.dim = { r }                 … 素の視界の半径(マス)。M.dim が無い地図は暗くない
//   M.lights = [{ x, y, r }]       … 光の井戸・小屋のまわり(いつも明るい)
//   灯った灯り台(sv.lantern.lit)  … 半径 5
export const LAMP_R = 5, LANTERN_PLUS = 2;
export const STORM_R = 3;   // 砂嵐の視界の半径(P.race.storm.r と同じ。params を読まずに済ませる)
export function visionR(sv, M, o = {}) {
  let R = 99;
  if (M && M.dim) { const l = sv.lantern || {}; R = M.dim.r + (l.on && l.fuel > 0 ? LANTERN_PLUS : 0); }
  if (o.storm) R = Math.min(R, o.r || STORM_R);   // 第4章の砂嵐:M.dim の無い地図でも暗くする
  if (o.zz) R = Math.min(R, o.zz);   // 第5章:眠気の視界(ねむい 7 / 限界 4)。地形は一度見れば残る
  return R;
}
export function lightsOf(sv, M) {
  const out = [...(M.lights || [])], lit = (sv.lantern && sv.lantern.lit) || {};
  for (const t of Object.values(M.things)) if (t.type === 'lamp' && lit[M.id + ':' + t.id]) out.push({ x: t.x, y: t.y, r: LAMP_R });
  return out;
}
// マス (x,y) の暗さ。0=明るい 1=ふち(階段の 1 段) 2=暗い。px,py は主人公の足もと(小数でもよい)
export function darkStep(M, lights, R, px, py, x, y) {
  if (!M.dim && !M.stormNow && !M.zzNow) return 0;
  let best = 2;
  const d = Math.hypot(x - px, y - py);
  if (d <= R + 0.5) return 0; if (d <= R + 1.5) best = 1;
  for (const L of lights) { const e = Math.hypot(x - L.x, y - L.y); if (e <= L.r + 0.5) return 0; if (e <= L.r + 1.5) best = 1; }
  return best;
}
// そのマスにある「物・敵・宝」は見えるか(明るいか、ふちのとき)
export const seeable = (sv, M, x, y) => (!M.dim && !M.stormNow && !M.zzNow) || darkStep(M, lightsOf(sv, M), visionR(sv, M, { storm: !!M.stormNow, zz: M.zzNow || 0 }), sv.pos.x, sv.pos.y, x, y) < 2;
