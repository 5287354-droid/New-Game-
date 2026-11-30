// S11: 版は FILES の内容のハッシュから作る。--check 相当(今の内容とずれていないか)を確かめる
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, eq, ok } from './harness.mjs';
import { parseFiles, expectedVersion, currentVersion, hashOf } from '../tools/bump_version.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tool = path.join(root, 'tools/bump_version.mjs');

test('S11: sw.js の VERSION は FILES の内容のハッシュと合っている(ずれたら node marche/tools/bump_version.mjs)', () => {
  const have = currentVersion(root);
  ok(/^\d+\.\d+\.\d+\+[0-9a-f]{8}$/.test(have), '形式 ' + have);
  eq(have, expectedVersion(root, have.split('+')[0]), 'ファイルを直したあと bump_version.mjs を実行していない');
});
test('S11: FILES の解析は sw.js の全項目を拾う(./ は除く)', () => {
  const files = parseFiles(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'));
  ok(files.includes('app/model.js') && files.includes('index.html') && files.includes('vendor/xlsx.full.min.js') && !files.includes('./'));
  for (const f of files) ok(fs.existsSync(path.join(root, f)), f);
});
test('S11: 内容が 1 バイト変わるとハッシュが変わり、--check が exit 1・実行で直る', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bump-'));
  fs.mkdirSync(path.join(tmp, 'app'));
  fs.writeFileSync(path.join(tmp, 'app/a.js'), 'a1');
  fs.writeFileSync(path.join(tmp, 'sw.js'), "const VERSION = '0.0.0';\nconst FILES = ['./', 'app/a.js'];\n");
  const h1 = hashOf(tmp, ['app/a.js']);
  fs.writeFileSync(path.join(tmp, 'app/a.js'), 'a2');
  ok(h1 !== hashOf(tmp, ['app/a.js']));
  // ツールを tmp の tools/ に置いて tmp を root として動かす
  fs.mkdirSync(path.join(tmp, 'tools'));
  fs.copyFileSync(tool, path.join(tmp, 'tools/bump_version.mjs'));
  const run = (...a) => spawnSync(process.execPath, [path.join(tmp, 'tools/bump_version.mjs'), ...a], { encoding: 'utf8' });
  eq(run('--check').status, 1);
  eq(run().status, 0);
  eq(run('--check').status, 0);
  ok(/const VERSION = '\d+\.\d+\.\d+\+[0-9a-f]{8}'/.test(fs.readFileSync(path.join(tmp, 'sw.js'), 'utf8')));
  fs.writeFileSync(path.join(tmp, 'app/a.js'), 'a3');
  eq(run('--check').status, 1);
  fs.rmSync(tmp, { recursive: true, force: true });
});
