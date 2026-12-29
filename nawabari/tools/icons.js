// アイコンを作る。 node tools/icons.js
const { chromium } = require('playwright'), path = require('path'), root = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.goto('file://' + root + '/index.html');
  for (const [f, w, z] of [['icon-192', 192, 1.02], ['icon-512', 512, 1.02], ['maskable-512', 512, .78], ['apple-touch-icon', 180, .98]]) {
    await p.setViewportSize({ width: w, height: w });
    await p.evaluate(z => { let r = ''; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, q = a + Math.PI / 16; r += `<path d="M70 70L${70 + 120 * Math.cos(a)} ${70 + 120 * Math.sin(a)} ${70 + 120 * Math.cos(q)} ${70 + 120 * Math.sin(q)}Z" fill="#f2b632"/>`; } document.body.innerHTML = `<svg viewBox="0 0 140 140" style="position:fixed;inset:0;width:100vw;height:100vh"><defs><clipPath id="catHead"><path d="${catHeadPath}"/></clipPath></defs><rect width="140" height="140" fill="#d8392b"/>${r}<g transform="translate(${70 - 50 * z} ${74 - 50 * z}) scale(${z})">${catSVG(5)}</g></svg>`; }, z);
    await p.screenshot({ path: `${root}/icons/${f}.png` });
  }
  await b.close();
})();
