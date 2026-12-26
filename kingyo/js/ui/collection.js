// 図鑑と、うちの金魚鉢。どちらも本物の 3D が泳ぐ
import { SPECIES } from '../core/species.js';
import { removeFromHachi } from '../core/save.js';
import { el, fuda, paper } from './dom.js';
import { T, ZUKAN, KIND_ORDER } from './text.js';
import { nameOf } from './screens.js';

const cm = (kind, size) => kind === 'nushi' ? Math.round(72 * size) : Math.round(SPECIES[kind].len * size * 5.5 * 10) / 10;

export function zukanScreen(app) {
  const root = el('div', { class: 'screen zukan full' });
  const port = app.portrait;
  let open = null, model = null, t = 0;
  const grid = el('div', { class: 'grid' }, ...KIND_ORDER.map((k, i) => {
    const e = app.save.zukan[k];
    return el('button', { type: 'button', class: 'card' + (e ? '' : ' unseen') + (k === 'fuku' || k === 'nushi' ? ' rare' : ''), 'data-kind': k, onclick: () => { app.audio.play('paper'); show(i); } },
      el('img', { src: port.thumb(k), alt: '' }), el('span', {}, e ? nameOf(k) : '???'));
  }));
  const detail = el('div', { class: 'detail dim', hidden: true });

  function close() { if (model) port.free(model); model = null; open = null; detail.hidden = true; }
  function show(i) {
    close();
    open = (i + KIND_ORDER.length) % KIND_ORDER.length;
    const k = KIND_ORDER[open], e = app.save.zukan[k];
    model = port.make({ kind: k, seed: 5, size: 1, iro: false });
    t = 0;
    const small = k === 'medaka' || k === 'otama';
    model.half = small ? 1.4 : k === 'nushi' ? 0 : 0;
    port.canvas.className = 'live' + (e ? '' : ' shadow');
    const rows = e ? [
      [T.zukanMax, e.max ? cm(k, e.max) + 'cm' : T.zukanSeen],
      [T.zukanCount, String(e.n)],
      [T.zukanIro, e.iro ? T.zukanIroYes : T.zukanIroNo],
    ] : [];
    detail.replaceChildren(paper('page',
      el('div', { class: 'sheet-body' },
        el('h2', {}, e ? nameOf(k) : T.unknown),
        el('div', { class: 'pond' + (e ? '' : ' hidden-one' + (T.rareNote[k] ? ' rare' : '')) }, port.canvas),
        el('p', { class: 'desc' }, e ? ZUKAN[k] : T.rareNote[k] ?? T.unknownNote),
        el('dl', {}, ...rows.map(([a, b]) => [el('dt', {}, a), el('dd', {}, b)])),
        el('div', { class: 'row' }, fuda(T.prev, () => show(open - 1), 'small'), fuda(T.close, close, 'small'), fuda(T.next, () => show(open + 1), 'small')))));
    detail.hidden = false;
  }
  root.append(el('h2', {}, T.zukan), grid, el('div', { class: 'footer' }, fuda(T.back, () => app.show('title'), 'main')), detail);
  root.tick = (dt) => {
    if (!model) return;
    port.tick(dt); t += dt;
    const k = KIND_ORDER[open], r = 0.55, w = 0.75;
    model.group.position.set(Math.sin(t * w) * r, 0, Math.cos(t * w) * r);
    model.group.rotation.y = t * w + Math.PI / 2;
    model.update(dt, { speed: 0.9, turn: w, alert: 0 });
    model.fitR ??= model.half || port.fit(model) || 1.2;
    const box = port.canvas.parentElement?.getBoundingClientRect();
    if (!box?.width) return;
    const d = Math.min(2, devicePixelRatio || 1);
    port.size(Math.round(box.width * d), Math.round(box.height * d), model.fitR + r * 0.8);
    port.draw();
  };
  root.destroy = close;
  return root;
}

export function hachiScreen(app) {
  const root = el('div', { class: 'screen hachi full' });
  const port = app.portrait;
  const R = 3.5, VIEW = 4.6;
  port.canvas.className = 'live';
  const bowl = el('div', { class: 'bowl' }, el('div', { class: 'glass' }), port.canvas, el('div', { class: 'shine' }));
  const tag = el('div', { class: 'tag' });
  let fish = [], call = null;
  const rand = (a, b) => a + Math.random() * (b - a);
  function load() {
    for (const f of fish) port.free(f.m);
    fish = app.save.hachi.map((c, i) => {
      const a = i / Math.max(1, app.save.hachi.length) * 6.283;
      return { c, i, m: port.make(c), x: Math.cos(a) * 2, z: Math.sin(a) * 2, h: a, v: 0.6, turn: 0, wander: rand(0, 6.28), y: -i * 0.06 };
    });
    tag.replaceChildren(paper('note', el('p', {}, fish.length ? T.hachiHint : T.hachiEmpty)));
  }
  bowl.addEventListener('pointerdown', (e) => {
    const b = bowl.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width * 2 - 1) * VIEW, z = ((e.clientY - b.top) / b.height * 2 - 1) * VIEW;
    call = { x, z, t: 3 };
    app.audio.play('drip');
    const rip = el('i', { class: 'ripple' });
    rip.style.left = e.clientX - b.left + 'px'; rip.style.top = e.clientY - b.top + 'px';
    bowl.append(rip); setTimeout(() => rip.remove(), 900);
    const hit = fish.find((f) => Math.hypot(f.x - x, f.z - z) < 1);
    if (hit) tag.replaceChildren(paper('note', el('p', {}, nameOf(hit.c.kind)), fuda(T.release1, () => { removeFromHachi(app.save, hit.i); app.persist(); app.audio.play('plop'); load(); }, 'small')));
  });
  root.append(el('h2', {}, T.hachi), bowl, tag, el('div', { class: 'footer' }, fuda(T.back, () => app.show('title'), 'main')));
  load();
  root.tick = (dt) => {
    port.tick(dt);
    if (call && (call.t -= dt) <= 0) call = null;
    for (const f of fish) {
      f.wander += rand(-1, 1) * dt * 2;
      let want = f.wander;
      let speed = 0.55;
      if (call) { const d = Math.hypot(call.x - f.x, call.z - f.z); want = Math.atan2(call.x - f.x, call.z - f.z); speed = d > 0.9 ? 1.4 : 0.25; }
      else if (Math.hypot(f.x, f.z) > R * 0.68) want = Math.atan2(-f.x, -f.z) + 0.7;
      const d = Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h));
      f.turn = Math.max(-2.2, Math.min(2.2, d * 2));
      f.h += f.turn * dt; f.v += (speed - f.v) * Math.min(1, dt * 2);
      f.x += Math.sin(f.h) * f.v * dt; f.z += Math.cos(f.h) * f.v * dt;
      const l = Math.hypot(f.x, f.z);
      if (l > R) { f.x *= R / l; f.z *= R / l; f.wander = Math.atan2(-f.x, -f.z); }
      if (!call) f.wander += Math.atan2(Math.sin(f.h - f.wander), Math.cos(f.h - f.wander)) * dt * 0.3;
      f.m.group.position.set(f.x, f.y, f.z); f.m.group.rotation.y = f.h;
      f.m.update(dt, { speed: f.v, turn: f.turn, alert: 0 });
    }
    const box = bowl.getBoundingClientRect();
    if (!box.width) return;
    const d = Math.min(2, devicePixelRatio || 1);
    port.size(Math.round(box.width * d), Math.round(box.height * d), VIEW);
    port.draw();
  };
  root.destroy = () => { for (const f of fish) port.free(f.m); fish = []; };
  return root;
}
