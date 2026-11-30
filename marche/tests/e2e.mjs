// ihatov マルシェ帳 E2E (Playwright)。単独実行: node marche/tests/e2e.mjs
// 中で python3 -m http.server を marche/ で起動し、終わったら止める。390x844 と 360x740 の2幅で通す。
// open-meteo への通信は page.route で偽の応答を返す。結果は標準出力と marche/docs/shots/qa/e2e-result.json。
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
const SHOTS = join(MARCHE, 'docs', 'shots', 'qa');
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
// 販売開始の「つり銭はいくら?」が出たら、初期値(0円)のまま「販売を始める」
async function answerCashDialog(page) {
  const d = page.locator('.dialog', { hasText: 'つり銭はいくら' });
  const shown = await d.waitFor({ timeout: 4000 }).then(() => true).catch(() => false);
  if (shown) await d.getByRole('button', { name: '販売を始める' }).click();
  return shown;
}
// 失敗したときに画面に何が出ているかを残す
const diag = async page => {
  const t = await page.locator('#toast').innerText().catch(() => '-');
  const m = await page.locator('main').innerText().catch(() => '-');
  const sb = await page.locator('.sell-bar').innerText().catch(() => '');
  const dlg = await page.locator('.dialog').innerText().catch(() => '');
  if (dlg) return `dialog=「${dlg.replace(/\s+/g, ' ').slice(0, 120)}」 toast=「${t}」`;
  return `toast=「${t}」 sell-bar=「${sb.replace(/\s+/g, ' ').slice(0, 80)}」 main=「${m.replace(/\s+/g, ' ').slice(0, 120)}」 url=${page.url().split('#')[1] || ''}`;
};
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await sleep(150); };
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `${CUR.w}-${name}.png`) });
const txt = async (loc) => ((await loc.first().innerText().catch(() => '')) || '').trim();
const stat = (page, lab) => page.locator('.sell-bar .stat', { hasText: lab }).locator('b').innerText().then(s => s.trim()).catch(() => '');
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
    const m = html.match(/NaN|undefined|Infinity/) || (v && v.innerText.includes('表示できませんでした') ? [' 表示できませんでした'] : null);
    if (!m) return null;
    return html.slice(Math.max(0, (m.index || 0) - 60), (m.index || 0) + 30);
  });
  if (bad) BADNUM.push({ w: CUR.w, scen: CUR.scen, combo, snippet: bad });
  return !bad;
}

// ---------- シナリオ a: 初回から締めまで ----------
const PRICE = { cookie: 300, bread: 400 }, COST = { cookie: 110, bread: 160 };
const NAME = { cookie: 'クッキー', bread: '食パン' };
const EXPENSE = 500, FEE = 1000;

async function scenA(ctx) {
  const page = await newPage(ctx, 'a');
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  check('まっさらな状態で初回案内(welcome)に入る', page.url().includes('#/welcome'), page.url());
  await scanScreen(page, 'welcome');
  await shot(page, 'a01-welcome');

  await page.locator('.welcome section.card').nth(0).locator('input').fill('テスト店');
  const rows = page.locator('.ob-row');
  for (const [i, [nm, pr, co]] of [['クッキー', '300', '110'], ['食パン', '400', '160']].entries()) {
    const ins = rows.nth(i).locator('input');
    await ins.nth(0).fill(nm); await ins.nth(1).fill(pr); await ins.nth(2).fill(co);
  }
  await page.getByPlaceholder('例: 〇〇公園マルシェ(あとで足せます)').fill('テスト公園マルシェ');
  await shot(page, 'a02-welcome-filled');
  await page.getByRole('button', { name: 'はじめる', exact: true }).dblclick();
  await page.waitForSelector('.market-card');
  const dup = await page.evaluate(async () => { const { db } = await import(new URL('app/ui/api.js', location.href).href); return { p: db.all('products').length, m: db.all('markets').length }; });
  check('T3: 「はじめる」を二度押しても 商品 2・マルシェ 1', dup.p === 2 && dup.m === 1, JSON.stringify(dup));
  check('初回案内で商品2つ・マルシェ1つが入り、出店の登録へ進む', (await page.locator('.market-card').count()) === 1, 'market-card');

  // 会場に場所(緯度経度)と出店料を入れる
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
  const cat = await txt(page.locator('main'));
  check('商品が2つ登録されている(クッキー・食パン)', cat.includes('クッキー') && cat.includes('食パン'), cat.slice(0, 80));

  // 出店を作る
  await go(page, '#/events/new');
  await page.waitForSelector('.market-card');
  await until(async () => (await page.locator('.wx').innerText()).includes('天気: '), 8000, '天気の表示');
  check('出店の登録画面で天気(偽のOpen-Meteo応答)が出る', true);
  await page.getByRole('button', { name: '出店を登録する' }).click();
  await until(() => page.url().includes('#/event/'), 8000, '出店の画面へ');
  const evId = page.url().split('#/event/')[1];
  CUR.evId = evId;
  await page.waitForSelector('.plan-row');
  await shot(page, 'a03-plan-initial');

  // 持参計画(クッキー5・食パン12)
  const planRows = page.locator('.plan-row');
  check('持参計画に商品の行が2つある', (await planRows.count()) === 2, await planRows.count());
  await planRows.nth(0).locator('input[type=number]').fill('5');
  await planRows.nth(0).locator('input[type=number]').press('Tab');
  await planRows.nth(1).locator('input[type=number]').fill('12');
  await planRows.nth(1).locator('input[type=number]').press('Tab');
  await until(async () => (await page.locator('.plan-sum').innerText()).includes(yen(5 * 300 + 12 * 400)), 5000, '見込み売上');
  check('持参計画: 見込み売上が 6,300円(5×300 + 12×400)', true);
  // 積み込みチェック
  await page.locator('label.check', { hasText: '値札・POP' }).locator('input').check();
  check('積み込みチェックが1つ付く', (await txt(page.locator('.card', { hasText: '積み込みチェック' }).locator('h2'))).includes('1/'));
  await scanScreen(page, 'plan');
  await shot(page, 'a04-plan');

  // 販売画面へ
  await page.getByRole('button', { name: '当日の販売を始める' }).click();
  check('販売開始で「つり銭はいくら?」を聞かれる(初期値 0 のまま始める)', await answerCashDialog(page));
  await page.waitForSelector('.sell .tile');
  await sleep(300);
  check('販売画面に商品タイルが2つ出る', (await page.locator('.tile').count()) === 2, await page.locator('.tile').count());

  const ledger = []; // {p, q, pay, t} 売れた記録の帳簿(取り消しは末尾の会計を外す)
  const tile = p => page.locator('.tile', { hasText: NAME[p] });
  // 1) すぐ記録 10 回(食パン6・クッキー4)
  // 仕様(監査 B10): 20 秒以内・同じ支払い方法の連続タップは同じ会計。20 秒をこえたら別会計。
  //   0-2 回目 = 会計 qA(まとめられる) / 21 秒あける / 3-5 回目 = qB / 21 秒あける / 6-9 回目 = qC
  await page.clock.install();
  for (let i = 0; i < 10; i++) {
    const p = i < 6 ? 'bread' : 'cookie';
    if (i === 3 || i === 6) { await until(async () => (await stat(page, '点数')) === String(i), 8000, '点数' + i); await page.clock.fastForward(21000); }
    await tile(p).click();
    ledger.push({ p, q: 1, pay: 'cash', t: i < 3 ? 'qA' : i < 6 ? 'qB' : 'qC' });
  }
  await until(async () => (await stat(page, '点数')) === '10', 8000, '点数10');
  check('すぐ記録10回: 点数10・今日の売上 3,600円', (await stat(page, '今日の売上')) === yen(3600), await stat(page, '今日の売上'));
  await scanScreen(page, 'sell');
  await shot(page, 'a05-sell');

  // 2) まとめ会計(現金): 食パン2・クッキー1 → 5,000円預かり → お釣り 3,900円
  await page.locator('.seg button', { hasText: 'まとめ会計' }).click();
  await tile('bread').click(); await tile('bread').click(); await tile('cookie').click();
  await until(async () => (await page.locator('.cartbar').innerText()).includes('1,100円'), 5000, 'カート合計');
  check('まとめ会計: カート 3点・合計 1,100円', true);
  await page.locator('.cartbar button', { hasText: '会計へ' }).click();
  await page.locator('.sheet .keypad, .sheet').first().waitFor();
  await page.locator('.sheet .btn.sm', { hasText: '5,000円' }).click();
  await until(async () => (await page.locator('.co-change').innerText()).includes('3,900円'), 5000, 'お釣り表示');
  check('会計画面: 5,000円 預かりで お釣り 3,900円 と表示', true);
  await scanScreen(page, 'checkout');
  await shot(page, 'a06-checkout');
  await page.locator('.sheet button', { hasText: '現金で会計' }).click();
  await until(async () => (await page.locator('#toast').innerText()).includes('お釣り 3,900円'), 5000, '会計のお知らせ');
  ledger.push({ p: 'bread', q: 2, pay: 'cash', t: 'c1' }, { p: 'cookie', q: 1, pay: 'cash', t: 'c1' });
  check('現金会計のお知らせに お釣り 3,900円 が出る', true);

  // 3) まとめ会計(キャッシュレス): 食パン1 → あとで直前取り消し
  await tile('bread').click();
  await page.locator('.cartbar button', { hasText: '会計へ' }).click();
  await page.locator('.sheet button', { hasText: 'キャッシュレスで会計' }).click();
  await until(async () => (await page.locator('#toast').innerText()).includes('キャッシュレス'), 5000, 'キャッシュレス会計');
  ledger.push({ p: 'bread', q: 1, pay: 'cashless', t: 'c2' });
  await until(async () => (await stat(page, '点数')) === '14', 5000, '点数14');
  check('キャッシュレス会計を記録(点数 14)', true);

  // 4) 直前を取り消す 1 回 → キャッシュレス会計が消える
  await page.locator('button.undo').click();
  await until(async () => (await page.locator('#toast').innerText()).includes('取り消しました'), 5000, '取り消し');
  ledger.splice(ledger.findIndex(x => x.t === 'c2'), 1);
  const toastUndo = await page.locator('#toast').innerText();
  check('直前を取り消すと、食パン 400円 の会計が消える', toastUndo.includes('食パン 400円'), toastUndo);
  await until(async () => (await stat(page, '点数')) === '13', 5000, '点数13');

  // 4b) N1: キャッシュレスは「この客のあいだ」続く。2 タップ → 2 件とも cashless・同じ ticket
  const salesNow = () => page.evaluate(async () => { const { db } = await import(new URL('app/ui/api.js', location.href).href); return db.all('sales').map(s => ({ pay: s.pay, ticket: s.ticket, at: s.at, id: s.id })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)); });
  await page.locator('.seg button', { hasText: 'すぐ記録' }).click();
  const before = (await salesNow()).length;
  await page.locator('.payrow .seg button', { hasText: 'キャッシュレス' }).click();
  await tile('bread').click(); await tile('bread').click();
  await until(async () => (await stat(page, '点数')) === '15', 5000, '点数15');
  const sn = await until(async () => { const x = await salesNow(); return x.length === before + 2 ? x : null; }, 5000, 'キャッシュレス 2 件の保存');
  const two = sn.slice(-2);
  check('キャッシュレスで 2 タップ → 2 件とも cashless・同じ ticket', two.every(x => x.pay === 'cashless') && two[0].ticket === two[1].ticket, JSON.stringify(two));
  check('帯に「キャッシュレスの客: 2点」と「次の客へ」が出る', (await page.locator('.cl-band').innerText()).includes('キャッシュレスの客: 2点') && (await page.locator('.cl-band button', { hasText: '次の客へ' }).count()) === 1, await page.locator('.payrow').innerText());
  // S3: 直前を取り消す 二度押しは 1 回。連続で取り消した分は「元に戻す」で全部戻る
  await page.clock.fastForward(7000);
  await page.locator('button.undo').dblclick();
  await until(async () => (await stat(page, '点数')) === '14', 5000, '二度押しで 1 件だけ消える');
  await sleep(300);
  check('「直前を取り消す」の二度押しは 1 件だけ消える', (await stat(page, '点数')) === '14', await stat(page, '点数'));
  await page.clock.fastForward(1100);
  await page.locator('button.undo').click();
  await until(async () => (await stat(page, '点数')) === '13', 5000, '2 回目の取り消し');
  check('取り消しを続けると、元に戻すの表示が 2 点分になる', (await page.locator('#toast').innerText()).includes('元に戻す(2点)'), await page.locator('#toast').innerText());
  await page.locator('#toast .toast-act').click();
  await until(async () => (await stat(page, '点数')) === '15', 5000, '元に戻す');
  check('「元に戻す」で連続で取り消した 2 件とも戻る', true);
  await page.clock.fastForward(1100);
  await page.locator('button.undo').click();
  await until(async () => (await stat(page, '点数')) === '14', 5000, 'もう一度');
  await page.clock.fastForward(1100);
  await page.locator('button.undo').click();
  await until(async () => (await stat(page, '点数')) === '13', 5000, '点数13に戻す');
  await page.locator('.cl-band button', { hasText: '次の客へ' }).click();
  check('「次の客へ」で現金に戻る', (await page.locator('.cl-band').count()) === 0);

  // 5) クッキーを売り切る(5個目は上の会計で売れた) → 完売 → 欠品の声 +1
  const cookieTile = tile('cookie');
  check('クッキーが完売表示になる', (await cookieTile.innerText()).includes('完売'), await cookieTile.innerText());
  await cookieTile.click();
  const askSheet = page.locator('.sheet .extra');
  await askSheet.waitFor({ timeout: 5000 });
  check('完売の商品をタップすると「1個多く/欠品の声」を選ぶシートが出る', true);
  await askSheet.getByRole('button', { name: '欠品の声 +1' }).click();
  await until(async () => (await page.locator('#toast').innerText()).includes('欠品の声 +1'), 5000, '欠品の声');
  check('欠品の声 +1 で 1回 と出る', (await tile('cookie').innerText()).includes('欠品の声 1'), await tile('cookie').innerText());
  await shot(page, 'a07-soldout');
  check('売上・点数の表示が帳簿と一致(点数13・売上 4,700円)', (await stat(page, '今日の売上')) === yen(4700) && (await stat(page, '点数')) === '13',
    `${await stat(page, '今日の売上')} / ${await stat(page, '点数')}`);

  // 締めへ
  await page.locator('.sell-top button').first().click();
  await page.locator('.dialog button', { hasText: '出る' }).click();
  await page.waitForSelector('a.btn[href="#/close/' + evId + '"]');
  await page.locator('a.btn[href="#/close/' + evId + '"]').click();
  await page.waitForSelector('.close-row');
  check('締め画面: 商品ごとの行が2つ', (await page.locator('.close-row').count()) === 2, await page.locator('.close-row').count());

  // 残り1つを手で直す(食パン 残りは計算 4 → 実数 3)
  const breadRow = page.locator('.close-row', { hasText: '食パン' });
  const leftIn = breadRow.locator('.two input[type=number]').nth(0);
  check('残りはアプリの計算(4)で入っている', (await leftIn.inputValue()) === '4', await leftIn.inputValue());
  await leftIn.fill('3'); await leftIn.press('Tab');
  await until(async () => (await breadRow.locator('.diff').innerText()).includes('アプリの計算は 4'), 4000, '差の表示');
  check('残りを手で3に直すと「アプリの計算は 4(差 -1)」と出る', true);
  check('食パンの残りを直すと、当日当たり前の廃棄は 0(日持ち扱い)', (await breadRow.locator('.two input[type=number]').nth(1).inputValue()) === '0');
  const cookieRow = page.locator('.close-row', { hasText: 'クッキー' });
  check('クッキーの残りは 0', (await cookieRow.locator('.two input[type=number]').nth(0).inputValue()) === '0');

  // 客数・混み具合・現金・経費
  const cust = page.locator('label.field', { hasText: '客数' }).locator('input');
  check('客数は会計の数(すぐ記録 3 会計+まとめ 1 = 4)で入っている', (await cust.inputValue()) === '4', await cust.inputValue());
  await page.locator('.chips.crowd button', { hasText: '3 ふつう' }).click();
  const expectedText = () => txt(page.locator('section.card', { hasText: '2. 現金' }).locator('p', { hasText: '計算上の現金' }));
  check('締め: 計算上の現金は 4,700円(つり銭 0 + 現金の売上)', (await expectedText()).includes('4,700円'), await expectedText());
  await page.getByRole('button', { name: '＋ 経費を足す' }).click();
  await page.locator('.sheet').waitFor();
  await page.locator('.sheet input[placeholder="金額"]').fill(String(EXPENSE));
  await page.locator('.sheet input[placeholder="メモ(任意)"]').fill('テスト');
  await page.locator('.sheet label.check', { hasText: '現金で払った' }).locator('input').check();
  await page.locator('.sheet button', { hasText: '保存' }).click();
  await until(async () => (await page.locator('.sheet').count()) === 0, 5000, '経費の保存');
  await until(async () => (await page.locator('.list-row').innerText()).includes('交通費 テスト'), 5000, '経費の一覧');
  check('経費 500円(交通費・現金で払った)を足せる', true);
  await until(async () => (await expectedText()).includes('4,200円'), 4000, '経費のあとの計算上の現金');
  check('N2: 現金の経費を足すと、計算上の現金が 4,200円 に変わる', true);
  await page.locator('label.field', { hasText: 'つり銭' }).locator('input').fill('1000');
  await until(async () => (await expectedText()).includes('5,200円'), 4000, 'つり銭を直したあと');
  check('S1: 締めでつり銭を 1,000円 に直すと、計算上の現金が 5,200円 になる', true);
  await page.locator('label.field', { hasText: '財布の中の実数' }).locator('input').fill('5200');
  await until(async () => (await page.locator('.cash-diff').innerText()).includes('ぴったり'), 4000, '現金の一致');
  check('現金の実数 5,200円 で「ぴったり合っています」', true);
  check('締めの見出しに「3-2」がない(番号の見出しを普通に)', !(await page.locator('main').innerText()).includes('3-2'));
  await scanScreen(page, 'close');
  await shot(page, 'a08-close');

  await page.getByRole('button', { name: '締める', exact: true }).click();
  await until(() => page.url().includes('#/event/' + evId), 8000, '結果画面へ');
  await page.waitForSelector('.kpi-big');
  await sleep(200);
  await scanScreen(page, 'result');
  await shot(page, 'a09-result');

  // 結果の数字 = 帳簿から計算した期待値
  const live = ledger;
  const sales = live.reduce((a, x) => a + x.q * PRICE[x.p], 0);
  const items = live.reduce((a, x) => a + x.q, 0);
  const cost = live.reduce((a, x) => a + x.q * COST[x.p], 0);
  const tickets = new Set(live.map(x => x.t)).size;
  const profit = sales - cost - FEE - EXPENSE;
  const kv = {};
  for (const k of await page.locator('.kpi-grid .kpi').all()) {
    const lab = (await k.locator('small').innerText()).trim(), val = (await k.locator('b').innerText()).trim();
    kv[lab] = val;
  }
  const profitText = (await page.locator('.kpi-big b').innerText()).trim();
  const exp = { 売上: yen(sales), 原価: yen(cost), 出店料: yen(FEE), 経費: yen(EXPENSE), 点数: String(items), 客数: String(tickets), 客単価: yen(Math.round(sales / tickets)), 時給: yen(profit / 5), 売り切れ: '1品', 余り: '3個', 廃棄: '0円', 現金の差: '0円' };
  const mism = Object.entries(exp).filter(([k, v]) => kv[k] !== v).map(([k, v]) => `${k}: 期待 ${v} / 実際 ${kv[k]}`);
  check(`結果の数字が販売操作と一致(売上 ${yen(sales)}・点数 ${items}・利益 ${yen(profit)})`, mism.length === 0 && profitText === yen(profit), mism.join(' | ') + ` 利益 ${profitText} 期待 ${yen(profit)}`);
  const cellsOf = async name => { const tr = page.locator('table.tbl tbody tr', { hasText: name }).first(); return (await tr.locator('td').allInnerTexts()).map(t => t.trim()); };
  const bc = await cellsOf('食パン'), cc = await cellsOf('クッキー');
  const bExp = ['12', '8', '3', yen(3200), yen(1920)];
  check('商品別: 食パン 持参12・売れた8・余り3・売上 3,200円・利益 1,920円', bExp.every((v, i) => bc[i + 1] === v), bc.join(' | '));
  check('商品別: クッキー 持参5・売れた5✓(売り切れ)・売上 1,500円・利益 950円', cc[1] === '5' && cc[2] === '5✓' && cc[4] === yen(1500) && cc[5] === yen(950), cc.join(' | '));
  check('N2: 結果画面の「現金の差」が締め画面と同じ 0円', kv['現金の差'] === '0円', kv['現金の差']);
  check('結果の見出しに混み具合 3/5 が出る', (await page.locator('.sub-line').innerText()).includes('混み具合 3/5'));
  check('推奨との答え合わせの節がある', (await page.locator('h2', { hasText: '推奨との答え合わせ' }).count()) === 1);
  CUR.expect = { sales, items, cost, profit, tickets };

  // ---- 第3回 T1・T2: キャッシュレスの会計まとめと、タイマー任せにしない現金への復帰 ----
  const evId2 = await page.evaluate(async () => {
    const { db, model } = await import(new URL('app/ui/api.js', location.href).href);
    const mk = db.all('markets')[0], pr = db.all('products');
    const ev = await model.createEvent({ marketId: mk.id, date: '2031-01-05' });
    await model.startEvent(ev.id, { cashStart: 0 });
    for (const p of pr) await model.setPlanned(ev.id, p.id, p.name === 'クッキー' ? 1 : 6);
    return ev.id;
  });
  await go(page, '#/sell/' + evId2);
  await page.waitForSelector('.sell .tile');
  const sales2 = () => page.evaluate(async id => { const { db } = await import(new URL('app/ui/api.js', location.href).href); return db.all('sales').filter(s => s.eventId === id).map(s => ({ pay: s.pay, ticket: s.ticket, at: s.at, pid: s.productId })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)); }, evId2);
  const cnt2 = async n => until(async () => { const x = await sales2(); return x.length === n ? x : null; }, 5000, `売上 ${n} 件`);
  const t2 = p => page.locator('.tile', { hasText: NAME[p] });
  await page.locator('.payrow .seg button', { hasText: 'キャッシュレス' }).click();
  await t2('bread').click();           // 通常
  await t2('cookie').click();          // クッキー 1 個 → 完売
  await cnt2(2);
  await t2('cookie').click();          // 完売 → 1個多く
  await page.locator('.sheet .extra').getByRole('button', { name: /1個多く持ってきていた/ }).click();
  await cnt2(3);
  await t2('bread').click();           // 通常
  const x1 = await cnt2(4);
  check('T1: キャッシュレスで 通常→1個多く→通常 が同じ ticket・全部 cashless', x1.every(x => x.pay === 'cashless') && new Set(x1.map(x => x.ticket)).size === 1, JSON.stringify(x1));
  check('T1: 1個多くのあとも帯は「キャッシュレスの客: 4点」', (await page.locator('.cl-band').innerText()).includes('キャッシュレスの客: 4点'), await page.locator('.cl-band').innerText());
  // T2: 時計だけ 90 秒進める(タイマーは動かさない)→ 次のタップは現金・別会計
  const nowMs = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(new Date(nowMs + 90000));
  await t2('bread').click();
  const x2 = await cnt2(5);
  check('T2: 時計だけ進んでタイマーが動かなくても、次のタップは cash・別の会計', x2[4].pay === 'cash' && x2[4].ticket !== x2[3].ticket, JSON.stringify(x2.slice(3)));
  check('T2: 現金に戻ると帯が消える', (await page.locator('.cl-band').count()) === 0);
  // 押しただけで何もタップしない場合
  await page.locator('.payrow .seg button', { hasText: 'キャッシュレス' }).click();
  await page.clock.setSystemTime(new Date(nowMs + 90000 + 120000));
  await t2('bread').click();
  const x3 = await cnt2(6);
  check('T2: キャッシュレスを押して 2 分タップしなければ、次のタップは cash', x3[5].pay === 'cash', JSON.stringify(x3.slice(4)));
  // visibilitychange で戻ったとき
  await page.locator('.payrow .seg button', { hasText: 'キャッシュレス' }).click();
  await page.clock.setSystemTime(new Date(nowMs + 90000 + 120000 + 60000));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await until(async () => (await page.locator('.cl-band').count()) === 0, 3000, '戻ったとき現金に');
  check('T2: 画面に戻ったとき(visibilitychange)、20 秒以上たっていれば現金に戻る', true);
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
  const shopName = await txt(page.locator('.page-head h1'));
  check('再読み込み後も店名が残る(テスト店)', shopName === 'テスト店', shopName);
  await go(page, '#/events');
  await page.waitForSelector('.list-row');
  check('再読み込み後も出店の記録が残る', (await page.locator('main').innerText()).includes('テスト公園マルシェ'));
  await go(page, '#/event/' + CUR.evId);
  await page.waitForSelector('.kpi-big');
  check('再読み込み後も締めた結果(売上 4,700円)が残る', (await page.locator('.kpi-grid').innerText()).includes(yen(4700)));

  // service worker を有効にして、キャッシュが入るまで待つ
  await until(() => page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false;
    await navigator.serviceWorker.ready;
    return !!navigator.serviceWorker.controller;
  }), 15000, 'service worker の制御');
  const cached = await page.evaluate(async () => {
    const k = (await caches.keys()).find(x => x.startsWith('marche-'));
    if (!k) return [];
    return (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname);
  });
  check('service worker がアプリ一式をキャッシュしている', cached.includes('/app/ui/sell.js') && cached.includes('/index.html') && cached.includes('/app/main.js'), `${cached.length} 件`);

  // 明日の出店を作って持参を入れる(オンラインのうちに)
  const tomorrow = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await go(page, '#/events/new?date=' + tomorrow);
  await page.waitForSelector('.market-card');
  await page.getByRole('button', { name: '出店を登録する' }).click();
  await until(() => page.url().includes('#/event/'), 8000, '明日の出店');
  const id = page.url().split('#/event/')[1];
  await page.waitForSelector('.plan-row');
  const pr = page.locator('.plan-row');
  await pr.nth(0).locator('input[type=number]').fill('6'); await pr.nth(0).locator('input[type=number]').press('Tab');
  await pr.nth(1).locator('input[type=number]').fill('6'); await pr.nth(1).locator('input[type=number]').press('Tab');
  await sleep(300);

  // オフラインで販売画面を開き直して記録
  await ctx.setOffline(true);
  await page.goto(BASE + 'index.html?offline=1#/sell/' + id);
  await answerCashDialog(page);
  await page.waitForSelector('.sell .tile', { timeout: 15000 });
  check('オフラインで販売画面が開く', (await page.evaluate(() => navigator.onLine)) === false);
  await scanScreen(page, 'offline-sell');
  await shot(page, 'b01-offline-sell');
  await page.locator('.seg button', { hasText: 'すぐ記録' }).click();
  for (let i = 0; i < 3; i++) await page.locator('.tile', { hasText: '食パン' }).click();
  try { await until(async () => (await stat(page, '点数')) === '3', 8000, 'オフラインでの記録'); }
  catch (e) { check('オフラインでも記録できる(食パン3個)', false, await diag(page)); throw e; }
  check('オフラインでも記録できる(食パン3個・売上 1,200円)', (await stat(page, '今日の売上')) === yen(1200), await stat(page, '今日の売上'));

  // 戻ったら、記録が残っていて同期の心配がない
  await ctx.setOffline(false);
  await page.goto(BASE + 'index.html#/sell/' + id);
  await answerCashDialog(page);
  await page.waitForSelector('.sell .tile', { timeout: 15000 });
  await until(async () => (await stat(page, '点数')) === '3', 8000, 'オンライン復帰後の点数');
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
// ---------- シナリオ g: iPhone(ホーム画面)の初回・保存の確かめ・つり銭をもどる ----------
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
  // S4: つり銭の「もどる」で二重に聞かない
  await page.getByRole('button', { name: '当日の販売を始める' }).or(page.locator('a', { hasText: '販売を始める' })).first().click();
  const d = page.locator('.dialog', { hasText: 'つり銭はいくら' }); await d.waitFor();
  await d.getByRole('button', { name: 'もどる' }).click();
  await until(() => page.url().includes('#/event/' + id), 5000, '出店の画面へ戻る');
  await sleep(300);
  check('S4: つり銭の「もどる」で「販売画面を出ますか?」が出ない', (await page.locator('.dialog').count()) === 0, await page.locator('.dialog').count());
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
