// 試し用のページを書き出す(題名の画面で、金魚とポイの見た目を選べる札が付く): node tools/build_trial.mjs <書き出し先>
// 公開用は build_site.mjs。この札は公開用には入らない
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), out = process.argv[2];
if (!out) throw new Error('使い方: build_trial.mjs <書き出し先>');
fs.mkdirSync(out, { recursive: true });
for (const d of ['assets', 'css', 'js', 'vendor']) { fs.rmSync(path.join(out, d), { recursive: true, force: true }); fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true }); }
fs.rmSync(path.join(out, 'assets/fonts/chars.txt'), { force: true });
fs.renameSync(path.join(out, 'vendor/three.LICENSE'), path.join(out, 'vendor/three.LICENSE.txt'));
fs.writeFileSync(path.join(out, 'js/trial.js'), `import { setSakana, SAKANA } from './gfx/look.js';
import { setPoiLook } from './gfx/poi.js';
const KEY = 'kingyo.trial', pick = { s: SAKANA, p: 1 };
try { Object.assign(pick, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* 保存できない所でも遊べる */ }
const rows = [['金魚', 's', [['real', '前の'], ['a', 'A'], ['b', 'B'], ['c', 'C']]], ['ポイ', 'p', [[0, '控えめ'], [1, 'ほどよい'], [2, 'たっぷり']]]];
const box = document.createElement('div'); box.id = 'trial';
const style = document.createElement('style');
style.textContent = '#trial{position:fixed;left:10px;top:calc(env(safe-area-inset-top) + 10px);z-index:50;display:grid;gap:6px;padding:8px;background:#14101ce0;border-radius:4px;color:#fff3dc;font:14px/1 sans-serif}#trial[hidden]{display:none}#trial div{display:flex;align-items:center;gap:4px}#trial span{width:34px}#trial button{min-width:40px;height:40px;padding:0 8px;border:1px solid #fff3dc66;border-radius:3px;background:none;color:inherit;font:inherit;visibility:visible}#trial button[aria-pressed=true]{background:#fff3dc;color:#14101c}';
const apply = () => { setSakana(pick.s); setPoiLook(pick.p); for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', String(pick[b.dataset.k]) === b.dataset.v); try { localStorage.setItem(KEY, JSON.stringify(pick)); } catch { /* 同上 */ } };
for (const [name, k, list] of rows) {
  const row = document.createElement('div'), t = document.createElement('span'); t.textContent = name; row.append(t);
  for (const [v, label] of list) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.k = k; b.dataset.v = v; b.onclick = () => { pick[k] = v; apply(); }; row.append(b); }
  box.append(row);
}
document.head.append(style); document.body.append(box); box.hidden = true; apply();
setInterval(() => { box.hidden = !document.querySelector('.screen.title'); }, 200);   // 題名の画面だけに出す
`);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<link rel="manifest"[^>]*>\n/, '').replace('</body>', '<script type="module" src="js/trial.js"></script>\n</body>');
fs.writeFileSync(path.join(out, 'index.html'), html);
