// 技術美術班 第3回(森の見やすさ R-M8 の残り・ソフビの手ざわり)のスクショと数字
// 使い方: PORT=8106 Q=high TAG=before NODE_PATH=$(npm root -g) node tools/tech/tech3_shots.cjs port|land [forest,forest_mid,battle,towerboss,starters,dex,lineup]
//   森: 画面全体の平均輝度と、マスの種類ごと(光の当たる地面 / 地面の影 / 谷 / 影の橋 / 足もとの輪)の輝度を、
//       マスの中心を画面に投影して 5×5 px で拾って平均する(輝度 = sRGB の Rec.709 重み、0〜255)
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
const PORT = process.env.PORT || '8106', Q = process.env.Q || 'high', TAG = process.env.TAG || 'after';
const mode = process.argv[2] || 'port', only = process.argv[3] || 'forest,forest_mid,battle,dex,lineup';
const has = (k) => only.split(',').includes(k);
const name = (n) => path.join(SHOTS, `tech3_${n}_${mode}_${TAG}.png`);

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = { mode, tag: TAG, q: Q, rows: [] };
  if (has('lineup')) {
    const p = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage();
    await p.goto(`http://localhost:${PORT}/tools/forge_shots/shots.html`);
    await p.waitForFunction(() => window.__shots && window.__shots.ready, null, { timeout: 120000 });
    const r = await p.evaluate(() => window.__shots.lineup({ cell: 220 }));
    fs.writeFileSync(path.join(SHOTS, `tech3_all20_${TAG}.png`), Buffer.from(r.url.split(',')[1], 'base64'));
    console.log('shot all20');
    await p.context().close();
  }
  const ctx = await b.newContext(mode === 'port' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().split('\n')[0]); });
  await page.goto(`http://localhost:${PORT}/index.html?nosw&q=${Q}`);
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 180000 });
  const D = (fn, a) => page.evaluate(fn, a);
  const stats = async (label, wait = 8000) => {
    await page.waitForTimeout(wait);
    let mx = { calls: 0, triangles: 0 };
    for (let i = 0; i < 5; i++) { const r = await D(() => window.__debug.game.R.view ? window.__debug.game.R.view.stats() : window.__debug.status().render); const t = r.total || r; if (t.calls >= (mx.total || mx).calls) mx = r; await page.waitForTimeout(500); }
    const t = mx.total || mx;
    const row = { label, quality: Q, calls: t.calls, triangles: t.triangles, geometries: mx.geometries, textures: mx.textures, programs: mx.programs };
    out.rows.push(row); console.log(JSON.stringify(row));
    return row;
  };
  await page.waitForSelector('.ui-title');
  if (has('starters')) {
    // 最初の3体(監査 R3-L6): 親方の前で3つの台が出たところ
    await D(async (Q) => { const d = window.__debug; localStorage.clear(); d.game.R.setQuality(Q); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); await d.walk([0, 39, 13]); d.auto(false); }, Q);
    D(() => window.__debug.talkTo('master')).catch(() => {});
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(1000);
      const ch = await page.$$('.ui-dlg__choices .ui-sel, .ui-dlg__choices button');
      if (ch.length >= 3) break;
      const vp = page.viewportSize(); await page.touchscreen.tap(vp.width / 2, 80);
    }
    await stats('最初の3体', 12000);
    await page.screenshot({ path: name('starters') }); console.log('shot starters');
    await page.reload(); await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 180000 });
    await page.waitForSelector('.ui-title');
  }
  await D(async (Q) => { const d = window.__debug; localStorage.clear(); d.game.R.setQuality(Q); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); d.skipTo('ending'); d.noEncounter(true); }, Q);

  // 森の輝度
  async function lum(file) {
    const b64 = fs.readFileSync(file).toString('base64');
    return D(async (b64) => {
      const v = window.__debug.game.R.view, S = v.parts, area = S.area;
      const grid = await import('/src/core/grid.js');
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, c.width, c.height).data;
      const Y = (i) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      let all = 0; for (let i = 0; i < px.length; i += 4) all += Y(i);
      const set = grid.shadowSet(area, S.gs);
      const L = area.levels[0], W = L.w;
      const acc = { lit: [0, 0], shade: [0, 0], valley: [0, 0], bridge: [0, 0] };
      const cam = v.cam.camera; cam.updateMatrixWorld();
      const p = new (S.p.pos.constructor)();
      const cnt = { valley: 0, other: 0 };
      for (let z = 0; z < L.d; z++) for (let x = 0; x < W; x++) {
        const t = L.t[z * W + x]; if (t === 'x' || t === 'X') continue;
        const inS = set.has(z * W + x);
        const k = t === 'c' ? (inS ? 'bridge' : 'valley') : (inS ? 'shade' : 'lit');
        p.set(x, S.D.floorY(0, x, z), z).project(cam);
        if (p.z > 1 || Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95) continue;
        const sx = Math.round((p.x * 0.5 + 0.5) * c.width), sy = Math.round((0.5 - p.y * 0.5) * c.height);
        let s = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s += Y(((sy + dy) * c.width + sx + dx) * 4);
        acc[k][0] += s / 25; acc[k][1]++;
        if (t === 'c' && !inS) cnt.valley++; else cnt.other++;
      }
      // 足もとの輪: 主人公の足もとの 0.34 マスの円周 16点
      const pp = S.p.pos; let rs = 0, rn = 0, bg = 0;
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        for (const [r, isRing] of [[0.34, 1], [0.6, 0]]) {
          p.set(pp.x + Math.cos(a) * r, pp.y + 0.01, pp.z + Math.sin(a) * r).project(cam);
          const sx = Math.round((p.x * 0.5 + 0.5) * c.width), sy = Math.round((0.5 - p.y * 0.5) * c.height);
          const y = Y((sy * c.width + sx) * 4); if (isRing) { rs += y; rn++; } else bg += y;
        }
      }
      const r = {}; for (const k in acc) r[k] = acc[k][1] ? +(acc[k][0] / acc[k][1]).toFixed(1) : null;
      r.n = Object.fromEntries(Object.entries(acc).map(([k, a]) => [k, a[1]]));
      r.mean = +(all / (px.length / 4)).toFixed(1);
      r.valleyShare = +(cnt.valley / Math.max(1, cnt.valley + cnt.other)).toFixed(2);
      r.ring = +(rs / rn).toFixed(1); r.ringBg = +(bg / 16).toFixed(1);
      return r;
    }, b64);
  }
  const places = [['forest', null, 'forest'], ['forest', [0, 30, 21], 'forest_mid']];
  for (const [a, at, nm] of places) {
    if (!has(nm)) continue;
    await D(async ([a, at]) => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.goto(a, at ? { at } : {}); await d.waitIdle(); d.auto(false); }, [a, at]);
    const row = await stats(nm, 14000);
    await page.screenshot({ path: name(nm) }); console.log('shot', nm);
    row.lum = await lum(name(nm)); console.log('lum', JSON.stringify(row.lum));
  }
  if (has('battle')) {
    await D(async () => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.goto('forest', {}); await d.waitIdle().catch(() => {}); if (d.state().party.length < 3) { d.addMon('inky', 30); d.addMon('koroishi', 30); } for (const u of d.state().party) d.setLv(u, 30); d.healAll(); d.auto(false); d.battleWith('kageboushi').catch(() => {}); });
    await stats('戦闘 カゲボウシ', 22000);
    await page.screenshot({ path: name('battle') }); console.log('shot battle');
    // 寄り: 画面の中央を 2倍で
    const vp = page.viewportSize();
    const cw = Math.round(vp.width / 2), ch = Math.round(vp.height / 2);
    await page.screenshot({ path: name('battle_zoom'), clip: { x: Math.round(vp.width / 4), y: Math.round(vp.height * (mode === 'port' ? 0.2 : 0.15)), width: cw, height: ch } });
    await D(async () => { const d = window.__debug; d.auto(true, { speed: 8 }); d.winBattle(); for (let i = 0; i < 120 && d.status().scene === 'battle'; i++) await new Promise((r) => setTimeout(r, 500)); await d.waitIdle(60000).catch(() => {}); });
  }
  if (has('towerboss')) {
    // 塔のぬし戦(監査 R3-L1: 縦で卓上ランプの赤い腕が左上を横切った)
    await D(async () => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.goto('tower', {}); await d.waitIdle().catch(() => {}); if (d.state().party.length < 3) { d.addMon('inky', 30); d.addMon('koroishi', 30); } for (const u of d.state().party) d.setLv(u, 50); d.healAll(); d.auto(false); d.battleWith('tokeimori').catch(() => {}); });
    await stats('ぬし戦 トケイモリ', 22000);
    await page.screenshot({ path: name('towerboss') }); console.log('shot towerboss');
    await D(async () => { const d = window.__debug; d.auto(true, { speed: 8 }); d.winBattle(); for (let i = 0; i < 120 && d.status().scene === 'battle'; i++) await new Promise((r) => setTimeout(r, 500)); await d.waitIdle(60000).catch(() => {}); });
  }
  if (has('dex')) {
    await D(() => { const d = window.__debug; d.auto(false); for (const k of ['koroishi', 'nejiko']) { d.state().dex.caught[k] = true; d.state().dex.seen[k] = true; } d.dex(); });
    await page.waitForTimeout(2500);
    const cells = await page.$$('.ui-dexcell.is-caught');
    if (cells[0]) await cells[0].click().catch(() => {});
    await stats('図鑑(小さな3D)', 12000);
    await page.screenshot({ path: name('dex') }); console.log('shot dex');
  }
  fs.writeFileSync(path.join(SHOTS, `tech3_stats_${mode}_${TAG}_${only.replace(/,/g, '+')}.json`), JSON.stringify(out, null, 1));
  console.log('エラー', errs.filter((e) => !/GPU stall/.test(e)).slice(0, 20));
  await b.close();
})();
