// 監査第3回: ≡ → A-3 図鑑 を本物のタップで開けるか(縦横)。図鑑のセルをタップ → 3D。Esc で閉じるか
const { open, D, shot, st } = require('./audit3_common.cjs');
const mode = process.argv[2] || 'port';
(async () => {
  const { b, page, errs } = await open(mode);
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); await d.waitIdle(); d.auto(false); });
  await page.waitForTimeout(3000);
  const tapBox = async (h) => { const bb = await h.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  await tapBox(await page.$('.ui-pad__menu')); await page.waitForTimeout(2000);
  console.log('メニュー', !!(await page.$('.ui-menu')));
  const items = await page.$$('.ui-menu .ui-part, .ui-menu button');
  let dexItem = null; for (const h of items) { if ((await h.innerText()).includes('図鑑')) { dexItem = h; break; } }
  console.log('図鑑の項目', !!dexItem);
  if (dexItem) await tapBox(dexItem);
  await page.waitForTimeout(4000);
  console.log('図鑑が開いた', !!(await page.$('.ui-dex')), 'セル', (await page.$$('.ui-dexcell')).length, '済', (await page.$$('.ui-dexcell.is-caught')).length);
  const c = await page.$('.ui-dexcell.is-caught'); if (c) await tapBox(c);
  await page.waitForTimeout(15000); await shot(page, '09_menu_dex', mode);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  console.log('Esc のあと 図鑑', !!(await page.$('.ui-dex')), 'layer', (await st(page)).layer);
  console.log('エラー', JSON.stringify(errs.filter((e) => !/GPU stall|GL Driver/.test(e))));
  await b.close();
})();
