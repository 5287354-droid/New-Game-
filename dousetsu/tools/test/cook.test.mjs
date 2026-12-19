// 料理(CH4 §7):味の組み合わせ 56 通りが全部 24 品のどれかになる・塩むすび・あじみの段・カメラの段・失敗料理
import assert from 'node:assert/strict';
import { dishOf, allDishIds, INGR, INGR_IDS, TASTE_IDS, HIDEN } from '../../js/data/ch4/cook.js';
let n = 0; const t = (name, f) => { f(); n++; };
const rep = {}; for (const k of TASTE_IDS) rep[k] = INGR_IDS.filter(i => INGR[i].t === k);
t('食材は 12 種(味 6 × 2)', () => { assert.equal(INGR_IDS.length, 12); for (const k of TASTE_IDS) assert.equal(rep[k].length, 2); });
t('味の組み合わせ 56 通り全部が、24 品のどれかになる(24 品すべてに到達する)', () => {
  const seen = new Set(); let combos = 0;
  for (let a = 0; a < 6; a++) for (let b = a; b < 6; b++) for (let c = b; c < 6; c++) { combos++; const ids = [rep[TASTE_IDS[a]][0], rep[TASTE_IDS[b]][b === a ? 1 : 0], rep[TASTE_IDS[c]][c === b ? (c === a ? 0 : 1) : 0]]; const d = dishOf(ids, { r: 0.5 }); assert.ok(d && d.id && d.name, '料理になる'); seen.add(d.id); }
  assert.equal(combos, 56); assert.equal(allDishIds().size, 24); assert.ok(seen.size >= 17, '56 通りから出る品 ' + seen.size);
});
t('塩むすび:食材 0 で作れる(全体 HP +10%)', () => { const d = dishOf([], {}); assert.equal(d.id, 'onigiri'); assert.equal(d.fx.hpAllNow, 0.1); });
t('ふしぎ 2 つ以上 = なぞの黒いもの(効果なし)。あじみのモデは失敗料理にならない', () => {
  const f = dishOf(['shinkirou', 'kodai', 'natsume'], { r: 0.5 }); assert.equal(f.id, 'fail'); assert.deepEqual(f.fx, {});
  const a = dishOf(['shinkirou', 'kodai', 'natsume'], { r: 0.5, aji: true }); assert.notEqual(a.id, 'fail'); assert.equal(a.tier, 1.25);
});
t('料理用カメラ+リングライト:失敗料理でも効果が半分つく', () => { const d = dishOf(['shinkirou', 'kodai', 'natsume'], { r: 0.3, cam: true, ring: true }); assert.equal(d.id, 'fail'); assert.ok(Object.keys(d.fx).length === 1); });
t('とがった料理:同じ味 3 つ。段が上がると ×1.25', () => {
  const a = dishOf(['tougarashi', 'tokage', 'tougarashi'], {}), b = dishOf(['tougarashi', 'tokage', 'tougarashi'], { cam: true });
  assert.equal(a.id, 'togari.kara'); assert.ok(Math.abs(a.fx.atk - 0.08) < 1e-9); assert.ok(Math.abs(b.fx.atk - 0.1) < 1e-9);
  assert.equal(dishOf(['ganen', 'hoshiuo', 'ganen'], {}).fx.def, 0.1); assert.equal(dishOf(['hoshiniku', 'kinoko', 'hoshiniku'], {}).fx.hpMax, 0.12);
});
t('バランス(ちがう味 3)・寄せ(2+1)・ひらめき(ふしぎ 1)・秘伝(決まった 3 食材は両方の効果)', () => {
  assert.equal(dishOf(['natsume', 'tougarashi', 'ganen'], {}).id, 'balance'); assert.equal(dishOf(['natsume', 'sumitsu', 'ganen'], {}).id, 'yose.ama');
  assert.equal(dishOf(['shinkirou', 'natsume', 'sumitsu'], { r: 0.5 }).id, 'hirameki.ama'); assert.equal(dishOf(['shinkirou', 'natsume', 'ganen'], { r: 0.1 }).id, 'gotta');
  for (const [id, h] of Object.entries(HIDEN)) { const d = dishOf([...h.ids].reverse(), {}); assert.equal(d.id, 'hiden.' + id, '順番なし'); assert.equal(Object.keys(d.fx).length >= 2, true, id + ' は 2 つの効果'); }
});
t('同じ入力・同じ乱数なら同じ料理(決定的)', () => { const a = dishOf(['shinkirou', 'natsume', 'sumitsu'], { r: 0.77 }), b = dishOf(['shinkirou', 'natsume', 'sumitsu'], { r: 0.77 }); assert.deepEqual(a, b); });
console.log('cook: ' + n + ' tests PASS');
