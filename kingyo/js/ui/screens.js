// はじめ・席えらび・休む・番付・設定
import { T as CORE } from '../core/tuning.js';
import { SPECIES } from '../core/species.js';
import { addToHachi, unlockedSets, seatStory, capacity } from '../core/save.js';
import { ITEMS, POIS, BAG, usePoi } from '../core/shop.js';
import { itemIcon, poiIcon, portraitOf } from './goods.js';
import { el, phrased, fuda, paper, coinSvg, fishSvg, pic } from './dom.js';
import { T, TITLE, NAMES, say } from './text.js';
import { GARA_TINT } from './yatai.js';

export const nameOf = (kind) => SPECIES[kind]?.name ?? NAMES[kind] ?? kind;
// 主は姿で名が変わる(昼は空くじら)
const nameOfCatch = (c) => (c.variant === 'sora' ? NAMES.sora : nameOf(c.kind));

// 桶へ引くとやめられる、の絵
const bucketGuide = () => el('figure', { class: 'bucket-guide' }, el('div', { html: `<svg width="150" height="62" viewBox="0 0 150 62" aria-hidden="true">
<rect x="46" y="2" width="90" height="36" rx="3" fill="#1c5a6c" stroke="#7a3e1e" stroke-width="4"/>
<circle cx="98" cy="17" r="10" fill="#f6efd8" stroke="#e8507a" stroke-width="3"/>
<circle cx="24" cy="46" r="13" fill="#15465a" stroke="#8a5424" stroke-width="5"/>
<path d="M88 26C74 46 58 50 45 48" fill="none" stroke="#d8432a" stroke-width="3" stroke-dasharray="6 5" stroke-linecap="round"/>
<path d="M50 41l-9 7 10 6" fill="none" stroke="#d8432a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>` }), el('figcaption', {}, T.toBucket));

// 寄せ方の絵: 前からでも後ろからでも、乗れば取れる
const chaseGuide = () => el('figure', { class: 'bucket-guide' }, el('div', { html: `<svg width="150" height="62" viewBox="0 0 150 62" aria-hidden="true">
<path d="M62 31c8-10 22-10 30 0-8 10-22 10-30 0z M64 31l-12-9c2 6 2 12 0 18z" fill="#e8401c"/>
<circle cx="85" cy="28" r="2" fill="#221a18"/>
<circle cx="18" cy="31" r="13" fill="#f6efd8" stroke="#e8507a" stroke-width="3"/>
<path d="M34 31h12m-6-6 7 6-7 6" fill="none" stroke="#d8432a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="132" cy="31" r="13" fill="#f6efd8" stroke="#e8507a" stroke-width="3"/>
<path d="M115 31h-14m6-6-7 6 7 6" fill="none" stroke="#d8432a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>` }), el('figcaption', {}, T.chase));

export function titleScreen(app) {
  return el('div', { class: 'screen title' },
    el('h1', { class: 'logo' }, TITLE),
    el('div', { class: 'title-menu' },
      fuda(say('go', app.prefs.set), () => app.show('seats'), 'main'),
      fuda(T.yatai, () => app.show('yatai'), 'small to-yatai'),
      el('div', { class: 'row' },
        fuda(T.zukan, () => app.show('zukan'), 'small'),
        fuda(T.hachi, () => app.show('hachi'), 'small'),
        fuda(T.settings, () => app.show('settings'), 'small'))));
}

export function seatScreen(app) {
  const root = el('div', { class: 'screen seats' });
  const words = () => {
    const set = app.prefs.set;
    document.body.dataset.set = set;
    setHead.textContent = say('pickSet', set);
    for (const n of root.querySelectorAll('.moons small')) n.textContent = say('noMoon', set);
  };
  const setHead = el('h2');
  const open = unlockedSets(app.save);
  if (!open.includes(app.prefs.set)) app.prefs.set = open[open.length - 1];
  let seat = app.prefs.seat;
  const setNote = el('p', { class: 'set-note' }, T.setNote[app.prefs.set]);

  const sets = el('div', { class: 'set-row' }, ...CORE.unlock.map((u) => {
    const ok = open.includes(u.id);
    const b = fuda(u.name, () => {
      if (!ok || app.prefs.set === u.id) return;
      app.prefs.set = u.id; app.savePrefs();
      sets.querySelectorAll('.fuda').forEach((n) => n.classList.toggle('on', n.dataset.id === u.id));
      setNote.textContent = T.setNote[u.id];
      words(); app.previewSet();
    }, 'set set-' + u.id + (ok ? '' : ' locked') + (u.id === app.prefs.set ? ' on' : ''));
    b.dataset.id = u.id;
    if (!ok) b.append(el('small', {}, T.locked + (u.need - app.save.bankTotal)));
    return b;
  }));

  const story = el('div', { class: 'story' });
  const seats = app.save.seats.map((s, i) => {
    const moons = el('div', { class: 'moons' }, ...(s.moon ? Array.from({ length: s.moon }, () => el('i', { html: fishSvg('#e9b44c', 26) })) : [el('small', {}, T.noMoon)]));
    return el('button', { class: 'seat s' + i, type: 'button', onclick: () => { app.audio.play('ui_tap'); pick(i); } }, el('b', {}, T.seatNames[i]), moons);
  });
  function pick(i) {
    seat = i;
    seats.forEach((b, j) => b.classList.toggle('on', j === i));
    story.replaceChildren(paper('note', el('p', {}, phrased(seatStory(i, app.prefs.set)))));
  }
  // 持っていくポイと懐。ポイは持っている中から替える。懐はさわると仕掛け屋へ
  const kit = el('div', { class: 'kit' });
  function drawKit() {
    const own = app.save.pois.own, use = app.save.pois.use;
    const poiBtn = el('button', { type: 'button', class: 'kit-poi', 'aria-label': T.yourPoi, onclick: () => {
      if (own.length < 2) return app.show('yatai', { open: 'poi' });
      const next = own[(own.indexOf(app.save.pois.use) + 1) % own.length];
      usePoi(app.save, next); app.persist(); app.audio.setPoi?.(next); app.audio.play('poi_' + next); drawKit();
    } }, el('i', { html: poiIcon(use, 34) }), el('span', {}, POIS[use].name));
    const bag = el('button', { type: 'button', class: 'kit-bag', 'aria-label': T.bag, onclick: () => app.show('yatai', { open: 'shikake' }) }, el('span', {}, T.bag),
      ...Array.from({ length: BAG }, (_, i) => el('i', { class: 'slot', html: app.save.items[i] ? itemIcon(app.save.items[i], 28) : '' })));
    kit.replaceChildren(poiBtn, bag);
  }
  drawKit();
  function go() { app.prefs.seat = seat; app.savePrefs(); app.startNight(seat, app.prefs.set); }

  const tank = el('div', { class: 'tankmap' }, el('div', { class: 'water', html: ['18% 22%', '62% 38%', '35% 63%', '70% 76%'].map((p, i) => `<i style="left:${p.split(' ')[0]};top:${p.split(' ')[1]};transform:rotate(${i * 77}deg)">${fishSvg(i === 2 ? '#2a1c24' : '#e8401c', 26)}</i>`).join('') }), ...seats);
  root.append(
    setHead, sets, setNote,
    el('h2', {}, T.pickSeat), tank, story, kit,
    el('div', { class: 'row seat-go' }, fuda(T.back, () => app.show('title'), 'small'), fuda(T.start, go, 'main')));
  pick(seat);
  words();
  return root;
}

export function pauseScreen(app) {
  const root = el('div', { class: 'screen pause dim' });
  const body = el('div', { class: 'sheet-body' });
  let asked = false;
  function draw() {
    const s = app.save.settings, set = app.game?.state.venueSet;
    if (asked) {
      body.replaceChildren(
        el('h3', {}, say('quitHead', set)),
        fuda(say('quitAsk', set), () => app.quitNight(), 'small quit red confirm'),
        fuda(T.keep, () => { asked = false; app.lock(); draw(); }, 'main keep'));
      return;
    }
    body.replaceChildren(
      fuda(T.resume, () => app.closePause(), 'main'),
      fuda(s.sound ? T.soundOn : T.soundOff, () => { s.sound = !s.sound; app.persist(); app.applySound(); draw(); }),
      el('h3', {}, T.howto),
      el('div', { class: 'guides' }, chaseGuide(), bucketGuide()),
      el('div', { class: 'row' }, ...[false, true].map((b) => fuda(b ? T.modeButton : T.modeRelease, () => { s.button = b; app.persist(); app.play.settings(); draw(); }, 'small' + (s.button === b ? ' on' : '')))),
      fuda(say('quit', set), () => { asked = true; app.lock(600); draw(); }, 'small quit'));
  }
  draw();
  root.append(paper('board', body));
  return root;
}

export function settingsScreen(app) {
  const root = el('div', { class: 'screen settings dim' });
  const body = el('div', { class: 'sheet-body' });
  let erase = 0;
  // 消す確認は別の札を重ねて出す。赤い札の位置は毎回変える
  const ask = el('div', { class: 'screen confirm dim', hidden: true });
  function drawAsk() {
    ask.hidden = erase !== 1 && erase !== 2;
    if (ask.hidden) return;
    const yes = fuda(erase === 1 ? T.erase1 : T.erase2, () => {
      if (++erase === 3) app.eraseAll();
      app.lock(600); drawAsk(); if (erase === 3) draw();
    }, 'small red confirm');
    const no = fuda(T.keep, () => { erase = 0; app.lock(); drawAsk(); }, 'main keep');
    ask.replaceChildren(paper('board', el('div', { class: 'sheet-body' }, el('h3', {}, T.erase), ...(erase === 1 ? [yes, no] : [no, yes]))));
  }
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
      el('div', { class: 'guides' }, chaseGuide(), bucketGuide()),
      ...choice(T.lefty, [[true, T.on], [false, T.off]], () => p.lefty, (b) => { p.lefty = b; app.savePrefs(); }),
      ...choice(T.quality, ['auto', 'high', 'mid', 'low'].map((q) => [q, T.q[q]]), () => p.quality, (q) => { p.quality = q; app.savePrefs(); app.applyQuality(); }),
      el('div', { class: 'row' }, fuda(T.back, () => app.show('title'), 'main')),
      el('div', { class: 'row erase' }, fuda(erase === 3 ? T.erased : T.erase, () => {
        if (erase === 3) return;
        erase = 1; app.lock(600); drawAsk();
      }, 'small' + (erase === 3 ? ' red' : ''))));
  }
  draw();
  root.append(paper('board', body), ask);
  return root;
}

const worth = (c) => (SPECIES[c.kind] ? SPECIES[c.kind].value / (SPECIES[c.kind].small ? 3 : 1) : 0) * 10 + c.size + (c.iro ? 2 : 0);
export const bestOf = (list) => list.filter((c) => !c.kogani).sort((a, b) => worth(b) - worth(a))[0] ?? list[0];

// 屋台通りで、いま買える物があるか
const canBuy = (save) => (save.items.length < BAG && Object.values(ITEMS).some((i) => save.bank >= i.price))
  || Object.entries(POIS).some(([id, p]) => !save.pois.own.includes(id) && save.bank >= p.price);

export function resultScreen(app, { result, fresh }) {
  const root = el('div', { class: 'screen result' });
  const set = app.nightSet;
  const best = bestOf(result.caught);
  const num = el('div', { class: 'big-num' }, '0');
  const parts = [];
  const add = (n) => { n.classList.add('step'); n.style.animationDelay = parts.length * 0.32 + 's'; parts.push(n); return n; };

  const banked = result.banked !== false, take = banked ? result.coins : 0;
  add(el('div', {}, el('h2', {}, say('board', set)), el('p', { class: 'lead' }, !banked ? say('watched', set) : result.early ? T.resultEarly : say('resultEnd', set))));
  add(el('div', { class: 'earned' }, el('span', {}, T.tookHome), el('div', { class: 'earned-row', html: coinSvg(34) }, num)));
  if (result.unlocked.length) add(el('div', { class: 'news unlock' }, el('h3', {}, T.newSet), el('p', {}, result.unlocked.map((id) => CORE.unlock.find((u) => u.id === id).name).join('・'))));
  const next = CORE.unlock.find((u) => u.need > app.save.bankTotal);
  if (next) add(el('p', { class: 'next-set' }, T.nextSet(next.name, next.need - app.save.bankTotal)));
  if (result.odaiTotal || result.odai != null) add(el('div', { class: 'odai-result' }, el('p', {}, T.odaiResult(result.odai ?? 0, result.odaiTotal ?? 8)), result.odaiBonus ? el('p', { class: 'bonus' }, T.odaiBonus(result.odaiBonus)) : null));
  if (best) add(el('div', { class: 'best' }, el('span', {}, say('best', set)), el('b', {}, nameOfCatch(best)), best.iro ? el('em', {}, T.iroMark) : null));
  else if (banked) add(el('div', { class: 'best' }, el('p', {}, say('nothing', set))));
  if (app.saveFailed) add(el('p', { class: 'save-fail' }, T.saveFail));
  if (fresh.length) add(el('div', { class: 'news' }, el('h3', {}, T.newZukan), el('p', {}, fresh.map(nameOf).join('・'))));

  // すくった生き物は、流れる中身の外に 1 列で(いつも見える)
  let strip = null;
  if (result.caught.length) {
    const count = new Map();
    for (const c of result.caught) { const k = c.kind + (c.iro ? '*' : ''); const e = count.get(k) || { c, n: 0 }; e.n++; count.set(k, e); }
    strip = el('div', { class: 'caught-strip step', 'aria-label': T.caught }, el('div', { class: 'thumbs' }, ...[...count.values()].map(({ c, n }) =>
      el('figure', {}, pic(c.kind + (c.iro ? '*' : ''), nameOf(c.kind)), el('figcaption', {}, '×' + n)))));
  }

  // 金魚鉢へ入れる
  const picker = el('div', { class: 'picker', hidden: true });
  function openPicker() {
    const groups = new Map();
    for (const c of result.caught) {
      if (c.kogani) continue;
      const k = c.kind + (c.iro ? '*' : '');
      (groups.get(k) ?? groups.set(k, []).get(k)).push(c);
    }
    const list = [...groups.values()].flatMap((g) => g.sort((a, b) => b.size - a.size).slice(0, 3));
    const msg = el('p', {}, app.save.hachi.length >= capacity(app.save) ? T.bowlFull : T.bowlPick);
    const items = list.map((c) => {
      const b = el('button', { type: 'button', class: c.inBowl ? 'done' : '' }, pic(c.kind + (c.iro ? '*' : ''), nameOf(c.kind)), el('small', {}, nameOf(c.kind)));
      b.addEventListener('click', () => {
        if (c.inBowl) return;
        if (!addToHachi(app.save, c)) { msg.textContent = T.bowlFull; return; }
        c.inBowl = true; b.classList.add('done'); app.audio.play('plop'); msg.textContent = app.persist() ? T.bowlDone : T.saveFail;
      });
      return b;
    });
    picker.replaceChildren(paper('board', el('div', { class: 'sheet-body' }, msg, el('div', { class: 'thumbs pick' }, ...items), fuda(T.sheetDone, () => { picker.hidden = true; app.lock(); }, 'main'))));
    picker.hidden = false;
    app.lock();
  }

  // 屋台通りへ。はじめの 2 夜は、買える物がある時だけ、そっと
  const early = app.save.nights <= 2;
  const street = early && !canBuy(app.save) ? null : fuda(T.toYatai, () => leave('yatai'), 'small to-yatai' + (early ? ' glow' : ''));
  // 生まれた子は、番付のあとで 1 度だけ見せる
  const born = result.born;
  let birthSeen = !born;
  const birth = el('div', { class: 'screen birth dim', hidden: true });
  function leave(to) {
    if (birthSeen) return app.leaveResult(to);
    birthSeen = true;
    const still = portraitOf(app, born) ?? el('i', { html: fishSvg(GARA_TINT[born.gara] ?? '#e8401c', 120) });
    const port = app.portrait;
    const face = el('div', { class: 'birth-pic pond' }, still, port.canvas,
      ...Array.from({ length: 12 }, (_, i) => el('i', { class: 'spark', style: `left:${8 + (i * 37) % 84}%;top:${8 + (i * 53) % 80}%;animation-delay:${(i * 0.23).toFixed(2)}s` })));
    port.canvas.className = 'live';
    let swim = null, t = 0;
    port.prepare({ kind: born.kind, seed: born.seed, size: 1, iro: born.iro, gara: born.gara ?? undefined }).then((e) => { swim = e; }).catch((err) => console.warn('birth', err));
    root.tick = (dt) => {
      if (!swim || !face.isConnected) return;
      port.tick(dt); t += dt;
      const { model, scene, half } = swim, r = half * 0.22, w = 1.1;
      model.group.position.set(Math.sin(t * w) * r, 0, Math.cos(t * w) * r);
      model.group.rotation.y = t * w + Math.PI / 2;
      model.update(dt, { speed: 1.1, turn: w, alert: 0 });
      const box = face.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
      if (!box.width) return;
      port.size(Math.round(box.width * d), Math.round(box.height * d), half + r * 0.7);
      port.draw(scene);
      face.classList.add('ready');
    };
    // 新しい柄は、品種帳に入る所を見せる
    const page = born.first && born.gara ? el('figure', { class: 'birth-book' }, portraitOf(app, born), el('figcaption', {}, el('b', {}, T.gara[born.gara]), el('span', {}, T.newGara))) : null;
    birth.replaceChildren(paper('board', el('div', { class: 'sheet-body' }, el('h2', {}, result.bornWaiting ? T.bornWaiting : T.born), face,
      el('p', {}, nameOf(born.kind) + (born.gara ? ' ・ ' + T.gara[born.gara] : '')), page,
      fuda(T.welcome, () => app.leaveResult(to), 'main'))));
    birth.hidden = false;
    app.audio.play('birth'); if (born.first) app.audio.play('pattern', { delay: 0.7 });
    app.lock(600);
  }
  const buttons = el('div', { class: 'result-buttons' },
    fuda(say('again', set), () => leave('seats'), 'main'),
    el('div', { class: 'row' },
      street,
      result.caught.some((c) => !c.kogani) ? fuda(T.toBowl, openPicker, 'small') : null,
      fuda(T.home, () => leave('title'), 'small')));
  const scroll = el('div', { class: 'result-scroll' }, ...parts);
  root.append(paper('banzuke', ...[scroll, strip, buttons].filter(Boolean)), picker, birth);

  // 銭を数え上げる(タップで飛ばせる)
  let start = null, skip = false;
  const tick = (t) => {
    if (!root.isConnected) return;
    start ??= t;
    const u = skip ? 1 : Math.min(1, Math.max(0, (t - start - 320) / 900));
    num.textContent = Math.round(take * u);
    if (u < 1) requestAnimationFrame(tick);
  };
  root.start = () => requestAnimationFrame(tick);     // 画面に出た時に呼ぶ(組み立ては先に済ませておける)
  root.addEventListener('pointerdown', () => { skip = true; root.classList.add('skip'); });
  return root;
}
