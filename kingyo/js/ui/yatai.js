// 屋台通り(設計 32〜36 章)。景色は舞台の 'yatai'。ここは指の流し・持ち銭・品の札
import { ITEMS, BAG, POIS, SUMIKA, FOOD, NEST, KIFU_STEPS, buyItem, buyPoi, usePoi, buySumika, breed, takeChild, hinshu, donate, kifuStage, capacity, canBreed } from '../core/shop.js';
import { el, phrased, fuda, paper, coinSvg, pic } from './dom.js';
import { itemIcon, poiIcon, price, buyButton, portraitOf, sumikaIcon } from './goods.js';
import { T, NAMES } from './text.js';
import { SPECIES } from '../core/species.js';

const SHOPS = ['shikake', 'poi', 'sodate', 'fuda'];
const SOUND = { shikake: 'shop_shikake', poi: 'shop_poi', sodate: 'shop_sodate', fuda: 'shop_kishin' };
const nameOf = (k) => SPECIES[k]?.name ?? NAMES[k] ?? k;
export const GARA_TINT = { sakura: '#ff8fb0', sumie: '#8a8a90', kinran: '#f0b030', yozora: '#3b5bd0', garasu: '#8fe0f0', niji: '#b070e8' };

export function yataiScreen(app, { open = null } = {}) {
  const stage = app.stage, save = app.save;
  const root = el('div', { class: 'screen yatai' });
  const street = el('div', { class: 'street scrollable' });
  const bank = el('b');   // 持ち銭はここの 1 つだけ
  const purse = el('div', { class: 'yatai-purse', 'aria-label': T.purse }, el('span', { html: coinSvg(24) }), bank);
  const back = el('div', { class: 'footer' }, fuda(T.back, () => app.show('title'), 'main'));
  const sheet = el('div', { class: 'goods', hidden: true });
  root.append(street, purse, back, sheet);
  let shop = null, picks = [], sold = '';

  const spend = () => { bank.textContent = save.bank; };
  // 保存して描き直す。stored でない時も見た目は進める
  const done = (r, sound = 'buy') => {
    if (!r.ok) { app.audio.play('deny'); return draw(); }
    app.persist(); app.audio.play(sound); app.lock(250); draw();
    return r;
  };

  // ---- 通りを流す ----
  let drag = null;
  street.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, u: stage.yataiX, moved: false };
    try { street.setPointerCapture(e.pointerId); } catch {}
  });
  street.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 8 || Math.abs(e.clientY - drag.y) > 8) drag.moved = true;
    if (drag.moved) stage.setYataiX(drag.u - dx * stage.yataiDrag);
  });
  street.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = !drag.moved; drag = null;
    if (!tap) return;
    const id = stage.yataiAt(e.clientX, e.clientY);
    if (id) openShop(id);
  });
  street.addEventListener('pointercancel', () => { drag = null; });

  function openShop(id) {
    if (!SHOPS.includes(id)) return;
    shop = id; picks = []; sold = '';
    stage.focusYatai(id); app.audio.play(SOUND[id]); app.lock(300);
    draw();
  }
  function closeShop() { shop = null; stage.focusYatai(null); app.lock(); draw(); }

  // ---- 品の札 ----
  const row = (icon, name, effect, ...right) => el('li', {}, icon, el('div', { class: 'what' }, el('b', {}, name), effect ? el('span', {}, phrased(effect)) : null), el('div', { class: 'deal' }, ...right));
  const icon = (html, cls = '') => el('i', { class: 'icon ' + cls, html });

  const BOOKS = {
    shikake() {
      const bag = el('div', { class: 'bag', 'aria-label': T.bag }, ...Array.from({ length: BAG }, (_, i) => icon(save.items[i] ? itemIcon(save.items[i], 34) : '', 'slot')));
      const full = save.items.length >= BAG;
      return [el('div', { class: 'bag-row' }, el('span', {}, T.bag), bag, full ? el('em', {}, T.bagFull) : null), el('ul', {}, ...Object.entries(ITEMS).map(([id, it]) => {
        const li = row(icon(itemIcon(id, 40)), id === 'hanabi' && app.prefs.set === 'hiru' ? T.balloon : it.name, T.itemFx[id], price(it.price),
          full ? null : buyButton(app, { cost: it.price, onbuy: () => done(buyItem(save, id)) }));
        li.dataset.id = id; if (full) li.classList.add('dimmed');
        return li;
      }))];
    },
    poi() {
      return [el('ul', {}, ...Object.entries(POIS).map(([id, p]) => {
        const own = save.pois.own.includes(id), use = save.pois.use === id;
        const art = icon(poiIcon(id, 58), 'tap big');
        art.addEventListener('click', () => { app.audio.setPoi?.(id); app.audio.play('poi_' + id); });
        const li = row(art, p.name, id === 'momo' ? T.plainPoi : p.perk, own ? null : price(p.price),
          use ? el('em', { class: 'using' }, T.using) : own ? fuda(T.hold, () => { app.audio.setPoi?.(id); done(usePoi(save, id), 'poi_' + id); }, 'small') : buyButton(app, { cost: p.price, onbuy: () => { app.audio.setPoi?.(id); done(buyPoi(save, id)); } }));
        li.dataset.id = id; if (use) li.classList.add('on');
        return li;
      }))];
    },
    sodate() {
      const at = Object.keys(SUMIKA).indexOf(save.sumika);
      const homes = el('ul', {}, ...Object.entries(SUMIKA).map(([id, h], i) => {
        const li = row(icon(sumikaIcon(id) ?? homeArt(i)), h.name, T.holds(h.cap), i > at ? price(h.price) : null,
          i === at ? el('em', { class: 'using' }, T.using) : i < at ? el('em', {}, T.had) : i > at + 1 ? el('em', {}, T.later) : buyButton(app, { cost: h.price, onbuy: () => done(buySumika(save, id)) }));
        li.dataset.id = id; if (i === at) li.classList.add('on');
        return li;
      }));
      const feed = el('ul', {}, row(icon(itemIcon('esa', 40)), T.food, T.foodFx, price(FOOD.price), fuda(T.toPond, () => app.show('hachi', { feed: true }), 'small')));
      return [el('h3', {}, T.homes), homes, el('h3', {}, T.foodHead), feed, el('h3', {}, T.nest), ...nest(), el('h3', {}, T.book), book()];
    },
    fuda() {
      const stageNow = kifuStage(save), next = KIFU_STEPS[stageNow];
      const lamps = el('div', { class: 'kifu-lamps' }, ...KIFU_STEPS.map((_, i) => el('i', { class: i < stageNow ? 'on' : '' })));
      const gifts = [10, 50, 100, 'all'].map((n) => {
        const amount = n === 'all' ? save.bank : n;
        const give = () => {
          const r = donate(save, n);
          if (!r.ok) return done(r);
          app.persist(); app.lock(250);
          app.audio.play('kishin');
          if (r.up > 0) { sold = T.townUp[r.stage - 1]; app.audio.play('town_up', { delay: 0.35 }); app.audio.setKifu?.(r.stage); stage.setKifu(r.stage); }
          draw();
        };
        const label = n === 'all' ? T.all : n + '枚';
        if (amount <= 0 || amount > save.bank) return el('button', { class: 'fuda small poor', type: 'button', onclick: () => app.audio.play('deny') }, el('span', {}, label));
        // 大きく出す時は、もう一度
        const b = n === 'all' || n >= 100 ? buyButton(app, { cost: amount >= 100 ? amount : 0, label, onbuy: give }) : fuda(label, give, 'small');
        b.dataset.n = n;
        return b;
      });
      return [lamps, el('p', { class: 'kifu-next' }, next ? T.kifuNext(next - save.kifu) : T.kifuMax), el('div', { class: 'row gifts' }, ...gifts),
        el('p', { class: 'kifu-gift' }, phrased(T.kifuGift(stageNow))), sold ? el('p', { class: 'kifu-up' }, phrased(sold)) : null];
    },
  };

  const homeArt = (i) => `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">${[
    '<path d="M9 13h22c4 6 4 20-11 20S5 19 9 13z" fill="#8fd4e8" fill-opacity=".8" stroke="#2a6a82" stroke-width="2"/><path d="M8 13h24" stroke="#2a6a82" stroke-width="3" stroke-linecap="round"/>',
    '<path d="M4 14h32c2 12-6 21-16 21S2 26 4 14z" fill="#8fd4e8" fill-opacity=".8" stroke="#1c4a7a" stroke-width="2.4"/><path d="M3 14h34" stroke="#1c4a7a" stroke-width="3.4" stroke-linecap="round"/>',
    '<ellipse cx="20" cy="24" rx="18" ry="12" fill="#2f8aa4" stroke="#7a7468" stroke-width="4"/><circle cx="27" cy="21" r="5" fill="#5a9a48"/><path d="M11 25q4-3 8 0" stroke="#e8401c" stroke-width="3" fill="none" stroke-linecap="round"/>',
  ][i]}</svg>`;
  const tint = (c) => (c.gara ? GARA_TINT[c.gara] : { demekin: '#2a1c24', seibun: '#5a7a9a', chobi: '#2a1c24', tsuki: '#f0c04c', hinata: '#f0a030' }[c.kind] ?? '#e8401c');
  const colorOf = (c) => `<svg width="30" height="18" viewBox="0 0 40 24" aria-hidden="true"><path d="M3 12c5-9 17-10 23-2 4-4 8-6 12-7-2 5-2 13 0 18-4-1-8-3-12-7-6 8-18 7-23-2z" fill="${tint(c)}" stroke="#221a18" stroke-width=".8"/></svg>`;

  // その子の絵(種・柄・色ちがい)。撮れない時は焼いた絵
  const facePic = (c) => portraitOf(app, c) ?? pic(c.kind + (c.iro ? '*' : ''));
  // 寝床: 大きく育った金魚を 2 匹
  function nest() {
    const n = save.nest;
    if (n?.born) {
      return [el('p', {}, phrased(T.nestWait)), fuda(T.welcome, () => done(takeChild(save), 'birth'), 'small' + (save.hachi.length >= capacity(save) ? ' off' : ''))];
    }
    if (n) return [el('div', { class: 'nest-in' }, ...[n.a, n.b].map((u) => save.hachi.find((c) => c.uid === u)).filter(Boolean).map(facePic)), el('p', {}, phrased(T.nestBusy))];
    const grown = save.hachi.filter(canBreed);
    if (grown.length < 2) return [el('p', { class: 'sub' }, phrased(T.nestNeed))];
    const list = el('div', { class: 'parents' }, ...grown.map((c) => {
      const b = el('button', { type: 'button', class: picks.includes(c.uid) ? 'on' : '', 'data-uid': c.uid }, facePic(c), el('small', {}, nameOf(c.kind)));
      b.addEventListener('click', () => {
        app.audio.play('ui_tap');
        picks = picks.includes(c.uid) ? picks.filter((u) => u !== c.uid) : [...picks.slice(-1), c.uid];
        draw();
      });
      return b;
    }));
    const go = picks.length === 2 ? el('div', { class: 'row nest-go' }, price(NEST.price), buyButton(app, { cost: NEST.price, label: T.toNest, onbuy: () => { done(breed(save, picks[0], picks[1])); picks = []; draw(); } })) : el('p', { class: 'sub' }, T.nestPick);
    return [list, go];
  }
  // 品種帳: 手がかりだけ。見つけた柄は色が入る
  function book() {
    return el('div', { class: 'book' }, ...hinshu(save).map((g) => el('figure', { class: g.found ? 'found' : '' },
      (g.found && portraitOf(app, { kind: 'wakin', gara: g.id })) || el('i', { html: colorOf({ kind: 'wakin' }) }), el('b', {}, g.found ? g.name : '?'), el('figcaption', {}, phrased(g.hint)))));
  }

  function frame() {
    const h = innerHeight, board = sheet.querySelector('.paper');
    if (!board || innerWidth > h) return stage.yatai?.setWindow(null);
    stage.yatai?.setWindow((purse.getBoundingClientRect().bottom + 2) / h, (sheet.getBoundingClientRect().bottom - board.offsetHeight - 2) / h);
  }
  function draw() {
    spend();
    sheet.hidden = !shop;
    back.hidden = !!shop;
    root.dataset.shop = shop ?? '';
    if (!shop) return;
    const old = sheet.querySelector('.goods-scroll'), top = old && old.dataset.shop === shop ? old.scrollTop : 0;
    const scroll = el('div', { class: 'goods-scroll scrollable', 'data-shop': shop }, ...BOOKS[shop]().filter(Boolean));
    sheet.replaceChildren(paper('board', el('div', { class: 'sheet-body' }, el('h2', {}, T.shopNames[shop]), scroll, fuda(T.close, closeShop, 'small'))));
    scroll.scrollTop = top;
    frame();
  }

  // 寄進で段が上がると、舞台がカメラを引いて増えた物を立てる。その間は紙と札をしまって景色を見せる
  let rising = false;
  root.tick = () => {
    const up = !!stage.yatai?.rising;
    if (up === rising) return;
    rising = up;
    sheet.hidden = up || !shop; back.hidden = up || !!shop;
    if (!up) app.lock(250);
  };
  root.openShop = openShop; root.closeShop = closeShop;
  root.start = () => { if (open) openShop(open); };
  root.destroy = () => { stage.yatai?.setWindow(null); stage.focusYatai(null, true); };
  draw();
  return root;
}
