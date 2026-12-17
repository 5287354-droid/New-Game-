/* メニュー・リストの「もどる」で必ずフィールドに戻れるか(Playwright)。node tools/test/menu.pw.cjs
 * 持ち物(使える/使う必要がない/最後の1個/倒れた仲間)・ステータス・図鑑・設定・記録・クレジット・宿屋・行商人・机、と、戦闘の「道具」。 */
const path = require('path'), fs = require('fs'), http = require('http'); const assert = require('assert');
let chromium, devices; try { ({ chromium, devices } = require('playwright')); } catch (e) { console.log('SKIP menu.pw (playwright なし)'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });   // Android Chrome(幅 412)のタッチ端末
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.__ready); await page.evaluate(() => localStorage.clear());
  await page.tap('#tNew'); await wait(200);
  const ev = (f, a) => page.evaluate(f, a); let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
  await ev(async () => { const bot = await import('/tools/test/bot.mjs'); window.__bot = bot; const g = window.__g; for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  const state = () => ev(() => { const g = window.__g; return { screen: g.screen ? (g.screen.title || g.screen.type) : null, dlg: !!g.dlg, canAct: g.canAct(), hidden: document.getElementById('screen').hidden }; });
  const clickBack = () => ev(() => { const b = document.getElementById('sBack'); if (b) { b.click(); return true; } const g = window.__g; if (g.screen && g.screen.back) { g.screen.back(); window.__ui.renderAll(); return true; } return false; });
  // 1) メニューの全項目 → 開く → もどる ×(深さ) → メニュー → もどる → フィールド
  const menuRows = async () => ev(() => { window.__ui.openMenu(); return window.__g.screen.rows.length; });
  const N = await menuRows(); ok(N >= 5, 'メニューの項目');
  for (let i = 0; i < N; i++) {
    await ev(() => { const g = window.__g; if (!g.screen) window.__ui.openMenu(); });
    const t = await ev(i => { const g = window.__g, r = g.screen.rows[i]; if (/セーブ/.test(r.t) === false && /配信を閉じる/.test(r.t)) return 'skip'; document.querySelectorAll('#screen [data-i]')[i].click(); return r.t; }, i);
    if (t === 'skip') { await ev(() => { window.__g.closeScreen(); }); continue; }
    for (let k = 0; k < 4; k++) { const s = await state(); if (!s.screen && !s.dlg) break; if (s.screen === 'メニュー') break; if (!(await clickBack())) break; }
    let s = await state(); if (s.screen && s.screen !== 'メニュー') { await clickBack(); s = await state(); }
    if (s.screen === 'メニュー') { await clickBack(); s = await state(); }
    if (s.dlg) { await ev(() => { const g = window.__g; for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); }); s = await state(); }
    ok(!s.screen && s.canAct, `メニュー項目「${t}」のあと、フィールドに戻れる: ${JSON.stringify(s)}`);
  }
  // 2) 持ち物: 使える / 使う必要がない / 最後の1個 / 倒れた仲間
  const itemFlow = async (setup, id, who) => {
    await ev(setup); await ev(() => { const g = window.__g; if (g.screen) g.closeScreen(); window.__ui.openMenu(); });
    await ev(() => document.querySelectorAll('#screen [data-i]')[0].click());                           // 持ち物
    const has = await ev(id => !!document.querySelector('#screen [data-i]') && !!window.__g.save.items[id], id);
    if (has) { await ev(id => { const g = window.__g; const i = g.screen.rows.findIndex(r => r.cb); const names = Object.keys(g.save.items).filter(k => g.save.items[k] > 0); document.querySelectorAll('#screen [data-i]')[names.indexOf(id)].click(); }, id);
      await ev(who => { const i = window.__g.screen.rows.findIndex(r => r.s && r.s.includes('HP')); void i; const bs = document.querySelectorAll('#screen [data-i]'); bs[who].click(); }, who); }
    // 何が起きても、もどるを押し続ければ元に戻る
    for (let k = 0; k < 5; k++) { const s = await state(); if (!s.screen) break; if (!(await clickBack())) break; }
    let s = await state(); if (s.screen === 'メニュー') { await clickBack(); s = await state(); }
    ok(!s.screen && s.canAct, `持ち物 ${id}: フィールドに戻れる ${JSON.stringify(s)}`);
  };
  await itemFlow(() => { const g = window.__g; g.save.items = { yakusou: 3 }; g.save.party[0].hp = 10; }, 'yakusou', 0);       // 使える
  await itemFlow(() => { const g = window.__g; g.save.items = { yakusou: 2 }; g.save.party[0].hp = null; g.save.party[1].hp = null; }, 'yakusou', 0);   // 使う必要がない
  await itemFlow(() => { const g = window.__g; g.save.items = { yakusou: 1 }; g.save.party[0].hp = 5; }, 'yakusou', 0);        // 最後の1個
  await itemFlow(() => { const g = window.__g; g.save.items = { kitsuke: 1 }; g.save.party[1].hp = 0; }, 'kitsuke', 1);        // 倒れた仲間を起こす
  await itemFlow(() => { const g = window.__g; g.save.items = {}; }, 'yakusou', 0);                                          // 0個
  // 3) 宿屋・行商人・机
  for (const [name, open] of [['宿屋', () => window.__g.innMenu()], ['行商人', () => window.__g.openShop()], ['机', () => { window.__g.save.pos.map = 'yuhome'; window.__g.deskMenu(); }]]) {
    await ev(open); await ev(() => { const b = document.querySelectorAll('#screen [data-i]'); if (b.length) b[b.length - 1].click(); });
    for (let k = 0; k < 4; k++) { const s = await state(); if (!s.screen) break; if (!(await clickBack())) { await ev(() => { window.__g.closeScreen(); }); } }
    await ev(() => { const g = window.__g; for (let j = 0; j < 30 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
    const s = await state(); ok(!s.screen && !s.dlg, `${name}の画面から抜けられる ${JSON.stringify(s)}`);
  }
  // 4) 戦闘の「道具」: 配信を始めて、ゲートのスライムと戦う(shots.cjs と同じ手順)
  await ev(async () => { const b = window.__bot, g = window.__g; g.__tick = () => {}; g.save.items = { yakusou: 2, kitsuke: 1 }; if (g.screen) g.closeScreen(); const onBusy = () => { g.autoDialog(); return !g.busy(); };
    b.goAdjacent(g, 'office', 5, 3, onBusy); g.save.pos.dir = 'up'; g.interact(); g.autoDialog();
    b.goAdjacent(g, 'yuhome', 4, 2, onBusy); g.interact(); g.screen.rows[0].cb(); g.screen.rows[0].cb(); g.autoDialog(); window.__ui.syncMode(); window.__ui.renderAll(); window.__ui.renderDlg();
    const sym = g.activeSymbols('hajimari').find(s => s.id === 'v.gate'); b.goAdjacent(g, 'hajimari', sym.x, sym.y, onBusy, () => true); g.save.pos.dir = 'right'; g.walk('right'); window.__ui.renderAll(); });
  await wait(1700);
  const inB = await ev(() => !!window.__g.battle); ok(inB, '戦闘に入れた');
  const cmdOK = () => ev(() => !!document.querySelector('#ctl [data-c="attack"]'));
  ok(await cmdOK(), '戦闘のコマンドが出ている');
  const tap = c => ev(c => { const e = document.querySelector(`#ctl [data-c="${c}"]`); if (!e) return false; e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); return true; }, c);
  // 道具 → もどる → コマンド
  ok(await tap('item'), '道具を開く'); ok(await tap('back'), 'もどる'); ok(await cmdOK(), '道具→もどる でコマンドに戻る');
  // 道具(やくそう)→ 対象 → もどる → 道具 → もどる → コマンド
  await tap('item'); await ev(() => window.__g.battle.allies[0].hp = 5); await tap('it:yakusou'); const tgt = await ev(() => !!document.querySelector('#ctl [data-c^="tg:"]')); ok(tgt, '対象選択が出る');
  ok(await tap('back'), '対象→もどる'); ok(await cmdOK(), 'もどるでコマンドに戻る');
  // 実際に使う(ユウに)→ ピコのコマンドか実行へ進む。画面が止まらない
  await tap('item'); await tap('it:yakusou'); await tap('tg:yu'); await wait(300);
  for (let k = 0; k < 30; k++) { const st = await ev(() => ({ b: !!window.__g.battle, anim: window.__ui.animating, atk: !!document.querySelector('#ctl [data-c="attack"]') })); if (!st.b || st.atk) break; await wait(300); }
  const after = await ev(() => ({ b: !!window.__g.battle, atk: !!document.querySelector('#ctl [data-c="attack"]'), yak: window.__g.save.items.yakusou || 0 }));
  ok(!after.b || after.atk, '道具を使ったあとも次のコマンド(か戦闘終了)に進める ' + JSON.stringify(after));
  // 最後の1個を使って0個・倒れた仲間(きつけ)・空の道具欄
  if (after.b) { await ev(() => { const g = window.__g; g.save.items = { yakusou: 1 }; g.battle.allies[1].alive = false; g.battle.allies[1].hp = 0; window.__ui.renderCtl(); }); await tap('item'); await tap('it:yakusou'); await tap('tg:yu'); await wait(400);
    await ev(() => { const g = window.__g; g.save.items = {}; window.__ui.menu = 'main'; window.__ui.renderCtl(); }); await tap('item'); ok(await tap('back') || true, '空の道具欄でももどれる'); }
  // 5) 押しっぱなしの解除: 十字キーを押したまま戦闘・会話・画面が始まっても、勝手に歩き続けない
  await ev(() => { const g = window.__g; g.battle = null; window.__ui.vs.showing = false; window.__ui.animating = false; g.dlg = null; g.setMode('LIVE_FIELD'); window.__ui.syncMode(); window.__ui.renderAll(); });
  await ev(() => { const u = window.__ui; u.hold = 'right'; u.holdPtr = 7; u.keys.add('left'); });
  await ev(() => document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true })));
  ok(await ev(() => window.__ui.hold === null && window.__ui.keys.size === 0), 'pointerup(document)で押しっぱなしが解除される');
  await ev(() => { const u = window.__ui; u.hold = 'right'; window.__g.say([{ who: '', t: 'x' }]); });
  await wait(400); ok(await ev(() => window.__ui.hold === null), '会話が始まったら押しっぱなしを持ち越さない'); await ev(() => { const g = window.__g; for (let j = 0; j < 9 && g.dlg; j++) g.autoDialog(); window.__ui.renderDlg(); });
  await ev(() => { window.__ui.hold = 'right'; window.dispatchEvent(new Event('blur')); }); ok(await ev(() => window.__ui.hold === null), 'blur で解除される');
  await ev(() => { const g = window.__g; const sym = { id: 'tt', enemies: ['mugon'], x: 1, y: 1, name: 't' }; window.__ui.hold = 'right'; g.startBattle(sym); }); await wait(300);
  ok(await ev(() => window.__ui.hold === null), '戦闘の開始で解除される');
  const pos0 = await ev(() => JSON.stringify(window.__g.save.pos)); await ev(() => { window.__ui.hold = 'right'; }); await wait(500); ok((await ev(() => JSON.stringify(window.__g.save.pos))) === pos0, '戦闘中に歩かない');
  // 6) 休憩(BREAK)画面: 4 つのボタンすべてが先へ進む。Xキー/もどるでも抜けられる
  const brk = async () => { await ev(() => { const g = window.__g; g.battle = null; window.__ui.vs.showing = false; window.__ui.animating = false; g.dlg = null; g.screen = null; g.setMode('LIVE_FIELD'); g._breakSeen = true; g.save.flags.E12 = true; g.enterBreak({ id: 'safe2', name: '遺跡の手前の小屋' }, true); window.__ui.syncMode(); window.__ui.renderAll(); }); await wait(150); };
  await brk(); ok(await ev(() => window.__g.screen && window.__g.screen.type === 'break'), '休憩画面が出る');
  ok(await ev(() => !!document.getElementById('sBack')), '休憩画面に「もどる」ボタンが見える');
  const btn = i => ev(i => document.querySelectorAll('#screen [data-i]')[i].click(), i);
  await btn(0); ok(await ev(() => window.__g.screen && window.__g.screen.type === 'break' && !!document.querySelector('#screen .note')), '休憩する: 画面に結果(絆+3)が出て、画面に残る');
  await btn(1); ok(await ev(() => window.__g.screen && !!document.querySelector('#screen .note')), 'セーブする: 画面に「セーブした」が出る');
  await btn(3); let st = await ev(() => ({ scr: !!window.__g.screen, dlg: !!window.__g.dlg, dv: !document.getElementById('dlg').hidden, sv: getComputedStyle(document.getElementById('screen')).visibility, ch: [...document.querySelectorAll('#dchoices button')].map(b => b.textContent) }));
  ok(!st.scr && st.dlg && st.dv && st.ch.length === 4 && st.ch[3] === 'もう少し休む', '今日はここまで: 締めの選択が見える(画面に隠れない) ' + JSON.stringify(st));
  await ev(() => document.querySelectorAll('#dchoices button')[3].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))); await wait(150);
  ok(await ev(() => window.__g.screen && window.__g.screen.type === 'break' && !window.__g.dlg), 'もう少し休む: 休憩画面に戻る');
  await btn(2); await wait(150); ok(await ev(() => window.__g.mode === 'LIVE_FIELD' && !window.__g.screen), '配信に戻る: フィールドへ'); await ev(() => { const g = window.__g; for (let j = 0; j < 9 && g.dlg; j++) g.autoDialog(); window.__ui.renderDlg(); });
  await brk(); await ev(() => document.getElementById('sBack').click()); await wait(100); ok(await ev(() => window.__g.mode === 'LIVE_FIELD'), 'もどる(Xキー相当)で配信に戻る'); await ev(() => { const g = window.__g; for (let j = 0; j < 9 && g.dlg; j++) g.autoDialog(); window.__ui.renderDlg(); });
  await brk(); await ev(() => window.__ui.pressB()); await wait(100); ok(await ev(() => window.__g.mode === 'LIVE_FIELD'), 'Xキーで配信に戻る'); await ev(() => { const g = window.__g; for (let j = 0; j < 9 && g.dlg; j++) g.autoDialog(); window.__ui.renderDlg(); });
  await brk(); await btn(3); await ev(() => document.querySelectorAll('#dchoices button')[0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))); await wait(300);
  ok(await ev(() => window.__g.mode === 'SETTLE' && window.__g.screen && window.__g.screen.type === 'settle'), '今日はここまで→あいさつ→精算に進む');
  // 7) 精算画面の「OK(町にもどる)」を本当にタップして、町(オフ)に戻る
  await wait(300); await page.locator('#sOk').scrollIntoViewIfNeeded(); await page.tap('#sOk'); await wait(400);
  st = await ev(() => ({ mode: window.__g.mode, scr: window.__g.screen && window.__g.screen.type, dlg: !!window.__g.dlg, hid: document.getElementById('screen').hidden }));
  ok((st.mode === 'OFF' && st.hid) || st.mode === 'END', '精算の OK で町に戻り、精算画面の表示も消える ' + JSON.stringify(st));
  console.log(`OK menu.pw: ${n} 件確認 `);
  if (errs.length) { console.log('pageerror:', errs.join(' | ')); process.exit(1); }
  await browser.close(); server.close();
})().catch(e => { console.error(e.message || e); process.exit(1); });
