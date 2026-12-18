// セーブ: 往復・旧版からの移行・新しい版は触らない・壊れたデータの退避・キー接頭辞の番人
import assert from 'node:assert/strict';
import { Game } from '../../js/core.js';
import { Store, migrate, newSave, keyOf, SLOTS } from '../../js/save.js';
import { SAVE_V, KEY_PREFIX } from '../../js/params.js';
import { makeGame, memStorage } from './bot.mjs';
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
console.log(`save: ${n} tests PASS`);
