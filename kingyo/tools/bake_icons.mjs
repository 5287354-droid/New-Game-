// ホーム画面のアイコンと、リンクを送った時の絵を焼く: node tools/serve.mjs 8177 を立ててから node tools/bake_icons.mjs 8177
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SHEET } from '../js/ui/portraits.js';
const { chromium } = createRequire('/opt/node-tools/x.js')('playwright');
const base = `http://localhost:${process.argv[2] || 8177}/`, out = fileURLToPath(new URL('../assets/icons/', import.meta.url));
const b = await chromium.launch();
// アイコン: 焼いた絵の 1 枚目(和金)をポイの紙に乗せる
const icon = (pad) => `<!doctype html><base href="${base}"><style>body{margin:0;width:512px;height:512px;overflow:hidden;background:radial-gradient(circle at 38% 30%,#2b5f78,#1d2440 72%)}
.p{position:absolute;left:50%;top:50%;width:${pad}px;height:${pad}px;transform:translate(-50%,-50%)}
.r{position:absolute;inset:0;border-radius:50%;box-sizing:border-box;border:${pad * 0.055}px solid #ff5a86;background:radial-gradient(circle at 40% 35%,#fbf6e8,#d9d3c4)}
.f{position:absolute;left:3%;top:3%;width:94%;height:94%;background:url(assets/portraits.webp) 0 0/${SHEET.cols * 100}% ${SHEET.rows * 100}%;filter:drop-shadow(${pad * 0.02}px ${pad * 0.04}px ${pad * 0.02}px rgba(40,40,50,.45))}</style><div class="p"><div class="r"></div><div class="f"></div></div>`;
const p = await b.newPage({ viewport: { width: 512, height: 512 } });
for (const [name, size, pad] of [['icon-512', 512, 430], ['icon-192', 192, 430], ['icon-maskable-512', 512, 350], ['apple-touch-icon', 180, 400]]) {
  await p.goto(base + 'package.json');
  await p.setContent(icon(pad), { waitUntil: 'networkidle' });
  const png = await p.screenshot();
  await p.setContent(`<style>body{margin:0}</style><img src="data:image/png;base64,${png.toString('base64')}" width="${size}" height="${size}">`);
  await p.screenshot({ path: out + name + '.png', clip: { x: 0, y: 0, width: size, height: size } });
}
// リンクの絵: 横長の題名の画面(札は隠す)
const q = await b.newPage({ viewport: { width: 1200, height: 630 } });
await q.goto(base + 'index.html?seed=3&mute=1&quality=high');
await q.waitForFunction(() => window.__kingyo, null, { timeout: 90000, polling: 200 });
await q.addStyleTag({ content: '.fuda,button{visibility:hidden!important} .title h1{position:fixed!important;left:auto!important;right:150px!important;top:64px!important;margin:0!important;font-size:112px!important}' });
await q.evaluate(() => { const a = window.__kingyo.app; a.hold = true; for (let i = 0; i < 12; i++) a.step(0.1); });
await q.screenshot({ path: out + 'ogp.jpg', type: 'jpeg', quality: 86 });
await b.close();
