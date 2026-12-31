// 通しの確かめ: node tests/e2e/smoke.mjs(要 playwright。WebGL が遅い環境では数分かかる)
// 組に分けて並べて走らせる(JOBS=同時の数、既定 2)。1 組だけ: node tests/e2e/smoke.mjs hiru
// 組: menu(はじめ〜設定) play(字・場替わり・音・紙) end(番付・鉢・店・記録) hiru(昼の縁日) yatai(屋台通り) auto(自動で一夜)
// はじめ → 席 → 夜(指で置く・寄せる・はなす・桶でやめる・ボタン式)→ 休む → 番付 → もう一夜 → 図鑑・鉢・設定 → 自動で一夜
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { POIS } from '../../js/core/catalog.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const NAMES = ['menu', 'play', 'end', 'hiru', 'yatai', 'auto'];
const group = process.argv[2];
const self = fileURLToPath(import.meta.url);
if (!group) {
  // 親: 組ごとに子を立てる。長い組から先に
  const queue = ['auto', 'play', 'menu', 'end', 'yatai', 'hiru'];
  let bad = 0;
  const run = async () => {
    for (let g; (g = queue.shift());) {
      const t = Date.now(), out = [];
      const child = spawn(process.execPath, [self, g], { env: { ...process.env, PORT: '' } });
      child.stdout.on('data', (d) => out.push(d)); child.stderr.on('data', (d) => out.push(d));
      const code = await new Promise((ok) => child.on('close', ok));
      if (code) bad++;
      process.stdout.write(`== ${g} (${Math.round((Date.now() - t) / 1000)}s)${code ? ' NG' : ''}\n${Buffer.concat(out)}`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Number(process.env.JOBS) || 2) }, run));
  process.exit(bad ? 1 : 0);
}
if (!NAMES.includes(group)) { console.error('組: ' + NAMES.join(' ')); process.exit(2); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const server = http.createServer(async (q, r) => {
  let p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(p); r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
});
await new Promise((ok) => server.listen(Number(process.env.PORT) || 0, ok));
const url = `http://localhost:${server.address().port}/index.html`;

const T = 240000;                     // 並べて走らせると 1 こまが遅い
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
ctx.setDefaultTimeout(T);
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
let failed = 0;
const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'NG   ') + what); if (!cond) failed++; };
// 画面が替わった直後は入力を受け付けないので、明けるのを待ってから押す
const unlocked = async () => {
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await page.waitForFunction(() => !window.__kingyo.app.locked(), null, { timeout: T, polling: 50 });
};
const click = async (name) => { await unlocked(); await page.getByRole('button', { name, exact: true }).first().click(); };
const center = async (name) => { const r = await page.getByRole('button', { name, exact: true }).first().boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r }; };
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('kingyo.v1')) ?? {});
const screen = () => page.evaluate(() => document.body.dataset.screen);
const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: T, polling: 200 });
const state = () => page.evaluate(() => { const s = window.__kingyo.game.state; return { coins: s.coins, phase: s.poi.phase, x: s.poi.x, z: s.poi.z, over: s.over }; });

const groups = {
  async menu() {
  await page.goto(url + '?seed=3&quality=low&mute=1');
  await until(() => window.__kingyo);
  ok(await screen() === 'title', 'はじめ');
  await click('夜へ出かける');
  ok(await screen() === 'seats', '席えらび');
  await unlocked();
  await page.locator('.seat.s2').click();
  await page.locator('.seat.s2').click();
  ok(await screen() === 'seats', '席を 2 回たたいても始まらない');
  await click('はじめる');
  await until(() => document.body.dataset.screen === 'play' && window.__kingyo.game);
  ok(await page.evaluate(() => window.__kingyo.game.state.seat === 2), '選んだ席で始まる');

  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const at = (x, z) => page.evaluate(([x, z]) => window.__kingyo.app.play.toScreen(x, z), [x, z]);

  let p = await at(0, 1);
  await touch('touchStart', p.x, p.y + 90);
  await until(() => window.__kingyo.game.state.poi.phase === 'water');
  let s = await state();
  ok(Math.abs(s.z - 1) < 0.6, `指の 90px 上に置く (z=${s.z.toFixed(2)})`);
  const q = await at(2, -2);
  await touch('touchMove', q.x, q.y + 90);
  await until(() => window.__kingyo.game.state.poi.x > 1.5);
  ok(true, '寄せる');
  const before = (await state()).coins;
  await touch('touchEnd');
  await until((n) => window.__kingyo.game.state.coins !== n || window.__kingyo.game.state.poi.phase !== 'water', before);
  await until(() => window.__kingyo.game.state.poi.phase === 'up');
  ok(await page.evaluate(() => window.__kingyo.game.debug.stats.scoops === 1), 'はなすと、すくう');

  // 沈む前にはなしたら、銭は減らない。おやじの一言は初めての時だけ
  const early = await page.evaluate(() => {
    const a = window.__kingyo.app, c = document.querySelector('canvas'), g = a.game, coins = g.state.coins;
    const at = a.play.toScreen(0, 1), ev = (type) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 77, pointerType: 'mouse', button: 0, clientX: at.x, clientY: at.y }));
    a.hold = true;
    ev('pointerdown'); a.step(1 / 30);
    const water = g.state.poi.phase;
    ev('pointerup'); a.step(1 / 30);
    const r = { water, coins: g.state.coins - coins, phase: g.state.poi.phase, say: document.querySelector('.guide.line').textContent };
    a.hold = false;
    return r;
  });
  ok(early.water === 'water' && early.coins === 0 && early.phase !== 'water' && early.say.includes('沈むまで'), '沈む前にはなすと、やめる (' + JSON.stringify(early) + ')');

  // 水槽の手前のすみまで届く
  const rim = await at(-3.5, 6.2);
  await touch('touchStart', rim.x, rim.y + 40);
  await until(() => window.__kingyo.game.state.poi.phase === 'water');
  await until(() => !window.__kingyo.game.state.poi.sinking);
  s = await state();
  ok(s.z > 5.6 && s.z <= 6.6 && s.x < -2.8, `手前のすみ (x=${s.x.toFixed(2)} z=${s.z.toFixed(2)})`);
  // 桶まで引いてはなす → やめる
  const bowl = await at(-2.55, 8.55);
  const coins = s.coins;
  await touch('touchMove', bowl.x, bowl.y);
  await until(() => window.__kingyo.game.state.poi.z > 6.6);
  await touch('touchEnd');
  await until(() => window.__kingyo.game.state.poi.phase !== 'water');
  ok((await state()).coins === coins && await page.evaluate(() => window.__kingyo.game.debug.stats.scoops === 1), '桶でやめる(銭は減らない)');

  // 休む → ボタン式 → つづける
  await click('休む');
  ok(await screen() === 'pause', '休む');
  await click('ボタンですくう');
  await click('つづける');
  await unlocked();
  p = await at(0, 0);
  await touch('touchStart', p.x, p.y + 90);
  await until(() => window.__kingyo.game.state.poi.phase === 'water');
  await touch('touchEnd');
  await page.waitForTimeout(800);
  ok((await state()).phase === 'water', 'ボタン式: はなしてもポイは残る');
  const b = await page.locator('.scoop-btn').boundingBox();
  ok(b.width >= 48 && b.height >= 48, 'ボタンは 48px 以上');
  await touch('touchStart', b.x + b.width / 2, b.y + b.height / 2);
  await touch('touchEnd');
  await until(() => window.__kingyo.game.debug.stats.scoops === 2);
  ok(true, 'ボタンですくう');

  // 裏に回ると写しが残り、手元の記録は変わらない
  await page.evaluate(() => { window.__kingyo.game.state.coins = 40; dispatchEvent(new Event('pagehide')); dispatchEvent(new Event('pagehide')); });
  ok((await saved()).bank === 40 && (await saved()).nights === 1 && await page.evaluate(() => window.__kingyo.app.save.bank === 0), '閉じられても銭が残る(二重にしない)');

  // 切り上げ 2 連打では終わらない
  await click('休む');
  await unlocked();
  const quit = await center('夜を切り上げる');
  await page.touchscreen.tap(quit.x, quit.y);
  await page.touchscreen.tap(quit.x, quit.y);
  await page.waitForTimeout(900);
  ok(!(await state()).over && await screen() === 'pause', '切り上げ 2 連打では終わらない');
  ok(!inside(quit, (await center('もう一度たたくと、今夜はおしまい')).r), '確認の札は別の位置');

  // 切り上げ → 番付
  await click('もう一度たたくと、今夜はおしまい');
  await until(() => document.body.dataset.screen === 'result');
  ok(true, '番付');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('kingyo.v1')).nights === 1), '保存される');
  await unlocked();
  const again = await center('もう一夜');
  await page.touchscreen.tap(again.x, again.y);
  await page.touchscreen.tap(again.x, again.y);
  await page.waitForTimeout(600);
  ok(await screen() === 'seats', 'もう一夜 → 席');
  ok(await page.locator('.seat.s2.on').count() === 1, '前の席が選ばれている');
  await click('もどる');
  // 図鑑はすぐ開く(絵は焼いてあるので、実行中には描かない)
  const zukanMs = await page.evaluate(async () => {
    const t = performance.now();
    window.__kingyo.app.show('zukan');
    await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));
    return Math.round(performance.now() - t);
  });
  const baked = await page.evaluate(async () => {
    const pics = [...document.querySelectorAll('.card .pic')];
    const { INDEX } = await import('./js/ui/portraits.js');
    return { n: pics.length, missing: pics.filter((p) => !(p.dataset.key in INDEX)).map((p) => p.dataset.key), snaps: window.__kingyo.app.portrait.snaps };
  });
  ok(zukanMs <= 300 && baked.n === 30 && baked.missing.length === 0 && baked.snaps === 0, '図鑑を開くのは 300ms 以下、描かずに焼いた絵 (' + zukanMs + 'ms ' + JSON.stringify(baked) + ')');
  await unlocked();
  await page.locator('.card[data-kind=wakin]').click();
  ok(await page.locator('.pond .pic').count() === 1, '図鑑の 1 枚は、まず絵がすぐ出る');
  await page.locator('.pond.ready').waitFor();
  ok(await page.locator('.pond canvas').count() === 1, '図鑑の 1 枚');
  await click('とじる');
  await click('もどる');
  await click('金魚鉢');
  ok(await screen() === 'hachi' && await page.evaluate(() => window.__kingyo.stage.venue === 'hachi'), '金魚鉢は本物の水の画面');
  await click('もどる');
  await click('設定');
  await unlocked();
  const erase = await center('記録を消す');
  const gapY = await page.evaluate(() => {
    const [back, del] = ['もどる', '記録を消す'].map((t) => [...document.querySelectorAll('.settings .fuda')].find((n) => n.textContent === t).getBoundingClientRect());
    return Math.round(del.top - back.bottom);
  });
  ok(gapY >= 30, '記録を消すは、もどるから離れている (' + gapY + 'px)');
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(erase.x, erase.y);
  await page.waitForTimeout(900);
  ok((await saved()).nights === 1, '記録を消す 3 連打では消えない');
  ok(!inside(erase, (await center('ほんとうに消すかい')).r), '消す確認は別の位置');
  await click('ほんとうに消すかい');
  await click('もう戻らないよ。消す');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('kingyo.v1')).nights === 0), '記録を消す');
  await click('もどる');
  ok(await screen() === 'title', 'はじめへ戻る');

  },
  async play() {
  // すくった所に出す字は「+n」だけ(設計 27 章)
  await page.goto(url + '?seed=3&quality=low&mute=1');
  await until(() => window.__kingyo);
  await page.evaluate(() => { window.__kingyo.app.startNight(0, 'natsu'); });
  await until(() => window.__kingyo.game);
  await unlocked();
  const texts = () => page.evaluate(async () => {
    const p = window.__kingyo.app.play, four = Array.from({ length: 4 }, (_, i) => ({ kind: i ? 'wakin' : 'demekin' }));
    document.querySelectorAll('.float, .banner').forEach((n) => n.remove());
    const seen = [], mo = new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.matches?.('.float, .banner')) seen.push(n.textContent); });
    mo.observe(document.querySelector('.fxlayer'), { childList: true });
    p.event({ type: 'catch', count: 4, coins: 5, x: 0, z: 0, ushiro: true, ushiroChain: 3, creatures: four });
    p.event({ type: 'tear', x: 0, z: 0, reason: 'wet', lost: four });
    p.event({ type: 'near_miss', x: 0, z: 0, reason: 'edge' });
    p.event({ type: 'paper_spent', x: 0, z: 0, paper: 'nami' });
    await new Promise((ok) => setTimeout(ok, 800));
    mo.disconnect();
    return seen.join();
  });
  ok(await texts() === '+5', 'すくった所に出る字は +n だけ');

  const banner = await page.evaluate(async () => {
    const play = window.__kingyo.app.play;
    play.event({ type: 'sawagi_start', kind: 'kaeru' });
    const w = document.querySelector('.banner span').offsetWidth;
    await new Promise((ok) => setTimeout(ok, 1500));
    return { fit: w <= innerWidth, gone: !document.querySelector('.banner') };
  });
  ok(banner.fit && banner.gone, '大きな題字は幅に収まり、すぐ消える (' + JSON.stringify(banner) + ')');

  // お題: どの札にも文がある。提灯・休む・時刻に重ならない所に出る
  const odai = await page.evaluate(async () => {
    const m = await import('./js/ui/play.js');
    const kinds = { school: 'medaka', kani: 'kani', tsuki: 'tsuki', ushiro_kind: 'demekin' };
    const empty = m.ODAI_IDS.filter((id) => !m.odaiText({ id, kind: kinds[id] ?? null, need: 2 }));
    const box = document.querySelector('.odai').getBoundingClientRect(), rim = window.__kingyo.app.play.toScreen(0, 6.5).y;
    return { empty, onRim: box.height === 0 || (box.top >= rim && box.left >= 0 && box.right <= innerWidth) };
  });
  ok(!odai.empty.length && odai.onRim, 'お題の文と置き場所 (' + JSON.stringify(odai) + ')');
  // 題字・銭・主の「あと」は重ならず、はみ出さない(412 と 360、手前のふちの近くでも)
  const apart = () => page.evaluate(async () => {
    const p = window.__kingyo.app.play, hit = [], out = [];
    let n = 0;
    window.__kingyo.app.hold = true;                    // 絵を止めて、字の時計を狂わせない
    for (const z of [-1, 5.8]) {
      document.querySelectorAll('.float, .banner').forEach((e) => e.remove());
      p.event({ type: 'moon_full' });
      p.event({ type: 'nushi_hit', left: 3, x: 0, z, by: 'you' });
      p.event({ type: 'catch', count: 2, coins: 5, x: 0, z, creatures: [{ kind: 'wakin' }, { kind: 'wakin' }] });
      for (let i = 0; i < 50 && document.querySelectorAll('.float').length < 2; i++) await new Promise((ok) => setTimeout(ok, 100));
      const r = [...document.querySelectorAll('.banner span, .float')].map((e) => ({ t: e.textContent, r: e.getBoundingClientRect() }));
      n += r.length;
      for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
        const a = r[i].r, b = r[j].r;
        if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 14 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 8) hit.push(r[i].t + '/' + r[j].t);
      }
      out.push(...r.filter((e) => e.r.left < -1 || e.r.right > innerWidth + 1).map((e) => e.t));
    }
    window.__kingyo.app.hold = false;
    return { n, hit, out };
  });
  const wide = await apart();
  ok(wide.n >= 5 && !wide.hit.length && !wide.out.length, '字は重ならない (' + JSON.stringify(wide) + ')');
  const full = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(600);
  const narrow = await apart();
  ok(!narrow.hit.length && !narrow.out.length, '360 幅と手前のふちでも字が重ならない (' + JSON.stringify(narrow) + ')');
  await page.setViewportSize(full);
  await page.waitForTimeout(600);

  // 2 夜目からは、案内の字は出さない。お題の達成は「済」だけ
  const quiet = await page.evaluate(async () => {
    const a = window.__kingyo.app; a.save.nights = 1; a.prefs.hints = []; a.startNight(0, 'natsu'); a.hold = true;
    a.play.event({ type: 'hint', id: 'beat' }); a.play.event({ type: 'paper_open' }); a.play.event({ type: 'paper_change', id: 'atsu' });
    a.step(0.05);
    const line = !document.querySelector('.guide.line').hidden;
    a.step(1.5); a.play.event({ type: 'odai_done', coins: 5 }); a.step(0.05);
    a.hold = false; a.save.nights = 0;
    return { line, plus: document.querySelector('.odai').textContent.includes('+5'), stamp: !document.querySelector('.odai .stamp').hidden };
  });
  ok(!quiet.line && !quiet.plus && quiet.stamp, '2 夜目は案内なし、お題は済だけ (' + JSON.stringify(quiet) + ')');

  // 役目を終えた紙: 傷んだ紙を見せてから崩れる(破れの扱いにしない)
  const spent = await page.evaluate(() => {
    const a = window.__kingyo.app, st = window.__kingyo.stage; a.startNight(0, 'natsu'); a.hold = true; a.step(0.1);
    const set = st.poi.set, log = []; st.poi.set = (o) => { if (o.wet !== undefined && o.moon !== undefined) log.push([o.wet, o.visible, o.broken]); return set.call(st.poi, o); };
    a.game.debug.emit('paper_spent', { x: 0, z: 0, paper: 'nami' });
    for (let i = 0; i < 6; i++) a.step(0.1);
    const worn = log.at(-1);
    for (let i = 0; i < 14; i++) a.step(0.1);
    const fresh = log.at(-1);
    st.poi.set = set; a.hold = false;
    return { worn, fresh };
  });
  ok(spent.worn?.[0] === 1 && spent.worn[1] === true && spent.worn[2] === 0 && spent.fresh[0] < 1 && spent.fresh[2] === 0, '紙は役目を終えて新しくなる (' + JSON.stringify(spent) + ')');

  // 場の替わり: 5 秒前の札と線香 → 3・2・1 → のれん。1.2 秒は銭と濡れが減らない。指を置いたまま続けられる
  const scene = await page.evaluate(async () => {
    const a = window.__kingyo.app, c = document.querySelector('canvas'), r = { };
    a.startNight(0, 'natsu'); a.hold = true;
    await new Promise((ok) => setTimeout(ok, 450));          // 画面が替わった直後の入力止めが明けるのを待つ
    const g = a.game, s = g.state, step = (sec) => { for (let t = 0; t < sec; t += 0.05) a.step(0.05); };
    const ev = (type, z = 1) => { const p = a.play.toScreen(0, z); c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 78, pointerType: 'mouse', button: 0, clientX: p.x, clientY: p.y })); };
    step(1.5);
    g.debug.state.venue.t = s.venue.span - 4.4; step(0.2);
    const soon = document.querySelector('.soon'), box = soon.getBoundingClientRect();
    r.soon = !soon.hidden && soon.textContent.includes('まもなく ' + s.night.next.name) && box.left >= 0 && box.right <= innerWidth;
    r.hot = document.querySelector('.senko').classList.contains('hot');
    g.debug.state.venue.t = s.venue.span - 1.9; step(0.1);
    r.count = soon.querySelector('b').textContent;
    ev('pointerdown'); step(0.4);
    r.before = s.poi.phase;
    for (let i = 0; i < 80 && !s.night.turning; i++) a.step(0.05);
    const coins = s.coins, wet = s.poi.wet;
    const turn = document.querySelector('.turn'), title = turn.querySelector('b').getBoundingClientRect();
    r.turn = !turn.hidden && turn.querySelector('b').textContent.startsWith('其の二') && !!turn.querySelector('span').textContent && title.width <= innerWidth - 16;
    step(0.9);
    r.frozen = !!s.night.turning && s.coins === coins && s.poi.wet === wet && soon.hidden;
    step(0.8);
    r.again = !s.night.turning && s.poi.phase === 'water' && turn.hidden;
    // のれんの後の名札: 2.5 秒。お題の札と「休む」に重ならず、指をじゃましない
    const card = document.querySelector('.card-turn');
    const hits = (sel) => { const n = document.querySelector(sel); if (!n || n.hidden) return false; const a = card.getBoundingClientRect(), b = n.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; };
    r.card = !card.hidden && card.textContent.includes('其の二') && !hits('.odai') && !hits('.rest') && !hits('.soon') && getComputedStyle(card).pointerEvents === 'none';
    ev('pointerup'); step(2.8);
    r.gone = card.hidden;
    // 替わる間に指を離したら、明けても入れない
    g.debug.state.venue.t = s.venue.span - 0.3; ev('pointerdown'); step(0.5); ev('pointerup'); step(1.6);
    r.released = !s.night.turning && s.poi.phase !== 'water';
    a.hold = false;
    return r;
  });
  // 音のつなぎ: 縁日を変えると音の組が変わる。紙の上を見る observe は遊んでいる間だけ毎こま
  const sound = await page.evaluate(() => {
    const a = window.__kingyo.app, au = a.audio, log = [], keep = {};
    for (const n of ['setVenueSet', 'observe', 'setScene', 'setKazari', 'cancelWarn']) { keep[n] = au[n]; au[n] = (...x) => { log.push([n, n === 'observe' ? 1 : x[0]]); return keep[n](...x); }; }
    a.hold = true;
    const count = (n, v) => log.filter((l) => l[0] === n && (v === undefined || l[1] === v)).length;
    a.startNight(0, 'kawadoko'); const set1 = count('setVenueSet', 'kawadoko') > 0;
    for (let i = 0; i < 5; i++) a.step(0.05);
    const observed = count('observe');
    a.openPause(); a.step(0.05); const quiet = count('observe') === observed && count('cancelWarn') > 0; a.closePause();
    a.startNight(0, 'yako'); const set2 = count('setVenueSet', 'yako') > 0;
    a.show('hachi'); const hachi = count('setKazari') > 0 && count('setScene', 'hachi') > 0;
    a.show('title'); const title = count('setScene', 'title') > 0 && log.at(-1)[0] !== 'observe';
    Object.assign(au, keep); a.hold = false;
    return { set1, set2, observed, quiet, hachi, title };
  });
  ok(sound.set1 && sound.set2 && sound.observed >= 5 && sound.quiet && sound.hachi && sound.title, '音のつなぎ(縁日の組・observe・鉢) (' + JSON.stringify(sound) + ')');

  ok(scene.soon && scene.hot && scene.count === '二' && scene.turn && scene.frozen && scene.again && scene.card && scene.gone && scene.released, '場の替わりの合図 (' + JSON.stringify(scene) + ')');

  // 「上げたら取れる」(灯り)と、実際に取れる子は同じ
  const same = await page.evaluate(() => {
    const a = window.__kingyo.app; a.startNight(0, 'natsu'); a.hold = true;
    const g = a.game, s = g.state; let tried = 0, lit = 0; const bad = [];
    const d = g.drainEvents.bind(g); let got = null;
    g.drainEvents = () => { const l = d(); for (const e of l) if (e.type === 'catch') got = e.creatures.map((c) => c.id).sort(); else if (e.type === 'tear') got = 'torn'; return l; };
    for (let k = 0; k < 12; k++) {
      const c = s.creatures.filter((q) => q.kind === 'wakin' && !q.leave)[k % 3];
      if (!c) break;
      s.coins = 20;
      const off = k % 2 ? 0.5 : 0.95;
      const dx = -Math.sin(c.h), dz = -Math.cos(c.h);        // 魚の後ろ側
      g.input({ x: c.x + dx * 2, z: c.z + dz * 2, down: true }); for (let i = 0; i < 8; i++) a.step(0.05);
      for (let i = 1; i <= 24; i++) { const d = Math.max(off - 0.5, 2 * (1 - i / 20)); g.input({ x: c.x + dx * d, z: c.z + dz * d, down: true }); a.step(0.05); }
      const want = g.preview().creatures.slice().sort();
      if (s.poi.phase !== 'water') continue;
      got = null; g.scoop(); for (let i = 0; i < 12; i++) a.step(0.05);
      tried++; if (want.length) lit++;
      if (got !== 'torn' && JSON.stringify(got ?? []) !== JSON.stringify(want)) bad.push({ want, got });
      for (let i = 0; i < 20; i++) a.step(0.05);
    }
    a.hold = false;
    a.startNight(0, 'natsu');                                 // あとの確かめのために、新しい夜にしておく
    return { tried, lit, bad };
  });
  ok(same.tried >= 6 && same.lit >= 3 && !same.bad.length, '灯った子は、そのまま取れる (' + JSON.stringify(same) + ')');

  // 出る時はふわっと、消える時は沈んでから外す。reset で飛んでいる子も残らない
  await until(() => window.__kingyo.game.state.creatures.length > 0);
  const faded = await page.evaluate(async () => {
    const { game, stage } = window.__kingyo, frame = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));
    await frame();
    const list = game.state.creatures;
    let c, g;
    for (const q of list) {
      g = stage.scene.children.find((o) => Math.abs(o.position.x - q.x) < 1e-6 && Math.abs(o.position.z - q.z) < 1e-6);
      if (g) { c = q; break; }
    }
    if (!g) return 'no model';
    list.splice(list.indexOf(c), 1);
    await frame();
    const kept = !!g.parent, shrunk = g.scale.x < 1;
    for (let i = 0; i < 30 && g.parent; i++) await frame();
    return [kept, shrunk, !g.parent].join();
  });
  ok(faded === 'true,true,true', '消える子は縮んでから外す (' + faded + ')');

  // 紙えらび・お題・おやじの一言
  await page.evaluate(() => { const s = window.__kingyo.game.state; s.paperOpen = true; s.coins = 20; });
  await page.locator('.paper-pick').waitFor({ state: 'visible' });
  await unlocked();
  const pick = await page.locator('.paper-pick').boundingBox();
  await page.touchscreen.tap(pick.x + pick.width / 2, pick.y + pick.height / 2);
  const chosen = await page.evaluate(() => window.__kingyo.game.state.paper);
  ok(pick.width >= 56 && pick.height >= 56 && chosen !== 'nami', `束をたたくと紙が替わる (${chosen} ${Math.round(pick.width)}x${Math.round(pick.height)})`);
  await until(() => window.__kingyo.game.state.odai && !document.querySelector('.odai').hidden);
  ok((await page.locator('.odai').innerText()).length > 3, 'お題の貼り紙');
  await page.evaluate(() => { const p = window.__kingyo.app.play; p.event({ type: 'odai_done', coins: 5 }); p.event({ type: 'hint', id: 'beat' }); p.event({ type: 'hint', id: 'beat' }); });
  ok(await page.locator('.odai .stamp').isVisible() && await page.evaluate(() => window.__kingyo.app.prefs.hints.filter((h) => h === 'beat').length === 1), '判子と、一度きりの一言');

  },
  async end() {
  await page.goto(url + '?seed=3&quality=low&mute=1');
  await until(() => window.__kingyo);
  await page.evaluate(() => { window.__kingyo.app.startNight(0, 'natsu'); });
  await until(() => window.__kingyo.game);
  // すくっていない夜の番付、鉢えらび(種ごと 3 匹まで・できたは画面の中)
  await page.evaluate(() => { const g = window.__kingyo.game; g.debug.stats.scoops = 0; g.endNight(); });
  await until(() => document.body.dataset.screen === 'result');
  ok((await page.locator('.result-scroll').innerText()).includes('今夜は、ながめて帰った') && await page.locator('.big-num').innerText() === '0' && await page.locator('.next-set').count() <= 1, 'すくわない夜の番付');
  await page.evaluate(() => { window.__kingyo.app.startNight(0, 'natsu'); });
  await until(() => window.__kingyo.game);
  await page.evaluate(() => { const g = window.__kingyo.game; g.debug.stats.scoops = 1; for (let i = 0; i < 90; i++) g.state.caught.push({ id: i, kind: i % 2 ? 'wakin' : 'medaka', seed: i + 1, size: 1 + (i % 5) / 100, iro: false, x: 0, z: 0, kogani: false }); g.endNight(); });
  await until(() => document.body.dataset.screen === 'result');
  await click('金魚鉢へ入れる');
  const done = await center('できた');
  ok(await page.locator('.picker .pick button').count() === 6 && done.y < page.viewportSize().height, '鉢えらびは種ごと 3 匹まで');
  await click('できた');

  // 飾りを貯金で買う
  await page.evaluate(() => { const a = window.__kingyo.app; a.save.bank = 100; a.leaveResult('hachi'); });
  await click('飾り');
  await unlocked();
  const pics = await page.locator('.shop li .pic').evaluateAll((l) => l.filter((i) => getComputedStyle(i).backgroundImage.includes('portraits.webp') && i.getBoundingClientRect().width >= 40).length);
  ok(pics === 6 && await page.evaluate(() => window.__kingyo.app.portrait.snaps === 0), '飾りの店に絵 (' + pics + ')、一度も描いていない');
  await page.locator('.shop li[data-id=mizukusa] .fuda').click();
  const k = await saved();
  ok(k.bank === 60 && k.kazari.length === 1 && k.kazari[0].on, '飾りを買うと置かれる');
  await click('とじる');
  await click('もどる');

  // 縁日を選ぶと後ろの水槽も替わる
  await page.evaluate(() => { window.__kingyo.app.save.bankTotal = 5000; window.__kingyo.app.show('seats'); });
  await click('神社の宵宮');
  ok(await page.evaluate(() => window.__kingyo.app.prefs.set === 'yoimiya'), '縁日を選ぶ');
  await page.evaluate(() => { const a = window.__kingyo.app; a.prefs.set = 'natsu'; a.startNight(0, 'natsu'); });
  await until(() => window.__kingyo.game);

  // 画質の自動調整(切りかえは波の瞬間だけ)
  const q2 = await page.evaluate(async () => {
    const { createAutoQuality } = await import('./js/ui/quality.js');
    const a = createAutoQuality(() => {}, { phone: true }), out = [];
    const run = (sec, fps, playing = true) => { for (let t = 0; t < sec; t += 1 / fps) a.frame(1 / fps, playing); };
    const see = () => out.push(a.level);
    a.set(a.initial); a.night(); see();                  // mid
    a.frame(0.4, true); run(8, 60); see();               // 波の前は mid のまま
    a.wave(); see();                                     // high
    a.frame(0.4, true); run(3, 60); a.wave(); see();     // 1 回の引っかかりでは下げない
    run(9, 40, false); a.wave(); see();                  // 夜の画面の外は測らない
    run(12, 40); a.wave(); see();                        // mid
    run(12, 60); a.wave(); see();                        // この夜はもう上げない
    run(20, 30); a.wave(); see();                        // 30fps で安定なら mid どまり
    run(20, 20); a.wave(); see();                        // low
    a.night(); see();                                    // 次の夜は mid から
    return out.join();
  });
  ok(q2 === 'mid,mid,high,high,high,mid,mid,mid,low,mid', '画質の自動調整 (' + q2 + ')');

  // 夜の途中で WebGL を失っても記録が残る
  const before2 = await saved();
  await page.evaluate(() => { window.__kingyo.game.state.coins = 70; window.__kingyo.game.debug.stats.scoops = 1; window.__kingyo.stage.renderer.getContext().getExtension('WEBGL_lose_context').loseContext(); });
  await until(() => window.__kingyo.app.screen === 'lost');
  const after = await saved();
  ok(after.bank === before2.bank + 70 && after.nights === before2.nights + 1, `WebGL を失っても残る (銭 ${after.bank} 夜 ${after.nights})`);
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  ok((await saved()).bank === before2.bank + 70, '二重に貯金しない');

  // 書き残せない時は番付で一言
  await page.goto(url + '?seed=3&quality=low&mute=1');
  await until(() => window.__kingyo);
  await page.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); }; window.__kingyo.app.startNight(0, 'natsu'); });
  await until(() => window.__kingyo.game);
  await page.evaluate(() => window.__kingyo.game.endNight());
  await until(() => document.body.dataset.screen === 'result');
  ok(await page.getByText('この端末には書き残せませんでした').count() === 1, '保存できないと番付で知らせる');
  await page.evaluate(() => { Storage.prototype.setItem = window.__set; });

  },
  async hiru() {
  // 昼の縁日: はじめから選べて、言葉と時刻が昼になる
  await page.goto(url + '?seed=5&quality=low&mute=1');
  await until(() => window.__kingyo);
  await click('夜へ出かける');
  await click('夏休みの昼さがり');
  const pickd = await page.evaluate(() => ({ set: window.__kingyo.app.prefs.set, day: document.body.dataset.set, head: document.querySelector('.seats h2').textContent, locked: !!document.querySelector('.fuda.set-hiru.locked') }));
  ok(pickd.set === 'hiru' && pickd.day === 'hiru' && pickd.head === '今日の縁日' && !pickd.locked, '昼の縁日は、はじめから選べる (' + JSON.stringify(pickd) + ')');
  await click('もどる');
  ok(await page.getByRole('button', { name: '縁日へ出かける', exact: true }).count() === 1, '昼は題名の札も昼の言葉');

  const day = await page.evaluate(async () => {
    const a = window.__kingyo.app, au = a.audio, sets = [], keep = au.setVenueSet;
    au.setVenueSet = (x) => { sets.push(x); return keep(x); };
    a.startNight(0, 'hiru'); a.hold = true; au.setVenueSet = keep;
    const g = a.game, s = g.state, step = (sec) => { for (let t = 0; t < sec; t += 0.05) a.step(0.05); };
    const r = { venue: s.venue.id, clock: document.querySelector('.clock').textContent };
    step(2); r.clock = document.querySelector('.clock').textContent;
    g.debug.state.venue.t = s.venue.span - 0.3; step(2.2);
    r.next = document.querySelector('.card-turn').textContent;
    const big = async (e) => { a.play.event(e); const t = document.querySelector('.banner')?.textContent; document.querySelectorAll('.banner').forEach((n) => n.remove()); return t; };
    r.moon = await big({ type: 'moon_full' }); r.nushi = await big({ type: 'nushi_appear' });
    r.sound = sets.includes('hiru');
    a.hold = false;
    return r;
  });
  ok(day.venue === 'asagao' && /^13:/.test(day.clock) && day.next.includes('其の二') && day.next.includes('ラムネ') && day.moon === '日ざかり' && day.nushi === '空くじら' && day.sound, '昼の縁日の時刻・場の合図・題字・音 (' + JSON.stringify(day) + ')');

  await page.evaluate(() => window.__kingyo.game.endNight());
  await until(() => document.body.dataset.screen === 'result');
  const board = await page.locator('.result').innerText();
  ok(board.includes('今日の番付') && board.includes('もう一日') && !board.includes('今夜'), '昼の番付');
  },
  async yatai() {
  await page.goto(url + '?seed=5&quality=low&mute=1');
  await until(() => window.__kingyo);
  await page.evaluate(() => {
    const s = window.__kingyo.app.save, au = window.__kingyo.app.audio;
    s.bank = 900; s.bankTotal = 900; s.nights = 1; s.tutorial = true; s.kifu = 90;
    s.hachi = ['wakin', 'shubunkin', 'demekin'].map((kind, i) => ({ uid: i + 1, kind, seed: i + 2, size: 1.3, iro: false, gara: null, fed: 0 })); s.nextUid = 9;
    window.__sound = [];
    for (const k of ['setScene', 'play', 'setKifu']) { const f = au[k]; au[k] = (...a) => { window.__sound.push(k + ':' + a[0]); return f?.(...a); }; }
    window.__kingyo.app.show('title');
  });
  const sounds = () => page.evaluate(() => window.__sound.splice(0));
  await click('屋台通り');
  await until(() => document.body.dataset.screen === 'yatai' && window.__kingyo.stage.venue === 'yatai');
  ok((await sounds()).includes('setScene:yatai'), '屋台通り: 曲が替わる');
  // 指で横に流す
  await unlocked();
  const x0 = await page.evaluate(() => window.__kingyo.stage.yataiX);
  await page.mouse.move(320, 420); await page.mouse.down(); await page.mouse.move(60, 420, { steps: 4 }); await page.mouse.up();
  const x1 = await page.evaluate(() => window.__kingyo.stage.yataiX);
  ok(x1 > x0 + 0.05 && !(await page.locator('.goods').isVisible()), '通りは指で横に流れる(流しただけでは店は開かない) ' + x0.toFixed(2) + '→' + x1.toFixed(2));
  // 店をさわると開く
  await page.evaluate(() => window.__kingyo.stage.setYataiX(0, true));
  const spot = await page.evaluate(() => window.__kingyo.stage.yataiSpots().find((s) => s.id === 'shikake'));
  await page.mouse.click(spot.x, spot.rect.y + spot.rect.h * 0.55);
  await page.locator('.goods li[data-id=esa]').waitFor();
  ok((await sounds()).includes('play:shop_shikake'), 'さわった店が開き、店の音');
  const buy = async (id, label = '買う') => { await unlocked(); await page.locator(`.goods li[data-id=${id}]`).getByRole('button', { name: label, exact: true }).click(); };
  await buy('esa');
  let s = await saved();
  ok(s.bank === 860 && s.items.join() === 'esa' && (await page.locator('.yatai-purse b').textContent()) === '860', '安い品は 1 回で買え、持ち銭が減る');
  await buy('dekapoi');
  s = await saved();
  ok(s.items.join() === 'esa,dekapoi' && s.bank === 825 && (await page.locator('.goods .bag-row').innerText()).includes('懐がいっぱい') && await page.locator('.goods li.dimmed').count() === 5, '懐は 2 つ。いっぱいの表示は 1 回だけ');
  await click('とじる');
  await page.evaluate(() => window.__kingyo.app.node.openShop('poi'));
  ok((await page.locator('.goods li[data-id=niji] .fuda').innerText()).replace(/\s/g, '') === 'あと' + (POIS.niji.price - 825), '銭が足りない品は、足りない枚数だけ');
  await buy('take');
  ok((await saved()).bank === 825, '100 枚以上は 1 回たたいただけでは買わない');
  await page.waitForTimeout(600); await buy('take', 'もう一度');
  await buy('momo', '持つ');
  s = await saved();
  ok(s.pois.own.includes('take') && s.pois.use === 'momo' && s.bank === 625, 'ポイを買う・持ち替える');
  await click('とじる');
  await page.evaluate(() => window.__kingyo.app.node.openShop('sodate'));
  for (const uid of [1, 2]) { await unlocked(); await page.locator(`.parents button[data-uid="${uid}"]`).click(); }
  await unlocked(); await page.locator('.nest-go .buy').click();
  s = await saved();
  ok(s.nest && s.bank === 565 && (await page.locator('.book figure').count()) === 6, '寝床に 2 匹。品種帳は 6 つ');
  await click('とじる');
  await page.evaluate(() => window.__kingyo.app.node.openShop('fuda'));
  await sounds();
  await unlocked(); await page.locator('.gifts [data-n="10"]').click();
  s = await saved();
  const after = await sounds();
  ok(s.kifu === 100 && s.bank === 555 && after.includes('play:town_up') && after.includes('setKifu:1'), '寄進で段が上がり、町と音が育つ');
  // 戻ると曲も舞台も元に戻る
  await click('とじる'); await click('もどる');
  const home = await sounds();
  ok(await screen() === 'title' && home.includes('setScene:title') && (await page.evaluate(() => window.__kingyo.stage.venue !== 'yatai')), '題名に戻ると曲と水槽が戻る');
  await click('夜へ出かける');
  ok((await page.locator('.kit').innerText()).includes('桃') && (await page.locator('.kit .slot svg, .kit .slot .pic').count()) === 2, '席えらびで、持っていくポイと懐が見える');
  await unlocked(); await page.locator('.kit-poi').click();
  ok((await saved()).pois.use === 'take', '席えらびでポイを替えられる');
  await click('もどる');
  // 鉢でえさ
  await click('金魚鉢');
  await until(() => document.body.dataset.screen === 'hachi');
  await unlocked(); await page.locator('.fuda.feed').click();
  await unlocked(); await page.mouse.click(206, 450);
  s = await saved();
  ok(s.bank === 552 && s.hachi.every((c) => c.size > 1.3), '鉢でえさをまくと大きくなる(3 枚)');
  await click('もどる');
  // 夜: 仕掛けはさわる / 水へ引く
  await page.evaluate(() => { const a = window.__kingyo.app; a.startNight(0, 'natsu'); a.hold = true; for (let i = 0; i < 40; i++) a.step(1 / 10); });
  ok(await page.locator('.item-btn').count() === 2, '遊ぶ画面に、持っている数だけ仕掛け');
  const from = await page.locator('.item-btn[data-id=esa]').boundingBox();
  await unlocked();
  await page.mouse.move(from.x + 24, from.y + 24); await page.mouse.down(); await page.mouse.move(206, 420, { steps: 3 }); await page.mouse.up();
  const used = await page.evaluate(() => { const a = window.__kingyo.app; a.step(1 / 30); const g = a.game.state; return { id: g.item?.id, x: g.item?.x, z: g.item?.z, left: g.items.join(), saved: a.save.items.join(), down: g.poi.down }; });
  ok(used.id === 'esa' && used.left === 'dekapoi' && used.saved === 'dekapoi' && Math.abs(used.x) < 1.5 && !used.down, '水へ引くと、その場所に使う (' + JSON.stringify(used) + ')');
  await page.locator('.item-use').waitFor();
  ok(true, '使っている間は残りの輪');
  await page.evaluate(() => { const a = window.__kingyo.app; for (let i = 0; i < 130; i++) a.step(1 / 10); });
  await page.locator('.item-btn[data-id=dekapoi]').click();
  ok(await page.evaluate(() => { const a = window.__kingyo.app; a.step(1 / 30); return a.game.state.item?.id === 'dekapoi' && a.game.state.poi.r === 2; }), 'さわると使う(特大ポイ)');
  // 番付のあとに子が生まれる → 屋台通りへ寄る
  await page.evaluate(() => { const a = window.__kingyo.app, g = a.game; g.debug.stats.scoops = 1; g.endNight(); a.hold = false; });
  await until(() => document.body.dataset.screen === 'result');
  await click('屋台通りへ寄る');
  await page.locator('.birth').waitFor();
  ok((await page.locator('.birth').innerText()).includes('子が生まれた') && (await saved()).hachi.length === 4, '次の夜から帰ると子が生まれ、番付のあとに見せる');
  await click('迎える');
  await until(() => document.body.dataset.screen === 'yatai');
  ok(true, '番付から屋台通りへ');
  },
  async auto() {
  await page.goto(url + '?quality=low&mute=1');
  await until(() => window.__kingyo);
  // 壊れた保存でも起動する
  await page.evaluate(() => { localStorage.setItem('kingyo.v1', '{こわれ'); localStorage.setItem('kingyo.ui', '7'); });
  // 自動で一夜(番付まで)
  await page.goto(url + '?seed=11&quality=low&mute=1&auto=1&fast=40');
  await until(() => window.__kingyo);
  await page.waitForFunction(() => document.body.dataset.screen === 'result', null, { timeout: 570000, polling: 1000 });
  ok(true, '自動で一夜 → 番付');
  const r = await page.evaluate(() => JSON.parse(localStorage.getItem('kingyo.v1')));
  console.log('     持ち帰り', r.bank, '枚 / 図鑑', Object.keys(r.zukan).join(','));
  },
};
try {
  await groups[group]();
} catch (e) {
  ok(false, String(e.message).split('\n')[0]);
  await page.screenshot({ path: path.join(process.env.SHOTS || '/tmp', `smoke_fail_${group}.png`) }).catch(() => {});
}
ok(errors.length === 0, 'console のエラー 0' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
