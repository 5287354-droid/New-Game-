// ihatov マルシェ帳 E2E (Playwright)。単独実行: node marche/tests/e2e.mjs
// 中で python3 -m http.server を marche/ で起動し、終わったら止める。390x844 と 360x740 の2幅で通す。
// open-meteo への通信は page.route で偽の応答を返す。結果は標準出力と marche/docs/shots/v2/e2e-result.json。
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const HERE = dirname(fileURLToPath(import.meta.url));
// playwright を読む。通常の import が無理なら NODE_PATH の中から探す(グローバル導入に対応)
async function loadChromium() {
  try { const m = await import('playwright'); return m.chromium ?? m.default.chromium; } catch (e) { /* 次へ */ }
  for (const dir of (process.env.NODE_PATH || '').split(':').filter(Boolean)) {
    const f = join(dir, 'playwright', 'index.js');
    if (existsSync(f)) { const m = await import(pathToFileURL(f).href); return m.chromium ?? m.default.chromium; }
  }
  throw new Error('playwright が見つかりません(npm i playwright か NODE_PATH を確認)');
}
const chromium = await loadChromium();
const MARCHE = resolve(HERE, '..');
const SHOTS = join(MARCHE, 'docs', 'shots', 'v2');
const CHROME = process.env.MARCHE_CHROME || '/usr/bin/google-chrome';
const WIDTHS = process.env.MARCHE_ONLY_W ? [[390, 844], [360, 740]].filter(([w]) => String(w) === process.env.MARCHE_ONLY_W) : [[390, 844], [360, 740]];
const TMP = mkdtempSync(join(tmpdir(), 'marche-e2e-'));
mkdirSync(SHOTS, { recursive: true });

// ---------- 結果の記録 ----------
const RESULTS = [];   // {w, scen, name, ok, detail}
const ERRORS = [];    // {w, scen, where, text}
const TINY = [];      // {w, scen, screen, key, count}
const HSCROLL = [];   // {w, screen, sw, iw}
const BADNUM = [];    // {w, scen, combo, snippet}
const NOTES = [];     // 観察メモ(合否にしない)
let CUR = { w: 0, scen: '' };
let LAST = '';   // 直前に通った確認(失敗時の手がかり)
let BASE = '';

function check(name, ok, detail = '') {
  RESULTS.push({ ...CUR, name, ok: !!ok, detail: String(detail) });
  if (ok) LAST = name;
  console.log(`  ${ok ? '✓' : '✗'} [${CUR.w} ${CUR.scen}] ${name}${ok ? '' : ' :: ' + detail}`);
}
async function scen(id, title, fn) {
  CUR.scen = id;
  console.log(`\n== ${title} (${CUR.w}px)`);
  try { await fn(); }
  catch (e) { check(`${title} が最後まで進む`, false, `${e.message.split('\n')[0]} / 直前に通った確認: ${LAST}`); }
}

// ---------- 小さな道具 ----------
async function freePort() {
  return new Promise((res, rej) => {
    const s = createServer();
    s.on('error', rej);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
  });
}
async function startServer() {
  const port = await freePort();
  const proc = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: MARCHE, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/index.html`); if (r.ok) return { port, proc }; } catch (e) { /* まだ */ }
    await sleep(100);
  }
  proc.kill();
  throw new Error('http.server が起動しません');
}
async function until(fn, ms = 8000, what = '') {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < ms) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e.message; }
    await sleep(100);
  }
  throw new Error(`待ちきれません: ${what} (最後: ${String(last && last.message ? last.message : last)})`);
}
// 失敗したときに画面に何が出ているかを残す
const diag = async page => {
  const t = await page.locator('#toast').innerText().catch(() => '-');
  const m = await page.locator('main').innerText().catch(() => '-');
  const sb = await page.locator('.today-bar').innerText().catch(() => '');
  const dlg = await page.locator('.dialog').innerText().catch(() => '');
  if (dlg) return `dialog=「${dlg.replace(/\s+/g, ' ').slice(0, 120)}」 toast=「${t}」`;
  return `toast=「${t}」 today-bar=「${sb.replace(/\s+/g, ' ').slice(0, 80)}」 main=「${m.replace(/\s+/g, ' ').slice(0, 120)}」 url=${page.url().split('#')[1] || ''}`;
};
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await sleep(150); };
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `${CUR.w}-${name}.png`) });
const txt = async (loc) => ((await loc.first().innerText().catch(() => '')) || '').trim();
const BANNED = ['キャッシュレス', 'お釣り', '預かり', 'つり銭', '釣り銭', '在庫', '会計', '直前を取り消す', '今日の売上', 'タップで売れた', '現金'];
async function noBanned(page, screen) {
  const t = await page.locator('body').innerText();
  const hit = BANNED.filter(w => t.includes(w));
  check(`レジ・在庫の言葉が出ない [${screen}]`, hit.length === 0, hit.join(','));
}
const apiEval = (page, fn, arg) => page.evaluate(`(async()=>{const api=await import(new URL('app/ui/api.js',location.href).href);return (${fn.toString()})(api,${JSON.stringify(arg ?? null)});})()`);
const yen = n => (n < 0 ? '-' : '') + Math.abs(Math.round(n)).toLocaleString('en-US') + '円';

function watch(page, where) {
  page.on('pageerror', e => ERRORS.push({ ...CUR, where, text: 'pageerror: ' + e.message }));
  page.on('console', m => { if (m.type() === 'error') ERRORS.push({ ...CUR, where, text: 'console: ' + m.text() }); });
  page.on('requestfailed', r => { if (r.url().startsWith(BASE)) ERRORS.push({ ...CUR, where, text: 'requestfailed: ' + r.url() }); });
  page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(BASE)) ERRORS.push({ ...CUR, where, text: `HTTP ${r.status()}: ${r.url()}` }); });
}

// 天気 API の偽物(キー不要・オフライン固定)
async function newCtx(browser, extra = {}) {
  const [w, h] = CUR.size;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...extra });
  await ctx.route(/open-meteo\.com/, route => {
    const url = new URL(route.request().url());
    if (url.hostname.startsWith('geocoding')) {
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ results: [{ name: 'テスト公園', admin1: '千葉県', admin2: '千葉市', admin3: '美浜区', latitude: 35.64, longitude: 140.07 }] }) });
    }
    const day = url.searchParams.get('start_date') || '2026-01-01';
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ daily: { time: [day], weather_code: [1], temperature_2m_max: [18.4], temperature_2m_min: [9.2], precipitation_sum: [0] } }) });
  });
  return ctx;
}
async function newPage(ctx, where) { const page = await ctx.newPage(); page.setDefaultTimeout(10000); watch(page, where); return page; }

// 画面の監査: 横スクロールと 44px 未満のタップ対象
async function scanScreen(page, screen) {
  await sleep(250);
  const r = await page.evaluate(() => {
    const sw = document.scrollingElement.scrollWidth, iw = window.innerWidth;
    const els = [...document.querySelectorAll('button, a, input, select, textarea, summary')];
    const small = els.map(e => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') return null;
      if (r.width >= 44 && r.height >= 44) return null;
      const cls = (typeof e.className === 'string' ? e.className : '') || '';
      const label = (e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 14);
      return `${e.tagName.toLowerCase()}${cls ? '.' + cls.trim().split(/\s+/).join('.') : ''} "${label}" ${Math.round(r.width)}x${Math.round(r.height)}`;
    }).filter(Boolean);
    return { sw, iw, small };
  });
  if (r.sw > r.iw) HSCROLL.push({ w: CUR.w, screen, sw: r.sw, iw: r.iw });
  check(`横スクロールなし [${screen}]`, r.sw <= r.iw, `scrollWidth ${r.sw} > ${r.iw}`);
  const counts = {};
  r.small.forEach(k => { counts[k] = (counts[k] || 0) + 1; });
  for (const [key, count] of Object.entries(counts)) TINY.push({ w: CUR.w, scen: CUR.scen, screen, key, count });
  return r.small.length;
}
async function scanBadNumbers(page, combo) {
  const bad = await page.evaluate(() => {
    const v = document.getElementById('view');
    const html = v ? v.innerHTML : '';
    const m = html.match(/NaN|undefined|Infinity|\bnull\b/) || (v && v.innerText.includes('表示できませんでした') ? [' 表示できませんでした'] : null);
    if (!m) return null;
    return html.slice(Math.max(0, (m.index || 0) - 60), (m.index || 0) + 30);
  });
  if (bad) BADNUM.push({ w: CUR.w, scen: CUR.scen, combo, snippet: bad });
  return !bad;
}

// ---------- シナリオ a: 初回 → 出店 → 計画 → 当日 → 締め → 結果 ----------
const PRICE = { cookie: 300, bread: 400, jam: 800 }, COST = { cookie: 110, bread: 160, jam: 300 };
const NAME = { cookie: 'クッキー', bread: '食パン', jam: 'ジャム' };
const EXPENSE = 500, FEE = 1000;
const kpis = async page => {
  const kv = {};
  for (const k of await page.locator('.kpi-grid .kpi').all()) kv[(await k.locator('small').innerText()).trim()] = (await k.locator('b').innerText()).trim();
  return kv;
};

async function scenA(ctx) {
  const page = await newPage(ctx, 'a');
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  check('まっさらな状態で初回案内(welcome)に入る', page.url().includes('#/welcome'), page.url());
  await noBanned(page, 'welcome');
  check('ようこそ画面に新しい流れ(前日・当日・片付け)の説明がある', (await page.locator('.welcome .lead').innerText()).includes('売り切れたら押す'));
  await scanScreen(page, 'welcome');
  await shot(page, 'a01-welcome');

  await page.locator('.welcome section.card').nth(0).locator('input').fill('テスト店');
  const rows = page.locator('.ob-row');
  for (const [i, [nm, pr, co]] of [['クッキー', '300', '110'], ['食パン', '400', '160'], ['ジャム', '800', '300']].entries()) {
    const ins = rows.nth(i).locator('input');
    await ins.nth(0).fill(nm); await ins.nth(1).fill(pr); await ins.nth(2).fill(co);
  }
  await page.getByPlaceholder('例: 〇〇公園マルシェ(あとで足せます)').fill('テスト公園マルシェ');
  await page.getByRole('button', { name: 'はじめる', exact: true }).dblclick();
  await page.waitForSelector('.market-card');
  const dup = await apiEval(page, api => ({ p: api.db.all('products').length, m: api.db.all('markets').length }));
  check('「はじめる」を二度押しても 商品 3・マルシェ 1', dup.p === 3 && dup.m === 1, JSON.stringify(dup));

  await go(page, '#/catalog/markets');
  await page.locator('.list-row.link-btn', { hasText: 'テスト公園マルシェ' }).click();
  const sh = page.locator('.sheet');
  await sh.waitFor();
  await sh.locator('input[type=text]').nth(1).fill('千葉市美浜区');
  await sh.getByRole('button', { name: '地名から場所を探す' }).click();
  await sh.locator('.found button').first().click({ timeout: 8000 });
  await sh.locator('input[type=number]').nth(2).fill('1000');
  await sh.getByRole('button', { name: '保存', exact: true }).click();
  await until(async () => (await page.locator('#toast').innerText()).includes('保存しました'), 5000, '会場の保存');
  check('会場を地名検索で場所決めし、出店料1,000円を保存', true);

  await go(page, '#/catalog/products');
  await page.waitForSelector('.subtabs');
  const tabs = await txt(page.locator('.subtabs'));
  check('商品・会場に「在庫」のタブがない', !tabs.includes('在庫'), tabs);
  await noBanned(page, 'catalog');

  await go(page, '#/events/new');
  await page.waitForSelector('.market-card');
  await until(async () => (await page.locator('.wx').innerText()).includes('天気: '), 8000, '天気の表示');
  await page.getByRole('button', { name: '出店を登録する' }).click();
  await until(() => page.url().includes('#/event/'), 8000, '出店の画面へ');
  const evId = page.url().split('#/event/')[1];
  CUR.evId = evId;
  await page.waitForSelector('.plan-row');

  // 計画(クッキー5・食パン12・ジャム6)
  const planRows = page.locator('.plan-row');
  check('持参計画に商品の行が3つある', (await planRows.count()) === 3, await planRows.count());
  for (const [i, n] of [[0, '5'], [1, '12'], [2, '6']]) {
    await planRows.nth(i).locator('input[type=number]').fill(n);
    await planRows.nth(i).locator('input[type=number]').press('Tab');
  }
  await until(async () => (await page.locator('.plan-sum').innerText()).includes(yen(5 * 300 + 12 * 400 + 6 * 800)), 5000, '見込み売上');
  check('持参計画: 見込み売上が 11,100円', true);
  check('持参計画に「仕込み」「在庫」の表示がない', !(await page.locator('main').innerText()).match(/仕込|在庫/));
  await noBanned(page, 'plan');
  await scanScreen(page, 'plan');
  await shot(page, 'a02-plan');

  // ---- 当日 ----
  await page.locator('button', { hasText: '当日の画面へ' }).last().click();
  await page.waitForSelector('.sell .tile');
  await sleep(300);
  check('当日の画面に商品タイルが3つ・持参数が出る', (await page.locator('.tile').count()) === 3 && (await page.locator('.tile', { hasText: 'クッキー' }).innerText()).includes('持参 5'));
  const top = await page.locator('.sell-top').innerText();
  check('上部にいまの時刻と 開場〜閉場 が出る', /\d\d:\d\d/.test(top) && top.includes('開場 10:00') && top.includes('閉場 15:00'), top.replace(/\s+/g, ' '));
  await noBanned(page, 'today');
  check('当日の画面に「締めへ」ボタンがある', (await page.locator('.today-bar button', { hasText: '締めへ' }).count()) === 1);
  check('当日の画面にテンキー・客数・売上の帯がない', (await page.locator('.keypad, .sell-bar, .cartbar, .payrow').count()) === 0);
  const box = p => page.locator('.tile-box', { hasText: NAME[p] });
  const line = p => apiEval(page, (api, k) => { const pr = api.db.all('products').find(x => x.name === k.n); return api.db.get('lines', k.e + ':' + pr.id); }, { n: NAME[p], e: evId });

  // 取り消し 1: ジャムを売り切れ → 元に戻す
  await box('jam').locator('.tile').click();
  await until(async () => (await box('jam').locator('.tile').innerText()).match(/完売 \d\d:\d\d/), 5000, 'ジャム完売');
  check('タップで「完売 hh:mm」になり、時刻が記録される', !!(await line('jam')).soldOutAt);
  const t = await page.locator('#toast').innerText();
  check('記録の直後に「元に戻す」が出る', t.includes('元に戻す'), t);
  await page.locator('#toast .toast-act').click();
  await until(async () => !(await line('jam')).soldOutAt, 5000, '元に戻す');
  check('「元に戻す」で完売の印が消える', (await box('jam').locator('.tile').innerText()).includes('持参 6'));
  // 欠品の声(完売前も押せる)
  await box('jam').locator('.askbtn').click();
  await until(async () => (await line('jam')).asks === 1, 5000, 'ジャムの欠品の声');
  check('欠品の声は完売前も押せて +1 される', true);
  // 売り切れ 2 品: クッキー、食パン(食パンは二重押し)
  await box('cookie').locator('.tile').click();
  await until(async () => !!(await line('cookie')).soldOutAt, 5000, 'クッキー完売');
  await box('bread').locator('.tile').dblclick();
  await until(async () => !!(await line('bread')).soldOutAt, 5000, '食パン完売');
  const b1 = (await line('bread')).soldOutAt; await sleep(300);
  check('二重押しでも売り切れの記録は 1 回(時刻が変わらない)', (await line('bread')).soldOutAt === b1);
  for (let i = 0; i < 2; i++) await box('cookie').locator('.askbtn').click();
  await until(async () => (await line('cookie')).asks === 2, 5000, 'クッキーの欠品の声');
  check('完売したタイルの「欠品の声」が目立つ(hot)', (await box('cookie').locator('.askbtn.hot').count()) === 1 && (await box('jam').locator('.askbtn.hot').count()) === 0);
  // 長押しで取り消し(確認つき)
  await box('jam').locator('.tile').click();
  await until(async () => !!(await line('jam')).soldOutAt, 5000, 'ジャム完売(2回目)');
  await sleep(300);
  await box('jam').locator('.tile').hover(); await page.mouse.down(); await sleep(1100); await page.mouse.up();
  const dlg = page.locator('.dialog', { hasText: '完売を取り消しますか' });
  await dlg.waitFor({ timeout: 5000 });
  await dlg.getByRole('button', { name: 'やめる' }).click();
  check('長押しの取り消しは確認が出て、やめるなら残る', !!(await line('jam')).soldOutAt);
  await box('jam').locator('.tile').hover(); await page.mouse.down(); await sleep(1100); await page.mouse.up();
  await dlg.waitFor({ timeout: 5000 });
  await dlg.getByRole('button', { name: '消す' }).click();
  await until(async () => !(await line('jam')).soldOutAt, 5000, '長押しで取り消し');
  check('完売タイルの長押し(確認つき)で完売の印を消せる', true);
  check('売り切れ 2 / 3 品の表示', (await page.locator('.today-bar').innerText()).includes('2 / 3'), await page.locator('.today-bar').innerText());
  const today = await scanScreen(page, 'today');
  check('当日の画面に 44px 未満のタップ対象がない', today === 0, today);
  await shot(page, 'a03-today');
  await page.reload();
  await page.waitForSelector('.sell .tile');
  check('再読み込みしても売り切れの印と欠品の声が残る', (await box('cookie').locator('.tile').innerText()).match(/完売 \d\d:\d\d/) && (await box('cookie').locator('.ask-badge').innerText()).includes('2回'));

  // ---- 締め ----
  await page.locator('.today-bar button', { hasText: '締めへ' }).click();
  await page.waitForSelector('.close-row');
  await noBanned(page, 'close');
  const cRow = p => page.locator('.close-row', { hasText: NAME[p] });
  const leftIn = p => cRow(p).locator('.left-in input');
  check('締め: 商品ごとの行が3つ', (await page.locator('.close-row').count()) === 3);
  check('売り切れ印の商品は残り 0・印のない商品は空欄(未入力)', (await leftIn('cookie').inputValue()) === '0' && (await leftIn('bread').inputValue()) === '0' && (await leftIn('jam').inputValue()) === '');
  check('締めに現金・つり銭の欄がなく、「現金で払った」もない', (await page.locator('main').innerText()).match(/現金|つり銭/) === null);
  await page.getByRole('button', { name: '締める', exact: true }).click();
  const unf = page.locator('.dialog', { hasText: '未入力' });
  await unf.waitFor({ timeout: 5000 });
  check('未入力があると「1品が未入力です」と、売れ 0 として締める旨を確認する', (await unf.innerText()).includes('1品が未入力です') && (await unf.innerText()).includes('売れ 0'), await unf.innerText());
  await unf.getByRole('button', { name: '入力にもどる' }).click();
  check('入力にもどるを選ぶと締めない', page.url().includes('#/close/'));
  // 持参数を直す(食パン 12 → 13)
  await page.locator('details.fix summary').first().click();
  const fixIn = page.locator('.fix-plan .fix-row', { hasText: '食パン' }).locator('input');
  await fixIn.fill('13'); await fixIn.press('Tab');
  await until(async () => (await cRow('bread').innerText()).includes('持参 13'), 5000, '持参数を直す');
  check('持参数を直すと、その行の売れた数に反映される(食パン 13個・5,200円)', (await cRow('bread').innerText()).includes('売れた 13 個・売上 5,200円'), await cRow('bread').innerText());
  // ジャムの残り 2(＋/−と数字入力)
  await cRow('jam').locator('button[aria-label="残りを増やす"]').click();
  check('空欄で＋を押すと 1 になる', (await leftIn('jam').inputValue()) === '1');
  await leftIn('jam').fill('2');
  await until(async () => (await cRow('jam').innerText()).includes('売れた 4 個・売上 3,200円'), 4000, 'ジャムの売れた数');
  const tot = await page.locator('.close-total').innerText();
  check('売れた数(持参−残り)と売上がその場で出る(22個・9,900円)', tot.includes('22 個') && tot.includes('9,900円'), tot.replace(/\s+/g, ' '));
  // レジの合計と客数
  await page.locator('label.field', { hasText: 'レジの売上合計' }).locator('input').fill('10000');
  await until(async () => (await page.locator('.reg-diff').innerText()).includes('+100円'), 4000, 'レジとの差');
  check('レジの合計 10,000円 を入れると、アプリの計算との差 +100円 が出る', true);
  await page.locator('label.field', { hasText: '客数' }).locator('input').fill('30');
  await page.locator('.chips.crowd button', { hasText: /^3$/ }).click();
  check('混み具合のボタンは数字だけで、文字が折れない(高さ 60px 以下)', (await page.locator('.chips.crowd button').evaluateAll(bs => bs.every(b => b.getBoundingClientRect().height <= 60 && b.textContent.length === 1))) && (await page.locator('.crowd-ends').innerText()).includes('大にぎわい'));
  await page.getByRole('button', { name: '＋ 経費を足す' }).click();
  await page.locator('.sheet').waitFor();
  check('経費に「現金で払った」のチェックがない', (await page.locator('.sheet label.check').count()) === 0);
  await page.locator('.sheet input[placeholder="金額"]').fill(String(EXPENSE));
  await page.locator('.sheet input[placeholder="メモ(任意)"]').fill('テスト');
  await page.locator('.sheet button', { hasText: '保存' }).click();
  await until(async () => (await page.locator('.sheet').count()) === 0, 5000, '経費の保存');
  await until(async () => (await page.locator('.list-row').innerText()).includes('交通費 テスト'), 5000, '経費の一覧');
  const cs = await scanScreen(page, 'close');
  check('締めの画面に 44px 未満のタップ対象がない', cs === 0, cs);
  await shot(page, 'a04-close');
  await page.getByRole('button', { name: '締める', exact: true }).click();
  await until(() => page.url().includes('#/event/' + evId), 8000, '結果画面へ');
  await page.waitForSelector('.kpi-big');
  await sleep(200);
  await noBanned(page, 'result');
  await scanScreen(page, 'result');
  await shot(page, 'a05-result');

  // 結果 = (持参−残り)×単価
  const sold = { cookie: 5, bread: 13, jam: 4 };
  const sales = Object.entries(sold).reduce((a, [k, q]) => a + q * PRICE[k], 0);
  const items = Object.values(sold).reduce((a, b) => a + b, 0);
  const cost = Object.entries(sold).reduce((a, [k, q]) => a + q * COST[k], 0);
  const profit = sales - cost - FEE - EXPENSE;
  const kv = await kpis(page);
  const exp = { 売上: yen(sales), 原価: yen(cost), 出店料: yen(FEE), 経費: yen(EXPENSE), 売れた数: String(items), 客数: '30', 客単価: yen(sales / 30), 時給: yen(profit / 5), 売り切れ: '2品', 余り: '2個', 廃棄: '0円', レジの売上: yen(10000), レジとの差: '+100円' };
  const mism = Object.entries(exp).filter(([k, v]) => kv[k] !== v).map(([k, v]) => `${k}: 期待 ${v} / 実際 ${kv[k]}`);
  check(`結果の数字が「持参−残り」×単価と一致(売上 ${yen(sales)}・売れた ${items}・利益 ${yen(profit)})`, mism.length === 0 && (await page.locator('.kpi-big b').innerText()).trim() === yen(profit), mism.join(' | '));
  check('結果に「現金の差」がない', !('現金の差' in kv));
  const cellsOf = async name => (await page.locator('table.tbl tbody tr', { hasText: name }).first().locator('td').allInnerTexts()).map(x => x.trim());
  const cc = await cellsOf('クッキー'), bc = await cellsOf('食パン'), jc = await cellsOf('ジャム');
  check('商品別: クッキー 5/5✓/0/1,500円/950円', cc[1] === '5' && cc[2] === '5✓' && cc[3] === '0' && cc[4] === yen(1500) && cc[5] === yen(950), cc.join('|'));
  check('商品別: 食パン 13/13✓/0/5,200円/3,120円', bc[1] === '13' && bc[2] === '13✓' && bc[4] === yen(5200) && bc[5] === yen(3120), bc.join('|'));
  check('商品別: ジャム 6/4/2/3,200円/2,000円', jc[1] === '6' && jc[2] === '4' && jc[3] === '2' && jc[4] === yen(3200) && jc[5] === yen(2000), jc.join('|'));
  check('結果の見出しに混み具合 3/5 が出る', (await page.locator('.sub-line').innerText()).includes('混み具合 3/5'));

  // ---- 未入力を 0 として締める(2 件目) ----
  const ev2 = await apiEval(page, async api => {
    const mk = api.db.all('markets')[0], pr = api.db.all('products');
    const ev = await api.model.createEvent({ marketId: mk.id, date: '2031-01-05' });
    for (const p of pr) await api.model.setPlanned(ev.id, p.id, p.name === 'クッキー' ? 1 : 6);
    return ev.id;
  });
  await go(page, '#/close/' + ev2);
  await page.waitForSelector('.close-row');
  await page.locator('label.field', { hasText: 'レジの売上合計' }).locator('input').fill('');
  await page.getByRole('button', { name: '締める', exact: true }).click();
  const unf2 = page.locator('.dialog', { hasText: '未入力' });
  await unf2.waitFor({ timeout: 5000 });
  check('全部未入力なら「3品が未入力です」と確認する', (await unf2.innerText()).includes('3品が未入力です') && (await unf2.innerText()).includes('売れ 0'), await unf2.innerText());
  await unf2.getByRole('button', { name: '入力にもどる' }).click();
  for (const nm of ['クッキー', 'ジャム', '食パン']) { const li = page.locator('.close-row', { hasText: nm }).locator('.left-in input'); await li.fill('0'); }
  await page.getByRole('button', { name: '締める', exact: true }).click();
  await until(() => page.url().includes('#/event/' + ev2), 8000, '2 件目の結果');
  await page.waitForSelector('.kpi-big');
  const kv2 = await kpis(page);
  check('全部 0 を入れて締めると 売れた数 = 持参(13個)・売上 7,500円', kv2['売れた数'] === '13' && kv2['売上'] === yen(7500), JSON.stringify(kv2));
  check('客数・レジの入力がなければ、客数・客単価・レジとの差を出さない', !('客数' in kv2) && !('客単価' in kv2) && !('レジとの差' in kv2) && !('レジの売上' in kv2), Object.keys(kv2).join(','));
  CUR.expect = { sales, items, cost, profit };

  // 売り切れ印だけで残りを入れていない(古い出店と同じ「未入力=売り切れ印は0」)の確認は core のテストに任せる
  // 分析: 1 個ずつの記録が無いので「時間帯」は出ない
  await go(page, '#/analysis');
  await page.waitForSelector('.chips.compact');
  const dims = await page.locator('.chips.compact').nth(0).locator('button').allInnerTexts();
  check('まとめ販売だけの記録では、分析に「時間帯」の切り口が出ない', !dims.some(x => x.includes('時間帯')) && dims.length >= 8, dims.join(','));
  await page.close();
}

// ---------- シナリオ b: 再読み込み・オフライン ----------
async function scenB(ctx) {
  const page = await newPage(ctx, 'b');
  await page.goto(BASE + 'index.html#/home');
  await page.waitForSelector('.page-head h1');
  await page.reload();
  await page.waitForSelector('.page-head h1');
  await sleep(300);
  check('再読み込み後も店名が残る(テスト店)', (await txt(page.locator('.page-head h1'))) === 'テスト店');
  await noBanned(page, 'home');
  check('ホームに新しい流れ(前日・当日・片付け後)が出る', (await page.locator('.flow').innerText()).includes('売り切れたら押す'));
  await go(page, '#/event/' + CUR.evId);
  await page.waitForSelector('.kpi-big');
  check('再読み込み後も締めた結果(売上 9,900円)が残る', (await page.locator('.kpi-grid').innerText()).includes(yen(9900)));

  await until(() => page.evaluate(async () => { if (!('serviceWorker' in navigator)) return false; await navigator.serviceWorker.ready; return !!navigator.serviceWorker.controller; }), 15000, 'service worker の制御');
  const cached = await page.evaluate(async () => {
    const k = (await caches.keys()).find(x => x.startsWith('marche-'));
    if (!k) return [];
    return (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname);
  });
  check('service worker がアプリ一式をキャッシュしている', cached.includes('/app/ui/sell.js') && cached.includes('/index.html') && cached.includes('/app/main.js'), `${cached.length} 件`);

  const tomorrow = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await go(page, '#/events/new?date=' + tomorrow);
  await page.waitForSelector('.market-card');
  await page.getByRole('button', { name: '出店を登録する' }).click();
  await until(() => page.url().includes('#/event/'), 8000, '明日の出店');
  const id = page.url().split('#/event/')[1];
  await page.waitForSelector('.plan-row');
  const pr = page.locator('.plan-row');
  for (const i of [0, 1]) { await pr.nth(i).locator('input[type=number]').fill('6'); await pr.nth(i).locator('input[type=number]').press('Tab'); }
  await sleep(300);

  // オフラインで当日の画面を開き直して「売り切れた」
  await ctx.setOffline(true);
  await page.goto(BASE + 'index.html?offline=1#/sell/' + id);
  await page.waitForSelector('.sell .tile', { timeout: 15000 });
  check('オフラインで当日の画面が開く', (await page.evaluate(() => navigator.onLine)) === false);
  await scanScreen(page, 'offline-today');
  const bread = page.locator('.tile-box', { hasText: '食パン' });
  await bread.locator('.tile').click();
  try { await until(async () => (await bread.locator('.tile').innerText()).match(/完売 \d\d:\d\d/), 8000, 'オフラインでの完売'); }
  catch (e) { check('オフラインでも売り切れを記録できる', false, await diag(page)); throw e; }
  check('オフラインでも売り切れを記録できる(食パン)', true);
  await ctx.setOffline(false);
  await page.goto(BASE + 'index.html#/sell/' + id);
  await page.waitForSelector('.sell .tile', { timeout: 15000 });
  await until(async () => (await page.locator('.tile-box', { hasText: '食パン' }).locator('.tile').innerText()).match(/完売 \d\d:\d\d/), 8000, '復帰後の完売');
  check('オンラインに戻して開き直しても、オフラインの記録が残る', true);
  await page.close();
}

// ---------- シナリオ c: サンプル・分析の全切り口 ----------
async function scenC(ctx) {
  const page = await newPage(ctx, 'c');
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  await page.getByRole('button', { name: 'サンプルデータで試す' }).click();
  await until(() => page.locator('.card', { hasText: '直近の利益' }).count().then(n => n > 0), 60000, 'サンプルの投入');
  check('サンプルデータを入れてホームに数字が出る', true);
  await go(page, '#/analysis');
  await page.waitForSelector('.chips.compact');
  const dimChips = page.locator('.chips.compact').nth(0).locator('button');
  const metChips = page.locator('.chips.compact').nth(1).locator('button');
  const nDim = await dimChips.count(), nMet = await metChips.count();
  let combos = 0, badAll = 0, badCross = 0, badFilter = 0;
  for (let i = 0; i < nDim; i++) {
    await dimChips.nth(i).click();
    for (let j = 0; j < nMet; j++) {
      await metChips.nth(j).click(); combos++;
      const dl = (await dimChips.nth(i).innerText()).trim(), ml = (await metChips.nth(j).innerText()).trim();
      if (!(await scanBadNumbers(page, `${dl} × ${ml}`))) badAll++;
    }
  }
  check(`分析の全切り口(${nDim}) × 全数字(${nMet}) = ${combos} 通りで NaN・undefined・Infinity が出ない`, badAll === 0, `${badAll} 件`);
  // クロス表の行×列
  await metChips.nth(0).click();
  const cross = () => page.locator('section.card', { hasText: 'クロス表' });
  const nSel = await cross().locator('select').nth(0).locator('option').count();
  let cb = 0;
  for (let r = 0; r < nSel; r++) {
    for (let c = 0; c < nSel; c++) {
      await cross().locator('select').nth(0).selectOption({ index: r });
      await cross().locator('select').nth(1).selectOption({ index: c });
      cb++;
      if (!(await scanBadNumbers(page, `クロス表 行${r}×列${c}`))) badCross++;
    }
  }
  check(`クロス表の行×列 ${cb} 通りで NaN などが出ない`, badCross === 0, `${badCross} 件`);
  // 絞り込み(期間・マルシェ・商品)
  await page.locator('details.filt summary').click();
  const fsel = page.locator('details.filt select');
  for (const [k, n] of [[0, 4], [1, 4], [2, 11]]) {
    for (let i = 0; i < n; i++) {
      await page.locator('details.filt select').nth(k).selectOption({ index: i });
      if (!(await scanBadNumbers(page, `絞り込み${k}-${i}`))) badFilter++;
    }
    await page.locator('details.filt select').nth(k).selectOption({ index: 0 });
  }
  check('絞り込み(期間・マルシェ・商品)の全選択肢で NaN などが出ない', badFilter === 0, `${badFilter} 件`);
  await shot(page, 'c01-analysis');
  // 画面監査
  const closedHref = await page.evaluate(() => [...document.querySelectorAll('a.list-row')].map(a => a.getAttribute('href')).find(h => h && h.startsWith('#/event/')) || '');
  for (const [screen, hash] of [['home', '#/home'], ['events', '#/events'], ['events/new', '#/events/new'], ['event(closed)', closedHref], ['catalog/products', '#/catalog/products'], ['catalog/markets', '#/catalog/markets'], ['catalog/expenses', '#/catalog/expenses'], ['catalog/stock', '#/catalog/stock'], ['settings', '#/settings'], ['settings/import', '#/settings/import']]) {
    if (!hash || hash === '#') continue;
    await go(page, hash); await sleep(300);
    await scanScreen(page, screen);
  }
  await go(page, '#/home'); await sleep(200); await shot(page, 'c02-home');
  await go(page, closedHref); await sleep(300); await shot(page, 'c03-result');
  await go(page, '#/analysis'); await sleep(200); await scanScreen(page, 'analysis');
  await page.close();
}

// ---------- シナリオ d: バックアップ・CSV・全消去・復元 ----------
async function scenD(ctx) {
  const page = await newPage(ctx, 'd');
  await page.goto(BASE + 'index.html#/settings');
  await page.waitForSelector('button:has-text("バックアップを書き出す")');
  const [dl1] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'バックアップを書き出す' }).click()]);
  const p1 = join(TMP, dl1.suggestedFilename());
  await dl1.saveAs(p1);
  check('バックアップが JSON でダウンロードされる', /^marche-backup_\d{4}-\d{2}-\d{2}\.json$/.test(dl1.suggestedFilename()), dl1.suggestedFilename());
  const dump1 = JSON.parse(readFileSync(p1, 'utf8'));
  const counts1 = Object.fromEntries(Object.entries(dump1.data).map(([k, v]) => [k, v.length]));
  check('バックアップの件数: 出店・販売・商品が 0 でない', counts1.events > 0 && counts1.sales > 0 && counts1.products > 0, JSON.stringify(counts1));

  for (const label of ['出店記録', '販売明細', '商品別集計', '経費']) {
    // 日本語名は headless Chrome の suggestedFilename が「download」になる既知の癖があるため、a[download] に付けた名前を直接記録して確かめる
    await page.evaluate(() => { window.__dlNames = []; if (!window.__dlHook) { window.__dlHook = true; const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dlNames.push(this.download); return c.call(this); }; } });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label, exact: true }).click()]);
    const attrName = (await page.evaluate(() => window.__dlNames))[0] || '';
    const p = join(TMP, 'csv-' + label + '.csv');
    await dl.saveAs(p);
    const head = readFileSync(p).subarray(0, 3);
    check(`CSV「${label}」が BOM 付き(EF BB BF)でダウンロードされる`, head.equals(Buffer.from([0xef, 0xbb, 0xbf])), `head=${head.toString('hex')}`);
    check(`CSV「${label}」のファイル名は「マルシェ帳_…_日付.csv」`, /^マルシェ帳_.+_\d{4}-\d{2}-\d{2}\.csv$/.test(attrName), attrName);
  }

  // 全消去(二段の確認)
  await page.getByRole('button', { name: '全部消す' }).click();
  await page.locator('.dialog').getByRole('button', { name: '次へ' }).click();
  await page.locator('.dialog').getByRole('button', { name: '全部消す' }).click();
  await until(() => page.url().includes('#/welcome'), 8000, '全消去後の案内');
  await page.waitForSelector('.welcome');
  check('全消去後は初回案内に戻る', true);
  // T7: ようこそ画面からバックアップを戻す
  check('T7: ようこそ画面に「バックアップから戻す」がある', (await page.getByRole('button', { name: /バックアップから戻す/ }).count()) === 1);
  await page.locator('.welcome input[type=file][accept*="json"]').setInputFiles(p1);
  await page.locator('.dialog').getByRole('button', { name: '入れ替える' }).click();
  await until(() => page.url().includes('#/home'), 10000, 'ようこそから復元後のホーム');
  const cnt0 = await page.evaluate(async () => { const { db } = await import(new URL('app/ui/api.js', location.href).href); return { events: db.all('events').length, sales: db.all('sales').length, products: db.all('products').length, onboarded: localStorage.getItem('marche.onboarded') }; });
  check('T7: ようこそ画面から戻すと件数が戻り、onboarded が立ってホームへ', cnt0.events === counts1.events && cnt0.sales === counts1.sales && cnt0.products === counts1.products && cnt0.onboarded === '1', JSON.stringify(cnt0) + JSON.stringify(counts1));

  // 復元
  await go(page, '#/settings');
  await page.waitForSelector('input[type=file][accept*="json"]', { state: 'attached' });
  await page.locator('input[type=file][accept*="json"]').setInputFiles(p1);
  await page.locator('.dialog').getByRole('button', { name: '入れ替える' }).click();
  await until(() => page.url().includes('#/home'), 10000, '復元後のホーム');
  await sleep(300);
  check('バックアップから戻すと、ホームに戻る', true);
  check('復元直後に「まだ一度も保存していません」が出ない', !(await page.locator('body').innerText()).includes('まだ一度も保存'));
  await go(page, '#/settings');
  await page.waitForSelector('button:has-text("バックアップを書き出す")');
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(async e => { check('復元後に再度バックアップを書き出せる', false, await diag(page)); throw e; }), page.getByRole('button', { name: 'バックアップを書き出す' }).click()]);
  const p2 = join(TMP, 'again.json');
  await dl2.saveAs(p2);
  const dump2 = JSON.parse(readFileSync(p2, 'utf8'));
  const counts2 = Object.fromEntries(Object.entries(dump2.data).map(([k, v]) => [k, v.length]));
  const diff = Object.keys({ ...counts1, ...counts2 }).filter(k => counts1[k] !== counts2[k]);
  check('復元後の件数がバックアップと同じ(出店・販売・商品・経費など)', diff.length === 0, diff.map(k => `${k}: ${counts1[k]}→${counts2[k]}`).join(', '));
  await shot(page, 'd01-settings-after-restore');
  await page.close();
}

// ---------- シナリオ e: Excel 取り込み ----------
async function scenE(ctx) {
  const page = await newPage(ctx, 'e');
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  await scanScreen(page, 'welcome-fresh');
  await page.getByRole('link', { name: 'Excel から取り込む' }).click();
  await page.waitForSelector('button:has-text("ファイルを選ぶ")');
  await page.waitForFunction(() => !!window.XLSX, null, { timeout: 10000 });
  // SheetJS で日本語見出しの小さな xlsx を作る
  const bytes = await page.evaluate(() => {
    const aoa = [
      ['日付', 'マルシェ', '商品名', '単価', '持参数', '販売数', '残り', '天気'],
      ['2026/11/01', 'インポート会場', 'りんごジャム', 800, 10, 8, 2, '晴れ'],
      ['', '', 'レモンケーキ', 350, 6, 6, 0, ''],
      ['2026/11/08', 'テスト市', 'りんごジャム', 800, 5, 5, 0, '雨'],
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '売上');
    return Array.from(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })));
  });
  const xlsxPath = join(TMP, 'sales-test.xlsx');
  writeFileSync(xlsxPath, Buffer.from(bytes));
  check('SheetJS で日本語見出しの xlsx を作れた', bytes.length > 1000, `${bytes.length} bytes`);
  await page.locator('input[type=file]').setInputFiles(xlsxPath);
  await page.getByText('読み込み結果(3行)').first().waitFor({ timeout: 15000 }).catch(async e => { throw new Error('読み込み結果が出ない: ' + await diag(page)); });
  const mapOf = async label => page.locator('label.field').filter({ has: page.locator('span.lab', { hasText: new RegExp('^' + label + '$') }) }).locator('select').first().inputValue();
  const mapping = { 日付: await mapOf('日付'), マルシェ名: await mapOf('マルシェ名'), 商品名: await mapOf('商品名'), 単価: await mapOf('単価'), 販売数: await mapOf('販売数'), 残数: await mapOf('残数') };
  check('列の対応が自動で当たっている(日付・マルシェ・商品名・単価・販売数・残り)', mapping.日付 === '日付' && mapping.マルシェ名 === 'マルシェ' && mapping.商品名 === '商品名' && mapping.単価 === '単価' && mapping.販売数 === '販売数' && mapping.残数 === '残り', JSON.stringify(mapping));
  await shot(page, 'e01-import-map');
  await page.getByRole('button', { name: '取り込む', exact: true }).click();
  const pvDlg = page.locator('.dialog', { hasText: '取り込みの確認' });
  await pvDlg.waitFor({ timeout: 8000 });
  const pvText = (await pvDlg.innerText()).replace(/\s+/g, ' ');
  check('取り込みの確認に「出店 2 件・売上 合計 12,500 円」と出る', pvText.includes('出店 2 件') && pvText.includes('12,500 円'), pvText.slice(0, 120));
  await pvDlg.getByRole('button', { name: '取り込む' }).click();
  await page.getByText('取り込みました').first().waitFor({ timeout: 15000 });
  const done = await txt(page.locator('section.card').last());
  check('取り込み結果: 出店 2・商品 2・マルシェ 2・記録 3 行', done.includes('出店 2') && done.includes('商品 2') && done.includes('マルシェ 2') && done.includes('記録 3 行'), done.replace(/\s+/g, ' '));
  await shot(page, 'e02-import-done');
  await go(page, '#/analysis');
  await page.waitForSelector('table.tbl', { timeout: 10000 });
  const an = await page.locator('main').innerText();
  check('取り込んだ売上が分析に出る(合計 12,500円 = 800×8+800×5+350×6)', an.includes(yen(12500)), an.slice(0, 120).replace(/\s+/g, ' '));
  await scanBadNumbers(page, 'import-analysis');
  await page.close();
}

// ---------- 実行 ----------
// ---------- シナリオ g: iPhone(ホーム画面)の初回・保存の確かめ ----------
async function scenG(ctx) {
  const page = await newPage(ctx, 'g');
  await page.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); });
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  await page.locator('.welcome section.card').nth(0).locator('input').fill('G店');
  const ins = page.locator('.ob-row').nth(0).locator('input');
  await ins.nth(0).fill('パン'); await ins.nth(1).fill('300'); await ins.nth(2).fill('100'); await ins.nth(3).fill('7');
  await page.getByPlaceholder('例: 〇〇公園マルシェ(あとで足せます)').fill('G公園');
  check('ようこそ: 原価の意味の一言と「いつも何個持っていく?」がある', (await page.locator('.welcome').innerText()).includes('原価') && (await page.locator('.welcome').innerText()).includes('いつも何個持っていく?'));
  check('ようこそ: 開場時間・出店料・場所の欄がある', (await page.locator('.welcome input[type=time]').count()) === 2 && (await page.locator('.welcome').innerText()).includes('出店料'));
  await shot(page, 'g01-welcome');
  await page.getByRole('button', { name: 'はじめる', exact: true }).click();
  await page.waitForSelector('.market-card');
  await page.locator('.market-card').first().click();
  await page.waitForSelector('.place-form');
  check('出店登録: 場所が未設定ならその場で地名を入れる欄が出る', true);
  await page.locator('.place-form input').fill('千葉市美浜区');
  await page.locator('.place-form').getByRole('button', { name: '探す' }).click();
  await page.locator('.place-form .found button').first().click({ timeout: 8000 });
  await until(async () => (await page.locator('.wx').innerText()).includes('天気: '), 8000, '場所を決めたあとの天気');
  check('場所をその場で決めると天気が出る', true);
  await shot(page, 'g02-place');
  await page.getByRole('button', { name: '出店を登録する' }).click();
  await until(() => page.url().includes('#/event/'), 8000, '出店の画面へ');
  const id = page.url().split('#/event/')[1];
  await page.waitForSelector('.plan-row');
  check('初回の持参計画は「いつも何個」の 7 個(10 個ではない)', (await page.locator('.plan-row input[type=number]').first().inputValue()) === '7', await page.locator('.plan-row input[type=number]').first().inputValue());
  // 当日の画面へ: つり銭を聞かれず、そのまま開く
  await page.locator('button', { hasText: '当日の画面へ' }).last().click();
  await page.waitForSelector('.sell .tile');
  check('当日の画面は「つり銭」を聞かずに開き、出る時に確認も出ない', (await page.locator('.dialog').count()) === 0);
  await page.locator('.sell-top button').first().click();
  await until(() => page.url().includes('#/event/' + id), 5000, '出店の画面へ戻る');
  await sleep(300);
  check('「出る」で確認なしに出店の画面へ戻る', (await page.locator('.dialog').count()) === 0);
  // N3: iPhone の共有を取り消したら「保存していません」
  await go(page, '#/settings');
  await page.waitForSelector('.save-fig');
  check('保存ボタンの下に「共有 → ファイルに保存 → このiPhone内」の図', (await page.locator('.save-fig').first().innerText()).includes('このiPhone内'));
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); }; });
  const lastB = () => page.evaluate(async () => { const { settings } = await import(new URL('app/ui/api.js', location.href).href); return settings().lastBackupAt || null; });
  await page.getByRole('button', { name: 'バックアップを書き出す' }).click();
  await until(async () => (await page.locator('#toast').innerText()).includes('保存していません'), 5000, '取り消しのお知らせ');
  check('N3: 共有を閉じたら「保存していません」で、最後の書き出しは記録されない', (await lastB()) === null, await lastB());
  await page.evaluate(() => { navigator.share = async () => {}; });
  await page.getByRole('button', { name: 'バックアップを書き出す' }).click();
  const dlg = page.locator('.dialog', { hasText: 'ファイルに保存' }); await dlg.waitFor();
  await dlg.getByRole('button', { name: 'いいえ' }).click();
  await sleep(300);
  check('N3: 共有で「いいえ」なら記録されない', (await lastB()) === null);
  await page.getByRole('button', { name: 'バックアップを書き出す' }).click();
  await dlg.waitFor(); await dlg.getByRole('button', { name: 'はい、保存した' }).click();
  await until(async () => !!(await lastB()), 5000, '記録');
  check('N3: 共有で「はい」なら最後の書き出しが記録される', true);
  await page.close();
}

async function runWidth(browser, size) {
  CUR = { w: size[0], scen: '', size };
  console.log(`\n######## ${size[0]}x${size[1]} ########`);
  let ctx = await newCtx(browser);
  await scen('a', 'シナリオ a: 初回から締めまで', () => scenA(ctx));
  await scen('b', 'シナリオ b: 再読み込み・オフライン', () => scenB(ctx));
  await ctx.close();
  ctx = await newCtx(browser);
  await scen('c', 'シナリオ c: サンプル・分析の全切り口', () => scenC(ctx));
  await scen('d', 'シナリオ d: バックアップ・CSV・全消去・復元', () => scenD(ctx));
  await ctx.close();
  ctx = await newCtx(browser);
  await scen('e', 'シナリオ e: Excel 取り込み', () => scenE(ctx));
  await ctx.close();
  ctx = await newCtx(browser, { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await scen('g', 'シナリオ g: iPhone の初回・保存の確かめ', () => scenG(ctx));
  await ctx.close();
  CUR.scen = 'f';
  const errs = ERRORS.filter(e => e.w === size[0]);
  check('全画面でコンソールエラー 0', errs.length === 0, errs.slice(0, 5).map(e => `${e.scen}:${e.text}`).join(' / '));
}

async function main() {
  const { port, proc } = await startServer();
  BASE = `http://127.0.0.1:${port}/`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: existsSync(CHROME) ? CHROME : undefined, args: ['--no-sandbox'] });
    for (const size of WIDTHS) await runWidth(browser, size);
  } catch (e) {
    check('テストの実行', false, e.message);
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
    rmSync(TMP, { recursive: true, force: true });
  }
  const pass = RESULTS.filter(r => r.ok).length, fail = RESULTS.length - pass;
  const tinyUnique = new Map();
  for (const t of TINY) { const k = `${t.w}|${t.screen}|${t.key}`; if (!tinyUnique.has(k)) tinyUnique.set(k, t); }
  const summary = { notes: NOTES, pass, fail, errors: ERRORS.length, badNumbers: BADNUM.length, hScroll: HSCROLL, tinyTargets: [...tinyUnique.values()] };
  writeFileSync(join(SHOTS, 'e2e-result.json'), JSON.stringify({ results: RESULTS, errors: ERRORS, badNumbers: BADNUM, ...summary }, null, 2));
  console.log(`\n${pass} 件合格 / ${fail} 件失敗 / コンソールエラー ${ERRORS.length} 件 / 数字の異常 ${BADNUM.length} 件 / 横スクロール ${HSCROLL.length} 件 / 44px 未満の対象 ${tinyUnique.size} 種`);
  process.exit(fail ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
