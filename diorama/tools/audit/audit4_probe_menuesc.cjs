// 監査第4回: メニューの Esc / B / × / 枠の外のタップ。サブの札(なかま・セーブ)を閉じたあとにメニューが閉じられるか
const { open, D, st } = require('./audit4_common.cjs');
(async () => {
  const mode = process.argv[2] || 'port';
  const { b, page, errs } = await open(mode);
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); await d.waitIdle(); d.auto(false); });
  await page.waitForTimeout(3000);
  const tapBox = async (h) => { const bb = await h.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const L = async () => JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.ui-layer')].map((e) => e.innerText.slice(0, 8).replace(/\s+/g, ' '))));
  const menu = async () => { await tapBox(await page.$('.ui-pad__menu')); await page.waitForTimeout(1500); };
  const item = async (n) => { for (const h of await page.$$('.ui-menu .ui-part')) if ((await h.innerText()).includes(n)) { await tapBox(h); break; } await page.waitForTimeout(2000); };
  await menu(); console.log('1 メニュー', await L()); await page.keyboard.press('Escape'); await page.waitForTimeout(1200); console.log('  Esc →', await L());
  await menu(); await page.keyboard.press('x'); await page.waitForTimeout(1200); console.log('2 メニュー → x(B) →', await L());
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  await menu(); const W = page.viewportSize(); await page.touchscreen.tap(30, W.height - 200); await page.waitForTimeout(1500); console.log('3 メニュー → 枠の外をタップ →', await L());
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
  await menu(); await item('なかま'); const x = await page.$('.ui-layer .ui-close'); if (x) await tapBox(x); await page.waitForTimeout(1500); console.log('4 なかま → × →', await L());
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200); console.log('  Esc →', await L());
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
  await menu(); await item('セーブ'); for (const h of await page.$$('button')) if ((await h.innerText().catch(() => '')).includes('やめる')) { await tapBox(h); break; } await page.waitForTimeout(1500);
  console.log('5 セーブ → やめる →', await L());
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200); console.log('  Esc →', await L());
  await page.touchscreen.tap(30, W.height - 200); await page.waitForTimeout(1500); console.log('  枠の外をタップ →', await L());
  const c = await page.$('.ui-menu .ui-close'); console.log('  メニューに × がある', !!c); if (c) { await tapBox(c); await page.waitForTimeout(1500); console.log('  × →', await L()); }
  await tapBox(await page.$('.ui-pad__menu')).catch(() => {}); await page.waitForTimeout(1500); console.log('  ≡ をもう一度 →', await L());
  console.log('エラー', JSON.stringify(errs.filter((e) => !/GPU stall|GL Driver/.test(e))));
  await b.close();
})();
