// 全問の検査。 node tools/test.js [章…]   答えがひとつ・推理だけで解ける・なわばりがつながっている・ルールどおり
const fs = require('fs'), E = require('../js/engine.js'); global.window = {}; require('../js/puzzles.js'); const P = global.window.PUZZLES;
let bad = 0, n = 0; const t0 = Date.now(), fail = (id, m) => { bad++; console.log('NG', id, m); };
for (const c of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(P)) for (const k of ['stage', 'free']) P[c][k].forEach((s, i) => {
  const id = `${c}/${k}/${i}`, p = E.unpack(s), N = p.n, { n4, n8 } = E.geo(N), S = new Set(p.sol); n++;
  if (E.pack(p) !== s) fail(id, '詰め直しが合わない'); if (p.reg.length !== N * N || p.sol.length !== N * p.k) fail(id, '大きさ');
  for (let r = 0; r < N; r++) { const cells = p.reg.map((x, j) => x === r ? j : -1).filter(j => j >= 0), q = [cells[0]], seen = new Set(q); while (q.length) for (const j of n4[q.pop()]) if (p.reg[j] === r && !seen.has(j)) { seen.add(j); q.push(j); }
    if (seen.size !== cells.length) fail(id, 'なわばりが切れている'); if (cells.filter(j => S.has(j)).length !== p.k) fail(id, 'なわばりの数'); if (cells.every(j => p.fog.includes(j))) fail(id, '全部が霧のなわばり');
    if (p.sol.filter(j => (j / N | 0) === r).length !== p.k || p.sol.filter(j => j % N === r).length !== p.k) fail(id, '行か列の数'); }
  if (p.sol.some(j => n8[j].some(x => S.has(x)))) fail(id, 'となり合っている');
  for (const x in p.clue) if (S.has(+x) || p.clue[x] !== n8[x].filter(j => S.has(j)).length || p.fog.includes(+x)) fail(id, '足あと');
  const r = E.solve(p); if (!r.ok || r.cats.join() !== p.sol.join()) fail(id, '推理で解けない'); const g = E.solve(p, { c1: 1.5, c2: 3, c3: 3, c4: 4 }[c] || 5); if (!g.ok) fail(id, '町の難しさをこえている'); if (g.score !== p.score) fail(id, '点数');
  const so = E.solutions(p, 2, 4e7); if (!so.exhausted) fail(id, '数えきれない'); else if (so.length !== 1 || so[0].join() !== p.sol.join()) fail(id, '答えが' + so.length);
  for (let t = 1; t < 8; t++) { const q = E.turn(p, t), z = E.solve(q); if (!z.ok || z.cats.join() !== q.sol.join()) fail(id, '向き' + t + 'で解けない'); }
});
console.log(bad ? `NG ${bad}` : 'OK', n + '問', ((Date.now() - t0) / 1000).toFixed(1) + 's'); process.exit(bad ? 1 : 0);
