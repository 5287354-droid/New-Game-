// 監査: 負けて宿屋で目覚めたあとに、何かの窓が閉じずに止まるか(通しプレイで waitIdle が止まらなかった件)を再現する。
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const D = (p, fn, a) => p.evaluate(fn, a);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8130/index.html?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await D(page, async () => {
    const d = window.__debug; localStorage.clear(); d.game.R.setQuality('low'); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle();
    d.choices([2]); await d.talkTo('master'); await d.talkTo('chief');
    d.choices([1]); await d.walk([0, 23, 38]).catch(() => 0); await d.waitIdle();
  });
  console.log('in', JSON.stringify(await D(page, () => window.__debug.status())).slice(0, 300));
  const r = await D(page, async () => { const d = window.__debug; const out = await d.battleWith([{ sp: 'koroishi', lv: 9 }, { sp: 'watabou', lv: 9 }, { sp: 'nejiko', lv: 9 }]); try { await d.waitIdle(20000); } catch (e) { return { out, stuck: e.message }; } return { out, st: d.status() }; });
  console.log('負け', JSON.stringify(r).slice(0, 600));
  await page.screenshot({ path: '/tmp/audit_lose1.png' });
  const r2 = await D(page, async () => { const d = window.__debug; try { await d.talkTo('chief'); } catch (e) { return 'stuck ' + e.message.slice(0, 300); } return d.status(); });
  console.log('村長', JSON.stringify(r2).slice(0, 500));
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/audit_lose2.png' });
  console.log('layers', await page.evaluate(() => [...document.querySelectorAll('[class*="ui-"]')].filter((e) => e.offsetParent).map((e) => e.className).slice(0, 30).join(' / ')));
  console.log('text', await page.evaluate(() => document.body.innerText.slice(0, 400)));
  console.log('log', JSON.stringify(await D(page, () => window.__debug.log().slice(-15))));
  console.log('errors', errs);
  await b.close();
})();
