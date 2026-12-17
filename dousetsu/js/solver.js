// 到達性ソルバー(§9.6):歩き・鎮火・お題・撮れ高。ゲーム本体と同じ MAPS を、同じ歩ける規則で調べる。
import { MAPS, DIRV, DIRS, G } from './maps.js';
import { ODAI } from './params.js';
import { needsOk } from './odai.js';

const key = (m, x, y) => m + ':' + x + ',' + y;

// opts.antiWalls: 炎上中のアンチを壁にする / opts.symbolWalls: 通常のシンボルを壁にする(ストーリーの敵は通る)
export function reach(starts, opts = {}) {
  const { antiWalls = false, symbolWalls = false, flaming = false } = opts;
  const seen = new Set(), q = [];
  const walls = {};
  for (const id of Object.keys(MAPS)) {
    const M = MAPS[id], w = new Set();
    if (flaming && antiWalls) for (const [x, y] of M.antis) w.add(x + ',' + y);
    if (symbolWalls) for (const s of M.symbols) if (!s.story) w.add(s.x + ',' + s.y);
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
    const wp = M.warps[x + ',' + y];
    if (wp && free(wp.to, wp.tx, wp.ty) && !seen.has(key(wp.to, wp.tx, wp.ty))) { seen.add(key(wp.to, wp.tx, wp.ty)); q.push([wp.to, wp.tx, wp.ty]); }
    for (const d of DIRS) { const [dx, dy] = DIRV[d]; const nx = x + dx, ny = y + dy; if (free(m, nx, ny) && !seen.has(key(m, nx, ny))) { seen.add(key(m, nx, ny)); q.push([m, nx, ny]); } }
  }
  return seen;
}
export const has = (seen, m, x, y) => seen.has(key(m, x, y));
export const touch = (seen, m, x, y) => has(seen, m, x, y) || DIRS.some(d => has(seen, m, x + DIRV[d][0], y + DIRV[d][1]));

export function checkAll() {
  const problems = [], report = { combos: [], spots: {}, cells: {} };
  const starts = [['hajimari', 9, 44], ['uramori', 2, 24]];
  for (const sh of MAPS.uramori.safehouses) starts.push(['uramori', sh.x, sh.y + 1]);
  const combos = [];
  for (const flaming of [false, true]) for (const night of [false, true]) combos.push({ flaming, night, antiWalls: true });
  combos.push({ flaming: false, night: false, symbolWalls: true, label: 'symbolWalls' });
  for (const c of combos) {
    const seen = reach(starts, c); const lab = `炎上${c.flaming ? '中' : 'なし'}/${c.night ? '夜' : '昼'}${c.symbolWalls ? '/通常シンボルを壁' : ''}`;
    let n = 0;
    for (const id of Object.keys(MAPS)) {
      const M = MAPS[id];
      // 歩けるマスが全部つながっているか(閉じこめられるマスがない)。外周の飾り木の内側などの「到達不能の歩けるマス」を数える
      let total = 0, got = 0;
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (!M.b[M.i(x, y)] && !M.warps[x + ',' + y] && !(c.flaming && M.antis.some(a => a[0] === x && a[1] === y))) { total++; if (has(seen, id, x, y)) got++; }
      report.cells[id] = { total, got };
      if (got !== total) { const miss = []; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (!M.b[M.i(x, y)] && !M.warps[x + ',' + y] && !(c.flaming && M.antis.some(a => a[0] === x && a[1] === y)) && !has(seen, id, x, y)) miss.push(x + ',' + y); problems.push(`${lab}: ${id} に行けない歩けるマス ${total - got} 個: ${miss.slice(0, 8).join(' ')}`); }
      // 物・NPC・シンボル・小屋・スポット・出入り口
      for (const t of Object.values(M.things)) if (!touch(seen, id, t.x, t.y)) problems.push(`${lab}: ${id} の物 ${t.id || t.type}(${t.x},${t.y}) に行けない`);
      for (const t of M.npcs) if (!touch(seen, id, t.x, t.y)) problems.push(`${lab}: ${id} の NPC ${t.id} に行けない`);
      for (const t of M.symbols) { if (c.symbolWalls && !t.story) continue; if (!touch(seen, id, t.x, t.y)) problems.push(`${lab}: ${id} のシンボル ${t.id} に行けない`); }
      for (const t of M.spots) { const ok = t.mode === 'step' ? has(seen, id, t.x, t.y) : touch(seen, id, t.x, t.y); if (!ok && !(c.symbolWalls && t.mode === 'symbol')) problems.push(`${lab}: ${id} のスポット ${t.id} に行けない`); }
      for (const k of Object.keys(M.warps)) { const [x, y] = k.split(',').map(Number); if (!has(seen, id, x, y)) problems.push(`${lab}: ${id} の出入口 ${k} に行けない`); }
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
  for (const [id, min] of [['hajimari', 8], ['uramori', 10]]) { report.spots[id] = MAPS[id].spots.length; if (MAPS[id].spots.length < min) problems.push(`${id} の撮れ高スポットが ${MAPS[id].spots.length} 個(${min} 以上必要)`); }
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
