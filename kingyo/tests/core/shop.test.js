// 屋台通り(設計 32〜37 章)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, run, scoopThese } from './helpers.js';
import * as S from '../../js/core/shop.js';
import { sanitize, defaultSave, load, store, addToHachi, removeFromHachi } from '../../js/core/save.js';
import { SETS } from '../../js/core/venues.js';
import { unlockedSets } from '../../js/core/save.js';
import { spawn } from '../../js/core/night.js';
import { SPECIES } from '../../js/core/species.js';
import { makeBot, playNight } from '../../js/core/bot.js';

const rich = (o = {}) => sanitize({ ...defaultSave(), bank: 100000, bankTotal: 100000, nights: 1, ...o });
const fish = (kind, gara = null, size = 1.3) => ({ kind, seed: 7, size, iro: false, gara });

test('買う: 懐は 2 つ、足りない・知らない物は銭が減らない、二重に引かない', () => {
  const s = rich({ bank: 100 });
  assert.equal(S.buyItem(s, 'x').reason, 'unknown');
  assert.equal(S.buyItem(s, '__proto__').reason, 'unknown');
  s.bank = 10; assert.equal(S.buyItem(s, 'dekapoi').reason, 'poor'); s.bank = 100;
  assert.ok(S.buyItem(s, 'esa').ok); assert.ok(S.buyItem(s, 'esa').ok);
  assert.equal(S.buyItem(s, 'esa').reason, 'full');
  assert.equal(s.bank, 100 - 2 * S.ITEMS.esa.price);
  const r = rich({ bank: 500 });
  assert.ok(S.buyPoi(r, 'take').ok); assert.equal(S.buyPoi(r, 'take').reason, 'owned'); assert.equal(r.bank, 300);
  assert.equal(r.pois.use, 'take'); assert.ok(S.usePoi(r, 'momo').ok); assert.equal(S.usePoi(r, 'niji').reason, 'unknown');
  assert.equal(S.buySumika(r, 'ike').reason, 'order');
  assert.ok(S.buySumika(r, 'oobachi').ok); assert.equal(S.buySumika(r, 'oobachi').reason, 'owned'); assert.equal(r.bank, 0);
  assert.equal(S.capacity(r), 14);
  assert.equal(r.bankTotal, 100000, '使っても縁日の開き方は変わらない');
});

test('寄進: 段とはじめの銭', () => {
  const s = rich({ bank: 20000 });
  assert.equal(S.kifuStage(s), 0);
  assert.equal(S.donate(s, 100).stage, 1);
  assert.equal(S.donate(s, -5).ok, false);
  assert.equal(S.donate(s, 'all').stage, 6);
  assert.equal(s.bank, 0); assert.equal(S.donate(s, 10).reason, 'poor');
  assert.equal(createGame({ seed: 1, save: s }).state.coins, 26);
});

test('保存: 往復、古い記録、こわれた欄、知らない id', () => {
  const s = rich({ items: ['esa', 'yobi'], pois: { own: ['momo', 'niji'], use: 'niji' }, sumika: 'ike', kifu: 900, hinshu: ['sakura'] });
  addToHachi(s, fish('wakin', 'sakura')); addToHachi(s, fish('demekin'));
  const box = {}, st = { getItem: (k) => box[k], setItem: (k, v) => { box[k] = v; } };
  store(st, s); assert.deepEqual(load(st), s);
  const old = sanitize({ v: 1, bank: 30, hachi: [{ kind: 'wakin', seed: 1, size: 1 }, { kind: 'demekin', seed: 2, size: 1 }] });
  assert.deepEqual([old.items, old.pois, old.sumika, old.nest, old.kifu], [[], { own: ['momo'], use: 'momo' }, 'hachi', null, 0]);
  assert.deepEqual(old.hachi.map((c) => c.uid), [1, 2]); assert.equal(old.nextUid, 3);
  const bad = sanitize({ items: ['zzz', 'esa', 'esa', 'esa'], pois: { own: 5, use: 'zzz' }, sumika: 'constructor', nest: { child: { kind: 'zzz' } }, hinshu: 'x', kifu: -3, hachi: [{ kind: 'zz' }, null, { kind: 'wakin', uid: 4 }, { kind: 'wakin', uid: 4, gara: 'zz', size: 9 }] });
  assert.deepEqual(bad.items, ['esa', 'esa']); assert.equal(bad.pois.use, 'momo'); assert.equal(bad.sumika, 'hachi'); assert.equal(bad.nest, null);
  assert.equal(new Set(bad.hachi.map((c) => c.uid)).size, 2); assert.equal(bad.hachi[1].gara, null); assert.equal(bad.hachi[1].size, 1.7);
  for (const raw of [null, 5, 'x', [], { hachi: 3, items: {} }]) assert.ok(createGame({ save: sanitize(raw) }).state);
});

test('えさ: 一夜に 1 回、上限 1.7、食べる子がいなければ銭は減らない', () => {
  const s = rich({ bank: 1000 });
  assert.equal(S.feed(s).reason, 'full');
  addToHachi(s, fish('wakin', null, 0.85));
  assert.ok(S.feed(s).ok); assert.equal(S.feed(s).reason, 'full'); assert.equal(s.bank, 997);
  for (let i = 0; i < 30; i++) { s.nights++; S.feed(s); }
  assert.equal(s.hachi[0].size, 1.7);
});

// 夜を 1 回遊んで帰る
const oneNight = (save) => { const g = createGame({ seed: 2, save }); scoopThese(g, [g.state.creatures.find((c) => c.kind === 'wakin')]); g.endNight(); return g.state.result; };

test('子: 寝床 → 遊んで帰ると生まれる。親は残る。鉢がいっぱいなら寝床で待つ', () => {
  const s = rich({ bank: 1000 });
  addToHachi(s, fish('wakin')); addToHachi(s, fish('ryukin')); addToHachi(s, fish('kani')); addToHachi(s, fish('wakin', null, 1));
  const [a, b, k, small] = s.hachi.map((c) => c.uid);
  assert.equal(S.breed(s, a, a).reason, 'same'); assert.equal(S.breed(s, a, k).reason, 'kind'); assert.equal(S.breed(s, a, small).reason, 'small');
  assert.ok(S.breed(s, b, a).ok); assert.equal(s.bank, 940); assert.equal(S.breed(s, a, b).reason, 'busy');
  // すくわずに帰った夜は数えない(寝床はそのまま)
  const g = createGame({ save: s }); g.endNight(); assert.equal(g.state.result.born, null); assert.ok(s.nest);
  while (addToHachi(s, fish('wakin'))) { /* いっぱいにする */ }
  const r = oneNight(s);
  assert.equal(r.born.gara, 'sakura'); assert.equal(r.born.first, true); assert.equal(r.bornWaiting, true);
  assert.equal(s.hachi.length, 8); assert.ok(s.nest.born);
  assert.equal(S.takeChild(s).reason, 'full'); assert.equal(oneNight(s).born, null);
  assert.ok(sanitize(s).nest.born, '保存しても子は消えない');
  removeFromHachi(s, 3); assert.equal(S.takeChild(s).child.gara, 'sakura');
  assert.equal(s.nest, null); assert.ok(s.hachi.some((c) => c.uid === a) && s.hachi.some((c) => c.uid === b));
  assert.equal(S.hinshu(s).filter((h) => h.found).length, 1);
});

test('品種帳: はじめの縁日で取れる金魚だけで、6 つ全部にたどり着ける(総当たり)', () => {
  const first = unlockedSets(defaultSave());
  for (const set of first) {
    const kinds = new Set([SETS[set].moonKind || 'tsuki']);
    for (const v of SETS[set].venues) for (const k of Object.keys(v.mix)) kinds.add(k);
    const pool = [...kinds].map((k) => fish(k)).filter(S.canBreed);
    const got = new Set();
    for (let again = true; again;) {
      again = false;
      for (const a of [...pool]) for (const b of [...pool]) {
        const g = S.garaOf(a, b);
        assert.equal(g, S.garaOf(b, a));
        if (g && !got.has(g)) { got.add(g); pool.push(fish(a.kind, g)); again = true; }
      }
    }
    assert.deepEqual([...got].sort(), Object.keys(S.GARA).sort(), set);
  }
});

const night = (o = {}, seed = 3) => { const g = createGame({ seed, save: rich(o) }); run(g, 1); return g; };

test('仕掛け: 使えない時は理由を返し、無くならない', () => {
  const g = night({ items: ['nioi', 'yobi'] });
  assert.equal(g.useItem(5).reason, 'empty');
  g.state.night.turning = 0.5; assert.equal(g.useItem(0).reason, 'turn'); g.state.night.turning = 0;
  g.state.mikoshi = { t: 1 }; assert.equal(g.useItem(0).reason, 'mikoshi'); g.state.mikoshi = null;
  g.state.sawagi = { kind: 'kame' }; assert.equal(g.useItem(0).reason, 'busy'); g.state.sawagi = null;
  g.state.moonT = 3; assert.equal(g.useItem(1).reason, 'busy'); g.state.moonT = 0;
  assert.equal(g.state.items.length, 2); assert.equal(g.debug.state.items.length, 2);
  g.endNight(); assert.equal(g.useItem(0).reason, 'over');
});

test('仕掛け: 使うと懐と保存から減り、始まりと終わりが届く', () => {
  for (const id of Object.keys(S.ITEMS)) {
    const save = rich({ items: [id, 'esa'] });
    const g = createGame({ seed: 3, save }); run(g, 1);
    const before = g.state.creatures.length;
    assert.ok(g.useItem(0, { x: 1, z: 1 }).ok, id);
    assert.deepEqual(save.items, ['esa']); assert.deepEqual(g.state.items, ['esa']);
    assert.equal(g.useItem(0).reason, 'busy');
    let ev = g.drainEvents();
    assert.equal(ev.find((e) => e.type === 'item_start').id, id);
    if (id === 'nioi') assert.ok(g.state.creatures.some((c) => ['namazu', 'kame', 'kaeru'].includes(c.kind)));
    if (id === 'yobi') assert.equal(g.state.creatures.filter((c) => c.kind === 'tsuki' && c.called > 0).length, 3);
    if (id === 'dekapoi') { assert.equal(g.state.poi.r, 2); continue; }
    ev = run(g, 14);
    assert.equal(ev.find((e) => e.type === 'item_end').id, id);
    assert.equal(g.state.item, null);
    if (id === 'yobi') assert.ok(g.state.creatures.filter((c) => c.kind === 'tsuki' && !c.leave).length >= 3, '呼んだ子はしばらくいる');
    assert.ok(g.state.creatures.length >= 8, id);
  }
});

test('撒き餌: 集まって、ポイを入れても逃げない。花火玉: 止まって、銭が 2 倍', () => {
  const g = night({ items: ['esa'] });
  g.useItem(0, { x: 0, z: 0 }); run(g, 4);
  const fed = g.state.creatures.filter((c) => c.feeding);
  assert.ok(fed.length >= 3);
  assert.ok(fed.filter((c) => Math.hypot(c.x, c.z) < 1.6).length >= 3);
  const h = night({ items: ['hanabi'] });
  h.useItem(0); const c = h.state.creatures.find((q) => q.kind === 'wakin'), at = [c.x, c.z]; run(h, 1);
  assert.deepEqual([c.x, c.z], at);
  const e = scoopThese(h, [c]).find((q) => q.type === 'catch');
  assert.equal(e.hanabi, true); assert.equal(e.coins, S.ITEMS.hanabi.mult * SPECIES.wakin.value);
});

test('特大ポイ: 次の 1 回だけ、水の中で傷まず、乗った物は全部取れる', () => {
  const g = night({ items: ['dekapoi'] });
  g.useItem(0);
  g.input({ x: 0, z: 0, down: true }); run(g, 20);
  assert.equal(g.state.poi.wet < 0.1, true); assert.equal(g.state.coins, 20, '紙代はかからない');
  g.input({ down: false }); g.cancel();
  const list = Array.from({ length: 6 }, () => spawn(g.debug, 'ranchu', { x: 0, z: 0 }));
  const ev = scoopThese(g, list);
  assert.equal(ev.find((e) => e.type === 'catch').creatures.length, 6);
  assert.ok(ev.some((e) => e.type === 'item_end'));
  assert.equal(g.state.poi.r, 1); assert.equal(g.state.item, null); assert.equal(g.state.poi.wear, 0);
});

test('ポイ: 大判の大きさと紙代、虹の数え、蛍、鈴', () => {
  const o = night({ pois: { own: ['momo', 'oban'], use: 'oban' } });
  assert.equal(o.state.poi.r, S.POIS.oban.r); assert.equal(o.state.paperCost.nami, 6 + S.POIS.oban.cost); assert.equal(o.state.poi.skin, 'oban');
  const n = night({ pois: { own: ['momo', 'niji'], use: 'niji' } });
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const c = spawn(n.debug, 'wakin', { x: 0, z: 0 });
    const e = scoopThese(n, [c]).find((q) => q.type === 'catch');
    seen.push([e.rainbow, n.state.poi.rainbow]);
  }
  assert.deepEqual(seen, [[false, 1], [false, 2], [false, 3], [false, 4], [true, 0]]);
  const h = night({ pois: { own: ['momo', 'hotaru'], use: 'hotaru' } });
  const m = [1, 2, 3].map(() => spawn(h.debug, 'medaka', { x: 0, z: 0 })), base = night();
  const m2 = [1, 2, 3].map(() => spawn(base.debug, 'medaka', { x: 0, z: 0 }));
  const coins = (g, l) => scoopThese(g, l).find((q) => q.type === 'catch').coins;
  assert.ok(coins(h, m) > coins(base, m2));
});

test('鉢の柄の子が泳いで来る(取れない)', () => {
  const s = rich(); addToHachi(s, fish('wakin', 'niji'));
  const g = createGame({ seed: 4, save: s });
  run(g, 25);
  assert.equal(g.state.visitors.length, 1); assert.equal(g.state.visitors[0].gara, 'niji');
  assert.ok(!g.state.creatures.some((c) => c.gara));
  run(g, 20); assert.equal(g.state.visitors.length, 0);
});

test('稚魚: 0.6 から子を生める大きさまで、すみかごとに 8〜12 夜', () => {
  for (const [sumika, want] of [['hachi', 10], ['oobachi', 9], ['ike', 8]]) {
    const s = rich({ sumika }); addToHachi(s, fish('wakin', null, 0.6));
    let n = 0;
    while (!S.canBreed(s.hachi[0])) { assert.ok(S.feed(s).ok); s.nights++; n++; }
    assert.equal(n, want, sumika);
  }
  assert.equal(S.childOf(fish('wakin'), fish('ryukin')).size, 0.6);
});

test('詰みなし: どのポイ・仕掛けでも、夜は最後まで進む', () => {
  const items = Object.keys(S.ITEMS);
  Object.keys(S.POIS).forEach((poi, i) => {
    const g = createGame({ seed: 40 + i, seat: i % 4, save: rich({ items: [items[i % 5], items[(i + 2) % 5]], pois: { own: ['momo', poi], use: poi }, kifu: 7800 }) });
    const { result } = playNight(g, makeBot(['novice', 'normal', 'expert'][i % 3], i + 1));
    assert.ok(g.state.over && Number.isFinite(result.coins) && result.coins >= 0 && result.duration < 1500, poi);
    assert.equal(g.state.items.length, 0, poi);
  });
});
