// 版を sw.js に書き込む: node marche/tools/bump_version.mjs [--check] [--base=3.0.0]
// FILES(sw.js)に載っている全ファイルの内容の SHA-256 から短いハッシュを作り、
// sw.js の `const VERSION = '…'` を `<base>+<hash8>` にする。--check は今の内容とずれていれば exit 1(書き換えない)。
// ファイルを直したら、デプロイの前にこれを実行する(実行は指揮官)。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_BASE = '3.0.0';
const VERSION_RE = /const VERSION\s*=\s*'([^']*)'/;

export function parseFiles(sw) {
  const i = sw.indexOf('const FILES');
  const src = sw.slice(i, sw.indexOf('];', i));
  return [...new Set([...src.matchAll(/'([^']+)'/g)].map(m => m[1]))].filter(f => f !== './');
}
// 各ファイルの「パス + 内容の SHA-256」を並べてもう一度ハッシュ(順番は FILES の並びによらない)
export function hashOf(rootDir, files) {
  const h = crypto.createHash('sha256');
  for (const f of [...files].sort()) {
    h.update(f + '\0' + crypto.createHash('sha256').update(fs.readFileSync(path.join(rootDir, f))).digest('hex') + '\n');
  }
  return h.digest('hex').slice(0, 8);
}
export function expectedVersion(rootDir = root, base = DEFAULT_BASE) {
  const sw = fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8');
  return `${base}+${hashOf(rootDir, parseFiles(sw))}`;
}
export function currentVersion(rootDir = root) {
  const m = VERSION_RE.exec(fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8'));
  return m ? m[1] : null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const base = (args.find(a => a.startsWith('--base=')) || '').slice(7) || DEFAULT_BASE;
  const want = expectedVersion(root, base);
  const have = currentVersion(root);
  if (args.includes('--check')) {
    if (have !== want) { console.error(`版がずれています: sw.js=${have} / 内容=${want}。node marche/tools/bump_version.mjs を実行してください`); process.exit(1); }
    console.log('版は内容と合っています: ' + have);
  } else {
    const p = path.join(root, 'sw.js');
    const sw = fs.readFileSync(p, 'utf8');
    if (!VERSION_RE.test(sw)) { console.error('sw.js に const VERSION がありません'); process.exit(1); }
    if (have === want) console.log('変更なし: ' + have);
    else { fs.writeFileSync(p, sw.replace(VERSION_RE, `const VERSION = '${want}'`)); console.log(`${have} → ${want}`); }
  }
}
