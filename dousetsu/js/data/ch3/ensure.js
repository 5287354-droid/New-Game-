// 第3章のセーブ項目を整える(セーブ版は上げない。loadData と toggleLantern から呼ぶ。何度呼んでも同じ)。
//   lantern { fuel 0〜100, on, lit{ 'map:id': 1 } }  ランタンの燃料と、いま灯っている灯り台(配信のあいだだけ)
//   rail    { S1, S2, S3 : 0|1 }                      下層のトロッコの切りかえ
//   trust   { 常連 id: { h, m, rec, mute? } }          信用度の記録(当たり・外れ・直近 5 つ)。配信をまたいで残る
export function ensureCh3(sv) {
  if (!sv) return sv;
  if (!sv.trust || typeof sv.trust !== 'object' || Array.isArray(sv.trust)) sv.trust = {};
  for (const [k, v] of Object.entries(sv.trust)) {   // 信用度の記録 { h:当たり, m:外れ, rec:直近 5 つの ✓✗, mute? }(壊れた値・旧い形は直す)
    const o = (v && typeof v === 'object') ? v : {}, n = x => (typeof x === 'number' && isFinite(x) && x >= 0 ? Math.floor(x) : 0);
    sv.trust[k] = { h: n(o.h), m: n(o.m), rec: typeof o.rec === 'string' ? o.rec.replace(/[^✓✗]/g, '').slice(-5) : '', ...(o.mute ? { mute: true } : {}) };
  }
  const l = (sv.lantern && typeof sv.lantern === 'object') ? sv.lantern : (sv.lantern = {});
  if (typeof l.fuel !== 'number' || !isFinite(l.fuel)) l.fuel = 100;
  l.fuel = Math.max(0, Math.min(100, l.fuel));
  if (typeof l.on !== 'boolean') l.on = true;
  if (!l.lit || typeof l.lit !== 'object') l.lit = {};
  const r = (sv.rail && typeof sv.rail === 'object') ? sv.rail : (sv.rail = {});
  for (const k of ['S1', 'S2', 'S3']) r[k] = r[k] ? 1 : 0;
  return sv;
}
