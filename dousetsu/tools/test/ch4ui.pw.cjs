/* 第4章の画面の検査(Pixel 7 = 412×915): 鉢合わせ・料理台の押せる物が下 60%、シェアの帯が 1 行 18px。node tools/test/ch4ui.pw.cjs */
const path = require('path'), fs = require('fs'), http = require('http'); let chromium, devices; try { ({ chromium, devices } = require('playwright')); } catch (e) { console.log('SKIP ch4ui.pw (playwright なし)'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.join(__dirname, '..', 'shots'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.__ready); await page.evaluate(() => localStorage.clear());
  await page.tap('#tNew'); await wait(200);
  const ev = (f, a) => page.evaluate(f, a); const fail = [];
  await ev(() => {
    const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); const sv = g.save;
    Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E57: true, E58: true, E59: true, E60: true }); sv.chapters = { unlocked: 4, cleared: [1, 2, 3] }; sv.sub = 400; g.syncFloor(); g.healAll();
    sv.ch4 = { ingr: { natsume: 2, sumitsu: 1, ganen: 2, tougarashi: 1, shinkirou: 1, kinoko: 3 } };
    sv.pos = { map: 'iseki_ue', x: 4, y: 21, dir: 'right' }; g.startStream('iseki:ue'); for (let j = 0; j < 30 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll();
  });
  await wait(400);
  const bar = await ev(() => { const e = document.getElementById('sharebar'); const r = e.getBoundingClientRect(); return { hidden: e.hidden, h: r.height, w: r.width, over: e.scrollWidth > e.clientWidth + 1, text: e.textContent }; });
  if (bar.hidden || Math.round(bar.h) !== 18 || bar.over) fail.push('シェアの帯: ' + JSON.stringify(bar));
  const vw = await ev(() => [innerWidth, innerHeight]); if (vw[0] !== 412) fail.push('viewport ' + vw);
  await ev(() => { const g = window.__g, r = g._race; g.save.pos = { map: 'iseki_ue', x: 19, y: 11, dir: 'up' }; r.kira = r.d.m2 + r.c.m2 - 4; g.walk('up'); for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); }); await wait(300);
  const low = ids => ev(ids => ids.map(id => { const e = document.getElementById(id); if (!e) return [id, null]; const r = e.getBoundingClientRect(); return [id, r.top / innerHeight, r.bottom / innerHeight]; }), ids);
  for (const [id, top, bottom] of await low(['cYield', 'cFight'])) if (top == null || top < 0.4 || bottom > 1) fail.push('鉢合わせ ' + id + ' が下 60% にない ' + top);
  await ev(() => { const g = window.__g; g.screen.onYield(); window.__ui.renderAll(); });
  await ev(() => { const g = window.__g; g.live.type = { id: 'cook' }; g.cur().hooks.breakEnter(g, g.live); window.__ui.renderAll(); }); await wait(300);
  const ks = await ev(() => [...document.querySelectorAll('#screen button')].map(b => { const r = b.getBoundingClientRect(); return [b.id || b.className, r.top / innerHeight, r.bottom / innerHeight]; }));
  if (!ks.length) fail.push('料理台のボタンがない'); for (const [id, top, bottom] of ks) if (top < 0.4 || bottom > 1.001) fail.push('料理台 ' + id + ' が下 60% にない ' + top.toFixed(2) + '-' + bottom.toFixed(2));
  const ing = await ev(() => document.querySelectorAll('#screen .ing').length); if (ing < 3) fail.push('食材のマスが出ない');
  if (errs.length) fail.push('pageerror: ' + errs.join(' | '));
  await browser.close(); server.close(); if (fail.length) { console.log('NG', fail.length); fail.forEach(f => console.log(' -', f)); process.exit(1); } console.log('OK ch4ui.pw: シェアの帯 1 行 18px / 鉢合わせ・料理台の押せる物が全部下 60%');
})().catch(e => { console.error(e); process.exit(1); });
