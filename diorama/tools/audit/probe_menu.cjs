// 監査: ≡ ボタンをタップしてメニューが開くか、設定の中身(画質3段階・音量5段階)を、縦で確かめる。
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
const D = (p, fn, a) => p.evaluate(fn, a);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto('http://localhost:8130/index.html?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.game.R.setQuality('low'); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.auto(false); });
  const mb = await page.$('.ui-pad__menu'); const box = await mb.boundingBox(); console.log('≡ の位置', box);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(1000);
  console.log('タップのあと layer', (await D(page, () => window.__debug.status())).layer, await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400)));
  await page.screenshot({ path: path.join(SHOTS, 'audit_p_menu2_port.png') });
  if (!(await D(page, () => window.__debug.status())).layer) { await mb.click(); await page.waitForTimeout(800); console.log('click のあと layer', (await D(page, () => window.__debug.status())).layer); }
  const set = await page.$('text=設定'); if (set) { await set.tap(); await page.waitForTimeout(800); await page.screenshot({ path: path.join(SHOTS, 'audit_p_settings_port.png') }); console.log('設定', await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 700))); }
  await b.close();
})();
