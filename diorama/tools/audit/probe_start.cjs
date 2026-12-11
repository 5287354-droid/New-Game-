// 監査: 最初の1体だけで つみき野の最初の戦闘がどうなるかを、ゲームの記録(__debug.log)で見る。
// 引数: 最初の1体の番号(0=ネジコ 1=ペラリ 2=インキー)
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const pick = +(process.argv[2] || 2);
const D = (p, fn, a) => p.evaluate(fn, a);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8130/index.html?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await D(page, async (pick) => {
    const d = window.__debug; localStorage.clear(); d.game.R.setQuality('low'); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle();
    d.choices([pick]); await d.talkTo('master'); await d.talkTo('chief');
  }, pick);
  console.log('party', (await D(page, () => window.__debug.status())).party, 'starter skills', await D(page, () => { const s = window.__debug.state(); const m = s.monsters[s.party[0]]; return JSON.stringify(m); }));
  const res = [];
  for (let i = 0; i < 6; i++) {
    const r = await D(page, async () => {
      const d = window.__debug; d.healAll(); const st0 = d.status();
      const out = await d.battleWith([{ sp: 'koroishi', lv: 3 }]);
      await d.waitIdle(); return { out, before: st0.party, after: d.status().party, gold: d.status().gold };
    });
    res.push(r); console.log('Lv3 コロイシ 1体と', i, JSON.stringify(r));
  }
  for (let i = 0; i < 4; i++) {
    const r = await D(page, async () => {
      const d = window.__debug; d.healAll();
      const out = await d.battleWith([{ sp: 'nejiko', lv: 3 }, { sp: 'perari', lv: 2 }, { sp: 'koroishi', lv: 2 }]);
      await d.waitIdle(); return { out, after: d.status().party };
    });
    console.log('Lv2-3 の3体と', i, JSON.stringify(r));
  }
  console.log('log', JSON.stringify((await D(page, () => window.__debug.log())).slice(-30)));
  console.log('errors', errs);
  await b.close();
})();
