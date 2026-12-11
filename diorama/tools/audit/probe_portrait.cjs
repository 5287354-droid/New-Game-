// 監査: 縦 390×844 で、手で触る操作を確かめる(タップで話す・A ボタン・メニュー・設定・2本指でひねる・ドラッグで傾ける)。
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
const D = (p, fn, a) => p.evaluate(fn, a);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8130/index.html?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await D(page, () => { localStorage.clear(); window.__debug.game.R.setQuality('low'); });
  await page.waitForSelector('.ui-title');
  await page.tap('.ui-title .ui-sel >> nth=0');
  await page.waitForSelector('.ui-name');
  await page.screenshot({ path: path.join(SHOTS, 'audit_p_name_port.png') });
  await page.tap('.ui-name button.ui-btn--ink');
  // 最初の会話を手で送る(タップ)
  const lines = [];
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(600);
    const t = await page.evaluate(() => { const e = document.querySelector('.ui-dlg, .ui-dialog, [class*="dlg"]'); return e ? e.innerText.replace(/\s+/g, ' ').slice(0, 120) : null; });
    if (i === 1) await page.screenshot({ path: path.join(SHOTS, 'audit_p_dialog_port.png') });
    if (!t) break;
    lines.push(t);
    if (i === 0) { await page.touchscreen.tap(195, 400); await page.waitForTimeout(500); const t2 = await page.evaluate(() => { const e = document.querySelector('.ui-dlg, .ui-dialog, [class*="dlg"]'); return e ? e.innerText.slice(0, 30) : null; }); console.log('画面の上の方をタップしたあと:', t2); }
    const box = await page.evaluate(() => { const e = document.querySelector('.ui-dlg, .ui-dialog, [class*="dlg"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.top, r.bottom]; });
    if (i === 0) console.log('会話の枠', box);
    if (box) await page.touchscreen.tap(box[0], box[1]);
  }
  console.log('最初の会話', lines.length, JSON.stringify(lines.slice(0, 12)));
  const st = await D(page, () => window.__debug.status());
  console.log('status', st.area, st.pos, st.flow, st.layer, st.flags);
  await page.screenshot({ path: path.join(SHOTS, 'audit_p_after_intro_port.png') });
  // 文字の大きさ
  console.log('fonts', await page.evaluate(() => { const out = {}; for (const e of document.querySelectorAll('body *')) { if (!e.offsetParent || !e.childNodes.length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const fs = parseFloat(getComputedStyle(e).fontSize); out[fs] = (out[fs] || 0) + 1; } return out; }));
  // 2本指でひねる(CDP)
  const cdp = await ctx.newCDPSession(page);
  const cam0 = await D(page, () => JSON.stringify(window.__debug.game.R.camState?.() || null));
  const cx = 195, cy = 420, r = 80;
  const pts = (a) => [{ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: 0 }, { x: cx - r * Math.cos(a), y: cy - r * Math.sin(a), id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(0) });
  for (let k = 1; k <= 12; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(k * 0.13) }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(SHOTS, 'audit_p_twist_port.png') });
  // ドラッグで傾ける(1本指で地面をなでる)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: 400 }] });
  for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 100 + k * 15, y: 400 }] }); await page.waitForTimeout(30); }
  await page.screenshot({ path: path.join(SHOTS, 'audit_p_drag_port.png') });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const st2 = await D(page, () => window.__debug.status());
  console.log('drag で歩いたか', st.pos, '→', st2.pos);
  // ⟳ ボタン
  await page.tap('button[aria-label="カメラを右に回す"]'); await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(SHOTS, 'audit_p_rot_port.png') });
  // メニュー → 設定
  await page.tap('.ui-pad__menu'); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, 'audit_p_menu_port.png') });
  console.log('menu', await page.evaluate(() => document.querySelector('.ui-menu')?.innerText.replace(/\s+/g, ' ').slice(0, 300)));
  const setBtn = await page.$('text=設定');
  if (setBtn) { await setBtn.tap(); await page.waitForTimeout(800); await page.screenshot({ path: path.join(SHOTS, 'audit_p_settings_port.png') }); console.log('settings', await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 600))); }
  console.log('errors', errs);
  await b.close();
})();
