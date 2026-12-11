// 監査: ボス戦の画面(高画質の renderer の数字)と、エンディングを自動なしで送ったときの画面(横・縦)。
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
const D = (p, fn, a) => p.evaluate(fn, a);
const LAND = { width: 844, height: 390 }, PORT = { width: 390, height: 844 };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: LAND, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const both = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, `audit_${name}_land.png`) }); await page.setViewportSize(PORT); await page.waitForTimeout(900); await page.screenshot({ path: path.join(SHOTS, `audit_${name}_port.png`) }); await page.setViewportSize(LAND); await page.waitForTimeout(500); };
  await page.goto('http://localhost:8130/index.html?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await D(page, async () => {
    const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
    await d.newGame('ミニ'); await d.waitIdle(); d.choices([2]); await d.talkTo('master');
    d.skipTo('tower'); for (const f of ['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6']) d.setFlag(f);
    const st = d.state(); d.setLv(st.party[0], 24); d.addMon('koroishi', 26); d.addMon('matchbo', 23); d.healAll(); d.noEncounter(true);
    await d.goto('tower', { at: [5, 12, 11] }); await d.waitIdle(); d.game.R.setQuality('high');
  });
  await page.waitForTimeout(1500);
  console.log('6階 高', JSON.stringify((await D(page, () => window.__debug.status())).render));
  await both('14_tower_top');
  await D(page, () => { window.__debug.auto(false); window.__btr = null; window.__debug.battleWith('tokeimori').then((r) => (window.__btr = r)); });
  await page.waitForSelector('.ui-bt__cmd', { timeout: 240000 });
  await page.waitForTimeout(1500);
  console.log('ボス戦 高', JSON.stringify((await D(page, () => window.__debug.status())).render));
  await both('15_boss_tokei');
  await D(page, () => window.__debug.auto(true, { speed: 8 }));
  await page.waitForFunction(() => window.__btr, null, { timeout: 300000 });
  console.log('ボス戦の結果', await D(page, () => window.__btr));
  await D(page, () => window.__debug.waitIdle(60000));
  // 本物のボスを倒して旗を立てる
  await D(page, async () => { const d = window.__debug; d.healAll(); await d.talkTo('tw_boss'); });
  const st = await D(page, () => window.__debug.status());
  console.log('ボスの旗', st.flags.includes('beatTokeimori'));
  await D(page, () => { window.__debug.auto(false); window.__debug.game.R.setQuality('mid'); window.__debug.talkTo('tw_clock').catch(() => {}); });
  const seen = [];
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(800);
    const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160));
    if (!seen.includes(t)) { seen.push(t); if (seen.length <= 8) await page.screenshot({ path: path.join(SHOTS, `audit_16_ending_${seen.length}_land.png`) }); }
    if (await page.$('.ui-dex')) { await both('18_ending_dex'); break; }
    await page.keyboard.press('z');
  }
  console.log('エンディングの文字', JSON.stringify(seen));
  await b.close();
})();
