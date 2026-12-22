// 種つきの階を作る純粋な関数(CH5 §3.2)。genFloor(seed, floor, opts) → MapB、boardOf(seed, floor, band) → 札の配列、checkFloor(M) → ソルバーの結果。DOM を知らない。
import { RNG, hashStr } from '../../rng.js';
import { G, MapB, DIRV, DIRS } from '../../mapkit.js';
import { cellBlocked5, pushTo5 } from './dyn.js';
import { FLOOR_SIZE, FLOOR_TYPES, zoneOf, ADJ, poolOf, LOOT, BROADCAST, SIDE_TYPES, sideOpen, NISSHI_ZONES, EMERG_OK, SPECIAL, floorKind, K } from './floors.js';

const BANDS = ['yoi', 'shinya', 'ushi', 'ake', 'asa', 'hiru'];
const key2 = (x, y) => x + ',' + y;

// ---------- 道具 ----------
function carve(M, x, y, w, h, t = G.TFLOOR) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 1 && j >= 1 && i < M.w - 1 && j < M.h - 1) { const c = M.g[M.i(i, j)]; if (c === G.STAIRUP || c === G.STAIRDN) continue; M.setG(i, j, t); M.block(i, j, 0); } }
function corridor(M, a, b) {   // 幅 2 の L 字
  const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
  carve(M, x1, a.y, x2 - x1 + 2, 2); const y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y); carve(M, b.x, y1, 2, y2 - y1 + 2);
}
function bsp(rng, x0, y0, w, h, target) {
  let leaves = [{ x: x0, y: y0, w, h }], guard = 0;
  while (leaves.length < target && guard++ < 100) {
    leaves.sort((a, b) => b.w * b.h - a.w * a.h); const L = leaves[0], horiz = L.w < L.h ? true : L.h < L.w ? false : rng.next() < 0.5, len = horiz ? L.h : L.w;
    if (len < 12) break; const cut = Math.floor(len * (0.4 + rng.next() * 0.2)); leaves.shift();
    if (horiz) leaves.push({ x: L.x, y: L.y, w: L.w, h: cut }, { x: L.x, y: L.y + cut, w: L.w, h: L.h - cut }); else leaves.push({ x: L.x, y: L.y, w: cut, h: L.h }, { x: L.x + cut, y: L.y, w: L.w - cut, h: L.h });
  }
  return leaves;
}
const center = r => ({ x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) });
function bfsDist(M, from) {   // 歩ける(壁でない・TFLOOR 系)マスの距離。物とシンボルは無視して地形だけ
  const d = new Int32Array(M.w * M.h).fill(-1), q = [from]; d[M.i(from.x, from.y)] = 0;
  for (let h = 0; h < q.length; h++) { const c = q[h]; for (const k of DIRS) { const nx = c.x + DIRV[k][0], ny = c.y + DIRV[k][1]; if (M.inb(nx, ny) && M.g[M.i(nx, ny)] !== G.TWALL && d[M.i(nx, ny)] < 0) { d[M.i(nx, ny)] = d[M.i(c.x, c.y)] + 1; q.push({ x: nx, y: ny }); } } }
  return d;
}
function shuffled(rng, a) { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = rng.int(i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; }
function vault(M, rng, rooms, doorTile) {   // 3×3 の小部屋を部屋の外側に足す。戸口のマスを返す
  for (const r of shuffled(rng, rooms)) for (const side of shuffled(rng, [0, 1, 2, 3])) {
    const span = side < 2 ? r.w - 2 : r.h - 2; if (span < 1) continue;
    for (const k of shuffled(rng, Array.from({ length: span }, (_, i) => i))) {
      let dx, dy, vx, vy;
      if (side === 0) { dx = r.x + 1 + k; dy = r.y - 1; vx = dx - 1; vy = dy - 3; } else if (side === 1) { dx = r.x + 1 + k; dy = r.y + r.h; vx = dx - 1; vy = dy + 1; }
      else if (side === 2) { dx = r.x - 1; dy = r.y + 1 + k; vx = dx - 3; vy = dy - 1; } else { dx = r.x + r.w; dy = r.y + 1 + k; vx = dx + 1; vy = dy - 1; }
      let ok = vx - 1 >= 1 && vy - 1 >= 1 && vx + 3 <= M.w - 2 && vy + 3 <= M.h - 2; if (!ok) continue;
      for (let j = vy - 1; j <= vy + 3 && ok; j++) for (let i = vx - 1; i <= vx + 3; i++) { if (M.g[M.i(i, j)] !== G.TWALL && !(i === dx && j === dy)) { ok = false; break; } }
      if (!ok || M.g[M.i(dx, dy)] !== G.TWALL) continue;
      const fx = dx + (side === 2 ? 1 : side === 3 ? -1 : 0), fy = dy + (side === 0 ? 1 : side === 1 ? -1 : 0); if (M.g[M.i(fx, fy)] !== G.TFLOOR) continue;
      carve(M, vx, vy, 3, 3); M.setG(dx, dy, doorTile); M.block(dx, dy, 0);
      const cells = []; for (let j = vy; j < vy + 3; j++) for (let i = vx; i < vx + 3; i++) cells.push({ x: i, y: j });
      return { door: { x: dx, y: dy }, cells, front: { x: fx, y: fy } };
    }
  }
  return null;
}

// ---------- 1 回ぶん作る ----------
export function genOnce(seed, floor, type, o) {
  const zone = zoneOf(floor), [w, h] = FLOOR_SIZE[zone], rng = new RNG(seed >>> 0), tag = `${o.tag || 'x'}.${floor}`;
  const adj = ADJ[hashStr(seed + ':adj:' + floor) % ADJ.length], tdef = FLOOR_TYPES.find(t => t.id === type) || FLOOR_TYPES[0];
  const M = new MapB('tou_f', `${floor}F ${adj}${tdef.name}`, w, h, 'tower'); M.ch5 = true; M.floor = floor; M.ftype = type; M.zone = zone;
  M.kdoor = {}; M.tdoor = {}; M.flow = {}; M.hand = {}; M.moonz = {}; M.keys = 0; M.pits = []; M.bakeKey = `tou_f:${seed}:${floor}:${type}`;
  M.g.fill(G.TWALL); M.b.fill(1);
  const pool = o.pool || poolOf(zone), used = new Set(), mark = (x, y, r = 1) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) used.add(key2(x + i, y + j)); };
  let rooms = [], cellsList = null;
  if (type === 'maze') {
    const cw = Math.floor((w - 1) / 2), ch = Math.floor((h - 1) / 2), vis = new Uint8Array(cw * ch), st = [[0, 0]]; vis[0] = 1; carve(M, 1, 1, 1, 1);
    while (st.length) {
      const [cx, cy] = st[st.length - 1], nb = DIRS.map(d => [cx + DIRV[d][0], cy + DIRV[d][1], d]).filter(([a, b]) => a >= 0 && b >= 0 && a < cw && b < ch && !vis[b * cw + a]);
      if (!nb.length) { st.pop(); continue; } const [nx, ny] = rng.pick(nb); vis[ny * cw + nx] = 1; carve(M, 1 + nx * 2, 1 + ny * 2, 1, 1); carve(M, 1 + cx + nx, 1 + cy + ny, 1, 1); st.push([nx, ny]);
    }
    cellsList = []; for (let j = 1; j < h - 1; j += 2) for (let i = 1; i < w - 1; i += 2) if (M.g[M.i(i, j)] === G.TFLOOR) cellsList.push({ x: i, y: j });
    rooms = cellsList.map(c => ({ x: c.x, y: c.y, w: 1, h: 1 }));
  } else {
    const half = type === 'twin';
    const leaves = bsp(rng, 1, 1, half ? Math.floor((w - 2) / 2) : w - 2, h - 2, 5 + rng.int(5));
    for (const L of leaves) { const rw = Math.max(4, L.w - 4 - rng.int(5)), rh = Math.max(4, L.h - 4 - rng.int(5)), rx = L.x + 1 + rng.int(Math.max(1, L.w - rw - 1)), ry = L.y + 1 + rng.int(Math.max(1, L.h - rh - 1)); rooms.push({ x: rx, y: ry, w: Math.min(rw, L.w - 1), h: Math.min(rh, L.h - 1) }); }
    for (const r of rooms) carve(M, r.x, r.y, r.w, r.h);
    for (let i = 1; i < rooms.length; i++) { let best = 0, bd = 1e9; for (let j = 0; j < i; j++) { const d = Math.abs(center(rooms[i]).x - center(rooms[j]).x) + Math.abs(center(rooms[i]).y - center(rooms[j]).y); if (d < bd) { bd = d; best = j; } } corridor(M, center(rooms[i]), center(rooms[best])); }
    for (let k = 0; k < 1 + rng.int(2); k++) { const a = rng.int(rooms.length), b = rng.int(rooms.length); if (a !== b) corridor(M, center(rooms[a]), center(rooms[b])); }
    if (half) {   // 左右対称:左半分を右にうつし、まん中を 2 本の廊下でつなぐ
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < Math.floor((w - 2) / 2) + 1; x++) if (M.g[M.i(x, y)] === G.TFLOOR) { carve(M, w - 1 - x, y, 1, 1); }
      const mid = Math.floor(w / 2); for (const ry of [rooms[0], rooms[rooms.length - 1]]) { const c = center(ry); carve(M, c.x, c.y, w - 1 - c.x - c.x + c.x + 1 - 1, 2); void mid; }
      const R2 = rooms.map(r => ({ x: w - r.x - r.w, y: r.y, w: r.w, h: r.h })); rooms = [...rooms, ...R2];
      const c0 = center(rooms[0]); corridor(M, c0, { x: w - 1 - c0.x - 1, y: c0.y });
    }
  }
  if (rooms.length < 2) return null;
  // 階段:下りは種で選んだ部屋、上りは歩いて最も遠い部屋(0.6 ×(幅+高さ)以上になるまで)
  const need = Math.floor(0.6 * (w + h)); let dn = null, upc = null, best = -1;
  for (let k = 0; k < 14; k++) {   // 下りの部屋を選び直して、いちばん遠い部屋まで 0.6 ×(幅+高さ)以上になるものを探す
    const c0 = center(rooms[rng.int(rooms.length)]), dist = bfsDist(M, c0), cand = rooms.map(r => ({ c: center(r), d: dist[M.i(center(r).x, center(r).y)] })).filter(x => x.d > 0).sort((a, b) => b.d - a.d);
    if (cand.length && cand[0].d > best) { best = cand[0].d; dn = c0; upc = cand[0].c; } if (best >= need) break;
  }
  if (!dn) return null;
  M.setG(dn.x, dn.y, G.STAIRDN); M.setG(upc.x, upc.y, G.STAIRUP); M.down = { ...dn }; M.up = { ...upc };
  M.spawn = { x: dn.x + 1, y: dn.y }; M.upFront = { x: upc.x + 1, y: upc.y }; M.landing = { x: upc.x - 1, y: upc.y };
  if (type === 'maze') { M.spawn = { x: dn.x, y: dn.y + 1 }; M.upFront = { x: upc.x, y: upc.y + 1 }; M.landing = { x: upc.x, y: upc.y + 1 }; for (const c of [M.spawn, M.upFront]) if (M.g[M.i(c.x, c.y)] === G.TWALL) { const alt = DIRS.map(d => ({ x: dn.x + DIRV[d][0], y: dn.y + DIRV[d][1] })).find(q => M.g[M.i(q.x, q.y)] === G.TFLOOR); if (c === M.spawn && alt) M.spawn = alt; } {
    const f = q => DIRS.map(d => ({ x: q.x + DIRV[d][0], y: q.y + DIRV[d][1] })).find(c => M.g[M.i(c.x, c.y)] === G.TFLOOR) || null; M.spawn = f(dn) || M.spawn; M.upFront = f(upc) || M.upFront; M.landing = M.upFront; } }
  mark(dn.x, dn.y, 1); mark(upc.x, upc.y, 1); used.add(key2(M.spawn.x, M.spawn.y));
  const deadEnd = (x, y) => DIRS.filter(d => M.g[M.i(x + DIRV[d][0], y + DIRV[d][1])] !== G.TWALL).length <= 1;   // 迷路の行き止まり(物はここにだけ置く。道をふさがない)
  const free = (n = 1) => { const out = []; for (let t = 0; t < 600 && out.length < n; t++) { const r = rng.pick(rooms), x = r.x + rng.int(r.w), y = r.y + rng.int(r.h); if (M.g[M.i(x, y)] !== G.TFLOOR || used.has(key2(x, y)) || M.b[M.i(x, y)] || (type === 'maze' && !deadEnd(x, y))) continue; mark(x, y, type === 'maze' ? 0 : 1); out.push({ x, y }); } return out; };
  const T = o.tag || 'x', id = s => `tf.${T}.${floor}.${s}`;
  // 型の仕掛け
  const chest = (p, n) => M.thing(p.x, p.y, { type: 'chest', spr: 'chest', id: id('c' + n), loot: rng.next() < 0.4 ? { coins: 30 + floor * 3 } : { item: rng.pick(LOOT) } });
  let nChest = 0;
  const spot = (p, kind, name, mode = 'step') => M.spot({ id: id('sp' + M.spots.length), x: p.x, y: p.y, kind, name, mode });
  if (type === 'key' || type === 'twin') {
    const n = type === 'twin' ? 2 : 1 + rng.int(2), vs = [];
    for (let i = 0; i < n; i++) { const v = vault(M, rng, rooms, G.KDOOR); if (!v) return null; M.kdoor[key2(v.door.x, v.door.y)] = i; vs.push(v); for (const c of v.cells) used.add(key2(c.x, c.y)); mark(v.front.x, v.front.y, 0); }
    M.keys = n;
    const keyAt = (p, i) => M.thing(p.x, p.y, { type: 'tkey', spr: type === 'twin' ? 'btn' : i ? 'keyB' : 'keyY', mark: type === 'twin' ? (i ? 'B' : 'A') : null, id: id('k' + i), door: i, label: type === 'twin' ? 'スイッチ' : '鍵' });
    // 鍵 0 は外の部屋、鍵 1 は金庫 0 の中。宝は最後の金庫の中。双子は左右でたすきがけ(右のスイッチが左の金庫を開く)
    if (type === 'twin') { const L = rooms.filter(r => center(r).x < w / 2), R = rooms.filter(r => center(r).x >= w / 2); const pl = free(1)[0]; keyAt(pl, 0); void L; void R; keyAt(free(1)[0], 1); }
    else { keyAt(free(1)[0], 0); if (n === 2) { const c = vs[0].cells[4]; keyAt(c, 1); } }
    const last = vs[vs.length - 1].cells; chest(last[4].x === undefined ? last[0] : last[type === 'key' && n === 2 ? 4 : 4], nChest++);
    if (type === 'twin') { const c = vs[0].cells[4]; chest(c, nChest++); }
  }
  if (type === 'belt') {
    const cands = rooms.filter(r => r.h >= 5 && r.w >= 6 && !used.has(key2(r.x, r.y + 2))), k = Math.min(cands.length, 1 + rng.int(3));
    if (!k) return null;
    for (let i = 0; i < k; i++) {
      const r = cands.splice(rng.int(cands.length), 1)[0], f = rng.next() < 0.5 ? 'r' : 'l', y = r.y + 2;
      let hit = false; for (let x = r.x; x < r.x + r.w; x++) if (used.has(key2(x, y)) || used.has(key2(x, y - 1)) || used.has(key2(x, y + 1))) hit = true; if (hit) { continue; }
      for (let x = r.x + 1; x < r.x + r.w - 1; x++) { M.setG(x, y, G.BELT); M.flow[key2(x, y)] = f; used.add(key2(x, y)); }
      const ex = f === 'r' ? r.x + r.w - 1 : r.x; used.add(key2(ex, y)); chest({ x: ex, y }, nChest++);
      M.beltRooms = (M.beltRooms || 0) + 1;
    }
    if (!M.beltRooms) return null;
  }
  if (type === 'dark') { M.dim = { r: 4 }; M.lights = [{ x: dn.x, y: dn.y, r: 4 }, { x: upc.x, y: upc.y, r: 3 }]; for (const p of free(2 + rng.int(2))) { M.lights.push({ x: p.x, y: p.y, r: 3 }); } spot(free(1)[0], 'view', '灯りの撮れ高'); }
  if (type === 'pit') { const n = 3 + rng.int(4); for (const p of free(n)) { M.setG(p.x, p.y, G.PIT); M.pits.push(p); } }
  if (type === 'broadcast') { M.rule = BROADCAST[rng.int(BROADCAST.length)]; }
  if (type === 'bamboo') {
    const upR = rooms.find(r => upc.x >= r.x && upc.x < r.x + r.w && upc.y >= r.y && upc.y < r.y + r.h) || rooms[0], other = rooms.filter(r => r !== upR);
    const B = rng.pick(other); corridor(M, center(upR), center(B)); M.bamboo = [];
    const c1 = center(upR), c2 = center(B); const mids = [{ x: c2.x, y: Math.floor((c1.y + c2.y) / 2) }, { x: Math.floor((c1.x + c2.x) / 2), y: c1.y }];
    for (let i = 0; i < 2; i++) { const p = mids[i]; if (M.g[M.i(p.x, p.y)] === G.TFLOOR && !used.has(key2(p.x, p.y)) && !M.b[M.i(p.x, p.y)]) { M.symbol({ id: id('bb' + i), x: p.x, y: p.y, enemies: ['take'], name: '竹の芽' }); M.bamboo.push(id('bb' + i)); mark(p.x, p.y, 0); } }
  }
  if (type === 'star') { const p = free(1)[0]; M.thing(p.x, p.y, { type: 'window', spr: 'orbW', id: id('win'), band: 'ushi', label: '天井の窓' }); M.spot({ id: id('star'), x: p.x, y: p.y, kind: 'view', name: '流れ星', mode: 'thing' }); }
  if (type === 'reverse') {
    M.reverse = true; M.fake = { x: dn.x - 1, y: dn.y }; if (M.g[M.i(M.fake.x, M.fake.y)] !== G.TFLOOR) return null; M.setG(M.fake.x, M.fake.y, G.STAIRUP); mark(M.fake.x, M.fake.y, 0);
    M.thing(dn.x, dn.y - 1 >= 1 && M.g[M.i(dn.x, dn.y - 1)] === G.TFLOOR ? dn.y - 1 : dn.y + 1, { type: 'sign', spr: 'sign', id: id('rev'), text: 'この階は、上りと下りの階段の見た目が入れかわっている。黒い口があいた階段が、本物の上りだ。' });
  }
  if (type === 'clock') {
    const v = vault(M, rng, rooms, G.TDOOR); if (!v) return null; const bi = rng.int(4); M.tdoor[key2(v.door.x, v.door.y)] = [BANDS[bi], BANDS[bi + 1]]; for (const c of v.cells) used.add(key2(c.x, c.y)); mark(v.front.x, v.front.y, 0); chest(v.cells[4], nChest++);
  }
  // 撮れ高・宝・敵・できごと
  if (type === 'plain' || type === 'dark') { if (type === 'plain') spot(free(1)[0], 'view', '階の撮れ高'); }
  if (type === 'maze') { for (const p of free(2)) chest(p, nChest++); }
  if (type === 'twin') { for (const p of free(1)) spot(p, 'view', '双子の窓'); spot(free(1)[0], 'view', '鏡のような廊下'); }
  if (type === 'broadcast') spot(free(1)[0], 'happen', '放送の撮れ高');
  if (type === 'pit') spot(free(1)[0], 'hidden', '穴の底の光');
  if (type === 'reverse') spot(free(1)[0], 'happen', '逆さの撮れ高');
  if (type === 'bamboo') spot(free(1)[0], 'view', '竹林のざわめき');
  if (type === 'clock') spot(free(1)[0], 'view', '時計の音');
  if (type === 'key' && rng.next() < 0.5) spot(free(1)[0], 'hidden', '鍵の階の隠しごと');
  if (type === 'belt' || type === 'star') spot(free(1)[0], 'view', '階の撮れ高');
  const ns = 3 + rng.int(4);
  for (let i = 0; i < ns; i++) { const p = free(1)[0]; if (!p) break; const far = Math.abs(p.x - dn.x) + Math.abs(p.y - dn.y) > 4; if (!far) continue; M.symbol({ id: id('s' + i), x: p.x, y: p.y, enemies: rng.next() < 0.3 ? [rng.pick(pool), rng.pick(pool)] : [rng.pick(pool)], name: '塔の魔物' }); }
  if (EMERG_OK(floor) && rng.next() < K.emerg) { const p = free(1)[0]; if (p) { M.setG(p.x, p.y, G.ESTAIR); M.estair = p; } }
  if (rng.next() < K.eventP) { const p = free(1)[0]; if (p) { if (rng.next() < 0.5) M.npc({ id: 'tf.sleeper', x: p.x, y: p.y, sprite: 'Character/Villager1', dir: 'down' }); else M.thing(p.x, p.y, { type: 'counter2', spr: 'vend', id: id('vend'), label: '自販機' }); } }
  if (rng.next() < 0.3 && type !== 'maze') { const p = free(1)[0]; if (p) chest(p, nChest++); }
  M.spawnCell = M.spawn; M.rooms = rooms.length; M.roomRects = type === 'maze' ? [] : rooms; M.keepRect(0, 0, w, h);
  return M;
}

// ---------- ソルバー(1 階ぶん)----------
// 歩けるマスを数える。鍵の扉は「取れた鍵の扉を開く」を繰り返して調べる。opts.band で時刻の扉の状態、opts.wallIds でシンボルを壁にする、opts.pitsOk で穴を歩けるとみなす
export function floorReach(M, o = {}) {
  const st = { band: o.band || 'none', opened: {}, gateOpen: !!o.gateOpen, hands: o.hands, moon: o.moon, layer: o.layer };
  const symAt = new Map(M.symbols.map(s => [key2(s.x, s.y), s])), wall = o.wallIds || new Set(), starts = o.starts || [M.spawn];
  let seen, edges;
  for (let iter = 0; iter < 8; iter++) {
    seen = new Uint8Array(M.w * M.h); edges = []; const q = [];
    for (const s of starts) { seen[M.i(s.x, s.y)] = 1; q.push([s.x, s.y]); }
    const passable = (x, y) => { if (!M.inb(x, y)) return false; if (M.b[M.i(x, y)]) { const s = symAt.get(key2(x, y)); if (!s || wall.has(s.id)) return false; } return true; };
    for (let h = 0; h < q.length; h++) {
      const [x, y] = q[h];
      for (const d of DIRS) {
        const nx = x + DIRV[d][0], ny = y + DIRV[d][1]; if (!passable(nx, ny)) continue; if (cellBlocked5(M, st, nx, ny)) continue; if (M.g[M.i(nx, ny)] === G.PIT && !o.pitsOk) continue;
        const [px, py] = pushTo5(M, st, nx, ny, (a, b) => symAt.has(key2(a, b))); edges.push([M.i(x, y), M.i(px, py)]);
        if (!seen[M.i(px, py)]) { seen[M.i(px, py)] = 1; q.push([px, py]); }
      }
    }
    let changed = false;   // 鍵に隣のマスから届けば、その扉が開く
    for (const t of Object.values(M.things)) if (t.type === 'tkey' && !st.opened[t.door] && DIRS.some(d => { const a = t.x + DIRV[d][0], b = t.y + DIRV[d][1]; return M.inb(a, b) && seen[M.i(a, b)]; })) { st.opened[t.door] = 1; changed = true; }
    if (!changed) break;
  }
  return { seen, edges, st, at: (x, y) => !!seen[M.i(x, y)], near: (x, y) => DIRS.some(d => { const a = x + DIRV[d][0], b = y + DIRV[d][1]; return M.inb(a, b) && seen[M.i(a, b)]; }) || !!seen[M.i(x, y)] };
}
// 逆向き探索:edges の逆をたどって target から行ける印
export function reverseReach(M, edges, target) {
  const rev = new Map(); for (const [a, b] of edges) { if (!rev.has(b)) rev.set(b, []); rev.get(b).push(a); }
  const ok = new Uint8Array(M.w * M.h), q = [M.i(target.x, target.y)]; ok[q[0]] = 1;
  for (let h = 0; h < q.length; h++) for (const a of rev.get(q[h]) || []) if (!ok[a]) { ok[a] = 1; q.push(a); }
  return ok;
}
export function checkFloor(M) {
  const problems = [], tag = `${M.floor}F:${M.ftype}`;
  const R = floorReach(M, { band: 'none', wallIds: new Set(M.bamboo || []) });   // 時刻の扉は閉じた状態、竹の芽は 1 体も刈らない状態
  if (M.g[M.i(M.up.x, M.up.y)] !== G.STAIRUP || M.g[M.i(M.down.x, M.down.y)] !== G.STAIRDN) problems.push(`${tag} 階段のマスが無い`);
  if (!R.at(M.up.x, M.up.y)) problems.push(`${tag} 上り階段に届かない`);
  for (const s of M.spots) if (!R.near(s.x, s.y)) problems.push(`${tag} 撮れ高 ${s.id} に届かない`);
  const tb = Object.values(M.tdoor)[0], R1 = tb ? floorReach(M, { band: tb[0], wallIds: new Set(M.bamboo || []) }) : R;   // 時刻の扉の中の宝は、その時間帯なら届く
  for (const t of Object.values(M.things)) if ((t.type === 'chest' || t.type === 'tkey' || t.type === 'window' || t.type === 'counter2') && !R.near(t.x, t.y) && !R1.near(t.x, t.y)) problems.push(`${tag} ${t.type} ${t.id} に届かない`);
  for (const s of M.symbols) if (!R.near(s.x, s.y) && !(M.bamboo || []).includes(s.id)) problems.push(`${tag} 魔物 ${s.id} に届かない`);
  if (M.estair && !R.at(M.estair.x, M.estair.y)) problems.push(`${tag} 非常階段に届かない`);
  if (M.fake && !R.at(M.fake.x, M.fake.y)) problems.push(`${tag} 偽の階段に届かない`);
  if (M.landing && !R.at(M.landing.x, M.landing.y)) problems.push(`${tag} 着地点に届かない`);
  // 動く歩道:行ける場所から上り階段へ必ず戻れる
  const back = reverseReach(M, R.edges, M.up);
  for (let i = 0; i < R.seen.length; i++) if (R.seen[i] && !back[i] && M.g[i] !== G.PIT) { problems.push(`${tag} (${i % M.w},${Math.floor(i / M.w)}) から上り階段へ戻れない`); break; }
  // 穴をふんでも(下の階の着地点から)戻れることは、着地点が上り階段の前であることで保証する(M.landing)
  return { ok: !problems.length, problems };
}
export function floorTypeOf(seed, floor) {
  const z = zoneOf(floor), ts = FLOOR_TYPES.filter(t => t.zone <= z), r = new RNG(hashStr(seed + ':type:' + floor)); return r.weighted(ts, t => t.id === 'plain' ? 2 : 1).id;
}
// 種つきの階。通らなければ種を 1 つずらして作り直す(最大 retry 回)。それでも通らなければ「ふつうの階」(仕掛けなし)
export function genFloor(seed, floor, opts = {}) {
  const retry = K.retry, type0 = opts.type || floorTypeOf(seed, floor);
  for (let t = 0; t < retry; t++) {
    const M = genOnce((hashStr(`${seed}:floor:${floor}`) + t * 7919) >>> 0, floor, type0, opts); if (!M) continue;
    const c = checkFloor(M); if (c.ok) { M.tries = t; return M; }
  }
  for (let t = 0; t < 40; t++) { const M = genOnce((hashStr(`${seed}:safe:${floor}`) + t * 104729) >>> 0, floor, 'plain', opts); if (M && checkFloor(M).ok) { M.tries = retry; M.fallback = true; return M; } }
  throw new Error('塔の階を作れなかった ' + floor);
}

// ---------- 案内板 ----------
// 札の配列。種で決まる(同じ配信の同じ階では同じ札が出る)。used = { 型id: 回数 }(同じ型は 1 配信 2 回まで)
export function boardOf(seed, floor, band, used = {}, tt = 0, up = 0) {   // up = 階段の人(モデ):寄り道・非常階段の札の率に足す
  const r = new RNG(hashStr(`${seed}:board:${floor}`)), cards = [{ id: 'main', name: '本階段', to: floor + 1 }];
  const ok = s => (used[s.id] || 0) < 2 && sideOpen(s, band, tt);
  const nisshi = NISSHI_ZONES.includes(zoneOf(floor)) && floor === nisshiFloor(seed, zoneOf(floor));
  const timedIds = ['tsuki', 'nagare', 'asayake'], timed = SIDE_TYPES.filter(s => timedIds.includes(s.id) && ok(s));
  if (nisshi) cards.push({ id: 'side', type: 'nisshi', name: '管理人の日誌' });
  else if (r.next() < K.side + up) { const pool = SIDE_TYPES.filter(s => !timedIds.includes(s.id) && s.id !== 'nisshi' && ok(s)); if (pool.length) { const s = r.pick(pool); cards.push({ id: 'side', type: s.id, name: s.name, icon: s.icon }); } }
  if (timed.length && r.next() < 0.5) { const s = r.pick(timed); cards.push({ id: 'timed', type: s.id, name: s.name, icon: s.icon }); }
  if (EMERG_OK(floor) && floor + 2 <= 99 && r.next() < K.emerg + up) cards.push({ id: 'emerg', name: '非常階段', to: 0 });
  return cards;
}
export const nisshiFloor = (seed, zone) => { let f = (zone - 1) * 10 + 1 + (hashStr(`${seed}:nisshi:${zone}`) % 8); while (floorKind(f) !== 'gen') f++; return f; };

// ---------- 寄り道の小部屋(12×10 前後・手作り 12 型)----------
export function buildSide(type, opts = {}) {
  const w = 12, h = 10, M = new MapB('tou_side', (SIDE_TYPES.find(s => s.id === type) || {}).name || '寄り道', w, h, 'tower'); M.ch5 = true; M.side = type; M.zone = opts.zone || 1;
  M.kdoor = {}; M.tdoor = {}; M.flow = {}; M.hand = {}; M.moonz = {}; M.bakeKey = `tou_side:${type}`;
  M.g.fill(G.TWALL); M.b.fill(1); carve(M, 1, 1, w - 2, h - 2);
  const tag = opts.tag || 'x', id = s => `ts.${tag}.${s}`;
  M.setG(5, h - 2, G.STAIRDN); M.setG(6, h - 2, G.STAIRDN); M.exit = [{ x: 5, y: h - 2 }, { x: 6, y: h - 2 }]; M.spawn = { x: 5, y: h - 3 };
  const chest = (x, y, n, loot) => M.thing(x, y, { type: 'chest', spr: 'chest', id: id('c' + n), loot });
  const sp = (x, y, kind, name, mode = 'step') => M.spot({ id: id('sp' + M.spots.length), x, y, kind, name, mode });
  const sym = (x, y, en, name) => M.symbol({ id: id('s' + M.symbols.length), x, y, enemies: en, name });
  const pool = opts.pool || poolOf(M.zone);
  switch (type) {
    case 'treasure': chest(2, 2, 0, { item: 'kanpan' }); chest(5, 2, 1, { coins: 80 }); chest(9, 2, 2, { item: 'mizu' }); break;
    case 'lair': sym(6, 3, [pool[2], pool[1]], '強敵'); sp(2, 2, 'happen', '強敵の撮れ高'); break;
    case 'rest': M.thing(2, 2, { type: 'bedtower', spr: null, id: id('bed'), label: '仮眠ベッド' }); M.obj('bed', 2, 3); M.thing(9, 2, { type: 'counter2', spr: 'vend', id: id('vend'), label: '自販機' }); break;
    case 'night': sp(6, 2, 'view', '夜景', 'step'); break;
    case 'nagare': sp(6, 2, 'view', '流れ星', 'step'); break;
    case 'asayake': sp(6, 2, 'view', '朝焼け', 'step'); break;
    case 'tsuki': for (let x = 2; x <= 9; x += 2) { M.setG(x, 4, G.MOONF); M.moonz[x + ',4'] = 0; } sp(6, 2, 'view', '月の階の月', 'step'); break;
    case 'uta': M.thing(6, 3, { type: 'karaoke', spr: 'mike', id: id('uta'), label: 'カラオケの機械' }); sp(3, 2, 'view', 'カラオケ部屋', 'step'); break;
    case 'graffiti': for (let i = 0; i < 3; i++) M.thing(2 + i * 3, 2, { type: 'sign', spr: 'sign', id: id('g' + i), text: ['「ここまで来た人へ。眠くなったら寝よう」', '「3 時の鐘は聞こえた?」', '「100 階の上は、朝らしい」'][i] }); break;
    case 'uranai': M.thing(6, 3, { type: 'tarot', spr: 'orbW', id: id('tarot'), text: '占いの机だ。タロットが 1 枚伏せてある。' }); break;
    case 'nisshi': M.thing(6, 3, { type: 'nisshi', spr: 'nbook', id: id('nisshi'), text: '管理人の日誌が 1 ページ、机に残っている。' }); sp(3, 2, 'hidden', '日誌のページ', 'step'); break;
    case 'senjin': M.thing(6, 3, { type: 'sign', spr: 'orbR', id: id('senjin'), text: '寝落ちした先人の配信がつけっぱなしだ。コメント欄には昔の視聴者が残っている。' }); chest(2, 2, 0, { coins: 200 }); break;
  }
  M.keepRect(0, 0, w, h); return M;
}
