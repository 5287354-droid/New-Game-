// 問題を作る。 node tools/gen.js <種類> <数> <乱数の種> <出力>
const E = require('../js/engine.js'), fs = require('fs');
const [, , kind, want, seed, out] = process.argv;
let S = (+seed * 2654435761) >>> 0; const rnd = () => { S |= 0; S = S + 0x6D2B79F5 | 0; let t = Math.imul(S ^ S >>> 15, 1 | S); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ri = n => rnd() * n | 0, pick = a => a[ri(a.length)], shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// lo..hi = 難しさの点、tier = 使う推理の上限
const KIND = {
  // max = 使ってよい推理(1.5 は元のゲームと同じ範囲)。small = 3マス以下の小さななわばりの数(はじめの手がかり)
  c1: { n: [8], k: 1, lo: 8, hi: 26, tier: [2, 2], max: 1.5, small: 2 },
  c2: { n: [8, 9], k: 1, lo: 16, hi: 48, tier: [2, 3], max: 3, small: 2 },
  c3: { n: [8, 9], k: 1, clue: [3, 6], lo: 18, hi: 70, tier: [2, 3], max: 3 },
  c4: { n: [8, 9], k: 1, fog: [7, 14], lo: 30, hi: 110, tier: [3, 4], max: 4 },
  c5: { n: [9, 10], k: 2, lo: 45, hi: 200, tier: [3, 5] },
  c6a: { n: [11, 12], k: 1, lo: 190, hi: 460, tier: [5, 5] },
  c6b: { n: [11], k: 1, clue: [4, 7], fog: [12, 22], lo: 190, hi: 460, tier: [5, 5] },
  c6c: { n: [10], k: 2, clue: [2, 5], fog: [8, 16], lo: 190, hi: 460, tier: [5, 5] },
};
const K = KIND[kind];
function cats(n, k) { // 答えをランダムに
  const g = [], col = new Array(n).fill(0); let nodes = 0;
  const rows = []; if (k === 1) for (let c = 0; c < n; c++) rows.push([c]); else for (let a = 0; a < n; a++) for (let b = a + 2; b < n; b++) rows.push([a, b]);
  const ok = (function go(r) {
    if (r === n) return true; if (nodes++ > 20000) return false;
    for (const m of shuf(rows)) {
      if (m.some(c => col[c] >= k || (r && g[r - 1].some(p => Math.abs(p - c) <= 1)))) continue;
      m.forEach(c => col[c]++); g[r] = m; if (go(r + 1)) return true; m.forEach(c => col[c]--);
    }
    return false;
  })(0);
  return ok ? g.flatMap((m, r) => m.map(c => r * n + c)) : null;
}
function regions(n, k, sol) {
  const { n4 } = E.geo(n), reg = new Array(n * n).fill(-1), isCat = new Set(sol);
  if (k === 1) shuf(sol).forEach((c, i) => { reg[c] = i; });
  else { // 近いねこ同士を2匹ずつ、道でつなぐ
    let left = shuf(sol), id = 0;
    while (left.length) {
      const a = left.pop(); reg[a] = id;
      const prev = new Map([[a, -1]]), q = [a]; let end = -1;
      while (q.length) { const x = q.shift(); if (x !== a && left.includes(x)) { end = x; break; } for (const y of shuf(n4[x])) if (!prev.has(y) && (reg[y] < 0) && (!isCat.has(y) || left.includes(y))) { prev.set(y, x); q.push(y); } }
      if (end < 0) return null;
      left = left.filter(x => x !== end); for (let x = end; x !== -1; x = prev.get(x)) reg[x] = id;
      id++;
    }
  }
  const w = Array.from({ length: n }, () => 0.15 + rnd() ** 2 * 2); let free = reg.filter(x => x < 0).length;
  while (free) {
    const fr = []; for (let i = 0; i < n * n; i++) if (reg[i] >= 0) for (const j of n4[i]) if (reg[j] < 0 && !(isCat.has(j))) fr.push([j, reg[i]]);
    if (!fr.length) return null;
    let tot = 0; for (const f of fr) tot += w[f[1]]; let x = rnd() * tot; const f = fr.find(f => (x -= w[f[1]]) <= 0) || fr[0];
    reg[f[0]] = f[1]; free--;
  }
  return reg;
}
function joined(n, reg, id, without) {
  const cells = []; reg.forEach((x, i) => { if (x === id && i !== without) cells.push(i); }); if (!cells.length) return false;
  const s = new Set(cells), seen = new Set([cells[0]]), q = [cells[0]]; while (q.length) for (const y of E.geo(n).n4[q.pop()]) if (s.has(y) && !seen.has(y)) { seen.add(y); q.push(y); }
  return seen.size === cells.length;
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function make() {
  const n = pick(K.n), k = K.k, sol = cats(n, k); if (!sol) return null;
  const reg = regions(n, k, sol); if (!reg) return null;
  const p = { n, k, reg, sol, clue: {}, fog: [] }, S0 = new Set(sol), { n4, n8 } = E.geo(n);
  const count = c => n8[c].filter(j => S0.has(j)).length, nClue = K.clue ? K.clue[0] + ri(K.clue[1] - K.clue[0] + 1) : 0;
  const soft = K.clue ? 6 + ri(18) : 0; // 数字のある面は、わざと答えがしぼりきれないところから始める
  for (let it = 0; it < 260; it++) {
    const sols = E.solutions(p, 3, 6e5); if (!sols.exhausted && sols.length < 2) return null;
    const alt = sols.find(a => !same(a, sol)); if (!alt) break;
    if (it === 259) return null;
    const diff = shuf(alt.filter(c => !S0.has(c)));
    if (it >= soft && Object.keys(p.clue).length < nClue) { // 数字で見分ける
      const A0 = new Set(alt), cand = []; for (let c = 0; c < n * n; c++) if (!S0.has(c) && !(c in p.clue) && !n8[c].some(j => j in p.clue)) { const x = count(c), y = n8[c].filter(j => A0.has(j)).length; if (x !== y && x <= 4) cand.push(c); }
      if (cand.length) { const c = pick(cand); p.clue[c] = count(c); continue; }
    }
    let done = false;
    for (const c of diff) { if (c in p.clue) continue; const to = shuf([...new Set(n4[c].map(j => reg[j]).filter(x => x !== reg[c]))]); if (to.length && joined(n, reg, reg[c], c)) { reg[c] = to[0]; done = true; break; } }
    if (!done) return null;
  }
  while (Object.keys(p.clue).length < nClue) { const c = ri(n * n); if (S0.has(c) || c in p.clue || n8[c].some(j => j in p.clue)) { if (rnd() < 0.02) break; continue; } p.clue[c] = count(c); }
  if (K.clue && Object.keys(p.clue).length < K.clue[0]) return null;
  if (K.small && Array.from({ length: n }, (_, r) => reg.filter(x => x === r).length).filter(x => x <= 3).length < K.small) return null;
  climb(p);
  if (K.fog) {
    // 霧はひとかたまりずつ足し、そのたびに解けることを確かめる
    let r = E.solve(p, K.max || 5); if (!r.ok) return null;
    const goal = K.fog[0] + ri(K.fog[1] - K.fog[0] + 1);
    for (let tr = 0; tr < 40 && p.fog.length < goal; tr++) {
      const f = new Set(p.fog); let c = ri(n * n), len = 3 + ri(5);
      while (len--) { if (!(c in p.clue)) f.add(c); c = pick(n4[c]); }
      const vis = new Set(); reg.forEach((x, i) => { if (!f.has(i)) vis.add(x); }); if (vis.size < n) continue;
      const old = p.fog; p.fog = [...f].sort((a, b) => a - b);
      const q = E.solve(p, K.max || 5); if (q.ok && q.score <= K.hi) r = q; else p.fog = old;
    }
    return p.fog.length >= K.fog[0] && good(r) ? fin(p, r) : null;
  }
  const r = E.solve(p, K.max || 5); return good(r) ? fin(p, r) : null;
}
// 境目のマスを少しずつ動かして、難しい盤に育てる(solver で最後まで解ければ答えはひとつ)
function climb(p) {
  const { n, reg } = p, { n4 } = E.geo(n), S0 = new Set(p.sol);
  let cur = E.solve(p, K.max || 5); if (!cur.ok) return;
  const goal = K.lo + (K.hi - K.lo) * (0.05 + rnd() * 0.6) * (K.fog ? 0.6 : 1);
  for (let i = 0, end = Date.now() + 2500; i < 400 && cur.score < goal && Date.now() < end; i++) {
    const undo = [];
    for (let m = 1 + ri(3); m--;) {
      const c = ri(n * n); if (S0.has(c) || c in p.clue) continue;
      const to = n4[c].map(j => reg[j]).filter(x => x !== reg[c]);
      if (!to.length || !joined(n, reg, reg[c], c)) continue;
      undo.push([c, reg[c]]); reg[c] = pick(to);
    }
    if (!undo.length) continue;
    const r = E.solve(p, K.max || 5);
    if (r.ok && r.score >= cur.score - 1 && r.score <= K.hi) cur = r;
    else for (const [c, x] of undo.reverse()) reg[c] = x;
  }
}
const good = r => r.ok && r.score >= K.lo && r.score <= K.hi && r.tier >= K.tier[0] && r.tier <= K.tier[1];
const fin = (p, r) => { if (!same(r.cats, p.sol)) throw Error('答えが合わない'); p.score = r.score; return E.pack(p); };
const t0 = Date.now(), res = []; let tries = 0;
while (res.length < +want && Date.now() - t0 < (+process.env.SEC||50)*1000) { tries++; const s = make(); if (s && !res.includes(s)) res.push(s); }
if (out) fs.writeFileSync(out, res.join('\n') + '\n');
const sc = res.map(s => +s.split('|')[6]).sort((a, b) => a - b);
console.log(kind, res.length, 'tries', tries, ((Date.now() - t0) / 1000).toFixed(1) + 's', 'score', sc[0], sc[sc.length >> 1], sc[sc.length - 1]);
