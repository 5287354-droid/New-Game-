// 監査第2回: カメラの前をふさぐ物(H3)と縦のカメラ(M4)。⟳ を本物のタップで4回、各エリアの入口と端で撮る
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit2_cam.cjs port|land
const { open, D, shot, st } = require('./audit2_common.cjs');
const mode = process.argv[2] || 'port';
(async () => {
  const { b, page, errs } = await open(mode);
  await D(page, async () => {
    const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master');
    d.skipTo('ending'); d.noEncounter(true);
  });
  const places = [['village', [0, 6, 5], 'home'], ['village', [0, 39, 13], 'workshop'], ['tsumiki', null, 'tsumiki'], ['forest', [0, 30, 21], 'forest'], ['tower', [5, 12, 11], 'tower6']];
  for (const [a, at, name] of places) {
    await D(page, async ([a, at]) => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.goto(a, at ? { at } : {}); await d.waitIdle(); d.auto(false); }, [a, at]);
    await page.waitForTimeout(8000);
    for (let r = 0; r < 4; r++) {
      await shot(page, `30_cam_${name}_r${r}`, mode);
      const rr = await page.$('.ui-pad__rr'); if (!rr) { console.log('⟳ がない'); break; }
      const bb = await rr.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(9000);
    }
  }
  console.log('エラー', errs.filter((e) => !/GPU stall/.test(e)).slice(0, 20));
  await b.close();
})();
