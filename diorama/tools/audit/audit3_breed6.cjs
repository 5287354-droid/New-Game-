// 監査第3回: R-M4(縦の配合の親の一覧)を仲間8体で見る。R-M9(Esc で図鑑・配合が閉じる、組み立て中は閉じない)。R-M5(①②の名札)
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit3_breed6.cjs port|land
const { open, D, shot, st } = require('./audit3_common.cjs');
const mode = process.argv[2] || 'port';
(async () => {
  const { b, page, errs } = await open(mode);
  const W = page.viewportSize();
  await D(page, async () => {
    const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([1]); await d.talkTo('master');
    d.skipTo('tweezers');
    for (const [sp, lv] of [['koroishi', 12], ['watabou', 12], ['matchbo', 11], ['jarihebi', 13], ['felton', 12], ['inky', 14], ['hotarubin', 12]]) { d.addMon(sp, lv); d.state().dex.caught[sp] = true; }
    d.setLv(d.state().party[0], 14); d.noEncounter(true); d.auto(false);
  });
  console.log('仲間', JSON.stringify((await st(page)).party), 'あずかり', await D(page, () => window.__debug.state().box.length));
  // 配合
  D(page, () => window.__debug.game.flowRun(() => window.__debug.game.openBreedUI())).catch(() => {});
  await page.waitForTimeout(5000);
  const info = await page.evaluate(() => {
    const sc = document.querySelector('.ui-br .ui-page__scroll');
    const bs = [...sc.querySelectorAll('button')].filter((x) => /Lv/.test(x.innerText));
    const r = sc.getBoundingClientRect();
    const vis = bs.filter((x) => { const q = x.getBoundingClientRect(); return q.top >= r.top - 1 && q.bottom <= r.bottom + 1 && q.bottom <= innerHeight; }).length;
    const half = bs.filter((x) => { const q = x.getBoundingClientRect(); return q.bottom > r.top && q.top < Math.min(r.bottom, innerHeight); }).length;
    return { cards: bs.length, fullyVisible: vis, partlyVisible: half, scrollTop: Math.round(r.top), scrollH: Math.round(r.height), cardH: bs[0] ? Math.round(bs[0].getBoundingClientRect().height) : 0, listTop: bs[0] ? Math.round(bs[0].getBoundingClientRect().top) : 0 };
  });
  console.log('配合の一覧', JSON.stringify(info));
  await page.waitForTimeout(4000); await shot(page, '50_breed8_list', mode);
  // 2体えらぶ
  for (const nm of ['コロイシ', 'ワタボウシ']) {
    const all = await page.$$('.ui-br .ui-page__scroll button');
    for (const h of all) { const t = await h.innerText(); if (t.includes(nm)) { await h.scrollIntoViewIfNeeded(); const bb = await h.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); break; } }
    await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(12000); await shot(page, '51_breed8_pred', mode);
  // Esc で閉じるか(R-M9)
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  console.log('配合で Esc → 閉じた', !(await st(page)).layer);
  // もう一度開いて組み立て、組み立て中の Esc
  if (!(await st(page)).layer) {
    D(page, () => window.__debug.game.flowRun(() => window.__debug.game.openBreedUI())).catch(() => {});
    await page.waitForTimeout(4000);
    for (const nm of ['コロイシ', 'ワタボウシ']) {
      const all = await page.$$('.ui-br .ui-page__scroll button');
      for (const h of all) { const t = await h.innerText(); if (t.includes(nm)) { await h.click(); break; } }
      await page.waitForTimeout(1200);
    }
  }
  for (const lab of ['つぎへ', 'おさがりを', 'わざを', '組み立てる']) {
    let hit = null; for (const h of await page.$$('button')) { const t = await h.innerText().catch(() => ''); if (t.includes(lab) && await h.isEnabled()) { hit = h; break; } }
    console.log('ボタン', lab, !!hit); if (hit) await hit.click(); await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(2500); await shot(page, '52_breed8_asm', mode);
  const tags = await page.$$eval('.ui-asm .tag text', (ts) => ts.map((t) => t.textContent));
  console.log('①②の名札', JSON.stringify(tags));
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  console.log('組み立て中に Esc → まだ開いている', (await st(page)).layer);
  await page.waitForTimeout(20000); await shot(page, '53_breed8_done', mode);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  console.log('組み立てが終わったあとに Esc → まだ開いている', (await st(page)).layer);
  const okb = await page.$('.ui-asm__done button'); if (okb) await okb.click().catch((e) => console.log('つぎへ', e.message.slice(0, 80)));
  await page.waitForTimeout(2000); console.log('つぎへ → 閉じた', !(await st(page)).layer);
  console.log('配合のあと', JSON.stringify((await st(page)).party));
  // 図鑑の Esc
  D(page, () => window.__debug.dex()).catch(() => {}); await page.waitForTimeout(3000);
  const cells = await page.$$('.ui-dexcell.is-caught'); if (cells[2]) await cells[2].click();
  await page.waitForTimeout(12000); await shot(page, '54_dex3d', mode);
  const slot = await page.evaluate(() => { const v = document.querySelector('.ui-dex__view'), p = v?.closest('.ui-page'); if (!v) return null; const a = v.getBoundingClientRect(), c = p.getBoundingClientRect(); return { view: [Math.round(a.top), Math.round(a.bottom)], page: [Math.round(c.top), Math.round(c.bottom)], inside: a.bottom <= c.bottom + 1 && a.top >= c.top - 1 }; });
  console.log('図鑑の3Dの枠とページ', JSON.stringify(slot));
  const vs = await D(page, () => window.__debug.game.R.viewerStats ? window.__debug.game.R.viewerStats() : null);
  console.log('小さな3Dの数字', JSON.stringify(vs));
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  console.log('図鑑で Esc → 閉じた', !(await st(page)).layer);
  // あずかり
  D(page, () => window.__debug.game.flowRun(() => window.__debug.game.openStorageUI())).catch(() => {}); await page.waitForTimeout(5000);
  await shot(page, '55_storage8', mode);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  console.log('エラー', JSON.stringify(errs.filter((e) => !/GPU stall|GL Driver/.test(e)).slice(0, 20)));
  await b.close();
})();
