// 第5章のセーブ項目を整える(セーブ版は上げない。loadData と第5章の最初の口から呼ぶ。何度呼んでも同じ。CH5 §11)。
//   sv.ch5 = { relay, best, pages:{p1..p10}, falls, dawns, moon, stop:{N,E,S,W}, song:{perfect,good,miss,best(最高の連続),unlocked}, rules:{kept,broken}(管理人の放送), predict, seen:{型id:1} }
const num = (x, lo, hi, d) => (typeof x === 'number' && isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d);
const int = (x, lo, hi, d) => Math.floor(num(x, lo, hi, d));
const obj = x => (x && typeof x === 'object' && !Array.isArray(x)) ? x : {};
export function ensureCh5(sv) {
  if (!sv) return sv;
  const c = sv.ch5 = obj(sv.ch5);
  c.best = int(c.best, 0, 100, 0);
  c.relay = Math.min(c.best, Math.floor(int(c.relay, 0, 100, 0) / 10) * 10);
  const pg = c.pages = obj(c.pages); for (const k of Object.keys(pg)) { if (/^p([1-9]|10)$/.test(k) && pg[k]) pg[k] = 1; else delete pg[k]; }
  c.falls = int(c.falls, 0, 99999, 0); c.dawns = int(c.dawns, 0, 99999, 0); c.predict = int(c.predict, 0, 99999, 0); c.moon = int(c.moon, 0, 3, 0);
  const st = c.stop = obj(c.stop); for (const k of ['N', 'E', 'S', 'W']) st[k] = st[k] ? 1 : 0;
  const so = c.song = obj(c.song); so.perfect = int(so.perfect, 0, 99999, 0); so.good = int(so.good, 0, 99999, 0); so.miss = int(so.miss, 0, 99999, 0); so.best = int(so.best, 0, 99999, 0); so.unlocked = so.unlocked ? 1 : 0;
  const ru = c.rules = obj(c.rules); ru.kept = int(ru.kept, 0, 99999, 0); ru.broken = int(ru.broken, 0, 99999, 0);
  const sn = c.seen = obj(c.seen); for (const k of Object.keys(sn)) sn[k] = sn[k] ? 1 : 0;
  return sv;
}
