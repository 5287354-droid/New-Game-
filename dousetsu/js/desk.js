// 配信デスク(EXPANSION §4):机のマス目・置く/回す/外す・保存 3 つ・おまかせ・隣どうしのシナジー・機材の入手・案件。DOM も乱数も使わない(決定的)。
// 保存は sv.desk = { w, h, placed:[{id,x,y,rot}], presets:[ null | { name, placed } ×3 ] } と sv.devices = { id: true } と sv.sponsor = { id: { step, done } }。
import { P } from './params.js';
import { DEVICES, DEVICE_IDS, SYNERGIES, SPONSORS } from './data/devices.js';
import { KIKAKU } from './registry.js';
import { CREW_EQUIP } from './data/crew.js';
export { DEVICES, DEVICE_IDS, SYNERGIES, SPONSORS };

export const PRESET_NAMES = ['探索用', 'ボス用', '料理配信用'];

// ---- 形 ----
const norm = cells => { const mx = Math.min(...cells.map(c => c[0])), my = Math.min(...cells.map(c => c[1])); return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]); };
export function shapeOf(id, rot = 0) {
  let c = DEVICES[id].shape.map(p => [...p]);
  for (let r = 0; r < ((rot % 4) + 4) % 4; r++) c = c.map(([x, y]) => [-y, x]);
  return norm(c);
}
export const sizeOfShape = cells => [Math.max(...cells.map(c => c[0])) + 1, Math.max(...cells.map(c => c[1])) + 1];
export const cellsOf = p => shapeOf(p.id, p.rot).map(([x, y]) => [p.x + x, p.y + y]);
// 見た目が同じになる向きは 1 つにまとめる(おまかせ・数えるテストが使う)
export function uniqueRots(id) { const seen = new Set(), out = []; for (let r = 0; r < 4; r++) { const k = JSON.stringify(shapeOf(id, r)); if (!seen.has(k)) { seen.add(k); out.push(r); } } return out; }

// ---- 机の大きさ(育つ) ----
export function deskSize(sv) {
  const cl = (sv.chapters && sv.chapters.cleared) || []; let w = 0, h = 0;
  for (const [ch, ww, hh] of P.desk.size) if (cl.includes(ch)) { w = ww; h = hh; }
  return { w, h };
}
export function ensureDesk(sv) {
  const d = sv.desk || (sv.desk = { w: 0, h: 0, placed: [], presets: [] });
  const s = deskSize(sv); if (s.w * s.h >= d.w * d.h) { d.w = s.w; d.h = s.h; }
  if (!sv.devices) sv.devices = {};
  if (!Array.isArray(d.placed)) d.placed = [];
  if (!Array.isArray(d.presets)) d.presets = [];
  while (d.presets.length < P.desk.presets) d.presets.push(null);
  d.presets.length = P.desk.presets;
  d.placed = cleanPlaced(sv, d.placed);
  if (!sv.sponsor) sv.sponsor = {};
  return d;
}
export const owned = (sv, id) => !!(sv.devices && sv.devices[id] && DEVICES[id]);
export const ownedIds = sv => DEVICE_IDS.filter(id => owned(sv, id));

// ---- 置けるか ----
export function occupied(placed, ignoreId = null) { const m = new Map(); for (const p of placed) if (p.id !== ignoreId) for (const [x, y] of cellsOf(p)) m.set(x + ',' + y, p.id); return m; }
// 置けない理由:null なら置ける
export function whyNot(sv, id, x, y, rot, ignoreId = id) {
  const d = sv.desk; if (!DEVICES[id]) return '知らない機材'; if (!owned(sv, id)) return 'もっていない';
  const occ = occupied(d.placed, ignoreId);
  for (const [cx, cy] of cellsOf({ id, x, y, rot })) {
    if (cx < 0 || cy < 0 || cx >= d.w || cy >= d.h) return '机からはみ出す';
    if (occ.has(cx + ',' + cy)) return '重なる';
  }
  return null;
}
export const canPlace = (sv, id, x, y, rot, ignoreId = id) => whyNot(sv, id, x, y, rot, ignoreId) === null;
function cleanPlaced(sv, list) {
  const d = sv.desk, out = [];
  for (const p of list || []) {
    if (!p || !DEVICES[p.id] || !owned(sv, p.id) || out.some(q => q.id === p.id)) continue;
    const q = { id: p.id, x: p.x | 0, y: p.y | 0, rot: ((p.rot | 0) % 4 + 4) % 4 };
    const occ = occupied(out); let ok = true;
    for (const [cx, cy] of cellsOf(q)) if (cx < 0 || cy < 0 || cx >= d.w || cy >= d.h || occ.has(cx + ',' + cy)) ok = false;
    if (ok) out.push(q);
  }
  return out;
}
export function place(sv, id, x, y, rot = 0) {
  ensureDesk(sv); if (!canPlace(sv, id, x, y, rot)) return false;
  const d = sv.desk; d.placed = d.placed.filter(p => p.id !== id); d.placed.push({ id, x, y, rot: ((rot % 4) + 4) % 4 }); return true;
}
export function remove(sv, id) { const d = ensureDesk(sv), n = d.placed.length; d.placed = d.placed.filter(p => p.id !== id); return d.placed.length < n; }
// 置いてある機材を 90 度回す。そのままでは入らないときは、近い置き場所にずらす
export function rotatePlaced(sv, id) {
  const d = ensureDesk(sv), p = d.placed.find(q => q.id === id); if (!p) return false;
  const rot = (p.rot + 1) % 4; let best = null;
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (canPlace(sv, id, x, y, rot)) { const dist = Math.abs(x - p.x) + Math.abs(y - p.y); if (!best || dist < best.dist) best = { x, y, dist }; }
  if (!best) return false;
  p.rot = rot; p.x = best.x; p.y = best.y; return true;
}
export const usedCells = sv => ensureDesk(sv).placed.reduce((a, p) => a + DEVICES[p.id].shape.length, 0);
export const deskCells = sv => { const d = ensureDesk(sv); return d.w * d.h; };

// ---- 隣どうしのシナジー ----
export function adjacent(pa, pb) {
  const A = cellsOf(pa), B = cellsOf(pb);
  return A.some(([ax, ay]) => B.some(([bx, by]) => Math.abs(ax - bx) + Math.abs(ay - by) === 1));
}
export function synergies(sv, placed = ensureDesk(sv).placed) {
  const out = [];
  for (const s of SYNERGIES) { const a = placed.find(p => p.id === s.a), b = placed.find(p => p.id === s.b); if (a && b && adjacent(a, b)) out.push({ ...s, pa: a, pb: b }); }
  return out;
}
// 配信に持ちこむ効果の表(live.dev)。{ mic:1, … , s1:1(シナジー 1) }
export function effects(sv) {
  const d = ensureDesk(sv), m = {};
  for (const p of d.placed) m[p.id] = 1;
  for (const s of synergies(sv)) m['s' + s.n] = 1;
  return m;
}
// 配信中の問い合わせ。機材トラブルで止まっている機材は効かない
export function devOn(L, id) {
  if (!L || !L.dev || !L.dev[id]) return false;
  const st = L.devStop; if (st && st.id === id && L.clock < st.until) return false;
  return true;
}
// 精算(配信のおわり)では、機材トラブルの止まりは関係なく、置いてあった機材はみな数える
export const devHas = (L, id) => !!(L && L.dev && L.dev[id]);
export const synHas = (L, n) => !!(L && L.dev && L.dev['s' + n]);
export function synOn(L, n) {
  if (!L || !L.dev || !L.dev['s' + n]) return false;
  const s = SYNERGIES[n - 1], st = L.devStop; if (st && (st.id === s.a || st.id === s.b) && L.clock < st.until) return false;
  return true;
}
// シナジーの数字の倍率(ぎあ太 +20%・チップの神機材 ×2)。差の部分(× の 1 からの上乗せ・足し算)にかける
export function synK(L) { if (!L) return 1; const k = (L.fxBase && L.fxBase.syn20) ? (1 + P.desk.syn20 * L.fxBase.syn20) : 1; return k * (L.godNow ? 2 : 1); }
export const sm = (L, base) => 1 + (base - 1) * synK(L);
export const sa = (L, n) => n * synK(L);
// 配信にいま効いている機材の数(UI・テスト用)
export const activeDevices = L => (L && L.dev ? Object.keys(L.dev).filter(k => !/^s\d+$/.test(k) && devOn(L, k)) : []);

// ---- 保存 3 つ ----
export function savePreset(sv, i) {
  const d = ensureDesk(sv); if (i < 0 || i >= P.desk.presets) return false;
  d.presets[i] = { name: PRESET_NAMES[i] || '保存 ' + (i + 1), placed: d.placed.map(p => ({ ...p })) }; return true;
}
export function loadPreset(sv, i) {
  const d = ensureDesk(sv), pr = d.presets[i]; if (!pr) return false;
  d.placed = cleanPlaced(sv, pr.placed); return true;
}

// ---- おまかせ ----
// 企画の型・夜・ボスに合う置き方を、全部の置き方から最も点の高いものを探して決める(順番が決まっているので結果はいつも同じ)
export function devValue(id, ctx = {}) {
  const a = DEVICES[id].auto; let v = a.v || 0;
  if (ctx.night && a.night) v += a.night; if (ctx.vote && a.vote) v += a.vote; if (ctx.endure && a.endure) v += a.endure;
  return v;
}
export function ctxOf(key, type) {
  const k = key ? KIKAKU[key] : null, t = type || { id: 'normal' };
  return { night: !!(k && k.night), boss: !!(k && k.boss), vote: t.id === 'vote', endure: t.id === 'endure', cook: t.id === 'cook' };
}
export function autoLayout(sv, ctx = {}) {
  const d = ensureDesk(sv), ids = ownedIds(sv).filter(id => devValue(id, ctx) > 0).sort((a, b) => devValue(b, ctx) / DEVICES[b].shape.length - devValue(a, ctx) / DEVICES[a].shape.length || devValue(b, ctx) - devValue(a, ctx) || DEVICES[a].n - DEVICES[b].n);
  const W = d.w, H = d.h; if (!W || !H || !ids.length) return [];
  const rots = Object.fromEntries(ids.map(id => [id, uniqueRots(id)]));
  const SYN = 3; let best = { score: -1, placed: [] }, nodes = 0; const cap = P.desk.autoNodes;
  const suffix = []; { let s = 0; for (let i = ids.length - 1; i >= 0; i--) { s += devValue(ids[i], ctx); suffix[i] = s; } }
  const synOf = placed => SYNERGIES.reduce((a, s) => { const pa = placed.find(p => p.id === s.a), pb = placed.find(p => p.id === s.b); return a + (pa && pb && adjacent(pa, pb) ? SYN : 0); }, 0);
  const grid = new Uint8Array(W * H);
  const rec = (i, placed, score) => {
    if (nodes++ > cap) return;
    if (score + synOf(placed) > best.score || (score + synOf(placed) === best.score && placed.length < best.placed.length)) best = { score: score + synOf(placed), placed: placed.map(p => ({ ...p })) };
    if (i >= ids.length) return;
    if (score + suffix[i] + SYN * 8 <= best.score) return;
    const id = ids[i], v = devValue(id, ctx);
    for (const r of rots[id]) { const sh = shapeOf(id, r), [sw, sh2] = sizeOfShape(sh);
      for (let y = 0; y + sh2 <= H; y++) for (let x = 0; x + sw <= W; x++) {
        if (sh.some(([cx, cy]) => grid[(y + cy) * W + x + cx])) continue;
        for (const [cx, cy] of sh) grid[(y + cy) * W + x + cx] = 1; placed.push({ id, x, y, rot: r });
        rec(i + 1, placed, score + v);
        placed.pop(); for (const [cx, cy] of sh) grid[(y + cy) * W + x + cx] = 0;
        if (nodes > cap) return;
      } }
    rec(i + 1, placed, score);
  };
  rec(0, [], 0);
  return best.placed;
}
export function applyAuto(sv, ctx = {}) { const d = ensureDesk(sv); d.placed = autoLayout(sv, ctx); return d.placed; }

// ---- 入手 ----
export function giveDevice(sv, id) { if (!DEVICES[id] || (sv.devices && sv.devices[id])) return false; (sv.devices || (sv.devices = {}))[id] = true; return true; }
// 店:その店が(いまの章で)並べている機材
export function shopList(sv, shop, unlockedCh) { return DEVICE_IDS.filter(id => { const d = DEVICES[id]; return d.how.k === 'shop' && d.how.shop === shop && d.ch <= unlockedCh; }); }
// 案件:その章から出る依頼の一覧(進みぐあいつき)
const openOf = (sv, s) => !s.needFlag || !!(sv.flags && sv.flags[s.needFlag]);
export const sponsorReward = s => (s.gear ? CREW_EQUIP[s.gear].name : DEVICES[s.dev].name);
export function sponsorList(sv, unlockedCh) {
  const st = sv.sponsor || {};
  return Object.values(SPONSORS).filter(s => s.ch <= unlockedCh && openOf(sv, s)).map(s => ({ ...s, step: (st[s.id] && st[s.id].step) || 0, done: !!(st[s.id] && st[s.id].done) }));
}
// できごとを数える(精算・ハプニング・編集から呼ぶ)。もらえた機材の id の一覧を返す
export function sponsorEvent(sv, ev, unlockedCh, n = 1) {
  const got = []; if (!sv.sponsor) sv.sponsor = {};
  for (const s of Object.values(SPONSORS)) {
    if (s.ev !== ev || s.ch > unlockedCh || !openOf(sv, s)) continue;
    const r = sv.sponsor[s.id] || (sv.sponsor[s.id] = { step: 0, done: false }); if (r.done) continue;
    r.step += n; if (r.step >= s.need) { r.done = true; if (s.gear) (sv.flags || (sv.flags = {}))[s.flag] = true; else if (giveDevice(sv, s.dev)) got.push(s.dev); }
  }
  return got;
}
export const priceOf = (id, mul = 1) => Math.ceil(((DEVICES[id].how || {}).price || 0) * mul);

// ボイスチェンジャー:荒らしコメントを「声を変えて読む」と、消えて祈り銭 10〜30 銭(コメントの番号から決める。乱数なし)。防音パネルが隣なら ×2
export function voiceAmount(L, it) {
  const v = P.desk.voice; let c = v.min + ((it.id * 7) % (v.max - v.min + 1));
  if (synOn(L, 3)) c = Math.round(c * sm(L, 2)); return c;
}
// コメント欄(Feed)に渡す、いま効いている機材の表
export function devCtx(L) {
  const m = {}; if (!L || !L.dev) return m;
  for (const k of Object.keys(L.dev)) { const q = /^s(\d+)$/.exec(k); m[k] = q ? synOn(L, +q[1]) : devOn(L, k); }
  m.k = synK(L); return m;
}
