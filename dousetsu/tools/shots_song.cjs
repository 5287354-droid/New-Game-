/* 歌枠の連続撮影(Pixel 7): node tools/shots_song.cjs → tools/shots/song_*.png。輪が縮む → 当たる → 次の輪、を続けて撮る */
const path = require('path'), fs = require('fs'); const { open, OUT } = require('./test/songpage.cjs');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { page, ev, errs, close, setup, battle, autotap } = await open(); const shot = async n => { await page.screenshot({ path: path.join(OUT, `song_${n}.png`) }); console.log('shot', n, new Date().toISOString()); };
  await setup();
  await ev(() => { const g = window.__g; g.planType = { id: 'song' }; g.openPlan(); window.__ui.renderAll(); }); await wait(300); await shot('plan');
  await ev(() => { window.__g.openTypePick(); window.__ui.renderAll(); }); await wait(200); await page.evaluate(() => { const e = document.getElementById('screen'); e.scrollTop = e.scrollHeight; }); await shot('type');
  await ev(() => { const g = window.__g; g.closeScreen(); g.setMode('OFF'); g.planType = { id: 'song' }; g.startStream('yofuke:street'); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); });
  await battle(['madoromi', 'yuga']); await wait(1700); await shot('cmd');
  await autotap([0, 120, 0, 5, -5, 10, 0, 400, 0]);
  const round = () => ev(() => { const g = window.__g, b = g.battle; b.lastInputs = Object.fromEntries(b.alive('ally').map((x, i) => [x.id, x.id === 'luna' ? { cmd: 'skill', skill: x.skills[0], target: b.firstAlive() } : { cmd: 'attack', target: b.enemies[i % 2] && b.enemies[i % 2].alive ? b.enemies[i % 2].idx : b.firstAlive() }])); window.__ui.onCmd('repeat', window.__ui.curAlly()); });
  await round(); const T0 = Date.now(); for (let i = 0; i < 24; i++) { await shot('seq_' + String(i).padStart(2, '0')); await wait(30); }
  await page.waitForFunction(() => !window.__ui.animating); console.log('1 ラウンド', Date.now() - T0, 'ms'); await autotap([0]); await round(); await page.waitForFunction(() => !window.__ui.animating); round(); await page.waitForFunction(() => /サビ/.test(document.getElementById('banner').textContent) && document.getElementById('banner').style.display === 'block', null, { timeout: 15000 }).catch(() => console.log('サビ なし')); await shot('sabi');
  await page.waitForFunction(() => !window.__ui.animating); await shot('after');
  await ev(() => { const g = window.__g; g.battle = null; window.__ui.vs.showing = false; g.setMode('LIVE_FIELD'); g.save.pos = { map: 'yofuke', x: 22, y: 28, dir: 'up' }; window.__ui.renderAll(); }); await wait(500); await shot('town');
  await ev(() => { window.__g.interact(); window.__ui.renderAll(); }); await wait(200); await shot('karaoke');
  await autotap([0, 8, 0, 0, 5, 0, 120]); await ev(() => window.__g.screen.rows.find(r => /1 曲/.test(r.t)).cb()); await wait(4200); await shot('solo'); await page.waitForFunction(() => window.__g.dlg); await wait(200); await shot('solo_end');
  await ev(() => { const g = window.__g; for (let i = 0; i < 9 && g.dlg; i++) g.autoDialog(); window.__ui.settingsScreen(); }); await wait(200); await shot('settings');
  await autotap([99999]); await page.tap('[data-s="songlag"]'); await wait(200); await shot('lag'); await page.tap('#lagTap'); await wait(900); await shot('lag_tap'); await page.waitForFunction(() => !window.__ui.lagOn);
  await ev(() => { const g = window.__g; g.live = null; g.closeScreen(); g.setMode('OFF'); g.save.ch5.song.unlocked = 0; g._planStart = 0; g.startStream('tou:yoi'); }); await wait(300);
  await ev(async () => { const g = window.__g; for (let i = 0; i < 9 && (g.dlg || g.screen); i++) { g.autoDialog(); if (g.screen) g.closeScreen(); } const { goFloor } = await import('./js/data/ch5/flow.js'); goFloor(g, 7); const M = g.M(); for (let i = 0; i < 9 && g.dlg; i++) g.autoDialog(); g.save.pos = { map: M.id, x: M.up.x, y: M.up.y + 1, dir: 'up' }; g.walk('up'); window.__ui.renderAll(); }); await wait(300); await shot('board');
  await ev(() => { const g = window.__g; g.screen.rows.find(r => /歌の階/.test(r.t)).cb(); window.__ui.renderAll(); window.__ui.renderDlg(); }); await wait(500); await shot('uta');
  await ev(async () => { const g = window.__g; for (let i = 0; i < 9 && g.dlg; i++) g.autoDialog(); const { announce } = await import('./js/data/ch5/rules.js'); const { goFloor } = await import('./js/data/ch5/flow.js'); goFloor(g, 34); for (let i = 0; i < 9 && g.dlg; i++) g.autoDialog(); announce(g, 'コメントが逆再生', 34); window.__ui.renderAll(); window.__ui.renderDlg(); }); await wait(400); await shot('rule');
  await ev(() => { window.__g.advance(0); window.__ui.renderAll(); window.__ui.renderDlg(); }); await wait(6000); await shot('rule_rev');
  await ev(async () => { const g = window.__g, { breakRule } = await import('./js/data/ch5/rules.js'); breakRule(g); window.__ui.renderAll(); }); await wait(300); await shot('rule_break');
  // ボス戦の輪・おまかせ・精算
  await ev(() => { const g = window.__g; g.battle = null; g.live = null; g.setScreen(null); g.dlg = null; g.setMode('OFF'); g.save.ch5.song.unlocked = 1; g.planType = { id: 'song' }; g.startStream('yofuke:street'); for (let i = 0; i < 20 && (g.dlg || g.screen); i++) { g.autoDialog(); if (g.screen) g.closeScreen(); } g.startBattle({ id: 'kb', x: 1, y: 1, enemies: ['kanrinin'], boss: true, name: 'b' }); for (let i = 0; i < 20 && g.dlg; i++) g.autoDialog(); window.__ui.renderAll(); }); await wait(900);
  await autotap([0]); await round(); await page.waitForFunction(() => window.__ui._ring); await wait(250); await shot('boss'); await page.waitForFunction(() => !window.__ui.animating);
  await ev(() => { window.__ui.settings.songAuto = true; window.__ui.renderAll(); }); await round(); await page.waitForFunction(() => window.__ui._ring); await wait(300); await shot('auto'); await page.waitForFunction(() => !window.__ui.animating);
  await ev(() => { const g = window.__g; g.battle = null; window.__ui.vs.showing = false; g.setScreen(null); g.dlg = null; g.doSettle('cut'); window.__ui.renderAll(); }); await wait(1500); await shot('settle');
  console.log(await ev(() => JSON.stringify([window.__log, window.__g.live && window.__g.live.song])));
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); await close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
void fs;
