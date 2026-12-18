/* 拡張・段 3 配信デスクの画面を Pixel 7 で撮る: node tools/shots_desk.cjs → tools/shots/collab_*.png */
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' }); const page = await ctx.newPage();

  await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.__ready); await page.evaluate(() => localStorage.clear());
  await page.tap('#tNew'); await wait(200);
  const ev = (f, a) => page.evaluate(f, a); const shot = async n => { await wait(300); await page.screenshot({ path: path.join(OUT, `desk_${n}.png`) }); };
  await ev(() => { const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); g.save.flags.E02 = true; g.save.chapters = { unlocked: 3, cleared: [1, 2] }; g.save.devices = { mic: true, ring: true, alarm: true, hpmon: true, soundproof: true, win2: true, speaker: true, vote: true, drone: true };
    g.save.desk = { w: 4, h: 2, placed: [], presets: [null, null, null] }; g.openPlan(); window.__ui.renderAll(); });
  await shot('plan');
  await ev(() => { const g = window.__g; const i = g.screen.rows.findIndex(r => /^デスク/.test(r.t)); document.querySelectorAll('#screen [data-i]')[i].click(); }); await shot('empty');
  await page.tap('.dchip[data-d="mic"]'); await shot('select');
  await page.tap('.dc[data-x="0"][data-y="0"]'); await page.tap('.dchip[data-d="soundproof"]'); await page.tap('.dc[data-x="0"][data-y="1"]'); await shot('syn1');
  await page.tap('.dchip[data-d="win2"]'); await page.tap('.dc[data-x="2"][data-y="0"]'); await page.tap('.dchip[data-d="speaker"]'); await page.tap('.dc[data-x="3"][data-y="1"]'); await shot('placed');
  await page.tap('#dAuto'); await shot('auto');
  await page.tap('#dSave'); await shot('saved');
  await ev(() => { const g = window.__g; g.save.chapters.cleared = [1, 2, 3]; g.save.desk.w = 4; g.save.desk.h = 3; window.__ui.renderScreen(); }); await shot('grid4x3');
  await browser.close(); server.close();
})().catch(e => { console.error(e.message || e); process.exit(1); });
