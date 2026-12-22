/* 歌枠の画面を開く部品(song.pw.cjs と tools/shots_song.cjs が使う) */
const path = require('path'), fs = require('fs'), http = require('http'); const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.join(ROOT, 'tools', 'shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
exports.OUT = OUT;
exports.open = async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => server.listen(0, r)); const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); page.setDefaultTimeout(60000);
  await page.goto(`http://localhost:${server.address().port}/index.html`); await page.waitForFunction(() => window.__ready); await page.evaluate(() => localStorage.clear()); await page.tap('#tNew'); await page.waitForTimeout(200);
  const ev = (f, a) => page.evaluate(f, a);
  return { page, ev, errs, close: async () => { await browser.close(); server.close(); },
    // 第5章まで進んだセーブ(歌枠は解禁ずみ)
    setup: (unlocked = 1) => ev(async unlocked => {
      const g = window.__g, { joinCrew } = await import('./js/crew.js'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); const sv = g.save;
      Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E19: true, E20: true, E51: true, E57: true, E58: true, E59: true, E60: true, E69: true, E70: true, E71: true, E72: true, E73: true, E73b: true, E74: true, E76: true, E77: true });
      sv.bossDown = true; sv.bossesDown = { doutou: true, utsuranai: true, orochi: true }; sv.chapters = { unlocked: 5, cleared: [1, 2, 3, 4] }; sv.streams.count = 9; sv.sub = 4200;
      for (const id of ['mira', 'chip', 'gard', 'luna']) joinCrew(g, id, { quiet: true }); for (const p of sv.party) { p.on = ['yu', 'gard', 'luna'].includes(p.id); p.bench = p.id === 'pico'; }
      g.syncFloor(); g.healAll(); sv.ch5.relay = 40; sv.ch5.best = 45; sv.ch5.song.unlocked = unlocked; sv.pos = { map: 'yinn', x: 5, y: 6, dir: 'up' }; g.setScreen(null); g.setMode('OFF'); window.__ui.syncMode(); window.__ui.renderAll();
    }, unlocked),
    // 戦闘を始める。hp を渡すと敵がかたくなる
    battle: (enemies, hp = 9000) => ev(([enemies, hp]) => { const g = window.__g; if (g.screen) g.closeScreen(); g.startBattle({ id: 'song.t' + Math.random(), x: 1, y: 1, enemies, name: 't' }); const b = g.battle; for (const e of b.enemies) { e.maxHp = e.hp = hp; } if (g.screen && g.screen.type === 'happen') g.closeScreen(); window.__ui.renderAll(); }, [enemies, hp]),
    // 輪が出るたび、重なる瞬間から offs[i] ms ずらして自動で押す(同じページの中で待つので、外からの操作のおくれが入らない)
    autotap: offs => ev(offs => {
      window.__log = []; let i = 0, cur = null; const u = window.__ui, el = document.getElementById('song'); clearInterval(window.__tapT);
      window.__tapT = setInterval(() => { const r = u._ring; if (!r) { cur = null; return; } if (r !== cur) { cur = r; r.off = offs[i++ % offs.length]; r.shown = performance.now(); }
        const now = performance.now(), at = r.at() + r.off; if (r.off < 9000 && !r.sent && now >= at - 6) { r.sent = 1; while (performance.now() < at) { /* その瞬間まで待つ */ } const b = el.getBoundingClientRect(); window.__log.push({ off: r.off, dt: +(performance.now() - r.at()).toFixed(1), wait: Math.round(r.at() - r.shown) }); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: b.left + 20, clientY: b.top + 10, pointerId: 7 })); } }, 4);
    }, offs) };
};
