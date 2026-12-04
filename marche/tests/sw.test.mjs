// sw.js の FILES が実ファイルと合っているか / 版が1か所か
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, eq, ok } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const filesSrc = sw.slice(sw.indexOf('const FILES'), sw.indexOf('];', sw.indexOf('const FILES')));
const files = new Set([...filesSrc.matchAll(/'([^']+\.[a-z0-9]+|\.\/)'/g)].map(m => m[1]));
const walk = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

test('sw: app/ 以下の全 .js が FILES にある', () => {
  for (const f of walk('app').filter(f => f.endsWith('.js'))) ok(files.has(f), f + ' が sw.js の FILES にない');
});
test('sw: css・html・manifest・icons・vendor(js)が FILES にある', () => {
  for (const f of ['index.html', 'style.css', 'manifest.webmanifest', ...walk('icons'), ...walk('vendor').filter(f => f.endsWith('.js'))]) ok(files.has(f), f + ' が sw.js の FILES にない');
});
test('sw: FILES の全ファイルが実在する', () => {
  for (const f of files) if (f !== './') ok(fs.existsSync(path.join(root, f)), f + ' がない');
});
test('sw: 版は sw.js の 1 か所だけ', () => {
  eq([...sw.matchAll(/const VERSION\s*=/g)].length, 1);
  ok(!fs.existsSync(path.join(root, 'app/ui/version.js')), 'version.js が残っている');
  for (const f of walk('app').filter(f => f.endsWith('.js'))) ok(!/export const VERSION\b/.test(fs.readFileSync(path.join(root, f), 'utf8')), f + ' に別の VERSION がある');
});
test('sw: install は 1 つでも失敗したら reject する', () => {
  ok(!/c\.add\([^)]*\)\)\.catch/.test(sw) && !/\.catch\(\(\) => \{\}\)\)\)\)/.test(sw.split("addEventListener('install'")[1].split("addEventListener('activate'")[0]));
});
test('sw: 3.2 は背景画像(img/)を保存しない・index.html に home-bg がない', () => {
  ok(!/img\//.test(filesSrc), 'FILES に img/ が残っている');
  ok(!/home-bg/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), 'index.html に home-bg が残っている');
});
