// 監査第2回: ぬしのフィールドの姿(H6)と、ぬし戦を本物のタップで(たたかう → 敵の札)。味方が見えるか(H1)・たたむ
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit2_battle.cjs port|land [forest|tower]
const { open, D, shot, st, text } = require('./audit2_common.cjs');
const mode = process.argv[2] || 'land';
const where = process.argv[3] || 'forest';
(async () => {
  const { b, page, errs } = await open(mode);
  const W = page.viewportSize();
  const tapEl = async (h) => { const bb = await h.boundingBox(); if (!bb) return false; await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); return true; };
  await D(page, async (where) => {
    const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([2]); await d.talkTo('master');
    d.skipTo(where); d.noEncounter(true);
    const s = d.state(); d.setLv(s.party[0], where === 'tower' ? 26 : 18); d.addMon('koroishi', where === 'tower' ? 26 : 18); d.addMon('matchbo', where === 'tower' ? 25 : 17);
    if (where === 'tower') { for (const f of ['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6']) d.setFlag(f); await d.goto('tower', { at: [5, 12, 11] }); }
    else await d.goto('forest', { at: [0, 50, 15] });
    await d.waitIdle(); d.auto(false);
  }, where);
  await page.waitForTimeout(12000); await shot(page, `40_boss_field_${where}`, mode);
  const bossId = where === 'tower' ? 'tw_boss' : 'fo_boss';
  D(page, (id) => window.__debug.talkTo(id), bossId).catch(() => {});
  let turns = 0, folded = false, shotN = 0;
  for (let i = 0; i < 400; i++) {
    await page.waitForTimeout(1000);
    const s = await st(page);
    if (!s.battle && i > 20 && !s.layer && s.flow === 0) break;
    const cmd = await page.$('.ui-bt__cmd .ui-sel:not([disabled])');
    if (cmd) {
      if (shotN === 0) { await page.waitForTimeout(3000); await shot(page, `41_boss_battle_${where}`, mode); shotN++; }
      if (!folded) { const f = await page.$('.ui-bt__fold'); if (f) { await tapEl(f); await page.waitForTimeout(2500); await shot(page, `42_boss_battle_folded_${where}`, mode); folded = true; const f2 = await page.$('.ui-bt__fold, .ui-bt__unfold, [aria-label*="ひらく"]'); if (f2) { await tapEl(f2); await page.waitForTimeout(1500); } continue; } }
      await tapEl(cmd); await page.waitForTimeout(1200);
      const tg = await page.$('.ui-bt .is-target, .ui-mark');
      if (tg) { await tapEl(tg); turns++; }
      continue;
    }
    if (s.battle && turns === 3 && shotN === 1) { await page.waitForTimeout(1500); await shot(page, `43_boss_battle_mid_${where}`, mode); shotN++; }
    const msg = await page.$('.ui-bt__msg');
    if (msg) await tapEl(msg); else await page.touchscreen.tap(W.width / 2, Math.min(80, W.height * 0.2));
  }
  const s = await st(page);
  console.log('ターン(手で選んだ回数)', turns, 'たたむ', folded, 'おわり', JSON.stringify({ area: s.area, party: s.party, flags: s.flags.filter((f) => /beat/.test(f)), log: (await D(page, () => window.__debug.log().slice(-3))) }));
  await page.waitForTimeout(8000); await shot(page, `44_after_boss_${where}`, mode);
  console.log('エラー', errs.filter((e) => !/GPU stall/.test(e)).slice(0, 20));
  await b.close();
})();
