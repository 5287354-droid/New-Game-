// 品の小さな絵(仕掛け・ポイ)と、値段の札。店と遊ぶ画面と席えらびで使う
import { POIS } from '../core/catalog.js';
import { el, fuda, coinSvg, pic } from './dom.js';
import { INDEX } from './portraits.js';

// 焼いた絵があればそれを、無ければ線の絵を使う
const baked = (key, size) => { if (INDEX[key] === undefined) return null; const p = pic(key); p.style.width = p.style.height = size + 'px'; return p.outerHTML; };
import { T } from './text.js';

const svg = (size, body) => `<svg width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
const dots = (list, fill, r) => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');
const ITEM_ART = {
  esa: `<path d="M9 20h22l-3 13a3 3 0 0 1-3 2H15a3 3 0 0 1-3-2z" fill="#b0773a" stroke="#5a3414" stroke-width="1.6"/>${dots([[14, 19], [20, 17], [26, 19], [17, 14], [24, 13], [20, 8], [30, 10], [10, 11]], '#e8a04c', 2.8)}`,
  nioi: `<path d="M13 16c-5-4 4-6 0-11M22 15c-5-4 4-6 0-11M31 16c-5-4 4-6 0-11" fill="none" stroke="#5a8a44" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="20" cy="27" rx="13" ry="10" fill="#6b9a3c" stroke="#35521c" stroke-width="1.6"/><path d="M12 24c4 4 12 4 16 0" fill="none" stroke="#d8efb0" stroke-width="1.6"/>`,
  yobi: `<path d="M20 4v5" stroke="#d8432a" stroke-width="3"/><path d="M9 29c3-4 2-18 11-20 9 2 8 16 11 20z" fill="#e9b44c" stroke="#7a5214" stroke-width="1.6"/><circle cx="20" cy="33" r="3.6" fill="#e9b44c" stroke="#7a5214" stroke-width="1.4"/><path d="M14 24c0-6 2-10 5-11" fill="none" stroke="#fff3c4" stroke-width="2" stroke-linecap="round"/>`,
  hanabi: `<circle cx="19" cy="24" r="13" fill="#c9401f" stroke="#5a1408" stroke-width="1.6"/><path d="M7 21c8 4 16 4 24 0" fill="none" stroke="#f6d488" stroke-width="2.4"/><path d="M26 13c2-5 5-6 8-7" fill="none" stroke="#8a6a40" stroke-width="2.4" stroke-linecap="round"/>${dots([[35, 5], [37, 11], [30, 3]], '#ffd44c', 1.7)}`,
  dekapoi: `<path d="M27 27l9 10" stroke="#d89018" stroke-width="5" stroke-linecap="round"/><circle cx="18" cy="18" r="16" fill="#fff3c0" stroke="#d89018" stroke-width="4"/><circle cx="18" cy="18" r="10" fill="none" stroke="#d8432a" stroke-width="1.6" stroke-dasharray="3 3"/><path d="M11 12a10 10 0 0 1 9-4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M36 6v8m-4-4h8" stroke="#d89018" stroke-width="2.4" stroke-linecap="round"/>`,
};
const RIM = { momo: ['#e8507a', '#f6efd8'], take: ['#5f9a3a', '#eef4d8'], ai: ['#24508a', '#dde8f6'], suzu: ['#d8432a', '#fbf0d8'], hotaru: ['#b8e85a', '#f4fbe0'], oban: ['#c8321a', '#f8e8c0'], kitsune: ['#e8dcc0', '#fbf6ec'], niji: ['#8fd0ee', '#f4eefc'] };
const MARK = {
  take: '<path d="M12 24l8-12m0 6 7-6m-9 10 9-3" stroke="#5f9a3a" stroke-width="2" stroke-linecap="round" fill="none"/>',
  ai: '<path d="M8 16q4-4 8 0t8 0 8 0M10 23q4-4 8 0t8 0" stroke="#24508a" stroke-width="2" fill="none"/>',
  suzu: `${dots([[5, 22], [31, 22], [18, 4]], '#e9b44c', 3.2)}`,
  hotaru: `${dots([[13, 15], [23, 20], [17, 25], [32, 8], [4, 10]], '#d8ff70', 2)}`,
  oban: '<ellipse cx="18" cy="18" rx="5" ry="8" fill="#e9b44c"/>',
  kitsune: '<path d="M11 12l4 8m10-8-4 8M15 24q3 3 6 0" stroke="#d8432a" stroke-width="2.2" stroke-linecap="round" fill="none"/>',
  niji: ['#e8401c', '#f6b020', '#58b848', '#2a80d8', '#8a4ad0'].map((c, i) => `<path d="M${8 + i * 2} 23a${10 - i * 2} ${10 - i * 2} 0 0 1 ${20 - i * 4} 0" fill="none" stroke="${c}" stroke-width="2"/>`).join(''),
};
export const itemIcon = (id, size = 40) => baked('item:' + id, size) ?? svg(size, ITEM_ART[id] ?? '');
export function poiIcon(id, size = 40) {
  const art = baked('poi:' + id, size);
  if (art) return art;
  const [rim, pap] = RIM[id] ?? RIM.momo, big = id === 'oban' ? 16.5 : 14.5;
  return svg(size, `<path d="M27 27l9 10" stroke="${id === 'take' ? '#8aa848' : rim}" stroke-width="5" stroke-linecap="round"/><circle cx="18" cy="18" r="${big}" fill="${pap}" fill-opacity=".9" stroke="${rim}" stroke-width="3.4"/>${MARK[id] ?? ''}`);
}
export const poiName = (id) => POIS[id]?.name ?? POIS.momo.name;

export const sumikaIcon = (id, size = 44) => baked('sumika:' + id, size);
export const price = (n) => el('span', { class: 'price', html: `${coinSvg(17)}<b>${n}</b>` });

/**
 * 買うための札。銭が足りなければ足りない枚数だけ。100 枚以上は、もう一度たたくと買う(たまたまの 2 連打は受けない)
 */
export function buyButton(app, { cost, label = T.buy, onbuy }) {
  const short = cost - app.save.bank;
  if (short > 0) return el('button', { class: 'fuda small poor', type: 'button', onclick: () => app.audio.play('deny') }, el('span', { html: `あと${coinSvg(15)}${short}` }));
  let armed = 0;
  const b = fuda(label, () => {
    if (cost < 100) return onbuy();
    if (!armed) {
      armed = performance.now();
      // ほかの「もう一度」は戻す。時間では戻さない(ゆっくり読んでから押せる)
      b.closest('.sheet-body')?.querySelectorAll('.buy.confirm').forEach((n) => n.disarm());
      armed = performance.now();
      b.classList.add('red', 'confirm'); b.firstChild.textContent = T.again2;
    } else if (performance.now() - armed > 450) onbuy();
  }, 'small buy');
  b.disarm = () => { armed = 0; b.classList.remove('red', 'confirm'); b.firstChild.textContent = label; };
  return b;
}

// 柄のある子の絵は、本物の 3D から 1 枚撮る(同じ子は撮り直さない)
const shots = new Map();
export function portraitOf(app, c) {
  const key = [c.kind, c.gara, c.seed ?? 1, !!c.iro].join(':');
  if (!shots.has(key)) {
    try { shots.set(key, app.portrait.snap({ kind: c.kind, seed: c.seed ?? 1, size: 1, iro: !!c.iro, gara: c.gara ?? undefined }, 200).toDataURL()); }
    catch (e) { console.warn(e); return null; }
  }
  return el('img', { class: 'shot', src: shots.get(key), alt: '' });
}
