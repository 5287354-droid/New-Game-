/* Playwright で dousetsu/index.html を縦画面(390x844)で開き、画面のスクショを tools/shots/ に保存する。
 * 使い方: node dousetsu/tools/shots.cjs   (静的サーバーを自前で立てる。playwright install はしない) */
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.md': 'text/plain' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => errors.push('[pageerror] ' + e.message));
  page.on('requestfailed', r => errors.push('[requestfailed] ' + r.url().slice(-80)));
  const shot = async (n, ms = 300) => { await wait(ms); await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const ev = (fn, a) => page.evaluate(fn, a);
  const SIZES = [[375, 667], [430, 932], [1280, 800]];
  const sizes = async label => { for (const [w, h] of SIZES) { await page.setViewportSize({ width: w, height: h }); await wait(350); await shot(`s${w}x${h}_${label}`, 100); } await page.setViewportSize({ width: 390, height: 844 }); await wait(350); };
  await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.__ready); await wait(500);
  await ev(() => localStorage.clear());
  await wait(1800); await shot('01_title'); await sizes('title');
  await page.click('#tNew'); await wait(300);
  await shot('02_off_home_dialog');
  // 以降は内部の入口を呼ぶ(ボット)
  await ev(async () => {
    const bot = await import('/tools/test/bot.mjs'); window.__bot = bot; const g = window.__g; g.__tick = () => {};
    g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg();
  });
  await shot('03_off_home');
  await ev(async () => { const b = window.__bot, g = window.__g; const onBusy = () => { g.autoDialog(); return !g.busy(); };
    b.goAdjacent(g, 'office', 5, 3, onBusy); g.save.pos.dir = 'up'; g.interact(); g.autoDialog(); window.__ui.renderAll(); });
  await shot('04_off_office');
  await ev(async () => { const b = window.__bot, g = window.__g; const onBusy = () => { g.autoDialog(); return !g.busy(); };
    b.goAdjacent(g, 'yuhome', 4, 2, onBusy); g.interact(); g.screen.rows[0].cb(); window.__ui.renderAll(); });
  await shot('05_plan');
  await ev(() => { const g = window.__g; g.screen.rows[0].cb(); g.autoDialog(); window.__ui.syncMode(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  await shot('06_live_start');
  // 村を歩き、スポットを取る
  await ev(async () => { const b = window.__bot, g = window.__g; const onBusy = () => { g.autoDialog(); return !g.busy(); };
    b.goTo(g, 'hajimari', 49, 9, onBusy, () => true); g.autoDialog();
    for (let i = 0; i < 6; i++) { g.tickFeed(1.1); }
    window.__ui.renderAll(); window.__ui.renderDlg(); });
  await shot('07_live_field_tower'); await sizes('field');
  // 戦闘:ゲートのスライム
  await ev(async () => { const b = window.__bot, g = window.__g; const onBusy = () => { g.autoDialog(); return !g.busy(); };
    const sym = g.activeSymbols('hajimari').find(s => s.id === 'v.gate');
    b.goAdjacent(g, 'hajimari', sym.x, sym.y, onBusy, () => true); g.save.pos.dir = 'right'; g.walk('right');
    window.__ui.renderAll(); });
  await wait(1600);
  await ev(() => { window.__g.tickFeed(1.2); window.__g.tickFeed(1.2); });
  await wait(500); await shot('08_battle_command'); await sizes('battle');
  // お題を受ける(タップ)
  const hasOdai = await ev(() => { const g = window.__g; const it = g.feed.items.find(i => i.kind === 'odai'); return !!it; });
  console.log('odai candidate on screen:', hasOdai);
  if (hasOdai) { await page.locator('#feed li.k-odai').first().dispatchEvent('pointerdown'); await wait(300); await shot('09_battle_odai_accepted'); }
  // コマンドを実際にタップ:たたかう → 戦闘を進める
  await page.locator('#ctl [data-c="attack"]').first().dispatchEvent('pointerdown'); await wait(200);
  await shot('10_battle_ally2');
  await page.locator('#ctl [data-c="guard"]').first().dispatchEvent('pointerdown'); await wait(900);
  await shot('11_battle_anim', 100);
  // 戦闘をボットで終わらせる → 精算
  await ev(async () => { const b = window.__bot, g = window.__g; for (let k = 0; k < 40 && g.battle; k++) { b.fightBattle(g, { style: 'good' }); g.autoDialog(); } window.__ui.vs.showing = false; window.__ui.animating = false; window.__ui.renderAll(); });
  await shot('12_after_battle');
  await ev(async () => { const g = window.__g; g.closeMenu(); window.__ui.renderDlg(); });
  await shot('13_closing_choice');
  await ev(() => { const g = window.__g; g.advance(0); window.__ui.syncMode(); window.__ui.renderAll(); });
  await shot('14_settle', 600);
  await ev(() => { const el = document.getElementById('screen'); el.scrollTop = 600; }); await shot('15_settle_clips', 300);
  fs.writeFileSync(path.join(OUT, 'errors.txt'), errors.join('\n') || '(エラーなし)');
  console.log('errors:', errors.length); if (errors.length) console.log(errors.slice(0, 10).join('\n'));
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
