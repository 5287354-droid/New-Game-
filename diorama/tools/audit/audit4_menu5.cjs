// 監査第4回: ≡ メニューの5項目(なかま・どうぐ・図鑑・設定・セーブ)を本物のタップで開いて閉じる(縦横)
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit4_menu5.cjs port|land
const { open, D, shot, st } = require('./audit4_common.cjs');
const mode = process.argv[2] || 'port';
(async () => {
  const { b, page, errs } = await open(mode);
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); await d.waitIdle(); d.auto(false); });
  await page.waitForTimeout(3000);
  const tapBox = async (h) => { const bb = await h.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  for (const name of ['なかま', 'どうぐ', '図鑑', '設定', 'セーブ']) {
    await tapBox(await page.$('.ui-pad__menu')); await page.waitForTimeout(2000);
    const items = await page.$$('.ui-menu .ui-part');
    let it = null; for (const h of items) if ((await h.innerText()).includes(name)) { it = h; break; }
    if (!it) { console.log(name, '項目がない'); continue; }
    await tapBox(it); await page.waitForTimeout(3000);
    const layers = await page.evaluate(() => [...document.querySelectorAll('.ui-layer')].map((e) => e.innerText.slice(0, 24).replace(/\s+/g, ' ')));
    await shot(page, `60_menu_${name}`, mode);
    const x = await page.$('.ui-layer .ui-close');
    if (x) await tapBox(x); else await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
    for (let i = 0; i < 3 && (await st(page)).layer; i++) { const x2 = await page.$('.ui-layer .ui-close'); if (x2) await tapBox(x2); else await page.keyboard.press('Escape'); await page.waitForTimeout(1000); }
    console.log(name, '開いた層', JSON.stringify(layers), '× で閉じた', !(await st(page)).layer);
  }
  console.log('エラー', JSON.stringify(errs.filter((e) => !/GPU stall|GL Driver/.test(e))));
  await b.close();
})();
