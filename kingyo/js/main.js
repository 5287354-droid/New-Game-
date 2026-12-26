// 金魚夜行: 起動、画面の行き来、毎フレーム。
// URL: ?seed= ?venue=n(その場から) ?auto=1(自動で遊ぶ) ?fast=k(速さ) ?mute=1 ?quality=high|mid|low
import { createGame } from './core/game.js';
import { load, store, defaultSave, KEY } from './core/save.js';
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
import { el, fuda, paper, bindAudio } from './ui/dom.js';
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
const storage = (() => { try { localStorage.getItem(KEY); return localStorage; } catch { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; } })();

function fatal(msg) {
  ui.replaceChildren(el('div', { class: 'screen fatal dim' }, paper('board', el('div', { class: 'sheet-body' }, el('p', {}, msg), fuda(T.reload, () => location.reload(), 'main')))));
}

function boot() {
  let stage, portrait;
  try { stage = createStage(canvas, theme, { width: innerWidth, height: innerHeight, quality: opt.quality ?? 'high' }); portrait = createPortrait(theme); }
  catch (e) { console.warn(e); fatal(T.glNone); return; }

  const audio = createAudio({ base: new URL('..', import.meta.url).href });
  bindAudio(audio);
  const app = {
    opt, canvas, stage, portrait, audio,
    save: load(storage), prefs: loadPrefs(),
    game: null, screen: '', node: null,
  };
  const bridge = createBridge(stage, theme);
  app.persist = () => store(storage, app.save);
  app.savePrefs = () => savePrefs(app.prefs);
  app.applySound = () => { audio.setVolume(app.prefs.volume); audio.setMuted(opt.mute || !app.save.settings.sound); };

  // ---- 画質 ----
  const LEVELS = ['high', 'mid', 'low'];
  let level = 0, sample = { t: 0, n: 0 };
  app.applyQuality = () => {
    const want = opt.quality ?? (app.prefs.quality === 'auto' ? 'high' : app.prefs.quality);
    level = LEVELS.indexOf(want); stage.setQuality?.(want); sample = { t: 0, n: 0 };
  };
  function autoQuality(real) {
    if (opt.quality || app.prefs.quality !== 'auto' || level >= 2 || real > 1.5 || document.hidden) return;
    sample.t += real; sample.n++;
    if (sample.t < 3) return;
    if (sample.n / sample.t < 50) { level++; stage.setQuality?.(LEVELS[level]); }
    sample = { t: 0, n: 0 };
  }

  // ---- 後ろで泳いでいる水槽(はじめと席えらび) ----
  let attract = null, attractT = 0;
  function startAttract() {
    app.game = null;
    stopShowcase();
    bridge.reset();
    attract = createGame({ seed: opt.seed ?? (Date.now() % 100000), save: structuredClone(app.save), venueSet: 'natsu' });
    attractT = 0;
    for (let i = 0; i < 60 * 3; i++) attract.step(1 / 60);
    attract.drainEvents();
    audio.setScene('title');
  }

  // ---- 番付の、今夜いちばん ----
  let showcase = null, showT = 0;
  function stopShowcase() { if (showcase) { stage.removeCreature(showcase); showcase.dispose(); showcase = null; } }

  // ---- 画面 ----
  const play = createPlay(app);
  app.play = play;
  app.show = (name, args) => {
    app.node?.destroy?.();
    app.screen = name;
    let node;
    if ((name === 'title' || name === 'seats' || name === 'settings' || name === 'zukan' || name === 'hachi') && !attract) startAttract();
    if (name === 'title') node = titleScreen(app);
    else if (name === 'seats') node = seatScreen(app);
    else if (name === 'settings') node = settingsScreen(app);
    else if (name === 'zukan') node = zukanScreen(app);
    else if (name === 'hachi') node = hachiScreen(app);
    else if (name === 'result') node = resultScreen(app, args);
    else node = play.root;
    app.node = node;
    ui.replaceChildren(node);
    document.body.dataset.screen = name;
  };

  let nightSeen = new Set(), endT = 0, pauseNode = null, slowT = 0, bot = null;
  app.slow = (sec) => { slowT = sec; };
  app.startNight = (seat = app.prefs.seat, set = app.prefs.set) => {
    attract = null; stopShowcase(); bridge.reset();
    const seed = opt.seed ?? ((Math.random() * 1e9) | 0);
    nightSeen = new Set(Object.keys(app.save.zukan));
    const game = createGame({ seed, save: app.save, seat, venueSet: set });
    if (opt.venue) { game.drainEvents(); startVenue(game.debug, opt.venue); game.state.night.clock = opt.venue * CORE.night.venueTime; }
    app.game = game; endT = 0; slowT = 0; pauseNode = null;
    window.__kingyo.game = game;
    bot = opt.auto ? makeBot('expert', seed) : null;
    app.show('play');
    play.begin();
  };
  app.openPause = () => {
    if (app.screen !== 'play' || !app.game || app.game.state.over) return;
    app.game.cancel(); play.release();
    audio.water(0);
    app.screen = 'pause';
    pauseNode = pauseScreen(app);
    ui.append(pauseNode);
    document.body.dataset.screen = 'pause';
  };
  app.closePause = () => { pauseNode?.remove(); pauseNode = null; app.screen = 'play'; document.body.dataset.screen = 'play'; play.settings(); };
  app.quitNight = () => { app.closePause(); app.game.debug.endNight(true); };
  app.leaveResult = (to) => { startAttract(); app.show(to); };
  app.eraseAll = () => {
    Object.assign(app.save, defaultSave()); app.persist();
    clearPrefs(); Object.assign(app.prefs, loadPrefs());
    app.applySound(); app.applyQuality();
  };

  function toResult() {
    const result = app.game.state.result;
    const fresh = Object.keys(app.save.zukan).filter((k) => !nightSeen.has(k));
    bridge.dispose();
    stage.poi.set({ visible: false });
    stage.setLanterns?.(5);
    app.game = null;
    const best = bestOf(result.caught);
    if (best) { showcase = makeModel(theme, best); showT = 0; stage.addCreature(showcase); }
    app.show('result', { result, fresh });
  }

  function events(game, list) {
    for (const e of list) {
      audio.handle(e);
      bridge.event(e, game.state);
      play.event(e);
      if (e.type === 'night_end') { app.persist(); endT = 1.6; play.release(); if (app.screen === 'pause') app.closePause(); }
    }
  }

  function frame(real) {
    const dt = Math.min(0.1, real);
    autoQuality(real);
    const s = app.screen;
    if (app.game) {
      const game = app.game;
      let gdt = s === 'pause' ? 0 : dt * opt.fast;
      if (slowT > 0 && s !== 'pause') { slowT -= dt; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) gdt *= 0.35; }
      if (bot) {
        for (let left = gdt; left > 0; left -= CORE.STEP) { bot(game, CORE.STEP); game.step(CORE.STEP); }
      } else for (let left = gdt; left > 0; left -= 0.2) game.step(Math.min(0.2, left));
      events(game, game.drainEvents());
      const vis = Math.min(0.1, gdt);
      bridge.sync(game.state, vis);
      audio.water(s === 'play' && game.state.poi.phase === 'water' ? game.state.poi.speed : 0);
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
    } else if (s === 'zukan' || s === 'hachi') {
      app.node.tick?.(dt);
    } else if (attract) {
      attractT += dt;
      attract.step(dt);
      for (const e of attract.drainEvents()) bridge.event(e, attract.state);
      if (attract.state.over) startAttract();
      else {
        bridge.sync(attract.state, dt, { hidePoi: true });
        stage.setLanterns?.(Math.min(5, Math.floor(attractT * 1.4) % 9));
        stage.render(dt);
      }
    }
  }
  let last = performance.now();
  const loop = (now) => {
    const real = Math.max(0, (now - last) / 1000); last = now;
    try { frame(real); } catch (e) { console.error(e); }
    requestAnimationFrame(loop);
  };

  // ---- 端末まわり ----
  addEventListener('resize', () => stage.resize(innerWidth, innerHeight));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (!opt.auto) app.openPause(); audio.suspend(); }
    else { audio.resume(); last = performance.now(); }
  });
  addEventListener('pointerdown', () => audio.unlock(), { capture: true });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('dblclick', (e) => e.preventDefault());
  addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scrollable, .grid, .result-scroll, .set-row, input, .sheet, .seats')) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); app.game?.cancel(); fatal(T.glLost); app.screen = 'lost'; app.game = null; attract = null; });
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  window.__kingyo = { game: null, stage, app };
  app.applySound();
  app.applyQuality();
  app.show('title');
  if (opt.auto) app.startNight();
  requestAnimationFrame(loop);
}
boot();
