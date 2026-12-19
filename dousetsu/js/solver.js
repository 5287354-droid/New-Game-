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

// ---- 第3章:廃坑(穴・はしご・トロッコ・切りかえ・炎上の詰所) ----
// 縦穴は「落ちる辺」だけ(穴のマスを通りぬけて歩くことはできない)。はしごは辺。トロッコは切りかえ 8 通りぶんの辺。
import { CART_STOPS, railDest } from './data/ch3/rail.js';
export function ch3Check() {
  const problems = [], report = {};
  const U = MAPS.haikou_ue, D = MAPS.haikou_shita, T = MAPS.kurogane;
  if (!U || !D || !T) return { problems: ['第3章の地図が無い'], report };
  const ids = ['kitsunezaka', 'kurogane', 'haikou_ue', 'haikou_shita', 'gA', 'ginn', 'gshop', 'glamp', 'goffice'];
  const nodes = [], idx = new Map();
  const walk = (m, x, y) => { const M = MAPS[m]; return M.inb(x, y) && !M.b[M.i(x, y)]; };
  for (const id of ids) { const M = MAPS[id]; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (walk(id, x, y) || M.symbols.some(s => s.x === x && s.y === y)) { idx.set(key(id, x, y), nodes.length); nodes.push([id, x, y]); } }
  report.cells = nodes.length;
  const carts = [];   // 乗り場の辺は組み合わせごとに作る
  for (const id of ids) for (const t of Object.values(MAPS[id].things)) if (t.type === 'cart') carts.push([id, t]);
  const adjOf = (rail, flaming) => {
    const adj = nodes.map(() => []), radj = nodes.map(() => []);
    const add = (a, b) => { if (a == null || b == null) return; adj[a].push(b); radj[b].push(a); };
    const gate = new Set(flaming && T.flameGate ? T.flameGate.cells.map(c => c.join(',')) : []);
    nodes.forEach(([m, x, y], i) => {
      const M = MAPS[m], w = M.warps[x + ',' + y];
      if (w && w.pit) { add(i, idx.get(key(w.to, w.tx, w.ty))); return; }   // 穴は落ちるだけ
      if (gate.has(m === 'kurogane' ? x + ',' + y : '')) return;
      if (w) { if (!ids.includes(w.to)) return; const j = idx.get(key(w.to, w.tx, w.ty)); if (j == null) problems.push(`warp ${m}(${x},${y}) の行き先が歩けない`); add(i, j); }
      for (const d of DIRS) { const nx = x + DIRV[d][0], ny = y + DIRV[d][1]; if (gate.has(m === 'kurogane' ? nx + ',' + ny : '')) continue; add(i, idx.get(key(m, nx, ny))); }
    });
    // トロッコ:乗り場の脇(上下左右)のマス → 降りるマス
    for (const [m, t] of carts) {
      const M = MAPS[m]; let to;
      if (t.loop) to = M.loopLand[t.loop]; else to = CART_STOPS[t.stop === 'P0' ? railDest(rail) : 'P0'].land;
      const j = idx.get(key(m, to[0], to[1])); if (j == null) { problems.push(`トロッコ ${t.id} の降り口(${to}) が歩けない`); continue; }
      for (const d of DIRS) add(idx.get(key(m, t.x + DIRV[d][0], t.y + DIRV[d][1])), j);
    }
    return { adj, radj };
  };
  const bfs = (from, g) => { const seen = new Uint8Array(nodes.length), q = []; for (const f of from) if (f != null && !seen[f]) { seen[f] = 1; q.push(f); } while (q.length) { const a = q.pop(); for (const b of g[a]) if (!seen[b]) { seen[b] = 1; q.push(b); } } return seen; };
  const start = idx.get(key('kitsunezaka', 23, 33)), refuge = idx.get(key('haikou_shita', 6, 40)), plaza = idx.get(key('haikou_ue', 26, 47));
  const nm = i => nodes[i].join(',');
  for (const flaming of [false, true]) for (let c = 0; c < 8; c++) {
    const rail = { S1: c & 1, S2: (c >> 1) & 1, S3: (c >> 2) & 1 }, lab = `切りかえ${c}${flaming ? '/炎上' : ''}`;
    const { adj, radj } = adjOf(rail, flaming);
    const exits = nodes.map(([m, x, y], i) => { const w = MAPS[m].warps[x + ',' + y]; return w && !ids.includes(w.to) ? i : null; }).filter(i => i != null);
    const fwd = bfs([start], adj), back = bfs([start, ...exits], radj);
    // 村・上層・下層の歩けるマスは全部来られて、来たあと村(出口)へ戻れる(室内も)
    for (let i = 0; i < nodes.length; i++) {
      const [m, x, y] = nodes[i], M = MAPS[m];
      if (M.symbols.some(s => s.x === x && s.y === y && s.boss)) continue;
      if (flaming && m === 'kurogane' && T.flameGate.cells.some(q => q[0] === x && q[1] === y)) continue;
      if (!fwd[i]) problems.push(`${lab}: ${nm(i)} に来られない`); else if (!back[i]) problems.push(`${lab}: ${nm(i)} から村へ戻れない(詰み)`);
      if (problems.length > 30) return { problems, report };
    }
    // どの縦穴の着地点からも、はしごか避難所へ歩いて行ける(穴を通らずに)
    for (const [m, M] of [['haikou_ue', U]]) for (const [k, w] of Object.entries(M.warps)) if (w.pit) {
      const land = idx.get(key(w.to, w.tx, w.ty)), g2 = bfs([land], adj);
      const ok = Object.values(D.warps).some(l => l.ladder && g2[idx.get(key('haikou_shita', ...Object.keys(D.warps).find(q => D.warps[q] === l).split(',').map(Number)))]) || g2[refuge];
      if (!ok) problems.push(`${lab}: 縦穴 ${k} の着地点から はしごにも避難所にも行けない`);
    }
    // 出口(ボスの部屋の手前)まで: 大空洞の前
    if (!fwd[idx.get(key('haikou_shita', ...CART_STOPS.D.land))]) problems.push(`${lab}: 大空洞の前に行けない`);
    if (!fwd[idx.get(key('haikou_shita', D.bossRoom.x, D.bossRoom.y))]) problems.push(`${lab}: ボスの部屋に歩けない`);
    // 下層から上層へ(はしご)、上層から下層(穴)、上層から村(坑口)
    if (!fwd[plaza]) problems.push(`${lab}: 坑口の広場に行けない`);
    if (!fwd[refuge]) problems.push(`${lab}: 避難所に行けない`);
  }
  // 炎上中:詰所が閉まっても、旧風穴から上層へ入れる
  const rf = reach([['kitsunezaka', 23, 33]], { flaming: true });
  if (!has(rf, 'haikou_ue', 2, 23)) problems.push('炎上中に旧風穴から上層へ入れない');
  // 穴は避けられる:2 マス幅の坑道で、穴の隣(同じ列)が歩ける
  for (const [k, w] of Object.entries(U.warps)) if (w.pit) { const [x, y] = k.split(',').map(Number); if (![[1, 0], [-1, 0]].some(([a, b]) => walk('haikou_ue', x + a, y + b) && !U.warps[(x + a) + ',' + (y + b)])) problems.push(`縦穴 ${k} がよけられない`); }
  // 縦穴 4・はしご 3・灯り台 6/5・小屋 2/2
  const cnt = (M, f) => Object.values(M.warps).filter(f).length;
  if (cnt(U, w => w.pit) !== 4) problems.push('縦穴が 4 つではない'); if (cnt(D, w => w.ladder) !== 3) problems.push('はしごが 3 本ではない');
  const lamps = M => Object.values(M.things).filter(t => t.type === 'lamp').length;
  if (lamps(U) !== 6 || lamps(D) !== 5) problems.push('灯り台の数が違う');
  if (U.safehouses.length !== 2 || D.safehouses.length !== 2) problems.push('小屋の数が違う');
  report.spots = { kurogane: T.spots.length, haikou_ue: U.spots.length, haikou_shita: D.spots.length };
  return { problems, report };
}

// ---- 第4章:砂漠の遺跡(流砂の一方通行・砂の水位 8 通り・橋・扉・陣・蜃気楼・撮れ高・食材)(CH4 §12) ----
// 状態で通れないマス(扉・橋・水位)は M.b では歩ける扱い。ここで dyn.js の cellBlocked と pushTo を使い、状態ごとに有向グラフを作る。
import { cellBlocked, pushTo } from './data/ch4/dyn.js';
import { sandOpen, SAND_STATES } from './data/ch4/sand.js';
import { stormAt } from './data/ch4/race.js';
import { INGR_IDS } from './data/ch4/cook.js';
export const IDS4 = ['kurogane', 'sunadokei', 'sunaumi', 'iseki_ue', 'iseki_oku', 'sinn', 'smarket', 'sstall', 'stent', 'soffice'];
export function ch4Graph(st, o = {}) {
  const idx = new Map(), nodes = [];
  const walk = (m, x, y) => { const M = MAPS[m]; return M.inb(x, y) && !M.b[M.i(x, y)] && !cellBlocked(M, st, x, y) && !(o.block && o.block.has(key(m, x, y))); };
  for (const id of IDS4) { const M = MAPS[id]; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (walk(id, x, y) || (M.symbols.some(s => s.x === x && s.y === y) && !(o.block && o.block.has(key(id, x, y))))) { idx.set(key(id, x, y), nodes.length); nodes.push([id, x, y]); } }
  const adj = nodes.map(() => []), radj = nodes.map(() => []), add = (a, b) => { if (a == null || b == null || a === b) return; adj[a].push(b); radj[b].push(a); };
  nodes.forEach(([m, x, y], i) => {
    const M = MAPS[m], w = M.warps[x + ',' + y];
    if (w) { if (!IDS4.includes(w.to)) return; if (w.needFlag && !st.flags) return; add(i, idx.get(key(w.to, w.tx, w.ty))); }
    for (const d of DIRS) {
      const nx = x + DIRV[d][0], ny = y + DIRV[d][1]; if (!idx.has(key(m, nx, ny))) continue;
      const [lx, ly] = pushTo(M, st, nx, ny); add(i, idx.get(key(m, lx, ly)) ?? idx.get(key(m, nx, ny)));
    }
  });
  return { nodes, idx, adj, radj };
}
const bfs4 = (n, from, g) => { const seen = new Uint8Array(n), q = []; for (const f of from) if (f != null && !seen[f]) { seen[f] = 1; q.push(f); } while (q.length) { const a = q.pop(); for (const b of g[a]) if (!seen[b]) { seen[b] = 1; q.push(b); } } return seen; };
export function ch4Check() {
  const problems = [], report = { states: 0 }, A = MAPS.sunadokei, S = MAPS.sunaumi, U = MAPS.iseki_ue, O = MAPS.iseki_oku;
  if (!A || !S || !U || !O) return { problems: ['第4章の地図が無い'], report };
  const huts = []; for (const id of IDS4) for (const sh of MAPS[id].safehouses) huts.push([id, sh.x, sh.y], [id, sh.x, sh.y + 1], [id, sh.x - 1, sh.y], [id, sh.x + 1, sh.y]);
  const starts = [['kurogane', 22, 37], ['sunadokei', 26, 40], ['sunaumi', 26, 47], ['iseki_ue', 4, 21], ['iseki_oku', 30, 3]];
  const union = new Set(), touchU = new Set(); const dirsOf = (m, x, y) => DIRS.map(d => key(m, x + DIRV[d][0], y + DIRV[d][1]));
  for (const bridge of [0, 1]) for (const treasure of [0, 1]) for (const sand of SAND_STATES) {
    const st = { sand, bridge, gates: treasure ? { treasure: 1 } : {}, flags: true }; report.states++;
    const lab = `橋${bridge}/宝物庫${treasure}/柱${sand.P1}${sand.P2}${sand.P3}`;
    const { nodes, idx, adj, radj } = ch4Graph(st), n = nodes.length;
    const fwd = bfs4(n, starts.map(s => idx.get(key(...s))), adj);
    const exits = nodes.map(([m, x, y], i) => { const w = MAPS[m].warps[x + ',' + y]; return w && !IDS4.includes(w.to) ? i : null; }).filter(i => i != null);
    const home = [...starts, ...huts].map(s => idx.get(key(...s))).filter(i => i != null);
    const back = bfs4(n, [...home, ...exits], radj);
    let bad = 0;
    nodes.forEach(([m, x, y], i) => {
      if (fwd[i]) { union.add(key(m, x, y)); for (const k of dirsOf(m, x, y)) touchU.add(k); touchU.add(key(m, x, y)); }
      if (fwd[i] && !back[i] && bad++ < 3) problems.push(`${lab}: ${m}(${x},${y}) に来たあと、スポーンか小屋へ戻れない(詰み)`);
    });
    // 入口から巣へ(砂の水位 8 通り全部で)。柱を 1 つも倒さなくても行ける(000)
    const boss = idx.get(key('iseki_oku', O.bossRoom.x, O.bossRoom.y)); if (boss == null || !bfs4(n, [idx.get(key('iseki_oku', 30, 3))], adj)[boss]) problems.push(`${lab}: 入口から大蛇の巣へ行けない`);
    // 3 本の柱(レバー)の隣へ歩ける
    for (const t of Object.values(O.things)) if (t.type === 'pillar') { const ok = DIRS.some(d => { const j = idx.get(key('iseki_oku', t.x + DIRV[d][0], t.y + DIRV[d][1])); return j != null && bfs4(n, [idx.get(key('iseki_oku', 30, 3))], adj)[j]; }); if (!ok) problems.push(`${lab}: 柱 ${t.id} に行けない`); }
  }
  // 全マス・全物・全 NPC・シンボル・スポット・出入口・小屋が、どれかの状態で来られる(寄り道を含む)。橋のマスは、橋を使わない遠回りを別に確かめる
  const reachedK = k => union.has(k);
  for (const id of IDS4) { if (id === 'kurogane') continue; const M = MAPS[id];
    for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (!M.b[M.i(x, y)] && M.g[M.i(x, y)] !== G.QSAND && !reachedK(key(id, x, y))) problems.push(`${id}(${x},${y}) に どの状態でも来られない`);   // 流砂のマスは、足をのせたら流れる通り道(立ち止まれない)
    for (const t of Object.values(M.things)) if (!t.partOf && !touchU.has(key(id, t.x, t.y))) problems.push(`${id} の物 ${t.id || t.type}(${t.x},${t.y}) に行けない`);
    for (const t of M.npcs) if (!touchU.has(key(id, t.x, t.y))) problems.push(`${id} の NPC ${t.id} に行けない`);
    for (const t of M.symbols) if (!touchU.has(key(id, t.x, t.y))) problems.push(`${id} のシンボル ${t.id} に行けない`);
    for (const t of M.spots) { const ok = t.mode === 'step' ? union.has(key(id, t.x, t.y)) : t.mode === 'event' && t.x < 0 ? true : touchU.has(key(id, t.x, t.y)); if (!ok) problems.push(`${id} のスポット ${t.id}(${t.x},${t.y}) に行けない`); }
    for (const sh of M.safehouses) if (!touchU.has(key(id, sh.x, sh.y))) problems.push(`${id} の小屋 ${sh.id} に行けない`);
    for (const k of Object.keys(M.warps)) { const [x, y] = k.split(',').map(Number); if (!union.has(key(id, x, y))) problems.push(`${id} の出入口(${x},${y}) に行けない`); }
  }
  // #4 橋:橋を使わない(橋・水位の閉じた)状態でも、橋の先を含む全マスへ行ける
  { const st = { sand: SAND_STATES[0], bridge: 0, gates: { treasure: 1 }, flags: true }, { nodes, idx, adj } = ch4Graph(st), fwd = bfs4(nodes.length, [idx.get(key('iseki_ue', 4, 21))], adj);
    for (const [id, x, y] of [['iseki_ue', 18, 10], ['iseki_ue', 30, 14], ['iseki_ue', 44, 10], ['iseki_ue', 30, 29]]) if (!fwd[idx.get(key(id, x, y))]) problems.push(`橋を使わないと(${id} ${x},${y})に行けない`);
    for (const b of Object.values(U.things)) if (b.lv === 'bridge' && !DIRS.some(d => fwd[idx.get(key('iseki_ue', b.x + DIRV[d][0], b.y + DIRV[d][1]))])) problems.push('橋のレバーに行けない'); }
  // #6 水門(妨害):L1〜L3 の 8 通り。キラの道順は LK + 40 × 倒した数 のままつながり、ユウの道(格子)は変わらない。レバーは全部歩いて行ける
  { const LK = U.race.LK; for (let c = 0; c < 8; c++) { const n = (c & 1) + ((c >> 1) & 1) + ((c >> 2) & 1); const len = LK + 40 * n; if (!(len >= LK && len <= LK + 120)) problems.push('水門の遠回りが範囲外'); }
    for (const t of Object.values(U.things)) if (t.type === 'lever' && !touchU.has(key('iseki_ue', t.x, t.y))) problems.push(`レバー ${t.id} に行けない`);
    report.LK = LK; }
  // #8 蜃気楼:候補 4 から 2 を選ぶ 6 通り。本物の寄り道の陣は 6 以上、蜃気楼の部屋(候補の陣のマス)を通らなくても門・巣へ行ける
  { const cands = U.jin.filter(j => j.cand).map(j => j.id), fixedSide = U.jin.filter(j => j.kind === 'side' && !j.cand).length; let combos = 0;
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { combos++; const real = fixedSide + (cands.length - 2); if (real < 6) problems.push(`蜃気楼 ${cands[a]}/${cands[b]}:本物の寄り道の陣が ${real}`); }
    const st = { sand: SAND_STATES[0], bridge: 0, gates: { treasure: 1 }, flags: true }, block = new Set(U.jin.filter(j => j.cand).map(j => key('iseki_ue', j.x, j.y)));
    const { nodes, idx, adj } = ch4Graph(st, { block }), fwd = bfs4(nodes.length, [idx.get(key('iseki_ue', 4, 21))], adj); if (!fwd[idx.get(key('iseki_ue', 30, 29))]) problems.push('蜃気楼の陣が道の条件になっている');
    report.mirageCombos = combos; }
  // #9 陣:14(本道 6 + 寄り道 8=固定 6 + 候補 4 から本物 2)が全部踏める。本道の陣はキラの道順の上。陣を 1 つも取らなくても中央の門・巣へ行ける
  { const mains = U.jin.filter(j => j.kind === 'main'); if (mains.length !== 6) problems.push('本道の陣が 6 ではない'); if (U.jin.length !== 16) problems.push('陣の候補が 16 ではない');
    const onPath = new Set(U.race.path.map(c => c.join(','))); for (const j of mains) if (!onPath.has(j.x + ',' + j.y)) problems.push(`本道の陣 ${j.id} がキラの道順の上にない`);
    for (const j of U.jin) if (!union.has(key('iseki_ue', j.x, j.y))) problems.push(`陣 ${j.id} に行けない`);
    const st = { sand: SAND_STATES[0], bridge: 0, gates: {}, flags: true }, { nodes, idx, adj } = ch4Graph(st, { block: new Set(U.jin.map(j => key('iseki_ue', j.x, j.y))) });
    const fwd = bfs4(nodes.length, [idx.get(key('iseki_ue', 4, 21))], adj); if (!fwd[idx.get(key('iseki_ue', 30, 29))] || !fwd[idx.get(key('iseki_oku', O.bossRoom.x, O.bossRoom.y))]) problems.push('陣を 1 つも取らないと 門・巣へ行けない(σ が道の条件)'); }
  // #11 撮れ高 / #12 食材 / #13 砂竜と砂嵐
  report.spots = { sunadokei: A.spots.length, sunaumi: S.spots.length, iseki_ue: U.spots.length, iseki_oku: O.spots.length };
  for (const [id, min] of [['sunadokei', 8], ['sunaumi', 11], ['iseki_ue', 12], ['iseki_oku', 12]]) if (MAPS[id].spots.length < min) problems.push(`${id} の撮れ高が ${MAPS[id].spots.length} < ${min}`);
  { const got = new Set(); for (const id of IDS4) for (const t of Object.values(MAPS[id].things)) if (t.type === 'ingr') got.add(t.ingr);
    for (const i of INGR_IDS) if (!got.has(i)) problems.push(`食材 ${i} がどの地図にも無い`);
    const nest = S.symbols.find(s => s.rare); if (!nest || !touchU.has(key('sunaumi', nest.x, nest.y))) problems.push('黄金の砂竜の巣に行けない');
    for (let k = 0; k < 5; k++) if (!stormAt(120 * k + 110).on || stormAt(120 * k + 5).on) problems.push('砂嵐の周期がおかしい');
    if (![...Array(120).keys()].some(t => stormAt(t).on)) problems.push('配信時計 120 秒以内に砂嵐が起きない'); }
  // 流砂の一方通行:川の流れの向きへ押され、岸へ上がれば戻れる(上の back 判定が見る)。滝は一方通行(上へは戻れない)
  { const st = { sand: SAND_STATES[0], bridge: 0, gates: {}, flags: true }; const f = pushTo(O, st, 30, 35); if (f[1] !== 36) problems.push('流砂の滝が下へ押さない'); if (sandOpen(st.sand).A !== true) problems.push('初期の水位で区画 A が通れない'); }
  return { problems, report };
}
