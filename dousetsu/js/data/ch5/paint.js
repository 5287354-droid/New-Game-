// 第5章の地面の描画。素材(Ninja Adventure)のタイルを、階の区・型・時間帯の表(look.js)どおりに並べる。絵は描かない(1 色の塗り・影の重ねだけ)。
//   lookOf    … いまの階の見た目の組(焼き込みのキーつき)。夢の階は 夢/現、空の見える階は時間帯で変わる
//   bakeTower … 地図 1 枚ぶんの焼き込み(床・壁の面・ふち・外の景色・壁ぎわの物)。歩ける形は変えない
//   paintCh5  … 動くマス(扉・歩道・針・月光の橋・夢と現の床・旗・水)を上から重ねる
//   towerBattleBg … 塔の戦闘の背景(その階と同じ床と壁)
import { G } from '../../mapkit.js';
import { cellBlocked5, stOf5 } from './dyn.js';
import { zoneOf } from './floors.js';
import { FLOOR, FACE, RIM, PANEL, PROP, FLAT, ZONES, SKY, TYPES, SIDES, HANDC, MOONFLAG } from './look.js';

const T = 16, INK = '#141b1b';
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const isWall = (M, x, y) => !M.inb(x, y) || M.g[M.i(x, y)] === G.TWALL;
export const PAD = 1;   // 塔の地図は、外側に 1 マスぶん広く焼く(いちばん上の部屋の壁のふちが切れないように)

export function lookOf(g, M) {
  if (M.theme !== 'tower') return null;
  const T5 = g._tower || {}, st = stOf5(g), relay = M.relayType || M.side, floor = M.floor || (relay && T5.floor) || 1;
  const zone = M.side ? M.zone || zoneOf(floor) : zoneOf(floor), band = st.band || 'yoi';
  let L = { zone, band, ...ZONES[zone] }, k = 'z' + zone;
  if (M.ftype && TYPES[M.ftype]) { const t = TYPES[M.ftype]; L = { ...L, ...t }; if (zone === 9 && L.void === 'sky') L.stars = 0; }
  if (M.side && SIDES[M.side]) { L = { ...L, ...SIDES[M.side], props: [], flats: [], panel: null }; if (typeof L.void === 'string' && L.void[0] !== '#') L.void = INK; k = 's' + M.side; }
  if (M.id === 'tou_25') L = { ...L, floor: 'cream', panel: null, face: 'brown', rim: 'cream', props: ['hour', 'pillar', 'bellP', 'shelfA', 'hour'], pd: 0.3, big: 25 };
  if (M.id === 'tou_50') L = { ...L, floor: 'grass', pondAll: 'waterD', face: null, rim: null, void: 'waterD', props: [], big: 50 };
  if (M.id === 'tou_75') { const dream = st.layer === 1; k = dream ? 'dream' : 'real'; L = dream ? { ...L, floor: 'taupe75', pondAll: 'waterP', face: null, rim: null, void: 'waterP', props: [], flats: [], big: 75, dream } : { ...L, floor: 'stoneK', panel: 'stoneK', face: 'brown', rim: 'mauve', void: INK, props: ['shelfA', 'candle', 'pot', 'winA'], flats: ['dust'], pd: 0.28, fd: 0.015, big: 75, dream }; }
  if (M.roof) L = { ...L, floor: 'cream', panel: null, face: null, rim: 'cream', void: 'sky', props: [], big: 100 };
  if (L.void === 'sky' || L.sky || (M.side && L.bigwin)) k += band;
  L.key = k; return L;
}

// ---- 部品 ----
const pick9 = (f, x, y, cfg) => {
  const N = f(x, y - 1), S = f(x, y + 1), W = f(x - 1, y), E = f(x + 1, y);
  if (N && S && W && E) { const [ix, iy] = cfg.inner; if (!f(x - 1, y - 1)) return [ix + 2, iy + 2]; if (!f(x + 1, y - 1)) return [ix + 1, iy + 2]; if (!f(x - 1, y + 1)) return [ix + 2, iy + 1]; if (!f(x + 1, y + 1)) return [ix + 1, iy + 1]; return cfg.fill; }
  if (!N && !S) { if (!W && !E) return cfg.dot; return [cfg.h[0] + (!W ? 0 : !E ? 2 : 1), cfg.h[1]]; }
  if (!W && !E) return [cfg.v[0], cfg.v[1] + (!N ? 0 : !S ? 2 : 1)];
  return [cfg.b3[0] + (!W ? 0 : !E ? 2 : 1), cfg.b3[1] + (!N ? 0 : !S ? 2 : 1)];
};
function floorTile(put, name, f, x, y) {
  if (name === 'taupe75') { const r = hash(x, y); put('floor', r < 0.8 ? 11 : 12 + Math.floor(r * 50) % 3, 19, x, y); return; }
  const c = FLOOR[name]; if (c.big) { const [a, b, n] = c.big; put(c.sheet, a + ((x % n) + n) % n, b + ((y % n) + n) % n, x, y); return; }
  if (c.pair) { const [a, b] = c.pair, r = hash(x, y); put(c.sheet, a + (x & 1), b + (r < 0.07 ? 2 : y & 1), x, y); return; }
  if (c.fills) { const [a, b] = c.fills[Math.floor(hash(x, y) * c.fills.length)]; put(c.sheet, a, b, x, y); return; }
  const [a, b] = f ? pick9(f, x, y, c) : c.fill; put(c.sheet, a, b, x, y);
}
const tint = (im, sx, sy, sw, sh, color) => { const q = document.createElement('canvas'); q.width = sw; q.height = sh; const d = q.getContext('2d'); d.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh); d.globalCompositeOperation = 'source-in'; d.fillStyle = color; d.fillRect(0, 0, sw, sh); return q; };
// 床の大きな数字(パックのドットの字)。cx, cy は中心のドット
function numeral(c, im, text, cx, cy, sc, color, dark = '#141b1b') {
  const w = 21 * sc, x0 = Math.round(cx - w * text.length / 2), F = im('numfont');
  [...text].forEach((ch, i) => { const k = ch.charCodeAt(0) - 32, sx = (k % 15) * 24, sy = Math.floor(k / 15) * 30; for (const [col, d] of [[dark, sc], [color, 0]]) { const q = tint(F, sx, sy, 24, 30, col); c.drawImage(q, x0 + i * w - sc, Math.round(cy - 13 * sc) + d, 24 * sc, 30 * sc); } });
}
function star(c, im, x, y, k) { c.drawImage(im('sparkP'), (k % 4) * 10, 0, 10, 8, x, y, 10, 8); }
function cloud(c, im, x, y, dim) { c.drawImage(im('cloud'), Math.round(x), Math.round(y)); if (dim) { const q = tint(im('cloud'), 0, 0, 80, 36, '#141b1b'); c.globalAlpha = dim; c.drawImage(q, Math.round(x), Math.round(y)); c.globalAlpha = 1; } }
const propWH = n => n === 'hour' ? [1, 1] : n === 'note' ? [1, 1] : [PROP[n][3], PROP[n][4]];
function prop(c, im, n, x, yb, flip) {   // x = 左端のマス、yb = 足もとのマス
  let s, sx, sy, w, h; if (n === 'hour') { s = 'hourI'; sx = sy = 0; w = h = 1; } else if (n === 'note') { c.drawImage(im('noteI'), x * T - 4, yb * T - 6); return; } else [s, sx, sy, w, h] = PROP[n];
  const X = x * T, Y = (yb - h + 1) * T; if (!flip) { c.drawImage(im(s), sx * T, sy * T, w * T, h * T, X, Y, w * T, h * T); return; }
  c.save(); c.translate(0, Y * 2 + h * T); c.scale(1, -1); c.drawImage(im(s), sx * T, sy * T, w * T, h * T, X, Y, w * T, h * T); c.restore();
}

// 壁のふちの外側の黒を抜いた絵(外の景色が見える階で、ふちのまわりに黒い四角が残らないように)。素材は変えず、読んだあとに外側の地の色だけ透かす。ふちどりの 1 ドットは残す
let rimC = null;
function rimSheet(im) {
  if (rimC) return rimC; const src = im('iwallS'), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0);
  const B = 80;
  for (const [ox, oy] of Object.values(RIM)) {
    const d = x.getImageData(ox * T, oy * T, B, B), p = d.data, dark = i => p[i * 4 + 3] === 0 || (p[i * 4] < 30 && p[i * 4 + 1] < 40 && p[i * 4 + 2] < 40), out = new Uint8Array(B * B), q = [];
    for (let i = 0; i < B; i++) for (const k of [i, i + B * (B - 1), i * B, i * B + B - 1]) if (dark(k) && !out[k]) { out[k] = 1; q.push(k); }
    while (q.length) { const k = q.pop(), X = k % B, Y = (k / B) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = X + a, v = Y + b; if (u < 0 || v < 0 || u >= B || v >= B) continue; const n = v * B + u; if (!out[n] && dark(n) && Math.max(Math.abs(u - 39.5), Math.abs(v - 39.5)) > 26) { out[n] = 1; q.push(n); } } }
    const near = k => { const X = k % B, Y = (k / B) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = X + a, v = Y + b; if (u >= 0 && v >= 0 && u < B && v < B && !out[v * B + u] && !dark(v * B + u)) return true; } return false; };
    const kill = []; for (let k = 0; k < B * B; k++) if (out[k] && !near(k)) kill.push(k); for (const k of kill) p[k * 4 + 3] = 0; x.putImageData(d, ox * T, oy * T);
  }
  return (rimC = c);
}

// ---- 焼き込み ----
// c は (0,0) が地図の左上になるよう translate ずみ。im(シート名) → 画像
export function bakeTower(c, M, L, im) {
  const put = (sn, tx, ty, dx, dy, w = 1, h = 1) => c.drawImage(im(sn), tx * T, ty * T, w * T, h * T, dx * T, dy * T, w * T, h * T);
  const w = M.w, h = M.h, solid = (x, y) => isWall(M, x, y), fl = (x, y) => !solid(x, y), gap = (x, y) => { const t = M.gt(x, y); return t === G.HAND || (L.big === 50 && t === G.MOONF) || (L.big === 75 && t === (L.dream ? G.REALF : G.DREAMF)) || (L.dream && t === G.DREAMF); }, land = (x, y) => fl(x, y) && !gap(x, y), wet = (x, y) => !land(x, y), shade = (x, y, ww, hh, a = 0.25) => { c.globalAlpha = a; c.fillStyle = INK; c.fillRect(x, y, ww, hh); c.globalAlpha = 1; };
  const sky = SKY[L.sky && L.sky !== true ? L.sky : L.band] || SKY.yoi;
  // 1. 外の景色
  const vc = L.void === 'sky' ? sky[0] : L.void; c.fillStyle = vc[0] === '#' ? vc : INK; c.fillRect(-PAD * T, -PAD * T, (w + 2 * PAD) * T, (h + 2 * PAD) * T);
  if (vc[0] !== '#') for (let y = -PAD; y < h + PAD; y++) for (let x = -PAD; x < w + PAD; x++) if (wet(x, y)) { const cf = FLOOR[L.pondAll || vc]; if (L.pondAll) { const [a, b] = pick9(wet, x, y, cf); put(cf.sheet, a, b, x, y); } else { put(cf.sheet, cf.fill[0], cf.fill[1], x, y); if (hash(x, y) < 0.08) c.drawImage(im(vc === 'waterP' ? 'rippleP' : 'ripple'), 0, 0, T, T, x * T, y * T, T, T); } }
  if (vc === 'water') { c.globalAlpha = 0.45; c.fillStyle = '#2d697b'; c.fillRect(-T, -T, (w + 2) * T, (h + 2) * T); c.globalAlpha = 1; }
  if (vc === 'waterP' && !L.pondAll) { c.globalAlpha = 0.3; c.fillStyle = '#3b3643'; c.fillRect(-T, -T, (w + 2) * T, (h + 2) * T); c.globalAlpha = 1; }
  const night = !['asa', 'hiru'].includes(L.band), sd = L.stars || (L.void === 'sky' && night && !L.sun ? 0.1 : 0);
  if (sd) for (let y = -PAD; y < h + PAD; y++) for (let x = -PAD; x < w + PAD; x++) if (solid(x, y) && hash(x * 3 + 1, y * 5) < sd) star(c, im, x * T + Math.floor(hash(x, y) * 7), y * T + Math.floor(hash(y, x) * 8), Math.floor(hash(x + 5, y) * 3.4));
  if (L.void === 'sky') for (let y = 0; y < h; y += 3) for (let x = -2; x < w; x += 6) if (hash(x, y * 7) < 0.55) cloud(c, im, x * T + hash(y, x) * 60, y * T + hash(x, y) * 30, sky[1]);
  // 2. 床
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (land(x, y)) floorTile(put, L.floor, land, x, y); else if (fl(x, y) && !L.pondAll) { const [a, b] = pick9(gap, x, y, FLOOR.chasm); c.fillStyle = INK; c.fillRect(x * T, y * T, T, T); put('hole', a, b, x, y); }
  if (M.g.includes(G.ROOF)) bakeRoof(c, M, L, im, put);
  // 部屋のまん中の模様
  const special = (x, y) => { const t = M.gt(x, y); return t !== G.TFLOOR; };
  const canPanel = (x, y, ww, hh) => { for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (!fl(i, j) || (special(i, j) && M.gt(i, j) !== G.STAIRUP && M.gt(i, j) !== G.STAIRDN)) return false; return true; };
  if (L.panel) for (const r of M.roomRects || []) { const [s, a, b, pw, ph] = PANEL[L.panel], x = r.x + ((r.w - pw) >> 1), y = r.y + ((r.h - ph) >> 1); if (r.w >= pw + 1 && r.h >= ph + 1 && canPanel(x, y, pw, ph)) put(s, a, b, x, y, pw, ph); }
  for (const [n, x, y] of L.rugs || []) { const [s, a, b, pw, ph] = PANEL[n]; put(s, a, b, x, y, pw, ph); }
  const aisle = (x1, y1, x2, y2, n = 'brickO') => { const f = (x, y) => x >= x1 && x <= x2 && y >= y1 && y <= y2 && fl(x, y); for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) if (f(x, y)) floorTile(put, n, f, x, y); }, panel = (n, x, y) => { const [s, a, b, pw, ph] = PANEL[n]; put(s, a, b, x, y, pw, ph); };
  if (M.relayType && M.relayType !== 'B') aisle(9, 1, 12, 14); if (M.relayType) { panel('brickO', 9, M.relayType === 'B' ? 10 : 8); panel('ornate', 2, 11); panel('ornate', 17, M.relayType === 'A' ? 10 : 8); }
  if (M.id === 'tou_1f') { aisle(10, 1, 13, 17); panel('brickO', 10, 8); for (const [x, y] of [[3, 7], [17, 7]]) panel('cream', x, y); panel('ornate', 3, 12); panel('ornate', 18, 12); }
  if (L.hours) (M.roomRects || []).slice(0, 4).forEach((r, i) => numeral(c, im, ['12', '3', '6', '9'][i], (r.x + r.w / 2) * T, (r.y + r.h / 2) * T, 1, '#ffe18d', '#965340'));
  if (L.big === 25) for (const [x, y] of [[11, 41], [19, 41], [37, 41], [45, 41], [13, 30], [43, 30], [12, 3], [44, 3]]) panel('cream', x, y);
  if (L.big === 75) for (const [x, y] of [[12, 39], [21, 39], [35, 39], [44, 39], [28, 20], [28, 4], [4, 20], [52, 20], [48, 28]]) panel(L.dream ? 'ornateL' : 'stoneK', x, y);
  if (L.big === 25) bakeClock(c, M, im, fl);
  // 金庫・時刻の部屋の床は飾り床に
  for (const k of [...Object.keys(M.kdoor || {}), ...(M.ftype === 'clock' ? Object.keys(M.tdoor || {}) : [])]) for (const [x, y] of vaultOf(M, k)) put('temple', 5 + ((x % 3) + 3) % 3, 3 + ((y % 3) + 3) % 3, x, y);
  // 床に寝かせる飾り
  const flats = L.flats || [];
  if (flats.length && L.fd) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M.gt(x, y) === G.TFLOOR && fl(x, y) && hash(x * 7, y * 3 + 11) < L.fd) { const [s, a, b] = FLAT[flats[Math.floor(hash(y * 5, x) * flats.length)]]; put(s, a, b, x, y); }
  for (const [n, x, y] of L.flat || []) { const [s, a, b] = FLAT[n]; put(s, a, b, x, y); }
  if (L.big === 50) bakeGarden(c, M, im, put, fl);
  if (L.dream) bakeDream(c, M, im, put, fl);
  // 3. 壁の面(奥の壁)。下が床の壁の列ごとに、高さ 2 → 1 → 0 マス
  const face = new Uint8Array((w + 2) * (h + 2)), fi = (x, y) => (y + 1) * (w + 2) + x + 1, isFace = (x, y) => x >= -1 && y >= -1 && x <= w && y <= h && !!face[fi(x, y)];
  if (L.face && !L.hedge) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!(solid(x, y) && fl(x, y + 1))) continue; let e = x; while (e + 1 < w && solid(e + 1, y) && fl(e + 1, y + 1)) e++;
    let hh = y >= 1 ? 2 : 1; for (let i = x; i <= e; i++) { if (!solid(i, y - 1)) hh = 0; else if (!solid(i, y - 2)) hh = Math.min(hh, 1); }
    for (let i = x; i <= e; i++) for (let k = 0; k < hh; k++) { if (fl(i - 1, y - k) || fl(i + 1, y - k)) break; face[fi(i, y - k)] = 1 + k; }
    x = e;
  }
  const FT = FACE[L.face];
  for (let y = -1; y < h; y++) for (let x = 0; x < w; x++) if (isFace(x, y)) {
    const [s, a, b] = FT[Math.floor(hash(x, y) * FT.length)]; put(s, a, b, x, y);
    if (!isFace(x, y - 1)) shade(x * T, y * T, T, 3, 0.25); if (fl(x, y + 1)) { shade(x * T, y * T + 13, T, 3, 0.35); shade(x * T, (y + 1) * T, T, 5, 0.25); }
  }
  // 4. 壁のふち(丸い角のある枠)
  if (L.hedge) { for (let y = -PAD; y < h + PAD; y++) for (let x = -PAD; x < w + PAD; x++) if (solid(x, y)) { put('floor', 11, 12, x, y); } for (let y = -PAD; y < h + PAD; y++) for (let x = -PAD; x < w + PAD; x++) if (solid(x, y)) { if (fl(x, y + 1)) shade(x * T, (y + 1) * T, T, 4, 0.25); const r = hash(x, y); put('nature', r < 0.86 ? 1 : 0, 10, x, y); if (r > 0.98) put('nature', 6, 11, x, y); } }
  else if (L.rim && L.big !== 100) {
    const [rx, ry] = RIM[L.rim], rs = rimSheet(im), R = (x, y) => fl(x, y) || isFace(x, y);
    for (let y = -PAD; y < h + PAD; y++) for (let x = -PAD; x < w + PAD; x++) {
      if (R(x, y)) continue; const N = R(x, y - 1), S = R(x, y + 1), W = R(x - 1, y), E = R(x + 1, y); let q = null;
      if (N && S) q = [3, 0]; else if (W && E) q = [0, 2]; else if (S && E) q = [3, 2]; else if (S && W) q = [2, 2]; else if (N && E) q = [3, 1]; else if (N && W) q = [2, 1]; else if (S) q = [3, 0]; else if (N) q = [3, 4]; else if (E) q = [0, 2]; else if (W) q = [4, 2];
      else if (R(x + 1, y + 1)) q = [0, 0]; else if (R(x - 1, y + 1)) q = [4, 0]; else if (R(x + 1, y - 1)) q = [0, 4]; else if (R(x - 1, y - 1)) q = [4, 4];
      if (!q) continue; if (q[1] === 1 || (q[1] === 2 && (q[0] === 2 || q[0] === 3))) floorTile(put, L.floor, null, x, y); c.drawImage(rs, (rx + q[0]) * T, (ry + q[1]) * T, T, T, x * T, y * T, T, T);
    }
  }
  // 5. 壁ぎわの物(壁の面のマスだけ。床にはみ出さない)
  const used = new Set(), room = (x, y, ww, hh) => { for (let i = x; i < x + ww; i++) { if (!isFace(i, y) || !fl(i, y + 1) || used.has(i + ',' + y)) return false; for (let k = 1; k < Math.min(2, hh); k++) if (!isFace(i, y - k)) return false; const d = M.gt(i, y + 1); if (d === G.STAIRUP || d === G.STAIRDN) return false; } return true; };
  if (L.props && L.props.length) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!isFace(x, y) || !fl(x, y + 1) || hash(x * 11 + 3, y * 13) > L.pd) continue;
    let n = L.props[Math.floor(hash(y * 17, x * 5 + 1) * L.props.length)]; if (L.twin) n = x < w / 2 ? 'banB' : 'banR'; let [ww, hh] = propWH(n); if (!room(x, y, ww, hh)) { n = L.props.find(q => propWH(q)[1] === 1 && propWH(q)[0] === 1); if (!n || !room(x, y, 1, 1)) continue; [ww, hh] = [1, 1]; }
    if (hh === 3 && !isFace(x, y - 1)) continue; prop(c, im, n, x, y, L.flip); for (let i = x - (ww > 1 || L.pd > 0.55 ? 0 : 1); i < x + ww + (L.pd > 0.55 ? 0 : 1); i++) used.add(i + ',' + y);
  }
  if (M.side) bakeSide(c, M, L, im, put, sky);
  if (M.id === 'tou_1f') for (const [n, x] of [['banR', 2], ['pillar', 5], ['banR', 8], ['banR', 15], ['pillar', 18], ['banR', 21]]) prop(c, im, n, x, 0);
  if (M.relayType) for (const [n, x] of [['pillar', 1], ['banR', 8], ['banR', 13], ['pillar', 20]]) prop(c, im, n, x, 0);
  if (M.relayType === 'B') bakeVoid(c, M, im, put, 8, 5, 6, 5, sky);
  if (M.relayType === 'C') for (const x of [4, 16]) bigWindow(c, im, x - 1, sky, L);
  // 6. 階段・穴・非常階段
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = M.gt(x, y);
    if (t === G.STAIRUP || t === G.STAIRDN) {   // 逆さの階では、見た目だけ入れかわる(本物の上りは「下り」の絵、着く所と偽物は「上り」の絵)
      let up = t === G.STAIRUP; if (M.reverse) up = t === G.STAIRDN || !!(M.fake && x === M.fake.x && y === M.fake.y);
      const wide = M.gt(x + 1, y) === t || M.gt(x - 1, y) === t, left = M.gt(x + 1, y) === t;
      if (wide && up) { put('temple', left ? 2 : 4, 10, x, y); if (fl(x, y - 1)) put('temple', left ? 2 : 4, 10, x, y - 1); if (isFace(x, y - 1)) { c.fillStyle = INK; c.fillRect(x * T, (y - 1) * T, T, T); put('temple', left ? 2 : 4, 10, x, y - 1); shade(x * T, (y - 1) * T, T, T, 0.35); } }
      else if (wide) { c.fillStyle = INK; c.fillRect(x * T, y * T, T, T); put('temple', left ? 2 : 4, 11, x, y); shade(x * T, y * T, T, T, 0.35); }
      else put('element', L.stair || 7, up ? 12 : 11, x, y);
    } else if (t === G.ESTAIR) { put('element', 9, 12, x, y); }
    else if (t === G.PIT) { c.fillStyle = INK; c.fillRect(x * T + 1, y * T + 2, 14, 13); put('hole', 3, 3, x, y); }
  }
  for (const l of M.lights || []) { const t = M.gt(l.x, l.y); if (t === G.TFLOOR) put('camp', 13, 7, l.x, l.y); }
}
const vaultOf = (M, k) => { const [dx, dy] = k.split(',').map(Number); M._vault = M._vault || {}; if (M._vault[k]) return M._vault[k];
  for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const seen = new Set([k]), q = [[dx + a, dy + b]], out = []; if (isWall(M, dx + a, dy + b)) continue; seen.add((dx + a) + ',' + (dy + b)); while (q.length && out.length < 11) { const [x, y] = q.pop(); out.push([x, y]); for (const [i, j] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const kk = (x + i) + ',' + (y + j); if (!seen.has(kk) && !isWall(M, x + i, y + j)) { seen.add(kk); q.push([x + i, y + j]); } } } if (out.length === 9) return (M._vault[k] = out); }
  return (M._vault[k] = []); };

// 25F:床が時計の文字盤。12・3・6・9 は部屋の床に、ほかは外の闇に。目もりは石の輪
export const CLK = { x: 30, y: 18 };
function bakeClock(c, M, im, fl) {
  const px = CLK.x * T + 8, py = CLK.y * T + 8;
  for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, x = Math.round(px + Math.sin(a) * 200), y = Math.round(py - Math.cos(a) * 200); if (i % 5 === 0) continue; const tx = Math.floor(x / T), ty = Math.floor(y / T); if (fl(tx, ty) || fl(tx, ty + 1)) continue; c.drawImage(im('fdetail'), 15 * T, 0, T, T, x - 8, y - 8, T, T); }
  ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'].forEach((s, i) => { const a = i * Math.PI / 6; if (i % 3 === 0) { const [x, y] = { 0: [30.5, 4.7], 3: [46.5, 16.8], 6: [30.5, 29.4], 9: [13.5, 16.8] }[i]; numeral(c, im, s, x * T, y * T, 2, '#d78b4a', '#a3754e'); } else { const q = { 1: [630, 180], 11: [367, 180], 4: [653, 400], 8: [355, 400], 5: [578, 446], 7: [432, 446] }[i]; if (q) numeral(c, im, s, q[0], q[1], 1, '#ffe18d', '#965340'); } });
  c.drawImage(im('ifloor'), 15 * T, 0, 64, 64, px - 32, py - 32, 64, 64);
}
// 50F:池に浮かぶ月見の庭。桜と竹は水の上(歩けないマス)の小島に
function bakeGarden(c, M, im, put, fl) {
  const wet = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (fl(i, j) || M.gt(i, j) === G.MOONF) return false; return true; };
  const used = []; const freeOf = (x, y, w, h) => !used.some(([a, b, e, f]) => x < a + e && a < x + w && y < b + f && b < y + h);
  put('ifloor', 4, 0, 28, 23, 4, 4);
  for (let x = 29; x <= 32; x++) for (let y = 32; y < 41; y++) if (fl(x, y)) floorTile(put, 'brickW', (a, b) => a >= 29 && a <= 32 && b >= 31 && b <= 41, x, y);
  for (let y = 0; y < M.h - 3; y++) for (let x = 0; x < M.w - 3; x++) { const r = hash(x * 3, y * 7); if (r < 0.22 && wet(x, y, 3, 3) && freeOf(x, y, 3, 3)) { used.push([x, y, 3, 3]); if (r < 0.15) put('nature', 0, 18, x, y, 3, 3); else { put('nature', 11, 8, x, y, 1, 3); put('nature', 12, 9, x + 1, y + 1, 1, 2); put('nature', 11, 8, x + 2, y, 1, 3); } } }
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const r = hash(x * 9, y * 2 + 3); if (M.gt(x, y) === G.TFLOOR && r < 0.05) { const [s, a, b] = FLAT[r < 0.025 ? 'petals' : r < 0.035 ? 'clover' : 'blade']; put(s, a, b, x, y); }  }
  for (const [x, y] of [[21, 21], [21, 29], [40, 21], [40, 29]]) put('ifloor', 0, 0, x - 1, y - 1, 3, 3);
  put('ifloor', 4, 0, 29, 6, 4, 4);
}
// 75F 夢の側:紫の水に島が浮かび、雲がただよう
function bakeDream(c, M, im, put, fl) {
  const wet = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const t = M.gt(i, j); if (fl(i, j) || t === G.DREAMF) return false; } return true; };
  for (let y = 0; y < M.h - 3; y += 3) for (let x = 0; x < M.w - 5; x += 4) if (hash(x, y * 3) < 0.2 && wet(x, y, 5, 3)) cloud(c, im, x * T, y * T + 4, 0);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const r = hash(x * 9, y * 2 + 3); if (M.gt(x, y) === G.TFLOOR && r < 0.05) { const [s, a, b] = FLAT[r < 0.025 ? 'petals' : r < 0.035 ? 'flowW' : 'sproutW']; put(s, a, b, x, y); } }
}
// 屋上:石の胸壁でかこみ、階段から奥の像まで赤い石の道
function bakeRoof(c, M, L, im, put) {
  const rf = (x, y) => M.gt(x, y) === G.ROOF && M.inb(x, y);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (rf(x, y)) floorTile(put, 'cream', (a, b) => !isWall(M, a, b), x, y);
  const aisle = (x, y) => x >= 19 && x <= 21 && y >= 7 && y <= 33 && !isWall(M, x, y); for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (aisle(x, y)) floorTile(put, 'brickO', aisle, x, y);
  put('temple', 8, 3, 19, 5, 3, 3); put('temple', 5, 3, 19, 24, 3, 3); put('element', 13, 4, 13, 24, 3, 3); put('element', 13, 4, 25, 24, 3, 3);
  for (const y of [5, 11, 17]) for (const x of [9, 14, 23, 28]) if (y !== 5 || x === 9 || x === 28) put('ifloor', 15, 0, x, y, 4, 4);
  // 胸壁
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (isWall(M, x, y)) {
    const N = !isWall(M, x, y - 1), S = !isWall(M, x, y + 1), W = !isWall(M, x - 1, y), E = !isWall(M, x + 1, y);
    if (S) put('house', 11 + (x % 2), 9, x, y); else if (N) { put('house', 11 + (x % 2), 9, x, y); put('temple', 5, 7, x, y + 1); if (y + 2 < M.h) { put('temple', 5, 7, x, y + 2); c.globalAlpha = 0.35; c.fillStyle = INK; c.fillRect(x * T, (y + 2) * T, T, T); c.globalAlpha = 1; } } else if (W || E) put('house', 11, 8, x, y);
  }
}
// 寄り道の部屋の、奥の壁と床
function bigWindow(c, im, x, sky, L) {   // 3 マス幅の大窓(塔の外の空)。奥の壁の面と、その上のふちにかかる
  const Y = -T; c.fillStyle = sky[0]; c.fillRect(x * T + 4, Y + 4, 40, 27);
  if (L.sun) { if (x === 4) c.drawImage(im('sunI'), x * T + 12, Y + 6); } else for (let i = 0; i < 4; i++) star(c, im, x * T + 6 + i * 9, Y + 5 + Math.floor(hash(x + i, 3) * 14), i + x);
  c.save(); c.beginPath(); c.rect(x * T + 4, Y + 4, 40, 27); c.clip(); cloud(c, im, x * T - 20 + (x % 3) * 14, Y + 20, sky[1]); c.restore();
  c.fillStyle = INK; for (const [a, b, w, h] of [[3, 3, 42, 1], [3, 31, 42, 1], [3, 3, 1, 29], [44, 3, 1, 29], [17, 4, 1, 27], [30, 4, 1, 27]]) c.fillRect(x * T + a, Y + b, w, h);
}
function bakeSide(c, M, L, im, put, sky) {
  if (L.bigwin) {
    // 窓の明かりが床に落ちる(1 色を 2 段で重ねるだけ)
    for (const x of [1, 4, 7]) { c.fillStyle = L.sun ? '#ffbc75' : '#b8dce5'; c.globalAlpha = L.sun ? 0.32 : 0.16; c.fillRect(x * T + 10, T, 38, 34); c.fillRect(x * T + 18, T, 30, 58); c.globalAlpha = 1; }
    for (const x of [1, 4, 7]) bigWindow(c, im, x, sky, L); prop(c, im, L.sun ? 'banY' : 'plant', 10, 0); if (L.moon) c.drawImage(im('moonI'), 4 * T + 14, -T + 4); if (L.shoot) for (const x of [2, 5, 9]) { star(c, im, x * T, -6, 3); star(c, im, x * T + 8, 0, 2); } }
  if (L.pond) { for (let x = 1; x <= 10; x++) for (const y of [4]) if (M.gt(x, y) === G.MOONF) { put('ifloor', 1, 1, x, y); } }
  for (const [n, x] of L.top || []) prop(c, im, n, x, 0);
  if (L.scrawl) { const S = [[1, 4, 4], [2, 0, 6], [3, 4, 5], [4, 1, 7], [5, 3, 4], [6, 5, 2], [7, 4, 8], [8, 0, 4], [9, 1, 5], [10, 3, 9]]; for (const [x, a, b] of S) put('logic', a, b, x, x % 3 ? 0 : -0.4); for (const [x, y, a, b] of [[3, 5, 0, 4], [8, 6, 4, 5], [2, 7, 5, 8]]) { c.globalAlpha = 0.7; put('logic', a, b, x, y); c.globalAlpha = 1; } }
  if (L.moonT) c.drawImage(im('moonI'), 5 * T + 4, -T + 2);
}
function bakeVoid(c, M, im, put, x, y, w, h, sky) {   // 吹き抜け:柵ごしに下の階の灯り
  void sky; c.fillStyle = INK; c.fillRect(x * T, y * T, w * T, h * T); for (let j = y + 1; j < y + h - 1; j++) for (let i = x + 1; i < x + w - 1; i++) { put('ifloor', 1, 7, i, j); }
  c.globalAlpha = 0.72; c.fillStyle = INK; c.fillRect(x * T, y * T, w * T, h * T); c.globalAlpha = 1;
  for (let i = x; i < x + w; i++) { put('house', i === x ? 11 : i === x + w - 1 ? 12 : 12, 9, i, y); put('house', 11 + (i % 2), 9, i, y + h - 1); } for (let j = y + 1; j < y + h - 1; j++) { put('house', 11, 8, x, j); put('house', 11, 8, x + w - 1, j); }
  put('dungeon', 2, 2, x + 2, y + 2); put('dungeon', 2, 2, x + 4, y + 3);
}

// ---- 動くマス ----
const HANDN = { L: 10.5, S: 8.5 };
function collect(M) {
  const d = [], flags = []; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const t = M.g[M.i(x, y)]; if (t === G.KDOOR || t === G.TDOOR || t === G.HAND || t === G.MOONF || t === G.DREAMF || t === G.REALF || t === G.BELT) d.push([x, y, t]); }
  // 旗:月の橋の両はしと台座、屋上の四すみ、非常階段
  if (M.id === 'tou_50') { const seen = {}; for (const [k, ph] of Object.entries(M.moonz)) { const [x, y] = k.split(',').map(Number); const o = seen[ph] || (seen[ph] = [99, 99, 0, 0]); o[0] = Math.min(o[0], x); o[1] = Math.min(o[1], y); o[2] = Math.max(o[2], x); o[3] = Math.max(o[3], y); }
    for (const [ph, [a, b, e, f]] of Object.entries(seen)) { const f1 = MOONFLAG[ph]; if (e - a > f - b) flags.push([f1, a, b - 1], [f1, e, b - 1], [f1, a, f + 1], [f1, e, f + 1]); else flags.push([f1, a - 1, b], [f1, e + 1, b], [f1, a - 1, f], [f1, e + 1, f]); }
    for (const t of Object.values(M.things)) if (t.type === 'pedestal') flags.push([MOONFLAG[t.phase], t.x + 0.8, t.y - 0.9, 1]); }
  if (M.roof) for (const [x, y] of [[8, 2], [14, 2], [25, 2], [31, 2], [5, 12], [5, 22], [34, 12], [34, 22], [17, 32], [23, 32]]) flags.push(['flagR', x, y]);
  if (M.estair) flags.push(['flagG', M.estair.x + 0.6, M.estair.y - 0.7]);
  M.dyn5 = d; M.flags5 = flags;
}
export function paintCh5(ctx, g, M, px, py, t, view, im) {
  if (M.theme !== 'tower') return; if (!M.dyn5) collect(M);
  const st = stOf5(g), put = (sn, tx, ty, dx, dy, w = 1, h = 1) => ctx.drawImage(im(sn), tx * T, ty * T, w * T, h * T, Math.round(dx * T), Math.round(dy * T), w * T, h * T);
  const on = (x, y) => x >= view.x0 - 1 && x <= view.x1 + 1 && y >= view.y0 - 1 && y <= view.y1 + 1;
  if (M.id === 'tou_25') paintHands(put, ctx, M, st);
  for (const [x, y, ty] of M.dyn5) {
    if (!on(x, y)) continue; const off = cellBlocked5(M, st, x, y), k = x + ',' + y;
    if (ty === G.BELT) {   // 動く歩道:パックの 2 コマ + 進む向きの山形
      const f = M.flow[k], dir = f === 'r' ? 1 : -1, first = M.flow[(x - 1) + ',' + y] !== f, last = M.flow[(x + 1) + ',' + y] !== f, fr = Math.floor(t * 6) % 2;
      put(first ? 'beltL' : last ? 'beltR' : 'beltM', dir > 0 ? fr : 1 - fr, 0, x, y);
      const o = ((Math.floor(t * 14) % 16) * dir + 16) % 16; ctx.fillStyle = INK; ctx.save(); ctx.beginPath(); ctx.rect(x * T, y * T, T, 12); ctx.clip(); for (const q of [o - 16, o]) for (let i = 0; i < 4; i++) { const X = x * T + q + 6 + (dir > 0 ? i : -i); ctx.fillRect(X, y * T + 2 + i, 2, 1); ctx.fillRect(X, y * T + 8 - i, 2, 1); } ctx.restore();
    } else if (ty === G.KDOOR) {
      if (!off) continue; const i = M.kdoor[k], tw = M.ftype === 'twin'; put('element', tw || i ? 7 : 8, 13, x, y); put('logic', tw ? (i ? 0 : 4) : i ? 0 : 2, tw ? 6 + i : 1, x, y);
    } else if (ty === G.TDOOR) {
      if (!off) continue; put('element', 7, 13, x, y); if (M.id === 'tou_50') ctx.drawImage(im('moonI'), x * T - 4, y * T - 20); else put('hourI', 0, 0, x, y);
    } else if (ty === G.MOONF) {
      if (off) { ctx.globalAlpha = 0.25; put('ifloor', 1, 1, x, y); ctx.globalAlpha = 1; } else { put('ifloor', 1, 1, x, y); if ((x + y + Math.floor(t * 3)) % 3 === 0) star(ctx, im, x * T + 3, y * T + 4, 2); }
    } else if (ty === G.DREAMF) {
      if (off) { ctx.globalAlpha = 0.18; put('temple', 8, 1, x, y); ctx.globalAlpha = 1; } else { put('temple', 8 + ((x + y) % 2), 1, x, y); if ((x * 3 + y + Math.floor(t * 3)) % 5 === 0) star(ctx, im, x * T + 3, y * T + 4, 2); }
    } else if (ty === G.REALF) {
      if (off) { ctx.globalAlpha = 0.18; put('water', 5, 13, x, y); ctx.globalAlpha = 1; } else put('water', 5, 13, x, y);
    }
  }
  const fr = Math.floor(t * 6) % 4; for (const [f, x, y] of M.flags5) if (on(x, y)) put(f, fr, 0, x, y);
}
// 25F の針:軸から先まで、石の帯がひと続きに伸びる(長針=黄、短針=青)。針が向いていない橋は、うっすら跡だけ見える
function paintHands(put, ctx, M, st) {
  const ghost = {}; for (const [k, h] of Object.entries(M.hand)) { const [x, y] = k.split(',').map(Number); const on = st.hands && st.hands[h.kind] === h.dir; (ghost[h.kind + h.dir] = ghost[h.kind + h.dir] || { on, kind: h.kind, dir: h.dir, c: [] }).c.push([x, y]); }
  for (const o of Object.values(ghost)) if (!o.on) { ctx.globalAlpha = 0.2; for (const [x, y] of o.c) put(...HANDC[o.kind], x, y); ctx.globalAlpha = 1; }
  const beam = (kind, cells) => { for (const [x, y] of cells) { ctx.globalAlpha = 0.35; ctx.fillStyle = INK; ctx.fillRect(Math.round(x * T) + 2, Math.round(y * T) + 4, T, T); ctx.globalAlpha = 1; } for (const [x, y] of cells) put(...HANDC[kind], x, y); };
  for (const kind of ['S', 'L']) {
    const d = (st.hands || { L: 0, S: 0 })[kind], b = ghost[kind + d], cells = [];
    if (b) { const xs = b.c.map(c => c[0]), ys = b.c.map(c => c[1]); if (d === 0) { for (let y = Math.min(...ys); y <= CLK.y; y++) cells.push([xs[0], y]); } else { const y = ys[0]; if (d === 9) for (let x = Math.min(...xs); x <= CLK.x; x++) cells.push([x, y]); else for (let x = CLK.x; x <= Math.max(...xs); x++) cells.push([x, y]); } }
    else { const a = d * Math.PI / 6, n = Math.round(HANDN[kind]); for (let i = 0; i <= n; i++) cells.push([CLK.x + Math.sin(a) * i, CLK.y - Math.cos(a) * i]); }
    beam(kind, cells);
  }
  put('dungeon', 8, 3, CLK.x, CLK.y);
}

// ---- 戦闘の背景:その階と同じ床と壁。×1 のまま、35% 暗くして遠くに見せる ----
export function towerBattleBg(ctx, g, M, W, H, im) {
  const L = lookOf(g, M), top = Math.max(3, Math.round(H * 0.24 / T)), put = (sn, tx, ty, dx, dy, w = 1, h = 1) => ctx.drawImage(im(sn), tx * T, ty * T, w * T, h * T, dx * T, dy * T, w * T, h * T), nx = Math.ceil(W / T) + 1, ny = Math.ceil(H / T) + 1;
  const sky = SKY[L.band] || SKY.yoi, open = L.big === 100 || L.big === 50 || L.dream, fl0 = L.big === 100 ? 'cream' : L.floor;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) floorTile(put, fl0, null, x, y);
  if (open) {
    if (L.big === 100) { ctx.fillStyle = sky[0]; ctx.fillRect(0, 0, W, top * T); if (!['asa', 'hiru'].includes(L.band)) for (let i = 0; i < 16; i++) star(ctx, im, Math.floor(hash(i, 3) * W), Math.floor(hash(i, 5) * (top * T - 14)), i % 4); else ctx.drawImage(im('sunI'), W - 40, 2); for (let i = 0; i < 4; i++) cloud(ctx, im, i * 62 - 20, top * T - 34 + hash(i, 9) * 14, sky[1]); for (let x = 0; x < nx; x++) put('house', 11 + (x % 2), 9, x, top - 1); }
    else { const wf = FLOOR[L.big === 50 ? 'waterD' : 'waterP']; for (let y = 0; y < top; y++) for (let x = 0; x < nx; x++) { const [a, b] = pick9((i, j) => j < top, x, y, wf); put(wf.sheet, a, b, x, y); } if (L.dream) for (let i = 0; i < 3; i++) cloud(ctx, im, i * 84 - 16, 4 + (i % 2) * 10, 0); for (const x of [0, 4, 8, 11]) L.big === 50 && put('nature', 0, 18, x, top - 4 + (x % 3 ? 0 : 0), 3, 3); }
  } else {
    if (L.hedge) for (let y = 0; y < top; y++) for (let x = 0; x < nx; x++) { put('floor', 11, 12, x, y); put('nature', 1, 10, x, y); }
    else { const FT = FACE[L.face]; for (let y = 0; y < top; y++) for (let x = 0; x < nx; x++) { const [s, a, b] = FT[0]; put(s, a, b, x, y); } const ps = L.props.length ? L.props : (L.top || []).map(q => q[0]); if (ps.length) for (let x = 1, i = 0; x < nx - 1; i++) { const n = ps[i % ps.length], [w, h] = propWH(n); prop(ctx, im, n, x, top - 1 - (n.startsWith('win') ? 1 : 0), L.flip); void h; x += w + 1; } }
  }
  ctx.globalAlpha = 0.35; ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H); ctx.fillRect(0, top * T, W, 5); ctx.globalAlpha = 1;
}
