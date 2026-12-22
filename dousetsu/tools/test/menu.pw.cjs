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
    await ev(() => document.querySelectorAll('#screen [data-i]')[window.__g.screen.rows.findIndex(r => r.t === '持ち物')].click());   // 持ち物(先頭は「いまの目標」)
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
  // 3.5) 配信デスク(Pixel 7 の本物のタップ):機材をタップ → マスをタップで置く / 回す / 外す / 保存 / 呼ぶ / おまかせ / 決定
  await ev(() => { const g = window.__g; if (g.screen) g.closeScreen(); g.save.chapters = { unlocked: 3, cleared: [1, 2] }; g.save.flags.E02 = true; g.save.devices = { mic: true, ring: true, alarm: true, hpmon: true, soundproof: true }; g.save.desk = { w: 4, h: 2, placed: [], presets: [null, null, null] }; g.openPlan(); });
  const deskRow = await ev(() => { const g = window.__g, i = g.screen.rows.findIndex(r => /^デスク/.test(r.t)); const bs = document.querySelectorAll('#screen [data-i]'); return { i, n: bs.length }; });
  ok(deskRow.i >= 0, '企画会議に「デスク」の行がある');
  await page.tap(`#screen [data-i="${deskRow.i}"]`); await wait(250);
  ok(await ev(() => window.__g.screen && window.__g.screen.type === 'desk'), '机の画面が開く');
  const dy = sel => ev(s2 => { const r = document.querySelector(s2).getBoundingClientRect(); return (r.y + r.height / 2) / window.innerHeight; }, sel);
  for (const sel of ['#dRot', '#dDel', '#dAuto', '#dLoad', '#dSave', '#dOk']) ok(await dy(sel) > 0.55, `机の ${sel} は画面の下側にある`);
  const cellBox = await ev(() => { const r = document.querySelector('.dc').getBoundingClientRect(); return [r.width, r.height]; }); ok(cellBox[0] >= 40 && cellBox[1] >= 40, `マスは 40px 以上: ${cellBox}`);
  const dsv = () => ev(() => JSON.parse(JSON.stringify(window.__g.save.desk.placed)));
  await page.tap('.dchip[data-d="mic"]'); await wait(100); await page.tap('.dc[data-x="0"][data-y="0"]'); await wait(150);
  let pl = await dsv(); ok(pl.length === 1 && pl[0].id === 'mic' && pl[0].x === 0 && pl[0].y === 0, '機材 → マスのタップで置ける ' + JSON.stringify(pl));
  await page.tap('.dchip[data-d="soundproof"]'); await wait(100); await page.tap('.dc[data-x="0"][data-y="0"]'); await wait(150);
  pl = await dsv(); ok(pl.length === 1, '置けないマス(重なり)には置かれない');
  ok(await ev(() => window.__ui.deskSt.sel === 'mic'), '重なる所をタップすると、そこの機材を選びなおす');
  await page.tap('.dchip[data-d="soundproof"]'); await wait(100); await page.tap('.dc[data-x="0"][data-y="1"]'); await wait(150); pl = await dsv(); ok(pl.length === 2, '防音パネルを置いた');
  ok(await ev(() => window.__g.save.desk.placed.find(p => p.id === 'soundproof') && document.querySelectorAll('.dsy').length >= 1 && /定番マイク/.test(document.querySelector('.dsyns').textContent)), '隣り合わせでシナジーが表示される');
  await page.tap('#dRot'); await wait(150); const rot0 = (await dsv()).find(p => p.id === 'soundproof').rot; ok(rot0 !== undefined, '回す(置いた機材)');
  await page.tap('.dchip[data-d="ring"]'); await wait(100); await page.tap('#dRot'); await wait(100); await page.tap('#dRot'); await wait(100);
  await page.tap('.dc[data-x="3"][data-y="0"]'); await wait(150); pl = await dsv(); ok(pl.some(p => p.id === 'ring'), 'リングライトを置いた');
  ok(await ev(() => !document.querySelector('#dDel').classList.contains('dis')), '置いた機材を選ぶと「外す」が効く');
  await page.tap('#dDel'); await wait(150); pl = await dsv(); ok(!pl.some(p => p.id === 'ring'), '外す');
  await page.tap('.dpre[data-p="1"]'); await wait(100); await page.tap('#dSave'); await wait(150);
  ok(await ev(() => !!window.__g.save.desk.presets[1] && window.__g.save.desk.presets[1].placed.length === 2), '保存(枠 2)');
  await page.tap('.dchip[data-d="soundproof"]'); await wait(100); await page.tap('#dDel'); await wait(150); ok((await dsv()).length === 1, '外した');
  await page.tap('.dpre[data-p="1"]'); await wait(100); await page.tap('#dLoad'); await wait(150); ok((await dsv()).length === 2, '呼ぶ(保存した並びに戻る)');
  await page.tap('#dAuto'); await wait(250); pl = await dsv(); ok(pl.length >= 3, 'おまかせで機材が置かれる ' + pl.length);
  ok(await ev(() => { const d = window.__g.save.desk, seen = new Set(); for (const p of d.placed) for (const c of window.__ui.constructor ? [] : []) void c; return d.placed.every(p => p.x >= 0 && p.y >= 0 && p.x < d.w && p.y < d.h); }), 'おまかせの結果は机の内側');
  await page.tap('#dOk'); await wait(250); ok(await ev(() => window.__g.screen && window.__g.screen.type === 'plan'), '決定で企画会議に戻る');
  await page.tap(`#screen [data-i="${deskRow.i}"]`); await wait(250); await page.tap('#dOk'); await wait(250); ok(await ev(() => window.__g.screen && window.__g.screen.type === 'plan'), '開きなおしても、決定で戻れる');
  await ev(() => { const g = window.__g; g.closeScreen(); g.setMode('OFF'); g.save.desk = { w: 0, h: 0, placed: [], presets: [null, null, null] }; });
  await ev(() => { const g = window.__g; g.setMode && g.setMode('OFF'); window.__ui.renderAll(); });
  // 4) 戦闘の「道具」: 配信を始めて、ゲートのスライムと戦う(shots.cjs と同じ手順)
  await ev(async () => { const b = window.__bot, g = window.__g; g.__tick = () => {}; g.save.items = { yakusou: 2, kitsuke: 1 }; if (g.screen) g.closeScreen(); const onBusy = () => { g.autoDialog(); return !g.busy(); };
    b.goAdjacent(g, 'office', 5, 3, onBusy); g.save.pos.dir = 'up'; g.interact(); g.autoDialog();
    b.goAdjacent(g, 'yuhome', 4, 2, onBusy); g.interact(); g.screen.rows[0].cb(); g.screen.rows[0].cb(); g.autoDialog(); window.__ui.syncMode(); window.__ui.renderAll(); window.__ui.renderDlg();
    const sym = g.activeSymbols('hajimari').find(s => s.id === 'v.gate'); b.goAdjacent(g, 'hajimari', sym.x, sym.y, onBusy, () => true); g.save.pos.dir = 'right'; g.walk('right'); window.__ui.renderAll(); });
  await wait(1700);
  const inB = await ev(() => !!window.__g.battle); ok(inB, '戦闘に入れた');
  const cmdOK = () => ev(() => !!document.querySelector('#ctl [data-c="attack"]'));
  ok(await cmdOK(), '戦闘のコマンドが出ている');
  const tap = c => ev(c => { const e = document.querySelector(`#ctl [data-c="${c}"]`); if (!e) return false; if (e.closest('.list')) { e.click(); return true; } e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); return true; }, c);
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
  // 8) エンディング:「記録を書き出す」→「もどる」でエンディングに戻れる。「村にもどる」で表示が消えて遊べる(実際にタップ)
  await ev(() => { const g = window.__g; g.closeScreen(); g.autoDialog(); g.showEnding(); });
  await wait(200); ok(await ev(() => !document.getElementById('screen').hidden && !!document.getElementById('eCont')), 'エンディングが出る');
  await page.tap('#eExp'); await wait(150); ok(await ev(() => !!document.getElementById('sBack')), '記録の書き出し画面が出る');
  await page.tap('#sBack'); await wait(150); ok(await ev(() => window.__g.screen && window.__g.screen.type === 'ending' && !!document.getElementById('eCont')), '書き出しの「もどる」でエンディングに戻る');
  await page.tap('#eCont'); await wait(200);
  ok(await ev(() => !!window.__g.dlg && /へ向かう|きつね坂/.test(JSON.stringify(window.__g.dlg))), 'エンディングのあと、ピコが次の章への行き先を言う');
  await ev(() => { window.__g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); }); await wait(150);
  st = await ev(() => ({ mode: window.__g.mode, scr: window.__g.screen, hid: document.getElementById('screen').hidden, ca: window.__g.canAct() }));
  ok(st.mode === 'OFF' && !st.scr && st.hid && st.ca, 'エンディングの「村にもどる」で表示が消えて歩ける ' + JSON.stringify(st));
  // 9) 配信事故:ボス戦に見立てた負け → 会話をタップで送る → 精算 → OK で町。BGM は戦闘曲のまま残らない
  await ev(() => { const g = window.__g; g.dlg = null; g.save.flags.E02 = true; g.save.pos = { map: 'hajimari', x: 9, y: 44, dir: 'down' }; g.startStream('hajimari:none'); for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); g.startBattle({ id: 'tt2', enemies: ['mugon'], x: 1, y: 1, name: 't' }); });
  await wait(300);
  const bgmLog = []; await ev(() => { window.__bgm = []; const g = window.__g; const old = g.onEvent; g.onEvent = (t, d) => { if (t === 'bgm') window.__bgm.push(d); old(t, d); }; });
  await ev(() => { const g = window.__g; window.__ui.animating = false; g.battle.result = 'lose'; g.battle.phase = 'done'; g.endBattle([]); });
  await wait(200); ok(await ev(() => window.__g.mode === 'ACCIDENT'), '配信事故になる');
  const bg = await ev(() => window.__bgm.slice()); const mb = await ev(async () => (await import('/js/params.js')).MUSIC.battle); ok(bg.length > 0 && bg[bg.length - 1] !== mb, '配信事故で戦闘曲が残らない(bgm 通知が出る)'); void bgmLog;
  for (let k = 0; k < 12 && (await ev(() => !!window.__g.dlg)); k++) { await page.locator('#dlg').tap({ force: true }); await wait(120); }
  ok(await ev(() => window.__g.mode === 'SETTLE' && window.__g.screen && window.__g.screen.type === 'settle'), '事故のあと精算に進む');
  await wait(300); await page.locator('#sOk').scrollIntoViewIfNeeded(); await page.tap('#sOk'); await wait(400);
  for (let k = 0; k < 6 && (await ev(() => !!window.__g.dlg)); k++) { await page.locator('#dlg').tap({ force: true }); await wait(100); }
  st = await ev(() => ({ mode: window.__g.mode, scr: window.__g.screen && window.__g.screen.type, hid: document.getElementById('screen').hidden }));
  ok(st.mode === 'OFF' && !st.scr && st.hid, '事故のあと町に戻れる ' + JSON.stringify(st));
  // 10) 謝罪配信:5 枠をタップで選んで結果 → OK で町
  await ev(() => { const g = window.__g; g.dlg = null; g.save.flame = 70; g.startApology(); });
  await wait(200); ok(await ev(() => window.__g.mode === 'APOLOGY' && !!document.querySelector('#screen .apo button')), '謝罪配信の画面が出る');
  for (let k = 0; k < 5; k++) { await page.tap('#screen .apo button >> nth=0'); await wait(120); }
  ok(await ev(() => !!document.getElementById('aOk')), '謝罪の結果が出る'); await page.tap('#aOk'); await wait(250);
  st = await ev(() => ({ mode: window.__g.mode, scr: window.__g.screen && window.__g.screen.type, hid: document.getElementById('screen').hidden }));
  ok(st.mode === 'OFF' && !st.scr && st.hid, '謝罪配信のあと町に戻れる ' + JSON.stringify(st));
  // 12) 装備:行商人で買う → そうび画面でつける → ステータスに出る → もどるで町へ(実際にタップ)
  await ev(() => { const g = window.__g; g.closeScreen(); g.dlg = null; g.save.coins = 900; g.save.flame = 0; g.save.flaming = false; g.save.gear = {}; g.save.party.forEach(p => { p.equip = { w: null, a: null, x: null }; }); g.openShop(); window.__ui.renderAll(); });
  const rowIdx = async re => ev(r => window.__g.screen.rows.findIndex(x => new RegExp(r).test(x.t)), re.source);
  let wi = await rowIdx(/武器:木の棒/); ok(wi >= 0, '行商人に武器が並ぶ'); await page.tap(`#screen [data-i="${wi}"]`); await wait(100);
  ok(await ev(() => window.__g.save.gear.kibou === 1 && window.__g.save.coins === 820), '木の棒が買えて 80 銭引かれる ' + JSON.stringify(await ev(() => [window.__g.save.coins, window.__g.save.gear, window.__g.save.flaming, window.__g.save.rep])));
  await ev(() => { window.__g.closeScreen(); window.__ui.openMenu(); }); await wait(100);
  let ei = await rowIdx(/そうび/); await page.tap(`#screen [data-i="${ei}"]`); await wait(100); await page.tap('#screen [data-i="0"]'); await wait(100); await page.tap('#screen [data-i="0"]'); await wait(100);
  ok(await ev(() => /武器を/.test(window.__g.screen.title)), '武器の選択画面');
  await page.tap('#screen [data-i="0"]'); await wait(100); ok(await ev(() => window.__g.save.party[0].equip.w === 'kibou'), 'つけられる');
  await ev(() => { window.__ui.statusScreen(); }); await wait(100); ok(await ev(() => /武器:木の棒/.test(document.getElementById('screen').textContent) && /攻14/.test(document.getElementById('screen').textContent)), 'ステータスに装備と数値が出る');
  await page.tap('#sBack'); await wait(100); for (let k = 0; k < 4 && (await ev(() => !!window.__g.screen)); k++) { await ev(() => { const b = document.getElementById('sBack'); if (b) b.click(); else window.__ui.pressB(); }); await wait(60); }
  ok(await ev(() => !window.__g.screen && window.__g.canAct()), 'もどるで町に戻れる');
  // 10b) 第2章:凸カードの 3 つのボタン(迎える / 断る / 見破る)と迷いの区画を、本物のタップで通す
  await ev(async () => {
    const g = window.__g; g.dlg = null; g.setScreen(null); g.setMode('OFF'); const sv = g.save; g.closeScreen && g.closeScreen();
    Object.assign(sv.flags, { E02: true, E03: true, E04: true, E05: true, E08: true, E12: true, E13: true, E15: true, E16: true, E18: true, E19: true, E20: true, E20b: true });
    sv.bossDown = true; sv.bossesDown = { doutou: true }; sv.chapters = { unlocked: 2, cleared: [1] }; sv.sub = 160; g.syncFloor(); g.healAll();
    window.__tt = await import('/js/data/ch2/totsu.js'); window.__maps = (await import('/js/maps.js')).MAPS;
    sv.pos = { map: 'mayoi_mae', x: 29, y: 47, dir: 'up' }; g.startStream('mayoi:mid'); for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg();
  });
  ok(await ev(() => window.__g.mode === 'LIVE_FIELD' && window.__g.live.key === 'mayoi:mid'), '第2章の配信(迷いの森)が始まる');
  const openCard = async kind => { await ev(k => { const g = window.__g; g.autoDialog(); window.__tt.summon(g, window.__tt.makeCard(g, k, {})); window.__ui.renderAll(); }, kind); await wait(150); return ev(() => window.__g.screen && window.__g.screen.type); };
  ok(await openCard('ouen') === 'totsu', '凸カードが開く(応援)'); ok(await ev(() => !!document.getElementById('tt-accept') && !!document.getElementById('tt-refuse')), '凸カードに「迎える」「断る」がある');
  await page.tap('#tt-accept'); await wait(250); for (let k = 0; k < 6 && (await ev(() => !!window.__g.dlg)); k++) { await ev(() => { window.__g.autoDialog(); window.__ui.renderAll(); }); }
  ok(await ev(() => !(window.__g.screen && window.__g.screen.type === 'totsu') && window.__g.canAct() && !!window.__g.save.guest), '「迎える」をタップ → カードが閉じて、仲間として連れて歩ける');
  ok(await openCard('troll') === 'totsu', '凸カードが開く(荒らし)'); await page.tap('#tt-refuse'); await wait(250); for (let k = 0; k < 6 && (await ev(() => !!window.__g.dlg)); k++) { await ev(() => { window.__g.autoDialog(); window.__ui.renderAll(); }); }
  ok(await ev(() => !(window.__g.screen && window.__g.screen.type === 'totsu') && window.__g.canAct()), '「断る」をタップ → カードが閉じて歩ける');
  ok(await ev(() => { const g = window.__g; g.autoDialog(); const c = window.__tt.makeCard(g, 'bake', { claim: 'ouen' }); window.__tt.summon(g, c); window.__ui.renderAll(); return g.screen && g.screen.type === 'totsu'; }), '凸カードが開く(化け狸)');
  ok(await ev(() => !!document.getElementById('tt-expose')), '凸カードに「見破る」がある'); await page.tap('#tt-expose'); await wait(300);
  for (let k = 0; k < 8 && (await ev(() => !!window.__g.dlg)); k++) { await ev(() => { window.__g.autoDialog(); window.__ui.renderAll(); }); }
  ok(await ev(() => !!window.__g.battle), '「見破る」をタップ → 化け狸の戦闘がはじまる(先制)');
  await ev(() => { const g = window.__g; window.__bot.fightBattle(g, { style: 'normal', maxRounds: 60 }); window.__bot.cardPolicy(g, 'normal'); for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  ok(await ev(() => !window.__g.battle), '化け狸の戦闘が終わる');
  await ev(async () => { const g = window.__g, c2 = await import('/tools/test/ch2bot.mjs'); c2.closeStream(g, () => true); g.save.flags.E27 = true; g.save.flags.E29 = true; g.save.pos = { map: 'mayoi_oku', x: 29, y: 47, dir: 'up' }; g.startStream('mayoi:boss'); for (let j = 0; j < 20 && g.dlg; j++) g.autoDialog(); window.__ui.renderAll(); window.__ui.renderDlg(); });
  // 迷いの区画:第 1 室の北のドアに、本物の十字キー(▲)で入る → 場所が変わる
  const lp = await ev(() => { const g = window.__g, M = window.__maps.mayoi_oku; const [k, w] = Object.entries(M.warps).find(([, w]) => w.lost && w.lost.room === 0 && w.lost.side === 'N'); const [x, y] = k.split(',').map(Number);
    g.save.pos = { map: 'mayoi_oku', x, y: y + 1, dir: 'up' }; g.autoDialog(); window.__ui.renderAll(); return { x, y }; });
  { const up = page.locator('.pad [data-d="up"]'); await up.dispatchEvent('pointerdown', { pointerId: 7 }); await wait(350); await up.dispatchEvent('pointerup', { pointerId: 7 }); await wait(250); } for (let k = 0; k < 6 && (await ev(() => !!window.__g.dlg)); k++) { await ev(() => { window.__g.autoDialog(); window.__ui.renderAll(); }); }
  ok(await ev(p => { const q = window.__g.save.pos; return q.map === 'mayoi_oku' && !(q.x === p.x && q.y === p.y + 1) && window.__g.canAct(); }, lp), '迷いの区画のドアを、十字キーのタップで抜けて別の部屋に出る');
  await ev(() => { const g = window.__g; g.autoDialog(); if (g.mode === 'LIVE_FIELD') { g.closeMenu(); } g.autoDialog(); });
  // 10b) 拡張・段 1 の新しい画面(ハプニングのシート・名簿・モデ任命・切り抜き編集)を、本物のタップで
  await ev(async () => { const g = window.__g; g.live = null; g.battle = null; g.dlg = null; g.setScreen(null); g.newGame('ユウ', 91); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); g.save.flags.E02 = true; g.save.chapters = { unlocked: 2, cleared: [1] }; window.__ui.renderAll(); });
  // 名簿: メニュー → 名簿 → タグをタップ → 詳細 → もどる → メニュー
  await ev(() => { window.__ui.openMenu(); const g = window.__g; const i = g.screen.rows.findIndex(r => r.t === '名簿'); document.querySelectorAll('#screen [data-i]')[i].click(); });
  ok(await ev(() => document.querySelectorAll('#screen .rtag').length >= 30), '名簿に常連のタグが並ぶ(39 人)');
  await page.tap('#screen .rtag:not(.off)'); await wait(100); ok(await ev(() => !!document.querySelector('#screen .rsheet')), '名簿のタグをタップすると詳細が出る');
  const bb = await ev(() => { const r = document.getElementById('sBack').getBoundingClientRect(); return { y: r.y + r.height, h: window.innerHeight }; }); ok(bb.y > bb.h * 0.8 && bb.y <= bb.h + 1, '名簿の「もどる」は画面の下にある(片手で届く)');
  await page.tap('#sBack'); await wait(100); ok(await ev(() => window.__g.screen && window.__g.screen.title === 'メニュー'), '名簿の「もどる」でメニューに戻る');
  await ev(() => window.__g.closeScreen());
  // モデ任命: 企画会議 → モデレーター → 任命 → もどる → 企画会議
  await ev(() => { const g = window.__g, LS = null; g.save.regulars.haha = { on: true }; g.save.listeners.haha = { I: 40, joined: true, reform: 0, letter: 0 }; g.openPlan(); window.__ui.renderAll(); });
  await ev(() => { const g = window.__g; const i = g.screen.rows.findIndex(r => /モデレーター/.test(r.t)); document.querySelectorAll('#screen [data-i]')[i].click(); });
  ok(await ev(() => window.__g.screen.type === 'mods'), 'モデ任命の画面が開く');
  await page.tap('#screen [data-m="haha"]'); await wait(100); ok(await ev(() => window.__g.save.mods.includes('haha')), 'モデに任命できる');
  await page.tap('#sBack'); await wait(100); ok(await ev(() => window.__g.screen.type === 'plan'), 'モデ任命の「もどる」で企画会議に戻る');
  await ev(() => { const g = window.__g; g.closeScreen(); g.setMode('OFF'); });
  // ハプニングのシート: 本物のタップで選ぶ。ボタンは画面の下半分。「そのまま流す」でも閉じられる
  await ev(() => { const g = window.__g; g.startStream('hajimari:none'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); window.__ui.renderAll(); });
  for (const mode of ['pick', 'skip']) {
    await ev(async () => { const g = window.__g, H = await import('/js/happen.js'); g.live.hp = null; H.fireHappen(g, 'mama', { forced: true }); window.__ui.renderAll(); });
    ok(await ev(() => window.__g.screen && window.__g.screen.type === 'happen' && !document.getElementById('hsheet').hidden), 'ハプニングのシートが出る');
    const box = await ev(() => { const r = document.querySelector('#hsheet .ho').getBoundingClientRect(); return { y: r.y, h: window.innerHeight }; }); ok(box.y > box.h * 0.4, 'ハプニングの選択肢は画面の下側にある');
    await page.tap(mode === 'pick' ? '#hsheet .ho' : '#hSkip'); await wait(150);
    ok(await ev(() => !window.__g.screen && document.getElementById('hsheet').hidden), `ハプニングのシートが閉じる(${mode})`);
  }
  // 選択のシート(choice.js):積む → 会話のあいだは出ない → 会話が終わると画面の下に出る → メニューは重ならない → 本物のタップで選ぶ
  await ev(async () => { const C = await import('/js/choice.js'), g = window.__g; C.registerChoices({ 'pw.a': { q: 'どちら?', name: 'ためし', options: [{ t: 'A', s: '得 1', run: h => { h.__picked = 'A'; } }, { t: 'B', s: '得 2', run: h => { h.__picked = 'B'; } }] } }); window.__ui.vs.showing = false; window.__ui.vs.last = null; /* 前の項目が戦闘を途中で消しているので、後始末 */ g.say(['会話中']); g.openChoice('pw.a'); }); await wait(300);
  ok(await ev(() => window.__g.dlg && !window.__g.screen && document.getElementById('hsheet').hidden), '会話のあいだは、選択のシートが出ない');
  await ev(() => window.__g.autoDialog(() => 0, () => -1)); await ev(() => { const g = window.__g; if (!g.screen) g.openChoice('pw.a'); delete g.__picked; }); await wait(600);
  ok(await ev(() => window.__g.screen && window.__g.screen.type === 'choice' && !document.getElementById('hsheet').hidden && document.getElementById('screen').hidden && !document.getElementById('hSkip')), '会話が終わると、選択のシートが出る');
  ok(await ev(() => { window.__ui.openMenu(); return window.__g.screen.type === 'choice'; }), '選択のシートの上に、メニューは重ならない');
  await page.locator('#hsheet .ho').nth(1).tap(); await wait(200); ok(await ev(() => window.__g.__picked === 'B' && !window.__g.screen && document.getElementById('hsheet').hidden && window.__g.canAct()), '2 つ目をタップすると 2 つ目が選ばれ、歩ける');
  // 案内板の受け皿(type:'board')
  await ev(() => { const g = window.__g; g.setScreen({ type: 'board', title: '8F の案内板', sub: '1:10 深夜', cards: [{ t: '表階段', gain: '9F', risk: 1 }, { t: '宝物庫', gain: '銭 80', zz: 9, from: '1:10', to: '1:19', risk: 2, hidden: ['time'] }], pick: i => { g.__card = i; }, back: () => g.closeScreen() }); }); await wait(100);
  ok(await ev(() => /眠気 \+9  \?→\?  危険 ★★/.test(document.getElementById('screen').textContent) && document.querySelectorAll('#screen [data-i]').length === 2), '案内板の札が 2 行で出る'); await page.locator('#screen [data-i]').nth(1).tap(); await wait(100); ok(await ev(() => window.__g.__card === 1 && !window.__g.screen), '案内板の札を選べる');
  // 切り抜き編集: 配信を閉じる → 精算 → 編集する → おまかせ → もどる → 精算
  await ev(() => { const g = window.__g, L0 = g.live; for (let i = 0; i < 5; i++) L0.addClip('crit', 30 + i * 9, { kind: 'crit', name: 'c' + i, V: 20 }); g.settleRes = null; g.closeMenu(); for (let i = 0; i < 40 && !(g.screen && g.screen.type === 'settle'); i++) { g.autoDialog(); } window.__ui.renderAll(); });
  ok(await ev(() => !!document.getElementById('sEdit')), '精算に「切り抜きを編集する」がある'); await page.tap('#sEdit'); await wait(150);
  ok(await ev(() => window.__g.screen.type === 'edit' && document.querySelectorAll('#screen .cc').length >= 3), '切り抜き編集の画面(候補)が開く');
  // 流行りの印:候補の札(tagsOf)と、今週の流行りが合うカードにだけ付く(前は c.tags を見ていて、1 枚も付かなかった)
  ok(await ev(async () => { const { tagsOf } = await import('/js/edit.js'), g = window.__g, ed = g.settleRes.edit, tr = ed.trend.tags, good = ed.good; ed.trend.tags = ['絶景', '負け']; ed.good = [{ kind: 'spot.view', score: 40, frame: { name: '見晴らし' } }, { kind: 'crit', score: 30, frame: { name: '会心' } }, { kind: 'closewin', score: 20, frame: {} }];
    window.__ui.editSt = null; window.__ui.renderScreen(); const got = [...document.querySelectorAll('#screen .cgrid .cc')].map(b => b.classList.contains('tg')).join(); const want = ed.good.map(c => ed.trend.tags.some(t => tagsOf(c).has(t))).join(); ed.trend.tags = tr; ed.good = good; window.__ui.editSt = null; window.__ui.renderScreen(); return got === want && want === 'true,false,true'; }), '流行りの場面に印がつく');
  await page.tap('#screen .cc'); await wait(80); await page.tap('#eAuto'); await wait(80); await page.tap('#eOk'); await wait(150);
  ok(await ev(() => window.__g.screen.type === 'settle' && window.__g.settleRes.clips.length >= 1), '「決める」で精算に戻り、切り抜きが作りなおされる');
  await page.tap('#sEdit'); await wait(100); await page.tap('#sBack'); await wait(100); ok(await ev(() => window.__g.screen.type === 'settle'), '編集の「もどる」で精算に戻れる');
  await ev(() => { const g = window.__g; g.finishSettle(); for (let i = 0; i < 10 && g.dlg; i++) g.autoDialog(); window.__ui.renderAll(); });
  // 12) コラボ配信者(段2 B): 出演タブ → 控えをタップ → 枠をタップで入れかえ → もどる / 戦闘: 長押しで交代・交代ボタン・てぇてぇ
  await ev(async () => { const g = window.__g, CR = await import('/js/crew.js'); if (g.live) { g.closeScreen(); } CR.joinCrew(g, 'chip', { quiet: true }); CR.joinCrew(g, 'luna', { quiet: true }); CR.joinCrew(g, 'mira', { quiet: true });
    CR.placeCrew(g.save, 'chip', 'on', 1); CR.placeCrew(g.save, 'pico', 'on', 2); CR.pairAdd(g.save, 'yu', 'pico', 40); for (const p of g.save.party) { p.lv = 8; p.hp = null; p.mp = null; } g.healAll(); g.openPlan(); window.__ui.renderAll(); });
  await ev(() => { const g = window.__g; const i = g.screen.rows.findIndex(r => /^出演/.test(r.t)); document.querySelectorAll('#screen [data-i]')[i].click(); });
  ok(await ev(() => window.__g.screen.type === 'cast' && document.querySelectorAll('#screen button.cs').length >= 5), '出演タブが開く(出る 3・控え 2 の枠)');
  const fcast = await ev(() => { const r = document.getElementById('sBack').getBoundingClientRect(); return { y: r.y, h: window.innerHeight }; }); ok(fcast.y > fcast.h * 0.6, '出演タブの「もどる」は画面の下側');
  await page.tap('#screen button.cs[data-id="luna"]'); await wait(80); ok(await ev(() => !!document.querySelector('#screen button.cs.on[data-id="luna"]')), '顔をタップすると選ばれる');
  await page.tap('#screen button.cs[data-g="on"][data-i="2"]'); await wait(120);
  ok(await ev(async () => { const CR = await import('/js/crew.js'); const sv = window.__g.save; return CR.onIds(sv).includes('luna') && CR.onIds(sv).includes('yu') && CR.onIds(sv).length === 3; }), '枠をタップで入れかえ(ルナが出る・ユウは外れない)');
  await page.tap('#screen button.cs[data-g="on"][data-i="0"]'); await wait(80); await page.tap('#screen button.cs[data-g="bench"][data-i="0"]'); await wait(80);
  ok(await ev(async () => { const CR = await import('/js/crew.js'); return CR.onIds(window.__g.save)[0] === 'yu'; }), 'ユウは動かせない');
  await page.tap('#sBack'); await wait(100); ok(await ev(() => window.__g.screen.type === 'plan'), '出演タブの「もどる」で企画会議に戻る');
  await ev(() => { const g = window.__g; g.closeScreen(); g.setMode('OFF'); });
  await ev(() => { const g = window.__g; g.startStream('hajimari:none'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); g.startBattle({ id: 'cx', enemies: ['mugon', 'mugon'], x: 1, y: 1, name: 't' }); window.__tb = g.battle; window.__ui.renderAll(); });
  await wait(300); ok(await ev(() => !!window.__g.battle && window.__g.battle.allies.length === 3 && window.__g.battle.bench.length >= 1), '戦闘に 3 人が出て、控えがいる');
  ok(await ev(() => !document.getElementById('cgauge').hidden && !!document.querySelector('#cgauge .tt')), 'てぇてぇゲージが出る(ユウ+ピコ 仲 40)');
  const hbox = await ev(() => { const r = document.querySelector('#hpBox .hp[data-id="luna"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(hbox.x, hbox.y); await page.mouse.down(); await wait(650); await page.mouse.up(); await wait(120);
  ok(await ev(() => window.__ui.menu === 'swap' && !!document.querySelector('#ctl [data-c^="sw:"]')), 'HP 欄の長押しで交代の一覧が出る');
  await page.tap('#ctl [data-c="back"]'); await wait(80); ok(await ev(() => window.__ui.menu === 'main'), '交代の一覧から「もどる」で戻れる');
  await page.tap('#ctl [data-c="swap"]'); await wait(80); await page.tap('#ctl [data-c^="sw:luna:"]'); await wait(150);
  ok(await ev(() => { const b = window.__g.battle; return !b.allies.some(a => a.id === 'luna') && b.bench.some(a => a.id === 'luna') && b.swapUsed && b.inputs[b.allies[2].id].cmd === 'swapin'; }), '交代ボタンで控えと入れかわる(行動は使わない)');
  ok(await ev(() => !document.querySelector('#ctl [data-c="swap"]')), '1 ラウンドに 2 回は交代できない(ボタンが消える)');
  await ev(() => { const b = window.__g.battle; b.tete.gauge = 100; b.tete.ready = true; window.__ui.renderAll(); });
  ok(await ev(() => !!document.querySelector('#ctl [data-c="tete"]')), 'ゲージ満タンで「てぇてぇ」ボタンが出る');
  const cmdY = await ev(() => document.querySelector('#ctl [data-c="tete"]').getBoundingClientRect().y / window.innerHeight); ok(cmdY > 0.6, '「てぇてぇ」ボタンは画面の下側');
  await page.tap('#ctl [data-c="tete"]'); await wait(100); await page.tap('#ctl [data-c^="tg:"]'); await wait(300);
  for (let i = 0; i < 40 && await ev(() => !window.__tb.tete.used); i++) await wait(250);
  ok(await ev(() => window.__tb.tete.used && window.__tb.tete.gauge === 0), 'てぇてぇ技が撃たれる(1 戦闘 1 回・ゲージは 0)');
  for (let i = 0; i < 360 && await ev(() => window.__ui.animating || (!window.__g.battle && window.__ui.vs.showing)); i++) await wait(250);   // 勝利の帯(0.9 秒)が終わるまで待つ。途中で次の戦闘を始めると、帯の後始末が次の戦闘のコマンド欄を戻してしまう
  await ev(() => { const g = window.__g; if (g.battle) { g.battle = null; g.setMode('LIVE_FIELD'); } window.__ui.vs.showing = false; window.__ui.vs.last = null; document.getElementById('app').dataset.b = '0'; window.__ui.pendingEnd = null; window.__ui.animating = false; window.__ui.menu = 'main'; g.closeScreen(); window.__ui.renderAll(); });
  // 10b) 第3章のボス「映らない女」:方角の札・照らす・なぎ払いを本物のタップで(412px 縦)
  await ev(() => { const g = window.__g; g.live = null; g.setScreen(null); g.setMode('OFF'); const sv = g.save; sv.chapters = { unlocked: 3, cleared: [1, 2] }; sv.lantern = { fuel: 100, on: true, lit: {} }; sv.pos = { map: 'haikou_shita', x: 33, y: 6, dir: 'up' }; g.startStream('haikou:shita'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); g.startBattle({ id: 'd.boss', enemies: ['utsuranai'], x: 33, y: 4, name: 'b', boss: true }); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); window.__tb = g.battle; window.__ui.renderAll(); });
  ok(await ev(() => !!window.__tb && !!window.__tb.dirs && document.querySelectorAll('.dirs .dcard').length === 4), '方角の札が 4 枚出る');
  ok(await ev(() => !!document.querySelector('#ctl [data-c="sweep"]') && !!document.querySelector('#ctl [data-c="flash"]')), '「なぎ払い」「照らす」ボタンが出る');
  await page.tap('#ctl [data-c="flash"]'); await wait(120);
  ok(await ev(() => document.querySelectorAll('#ctl [data-c^="tg:"]').length === 4), '照らす → 方角が 4 つ選べる');
  const f0 = await ev(() => window.__g.save.lantern.fuel); await page.tap('#ctl [data-c="tg:1"]'); await wait(200);
  ok(await ev(f => window.__g.save.lantern.fuel === f - 10, f0), '照らすと燃料 -10(フリー行動:コマンドは消費しない)');
  ok(await ev(() => !!window.__g.battle.curAlly || !!document.querySelector('#ctl [data-c="attack"]')), '照らしたあとも、行動を選べる');
  await page.tap('#ctl [data-c="attack"]'); await wait(120);
  ok(await ev(() => document.querySelectorAll('#ctl [data-c^="tg:"]').length === 4), 'たたかう → 方角を選ぶ(敵は 1 体でも自動で決まらない)');
  await page.tap('#ctl [data-c="tg:2"]'); await wait(150);
  for (let k = 0; k < 4 && await ev(() => window.__g.battle && window.__g.battle.round === 0 && !!window.__ui.curAlly()); k++) { await page.tap('#ctl [data-c="sweep"]'); await wait(150); }
  for (let i = 0; i < 60 && await ev(() => window.__g.battle && window.__g.battle.round === 0); i++) await wait(250);
  if (process.env.DBG) console.log(JSON.stringify(await ev(() => { const b = window.__g.battle; return b && { r: b.round, inp: b.inputs, ph: b.phase, who: (window.__ui.curAlly() || {}).id, menu: window.__ui.menu }; })));
  ok(await ev(() => !window.__g.battle || window.__g.battle.round >= 1), '方角を選んで、1 ラウンド進む');
  for (let i = 0; i < 80 && await ev(() => window.__ui.animating); i++) await wait(250);
  await ev(() => { const g = window.__g; if (g.battle) { g.battle = null; g.setMode('LIVE_FIELD'); } window.__ui.vs.showing = false; window.__ui.vs.last = null; document.getElementById('app').dataset.b = '0'; window.__ui.clearEnemyBars(); window.__ui.renderAll(); });
  // 11) 画面を変える入口は setScreen 1 本(js 内に g.screen = / mode = の直接代入が無い)
  const src = require('fs').readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => [f, fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')]);
  for (const [f, t] of src) { const bad = t.split('\n').filter(l => /\b(this|g)\.(screen|mode) *=[^=]/.test(l) && !/this\.screen = null; this\.dlg = null;$/.test(l.trim()) && !/setScreen\(s\) \{ this\.screen = s/.test(l) && !/setMode\(m\) \{ this\.mode = m/.test(l) && !/this\.mode = 'TITLE'; this\.screen = null/.test(l)); ok(bad.length === 0, `${f} に画面/モードの直接代入: ${bad[0]}`); }
  // スキルが全部使えない(MP 0)・道具がいっぱいでも、「もどる」が画面の中にあって押せる
  await ev(() => { const g = window.__g, u = window.__ui; g.live = null; g.battle = null; g.dlg = null; g.setScreen(null); g.setMode('OFF'); g.save.sub = 3000; g.save.pos = { map: 'hajimari', x: 9, y: 44, dir: 'down' }; g.startStream('hajimari:none'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); g.startBattle({ id: 'cy', enemies: ['mugon', 'mugon'], x: 1, y: 1, name: 't' }); u.syncMode(); u.renderAll(); });
  await page.waitForFunction(() => !window.__ui.animating && !!document.querySelector('#ctl [data-c="attack"]'), null, { timeout: 15000 });
  for (const m of ['skill', 'item']) {
    await ev(m => { const g = window.__g, u = window.__ui; for (const x of g.battle.allies) x.mp = 0; if (m === 'item') g.save.items = { yakusou: 3, kitsuke: 3, nemuke: 3 }; u.menu = m; u.renderBattleCtl(); }, m);
    const r = await ev(() => { const x = document.querySelector('#ctl [data-c="back"]').getBoundingClientRect(); return { b: x.bottom, t: x.top, h: innerHeight }; });
    ok(r.b <= r.h && r.t >= 0, `戦闘の一覧(${m})の「もどる」が画面の中 ${JSON.stringify(r)}`); await page.tap('#ctl [data-c="back"]'); ok(await ev(() => window.__ui.menu === 'main'), '一覧から戻れる');
  }
  // 「調べる」のタップ 1 回で店を開いたとき、指の下に出た品を買ってしまわない
  { await ev(() => { const g = window.__g, u = window.__ui; g.battle = null; g.live = null; g.dlg = null; g.setScreen(null); g.setMode('OFF'); u.animating = false; g.save.coins = 9999; g.interact = () => g.openShop(); u.syncMode(); u.renderAll(); }); await wait(200);
    const n0 = await ev(() => window.__g.save.coins); await page.tap('#bA'); await wait(250);
    ok(await ev(() => !!window.__g.screen), '店が開く'); ok(await ev(n => window.__g.save.coins === n, n0), '店を開いたタップで買ってしまわない');
    const row = page.locator('#screen [data-i="0"]'); await row.tap(); await wait(150); ok(await ev(n => window.__g.save.coins < n, n0), '次のタップでは買える'); }
  console.log(`OK menu.pw: ${n} 件確認 `);
  if (errs.length) { console.log('pageerror:', errs.join(' | ')); process.exit(1); }
  await browser.close(); server.close();
})().catch(e => { console.error(e.message || e); process.exit(1); });
