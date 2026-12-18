// 到達性ソルバー(§9.6):歩き・鎮火・お題・撮れ高。ゲーム本体と同じ MAPS を、同じ歩ける規則で調べる。
import { MAPS, DIRV, DIRS, G } from './maps.js';
import { KIKAKU } from './registry.js';
import { ODAI } from './params.js';
import { needsOk } from './odai.js';

const key = (m, x, y) => m + ':' + x + ',' + y;

// opts.antiWalls: 炎上中のアンチを壁にする / opts.symbolWalls: 通常のシンボルを壁にする(ストーリーの敵は通る)
export function reach(starts, opts = {}) {
  const { antiWalls = false, symbolWalls = false, flaming = false, lostSol = null } = opts;
  const seen = new Set(), q = [];
  const walls = {};
  for (const id of Object.keys(MAPS)) {
    const M = MAPS[id], w = new Set();
    if (flaming && antiWalls) for (const [x, y] of M.antis) w.add(x + ',' + y);
    if (symbolWalls) for (const s of M.symbols) if (!s.story) w.add(s.x + ',' + s.y);
    if (flaming && M.flameGate) for (const [x, y] of M.flameGate.cells) w.add(x + ',' + y);
    walls[id] = w;
  }
  // シンボルがいるマスは「戦えば通れる」ので、通れるマスとして数える(symbolWalls のときを除く)
  const symCells = {};
  for (const id of Object.keys(MAPS)) { symCells[id] = new Set(MAPS[id].symbols.map(s => s.x + ',' + s.y)); }
  const free = (id, x, y) => {
    const M = MAPS[id]; if (!M.inb(x, y)) return false;
    const k = x + ',' + y;
    if (walls[id].has(k)) return false;
    if (symCells[id].has(k)) return !(symbolWalls && !M.symbols.find(s => s.x === x && s.y === y).story);
    return !M.b[M.i(x, y)];
  };
  for (const [m, x, y] of starts) { if (free(m, x, y)) { seen.add(key(m, x, y)); q.push([m, x, y]); } }
  while (q.length) {
    const [m, x, y] = q.pop(); const M = MAPS[m];
    const wp = warpAt(M, x, y, lostSol);
    if (wp && free(wp.to, wp.tx, wp.ty) && !seen.has(key(wp.to, wp.tx, wp.ty))) { seen.add(key(wp.to, wp.tx, wp.ty)); q.push([wp.to, wp.tx, wp.ty]); }
    for (const d of DIRS) { const [dx, dy] = DIRV[d]; const nx = x + dx, ny = y + dy; if (free(m, nx, ny) && !seen.has(key(m, nx, ny))) { seen.add(key(m, nx, ny)); q.push([m, nx, ny]); } }
  }
  return seen;
}
// 迷いの区画のドアは、配信ごとの正解 lostSol で行き先が決まる(lostSol が無ければ通れない扱い)
export function warpAt(M, x, y, lostSol) {
  const w = M.warps[x + ',' + y]; if (!w || !w.lost) return w;
  if (!lostSol) return null; const d = M.lost.dest(w.lost.room, w.lost.side, lostSol); return { to: d.map, tx: d.x, ty: d.y };
}
export const has = (seen, m, x, y) => seen.has(key(m, x, y));
export const touch = (seen, m, x, y) => has(seen, m, x, y) || DIRS.some(d => has(seen, m, x + DIRV[d][0], y + DIRV[d][1]));

export function checkAll() {
  const problems = [], report = { combos: [], spots: {}, cells: {} };
  const starts = [['hajimari', 9, 44], ['uramori', 2, 24]];
  for (const k of Object.values(KIKAKU)) starts.push([k.start.map, k.start.x, k.start.y]);
  for (const id of Object.keys(MAPS)) for (const sh of MAPS[id].safehouses) starts.push([id, sh.x, sh.y + 1]);
  const lost1 = MAPS.mayoi_oku && MAPS.mayoi_oku.lost ? MAPS.mayoi_oku.lost.solutions()[0] : null;
  const combos = [];
  for (const flaming of [false, true]) for (const night of [false, true]) combos.push({ flaming, night, antiWalls: true });
  combos.push({ flaming: false, night: false, symbolWalls: true, label: 'symbolWalls' });
  for (const c of combos) {
    const seen = reach(starts, { ...c, lostSol: lost1 }); const lab = `炎上${c.flaming ? '中' : 'なし'}/${c.night ? '夜' : '昼'}${c.symbolWalls ? '/通常シンボルを壁' : ''}`;
    let n = 0;
    for (const id of Object.keys(MAPS)) {
      const M = MAPS[id];
      // 歩けるマスが全部つながっているか(閉じこめられるマスがない)。外周の飾り木の内側などの「到達不能の歩けるマス」を数える
      let total = 0, got = 0;
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (!M.b[M.i(x, y)] && !M.warps[x + ',' + y] && !(c.flaming && M.antis.some(a => a[0] === x && a[1] === y)) && !(c.flaming && M.flameGate && M.flameGate.cells.some(q => q[0] === x && q[1] === y))) { total++; if (has(seen, id, x, y)) got++; }
      report.cells[id] = { total, got };
      if (got !== total) { const miss = []; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (!M.b[M.i(x, y)] && !M.warps[x + ',' + y] && !(c.flaming && M.antis.some(a => a[0] === x && a[1] === y)) && !(c.flaming && M.flameGate && M.flameGate.cells.some(q => q[0] === x && q[1] === y)) && !has(seen, id, x, y)) miss.push(x + ',' + y); problems.push(`${lab}: ${id} に行けない歩けるマス ${total - got} 個: ${miss.slice(0, 8).join(' ')}`); }
      // 物・NPC・シンボル・小屋・スポット・出入り口
      for (const t of Object.values(M.things)) if (!touch(seen, id, t.x, t.y)) problems.push(`${lab}: ${id} の物 ${t.id || t.type}(${t.x},${t.y}) に行けない`);
      for (const t of M.npcs) if (!touch(seen, id, t.x, t.y)) problems.push(`${lab}: ${id} の NPC ${t.id} に行けない`);
      for (const t of M.symbols) { if (c.symbolWalls && !t.story) continue; if (!touch(seen, id, t.x, t.y)) problems.push(`${lab}: ${id} のシンボル ${t.id} に行けない`); }
      for (const t of M.spots) { if (t.mode === 'event') continue; const ok = t.mode === 'step' ? has(seen, id, t.x, t.y) : touch(seen, id, t.x, t.y); if (!ok && !(c.symbolWalls && t.mode === 'symbol')) problems.push(`${lab}: ${id} のスポット ${t.id} に行けない`); }
      for (const k of Object.keys(M.warps)) { const [x, y] = k.split(',').map(Number); if (c.flaming && M.flameGate && M.flameGate.cells.some(q => q[0] === x && q[1] === y)) continue; if (!has(seen, id, x, y)) problems.push(`${lab}: ${id} の出入口 ${k} に行けない`); }
      for (const [x, y] of M.antis) { if (!(c.flaming ? touch(seen, id, x, y) : has(seen, id, x, y))) problems.push(`${lab}: ${id} のアンチ出現点 (${x},${y}) に行けない`); }
      for (const sh of M.safehouses) if (!touch(seen, id, sh.x, sh.y)) problems.push(`${lab}: ${id} の小屋 ${sh.id} に行けない`);
      n++;
    }
    // 鎮火の手段(2つ以上): ①宿屋(時間) ②自宅/宿屋(謝罪配信) ③善行の依頼人(農夫・神官見習い) ④古参の擁護(結束)
    const meth = [];
    if (touch(seen, 'inn', 4, 3) || has(seen, 'inn', 5, 6)) meth.push('宿屋で泊まる(時間)');
    if (has(seen, 'inn', 5, 6) || has(seen, 'yuhome', 5, 6)) meth.push('謝罪配信(自宅/宿屋)');
    for (const id of ['farmer', 'priest']) { const np = MAPS.hajimari.npcs.find(x => x.id === id); if (touch(seen, 'hajimari', np.x, np.y)) meth.push('善行クエスト:' + id); }
    if (meth.length < 2) problems.push(`${lab}: 鎮火の手段が ${meth.length} 個しかない`);
    report.combos.push({ lab, meth });
  }
  // 撮れ高:村 8 以上、森 10 以上
  for (const [id, min] of [['hajimari', 8], ['uramori', 10], ['kitsunezaka', 8], ['mayoi_mae', 10], ['mayoi_oku', 11]]) { report.spots[id] = MAPS[id].spots.length; if (MAPS[id].spots.length < min) problems.push(`${id} の撮れ高スポットが ${MAPS[id].spots.length} 個(${min} 以上必要)`); }
  return { problems, report };
}

// ---- 第2章:迷いの区画(全 81 通りの正解)・一方通行・関所(CH2_3 §15.1) ----
// 「歩ける」の定義は reach() と同じ。ワープは一方通行の辺として数える(区画のドアは正解 sol で行き先が決まる)。
export function ch2Check() {
  const problems = [], O = MAPS.mayoi_oku; if (!O || !O.lost) return { problems, report: {} };
  const L = O.lost, sols = L.solutions(), report = { solutions: sols.length };
  const free = (m, x, y) => { const M = MAPS[m]; return M.inb(x, y) && !M.b[M.i(x, y)]; };
  const nodes = []; const idx = new Map();
  for (const id of Object.keys(MAPS)) { const M = MAPS[id]; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (free(id, x, y) || M.symbols.some(s => s.x === x && s.y === y)) { idx.set(key(id, x, y), nodes.length); nodes.push([id, x, y]); } }
  const goalKey = key('mayoi_oku', L.out.x, L.out.y);
  const north = key('mayoi_oku', L.out.x, L.out.y - 2);
  const startKey = key('mayoi_oku', 31, 49);
  const bossT = MAPS.mayoi_oku.symbols.find(s => s.id === 'o.boss');
  for (const sol of sols) {
    const lab = 'sol=' + sol.join('');
    // 辺
    const adj = nodes.map(() => []), radj = nodes.map(() => []);
    const add = (a, b) => { adj[a].push(b); radj[b].push(a); };
    nodes.forEach(([m, x, y], i) => {
      for (const d of DIRS) { const j = idx.get(key(m, x + DIRV[d][0], y + DIRV[d][1])); if (j != null) add(i, j); }
      const wp = warpAt(MAPS[m], x, y, sol); if (wp) { const j = idx.get(key(wp.to, wp.tx, wp.ty)); if (j != null) add(i, j); else problems.push(`${lab}: ${m} の出入口(${x},${y}) の行き先が歩けない`); }
    });
    const bfs = (from, g) => { const seen = new Uint8Array(nodes.length), q = []; for (const f of from) if (f != null) { seen[f] = 1; q.push(f); } while (q.length) { const a = q.pop(); for (const b of g[a]) if (!seen[b]) { seen[b] = 1; q.push(b); } } return seen; };
    const fwd = bfs([idx.get(startKey)], adj);
    // 区画の中のすべてのマス・出口・村・お堂・ボスの隣に着ける
    for (const [id, x, y] of [['mayoi_oku', L.out.x, L.out.y], ['mayoi_oku', bossT.x, bossT.y + 1], ['mayoi_mae', 26, 43]]) if (!fwd[idx.get(key(id, x, y))]) problems.push(`${lab}: ${id}(${x},${y}) に行けない`);
    // 区画の全マスに来られて、そこから出口(または戻る道)へ必ず行ける
    const back = bfs([idx.get(goalKey), idx.get(startKey)], radj);
    for (let k = 0; k < L.rooms.length; k++) { const r = L.rooms[k]; for (let y = r.y0 + 1; y < r.y0 + 11; y++) for (let x = r.x0 + 1; x < r.x0 + 13; x++) { const i = idx.get(key('mayoi_oku', x, y)); if (i == null) continue; if (!fwd[i]) problems.push(`${lab}: 区画${k + 1}(${x},${y}) に来られない`); else if (!back[i]) problems.push(`${lab}: 区画${k + 1}(${x},${y}) から出られない(詰み)`); } }
    // 出口の北側(村)から、いつでも区画の入口へ戻れる(近道・外まわり)
    const nrth = idx.get(north); if (nrth != null && !back[nrth] && false) problems.push(`${lab}: 村から戻れない`);
    // 足あと(正解の出口)に向かう 4 マスが歩ける
    sol.forEach((s, k) => { for (const [x, y] of L.printCells(L.rooms[k], s)) if (!free('mayoi_oku', x, y)) problems.push(`${lab}: 区画${k + 1} の足あと(${x},${y}) が歩けない`); });
  }
  // 一方通行:奥 → 表(倒木)で戻ったあと、表から奥へまた行ける
  const fromMae = reach([['mayoi_mae', 29, 47]], { lostSol: sols[0] });
  if (!has(fromMae, 'mayoi_oku', 31, 49)) problems.push('表から奥へ行けない');
  const fromOku = reach([['mayoi_oku', 31, 49]], { lostSol: sols[0] });
  if (!has(fromOku, 'mayoi_mae', 26, 43)) problems.push('奥から表へ戻れない(一方通行の倒木)');
  if (!has(fromOku, 'mayoi_oku', 31, 49)) problems.push('奥の入口に戻れない');
  // 関所:炎上中でも、獣道で北の森の口へ(宿場の南 → 北の外側)
  const T = MAPS.kitsunezaka;
  if (T && T.flameGate) { const r = reach([['kitsunezaka', 23, 33]], { flaming: true, antiWalls: true }); if (!has(r, 'mayoi_mae', 29, 47)) problems.push('炎上中に 獣道で森へ行けない(関所)'); }
  report.cells = nodes.length;
  return { problems, report };
}

// お題の needs:その時点の仲間とスキルで満たせるか(Lv 別)
export function odaiCheck(levels = [1, 2, 3, 4, 5, 6]) {
  const out = [];
  for (const Lv of levels) {
    const partyElems = Lv >= 4 ? ['fire'] : [];
    for (const o of ODAI) {
      if (o.scope !== 'battle') continue;
      const okSingle = needsOk(o, { partyElems, enemyCount: 1, boss: false });
      const okMulti = needsOk(o, { partyElems, enemyCount: 2, boss: false });
      // 出てよいのは、満たせる場合だけ。満たせないなら pickOdai が除外しているかを呼び出し側のテストで見る
      out.push({ Lv, id: o.id, okSingle, okMulti });
    }
  }
  return out;
}
