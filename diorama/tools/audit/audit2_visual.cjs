// 監査第2回: 新しく入った物(タイトルの3D・導入・最初の3体・作業台・図鑑/配合の3D)を、本物のタップで縦横に見る
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit2_visual.cjs port|land
const { open, D, shot, st, text } = require('./audit2_common.cjs');
const mode = process.argv[2] || 'port';
(async () => {
  const { b, page, errs } = await open(mode);
  const W = page.viewportSize();
  await D(page, () => localStorage.clear());
  await page.reload(); await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 180000 });
  await page.waitForSelector('.ui-title'); await page.waitForTimeout(15000);
  await shot(page, '01_title', mode);
  await page.tap('.ui-title .ui-sel >> nth=0');
  await page.waitForSelector('.ui-name'); await page.waitForTimeout(800); await shot(page, '02_name', mode);
  await page.tap('.ui-name button.ui-btn--ink');
  // 導入: 画面の上の方(会話の枠の外)をタップして進むか
  const intro = [];
  for (let i = 0; i < 25; i++) {
    await page.waitForTimeout(1200);
    const s = await st(page);
    const t = await page.evaluate(() => (document.querySelector('.ui-dlg__text')?.innerText || ''));
    if (t && intro[intro.length - 1] !== t) intro.push(t);
    if (i === 2) await shot(page, '03_intro', mode);
    if (!s.layer && s.flow === 0 && i > 3) break;
    await page.touchscreen.tap(W.width / 2, 80);
  }
  console.log('導入の文', JSON.stringify(intro));
  await shot(page, '04_home', mode);
  // 親方まで歩いて(デバッグの walk)、最初の3体
  await D(page, async () => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.walk([0, 39, 13]); d.auto(false); });
  D(page, () => window.__debug.talkTo('master')).catch(() => {});
  let starterShot = false;
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(1200);
    const ch = await page.$$('.ui-dlg__choices .ui-sel, .ui-dlg__choices button');
    if (ch.length >= 3) { await page.waitForTimeout(12000); await shot(page, '05_starters', mode); starterShot = true; break; }
    await page.touchscreen.tap(W.width / 2, 80);
  }
  console.log('最初の3体の選択肢', starterShot);
  if (starterShot) { const ch = await page.$$('.ui-dlg__choices .ui-sel, .ui-dlg__choices button'); const bb = await ch[1].boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); }
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); const s = await st(page); if (!s.layer && s.flow === 0) break; await page.touchscreen.tap(W.width / 2, 80); }
  console.log('選んだあと', JSON.stringify((await st(page)).party));
  // ≡ をタップ → メニュー
  const menu = await page.$('.ui-pad__menu');
  if (menu) { const bb = await menu.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(1500); await shot(page, '06_menu', mode); console.log('メニュー', (await st(page)).layer, (await text(page)).slice(0, 200)); }
  // 図鑑(メニューから本物のタップで)
  const dexBtn = await page.$('text=図鑑');
  if (dexBtn) { await dexBtn.tap(); await page.waitForTimeout(2500); const it = await page.$$('.ui-dex [data-id], .ui-dex__item, .ui-dex li'); console.log('図鑑の項目', it.length);
    if (it.length) { await it[0].tap().catch(() => {}); }
    await page.waitForTimeout(12000); await shot(page, '07_dex', mode);
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(800); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  for (let i = 0; i < 5; i++) { const s = await st(page); if (!s.layer) break; await page.keyboard.press('Escape'); await page.waitForTimeout(600); }
  // 作業台
  D(page, () => window.__debug.workbench()).catch(() => {});
  await page.waitForTimeout(20000); await shot(page, '08_workbench', mode);
  // 箱を本物のタップで: 画面を格子に区切ってタップし、場面が変わったら止める
  let picked = null;
  outer: for (let gy = 0.25; gy < 0.95; gy += 0.08) for (let gx = 0.1; gx < 0.95; gx += 0.1) {
    await page.touchscreen.tap(W.width * gx, W.height * gy); await page.waitForTimeout(400);
    const s = await st(page); if (s.scene !== 'workbench') { picked = [gx.toFixed(2), gy.toFixed(2), s.area]; break outer; }
  }
  console.log('作業台の箱をタップ', JSON.stringify(picked));
  await page.waitForTimeout(3000);
  console.log('エラー', JSON.stringify(errs.slice(0, 20)), errs.length);
  await b.close();
})();
