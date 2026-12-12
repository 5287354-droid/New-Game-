// 監査第2回: エンディングの演出(鐘・光の線・ちぎれた橋・次の箱)を、自動なしで会話をタップで送りながら撮る
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit2_ending.cjs port|land
const { open, D, shot, st, text } = require('./audit2_common.cjs');
const mode = process.argv[2] || 'land';
(async () => {
  const { b, page, errs } = await open(mode);
  const W = page.viewportSize();
  await D(page, async () => {
    const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master');
    d.skipTo('ending'); d.noEncounter(true);
    await d.goto('tower', { at: [5, 12, 11] }); await d.waitIdle(); d.auto(false);
  });
  D(page, () => window.__debug.game.flowRun(() => window.__debug.game.endingFlow())).catch(() => {});
  const seen = [];
  let n = 0;
  for (let i = 0; i < 70; i++) {
    await page.waitForTimeout(2500);
    const t = await page.evaluate(() => (document.querySelector('.ui-dlg__text')?.innerText || document.querySelector('.ui-banner, .ui-fx-banner')?.innerText || ''));
    if (t && seen[seen.length - 1] !== t) { seen.push(t); await page.waitForTimeout(5000); await shot(page, `20_ending_${String(++n).padStart(2, '0')}`, mode); }
    if (await page.$('.ui-dex')) { await page.waitForTimeout(3000); await shot(page, '21_ending_dex', mode); const c = await page.$('.ui-dex .ui-close'); if (c) await c.tap(); }
    const ch = await page.$$('.ui-dlg__choices .ui-sel');
    if (ch.length) { await shot(page, '22_ending_save', mode); await ch[1].tap(); }
    const s = await st(page);
    if (!s.layer && s.flow === 0 && i > 3) break;
    await page.touchscreen.tap(W.width / 2, Math.min(80, W.height * 0.2));
  }
  console.log('エンディングの文', JSON.stringify(seen));
  console.log('おわり', JSON.stringify(await st(page)).slice(0, 200));
  console.log('エラー', errs.filter((e) => !/GPU stall/.test(e)).slice(0, 20));
  await b.close();
})();
