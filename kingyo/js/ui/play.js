// 夜(遊ぶ画面): HUD、指、手ごたえ。文字は少なく、置く場所は決まっている。
import * as THREE from '../../vendor/three.min.js';
import { T as CORE } from '../core/tuning.js';
import { el, fuda, coinSvg } from './dom.js';
import { T } from './text.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createPlay(app) {
  const root = el('div', { class: 'screen play' });
  const noren = el('div', { class: 'noren', hidden: true });
  const clock = el('div', { class: 'clock' });
  const rest = fuda(T.rest, () => app.openPause(), 'small rest');
  const pile = el('div', { class: 'pile' });
  const coinNum = el('div', { class: 'coin-num' });
  const coins = el('div', { class: 'coins' }, pile, coinNum);
  const scoopBtn = el('button', { class: 'scoop-btn', type: 'button' }, T.scoop);
  // 案内は 1 か所(水槽の下のふち)。3 語も、ひとことも、ここに出す
  const word = el('div', { class: 'guide word', hidden: true });
  const hint = el('div', { class: 'guide line', hidden: true });
  const layer = el('div', { class: 'fxlayer' });
  root.append(layer, noren, el('div', { class: 'topbar' }, clock, rest), coins, scoopBtn, word, hint);

  const v = new THREE.Vector3();
  function toScreen(x, z, y = 0) {
    v.set(x, y, z).project(app.stage.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }

  let finger = null, shownCoins = 0, pileN = -1, hintT = 0, fails = 0, norenT = 0, first = false, coinTimers = [];

  // ---- 指 ----
  function target(e) {
    let y = e.clientY;
    if (e.pointerType !== 'mouse') {
      // 手前のふちに近いほど、ずらしを減らして水槽のすみと桶に届くようにする
      const rim = toScreen(0, 6.5).y, from = rim - 60;
      y -= y <= from ? 90 : Math.max(30, 90 - (y - from) * 60 / 160);
    }
    return app.stage.screenToTank(e.clientX, y);
  }
  const canvas = app.canvas;
  const active = () => app.screen === 'play' && app.game && !app.game.state.over && !app.opt.auto;
  canvas.addEventListener('pointerdown', (e) => {
    if (!active() || finger != null || e.button > 0) return;
    e.preventDefault();
    finger = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    app.game.input({ ...target(e), down: true });
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId === finger && active()) app.game.input({ ...target(e), down: true }); });
  function up(e, cancelled) {
    if (e.pointerId !== finger) return;
    finger = null;
    if (!app.game) return;
    const t = target(e);
    app.game.input({ x: t.x, z: t.z });
    if (cancelled || t.z > CORE.CANCEL_Z) { app.game.cancel(); app.game.input({ down: false }); }
    else if (app.save.settings.button) app.game.input({ down: false });
    else app.game.scoop();
  }
  canvas.addEventListener('pointerup', (e) => up(e, false));
  canvas.addEventListener('pointercancel', (e) => up(e, true));
  scoopBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (app.game && !app.opt.auto) app.game.scoop(); });

  // ---- 文字の演出 ----
  function float(text, x, z, cls = '', ms = 900) {
    const p = toScreen(x, z);
    const n = el('div', { class: 'float ' + cls }, text);
    layer.append(n);
    // ポイの真上に。画面の端では内側へ寄せる
    const half = n.offsetWidth / 2 + 14;
    const above = cls === 'reason' ? p.y - toScreen(x, z).y + toScreen(x, z - 1.35).y : p.y - 40;
    n.style.left = Math.max(half, Math.min(innerWidth - half, p.x)) + 'px';
    n.style.top = Math.max(120, above) + 'px';
    setTimeout(() => n.remove(), ms);
  }
  function banner(text, cls = '') {
    root.querySelectorAll('.banner').forEach((b) => b.remove());
    const n = el('div', { class: 'banner ' + cls }, el('span', {}, text));
    layer.append(n);
    setTimeout(() => n.remove(), 1100);
    app.slow(0.3);
  }
  function say(text, sec = 3) { hint.textContent = text; hintT = sec; }
  function flyCoins(n, x, z) {
    const from = toScreen(x, z), to = pile.getBoundingClientRect();
    const k = Math.min(10, Math.max(1, n));
    for (let i = 0; i < k; i++) {
      const c = el('div', { class: 'flycoin', html: coinSvg(22) });
      layer.append(c);
      const dx = to.left + to.width / 2 - 11, dy = to.top + to.height / 2 - 11;
      const a = c.animate([
        { transform: `translate(${from.x - 11}px,${from.y - 11}px) scale(.6)`, opacity: 0 },
        { transform: `translate(${(from.x + dx) / 2 + (i - k / 2) * 12}px,${Math.min(from.y, dy) - 70}px) scale(1.2)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px,${dy}px) scale(.85)`, opacity: 1 },
      ], { duration: 480, delay: 120 + i * 55, easing: 'ease-in', fill: 'both' });
      a.onfinish = () => { c.remove(); coinTimers.push(performance.now()); };
    }
  }
  function drawPile(n) {
    if (n === pileN) return;
    pileN = n;
    const k = Math.min(18, Math.ceil(n <= 6 ? n : 6 + (n - 6) / 6));
    let s = '';
    for (let i = 0; i < k; i++) {
      const col = i % 3, lv = Math.floor(i / 3);
      const x = [4, 22, 40][col] + (lv % 2 ? 2 : -1), y = 30 - lv * 5 + (col === 1 ? 3 : 0);
      s += `<g transform="translate(${x},${y})"><ellipse cx="11" cy="8" rx="11" ry="5.5" fill="#8a5f1a"/><ellipse cx="11" cy="6" rx="11" ry="5.5" fill="#e9b44c" stroke="#7a5214" stroke-width=".8"/><rect x="8.5" y="4.6" width="5" height="2.8" fill="#4a3208"/></g>`;
    }
    pile.innerHTML = `<svg width="66" height="44" viewBox="0 0 66 44" aria-hidden="true">${s}</svg>`;
  }
  function showNoren(name) {
    noren.replaceChildren(el('div', { class: 'noren-rod' }), el('div', { class: 'noren-cloth' }, ...Array.from({ length: 4 }, () => el('i'))), el('span', {}, name));
    noren.hidden = false; norenT = 1.6;
    noren.classList.remove('go'); void noren.offsetWidth; noren.classList.add('go');
  }

  return {
    root, toScreen,
    begin() {
      finger = null; fails = 0; hintT = 0; norenT = 0; pileN = -1; coinTimers = [];
      first = !app.save.tutorial;
      shownCoins = app.game.state.coins;
      noren.hidden = hint.hidden = word.hidden = true;
      layer.replaceChildren();
      this.settings();
    },
    settings() {
      scoopBtn.hidden = !app.save.settings.button;
      root.classList.toggle('lefty', !!app.prefs.lefty);
    },
    release() { finger = null; },
    event(e) {
      const g = app.game, s = g.state;
      switch (e.type) {
        case 'scene_change': showNoren(e.name); break;
        case 'scoop':
          if (!reduced()) { canvas.classList.remove('zoom'); void canvas.offsetWidth; canvas.classList.add('zoom'); }
          break;
        case 'catch':
          if (first) { first = false; app.save.tutorial = true; app.persist(); word.hidden = true; }
          setTimeout(() => {
            const n = e.count >= 2 ? Math.min(5, e.count) : 0;
            if (n) float(T.multi[n], e.x, e.z - 1.6, 'multi', 1100);
            float(e.coins > 0 ? '+' + e.coins : '・', e.x, e.z, 'gain');
          }, 120);
          break;
        case 'coin': flyCoins(e.n, e.x, e.z); break;
        case 'tear':
          if (navigator.userActivation?.hasBeenActive !== false && !app.opt.auto) navigator.vibrate?.(35);
          fails++;
          break;
        case 'miss': fails++; break;
        case 'near_miss': if (T.reasons[e.reason]) float(T.reasons[e.reason], e.x, e.z, 'reason', 1300); break;
        case 'moon':
          if (e.n === 1 && !app.prefs.moonHint) { app.prefs.moonHint = true; app.savePrefs(); say(T.hintMoon); }
          break;
        case 'moon_full': banner(T.big.moon, 'gold'); break;
        case 'sawagi_start': banner(T.big[e.kind]); break;
        case 'mikoshi_start': banner(T.big.mikoshi, 'red'); break;
        case 'nushi_appear': banner(T.big.nushi); break;
        case 'nushi_up': banner(T.big.nushiUp, 'gold'); break;
        case 'special': if (e.kind === 'fuku') banner(T.big.fuku, 'gold'); break;
        case 'omake': say(e.line, 3.2); break;
        default: break;
      }
      if (first && fails === 2 && (e.type === 'tear' || e.type === 'miss')) say(T.hintRim, 3.5);
    },
    update(dt) {
      const g = app.game;
      if (!g) return;
      const s = g.state;
      // 時刻 18:40 → 21:00
      const min = 18 * 60 + 40 + Math.min(1, s.night.clock / (CORE.night.venueTime * 8)) * 140;
      const txt = `${Math.floor(min / 60)}:${String(Math.floor(min % 60 / 5) * 5).padStart(2, '0')}`;
      if (clock.textContent !== txt) clock.textContent = txt;
      // 銭は、古銭が山に届いてから増える
      const flying = layer.querySelector('.flycoin');
      if (s.coins < shownCoins || !flying) shownCoins = s.coins;
      else if (coinTimers.length) shownCoins = Math.min(s.coins, shownCoins + coinTimers.length);
      if (coinTimers.length) { coinTimers = []; coins.classList.remove('bump'); void coins.offsetWidth; coins.classList.add('bump'); }
      if (coinNum.textContent !== String(shownCoins)) coinNum.textContent = shownCoins;
      drawPile(shownCoins);
      if (norenT > 0 && (norenT -= dt) <= 0) noren.hidden = true;
      if (hintT > 0) hintT -= dt;
      // はじめての夜のひとこと(最初の 1 匹をすくうまで)。大文字の演出中は隠す
      let w = '';
      if (first && !s.over) {
        const button = app.save.settings.button;
        if (s.poi.phase === 'up') w = T.put;
        else if (s.poi.phase === 'water') w = g.preview().creatures.length ? (button ? T.press : T.release) : T.near;
      }
      const busy = !!layer.querySelector('.banner');
      const line = !busy && hintT > 0;
      const edge = toScreen(0, 6.5).y - 2 + 'px';
      hint.hidden = !line;
      word.hidden = busy || line || !w;
      if (w && word.textContent !== w) word.textContent = w;
      word.style.top = hint.style.top = edge;
    },
  };
}
