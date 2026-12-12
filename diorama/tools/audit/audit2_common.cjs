// 監査第2回の共通: ブラウザを開く・スクショ・会話を送る
const path = require('path');
const { chromium } = require('playwright');
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
const PORT = process.env.PORT || '8132';
const Q = process.env.Q || 'low';
async function open(mode) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const port = mode === 'port';
  const ctx = await b.newContext(port ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().split('\n')[0]); });
  await page.goto(`http://localhost:${PORT}/index.html?nosw&q=${Q}`);
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 180000 });
  return { b, page, errs, mode };
}
const D = (p, fn, a) => p.evaluate(fn, a);
async function shot(page, name, mode) { const f = path.join(SHOTS, `audit2_${name}_${mode}.png`); await page.screenshot({ path: f }); console.log('shot', path.basename(f)); return f; }
const st = (page) => D(page, () => window.__debug.status());
const text = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
module.exports = { open, D, shot, st, text, SHOTS };
