// マニュアル用の画面写真(2.0): node shots.cjs <出力> <marcheフォルダ>
const { chromium } = require('playwright'); const { spawn } = require('child_process');
const OUT = process.argv[2]; const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8793'], { cwd: process.argv[3], stdio: 'ignore' }); await sleep(800);
  const BASE = 'http://localhost:8793/'; const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', serviceWorkers: 'block' });
  await ctx.route(/open-meteo/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ daily: { time: ['2026-12-05'], weather_code: [1], temperature_2m_max: [14], temperature_2m_min: [6], precipitation_sum: [0] }, results: [] }) }));
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  const shot = async (n, full) => { await sleep(600); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: !!full }); console.log('shot', n); };
  await p.goto(BASE); await p.getByRole('button', { name: 'サンプルデータで試す' }).click();
  await p.waitForSelector('text=直近の利益', { timeout: 60000 }); await shot('03-home');
  const ids = await p.evaluate(async () => { const { db } = await import('./app/db.js'); const ev = db.all('events'); const planned = ev.filter(e => e.status === 'planned').sort((a,b)=>a.date<b.date?-1:1)[0]; const closed = ev.filter(e => e.status === 'closed' && !e.sample_cancel).sort((a,b)=>a.date<b.date?1:-1)[0]; return { planned: planned.id, closed: closed.id }; });
  await p.goto(BASE + '#/event/' + ids.planned); await sleep(3000); await shot('06-plan', true);
  await p.evaluate(async id => { const m = await import('./app/model.js'); const { db } = await import('./app/db.js'); await m.startEvent(id); const ls = db.all('lines').filter(l => l.eventId === id && l.planned > 0); await m.markSoldOut(id, ls[0].productId, { at: new Date(Date.now() - 3600e3).toISOString() }); await m.markSoldOut(id, ls[2].productId, {}); await m.addAsk(id, ls[0].productId); await m.addAsk(id, ls[0].productId); }, ids.planned);
  await p.goto('about:blank'); await p.goto(BASE + '#/sell/' + ids.planned); await sleep(800);
  const close = p.getByRole('button', { name: '閉じる' }); if (await close.count()) await close.first().click();
  await shot('08-today');
  await p.goto('about:blank'); await p.goto(BASE + '#/close/' + ids.planned); await sleep(800);
  const inputs = p.locator('input[aria-label="残った数"]'); const n = await inputs.count();
  for (let i = 0; i < n; i++) { if (!(await inputs.nth(i).inputValue())) await inputs.nth(i).fill(String((i * 3) % 5)); }
  await shot('11-close', true);
  await p.goto('about:blank'); await p.goto(BASE + '#/event/' + ids.closed); await shot('12-result', true);
  await p.goto(BASE + '#/analysis'); await sleep(300); await p.getByRole('button', { name: '商品', exact: true }).first().click().catch(()=>{}); await shot('14-analysis', true);
  await p.goto(BASE + '#/catalog/products'); await shot('15-catalog');
  await browser.close(); srv.kill();
})();
