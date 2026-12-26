// はじめ・席えらび・休む・番付・設定
import { T as CORE } from '../core/tuning.js';
import { SPECIES } from '../core/species.js';
import { addToHachi, unlockedSets } from '../core/save.js';
import { el, fuda, paper, coinSvg, fishSvg } from './dom.js';
import { T, TITLE, NAMES } from './text.js';

export const nameOf = (kind) => SPECIES[kind]?.name ?? NAMES[kind] ?? kind;

export function titleScreen(app) {
  return el('div', { class: 'screen title' },
    el('h1', { class: 'logo' }, TITLE),
    el('div', { class: 'title-menu' },
      fuda(T.go, () => app.show('seats'), 'main'),
      el('div', { class: 'row' },
        fuda(T.zukan, () => app.show('zukan'), 'small'),
        fuda(T.hachi, () => app.show('hachi'), 'small'),
        fuda(T.settings, () => app.show('settings'), 'small'))));
}

export function seatScreen(app) {
  const root = el('div', { class: 'screen seats' });
  const open = unlockedSets(app.save);
  if (!open.includes(app.prefs.set)) app.prefs.set = open[open.length - 1];
  let seat = app.prefs.seat;

  const sets = el('div', { class: 'set-row' }, ...CORE.unlock.map((u) => {
    const ok = open.includes(u.id);
    const b = fuda(u.name, () => {
      if (!ok) return;
      app.prefs.set = u.id; app.savePrefs();
      sets.querySelectorAll('.fuda').forEach((n) => n.classList.toggle('on', n.dataset.id === u.id));
    }, 'set' + (ok ? '' : ' locked') + (u.id === app.prefs.set ? ' on' : ''));
    b.dataset.id = u.id;
    if (!ok) b.append(el('small', {}, T.locked + (u.need - app.save.bankTotal)));
    return b;
  }));

  const story = el('div', { class: 'story' });
  const seats = app.save.seats.map((s, i) => {
    const moons = el('div', { class: 'moons' }, ...(s.moon ? Array.from({ length: s.moon }, () => el('i', { html: fishSvg('#e9b44c', 26) })) : [el('small', {}, T.noMoon)]));
    return el('button', { class: 'seat s' + i, type: 'button', onclick: () => { if (seat === i) return go(); app.audio.play('ui_tap'); pick(i); } }, el('b', {}, T.seatNames[i]), moons);
  });
  function pick(i) {
    seat = i;
    seats.forEach((b, j) => b.classList.toggle('on', j === i));
    story.replaceChildren(paper('note', el('p', {}, app.save.seats[i].story)));
  }
  function go() { app.prefs.seat = seat; app.savePrefs(); app.audio.play('ui_ok'); app.startNight(seat, app.prefs.set); }

  const tank = el('div', { class: 'tankmap' }, el('div', { class: 'water', html: ['18% 22%', '62% 38%', '35% 63%', '70% 76%'].map((p, i) => `<i style="left:${p.split(' ')[0]};top:${p.split(' ')[1]};transform:rotate(${i * 77}deg)">${fishSvg(i === 2 ? '#2a1c24' : '#e8401c', 26)}</i>`).join('') }), ...seats);
  root.append(
    el('h2', {}, T.pickSet), sets,
    el('h2', {}, T.pickSeat), tank, story,
    el('p', { class: 'small-note' }, T.pickHint),
    el('div', { class: 'row' }, fuda(T.back, () => app.show('title'), 'small')));
  pick(seat);
  return root;
}

export function pauseScreen(app) {
  const root = el('div', { class: 'screen pause dim' });
  const body = el('div', { class: 'sheet-body' });
  let asked = false;
  function draw() {
    const s = app.save.settings;
    body.replaceChildren(
      fuda(T.resume, () => app.closePause(), 'main'),
      fuda(s.sound ? T.soundOn : T.soundOff, () => { s.sound = !s.sound; app.persist(); app.applySound(); draw(); }),
      el('h3', {}, T.howto),
      el('div', { class: 'row' }, ...[false, true].map((b) => fuda(b ? T.modeButton : T.modeRelease, () => { s.button = b; app.persist(); app.play.settings(); draw(); }, 'small' + (s.button === b ? ' on' : '')))),
      fuda(asked ? T.quitAsk : T.quit, () => { if (asked) app.quitNight(); else { asked = true; draw(); } }, 'small quit' + (asked ? ' red' : '')));
  }
  draw();
  root.append(paper('board', body));
  return root;
}

export function settingsScreen(app) {
  const root = el('div', { class: 'screen settings dim' });
  const body = el('div', { class: 'sheet-body' });
  let erase = 0;
  const choice = (label, options, get, set) => [el('h3', {}, label), el('div', { class: 'row' }, ...options.map(([val, text]) => fuda(text, () => { set(val); draw(); }, 'small' + (get() === val ? ' on' : ''))))];
  function draw() {
    const s = app.save.settings, p = app.prefs;
    const vol = el('input', { type: 'range', min: '0', max: '100', 'aria-label': T.volume });
    vol.value = Math.round(p.volume * 100);
    vol.addEventListener('input', () => { p.volume = vol.value / 100; app.savePrefs(); app.applySound(); });
    vol.addEventListener('change', () => app.audio.play('ui_tap'));
    body.replaceChildren(
      el('h2', {}, T.settings),
      el('h3', {}, T.volume), vol,
      el('div', { class: 'row' }, fuda(s.sound ? T.soundOn : T.soundOff, () => { s.sound = !s.sound; app.persist(); app.applySound(); draw(); }, 'small')),
      ...choice(T.control, [[false, T.modeRelease], [true, T.modeButton]], () => s.button, (b) => { s.button = b; app.persist(); }),
      ...choice(T.lefty, [[true, T.on], [false, T.off]], () => p.lefty, (b) => { p.lefty = b; app.savePrefs(); }),
      ...choice(T.quality, ['auto', 'high', 'mid', 'low'].map((q) => [q, T.q[q]]), () => p.quality, (q) => { p.quality = q; app.savePrefs(); app.applyQuality(); }),
      el('div', { class: 'row erase' }, fuda([T.erase, T.erase1, T.erase2, T.erased][erase], () => {
        if (erase === 3) return;
        erase++;
        if (erase === 3) app.eraseAll();
        draw();
      }, 'small' + (erase ? ' red' : ''))),
      el('div', { class: 'row' }, fuda(T.back, () => app.show('title'), 'main')));
  }
  draw();
  root.append(paper('board', body));
  return root;
}

const worth = (c) => (SPECIES[c.kind] ? SPECIES[c.kind].value / (SPECIES[c.kind].small ? 3 : 1) : 0) * 10 + c.size + (c.iro ? 2 : 0);
export const bestOf = (list) => list.filter((c) => !c.kogani).sort((a, b) => worth(b) - worth(a))[0] ?? list[0];

export function resultScreen(app, { result, fresh }) {
  const root = el('div', { class: 'screen result' });
  const best = bestOf(result.caught);
  const num = el('div', { class: 'big-num' }, '0');
  const parts = [];
  const add = (n) => { n.classList.add('step'); n.style.animationDelay = parts.length * 0.32 + 's'; parts.push(n); return n; };

  add(el('div', {}, el('h2', {}, T.board), el('p', { class: 'lead' }, result.early ? T.resultEarly : T.resultEnd)));
  add(el('div', { class: 'earned' }, el('span', {}, T.tookHome), el('div', { class: 'earned-row', html: coinSvg(34) }, num)));
  add(el('div', { class: 'best' }, best ? [el('span', {}, T.best), el('b', {}, nameOf(best.kind)), best.iro ? el('em', {}, T.iroMark) : null] : el('p', {}, T.nothing)));
  if (result.caught.length) {
    const count = new Map();
    for (const c of result.caught) { const k = c.kind + (c.iro ? '*' : ''); const e = count.get(k) || { c, n: 0 }; e.n++; count.set(k, e); }
    add(el('div', {}, el('h3', {}, T.caught), el('div', { class: 'thumbs' }, ...[...count.values()].map(({ c, n }) =>
      el('figure', {}, el('img', { src: app.portrait.thumb(c.kind, { iro: c.iro }), alt: nameOf(c.kind) }), el('figcaption', {}, '×' + n))))));
  }
  if (fresh.length) add(el('div', { class: 'news' }, el('h3', {}, T.newZukan), el('p', {}, fresh.map(nameOf).join('・'))));
  if (result.unlocked.length) add(el('div', { class: 'news unlock' }, el('h3', {}, T.newSet), el('p', {}, result.unlocked.map((id) => CORE.unlock.find((u) => u.id === id).name).join('・'))));

  // 金魚鉢へ入れる
  const picker = el('div', { class: 'picker', hidden: true });
  function openPicker() {
    const list = result.caught.filter((c) => !c.kogani);
    const msg = el('p', {}, app.save.hachi.length >= 8 ? T.bowlFull : T.bowlPick);
    const items = list.map((c) => {
      const b = el('button', { type: 'button', class: c.inBowl ? 'done' : '' }, el('img', { src: app.portrait.thumb(c.kind, { iro: c.iro }), alt: nameOf(c.kind) }), el('small', {}, nameOf(c.kind)));
      b.addEventListener('click', () => {
        if (c.inBowl) return;
        if (!addToHachi(app.save, c)) { msg.textContent = T.bowlFull; return; }
        c.inBowl = true; b.classList.add('done'); msg.textContent = T.bowlDone; app.audio.play('plop'); app.persist();
      });
      return b;
    });
    picker.replaceChildren(paper('board', el('div', { class: 'sheet-body' }, msg, el('div', { class: 'thumbs pick' }, ...items), fuda(T.sheetDone, () => { picker.hidden = true; }, 'main'))));
    picker.hidden = false;
  }

  const buttons = el('div', { class: 'result-buttons' },
    fuda(T.again, () => app.leaveResult('seats'), 'main'),
    el('div', { class: 'row' },
      result.caught.some((c) => !c.kogani) ? fuda(T.toBowl, openPicker, 'small') : null,
      fuda(T.home, () => app.leaveResult('title'), 'small')));
  const scroll = el('div', { class: 'result-scroll' }, ...parts);
  root.append(paper('banzuke', scroll, buttons), picker);

  // 銭を数え上げる(タップで飛ばせる)
  let start = null, skip = false;
  const tick = (t) => {
    if (!root.isConnected) return;
    start ??= t;
    const u = skip ? 1 : Math.min(1, Math.max(0, (t - start - 320) / 900));
    num.textContent = Math.round(result.coins * u);
    if (u < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  root.addEventListener('pointerdown', () => { skip = true; root.classList.add('skip'); });
  return root;
}
