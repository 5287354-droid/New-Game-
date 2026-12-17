// 描画(ブラウザ専用)。タイルは 16px、整数倍で拡大、補間なし。コードで描くのは HP 帯・数字など配信画面の UI だけ。
import { img, ready } from './assets.js';
import { ATLAS, TILE, AUTO, SHEETS } from './data/atlas.js';
import { G, DIRV } from './maps.js';
import { ENEMIES } from './params.js';

const T = 16;
const DIRCOL = { down: 0, up: 1, left: 2, right: 3 };
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const spritePath = s => `Actor/${s}/SpriteSheet.png`;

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
  bake(M) {
    const key = M.id; if (this.baked[key] && this.baked[key].ok) return this.baked[key].c;
    const c = document.createElement('canvas'); c.width = M.w * T; c.height = M.h * T; const x2 = c.getContext('2d'); x2.imageSmoothingEnabled = false;
    const sh = n => img(SHEETS[n]); let ok = true;
    for (const k of Object.keys(SHEETS)) if (!ready(SHEETS[k])) ok = false;
    const put = (sn, tx, ty, dx, dy, w = 1, h = 1) => x2.drawImage(sh(sn), tx * T, ty * T, w * T, h * T, dx * T, dy * T, w * T, h * T);
    const isPath = t => t === G.PATH || t === G.PLANK, isWater = t => t === G.WATER || t === G.PLANK || t === G.FALL;
    for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
      const t = M.g[M.i(x, y)];
      switch (t) {
        case G.GRASS: { const r = hash(x, y); const n = r < 0.78 ? 'grass' : r < 0.86 ? 'grass2' : r < 0.93 ? 'grass3' : r < 0.97 ? 'grass4' : 'grass5'; const [s0, a, b] = TILE[n]; put(s0, a, b, x, y); break; }
        case G.PATH: { const [a, b] = autoPick(M, x, y, isPath, AUTO.path); put('floor', a, b, x, y); break; }
        case G.WATER: case G.FALL: { const [a, b] = autoPick(M, x, y, isWater, AUTO.water); put('water', a, b, x, y); break; }
        case G.PLANK: { const [a, b] = autoPick(M, x, y, isWater, AUTO.water); put('water', a, b, x, y); const [s0, pa, pb] = TILE.plank; put(s0, pa, pb, x, y); break; }
        case G.IFLOOR: { const [s0, a, b] = TILE.iwood; put(s0, a, b, x, y); break; }
        case G.IWALL: { const [s0, a, b] = TILE.iwall; put(s0, a, b, x, y); break; }
        case G.MAT: { const [s0, a, b] = TILE.iwood; put(s0, a, b, x, y); const [s1, c1, d1] = TILE.imat; put(s1, c1, d1, x, y); break; }
      }
    }
    for (const d of M.decals) { const [sn, sx, sy, w, h] = ATLAS[d.n]; put(sn, sx, sy, d.x, d.y - h + 1, w, h); }
    this.baked[key] = { c, ok }; return c;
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
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, this.W, this.H);
    const mw = M.w * T, mh = M.h * T;
    const pxw = a.px * T + 8, pyh = a.py * T + 8;
    let cx = Math.round(pxw - this.W / 2), cy = Math.round(pyh - this.H / 2);
    cx = mw <= this.W ? -Math.round((this.W - mw) / 2) : Math.max(0, Math.min(mw - this.W, cx));
    cy = mh <= this.H ? -Math.round((this.H - mh) / 2) : Math.max(0, Math.min(mh - this.H, cy));
    ctx.save(); ctx.translate(-cx, -cy);
    const ground = this.bake(M); ctx.drawImage(ground, 0, 0);
    const list = [];
    const t = now / 1000;
    for (const o of M.objs) list.push({ y: o.y * T + T, draw: () => this.blit(ATLAS[o.n][0], ATLAS[o.n][1], ATLAS[o.n][2], o.w, o.h, o.x * T, (o.y - o.h + 1) * T) });
    for (const an of M.anim) if (an.kind === 'fall') list.push({ y: (an.y + an.h) * T + 1, draw: () => this.drawFall(an, t) });
    for (const th of Object.values(M.things)) {
      if (g.isGone(M, th.x, th.y)) continue;
      if (th.partOf) continue;
      const spr = th.spr, d = th.decal;
      if (d) { const [sn, sx, sy] = ATLAS[d]; list.push({ y: th.y * T, draw: () => this.blit(sn, sx, sy, 1, 1, th.x * T, th.y * T) }); }
      if (!spr) continue;
      const [sn, sx, sy, w, h] = ATLAS[spr];
      const ox = w === 3 ? th.x - 1 : th.x;
      if (g.save.ransacked[M.id] && g.save.ransacked[M.id].includes(th.id) && (th.type === 'tansu')) { list.push({ y: th.y * T + T, draw: () => { ctx.globalAlpha = 0.65; this.blit(sn, sx, sy, w, h, ox * T, (th.y - h + 1) * T); ctx.globalAlpha = 1; } }); continue; }
      list.push({ y: th.y * T + T, draw: () => this.blit(sn, sx, sy, w, h, ox * T, (th.y - h + 1) * T) });
    }
    for (const n of M.npcs) list.push({ y: n.y * T + T, draw: () => this.drawChar(n.sprite, n.dir, n.x * T, n.y * T, 0) });
    const syms = g.activeSymbols(M.id);
    for (const s of syms) list.push({ y: s.y * T + T, draw: () => this.drawSymbol(s, t) });
    list.push({ y: a.py * T + T + 0.5, draw: () => this.drawChar('Character/Boy', g.save.pos.dir, a.px * T, a.py * T, a.moving ? (a.step % 4) : 0) });
    list.sort((p, q) => p.y - q.y); for (const it of list) it.draw();
    // 撮れ高スポットの目じるし
    if (g.live) {
      const got = g.spotsGot(); const em = img('Ui/Emote/emote21.png');
      for (const sp of M.spots) if (!got.includes(sp.id) && sp.mode !== 'symbol') { const bob = Math.round(Math.sin(t * 4 + sp.x) * 1.5); if (ready('Ui/Emote/emote21.png')) ctx.drawImage(em, sp.x * T + 1, sp.y * T - 14 + bob); }
    }
    // 小屋・出入り口のしるし(出口)
    for (const k of Object.keys(M.warps)) { const w = M.warps[k]; if (M.theme === 'interior' && ready('Ui/Emote/emote23.png')) { const [x, y] = k.split(',').map(Number); ctx.drawImage(img('Ui/Emote/emote23.png'), x * T + 1, y * T - 10 + Math.round(Math.sin(t * 3) * 1)); } void w; }
    ctx.restore();
    if (g.live && g.live.night) { ctx.fillStyle = 'rgba(6,12,48,0.34)'; ctx.fillRect(0, 0, this.W, this.H); }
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
    const [dir, file, fw, fh, n] = d.sprite;
    const p = `Actor/${dir}/${file}`; if (!ready(p)) return;
    const im = img(p);
    if (d.boss) { const k = Math.floor(t * 4) % n; this.ctx.drawImage(im, k * fw, 0, fw, fh, Math.round(s.x * T + 8 - fw / 2), Math.round(s.y * T + T - fh), fw, fh); return; }
    const col = Math.floor(t * 3 + s.x) % 2; this.ctx.drawImage(im, col * T, 0, T, T, s.x * T, s.y * T, T, T);
    if (s.rare && ready('Ui/Emote/emote22.png')) this.ctx.drawImage(img('Ui/Emote/emote22.png'), s.x * T + 1, s.y * T - 11);
  }

  // ---- タイトル(配信の待機画面) ----
  drawTitle(cv, now) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, t = now / 1000; const old = this.ctx; this.ctx = ctx; ctx.imageSmoothingEnabled = false;
    const gi = img(SHEETS.floor);
    if (ready(SHEETS.floor)) for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
      const r = hash(x / T, y / T), n = r < 0.8 ? [0, 12] : r < 0.9 ? [1, 12] : [2, 12];
      const path = y >= 64 && y < 80; const [tx, ty] = path ? [1, 8] : n; ctx.drawImage(gi, tx * T, ty * T, T, T, x, y, T, T);
    }
    const o = (n, x, y) => { const [sn, sx, sy, w, h] = ATLAS[n]; this.blit(sn, sx, sy, w, h, x, y - h * T + T); };
    o('tower', 118, 56); o('houseA', 4, 44); o('tree', 70, 38); o('pine', 150, 30); o('bush1', 62, 62); o('flowerR', 100, 60); o('flowerY', 40, 90);
    const ph = (t * 14) % (W + 60) - 30;
    const ch = (sp, col, x, y, fr) => { const p = spritePath(sp); if (ready(p)) ctx.drawImage(img(p), col * T, fr * T, T, T, Math.round(x), Math.round(y), 32, 32); };
    const fr = Math.floor(t * 5) % 4;
    ch('Character/Spirit', 3, ph - 30, 56 + Math.round(Math.sin(t * 6) * 1), fr);
    ch('Character/Boy', 3, ph, 54, fr);
    const sl = 'Actor/Monster/Slime3/Slime3.png'; if (ready(sl)) { const bob = Math.round(Math.sin(t * 5) * 1.5); ctx.drawImage(img(sl), (Math.floor(t * 3) % 2) * T, 0, T, T, 128, 66 + bob, 32, 32); }
    // 黒い帯(上下)と走査線のかわりの暗幕
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, 0, W, H);
    this.ctx = old;
  }
  // ---- 戦闘 ----
  drawBattle(g, vs, now) {
    const ctx = this.ctx, b = g.battle || vs.last; if (!b) return;
    const W = this.W, H = this.H; ctx.imageSmoothingEnabled = false;
    // 背景:草地 + 木の帯
    const gi = img(SHEETS.floor);
    if (ready(SHEETS.floor)) { for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) { const r = hash(x / T, y / T); const n = r < 0.8 ? [0, 12] : r < 0.9 ? [1, 12] : [2, 12]; ctx.drawImage(gi, n[0] * T, n[1] * T, T, T, x, y, T, T); } }
    const map = g.save.pos.map; const trees = map === 'uramori' ? ['pine', 'pine', 'tree'] : ['tree', 'tree', 'pine'];
    ctx.fillStyle = map === 'uramori' ? '#2c5a35' : '#3d7a3e'; ctx.fillRect(0, 0, W, Math.floor(H * 0.2));
    for (let x = -8, i = 0; x < W; x += 28, i++) { const [sn, sx, sy, w, h] = ATLAS[trees[i % 3]]; this.blit(sn, sx, sy, w, h, x, Math.floor(H * 0.2) - 28); }
    const alive = b.enemies;
    const n = alive.length;
    const t = now / 1000;
    alive.forEach((e, i) => {
      if (!e.alive && !vs.dying.has(e.key)) return;
      const d = e.data, [dir, file, fw, fh, fn] = d.sprite;
      const p = `Actor/${dir}/${file}`; if (!ready(p)) return; const im = img(p);
      let sc = d.boss ? 2 : n === 1 ? d.scale : n === 2 ? 4 : 3;
      if (e.id === 'samune' && e.toreko) sc = 2;
      sc = Math.max(1, Math.min(sc, (H * 0.4) / (d.boss ? fh : T)));
      if (!d.boss) sc = Math.max(1, Math.floor(sc));
      const cx = Math.round(W * (i + 1) / (n + 1)), base = Math.round(H * 0.52);
      const shake = vs.shake[e.key] && now < vs.shake[e.key] ? Math.round(Math.sin(now / 30) * 3) : 0;
      const fade = !e.alive ? Math.max(0, 1 - (now - (vs.dying.get(e.key) || now)) / 500) : 1;
      ctx.globalAlpha = fade;
      if (e.asleep) ctx.globalAlpha = fade * 0.8;
      if (d.boss) { const k = Math.floor(t * 4) % fn; ctx.drawImage(im, k * fw, 0, fw, fh, cx - Math.round(fw * sc / 2) + shake, base - fh * sc + 10, fw * sc, fh * sc); }
      else if (e.id === 'mugon' && e.split) {
        for (let j = 0; j < 99; j++) { const gx = (j % 11) * 14, gy = Math.floor(j / 11) * 9; ctx.drawImage(im, (Math.floor(t * 3 + j) % 2) * T, 0, T, T, cx - 77 + gx + shake, base - 78 + gy, 12, 12); }
      } else { const k = Math.floor(t * 3 + i) % 2; const bob = e.asleep ? 0 : Math.round(Math.sin(t * 5 + i) * 1.5); const sz = T * sc; ctx.drawImage(im, k * T, 0, T, T, cx - sz / 2 + shake, base - sz + bob, sz, sz); }
      ctx.globalAlpha = 1;
      if (e.alive) {
        const bw = 44, bx = cx - bw / 2, by = base + 6;
        ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6); ctx.fillStyle = '#444'; ctx.fillRect(bx, by, bw, 4);
        ctx.fillStyle = e.hp / e.maxHp > 0.5 ? '#e8e8e8' : e.hp / e.maxHp > 0.25 ? '#ffd35c' : '#ff4a4a'; ctx.fillRect(bx, by, Math.max(1, Math.round(bw * e.hp / e.maxHp)), 4);
        if (e.asleep) { ctx.fillStyle = '#9fd3ff'; ctx.font = 'bold 10px sans-serif'; ctx.fillText('zzz', cx + 12, base - T * sc + 8); }
      }
      e.__cx = cx; e.__base = base;
    });
    if (b.boss && b.absorbed > 0) { const e = alive[0]; ctx.fillStyle = '#ff4a4a'; ctx.font = 'bold 16px "Barlow Condensed", Arial Narrow, sans-serif'; ctx.fillText('取りこみ ' + Math.floor(b.absorbed), (e.__cx || W / 2) - 36, 24); }
    // 味方
    const allies = b.allies;
    allies.forEach((a, i) => {
      const pth = a.id === 'yu' ? spritePath('Character/Boy') : spritePath('Character/Spirit'); if (!ready(pth)) return;
      const ax = Math.round(W * (i === 0 ? 0.3 : 0.7)), ay = Math.round(H * 0.8);
      const hit = vs.shake[a.id] && now < vs.shake[a.id];
      if (hit && Math.floor(now / 60) % 2) return;
      ctx.globalAlpha = a.alive ? 1 : 0.35;
      const az = Math.max(24, Math.min(48, Math.floor(H * 0.3 / 8) * 8)); ctx.drawImage(img(pth), 1 * T, (a.st && a.st.guard ? 4 : Math.floor(t * 3) % 2) * T, T, T, ax - az / 2, ay - az, az, az);
      ctx.globalAlpha = 1;
      a.__x = ax; a.__y = ay;
    });
    // 効果
    vs.fx = vs.fx.filter(f => now - f.t0 < f.dur);
    for (const f of vs.fx) {
      const k = (now - f.t0) / f.dur; const e = b.enemies.find(q => q.key === f.to) || b.allies.find(q => q.id === f.to);
      const x = e ? (e.__cx || e.__x || W / 2) : W / 2, y = e ? ((e.__base ? e.__base - 36 : e.__y - 24) || H / 2) : H / 2;
      const spec = f.kind === 'fire' ? ['FX/Elemental/Flam/SpriteSheet.png', 25, 30, 8, 3] : f.kind === 'light' ? ['FX/Magic/Spark/SpriteSheet.png', 30, 35, 9, 3] : ['FX/Attack/Cut/SpriteSheet.png', 32, 32, 4, 3];
      if (!ready(spec[0])) continue; const fr = Math.min(spec[3] - 1, Math.floor(k * spec[3]));
      ctx.drawImage(img(spec[0]), fr * spec[1], 0, spec[1], spec[2], x - spec[1] * spec[4] / 2, y - spec[2] * spec[4] / 2, spec[1] * spec[4], spec[2] * spec[4]);
    }
    // 弾幕
    for (const d of g.feed.flying) { const k = (g.feed.t - d.born) / 2; ctx.font = 'bold 20px "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; const x = W - k * (W + 160); ctx.strokeText(d.text, x, 60 + (d.born * 13 % 5) * 14); ctx.fillText(d.text, x, 60 + (d.born * 13 % 5) * 14); }
    // 数字
    vs.floaters = vs.floaters.filter(f => now - f.t0 < 900);
    for (const f of vs.floaters) {
      const k = (now - f.t0) / 900; ctx.font = `bold ${f.crit ? 22 : 16}px "Barlow Condensed", "Arial Narrow", sans-serif`; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
      ctx.fillStyle = f.color; const tx = f.x - 10, ty = f.y - k * 24; ctx.strokeText(f.text, tx, ty); ctx.fillText(f.text, tx, ty);
    }
    if (g.battle && g.battle.boss === false && false) void 0;
  }
}
