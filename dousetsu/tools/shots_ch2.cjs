/* 第2章のスクショ(Pixel 7): node tools/shots_ch2.cjs → tools/shots/ch2_*.png */
const path = require('path'), fs = require('fs'), http = require('http'); const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.__ready); await page.evaluate(() => localStorage.clear());
  await page.tap('#tNew'); await wait(200);
  const ev = (f, a) => page.evaluate(f, a); const shot = async (n, ms = 450) => { await wait(ms); await page.screenshot({ path: path.join(OUT, `ch2_${n}.png`) }); console.log('shot', n); };
  const flush = () => ev(() => { const g = window.__g; for (let j = 0; j < 30 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  await ev(async () => {
    const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); const sv = g.save;
    Object.assign(sv.flags, { E02: true, E03: true, E04: true, E05: true, E08: true, E12: true, E13: true, E15: true, E16: true, E18: true, E19: true, E20: true, E20b: true, odaiFirst: true, tutBattle: true, reachedForest: true });
    sv.bossDown = true; sv.bossesDown = { doutou: true }; sv.chapters = { unlocked: 2, cleared: [1] }; sv.streams.count = 2; sv.sub = 140; sv.coins = 300; sv.items = { yakusou: 3 };
    sv.regulars.migihidari = { on: true }; sv.regulars.odaijin = { on: true }; sv.regulars.yakin = { on: true }; g.syncFloor(); g.healAll();
    window.__tt = await import('/js/data/ch2/totsu.js'); window.__maps = (await import('/js/maps.js')).MAPS; window.__bot = await import('/tools/test/bot.mjs'); window.__c2 = await import('/tools/test/ch2bot.mjs');
    sv.pos = { map: 'kitsunezaka', x: 23, y: 33, dir: 'up' }; g.setScreen(null); g.setMode('OFF'); window.__ui.syncMode && window.__ui.syncMode(); window.__ui.renderAll();
  });
  await shot('town');
  await ev(() => { const g = window.__g; g.save.pos = { map: 'mayoi_mae', x: 29, y: 47, dir: 'up' }; g.startStream('mayoi:mid'); }); await flush();
  await ev(() => { const g = window.__g; g.save.pos = { map: 'mayoi_mae', x: 29, y: 40, dir: 'up' }; }); await flush(); await shot('forest', 2500);
  await ev(() => { const g = window.__g; g.autoDialog(); window.__tt.summon(g, window.__tt.makeCard(g, 'bake', { claim: 'ouen' })); window.__ui.renderAll(); }); await shot('totsu_card');
  await ev(() => { const g = window.__g; g.setScreen(null); g.actors = []; window.__ui.renderAll(); });
  await ev(() => { const g = window.__g; window.__c2.closeStream(g, () => true); g.save.flags.E27 = true; g.save.flags.E29 = true; const M = window.__maps.mayoi_oku; const [k] = Object.entries(M.warps).find(([, w]) => w.lost && w.lost.room === 0 && w.lost.side === 'N'); const [x, y] = k.split(',').map(Number);
    g.save.pos = { map: 'mayoi_oku', x, y: y + 1, dir: 'up' }; g.startStream('mayoi:boss'); for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  const up = page.locator('.pad [data-d="up"]'); for (let i = 0; i < 3; i++) { await up.dispatchEvent('pointerdown', { pointerId: 7 }); await wait(350); await up.dispatchEvent('pointerup', { pointerId: 7 }); await wait(200); await flush(); }
  await ev(() => { const g = window.__g; g.live.ext.glow = 1; window.__ui.renderAll(); }); await shot('lost', 2500);
  await ev(() => { const g = window.__g; g.save.flags.E31 = true; g.save.party.push && !g.save.party.some(p => p.id === 'mira') && void 0; g.save.pos = { map: 'mayoi_oku', x: 30, y: 8, dir: 'up' }; const boss = window.__maps.mayoi_oku.symbols.find(s => s.id === 'o.boss'); g.save.pos = { map: 'mayoi_oku', x: boss.x, y: boss.y + 1, dir: 'up' }; g.startBattle(boss); for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  await wait(1500); await ev(() => { const g = window.__g; for (let j = 0; j < 12 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); }); await shot('boss');
  console.log(errs.length ? 'pageerror: ' + errs.join(' | ') : 'no pageerror'); await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
