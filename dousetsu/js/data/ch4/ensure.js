// 第4章のセーブ項目を整える(セーブ版は上げない。loadData と第4章の最初の口から呼ぶ。何度呼んでも同じ。CH4 §11)。
//   sv.ch4 = { ingr:{食材:0〜9}, recipes:{秘伝:1}, cooked:{kinds,n,used:{食材:1}}, race:{lastSigma,best,clashWin,yield,sabo,sideMax}, sand:{P1,P2,P3}, gates:{rot:{NW,NE}} }
const num = (x, lo, hi, d) => (typeof x === 'number' && isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d);
const int = (x, lo, hi, d) => Math.floor(num(x, lo, hi, d));
const obj = x => (x && typeof x === 'object' && !Array.isArray(x)) ? x : {};
export function ensureCh4(sv) {
  if (!sv) return sv;
  const c = sv.ch4 = obj(sv.ch4);
  const ing = c.ingr = obj(c.ingr); for (const [k, v] of Object.entries(ing)) { const n = int(v, 0, 9, 0); if (n > 0) ing[k] = n; else delete ing[k]; }
  const rec = c.recipes = obj(c.recipes); for (const [k, v] of Object.entries(rec)) rec[k] = v ? 1 : 0;
  const ck = c.cooked = obj(c.cooked); const used = ck.used = obj(ck.used); for (const k of Object.keys(used)) used[k] = used[k] ? 1 : 0;
  ck.kinds = Object.values(used).filter(Boolean).length; ck.n = int(ck.n, 0, 99999, 0);
  const r = c.race = obj(c.race); r.lastSigma = num(r.lastSigma, 0.15, 0.85, 0.30);
  for (const k of ['best', 'clashWin', 'yield', 'sabo', 'sideMax']) r[k] = int(r[k], 0, 99999, 0);
  const s = c.sand = obj(c.sand); for (const k of ['P1', 'P2', 'P3']) s[k] = s[k] ? 1 : 0;
  const gt = c.gates = obj(c.gates), rot = gt.rot = obj(gt.rot); for (const k of ['NW', 'NE']) rot[k] = int(rot[k], 0, 3, 0);
  return sv;
}
