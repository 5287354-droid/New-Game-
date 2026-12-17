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
console.log(`save: ${n} tests PASS`);
