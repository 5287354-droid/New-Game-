// 監査: 自動モードを一度も使わずに、縦のタッチで ≡ と ⟳ と A が効くか。
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const D = (p, fn, a) => p.evaluate(fn, a);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto('http://localhost:8130/index.html?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await D(page, () => { localStorage.clear(); window.__debug.game.R.setQuality('low'); });
  await page.waitForSelector('.ui-title'); await page.tap('.ui-title .ui-sel >> nth=0');
  await page.waitForSelector('.ui-name'); await page.tap('.ui-name button.ui-btn--ink');
  for (let i = 0; i < 15; i++) { await page.waitForTimeout(500); const st = await D(page, () => window.__debug.status()); if (!st.layer && st.flow === 0 && i > 2) break; await page.touchscreen.tap(195, 776); }
  const tapCenter = async (sel) => { const bb = await (await page.$(sel)).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(900); };
  console.log('はじめ', JSON.stringify(await D(page, () => window.__debug.status())).slice(0, 200));
  console.log('pad class', await page.$eval('.ui-pad', (e) => e.className));
  await page.evaluate(() => { window.__mlog = []; new MutationObserver((ms) => { for (const m of ms) { for (const n of m.addedNodes) if (n.nodeType === 1) window.__mlog.push('+' + n.className); for (const n of m.removedNodes) if (n.nodeType === 1) window.__mlog.push('-' + n.className); } }).observe(document.body, { childList: true, subtree: true }); for (const t of ['pointerdown', 'pointerup', 'click', 'touchend']) document.addEventListener(t, (e) => window.__mlog.push(t + ':' + (e.target.className || e.target.tagName)), true); });
  await tapCenter('.ui-pad__menu');
  console.log('出来事', JSON.stringify(await page.evaluate(() => window.__mlog)).slice(0, 1500));
  console.log('≡ をタップ → layer', (await D(page, () => window.__debug.status())).layer);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  const cam = () => D(page, () => { const c = window.__debug.game.R; return JSON.stringify(c.camInfo?.() || null); });
  const shot0 = await page.screenshot(); await tapCenter('.ui-pad__rr'); const shot1 = await page.screenshot();
  console.log('⟳ をタップ → 画面が変わった', !shot0.equals(shot1));
  await b.close();
})();
