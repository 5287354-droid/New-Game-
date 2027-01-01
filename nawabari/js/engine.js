/* なわばりねこ — ルールと推理の本体(画面なし)。ブラウザと node の両方で使う。
   盤: {n, k, reg[], sol[], clue{マス:数}, fog[]}  k = 行・列・なわばりごとのねこの数
   状態 v[]: 0 まだ / 1 ねこ / 2 いない
   solver は「人がたどれる推理」だけを使い、当てずっぽうは使わない。 */
(function (root, make) { const m = make(); if (typeof module === 'object') module.exports = m; else root.Engine = m; })(this, function () {
  'use strict';
  const near = new Map();
  function geo(n) {
    if (near.has(n)) return near.get(n);
    const n8 = [], n4 = [];
    for (let i = 0; i < n * n; i++) {
      const r = i / n | 0, c = i % n, a = [], b = [];
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        if (!x && !y) continue;
        const R = r + y, C = c + x;
        if (R < 0 || C < 0 || R >= n || C >= n) continue;
        a.push(R * n + C); if (!x || !y) b.push(R * n + C);
      }
      n8.push(a); n4.push(b);
    }
    const g = { n8, n4, n8s: n8.map(a => new Set(a)) };
    near.set(n, g); return g;
  }

  /* ---- 推理用の状態 ---- */
  class State {
    constructor(p, v, fog) {
      this.p = p; this.n = p.n; this.k = p.k; this.g = geo(p.n);
      this.v = v ? Array.from(v) : new Array(p.n * p.n).fill(0);
      this.fog = new Set(fog || p.fog || []);
      for (const c in p.clue || {}) this.v[+c] = 2;
      this.build();
    }
    build() {
      const { n, k, p, fog } = this, gs = [];
      for (let r = 0; r < n; r++) gs.push({ t: 'row', id: r, cells: Array.from({ length: n }, (_, c) => r * n + c), q: k, exact: true });
      for (let c = 0; c < n; c++) gs.push({ t: 'col', id: c, cells: Array.from({ length: n }, (_, r) => r * n + c), q: k, exact: true });
      const by = Array.from({ length: n }, () => []);
      for (let i = 0; i < n * n; i++) if (!fog.has(i)) by[p.reg[i]].push(i);
      by.forEach((cells, id) => gs.push({ t: 'reg', id, cells, q: k, exact: !fog.size || !cells.some(i => this.g.n4[i].some(j => fog.has(j))) }));
      for (const c in p.clue || {}) gs.push({ t: 'clue', id: +c, cells: this.g.n8[+c], q: p.clue[c], exact: true });
      this.gs = gs;
      this.of = Array.from({ length: n * n }, () => []);
      gs.forEach((g, i) => g.cells.forEach(c => this.of[c].push(i)));
      this.recount();
    }
    recount() {
      this.need = this.gs.map(g => g.q - g.cells.reduce((s, c) => s + (this.v[c] === 1), 0));
      this.open = this.gs.map(g => g.cells.reduce((s, c) => s + (this.v[c] === 0), 0));
    }
    opens(gi) { return this.gs[gi].cells.filter(c => this.v[c] === 0); }
    clash(a, b) { // 両方がねこ、はありえない
      if (this.g.n8s[a].has(b)) return true;
      const x = this.of[a], y = this.of[b];
      for (const i of x) if (this.need[i] === 1 && y.includes(i)) return true;
      return false;
    }
    setX(c) { if (this.v[c]) return false; this.v[c] = 2; for (const g of this.of[c]) this.open[g]--; return true; }
    setCat(c) { this.v[c] = 1; for (const g of this.of[c]) { this.open[g]--; this.need[g]--; } }
    clear(c) { // c のまわりの霧を晴らす
      let hit = this.fog.delete(c);
      for (const j of this.g.n8[c]) if (this.fog.delete(j)) hit = true;
      if (hit) this.build();
      return hit;
    }
    autoX(c) { // ねこ c が決まったとき、すぐ「いない」とわかるマス
      const out = [];
      for (const j of this.g.n8[c]) if (!this.v[j]) out.push(j);
      for (const gi of this.of[c]) if (this.need[gi] === 0) for (const j of this.gs[gi].cells) if (!this.v[j]) out.push(j);
      return [...new Set(out)];
    }
  }

  function placements(s, gi, cap) { // グループに残りのねこを置く、ありうる置き方
    const op = s.opens(gi), need = s.need[gi], out = [];
    (function go(from, cur) {
      if (out.length > cap) return;
      if (cur.length === need) { out.push(cur.slice()); return; }
      for (let i = from; i < op.length; i++) {
        if (cur.some(x => s.clash(x, op[i]))) continue;
        cur.push(op[i]); go(i + 1, cur); cur.pop();
      }
    })(0, []);
    return out;
  }

  /* ---- 1手ぶんの推理をさがす。やさしい順 ---- */
  function basic(s) {
    // すでに見つけたねこから「いない」
    for (let c = 0; c < s.v.length; c++) if (s.v[c] === 1) {
      const x = s.g.n8[c].filter(j => !s.v[j]);
      if (x.length) return { tier: 1, why: 'touch', from: [c], x };
    }
    for (let i = 0; i < s.gs.length; i++) if (s.need[i] === 0 && s.open[i] > 0)
      return { tier: 1, why: 'full', groups: [i], x: s.opens(i) };
    for (let i = 0; i < s.gs.length; i++) if (s.gs[i].exact && s.need[i] > 0 && s.open[i] === s.need[i])
      return { tier: 1, why: 'only', groups: [i], cat: s.opens(i) };
    return null;
  }
  function enumRule(s, maxTier, lite) { // lite: 候補が2マスのとき、両方のとなりだけを見る(元のゲームと同じ範囲)
    const found = [];
    for (let i = 0; i < s.gs.length; i++) {
      const nd = s.need[i]; if (!s.gs[i].exact || nd <= 0 || s.open[i] <= 0) continue;
      const pl = placements(s, i, 24); if (!pl.length || pl.length > 24) continue;
      const tier = nd === 1 ? (pl.length <= 3 ? 2 : pl.length <= 7 ? 3 : 4) : (pl.length <= 3 ? 2 : pl.length <= 8 ? 3 : 4);
      if (lite && (nd > 1 || pl.length > 2)) continue;
      if (tier > maxTier || (found[0] && found[0].tier <= tier)) continue;
      if (nd > 1) {
        const cnt = new Map(); pl.forEach(q => q.forEach(c => cnt.set(c, (cnt.get(c) || 0) + 1)));
        const all = [...cnt].filter(e => e[1] === pl.length).map(e => e[0]);
        if (all.length) { found[0] = { tier, why: 'allways', groups: [i], cat: all }; continue; }
        const none = s.opens(i).filter(c => !cnt.has(c));
        if (none.length) { found[0] = { tier, why: 'nofit', groups: [i], x: none }; continue; }
      }
      const mine = new Set(s.gs[i].cells), x = [];
      for (let c = 0; c < s.v.length; c++) if (!s.v[c] && !mine.has(c) && pl.every(q => q.some(a => lite ? s.g.n8s[a].has(c) : s.clash(a, c)))) x.push(c);
      if (x.length) found[0] = { tier, why: 'kill', groups: [i], x };
    }
    return found[0] || null;
  }
  function setRule(s, maxQ) { // 「行 q 本ぶん」と「なわばり」の数合わせ
    const n = s.n;
    for (let q = 1; q <= maxQ; q++) for (const off of [0, n]) {
      const lineOf = off ? c => c % n : c => c / n | 0;
      const regs = [];
      for (let r = 0; r < n; r++) { const i = 2 * n + r; let m = 0; for (const c of s.gs[i].cells) if (!s.v[c]) m |= 1 << lineOf(c); regs.push({ i, m, nd: s.need[i], ex: s.gs[i].exact }); }
      const lines = []; for (let l = 0; l < n; l++) if (s.need[off + l] > 0) lines.push(l);
      const pick = []; let res = null;
      const test = () => {
        let mask = 0, nd = 0; for (const l of pick) { mask |= 1 << l; nd += s.need[off + l]; }
        let sum = 0; const ins = [];
        for (const r of regs) if (r.ex && r.nd > 0 && r.m && !(r.m & ~mask)) { sum += r.nd; ins.push(r); }
        if (sum === nd && ins.length) {
          const own = new Set(ins.map(r => r.i - 2 * n)), x = [];
          for (const l of pick) for (const c of s.gs[off + l].cells) if (!s.v[c] && (s.fog.has(c) || !own.has(s.p.reg[c]))) x.push(c);
          if (x.length) { res = { tier: Math.min(5, q + 1), why: 'setin', groups: ins.map(r => r.i), lines: pick.map(l => off + l), x }; return; }
        }
        let t = 0; const tch = [];
        for (const l of pick) for (const c of s.gs[off + l].cells) if (!s.v[c] && s.fog.has(c)) return;
        for (const r of regs) if (r.m & mask) { t += r.nd; tch.push(r); }
        if (t === nd) {
          const x = [];
          for (const r of tch) for (const c of s.gs[r.i].cells) if (!s.v[c] && !(mask >> lineOf(c) & 1)) x.push(c);
          if (x.length) res = { tier: Math.min(5, q + 1), why: 'setout', groups: tch.map(r => r.i), lines: pick.map(l => off + l), x };
        }
      };
      (function go(from) { if (res) return; if (pick.length === q) return test(); for (let i = from; i < lines.length; i++) { pick.push(lines[i]); go(i + 1); pick.pop(); if (res) return; } })(0);
      if (res) return res;
    }
    return null;
  }
  function suppose(s, c, maxChain, trace) { // c にねこがいるとしたら、行きづまるか
    const v0 = s.v.slice(), n0 = s.need.slice(), o0 = s.open.slice();
    const chain = []; let bad = -1, queue = [c], by = -1; // trace: ヒント用の記録 {cat, by: 決め手のグループ, x: 消えるマス}
    outer: while (queue.length) {
      const a = queue.shift();
      if (s.v[a] === 1) continue;
      if (s.v[a] === 2) { bad = by; break; }
      const x = []; s.setCat(a); if (a !== c) chain.push(a);
      if (chain.length > maxChain) break;
      for (const g of s.of[a]) if (s.need[g] < 0) { bad = g; break outer; }
      const gone = s.autoX(a); for (const j of gone) s.setX(j); if (trace) trace.push({ cat: a, by, x: gone });
      let force = -1;
      for (let i = 0; i < s.gs.length; i++) {
        if (!s.gs[i].exact || s.need[i] <= 0) continue;
        if (s.open[i] < s.need[i] || (s.need[i] > 1 && s.open[i] < 9 && !placements(s, i, 0).length)) { bad = i; break outer; }
        if (force < 0 && s.open[i] === s.need[i]) force = i;
      }
      if (!queue.length && force >= 0) { queue = s.opens(force); by = force; }
    }
    s.v = v0; s.need = n0; s.open = o0;
    return bad >= 0 ? { chain, bad } : null;
  }
  function lookRule(s, maxChain) {
    let best = null;
    for (let c = 0; c < s.v.length; c++) if (!s.v[c]) {
      const r = suppose(s, c, best ? best.chain.length - 1 : maxChain);
      if (r) { best = { why: 'suppose', x: [c], chain: r.chain, groups: [r.bad], tier: r.chain.length <= 1 ? 4 : 5 }; if (!r.chain.length) break; }
    }
    return best;
  }
  const MAXCHAIN = 5;
  function next(s, maxTier = 5) {
    let d = basic(s); if (d || maxTier < 1.5) return d;
    if (maxTier < 2) return setRule(s, 1) || enumRule(s, 2, true); // 1.5 = 元のゲームで使う推理だけ
    d = enumRule(s, 2) || setRule(s, 1); if (d || maxTier < 3) return d;
    d = enumRule(s, 3) || setRule(s, 2); if (d || maxTier < 4) return d;
    d = enumRule(s, 4) || setRule(s, 3) || lookRule(s, 1); if (d || maxTier < 5) return d;
    return setRule(s, 4) || lookRule(s, MAXCHAIN) || (maxTier > 5 ? lookRule(s, 60) : null); // 6 はヒント専用
  }
  function apply(s, d) {
    for (const c of d.x || []) s.setX(c);
    let lift = false;
    for (const c of d.cat || []) if (s.v[c] === 0) { s.setCat(c); if (s.fog.size) lift = s.clear(c) || lift; }
    return lift;
  }
  const COST = [0, 0.3, 2, 5, 11, 22];
  function solve(p, maxTier = 5) {
    const s = new State(p); const cnt = [0, 0, 0, 0, 0, 0]; let score = 0, steps = 0;
    while (s.v.includes(0)) {
      const d = next(s, maxTier); if (!d) return { ok: false, cnt, score, v: s.v };
      apply(s, d); cnt[d.tier]++; score += COST[d.tier]; if (++steps > 900) return { ok: false, cnt, score, v: s.v };
    }
    const cats = []; s.v.forEach((x, i) => x === 1 && cats.push(i));
    const ok = cats.length === p.n * p.k && s.need.every(x => x === 0);
    return { ok, cnt, score: Math.round(score), tier: cnt.reduce((m, x, i) => x ? i : m, 0), cats, fogLeft: s.fog.size };
  }

  /* ---- 総当たりで答えを数える(霧は無視してよい=答えの確認用) ---- */
  function solutions(p, limit = 2, budget = 4e6) {
    const { n, k, reg } = p, out = [], clue = p.clue || {}, cl = Object.keys(clue).map(Number);
    const rowsLeft = Array.from({ length: n + 1 }, () => new Array(n).fill(0)); // r 行目以降の、なわばりごとのマス数(行ごと)
    for (let r = n - 1; r >= 0; r--) { rowsLeft[r] = rowsLeft[r + 1].slice(); const seen = new Set(); for (let c = 0; c < n; c++) seen.add(reg[r * n + c]); for (const x of seen) rowsLeft[r][x] += Math.min(k, 9); }
    const masks = [];
    if (k === 1) for (let c = 0; c < n; c++) masks.push([c]); else for (let a = 0; a < n; a++) for (let b = a + 2; b < n; b++) masks.push([a, b]);
    const bits = masks.map(m => m.reduce((s, c) => s | 1 << c, 0));
    const col = new Array(n).fill(0), rg = new Array(n).fill(0), rows = new Array(n).fill(0);
    const banned = new Array(n).fill(0); cl.forEach(c => { banned[c / n | 0] |= 1 << c % n; });
    const endAt = Array.from({ length: n }, () => []); cl.forEach(c => endAt[Math.min(n - 1, (c / n | 0) + 1)].push(c));
    let nodes = 0;
    const pop = x => { let s = 0; while (x) { x &= x - 1; s++; } return s; };
    (function go(r) {
      if (out.length >= limit || nodes++ > budget) return;
      if (r === n) { const a = []; rows.forEach((m, y) => { for (let c = 0; c < n; c++) if (m >> c & 1) a.push(y * n + c); }); out.push(a); return; }
      for (let x = 0; x < n; x++) if (k - rg[x] > rowsLeft[r][x]) return;
      const pv = r ? rows[r - 1] : 0, block = pv | pv << 1 | pv >> 1 | banned[r];
      next: for (let i = 0; i < masks.length; i++) {
        if (bits[i] & block) continue;
        const m = masks[i];
        for (const c of m) if (col[c] >= k) continue next;
        for (const c of m) { col[c]++; rg[reg[r * n + c]]++; }
        rows[r] = bits[i];
        let ok = m.every(c => rg[reg[r * n + c]] <= k);
        if (ok) for (const q of endAt[r]) {
          const y = q / n | 0, x = q % n, w = (x ? 7 << x - 1 : 3); let t = 0;
          for (let yy = Math.max(0, y - 1); yy <= Math.min(n - 1, y + 1); yy++) t += pop(rows[yy] & w);
          if (t !== clue[q]) { ok = false; break; }
        }
        if (ok) go(r + 1);
        for (const c of m) { col[c]--; rg[reg[r * n + c]]--; }
        rows[r] = 0;
        if (out.length >= limit) return;
      }
    })(0);
    out.exhausted = nodes <= budget;
    return out;
  }

  /* ---- 向きを変える(8通り) ---- */
  function turn(p, t) {
    const n = p.n, f = i => { let r = i / n | 0, c = i % n; if (t & 4) c = n - 1 - c; for (let j = 0; j < (t & 3); j++) [r, c] = [c, n - 1 - r]; return r * n + c; };
    const reg = []; p.reg.forEach((x, i) => { reg[f(i)] = x; });
    const clue = {}; for (const c in p.clue || {}) clue[f(+c)] = p.clue[c];
    return { ...p, reg, sol: p.sol.map(f).sort((a, b) => a - b), clue, fog: (p.fog || []).map(f) };
  }
  /* ---- 短い文字列との行き来 ---- 大きさ|匹数|なわばり|答え|数字|霧|点数 */
  const A = 'abcdefghijkl', b36 = i => i.toString(36).padStart(2, '0');
  function pack(p) { return [p.n, p.k, p.reg.map(x => A[x]).join(''), p.sol.map(b36).join(''), Object.keys(p.clue || {}).map(c => b36(+c) + p.clue[c]).join(''), (p.fog || []).map(b36).join(''), p.score || 0].join('|'); }
  function unpack(str) {
    const [n, k, reg, sol, clue, fog, score] = str.split('|'), two = x => (x.match(/../g) || []).map(y => parseInt(y, 36));
    const cl = {}; (clue.match(/.../g) || []).forEach(x => { cl[parseInt(x.slice(0, 2), 36)] = +x[2]; });
    return { n: +n, k: +k, reg: [...reg].map(x => A.indexOf(x)), sol: two(sol), clue: cl, fog: two(fog), score: +score };
  }
  return { geo, placements, State, next, basic, apply, solve, solutions, turn, pack, unpack, suppose };
});
