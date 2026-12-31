// 試し用のページを書き出す(「休む」の画面に、次の場へ進む札と、神輿を呼ぶ札が付く): node tools/build_trial.mjs <書き出し先>
// 公開用は build_site.mjs。この札は公開用には入らない
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), out = process.argv[2];
if (!out) throw new Error('使い方: build_trial.mjs <書き出し先>');
fs.mkdirSync(out, { recursive: true });
for (const d of ['assets', 'css', 'js', 'vendor']) { fs.rmSync(path.join(out, d), { recursive: true, force: true }); fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true }); }
fs.rmSync(path.join(out, 'assets/fonts/chars.txt'), { force: true });
fs.renameSync(path.join(out, 'vendor/three.LICENSE'), path.join(out, 'vendor/three.LICENSE.txt'));
fs.writeFileSync(path.join(out, 'js/trial.js'), `// 試し用: 全部の場と神輿をすぐ見られるように
const box = document.createElement('div'); box.id = 'trial'; box.hidden = true;
const style = document.createElement('style');
style.textContent = '#trial{position:fixed;left:50%;translate:-50% 0;top:calc(env(safe-area-inset-top) + 10px);z-index:50;display:flex;align-items:center;gap:8px;padding:8px 10px;background:#14101cf0;border-radius:4px;color:#fff3dc;font:14px/1 sans-serif;white-space:nowrap}#trial[hidden]{display:none}#trial button{min-height:44px;padding:0 14px;border:1px solid #fff3dc66;border-radius:4px;background:#2c2438;color:inherit;font:inherit}';
const go = (label, act) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { const k = window.__kingyo, G = k?.game?.debug; if (!G || G.state.over) return; act(G, G.state); k.app.closePause(); }; box.append(b); };
box.append('試し用');
go('次の場へ', (G, s) => { G.pending.mikoshi = false; if (s.mikoshi) s.mikoshi.t = s.mikoshi.dur; s.venue.t = Math.max(s.venue.t, s.venue.span - 5.2); });
go('神輿を呼ぶ', (G, s) => { if (!s.mikoshi) { s.lanterns = 5; G.pending.mikoshi = true; } });
document.head.append(style); document.body.append(box);
setInterval(() => { box.hidden = !document.querySelector('.screen.pause'); }, 150);
`);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<link rel="manifest"[^>]*>\n/, '').replace('</body>', '<script type="module" src="js/trial.js"></script>\n</body>');
fs.writeFileSync(path.join(out, 'index.html'), html);
