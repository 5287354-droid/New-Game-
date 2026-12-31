// 図鑑・番付・鉢えらび・飾りの店の小さな絵を焼く: node kingyo/tools/bake_portraits.mjs
// 生き物や飾りの形・色を変えたら焼き直す。出力: assets/portraits.webp と js/ui/portraits.js(要 playwright)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CELL = 256, COLS = 8, LIMIT = 960 * 1024;
// 生き物の姿は js/gfx/look.js の既定。試しに別の案で焼くなら: node tools/bake_portraits.mjs a
const sakana = process.argv[2] ? '?sakana=' + process.argv[2] : '';
// 3 つのブラウザーで手分けして描き、最後に 1 枚へまとめる
const PART = 3, errors = [];
const open = async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('http://bake.local/**', async (route) => {
    const p = path.join(root, decodeURIComponent(new URL(route.request().url()).pathname));
    if (p.endsWith('/blank.html')) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8>' });
    try { await route.fulfill({ contentType: p.endsWith('.js') ? 'text/javascript' : 'application/octet-stream', body: await readFile(p) }); }
    catch { await route.fulfill({ status: 404, body: '' }); }
  });
  await page.goto('http://bake.local/blank.html' + sakana);
  return { browser, page };
};
const parts = await Promise.all(Array.from({ length: PART }, async (_, n) => {
  const { browser, page } = await open();
  const got = await page.evaluate(async ({ CELL, PART, n }) => {
    const { createPortrait } = await import('/js/ui/portrait.js');
    const { THEMES } = await import('/js/gfx/themes.js');
    const { SPECIES } = await import('/js/core/species.js');
    const { KAZARI } = await import('/js/core/save.js');
    const { ITEMS, POIS, SUMIKA } = await import('/js/core/shop.js');
    const port = createPortrait(THEMES.yomise);
    const kinds = Object.keys(SPECIES);
    const jobs = [
      ...kinds.map((k) => [k, () => port.snap({ kind: k, seed: 5, size: 1 }, CELL)]),
      ...kinds.map((k) => [k + '*', () => port.snap({ kind: k, seed: 5, size: 1, iro: true }, CELL)]),
      ...['nishiki', 'gin', 'ougon', 'ryu', 'sora'].map((v, i) => [i ? 'nushi:' + v : 'nushi', () => port.snap({ kind: 'nushi', seed: 5, size: 1, variant: v }, CELL)]),
      ...Object.keys(KAZARI).map((id) => ['kazari:' + id, () => port.snapKazari(id, CELL)]),
      ...Object.keys(ITEMS).map((id) => ['item:' + id, () => port.snapItem(id, CELL)]),
      ...Object.keys(POIS).map((id) => ['poi:' + id, () => port.snapPoi(id, CELL)]),
      ...Object.keys(SUMIKA).map((id) => ['sumika:' + id, () => port.snapSumika(id, CELL)]),
    ];
    // 同じ種(ふつう・色ちがい)は同じ組に。シェーダーを作り直さない
    const mine = (key, i) => (i < kinds.length * 2 ? i % kinds.length : i) % PART === n;
    return jobs.map(([key, job], i) => [key, mine(key, i) ? job().toDataURL('image/png') : null]);
  }, { CELL, PART, n });
  await browser.close();
  return got;
}));
const pics = parts[0].map(([key], i) => [key, parts.map((p) => p[i][1]).find(Boolean)]);
const { browser, page } = await open();
const out = await page.evaluate(async ({ CELL, COLS, LIMIT, pics }) => {
  const rows = Math.ceil(pics.length / COLS), index = {};
  const sheet = document.createElement('canvas');
  sheet.width = COLS * CELL; sheet.height = rows * CELL;
  const g = sheet.getContext('2d');
  for (const [i, [key, url]] of pics.entries()) {
    const im = new Image(); im.src = url; await im.decode();
    g.drawImage(im, (i % COLS) * CELL, Math.floor(i / COLS) * CELL); index[key] = i;
  }
  let url = '', quality = 0.92;
  do { url = sheet.toDataURL('image/webp', quality); quality -= 0.04; } while (url.length * 0.75 > LIMIT && quality > 0.5);
  return { url, index, cols: COLS, rows, quality: quality + 0.04 };
}, { CELL, COLS, LIMIT, pics });
await browser.close();
if (errors.length || !out.url.startsWith('data:image/webp')) { console.error(errors); process.exit(1); }
const webp = Buffer.from(out.url.split(',')[1], 'base64');
await writeFile(path.join(root, 'assets/portraits.webp'), webp);
await writeFile(path.join(root, 'js/ui/portraits.js'), `// tools/bake_portraits.mjs が書き出す。手で直さない
export const SHEET = { cols: ${out.cols}, rows: ${out.rows} };
export const INDEX = ${JSON.stringify(out.index)};
`);
console.log(`${Object.keys(out.index).length} 枚、${(webp.length / 1024).toFixed(0)} KB(品質 ${out.quality.toFixed(2)})`);
