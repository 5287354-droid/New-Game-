// 図鑑と、うちの金魚鉢。どちらも本物の 3D が泳ぐ
import { SPECIES } from '../core/species.js';
import { removeFromHachi, buyKazari, placeKazari, KAZARI } from '../core/save.js';
import { el, phrased, fuda, paper, coinSvg, pic } from './dom.js';
import { price } from './goods.js';
import { feed, FOOD } from '../core/shop.js';
import { T, ZUKAN, KIND_ORDER, NAMES, say } from './text.js';
import { nameOf } from './screens.js';
import { makeModel } from '../bridge.js';

const cm = (kind, size) => kind === 'nushi' ? Math.round(72 * size) : Math.round((SPECIES[kind]?.len ?? 1.3) * size * 5.5 * 10) / 10;

// 札に入らない長い名前は、まん中で 2 行にする
const halved = (n) => (n.length < 8 ? n : n.slice(0, Math.ceil(n.length / 2)) + '\n' + n.slice(Math.ceil(n.length / 2)));

export function zukanScreen(app) {
  const root = el('div', { class: 'screen zukan full' });
  const port = app.portrait;
  let open = null, shown = null, seq = 0, t = 0, timer = 0;
  // 夜の主は、見たことのある姿で
  const looks = (k) => ({ kind: k, seed: 5, size: 1, iro: false, variant: k === 'nushi' ? app.save.zukan.nushi?.variants?.[0] : undefined });
  const keyOf = (c) => c.variant && c.variant !== 'nishiki' ? c.kind + ':' + c.variant : c.kind;
  const sora = (k) => k === 'nushi' && looks(k).variant === 'sora';
  const titleOf = (k) => (sora(k) ? NAMES.sora : nameOf(k));
  const grid = el('div', { class: 'grid' }, ...KIND_ORDER.map((k, i) => {
    const e = app.save.zukan[k];
    return el('button', { type: 'button', class: 'card' + (e ? '' : ' unseen') + (T.rareNote[k] ? ' rare' : ''), 'data-kind': k, onclick: () => { app.audio.play('paper'); show(i); } },
      pic(keyOf(looks(k))), el('span', {}, e ? halved(titleOf(k)) : '???'));
  }));
  const detail = el('div', { class: 'detail dim', hidden: true });
  const wrap = (i) => (i + KIND_ORDER.length) % KIND_ORDER.length;

  function close() { seq++; clearTimeout(timer); shown = null; open = null; detail.hidden = true; }
  // となりの 1 枚も、手があいた時に用意しておく
  const neighbours = (i) => { timer = setTimeout(() => { port.prepare(looks(KIND_ORDER[wrap(i + 1)])); port.prepare(looks(KIND_ORDER[wrap(i - 1)])); }, 250); };
  function show(i) {
    close();
    open = wrap(i);
    const mine = seq, at = open, k = KIND_ORDER[open], e = app.save.zukan[k];
    t = 0;
    port.canvas.className = 'live' + (e ? '' : ' shadow');
    const rows = e ? [
      [T.zukanMax, e.max ? cm(k, e.max) + 'cm' : T.zukanSeen],
      [T.zukanCount, String(e.n)],
      [T.zukanIro, e.iro ? T.zukanIroYes : T.zukanIroNo],
    ] : [];
    // まず焼いた絵をすぐ出し、泳ぐ 3D は用意ができたら入れ替える
    const pond = el('div', { class: 'pond' + (e ? '' : ' hidden-one' + (T.rareNote[k] ? ' rare' : '')) }, pic(keyOf(looks(k))), port.canvas);
    detail.replaceChildren(paper('page',
      el('div', { class: 'sheet-body' },
        el('h2', {}, e ? titleOf(k) : T.unknown),
        pond,
        el('p', { class: 'desc' }, phrased(e ? (sora(k) ? ZUKAN.sora : ZUKAN[k]) : T.rareNote[k] ?? T.unknownNote)),
        e?.variants?.length ? el('p', { class: 'variants' }, T.nushiSeenAs + ': ' + e.variants.map((v) => T.nushiNames[v]).join('・')) : null,
        el('dl', {}, ...rows.map(([a, b]) => [el('dt', {}, a), el('dd', {}, b)])),
        el('div', { class: 'row' }, fuda(T.prev, () => show(at - 1), 'small'), fuda(T.close, close, 'small'), fuda(T.next, () => show(at + 1), 'small')))));
    detail.hidden = false;
    port.prepare(looks(k)).then((entry) => {
      if (mine !== seq || !root.isConnected) return;
      shown = { ...entry, pond };
      neighbours(at);
    }).catch((err) => console.warn('zukan', k, err));
  }
  root.append(el('h2', {}, T.zukan), grid, el('div', { class: 'footer' }, fuda(T.back, () => app.show('title'), 'main')), detail);
  // はじめの 1 匹を裏で用意(シェーダーは種をこえて使い回せる)
  timer = setTimeout(() => port.prepare(looks(KIND_ORDER[0])), 300);
  root.tick = (dt) => {
    if (!shown) return;
    port.tick(dt); t += dt;
    const { model, scene, half, pond } = shown, r = 0.55, w = 0.75;
    model.group.position.set(Math.sin(t * w) * r, 0, Math.cos(t * w) * r);
    model.group.rotation.y = t * w + Math.PI / 2;
    model.update(dt, { speed: 0.9, turn: w, alert: 0 });
    const box = pond.getBoundingClientRect();
    if (!box.width) return;
    const d = Math.min(2, devicePixelRatio || 1);
    port.size(Math.round(box.width * d), Math.round(box.height * d), half + r * 0.8);
    port.draw(scene);
    pond.classList.add('ready');
  };
  root.destroy = close;
  return root;
}

// 金魚鉢は本物の水の画面(舞台の 'hachi')。その上に字と札だけを重ねる
export function hachiScreen(app, { feed: feeding = false } = {}) {
  const root = el('div', { class: 'screen hachi' });
  const stage = app.stage, H = stage.hachi, R = H.swim;
  // 泳ぐ範囲は水面の形いっぱいの楕円。2〜3 匹ずつの群れが、奥と手前に分かれてゆっくり巡る
  const RX = H.pond ? Math.max(R, H.pond[0] * 0.86) : R, RZ = H.pond ? Math.max(R, H.pond[1] * 0.84) : R;
  const shrink = () => { const n = app.save.hachi.length; return n > 18 ? 0.52 : n > 12 ? 0.64 : n > 8 ? 0.82 : 1; };
  let clock = 0;
  const homeOf = (i, n) => {
    const g = Math.floor(i / 3), groups = Math.ceil(n / 3);
    const a = g * 2.39996 + clock * (g % 2 ? 0.07 : -0.06), d = groups > 1 ? Math.sqrt((g + 0.5) / groups) * 0.96 : 0.3;
    const k = (i % 3) * 2.094 + g;
    return { x: Math.cos(a) * d * RX + Math.cos(k) * 0.45, z: Math.sin(a) * d * RZ + Math.sin(k) * 0.45 };
  };
  const water = el('div', { class: 'water-touch' });
  const tag = el('div', { class: 'tag' });
  let fish = [], call = null;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clear = () => { for (const f of fish) { stage.removeCreature(f.m); f.m.dispose(); } fish = []; };
  function load() {
    clear();
    fish = app.save.hachi.map((c, i) => {
      const home = homeOf(i, app.save.hachi.length);
      const m = makeModel(app.theme, c);
      stage.addCreature(m);
      return { c, i, m, x: home.x, z: home.z, h: rand(0, 6.28), v: 0.6, turn: 0, wander: rand(0, 6.28), y: H.yTop - (i % 5) / 5 * (H.yTop - H.yBottom) };
    });
    tag.replaceChildren(paper('note', el('p', {}, phrased(fish.length ? T.hachiHint : say('hachiEmpty', app.prefs.set)))));
  }
  water.addEventListener('pointerdown', (e) => {
    const { x, z } = stage.screenToTank(e.clientX, e.clientY);
    if (Math.hypot(x / RX, z / RZ) > H.r / R) return;
    // 沈んだ鈴(底の 1.75, 0.15)にさわると鳴る
    if (app.save.kazari.some((k) => k.id === 'suzu' && k.on) && Math.hypot(x - 1.75, z - 0.15) < 0.9) app.audio.play('kazari_suzu');
    call = { x, z, t: 3 };
    if (feeding) return scatter(x, z);
    app.audio.play('drip');
    stage.ripple?.(x, z, 0.6);
    const hit = fish.find((f) => Math.hypot(f.x - x, f.z - z) < 1);
    if (hit) tag.replaceChildren(paper('note', el('p', {}, nameOf(hit.c.kind) + (hit.c.gara ? '・' + T.gara[hit.c.gara] : '')), el('p', { class: 'grown' }, T.size((hit.c.size || 1).toFixed(1))), fuda(T.release1, () => { removeFromHachi(app.save, hit.i); app.persist(); app.audio.play('plop'); load(); }, 'small')));
  });

  // ---- えさ: 指でまく。大きくなるのは一夜に 1 回 ----
  const feedBtn = fuda(T.feed, () => { feeding = !feeding; drawFeed(); }, 'small feed');
  feedBtn.append(price(FOOD.price));
  const purse = el('p', { class: 'hachi-purse', hidden: true });
  function drawFeed() {
    feedBtn.classList.toggle('on', feeding);
    purse.hidden = !feeding; purse.innerHTML = `${coinSvg(20)} <b>${app.save.bank}</b>`;
    water.classList.toggle('feeding', feeding);
  }
  function scatter(x, z) {
    const r = feed(app.save);
    for (let i = 0; i < 4; i++) stage.ripple?.(x + rand(-0.5, 0.5), z + rand(-0.5, 0.5), 0.35);
    if (!r.ok) {
      app.audio.play('deny');
      tag.replaceChildren(paper('note', el('p', {}, r.reason === 'poor' ? T.poor : fish.length ? T.feedDone : T.hachiEmpty)));
      return;
    }
    app.persist(); app.audio.play('paku'); app.audio.play('paku', { delay: 0.3 });
    // 大きくなった姿に作り直す(場所はそのまま)
    for (const f of fish) {
      const c = app.save.hachi.find((q) => q.uid === f.c.uid);
      if (!c || !r.fed.includes(c.uid)) continue;
      stage.removeCreature(f.m); f.m.dispose(); f.c = c; f.m = makeModel(app.theme, c); stage.addCreature(f.m);
      f.m.group.position.set(f.x, f.y, f.z); f.m.group.scale.setScalar(shrink()); f.m.group.rotation.y = f.h;
    }
    tag.replaceChildren();
    for (const f of fish) if (r.fed.includes(f.c.uid)) f.eating = 4;     // 4 秒ほど、ぱくぱく
    drawFeed();
  }

  // ---- 飾り: 貯金で買って、置いたりしまったり ----
  const shop = el('div', { class: 'screen shop dim', hidden: true });
  const showKazari = () => stage.setKazari?.((app.save.kazari ?? []).filter((k) => k.on).map((k) => k.id));
  function drawShop(note = '') {
    const rows = Object.entries(KAZARI).map(([id, k]) => {
      const own = app.save.kazari.find((q) => q.id === id);
      const act = () => {
        if (own) { placeKazari(app.save, id, !own.on); app.audio.play('kazari_put'); }
        else if (buyKazari(app.save, id)) { app.audio.play('coin'); app.audio.play('kazari_put', { delay: 0.25 }); }
        else return drawShop(T.poor);
        app.persist(); app.audio.setKazari(app.save.kazari); showKazari(); drawShop();
      };
      return el('li', { 'data-id': id }, pic('kazari:' + id), el('b', {}, k.name), el('span', {}, own ? '' : k.price + '枚'), fuda(own ? (own.on ? T.stow : T.put2) : T.buy, act, 'small' + (own?.on ? ' on' : '')));
    });
    shop.replaceChildren(paper('board', el('div', { class: 'sheet-body' }, el('h2', {}, T.kazariTitle),
      el('p', { class: 'purse', html: `${T.purse} ${coinSvg(20)} <b>${app.save.bank}</b>` }),
      el('ul', {}, ...rows), el('p', { class: 'shop-note' }, note),
      fuda(T.close, () => { shop.hidden = true; app.lock(); }, 'main'))));
  }
  const openShop = () => { drawShop(); shop.hidden = false; app.lock(); };

  root.append(water, el('h2', {}, T.hachi), purse, tag, el('div', { class: 'footer row' }, fuda(T.back, () => app.show('title'), 'main'), feedBtn, fuda(T.kazari, openShop, 'small kazari')), shop);
  drawFeed();
  showKazari();
  load();
  root.tick = (dt) => {
    if (call && (call.t -= dt) <= 0) call = null;
    clock += dt;
    for (const f of fish) {
      f.wander += rand(-1, 1) * dt * 2;
      let want = f.wander;
      let speed = 0.55;
      if (call) { const d = Math.hypot(call.x - f.x, call.z - f.z); want = Math.atan2(call.x - f.x, call.z - f.z); speed = d > 0.9 ? 1.4 : 0.25; }
      else {
        const home = homeOf(f.i, fish.length);
        if (Math.hypot(home.x - f.x, home.z - f.z) > 0.8) want = Math.atan2(home.x - f.x, home.z - f.z) + Math.sin(f.wander) * 0.5;
      }
      const d = Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h));
      f.turn = Math.max(-2.2, Math.min(2.2, d * 2));
      f.h += f.turn * dt; f.v += (speed - f.v) * Math.min(1, dt * 2);
      f.x += Math.sin(f.h) * f.v * dt; f.z += Math.cos(f.h) * f.v * dt;
      const l = Math.hypot(f.x / RX, f.z / RZ);
      if (l > 1) { f.x /= l; f.z /= l; f.wander = Math.atan2(-f.x, -f.z); }
      if (!call) f.wander += Math.atan2(Math.sin(f.h - f.wander), Math.cos(f.h - f.wander)) * dt * 0.3;
      f.m.group.position.set(f.x, f.y, f.z); f.m.group.scale.setScalar(shrink()); f.m.group.rotation.y = f.h;
      if (f.eating > 0) f.eating -= dt;
      f.eatK = (f.eatK ?? 0) + ((f.eating > 0 ? 1 : 0) - (f.eatK ?? 0)) * Math.min(1, dt * 12);
      f.m.update(dt, { speed: f.v, turn: f.turn, alert: 0, eat: f.eatK });
    }
  };
  root.destroy = clear;
  return root;
}
