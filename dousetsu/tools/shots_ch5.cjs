/* 第5章のスクショ(Pixel 7): node tools/shots_ch5.cjs → tools/shots/ch5_*.png(町・塔の帯(丑三つ)・案内板・寝落ち・25F・50F・75F) */
const path = require('path'), fs = require('fs'), http = require('http'); const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.__ready); await page.evaluate(() => localStorage.clear());
  await page.tap('#tNew'); await wait(200);
  const ev = (f, a) => page.evaluate(f, a); const shot = async (n, ms = 450) => { await wait(ms); await page.screenshot({ path: path.join(OUT, `ch5_${n}.png`) }); console.log('shot', n); };
  const flush = () => ev(() => { const g = window.__g; for (let j = 0; j < 30 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  await ev(() => {
    const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); const sv = g.save;
    Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E19: true, E20: true, E51: true, E57: true, E58: true, E59: true, E60: true, E69: true, E70: true, E72: true, E73: true, E74: true });
    sv.bossDown = true; sv.bossesDown = { doutou: true, utsuranai: true, orochi: true }; sv.chapters = { unlocked: 5, cleared: [1, 2, 3, 4] }; sv.streams.count = 9; sv.sub = 800; g.syncFloor(); g.healAll();
    sv.ch5.relay = 70; sv.ch5.best = 70;
    sv.pos = { map: 'yofuke', x: 27, y: 14, dir: 'up' }; g.setScreen(null); g.setMode('OFF'); window.__ui.syncMode && window.__ui.syncMode(); window.__ui.renderAll();
  });
  await shot('town');
  await ev(() => { const g = window.__g; g._planStart = 2; g.save.pos = { map: 'tou_1f', x: 11, y: 15, dir: 'up' }; g.startStream('tou:ake'); }); await flush();
  await ev(() => { const g = window.__g; g.live.sleep = 74; g.live.clock = 40; g.advClock(1); window.__ui.renderAll(); }); await shot('band_ushi', 900);
  await ev(() => { const g = window.__g, M = window.__M5 = g.M(); g.save.pos = { map: M.id, x: M.up.x, y: M.up.y + 1, dir: 'up' }; g.walk('up'); window.__ui.renderAll(); }); await shot('board', 600);
  await ev(() => { const g = window.__g; g.closeScreen(); g.live.sleep = 99.9; g.advClock(30); window.__ui.renderAll(); }); await shot('neochi', 500);
  await ev(() => { const g = window.__g; g.closeScreen(); g.live.sleep = 20; g.cur().hooks.thing(g, { type: 'wait' }); g.closeScreen(); g.save.pos = { map: 'tou_25', x: 30, y: 44, dir: 'up' }; window.__ui.renderAll(); }); await shot('t25', 900);
  await ev(() => { const g = window.__g; g.save.pos = { map: 'tou_25', x: 30, y: 15, dir: 'up' }; g._tower.hands = { L: 0, S: 3 }; window.__ui.renderAll(); }); await shot('t25_hands', 900);
  await ev(() => { const g = window.__g; g.save.ch5.moon = 3; g.save.pos = { map: 'tou_50', x: 30, y: 24, dir: 'up' }; window.__ui.renderAll(); }); await shot('t50', 900);
  await ev(() => { const g = window.__g; g._tower.layer = 1; g.save.pos = { map: 'tou_75', x: 30, y: 20, dir: 'up' }; g.live.sleep = 62; window.__ui.renderAll(); }); await shot('t75_dream', 900);
  await ev(() => { const g = window.__g; g._tower.layer = 0; g.live.sleep = 80; const { MAPS } = window.__maps || {}; void MAPS; g.save.pos = { map: 'tou_75', x: 30, y: 30, dir: 'up' }; g.walk('up'); window.__ui.renderAll(); }); await shot('t75_sleepy', 900);
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); await browser.close(); server.close(); if (errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
