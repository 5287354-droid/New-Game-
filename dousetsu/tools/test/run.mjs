// すべてのテストを順に走らせる: node dousetsu/tools/test/run.mjs
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const jobs = [
  ['到達性ソルバー', 'solver.test.mjs'], ['ソルバー(負例)', 'solver.neg.test.mjs'], ['単体(お題・同接・精算)', 'unit.test.mjs'], ['セーブ', 'save.test.mjs'], ['コラボ(編成・交代・ファン・魅了・てぇてぇ・加入)', 'collab.test.mjs'], ['拡張段1(常連・ハプニング・編集・型)', 'exp.test.mjs'], ['章の土台・装備・塩対応・序盤', 'chapters.test.mjs'], ['拡張段3(配信デスク・機材26種・シナジー16組・案件)', 'desk.test.mjs'], ['Service Worker', 'sw.test.mjs'], ['敵の絵の表・設定', 'art.test.mjs'], ['メニュー全項目・道具(Playwright)', 'menu.pw.cjs'], ['タップ移動(Playwright)', 'tapmove.pw.cjs'],
  ...['good', 'normal', 'turtle', 'lazy', 'noodai'].flatMap(s => [1, 2, 3].map(seed => [`自動プレイ ${s} seed${seed}`, 'autoplay.test.mjs', s, String(seed)])),
];
jobs.push(['第2章ソルバー(81通り)','solver2.test.mjs']);
jobs.push(['第3章ソルバー(穴・はしご・トロッコ8通り・炎上)','solver3.test.mjs']);
jobs.push(['第3章の動き(燃料・穴・灯り台・トロッコ・セーブ)','ch3play.test.mjs']);
for (const [st,sd] of [['normal',7],['good',3],['noodai',4],['lazy',2]]) jobs.push([`第2章 自動プレイ ${st} seed${sd}`,'autoplay2.test.mjs',st,String(sd)]);
for (const [st,sd] of [['normal',7],['good',3],['noodai',4],['lazy',2]]) jobs.push([`第3章 自動プレイ ${st} seed${sd}`,'autoplay3.test.mjs',st,String(sd)]);
const FULL = process.argv.includes('--full');   // 本物のタップで通す E2E(約 3 分)は --full のときだけ
if (FULL) { jobs.push(['UI E2E(本物のタップ・Playwright)', 'ui_e2e.pw.cjs']); jobs.push(['メニュー・机の本物のタップ(Playwright)', 'menu.pw.cjs']); }
let fail = 0; const out = {};
for (const [name, file, ...args] of jobs) {
  const r = spawnSync(process.execPath, [path.join(dir, file), ...args], { encoding: 'utf8', timeout: 600000 });
  const ok = r.status === 0; if (!ok) fail++;
  out[name + args.join()] = r.stdout; const last = (r.stdout.trim().split('\n').pop() || '').slice(0, 110);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? last : (r.stderr || r.stdout).split('\n').slice(0, 6).join(' | ')}`);
}
// 決定性: 同じ種・同じ操作なら完全に同じ記録になる
const a = spawnSync(process.execPath, [path.join(dir, 'autoplay.test.mjs'), 'good', '7'], { encoding: 'utf8' }).stdout;
const b = spawnSync(process.execPath, [path.join(dir, 'autoplay.test.mjs'), 'good', '7'], { encoding: 'utf8' }).stdout;
const c = spawnSync(process.execPath, [path.join(dir, 'autoplay.test.mjs'), 'good', '8'], { encoding: 'utf8' }).stdout;
const det = a === b && a.length > 50; if (!det) fail++;
console.log(`${det ? 'PASS' : 'FAIL'}  決定性(同じ種で同じ結果) / 別の種では ${a === c ? '同じ(要確認)' : '結果が変わる'}`);
console.log(fail ? `NG ${fail}` : `ALL PASS (${jobs.length + 1} 件)`); process.exit(fail ? 1 : 0);
