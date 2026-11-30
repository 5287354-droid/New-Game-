// マニュアル用の画面写真(3.0): node shots.cjs <出力> <marcheフォルダ>
const { chromium } = require('playwright'); const { spawn } = require('child_process');
const OUT = process.argv[2]; const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8794'], { cwd: process.argv[3], stdio: 'ignore' }); await sleep(800);
  const B = 'http://localhost:8794/'; const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', serviceWorkers: 'block' });
  await ctx.route(/open-meteo/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ daily: { time: ['2026-12-05'], weather_code: [1], temperature_2m_max: [14], temperature_2m_min: [6], precipitation_sum: [0] }, results: [] }) }));
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  const go = async h => { await p.goto('about:blank'); await p.goto(B + h); await sleep(1500); };
  const shot = async (n, full) => { await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: !!full }); console.log('shot', n); };
  await p.goto(B); await p.getByRole('button', { name: 'サンプルデータで試す' }).click();
  await sleep(6000);
  const ids = await p.evaluate(async () => { const { db } = await import('./app/db.js'); const ev = db.all('events'); const planned = ev.filter(e => e.status === 'planned').sort((a,b)=>a.date<b.date?-1:1)[0]; const closed = ev.filter(e => e.status === 'closed' && e.review).sort((a,b)=>a.date<b.date?1:-1)[0] || ev.filter(e => e.status === 'closed').sort((a,b)=>a.date<b.date?1:-1)[0]; const ppl = db.all('people')[0]; return { planned: planned.id, closed: closed.id, person: ppl && ppl.id }; });
  console.log(JSON.stringify(ids));
  await go('#/home'); await shot('01-home');
  await go('#/events'); await shot('02-events', true);
  await go('#/event/' + ids.planned); await shot('03-event', true);
  await go('#/prep'); await shot('04-prep', true);
  await go('#/sell/' + ids.planned); const c = p.getByRole('button', { name: '閉じる' }); if (await c.count()) await c.first().click(); await shot('05-today');
  await go('#/close/' + ids.planned); await shot('06-record', true);
  await go('#/event/' + ids.closed); await shot('07-closed', true);
  await go('#/analysis'); await shot('08-analysis', true);
  await go('#/catalog'); await shot('09-catalog', true);
  await go('#/people'); await shot('10-people', true);
  if (ids.person) { await go('#/person/' + ids.person); await shot('11-person', true); }
  await go('#/people/words'); await shot('12-words', true);
  await go('#/settings'); await shot('13-settings', true);
  await browser.close(); srv.kill();
})();
