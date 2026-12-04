// Ihatov 出店記録 3.2 E2E (Playwright)。単独実行: node marche/tests/e2e.mjs
// 中で python3 -m http.server を marche/ で起動し、終わったら止める。390x844 と 360x740 の2幅で通す。
// open-meteo への通信は page.route で偽の応答を返す。結果は標準出力と marche/docs/shots/v32/e2e-result.json。
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const HERE = dirname(fileURLToPath(import.meta.url));
// playwright を読む。通常の import が無理なら NODE_PATH の中から探す(グローバル導入に対応)
let DEVICES = {};
async function loadChromium() {
  try { const m = await import('playwright'); DEVICES = m.devices ?? m.default.devices; return m.chromium ?? m.default.chromium; } catch (e) { /* 次へ */ }
  for (const dir of (process.env.NODE_PATH || '').split(':').filter(Boolean)) {
    const f = join(dir, 'playwright', 'index.js');
    if (existsSync(f)) { const m = await import(pathToFileURL(f).href); DEVICES = m.devices ?? m.default.devices; return m.chromium ?? m.default.chromium; }
  }
  throw new Error('playwright が見つかりません(npm i playwright か NODE_PATH を確認)');
}
const chromium = await loadChromium();
const MARCHE = resolve(HERE, '..');
const SHOTS = join(MARCHE, 'docs', 'shots', 'v32');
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
  catch (e) { check(`${title} が最後まで進む`, false, `${e.message.split("\n").slice(0,12).join(" | ")} / 直前に通った確認: ${LAST}`); }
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
const BANNED = ['キャッシュレス', 'お釣り', '預かり', 'つり銭', '直前を取り消す', 'タップで売れた', '現金', 'マルシェ帳', '在庫', '原価', 'お客様とことば', '商品と在庫', '経費', '季節', '余ったら', '旬の月', '緯度', '経度', '連絡先'];
async function noBanned(page, screen) {
  const t = await page.locator('body').innerText();
  const hit = BANNED.filter(w => t.includes(w));
  check(`レジ・在庫・原価・経費・季節・余ったら・緯度経度・連絡先の言葉と旧名称が出ない [${screen}]`, hit.length === 0, hit.join(','));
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
    const els = [...document.querySelectorAll('button, a, input, select, textarea, summary')].filter(e => !(e.tagName === 'INPUT' && ['checkbox', 'radio', 'file'].includes(e.type)));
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
const NAME = { cookie: 'クッキー', bread: '食パン', jam: 'ジャム' };
const kpis = async page => {
  const kv = {};
  for (const k of await page.locator('.kpi-grid .kpi').all()) kv[(await k.locator('small').innerText()).trim()] = (await k.locator('b').innerText()).trim();
  return kv;
};

// ---------- 3.0 の道具 ----------
const todayJP = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const flat = s => String(s).replace(/\s+/g, ' ').trim();
const lineOf = (page, evId, name) => apiEval(page, (api, k) => { const p = api.db.all('products').find(x => x.name === k.n); return api.db.get('lines', k.e + ':' + p.id); }, { n: name, e: evId });
async function newEv(page, { date, name, org, chip }) {
  await go(page, '#/events/new?date=' + date);
  await page.waitForSelector('.market-card');
  await page.locator('input[aria-label="イベント名"]').fill(name);
  if (chip) await page.locator('.chips .chip', { hasText: chip }).click();
  else await page.locator('input[aria-label="主催者"]').fill(org);
  await page.getByRole('button', { name: '出店を登録する' }).click();
  await until(() => page.url().includes('#/event/'), 8000, '出店の画面へ');
  await page.waitForSelector('#sec-target .target-row');
  return page.url().split('#/event/')[1];
}
async function setTarget(page, evId, name, n) {
  const inp = page.locator('.target-row', { hasText: name }).locator('input[type=number]');
  await inp.fill(String(n)); await inp.press('Tab');
  await until(async () => (await lineOf(page, evId, name)).target === n, 5000, `${name} の目標 ${n}`);
}
const readStatus = async page => flat(await page.locator('#rec-kpi').innerText());

// 小さな PNG を作る(写真の選択テスト用)
import { deflateSync } from 'node:zlib';
function makePng(w, h) {
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3; raw[i] = x * 255 / w; raw[i + 1] = y * 255 / h; raw[i + 2] = 120; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const chkItems = page => apiEval(page, api => api.model.checklistItems());
// 持ち物の共通項目: 先頭の項目の持ち手を長押し(400ms)→ 下へ 2 つぶん動かして離す → 順番が変わり、再表示しても保たれる
async function dragCheck(page, { touch = false } = {}) {
  const before = await chkItems(page);
  const grip = page.locator('#chk-edit .chk-edit[data-item] .grip').first();
  await grip.evaluate(e => e.scrollIntoView({ block: 'center' })); await sleep(200);
  const b = await grip.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  const rowH = (await page.locator('#chk-edit .chk-edit[data-item]').nth(1).boundingBox()).y - (await page.locator('#chk-edit .chk-edit[data-item]').nth(0).boundingBox()).y;
  const steps = 14, dy = rowH * 2.4;
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    const tp = yy => [{ x, y: yy, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(y) });
    await sleep(520);
    check('長押しで持ち上がった見た目(lifted)になる', (await page.locator('#chk-edit .chk-edit.lifted').count()) === 1);
    for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(y + dy * i / steps) }); await sleep(20); }
    check('動かしている間は入る場所の線が出る', (await page.locator('#chk-edit .chk-drop').count()) === 1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(x, y); await page.mouse.down(); await sleep(520);
    check('長押しで持ち上がった見た目(lifted)になる', (await page.locator('#chk-edit .chk-edit.lifted').count()) === 1);
    for (let i = 1; i <= steps; i++) { await page.mouse.move(x, y + dy * i / steps); await sleep(20); }
    check('動かしている間は入る場所の線が出る', (await page.locator('#chk-edit .chk-drop').count()) === 1);
    await page.mouse.up();
  }
  await until(async () => (await chkItems(page))[0] !== before[0], 5000, '並べ替えの保存');
  const after = await chkItems(page), exp = before.slice(1, 3).concat(before[0], before.slice(3));
  check(`長押しして動かすと順番が変わる(${touch ? 'タッチ' : 'マウス'}・先頭が 3 番目へ)`, after.join('|') === exp.join('|'), after.slice(0, 4).join(',') + ' / ' + exp.slice(0, 4).join(','));
  await page.reload(); await page.waitForSelector('#chk-edit');
  check('再表示しても並び順が保たれる', (await chkItems(page)).join('|') === exp.join('|'));
  const shown = await page.locator('#chk-edit input[aria-label^="項目"]').evaluateAll(a => a.map(i => i.value));
  check('画面の並びも保存した順', shown.join('|') === exp.join('|'));
  await shot(page, touch ? 'v32-settings-reorder-touch' : 'v32-settings-reorder');
  // 短く触れただけ(長押しではない)では動かない
  const g2 = page.locator('#chk-edit .chk-edit[data-item] .grip').first(); const b2 = await g2.boundingBox();
  await page.mouse.move(b2.x + 20, b2.y + 20); await page.mouse.down(); await page.mouse.move(b2.x + 20, b2.y + 120, { steps: 5 }); await page.mouse.up(); await sleep(300);
  check('長押しせずに動かしても順番は変わらない', (await chkItems(page)).join('|') === exp.join('|'));
}

// ---------- シナリオ a: 初回 → ホーム → 出店 → 目標 → 仕込み → 持ち物 → 当日 → 販売記録 → 振り返り → ことば → お客様 → 分析 ----------
async function scenA(ctx) {
  const page = await newPage(ctx, 'a');
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  check('まっさらな状態で初回案内(welcome)に入る', page.url().includes('#/welcome'), page.url());
  const wt = await page.locator('.welcome').innerText();
  check('ようこそ画面は新しい名前「Ihatov 出店記録」', wt.includes('Ihatov 出店記録') && !wt.includes('マルシェ帳'));
  await noBanned(page, 'welcome');
  await scanScreen(page, 'welcome');
  await shot(page, 'a01-welcome');
  await page.locator('.welcome section.card').nth(0).locator('input').fill('テスト店');
  const rows = page.locator('.ob-row');
  check('ようこそ画面に原価の欄がない(商品の行は 名前・値段・いつも何個 の 3 つ)', (await rows.first().locator('input').count()) === 3 && !(await page.locator('.welcome').innerText()).includes('原価'));
  for (const [i, [nm, pr, us]] of [['クッキー', '300', '5'], ['食パン', '400', '12'], ['ジャム', '800', '6']].entries()) {
    const ins = rows.nth(i).locator('input');
    await ins.nth(0).fill(nm); await ins.nth(1).fill(pr); await ins.nth(2).fill(us);
  }
  await page.getByPlaceholder('例: 〇〇公園マルシェ(あとで足せます)').fill('テスト公園');
  await page.getByRole('button', { name: 'はじめる', exact: true }).dblclick();
  await page.waitForSelector('.market-card');
  const dup = await apiEval(page, api => ({ p: api.db.all('products').length, m: api.db.all('markets').length }));
  check('「はじめる」を二度押しても 商品 3・会場 1', dup.p === 3 && dup.m === 1, JSON.stringify(dup));

  // ---- ホーム ----
  await go(page, '#/home');
  await page.waitForSelector('.menu-btn');
  await sleep(500);
  const menu = (await page.locator('.menu-btn').allInnerTexts()).map(flat);
  check('ホームの目次ボタンは 3 つ(出店/仕込み/分析)だけ', menu.length === 3 && ['出店', '仕込み', '分析'].every((t, i) => menu[i] === t), menu.join('|'));
  check('ホームに 在庫・お客様 のリンクがない', (await page.locator('a[href="#/catalog"], a[href="#/people"], a[href^="#/people/"]').count()) === 0);
  check('下のタブバーがない', (await page.locator('#tabs, nav[aria-label="メニュー"]').count()) === 0);
  check('設定の ⚙ が右上にある', (await page.locator('a.gear[href="#/settings"]').count()) === 1);
  const bg = await page.evaluate(() => ({ img: document.getElementById('home-bg') !== null || document.querySelectorAll('body img').length, bg: getComputedStyle(document.body).backgroundColor, bgImg: getComputedStyle(document.body).backgroundImage }));
  check('ホームの背景は紺一色 #16204a(画像なし)', bg.img === 0 && bg.bg === 'rgb(22, 32, 74)' && bg.bgImg === 'none', JSON.stringify(bg));
  check('ホームのアプリ名は「Ihatov 出店記録」', (await txt(page.locator('.app-name'))).includes('Ihatov 出店記録'));
  check('出店がなければ「出店を登録する」', (await txt(page.locator('#next-event'))).includes('出店を登録する'));
  check('ことばが 0 件なら「うれしかった言葉を残しましょう」', (await txt(page.locator('#word-box'))).includes('うれしかった言葉を残しましょう'));
  await noBanned(page, 'home');
  await shot(page, 'a02-home');
  const hs = await scanScreen(page, 'home');
  check('ホームに 44px 未満のタップ対象がない', hs === 0, hs);

  // ---- 出店登録(イベント名・主催者) ----
  const d1 = addDays(todayJP(), 3), d2 = addDays(todayJP(), 10);
  const ev1 = await newEv(page, { date: d1, name: '春のマルシェ', org: 'テスト商店会' });
  CUR.evId = ev1;
  const info = await apiEval(page, (api, id) => { const e = api.db.get('events', id); return { n: e.eventName, o: e.organizer }; }, ev1);
  check('出店を登録するとイベント名・主催者が保存される', info.n === '春のマルシェ' && info.o === 'テスト商店会', JSON.stringify(info));
  check('出店の画面の見出しがイベント名', (await txt(page.locator('.page-head h1'))) === '春のマルシェ');
  const secs = await page.locator('main section.card h2').allInnerTexts();
  const want = ['基本情報', '持って行く数', '持ち物チェック', '当日', '販売記録', '振り返り', '宝物のことば'];
  check('出店の画面に セクションが縦に並ぶ', want.every(w => secs.some(s => s.includes(w))), secs.join('|'));
  check('持って行く数の初期値は おすすめ(いつもの数 5/12/6)', (await lineOf(page, ev1, 'クッキー')).target === 5 && (await lineOf(page, ev1, '食パン')).target === 12);
  await go(page, '#/events/new?date=' + d2);
  await page.waitForSelector('.market-card');
  check('主催者は過去の入力から選ぶチップが出る', (await page.locator('.chips .chip', { hasText: 'テスト商店会' }).count()) >= 1);
  await shot(page, 'a03-event-new');
  await page.locator('input[aria-label="イベント名"]').fill('夏のマルシェ');
  await page.locator('.chips .chip', { hasText: 'テスト商店会' }).click();
  await page.getByRole('button', { name: '出店を登録する' }).click();
  await until(() => page.url().includes('#/event/'), 8000, '2 件目');
  await page.waitForSelector('#sec-target .target-row');
  const ev2 = page.url().split('#/event/')[1];
  check('主催者チップで選んだ主催者が入る', (await apiEval(page, (api, id) => api.db.get('events', id).organizer, ev2)) === 'テスト商店会');
  await go(page, '#/events');
  await page.waitForSelector('.ev-row');
  const lt = await page.locator('main').innerText();
  check('出店の一覧: 予定にイベント名が並ぶ', lt.includes('予定') && lt.includes('春のマルシェ') && lt.includes('夏のマルシェ'));
  await scanScreen(page, 'events');

  // ---- 目標持ち込み数 ----
  await go(page, '#/event/' + ev1); await page.waitForSelector('#sec-target .target-row');
  for (const [n, v] of [['クッキー', 10], ['食パン', 20], ['ジャム', 6]]) await setTarget(page, ev1, n, v);
  await go(page, '#/event/' + ev2); await page.waitForSelector('#sec-target .target-row');
  for (const [n, v] of [['クッキー', 8], ['食パン', 10], ['ジャム', 4]]) await setTarget(page, ev2, n, v);
  check('持って行く数を −/＋ や入力で変えると保存される(出店1: 10/20/6、出店2: 8/10/4)', true);
  await go(page, '#/event/' + ev1); await page.waitForSelector('#sec-target .target-row');
  {
    const row = page.locator('.tg-item', { hasText: 'クッキー' });
    check('持って行く数: 1 商品 1 行(絵文字・名前・−/数/＋)で、理由は最初は出ていない', (await row.locator('.target-row .tg-emoji').count()) === 1 && (await row.locator('.target-row .stepper button').count()) === 2 && (await row.locator('.tg-why').isHidden()));
    const box = await row.locator('.target-row').boundingBox();
    check('持って行く数の 1 行は高さ 44〜52px', box.height >= 44 && box.height <= 52, box.height);
    check('おすすめと違う数(クッキー 10 ≠ 5)の行に小さな点が出る', await row.locator('.tg-dot').evaluate(e => getComputedStyle(e).visibility === 'visible'));
    await row.locator('.tg-name').click();
    check('名前を押すと理由が 1 行出る(おすすめ 5 個)', (await row.locator('.tg-why').isVisible()) && (await txt(row.locator('.tg-why'))).includes('おすすめ 5 個'), await txt(row.locator('.tg-why')));
    await row.locator('.tg-name').click();
    check('もう一度押すと理由が閉じる', await row.locator('.tg-why').isHidden());
    const sm = flat(await txt(page.locator('#plan-sum')));
    check('上に合計個数と見込み売上(36 個・10×300+20×400+6×800=15,800円)', sm.includes('合計 36 個') && sm.includes('15,800円'), sm);
    await page.locator('#all-rec').click();
    await page.waitForSelector('.dialog');
    check('手で直した行があるときは「全部おすすめにする」で確認が出る(まだ数は変わらない)', (await lineOf(page, ev1, 'クッキー')).target === 10);
    await page.locator('.dialog .btn.primary').click();
    await until(async () => (await lineOf(page, ev1, 'クッキー')).target === 5 && (await lineOf(page, ev1, '食パン')).target === 12, 5000, '全部おすすめ');
    check('「全部おすすめにする」で おすすめの数(5/12/6)になる', true);
    await page.locator('#toast .toast-act').click();
    await until(async () => (await lineOf(page, ev1, 'クッキー')).target === 10 && (await lineOf(page, ev1, '食パン')).target === 20, 5000, '元に戻す');
    check('トーストの「元に戻す」で、手で直した数(10/20)に戻る', true);
    for (const [n, v] of [['クッキー', 10], ['食パン', 20], ['ジャム', 6]]) await setTarget(page, ev1, n, v);
  }
  await scanScreen(page, 'event-planned');
  await shot(page, 'a04-event');

  // ---- 仕込み(1 商品 1 行・在庫なし) ----
  await go(page, '#/prep');
  await page.waitForSelector('.prep-card');
  check('仕込み: 近い出店順に 2 枚のカード', (await page.locator('.prep-card').count()) === 2 && (await page.locator('.prep-card').first().innerText()).includes('春のマルシェ'));
  const line = (card, name) => page.locator('.prep-card').nth(card).locator('.prep-line', { hasText: name });
  check('仕込み: 各カードは 1 商品 1 行(3 行)', (await page.locator('.prep-card').first().locator('.prep-line').count()) === 3 && (await page.locator('.prep-card').nth(1).locator('.prep-line').count()) === 3);
  check('仕込み: 作る数 = 持ち込み数(1 つ目 10、2 つ目 8。累計にしない)', (await txt(line(0, 'クッキー').locator('.pl-num'))) === '10' && (await txt(line(1, 'クッキー').locator('.pl-num'))) === '8');
  const lb = await line(0, 'クッキー').boundingBox();
  check('仕込み: 1 行の高さは 44〜52px', lb.height >= 44 && lb.height <= 52, lb.height);
  check('仕込み: カードの頭に「0 / 3 できた」と進みバー', flat(await txt(page.locator('.prep-card').first().locator('.prep-prog'))).includes('0 / 3 できた') && (await page.locator('.prep-card').first().locator('.prep-prog .bar i').count()) === 1, flat(await txt(page.locator('.prep-card').first().locator('.prep-prog'))));
  await shot(page, 'a05-prep');
  const ps = await scanScreen(page, 'prep');
  check('仕込みに 44px 未満のタップ対象がない', ps === 0, ps);
  await line(0, 'クッキー').locator('.pl-main').click();
  await until(async () => (await lineOf(page, ev1, 'クッキー')).madeDone === true, 5000, '行を押して完了');
  check('行を押すと完了(madeQty = 作る数 10)', (await lineOf(page, ev1, 'クッキー')).madeQty === 10);
  check('完了した行は色が変わり ✓ が付く、進みは 1 / 3', (await line(0, 'クッキー').evaluate(e => e.classList.contains('done'))) && (await txt(line(0, 'クッキー').locator('.pl-check'))) === '✓' && flat(await txt(page.locator('.prep-card').first().locator('.prep-prog'))).includes('1 / 3 できた'));
  check('完了しても 2 つ目の出店の作る数は変わらない(8)', (await txt(line(1, 'クッキー').locator('.pl-num'))) === '8');
  await line(0, 'クッキー').locator('.pl-main').click();
  await until(async () => (await lineOf(page, ev1, 'クッキー')).madeDone !== true, 5000, '取り消し');
  check('もう一度押すと完了を取り消せる', (await txt(page.locator('.prep-card').first().locator('.prep-prog'))).includes('0 / 3'));
  // 数字を押すと −/＋ が出て直せる
  await line(0, '食パン').locator('.pl-num').click();
  check('作る数の数字を押すと −/＋ が出る', (await line(0, '食パン').locator('.pl-step').count()) === 2);
  await line(0, '食パン').locator('.pl-step[aria-label="増やす"]').click();
  await until(async () => (await txt(line(0, '食パン').locator('.pl-num'))) === '21', 5000, '＋で21');
  check('＋ で作る数を直せる(20 → 21)', true);
  await until(async () => (await lineOf(page, ev1, '食パン')).target === 21, 5000, '目標に入る');
  check('まだの行の直しは持って行く数(目標)に保存される(画面を開き直しても残る)', (await lineOf(page, ev1, '食パン')).target === 21 && (await lineOf(page, ev1, '食パン')).planned === 21);
  await line(0, 'ジャム').locator('.pl-num').click();
  check('開いている −/＋ は 1 行だけ(別の行を押すと前の行は閉じる)', (await page.locator('.prep-line.open').count()) === 1 && (await line(0, '食パン').locator('.pl-step').count()) === 0);
  await page.locator('.prep-hint').click();
  check('外を押すと −/＋ が閉じる', (await page.locator('.prep-line.open').count()) === 0);
  const gap = await line(0, '食パン').evaluate(e => e.querySelector('.pl-main').getBoundingClientRect().right <= e.querySelector('.pl-qty').getBoundingClientRect().left - 16 + 0.5);
  const chk = await line(0, '食パン').evaluate(e => { const c = e.querySelector('.pl-check').getBoundingClientRect(), r = e.getBoundingClientRect(); return c.left - r.left < 40; });
  check('チェックは行の左、数字とは 16px 以上離れている', gap && chk, `${gap} ${chk}`);
  await line(0, '食パン').locator('.pl-num').click(); await line(0, '食パン').locator('.pl-step[aria-label="減らす"]').click();
  await until(async () => (await lineOf(page, ev1, '食パン')).target === 20 && (await txt(line(0, '食パン').locator('.pl-num'))) === '20', 5000, '−で20');
  await page.locator('.prep-hint').click();
  await line(0, '食パン').locator('.pl-main').click();
  await until(async () => (await lineOf(page, ev1, '食パン')).madeDone === true, 5000, '食パン完了');
  check('直した数(20 に戻した)で完了する', (await lineOf(page, ev1, '食パン')).madeQty === 20);
  await line(0, '食パン').locator('.pl-num').click({ force: true });
  check('完了した行は数字を押しても数を変えない(−/＋ は出ない・madeQty は 20 のまま)', (await line(0, '食パン').locator('.pl-step').count()) === 0 && (await lineOf(page, ev1, '食パン')).madeQty === 20);
  await line(0, 'クッキー').locator('.pl-main').click(); await line(0, 'ジャム').locator('.pl-main').click();
  await until(async () => (await lineOf(page, ev1, 'ジャム')).madeDone === true && (await lineOf(page, ev1, 'クッキー')).madeDone === true, 5000, '全部完了');
  await page.waitForSelector('.prep-card.done');
  check('全部完了すると、そのカードが完了の色になり 3 / 3 できた', flat(await txt(page.locator('.prep-card.done .prep-prog'))).includes('3 / 3 できた'));
  await noBanned(page, 'prep');
  await go(page, '#/home'); await page.waitForSelector('#next-event .prog');
  check('ホームの次の出店に あと N 日 と 仕込み 3 / 3 できた が出る', /あと\s*\d+\s*日/.test(await txt(page.locator('#next-event'))) && /仕込み 3 \/ 3 できた/.test(flat(await txt(page.locator('#next-event')))), flat(await txt(page.locator('#next-event'))));
  await go(page, '#/prep'); await page.waitForSelector('.prep-card');

  // ---- 持ち物チェック ----
  await go(page, '#/event/' + ev1); await page.waitForSelector('#sec-check label.check');
  check('持ち物チェックに共通項目(テント・テーブル…)が出る', (await page.locator('#sec-check label.check').count()) >= 8 && (await txt(page.locator('#sec-check'))).includes('テント'));
  await page.locator('#sec-check label', { hasText: 'テント' }).locator('input').check();
  await page.locator('#sec-check label', { hasText: 'テーブル' }).locator('input').check();
  await until(async () => { const c = (await apiEval(page, (api, id) => api.db.get('events', id).checks, ev1)) || {}; return c['テント'] && c['テーブル']; }, 5000, 'チェックの保存');
  await page.reload(); await page.waitForSelector('#sec-check label.check');
  check('持ち物のチェック状態が再読み込みしても残る(2/8)', (await page.locator('#sec-check input:checked').count()) === 2 && (await txt(page.locator('#sec-check h2'))).includes('2/8'), await txt(page.locator('#sec-check h2')));

  // ---- 当日 ----
  await page.locator('#sec-live button', { hasText: '当日の画面へ' }).click();
  await page.locator('.dialog').getByRole('button', { name: '開く' }).click();
  await page.waitForSelector('.sell .tile');
  check('当日の画面にタイルが 3 つ', (await page.locator('.tile').count()) === 3);
  const cookieBox = page.locator('.tile-box', { hasText: 'クッキー' });
  await cookieBox.locator('.tile').click();
  await until(async () => !!(await lineOf(page, ev1, 'クッキー')).soldOutAt, 5000, 'クッキー売り切れ');
  await cookieBox.locator('.askbtn').click();
  await until(async () => (await lineOf(page, ev1, 'クッキー')).asks === 1, 5000, '欠品の声');
  check('当日: 売り切れ時刻と欠品の声を記録できる', true);
  await noBanned(page, 'today');
  await scanScreen(page, 'today');
  await page.locator('.sell-top button').first().click();
  await until(() => page.url().includes('#/event/' + ev1), 5000, '出店の画面に戻る');

  // ---- 販売記録 ----
  await page.waitForSelector('#sec-record');
  await page.locator('#sec-record a', { hasText: '販売記録をつける' }).click();
  await page.waitForSelector('.close-row');
  check('販売記録の画面(締め)の見出しは「販売記録」', (await txt(page.locator('.page-head h1'))) === '販売記録');
  const cRow = nm => page.locator('.close-row', { hasText: nm });
  await cRow('食パン').locator('.left-in input').fill('5');
  await cRow('ジャム').locator('.left-in input').fill('2');
  await until(async () => (await txt(page.locator('#close-rate'))) === '81%', 4000, '販売率');
  check('販売率(販売数 ÷ 持ち込み = 29/36)が自動で 81% と出る', true);
  const labs = flat(await page.locator('main').innerText());
  check('欄の名前は「会計数」「売上金額」', labs.includes('会計数') && labs.includes('売上金額') && !labs.includes('レジの売上合計'));
  await page.locator('label.field', { hasText: '会計数' }).locator('input').fill('20');
  await page.locator('label.field', { hasText: '売上金額' }).locator('input').fill('9000');
  await scanScreen(page, 'close');
  await shot(page, 'a06-record');
  await page.getByRole('button', { name: '販売記録を保存' }).click();
  await until(() => page.url().includes('#/event/' + ev1), 8000, '出店の画面へ');
  await page.waitForSelector('#rec-kpi');
  const kp = await readStatus(page);
  check('販売記録: 販売数 29 / 36 個・販売率 81%・会計数 20 件・売上金額 9,000円', kp.includes('29 / 36') && kp.includes('81%') && kp.includes('20 件') && kp.includes('9,000円'), kp);
  const h3 = flat(await page.locator('#sec-record').innerText());
  check('完売(1品)と売れ残り(2品)のバッジが出る', h3.includes('完売 1品') && h3.includes('売れ残り 2品') && (await page.locator('#sec-record .badge.sold').count()) >= 2 && (await page.locator('#sec-record .badge.left').count()) >= 2, h3.slice(0, 200));
  check('販売記録の結果に 原価・経費がない', !/原価|経費/.test(flat(await page.locator('main').innerText())));
  check('締めた直後の保存カードに文字の null / undefined / false が出ない', !/\bnull\b|undefined|\bfalse\b/.test(await page.locator('.save-card').innerText().catch(() => '')));
  await noBanned(page, 'event-closed');
  await scanScreen(page, 'event-closed');
  await shot(page, 'a07-event-closed');

  // ---- 売上金額だけで締める(S7-1): 売れ残り未入力の確認 ----
  const s71 = await apiEval(page, async api => { const mk = api.db.all('markets')[0], p = api.db.all('products').find(x => x.name === 'クッキー'); const e = await api.model.createEvent({ marketId: mk.id, date: '2030-01-05' }); await api.model.setPlanned(e.id, p.id, 4); return { id: e.id, pid: p.id }; });
  await go(page, '#/close/' + s71.id); await page.waitForSelector('.close-row');
  await page.locator('label.field', { hasText: '売上金額' }).locator('input').fill('5000');
  await page.getByRole('button', { name: '販売記録を保存' }).click();
  await page.waitForSelector('.dialog.choice');
  const chTxt = flat(await page.locator('.dialog.choice').innerText());
  check('売上金額だけだと「売れ残り数が未入力です」と 3 つの選択肢が出る', chTxt.includes('売れ残り数が未入力です') && chTxt.includes('全部売れた') && chTxt.includes('売れ残りを入れる') && chTxt.includes('このまま') && (await page.locator('.dialog.choice button').count()) === 3, chTxt);
  await page.locator('.dialog.choice [data-choice="enter"]').click();
  await sleep(300);
  check('「売れ残りを入れる」を選ぶと締めずに入力へ戻る', (await apiEval(page, (api, id) => api.db.get('events', id).status, s71.id)) !== 'closed');
  await page.getByRole('button', { name: '販売記録を保存' }).click();
  await page.waitForSelector('.dialog.choice'); await page.locator('.dialog.choice [data-choice="unknown"]').click();
  await until(() => page.url().includes('#/event/' + s71.id), 8000, '出店の画面へ');
  const s71r = await apiEval(page, (api, k) => ({ left: api.db.get('lines', k.id + ':' + k.pid).leftover, rate: api.model.eventSummary(k.id).sellRate }), s71);
  check('「このまま」は販売率 0% にもしない(残り null・販売率なし)', s71r.left === null && s71r.rate === null, JSON.stringify(s71r));
  await go(page, '#/event/' + ev1); await page.waitForSelector('#sec-review');
  await apiEval(page, (api, id) => api.model.deleteEvent(id), s71.id);

  // ---- 振り返り(4 つの欄・知り合いのチップ) ----
  const R = [['会場やお客様の様子', '家族連れが多かった'], ['まとめ', '子どもが試食を喜んだ。午前に売り切れた'], ['改善点', '午後の商品が足りない']];
  const revLabs = (await page.locator('#sec-review .lab, #sec-review label.field').allInnerTexts()).map(flat);
  check('振り返りは 4 つの欄(様子/まとめ/改善点/来てくれた知り合い・リピーター)だけ', (await page.locator('#sec-review textarea').count()) === 4 && ['会場やお客様の様子', 'まとめ', '改善点', '来てくれた知り合い・リピーター'].every(w => revLabs.some(l => l.includes(w))) && !revLabs.some(l => /印象に残った|よかったこと|次回へのメモ/.test(l)), revLabs.join('|'));
  for (const [lab, v] of R) await page.locator(`#sec-review textarea[aria-label="${lab}"]`).fill(v);
  await page.locator('#people-text').fill('ミカさん、ハルさん\nソラさん');
  check('知り合いはチップではなく手で書く複数行の欄', (await page.locator('#people-chips, #new-people').count()) === 0 && (await page.locator('#people-text').evaluate(e => e.tagName)) === 'TEXTAREA');
  await shot(page, 'a07b-review');
  await page.locator('#save-review').click();
  await until(async () => (await apiEval(page, (api, id) => api.model.reviewOf(id).peopleText, ev1)) === 'ミカさん、ハルさん\nソラさん', 5000, '知り合いの文字の保存');
  check('書いた文字がそのまま保存される(振り返りの peopleText)', true);
  await page.reload(); await page.waitForSelector('#sec-review textarea');
  const vals = await page.locator('#sec-review textarea[aria-label="会場やお客様の様子"], #sec-review textarea[aria-label="まとめ"], #sec-review textarea[aria-label="改善点"]').evaluateAll(a => a.map(x => x.value));
  check('振り返りの文の欄が保存され、再読み込みしても残る', R.every(([, v], i) => vals[i] === v), vals.join('|'));
  check('再表示で知り合いの欄に同じ文字が出る', (await page.locator('#people-text').inputValue()) === 'ミカさん、ハルさん\nソラさん');
  await scanScreen(page, 'event-review');
  await go(page, '#/event/' + ev2); await page.waitForSelector('#sec-target');
  check('同じ会場・主催者の次の出店に「前回の改善点」が出る(上のほう)', (await page.locator('.memo-card').count()) === 1 && (await txt(page.locator('.memo-card'))).includes('午後の商品が足りない'));
  const yMemo = await page.locator('.improve-card').boundingBox(), yInfo = await page.locator('#sec-info').boundingBox();
  check('前回の改善点は基本情報より上にある', yMemo.y < yInfo.y);

  // ---- 宝物のことば ----
  await go(page, '#/event/' + ev1); await page.waitForSelector('#sec-words');
  await page.locator('#sec-words button', { hasText: 'この出店で' }).click();
  await page.locator('.sheet textarea[aria-label="ことば"]').fill('また来年も楽しみにしてるね');
  await page.locator('.sheet').getByRole('button', { name: '保存', exact: true }).dblclick();
  await until(async () => (await page.locator('.sheet').count()) === 0, 5000, 'ことばの保存');
  await sleep(300);
  check('宝物のことばを足せる(二重押しでも 1 件)', (await apiEval(page, api => api.db.all('words').length)) === 1);
  check('出店の画面にそのことばが出る', (await txt(page.locator('#sec-words'))).includes('また来年も楽しみにしてるね'));
  await go(page, '#/home'); await page.waitForSelector('#word-box.word');
  check('ホームに宝物のことばが出る', (await txt(page.locator('#word-box'))).includes('また来年も楽しみにしてるね'));

  // ---- ことばの一覧(#/words)。お客様のページはない ----
  await page.locator('#word-box').click();
  await page.waitForSelector('.word-row');
  check('ホームの宝物のことばを押すと、ことばの一覧(#/words)が開く', page.url().endsWith('#/words'));
  await go(page, '#/words'); await page.waitForSelector('.word-row');
  await page.locator('.word-row .star-btn').first().click();
  await until(async () => (await apiEval(page, api => api.db.all('words').filter(w => w.favorite).length)) === 1, 5000, 'お気に入り');
  await page.getByRole('button', { name: '★ お気に入りだけ' }).click();
  await sleep(200);
  check('ことば: ★ お気に入りだけに絞り込める', (await page.locator('.word-row').count()) === 1);
  await scanScreen(page, 'words');
  await shot(page, 'a09-words');

  // ---- 分析 ----
  await go(page, '#/analysis'); await page.waitForSelector('#rep-product');
  const reps = ['rep-product', 'rep-month', 'rep-organizer', 'rep-event'];
  const okReps = await page.evaluate(ids => ids.every(i => { const s = document.getElementById(i); return s && s.querySelector('svg') && s.querySelector('table'); }), reps);
  check('分析: 4 つのレポート(商品ごと/月別/主催者ごと/出店ごと比較)が グラフ+表 で出る', okReps);
  const at = await page.locator('#view').innerText();
  check('分析に NaN・undefined・null が出ない', !(await scanBadNumbers(page, 'analysis-a') === false) && !/NaN|undefined/.test(at), at.slice(0, 80));
  check('商品ごとの表に平均販売数・完売回数・販売率', flat(await txt(page.locator('#rep-product table'))).includes('クッキー') && flat(await txt(page.locator('#rep-product table'))).includes('100%'), flat(await txt(page.locator('#rep-product table'))));
  check('主催者ごとの表に テスト商店会', flat(await txt(page.locator('#rep-organizer table'))).includes('テスト商店会'));
  check('「くわしく」が下にある', (await page.locator('#detail > summary').count()) === 1);
  await scanScreen(page, 'analysis');
  await shot(page, 'a10-analysis');

  // ---- 設定の中の商品・会場 ----
  await go(page, '#/settings'); await page.waitForSelector('.set-link');
  check('設定に「商品」「会場」の入口だけがある(経費はない)', (await page.locator('.set-link').count()) === 2 && (await page.locator('.set-link[data-set="expenses"]').count()) === 0);
  await page.locator('.set-link[data-set="products"]').click(); await page.waitForSelector('.prod-wrap');
  check('設定の商品: 在庫の欄がなく、原価も出ない', (await page.locator('.stock-row, .stock-ctl').count()) === 0 && !(await page.locator('main').innerText()).includes('原価'));
  await noBanned(page, 'settings/products');
  const cs = await scanScreen(page, 'settings/products');
  check('商品の画面に 44px 未満のタップ対象がない', cs === 0, cs);
  await page.locator('.prod-wrap', { hasText: 'クッキー' }).locator('.link-btn').click();
  const shText = flat(await page.locator('.sheet').innerText());
  check('商品の編集に 名前・値段・種類・写真・絵文字・いつも何個・終売 がある。原価・余ったら・旬の月はない', !/原価|余ったら|旬の月/.test(shText) && ['名前', '値段', '種類', '写真を選ぶ', '絵文字', 'いつも何個', '終売'].every(w => shText.includes(w)), shText.slice(0, 200));
  const fin = page.locator('.sheet input#photo-file');
  check('写真の入力は accept=image/* で capture が付かない(ギャラリー・Google フォトから選べる)', (await fin.getAttribute('accept')) === 'image/*' && (await fin.getAttribute('capture')) === null);
  await fin.setInputFiles({ name: 'cookie.png', mimeType: 'image/png', buffer: makePng(300, 120) });
  await until(() => page.locator('.sheet #photo-prev img').count().then(n => n === 1), 8000, '写真のプレビュー');
  check('写真を選ぶとプレビューが出る', true);
  await shot(page, 'v32-product-edit');
  await page.locator('.sheet').getByRole('button', { name: '保存', exact: true }).click();
  await until(async () => (await page.locator('.sheet').count()) === 0, 5000, '商品の保存');
  const ph = await apiEval(page, async api => { const p = api.db.all('products').find(x => x.name === 'クッキー'); if (!p.photo) return null; const im = new Image(); im.src = p.photo; await im.decode(); return { head: p.photo.slice(0, 22), w: im.naturalWidth, h: im.naturalHeight, len: p.photo.length }; });
  check('写真は 192px 正方形の JPEG で商品に保存される', ph && ph.head === 'data:image/jpeg;base64' && ph.w === 192 && ph.h === 192 && ph.len < 120000, JSON.stringify(ph));
  check('商品の一覧に写真が出る', (await page.locator('.prod-wrap', { hasText: 'クッキー' }).locator('img.pthumb').count()) === 1);
  await go(page, '#/prep'); await page.waitForSelector('.prep-card');
  const pimg = page.locator('.prep-card').first().locator('.prep-line', { hasText: 'クッキー' }).locator('img.pthumb');
  check('仕込みの行に写真(img)が出る・行の高さに合う(32〜40px)', (await pimg.count()) === 1 && await pimg.evaluate(e => e.getBoundingClientRect().width >= 32 && e.getBoundingClientRect().width <= 40));
  await shot(page, 'v32-prep-photo');
  await go(page, '#/event/' + ev2); await page.waitForSelector('#sec-target');
  check('持って行く数の行にも写真が出る', (await page.locator('#sec-target .tg-item', { hasText: 'クッキー' }).locator('img.pthumb').count()) === 1);
  await go(page, '#/analysis'); await page.waitForSelector('#rep-product');
  check('分析の商品名の横にも写真が出る', (await page.locator('#rep-product image, #rep-product img.pthumb').count()) >= 1);
  await go(page, '#/settings/products'); await page.waitForSelector('.prod-wrap');
  await page.locator('.prod-wrap', { hasText: 'クッキー' }).locator('.link-btn').click();
  await page.locator('.sheet').getByRole('button', { name: '写真を外す' }).click();
  await page.locator('.sheet').getByRole('button', { name: '保存', exact: true }).click();
  await until(async () => (await apiEval(page, api => api.db.all('products').find(p => p.name === 'クッキー').photo)) == null, 5000, '写真を外す');
  check('「写真を外す」で写真が消える(絵文字に戻る)', true);
  await page.locator('.sheet-head button, .sheet-head [aria-label]').first().click().catch(() => {});
  await go(page, '#/settings/products'); await page.waitForSelector('.prod-wrap');
  // 記録のある商品は終売
  await page.locator('.prod-wrap', { hasText: 'ジャム' }).locator('.link-btn').click();
  await page.locator('.sheet').getByRole('button', { name: 'この商品を終売にする' }).click();
  await page.locator('.dialog').getByRole('button', { name: '終売にする' }).click();
  await until(async () => (await apiEval(page, api => api.db.all('products').find(p => p.name === 'ジャム').status)) === 'ended', 5000, '終売');
  check('記録のある商品を消そうとすると「終売」になる', true);
  await go(page, '#/settings/markets'); await page.waitForSelector('.list-row');
  check('設定の会場の画面が開く', (await txt(page.locator('.page-head h1'))) === '会場');
  await page.locator('.list-row').first().click();
  const mTxt = flat(await page.locator('.sheet').innerText());
  check('会場の編集に 緯度・経度・連絡先の欄がない(地名から探すだけ)', !/緯度|経度|連絡先/.test(mTxt) && mTxt.includes('地名から場所を探す') && !/緯度|経度/.test(await page.locator('.sheet').innerHTML()), mTxt.slice(0, 160));
  await shot(page, 'v32-market-edit');
  await page.locator('.sheet input[type=text]').first().fill('テスト公園(直した)');
  await page.locator('.sheet').getByRole('button', { name: '保存', exact: true }).click();
  await until(async () => (await apiEval(page, api => api.db.all('markets').some(m => m.name === 'テスト公園(直した)'))), 5000, '会場の編集の保存');
  check('会場の編集が保存される', true);
  await go(page, '#/settings/expenses'); await sleep(300);
  check('経費の画面はない(設定に戻る・ホームへ)', !(await page.locator('main').innerText()).includes('経費'));

  // ---- 設定 ----
  await go(page, '#/settings'); await page.waitForSelector('#chk-edit');
  check('設定: 持ち物チェックの共通項目を編集できる', (await page.locator('#chk-edit input').count()) >= 9);
  await page.locator('#chk-edit input[aria-label="新しい項目"]').fill('ブルーシート');
  await page.locator('#chk-edit').getByRole('button', { name: '足す' }).click();
  await until(async () => (await apiEval(page, api => api.model.checklistItems())).includes('ブルーシート'), 5000, '項目を足す');
  await go(page, '#/event/' + ev2); await page.waitForSelector('#sec-check label.check');
  check('足した項目が出店の持ち物チェックに出る', (await txt(page.locator('#sec-check'))).includes('ブルーシート'));
  await go(page, '#/settings'); await page.waitForSelector('#chk-edit');
  check('設定に 経費・知り合い・季節の区切りの欄がない・矢印の並べ替えボタンがない', !(await page.locator('main').innerText()).match(/経費|知り合い|季節の区切り/) && (await page.locator('#chk-edit [aria-label="上へ"], #chk-edit [aria-label="下へ"]').count()) === 0);
  await dragCheck(page);
  await noBanned(page, 'settings');
  await scanScreen(page, 'settings');
  await shot(page, 'a11-settings');
  await page.close();
}

// ---------- シナリオ b: 再読み込み・オフライン ----------
async function scenB(ctx) {
  const page = await newPage(ctx, 'b');
  await page.goto(BASE + 'index.html#/home');
  await page.waitForSelector('.menu-btn');
  await page.reload();
  await page.waitForSelector('.menu-btn');
  await sleep(300);
  check('再読み込み後もホームが出て、ことばが残る', /また来年も楽しみにしてるね/.test(await txt(page.locator('#word-box'))));
  await go(page, '#/event/' + CUR.evId);
  await page.waitForSelector('#rec-kpi');
  check('再読み込み後も販売記録(売上金額 9,000円)が残る', (await readStatus(page)).includes('9,000円'));
  await until(() => page.evaluate(async () => { if (!('serviceWorker' in navigator)) return false; await navigator.serviceWorker.ready; return !!navigator.serviceWorker.controller; }), 15000, 'service worker の制御');
  const cached = await page.evaluate(async () => {
    const k = (await caches.keys()).find(x => x.startsWith('marche-'));
    if (!k) return [];
    return (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname);
  });
  check('service worker が画面一式をキャッシュしている(背景画像は入れない)', ['/app/ui/sell.js', '/app/ui/prep.js', '/app/ui/people.js', '/index.html', '/app/main.js'].every(p => cached.includes(p)) && !cached.some(p => p.startsWith('/img/')), `${cached.length} 件`);
  await ctx.setOffline(true);
  await page.goto(BASE + 'index.html?offline=1#/home');
  await page.waitForSelector('.menu-btn', { timeout: 15000 });
  await sleep(500);
  const bgOff = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check('オフラインでもホームが開き、背景は紺一色', bgOff === 'rgb(22, 32, 74)' && (await page.evaluate(() => navigator.onLine)) === false, bgOff);
  await go(page, '#/prep'); await page.waitForSelector('.prep-card', { timeout: 8000 });
  check('オフラインで仕込みが開く', true);
  await go(page, '#/event/' + CUR.evId); await page.waitForSelector('#sec-record');
  check('締めた出店には「当日」のカード(当日の画面へ)が出ない(N7-6)', (await page.locator('#sec-live').count()) === 0);
  await go(page, '#/sell/' + CUR.evId);
  await page.waitForSelector('.sell .tile', { timeout: 15000 });
  const t = page.locator('.tile-box', { hasText: '食パン' });
  await t.locator('.askbtn').click();
  await until(async () => (await lineOf(page, CUR.evId, '食パン')).asks >= 1, 8000, 'オフラインの欠品の声');
  check('オフラインでも欠品の声を記録できる', true);
  await ctx.setOffline(false);
  await page.close();
}

// ---------- シナリオ c: サンプル・分析・画面の監査 ----------
async function scenC(ctx) {
  const page = await newPage(ctx, 'c');
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  await page.getByRole('button', { name: 'サンプルデータで試す' }).click();
  await until(() => page.locator('#word-box.word').count().then(n => n > 0), 60000, 'サンプルの投入');
  await page.waitForSelector('.menu-btn');
  const cnt = await apiEval(page, api => ({ products: api.db.all('products').length, costs: api.db.all('products').filter(p => p.cost || p.seasonMonths && p.seasonMonths.length || p.leftoverValue).length, expenses: api.db.all('expenses').length, words: api.db.all('words').length, reviews: api.db.all('events').filter(e => e.review).length, newRev: api.db.all('events').filter(e => e.review && 'summary' in e.review).length, named: api.db.all('events').filter(e => e.eventName && e.organizer).length, made: api.db.all('lines').filter(l => l.madeDone).length, peopleTexts: api.db.all('events').filter(e => e.review && e.review.peopleText).length }));
  check('サンプル: 商品 20 以上・原価/旬/余ったらなし・経費なし・知り合いは文字・ことば 5 つ・新しい形の振り返り・製造チェックが入る', cnt.products >= 20 && cnt.costs === 0 && cnt.expenses === 0 && cnt.words === 5 && cnt.reviews > 0 && cnt.newRev === cnt.reviews && cnt.named > 10 && cnt.made >= 1 && cnt.peopleTexts >= 3, JSON.stringify(cnt));
  await shot(page, 'c01-home-sample');
  // 4 レポート
  await go(page, '#/analysis'); await page.waitForSelector('#rep-product');
  check('サンプルの分析: 4 レポートが NaN なく出る', (await scanBadNumbers(page, 'analysis-reports')) && (await page.locator('.rep svg').count()) === 4 && (await page.locator('.rep table').count()) === 4);
  await shot(page, 'c02-analysis');
  await page.locator('#detail > summary').click();
  const dimChips = page.locator('#detail .chips.compact').nth(0).locator('button');
  const metChips = page.locator('#detail .chips.compact').nth(1).locator('button');
  const nDim = await dimChips.count(), nMet = await metChips.count();
  const dl = await dimChips.allInnerTexts(), ml = await metChips.allInnerTexts();
  check('「くわしく」に 主催者 の切り口と 販売率 の数字がある', dl.includes('主催者') && ml.includes('販売率'), dl.join(',') + ' / ' + ml.join(','));
  let combos = 0, badAll = 0;
  for (let i = 0; i < nDim; i++) {
    await dimChips.nth(i).click();
    for (let j = 0; j < nMet; j++) { await metChips.nth(j).click(); combos++; if (!(await scanBadNumbers(page, `${dl[i]} × ${ml[j]}`))) badAll++; }
  }
  check(`「くわしく」の全切り口(${nDim}) × 全数字(${nMet}) = ${combos} 通りで NaN などが出ない`, badAll === 0, `${badAll} 件`);
  // 画面の監査
  const hrefs = await apiEval(page, api => { const ev = api.db.all('events'); const pl = ev.find(e => e.status === 'planned'), cl = ev.filter(e => e.status === 'closed').sort((a, b) => (a.date < b.date ? 1 : -1))[0]; return { pl: pl.id, cl: cl.id }; });
  const BAD = [];
  for (const [screen, hash, strict] of [['home', '#/home', true], ['events', '#/events', true], ['events/new', '#/events/new', true], ['event(planned)', '#/event/' + hrefs.pl, false], ['event(closed)', '#/event/' + hrefs.cl, false], ['close', '#/close/' + hrefs.cl, false], ['prep', '#/prep', true], ['analysis', '#/analysis', true], ['settings/products', '#/settings/products', true], ['settings/markets', '#/settings/markets', true], ['words', '#/words', true], ['settings', '#/settings', false], ['settings/import', '#/settings/import', true]]) {
    await go(page, hash); await sleep(500);
    const n = await scanScreen(page, screen);
    if (strict && n) BAD.push(`${screen}:${n}`);
    check(`"null"・NaN の表示がない [${screen}]`, await scanBadNumbers(page, screen));
    await noBanned(page, screen);
  }
  check('主要な画面に 44px 未満のタップ対象がない', BAD.length === 0, BAD.join(','));
  await go(page, '#/home'); await page.waitForSelector('.menu-btn'); await sleep(600);
  await shot(page, 'c03-home');
  // 警告は小さな帯で目次ボタンのあと。背景は紺一色。板・ボタンは不透明で、白文字が読める
  const warnN = await page.locator('#backup-warn').count();
  const hm = await page.evaluate(() => {
    const q = s => document.querySelector(s), r = el => el.getBoundingClientRect();
    const w = q('#backup-warn'), menu = q('.menu'), last = menu.lastElementChild;
    const cs = el => getComputedStyle(el);
    const lum = c => { const a = c.match(/\d+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    return { warnBelowMenu: w ? r(w).top >= r(menu).bottom - 1 : null, warnH: w ? Math.round(r(w).height) : null, menuInView: r(last).bottom <= innerHeight, bodyBg: cs(document.body).backgroundColor, bgImg: cs(document.body).backgroundImage, btnBg: cs(q('.menu-btn')).backgroundColor, btnRatio: ratio(cs(q('.menu-btn')).color, cs(q('.menu-btn')).backgroundColor), nameRatio: ratio(cs(q('.app-name')).color, cs(document.body).backgroundColor), panelRatio: ratio(cs(q('.panel')).color, cs(q('.panel')).backgroundColor), imgs: document.querySelectorAll('body img, #home-bg').length, bottomGap: innerHeight - r(last).bottom };
  });
  check('ホーム: 背景は紺一色(#16204a)で画像・グラデーションがない', hm.bodyBg === 'rgb(22, 32, 74)' && hm.bgImg === 'none' && hm.imgs === 0, JSON.stringify(hm));
  check('ホーム: ボタン・板・アプリ名の文字が紺の上で読める(コントラスト 4.5:1 以上)', hm.btnRatio >= 4.5 && hm.nameRatio >= 4.5 && hm.panelRatio >= 4.5, JSON.stringify(hm));
  check('ホーム: 目次ボタンが全部画面に入り、下に余白を残す', hm.menuInView && hm.bottomGap >= 40, JSON.stringify(hm));
  if (warnN) check('ホーム: バックアップの警告は小さな帯(目次の下・高さ 96px 以下)', hm.warnBelowMenu === true && hm.warnH <= 96, JSON.stringify(hm));
  await shot(page, 'home-warn');
  await apiEval(page, async api => { await api.saveSettings({ lastBackupAt: new Date().toISOString() }); });
  await go(page, '#/events'); await sleep(300); await go(page, '#/home'); await page.waitForSelector('.menu-btn'); await sleep(600);
  check('ホーム: 保存すると警告が消える', (await page.locator('#backup-warn').count()) === 0);
  await shot(page, 'home');
  await shot(page, 'v32-home');
  // 20 商品の仕込み・持って行く数が 1.5 画面以内(844 の高さ)
  await go(page, '#/prep'); await page.waitForSelector('.prep-line'); await sleep(300);
  const pm = await page.evaluate(() => {
    const c = document.querySelector('.prep-card'), r = c.getBoundingClientRect(), rows = [...c.querySelectorAll('.prep-line')].map(x => x.getBoundingClientRect().height);
    return { n: rows.length, minH: Math.min(...rows), maxH: Math.max(...rows), bottom: Math.round(r.bottom + scrollY), screens: (r.bottom + scrollY) / 844 };
  });
  check(`仕込み: 商品 ${pm.n} 行(20 以上)で、行の高さ 44〜52px・カードの下端が(20 行に換算して)1.5 画面(1266px)以内`, pm.n >= 20 && pm.minH >= 44 && pm.maxH <= 52 && pm.bottom - (pm.n - 20) * pm.maxH <= 1266, JSON.stringify(pm));
  await shot(page, 'c04-prep');
  await shot(page, 'v32-prep');
  await go(page, '#/event/' + hrefs.pl); await page.waitForSelector('#sec-target .target-row'); await sleep(300);
  const tm = await page.evaluate(() => {
    const c = document.getElementById('sec-target'), r = c.getBoundingClientRect(), rows = [...c.querySelectorAll('.target-row')].map(x => x.getBoundingClientRect().height);
    return { n: rows.length, minH: Math.min(...rows), maxH: Math.max(...rows), h: Math.round(r.height), top: Math.round(r.top + scrollY) };
  });
  check(`出店の持って行く数: ${tm.n} 行で、行の高さ 44〜52px・欄全体が(20 行に換算して)1.5 画面(1266px)以内`, tm.n >= 20 && tm.minH >= 44 && tm.maxH <= 52 && tm.h - (tm.n - 20) * (tm.maxH + 1) <= 1266, JSON.stringify(tm));
  await page.evaluate(() => document.getElementById('sec-target').scrollIntoView());
  await shot(page, 'v32-target');
  await page.evaluate(() => window.scrollTo(0, 0));
  await go(page, '#/event/' + hrefs.cl); await page.waitForSelector('#sec-review'); await sleep(300);
  check('締めた出店の振り返りに 4 つの欄が出る(サンプル)・チップはない', (await page.locator('#sec-review textarea').count()) === 4 && (await page.locator('#people-chips').count()) === 0);
  await page.evaluate(() => document.getElementById('sec-review').scrollIntoView());
  await shot(page, 'v32-review');
  await page.close();
}

// ---------- シナリオ g: iPhone の案内 ----------
async function scenG(ctx) {
  const page = await newPage(ctx, 'g');
  await page.goto(BASE);
  await page.waitForSelector('.gate');
  const gt = await page.locator('.gate').innerText();
  check('iPhone の案内(ホーム画面に追加)が出る・旧名称なし', gt.includes('ホーム画面に追加') && !gt.includes('マルシェ帳') && (await page.locator('.ios-step').count()) === 3, gt.slice(0, 60));
  await shot(page, 'g01-ios-gate');
  await page.locator('.gate .link-btn').click();
  await page.waitForSelector('.welcome');
  check('案内のあと、ようこそ画面は「Ihatov 出店記録」', (await page.locator('.welcome h1').innerText()) === 'Ihatov 出店記録');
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
  check('バックアップの件数: 出店・販売・商品・ことばが 0 でない', counts1.events > 0 && counts1.sales > 0 && counts1.products > 0 && counts1.words > 0, JSON.stringify(counts1));

  for (const label of ['出店記録', '販売明細', '商品別集計']) {
    // 日本語名は headless Chrome の suggestedFilename が「download」になる既知の癖があるため、a[download] に付けた名前を直接記録して確かめる
    await page.evaluate(() => { window.__dlNames = []; if (!window.__dlHook) { window.__dlHook = true; const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dlNames.push(this.download); return c.call(this); }; } });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label, exact: true }).click()]);
    const attrName = (await page.evaluate(() => window.__dlNames))[0] || '';
    const p = join(TMP, 'csv-' + label + '.csv');
    await dl.saveAs(p);
    const head = readFileSync(p).subarray(0, 3);
    check(`CSV「${label}」が BOM 付き(EF BB BF)でダウンロードされる`, head.equals(Buffer.from([0xef, 0xbb, 0xbf])), `head=${head.toString('hex')}`);
    check(`CSV「${label}」のファイル名は「出店記録_…_日付.csv」`, /^出店記録_.+_\d{4}-\d{2}-\d{2}\.csv$/.test(attrName), attrName);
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
  check('復元後の件数がバックアップと同じ(出店・販売・商品など)', diff.length === 0, diff.map(k => `${k}: ${counts1[k]}→${counts2[k]}`).join(', '));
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
  check('取り込み結果: 出店 2・商品 2・会場 2・記録 3 行', done.includes('出店 2') && done.includes('商品 2') && done.includes('会場 2') && done.includes('記録 3 行'), done.replace(/\s+/g, ' '));
  await shot(page, 'e02-import-done');
  await go(page, '#/analysis');
  await page.waitForSelector('table.tbl', { timeout: 10000 });
  const an = await page.locator('main').innerText();
  check('取り込んだ売上が分析に出る(合計 12,500円 = 800×8+800×5+350×6)', an.includes(yen(12500)), an.slice(0, 120).replace(/\s+/g, ' '));
  await scanBadNumbers(page, 'import-analysis');
  await page.close();
}

// ---------- シナリオ h: Pixel 7(Android Chrome 相当)で、保存系を実際に指で押す ----------
async function scenH(ctx) {
  const page = await newPage(ctx, 'h');
  const tap = loc => loc.tap();
  await page.goto(BASE); await page.waitForSelector('.welcome');
  await page.locator('.welcome section.card').nth(0).locator('input').fill('テスト店');
  const ins = page.locator('.ob-row').first().locator('input');
  await ins.nth(0).fill('クッキー'); await ins.nth(1).fill('300'); await ins.nth(2).fill('5');
  await page.getByPlaceholder('例: 〇〇公園マルシェ(あとで足せます)').fill('テスト公園');
  await tap(page.getByRole('button', { name: 'はじめる', exact: true }));
  await page.waitForSelector('.market-card');
  check('[Pixel 7] ようこそ画面の「はじめる」で保存され、出店登録に進む', page.url().includes('#/events/new'), page.url());
  // 出店登録
  await tap(page.locator('.market-card').first());
  await page.locator('input[aria-label="イベント名"]').fill('春のマルシェ');
  await tap(page.getByRole('button', { name: '出店を登録する' }));
  await until(() => page.url().includes('#/event/'), 8000, '出店の画面へ').catch(async e => { throw new Error(e.message + ' ' + await diag(page)); });
  const evId = page.url().split('#/event/')[1];
  check('[Pixel 7] 新しい出店を登録すると保存され、出店の画面が開く', (await apiEval(page, (api, id) => !!api.db.get('events', id), evId)) === true);
  // 会場の登録・編集
  await go(page, '#/settings/markets'); await page.waitForSelector('.list-row');
  await tap(page.getByRole('button', { name: '＋ 会場を足す' }));
  await page.locator('.sheet input[type=text]').first().fill('新しい会場');
  check('[Pixel 7] 会場の登録に緯度・経度・連絡先の欄がない', !/緯度|経度|連絡先/.test(await page.locator('.sheet').innerText()));
  await tap(page.locator('.sheet').getByRole('button', { name: '保存', exact: true }));
  await until(() => apiEval(page, api => api.db.all('markets').some(m => m.name === '新しい会場')), 5000, '会場の登録');
  check('[Pixel 7] 会場を登録すると保存され、一覧に出る', (await page.locator('.list-row', { hasText: '新しい会場' }).count()) === 1);
  await tap(page.locator('.list-row', { hasText: '新しい会場' }));
  await page.locator('.sheet input[type=text]').first().fill('会場を直した');
  await tap(page.locator('.sheet').getByRole('button', { name: '保存', exact: true }));
  await until(() => apiEval(page, api => api.db.all('markets').some(m => m.name === '会場を直した')), 5000, '会場の編集');
  check('[Pixel 7] 会場の編集が保存される', true);
  await shot(page, 'v32-market-list');
  // 商品の登録(写真つき)・編集
  await go(page, '#/settings/products'); await page.waitForSelector('.prod-wrap');
  await tap(page.getByRole('button', { name: '＋ 商品を足す' }));
  const nameIn = page.locator('.sheet input[type=text]').first();
  await nameIn.fill('スコーン');
  await page.locator('.sheet input[inputmode=numeric]').first().fill('350');
  await page.locator('.sheet input#photo-file').setInputFiles({ name: 'scone.png', mimeType: 'image/png', buffer: makePng(200, 300) });
  await until(() => page.locator('.sheet #photo-prev img').count().then(n => n === 1), 8000, '写真のプレビュー');
  await tap(page.locator('.sheet').getByRole('button', { name: '保存', exact: true }));
  await until(() => apiEval(page, api => api.db.all('products').some(p => p.name === 'スコーン' && p.photo)), 5000, '商品の登録');
  check('[Pixel 7] 商品を登録(写真つき)すると保存される', true);
  check('[Pixel 7] 商品の編集に 余ったら・旬の月・原価がない', !/余ったら|旬の月|原価/.test(await (async () => { await tap(page.locator('.prod-wrap', { hasText: 'スコーン' }).locator('.link-btn')); return page.locator('.sheet').innerText(); })()));
  await page.locator('.sheet input[type=text]').first().fill('スコーン(塩)');
  await shot(page, 'v32-product-edit');
  await tap(page.locator('.sheet').getByRole('button', { name: '保存', exact: true }));
  await until(() => apiEval(page, api => api.db.all('products').some(p => p.name === 'スコーン(塩)' && p.photo)), 5000, '商品の編集');
  check('[Pixel 7] 商品の編集が保存され、写真も残る', true);
  // 保存に失敗したときは、日本語の理由が画面に出る(黙らない)
  await tap(page.locator('.prod-wrap', { hasText: 'スコーン' }).locator('.link-btn'));
  const errN = ERRORS.length;
  await page.evaluate(() => { IDBObjectStore.prototype.put = function () { throw new DOMException('quota', 'QuotaExceededError'); }; IDBTransaction.prototype.commit = IDBTransaction.prototype.commit; });
  await page.locator('.sheet input[type=text]').first().fill('失敗するはず');
  await tap(page.locator('.sheet').getByRole('button', { name: '保存', exact: true }));
  await page.waitForSelector('.dialog.err', { timeout: 5000 }).catch(() => {});
  const errT = await page.locator('.dialog.err').innerText().catch(() => '');
  check('[Pixel 7] 保存に失敗すると、日本語の理由がダイアログで出る(黙らない)', /保存できませんでした/.test(errT) && /[ぁ-ん]{3}/.test(errT) && !/QuotaExceeded|undefined/.test(errT), errT.replace(/\s+/g, ' ').slice(0, 120));
  ERRORS.splice(errN);   // わざと起こした失敗のコンソール出力は数えない
  await page.reload(); await page.waitForSelector('main');
  // 持ち物の項目(指で足す・長押しで並べ替え)
  await go(page, '#/settings'); await page.waitForSelector('#chk-edit');
  await page.locator('#chk-edit input[aria-label="新しい項目"]').fill('折りたたみ台');
  await tap(page.locator('#chk-edit').getByRole('button', { name: '足す' }));
  await until(async () => (await apiEval(page, api => api.model.checklistItems())).includes('折りたたみ台'), 5000, '項目を足す');
  check('[Pixel 7] 持ち物の項目を足すと保存される', true);
  await dragCheck(page, { touch: true });
  await scanScreen(page, 'pixel7-settings');
  // 振り返りの保存
  await go(page, '#/event/' + evId); await page.waitForSelector('#sec-review');
  await page.locator('#sec-review textarea[aria-label="まとめ"]').fill('楽しかった');
  await page.locator('#people-text').fill('近所のAさん');
  await tap(page.locator('#save-review'));
  await until(async () => (await apiEval(page, (api, id) => api.model.reviewOf(id).peopleText, evId)) === '近所のAさん', 5000, '振り返りの保存');
  check('[Pixel 7] 振り返りを保存すると、まとめと知り合いの欄が保存される', (await apiEval(page, (api, id) => api.model.reviewOf(id).summary, evId)) === '楽しかった');
  await shot(page, 'v32-event-pixel7');
  for (const [name, hash] of [['home', '#/home'], ['events', '#/events'], ['event', '#/event/' + evId], ['prep', '#/prep'], ['settings/products', '#/settings/products'], ['settings/markets', '#/settings/markets']]) {
    await go(page, hash); await sleep(400);
    check(`[Pixel 7] 数字の異常なし・44px 以上 [${name}]`, (await scanBadNumbers(page, 'pixel7-' + name)) && (await scanScreen(page, 'pixel7-' + name)) === 0);
  }
  await page.close();
}

async function runWidth(browser, size) {
  CUR = { w: size[0], scen: '', size };
  console.log(`\n######## ${size[0]}x${size[1]} ########`);
  let ctx = await newCtx(browser);
  await scen('a', 'シナリオ a: 初回から分析まで(3.0 の流れ)', () => scenA(ctx));
  await scen('b', 'シナリオ b: 再読み込み・オフライン', () => scenB(ctx));
  await ctx.close();
  ctx = await newCtx(browser);
  await scen('c', 'シナリオ c: サンプル・分析・画面の監査', () => scenC(ctx));
  await scen('d', 'シナリオ d: バックアップ・CSV・全消去・復元', () => scenD(ctx));
  await ctx.close();
  ctx = await newCtx(browser);
  await scen('e', 'シナリオ e: Excel 取り込み', () => scenE(ctx));
  await ctx.close();
  ctx = await newCtx(browser, { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await scen('g', 'シナリオ g: iPhone の案内', () => scenG(ctx));
  await ctx.close();
  if (size[0] === 390) {   // Pixel 7(412x915)は 1 回だけ
    CUR = { w: 412, scen: '', size: [412, 915] };
    console.log('\n######## Pixel 7 ########');
    const ctxH = await newCtx(browser, DEVICES['Pixel 7'] || {});
    await scen('h', 'シナリオ h: Pixel 7 で保存系を押す', () => scenH(ctxH));
    check('Pixel 7: コンソールエラー 0', ERRORS.filter(e => e.w === 412).length === 0, ERRORS.filter(e => e.w === 412).slice(0, 3).map(e => e.text).join(' / '));
    await ctxH.close();
    CUR = { w: size[0], scen: '', size };
  }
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
