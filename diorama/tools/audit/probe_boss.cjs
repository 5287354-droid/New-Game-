// 監査: トケイモリに(想定より少し上の Lv で)挑んで、負け・引き分けのあとに何が起きるかを見る。
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
const D = (p, fn, a) => p.evaluate(fn, a);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
  await page.goto('http://localhost:8130/index.html?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await D(page, async () => {
    const d = window.__debug; localStorage.clear(); d.game.R.setQuality('low'); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([2]); await d.talkTo('master');
    d.skipTo('tower'); for (const f of ['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6']) d.setFlag(f);
    const st = d.state(); d.setLv(st.party[0], 21); d.addMon('koroishi', 24); d.addMon('matchbo', 19); d.healAll(); d.noEncounter(true);
    await d.goto('tower', { at: [5, 12, 11] }); await d.waitIdle();
  });
  console.log('はじめ', JSON.stringify(await D(page, () => window.__debug.status())).slice(0, 250));
  for (let k = 0; k < 3; k++) {
    const r = await D(page, async () => { const d = window.__debug; d.healAll(); try { await d.talkTo('tw_boss'); } catch (e) { return { err: e.message.slice(0, 400) }; } return { st: d.status() }; });
    console.log('ボス', k, JSON.stringify(r).slice(0, 500));
    console.log('log', JSON.stringify(await D(page, () => window.__debug.log().slice(-6))));
    const s = await D(page, () => window.__debug.status());
    if (s.flags.includes('beatTokeimori')) break;
    if (s.area !== 'tower') await D(page, async () => { const d = window.__debug; await d.goto('tower', { at: [5, 12, 11] }); await d.waitIdle(); });
  }
  await page.screenshot({ path: path.join(SHOTS, 'audit_probe_boss_land.png') });
  console.log('errors', errs.slice(0, 10));
  await b.close();
})();
