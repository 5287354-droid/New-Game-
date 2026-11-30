import { util, db, products, saveSettings, settings, searchPlace } from './api.js';
import { h, field, toast, go, once } from './common.js';
import { runSample, restoreFromFile } from './settings.js';

const logo = () => { const i = document.createElement('img'); i.src = 'icons/icon-192.png'; i.alt = ''; i.width = 72; i.height = 72; i.style.borderRadius = '16px'; return i; };

const EM = ['🍪', '🍯', '🥬', '🍞', '🍋', '🧁', '🍓', '🥕'], COL = ['#f2d4b8', '#f6c9c0', '#cfe3b8', '#e9e1d0', '#f3e2a0', '#dcd0ee', '#c9dcf0', '#bfe0d6'];

export function welcome(root) {
  const shop = h('input', { type: 'text', value: settings().shopName || 'ihatov' });
  const num = ph => h('input', { type: 'number', inputmode: 'numeric', placeholder: ph });
  const rows = Array.from({ length: 4 }, () => ({ name: h('input', { type: 'text', placeholder: '商品名 例: クッキー' }), price: num('例: 300'), cost: num('例: 110'), usual: num('例: 10') }));
  const mName = h('input', { type: 'text', placeholder: '例: 〇〇公園マルシェ(あとで足せます)' });
  const mOpen = h('input', { type: 'time', value: '10:00' }), mClose = h('input', { type: 'time', value: '15:00' }), mFee = num('例: 2000');
  const mAddr = h('input', { type: 'text', placeholder: '地名 例: 横浜市 みなとみらい' });
  let lat = null, lon = null; const found = h('div', { class: 'found' });
  const search = h('button', { class: 'btn', type: 'button', onclick: async () => {
    const q = mAddr.value.trim() || mName.value.trim(); if (!q) { toast('地名を入れてください'); return; }
    found.textContent = '探しています…'; let r = null; try { r = await searchPlace(q); } catch (e) { r = null; }
    found.innerHTML = '';
    if (r === null) { found.textContent = '探せませんでした。あとから「商品・会場」で決められます。'; return; }
    if (!r.length) { found.textContent = '見つかりませんでした。市や町の名前だけで試してください。'; return; }
    r.forEach(x => found.append(h('button', { class: 'btn block left', type: 'button', onclick: () => { lat = x.lat; lon = x.lon; if (!mAddr.value) mAddr.value = x.address + x.name; found.innerHTML = ''; found.append(h('p', { class: 'ok' }, `✓ ${x.address}${x.name} に決めました`)); } }, `${x.address}${x.name}`)));
  } }, '地名から場所を探す');
  const sBtn = h('button', { class: 'btn block', onclick: () => runSample(sBtn) }, 'サンプルデータで試す');
  const rFile = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'バックアップのファイル', onchange: async () => {
    const f = rFile.files[0]; if (!f) return; rBtn.disabled = true;
    try { await restoreFromFile(f); } finally { rBtn.disabled = false; rFile.value = ''; }
  } });
  const rBtn = h('button', { class: 'btn block', onclick: () => { if (!rBtn.disabled) rFile.click(); } }, 'バックアップから戻す(前の記録がある人)');
  const labeled = (t, el) => h('label', { class: 'ob-f' }, h('small', null, t), el);
  root.append(h('div', { class: 'welcome' }, h('div', { class: 'logo' }, logo()), h('h1', null, 'Ihatov 出店記録'), h('p', { class: 'lead' }, '出店の準備から仕込み、販売の記録、振り返りまでをひとつに。目標の数を決める。作ったらチェックする。売れ残りを入れる。それだけで、次に持って行く数まで教えてくれます。'),
    h('section', { class: 'card' }, h('h2', null, '1. お店の名前'), field('名前', shop)),
    h('section', { class: 'card' }, h('h2', null, '2. 商品(あとから増やせます)'),
      h('p', { class: 'hint' }, '「原価」= 材料や仕入れにかかった、1 個あたりのお金。わからなければ空でも大丈夫です。「いつも何個」は、これまで 1 回に持っていった数です。空だと 10 個から始まります。'),
      rows.map(r => h('div', { class: 'ob-row' }, r.name, labeled('値段(円)', r.price), labeled('原価(円)', r.cost), labeled('いつも何個持っていく?', r.usual)))),
    h('section', { class: 'card' }, h('h2', null, '3. 会場'), field('出店する会場の名前', mName),
      h('div', { class: 'two' }, field('開場', mOpen), field('閉場', mClose)), field('出店料(円・わからなければ空)', mFee),
      field('場所(地名・天気の予報に使います)', mAddr), search, found),
    h('button', { class: 'btn primary lg block', onclick: once(start) }, 'はじめる'),
    h('div', { class: 'or' }, 'または'), h('a', { class: 'btn block', href: '#/settings/import' }, 'Excel から取り込む'), rBtn, rFile, sBtn));
  async function start() {
    await saveSettings({ shopName: shop.value.trim() || 'ihatov' });
    let i = products().length;
    for (const r of rows) if (r.name.value.trim()) {
      const o = { id: util.uid(), name: r.name.value.trim(), category: '', price: Number(r.price.value) || 0, cost: Number(r.cost.value) || 0, seasonMonths: [], shelfDays: null, leftoverValue: 'waste', status: 'regular', color: COL[i % COL.length], emoji: EM[i % EM.length], order: i++ };
      if (Number(r.usual.value) > 0) o.usualQty = Math.round(Number(r.usual.value));
      await db.put('products', o);
    }
    if (mName.value.trim()) await db.put('markets', { id: util.uid(), name: mName.value.trim(), address: mAddr.value.trim(), lat, lon, indoor: false, openTime: mOpen.value || '10:00', closeTime: mClose.value || '15:00', feeType: 'fixed', feeFixed: Math.max(0, Math.round(Number(mFee.value) || 0)), feePercent: 0, audience: '', contact: '', memo: '', checklist: [] });
    localStorage.setItem('marche.onboarded', '1'); toast('準備できました'); go(mName.value.trim() ? '#/events/new' : '#/home');
  }
}
