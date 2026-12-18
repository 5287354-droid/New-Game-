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
  const ev = (f, a) => page.evaluate(f, a); const shot = async (n, ms = 450) => { await wait(ms); await page.screenshot({ path: path.join(OUT, `ch3_${n}.png`) }); console.log('shot', n); };
  const flush = () => ev(() => { const g = window.__g; for (let j = 0; j < 30 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  await ev(() => {
    const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); const sv = g.save;
    Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E19: true, E20: true });
    sv.bossDown = true; sv.bossesDown = { doutou: true }; sv.chapters = { unlocked: 3, cleared: [1, 2] }; sv.streams.count = 4; sv.sub = 200; g.syncFloor(); g.healAll();
    sv.pos = { map: 'kurogane', x: 22, y: 12, dir: 'up' }; g.setScreen(null); g.setMode('OFF'); window.__ui.syncMode && window.__ui.syncMode(); window.__ui.renderAll();
  });
  await shot('town');
  await ev(() => { const g = window.__g; g.save.pos = { map: 'haikou_ue', x: 26, y: 47, dir: 'up' }; g.startStream('haikou:ue'); }); await flush();
  await ev(() => { const g = window.__g; g.save.pos = { map: 'haikou_ue', x: 26, y: 40, dir: 'up' }; g.save.lantern.on = true; }); await flush(); await shot('dark', 2000);
  // 信用度:名札のタップ。コメントに ✓ ✗ が積まれる
  await ev(async () => {
    const g = window.__g, S = await import('./js/data/ch3/story.js'); void S; const sv = g.save; sv.regulars.migihidari = { on: true }; sv.trust.migihidari = { h: 5, m: 0, rec: '✓✓✓✓✓' };
    g.save.pos = { map: 'haikou_ue', x: 26, y: 38, dir: 'up' };
    const a = g.feed.say({ kind: 'zatsu', name: 'みぎひだり', color: '#ffd35c', text: 'みぎ', shown: 'みぎ', life: 30, callout: true, who: 'migihidari', mark: '✓' });
    g.feed.say({ kind: 'zatsu', name: 'ぬくぬく', text: 'すぐうしろ!なんかいる', shown: 'すぐうしろ!なんかいる', life: 30, callout: true, who: 'g:ぬくぬく', mark: '✗' });
    g.feed.say({ kind: 'zatsu', name: 'かこもん', color: '#d9a066', text: 'さっきの『うしろ』、ぬくぬくさん外れ。記録しておきます', shown: 'x', life: 30 });
    g.tapComment(a.id); window.__ui.renderAll();
  }); await shot('trust', 300);
  // イベント:E40
  await ev(async () => { const g = window.__g, S = await import('./js/data/ch3/story.js'); S.eventE40(g); window.__ui.renderDlg(); }); await shot('event', 300); await flush();
  // ボス:映らない女(方角の札)
  await ev(async () => { const g = window.__g; g.live = null; g.setScreen(null); g.setMode('OFF'); g.save.regulars.nanashi = { on: true }; g.save.pos = { map: 'haikou_shita', x: 33, y: 6, dir: 'up' }; g.startStream('haikou:shita'); }); await flush();
  console.log(await ev(() => { const g = window.__g; g.save.pos = { map: 'haikou_shita', x: 33, y: 6, dir: 'up' }; const r = g.walk('up'); return JSON.stringify(r) + g.mode + JSON.stringify(g.save.pos) + (g.live && g.live.key) + (g.dlg ? 'dlg' : ''); })); await flush(); console.log(await ev(() => { const g = window.__g; const r = g.walk('up'); return JSON.stringify(r) + g.mode + (g.dlg ? 'dlg' : '') + (g.screen ? g.screen.type : ''); })); await flush(); await wait(500); await flush();
  await ev(() => { const g = window.__g; if (g.battle) { console.log('mode', g.mode, !!g.battle); g.battle.flash(1); window.__ui.renderAll(); } }); await shot('boss', 900);
  console.log(errs.length ? 'pageerror: ' + errs.join(' | ') : 'no pageerror'); await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
