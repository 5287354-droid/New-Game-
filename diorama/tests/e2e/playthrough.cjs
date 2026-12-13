// 通しプレイ: タイトル → 名前 → 自宅 → 最初の1体 → つみき野 → 配合 → ランプの森のぬし → ピンセット → 時計塔 → トケイモリ → エンディング → 図鑑とセーブ。
// window.__debug で、本物のゲームの関数(歩く・調べる・話す・戦う)を呼んで進める。歩く道はソルバーの手順(tools/solver/plans)。
// 使い方: (diorama で) python3 -m http.server 8104 & node tests/e2e/playthrough.cjs [--port 8104] [--headed]
// 要所のスクショを docs/shots/p3_*.png(横 1280×720 と 縦 390×844・タッチ)。コンソールのエラーが 0 でなければ失敗。
// 仲間を足したり Lv を上げたりはしない(水増しなし)。足りなければ、そのエリアでふつうに戦い・スカウトして育てる(__debug.grind)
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

const SAVE_FILE = path.join(require('os').tmpdir(), 'diorama_clear_save.json');
(async () => {
  const browser = await chromium.launch(LAUNCH);
  // --portrait-only: 縦の画面の通し(新しく始めて つみき野まで)だけ / --landscape-only: 横だけ
  if (!args.includes('--landscape-only')) await portrait(browser);
  if (!args.includes('--portrait-only')) await landscape(browser);
  await browser.close();
  const errs = errors.filter((e) => !/GL Driver Message/.test(e));
  say(`コンソールのエラー ${errs.length} 件`);
  for (const e of errs) console.log('  ' + e);
  if (errs.length) process.exit(1);
  say('通しプレイ OK');
})().catch((e) => { console.error('失敗:', e.message); for (const x of errors) console.log('  ' + x); process.exit(1); });

// 負けたら育ててもう一度(ふつうの遊び手と同じ)。fn は playPlan など。育てる Lv を1ずつ上げる
// 本物のメニューの5項目を、ひとつずつ開いて Esc で閉じる(監査 R4-L2)。tap=true は縦のタッチ(≡ と項目をタップ)
async function menuItems(page, tag, tap) {
  const layers = () => page.evaluate(() => document.querySelectorAll('.ui-layer').length);
  for (const [name, sel] of [['なかま', '.ui-sheet'], ['どうぐ', '.ui-sheet'], ['図鑑', '.ui-dex'], ['設定', '.ui-sheet'], ['セーブ', '.ui-inn']]) {
    if (tap) await page.tap('.ui-pad__menu').catch(() => {}); else await page.keyboard.press('Escape');
    const open = await page.waitForSelector('.ui-menu', { timeout: 10000 }).then(() => true).catch(() => false);
    expect(open, `${tag}: メニューが開く(${name} の前)`);
    if (!open) continue;
    await page.waitForTimeout(400);
    const n0 = await layers();
    const item = page.locator('.ui-menu .ui-part', { hasText: name }).first();
    if (tap) await item.tap(); else await item.click();
    const shown = await page.waitForSelector(sel, { timeout: 10000 }).then(() => true).catch(() => false);
    expect(shown, `${tag}: メニューの「${name}」が開く`);
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await page.waitForSelector(sel, { state: 'detached', timeout: 10000 }).catch(() => {});
    await page.waitForFunction((n) => document.querySelectorAll('.ui-layer').length <= n, n0, { timeout: 10000 }).catch(() => {});
    expect((await layers()) <= n0 && !(await page.$(sel)), `${tag}: 「${name}」が Esc で閉じる`);
    if (await page.$('.ui-menu')) await page.keyboard.press('Escape');   // 図鑑はメニューを閉じてから開くので、もどる先がない
    const closed = await page.waitForSelector('.ui-menu', { state: 'detached', timeout: 10000 }).then(() => true).catch(() => false);
    expect(closed, `${tag}: メニューが Esc で閉じる(${name} のあと)`);
  }
}

async function tryUntil(page, label, area, minLv, fn, tries = 5) {
  for (let k = 0; k < tries; k++) {
    const r = await fn().then((x) => ({ ok: true, x })).catch((e) => ({ ok: false, e: e.message }));
    if (r.ok) { say(label, `${k + 1}回目で成功`); return r.x; }
    say(label, `${k + 1}回目は失敗: ${r.e.slice(0, 160)}`);
    expect(/負けて宿屋/.test(r.e), label + ' の失敗は負けによるもの');
    const g = await D(page, ([a, lv]) => window.__debug.grind(a, { minLv: lv, scoutTo: 3 }), [area, minLv + k + 1]);
    say('育てる', JSON.stringify(g));
  }
  throw new Error(label + ' に勝てない');
}
async function grind(page, area, minLv, scoutTo = 3) {
  const g = await D(page, ([a, lv, sc]) => window.__debug.grind(a, { minLv: lv, scoutTo: sc, maxBattles: 120 }), [area, minLv, scoutTo]);
  say('育てる', area, JSON.stringify(g));
  return g;
}

async function landscape(browser) {
  let s;
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, '横');
  await page.goto(URL + '?nosw&q=low');
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 90000 });
  await D(page, () => localStorage.clear());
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
  s = await status(page);
  expect(s.area === 'village' && s.flags.includes('wokeUp'), '自宅で目覚めた');
  await shot(page, 'home_land');

  // 親方から最初の1体(ネジコ)→ 村長 → つみき野がひらく
  await D(page, () => { window.__debug.choices([0]); return window.__debug.talkTo('master'); });
  s = await status(page);
  expect(s.flags.includes('gotStarter') && s.party.length === 1 && s.party[0].startsWith('nejiko'), '最初の1体: ' + s.party);
  await D(page, () => window.__debug.talkTo('chief'));
  s = await status(page);
  expect(s.flags.includes('openTsumiki'), '村長と話して つみき野がひらく');
  await shot(page, 'village_land');

  // 村の南の出口 → 作業台 → つみき野
  await D(page, () => { window.__debug.choices([1]); return window.__debug.walk([0, 23, 38]).catch((e) => e.message); });
  await idle(page);
  s = await status(page);
  expect(s.area === 'tsumiki', '作業台から つみき野へ');
  await shot(page, 'tsumiki_land');

  // つみき野: 戦ってスカウトして育てる(水増しなし)→ 手順でゴール → 村へ
  await grind(page, 'tsumiki', 10, 3);
  await D(page, () => window.__debug.healTrip('tsumiki'));
  await tryUntil(page, 'つみき野のゴール', 'tsumiki', 10, () => D(page, () => { window.__debug.choices([0]); return window.__debug.playPlan('tsumiki', 'ts_goal'); }));
  s = await status(page);
  expect(s.flags.includes('clearTsumiki') && s.area === 'village', 'つみき野のつなぎ目を直して村へ');

  // 村長に報告 → 森 / 親方 → 配合を教わる(Lv10 の仲間がいる)
  await D(page, () => window.__debug.talkTo('chief'));
  await D(page, () => window.__debug.talkTo('master'));
  s = await status(page);
  expect(s.flags.includes('openForest') && s.flags.includes('breedUnlocked'), '森がひらき、配合を教わった');
  await D(page, () => { window.__debug.game.flowRun(() => window.__debug.game.openBreedUI()); });
  await page.waitForSelector('.ui-br', { timeout: 10000 });
  await shot(page, 'breed_land');
  for (let i = 0; i < 4; i++) { await page.keyboard.press('x'); await page.waitForTimeout(150); }
  await idle(page);

  // ランプの森: 育てる → ぬし カゲボウシ(負けたら育てて再挑戦)
  await D(page, () => window.__debug.innStay());
  await D(page, () => { window.__debug.choices([2]); return window.__debug.walk([0, 23, 38]).catch((e) => e.message); });
  await idle(page);
  s = await status(page);
  expect(s.area === 'forest', 'ランプの森へ');
  await shot(page, 'forest_land');
  await grind(page, 'forest', 14, 4);
  // 手で1ターンだけ戦う(コマンドの窓のスクショ)
  await battleShotInField(page, 'battle_land');
  await D(page, () => window.__debug.healTrip('forest'));
  await tryUntil(page, 'カゲボウシ', 'forest', 14, async () => {
    await D(page, () => window.__debug.healTrip('forest'));
    return D(page, () => window.__debug.playPlan('forest', 'fo_boss'));
  });
  s = await status(page);
  expect(s.flags.includes('beatKageboushi'), 'ぬし カゲボウシに勝つ');

  // 村へ → 親方からピンセット → 時計塔の入口の軸に歯車 → 塔へ
  await D(page, () => window.__debug.healTrip('village'));
  await D(page, () => window.__debug.talkTo('master'));
  s = await status(page);
  expect(s.flags.includes('gotTweezers'), 'ピンセットをもらう');
  await D(page, () => window.__debug.playPlan('village', 'v_exit_tower_23'));
  s = await status(page);
  expect(s.flags.includes('openTower') && s.area === 'tower', '歯車をはめて 時計塔へ');
  await shot(page, 'tower_land');

  // 時計塔: 育てる → トケイモリ。1回目は「先頭が倒れたまま」で挑む(監査 C1 の場面)
  await grind(page, 'tower', 16, 4); // 塔に着いたときは Lv13〜16。登る途中の戦いで +1〜2(BALANCE §11)
  await D(page, () => window.__debug.healTrip('tower'));
  let first = true;
  await tryUntil(page, 'トケイモリ', 'tower', 16, async () => {
    if (!first) await D(page, () => window.__debug.healTrip('tower'));
    await D(page, (f) => { const d = window.__debug; if (f) { const st = d.state(); st.monsters[st.party[0]].hp = 0; } }, first);
    first = false;
    return D(page, () => window.__debug.playPlan('tower', 'tw_boss'));
  }, 6);
  s = await status(page);
  expect(s.flags.includes('beatTokeimori'), 'ボス トケイモリに勝つ');
  expect(['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6'].every((f) => s.flags.includes(f)), '塔の2〜6階に着いた旗');

  // 文字盤 → エンディング → セーブ
  await D(page, () => window.__debug.choices([0]));
  await D(page, () => window.__debug.talkTo('tw_clock'));
  s = await status(page);
  expect(s.flags.includes('ending'), 'エンディング');
  const saved = await D(page, () => !!localStorage.getItem('diorama.save.v1') && JSON.parse(localStorage.getItem('diorama.save.v1')).flags.ending === true);
  expect(saved, 'クリアの記録を手動セーブ');
  // クリアのあとの配合(Lv10 以上の2体)
  const bred = await D(page, () => {
    const d = window.__debug; const st = d.state();
    const ok = st.party.concat(st.box).filter((u) => st.monsters[u].lv >= 10);
    return ok.length >= 2 ? d.breed(ok[ok.length - 1], ok[ok.length - 2], { parts: [{ from: 'a', slot: 'back' }] }) : { ok: false, why: 'Lv10 が2体いない' };
  });
  expect(bred.ok, '配合で子が生まれる: ' + (bred.child?.sp || bred.why));
  // 本物のメニューから図鑑へ(Esc → 「図鑑」をクリック)。__debug.dex() は使わない(監査 R3-H1・R3-M3)
  await D(page, () => { window.__debug.auto(false); });
  await idle(page);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.ui-menu', { timeout: 10000 });
  await shot(page, 'menu_land');
  await page.locator('.ui-menu .ui-part', { hasText: '図鑑' }).first().click();
  const dexOpen = await page.waitForSelector('.ui-dex', { timeout: 10000 }).then(() => true).catch(() => false);
  expect(dexOpen, 'メニューの「図鑑」で図鑑が開く');
  await shot(page, 'dex_land');
  await page.keyboard.press('Escape');
  const dexClosed = await page.waitForSelector('.ui-dex', { state: 'detached', timeout: 10000 }).then(() => true).catch(() => false);
  expect(dexClosed, 'Esc で図鑑が閉じる');
  await menuItems(page, '横', false);
  say('記録', JSON.stringify(await D(page, () => { const st = window.__debug.state(); return { stats: st.stats, gold: st.gold, party: window.__debug.status().party }; })));
  fs.writeFileSync(SAVE_FILE, await D(page, () => localStorage.getItem('diorama.save.v1')));
  await page.close();
}

// フィールドの魔物に触れて、1ターン目だけ手で(たたかう)→ あとはおまかせ
async function battleShotInField(page, name) {
  await D(page, () => { window.__debug.auto(false); });
  await D(page, () => { window.__hunt = window.__debug.hunt(); });
  const got = await page.waitForSelector('.ui-bt__cmd', { timeout: 240000 }).then(() => true).catch(() => false);
  if (got) {
    await shot(page, name);
    for (let i = 0; i < 8; i++) { if (!(await page.$('.ui-bt__cmd, .ui-bt .is-target'))) break; await page.keyboard.press('z'); await page.waitForTimeout(150); }
  }
  await D(page, () => { window.__debug.auto(true, { speed: 8 }); });
  await D(page, () => window.__hunt);
  await idle(page);
}

async function portrait(browser) {
  let s;
  // 縦 390×844・タッチ: 新しく始めて、最初のエリア(つみき野)で戦うまで
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p2 = await ctx.newPage();
  watch(p2, '縦');
  await p2.goto(URL + '?nosw&q=low');
  await p2.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 90000 });
  await D(p2, () => localStorage.clear());
  await p2.reload();
  await p2.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 90000 });
  await p2.waitForSelector('.ui-title', { timeout: 30000 });
  await shot(p2, 'title_port');
  await p2.tap('.ui-title .ui-sel >> nth=0');
  await p2.waitForSelector('.ui-name', { timeout: 10000 });
  await D(p2, () => window.__debug.auto(true, { speed: 8 }));
  await p2.tap('.ui-name button.ui-btn--ink');
  await D(p2, () => window.__debug.waitIdle(180000));
  s = await status(p2);
  expect(s.area === 'village' && s.flags.includes('wokeUp'), '縦: 自宅で目覚めた');
  const log = await D(p2, () => [...document.querySelectorAll('.ui-dlg__text')].map((e) => e.textContent).join(' '));
  await shot(p2, 'home_port');
  // ≡ をタップしてメニュー(監査 C2 の場面。開かなければ報告)
  await D(p2, () => window.__debug.auto(false));
  await p2.tap('.ui-pad__menu').catch(() => {});
  const menuOpen = await p2.waitForSelector('.ui-menu', { timeout: 10000 }).then(() => true).catch(() => false);
  expect(menuOpen, '縦: ≡ をタップしてメニューが開く(監査 C2)');
  if (menuOpen) { await shot(p2, 'menu_port'); await p2.keyboard.press('Escape'); await p2.waitForSelector('.ui-menu', { state: 'detached', timeout: 10000 }).catch(() => {}); }
  await menuItems(p2, '縦', true);
  await D(p2, () => window.__debug.auto(true, { speed: 8 }));
  await D(p2, () => window.__debug.waitIdle(60000).catch(() => 0));
  await D(p2, () => { window.__debug.choices([1]); return window.__debug.talkTo('master'); });
  s = await status(p2);
  expect(s.flags.includes('gotStarter') && s.party[0].startsWith('perari'), '縦: 最初の1体(ペラリ)');
  await D(p2, () => window.__debug.talkTo('chief'));
  await shot(p2, 'village_port');
  await D(p2, () => { window.__debug.choices([1]); return window.__debug.walk([0, 23, 38]).catch((e) => e.message); });
  await D(p2, () => window.__debug.waitIdle(120000));
  s = await status(p2);
  expect(s.area === 'tsumiki', '縦: つみき野へ');
  await shot(p2, 'tsumiki_port');
  await battleShotInField(p2, 'battle_port');
  s = await status(p2);
  expect(s.battle === null, '縦: つみき野で戦って、フィールドにもどる');
  await ctx.close();
}
