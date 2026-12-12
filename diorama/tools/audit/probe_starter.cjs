// 監査: 最初の1体を選ぶ場面(縦)と、宿屋・お店の画面をスクショ。自動モードなしで会話を送る。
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
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.game.R.setQuality('low'); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); await d.walk([0, 39, 13]); d.auto(false); });
  D(page, () => window.__debug.talkTo('master')).catch(() => {});
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(700);
    const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    if (/ネジコ/.test(t) && /インキー/.test(t)) { await page.screenshot({ path: path.join(SHOTS, 'audit_p_starter_port.png') }); console.log('選ぶ画面', t.slice(0, 400)); break; }
    await page.keyboard.press('z');
  }
  await b.close();
})();
