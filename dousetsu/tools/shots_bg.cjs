/* 戦闘の背景のスクショ: node tools/shots_bg.cjs [場所の名前の一部] → 412×915 と 360×640 の 2 枚ずつ。別の場所へ出すときは BG_OUT、攻撃の途中を撮るときは BG_RUN=1 */
const path = require('path'), fs = require('fs'), http = require('http'); const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = process.env.BG_OUT || path.join(__dirname, 'shots'), ONLY = process.argv[2] || ''; fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
// 名前, 企画, 地図, x, y, 敵, 配信時計, 仲間
const S = [
  ['01_mura', 'hajimari', 40, 26, ['mugon', 'mugon']], ['02_shinden', 'hajimari', 30, 9, ['mugon', 'mugon']], ['03_mori', 'uramori', 14, 17, ['mugon', 'shiji']], ['04_mori_boss', 'uramori', 52, 7, ['doutou']],
  ['05_shukuba', 'kitsunezaka', 35, 34, ['tanuki2']], ['06_yorumori', 'mayoi_mae', 38, 16, ['troll', 'gyaku']], ['07_yorumori_boss', 'mayoi_mae', 29, 4, ['tanuki_m']], ['08_bakemura', 'mayoi_oku', 30, 24, ['bake', 'bake', 'bake']], ['08b_odou', 'mayoi_oku', 44, 24, ['bake', 'gyaku']], ['08c_koke', 'mayoi_oku', 20, 44, ['matome']], ['08d_ike', 'mayoi_mae', 40, 30, ['echo']], ['08e_yoru', 'mayoi_mae', 38, 16, ['troll', 'gyaku'], 'night'], ['09_oku_boss', 'mayoi_oku', 48, 15, ['tanuki_b']],
  ['10_haikou', 'haikou_ue', 38, 14, ['yarase', 'me']], ['11_haikou_shita', 'haikou_shita', 41, 29, ['kumo', 'kumo']], ['12_haikou_mizu', 'haikou_shita', 10, 29, ['koe']], ['13_haikou_boss', 'haikou_shita', 33, 5, ['utsuranai']],
  ['14_sabaku', 'sunaumi', 44, 10, ['hyena', 'sunakake']], ['15_arashi', 'sunaumi', 34, 27, ['shinkiro', 'pakuri'], 'storm'], ['16_oasis', 'sunaumi', 53, 9, ['sunamushi']],
  ['17_iseki', 'iseki_ue', 46, 13, ['pakuri', 'sunakake']], ['18_nakaniwa', 'iseki_ue', 28, 14, ['hyena']], ['19_monban', 'iseki_ue', 30, 32, ['monban']], ['20_iseki_oku', 'iseki_oku', 38, 13, ['shinkiro', 'saisei']], ['21_orochi', 'iseki_oku', 31, 49, ['orochi'], 0, 'gard'],
  ['21b_sunamachi', 'sunadokei', 25, 31, ['hyena']], ['21c_tankou', 'kurogane', 22, 30, ['kosan_g']], ['22_yofuke', 'yofuke', 28, 30, ['yofukuro', 'yashoku']], ['23_tou25', 'tou_25', 30, 30, ['mezamashi']], ['24_tou50', 'tou_50', 30, 30, ['kageluna', 'yuga_b', 'yuga_b']], ['25_tou75', 'tou_75', 30, 30, ['madoromi', 'yofukuro']], ['26_tou100', 'tou_100', 20, 20, ['kanrinin']],
].filter(s => s[0].includes(ONLY));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port, browser = await chromium.launch(), errs = [];
  for (const [W, H] of [[412, 915], [360, 640]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), page = await ctx.newPage(); await page.addInitScript(() => localStorage.clear()); page.on('pageerror', e => errs.push(e.message));
    for (const [n, map, x, y, enemies, clock, mate] of S) {
      await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.__ready); await page.tap('#tNew'); await page.waitForFunction(() => window.__g && window.__g.save, null, { timeout: 8000 });
      await page.evaluate(async a => {
        const g = window.__g, { MAPS } = await import('/js/maps.js'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); const sv = g.save;
        for (let i = 1; i < 90; i++) sv.flags['E' + String(i).padStart(2, '0')] = true; Object.assign(sv.flags, { odaiFirst: true, tutBattle: true });
        sv.bossDown = true; sv.chapters = { unlocked: 5, cleared: [1, 2, 3, 4] }; sv.streams.count = 9; sv.sub = 400; g.syncFloor(); g.healAll();
        const CR = await import('/js/crew.js'); if (a.mate) { CR.joinCrew(g, a.mate, { quiet: true }); const sl = CR.slotsOf(sv); if (!sl.on.includes(a.mate)) CR.placeCrew(sv, a.mate, 'on', sl.on.length - 1); g.initParty(false); g.healAll(); }
        sv.pos = { map: 'uramori', x: 9, y: 24, dir: 'up' }; g.setScreen(null); g.setMode('OFF'); g.startStream('sunaumi:main'); for (let j = 0; j < 40 && g.dlg; j++) g.autoDialog();
        g.setScreen(null); sv.pos = { map: a.map, x: a.x, y: a.y, dir: 'up' }; MAPS[a.map].stormNow = a.clock === 'storm'; g.battle = null; g.live.night = a.clock === 'night'; g.startBattle({ id: 'bgtest', x: a.x, y: a.y, enemies: a.enemies, name: 'x' });
        for (const e of g.battle.enemies) if (e.id === 'utsuranai') e.fixed = true; if (g.screen) g.setScreen(null); for (let j = 0; j < 40 && g.dlg; j++) g.autoDialog(); window.__ui.syncMode && window.__ui.syncMode(); window.__ui.renderAll();
      }, { map, x, y, enemies, clock, mate });
      if (process.env.BG_RUN) { await page.waitForTimeout(400); await page.evaluate(() => { const g = window.__g, b = g.battle; for (const a of b.alive('ally')) g.battleSubmit(a.id, { cmd: 'attack', target: b.enemies[0].key }); g.battleRun(); window.__ui.renderAll(); }); } if (process.env.BG_TICK) await page.evaluate(() => { const e = document.getElementById('ticker'); e.hidden = false; new MutationObserver(() => { if (e.hidden) e.hidden = false; }).observe(e, { attributes: true }); }); await page.waitForTimeout(1500); if (process.env.BG_LAY) console.log(n, W, await page.evaluate(() => { const r = window.__ui.rd; return JSON.stringify([r.W, r.H, r.bs, r.reserve, [...document.querySelectorAll('#app > *, #stage > *')].filter(e => e.offsetHeight).map(e => (e.id || e.className) + ':' + Math.round(e.getBoundingClientRect().top) + '+' + e.offsetHeight)]); })); await page.screenshot({ path: path.join(OUT, `${n}_${W}.png`) });
    }
    await ctx.close();
  }
  console.log(errs.length ? 'pageerror: ' + [...new Set(errs)].join(' | ') : 'no pageerror', S.length); await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
