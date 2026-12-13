// 技術美術 第4回: ボス戦の描画の内訳(どの物が何回描かれているか)を数える診断
// 使い方: PORT=8150 Q=high NODE_PATH=$(npm root -g) node tools/audit/tech4_diag.cjs [land|port] [kageboushi|tokeimori]
const { open, D } = require('./audit4_common.cjs');
const mode = process.argv[2] || 'land', boss = process.argv[3] || 'tokeimori';
(async () => {
  process.env.Q = process.env.Q || 'high';
  const { b, page, errs } = await open(mode);
  await D(page, async (boss) => {
    const d = window.__debug; localStorage.clear(); d.game.R.setQuality('high'); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); d.skipTo('ending'); d.noEncounter(true);
    if (boss === 'tokeimori') await d.goto('tower', { at: [5, 12, 11] }); else await d.goto('forest', { at: [0, 50, 15] });
    await d.waitIdle();
    d.addMon('koroishi', 26); d.addMon('matchbo', 25);
    const s = d.state(); for (const u of s.party) d.setLv(u, 26); d.healAll(); d.auto(false); d.battleWith(boss).catch(() => {});
  }, boss);
  await page.waitForSelector('.ui-bt__cmd .ui-sel:not([disabled])', { timeout: 120000 }); await page.waitForTimeout(8000);
  const out = await D(page, () => new Promise((res) => {
    const v = window.__debug.game.R.view, r = v.R.renderer;
    const f0 = r.renderBufferDirect; const tally = {}; let n = 0;
    r.renderBufferDirect = function (camera, scene, geo, mat, obj, group) {
      n++;
      let p = obj, path = [];
      while (p && path.length < 4) { if (p.name) path.push(p.name); p = p.parent; }
      const k = (camera.isOrthographicCamera ? 'S ' : 'M ') + (path.join('<') || obj.type + ':' + (mat.type));
      tally[k] = (tally[k] || 0) + 1;
      return f0.apply(this, arguments);
    };
    requestAnimationFrame(() => requestAnimationFrame(() => { r.renderBufferDirect = f0; requestAnimationFrame(() => res({ n, stats: v.stats(), tally })); }));
  }));
  console.log(JSON.stringify(out.stats));
  console.log('合計(2フレーム分)', out.n);
  for (const [k, c] of Object.entries(out.tally).sort((a, b) => b[1] - a[1])) console.log(c, k);
  console.log('エラー', errs.filter((e) => !/GPU stall/.test(e)).slice(0, 10));
  await b.close();
})();
