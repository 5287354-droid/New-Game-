// 屋台通り(設計 33〜36 章)。どれも save を書きかえる。呼んだ側が store() する
import { ITEMS, BAG, POIS, SUMIKA, FOOD, NEST, GARA, KIFU_STEPS } from './catalog.js';
import { capacity, creatureRec } from './save.js';

export { ITEMS, BAG, POIS, SUMIKA, FOOD, NEST, GARA, KIFU_STEPS, capacity };
const no = (reason) => ({ ok: false, reason });
const has = (t, id) => Object.hasOwn(t, id);

export function buyItem(save, id) {
  if (!has(ITEMS, id)) return no('unknown');
  if (save.items.length >= BAG) return no('full');
  if (save.bank < ITEMS[id].price) return no('poor');
  save.bank -= ITEMS[id].price; save.items.push(id);
  return { ok: true };
}

export function buyPoi(save, id) {
  if (!has(POIS, id)) return no('unknown');
  if (save.pois.own.includes(id)) return no('owned');
  if (save.bank < POIS[id].price) return no('poor');
  save.bank -= POIS[id].price; save.pois.own.push(id); save.pois.use = id;
  return { ok: true };
}
export function usePoi(save, id) {
  if (!save.pois.own.includes(id)) return no('unknown');
  save.pois.use = id;
  return { ok: true };
}

export function buySumika(save, id) {
  if (!has(SUMIKA, id)) return no('unknown');
  const order = Object.keys(SUMIKA), at = order.indexOf(save.sumika), to = order.indexOf(id);
  if (to <= at) return no('owned');
  if (to !== at + 1) return no('order');
  if (save.bank < SUMIKA[id].price) return no('poor');
  save.bank -= SUMIKA[id].price; save.sumika = id;
  return { ok: true };
}

// えさ: 1 匹につき一夜に 1 回(夜を遊んで帰るとまた食べる)
export function feed(save, uids) {
  const night = save.nights + 1;
  const list = save.hachi.filter((c) => (!uids || uids.includes(c.uid)) && c.fed !== night && c.size < FOOD.max);
  if (!list.length) return no('full');
  if (save.bank < FOOD.price) return no('poor');
  save.bank -= FOOD.price;
  for (const c of list) { c.fed = night; c.size = Math.min(FOOD.max, Math.round((c.size + SUMIKA[save.sumika].grow) * 1000) / 1000); }
  return { ok: true, fed: list.map((c) => c.uid) };
}

// 子を生める金魚と、その色
const COLOR = {
  wakin: 'aka', ranchu: 'aka', tosakin: 'aka',
  ryukin: 'shiro', shubunkin: 'shiro', tancho: 'shiro', pinpon: 'shiro', hakuko: 'shiro', hone: 'shiro',
  demekin: 'kuro', seibun: 'kuro', chobi: 'kuro',
  tsuki: 'akari', hinata: 'akari',
};
export const canBreed = (c) => has(COLOR, c.kind) && c.size >= NEST.need - 1e-9;
const pair = (a, b) => [a, b].sort().join('+');
const RULES = {
  [pair('aka', 'shiro')]: 'sakura', [pair('kuro', 'shiro')]: 'sumie', [pair('aka', 'kuro')]: 'kinran',
  [pair('kuro', 'akari')]: 'yozora', [pair('sakura', 'sumie')]: 'garasu', [pair('garasu', 'yozora')]: 'niji',
};
const rank = (g) => Object.keys(GARA).indexOf(g);
// 親 2 匹 → 子の柄。順は問わない。表に無ければ、珍しい方の親の柄を継ぐ
export function garaOf(a, b) {
  const rule = RULES[pair(a.gara || COLOR[a.kind], b.gara || COLOR[b.kind])];
  if (rule) return rule;
  return [a.gara, b.gara].filter(Boolean).sort((x, y) => rank(y) - rank(x))[0] ?? null;
}
export function childOf(a, b) {
  const seed = (Math.imul((a.seed ^ b.seed) + 1, 0x9e3779b1) >>> 1) || 1;
  return { kind: [a.kind, b.kind].sort()[seed % 2], seed, size: NEST.child, iro: !!(a.iro || b.iro) && seed % 4 === 0, gara: garaOf(a, b) };
}

export function breed(save, ua, ub) {
  if (save.nest) return no('busy');
  const a = save.hachi.find((c) => c.uid === ua), b = save.hachi.find((c) => c.uid === ub);
  if (!a || !b || a === b) return no('same');
  if (!has(COLOR, a.kind) || !has(COLOR, b.kind)) return no('kind');
  if (!canBreed(a) || !canBreed(b)) return no('small');
  if (save.bank < NEST.price) return no('poor');
  save.bank -= NEST.price;
  save.nest = { a: ua, b: ub, child: childOf(a, b), born: false };
  return { ok: true };
}

function settle(save) {
  if (!save.nest?.born || save.hachi.length >= capacity(save)) return null;
  const c = { uid: save.nextUid++, ...creatureRec(save.nest.child) };
  save.hachi.push(c); save.nest = null;
  return c;
}
// 夜を遊んで帰った時(core が呼ぶ)。生まれた子を返す。いっぱいなら寝床で待つ
export function hatch(save) {
  const n = save.nest;
  if (!n || n.born) return null;
  n.born = true;
  const first = !!n.child.gara && !save.hinshu.includes(n.child.gara);
  if (first) save.hinshu.push(n.child.gara);
  const child = { ...n.child, first }, c = settle(save);
  return { child: c ? { ...c, first } : child, waiting: !c };
}
export function takeChild(save) {
  if (!save.nest?.born) return no('none');
  const c = settle(save);
  return c ? { ok: true, child: c } : no('full');
}

export const hinshu = (save) => Object.entries(GARA).map(([id, g]) => ({ id, ...g, found: save.hinshu.includes(id) }));

export const kifuStage = (save) => KIFU_STEPS.filter((n) => save.kifu >= n).length;
export function donate(save, n) {
  const paid = n === 'all' ? save.bank : Math.min(save.bank, Math.max(0, Math.floor(n) || 0));
  if (paid <= 0) return no('poor');
  const before = kifuStage(save);
  save.bank -= paid; save.kifu += paid;
  return { ok: true, paid, kifu: save.kifu, stage: kifuStage(save), up: kifuStage(save) - before };
}
