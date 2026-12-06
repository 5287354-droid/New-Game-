// sw.js がしまうファイルの一覧 precache.json を作る。使い方: node tools/pwa/precache.mjs
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const files = ['./', 'index.html', 'manifest.webmanifest'];
const walk = (d, ok) => { for (const f of readdirSync(join(ROOT, d))) { const p = join(d, f); if (statSync(join(ROOT, p)).isDirectory()) walk(p, ok); else if (ok(p)) files.push(p.split('\\').join('/')); } };
walk('src', (p) => p.endsWith('.js'));
walk('css', (p) => /\.(css|woff2)$/.test(p));
walk('data', (p) => p.endsWith('.json'));
walk('icons', () => true);
walk('assets', (p) => /\.(glb|png|jpg|webp|json)$/.test(p));
files.push('vendor/three/three.module.js', 'vendor/three/addons/loaders/GLTFLoader.js', 'vendor/three/addons/utils/BufferGeometryUtils.js');
writeFileSync(join(ROOT, 'precache.json'), JSON.stringify({ made: new Date().toISOString(), files }, null, 1));
console.log(files.length + ' ファイル → precache.json');
