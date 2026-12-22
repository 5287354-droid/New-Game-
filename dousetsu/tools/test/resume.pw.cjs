/* 閉じて開きなおす(Playwright)。精算の画面・締めの会話・エンディングの途中でページを読み直し、「つづきから」で続けられるか。node tools/test/resume.pw.cjs */
const path = require('path'), fs = require('fs'), http = require('http'); const assert = require('assert');
let chromium, devices; try { ({ chromium, devices } = require('playwright')); } catch (e) { console.log('SKIP resume.pw (playwright なし)'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); const url = `http://localhost:${port}/index.html`;
  const ev = (f, a) => page.evaluate(f, a); let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
  const ready = () => page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  const until = (f, m) => page.waitForFunction(f, null, { timeout: 30000 }).then(() => ok(true, m), e => { throw new Error(m + ': ' + e.message); });
  const again = async () => { await page.reload(); await ready(); await page.tap('#tCont'); };
  await page.goto(url); await ready(); await ev(() => localStorage.clear()); await page.reload(); await ready(); await page.tap('#tNew');
  await until(() => window.__g.dlg, 'はじめから:記録が無ければ、1 回で始まる');
  // 裏の森のボスを倒した配信を閉じる → 精算
  await ev(() => { const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); Object.assign(g.save.flags, { E02: true, E03: true, E13: true, E14: true }); g.save.streams.count = 1; g.startStream('uramori:boss'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); g.save.bossDown = true; g.save.bossesDown.doutou = true; g.live.bossBeat = 'doutou'; g.advClock(200); g.live.addClip('happen', 30, { kind: 'x', name: 'x', V: 9 }); g.doSettle('thanks', 'win'); });
  await until(() => document.getElementById('sOk'), '精算の画面'); const len = /長さ<\/span><b>[^<]*\/ ([\d.]+)分/; const min = len.exec(await ev(() => document.getElementById('screen').innerHTML))[1]; ok(+min > 3, '長さ ' + min);
  await again(); await until(() => window.__g.mode === 'SETTLE' && document.getElementById('sOk'), '読み直すと、精算の画面から続く');
  ok(len.exec(await ev(() => document.getElementById('screen').innerHTML))[1] === min, '長さも同じ'); ok(await ev(() => window.__g.save.bossDown && window.__g.save.streams.count === 2), 'ボスの撃破と配信の回数が残る');
  await page.tap('#sEdit'); await until(() => document.getElementById('eOk'), '読み直したあとも、切り抜きを編集できる'); await page.tap('#eOk'); await until(() => document.getElementById('sOk'), '精算へもどる');
  await page.tap('#sOk'); await until(() => window.__g.dlg && !document.getElementById('dlg').hidden, '締めの会話');
  await page.tap('#dlg'); await wait(200); await again(); await until(() => window.__g.sceneOn && window.__g.dlg && !document.getElementById('dlg').hidden && document.getElementById('dtext').textContent, '会話の途中で読み直すと、同じ会話が画面に出る');
  await ev(() => { const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.advance(0); }); await until(() => window.__g.mode === 'END' && document.getElementById('eCont'), 'エンディングの画面');
  await again(); await until(() => window.__g.mode === 'END' && document.getElementById('eCont'), 'エンディングで読み直すと、同じ画面から続く'); await page.tap('#eCont'); await until(() => window.__g.mode === 'OFF' && window.__g.dlg, 'エンディングを閉じる');
  await again(); await until(() => window.__g.mode === 'OFF' && window.__g.save.chapters.unlocked === 2 && window.__g.dlg, 'エンディングで読み直しても、第2章が開いている'); ok(await ev(() => !!window.__g.save.devices.mic), '定番マイク');
  await ev(() => { const g = window.__g; for (let i = 0; i < 60 && g.dlg; i++) g.advance(0); }); ok(await ev(() => window.__g.save.party.some(p => p.id === 'chip')), 'チップが加入');
  // 記録があるときの「はじめから」は、もう一度聞く
  await page.reload(); await ready(); const before = await ev(() => localStorage.getItem('dousetsu:slot1')); await page.tap('#tNew'); await wait(200); ok(await ev(() => window.__g.mode === 'TITLE' && /記録は消えます/.test(document.getElementById('tNew').textContent)), '1 回目では始まらない'); ok(await ev(() => localStorage.getItem('dousetsu:slot1')) === before, '記録はそのまま');
  await page.tap('#tNew'); await until(() => window.__g.mode === 'OFF' && window.__g.dlg, '2 回目で始まる');
  ok(errs.length === 0, 'エラーなし: ' + errs.join(' / ')); console.log(`resume.pw: ${n} checks PASS`); await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
