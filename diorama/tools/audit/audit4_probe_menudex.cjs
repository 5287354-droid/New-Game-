// 監査第4回 R3-H1 の再現: ≡ → A-3 図鑑 で図鑑が開かない(キーボードでも)。何の層が残るかを見る
const { open, D, st } = require('./audit4_common.cjs');
(async () => {
  const { b, page, errs } = await open('land');
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); await d.waitIdle(); d.auto(false); });
  await page.waitForTimeout(2000);
  console.log('はじめ', JSON.stringify(await st(page)).slice(0, 160));
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  console.log('Esc → メニュー', !!(await page.$('.ui-menu')));
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
  console.log('カーソル', await page.$eval('.ui-menu .is-cur', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '?'));
  await page.keyboard.press('Enter'); await page.waitForTimeout(4000);
  const s = await st(page);
  console.log('Enter のあと 図鑑', !!(await page.$('.ui-dex')), 'メニュー', !!(await page.$('.ui-menu')), 'layer', s.layer, 'flow', s.flow, 'scene', s.scene);
  console.log('ui-layer の数', await page.evaluate(() => document.querySelectorAll('.ui-layer').length), await page.evaluate(() => [...document.querySelectorAll('.ui-layer')].map((e) => e.className + ':' + e.innerText.slice(0, 30).replace(/\s+/g, ' '))));
  await page.waitForTimeout(3000);
  console.log('3秒後 layer', (await st(page)).layer, 'flow', (await st(page)).flow);
  // 歩けるか
  const p0 = (await st(page)).pos; await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(1000);
  console.log('左へ歩く', JSON.stringify(p0), '→', JSON.stringify((await st(page)).pos));
  console.log('エラー', JSON.stringify(errs.filter((e) => !/GPU stall|GL Driver/.test(e))));
  await b.close();
})();
