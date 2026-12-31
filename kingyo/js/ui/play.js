// 夜(遊ぶ画面): HUD、指、手ごたえ。文字は少なく、置く場所は決まっている。
import * as THREE from '../../vendor/three.min.js';
import { T as CORE, PAPERS } from '../core/tuning.js';
import { SPECIES } from '../core/species.js';
import { el, phrased, fuda, coinSvg } from './dom.js';
import { itemIcon } from './goods.js';
import { ITEMS } from '../core/catalog.js';
import { T, NAMES, kanji, VENUE_LINES, sayIn } from './text.js';

const PAPER_ORDER = ['nami', 'atsu', 'usu'];
const nameOfKind = (k) => SPECIES[k]?.name ?? NAMES[k] ?? k;
export const ODAI_IDS = ['ushiro', 'pair', 'double', 'chain', 'sheet', 'school', 'usu', 'flow', 'kani', 'tsuki', 'big', 'ushiro_kind', 'nushi'];
export function odaiText(o) {
  const n = kanji(o.need);
  switch (o.id) {
    case 'ushiro': return '後ろから寄せて一匹';
    case 'pair': return `同じ子を${n}匹いっぺんに`;
    case 'double': return `いっぺんに${n}匹`;
    case 'chain': return `後ろ寄せを${n}連`;
    case 'sheet': return `一枚の紙で${n}回すくう`;
    case 'school': return `${nameOfKind(o.kind)}を${n}匹いっぺんに`;
    case 'usu': return '薄紙で一匹';
    case 'flow': return '流れに乗せて後ろから';
    case 'kani': case 'tsuki': return `${nameOfKind(o.kind)}を一匹`;
    case 'big': return '大物を一匹';
    case 'ushiro_kind': return `${nameOfKind(o.kind)}を後ろから`;
    case 'nushi': return `主に${n}度当てる`;
    default: return '';
  }
}

const TURN = 1.2;                    // 場が替わるあいだ(秒)
const CARD = 2.5;                    // のれんの後の名札(秒)
// のれんの左の端の位置(画面の幅を 1 として)。gfx/stage.js の curtain と同じ式
const ease = (v) => v * v * (3 - 2 * v), mix = (a, b, v) => a + (b - a) * v;
const clothX = (t) => (t < 0.4 ? mix(1.06, -0.18, ease(t / 0.4) * 0.35 + (t / 0.4) * 0.65) : t < 0.6 ? mix(-0.18, -0.40, (t - 0.4) / 0.2) : mix(-0.40, -1.82, (t - 0.6) / 0.4 * 0.65 + ease((t - 0.6) / 0.4) * 0.35));
// 字の動き: 布の端と一緒に入り、覆っている間は止まり、布と一緒に抜ける
const textX = (t) => (t < 0.4 ? clothX(t) - clothX(0.4) : t > 0.6 ? clothX(t) - clothX(0.6) : 0);
const CLOTH = { natsu: '#1d2a5c', yoimiya: '#8e2a1c', kawadoko: '#2f5434', yako: '#35245e', hiru: '#1f7fa8' };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createPlay(app) {
  const root = el('div', { class: 'screen play' });
  const clock = el('div', { class: 'clock' });
  const rest = fuda(T.rest, () => app.openPause(), 'small rest');
  // 線香: 場の残り。燃えて短くなり、残り 5 秒で赤く
  const stick = el('i'), senko = el('div', { class: 'senko', 'aria-hidden': 'true' }, stick);
  // 5 秒前の小札と、3・2・1
  const soonName = el('span'), soonNum = el('b'), soon = el('div', { class: 'soon', hidden: true }, soonName, soonNum);
  // のれんが抜けた後の名札(ふちに 2.5 秒)
  const cardTitle = el('b'), cardLine = el('span'), card = el('div', { class: 'card-turn', hidden: true }, cardTitle, cardLine);
  // 場が替わる瞬間の大きなのれん(指はそのまま下の水槽に届く)
  const turnTitle = el('b'), turnLine = el('span'), turnCloth = el('div', { class: 'turn-cloth' }, turnTitle, turnLine), turn = el('div', { class: 'turn', hidden: true }, turnCloth);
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
  // 懐の仕掛け(持っている数だけ)と、使っている物の残り。字は足さない
  const bag = el('div', { class: 'items' }), inUse = el('i', { class: 'item-use', hidden: true });
  const ghost = el('i', { class: 'item-ghost', hidden: true });
  const odaiBox = el('div', { class: 'odai', hidden: true }, el('em', {}, T.odai), odaiLine, odaiNum, stamp);
  root.append(layer, turn, el('div', { class: 'topbar' }, el('div', { class: 'time' }, clock, senko), rest), soon, card, odaiBox, coins, bag, scoopBtn, paperBtn, word, hint, ghost);

  const v = new THREE.Vector3();
  function toScreen(x, z, y = 0) {
    v.set(x, y, z).project(app.stage.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }

  let paperId = '', odaiKey = '', stampT = 0, finger = null, shownCoins = 0, pileN = -1, hintT = 0, novice = false, turnT = 0, cardT = 0, turned = -1, held = null, warned = -1, first = false, coinTimers = [];

  paperBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    const g = app.game;
    if (!g || app.opt.auto || g.state.over) return;
    const cur = g.state.paper ?? 'nami', i = PAPER_ORDER.indexOf(cur);
    if (g.state.poi.phase === 'water' || g.state.poi.phase === 'lift') return once('wait') ? say(T.paperWait, 1.6) : undefined;
    // たたいた 1 本に替える。いまの 1 本をたたいたら次の紙
    const hit = (app.stage.paperSpots?.() ?? []).sort((a, b) => Math.abs(a.x - e.clientX) - Math.abs(b.x - e.clientX))[0];
    if (hit && hit.id !== cur) { if (!g.setPaper(hit.id) && once('poor')) say(T.paperPoor, 2); return; }
    for (let k = 1; k < 3; k++) if (g.setPaper(PAPER_ORDER[(i + k) % 3])) return;
    if (once('poor')) say(T.paperPoor, 2);
  });
  const paperSay = (id) => once('paper:' + id) && say(`${T.papers[id][0]} ${T.sheets(app.game.state.paperCost?.[id] ?? PAPERS[id].cost)}  ${T.papers[id][1]}`, 2.6);

  function placePaperBtn() {
    const spots = app.stage.paperSpots?.() ?? [];
    if (!spots.length) return;
    const x0 = Math.min(...spots.map((s) => s.rect.x)), x1 = Math.max(...spots.map((s) => s.rect.x + s.rect.w));
    const y0 = Math.min(...spots.map((s) => s.rect.y)), y1 = Math.max(...spots.map((s) => s.rect.y + s.rect.h));
    const w = Math.max(64, x1 - x0), top = Math.max(y0, toScreen(0, 6.5).y + 8), h = Math.max(64, Math.min(innerHeight, y1) - top);
    Object.assign(paperBtn.style, { left: Math.max(0, Math.min(innerWidth - w, (x0 + x1 - w) / 2)) + 'px', width: w + 'px', top: Math.min(top, innerHeight - h) + 'px', height: h + 'px' });
  }

  // 案内の字は、はじめての夜に一度ずつ(生涯に 1 回)
  function once(id) {
    const seen = (app.prefs.hints ||= []);
    if (!novice || seen.includes(id)) return false;
    seen.push(id); app.savePrefs();
    return true;
  }
  function oyaji(id, left = 2) {
    const line = sayIn('hints', id, app.game?.state.venueSet);
    if (line && once(id)) say(`${T.oyaji}「${typeof line === 'function' ? line(left) : line}」`, 3.5);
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
    if (!soon.hidden) placeNotice(soon);
    if (!card.hidden) placeNotice(card);
    rest.style.marginTop = lan.x + 16 > innerWidth - 56 ? lan.y + 18 + 'px' : '';
    odaiBox.style.top = Math.round(toScreen(0, 6.5).y + 3) + 'px';   // 水槽の手前の枠の上
    placeItems();
  }

  function drawOdai(o) {
    const key = o ? o.id + o.kind + o.need : '';
    if (key !== odaiKey && stampT <= 0) {
      odaiKey = key; stamp.hidden = true;
      if (o) { odaiLine.textContent = odaiText(o); odaiBox.classList.remove('in'); void odaiBox.offsetWidth; odaiBox.classList.add('in'); }
    }
    odaiBox.hidden = !odaiKey;
    if (o && key === odaiKey) {
      const num = o.need > 1 && ['sheet', 'nushi', 'chain'].includes(o.id) ? `${Math.min(o.n, o.need)}/${o.need}` : '';
      if (odaiNum.textContent !== num) odaiNum.textContent = num;
    }
  }

  // ---- 仕掛け: さわると使う / 水へ引くとその場所に使う ----
  let bagKey = '', pull = null;
  const inWater = (t) => Math.abs(t.x) <= 4 && Math.abs(t.z) <= 6.5;
  const aim = (e) => app.stage.screenToTank(e.clientX, e.clientY - (e.pointerType === 'mouse' ? 0 : 40));   // 指の少し上に落とす
  function useItem(slot, at, node) {
    const g = app.game;
    if (!g || app.opt.auto || g.state.over || app.screen !== 'play') return;
    const r = g.useItem(slot, at);
    if (r.ok) app.persist();
    else if (node) { app.audio.play('deny'); node.classList.remove('no'); void node.offsetWidth; node.classList.add('no'); }
    bagKey = ''; drawItems(g.state);
  }
  function itemButton(id, slot) {
    const n = el('button', { type: 'button', class: 'item-btn', 'data-id': id, 'data-slot': slot, 'aria-label': ITEMS[id].name, html: itemIcon(id, 36) });
    n.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (pull || e.button > 0) return;
      pull = { id: e.pointerId, x: e.clientX, y: e.clientY, slot, moved: false };
      try { n.setPointerCapture(e.pointerId); } catch {}
    });
    n.addEventListener('pointermove', (e) => {
      if (!pull || e.pointerId !== pull.id) return;
      if (Math.hypot(e.clientX - pull.x, e.clientY - pull.y) > 14) pull.moved = true;
      if (!pull.moved) return;
      ghost.hidden = false; ghost.innerHTML = itemIcon(id, 44);
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY - (e.pointerType === 'mouse' ? 0 : 40) + 'px';
      ghost.classList.toggle('ok', inWater(aim(e)));
    });
    const end = (e, cancelled) => {
      if (!pull || e.pointerId !== pull.id) return;
      const moved = pull.moved; pull = null; ghost.hidden = true;
      if (cancelled) return;
      if (!moved) return useItem(slot, undefined, n);
      const t = aim(e);
      if (inWater(t)) useItem(slot, { x: t.x, z: t.z }, n);      // 水の外で離したら、使わない
    };
    n.addEventListener('pointerup', (e) => end(e, false));
    n.addEventListener('pointercancel', (e) => end(e, true));
    return n;
  }
  function drawItems(s) {
    const list = s.items ?? [], key = list.join(',');
    if (key !== bagKey && !pull) { bagKey = key; bag.replaceChildren(inUse, ...list.map(itemButton)); }
    const w = s.item;
    inUse.hidden = !w;
    if (w) {
      if (inUse.dataset.id !== w.id) { inUse.dataset.id = w.id; inUse.innerHTML = `<b>${itemIcon(w.id, 30)}</b>`; }
      const k = w.left == null || !w.dur ? 1 : Math.max(0, Math.min(1, w.left / w.dur));
      inUse.style.setProperty('--left', (k * 360).toFixed(0) + 'deg');
    } else inUse.dataset.id = '';
  }
  // 銭の山のすぐ上。せまい画面は、銭を下の 1 行にして空け、お題を少し上へずらす。
  // 寄進の小物がある時は、仕掛けと銭を下の 1 行に並べ、空いた帯に小物を置く
  function placeItems() {
    const has = bag.childElementCount > 1 || !inUse.hidden, button = app.save.settings.button && !scoopBtn.hidden;
    const rim = toScreen(0, 6.5).y, short = innerHeight - rim < 190;
    const trim = app.stage.kifu > 0 && !button && !odaiBox.classList.contains('nobox');
    if (!button) coins.classList.toggle('flat', trim || (has && short));
    bag.classList.toggle('small', short);
    coins.style.translate = '';
    const size = short ? 40 : 48;
    let c = coins.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top - 2, top;
    if (trim && has) {
      const w = bag.offsetWidth, all = w + 8 + c.width;
      coins.style.translate = (all / 2 - c.width / 2) + 'px 0';
      top = innerHeight - size - 4;
      x -= all / 2 - w / 2;
    } else {
      if (button) {
        const b = scoopBtn.getBoundingClientRect();
        if (Math.abs(b.left + b.width / 2 - x) < b.width / 2 + size) y = Math.min(y, b.top - 4);
      }
      top = Math.min(y - size, innerHeight - size - 2);
    }
    bag.style.left = x + 'px';
    bag.style.top = top + 'px';
    // お題の貼り紙は、仕掛けに重ねない
    const h = odaiBox.offsetHeight || 28, floor = has ? top : c.top;
    const odaiTop = has ? Math.min(rim + 3, top - h - 2) : rim + 3;
    odaiBox.style.top = Math.round(odaiTop) + 'px';
    const y0 = (odaiBox.hidden ? rim : odaiTop + h) + 2, room = floor - 2 - y0;
    app.stage.setTrimBox?.(trim && room >= 22 ? { x: innerWidth / 2 - Math.min(85, innerWidth * 0.22), y: y0, w: Math.min(170, innerWidth * 0.44), h: Math.min(room, 80) } : null);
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
    app.game.input({ ...(held = target(e)), down: true });
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId === finger && active()) app.game.input({ ...(held = target(e)), down: true }); });
  function up(e, cancelled) {
    if (e.pointerId !== finger) return;
    finger = null;
    if (!app.game) return;
    const t = target(e);
    app.game.input({ x: t.x, z: t.z });
    if (app.game.state.night.turning) { app.game.input({ down: false }); return; }   // 替わる間に離した指は、明けても入れない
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
  // すくった所に出す字は「+n」だけ(ほかは主の「あと三」)
  const bannerBottom = () => { const b = layer.querySelector('.banner'); return b ? b.offsetTop + b.offsetHeight : 0; };
  function float(text, x, z, cls = '', ms = 900, waited = false) {
    const under = bannerBottom();
    if (under && !waited) { setTimeout(() => float(text, x, z, cls, ms, true), 300); return; }
    const p = toScreen(x, z), R = Math.abs(p.y - toScreen(x, z - 1).y);
    const n = el('div', { class: 'float ' + cls }, text);
    layer.append(n);
    const top = Math.max(120, bannerBottom() + 26, noticeBottom() + 8), rim = toScreen(0, 6.5).y;
    // 同じ所に出る「あと三」と「+n」は、上下に分ける
    const gain = Math.max(top + 130, Math.min(p.y - R - 26, rim - 40));
    const y = cls.startsWith('gain') ? gain : gain - 58;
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
    for (const f of layer.querySelectorAll('.float')) if (parseFloat(f.style.top) < under) f.style.top = under + 'px';
    setTimeout(() => n.remove(), 800);
    app.slow(0.3);
  }
  function say(text, sec = 3) { hint.replaceChildren(...phrased(text)); hintT = sec; }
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
  // 場が替わる: 「其の二 灯ともし」と主役の一言。同じ場を 2 度は出さない
  function showTurn(index, name) {
    const s = app.game.state, set = s.venueSet ?? 'natsu';
    if (index === turned) return;
    turned = index; turnT = TURN;
    turnTitle.textContent = T.turn(index, name);
    turnLine.textContent = VENUE_LINES[set]?.[index] ?? '';
    // 字の大きさは文字数と幅で決めて、端で切れないように
    const w = Math.min(innerWidth, 560) - 32;
    turnTitle.style.fontSize = Math.floor(Math.min(56, w / (turnTitle.textContent.length * 1.1))) + 'px';
    turnLine.style.fontSize = Math.floor(Math.min(24, w / (turnLine.textContent.length * 1.12 || 1))) + 'px';
    turn.style.setProperty('--cloth', CLOTH[set] ?? CLOTH.natsu);
    cardTitle.textContent = turnTitle.textContent; cardLine.textContent = turnLine.textContent;
    soon.hidden = card.hidden = true; cardT = 0;
    turn.hidden = false; moveTurn(0);
  }
  // 字の位置は、のれんと同じ進み具合 t(0〜1)だけで決める
  function moveTurn(t) {
    if (reduced()) turnCloth.style.opacity = String(Math.max(0, Math.min(1, t / 0.2, (1 - t) / 0.2)));
    else turnCloth.style.transform = `translateX(${(textX(t) * innerWidth).toFixed(1)}px)`;
  }
  // 上の知らせ(小札・名札)は「休む」の札に重ねない。大文字や上がる字は、その下に出す
  function placeNotice(n) {
    const far = toScreen(0, -6.5).y + 4;
    n.style.top = Math.round(far) + 'px';
    const a = n.getBoundingClientRect(), b = rest.getBoundingClientRect();
    if (a.right > b.left - 6 && a.top < b.bottom + 6) n.style.top = Math.round(b.bottom + 6) + 'px';
  }
  function noticeBottom() {
    const n = !soon.hidden ? soon : !card.hidden ? card : null;
    const y = n ? n.offsetTop + n.offsetHeight : 0;
    root.style.setProperty('--under', y ? y + 8 + 'px' : '0px');
    return y;
  }
  // 場の残り: 線香、小札、舞台の提灯
  function countdown(s, dt) {
    const left = s.venue.timeLeft, k = Math.max(0, Math.min(1, left / (s.venue.span ?? CORE.night.venueTime)));
    stick.style.width = (k * 100).toFixed(1) + '%';
    // さわぎ・神輿・満月で時計が止まっている間は、札を引っこめる
    const name = !s.over && turnT <= 0 && !s.night.paused && left > 0 && left <= 5 ? s.night.next?.name ?? '' : '';
    senko.classList.toggle('hot', left <= 5);
    app.stage.setWarn?.(name ? 1 - left / 5 : 0);
    soon.hidden = !name;
    if (name) {
      if (soonName.textContent !== T.soon(name)) soonName.textContent = T.soon(name);
      placeNotice(soon);
      const n = left <= 3 ? Math.ceil(left) : 0;
      if (n !== warned) { warned = n; soonNum.textContent = n ? kanji(n) : ''; soonNum.classList.remove('pop'); void soonNum.offsetWidth; soonNum.classList.add('pop'); }
    }
    if (turnT > 0) {
      // のれんは芯の進み具合に合わせる(夜のはじめの 1 枚だけは、ここで数える)
      turnT = s.night.turning ? TURN * (1 - s.night.turning) : turnT - (app.screen === 'pause' ? 0 : dt);
      const t = Math.max(0, Math.min(1, 1 - turnT / TURN));
      app.stage.curtain?.(t, CLOTH[s.venueSet] ?? CLOTH.natsu);
      moveTurn(t);
      if (turnT <= 0) {
        turn.hidden = true;
        cardT = CARD; card.hidden = false; card.style.opacity = '1'; placeNotice(card);
        // 指を置いたままなら、そのまま続けられる
        if (finger != null && held) app.game.input({ ...held, down: true });
      }
    } else if (cardT > 0) {
      if (app.screen !== 'pause') cardT -= dt;
      card.style.opacity = String(Math.max(0, Math.min(1, cardT / 0.5)));
      if (cardT <= 0 || s.over || !soon.hidden) { cardT = 0; card.hidden = true; }
    }
    noticeBottom();
  }
  return {
    root, toScreen,
    begin() {
      finger = null; hintT = 0; pileN = -1; coinTimers = [];
      first = !app.save.tutorial; novice = !app.save.nights;
      turnT = 0; turned = -1; warned = -1; held = null; turn.hidden = soon.hidden = card.hidden = true; cardT = 0; root.style.setProperty('--under', '0px');
      shownCoins = app.game.state.coins;
      hint.hidden = word.hidden = true;
      bagKey = ''; pull = null; ghost.hidden = inUse.hidden = true; bag.replaceChildren(); delete bag.dataset.at;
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
    release() { finger = null; pull = null; ghost.hidden = true; },
    event(e) {
      const g = app.game, s = g.state;
      switch (e.type) {
        case 'venue_turn': showTurn(e.next.index, e.next.name); break;
        case 'scene_change': showTurn(e.index, e.name); break;
        case 'scoop':
          if (!reduced()) { canvas.classList.remove('zoom'); void canvas.offsetWidth; canvas.classList.add('zoom'); }
          break;
        case 'catch':
          if (first) { first = false; app.save.tutorial = true; app.persist(); word.hidden = true; }
          if (e.coins > 0) setTimeout(() => float('+' + e.coins, e.x, e.z, 'gain'), 120);
          break;
        case 'coin': flyCoins(e.n, e.x, e.z); break;
        case 'tear':
          if (navigator.userActivation?.hasBeenActive !== false && !app.opt.auto) navigator.vibrate?.(18);
          break;
        case 'hint': if (e.left !== 0) oyaji(e.id, e.left); break;
        case 'paper_open': if (once('paperOpen')) say(T.paperOpen, 4); break;
        case 'paper_change': if (e.reason !== 'coins') paperSay(e.id); else if (once('back')) say(T.paperBack, 2.4); break;
        case 'odai_done':
          stampT = 1.5; stamp.hidden = false;
          break;
        case 'nushi_hit':
          if (e.left > 0) float(T.left + kanji(e.left), e.x, e.z, 'nushi-left' + (e.by === 'you' ? ' you' : ''), 1200);
          break;
        case 'moon_full': banner(sayIn('big', 'moon', s.venueSet), 'gold'); break;
        case 'sawagi_start': banner(T.big[e.kind]); break;
        case 'mikoshi_start': banner(T.big.mikoshi, 'red'); break;
        case 'nushi_appear': banner(sayIn('big', 'nushi', s.venueSet)); break;
        case 'nushi_up': banner(T.big.nushiUp, 'gold'); break;
        case 'special': if (e.kind === 'fuku') banner(T.big.fuku, 'gold'); break;
        case 'omake': if (once('omake')) say(e.line, 3.2); break;
        default: break;
      }
    },
    update(dt) {
      const g = app.game;
      if (!g) return;
      const s = g.state;
      // 時刻 18:40 → 21:00(昼の縁日は 13:00 → 17:00)
      const hiru = s.venueSet === 'hiru';
      const min = (hiru ? 13 * 60 : 18 * 60 + 40) + Math.min(1, s.night.clock / (CORE.night.venueTime * 8)) * (hiru ? 240 : 140);
      const txt = `${Math.floor(min / 60)}:${String(Math.floor(min % 60 / 5) * 5).padStart(2, '0')}`;
      if (clock.textContent !== txt) clock.textContent = txt;
      // 銭は、古銭が山に届いてから増える
      const flying = layer.querySelector('.flycoin');
      if (s.coins < shownCoins || !flying) shownCoins = s.coins;
      else if (coinTimers.length) shownCoins = Math.min(s.coins, shownCoins + coinTimers.length);
      if (coinTimers.length) { coinTimers = []; coins.classList.remove('bump'); void coins.offsetWidth; coins.classList.add('bump'); }
      if (coinNum.textContent !== String(shownCoins)) coinNum.textContent = shownCoins;
      drawPile(shownCoins);
      drawItems(s);
      const at = [coinNum.textContent.length, innerWidth, innerHeight, bag.childElementCount, inUse.hidden, odaiBox.hidden, app.stage.kifu].join();
      if (bag.dataset.at !== at) { bag.dataset.at = at; placeItems(); }
      countdown(s, dt);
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
      const busy = !!layer.querySelector('.banner') || turnT > 0;
      const line = !busy && hintT > 0;
      const edge = toScreen(0, 6.5).y - 2 + 'px';
      hint.hidden = !line;
      word.hidden = busy || line || !w;
      if (w && word.textContent !== w) word.textContent = w;
      word.style.top = hint.style.top = edge;
    },
  };
}
