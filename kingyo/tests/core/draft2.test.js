// 第二稿(設計 11〜16 章)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, run, scoopThese } from './helpers.js';
import { makeBot, playNight } from '../../js/core/bot.js';
import { spawn, startVenue } from '../../js/core/night.js';
import { SETS } from '../../js/core/venues.js';
import { SPECIES } from '../../js/core/species.js';
import { sanitize, defaultSave, buyKazari, placeKazari, KAZARI } from '../../js/core/save.js';
import { payout, resolveScoop } from '../../js/core/scoop.js';

const SET_IDS = ['natsu', 'yoimiya', 'kawadoko', 'yako'];
const add = (g, kind, n = 1) => Array.from({ length: n }, () => spawn(g.debug, kind, { x: 3, z: 5 }));
const later = () => ({ ...defaultSave(), nights: 3 });

test('重なって 1 匹に見えない: 和金より大きい 2 匹が 0.35 未満で 0.5 秒続かない', () => {
  for (let seed = 1; seed <= 16; seed++) {
    const g = createGame({ seed, save: later(), venueSet: SET_IDS[seed % 4] });
    const bot = makeBot(['novice', 'normal', 'expert'][seed % 3], seed), close = new Map();
    playNight(g, bot, 60 * 1600, (gm) => {
      const cs = gm.state.creatures.filter((c) => SPECIES[c.kind].len >= 1.3 && !c.leave);
      const now = new Set();
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
        if (Math.hypot(cs[i].x - cs[j].x, cs[i].z - cs[j].z) >= 0.35) continue;
        const k = cs[i].id + ':' + cs[j].id; now.add(k); close.set(k, (close.get(k) || 0) + 1);
        assert.ok(close.get(k) < 30, `seed ${seed} ${cs[i].kind}/${cs[j].kind} ${gm.state.venue.id} ${gm.state.t}`);
      }
      for (const k of close.keys()) if (!now.has(k)) close.delete(k);
    });
  }
});

test('場の入りで 6 匹が同じ所に重ならない', () => {
  for (const set of SET_IDS) for (let v = 0; v < 8; v++) {
    const g = createGame({ seed: v + 1, venueSet: set, save: later() });
    if (v) startVenue(g.debug, v);
    run(g, 0.3);
    const cs = g.state.creatures.filter((c) => !c.leave && !SPECIES[c.kind].small);
    for (const a of cs) assert.ok(cs.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.35).length <= 2, `${set} ${v} ${a.kind}`);
  }
});

test('紙: はじめての夜は 3 つ目の場から。費用と丈夫さ。銭が足りなければ並', () => {
  const g = createGame({ seed: 1 });
  assert.equal(g.state.paperOpen, false); assert.equal(g.setPaper('atsu'), false);
  startVenue(g.debug, 2);
  assert.equal(g.state.paperOpen, true);
  assert.ok(g.drainEvents().some((e) => e.type === 'paper_open'));
  assert.equal(createGame({ seed: 1, save: later() }).state.paperOpen, true);
  const base = g.state.poi.strength;
  assert.equal(g.setPaper('atsu'), true); assert.ok(Math.abs(g.state.poi.strength / base - 1.45) < 1e-9);
  scoopThese(g, []); assert.equal(g.state.coins, 18);
  g.state.coins = 1; run(g, 0.1); assert.equal(g.state.paper, 'nami'); assert.equal(g.setPaper('atsu'), false);
  g.input({ x: 0, z: 0, down: true }); run(g, 0.1); assert.equal(g.setPaper('usu'), false, '水の中では替えられない');
});

test('薄紙はすくえたら 2 倍。厚紙は濡れが半分。満月は紙を問わない', () => {
  const g = createGame({ seed: 2, save: later(), seat: 1 });
  g.state.odai = null; g.setPaper('usu');
  const coins = g.state.coins;
  const ev = scoopThese(g, add(g, 'kani'));
  const c = ev.find((e) => e.type === 'catch');
  assert.ok(c.doubled && c.paper === 'usu'); assert.equal(g.state.coins, coins - 1 + 2 + (c.fuchi ? 1 : 0));
  g.state.moonT = 10; g.state.odai = null;
  const k = scoopThese(g, add(g, 'ranchu')).find((e) => e.type === 'catch');
  assert.ok(!k.doubled && k.moon);
  const wetAfter = (p) => { const h = createGame({ seed: 3, save: later() }); h.setPaper(p); h.input({ x: 0, z: 0, down: true }); run(h, 3); return h.state.poi.wet; };
  assert.ok(wetAfter('atsu') - 0.05 < (wetAfter('nami') - 0.05) * 0.6);
});

test('ふち受け: 0.6R より外だけで +1', () => {
  const rng = () => 0.99;
  const f = (x) => resolveScoop({ poi: { x: 0, z: 0 }, creatures: [{ kind: 'wakin', size: 1, x, z: 0, y: -0.255, h: 0, speed: 0, vx: 0, vz: 0, alert: 0 }], kigen: 1, wet: 0, rng }).fuchi;
  assert.equal(f(0.7), true); assert.equal(f(0.3), false);
});

test('小魚の銭: めだか 3 匹で 1、鬼火めだか 3 匹で 2', () => {
  const o = { kind: 'onibi' }, m = { kind: 'medaka' };
  assert.equal(payout([o, o, o]).coins, 2);
  assert.equal(payout([m, m, m]).coins, 1);
  const a = payout([o]); assert.equal(a.coins, 0);
  assert.equal(payout([o, o], a.carry).coins, 2);
});

test('お題: 場ごとに 1 つ、その場でできる物だけ。できたら +5、8 つで番付 +30', () => {
  for (const set of SET_IDS) for (let seed = 1; seed <= 12; seed++) {
    const g = createGame({ seed, venueSet: set, save: seed % 2 ? later() : undefined });
    for (let v = 0; v < 8; v++) {
      if (v) startVenue(g.debug, v);
      run(g, 4);
      const o = g.state.odai;
      assert.ok(o);
      if (o.id === 'usu') assert.ok(g.state.paperOpen);
      if (o.kind) {
        // 客がさわぎを起こすと、その間は場の時計が止まり別の生き物が来る。終われば必ず戻る
        for (let i = 0; i < 40 && g.state.sawagi; i++) run(g, 1);
        assert.ok(!g.state.sawagi);
        run(g, 0.5);
        assert.ok(g.state.creatures.filter((c) => c.kind === o.kind && !c.leave).length >= Math.min(o.need, 2), `${set} ${v} ${o.kind}`);
        if (o.id === 'school') assert.ok(g.state.creatures.filter((c) => c.kind === o.kind).length >= o.need);
      }
    }
  }
  const g = createGame({ seed: 1, save: later() });
  g.state.odai = { id: 'double', kind: null, n: 0, need: 2, done: false };
  g.state.odaiDone = 7;
  const coins = g.state.coins;
  const ev = [...scoopThese(g, [...add(g, 'wakin'), ...add(g, 'wakin')]), ...scoopThese(g, add(g, 'wakin'))];
  assert.equal(ev.filter((e) => e.type === 'odai_done').length, 1);
  assert.ok(g.state.coins >= coins + 5);
  const before = g.state.coins;
  g.endNight();
  assert.equal(g.state.result.odaiBonus, 30); assert.equal(g.state.result.coins, before + 30);
});

test('縁日ごとに場の順・限定の生き物・主がちがう', () => {
  const only = { hakuko: 'yoimiya', ayu: 'kawadoko', ebi: 'kawadoko', hone: 'yako', onibi: 'yako' };
  const nushi = { natsu: 'nishiki', yoimiya: 'gin', kawadoko: 'ougon', yako: 'ryu' };
  assert.equal(new Set(SET_IDS.map((s) => SETS[s].venues.map((v) => v.id).join())).size, 4);
  for (const set of SET_IDS) {
    const seen = new Set();
    for (let seed = 1; seed <= 3; seed++) {
      const g = createGame({ seed, venueSet: set });
      assert.equal(g.state.venueSet, set);
      for (let v = 0; v < 8; v++) {
        if (v) startVenue(g.debug, v);
        run(g, 8);
        for (let i = 0; i < 60 && v === 7 && !g.state.nushi; i++) run(g, 1);
        for (const c of g.state.creatures) seen.add(c.kind);
      }
      assert.equal(g.state.nushi.variant, nushi[set]);
      if (set === 'kawadoko') assert.ok(g.state.venue.flow.x < 0);
    }
    for (const [kind, s] of Object.entries(only)) assert.equal(seen.has(kind), s === set, `${set} ${kind}`);
  }
  assert.equal(Object.keys(SPECIES).length, 24);
});

test('飾り: 貯金から引き、累計は減らない。古い v1 もそのまま読める', () => {
  const old = { v: 1, bank: 200, bankTotal: 500, nights: 4, best: 90, zukan: { wakin: { n: 3, max: 1.1 }, nushi: { n: 1 } },
    hachi: [{ kind: 'wakin', seed: 5, size: 1 }], seats: [{ moon: 2 }], settings: { button: true, sound: false }, tutorial: true };
  const s = sanitize(old);
  assert.equal(s.bank, 200); assert.equal(s.bankTotal, 500); assert.equal(s.hachi.length, 1); assert.deepEqual(s.kazari, []);
  assert.equal(s.zukan.wakin.n, 3); assert.equal(s.settings.button, true);
  assert.equal(buyKazari(s, 'tsukiishi'), false);
  assert.equal(buyKazari(s, 'toro'), true); assert.equal(s.bank, 200 - KAZARI.toro.price); assert.equal(s.bankTotal, 500);
  assert.equal(buyKazari(s, 'toro'), false);
  assert.equal(placeKazari(s, 'toro', false, 5), true); assert.deepEqual(s.kazari[0], { id: 'toro', on: false, x: 1 });
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))).kazari, s.kazari);
  assert.deepEqual(sanitize({ kazari: [null, { id: 'zz' }, { id: 'suzu' }, { id: 'suzu' }] }).kazari, [{ id: 'suzu', on: true, x: 0 }]);
});

test('ひとこと(hint)は一夜に 1 回ずつ', () => {
  const g = createGame({ seed: 4, seat: 1 });
  g.input({ x: 0, z: 0, down: true });
  const ev = run(g, 6);
  g.cancel();
  g.input({ x: 0, z: 0, down: true }); ev.push(...run(g, 6)); g.cancel();
  assert.equal(ev.filter((e) => e.type === 'hint' && e.id === 'cancel').length, 1);
  g.state.poi.wet = 0;
  const m = scoopThese(g, add(g, 'tsuki'));
  assert.equal(m.find((e) => e.type === 'hint' && e.id === 'moon').left, 2);
});
