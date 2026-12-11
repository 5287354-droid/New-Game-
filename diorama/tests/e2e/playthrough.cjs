// 通しプレイ: タイトル → 名前 → 自宅 → 最初の1体 → つみき野 → 配合 → ランプの森のぬし → ピンセット → 時計塔 → トケイモリ → エンディング → 図鑑とセーブ。
// window.__debug で、本物のゲームの関数(歩く・調べる・話す・戦う)を呼んで進める。歩く道はソルバーの手順(tools/solver/plans)。
// 使い方: (diorama で) python3 -m http.server 8104 & node tests/e2e/playthrough.cjs [--port 8104] [--headed]
// 要所のスクショを docs/shots/p3_*.png(横 1280×720 と 縦 390×844)。コンソールのエラーが 0 でなければ失敗。
const path = require('path');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }

const args = process.argv.slice(2);
const PORT = args.includes('--port') ? args[args.indexOf('--port') + 1] : '8104';
const URL = `http://localhost:${PORT}/index.html`;
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const LAUNCH = { executablePath: '/usr/bin/google-chrome', headless: !args.includes('--headed'), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] };

const errors = [];
const t0 = Date.now();
const say = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s]`, ...a);
function watch(page, tag) {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
  page.on('requestfailed', (r) => { if (!r.url().includes('favicon')) errors.push(`${tag} requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${tag} http ${r.status()}: ${r.url()}`); });
}
const D = (page, fn, arg) => page.evaluate(fn, arg);
async function shot(page, name) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(SHOTS, `p3_${name}.png`) }); say('📷', name); }
async function idle(page) { await D(page, () => window.__debug.waitIdle(180000)); }
async function status(page) { return D(page, () => window.__debug.status()); }
function expect(cond, msg) { if (!cond) throw new Error('確認に失敗: ' + msg); say('OK', msg); }

async function battleByHand(page, who, name) {
  // 手で1ターン: コマンドの窓が出るのを待って スクショ → たたかう を A で選ぶ。あとはおまかせ
  await D(page, () => { window.__debug.auto(false); });
  await D(page, (w) => { window.__battleDone = window.__debug.battleWith(w).then((r) => (window.__battleResult = r)); }, who);
  await page.waitForSelector('.ui-bt__cmd', { timeout: 240000 });
  await shot(page, name);
  for (let i = 0; i < 8; i++) {
    const open = await page.$('.ui-bt__cmd, .ui-bt .is-target');
    if (!open) break;
    await page.keyboard.press('z');
    await page.waitForTimeout(150);
  }
  await D(page, () => { window.__debug.auto(true, { speed: 8 }); });
  await page.waitForFunction(() => window.__battleResult, null, { timeout: 180000 });
  const r = await D(page, () => window.__battleResult);
  await idle(page);
  return r;
}

const SAVE_FILE = path.join(require('os').tmpdir(), 'diorama_clear_save.json');
(async () => {
  const browser = await chromium.launch(LAUNCH);
  // --portrait-only: 前に通したときのクリアずみのセーブで、縦の画面だけ確かめる
  if (!args.includes('--portrait-only')) await landscape(browser);
  await portrait(browser);
  await browser.close();
  const errs = errors.filter((e) => !/GL Driver Message/.test(e));
  say(`コンソールのエラー ${errs.length} 件`);
  for (const e of errs) console.log('  ' + e);
  if (errs.length) process.exit(1);
  say('通しプレイ OK');
})().catch((e) => { console.error('失敗:', e.message); for (const x of errors) console.log('  ' + x); process.exit(1); });

async function landscape(browser) {
  // ---------------------------------------------------------------- 横
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, '横');
  await page.goto(URL + '?nosw');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 90000 });
  await D(page, () => { localStorage.clear(); window.__debug.game.R.setQuality('low'); });
  await page.waitForSelector('.ui-title', { timeout: 30000 });
  await shot(page, 'title_land');

  // タイトル: A(Z)で「はじめから」→ 名前シールの「けってい」
  await page.keyboard.press('z');
  await page.waitForSelector('.ui-name', { timeout: 10000 });
  await shot(page, 'name_land');
  await D(page, () => window.__debug.auto(true, { speed: 8 }));
  await page.click('.ui-name button.ui-btn--ink');
  await page.mouse.move(2, 2);
  await idle(page);
  let s = await status(page);
  expect(s.area === 'village' && s.flags.includes('wokeUp'), '自宅で目覚めた');
  await shot(page, 'home_land');

  // 親方から最初の1体(ネジコ)
  await D(page, () => { window.__debug.choices([0]); return window.__debug.talkTo('master'); });
  s = await status(page);
  expect(s.flags.includes('gotStarter') && s.party.length === 1 && s.party[0].startsWith('nejiko'), '最初の1体: ' + s.party);
  // 村長 → つみき野がひらく
  await D(page, () => window.__debug.talkTo('chief'));
  s = await status(page);
  expect(s.flags.includes('openTsumiki'), '村長と話して つみき野がひらく');
  await shot(page, 'village_land');

  // 通しの自動テストでは、自動の戦闘で負けないように仲間を足す(__debug.addMon / setLv)
  await D(page, () => { const d = window.__debug; d.setLv(d.state().party[0], 12); d.addMon('koroishi', 12); d.addMon('perari', 12); d.healAll(); });

  // 村の南の出口 → 作業台 → つみき野
  await D(page, () => { window.__debug.choices([1]); });
  await D(page, () => window.__debug.walk([0, 23, 38]).catch((e) => e.message));
  await idle(page);
  s = await status(page);
  expect(s.area === 'tsumiki', '作業台から つみき野へ');
  await shot(page, 'tsumiki_land');

  // つみき野: ソルバーの手順でゴールまで(回転台を6回)→ 村へもどる
  await D(page, () => window.__debug.choices([0]));
  const r1 = await D(page, () => window.__debug.playPlan('tsumiki', 'ts_goal'));
  say('つみき野', JSON.stringify(r1).slice(0, 200));
  s = await status(page);
  expect(s.flags.includes('clearTsumiki') && s.area === 'village', 'つみき野のつなぎ目を直して村へ');

  // 村長に報告 → 森 / 親方 → 配合
  await D(page, () => window.__debug.talkTo('chief'));
  await D(page, () => window.__debug.talkTo('master'));
  s = await status(page);
  expect(s.flags.includes('openForest') && s.flags.includes('breedUnlocked'), '森がひらき、配合を教わった');
  // 配合: 台の見開きのスクショ → ネジコ × マッチボウ = ヌイヘビ
  await D(page, () => { window.__debug.addMon('matchbo', 10); window.__debug.game.flowRun(() => window.__debug.game.openBreedUI()); });
  await page.waitForSelector('.ui-br', { timeout: 10000 });
  await shot(page, 'breed_land');
  await page.keyboard.press('Escape'); await page.keyboard.press('x'); await page.keyboard.press('x'); await page.keyboard.press('x');
  await page.waitForTimeout(300);
  const bred = await D(page, () => { const d = window.__debug; const st = d.state(); const a = st.party.find((u) => st.monsters[u].sp === 'nejiko'); const b = st.party.find((u) => st.monsters[u].sp === 'matchbo'); return d.breed(a, b, { parts: [{ from: 'a', slot: 'back' }] }); });
  expect(bred.ok && bred.child.sp === 'nuihebi', '配合でヌイヘビが生まれる');

  // 戦闘(手で1ターン → おまかせ)のスクショ
  await D(page, () => { const d = window.__debug; d.addMon('hibachineko', 20); d.addMon('hotarubin', 20); d.addMon('nuihebi', 20); const st = d.state(); d.game.save.party = st.party.slice(-3).concat(st.party.slice(0, -3)).slice(0, 6); d.healAll(); });
  const rb = await battleByHand(page, [{ sp: 'jarihebi', lv: 10 }, { sp: 'inky', lv: 10 }, { sp: 'felton', lv: 10 }], 'battle_land');
  expect(['win', 'scout'].includes(rb), '野生の戦闘に勝つ: ' + rb);

  // 作業台 → ランプの森 → ぬし カゲボウシ
  await D(page, () => { window.__debug.choices([2]); return window.__debug.walk([0, 23, 38]).catch((e) => e.message); });
  await idle(page);
  s = await status(page);
  expect(s.area === 'forest', 'ランプの森へ');
  await shot(page, 'forest_land');
  const r2 = await D(page, () => window.__debug.playPlan('forest', 'fo_boss'));
  say('森', JSON.stringify(r2).slice(0, 200));
  s = await status(page);
  expect(s.flags.includes('beatKageboushi'), 'ぬし カゲボウシに勝つ');

  // 村へ(作業台)→ 親方からピンセット → 時計塔の入口の軸に歯車
  await D(page, () => { window.__debug.choices([0]); return window.__debug.workbench(); });
  await idle(page);
  await D(page, () => window.__debug.talkTo('master'));
  s = await status(page);
  expect(s.flags.includes('gotTweezers'), 'ピンセットをもらう');
  const r3 = await D(page, () => window.__debug.playPlan('village', 'v_exit_tower_23'));
  say('村→塔', JSON.stringify(r3).slice(0, 200));
  s = await status(page);
  expect(s.flags.includes('openTower') && s.area === 'tower', '歯車をはめて 時計塔へ');
  await shot(page, 'tower_land');

  // 時計塔: ボス トケイモリ
  await D(page, () => { const d = window.__debug; for (const sp of ['burikishi', 'nuihebi', 'kamishibai']) d.addMon(sp, 30); const st = d.state(); d.game.save.party = st.party.slice(-3).concat(st.party.slice(0, -3)).slice(0, 6); d.healAll(); });
  const r4 = await D(page, () => window.__debug.playPlan('tower', 'tw_boss'));
  say('塔', JSON.stringify(r4).slice(0, 200));
  s = await status(page);
  expect(s.flags.includes('beatTokeimori'), 'ボス トケイモリに勝つ');
  expect(['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6'].every((f) => s.flags.includes(f)), '塔の2〜6階に着いた旗');

  // 文字盤 → エンディング → セーブ
  await D(page, () => window.__debug.choices([0]));
  // ボスの部屋の文字盤をタップ(となりまで歩いて調べる)
  const r5 = await D(page, () => window.__debug.talkTo('tw_clock'));
  say('文字盤', JSON.stringify(r5).slice(0, 200));
  s = await status(page);
  expect(s.flags.includes('ending'), 'エンディング');
  const saved = await D(page, () => !!localStorage.getItem('diorama.save.v1') && JSON.parse(localStorage.getItem('diorama.save.v1')).flags.ending === true);
  expect(saved, 'クリアの記録を手動セーブ');
  await D(page, () => { window.__debug.auto(false); window.__debug.dex(); });
  await page.waitForSelector('.ui-dex', { timeout: 10000 });
  await shot(page, 'dex_land');
  await page.keyboard.press('x');
  await idle(page);
  await D(page, () => window.__debug.menu());
  await page.waitForSelector('.ui-menu', { timeout: 10000 });
  await shot(page, 'menu_land');
  await page.keyboard.press('x');
  fs.writeFileSync(SAVE_FILE, await D(page, () => localStorage.getItem('diorama.save.v1')));
  await page.close();
}

async function portrait(browser) {
  let s;

  // ---------------------------------------------------------------- 縦(つづきから)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p2 = await ctx.newPage();
  watch(p2, '縦');
  // 横で通したクリアずみのセーブを持ちこむ
  await p2.goto(URL + '?nosw');
  await p2.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 90000 });
  if (!fs.existsSync(SAVE_FILE)) {
    // 横を通していないとき: __debug でクリアずみの状態を作ってセーブする
    await D(p2, async () => {
      const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
      await d.newGame('ピン'); await d.waitIdle();
      d.skipTo('ending'); for (const f of ['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6', 'ending']) d.setFlag(f);
      for (const [sp, lv] of [['burikishi', 24], ['nuihebi', 22], ['kamishibai', 21]]) d.addMon(sp, lv);
      await d.goto('tower', { at: [5, 12, 12] }); await d.waitIdle(); d.save('manual');
    });
    fs.writeFileSync(SAVE_FILE, await D(p2, () => localStorage.getItem('diorama.save.v1')));
  }
  await D(p2, (t) => { localStorage.clear(); localStorage.setItem('diorama.save.v1', t); }, fs.readFileSync(SAVE_FILE, 'utf8'));
  await p2.reload();
  await p2.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 90000 });
  await D(p2, () => window.__debug.game.R.setQuality('low'));
  await p2.waitForSelector('.ui-title', { timeout: 30000 });
  await shot(p2, 'title_port');
  // 「つづきから」をタップ
  await p2.tap('.ui-title .ui-sel >> nth=1');
  await D(p2, () => { window.__debug.auto(true, { speed: 8 }); return window.__debug.waitIdle(180000); });
  s = await status(p2);
  expect(s.flags.includes('ending') && s.area === 'tower', '縦: つづきから(クリアずみのセーブ)');
  await shot(p2, 'tower_port');
  await D(p2, () => window.__debug.goto('village', { entry: 'south' }));
  await idle(p2);
  await shot(p2, 'village_port');
  await D(p2, () => window.__debug.goto('forest', { entry: 'south' }));
  await idle(p2);
  await shot(p2, 'forest_port');
  await battleByHand(p2, [{ sp: 'koroishi', lv: 8 }, { sp: 'nejiko', lv: 8 }], 'battle_port');
  await D(p2, () => { window.__debug.auto(false); window.__debug.menu(); });
  await p2.waitForSelector('.ui-menu', { timeout: 10000 });
  await shot(p2, 'menu_port');
  await p2.keyboard.press('x');
  await idle(p2);
  await D(p2, () => { window.__debug.dex(); });
  await p2.waitForSelector('.ui-dex', { timeout: 10000 });
  await shot(p2, 'dex_port');
  await ctx.close();
}
