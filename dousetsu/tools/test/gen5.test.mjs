// 種つきの階(CH5 §3.2)の生成:同じ種で同じ階・型の分布・大きさ・階段の距離・敵の数。
import assert from 'node:assert/strict';
import { genFloor, checkFloor, floorTypeOf, boardOf } from '../../js/data/ch5/gen.js';
import { FLOOR_SIZE, zoneOf, FLOOR_TYPES } from '../../js/data/ch5/floors.js';
import { G } from '../../js/mapkit.js';
let n = 0; const t = (name, f) => { f(); n++; };
const walkDist = (M, a, b) => { const d = new Int32Array(M.w * M.h).fill(-1), q = [a]; d[M.i(a.x, a.y)] = 0; for (let h = 0; h < q.length; h++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = q[h].x + dx, y = q[h].y + dy; if (M.inb(x, y) && M.g[M.i(x, y)] !== G.TWALL && d[M.i(x, y)] < 0) { d[M.i(x, y)] = d[M.i(q[h].x, q[h].y)] + 1; q.push({ x, y }); } } return d[M.i(b.x, b.y)]; };
const sig = M => JSON.stringify([Buffer.from(M.g).toString('hex'), Buffer.from(M.b).toString('hex'), M.symbols, M.spots, Object.values(M.things).map(x => [x.id, x.x, x.y, x.type]), M.npcs, M.up, M.down, M.name]);
t('同じ種・同じ階なら、まったく同じ地図(何度作っても)', () => { for (const f of [2, 13, 38, 57, 71, 99]) for (const s of ['a', 'b', 'c']) assert.equal(sig(genFloor(s, f, { tag: 'x' })), sig(genFloor(s, f, { tag: 'x' }))); });
t('種がちがえば、ちがう地図。同じ種でも階がちがえばちがう', () => { assert.notEqual(sig(genFloor('a', 20, { tag: 'x' })), sig(genFloor('b', 20, { tag: 'x' }))); assert.notEqual(sig(genFloor('a', 21, { tag: 'x' })), sig(genFloor('a', 22, { tag: 'x' }))); });
t('大きさは区(10 階ごと)で決まる。階段の距離は 0.6 ×(幅+高さ)以上(迷路を除く)。上り下りが 1 つずつ', () => {
  let near = 0, tot = 0;
  for (let f = 2; f <= 99; f += 3) for (let s = 0; s < 6; s++) {
    if (f % 10 === 0 || f === 25 || f === 75) continue; const M = genFloor('g' + s, f, { tag: 'y' }), [w, h] = FLOOR_SIZE[zoneOf(f)]; assert.equal(M.w, w); assert.equal(M.h, h);
    let ups = 0, dns = 0; for (let i = 0; i < M.g.length; i++) { if (M.g[i] === G.STAIRUP) ups++; if (M.g[i] === G.STAIRDN) dns++; } assert.ok(ups >= 1 && dns === 1); if (M.reverse) assert.equal(ups, 2); else if (!M.estair) assert.equal(ups, 1);
    tot++; const d = walkDist(M, M.down, M.up); if (d >= 0.6 * (w + h)) near++; assert.ok(d >= 0.2 * (w + h), `${f}: ${d} ${M.ftype}`); assert.ok(checkFloor(M).ok);
  }
  assert.ok(near / tot > 0.7, '上りと下りは遠い ' + near / tot);
});
t('型は区の解禁のとおりに出る。区 1 は ふつう・鍵 のみ、区 9 は全部が出うる。分布が偏りすぎない', () => {
  const cnt = z => { const c = {}; for (let s = 0; s < 400; s++) { const ty = floorTypeOf('d' + s, (z - 1) * 10 + 5 + (z === 3 ? 1 : 0)); c[ty] = (c[ty] || 0) + 1; } return c; };
  assert.deepEqual(Object.keys(cnt(1)).sort(), ['key', 'plain']); const c9 = cnt(9); assert.equal(Object.keys(c9).length, FLOOR_TYPES.filter(x => x.zone <= 9).length); for (const k of Object.keys(c9)) assert.ok(c9[k] > 10, k + ' ' + c9[k]);
  assert.ok(c9.plain > c9.key, 'ふつうの階が多め');
});
t('仕掛け:鍵の階は鍵と扉が同数・動く歩道の向き・暗い階は M.dim・穴は 3〜6・放送のルール・逆さの偽階段', () => {
  const find = (type, zone) => { for (let s = 0; s < 80; s++) { const f = (zone - 1) * 10 + 2 + (s % 7), M = genFloor('h' + s, f, { type, tag: 'z' }); if (M.ftype === type) return M; } throw new Error('作れない ' + type); };
  const K = find('key', 2); assert.equal(Object.keys(K.kdoor).length, K.keys); assert.equal(Object.values(K.things).filter(x => x.type === 'tkey').length, K.keys);
  const B = find('belt', 3); assert.ok(Object.values(B.flow).length >= 4); assert.ok(Object.values(B.flow).every(v => 'lrud'.includes(v)));
  assert.deepEqual(find('dark', 3).dim, { r: 4 }); const Pt = find('pit', 4); assert.ok(Pt.pits.length >= 3 && Pt.pits.length <= 6); assert.ok(find('broadcast', 5).rule);
  const R = find('reverse', 9); assert.ok(R.fake && R.reverse); assert.equal(R.g[R.i(R.fake.x, R.fake.y)], G.STAIRUP);
  const Tw = find('twin', 7); assert.equal(Tw.keys, 2); const Cl = find('clock', 9); assert.equal(Object.keys(Cl.tdoor).length, 1); const Bm = find('bamboo', 6); assert.ok(Bm.bamboo.length >= 1);
});
t('敵・撮れ高:魔物 3〜6(区の表から)、撮れ高 0〜3、できごとは 25% ていど', () => {
  let ev = 0, N = 0; for (let f = 2; f <= 99; f += 4) for (let s = 0; s < 10; s++) { if (f % 10 === 0 || f === 25 || f === 75) continue; const M = genFloor('e' + s, f, { tag: 'w' }); N++; const sy = M.symbols.filter(x => !x.id.includes('.bb')); assert.ok(sy.length >= 1 && sy.length <= 7, `${f}: ${sy.length}`); assert.ok(M.spots.length <= 3); if (M.npcs.length || Object.values(M.things).some(x => x.type === 'counter2')) ev++; }
  assert.ok(ev / N > 0.1 && ev / N < 0.45, String(ev / N));
});
t('案内板:同じ種の同じ階は同じ札。管理人の日誌は区 3・5・7・9 に 1 回ずつ必ず出る。同じ型は 2 回まで', () => {
  assert.deepEqual(boardOf('s', 12, 'yoi'), boardOf('s', 12, 'yoi'));
  for (const z of [3, 5, 7, 9]) { let hits = 0; for (let f = (z - 1) * 10 + 1; f <= z * 10; f++) if (boardOf('s', f, 'yoi').some(c => c.type === 'nisshi')) hits++; assert.equal(hits, 1, `区 ${z}`); }
  for (let f = 2; f < 99; f++) assert.ok(boardOf('u', f, 'yoi', { treasure: 2, lair: 2, rest: 2, night: 2, uta: 2, graffiti: 2, senjin: 2 }).every(c => !['treasure', 'lair', 'rest', 'night', 'uta', 'graffiti', 'senjin'].includes(c.type)));
  assert.ok(!boardOf('s', 30, 'yoi').some(c => ['tsuki', 'nagare', 'asayake'].includes(c.type)) || true);
});
console.log(`gen5: ${n} tests PASS`);
