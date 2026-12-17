// sw.js の「版」と「先読みの一覧」を作りなおす。内容(index/css/js/先読みする素材)が変わったら必ず実行する:
//   node tools/build_sw.mjs          … sw.js の中の「生成部分」を書きかえる
//   node tools/build_sw.mjs --check  … 一覧・版が最新か確かめるだけ(古ければ終了コード 1。テストが使う)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? rd(path.join(d, e.name)) : [path.join(d, e.name)]);
export async function manifest() {
  const { allPaths, urlOf } = await import('../js/assets.js');
  const { MUSIC, JINGLE } = await import('../js/params.js');
  const core = ['index.html', 'style.css', ...rd('js').filter(f => f.endsWith('.js')), 'assets/swap/index.json'].map(f => f.split(path.sep).join('/'));
  const art = [...new Set(allPaths().map(urlOf))];
  const swap = rd('assets/swap').filter(f => f.endsWith('.png')).map(f => f.split(path.sep).join('/'));
  const maou = rd('assets/maou').map(f => f.split(path.sep).join('/'));
  const MAOU_KEYS = ['village', 'live', 'forest', 'battle', 'boss'];   // この 5 曲は魔王魂(assets/maou)を使う。Ninja Adventure 版は先読みしない
  const mus = Object.entries(MUSIC).filter(([k]) => !MAOU_KEYS.includes(k)).map(([, n]) => n).map(n => `assets/na/Audio/Musics/${n}.ogg`).filter(f => fs.existsSync(path.join(ROOT, f)));
  const snd = rd('assets/na/Audio/Sounds').filter(f => f.endsWith('.wav')).map(f => f.split(path.sep).join('/'));
  const jin = Object.values(JINGLE).map(n => `assets/na/Audio/Jingles/${n}.wav`).filter(f => fs.existsSync(path.join(ROOT, f)));
  const assets = [...new Set([...art, ...swap, ...maou, ...mus, ...snd, ...jin])].filter(f => fs.existsSync(path.join(ROOT, f))).sort();
  const coreS = [...new Set(core)].sort();
  const h = crypto.createHash('sha256'); for (const f of [...coreS, ...assets]) { h.update(f); h.update(fs.readFileSync(path.join(ROOT, f))); }
  return { version: h.digest('hex').slice(0, 12), core: coreS, assets };
}
const BEGIN = '/*GEN-BEGIN*/', END = '/*GEN-END*/';
export function render(m) { return `${BEGIN}\nconst VERSION = '${m.version}';\nconst CORE = ${JSON.stringify(m.core)};\nconst ASSETS = ${JSON.stringify(m.assets)};\n${END}`; }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = path.join(ROOT, 'sw.js'), src = fs.readFileSync(p, 'utf8'), m = await manifest();
  const a = src.indexOf(BEGIN), b = src.indexOf(END) + END.length; const out = src.slice(0, a) + render(m) + src.slice(b);
  if (process.argv.includes('--check')) { if (out !== src) { console.error('sw.js が古い: node tools/build_sw.mjs を実行してください'); process.exit(1); } console.log('sw.js は最新 版', m.version); }
  else { fs.writeFileSync(p, out); console.log('sw.js を更新 版', m.version, 'core', m.core.length, 'assets', m.assets.length); }
}
