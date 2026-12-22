/* 歌枠の画面の検査(Pixel 7): 縮む輪・下 35% のどこでも・判定・連続とサビ・おまかせ・端末の遅れ・テンポ・カラオケ・掟の表示。node tools/test/song.pw.cjs
   押す瞬間は、ページの中のタイマーで合わせる(外からの操作のおくれを、判定のずれと取り違えないため) */
try { require('playwright'); } catch (e) { console.log('SKIP song.pw (playwright なし)'); process.exit(0); }
const { open } = require('./songpage.cjs'); const wait = ms => new Promise(r => setTimeout(r, ms)); const fail = [], ok = (c, m) => { if (!c) fail.push(m); };
(async () => {
  const { page, ev, errs, close, setup, battle, autotap } = await open(); await setup();
  const start = (type, key = 'yofuke:street') => ev(([type, key]) => { const g = window.__g; if (g.live) { g.battle = null; g.live = null; window.__ui.pendingEnd = null; } g.setScreen(null); g.setMode('OFF'); g.planType = type; g.startStream(key); for (let i = 0; i < 40 && (g.dlg || g.screen); i++) { g.autoDialog(); if (g.screen) g.closeScreen(); } window.__ui.renderAll(); }, [type, key]);
  const round = () => ev(() => { const g = window.__g, b = g.battle; b.lastInputs = Object.fromEntries(b.alive('ally').map(a => [a.id, { cmd: 'attack', target: 0 }])); window.__ui.onCmd('repeat', window.__ui.curAlly()); });
  const idle = () => page.waitForFunction(() => !window.__ui.animating && !window.__ui.lagOn);
  const tally = () => ev(() => { const s = window.__g.live.song; return s && { n: s.n, p: s.perfect, g: s.good, m: s.miss, max: s.max, ch: s.chorus }; });
  const timed = async f => { const t = Date.now(); await f(); await idle(); return Date.now() - t; };
  // 企画会議:型の一覧に「歌枠」。選ぶと、塔の企画は「耐久+歌枠」
  const plan = await ev(() => { const g = window.__g; g.openPlan(); g.openTypePick(); const r = g.screen.rows.find(r => /歌枠/.test(r.t)); if (!r) return null; r.cb(); const out = g.screen.rows.map(r => r.t + ' ' + r.s); g.closeScreen(); return out; });
  ok(plan && plan.some(x => /【歌枠】/.test(x)) && plan.some(x => /塔の宵の部.*【耐久\+歌枠】/.test(x)), '企画会議で歌枠を選べない');
  // ふつうの配信では輪が出ない。1 ラウンドの長さを覚えておく
  await start({ id: 'normal' }); await battle(['madoromi']); await wait(300); const normal = await timed(round); ok(await ev(() => document.getElementById('song').hidden && !window.__g.live.song), 'ふつうの配信で輪が出た');
  // 完璧・良・外し(遅い)・外し(たたかない)・早すぎる連打は数えない
  await start({ id: 'song' }); await battle(['madoromi']); await wait(1200);
  const snd = await ev(() => { const s = window.__snd; return { ctx: s.ctx && s.ctx.state, trk: s.trk && s.trk.name, b: s.trk ? s.nextBeat(500) : null }; }); ok(snd.ctx === 'running' && /Good Time/.test(snd.trk || '') && snd.b && snd.b.synced, '歌枠の曲の拍に合っていない ' + JSON.stringify(snd));
  const zone = await ev(() => { window.__zone = null; const t = setInterval(() => { const e = document.getElementById('song'); if (!e.hidden && window.__ui._ring) { clearInterval(t); const r = e.getBoundingClientRect(), a = document.getElementById('app').getBoundingClientRect(); const hit = [[0.02, 0.655], [0.98, 0.655], [0.5, 0.8], [0.02, 0.99], [0.98, 0.99]].map(([x, y]) => { const q = document.elementFromPoint(a.left + a.width * x, a.top + a.height * y); return !!(q && q.closest('#song')); }); window.__zone = { top: (r.top - a.top) / a.height, bottom: (r.bottom - a.top) / a.height, w: r.width / a.width, hit, over: document.documentElement.scrollWidth > innerWidth }; } }, 5); });
  void zone; await autotap([0, 125, 230]); const songMs = await timed(round); const z = await ev(() => window.__zone), log = await ev(() => window.__log);
  ok(z && Math.abs(z.top - 0.65) < 0.02 && z.bottom > 0.99 && z.w > 0.99 && z.hit.every(Boolean) && !z.over, 'たたける所が下 35% でない ' + JSON.stringify(z));
  let t = await tally(); ok(t && t.p === 1 && t.g === 1 && t.m === 1, '完璧・良・外しの判定 ' + JSON.stringify([t, log]));
  ok(songMs < normal * 1.2 + 400, `歌枠でテンポが落ちた(ふつう ${normal}ms / 歌枠 ${songMs}ms)`); ok(log.every(l => l.wait < 1400), '輪を待つ時間が長い ' + JSON.stringify(log));
  await autotap([99999]); await round(); await page.waitForFunction(() => window.__ui._ring); await ev(() => { for (let i = 0; i < 4; i++) document.getElementById('song').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }); await idle();
  t = await tally(); ok(t.n === 6 && t.m === 4, 'たたかない輪は「外し」・早すぎる連打は無視 ' + JSON.stringify(t));
  // 完璧を続けるとサビ → 弾幕 1 回。連続の数と点が画面に出る
  await autotap([0, 8, -8]); await ev(() => { window.__sabi = 0; const u = window.__ui, f = u.banner.bind(u); u.banner = (a, b) => { if (a === 'サビ!') window.__sabi++; return f(a, b); }; window.__dan = 0; const h = u.blogAdd.bind(u); u.blogAdd = (s, k) => { if (/弾幕/.test(s)) window.__dan++; return h(s, k); }; });
  await round(); await idle(); const mid = await ev(() => [document.getElementById('sgcombo').textContent, document.querySelectorAll('#sgdots .on').length]); await round(); await idle(); const heat = await ev(() => window.__g.live.heat);
  const sb = await ev(() => [window.__sabi, window.__dan]); ok(mid[0] === '3' && mid[1] === 3, '連続の表示 ' + mid); ok(sb[0] === 1 && sb[1] >= 1, 'サビと弾幕 ' + sb); ok(heat > 0, '完璧で熱量が上がらない');
  // 本物の指:下 35% の 4 すみをタップすると、どこでも輪が終わる / キーボードの z
  await autotap([99999]); await ev(() => { const g = window.__g; g.battle.enemies.forEach(e => { e.hp = e.maxHp; }); }); await round(); const vp = page.viewportSize();
  for (const [x, y] of [[0.03, 0.67], [0.97, 0.98], [0.5, 0.82]]) { await page.waitForFunction(() => window.__ui._ring && performance.now() > window.__ui._ring.at() - 200); const id0 = (await tally()).n; await page.touchscreen.tap(vp.width * x, vp.height * y); await page.waitForFunction(n => !window.__ui._ring || window.__g.live.song.n > n, id0); }
  await idle(); const n1 = (await tally()).n; await round(); await page.waitForFunction(() => window.__ui._ring && performance.now() > window.__ui._ring.at() - 200); await page.keyboard.press('z'); await page.waitForFunction(n => window.__g.live.song.n > n, n1); await idle();
  // 勝利の表示(0.9 秒)のあいだに次の戦闘が始まっても、選びかけのコマンドが消えない
  await autotap([0]); await ev(() => { window.__g.battle.enemies.forEach(e => { e.hp = 1; }); }); await round(); await page.waitForFunction(() => !window.__ui.animating);
  if (await ev(() => !window.__g.battle)) { await battle(['madoromi', 'madoromi']); await ev(() => { window.__ui.menu = 'main'; window.__ui.renderAll(); window.__ui.onCmd('attack', window.__ui.curAlly()); }); await wait(1300); ok(await ev(() => window.__ui.menu === 'target' && !!document.querySelector('#ctl [data-c^="tg:"]') && window.__ui.vs.showing), '前の戦闘の後始末が、次の戦闘の選びかけを消した'); await ev(() => window.__ui.onCmd('back')); }
  else ok(false, '1 ラウンドで勝てず、連戦の検査ができていない');
  // おまかせ:たたかなくても「良」 / はやい設定でも動く
  const g0 = (await tally()).g; await ev(() => { window.__ui.settings.songAuto = true; window.__ui.settings.bspeed = 'fast'; }); const fastMs = await timed(round); ok((await tally()).g === g0 + 3, 'おまかせで「良」にならない'); ok(fastMs < songMs, `はやい設定が速くない ${fastMs}/${songMs}`);
  await ev(() => { window.__ui.settings.songAuto = false; window.__ui.settings.bspeed = 'normal'; });
  // 端末の遅れ:+100 にすると、100ms 遅くたたいて完璧。調整の画面(8 回たたく)が、ずれの真ん中を覚える
  await autotap([0]); const p0 = (await tally()).p; await ev(() => { window.__ui.settings.songLag = 100; }); await round(); await idle(); ok((await tally()).p === p0 + 3, '端末の遅れが判定に効かない');
  await ev(() => { window.__g.battle = null; window.__g.setMode('LIVE_FIELD'); window.__ui.vs.showing = false; window.__ui.settingsScreen(); }); await page.tap('[data-s="songlag"]'); await autotap([45, 60, 50, 55]); await page.tap('#lagTap'); await wait(300); await idle();
  const lag = await ev(() => window.__g.store.meta().settings.songLag); ok(lag >= 45 && lag <= 62, '調整の結果 ' + lag); const btn = await ev(() => [...document.querySelectorAll('#screen button')].map(b => b.getBoundingClientRect()).map(r => [r.height, r.right])); ok(btn.length === 5 && btn.every(([h, r]) => h >= 44 && r <= 412), '調整の画面のボタン ' + JSON.stringify(btn));
  await ev(() => { window.__ui.settings.songLag = 0; window.__g.closeScreen(); window.__ui.renderAll(); });
  // カラオケの機械(夜更の町):1 曲 16 拍 → 同接・祈り銭。2 回目は練習
  await autotap([0, 5, 130]); const c0 = await ev(() => { const g = window.__g; g.live.heat = 0; g.cur().hooks.thing(g, { type: 'karaoke', id: 'yf.karaoke' }); const c = g.live.coinsIn; g.screen.rows.find(r => /1 曲/.test(r.t)).cb(); return c; }); await wait(300); await idle();
  const solo = await ev(() => ({ dlg: window.__g.dlg && window.__g.dlg.lines.map(l => l.t).join('/'), coins: window.__g.live.coinsIn, done: window.__g.live.soloDone })); ok(/完璧 1\d/.test(solo.dlg || '') && solo.coins > c0 && solo.done['yf.karaoke'], '1 曲 ' + JSON.stringify(solo));
  // 塔:掟の札
  await ev(async () => { const g = window.__g; for (let i = 0; i < 9 && g.dlg; i++) g.autoDialog(); }); await start({ id: 'song' }, 'tou:yoi');
  const rule = await ev(async () => { const g = window.__g, R = await import('./js/data/ch5/rules.js'); R.announce(g, '逃げられない', g._tower.floor); const ask = g.dlg && g.dlg.choices.length; g.autoDialog(); window.__ui.renderModbar(true); const a = document.getElementById('tybar'); return { ask, text: a.textContent, over: a.scrollWidth > a.clientWidth + 1, type: g.live.type }; });
  ok(rule.ask === 2 && /掟:逃げられない/.test(rule.text) && !rule.over && rule.type.song, '掟の札 ' + JSON.stringify(rule));
  if (errs.length) fail.push('pageerror: ' + errs.join(' | '));
  await close(); if (fail.length) { console.log('NG', fail.length); fail.forEach(f => console.log(' -', f)); process.exit(1); } console.log(`OK song.pw: 輪・判定・サビ・おまかせ・調整・カラオケ・掟(1 ラウンド ふつう ${normal}ms / 歌枠 ${songMs}ms / はやい ${fastMs}ms)`);
})().catch(e => { console.error(e); if (fail.length) console.log(fail.join('\n')); process.exit(1); });
