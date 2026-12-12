// 技術美術班 第2回(R-M1・M2・M7・M8・L2・L4・L5)のスクショと描画の数字
// 使い方: PORT=8103 Q=high NODE_PATH=$(npm root -g) node tools/tech/tech2_shots.cjs port|land [only]
const path = require('path');
const { chromium } = require('playwright');
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
const PORT = process.env.PORT || '8103', Q = process.env.Q || 'high';
const mode = process.argv[2] || 'port', only = process.argv[3] || 'all';
const has = (k) => only === 'all' || only.split(',').includes(k);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext(mode === 'port' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().split('\n')[0]); });
  await page.goto(`http://localhost:${PORT}/index.html?nosw&q=${Q}`);
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 180000 });
  const D = (fn, a) => page.evaluate(fn, a);
  const shot = async (n) => { await page.screenshot({ path: path.join(SHOTS, `tech2_${n}_${mode}.png`) }); console.log('shot', n); };
  const rows = [];
  const R = async (label, wait = 8000) => {
    await page.waitForTimeout(wait);
    let mx = { calls: 0, triangles: 0 };
    for (let i = 0; i < 5; i++) { const r = (await D(() => window.__debug.status().render)); if (r.calls >= mx.calls) mx = r; await page.waitForTimeout(600); }
    const v = mx.viewer || {};
    rows.push({ label, q: mx.quality, calls: mx.calls, tris: mx.triangles, vCalls: v.active ? v.calls : 0, vTris: v.active ? v.triangles : 0 });
    console.log(label, mx.quality, mx.calls, mx.triangles, v.active ? `viewer ${v.calls}/${v.triangles} pr${v.pixelRatio} ${v.w}x${v.h}` : '');
  };
  await page.waitForSelector('.ui-title');
  await R('タイトル', 6000);
  if (has('title')) await shot('title');
  await D(async (Q) => { const d = window.__debug; localStorage.clear(); d.game.R.setQuality(Q); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); d.skipTo('ending'); d.noEncounter(true); }, Q);
  const places = [['village', null, 'village'], ['tsumiki', null, 'tsumiki'], ['forest', null, 'forest'], ['forest', [0, 30, 21], 'forest_mid'], ['forest', [0, 50, 15], 'forest_e'], ['tower', null, 'tower'], ['tower', [5, 12, 11], 'tower6']];
  for (const [a, at, name] of places) {
    if (!has('areas') && !has(name)) continue;
    await D(async ([a, at]) => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.goto(a, at ? { at } : {}); await d.waitIdle(); d.auto(false); }, [a, at]);
    await R(name, 9000); await shot('area_' + name);
  }
  if (has('boss')) for (const boss of (process.env.BOSS || 'kageboushi,tokeimori').split(',')) {
    await D(async (boss) => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.goto(boss === 'kageboushi' ? 'forest' : 'tower', {}); await d.waitIdle().catch(() => {}); if (d.state().party.length < 3) { d.addMon('inky', 50); d.addMon('koroishi', 50); } const s = d.state(); for (const u of s.party) d.setLv(u, 50); d.healAll(); d.auto(false); d.battleWith(boss).catch(() => {}); }, boss);
    await R('ボス戦 ' + boss, 22000); await shot('boss_' + boss);
    await D(async () => { const d = window.__debug; d.auto(true, { speed: 8 }); d.winBattle(); for (let i = 0; i < 120 && d.status().scene === 'battle'; i++) await new Promise((r) => setTimeout(r, 500)); await d.waitIdle(60000).catch(() => {}); });
  }
  if (has('dex')) {
    await D(() => { const d = window.__debug; d.auto(false); d.state().dex.caught.koroishi = true; d.state().dex.seen.koroishi = true; d.dex(); });
    await page.waitForTimeout(2500);
    const cells = await page.$$('.ui-dexcell.is-caught');
    if (cells[0]) await cells[0].click().catch(() => {});
    await R('図鑑(小さな3D)', 12000); await shot('dex3d');
    await page.keyboard.press('Escape').catch(() => {});
    await D(() => window.__debug.press && window.__debug.press('b')).catch(() => {});
    await page.waitForTimeout(1500);
  }
  if (has('wb')) {
    await D(() => { const d = window.__debug; d.auto(false); d.workbench().catch(() => {}); });
    await R('作業台', 15000); await shot('workbench');
    await D(() => { const v = window.__debug.game.R.view; return v.playEnding('lines'); }).catch(() => {});
  }
  if (has('ending')) {
    await D(() => { const d = window.__debug; d.auto(false); d.workbench().catch(() => {}); });
    await page.waitForTimeout(6000);
    D(() => { const v = window.__debug.game.R.view; return v.playEnding('bridge'); }).catch(() => {});
    await page.waitForTimeout(16000); await shot('ending_bridge');
    D(() => { const v = window.__debug.game.R.view; return v.playEnding('preview'); }).catch(() => {});
    await R('エンディング 予告', 16000); await shot('ending_preview');
  }
  console.log('表', JSON.stringify(rows));
  console.log('エラー', errs.filter((e) => !/GPU stall/.test(e)).slice(0, 20));
  await b.close();
})();
