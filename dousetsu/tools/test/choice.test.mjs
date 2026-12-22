// 選択の口(choice.js):待ち行列・出してよい瞬間・表の決まり・数え上げ・案内板・章の口・章の終わり
import assert from 'node:assert/strict';
import { makeGame, memStorage, fightBattle } from './bot.mjs';
import { setup5, openStream, pass } from './ch5bot.mjs';
import { registerChoices, openChoice, boardLines, ensureChoiceQ } from '../../js/choice.js';
import { Store } from '../../js/save.js';
import { CHAPTERS, HOOK_NAMES } from '../../js/chapters.js';
import { fireHappen, happenPick } from '../../js/happen.js';
import { MAPS } from '../../js/maps.js';
import { announce } from '../../js/data/ch5/rules.js';
let n = 0; const t = (name, f) => { try { f(); n++; } catch (e) { e.message = name + ': ' + e.message; throw e; } };
const got = [], opt = (id, k) => ({ t: id + k, s: '得と損', run: (g, ctx) => got.push([id, k, ctx]) });
const two = (id, o = {}) => ({ [id]: { q: '?', options: [opt(id, 0), opt(id, 1)], ...o } });
registerChoices({ ...two('t.a'), ...two('t.b'), ...two('t.hi', { prio: 5 }), ...two('t.once', { once: 'stream' }), ...two('t.ever', { once: 'save' }), ...two('t.off', { where: 'off' }), ...two('t.need', { need: (g, c) => g.save.pos.x === c.x }), ...two('t.skip', { skip: 1, skipLabel: '見送る' }),
  't.dis': { q: g => 'V' + Math.floor(g.live.V), options: () => [{ ...opt('t.dis', 0), ok: false }, opt('t.dis', 1)] }, 't.chain': { q: '?', options: [{ t: 'x', run: g => { g.openChoice('t.b'); g.say(['a']); } }, opt('t.chain', 1)] } });
const live = (seed = 5, key = 'hajimari:none', st) => { const g = makeGame(seed, st); g.autoDialog(); g.startStream(key); g.autoDialog(); got.length = 0; const te = []; const o = g.tel.bind(g); g.tel = (k, d) => { if (k === 'choice') te.push(d); o(k, d); }; g.__te = te; return g; };
const walk1 = g => { const p = g.save.pos, d = ['down', 'up', 'left', 'right'].find(k => { const v = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[k]; return !g.isBlocked(g.M(), p.x + v[0], p.y + v[1]); }); return g.walk(d); };

t('積むだけでは出ず、歩いた次の瞬間に出る。選ぶと中身が動き、数えられて、待ち行列から消える', () => {
  const g = live(); assert.ok(openChoice(g, 't.a', { k: 1 })); assert.equal(g.screen, null); walk1(g); assert.equal(g.screen.type, 'choice'); assert.ok(!g.canAct());
  assert.equal(g.choicePick(9), false); assert.equal(g.screen.type, 'choice'); assert.ok(g.choicePick(1)); assert.deepEqual(got, [['t.a', 1, { k: 1 }]]); assert.deepEqual(g.__te, [{ id: 't.a', clock: Math.floor(g.live.clock), i: 1, n: 2 }]); assert.deepEqual(g.save.choiceQ, []); assert.ok(g.canAct());
  assert.equal(g.choicePick(0), false, 'シートが無いのに選べない'); assert.equal(openChoice(g, 'nai'), false);
});
t('会話・戦闘・ほかの画面・ハプニング・UI の見せ場のあいだは出ない。終わると、1 枚ずつ、prio の順に出る', () => {
  const g = live(6); g.openChoice('t.a'); g.openChoice('t.b'); g.openChoice('t.hi'); assert.equal(g.openChoice('t.a'), false, '二重に積まない');
  g.say(['x']); assert.equal(g.pumpChoice(), false); g.dlg = null; g.openList('l', []); assert.equal(g.pumpChoice(), false); g.closeScreen(); fireHappen(g, 'mama', { forced: true }); assert.equal(g.pumpChoice(), false); assert.equal(g.screen.type, 'happen'); happenPick(g, 0);
  g.choiceReady = () => false; assert.equal(g.pumpChoice(), false); g.choiceReady = null;
  g.startBattle({ id: 'z', x: 1, y: 1, enemies: ['mugon'], name: 't' }); assert.equal(g.pumpChoice(), false); g.autoDialog(); fightBattle(g, { style: 'good' }); assert.equal(g.battle, null);
  const seen = []; g.autoDialog(() => 0, s => { seen.push(s.id); return 0; }); if (g.pumpChoice()) g.autoDialog(() => 0, s => { seen.push(s.id); return 0; }); assert.deepEqual(seen, ['t.hi', 't.a', 't.b']);
});
t('選択が出ているあいだは、ハプニングは起きない。上書きされても、また出る', () => {
  const g = live(7); g.openChoice('t.a'); g.pumpChoice(); g.hrng = { next: () => 0, int: () => 0, pick: a => a[0], weighted: a => a[0] }; g.live.clock = 9999; g.live.steps = 59; g.stepLive(); assert.equal(g.screen.type, 'choice');
  g.setScreen(null); assert.ok(g.pumpChoice()); assert.equal(g.screen.id, 't.a'); assert.ok(g.choicePick(0));
});
t('need が外れたら捨てる。once は 1 配信 1 回/ずっとで 1 回。押せない札は選べない。skip は番号を選んだことになる', () => {
  const g = live(8); g.openChoice('t.need', { x: g.save.pos.x + 9 }); assert.equal(g.pumpChoice(), false); assert.deepEqual(g.save.choiceQ, []);
  for (const id of ['t.once', 't.ever']) { assert.ok(g.openChoice(id)); g.pumpChoice(); assert.ok(g.choicePick(0)); assert.equal(g.openChoice(id), false); }
  g.openChoice('t.dis'); g.pumpChoice(); assert.match(g.screen.q, /^V\d/); assert.equal(g.screen.deflt, 1); assert.equal(g.choicePick(0), false); assert.ok(g.choicePick(1));
  g.openChoice('t.skip'); g.pumpChoice(); assert.equal(g.screen.backLabel, '見送る'); g.screen.back(); assert.equal(got.at(-1)[1], 1);
  g.closeMenu(); g.autoDialog(); assert.equal(g.mode, 'SETTLE'); g.finishSettle(); g.autoDialog(); g.startStream('hajimari:none'); g.autoDialog(); assert.ok(g.openChoice('t.once')); assert.equal(g.openChoice('t.ever'), false);
});
t('選んだ中身が次の選択と会話を出しても、順に出る', () => { const g = live(9); g.openChoice('t.chain'); g.pumpChoice(); g.choicePick(0); assert.ok(g.dlg); assert.equal(g.pumpChoice(), false); g.advance(); assert.equal(g.screen.id, 't.b'); });
t('配信中の選択は、小屋の保存を往復しても残り、配信が終わると消える。関数は保存に入らない。配信の外の選択は、外でだけ出る', () => {
  const st = memStorage(), g = live(10, 'hajimari:none', st); g.openChoice('t.a', { z: [1], f: () => 1 }); g.openChoice('t.off'); g.enterBreak(MAPS.uramori.safehouses[0], true); g.persist(1); const raw = new Store(st).load(1).data; assert.deepEqual(raw.choiceQ, [{ id: 't.a', ctx: { z: [1] } }, { id: 't.off', ctx: {} }]);
  const h = makeGame(11); h.loadData(raw); assert.equal(h.mode, 'BREAK'); h.resumeLive(); h.advance(); assert.equal(h.screen.id, 't.a'); h.closeScreen(); h.closeMenu(); h.autoDialog(); assert.deepEqual(h.save.choiceQ.map(e => e.id), ['t.off']);
  h.finishSettle(); let k = 0; while (h.dlg && k++ < 99) h.advance(); assert.equal(h.screen && h.screen.id, 't.off'); const s2 = h.store.load(1).data; const j = makeGame(12); j.loadData(s2); assert.equal(j.screen && j.screen.id, 't.off', '閉じて開いても、選ぶまで出る'); assert.ok(j.choicePick(0)); assert.deepEqual(j.store.load(1).data.choiceQ, []);
  const m = makeGame(13); m.autoDialog(); assert.equal(m.openChoice('t.a'), false, '配信の外では積めない');
});
t('表の決まり:重複・札が 1 枚・q なしは登録できない。壊れた待ち行列を直す', () => {
  assert.throws(() => registerChoices(two('t.a'))); assert.throws(() => registerChoices({ zz: { q: 'x', options: [opt('z', 0)] } })); assert.throws(() => registerChoices({ zz: { options: [1, 2] } }));
  const sv = { choiceQ: [null, { id: 't.a' }, { id: 't.a' }, { id: 'nai' }, 3] }; assert.deepEqual(ensureChoiceQ(sv), [{ id: 't.a', ctx: {} }]);
});
t('前からある選択も数える:ハプニング・お題・タンス・締め・掟・案内板。時間切れの多数決と「はい/やめる」は数えない', () => {
  const ids = g => g.__te.map(e => e.id); let g = live(14); fireHappen(g, 'mama', { forced: true }); happenPick(g, 1); assert.deepEqual(g.__te[0], { id: 'happen:mama', clock: Math.floor(g.live.clock), i: 1, n: 2 });
  g.live.hp = null; fireHappen(g, 'poll', { forced: true }); g.live.hp.active.left = 0; g.tickFeed(0.1); assert.equal(g.screen, null); assert.equal(g.__te.length, 1);
  g.spawnFieldOdai(); const it = g.feed.items.find(i => i.kind === 'odai'); assert.ok(it); g.tapComment(it.id); assert.equal(ids(g).at(-1), 'odai.field');
  const ts = Object.values(MAPS.h4.things).find(x => x.type === 'tansu'); g.save.pos = { map: 'h4', x: 5, y: 6, dir: 'up' }; g.ransack(ts); g.advance(1); assert.equal(ids(g).at(-1), 'ransack'); g.autoDialog();
  const k = g.__te.length; g.confirmClose(); g.advance(1); assert.equal(g.__te.length, k); g.closeMenu(); g.advance(1); assert.equal(ids(g).at(-1), 'closing');
  const g5 = setup5(15); openStream(g5, 'tou:yoi', 33); const te = []; g5.tel = (a, d) => { if (a === 'choice') te.push(d); }; g5._tower.rule = null; announce(g5, '会心なし', 33); g5.advance(0); assert.equal(te.at(-1).id, 'okite');
  const M = MAPS.tou_1f; void M; g5._tower.floor = 1; g5.save.pos = { map: 'tou_1f', x: 11, y: 3, dir: 'up' }; g5.walk('up'); assert.ok(g5.screen.rows); const c = g5.screen.rows.length; g5.screen.rows[0].cb(); pass(g5); assert.deepEqual([te.at(-1).id, te.at(-1).i, te.at(-1).n], ['board', 0, c]);
});
t('案内板の受け皿:boardCards の口・? の札・選ぶと閉じて cb/pick', () => {
  const g = live(16), H = CHAPTERS[1].hooks; const r = []; H.boardCards = (gg, cards) => [...cards, { t: '足した札', cb: () => r.push('x') }];
  try { const s = { type: 'board', title: 'b', cards: [{ t: '宝物庫', gain: '銭 80', zz: 9, from: '1:10', to: '1:19', risk: 1 }, { t: 'x', ok: false }], pick: i => r.push(i) }; g.setScreen(s); g.setScreen(s); assert.equal(g.screen.cards.length, 3); assert.equal(g.boardPick(1), false); assert.ok(g.boardPick(0)); assert.equal(g.screen, null); g.setScreen(s); g.boardPick(2); assert.deepEqual(r, [0, 'x']); assert.equal(g.__te.at(-1).n, 3); } finally { delete H.boardCards; }
  assert.deepEqual(boardLines({ t: '[宝] 宝物庫', gain: '銭 80・水', zz: 9, from: '1:10', to: '1:19', risk: 1 }), ['[宝] 宝物庫  銭 80・水', '眠気 +9  1:10→1:19  危険 ★']); assert.equal(boardLines({ t: 'a', zz: 9, from: '1:10', to: '1:19', risk: 1, hidden: ['time'] })[1], '眠気 +9  ?→?  危険 ★'); assert.equal(boardLines({ t: 'a', zz: -25, from: 'x', risk: 2, hidden: true })[1], '眠気 ?  ?→?  危険 ?');
});
t('章の口:spotMul・spotTaken・vFull・battleEnd・choice・pledge・kanban・chapterEnd が、決まった場所で呼ばれる。名前は HOOK_NAMES にある', () => {
  const H = CHAPTERS[1].hooks, log = [], names = ['spotMul', 'spotTaken', 'vFull', 'battleEnd', 'choice', 'pledge', 'kanban', 'chapterEnd']; const V = mul => { const g = live(17); H.spotMul = () => mul; g.takeSpotIf(g.spotById('v.cat')); delete H.spotMul; return g.live.V; }; assert.ok(V(2) > V(1));
  for (const k of names) { assert.ok(HOOK_NAMES.includes(k)); assert.ok(!(k in H), k + ' はまだ空き'); H[k] = (...a) => { log.push([k, ...a.slice(1)]); return k === 'pledge' ? { t: 'p', n: 1, of: 2 } : k === 'chapterEnd' ? { extra: 1 } : undefined; }; }
  try {
    const g = live(18); assert.equal(log.length, 0); g.takeSpotIf(g.spotById('v.cat')); assert.deepEqual(log.map(l => l[0]).slice(0, 2), ['spotMul', 'spotTaken']); g.autoDialog(); log.length = 0; g.live.V = g.live.Vmax; g.stepLive(); g.stepLive(); assert.equal(log.filter(l => l[0] === 'vFull').length, 1); g.live.Vmax *= 2; g.stepLive(); g.live.V = g.live.Vmax; g.stepLive(); assert.equal(log.filter(l => l[0] === 'vFull').length, 2, '新しい上限でもう 1 回');
    g.startBattle({ id: 'z', x: 1, y: 1, enemies: ['mugon'], name: 't' }); g.autoDialog(); fightBattle(g, { style: 'good' }); assert.ok(log.some(l => l[0] === 'battleEnd' && l[1] === 'win')); g.autoDialog(); g.openChoice('t.a'); g.pumpChoice(); g.choicePick(1); assert.deepEqual(log.filter(l => l[0] === 'choice').at(-1), ['choice', { id: 't.a', i: 1, n: 2 }]); assert.equal(g.pledge().of, 2);
    const h = makeGame(19); h.autoDialog(); h.save.kanban = { ch: 1, temp: 'sei', kind: 'spot.view', name: 'n', score: 1 }; h.startStream('hajimari:none'); assert.ok(log.some(l => l[0] === 'kanban' && l[1].temp === 'sei')); const k = makeGame(20); k.autoDialog(); k.showChapterEnd(1); assert.equal(k.screen.extra, 1); assert.equal(k.screen.n, 1);
  } finally { for (const k of names) delete H[k]; }
});
console.log(`choice: ${n} tests PASS`);
