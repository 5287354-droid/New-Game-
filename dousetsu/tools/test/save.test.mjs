// セーブ: 往復・旧版からの移行・新しい版は触らない・壊れたデータの退避・キー接頭辞の番人
import assert from 'node:assert/strict';
import { Game } from '../../js/core.js';
import { Store, migrate, newSave, keyOf, SLOTS } from '../../js/save.js';
import { SAVE_V, KEY_PREFIX } from '../../js/params.js';
import { makeGame, memStorage } from './bot.mjs';
import { MAPS } from '../../js/maps.js';
let n = 0; const t = (name, fn) => { fn(); n++; };
// 触ったキーをすべて記録する storage(接頭辞の番人)
const spy = () => { const s = memStorage(); const keys = new Set(); const w = { ...s, _m: s._m, _keys: keys, getItem: k => { keys.add(k); return s.getItem(k); }, setItem: (k, v) => { keys.add(k); return s.setItem(k, v); }, removeItem: k => { keys.add(k); return s.removeItem(k); } }; return w; };

t('キー接頭辞', () => { assert.equal(KEY_PREFIX, 'dousetsu:'); for (const s of SLOTS) assert.ok(keyOf(s).startsWith('dousetsu:')); });
t('往復: 保存して読むと同じ', () => {
  const st = spy(); const g = makeGame(11, st); g.save.sub = 77; g.save.flags.E01 = true; g.save.bond.pico = 33; g.save.items.yakusou = 5;
  assert.ok(g.persist(1)); const g2 = new Game({ store: new Store(st), now: () => 0 }); const r = g2.store.load(1); assert.ok(r.ok);
  g2.loadData(r.data); assert.equal(g2.save.sub, 77); assert.equal(g2.save.bond.pico, 33); assert.equal(g2.save.items.yakusou, 5); assert.ok(g2.save.flags.E01);
  assert.deepEqual(JSON.parse(JSON.stringify(g2.save)).party.map(p => p.id), ['yu', 'pico']);
  for (const k of st._keys) assert.ok(k.startsWith('dousetsu:'), '接頭辞違反: ' + k);
});
t('休憩(BREAK)中の保存も戻る', () => {
  const g = makeGame(3); g.save.pos = { map: 'hajimari', x: 10, y: 10, dir: 'down' }; g.live = null; g.persist(2);
  const r = g.store.load(2); assert.ok(r.ok); assert.equal(r.data.pos.map, 'hajimari');
});
t('v0 → v1 の移行(足りない項目が補われる)', () => {
  const v0 = { v: 0, name: 'ユウ', pos: { map: 'hajimari', x: 10, y: 10, dir: 'down' }, sub: 40, coins: 12, party: [], items: {}, bond: {}, flags: {}, streams: { count: 1, history: [] }, clips: [], kikaku: {}, seed: 5, rngState: 5, play: { ms: 0 } };
  const m = migrate(JSON.parse(JSON.stringify(v0))); assert.equal(m.v, SAVE_V); assert.deepEqual(m.legendLoss, { doutou: false }); assert.deepEqual(m.memories, []); assert.equal(m.sub, 40);
  const st = memStorage(); st.setItem(keyOf(1), JSON.stringify(v0)); const s = new Store(st); const r = s.load(1); assert.ok(r.ok); assert.equal(r.data.v, SAVE_V);
  const g = makeGame(1); g.loadData(r.data); assert.equal(g.save.sub, 40);   // 読んで遊べる
});
t('現行版はそのまま', () => { const o = newSave(); const m = migrate(JSON.parse(JSON.stringify(o))); assert.deepEqual(m, o); });
t('新しい版のデータは読まず、上書きもしない', () => {
  const st = memStorage(); const future = JSON.stringify({ v: SAVE_V + 1, zzz: 1 }); st.setItem(keyOf(1), future); const s = new Store(st);
  assert.deepEqual(s.load(1), { ok: false, reason: 'newer' }); assert.equal(s.save(1, newSave()), false); assert.equal(st.getItem(keyOf(1)), future);
  const s2 = new Store(st); assert.equal(s2.save(1, newSave()), false, '新しい Store でも上書きしない'); assert.equal(st.getItem(keyOf(1)), future);
});
t('壊れたデータは .broken に退避', () => {
  const st = memStorage(); st.setItem(keyOf(2), '{oops'); const s = new Store(st);
  assert.deepEqual(s.load(2), { ok: false, reason: 'broken' }); assert.equal(st.getItem(keyOf(2) + '.broken'), '{oops');
  st.setItem(keyOf(3), JSON.stringify({ hello: 1 })); assert.equal(s.load(3).reason, 'broken'); assert.ok(st.getItem(keyOf(3) + '.broken'));
});
t('空きスロット', () => { assert.equal(new Store(memStorage()).load(1).reason, 'none'); });
t('接頭辞のないキーは書けない・消せない', () => {
  const st = spy(); st.setItem('other:key', 'keep'); const s = new Store(st);
  assert.throws(() => s.set('marche:x', '1')); assert.throws(() => s.del('index:x')); assert.equal(st.getItem('other:key'), 'keep');
});
t('設定・計測も dousetsu: のみ', () => {
  const st = spy(); const s = new Store(st); s.setMeta({ settings: { mute: true } }); s.addTelemetry({ k: 'x' }); s.addTelemetry({ k: 'y' }); s.save(1, newSave());
  assert.equal(s.meta().settings.mute, true); assert.equal(s.telemetry().length, 2); for (const k of st._keys) assert.ok(k.startsWith('dousetsu:'), k);
  for (let i = 0; i < 230; i++) s.addTelemetry({ i }); assert.ok(s.telemetry().length <= 200);
});
t('ゲーム一周(自動)でも dousetsu: 以外を触らない', () => {
  const st = spy(); const g = makeGame(5, st); g.persist(1); g.store.addTelemetry({ a: 1 }); g.tel && g.tel('x', {});
  for (const k of st._keys) assert.ok(k.startsWith('dousetsu:'), k);
});

// ---- v3 → v4(EXPANSION §6) ----
const v3 = (stage) => {
  const o = JSON.parse(JSON.stringify(newSave('ユウ', 77)));
  for (const k of ['listeners', 'mods', 'pair', 'desk', 'devices', 'kikakuType', 'ingredients', 'happen', 'sponsor', 'trend']) delete o[k];
  for (const p of o.party) delete p.bench; o.v = 3;
  o.regulars = { nanashi: { on: true, lines: 12, promise: 3 }, haha: { on: true, lines: 5 }, mayoi: { on: true, lines: 40 } };
  if (stage >= 1) o.chapters = { unlocked: 2, cleared: [1] }; if (stage >= 2) o.chapters = { unlocked: 3, cleared: [1, 2] };
  o.party.push({ id: 'mira', on: true, lv: 5, equip: { w: null, a: null, x: null } }); if (!o.party.some(p => p.id === 'yu')) o.party.unshift({ id: 'yu', on: true, lv: 1 });
  return o;
};
t('v3(第2章クリア済み)→ v4: 常連・モデ・机・型が補われ、旧 regulars は残る', () => {
  const m = migrate(v3(2)); assert.equal(m.v, SAVE_V); assert.equal(SAVE_V, 6);
  assert.ok(m.regulars.haha.on && m.regulars.mayoi.on, '旧 regulars は消えない');
  assert.equal(m.listeners.haha.I, 10); assert.equal(m.listeners.mayoi.I, 50, '親密度は 50 で頭打ち'); assert.ok(m.listeners.nanashi.I >= 3 * 5 || m.listeners.nanashi.I === 24);
  assert.deepEqual(m.mods, []); assert.equal(m.desk.w, 4); assert.equal(m.desk.h, 2); assert.ok(m.devices.mic); assert.deepEqual(m.kikakuType, {});
  assert.ok(m.trend && m.trend.tags.length === 2 && m.trend.left > 0);
  assert.ok(m.party.filter(p => p.on).length <= 3); assert.ok(m.party.every(p => typeof p.bench === 'boolean'));
  const again = migrate(JSON.parse(JSON.stringify(m))); assert.deepEqual(again, m, '二度かけても同じ');
});
t('v3(第3章の途中)→ v4 → 保存 → 読み込みで遊べる', () => {
  const o = v3(2); o.sub = 300; o.flags.E36 = true; const st = spy(); st.setItem(keyOf(1), JSON.stringify(o));
  const g = makeGame(2, st); const r = g.store.load(1); assert.ok(r.ok); assert.equal(r.data.v, SAVE_V); g.loadData(r.data); assert.equal(g.save.sub, 300);
  assert.ok(g.save.listeners.haha); assert.ok(g.persist(1)); const r2 = g.store.load(1); assert.ok(r2.ok); assert.equal(r2.data.listeners.haha.I, g.save.listeners.haha.I);
  for (const k of st._keys) assert.ok(k.startsWith('dousetsu:'), '接頭辞違反: ' + k);
});
t('v3(第1章の途中)→ v4: 机と道具は空のまま', () => { const m = migrate(v3(0)); assert.equal(m.desk.w, 0); assert.ok(!m.pair['pico+yu'], '第1章まえはピコの仲は空'); assert.deepEqual(m.devices, {}); });
t('v4 → v5: 出演・装備・ペアの仲・crew が補われる。二度かけても同じ。保存→読み込みで遊べる', () => {
  const m4 = migrate(v3(2)); m4.v = 4; delete m4.crew; m4.pair = {}; m4.party = m4.party.map(p => { const q = { ...p }; delete q.bench; return q; });
  m4.party.push({ id: 'mira', on: true, lv: 5, equip: { w: null, a: null, x: null } }); m4.party = [...new Map(m4.party.map(p => [p.id, p])).values()];
  const m = migrate(JSON.parse(JSON.stringify(m4))); assert.equal(m.v, SAVE_V); assert.ok(m.crew && typeof m.crew.joined === 'object');
  assert.ok((m.pair['pico+yu'] || 0) >= 10, '第1章クリア済みならユウとピコの仲が最初から');
  assert.ok(m.party.filter(p => p.on).length <= 3 && m.party.find(p => p.id === 'yu').on, 'ユウは必ず出る');
  assert.ok(m.party.every(p => typeof p.bench === 'boolean'));
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(m))), m, '二度かけても同じ');
  const st = spy(); st.setItem(keyOf(1), JSON.stringify(m4)); const g = makeGame(2, st); const r = g.store.load(1); assert.ok(r.ok); assert.equal(r.data.v, SAVE_V); g.loadData(r.data);
  assert.ok(g.persist(1)); const r2 = g.store.load(1); assert.ok(r2.ok); assert.deepEqual(r2.data.pair, g.save.pair);
});
t('新規セーブは最新版・仲間は ユウだけ(ピコは第1章の仲間)', () => { const m = migrate({ ...v3(0) }); assert.equal(m.v, SAVE_V); assert.ok(m.party.every(p => ['yu', 'pico', 'mira'].includes(p.id))); });

// ---- v5 → v6(EXPANSION §4・§6:配信デスク) ----
const v5 = (stage) => {   // v5 のセーブ:机の枠は空の形(presets が空配列)、保存 3 つ・案件の進みはまだ無い
  const o = JSON.parse(JSON.stringify(migrate(v3(stage)))); o.v = 5; o.desk = { w: o.desk.w, h: o.desk.h, placed: [], presets: [] }; delete o.sponsor;
  return o;
};
t('v5(第2章クリア済み)→ v6: 机 4×2・保存 3 つ・定番マイク・案件の枠。持ち物と進み具合は残る。二度かけても同じ', () => {
  const o = v5(2); o.devices = { mic: true, ring: true }; o.coins = 777; o.sub = 410; o.crew.joined.chip = true;
  const m = migrate(JSON.parse(JSON.stringify(o))); assert.equal(m.v, 6);
  assert.equal(m.desk.w, 4); assert.equal(m.desk.h, 2); assert.equal(m.desk.presets.length, 3); assert.deepEqual(m.desk.presets, [null, null, null]); assert.deepEqual(m.desk.placed, []);
  assert.deepEqual(m.devices, { mic: true, ring: true }, '持っている機材はそのまま'); assert.deepEqual(m.sponsor, {});
  assert.equal(m.coins, 777); assert.equal(m.sub, 410); assert.ok(m.crew.joined.chip); assert.ok(m.regulars.haha.on && m.listeners.haha, '常連・仲間・お金は消えない');
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(m))), m, '二度かけても同じ');
});
t('v5(第1章クリア済み・マイクなし)→ v6: 机 3×2 になり、定番マイクが渡る', () => {
  const o = v5(1); o.devices = {}; o.desk.w = 0; o.desk.h = 0;
  const m = migrate(o); assert.equal(m.desk.w, 3); assert.equal(m.desk.h, 2); assert.ok(m.devices.mic);
});
t('v5(第1章の途中)→ v6: 机も機材も空のまま。持っていない機材・はみ出す置き方は捨てられる', () => {
  const m0 = migrate(v5(0)); assert.equal(m0.desk.w, 0); assert.deepEqual(m0.devices, {}); assert.equal(m0.desk.presets.length, 3);
  const o = v5(2); o.devices = { mic: true, ring: true, win2: true };
  o.desk.placed = [{ id: 'mic', x: 0, y: 0, rot: 0 }, { id: 'ring', x: 0, y: 0, rot: 0 }, { id: 'win2', x: 3, y: 1, rot: 0 }, { id: 'drone', x: 1, y: 0, rot: 0 }, { id: 'zzz', x: 0, y: 0, rot: 0 }, { id: 'mic', x: 2, y: 0, rot: 0 }];
  const m = migrate(o); assert.deepEqual(m.desk.placed.map(p => p.id), ['mic'], '重なり・はみ出し・持っていない物・知らない物・二重は外れる');
});
t('v5 → v6 → 保存 → 読み込みで、置いた機材と保存 3 つが残り、遊べる(他のキーは触らない)', () => {
  const o = v5(2); o.devices = { mic: true, ring: true, soundproof: true }; const st = spy(); st.setItem(keyOf(1), JSON.stringify(o));
  const g = makeGame(2, st); const r = g.store.load(1); assert.ok(r.ok); assert.equal(r.data.v, SAVE_V); g.loadData(r.data);
  assert.ok(g.deskPlace('mic', 0, 0).ok); assert.ok(g.deskPlace('soundproof', 0, 1, 0).ok); assert.ok(g.deskSave(1)); assert.ok(g.deskRemove('mic')); assert.ok(g.persist(1));
  const r2 = g.store.load(1); assert.ok(r2.ok); assert.deepEqual(r2.data.desk.placed.map(p => p.id), ['soundproof']); assert.deepEqual(r2.data.desk.presets[1].placed.map(p => p.id).sort(), ['mic', 'soundproof']);
  g.loadData(r2.data); assert.ok(g.deskLoad(1)); assert.deepEqual(g.save.desk.placed.map(p => p.id).sort(), ['mic', 'soundproof']);
  for (const k of st._keys) assert.ok(k.startsWith('dousetsu:'), '接頭辞違反: ' + k);
});
t('新しいゲーム:机は空・保存は 3 枠・第1章クリアで 3×2 とマイク、第2章クリアで 4×2', () => {
  const g = makeGame(3); g.autoDialog(); assert.equal(g.save.desk.w, 0); assert.equal(g.save.desk.presets.length, 3); assert.deepEqual(g.save.devices, {});
  g.clearChapter(1); assert.equal(g.save.desk.w, 3); assert.equal(g.save.desk.h, 2); assert.ok(g.save.devices.mic);
  g.clearChapter(2); assert.equal(g.save.desk.w, 4); assert.equal(g.save.desk.h, 2);
});

// ---- 第4章(CH4 §11):セーブ版は上げない。ensureCh4 で項目を整える ----
import { ensureCh4 } from '../../js/data/ch4/ensure.js';
import { modSlots, JOIN_RULES } from '../../js/listeners.js';
t('第4章:SAVE_V は 6 のまま。第3章の終わりの v6 セーブ(ch4 なし)を読むと ch4 が補われ、砂時計の町に立てる', () => {
  assert.equal(SAVE_V, 6);
  const st = spy(); const g = makeGame(31, st); g.save.chapters = { unlocked: 4, cleared: [1, 2, 3] }; g.save.pos = { map: 'sunadokei', x: 26, y: 40, dir: 'up' }; delete g.save.ch4; assert.ok(g.persist(1));
  const raw = JSON.parse(JSON.stringify(new Store(st).load(1).data)); assert.equal(raw.ch4, undefined || raw.ch4); delete raw.ch4;
  const g2 = makeGame(32); g2.loadData(raw); assert.equal(g2.save.pos.map, 'sunadokei'); assert.deepEqual(g2.save.ch4.sand, { P1: 0, P2: 0, P3: 0 }); assert.equal(g2.save.ch4.race.lastSigma, 0.3); assert.equal(g2.save.ch4.cooked.kinds, 0);
});
t('第4章:ensureCh4 は 2 回呼んでも同じ', () => { const a = { ch4: { ingr: { natsume: 3 }, recipes: { nikomi: 1 } } }; ensureCh4(a); const j = JSON.stringify(a); ensureCh4(a); assert.equal(JSON.stringify(a), j); assert.equal(a.ch4.ingr.natsume, 3); assert.equal(a.ch4.recipes.nikomi, 1); });
t('第4章:壊れた ch4(配列・文字列・負の数)を直す', () => {
  for (const bad of [[], 'x', 5, null, { ingr: [], recipes: 'a', cooked: { used: [], n: -4, kinds: 'z' }, race: { lastSigma: -3, best: 'x', clashWin: -1 }, sand: 'P', gates: { rot: { NW: 9, NE: -2 } } }]) {
    const sv = { ch4: bad }; ensureCh4(sv); const c = sv.ch4; assert.equal(Array.isArray(c), false); assert.deepEqual(c.ingr, {}); assert.ok(c.cooked.n >= 0 && c.cooked.kinds >= 0); assert.ok(c.race.lastSigma >= 0.15 && c.race.lastSigma <= 0.85); assert.ok(c.race.best >= 0 && c.race.clashWin >= 0);
    assert.deepEqual(c.sand, { P1: 0, P2: 0, P3: 0 }); assert.ok(c.gates.rot.NW >= 0 && c.gates.rot.NW <= 3 && c.gates.rot.NE >= 0); }
  const sv = { ch4: { ingr: { natsume: 50, kinoko: -1, x: 'a' } } }; ensureCh4(sv); assert.deepEqual(sv.ch4.ingr, { natsume: 9 });
});
t('第4章:BREAK 中の stream.race の往復(陣・キラ歩・σ・橋の残り歩数が戻る)', () => {
  const st = memStorage(); const g = makeGame(33, st); g.autoDialog(); const sv = g.save; Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E57: true, E59: true }); sv.chapters = { unlocked: 4, cleared: [1, 2, 3] }; sv.sub = 400; g.syncFloor();
  sv.pos = { map: 'iseki_ue', x: 4, y: 21, dir: 'right' }; g.startStream('iseki:ue'); for (let i = 0; i < 30 && g.dlg; i++) g.autoDialog();
  const r = g._race; r.kira = 77; r.jin.m1 = 'yu'; r.sigma = 0.44; r.bridge = 12; r.detour = 40;
  g.enterBreak(MAPS.iseki_ue.safehouses[0]); assert.equal(g.mode, 'BREAK'); assert.ok(g.persist(1));
  const g2 = makeGame(34, st); const ld = g2.store.load(1); assert.ok(ld.ok); assert.ok(ld.data.stream && ld.data.stream.race); assert.equal(ld.data.stream.race.path, undefined, '道順は保存しない');
  g2.loadData(ld.data); const r2 = g2._race; assert.ok(r2); assert.equal(r2.kira, 77); assert.equal(r2.jin.m1, 'yu'); assert.equal(r2.sigma, 0.44); assert.equal(r2.bridge, 12); assert.equal(r2.detour, 40);
  assert.ok(g2.cur().hooks.hud(g2) === null || typeof g2.cur().hooks.hud(g2).left === 'string');
});
t('第4章:モデ枠は E57 で 3 つ。dousetsu: 以外のキーを触らない', () => {
  const sv = { chapters: { cleared: [1, 2, 3] }, flags: {} }; assert.equal(modSlots(sv), 2); sv.flags.E57 = true; assert.equal(modSlots(sv), 3);
  const st = spy(); const g = makeGame(35, st); g.save.pos = { map: 'sunadokei', x: 26, y: 40, dir: 'up' }; ensureCh4(g.save); g.persist(1); new Game({ store: new Store(st), now: () => 0 }).store.load(1);
  for (const k of st._keys) assert.ok(k.startsWith('dousetsu:'), '接頭辞 ' + k);
});

// ---- 第5章(CH5 §11):セーブ版は上げない。ensureCh5 で項目を整える ----
import { ensureCh5 } from '../../js/data/ch5/ensure.js';
import { genFloor } from '../../js/data/ch5/gen.js';
t('第5章:SAVE_V は 6 のまま。第4章の終わりの v6 セーブ(ch5 なし)を読むと ch5 が補われ、夜更の町に立てる', () => {
  assert.equal(SAVE_V, 6);
  const st = spy(); const g = makeGame(41, st); g.save.chapters = { unlocked: 5, cleared: [1, 2, 3, 4] }; g.save.pos = { map: 'yofuke', x: 46, y: 43, dir: 'up' }; delete g.save.ch5; assert.ok(g.persist(1));
  const raw = JSON.parse(JSON.stringify(new Store(st).load(1).data)); delete raw.ch5; const g2 = makeGame(42); g2.loadData(raw);
  assert.equal(g2.save.pos.map, 'yofuke'); assert.equal(g2.save.ch5.relay, 0); assert.equal(g2.save.ch5.best, 0); assert.deepEqual(g2.save.ch5.stop, { N: 0, E: 0, S: 0, W: 0 }); assert.equal(g2.save.ch5.song.unlocked, 0); assert.ok(g2.M().id === 'yofuke' && !g2.M().b[g2.M().i(46, 43)]);
});
t('第5章:ensureCh5 は 2 回呼んでも同じ', () => { const a = { ch5: { relay: 30, best: 41, pages: { p1: 1, p3: 1 }, falls: 4, moon: 2, stop: { N: 1 } } }; ensureCh5(a); const j = JSON.stringify(a); ensureCh5(a); assert.equal(JSON.stringify(a), j); assert.equal(a.ch5.relay, 30); assert.equal(a.ch5.stop.S, 0); });
t('第5章:壊れた ch5(配列・文字列・負の数・relay が 15)を直す', () => {
  for (const bad of [[], 'x', 7, null, { relay: -5, best: 'a', pages: [], stop: 'x', song: 9, seen: [1], moon: 99 }]) { const sv = { ch5: bad }; ensureCh5(sv); const c = sv.ch5; assert.equal(Array.isArray(c), false); assert.ok(c.relay >= 0 && c.best >= 0 && c.moon >= 0 && c.moon <= 3); assert.deepEqual(c.pages, {}); assert.deepEqual(c.stop, { N: 0, E: 0, S: 0, W: 0 }); assert.equal(typeof c.song, 'object'); }
  const a = { ch5: { relay: 15, best: 100 } }; ensureCh5(a); assert.equal(a.ch5.relay, 10, 'relay は 10 の倍数に丸める'); const b = { ch5: { relay: 90, best: 40 } }; ensureCh5(b); assert.equal(b.ch5.relay, 40, 'relay は best 以下'); const c = { ch5: { pages: { p1: 1, p11: 1, x: 1 } } }; ensureCh5(c); assert.deepEqual(c.ch5.pages, { p1: 1 });
});
t('第5章:BREAK 中の stream.tower の往復で、同じ種の同じ階が作られる(眠気・塔時刻も戻る)', () => {
  const st = memStorage(); const g = makeGame(43, st); g.autoDialog(); const sv = g.save; Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E74: true }); sv.chapters = { unlocked: 5, cleared: [1, 2, 3, 4] }; sv.ch5.relay = 30; sv.ch5.best = 30;
  g.startStream('tou:shinya'); for (let i = 0; i < 30 && g.dlg; i++) g.autoDialog(); const T = g._tower; assert.equal(T.floor, 30);
  g.live.sleep = 61; g.live.clock = 400; T.clk.bonus = 90; T.opened = { 0: 1 }; T.sideUsed = { night: 1 };
  const M0 = genFloor(T.seed, 37, { tag: T.tag }); const hut = MAPS.tou_relayC.safehouses[0]; g.enterBreak(hut); assert.equal(g.mode, 'BREAK'); assert.ok(g.persist(1));
  const g2 = makeGame(44, st); const ld = g2.store.load(1); assert.ok(ld.ok); assert.ok(ld.data.stream && ld.data.stream.tower); g2.loadData(ld.data); const T2 = g2._tower; assert.ok(T2);
  assert.equal(T2.seed, T.seed); assert.equal(T2.floor, 30); assert.equal(T2.clk.bonus, T.clk.bonus); assert.deepEqual(T2.sideUsed, { night: 1 }); assert.equal(g2.live.sleep, g.live.sleep);
  const M1 = genFloor(T2.seed, 37, { tag: T2.tag }); assert.equal(Buffer.from(M1.g).toString('hex'), Buffer.from(M0.g).toString('hex')); assert.deepEqual(M1.symbols, M0.symbols);
});
t('第5章:dousetsu: 以外のキーを触らない', () => { const st = spy(); const g = makeGame(45, st); g.save.pos = { map: 'yofuke', x: 46, y: 43, dir: 'up' }; ensureCh5(g.save); g.persist(1); new Game({ store: new Store(st), now: () => 0 }).store.load(1); for (const k of st._keys) assert.ok(k.startsWith('dousetsu:'), '接頭辞 ' + k); });

// ---- 「単調さを直す」第0歩(FUN §5・§9):版は 6 のまま。ensureFun で項目を整える ----
import { ensureFun, introOpen, INTRO, everGot } from '../../js/save.js';
const FUN_KEYS = ['spotsEver', 'intro', 'kanban', 'chapterEnd', 'choiceQ'];
t('第0歩:各章のあとの昔の v6 セーブを読んでも、消える機能が無い。撮れ高の記録も引きつぐ', () => {
  assert.equal(SAVE_V, 6);
  for (const cleared of [[1], [1, 2], [1, 2, 3], [1, 2, 3, 4]]) {
    const st = memStorage(), g = makeGame(50, st), sv = g.save; sv.chapters = { unlocked: cleared.length + 1, cleared }; sv.spots = { 'hajimari:none': ['v.cat', 'v.nakasu'] }; sv.mods = ['haha']; sv.kikakuType = { a: { id: 'vote' } }; sv.devices = { mic: true }; sv.flags.E02 = true; assert.ok(g.persist(1));
    const raw = new Store(st).load(1).data; for (const k of FUN_KEYS) delete raw[k];
    const h = makeGame(51); h.loadData(raw); const s = h.save;
    for (const id of INTRO) assert.ok(introOpen(s, id), `${cleared.length} 章のあと:${id}`); assert.equal(s.intro.at, null);
    assert.deepEqual(s.spotsEver, { 'hajimari:none': ['v.cat', 'v.nakasu'] }); assert.ok(everGot(s, 'v.cat') && !everGot(s, 'v.bell')); assert.deepEqual(s.mods, ['haha']); assert.deepEqual(s.kikakuType, { a: { id: 'vote' } }); assert.ok(s.devices.mic);
    h.dlg = null; h.setScreen(null); h.setMode('OFF'); h.openPlan(); for (const re of [/^デスク/, /^モデレーター|^企画の型/, /^スポンサー/, /^出演/]) assert.ok(h.screen.rows.some(r => re.test(r.t)), String(re));
  }
});
t('第0歩:これから第1章をクリアする人は、クリアの前は「開いた」にならない。順番の仕組み(at)がある記録は、勝手に全部開かない', () => {
  const sv = newSave(); assert.ok(INTRO.every(id => !introOpen(sv, id)));
  sv.chapters.cleared.push(1); sv.intro.at = 2; sv.intro.seen = { desk: 1 }; ensureFun(sv); assert.ok(introOpen(sv, 'desk') && !introOpen(sv, 'mods'));
  const g = makeGame(52); g.autoDialog(); g.clearChapter(1); assert.ok(INTRO.every(id => introOpen(g.save, id)), '仕組みが入る前にクリアした人は、全部開いたまま');
});
t('第0歩:ensureFun は 2 回呼んでも同じ。壊れた形を直す', () => {
  const sv = newSave(); sv.chapters.cleared = [1]; sv.kanban = { ch: 1, temp: 'dou', kind: 'crit', name: '会心', score: 40 }; sv.chapterEnd = 1; ensureFun(sv); const j = JSON.stringify(sv); ensureFun(sv); assert.equal(JSON.stringify(sv), j); assert.equal(sv.kanban.temp, 'dou'); assert.equal(sv.chapterEnd, 1);
  for (const bad of [[], 'x', 5, null, { a: 3 }]) { const o = newSave(); for (const k of FUN_KEYS) o[k] = bad; ensureFun(o); assert.deepEqual(o.spotsEver, {}); assert.equal(o.kanban, null); assert.equal(o.chapterEnd, 0); assert.deepEqual(o.choiceQ, []); assert.equal(o.intro.n, 0); }
});
t('第0歩:撮れ高を取ると spotsEver にも残り、配信ごとの一覧を空にしても、常連の条件と「はじめて」の判定に使える', () => {
  const g = makeGame(53); g.autoDialog(); g.startStream('hajimari:none'); g.autoDialog(); g.takeSpotIf(g.spotById('v.nakasu')); g.autoDialog(); assert.deepEqual(g.save.spotsEver['hajimari:none'], ['v.nakasu']); g.save.spots = {}; assert.ok(everGot(g.save, 'v.nakasu')); assert.ok(JOIN_RULES['tsuri-oji'](g));
});
t('第0歩:BREAK の往復で Vmax0・Vcnt の面積が残る。Vmax0 の無い途中セーブも読める', () => {
  const st = memStorage(), g = makeGame(54, st); g.autoDialog(); g.startStream('hajimari:none'); g.autoDialog(); const L = g.live; assert.equal(L.Vmax0, L.Vmax); g.advClock(30); L.Vmax = Math.floor(L.Vmax * 1.25); L.V = L.Vmax; g.advClock(30);
  assert.equal(L.cntOf(L.Vmax), L.Vmax0 + 0.3 * (L.Vmax - L.Vmax0)); assert.ok(L.avgCnt() < L.avg()); g.enterBreak(MAPS.uramori.safehouses[0], true); g.persist(1);
  const raw = new Store(st).load(1).data, h = makeGame(55); h.loadData(JSON.parse(JSON.stringify(raw))); assert.equal(h.live.Vmax0, L.Vmax0); assert.equal(h.live.avgCnt(), L.avgCnt());
  delete raw.live.Vmax0; delete raw.live.areaCnt; const k = makeGame(56); k.loadData(raw); assert.equal(k.live.Vmax0, L.Vmax); assert.equal(k.live.avgCnt(), L.avg());
});
t('第0歩:checkpoint(配信の途中の保存)は、塔の同じ階・同じ眠気から続く。会話や画面のあいだは書かない', () => {
  const st = memStorage(), g = makeGame(57, st); g.autoDialog(); const sv = g.save; Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E72: true, E74: true }); sv.chapters = { unlocked: 5, cleared: [1, 2, 3, 4] }; sv.ch5.relay = 30; sv.ch5.best = 30;
  g.startStream('tou:shinya'); g.autoDialog(); g.live.sleep = 58; g.say(['x']); assert.equal(g.checkpoint(), false); g.autoDialog(); assert.equal(g.checkpoint(), true); assert.equal(g.mode, 'LIVE_FIELD');
  const h = makeGame(58); h.loadData(new Store(st).load(1).data); assert.equal(h.mode, 'BREAK'); assert.equal(h._tower.floor, 30); assert.equal(h.live.sleep, g.live.sleep); h.resumeLive(); assert.equal(h.mode, 'LIVE_FIELD'); assert.deepEqual(h.save.pos, g.save.pos);
});
t('第0歩:章の終わりの画面で閉じると、同じ画面から始まり、「もどる」と消える。クリアは 1 回だけ', () => {
  const st = memStorage(), g = makeGame(59, st); g.autoDialog(); g.save.bossDown = true; g.save.flags.E18 = true; g.showChapterEnd(1); assert.equal(g.screen.n, 1);
  const h = makeGame(60, st); h.loadData(new Store(st).load(1).data); assert.equal(h.mode, 'END'); assert.equal(h.screen.type, 'ending'); assert.deepEqual(h.save.chapters, { unlocked: 2, cleared: [1] }); assert.equal(h.store.telemetry().filter(e => e.type === 'ch1clear').length, 1);
  h.setMode('OFF'); h.setScreen(null); h.afterEnding(); const k = makeGame(61, st); k.loadData(new Store(st).load(1).data); assert.equal(k.mode, 'OFF'); assert.equal(k.save.chapterEnd, 0);
});
t('第0歩:切り抜きの届け先(nextV0Mul・nextClip)は、次の配信 1 回だけに効く', () => {
  const g = makeGame(62); g.autoDialog(); g.save.sub = 400; const a = g.estimate('hajimari:none').V0; g.save.nextV0Mul = 1.25; g.save.nextClip = { to: 'core', title: 'x', safeSec: 180 }; const b = g.estimate('hajimari:none').V0; assert.ok(b > a * 1.2);
  g.startStream('hajimari:none'); g.autoDialog(); assert.equal(Math.floor(g.live.V), b); assert.equal(g.live.lose(0.5), 0); g.live.clock = 181; assert.ok(g.live.lose(0.1) > 0); assert.equal(g.save.nextV0Mul, 1); assert.equal(g.save.nextClip, null); assert.equal(g.live.fromClip.to, 'core');
});
console.log(`save: ${n} tests PASS`);
