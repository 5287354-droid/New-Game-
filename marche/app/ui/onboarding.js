import { util, db, products, saveSettings, settings } from './api.js';
import { h, field, toast, go } from './common.js';
import { runSample } from './settings.js';

const EM = ['🍪', '🍯', '🥬', '🍞', '🍋', '🧁', '🍓', '🥕'], COL = ['#f2d4b8', '#f6c9c0', '#cfe3b8', '#e9e1d0', '#f3e2a0', '#dcd0ee', '#c9dcf0', '#bfe0d6'];

export function welcome(root) {
  const shop = h('input', { type: 'text', value: settings().shopName || 'ihatov' });
  const rows = Array.from({ length: 4 }, () => ({ name: h('input', { type: 'text', placeholder: '商品名 例: クッキー' }), price: h('input', { type: 'number', inputmode: 'numeric', placeholder: '値段' }), cost: h('input', { type: 'number', inputmode: 'numeric', placeholder: '原価' }) }));
  const mName = h('input', { type: 'text', placeholder: '例: 〇〇公園マルシェ(あとで足せます)' });
  const sBtn = h('button', { class: 'btn block', onclick: () => runSample(sBtn) }, 'サンプルデータで試す');
  root.append(h('div', { class: 'welcome' }, h('div', { class: 'logo' }, '🧺'), h('h1', null, 'ihatov マルシェ帳'), h('p', { class: 'lead' }, 'マルシェの売り上げを、かんたんに記録して、次の持っていく数まで教えてくれます。'),
    h('section', { class: 'card' }, h('h2', null, '1. お店の名前'), field('名前', shop)),
    h('section', { class: 'card' }, h('h2', null, '2. 商品(あとから増やせます)'), rows.map(r => h('div', { class: 'ob-row' }, r.name, r.price, r.cost)), h('small', null, '名前・値段・原価の順。原価は分からなければ空でも大丈夫です。')),
    h('section', { class: 'card' }, h('h2', null, '3. マルシェ'), field('出店するマルシェの名前', mName)),
    h('button', { class: 'btn primary lg block', onclick: start }, 'はじめる'),
    h('div', { class: 'or' }, 'または'), h('a', { class: 'btn block', href: '#/settings/import' }, 'Excel から取り込む'), sBtn));
  async function start() {
    await saveSettings({ shopName: shop.value.trim() || 'ihatov' });
    let i = products().length;
    for (const r of rows) if (r.name.value.trim()) { await db.put('products', { id: util.uid(), name: r.name.value.trim(), category: '', price: Number(r.price.value) || 0, cost: Number(r.cost.value) || 0, seasonMonths: [], shelfDays: null, leftoverValue: 'waste', status: 'regular', color: COL[i % COL.length], emoji: EM[i % EM.length], order: i++ }); }
    if (mName.value.trim()) await db.put('markets', { id: util.uid(), name: mName.value.trim(), address: '', lat: null, lon: null, indoor: false, openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, feePercent: 0, audience: '', contact: '', memo: '', checklist: [] });
    localStorage.setItem('marche.onboarded', '1'); toast('準備できました'); go(mName.value.trim() ? '#/events/new' : '#/home');
  }
}
