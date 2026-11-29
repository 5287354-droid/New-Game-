// TZ=Asia/Tokyo node marche/tests/run.mjs  — tests/*.test.mjs をすべて実行(TZ 未指定でも自動で日本時間にする)
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
// 時刻のテストは日本時間で動かす。TZ が違えば TZ=Asia/Tokyo で自分を起動し直す
if (process.env.TZ !== 'Asia/Tokyo') {
  const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, TZ: 'Asia/Tokyo' } });
  process.exit(r.status ?? 1);
}
import { TESTS } from './harness.mjs';
const dir = dirname(fileURLToPath(import.meta.url));
const only = process.argv[2];
for (const f of readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort()) {
  if (only && !f.includes(only)) continue;
  const before = TESTS.length;
  await import(pathToFileURL(join(dir, f)).href);
  for (let i = before; i < TESTS.length; i++) TESTS[i].file = f;
}
let pass = 0, fail = 0;
for (const t of TESTS) {
  try { await t.fn(); pass++; }
  catch (e) { fail++; console.log(`✗ [${t.file}] ${t.name}\n   ${e.message}`); }
}
console.log(`${pass} 件合格 / ${fail} 件失敗`);
process.exit(fail ? 1 : 0);
