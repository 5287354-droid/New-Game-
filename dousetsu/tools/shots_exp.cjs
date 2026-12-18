/* 拡張・段 1 の新しい画面を Pixel 7 で撮る: node tools/shots_exp.cjs → tools/shots/exp_*.png */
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
  const ev = (f, a) => page.evaluate(f, a); const shot = async n => { await wait(250); await page.screenshot({ path: path.join(OUT, `exp_${n}.png`) }); };
  await ev(async () => { const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); g.save.flags.E02 = true; g.save.chapters = { unlocked: 2, cleared: [1] }; g.save.streams.count = 4; const LS = await import('/js/listeners.js'); for (const id of ['haha', 'mayoi', 'migihidari', 'sanpo']) { LS.joinRegular(g, id, { quiet: true }); g.save.listeners[id].I = 30 + (id.length * 7) % 60; } LS.setMods(g.save, ['haha']); window.__ui.renderAll(); });
  await ev(() => { window.__ui.openMenu(); const g = window.__g; const i = g.screen.rows.findIndex(r => r.t === '名簿'); document.querySelectorAll('#screen [data-i]')[i].click(); }); await shot('roster');
  await page.tap('#screen .rtag:not(.off)'); await shot('roster_detail'); await page.tap('#sBack'); await ev(() => window.__g.closeScreen());
  await ev(() => { window.__g.openPlan(); window.__ui.renderAll(); }); await shot('plan');
  await ev(() => { const g = window.__g; const i = g.screen.rows.findIndex(r => /モデレーター/.test(r.t)); document.querySelectorAll('#screen [data-i]')[i].click(); }); await shot('mods'); await page.tap('#sBack');
  await ev(() => { const g = window.__g; g.closeScreen(); g.setMode('OFF'); g.startStream('hajimari:none'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); window.__ui.renderAll(); }); await wait(3000);
  await ev(async () => { const H = await import('/js/happen.js'), g = window.__g; g.live.hp = null; H.fireHappen(g, 'kaisen', { forced: true }); window.__ui.renderAll(); }); await wait(2200); await shot('ticker');
  await ev(async () => { const H = await import('/js/happen.js'), g = window.__g; g.live.hp = null; H.fireHappen(g, 'mama', { forced: true }); window.__ui.renderAll(); }); await wait(2500); await shot('happen');
  await page.tap('#hSkip');
  await ev(async () => { const H = await import('/js/happen.js'), g = window.__g; g.live.hp = null; H.fireHappen(g, 'poll', { forced: true }); window.__ui.renderAll(); }); await wait(2500); await shot('poll'); await page.tap('#hSkip');
  await ev(() => { const g = window.__g, L0 = g.live; for (let i = 0; i < 6; i++) L0.addClip(['crit', 'closewin', 'toreko', 'gold', 'neko', 'mama'][i], 30 + i * 9, { kind: ['crit', 'closewin', 'toreko', 'gold', 'neko', 'mama'][i], name: 'c' + i, V: 20 }); g.settleRes = null; g.closeMenu(); for (let i = 0; i < 40 && !(g.screen && g.screen.type === 'settle'); i++) g.autoDialog(); window.__ui.renderAll(); });
  await wait(3000); await shot('settle'); await page.tap('#sEdit'); await wait(300); await shot('edit');
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
