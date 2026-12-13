// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit4_probe_savesheet.cjs port [Esc の回数]
// 監査第4回: ≡ → セーブ の確認の札を、Esc・B・やめる・枠の外のタップで閉じられるか(縦)
const { open, D, st } = require('./audit4_common.cjs');
(async () => {
  const { b, page, errs } = await open(process.argv[2] || 'port');
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); await d.waitIdle(); d.auto(false); });
  await page.waitForTimeout(3000);
  const tapBox = async (h) => { const bb = await h.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const L = () => page.evaluate(() => [...document.querySelectorAll('.ui-layer')].map((e) => e.innerText.slice(0, 12).replace(/\s+/g, ' ')));
  const openSave = async () => { await tapBox(await page.$('.ui-pad__menu')); await page.waitForTimeout(1500); for (const h of await page.$$('.ui-menu .ui-part')) if ((await h.innerText()).includes('セーブ')) { await tapBox(h); break; } await page.waitForTimeout(2000); };
  await openSave(); console.log('開いた', JSON.stringify(await L()));
  const NE = +(process.argv[3] || 3); for (let i = 0; i < NE; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(1200); console.log('Esc', i + 1, JSON.stringify(await L()), 'layer', (await st(page)).layer, 'flow', (await st(page)).flow); }
  // やめる
  for (const h of await page.$$('button')) if ((await h.innerText().catch(() => '')).includes('やめる')) { await tapBox(h); break; }
  await page.waitForTimeout(1500); console.log('やめる', JSON.stringify(await L()), 'layer', (await st(page)).layer);
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(1200); }
  console.log('さらに Esc ×2', JSON.stringify(await L()), 'layer', (await st(page)).layer);
  await page.touchscreen.tap(30, page.viewportSize().height - 200); await page.waitForTimeout(1500); console.log('枠の外をタップ', JSON.stringify(await L()));
  const p0 = (await st(page)).pos; await page.touchscreen.tap(200, 560); await page.waitForTimeout(4000); console.log('地面をタップして歩く', JSON.stringify(p0), '→', JSON.stringify((await st(page)).pos), 'layer', (await st(page)).layer);
  const p1 = (await st(page)).pos; await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(1500); console.log('← で歩く', JSON.stringify(p1), '→', JSON.stringify((await st(page)).pos));
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500); console.log('Esc でメニュー', JSON.stringify(await L()));
  console.log('エラー', JSON.stringify(errs.filter((e) => !/GPU stall|GL Driver/.test(e))));
  await b.close();
})();
