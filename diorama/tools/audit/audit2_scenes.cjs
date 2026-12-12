// 監査第2回: 図鑑の3D・配合(子の3D・組み立て)・戦闘(味方が見えるか)・ぬしのフィールドの姿・エンディング
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit2_scenes.cjs port|land
const { open, D, shot, st, text } = require('./audit2_common.cjs');
const mode = process.argv[2] || 'port';
const only = process.argv[3] || 'all';
(async () => {
  const { b, page, errs } = await open(mode);
  const W = page.viewportSize();
  const tapEl = async (h) => { await h.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(300); const bb = await h.boundingBox(); if (!bb) return false; await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); return true; };
  const tapSel = async (sel, n = 0) => { const hs = await page.$$(sel); if (!hs[n]) { console.log('ない', sel, n); return false; } return tapEl(hs[n]); };
  await D(page, async () => {
    const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([1]); await d.talkTo('master');
    d.skipTo('tweezers'); d.addMon('koroishi', 12); d.addMon('watabou', 12);
    for (const sp of ['jarihebi', 'felton', 'inky', 'origarasu', 'kageboushi']) { d.state().dex.seen[sp] = true; }
    d.state().dex.caught.koroishi = true; d.state().dex.caught.watabou = true;
    const s = d.state(); d.setLv(s.party[0], 14); d.noEncounter(true); d.auto(false);
  });
  if (only === 'all' || only === 'dex') {
    D(page, () => window.__debug.dex()).catch(() => {});
    await page.waitForTimeout(3000);
    const cells = await page.$$('.ui-dexcell.is-caught');
    console.log('図鑑の済の数', cells.length);
    if (cells.length) await tapEl(cells[0]);
    await page.waitForTimeout(15000); await shot(page, '10_dex3d', mode);
    // 指でドラッグして回るか
    const v = await page.$('[data-slot="dex-viewer"], .ui-dex .ui-slot3d');
    if (v) { const bb = await v.boundingBox(); const a = await page.screenshot({ clip: bb });
      await D(page, ({ x, y, w }) => { const el = document.elementFromPoint(x, y); const o = { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true }; el.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: x, clientY: y })); for (let i = 1; i <= 10; i++) el.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: x + i * w / 25, clientY: y })); el.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: x + w * 0.4, clientY: y })); }, { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, w: bb.width });
      await page.waitForTimeout(5000); const c = await page.screenshot({ clip: bb }); console.log('図鑑の3Dをドラッグ → 変わった', !a.equals(c)); }
    await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
    console.log('図鑑で Esc → まだ開いている', (await st(page)).layer);
    await tapSel('.ui-dex .ui-close, .ui-close'); await page.waitForTimeout(1500);
    console.log('図鑑の × をタップ → 閉じた', !(await st(page)).layer);
  }
  if (only === 'all' || only === 'breed') {
    D(page, () => window.__debug.game.flowRun(() => window.__debug.game.openBreedUI())).catch(() => {});
    await page.waitForTimeout(3000);
    const cards = await page.$$('.ui-br .ui-page__scroll .ui-sel, .ui-br .ui-page__scroll button.ui-moncard, .ui-br .ui-page__scroll button');
    console.log('配合の候補', cards.length);
    const txt = await page.$$eval('.ui-br .ui-page__scroll button', (bs) => bs.map((x) => x.innerText.replace(/\s+/g, ' ')).slice(0, 8));
    console.log(JSON.stringify(txt));
    // コロイシ と ワタボウシ
    for (const nm of ['コロイシ', 'ワタボウシ']) {
      const all = await page.$$('.ui-br .ui-page__scroll button');
      for (const h of all) { const t = await h.innerText(); if (t.includes(nm)) { await tapEl(h); break; } }
      await page.waitForTimeout(1500);
    }
    console.log('親の数', await page.$eval('.ui-br__foot .count', (e) => e.innerText).catch(() => '?'));
    await page.waitForTimeout(15000); await shot(page, '11_breed_pred', mode);
    for (const lab of ['つぎへ', 'おさがりを', 'わざを', '組み立てる']) {
      const bt = (await page.$$('button')).filter(Boolean);
      let hit = null; for (const h of bt) { const t = await h.innerText().catch(() => ''); if (t.includes(lab) && await h.isEnabled()) { hit = h; break; } }
      console.log('ボタン', lab, !!hit); if (hit) await tapEl(hit); await page.waitForTimeout(1500);
    }
    await page.waitForTimeout(6000); await shot(page, '12_breed_asm', mode);
    await page.waitForTimeout(15000); await shot(page, '13_breed_done', mode);
    const bt = await page.$$('button'); for (const h of bt) { const t = await h.innerText().catch(() => ''); if (t.includes('つぎへ')) { await tapEl(h); break; } }
    await page.waitForTimeout(2000);
    for (let i = 0; i < 4; i++) { if (!(await st(page)).layer) break; await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
    console.log('配合のあと', JSON.stringify((await st(page)).party));
  }
  if (only === 'all' || only === 'boss') {
    // ぬしのフィールドの姿
    await D(page, async () => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.goto('forest', { at: [0, 50, 15] }); await d.waitIdle(); d.auto(false); });
    await page.waitForTimeout(12000); await shot(page, '14_forest_boss_field', mode);
    // 戦闘: カゲボウシ(本物のタップでコマンドを選ぶ)
    D(page, () => window.__debug.battleWith('kageboushi')).catch(() => {});
    await page.waitForTimeout(25000); await shot(page, '15_battle_kage', mode);
    console.log('戦闘の文字', (await text(page)).slice(0, 300));
    // コマンドを本物のタップで数ターン
    for (let t = 0; t < 30; t++) {
      const s = await st(page); if (!s.battle) break;
      const cmd = await page.$$('.ui-bcmd button, .ui-cmd button, .ui-battle button');
      if (cmd.length) { await tapEl(cmd[0]); await page.waitForTimeout(800); const c2 = await page.$$('.ui-battle button'); if (c2.length) { await tapEl(c2[0]); } }
      else await page.touchscreen.tap(W.width / 2, W.height * 0.3);
      await page.waitForTimeout(2500);
      if (t === 6) await shot(page, '16_battle_mid', mode);
    }
    console.log('戦闘のあと', JSON.stringify(await st(page)).slice(0, 300));
  }
  console.log('エラー', errs.filter((e) => !/GPU stall/.test(e)).slice(0, 20));
  await b.close();
})();
