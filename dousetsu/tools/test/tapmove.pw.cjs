/* タップ移動: 床をタップするとそこまで歩く・人をタップするとそばへ行って話す・十字キーで取り消す(Playwright、Pixel 7)。node tools/test/tapmove.pw.cjs */
const path = require('path'), fs = require('fs'), http = require('http'); const assert = require('assert');
let chromium, devices; try { ({ chromium, devices } = require('playwright')); } catch (e) { console.log('SKIP tapmove.pw (playwright なし)'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['Pixel 7'] }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.__ready); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForFunction(() => window.__ready);
  await page.tap('#tNew');
  for (let i = 0; i < 60 && await page.evaluate(() => !!window.__g.dlg); i++) { await page.tap('#dlg'); await wait(120); }
  assert.ok(await page.evaluate(() => window.__g.canAct()), '会話のあと動ける');
  const tapTile = async (x, y) => { const box = await page.locator('#cv').boundingBox(); const i = await page.evaluate(() => ({ W: window.__ui.rd.W, H: window.__ui.rd.H, cx: window.__ui.rd.camX, cy: window.__ui.rd.camY })); await page.touchscreen.tap(box.x + ((x * 16 + 8 - i.cx) / i.W) * box.width, box.y + ((y * 16 + 8 - i.cy) / i.H) * box.height); };
  // 1) いちばん遠い歩ける床へ
  const tg = await page.evaluate(() => { const g = window.__g, M = g.M(), P = g.save.pos; let best = null; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { if (g.isBlocked(M, x, y) || M.warps[x + ',' + y]) continue; const d = Math.abs(x - P.x) + Math.abs(y - P.y); if (d <= 7 && (!best || d > best[2]) && window.__ui.findPath(M, P.x, P.y, x, y)) best = [x, y, d]; } return best; });
  assert.ok(tg && tg[2] >= 3, '遠い床がある');
  await tapTile(tg[0], tg[1]); await wait(tg[2] * 160 + 600);
  let pos = await page.evaluate(() => window.__g.save.pos); assert.deepStrictEqual([pos.x, pos.y], [tg[0], tg[1]], '床をタップしたらそこまで歩いた');
  // 2) 十字キーで取り消し
  const back = await page.evaluate(() => { const P = window.__g.save.pos; return [P.x, P.y]; });
  await tapTile(5, 6); await wait(200); await page.locator('.pad button').first().tap(); await wait(800);
  assert.strictEqual(await page.evaluate(() => window.__ui.path), null, '十字キーでタップの行き先が消える');
  // 3) 人をタップ → そばへ行って話す
  const npc = await page.evaluate(() => { const g = window.__g, M = g.M(); const n = M.npcs.find(n => !g.npcGone(n)); return n ? [n.x, n.y] : null; });
  assert.ok(npc, '家に人がいる'); await tapTile(npc[0], npc[1]); await wait(2500);
  assert.ok(await page.evaluate(() => !!window.__g.dlg), '人をタップしたら話しかけた');
  // 4) 壁をタップしても歩かない
  for (let i = 0; i < 60 && await page.evaluate(() => !!window.__g.dlg); i++) { await page.tap('#dlg'); await wait(120); }
  const p0 = await page.evaluate(() => ({ ...window.__g.save.pos })); await tapTile(0, 0); await wait(500);
  const p1 = await page.evaluate(() => ({ ...window.__g.save.pos })); assert.deepStrictEqual([p1.x, p1.y], [p0.x, p0.y], '壁のタップでは動かない');
  if (errs.length) { console.log('pageerror:', errs.join(' | ')); process.exit(1); }
  console.log('OK tapmove.pw: 床へ歩く・十字キーで取り消し・人と話す・壁は動かない');
  await browser.close(); server.close();
})().catch(e => { console.error(e.message || e); process.exit(1); });
