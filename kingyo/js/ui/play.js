// 夜(遊ぶ画面): HUD、指、手ごたえ。文字は少なく、置く場所は決まっている。
import * as THREE from '../../vendor/three.min.js';
import { T as CORE, PAPERS } from '../core/tuning.js';
import { SPECIES } from '../core/species.js';
import { el, fuda, coinSvg } from './dom.js';
import { T, NAMES, kanji } from './text.js';

const PAPER_ORDER = ['nami', 'atsu', 'usu'];
const nameOfKind = (k) => SPECIES[k]?.name ?? NAMES[k] ?? k;
export const ODAI_IDS = ['ushiro', 'pair', 'double', 'chain', 'streak', 'school', 'fuchi', 'usu', 'flow', 'kani', 'tsuki', 'big', 'ushiro_kind', 'nushi'];
export function odaiText(o) {
  const n = kanji(o.need);
  switch (o.id) {
    case 'ushiro': return '後ろから寄せて一匹';
    case 'pair': return `同じ子を${n}匹いっぺんに`;
    case 'double': return `いっぺんに${n}匹`;
    case 'chain': return `後ろ寄せを${n}連`;
    case 'streak': return `破らずに${n}回`;
    case 'school': return `${nameOfKind(o.kind)}を${n}匹いっぺんに`;
    case 'fuchi': return 'ふちで受けて一匹';
    case 'usu': return '薄紙で一匹';
    case 'flow': return '流れに乗せて後ろから';
    case 'kani': case 'tsuki': return `${nameOfKind(o.kind)}を一匹`;
    case 'big': return '大物を一匹';
    case 'ushiro_kind': return `${nameOfKind(o.kind)}を後ろから`;
    case 'nushi': return `主に${n}度当てる`;
    default: return '';
  }
}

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
  // 右下の束 = 紙えらび。見た目は水槽の側の束がそのまま、ここは押せる場所だけ
  const paperBtn = el('button', { class: 'paper-pick', type: 'button', 'aria-label': T.paperSwap, hidden: true });
  // お題の貼り紙と判子
  const odaiLine = el('span'), odaiNum = el('small'), stamp = el('b', { class: 'stamp', hidden: true }, T.stamp);
  const odaiBox = el('div', { class: 'odai', hidden: true }, el('em', {}, T.odai), odaiLine, odaiNum, stamp);
  root.append(layer, noren, el('div', { class: 'topbar' }, clock, rest), odaiBox, coins, scoopBtn, paperBtn, word, hint);

  const v = new THREE.Vector3();
  function toScreen(x, z, y = 0) {
    v.set(x, y, z).project(app.stage.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }

  let paperId = '', odaiKey = '', stampT = 0, finger = null, shownCoins = 0, pileN = -1, hintT = 0, fails = 0, norenT = 0, first = false, coinTimers = [];

  paperBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    const g = app.game;
    if (!g || app.opt.auto || g.state.over) return;
    const cur = g.state.paper ?? 'nami', i = PAPER_ORDER.indexOf(cur);
    if (g.state.poi.phase === 'water' || g.state.poi.phase === 'lift') return say(T.paperWait, 1.6);
    // たたいた 1 本に替える。いまの 1 本をたたいたら次の紙
    const hit = (app.stage.paperSpots?.() ?? []).sort((a, b) => Math.abs(a.x - e.clientX) - Math.abs(b.x - e.clientX))[0];
    if (hit && hit.id !== cur) { if (!g.setPaper(hit.id)) say(T.paperPoor, 2); return; }
    for (let k = 1; k < 3; k++) if (g.setPaper(PAPER_ORDER[(i + k) % 3])) return;
    say(T.paperPoor, 2);
  });
  const paperSay = (id) => say(`${T.papers[id][0]} ${T.sheets(PAPERS[id].cost)}  ${T.papers[id][1]}`, 2.6);

  function placePaperBtn() {
    const spots = app.stage.paperSpots?.() ?? [];
    if (!spots.length) return;
    const x0 = Math.min(...spots.map((s) => s.rect.x)), x1 = Math.max(...spots.map((s) => s.rect.x + s.rect.w));
    const y0 = Math.min(...spots.map((s) => s.rect.y)), y1 = Math.max(...spots.map((s) => s.rect.y + s.rect.h));
    const w = Math.max(64, x1 - x0), top = Math.max(y0, toScreen(0, 6.5).y + 8), h = Math.max(64, Math.min(innerHeight, y1) - top);
    Object.assign(paperBtn.style, { left: Math.max(0, Math.min(innerWidth - w, (x0 + x1 - w) / 2)) + 'px', width: w + 'px', top: Math.min(top, innerHeight - h) + 'px', height: h + 'px' });
  }

  // おやじの一言は生涯に 1 回ずつ
  function oyaji(id, left = 2) {
    const seen = (app.prefs.hints ||= []), line = T.hints[id];
    if (!line || seen.includes(id)) return;
    seen.push(id); app.savePrefs();
    say(`${T.oyaji}「${typeof line === 'function' ? line(left) : line}」`, 3.5);
  }
  // はじめて逃げられた時: 入れた拍子に散ったのか、正面から見られたのか
  const heads = new Map();       // id → 逃げる前の向き
  function watchFlee(s) {
    const p = s.poi;
    for (const c of s.creatures) {
      const fled = c.mode === 'flee' || c.mode === 'back';
      const h = heads.get(c.id);
      if (fled && h !== undefined && h !== null && p.phase === 'water' && !app.opt.auto && Math.hypot(c.x - p.x, c.z - p.z) < 2.6) {
        const a = Math.atan2(p.x - c.x, p.z - c.z) - h;
        if (p.t < 0.5) oyaji('drop');
        else if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.8) oyaji('front');
      }
      heads.set(c.id, fled ? null : c.h);
    }
  }

  // 端末の形に合わせて、下の台と上のふちの置き場所を決める
  function layout() {
    if (!app.stage.camera) return;
    const bowlR = toScreen(-1.2, 8.55, 0.1).x, spares = toScreen(1.15, 8.3, 0.1).x, lan = toScreen(3.6, -8, 0.6);
    const lefty = !!app.prefs.lefty, button = !!app.save.settings.button;
    const gap = spares - bowlR;
    coins.classList.remove('flat');
    coins.style.left = (bowlR + spares) / 2 + 'px';
    if (button) {
      const size = Math.round(Math.min(gap >= 146 ? 96 : 80, Math.max(68, gap - 8)));
      Object.assign(scoopBtn.style, { width: size + 'px', height: size + 'px', right: 'auto' });
      if (gap >= size + 66) {
        const x = lefty ? bowlR + 2 : spares - size - 2;
        scoopBtn.style.left = x + 'px'; scoopBtn.style.bottom = '';
        coins.style.left = (lefty ? (x + size + spares) / 2 : (bowlR + x) / 2) + 'px';
      } else {                       // せまい画面は、銭を下の 1 行にしてボタンを上に
        scoopBtn.style.left = (bowlR + spares - size) / 2 + 'px';
        scoopBtn.style.bottom = 'calc(var(--sb) + 30px)';
        coins.classList.add('flat');
      }
    }
    placePaperBtn();
    // 「休む」が 5 つ目の提灯にかかる時は下げる
    rest.style.marginTop = lan.x + 16 > innerWidth - 56 ? lan.y + 18 + 'px' : '';
    odaiBox.style.top = Math.round(toScreen(0, 6.5).y + 3) + 'px';   // 水槽の手前の枠の上
  }

  function drawOdai(o) {
    const key = o ? o.id + o.kind + o.need : '';
    if (key !== odaiKey && stampT <= 0) {
      odaiKey = key; stamp.hidden = true;
      if (o) { odaiLine.textContent = odaiText(o); odaiBox.classList.remove('in'); void odaiBox.offsetWidth; odaiBox.classList.add('in'); }
    }
    odaiBox.hidden = !odaiKey;
    if (o && key === odaiKey) {
      const num = o.need > 1 && ['streak', 'nushi', 'chain'].includes(o.id) ? `${Math.min(o.n, o.need)}/${o.need}` : '';
      if (odaiNum.textContent !== num) odaiNum.textContent = num;
    }
  }

  // 破れた理由はいちばん効いたものを 1 つだけ
  function tearReason(e) {
    const lost = e.lost ?? [];
    if (lost.length >= 4) return 'over';
    if (lost.some((c) => (SPECIES[c.kind]?.weight ?? 0) >= 0.48)) return 'heavy';
    return e.reason;
  }
  // まとめてすくった時の大きな字。小魚だけなら名前と数
  function multiText(list) {
    const n = list?.length ?? 0;
    if (n < 2) return '';
    const sp = SPECIES[list[0].kind];
    if (sp?.small && list.every((c) => c.kind === list[0].kind)) return sp.name + kanji(n) + '匹';
    return n >= 5 ? T.multi[5] : T.multi[n];
  }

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
    else if (app.game.state.poi.phase === 'water' && app.game.state.poi.t < 0.25) {   // 沈む前: 銭は減らさない
      app.game.cancel(); app.game.input({ down: false }); oyaji('early');
    } else app.game.scoop();
  }
  canvas.addEventListener('pointerup', (e) => up(e, false));
  canvas.addEventListener('pointercancel', (e) => up(e, true));
  scoopBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (app.game && !app.opt.auto) app.game.scoop(); });

  // ---- 文字の演出 ----
  // 字の置き場所は役目で分ける: 大文字 = 上三分の一、匹数と +n = ポイの上、ほめ言葉 = ポイの下
  const bannerBottom = () => { const b = layer.querySelector('.banner'); return b ? b.offsetTop + b.offsetHeight : 0; };
  function float(text, x, z, cls = '', ms = 900, waited = false) {
    const under = bannerBottom();
    if (under && !waited) { setTimeout(() => float(text, x, z, cls, ms, true), 300); return; }
    const p = toScreen(x, z), R = Math.abs(p.y - toScreen(x, z - 1).y);
    const n = el('div', { class: 'float ' + cls }, text);
    layer.append(n);
    const role = cls.split(' ')[0], top = Math.max(120, bannerBottom() + 26);
    const rim = toScreen(0, 6.5).y, tall = n.offsetHeight / 2;
    // 手前のふちの近くでも、下にほめ言葉の場所が残るように
    const gain = Math.max(Math.min(p.y - R - 22, rim - 146), top + 48);
    const y = role === 'gain' ? gain
      : role === 'multi' ? gain - 48
      : role === 'fuchi' ? Math.min(Math.max(p.y + R + 6 + tall, gain + 38 + tall), rim - 4 - tall)
      : Math.max(top, p.y - R - 26);
    // 画面の端では内側へ寄せる
    const half = n.offsetWidth / 2 + 14;
    n.style.left = Math.max(half, Math.min(innerWidth - half, p.x)) + 'px';
    n.style.top = y + 'px';
    setTimeout(() => n.remove(), ms);
  }
  function banner(text, cls = '') {
    root.querySelectorAll('.banner').forEach((b) => b.remove());
    const n = el('div', { class: 'banner ' + cls }, el('span', {}, text));
    // 字の大きさは文字数と幅で決めて、端が切れないように
    n.style.fontSize = Math.floor(Math.min(84, innerHeight * 0.1, (Math.min(innerWidth, 560) - 36) / (text.length * 1.08))) + 'px';
    layer.append(n);
    // 先に出ていた字は、大文字の下へどかす
    const under = bannerBottom() + 26;
    for (const f of layer.querySelectorAll('.float')) if (parseFloat(f.style.top) < under) f.style.top = under + (f.classList.contains('multi') ? 0 : 48) + 'px';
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
      paperId = ''; odaiKey = ''; stampT = 0; heads.clear(); stamp.hidden = odaiBox.hidden = paperBtn.hidden = true;
      app.stage.setPaper?.('nami');
      layer.replaceChildren();
      this.settings();
    },
    settings() {
      scoopBtn.hidden = !app.save.settings.button;
      root.classList.toggle('lefty', !!app.prefs.lefty);
      layout();
    },
    layout,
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
            const many = multiText(e.creatures);
            if (many) float(many, e.x, e.z - 1.6, 'multi', 1100);
            // 後ろ寄せとふち受けは 1 つにまとめる
            const chain = e.ushiro ? e.ushiroChain ?? 1 : 0;
            const praise = [chain >= 2 ? T.chain(chain) : chain ? T.omigoto : '', e.fuchi ? T.fuchi + ' +1' : ''].filter(Boolean).join(chain >= 2 ? '\n' : '  ');
            if (praise) float(praise, e.x, e.z, 'fuchi' + (chain >= 3 ? ' chain3' : chain === 2 ? ' chain2' : ''), 1100);
            float(e.coins > 0 ? '+' + e.coins : '・', e.x, e.z, 'gain');
          }, 120);
          break;
        case 'coin': flyCoins(e.n, e.x, e.z); break;
        case 'tear':
          if (navigator.userActivation?.hasBeenActive !== false && !app.opt.auto) navigator.vibrate?.(18);
          fails++;
          if (T.reasons[tearReason(e)]) float(T.reasons[tearReason(e)], e.x, e.z, 'reason', 1300);
          break;
        case 'miss': fails++; break;
        case 'near_miss': if (['edge', 'fled', 'slip'].includes(e.reason)) float(T.reasons[e.reason], e.x, e.z, 'reason', 1300); break;
        case 'hint': oyaji(e.id, e.left); break;
        case 'paper_open': say(T.paperOpen, 4); break;
        case 'paper_change': if (e.reason === 'coins') say(T.paperBack, 2.4); else paperSay(e.id); break;
        case 'odai_done':
          stampT = 1.5; stamp.hidden = false;
          odaiNum.textContent = '+' + e.coins;
          break;
        case 'nushi_hit':
          if (e.left > 0) float(T.left + kanji(e.left), e.x, e.z, 'nushi-left' + (e.by === 'you' ? ' you' : ''), 1200);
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
      if (stampT > 0) stampT -= dt;
      drawOdai(s.odai ?? null);
      watchFlee(s);
      paperBtn.hidden = !s.paperOpen || !!app.opt.auto;
      const paper = s.paper ?? 'nami';
      const choices = s.paperOpen ? PAPER_ORDER : ['nami'], key = paper + choices.length;
      if (key !== paperId) { paperId = key; app.stage.setPaperChoices?.(choices); app.stage.setPaper?.(paper); placePaperBtn(); }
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
