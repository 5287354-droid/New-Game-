// 監査第3回: 性能(画質 高、横 844×390)。各エリア・ボス戦・作業台・タイトル・長く遊んだあとの形状の数
// 使い方: Q=high NODE_PATH=$(npm root -g) node tools/audit/audit3_perf.cjs [land|port]
const { open, D, shot, st } = require('./audit3_common.cjs');
const mode = process.argv[2] || 'land';
(async () => {
  process.env.Q = process.env.Q || 'high';
  const { b, page, errs } = await open(mode);
  const rows = [];
  const R = async (label, wait = 8000) => { await page.waitForTimeout(wait); let mx = { calls: 0, triangles: 0 }; for (let i = 0; i < 6; i++) { const r = (await st(page)).render; if (r.calls > mx.calls) mx = r; await page.waitForTimeout(700); } rows.push([label, mx.quality, mx.calls, mx.triangles, mx.geometries, mx.textures, mx.total && mx.total.calls]); console.log(label, JSON.stringify(mx)); };
  await page.waitForSelector('.ui-title'); await R('タイトル', 6000); console.log('タイトルの小さな3D', JSON.stringify((await st(page)).render.viewer));
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.game.R.setQuality('high'); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); d.skipTo('ending'); d.noEncounter(false); });
  await R('自宅のあと(村・工房)');
  await D(page, async () => { const d = window.__debug; await d.goto('village', {}); await d.waitIdle(); });
  await R('村 入口');
  for (const [a, at] of [['tsumiki', null], ['forest', null], ['forest', [0, 50, 15]], ['tower', null], ['tower', [5, 12, 11]]]) {
    await D(page, async ([a, at]) => { const d = window.__debug; await d.goto(a, at ? { at } : {}); await d.waitIdle(); }, [a, at]);
    await R(a + (at ? ' ' + at.join(',') : ' 入口'));
  }
  // ボス戦(高): 台がせり上がってから
  for (const boss of ['kageboushi', 'tokeimori']) {
    await D(page, (boss) => { const d = window.__debug; const s = d.state(); for (const u of s.party) d.setLv(u, 40); d.healAll(); d.auto(true, { speed: 0.3 }); d.battleWith(boss).catch(() => {}); }, boss);
    await R('ボス戦 ' + boss, 20000);
    await D(page, async () => { const d = window.__debug; d.auto(true, { speed: 8 }); d.winBattle(); await d.waitIdle(60000).catch(() => {}); });
  }
  // 小さな3D(図鑑)の数字と、おおわれている間の本編の描画の回数(R-M6)
  await D(page, async () => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.waitIdle(); d.auto(false); });
  const cnt = (ms) => D(page, (ms) => new Promise((res) => { const R0 = window.__debug.game.R; const f0 = R0.frame; let n = 0; R0.frame = (...a) => { n++; return f0.apply(R0, a); }; const t0 = performance.now(); let raf = 0; let fr = 0; const tick = () => { fr++; if (performance.now() - t0 < ms) raf = requestAnimationFrame(tick); else { R0.frame = f0; res({ rFrame: n, raf: fr }); } }; tick(); }), ms);
  console.log('本編の描画 図鑑なし(5秒)', JSON.stringify(await cnt(5000)));
  D(page, () => window.__debug.dex()).catch(() => {}); await page.waitForTimeout(3000);
  const c = await page.$('.ui-dexcell.is-caught'); if (c) await c.click();
  await page.waitForTimeout(10000);
  console.log('本編の描画 図鑑あり(5秒)', JSON.stringify(await cnt(5000)));
  await R('図鑑(小さな3D・塔6階の上で)', 1000);
  console.log('小さな3D', JSON.stringify((await st(page)).render.viewer), 'total', JSON.stringify((await st(page)).render.total));
  await shot(page, 'perf_dex_high', mode);
  await page.keyboard.press('Escape'); await page.waitForTimeout(10000);
  console.log('図鑑を閉じて10秒 小さな3D', JSON.stringify((await st(page)).render.viewer), 'canvas', await page.evaluate(() => document.querySelectorAll('canvas').length));
  await D(page, () => window.__debug.auto(true, { speed: 8 }));
  // 作業台の画面(自動を切って開く)
  await D(page, () => { const d = window.__debug; d.auto(false); d.workbench().catch(() => {}); });
  await R('作業台', 15000);
  await shot(page, 'perf_workbench_high', mode);
  await D(page, async () => { const d = window.__debug; d.auto(true, { speed: 8 }); });
  await b.close();
  // 長く遊ぶと形状が増えるか(M7): エリアを10回出入り
  const o2 = await open(mode);
  const p2 = o2.page;
  const g0 = await D(p2, async () => { const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master'); d.skipTo('ending'); return d.status().render.geometries; });
  const seq = [];
  for (let k = 0; k < 3; k++) for (const a of ['tsumiki', 'forest', 'tower', 'village']) {
    const g = await D(p2, async (a) => { const d = window.__debug; await d.goto(a, {}); await d.waitIdle(); for (let i = 0; i < 2; i++) { await d.battleWith([{ sp: 'koroishi', lv: 3 }]).catch(() => {}); await d.waitIdle(); } await new Promise((r) => setTimeout(r, 1500)); return d.status().render.geometries; }, a);
    seq.push(a + ':' + g);
  }
  console.log('形状の数 はじめ', g0, '→', seq.join(' '));
  console.log('表', JSON.stringify(rows));
  console.log('エラー', [...errs, ...o2.errs].filter((e) => !/GPU stall/.test(e)).slice(0, 20));
  await o2.b.close();
})();
