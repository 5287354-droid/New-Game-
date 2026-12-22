// 描画(ブラウザ専用)。タイルは 16px、整数倍で拡大、補間なし。コードで描くのは HP 帯・数字など配信画面の UI だけ。
import { img, ready, eart, sheet } from './assets.js';
import { ATLAS, TILE, AUTO, SHEETS } from './data/atlas.js';
import { G, DIRV, MAPS } from './maps.js';
import { ENEMIES, P } from './params.js';
import { charPath } from './data/enemyart.js';
import { CREW } from './data/crew.js';
import { darkStep, lightsOf, visionR } from './light.js';
import { bakeDesert, paintCh4 } from './data/ch4/paint.js';
import { bakeTower, paintCh5, lookOf, towerBattleBg, PAD } from './data/ch5/paint.js';

const T = 16;
const DIRCOL = { down: 0, up: 1, left: 2, right: 3 };
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const spritePath = s => charPath(s);
const ALLY_SPRITE = Object.fromEntries(Object.entries(CREW).map(([id, c]) => [id, c.sprite])), GUEST_SPRITE = { ouen: 'Character/Villager3', strong: 'Character/FighterRed', kosan: 'Character/OldMan2', kira: 'Character/Vampire' };

// 屋内の壁: WallSimple の枠(クリーム色の 1 マス幅)。四隅・上下・左右
function wallPick(M, x, y) {
  const L = x === 0, R = x === M.w - 1, Tp = y === 0, B = y === M.h - 1;
  const c = L ? 0 : R ? 4 : 3, r = Tp ? 0 : B ? 4 : 2;
  return ['iwallS', L || R ? c : 3, Tp || B ? r : (L || R ? 2 : 2)];
}
function autoPick(M, x, y, cls, cfg) {
  const f = (dx, dy) => { const nx = x + dx, ny = y + dy; if (!M.inb(nx, ny)) return true; return cls(M.g[M.i(nx, ny)]); };
  const N = f(0, -1), S = f(0, 1), W = f(-1, 0), E = f(1, 0);
  if (N && S && W && E) {
    const [ix, iy] = cfg.inner;
    if (!f(-1, -1)) return [ix + 2, iy + 2];
    if (!f(1, -1)) return [ix + 1, iy + 2];
    if (!f(-1, 1)) return [ix + 2, iy + 1];
    if (!f(1, 1)) return [ix + 1, iy + 1];
    return cfg.fill;
  }
  if (!N && !S) { if (!W && !E) return cfg.dot; return [cfg.h[0] + (!W ? 0 : !E ? 2 : 1), cfg.h[1]]; }
  if (!W && !E) return [cfg.v[0], cfg.v[1] + (!N ? 0 : !S ? 2 : 1)];
  return [cfg.b3[0] + (!W ? 0 : !E ? 2 : 1), cfg.b3[1] + (!N ? 0 : !S ? 2 : 1)];
}

export class Renderer {
  constructor(canvas) { this.cv = canvas; this.ctx = canvas.getContext('2d'); this.baked = {}; this.W = 160; this.H = 160; this.s = 2; this.cam = null; this.act = null; this.t0 = 0; this.shots = 0; }
  resize(cssW, cssH) {
    const s = cssW >= 700 ? 3 : 2; this.s = s; this.W = Math.max(64, Math.floor(cssW / s)); this.H = Math.max(64, Math.floor(cssH / s));
    this.cv.width = this.W; this.cv.height = this.H; this.cv.style.width = this.W * s + 'px'; this.cv.style.height = this.H * s + 'px';
    this.ctx.imageSmoothingEnabled = false;
  }
  blit(sheetName, tx, ty, tw, th, dx, dy) {
    const im = img(SHEETS[sheetName]); if (!ready(SHEETS[sheetName])) return;
    this.ctx.drawImage(im, tx * T, ty * T, tw * T, th * T, Math.round(dx), Math.round(dy), tw * T, th * T);
  }
  // look = 塔の見た目の組(data/ch5/paint.js の lookOf)。塔だけは外側に 1 マス広く焼く
  bake(M, look = null) {
    const key = (M.bakeKey || M.id) + (look ? '|' + look.key : ''); if (this.baked[key] && this.baked[key].ok) return this.baked[key].c;
    const pad = look ? PAD : 0, c = document.createElement('canvas'); c.width = (M.w + pad * 2) * T; c.height = (M.h + pad * 2) * T; const x2 = c.getContext('2d'); x2.imageSmoothingEnabled = false; x2.translate(pad * T, pad * T);
    if (look) { const q = this.towerKeys = (this.towerKeys || []).filter(k => k !== key); q.push(key); while (q.length > 4) delete this.baked[q.shift()]; }   // 塔の階は 4 枚だけ覚えておく(登るほど絵がたまって重くならないように)
    const sh = n => img(SHEETS[n]); let ok = true;
    for (const k of Object.keys(SHEETS)) if (!ready(SHEETS[k])) ok = false;
    const put = (sn, tx, ty, dx, dy, w = 1, h = 1) => x2.drawImage(sh(sn), tx * T, ty * T, w * T, h * T, dx * T, dy * T, w * T, h * T);
    const isPath = t => t === G.PATH || t === G.PLANK, isWater = t => t === G.WATER || t === G.PLANK || t === G.FALL || t === G.LOG;
    const pathCfg = M.dark ? AUTO.pathDark : AUTO.path;   // 第2章の森は濃い草の縁の道
    const waterCfg = M.dark ? AUTO.waterDark : AUTO.water;   // 濃い草の地面では、水のふちの草も濃い草に
    const dgrass = (x, y) => { const r = hash(x, y); const n = r < 0.74 ? 'dgrass' : r < 0.84 ? 'dgrass2' : r < 0.91 ? 'dgrass3' : r < 0.96 ? 'dgrass4' : 'dgrass5'; const [s0, a, b] = TILE[n]; put(s0, a, b, x, y); };
    if (look) { if (ok) bakeTower(x2, M, look, sh); this.baked[key] = { c, ok }; return c; }
    for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
      const t = M.g[M.i(x, y)];
      switch (t) {
        case G.GRASS: { const r = hash(x, y); const n = r < 0.78 ? 'grass' : r < 0.86 ? 'grass2' : r < 0.93 ? 'grass3' : r < 0.97 ? 'grass4' : 'grass5'; const [s0, a, b] = TILE[n]; put(s0, a, b, x, y); break; }
        case G.PATH: { const [a, b] = autoPick(M, x, y, isPath, pathCfg); put('floor', a, b, x, y); break; }
        case G.WATER: case G.FALL: { const [a, b] = autoPick(M, x, y, isWater, waterCfg); put(waterCfg.sheet, a, b, x, y); break; }
        case G.PLANK: { const [a, b] = autoPick(M, x, y, isWater, waterCfg); put(waterCfg.sheet, a, b, x, y); const [s0, pa, pb] = TILE.plank; put(s0, pa, pb, x, y); break; }
        case G.DGRASS: case G.STUMP: dgrass(x, y); break;
        case G.MOSS: { dgrass(x, y); const n = ['mossA', 'mossB', 'mossC', 'mossD', 'mossE'][Math.floor(hash(y, x) * 5)]; const [s0, a, b] = TILE[n]; put(s0, a, b, x, y); break; }
        case G.LOG: { const [a, b] = autoPick(M, x, y, isWater, waterCfg); put(waterCfg.sheet, a, b, x, y); const [s0, pa, pb] = TILE.plank2; put(s0, pa, pb, x, y); break; }
        case G.IFLOOR: case G.MAT: { const [s0, a, b] = TILE.iwood; put(s0, a, b, x, y); break; }   // 出口(MAT)も床と同じ柄
        case G.IWALL: { const [s0, a, b] = wallPick(M, x, y); put(s0, a, b, x, y); break; }
        // 第3章:坑道の床と壁・線路・踏切・涸れ川・浅い水(手続き描画。暗さは drawWorld が重ねる)
        case G.CFLOOR: case G.RAIL: case G.CROSS: case G.SHALLOW: case G.DRY: this.bakeMine(x2, M, t, x, y, put, isWater); break;
        case G.WALL: this.bakeWall(x2, M, x, y); break;
        // 第4章:砂・遺跡(手続き描画。状態で変わるマスは paintCh4 が上から重ねる)
        case G.SAND: case G.DUNE: case G.QSAND: case G.RFLOOR: case G.RWALL: case G.JIN: case G.SGATE: case G.SBRIDGE: case G.MIRAGE: case G.SANDLV: bakeDesert(x2, M, t, x, y, put); break;
      }
    }
    for (const d of M.decals) { const [sn, sx, sy, w, h] = ATLAS[d.n]; put(sn, sx, sy, d.x, d.y - h + 1, w, h); }
    this.baked[key] = { c, ok }; return c;
  }
  // 坑道の床:土の床に細かい石。線路は枕木と 2 本のレール。踏切は板。涸れ川は白っぽい砂利。浅い水は水に砂を透かす
  bakeMine(c, M, t, x, y, put, isWater) {
    const X = x * T, Y = y * T, r = hash(x, y), q = hash(y + 7, x + 3);
    if (t === G.SHALLOW) { const [a, b] = autoPick(M, x, y, k => k === G.SHALLOW || k === G.WATER, AUTO.water); put('water', a, b, x, y); c.fillStyle = 'rgba(160,140,100,0.45)'; c.fillRect(X, Y, T, T); return; }
    if (t === G.DRY) { c.fillStyle = r < 0.5 ? '#9c8d70' : '#a79879'; c.fillRect(X, Y, T, T); c.fillStyle = '#7d705a'; for (let i = 0; i < 4; i++) c.fillRect(X + Math.floor(hash(x * 5 + i, y) * 14), Y + Math.floor(hash(x, y * 5 + i) * 14), 2, 1); c.fillStyle = '#c6b896'; c.fillRect(X + Math.floor(q * 13), Y + Math.floor(r * 13), 2, 2); return; }
    const [s0, a0, b0] = TILE.dirt; put(s0, a0, b0, x, y);
    if (M.theme === 'mine') { c.fillStyle = 'rgba(40,32,28,0.28)'; c.fillRect(X, Y, T, T); }
    c.fillStyle = r < 0.5 ? '#5d4d3c' : '#7a6650'; c.fillRect(X + Math.floor(r * 12), Y + Math.floor(q * 12), 2, 1); c.fillRect(X + Math.floor(q * 12) + 1, Y + Math.floor(r * 11) + 2, 1, 1);
    if (t !== G.RAIL && t !== G.CROSS) return;
    const rail = k => k === G.RAIL || k === G.CROSS, vert = rail(M.gt(x, y - 1)) || rail(M.gt(x, y + 1)), hor = rail(M.gt(x - 1, y)) || rail(M.gt(x + 1, y));
    const sleep = (v) => { c.fillStyle = '#4a3523'; if (v) for (const o of [2, 7, 12]) c.fillRect(X + 2, Y + o, 12, 2); else for (const o of [2, 7, 12]) c.fillRect(X + o, Y + 2, 2, 12); };
    const bars = (v) => { c.fillStyle = '#9aa3ab'; if (v) { c.fillRect(X + 4, Y, 2, T); c.fillRect(X + 10, Y, 2, T); } else { c.fillRect(X, Y + 4, T, 2); c.fillRect(X, Y + 10, T, 2); } c.fillStyle = '#5b636b'; if (v) { c.fillRect(X + 5, Y, 1, T); c.fillRect(X + 11, Y, 1, T); } else { c.fillRect(X, Y + 5, T, 1); c.fillRect(X, Y + 11, T, 1); } };
    if (t === G.CROSS) { c.fillStyle = '#8a6a43'; c.fillRect(X, Y, T, T); c.fillStyle = '#6a4f2f'; for (const o of [0, 5, 10, 15]) { if (hor && !vert) c.fillRect(X + o, Y, 1, T); else c.fillRect(X, Y + o, T, 1); } }
    else sleep(vert || !hor);
    bars(vert || !hor);
  }
  // 坑道の壁:暗い岩。南側が床なら岩肌の面(明るい帯)、北側が床なら上辺のふち。水晶のある壁は青く光る点
  bakeWall(c, M, x, y) {
    const X = x * T, Y = y * T, r = hash(x, y), isW = (a, b) => !M.inb(a, b) || M.g[M.i(a, b)] === G.WALL;
    c.fillStyle = r < 0.5 ? '#1c2127' : '#20262c'; c.fillRect(X, Y, T, T);
    c.fillStyle = '#2a3138'; c.fillRect(X + Math.floor(r * 10), Y + 3 + Math.floor(hash(y, x) * 8), 4, 2); c.fillRect(X + Math.floor(hash(x + 9, y) * 11), Y + 1, 3, 1);
    if (!isW(x, y + 1)) { c.fillStyle = '#39414a'; c.fillRect(X, Y + 9, T, 7); c.fillStyle = '#4b535d'; c.fillRect(X, Y + 9, T, 1); c.fillStyle = '#2a3036'; c.fillRect(X + 3, Y + 12, 4, 1); c.fillRect(X + 9, Y + 14, 4, 1); }
    if (!isW(x, y - 1)) { c.fillStyle = '#3d454e'; c.fillRect(X, Y, T, 1); }
    if (M.crystal && M.crystal.has(x + ',' + y)) { c.fillStyle = '#58b8d8'; c.fillRect(X + 5, Y + 5, 3, 5); c.fillRect(X + 9, Y + 7, 2, 4); c.fillStyle = '#b9f0ff'; c.fillRect(X + 6, Y + 5, 1, 3); c.fillRect(X + 9, Y + 7, 1, 2); }
  }
  // 暗闇:タイルごとの階段状の黒(ぼかさない)。明るい 0 / ふち 0.4 / 覚えた地形 0.82 / まだ見ていない 1.0。水晶の壁はうっすら見える
  drawDark(M, lights, R, a, cx, cy) {
    const ctx = this.ctx, seen = (this.seen || (this.seen = {}))[M.bakeKey || M.id] || (this.seen[M.bakeKey || M.id] = new Uint8Array(M.w * M.h));
    const x0 = Math.max(0, Math.floor(cx / T)), x1 = Math.min(M.w - 1, Math.floor((cx + this.W) / T)), y0 = Math.max(0, Math.floor(cy / T)), y1 = Math.min(M.h - 1, Math.floor((cy + this.H) / T));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const st = darkStep(M, lights, R, a.px, a.py, x, y), k = M.i(x, y); let al;
      if (st === 0) { seen[k] = 1; continue; } else if (st === 1) { seen[k] = 1; al = 0.4; } else al = seen[k] ? 0.82 : 1;
      if (st === 2 && M.crystal && M.crystal.has(x + ',' + y)) al = Math.min(al, 0.55);
      ctx.fillStyle = `rgba(4,6,12,${al})`; ctx.fillRect(x * T, y * T, T, T);
    }
  }
  drawLamp(x, y, lit, t) {
    const c = this.ctx, X = x * T, Y = y * T;
    c.fillStyle = '#4a3a28'; c.fillRect(X + 7, Y + 7, 2, 8); c.fillRect(X + 4, Y + 14, 8, 2);
    c.fillStyle = '#26282c'; c.fillRect(X + 4, Y + 1, 8, 7); c.fillStyle = lit ? '#ffd35c' : '#55585e'; c.fillRect(X + 6, Y + 3, 4, 4);
    if (lit && Math.floor(t * 6) % 2) { c.fillStyle = '#fff2b0'; c.fillRect(X + 7, Y + 4, 2, 2); }
  }
  drawMark(mk, t) {
    const c = this.ctx, X = mk.x * T, Y = mk.y * T;
    if (mk.k === 'pit') { c.fillStyle = '#4a3f33'; c.fillRect(X + 1, Y + 2, 14, 13); c.fillStyle = '#06080b'; c.fillRect(X + 2, Y + 3, 12, 11); c.fillStyle = '#12161b'; c.fillRect(X + 4, Y + 5, 5, 3); }
    else if (mk.k === 'lever4') { c.fillStyle = '#3c3a33'; c.fillRect(X + 3, Y + 10, 10, 5); c.fillStyle = '#8c8777'; c.fillRect(X + 3, Y + 10, 10, 1); c.fillStyle = '#c8b27a'; c.fillRect(X + 7, Y + 3, 2, 8); c.fillRect(X + 5, Y + 2, 6, 3); }
    else if (mk.k === 'pillar4') { c.fillStyle = '#5b574c'; c.fillRect(X + 3, Y + 12, 10, 4); c.fillRect(X + 5, Y - 6, 6, 20); c.fillStyle = '#7a7567'; c.fillRect(X + 5, Y - 6, 1, 20); c.fillStyle = '#d9bb7b'; c.fillRect(X + 6, Y - 2, 4, 7); c.fillStyle = '#c8b27a'; c.fillRect(X + 4, Y - 8, 8, 2); }
    else if (mk.k === 'ladder') { c.fillStyle = '#8a6a43'; c.fillRect(X + 4, Y, 2, T); c.fillRect(X + 10, Y, 2, T); c.fillStyle = '#b08a58'; for (const o of [2, 6, 10, 14]) c.fillRect(X + 4, Y + o, 8, 1); }
    else if (mk.k === 'well') { c.fillStyle = 'rgba(255,246,200,0.32)'; c.fillRect(X + 3, Y - 20, 10, 36); c.fillStyle = 'rgba(255,255,230,0.5)'; c.fillRect(X + 6, Y - 20, 4, 36); if (Math.floor(t * 3) % 2) { c.fillStyle = '#ffffff'; c.fillRect(X + 7, Y + 6, 2, 2); } }
  }
  frame(g, now) {
    const sv = g.save, M = g.M();
    const p = sv.pos;
    if (!this.act || this.act.map !== p.map) this.act = { map: p.map, fx: p.x, fy: p.y, tx: p.x, ty: p.y, t0: now, step: 0 };
    const a = this.act;
    if (a.tx !== p.x || a.ty !== p.y) { a.fx = a.px ?? a.tx; a.fy = a.py ?? a.ty; a.tx = p.x; a.ty = p.y; a.t0 = now; a.step++; }
    const k = Math.min(1, (now - a.t0) / 110); a.px = a.fx + (a.tx - a.fx) * k; a.py = a.fy + (a.ty - a.fy) * k; a.moving = k < 1;
    return { M, a };
  }
  drawWorld(g, now) {
    const ctx = this.ctx, { M, a } = this.frame(g, now); ctx.imageSmoothingEnabled = false;
    const look = M.ch5 ? lookOf(g, M) : null, pad = look ? PAD * T : 0;   // 塔だけ、地図のまわりに 1 マスの余白を見せる
    ctx.fillStyle = look ? '#141b1b' : '#000'; ctx.fillRect(0, 0, this.W, this.H);
    const mw = M.w * T, mh = M.h * T;
    const pxw = a.px * T + 8, pyh = a.py * T + 8;
    let cx = Math.round(pxw - this.W / 2), cy = Math.round(pyh - this.H / 2);
    cx = mw + pad * 2 <= this.W ? -Math.round((this.W - mw) / 2) : Math.max(-pad, Math.min(mw + pad - this.W, cx));
    cy = mh + pad * 2 <= this.H ? -Math.round((this.H - mh) / 2) : Math.max(-pad, Math.min(mh + pad - this.H, cy));
    this.camX = cx; this.camY = cy;   // タップ移動で、画面の位置からマスを出すのに使う
    ctx.save(); ctx.translate(-cx, -cy);
    const ground = this.bake(M, look); ctx.drawImage(ground, -pad, -pad);
    if (M.ch4) paintCh4(ctx, g, M, a.px, a.py, now / 1000);
    if (look && this.baked[(M.bakeKey || M.id) + '|' + look.key].ok) paintCh5(ctx, g, M, a.px, a.py, now / 1000, { x0: Math.floor(cx / T), y0: Math.floor(cy / T), x1: Math.ceil((cx + this.W) / T), y1: Math.ceil((cy + this.H) / T) }, sheet);   // 第5章:扉・歩道・時計の針・月光の橋・夢と現の床の「いま通れるか」
    const list = [];
    const t = now / 1000;
    // 第3章の暗闇:見える(明るい・ふち)マスだけ物・敵・目じるしを出す。地形は覚えて、暗い色で残す
    const dimOn = !!M.dim || !!M.stormNow || !!M.zzNow, sv0 = g.save, lights = dimOn ? lightsOf(sv0, M) : [], R = dimOn ? visionR(sv0, M, { storm: !!M.stormNow, zz: M.zzNow || 0 }) : 99;
    const vis = (x, y) => !dimOn || darkStep(M, lights, R, a.px, a.py, x, y) < 2;
    for (const o of M.objs) if (o.stack) list.push({ y: o.y * T + T, draw: () => { for (const [sn, sx, sy, w, h, x, y] of o.stack) this.blit(sn, sx, sy, w, h, x * T, y * T); } }); else list.push({ y: o.y * T + T, draw: () => this.blit(ATLAS[o.n][0], ATLAS[o.n][1], ATLAS[o.n][2], o.w, o.h, o.x * T, (o.y - o.h + 1) * T) });
    for (const an of M.anim) if (an.kind === 'fall') list.push({ y: (an.y + an.h) * T + 1, draw: () => this.drawFall(an, t) });
    for (const th of Object.values(M.things)) {
      if (g.isGone(M, th.x, th.y)) continue;
      if (th.partOf) continue;
      if (!vis(th.x, th.y)) continue;
      if (th.type === 'lamp') { const lit = !!(sv0.lantern && sv0.lantern.lit && sv0.lantern.lit[M.id + ':' + th.id]); list.push({ y: th.y * T + T, draw: () => this.drawLamp(th.x, th.y, lit, t) }); continue; }
      const spr = th.spr, d = th.decal;
      if (d) { const [sn, sx, sy] = ATLAS[d]; list.push({ y: th.y * T, draw: () => this.blit(sn, sx, sy, 1, 1, th.x * T, th.y * T) }); }
      if (!spr) continue;
      const [sn, sx, sy, w, h] = ATLAS[spr];
      const ox = w === 3 ? th.x - 1 : th.x;
      if (g.save.ransacked[M.id] && g.save.ransacked[M.id].includes(th.id) && (th.type === 'tansu')) { list.push({ y: th.y * T + T, draw: () => { ctx.globalAlpha = 0.65; this.blit(sn, sx, sy, w, h, ox * T, (th.y - h + 1) * T); ctx.globalAlpha = 1; } }); continue; }
      list.push({ y: th.y * T + T, draw: () => { this.blit(sn, sx, sy, w, h, ox * T, (th.y - h + 1) * T); if (th.mark) this.blit('logic', th.mark === 'A' ? 4 : 0, th.mark === 'A' ? 6 : 7, 1, 1, th.x * T, th.y * T - 15); } });
    }
    for (const mk of M.marks || []) if (vis(mk.x, mk.y)) list.push({ y: mk.y * T + (mk.k === 'well' ? 0 : 1), draw: () => this.drawMark(mk, t) });
    for (const n of M.npcs) if (!g.npcGone(n) && vis(n.x, n.y)) list.push({ y: n.y * T + T, draw: () => this.drawChar(n.sprite, n.dir, n.x * T, n.y * T, 0) });
    for (const ac of g.actors || []) if (ac.map === M.id) list.push({ y: ac.y * T + T, draw: () => { this.drawChar(ac.sprite, ac.dir, ac.x * T, ac.y * T, Math.floor(t * 4) % 2); if (ready('Ui/Emote/emote22.png')) ctx.drawImage(img('Ui/Emote/emote22.png'), ac.x * T + 1, ac.y * T - 12 + Math.round(Math.sin(t * 6) * 1.5)); } });
    // 迷いの区画の足あと(第2章):ミラの靴=細い長円、狸の足=丸に点 4 つ。4 回迷うと正解の足あとが点滅する
    { const h = g.cur() && g.cur().hooks && g.cur().hooks.footprints, fp = h ? h(g) : null; if (fp) for (const f of fp) this.drawPrint(f, t); }
    const syms = g.activeSymbols(M.id);
    for (const s of syms) if (vis(s.x, s.y)) list.push({ y: s.y * T + T, draw: () => this.drawSymbol(s, t) });
    list.push({ y: a.py * T + T + 0.5, draw: () => this.drawChar('Character/Boy', g.save.pos.dir, a.px * T, a.py * T, a.moving ? (a.step % 4) : 0) });
    list.sort((p, q) => p.y - q.y); for (const it of list) it.draw();
    // 撮れ高スポットの目じるし
    if (g.live) {
      const got = g.spotsGot(); const em = img('Ui/Emote/emote21.png');
      for (const sp of M.spots) if (!got.includes(sp.id) && sp.mode !== 'symbol' && vis(sp.x, sp.y)) { const bob = Math.round(Math.sin(t * 4 + sp.x) * 1.5); if (ready('Ui/Emote/emote21.png')) ctx.drawImage(em, sp.x * T + 1, sp.y * T - 14 + bob); }
    }
    // 出口: 床と同じ柄のマスの足もとに、下向き矢印をゆっくり点滅(? は「調べられる物」だけ)
    { const go = g.goal(); if (go && go.map === M.id && ready('Ui/Arrow.png') && Math.floor(t * 3) % 2 === 0) ctx.drawImage(img('Ui/Arrow.png'), go.x * T + 1, go.y * T - 2); }   // 行き先の目印
    for (const k of Object.keys(M.warps)) { if (M.theme === 'interior' && ready('Ui/Arrow.png') && Math.floor(t * 2.5) % 2 === 0) { const [x, y] = k.split(',').map(Number); ctx.drawImage(img('Ui/Arrow.png'), x * T + 1, y * T + 2); } }
    // タップ移動の行き先(白い角のしるし。着くか、やめたら消える)
    if (this.tapMark && this.tapMark.map === M.id) { const m = this.tapMark, x = m.x * T, y = m.y * T, k = Math.floor(t * 4) % 2; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85; const L = 4, o = k;
      for (const [ax, ay, sx, sy] of [[x + o, y + o, 1, 1], [x + T - o, y + o, -1, 1], [x + o, y + T - o, 1, -1], [x + T - o, y + T - o, -1, -1]]) { ctx.fillRect(sx > 0 ? ax : ax - L, sy > 0 ? ay : ay - 1, L, 1); ctx.fillRect(sx > 0 ? ax : ax - 1, sy > 0 ? ay : ay - L, 1, L); }
      ctx.globalAlpha = 1; }
    if (dimOn) this.drawDark(M, lights, R, a, cx, cy);
    ctx.restore();
    // ドローン(机の機材):画面の外にある撮れ高スポットを、近づくと縁に点で出す。+360度カメラのシナジーで、珍しい魔物のシンボルも出す
    if (g.live && g.dv('drone')) {
      const R = P.desk.drone.r, got = g.spotsGot(), pts = []; const px = g.save.pos.x, py = g.save.pos.y;
      for (const sp of M.spots) if (!got.includes(sp.id) && Math.abs(sp.x - px) + Math.abs(sp.y - py) <= R * 2) pts.push([sp.x, sp.y, sp.kind === 'hidden']);
      if (g.sy(2)) for (const sy of syms) if (sy.rare && Math.abs(sy.x - px) + Math.abs(sy.y - py) <= R * 2) pts.push([sy.x, sy.y, false]);
      ctx.save(); for (const [x, y, hid] of pts) {
        const sx = x * T + 8 - cx, sy2 = y * T + 8 - cy; if (sx >= 4 && sx <= this.W - 4 && sy2 >= 4 && sy2 <= this.H - 4) continue;
        const ex = Math.max(7, Math.min(this.W - 7, sx)), ey = Math.max(7, Math.min(this.H - 7, sy2));
        ctx.fillStyle = '#000'; ctx.fillRect(ex - 4, ey - 4, 8, 8); ctx.fillStyle = hid ? '#ffffff' : '#adbc3a'; ctx.fillRect(ex - 3, ey - 3, 6, 6);
      } ctx.restore();
    }
    // 行き先が画面の外:縁に黄色い三角を出して向きを示す(章の出口が遠いとき、迷わないように)
    { const go = g.goal(); if (go && go.map === M.id && Math.floor(t * 3) % 2 === 0) {
      const sx = go.x * T + 8 - cx, sy2 = go.y * T + 8 - cy;
      if (!(sx >= 0 && sx <= this.W && sy2 >= 0 && sy2 <= this.H)) {
        const ex = Math.max(10, Math.min(this.W - 10, sx)), ey = Math.max(10, Math.min(this.H - 10, sy2)), an = Math.atan2(sy2 - ey, sx - ex);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(an); ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath();
        ctx.fillStyle = '#ffd35c'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke(); ctx.fill(); ctx.restore();
      } } }
    if (M.night) this.drawNight(M, cx, cy, t);
    else if (g.live && g.live.night && !(look && (look.band === 'asa' || look.band === 'hiru'))) { ctx.fillStyle = 'rgba(6,12,48,0.34)'; ctx.fillRect(0, 0, this.W, this.H); }   // 塔は、朝になると夜の重ねが消える
  }
  // いつも夜の町:マスごとの階段状の夜。戸口・たき火のまわりだけ明るい(ぼかさない)
  drawNight(M, cx, cy, t) {
    const ctx = this.ctx, C = 8;
    if (!M._night) {   // 8 ドットの升ごとに 1 点の小さな絵を 1 回だけ作り、8 倍で重ねる
      const c = M._night = document.createElement('canvas'); c.width = M.w * 2; c.height = M.h * 2; const x2 = c.getContext('2d');
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        let d = 99; for (const q of M.glow || []) d = Math.min(d, Math.hypot(q.x * T + 8 - (x * C + 4), q.y * T + 8 - (y * C + 4)) / T - (q.big ? 1 : 0));
        x2.fillStyle = d < 1.5 ? 'rgba(20,20,60,0.12)' : d < 2.3 ? 'rgba(12,20,70,0.27)' : d < 3.1 ? 'rgba(12,20,70,0.40)' : 'rgba(12,20,70,0.54)'; x2.fillRect(x, y, 1, 1);
      }
    }
    ctx.drawImage(M._night, -cx, -cy, M.w * T, M.h * T);
    const fp = SHEETS.fireP; if (ready(fp)) for (const o of M.objs) if (o.n === 'campfire') for (let i = 0; i < 3; i++) { const f = 1 + (Math.floor(t * 8) + i * 2) % 5; ctx.drawImage(img(fp), f * 8, 0, 8, 12, o.x * T + 5 + i * 7 - cx, (o.y - 1) * T + 6 - (i === 1 ? 4 : 0) - cy, 8, 12); }
  }
  drawPrint(f, t) {
    const ctx = this.ctx, x = f.x * T, y = f.y * T; ctx.save(); ctx.fillStyle = '#141b1b'; ctx.globalAlpha = 0.5;
    if (f.k === 'boot') { ctx.fillRect(x + 4, y + 3, 3, 8); ctx.fillRect(x + 9, y + 5, 3, 8); ctx.globalAlpha = 0.35; ctx.fillRect(x + 5, y + 11, 1, 2); if (f.glow && Math.floor(t * 3) % 2) { ctx.globalAlpha = 1; ctx.strokeStyle = '#ffd35c'; ctx.lineWidth = 1; ctx.strokeRect(x + 1.5, y + 1.5, 13, 13); } }
    else { ctx.beginPath(); ctx.arc(x + 8, y + 10, 3, 0, 6.3); ctx.fill(); for (const [dx, dy] of [[4, 5], [7, 3], [10, 3], [13, 5]]) ctx.fillRect(x + dx - 1, y + dy, 2, 2); }
    ctx.restore();
  }
  drawFall(an, t) {
    const f = Math.floor(t * 8);
    for (let i = 0; i < an.w; i++) {
      const x = (an.x + i) * T;
      const top = img('Backgrounds/Animated/Waterfall/TopSheet16x16.png'), mid = img('Backgrounds/Animated/Waterfall/MiddleSheet16x16.png'), bot = img('Backgrounds/Animated/Waterfall/BottomSheet16x16.png');
      this.ctx.drawImage(top, (f % 5) * T, 0, T, T, x, an.y * T, T, T);
      for (let j = 1; j < an.h - 1; j++) this.ctx.drawImage(mid, ((f + j) % 5) * T, 0, T, T, x, (an.y + j) * T, T, T);
      this.ctx.drawImage(bot, (f % 3) * T, 0, T, T, x, (an.y + an.h - 1) * T, T, T);
    }
  }
  drawChar(sprite, dir, x, y, frame) {
    const im = img(spritePath(sprite)); if (!ready(spritePath(sprite))) return;
    this.ctx.drawImage(im, DIRCOL[dir || 'down'] * T, (frame || 0) * T, T, T, Math.round(x), Math.round(y), T, T);
  }
  drawSymbol(s, t) {
    const d = ENEMIES[s.enemies[0]]; if (!d) return;
    const A = eart(s.enemies[0]); if (!ready(A.path)) return; const im = img(A.path);
    if (A.boss) { const k = Math.floor(t * 4) % A.n; if (s.enemies[0] === 'utsuranai') this.ctx.globalAlpha = 0.10 + 0.07 * Math.sin(t * 3);   // 映らない女:フィールドでは、ほとんど絵を出さない(気配だけ)
      this.ctx.drawImage(im, k * A.fw, 0, A.fw, A.fh, Math.round(s.x * T + 8 - A.fw / 2), Math.round(s.y * T + T - A.fh), A.fw, A.fh); this.ctx.globalAlpha = 1; return; }
    const col = Math.floor(t * 3 + s.x) % 2; this.ctx.drawImage(im, A.vert ? 0 : col * T, A.vert ? col * T : 0, T, T, s.x * T, s.y * T, T, T);
    if (s.rare && ready('Ui/Emote/emote22.png')) this.ctx.drawImage(img('Ui/Emote/emote22.png'), s.x * T + 1, s.y * T - 11);
  }

  // ---- ゲーム映像の中のドット数字(パックの font24x30.png。白に #141b1b のふち) ----
  glyphs(color) {
    this._gl = this._gl || {}; if (this._gl[color]) return this._gl[color];
    const src = img('Ui/Font/font24x30.png'); if (!ready('Ui/Font/font24x30.png')) return null;
    const probe = document.createElement('canvas'); probe.width = 360; probe.height = 240; const px = probe.getContext('2d'); px.drawImage(src, 0, 0);
    const data = px.getImageData(0, 0, 360, 240).data; const set = {};
    for (let code = 33; code < 127; code++) {
      const idx = code - 32, cx = (idx % 15) * 24, cy = Math.floor(idx / 15) * 30; let x0 = 24, x1 = -1;
      for (let y = 0; y < 30; y++) for (let x = 0; x < 24; x++) if (data[((cy + y) * 360 + cx + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
      if (x1 < 0) continue; const w = x1 - x0 + 1;
      const c = document.createElement('canvas'); c.width = w + 2; c.height = 32; const q = c.getContext('2d');
      const dark = document.createElement('canvas'); dark.width = w; dark.height = 30; const dq = dark.getContext('2d'); dq.drawImage(src, cx + x0, cy, w, 30, 0, 0, w, 30);
      dq.globalCompositeOperation = 'source-in'; dq.fillStyle = '#141b1b'; dq.fillRect(0, 0, w, 30);
      const lite = document.createElement('canvas'); lite.width = w; lite.height = 30; const lq = lite.getContext('2d'); lq.drawImage(src, cx + x0, cy, w, 30, 0, 0, w, 30); lq.globalCompositeOperation = 'source-in'; lq.fillStyle = color; lq.fillRect(0, 0, w, 30);
      for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2], [0, 0], [2, 2], [0, 2], [2, 0]]) q.drawImage(dark, dx, dy);
      q.drawImage(lite, 1, 1); set[String.fromCharCode(code)] = c;
    }
    return (this._gl[color] = set);
  }
  // ドットの数字を整数倍(sc)で描く。x は中心。
  digits(text, cx, y, color, sc = 1) {
    const set = this.glyphs(color); if (!set) return; let w = 0; for (const ch of text) w += ((set[ch] ? set[ch].width : 8) - 1) * sc;
    let x = Math.round(cx - w / 2); y = Math.round(y);
    for (const ch of text) { const g = set[ch]; if (!g) { x += 8 * sc; continue; } this.ctx.drawImage(g, x, y, g.width * sc, g.height * sc); x += (g.width - 1) * sc; }
  }
  // ---- タイトル(配信の待機画面のサムネ風): 草地 + ユウの顔(整数倍) + GiantSlime(整数倍) ----
  drawTitle(cv, now) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, t = now / 1000; ctx.imageSmoothingEnabled = false;
    const gi = img(SHEETS.floor);
    if (ready(SHEETS.floor)) for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
      const r = hash(x / T, y / T), n = r < 0.8 ? [0, 12] : r < 0.9 ? [1, 12] : [2, 12]; ctx.drawImage(gi, n[0] * T, n[1] * T, T, T, x, y, T, T);
    }
    ctx.fillStyle = 'rgba(43,54,49,0.55)'; ctx.fillRect(0, 0, W, H);
    const sc = W >= 150 ? 2 : 1, A = eart('doutou');
    if (ready(A.path)) { const k = Math.floor(t * 4) % A.n, bob = Math.round(Math.sin(t * 3)) * sc; ctx.drawImage(img(A.path), k * A.fw, 0, A.fw, A.fh, W - A.fw * sc + 8 * sc, H - A.fh * sc - 2 * sc + bob, A.fw * sc, A.fh * sc); }
    const fp = 'Actor/Character/Boy/Faceset.png';
    if (ready(fp)) { ctx.drawImage(img(fp), 6 * sc, Math.round((H - 38 * sc) / 2), 38 * sc, 38 * sc); }
  }
  // ---- 戦闘 ----
  // 出てくる者はぜんぶ同じ倍率(bs)。ふつう ×3、敵が 3 体なら ×2、入りきらないときも全員そろえて下げる。
  // 大きいボスは「見上げる」並べ方:まん中に大きく立ち、味方は左右の手前。倍率は ×2 を下限に、入るなら ×3。
  isBig(b) { return b.enemies.some(e => { const A = eart(e.id); return A.boss && A.fh > T; }); }
  battleScale(b) {
    const W = this.W, H = this.H, n = b.enemies.length, res = this.reserve || 0; let bs = n >= 3 ? 2 : 3;
    if (this.isBig(b)) { const I = b.enemies.map(e => eart(e.id).ink), iw = Math.max(...I.map(i => i[2] - i[0])), ih = Math.max(...I.map(i => i[3] - i[1])); return n === 1 && ih * 3 + 22 + res <= H && iw * 3 <= W - 56 ? 3 : 2; }
    const fit = k => T * k * 2 + 34 + Math.max(0, res - 8) <= H && T * k * Math.max(1, n) <= W + 14 * k;
    while (bs > 1 && !fit(bs)) bs--;
    return bs;
  }
  towerBg(g, M) {   // 塔の戦闘の背景。階と時間帯と画面の大きさが同じあいだは描き直さない
    const key = [M.bakeKey || M.id, lookOf(g, M).key, this.W, this.H].join('|'); if (this.tbg && this.tbg.key === key) return this.tbg.c;
    const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; towerBattleBg(x, g, M, this.W, this.H, sheet); this.tbg = { key, c }; return c;
  }
  drawBattle(g, vs, now) {
    const ctx = this.ctx, b = g.battle || vs.last; if (!b) return;
    const W = this.W, H = this.H; ctx.imageSmoothingEnabled = false;
    // 背景: 草地 + 木の帯。×1 のまま「遠くの景色」として、1 色の暗幕で暗くして彩度を落とす
    const gi = img(SHEETS.floor); const mine = (MAPS[g.save.pos.map] || {}).theme === 'mine';
    if (mine) {   // 廃坑:暗い土の床と、ぎざぎざの岩の壁(地図の坑道と同じ色味)
      ctx.fillStyle = '#2e2724'; ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const r = hash(x / 4, y / 4); if (r < 0.08) { ctx.fillStyle = r < 0.03 ? '#4a3e37' : '#3a312c'; ctx.fillRect(x, y, 2, 1); } }
      const top = Math.floor(H * 0.22); ctx.fillStyle = '#171a20'; ctx.fillRect(0, 0, W, top);
      for (let x = 0; x < W; x += 6) { const d = Math.floor(hash(x, 7) * 9); ctx.fillStyle = '#171a20'; ctx.fillRect(x, top, 6, d); ctx.fillStyle = '#2b313b'; ctx.fillRect(x, top + d, 6, 1); }
      for (let i = 0; i < 14; i++) { const x = Math.floor(hash(i, 3) * W), y = Math.floor(hash(i, 5) * (top - 6)); ctx.fillStyle = '#262b34'; ctx.fillRect(x, y, 5, 2); }
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, W, H);
    }
    const M0 = MAPS[g.save.pos.map] || {}, tower = M0.theme === 'tower' && Object.values(SHEETS).every(ready); if (tower) ctx.drawImage(this.towerBg(g, M0), 0, 0);   // 塔:その階と同じ床と壁
    const th = M0.theme, desert = th === 'desert', ruins = th === 'ruins';
    if (desert || ruins) {   // 第4章:砂の海は砂地と砂丘の帯、遺跡は石畳と柱の帯(手続き描画)
      const top = Math.floor(H * 0.22);
      ctx.fillStyle = desert ? '#d8b878' : '#6e6a5e'; ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const r = hash(x / 4, y / 4); if (r < 0.1) { ctx.fillStyle = desert ? (r < 0.05 ? '#c4a062' : '#e6cd96') : (r < 0.05 ? '#57534a' : '#827d70'); ctx.fillRect(x, y, 3, 1); } }
      if (ruins) { ctx.fillStyle = '#4d4a42'; for (let y = top; y < H; y += 16) ctx.fillRect(0, y, W, 1); for (let x = 0; x < W; x += 16) ctx.fillRect(x, top, 1, H - top); }
      ctx.fillStyle = desert ? '#b8935a' : '#34322c'; ctx.fillRect(0, 0, W, top);
      for (let x = 0; x < W; x += 8) { const d = Math.floor(hash(x, 11) * (desert ? 10 : 4)); ctx.fillStyle = desert ? '#b8935a' : '#34322c'; ctx.fillRect(x, top, 8, d); ctx.fillStyle = desert ? '#e8d3a0' : '#8c8777'; ctx.fillRect(x, top + d, 8, 1); }
      if (ruins) for (let x = 6; x < W; x += 40) { ctx.fillStyle = '#5a574d'; ctx.fillRect(x, 0, 8, top); ctx.fillStyle = '#8c8777'; ctx.fillRect(x, 0, 1, top); }
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 0, W, H);
    }
    if (!mine && !desert && !ruins && !tower && ready(SHEETS.floor)) { for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) { const r = hash(x / T, y / T); const n = r < 0.8 ? [0, 12] : r < 0.9 ? [1, 12] : [2, 12]; ctx.drawImage(gi, n[0] * T, n[1] * T, T, T, x, y, T, T); } }
    if (!mine && !desert && !ruins && !tower) {
    const map = g.save.pos.map; const trees = map === 'uramori' ? ['pine', 'pine', 'tree'] : ['tree', 'tree', 'pine'];
    ctx.fillStyle = map === 'uramori' ? '#345a52' : '#56864c'; ctx.fillRect(0, 0, W, Math.floor(H * 0.2));
    for (let x = -8, i = 0; x < W; x += 28, i++) { const [sn, sx, sy, w, h] = ATLAS[trees[i % 3]]; this.blit(sn, sx, sy, w, h, x, Math.floor(H * 0.2) - 28); }
    ctx.fillStyle = 'rgba(43,54,49,0.35)'; ctx.fillRect(0, 0, W, H); if (M0.night) { ctx.fillStyle = 'rgba(6,12,48,0.45)'; ctx.fillRect(0, 0, W, H); }
    }
    const alive = b.enemies, n = alive.length, t = now / 1000;
    const isAlive = u => { const v = vs.view && vs.view.get(u.side === 'enemy' ? u.key : u.id); return v ? v.alive : u.alive; };   // ログの再生に合わせた生死
    if (!b.__bs || b.__bsH !== H || b.__bsW !== W) { b.__bs = this.battleScale(b); b.__bsH = H; b.__bsW = W; }   // 倍率は戦闘中ずっと同じ(画面の大きさが変わったときだけ計算しなおす)
    const bs = b.__bs;
    const ay = H - 8, ah = T * bs;                        // 味方の足もと
    const big = this.big = this.isBig(b), base = big ? H - 22 : ay - ah - 24;   // 敵の足もと(下に名前と HP の棒)。大きいボスは味方と同じ地面に立つ
    this.bs = bs; let topMin = H;
    alive.forEach((e, i) => {
      if (!isAlive(e) && !vs.dying.has(e.key)) return;
      const A = eart(e.id); if (!ready(A.path)) return; const im = img(A.path);
      let sc = bs; if (e.id === 'samune' && e.toreko) sc = Math.max(1, bs - 1);
      const ink = A.ink, eh = (A.boss ? ink[3] - ink[1] : T) * sc;
      const acting = vs.acting && vs.acting.key === e.key, lunge = acting ? 4 : 0;
      const by = big ? Math.max(base, Math.min(eh, H + eh * 0.3)) : base;   // 絵の足もと。背の低い画面では、足を画面の下へ逃がして顔を見せる
      const cx = Math.round(big ? W / 2 + (i - (n - 1) / 2) * Math.min(56, W * 0.27) : W * (i + 1) / (n + 1)), shake = vs.shake[e.key] && now < vs.shake[e.key] ? Math.round(Math.sin(now / 30) * 3) : 0;
      const fade = !isAlive(e) ? Math.max(0, 1 - (now - (vs.dying.get(e.key) || now)) / 500) : 1;
      const blink = vs.shake[e.key] && now < vs.shake[e.key] && Math.floor(now / 60) % 2 ? 0.4 : 1;
      ctx.globalAlpha = (e.asleep ? fade * 0.8 : fade) * blink;
      if (e.id === 'utsuranai') ctx.globalAlpha *= e.fixed ? 0.8 + 0.2 * Math.sin(t * 5) : 0;   // 映らない女:第 1・2 段階は絵を出さない。第 3 段階で 0.6〜1.0 の点滅
      if (A.parts) {   // 大蛇:とぐろを巻いた胴の上に、鎌首をもたげる。胴はゆっくり波うつ
        const x0 = cx - Math.round(ink[2] * sc / 2) + shake, y0 = by - eh + lunge;
        A.coil.forEach(([p, dx, dy], j) => { const pp = A.parts[p]; if (!ready(pp)) return; const im2 = img(pp), wob = Math.round(Math.sin(t * 2 + j * 1.1)) * (p ? 1 : sc); ctx.drawImage(im2, x0 + dx * sc, y0 + dy * sc + wob, im2.width * sc, im2.height * sc); });
      } else if (A.boss) { const k = Math.floor(t * 4) % A.n; ctx.drawImage(im, k * A.fw, 0, A.fw, A.fh, cx - Math.round((ink[0] + ink[2]) * sc / 2) + shake, by - ink[3] * sc + lunge, A.fw * sc, A.fh * sc); }
      else if (e.id === 'mugon' && e.split) {
        const vstep = Math.max(2, Math.min(8, Math.floor((base - 6 - T - this.reserve) / 8))), top0 = base - T - vstep * 8;   // 小さい画面でも上にはみ出さない
        for (let j = 0; j < 99; j++) { const gx = (j % 11) * 12, gy = Math.floor(j / 11) * vstep; ctx.drawImage(im, (Math.floor(t * 3 + j) % 2) * T, 0, T, T, cx - 66 + gx + shake, top0 + gy, T, T); } topMin = Math.min(topMin, top0);
      } else { const k = Math.floor(t * 3 + i) % 2; const bob = e.asleep ? 0 : (Math.floor(t * 2.5 + i) % 2) * sc; ctx.drawImage(im, A.vert ? 0 : k * T, A.vert ? k * T : 0, T, T, cx - T * sc / 2 + shake, base - eh + bob + lunge, T * sc, T * sc); topMin = Math.min(topMin, base - eh); }
      if (A.boss) topMin = Math.min(topMin, by - eh);
      ctx.globalAlpha = 1; e.__cx = cx; e.__base = base; e.__top = by - eh; e.__cy = big ? by - Math.round(eh / 2) : base - 8 * sc;
      if (acting && ready('Ui/Arrow.png')) ctx.drawImage(img('Ui/Arrow.png'), cx - 6, Math.max(0, base - eh - 16) + (Math.floor(now / 200) % 2) * 2);   // 行動する者のしるし
    });
    this.topFree = Math.max(0, topMin - 2);
    if (b.boss && b.absorbed > 0) { const e = alive[0]; this.digits('-' + Math.floor(b.absorbed), (e.__cx || W / 2), Math.max(2, big ? (e.__top || 30) + 4 : (e.__top || 30) - 34), '#e0394c', 1); }
    // 味方(全員同じ倍率。だれの番かは HP の欄の顔で示す)
    const party = [...b.allies, ...(b.guests || [])], np = party.length, as = np >= 3 ? Math.min(bs, 2) : bs, ah2 = T * as;
    party.map((a, i) => [a, i]).reverse().forEach(([a, i]) => {   // 奥の列から描く
      const pth = spritePath(ALLY_SPRITE[a.id] || (a.guest ? GUEST_SPRITE[a.kind] || 'Character/Villager3' : 'Character/Spirit')); img(pth); if (!ready(pth)) return;
      const row = big ? i >> 1 : 0, ax = Math.round(big ? (i % 2 ? W - ah2 / 2 - 3 : ah2 / 2 + 3) : np === 2 ? W * (i === 0 ? 0.3 : 0.7) : W * (i + 1) / (np + 1)), ay = H - 8 - row * (ah2 + 4); const hit = vs.shake[a.id] && now < vs.shake[a.id];
      const acting = vs.acting && vs.acting.key === a.id;
      ctx.globalAlpha = (isAlive(a) ? 1 : 0.35) * (hit && Math.floor(now / 60) % 2 ? 0.4 : 1);
      ctx.drawImage(img(pth), 1 * T, (a.st && a.st.guard ? 4 : Math.floor(t * 3) % 2) * T, T, T, ax - ah2 / 2, ay - ah2 - (acting ? 4 : 0), ah2, ah2);
      if (a.guest && ready('Ui/Emote/emote22.png')) { ctx.globalAlpha = 1; ctx.drawImage(img('Ui/Emote/emote22.png'), ax - 6, ay - ah2 - 14); }
      if (acting && ready('Ui/Arrow.png')) { ctx.globalAlpha = 1; ctx.drawImage(img('Ui/Arrow.png'), ax - 6, ay - ah2 - 18 + (Math.floor(now / 200) % 2) * 2); }
      ctx.globalAlpha = 1; a.__x = ax; a.__y = ay - (ah - ah2) / 2; a.__cy = ay - Math.round(ah2 / 2);
    });
    // 効果
    vs.fx = vs.fx.filter(f => now - f.t0 < f.dur);
    for (const f of vs.fx) {
      const k = (now - f.t0) / f.dur; const e = b.enemies.find(q => q.key === f.to) || b.allies.find(q => q.id === f.to);
      const x = e ? (e.__cx || e.__x || W / 2) : W / 2, y = e && e.__cy != null ? e.__cy : H / 2;
      const spec = f.kind === 'fire' ? ['FX/Elemental/Flam/SpriteSheet.png', 25, 30, 8] : f.kind === 'light' ? ['FX/Magic/Spark/SpriteSheet.png', 30, 35, 9] : ['FX/Attack/Cut/SpriteSheet.png', 32, 32, 4];
      if (!ready(spec[0])) continue; const fr = Math.min(spec[3] - 1, Math.floor(k * spec[3]));
      ctx.drawImage(img(spec[0]), fr * spec[1], 0, spec[1], spec[2], Math.round(x - spec[1] * bs / 2), Math.round(y - spec[2] * bs / 2), spec[1] * bs, spec[2] * bs);
    }
    // 数字(ドットの数字)
    vs.floaters = vs.floaters.filter(f => now - f.t0 < 900);
    for (const f of vs.floaters) { const k = (now - f.t0) / 900; this.digits(f.text, f.x, Math.max(1, f.y - 16 - Math.round(k * 10)), f.color, 1); }
  }
}
