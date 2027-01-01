// 金魚夜行: 起動、画面の行き来、毎フレーム。
// URL: ?seed= ?venue=n(その場から) ?auto=1(自動で遊ぶ) ?fast=k(速さ) ?mute=1 ?quality=high|mid|low
import { createGame } from './core/game.js';
import { load, store, defaultSave, unlockedSets, KEY } from './core/save.js';
import { startVenue } from './core/night.js';
import { VENUES } from './core/venues.js';
import { makeBot } from './core/bot.js';
import { T as CORE } from './core/tuning.js';
import { THEMES } from './gfx/themes.js';
import { createStage } from './gfx/stage.js';
import { createAudio } from './audio/audio.js';
import { createBridge, makeModel } from './bridge.js';
import { createPortrait } from './ui/portrait.js';
import { createPlay } from './ui/play.js';
import { titleScreen, seatScreen, pauseScreen, settingsScreen, resultScreen, bestOf } from './ui/screens.js';
import { zukanScreen, hachiScreen } from './ui/collection.js';
import { yataiScreen } from './ui/yatai.js';
import { kifuStage } from './core/shop.js';
import { el, fuda, paper, bindAudio, loadSheet } from './ui/dom.js';
import { createAutoQuality } from './ui/quality.js';
import { loadPrefs, savePrefs, clearPrefs } from './ui/prefs.js';
import { T } from './ui/text.js';

const q = new URLSearchParams(location.search);
const opt = {
  seed: q.has('seed') ? Number(q.get('seed')) | 0 : null,
  venue: q.has('venue') ? Math.max(0, Math.min(VENUES.length - 1, Number(q.get('venue')) | 0)) : null,
  auto: q.get('auto') === '1',
  fast: Math.max(0.1, Math.min(50, Number(q.get('fast')) || 1)),
  mute: q.get('mute') === '1',
  quality: ['high', 'mid', 'low'].includes(q.get('quality')) ? q.get('quality') : null,
};
const canvas = document.getElementById('game');
const ui = document.getElementById('ui');
const theme = THEMES.yomise;
let memoryOnly = false;
const storage = (() => { try { localStorage.getItem(KEY); return localStorage; } catch { memoryOnly = true; const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; } })();

const loading = document.getElementById('loading');
const nextFrame = () => new Promise((ok) => { requestAnimationFrame(() => ok()); setTimeout(ok, 100); });
function fatal(msg) {
  loading?.remove();
  ui.replaceChildren(el('div', { class: 'screen fatal dim' }, paper('board', el('div', { class: 'sheet-body' }, el('p', {}, msg), fuda(T.reload, () => location.reload(), 'main')))));
}

async function boot() {
  await nextFrame(); await nextFrame();      // 「支度中」を先に出す
  let stage, portrait;
  const sheet = loadSheet();                 // 小さな絵の一覧は、はじめに取っておく
  performance.mark('boot');
  try { stage = createStage(canvas, theme, { width: innerWidth, height: innerHeight, quality: opt.quality ?? 'high' }); }
  catch (e) { console.warn(e); fatal(T.glNone); return; }

  const audio = createAudio({ base: new URL('..', import.meta.url).href });
  bindAudio(audio);
  const app = {
    opt, canvas, stage, audio, theme,
    get portrait() { return portrait ??= createPortrait(theme); },   // 図鑑の 1 枚の 3D。要る時まで作らない
    save: load(storage), prefs: loadPrefs(),
    game: null, screen: '', node: null,
  };
  const bridge = createBridge(stage, theme);
  // 書き残せなかった時は番付で一言ことわる
  const write = (save) => { const ok = store(storage, save) && !memoryOnly; app.saveFailed = !ok; return ok; };
  app.persist = () => write(app.save);
  // 裏に回る・閉じられる時。夜の途中なら、そこで終わったとした写しを書いておく(手元の記録は変えないので二重にならない)
  function saveAside() {
    const s = app.game?.state;
    if (!s) return;
    if (s.over) { app.persist(); return; }
    const snap = structuredClone(app.save);
    if (app.game.debug.stats.scoops > 0) {       // 芯と同じ: 1 回もすくわない夜は数えない
      snap.bank += s.coins; snap.bankTotal += s.coins; snap.nights++; snap.best = Math.max(snap.best, s.coins);
    }
    snap.seats[s.seat].moon = s.moon % CORE.moon.need;
    write(snap);
  }

  // 画面が替わった直後は、連打を受け付けない
  let lockUntil = 0, eat = false;
  app.lock = (ms = 350) => {
    const set = () => { lockUntil = Math.max(lockUntil, performance.now() + ms); };
    set(); requestAnimationFrame(set);
  };
  app.locked = () => performance.now() < lockUntil;
  app.savePrefs = () => savePrefs(app.prefs);
  // 寄進の段は、通り・水槽のまわり・囃子に出る
  const townUp = () => { const n = kifuStage(app.save); stage.setKifu?.(n); audio.setKifu?.(n); };
  app.applySound = () => { audio.setVolume(app.prefs.volume); audio.setMuted(opt.mute || !app.save.settings.sound); };

  // ---- 画質 ----
  const quality = createAutoQuality((name) => stage.setQuality?.(name), { phone: matchMedia('(pointer: coarse)').matches });
  const autoOn = () => !opt.quality && app.prefs.quality === 'auto';
  app.applyQuality = () => quality.set(opt.quality ?? (app.prefs.quality === 'auto' ? quality.initial : app.prefs.quality));
  app.quality = quality;

  // ---- 後ろで泳いでいる水槽(はじめと席えらび) ----
  let attract = null, attractT = 0;
  function startAttract() {
    app.game = null;
    stopShowcase();
    bridge.reset();
    stage.curtain?.(0); stage.setWarn?.(0);
    attract = createGame({ seed: opt.seed ?? (Date.now() % 100000), save: structuredClone(app.save), venueSet: unlockedSets(app.save).includes(app.prefs.set) ? app.prefs.set : 'natsu' });
    attractT = 0;
    townUp();
    for (let i = 0; i < 60 * 3; i++) attract.step(1 / 60);
    attract.drainEvents();
    audio.setVenueSet(attract.state.venueSet);
    audio.setScene('title');
  }

  app.previewSet = () => { if (attract) startAttract(); };

  // ---- 番付の、今夜いちばん ----
  let showcase = null, showT = 0;
  function stopShowcase() { if (showcase) { stage.removeCreature(showcase); showcase.dispose(); showcase = null; } }

  // ---- 画面 ----
  const play = createPlay(app);
  app.play = play;
  // 支度の途中で夜や鉢を始めた人は、残りの分だけ提灯を見せて待ってもらう
  let waiting = null;
  const expose = () => { window.__kingyo ??= { game: null, stage, app }; };
  const whenReady = (go, town) => {
    if ((town ? stage.warmedYatai : stage.warmed) !== false) return go();
    const first = !waiting;
    waiting = go;
    if (!first) return;
    loading.classList.remove('done', 'under');
    if (!loading.isConnected) document.body.prepend(loading);
    (town ? stage.warmYatai(true) : stage.warmRest(true)).then(() => { const f = waiting; waiting = null; expose(); loading.classList.add('done'); setTimeout(() => loading.remove(), 500); f(); });
  };
  app.show = (name, args) => {
    if (name === 'hachi' && stage.warmed === false) return whenReady(() => app.show(name, args));
    if (name === 'yatai' && stage.warmedYatai === false) return whenReady(() => app.show(name, args), true);
    stage.holdWarm?.(name === 'play');
    app.node?.destroy?.();
    // 屋台通りを出る時は、舞台を水槽に戻す
    if (app.screen === 'yatai' && name !== 'yatai') stage.setVenue?.('yoi', { instant: true });
    app.screen = name;
    stage.setTrimBox?.(null);
    townUp();
    document.body.classList.toggle('kifu', stage.kifu > 0);
    document.body.dataset.set = name === 'play' || name === 'result' ? app.nightSet ?? app.prefs.set : app.prefs.set;   // 昼の札の色
    let node;
    if (name === 'hachi') { attract = null; stopShowcase(); bridge.dispose(); stage.poi.set({ visible: false }); stage.setVenue?.('hachi', { instant: true }); stage.setLanterns?.(5); audio.setKazari(app.save.kazari); audio.setScene('hachi'); }
    if (name === 'yatai') { attract = null; stopShowcase(); bridge.dispose(); stage.poi.set({ visible: false }); townUp(); stage.setVenue?.('yatai'); audio.setScene('yatai'); }
    if (name === 'hachi') stage.setSumika?.(app.save.sumika);
    if ((name === 'title' || name === 'seats' || name === 'settings' || name === 'zukan') && !attract) startAttract();
    if (name === 'title') node = titleScreen(app);
    else if (name === 'seats') node = seatScreen(app);
    else if (name === 'settings') node = settingsScreen(app);
    else if (name === 'zukan') node = zukanScreen(app);
    else if (name === 'hachi') node = hachiScreen(app, args);
    else if (name === 'yatai') node = yataiScreen(app, args);
    else if (name === 'result') node = args.node;
    else node = play.root;
    app.node = node;
    ui.replaceChildren(node);
    document.body.dataset.screen = name;
    node.start?.();
    app.lock(name === 'result' ? 150 : undefined);    // 番付は出たらすぐ押せる
  };

  let nightSeen = new Set(), endT = 0, pauseNode = null, slowT = 0, bot = null;
  app.slow = (sec) => { slowT = sec; };
  app.startNight = (seat = app.prefs.seat, set = app.prefs.set) => {
    if (stage.warmed === false) return whenReady(() => app.startNight(seat, set));
    if (app.screen === 'yatai') stage.setVenue?.('yoi', { instant: true });
    attract = null; stopShowcase(); bridge.reset(); townUp();
    const seed = opt.seed ?? ((Math.random() * 1e9) | 0);
    nightSeen = new Set(Object.keys(app.save.zukan));
    const game = createGame({ seed, save: app.save, seat, venueSet: set });
    if (opt.venue) { game.drainEvents(); startVenue(game.debug, opt.venue); game.state.night.clock = opt.venue * CORE.night.venueTime; }
    audio.setVenueSet(game.state.venueSet);
    app.game = game; app.nightSet = game.state.venueSet; endT = 0; slowT = 0; pauseNode = null;
    window.__kingyo.game = game;
    bot = opt.auto ? makeBot('expert', seed) : null;
    app.show('play');
    play.begin();
    if (autoOn()) quality.night();
  };
  app.openPause = () => {
    if (app.screen !== 'play' || !app.game || app.game.state.over) return;
    app.game.cancel(); play.release();
    audio.water(0); audio.cancelWarn();
    app.screen = 'pause';
    pauseNode = pauseScreen(app);
    ui.append(pauseNode);
    document.body.dataset.screen = 'pause';
    app.lock();
  };
  app.closePause = () => { pauseNode?.remove(); pauseNode = null; app.screen = 'play'; document.body.dataset.screen = 'play'; play.settings(); app.lock(120); };
  app.quitNight = () => { app.closePause(); app.game.endNight(); };
  app.leaveResult = (to) => { startAttract(); app.show(to); };
  app.eraseAll = () => {
    Object.assign(app.save, defaultSave()); app.persist();
    clearPrefs(); Object.assign(app.prefs, loadPrefs());
    app.applySound(); app.applyQuality();
  };

  let prepared = null;
  function prepareResult(result) {
    if (prepared?.result === result) return prepared;
    const fresh = Object.keys(app.save.zukan).filter((k) => !nightSeen.has(k));
    const best = bestOf(result.caught);
    prepared = { result, best: best ? makeModel(theme, best) : null, node: resultScreen(app, { result, fresh }) };
    return prepared;
  }
  function toResult() {
    const { best, node } = prepareResult(app.game.state.result);
    prepared = null;
    bridge.dispose();
    stage.poi.set({ visible: false });
    stage.setLanterns?.(5);
    stage.curtain?.(0); stage.setWarn?.(0);        // 場替わりの途中で切り上げても、のれんを残さない
    app.game = null;
    if (best) { showcase = best; showT = 0; stage.addCreature(showcase); }
    app.show('result', { node });
  }

  function events(game, list) {
    for (const e of list) {
      audio.handle(e);
      bridge.event(e, game.state);
      play.event(e);
      if (e.type === 'scene_change' && autoOn()) quality.wave();
      if (e.type === 'catch') app.persist();   // 図鑑はすぐ残す
      if (e.type === 'night_end') { app.persist(); endT = 1.0; play.release(); if (app.screen === 'pause') app.closePause();
        const result = game.state.result;
        setTimeout(() => { if (app.game === game) prepareResult(result); }, 60);
      }
    }
  }

  function frame(real) {
    if (waiting) return;
    const dt = Math.min(0.1, real);
    const s = app.screen;
    if (autoOn() && !document.hidden) quality.frame(real, s === 'play' && !!app.game && !app.game.state.over);
    if (app.game) {
      const game = app.game;
      let gdt = s === 'pause' ? 0 : dt * opt.fast;
      if (slowT > 0 && s !== 'pause') { slowT -= dt; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) gdt *= 0.35; }
      if (bot) {
        for (let left = gdt; left > 0; left -= CORE.STEP) { bot(game, CORE.STEP); game.step(CORE.STEP); }
      } else for (let left = gdt; left > 0; left -= 0.2) game.step(Math.min(0.2, left));
      events(game, game.drainEvents());
      const vis = Math.min(0.1, gdt);
      const p = game.state.poi;
      // 灯りは「いま上げたら取れる」時だけ(沈む前はまだ取れないので灯さない)
      bridge.sync(game.state, vis, { catchable: p.phase === 'water' && !p.sinking ? game.preview().creatures.length : 0 });
      audio.water(s === 'play' && game.state.poi.phase === 'water' ? game.state.poi.speed : 0);
      if (s === 'play') audio.observe(game.state);       // 紙に乗った「ころん」と、逃げる水音
      play.update(dt);
      stage.render(s === 'pause' ? 0.0001 : Math.max(0.0001, vis));
      if (game.state.over && (endT -= dt * Math.min(4, opt.fast)) <= 0) toResult();
    } else if (s === 'result') {
      if (showcase) {
        showT += dt;
        const w = 0.55;
        showcase.group.position.set(Math.sin(showT * w) * 1.3, -0.25, -3.1 + Math.cos(showT * w) * 0.9);
        showcase.group.rotation.y = Math.atan2(Math.cos(showT * w) * 1.3, -Math.sin(showT * w) * 0.9);
        showcase.group.scale.setScalar(2.5);
        showcase.update(dt, { speed: 1, turn: w, alert: 0 });
      }
      stage.render(dt);
      app.node.tick?.(dt);
    } else if (s === 'zukan') {
      app.node.tick?.(dt);
    } else if (s === 'hachi' || s === 'yatai') {
      app.node.tick?.(dt);
      stage.render(dt);
    } else if (attract) {
      attractT += dt;
      attract.step(dt);
      for (const e of attract.drainEvents()) bridge.event(e, attract.state);
      if (attract.state.over) startAttract();
      else {
        bridge.sync(attract.state, dt, { hidePoi: true });
        if (s === 'title' && stage.kifu > 0) stage.setTrimBox?.({ x: innerWidth / 2 - 100, y: innerHeight - 50, w: 200, h: 48 });
        stage.setLanterns?.(Math.min(5, Math.floor(attractT * 1.4) % 9));
        stage.render(dt);
      }
    }
  }
  app.step = (dt) => frame(dt);       // 撮影と確かめ用: app.hold = true で時計を止めて 1 こまずつ進める
  let last = performance.now();
  const loop = (now) => {
    const real = Math.max(0, (now - last) / 1000); last = now;
    try { if (!app.hold) frame(real); } catch (e) { console.error(e); }

    requestAnimationFrame(loop);
  };

  // ---- 端末まわり ----
  addEventListener('resize', () => { stage.resize(innerWidth, innerHeight); if (app.game) play.layout(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (!opt.auto) app.openPause(); audio.suspend(); saveAside(); }
    else { audio.resume(); last = performance.now(); }
  });
  addEventListener('pagehide', saveAside);
  addEventListener('pointerdown', () => audio.unlock(), { capture: true });
  const block = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
  addEventListener('pointerdown', (e) => { eat = e.timeStamp < lockUntil; if (eat) block(e); }, { capture: true });
  addEventListener('click', (e) => { if (eat || e.timeStamp < lockUntil) block(e); eat = false; }, { capture: true });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('dblclick', (e) => e.preventDefault());
  addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scrollable, .grid, .result-scroll, .set-row, input, .sheet, .seats')) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault();
    // 夜の途中なら、番付は出さずにここで締めて保存する
    if (app.game) { app.game.cancel(); app.game.endNight(); app.game.drainEvents(); app.persist(); }
    fatal(T.glLost); app.screen = 'lost'; app.game = null; attract = null; });
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  app.applySound();
  app.applyQuality();
  stage.setWarmOwn?.([app.save.sumika, ...app.save.kazari.map((k) => k.id)]);
  app.show('title');
  // 題名はすぐ出す。水槽の支度(シェーダー)ができるまで、後ろには提灯を見せておく
  loading.classList.add('under');
  const lamps = [...loading.querySelectorAll('i')];
  const lit = (k) => lamps.forEach((n, i) => n.classList.toggle('on', k * lamps.length > i));
  await nextFrame(); await nextFrame();
  try {
    lit(0.1);
    performance.mark('stage');
    await Promise.race([Promise.all([stage.warmup?.(lit), document.fonts?.ready, sheet]), new Promise((ok) => setTimeout(ok, 30000))]);
    performance.mark('warm');
    frame(1 / 60);
    performance.mark('first');
    lit(1);
  } catch (e) { console.warn(e); }
  if (app.screen === 'lost') return;
  if (!waiting) { loading.classList.add('done'); setTimeout(() => { if (!waiting) loading.remove(); }, 500); }
  last = performance.now();
  requestAnimationFrame(loop);
  await stage.warmRest?.();
  performance.mark('rest');
  if (app.screen === 'lost') return;
  expose();
  if (opt.auto) app.startNight();
  stage.warmYatai?.();
}
boot();
