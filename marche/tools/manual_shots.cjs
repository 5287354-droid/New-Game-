// マニュアル用の画面写真を撮る: node marche/tools/manual_shots.cjs <出力フォルダ> marche
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const OUT = process.argv[2];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8791'], { cwd: process.argv[3], stdio: 'ignore' });
  await sleep(800);
  const BASE = 'http://localhost:8791/';
  const browser = await chromium.launch();
  const mk = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', serviceWorkers: 'block', ...opts });
    await ctx.route(/open-meteo/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ daily: { time: ['2026-12-05'], weather_code: [1], temperature_2m_max: [14], temperature_2m_min: [6], precipitation_sum: [0] }, results: [{ name: '盛岡', latitude: 39.7, longitude: 141.15, admin1: '岩手県' }] }) }));
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); return p;
  };
  const shot = async (p, n, full) => { await sleep(500); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: !!full }); console.log('shot', n); };
  // iPhone の入口
  let p = await mk({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await p.goto(BASE); await shot(p, '01-gate');
  // ようこそ
  p = await mk(); await p.goto(BASE); await shot(p, '02-welcome', true);
  await p.getByRole('button', { name: 'サンプルデータで試す' }).click();
  await p.waitForSelector('text=直近の利益', { timeout: 60000 });
  await shot(p, '03-home', true);
  await p.goto(BASE + '#/events'); await shot(p, '04-events');
  await p.goto(BASE + '#/events/new'); await shot(p, '05-event-new');
  const ids = await p.evaluate(async () => { const { db } = await import('./app/db.js'); const ev = db.all('events'); const t = new Date().toISOString().slice(0,10); const planned = ev.filter(e => e.status === 'planned').sort((a,b)=>a.date<b.date?-1:1)[0]; const closed = ev.filter(e => e.status === 'closed').sort((a,b)=>a.date<b.date?1:-1)[0]; return { planned: planned && planned.id, closed: closed && closed.id }; });
  console.log(ids);
  await p.goto(BASE + '#/event/' + ids.planned); await shot(p, '06-plan', true);
  await p.evaluate(async id => { const m = await import('./app/model.js'); await m.startEvent(id, { cashStart: 10000 }); }, ids.planned);
  await p.goto(BASE + '#/sell/' + ids.planned); await sleep(800);
  await shot(p, '07-sell-start');
  // つり銭の画面が出ていれば進める
  const cs = p.getByRole('button', { name: /始める|販売を始める|この金額で/ });
  if (await cs.count()) { await cs.first().click(); await sleep(500); }
  const tiles = p.locator('.tile');
  for (let i = 0; i < 3; i++) { await tiles.nth(i % 2).click(); await sleep(150); }
  await shot(p, '08-sell');
  const cl = p.getByRole('button', { name: 'キャッシュレス' }); if (await cl.count()) { await cl.first().click(); await tiles.nth(2).click(); await sleep(300); await shot(p, '09-sell-cashless'); }
  const cart = p.getByRole('button', { name: 'まとめ会計' }); if (await cart.count()) { await sleep(21000); await cart.first().click(); await sleep(300); for (let i = 0; i < 3; i++) await tiles.nth(i).click(); await shot(p, '10-sell-cart'); await p.getByRole('button', { name: '会計へ' }).click(); await sleep(400); await shot(p, '10b-checkout'); }
  await p.goto('about:blank'); await p.goto(BASE + '#/close/' + ids.planned); await sleep(800); await shot(p, '11-close', true);
  await p.goto('about:blank'); await p.goto(BASE + '#/event/' + ids.closed); await shot(p, '12-result', true);
  await p.goto(BASE + '#/analysis'); await shot(p, '13-analysis');
  await p.getByRole('button', { name: '季節', exact: true }).first().click().catch(()=>{}); await sleep(200);
  await p.getByRole('button', { name: '商品', exact: true }).first().click().catch(()=>{});
  await shot(p, '14-analysis-full', true);
  await p.goto(BASE + '#/catalog/products'); await shot(p, '15-products');
  await p.goto(BASE + '#/settings'); await shot(p, '16-settings', true);
  await browser.close(); srv.kill();
})();
