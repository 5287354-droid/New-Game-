/* 第4章のスクショ(Pixel 7): node tools/shots_ch4.cjs → tools/shots/ch2_*.png */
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
  const ev = (f, a) => page.evaluate(f, a); const shot = async (n, ms = 450) => { await wait(ms); await page.screenshot({ path: path.join(OUT, `ch4_${n}.png`) }); console.log('shot', n); };
  const flush = () => ev(() => { const g = window.__g; for (let j = 0; j < 30 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  await ev(() => {
    const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); const sv = g.save;
    Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E19: true, E20: true, E51: true, E57: true, E58: true, E59: true, E60: true });
    sv.bossDown = true; sv.bossesDown = { doutou: true, utsuranai: true }; sv.chapters = { unlocked: 4, cleared: [1, 2, 3] }; sv.streams.count = 6; sv.sub = 400; g.syncFloor(); g.healAll();
    sv.ch4 = { ingr: { natsume: 2, sumitsu: 1, ganen: 2, tougarashi: 1, shinkirou: 1, kinoko: 3 } };
    sv.pos = { map: 'sunadokei', x: 25, y: 31, dir: 'up' }; g.setScreen(null); g.setMode('OFF'); window.__ui.syncMode && window.__ui.syncMode(); window.__ui.renderAll();
  });
  await shot('town');
  await ev(() => { const g = window.__g; g.save.pos = { map: 'sunaumi', x: 26, y: 47, dir: 'up' }; g.startStream('sunaumi:main'); }); await flush();
  await ev(() => { const g = window.__g; g.save.pos = { map: 'sunaumi', x: 22, y: 14, dir: 'up' }; g.live.clock = 10; }); await shot('sunaumi', 900);
  await ev(() => { const g = window.__g; g.save.pos = { map: 'sunaumi', x: 26, y: 40, dir: 'up' }; g.live.clock = 105; g.walk('down'); }); await shot('storm', 1200);
  await ev(() => { const g = window.__g; g.cur().hooks.streamEnd(g, g.live); g.live = null; g.setScreen(null); g.setMode('OFF'); g.save.pos = { map: 'iseki_ue', x: 4, y: 21, dir: 'right' }; g.startStream('iseki:ue'); }); await flush();
  await ev(() => { const g = window.__g, r = g._race; g.save.pos = { map: 'iseki_ue', x: 7, y: 14, dir: 'up' }; g.live.clock = 20; g.walk('up'); r.kira = 40; r.jin.m4 = 'kira'; r.sigma = 0.42; window.__ui.renderAll(); }); await flush(); await shot('share', 900);
  await ev(() => { const g = window.__g, r = g._race; g.save.pos = { map: 'iseki_ue', x: 19, y: 11, dir: 'up' }; r.kira = r.d.m2 + r.c.m2 - 4; g.walk('up'); for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); }); await shot('clash', 500);
  await ev(() => { const g = window.__g; g.screen.onFight(); }); await shot('battle', 1500);
  await ev(() => { const g = window.__g; g.battle = null; g.setScreen(null); g.setMode('LIVE_FIELD'); g.live.type = { id: 'cook' }; g.cur().hooks.breakEnter(g, g.live); const s = g.screen; s.add('natsume'); s.add('sumitsu'); s.add('ganen'); window.__ui.renderAll(); }); await shot('cook', 600);
  await ev(() => { const g = window.__g; g.screen.decide(); window.__ui.renderAll(); }); await shot('cookdone', 400);
  await ev(() => { const g = window.__g; g.setScreen(null); g.cur().hooks.streamEnd(g, g.live); g.live = null; g.setMode('OFF'); g.save.flags.E63 = true; g.save.pos = { map: 'iseki_oku', x: 30, y: 3, dir: 'down' }; g.startStream('iseki:oku'); }); await flush();
  await ev(() => { const g = window.__g; g.save.pos = { map: 'iseki_oku', x: 31, y: 13, dir: 'down' }; window.__ui.renderAll(); }); await shot('oku', 900);
  // ボス戦(砂の大蛇・キラがゲスト・ガルドが仲間)と、回線落ちの札
  await page.evaluate(async () => {
    const g = window.__g, CR = await import('/js/crew.js'), { MAPS } = await import('/js/maps.js'); CR.joinCrew(g, 'gard', { quiet: true });
    const sl = CR.slotsOf(g.save); if (!sl.on.includes('gard')) CR.placeCrew(g.save, 'gard', 'on', sl.on.length - 1); g.initParty(false); g.healAll(); g.save.pair['gard+yu'] = 40;
    const sym = MAPS.iseki_oku.symbols.find(q => q.id === 'ok.boss'); g.save.pos = { map: 'iseki_oku', x: 31, y: 49, dir: 'down' }; g.cur().hooks.bossBump(g, sym, g.live); g.startBattle(sym);
    for (let j = 0; j < 30 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll();
  }); await shot('boss', 1500);
  await page.evaluate(() => { const g = window.__g, b = g.battle; b.enemies[0].hp = Math.floor(b.enemies[0].maxHp * 0.39); for (const a of b.alive('ally')) g.battleSubmit(a.id, { cmd: 'guard' }); g.battleRun(); window.__ui.renderAll(); }); await shot('garudo', 1500);
  console.log(errs.length ? 'pageerror: ' + errs.join(' | ') : 'no pageerror'); await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
