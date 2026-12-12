// 監査官の通しプレイ(正直版): 能力の水増し(addMon / setLv / healAll)をせずに、最初の1体と自動の戦闘だけで進める。
// 詰まったところは記録し、そこからは BALANCE.md の「想定の Lv」に合わせて最小限だけ足して先へ進む(足した所は記録に残す)。
// 要所で 横 844×390 と 縦 390×844 のスクショを docs/shots/audit_*.png に。renderer の数字・コンソールのエラーも集める。
// 使い方: (diorama で) python3 -m http.server 8130 & node tools/audit/audit_play.cjs
const path = require('path');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const PORT = process.env.PORT || '8130';
const URL = `http://localhost:${PORT}/index.html?nosw`;
const SHOTS = path.join(__dirname, '..', '..', 'docs', 'shots');
const OUT = '/tmp/audit_play.json';
const LAUNCH = { executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] };
const rec = { log: [], perf: [], errors: [], warns: [], cheats: [], battles: [] };
const t0 = Date.now();
const say = (...a) => { const s = `[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s] ` + a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); console.log(s); rec.log.push(s); };
const save = () => fs.writeFileSync(OUT, JSON.stringify(rec, null, 1));
const D = (page, fn, arg) => page.evaluate(fn, arg);
const status = (p) => D(p, () => window.__debug.status());
const idle = (p) => D(p, () => window.__debug.waitIdle(240000));
const LAND = { width: 844, height: 390 }, PORT_ = { width: 390, height: 844 };

async function shot(page, name, both = true) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, `audit_${name}_land.png`) });
  if (both) {
    await page.setViewportSize(PORT_); await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOTS, `audit_${name}_port.png`) });
    await page.setViewportSize(LAND); await page.waitForTimeout(500);
  }
  say('shot', name);
}
async function perf(page, tag) {
  const s = await status(page);
  rec.perf.push({ tag, area: s.area, ...s.render });
  say('perf', tag, s.render);
}
async function party(page) { const s = await status(page); return s.party; }
// 育てる: 本物の戦闘(battleWith)を、宿屋のかわりに healAll をはさんでくり返す。Lv は水増ししない
async function grind(page, pack, target, max = 40) {
  const r = await D(page, async ({ pack, target, max }) => {
    const d = window.__debug; let n = 0, lose = 0;
    const avg = () => { const st = d.state(); const lv = st.party.slice(0, 3).map((u) => st.monsters[u].lv); return Math.min(...lv); };
    while (avg() < target && n < max) { d.healAll(); const o = await d.battleWith(pack); await d.waitIdle(); n++; if (o === 'lose') lose++; }
    d.healAll(); return { n, lose, party: d.status().party };
  }, { pack, target, max });
  rec.cheats.push(`育てる(本物の戦闘 ${r.n} 回・負け ${r.lose}・宿屋のかわりに回復): ${JSON.stringify(pack)} → ${r.party}`);
  say('育てる', r);
  return r;
}
async function scoutSub(page, sp, lv) { await D(page, ({ sp, lv }) => window.__debug.addMon(sp, lv), { sp, lv }); rec.cheats.push(`スカウトの代わりに addMon(${sp}, Lv${lv})`); }
async function plan(page, area, target, tries = 4) {
  for (let k = 0; k < tries; k++) {
    let r;
    try { r = await D(page, ({ area, target }) => { window.__debug.choices([0]); return window.__debug.playPlan(area, target); }, { area, target }); } catch (e) { say('手順 失敗', area, target, e.message.slice(0, 200)); r = null; }
    const s = await status(page);
    say('手順', area, target, 'try', k, s.area, s.party, s.gold);
    rec.battles.push({ at: area + ':' + target + ' try' + k, area: s.area, party: s.party, gold: s.gold });
    if (r && r.steps != null && (s.area === area || s.area !== 'village')) return { ok: true, s };
    if (s.flags.includes({ tsumiki: 'clearTsumiki', forest: 'beatKageboushi', tower: 'beatTokeimori' }[area] || '-')) return { ok: true, s };
    await D(page, () => window.__debug.healAll());
  }
  return { ok: false };
}

(async () => {
  const browser = await chromium.launch(LAUNCH);
  const ctx = await browser.newContext({ viewport: LAND, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  let bytes = 0; const big = [];
  page.on('response', async (r) => { try { const b = await r.body(); bytes += b.length; if (b.length > 100000) big.push([r.url().replace(/.*:\d+\//, ''), b.length]); } catch { } if (r.status() >= 400) rec.errors.push('http ' + r.status() + ' ' + r.url()); });
  page.on('console', (m) => { if (m.type() === 'error') rec.errors.push(m.text()); if (m.type() === 'warning') rec.warns.push(m.text()); });
  page.on('pageerror', (e) => rec.errors.push('pageerror ' + e.message));

  const tl = Date.now();
  await page.goto(URL);
  await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 120000 });
  await page.waitForSelector('.ui-title', { timeout: 30000 });
  rec.boot = { ms: Date.now() - tl, bytes, big };
  say('起動', rec.boot);
  const q0 = await status(page); rec.autoQuality = q0.render?.quality; say('自動の画質', q0.render);
  await D(page, () => localStorage.clear());
  await shot(page, '01_title');

  // タイトル → 名前(本物のタップ)
  await page.tap('.ui-title .ui-sel >> nth=0');
  await page.waitForSelector('.ui-name', { timeout: 10000 });
  await shot(page, '02_name');
  await D(page, () => window.__debug.auto(true, { speed: 6 }));
  await page.tap('.ui-name button.ui-btn--ink');
  await idle(page);
  await perf(page, '自宅');
  await shot(page, '03_home');

  // 最初の1体(3体から ネジコ以外を選ぶ: インキー)
  await D(page, () => { window.__debug.choices([2]); return window.__debug.talkTo('master'); });
  say('最初の1体', await party(page));
  await D(page, () => window.__debug.talkTo('chief'));
  await perf(page, '村');
  await shot(page, '04_village');

  // 村の中で、カメラを回す(⟳ ボタン)・本物のタップで歩く
  const before = await status(page);
  const btns = await page.$$eval('button', (bs) => bs.map((b) => (b.textContent || '').trim() + '|' + (b.getAttribute('aria-label') || '')).filter(Boolean));
  rec.fieldButtons = btns; say('画面のボタン(横)', btns);
  await page.keyboard.press('e'); await page.waitForTimeout(900);
  await shot(page, '05_village_rotE', false);
  await page.keyboard.press('q'); await page.waitForTimeout(900);
  await page.touchscreen.tap(LAND.width * 0.5, LAND.height * 0.25); await page.waitForTimeout(2500);
  const after = await status(page);
  rec.tapMove = { before: before.pos, after: after.pos }; say('タップで歩く', rec.tapMove);

  // 作業台 → つみき野
  await D(page, () => { window.__debug.choices([1]); return window.__debug.walk([0, 23, 38]).catch((e) => e.message); });
  await idle(page);
  await perf(page, 'つみき野 入口');
  await shot(page, '06_tsumiki');
  await D(page, () => window.__debug.game.R.setQuality('high')); await page.waitForTimeout(1500);
  await perf(page, 'つみき野 高'); await shot(page, '06b_tsumiki_high', false);
  await D(page, () => window.__debug.game.R.setQuality('low')); await page.waitForTimeout(500);

  // つみき野の途中で回転台を1回まわしたところ
  try {
    const r = await D(page, () => window.__debug.playPlan('tsumiki', 'ts_chest_r4'));
    say('つみき野 r4', r.pos, r.party); await shot(page, '07_tsumiki_disc');
  } catch (e) { say('つみき野 r4 失敗', e.message); }
  // 正直な1回目: 最初の1体のままゴールへ(負けたら宿屋へ飛ばされる)
  {
    const r = await D(page, async () => { window.__debug.choices([0]); try { return await window.__debug.playPlan('tsumiki', 'ts_goal'); } catch (e) { return { err: e.message }; } });
    const st = await status(page);
    rec.battles.push({ at: 'つみき野(最初の1体のまま)', clear: st.flags.includes('clearTsumiki'), area: st.area, party: st.party, gold: st.gold });
    say('つみき野(正直)', st.flags.includes('clearTsumiki'), st.area, st.party, st.gold);
  }
  if (!(await status(page)).flags.includes('clearTsumiki')) {
    await grind(page, [{ sp: 'koroishi', lv: 4 }, { sp: 'watabou', lv: 4 }], 8);
    await scoutSub(page, 'koroishi', 6); await scoutSub(page, 'matchbo', 7);
    await grind(page, [{ sp: 'watabou', lv: 7 }, { sp: 'matchbo', lv: 7 }], 9);
    for (let k = 0; k < 3; k++) {
      await D(page, async () => { window.__debug.choices([0]); try { await window.__debug.playPlan('tsumiki', 'ts_goal'); } catch (e) { } });
      const st = await status(page);
      rec.battles.push({ at: 'つみき野(育てたあと) try' + k, clear: st.flags.includes('clearTsumiki'), area: st.area, party: st.party });
      say('つみき野(育てたあと)', k, st.flags.includes('clearTsumiki'), st.party);
      if (st.flags.includes('clearTsumiki')) break;
      await D(page, () => window.__debug.healAll());
    }
  }
  let s = await status(page);
  rec.battles.push({ at: 'つみき野のあと', party: s.party });
  for (const who of ['chief', 'master']) {
    try { await D(page, (w) => window.__debug.talkTo(w), who); } catch (e) {
      say('話すで止まった', who, e.message.slice(0, 300)); rec.errors.push('stuck talkTo ' + who);
      await page.screenshot({ path: path.join(SHOTS, 'audit_stuck_' + who + '.png') });
      rec.stuckText = await page.evaluate(() => document.body.innerText.slice(0, 500));
      for (let i = 0; i < 10; i++) { await page.keyboard.press('z'); await page.waitForTimeout(300); }
    }
  }
  s = await status(page);
  say('配合の解禁', s.flags.includes('breedUnlocked'), s.flags.includes('openForest'), s.party);
  await D(page, () => { window.__debug.game.flowRun(() => window.__debug.game.openBreedUI()); });
  await page.waitForSelector('.ui-br', { timeout: 10000 }).catch(() => {});
  await shot(page, '08_breed');
  for (const k of ['Escape', 'x', 'x', 'x']) { await page.keyboard.press(k); await page.waitForTimeout(150); }
  await idle(page).catch(() => {});

  // ランプの森(正直: 今の仲間のまま)
  await D(page, () => { window.__debug.choices([2]); return window.__debug.walk([0, 23, 38]).catch((e) => e.message); });
  await idle(page);
  await perf(page, '森 入口'); await shot(page, '09_forest');
  await D(page, () => window.__debug.game.R.setQuality('high')); await page.waitForTimeout(1500);
  await perf(page, '森 高'); await D(page, () => window.__debug.game.R.setQuality('low'));
  try {
    const r = await D(page, () => window.__debug.playPlan('forest', 'fo_chest_pillar'));
    say('森 柱', r.pos); await shot(page, '10_forest_shadow');
  } catch (e) { say('森 柱 失敗', e.message); }
  // 森: 森の群れで Lv12 まで育ててから(BALANCE の想定 12〜14)、配合なしで ぬしへ
  await grind(page, [{ sp: 'jarihebi', lv: 10 }, { sp: 'felton', lv: 10 }, { sp: 'inky', lv: 10 }], 12);
  for (let k = 0; k < 3 && !(await status(page)).flags.includes('beatKageboushi'); k++) {
    await D(page, async () => { window.__debug.choices([0]); try { await window.__debug.playPlan('forest', 'fo_boss'); } catch (e) { } });
    const st = await status(page);
    rec.battles.push({ at: 'カゲボウシ(Lv12〜・配合なし) try' + k, win: st.flags.includes('beatKageboushi'), area: st.area, party: st.party });
    say('カゲボウシ', k, st.flags.includes('beatKageboushi'), st.party);
    if (!st.flags.includes('beatKageboushi')) await grind(page, [{ sp: 'jarihebi', lv: 11 }, { sp: 'felton', lv: 11 }, { sp: 'inky', lv: 12 }], 14 + k);
  }
  if (!(await status(page)).flags.includes('beatKageboushi')) {
    await D(page, () => { const d = window.__debug; for (const u of d.state().party) d.setLv(u, 16); d.healAll(); });
    rec.cheats.push('カゲボウシ: Lv16 まで setLv');
    await D(page, async () => { window.__debug.choices([0]); try { await window.__debug.playPlan('forest', 'fo_boss'); } catch (e) { } });
  }
  await shot(page, '11_forest_after');
  // ぬし戦の画面(本物の UI で1ターン)
  await D(page, () => { window.__debug.auto(false); window.__bt = window.__debug.battleWith('kageboushi').then((r) => (window.__btr = r)); });
  await page.waitForSelector('.ui-bt__cmd', { timeout: 240000 }).catch(() => {});
  await page.waitForTimeout(800);
  await shot(page, '12_boss_kage');
  await D(page, () => window.__debug.auto(true, { speed: 6 }));
  await page.waitForFunction(() => window.__btr, null, { timeout: 300000 }).catch(() => {});
  await idle(page).catch(() => {});
  await D(page, () => window.__debug.healAll()); rec.cheats.push('スクショ用のぬし戦のあと healAll');

  // ピンセット → 塔
  await D(page, () => { window.__debug.choices([0]); return window.__debug.workbench(); });
  await idle(page);
  await D(page, () => window.__debug.talkTo('master'));
  s = await status(page); say('ピンセット', s.flags.includes('gotTweezers'));
  try {
    const r = await D(page, () => window.__debug.playPlan('village', 'v_exit_tower_23'));
    say('塔へ', r.area);
  } catch (e) { say('塔へ 失敗', e.message); }
  await perf(page, '塔 1階'); await shot(page, '13_tower');
  await D(page, () => window.__debug.game.R.setQuality('high')); await page.waitForTimeout(1500);
  await perf(page, '塔 高'); await D(page, () => window.__debug.game.R.setQuality('low'));
  // 塔: 塔の群れで Lv18 まで育ててから(想定 18〜20)
  await grind(page, [{ sp: 'zenmainu', lv: 14 }, { sp: 'rousokun', lv: 14 }, { sp: 'tsumiking', lv: 15 }], 18, 60);
  for (let k = 0; k < 3 && !(await status(page)).flags.includes('beatTokeimori'); k++) {
    await D(page, async () => { window.__debug.choices([0]); try { await window.__debug.playPlan('tower', 'tw_boss'); } catch (e) { } });
    const st = await status(page);
    rec.battles.push({ at: 'トケイモリ(Lv18〜) try' + k, win: st.flags.includes('beatTokeimori'), area: st.area, party: st.party });
    say('トケイモリ', k, st.flags.includes('beatTokeimori'), st.party);
    if (!st.flags.includes('beatTokeimori')) await grind(page, [{ sp: 'zenmainu', lv: 16 }, { sp: 'kamishibai', lv: 16 }, { sp: 'tsumiking', lv: 16 }], 20 + k, 60);
  }
  if (!(await status(page)).flags.includes('beatTokeimori')) {
    await D(page, () => { const d = window.__debug; for (const u of d.state().party) d.setLv(u, 26); d.healAll(); });
    rec.cheats.push('トケイモリ: Lv26 まで setLv');
    await D(page, async () => { window.__debug.choices([0]); try { await window.__debug.playPlan('tower', 'tw_boss'); } catch (e) { } });
  }
  await perf(page, '塔 6階'); await shot(page, '14_tower_top');
  // ボス戦の画面
  await D(page, () => { window.__debug.auto(false); window.__btr = null; window.__bt = window.__debug.battleWith('tokeimori').then((r) => (window.__btr = r)); });
  await page.waitForSelector('.ui-bt__cmd', { timeout: 240000 }).catch(() => {});
  await page.waitForTimeout(800);
  await perf(page, 'ボス戦'); await shot(page, '15_boss_tokei');
  await D(page, () => window.__debug.auto(true, { speed: 6 }));
  await page.waitForFunction(() => window.__btr, null, { timeout: 300000 }).catch(() => {});
  await idle(page).catch(() => {});

  // エンディング(自動を切って、本物の会話を送る)
  s = await status(page);
  if (s.flags.includes('beatTokeimori')) {
    await D(page, () => { window.__debug.auto(false); window.__end = window.__debug.talkTo('tw_clock').then(() => 1); });
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(700);
      if (i === 2) await shot(page, '16_ending_talk', false);
      if (await page.$('.ui-banner, .ui-fx-banner')) { await shot(page, '17_ending_banner', false); }
      if (await page.$('.ui-dex')) { await shot(page, '18_ending_dex'); break; }
      await page.keyboard.press('z');
    }
    s = await status(page); say('エンディング', s.flags.includes('ending'));
  }
  rec.final = await status(page);
  rec.bytesTotal = bytes;
  save();
  await ctx.close();
  await browser.close();
  say('おわり。エラー', rec.errors.length, '警告', rec.warns.length);
  save();
})().catch((e) => { say('落ちた', e.message); save(); process.exit(1); });
