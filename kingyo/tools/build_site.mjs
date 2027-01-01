// 公開用の置き場に入れる物だけを書き出す: node tools/build_site.mjs <書き出し先> <公開の番地 https://…/>
import fs from 'node:fs'; import { createHash } from 'node:crypto'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), [out, url] = process.argv.slice(2);
if (!out || !/^https:\/\/.+\/$/.test(url || '')) throw new Error('使い方: build_site.mjs <書き出し先> <https://…/>');
for (const d of ['assets', 'css', 'js', 'vendor']) { fs.rmSync(path.join(out, d), { recursive: true, force: true }); fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true }); }
fs.rmSync(path.join(out, 'assets/fonts/chars.txt'), { force: true });
fs.copyFileSync(path.join(root, 'manifest.webmanifest'), path.join(out, 'manifest.webmanifest'));
// 前に遊んだ人の端末で新旧のファイルが混ざらないよう、中身から決めた名前の置き場に入れる
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const sum = createHash('sha256'); for (const d of ['assets', 'css', 'js', 'vendor']) for (const f of walk(path.join(out, d))) sum.update(fs.readFileSync(f));
const ver = 'v' + sum.digest('hex').slice(0, 8);
for (const n of fs.readdirSync(out)) if (/^v[0-9a-f]{8}$/.test(n)) fs.rmSync(path.join(out, n), { recursive: true });
fs.mkdirSync(path.join(out, ver)); for (const d of ['assets', 'css', 'js', 'vendor']) fs.renameSync(path.join(out, d), path.join(out, ver, d));
fs.mkdirSync(path.join(out, 'assets')); fs.renameSync(path.join(out, ver, 'assets/icons'), path.join(out, 'assets/icons'));   // アイコンとリンクの絵は、番地が変わらないように外へ
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace('css/style.css', ver + '/css/style.css').replace('js/main.js', ver + '/js/main.js').replace('assets/portraits.webp', ver + '/assets/portraits.webp')
  .replace(/<meta name="claude:search"[^>]*>\n/, '')
  .replace('<meta property="og:type"', `<meta property="og:url" content="${url}">\n<meta property="og:image" content="${url}assets/icons/ogp.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:type"`)
  .replace('<link rel="manifest"', `<link rel="canonical" href="${url}">\n<link rel="manifest"`);
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, '.nojekyll'), '');
fs.writeFileSync(path.join(out, 'README.md'), `# 金魚夜行

夏の宵の縁日の、金魚すくいゲーム。スマホのブラウザで、そのまま遊べます。

**遊ぶ → ${url}**

- 指を置いて、金魚に寄せて、はなすとすくいます。紙が無事なら、乗っている物は必ず全部取れます
- 後ろからそっと寄せると気づかれず、紙も長もちします。前からでも、追えば取れます
- 紙が破れるのは、水につけすぎた時だけ。重い物をすくうほど、紙は早く傷みます
- 夜の縁日と、昼の縁日「夏休みの昼さがり」は、はじめから遊べます
- ためた銭は「屋台通り」で使えます。夜に使う仕掛け、自分のポイ、金魚の育て屋、町がにぎやかになる寄進。くじはなく、買う物の中身は先に分かります
- 一夜は約6分。遊んだ記録は、お使いの端末の中にだけ残ります

## 使っている物
- [three.js](https://threejs.org/)(MIT License、\`${ver}/vendor/three.LICENSE\`)
- Yuji Boku / Kaisei Opti(SIL Open Font License、\`${ver}/assets/fonts/\` に全文)
- 絵と音は、すべてプログラムで描き、鳴らしています
`);
