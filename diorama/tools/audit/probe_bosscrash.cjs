// 監査: トケイモリ戦で ui.pop が札のない場所を引いて落ちる件(anchorOf の getBoundingClientRect)の再現。
// 想定の Lv(18〜20)の仲間で、ボス戦を何回か(本物の戦闘・自動)くり返し、ページのエラーを数える。
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const D = (p, fn, a) => p.evaluate(fn, a);
const N = +(process.argv[2] || 6);
const MODE = process.argv[3] || 'debug';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().split('\n')[0]); });
  await page.goto('http://localhost:8130/index.html?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await D(page, async () => {
    const d = window.__debug; localStorage.clear(); d.game.R.setQuality('low'); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([2]); await d.talkTo('master');
    d.skipTo('tower'); for (const f of ['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6']) d.setFlag(f);
    const st = d.state(); d.setLv(st.party[0], 19); d.addMon('koroishi', 20); d.addMon('matchbo', 18); d.noEncounter(true);
    await d.goto('tower', { at: [5, 12, 11] }); await d.waitIdle();
  });
  for (let k = 0; k < N; k++) {
    const before = errs.length;
    const r = await D(page, async (MODE) => {
      const d = window.__debug; d.healAll(); if (MODE !== 'debug') { const st = d.state(); st.monsters[st.party[0]].hp = 0; }
      if (d.status().area !== 'tower') { await d.goto('tower', { at: [5, 12, 11] }); await d.waitIdle(); }
      d.state().flags.beatTokeimori = false; delete d.state().flags.beatTokeimori;
      const p = MODE === 'real' ? d.talkTo('tw_boss').then(() => d.log().slice(-1)[0]) : MODE === 'kage' ? d.battleWith('kageboushi') : MODE === 'wild' ? d.battleWith([{ sp: 'zenmainu', lv: 14 }, { sp: 'rousokun', lv: 14 }]) : d.battleWith('tokeimori');
      const t = await Promise.race([p.then((x) => 'end:' + x), new Promise((res) => setTimeout(() => res('timeout'), 90000))]);
      const s = d.status(); return { t, party: s.party, battle: s.battle, busy: s.busy, scene: s.scene, area: s.area };
    }, MODE);
    console.log('ボス戦', k, JSON.stringify(r), '新しいエラー', errs.slice(before));
    if (r.t === 'timeout') { console.log('止まった(戦闘が終わらない)'); await page.screenshot({ path: path.join(__dirname, '..', '..', 'docs', 'shots', 'audit_crash_tokeimori_land.png') }); break; }
    await D(page, () => window.__debug.waitIdle(30000).catch(() => 0));
  }
  console.log('エラー計', errs.length);
  await b.close();
})();
