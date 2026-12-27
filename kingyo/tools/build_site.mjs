// 公開用の置き場に入れる物だけを書き出す: node tools/build_site.mjs <書き出し先> <公開の番地 https://…/>
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), [out, url] = process.argv.slice(2);
if (!out || !/^https:\/\/.+\/$/.test(url || '')) throw new Error('使い方: build_site.mjs <書き出し先> <https://…/>');
for (const d of ['assets', 'css', 'js', 'vendor']) { fs.rmSync(path.join(out, d), { recursive: true, force: true }); fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true }); }
fs.rmSync(path.join(out, 'assets/fonts/chars.txt'), { force: true });
fs.copyFileSync(path.join(root, 'manifest.webmanifest'), path.join(out, 'manifest.webmanifest'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace(/<meta name="claude:search"[^>]*>\n/, '')
  .replace('<meta property="og:type"', `<meta property="og:url" content="${url}">\n<meta property="og:image" content="${url}assets/icons/ogp.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:type"`)
  .replace('<link rel="manifest"', `<link rel="canonical" href="${url}">\n<link rel="manifest"`);
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, '.nojekyll'), '');
fs.writeFileSync(path.join(out, 'README.md'), `# 金魚夜行

夏の宵の縁日の、金魚すくいゲーム。スマホのブラウザで、そのまま遊べます。

**遊ぶ → ${url}**

- 指を置いて、金魚の後ろからそっと寄せて、はなすとすくいます
- 前から寄せると見つかって逃げます。紙は濡れるほど弱くなります
- 一夜は約6分。遊んだ記録は、お使いの端末の中にだけ残ります

## 使っている物
- [three.js](https://threejs.org/)(MIT License、\`vendor/three.LICENSE\`)
- Yuji Boku / Kaisei Opti(SIL Open Font License、\`assets/fonts/\` に全文)
- 絵と音は、すべてプログラムで描き、鳴らしています
`);
