// すべてのテストを順に走らせる: node dousetsu/tools/test/run.mjs
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const jobs = [
  ['到達性ソルバー', 'solver.test.mjs'], ['ソルバー(負例)', 'solver.neg.test.mjs'], ['単体(お題・同接・精算)', 'unit.test.mjs'], ['セーブ', 'save.test.mjs'], ['締め・加入・自動保存(1 枚ごとに読み直す。全章)', 'scenes.test.mjs'], ['コラボ(編成・交代・ファン・魅了・てぇてぇ・加入)', 'collab.test.mjs'], ['拡張段1(常連・ハプニング・編集・型)', 'exp.test.mjs'], ['章の土台・装備・塩対応・序盤', 'chapters.test.mjs'], ['拡張段3(配信デスク・機材26種・シナジー16組・案件)', 'desk.test.mjs'], ['Service Worker', 'sw.test.mjs'], ['敵の絵の表・設定', 'art.test.mjs'], ['第1〜4章の景色', 'scenery.test.mjs'], ['メニュー全項目・道具(Playwright)', 'menu.pw.cjs'], ['タップ移動(Playwright)', 'tapmove.pw.cjs'], ['閉じて開きなおす(精算・締め・エンディング・はじめから。Playwright)', 'resume.pw.cjs'],
  ...['good', 'normal', 'turtle', 'lazy', 'noodai'].flatMap(s => [1, 2, 3].map(seed => [`自動プレイ ${s} seed${seed}`, 'autoplay.test.mjs', s, String(seed)])),
];
jobs.push(['選択の口(待ち行列・表・数え上げ・案内板・章の口)', 'choice.test.mjs']);
jobs.push(['選択の測り器(初配信・塔 1→30F)', '../sim/choice_meter.mjs', '--quick']);
jobs.push(['第2章ソルバー(81通り)','solver2.test.mjs']);
jobs.push(['第3章ソルバー(穴・はしご・トロッコ8通り・炎上)','solver3.test.mjs']);
jobs.push(['第3章の動き(燃料・穴・灯り台・トロッコ・セーブ)','ch3play.test.mjs']);
jobs.push(['第4章ソルバー(流砂・砂の水位 8 通り・橋・扉・陣・蜃気楼・撮れ高・食材)','solver4.test.mjs']);
jobs.push(['第4章 同時攻略(σ・陣・キラ歩・砂嵐・鉢合わせ・妨害・1 万回 bot)','race.test.mjs']);
jobs.push(['第4章 料理(56 通り → 24 品)','cook.test.mjs']);
jobs.push(['第4章の画面(シェアの帯 1 行・鉢合わせ/料理台が下 60%・Playwright)','ch4ui.pw.cjs']);
jobs.push(['第4章の動き(流砂・陣・鉢合わせ・橋・扉・水位・料理台・セーブ)','ch4play.test.mjs']);
for (const [st,sd] of [['normal',7],['good',3],['noodai',4],['lazy',2]]) jobs.push([`第2章 自動プレイ ${st} seed${sd}`,'autoplay2.test.mjs',st,String(sd)]);
for (const [st,sd] of [['normal',7],['good',3],['noodai',4],['lazy',2]]) jobs.push([`第3章 自動プレイ ${st} seed${sd}`,'autoplay3.test.mjs',st,String(sd)]);
jobs.push(['第4章の戦闘(ガルド・師弟・大蛇の裏切りと回線落ち・再戦・常連・料理の効果)','ch4battle.test.mjs']);
for (const [st,sd] of [['normal',7],['good',3],['noodai',4],['lazy',2]]) jobs.push([`第4章 自動プレイ ${st} seed${sd}`,'autoplay4.test.mjs',st,String(sd)]);
jobs.push(['第5章ソルバー(種つきの階・案内板・寄り道 12 型・25F 針・50F 月と門・75F 夢と現・100F)','solver5.test.mjs']);
jobs.push(['第5章 塔時刻・眠気・テンション・寝落ち・朝日(純粋な関数)','clock5.test.mjs']);
jobs.push(['第5章 種つきの階の生成(同じ種で同じ階・大きさ・型・仕掛け・案内板)','gen5.test.mjs']);
jobs.push(['第5章 後半(E69〜E88 通し・中ボス・覚醒戦・管理人・道具・常連・表現)','ch5story.test.mjs']);
jobs.push(['第5章 歌枠・掟・モデ効果(判定・威力・解禁・ハモる・月のマイク・掟 8 種・魅了)','song5.test.mjs']);
jobs.push(['第5章 歌枠の画面(縮む輪・下 35%・判定・サビ・おまかせ・調整・カラオケ・Playwright)','song.pw.cjs']);
jobs.push(['第5章の動き(企画・案内板・階の移動・眠気・寝落ち・仮眠・朝日・穴・針・昇降機)','ch5play.test.mjs']);
const FULL = process.argv.includes('--full');   // 本物のタップで通す E2E(約 3 分)は --full のときだけ
if (FULL) { jobs.push(['UI E2E(本物のタップ・Playwright)', 'ui_e2e.pw.cjs']); jobs.push(['メニュー・机の本物のタップ(Playwright)', 'menu.pw.cjs']); }
let fail = 0; const out = {};
// 画面を使わないテストは JOBS 本(既定 3)ずつ並べて走らせる。Playwright は待ち時間に弱いので、1 本ずつ別の列で
const run1 = ([name, file, ...args]) => new Promise(done => {
  const p = spawn(process.execPath, [path.join(dir, file), ...args]); let so = '', se = ''; p.stdout.on('data', d => { so += d; }); p.stderr.on('data', d => { se += d; });
  const to = setTimeout(() => p.kill('SIGKILL'), 600000);
  p.on('close', code => { clearTimeout(to); const ok = code === 0; if (!ok) fail++; out[name + args.join()] = so; const last = (so.trim().split('\n').pop() || '').slice(0, 110);
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? last : (se || so).split('\n').slice(0, 6).join(' | ')}`); done(); });
});
const lane = async q => { while (q.length) await run1(q.shift()); };
const pw = jobs.filter(j => j[1].endsWith('.cjs')), node = jobs.filter(j => !j[1].endsWith('.cjs'));
await Promise.all([lane(pw), ...Array.from({ length: Math.max(1, +(process.env.JOBS || 3)) }, () => lane(node))]);
// 決定性: 同じ種・同じ操作なら完全に同じ記録になる
const a = spawnSync(process.execPath, [path.join(dir, 'autoplay.test.mjs'), 'good', '7'], { encoding: 'utf8' }).stdout;
const b = spawnSync(process.execPath, [path.join(dir, 'autoplay.test.mjs'), 'good', '7'], { encoding: 'utf8' }).stdout;
const c = spawnSync(process.execPath, [path.join(dir, 'autoplay.test.mjs'), 'good', '8'], { encoding: 'utf8' }).stdout;
const det = a === b && a.length > 50; if (!det) fail++;
console.log(`${det ? 'PASS' : 'FAIL'}  決定性(同じ種で同じ結果) / 別の種では ${a === c ? '同じ(要確認)' : '結果が変わる'}`);
console.log(fail ? `NG ${fail}` : `ALL PASS (${jobs.length + 1} 件)`); process.exit(fail ? 1 : 0);
