import { util, db, model, has, products, productOf, searchPlace, eventsSorted, settings, saveSettings } from './api.js';
import { h, yen, chips, field, pageHead, sheet, toast, confirmDlg, empty, dateLabel, once, stepper, errorDialog } from './common.js';
import { expenseSheet } from './close.js';

const TABS = [['products', '商品'], ['sets', 'セット'], ['markets', '会場'], ['expenses', '経費']];
const COLORS = ['#f2d4b8', '#f6c9c0', '#f3e2a0', '#cfe3b8', '#bfe0d6', '#c9dcf0', '#dcd0ee', '#e9e1d0', '#e8b4a0', '#a8d0a0'];
const EMOJIS = ['🍪', '🧁', '🥐', '🍞', '🥖', '🍰', '🍩', '🍯', '🍓', '🫐', '🍋', '🍊', '🍎', '🥕', '🥬', '🍅', '🥔', '🌽', '🍆', '🥒', '🫑', '🌸', '🥛', '☕', '🍵', '🧃', '🥤', '🍶', '🧺', '🎁'];

export function catalog(root, tab = 'products') {
  root.append(pageHead('商品と在庫', { back: '#/home' }));
  root.append(h('div', { class: 'subtabs', role: 'tablist' }, TABS.map(([k, l]) => h('a', { href: '#/catalog/' + k, class: k === tab ? 'on' : '', role: 'tab', 'aria-selected': k === tab }, l))));
  const box = h('div'); root.append(box);
  ({ products: prodTab, sets: setTab, markets: marketTab, expenses: expTab }[tab] || prodTab)(box);
}

// ---- 商品 ----
function prodRow(p, list, i, redraw) {
  const move = async d => {
    const j = i + d; if (j < 0 || j >= list.length) return;
    const a = list[i], b = list[j]; const oa = a.order ?? i, ob = b.order ?? j;
    await db.put('products', { ...a, order: ob === oa ? ob + d : ob }); await db.put('products', { ...b, order: oa }); redraw();
  };
  const stock = has(model, 'stockOf') ? model.stockOf(p.id) : 0;
  // 在庫の手直し: 押し終わって少したってから 1 回だけ保存する(押すたびに記録しない)。理由は「手直し」か「廃棄」
  let reason = '手直し', timer = null, pending = null;
  const flush = async () => { clearTimeout(timer); timer = null; if (pending === null) return; const n = pending; pending = null; try { await model.setStock(p.id, n, reason); toast(`${p.name} の在庫 ${n}`); } catch (e) { await errorDialog('在庫を直せませんでした', e); } };
  const logBox = h('div', { class: 'stock-log' });
  const drawLog = () => {
    logBox.innerHTML = '';
    const rows = has(model, 'stockLogOf') ? model.stockLogOf(p.id).slice(0, 12) : [];
    if (!rows.length) { logBox.append(h('p', { class: 'hint' }, 'まだ在庫の動きはありません。')); return; }
    rows.forEach(x => { const ev = x.eventId && db.get('events', x.eventId); logBox.append(h('div', { class: 'log-row' }, h('span', { class: 'num' }, String(x.at || '').slice(5, 10).replace('-', '/')), h('span', { class: 'grow' }, x.reason + (ev ? ' ・ ' + (ev.eventName || ev.date) : '')), h('b', { class: 'num' }, (x.delta > 0 ? '+' : '') + x.delta))); });
  };
  const stockCtl = p.setOf ? null : h('div', { class: 'stock-ctl' }, h('small', null, '在庫'),
    stepper(stock, { onChange: n => { pending = n; clearTimeout(timer); timer = setTimeout(flush, 700); } }),
    h('select', { 'aria-label': '在庫を変える理由', onchange: e => { reason = e.target.value; } }, ['手直し', '廃棄'].map(r => h('option', { value: r }, r))),
    h('button', { class: 'btn ghost sm', type: 'button', 'aria-expanded': 'false', onclick: e => { const open = logBox.style.display !== 'block'; logBox.style.display = open ? 'block' : 'none'; e.currentTarget.setAttribute('aria-expanded', String(open)); if (open) { flush().then(drawLog); } } }, '動き'));
  logBox.style.display = 'none'; drawLog();
  return h('div', { class: 'prod-wrap' + (p.status === 'ended' ? ' ended' : '') },
    h('div', { class: 'list-row prod' },
      h('div', { class: 'swatch', style: { background: p.color } }, p.emoji),
      h('button', { class: 'grow link-btn', onclick: () => productSheet(p, redraw) }, h('b', null, p.name), h('small', null, `${yen(p.price)} / 原価 ${yen(p.cost)}${p.status === 'ended' ? ' ・終売' : p.status === 'seasonal' ? ' ・季節' : ''}`)),
      h('div', { class: 'mv' }, h('button', { class: 'btn sm', 'aria-label': '上へ', onclick: () => move(-1) }, '↑'), h('button', { class: 'btn sm', 'aria-label': '下へ', onclick: () => move(1) }, '↓'))),
    stockCtl && p.status !== 'ended' && h('div', { class: 'row end stock-row' }, stockCtl), stockCtl && p.status !== 'ended' && logBox);
}
function prodTab(box, sets = false) {
  const redraw = () => { box.innerHTML = ''; prodTab(box, sets); };
  const all = products().filter(p => sets ? p.setOf : !p.setOf);
  if (!sets && settings().stockNotice === true) {
    saveSettings({ stockNotice: false }).catch(() => {});   // 案内は一度だけ
    box.append(h('section', { class: 'card alert-note', id: 'stock-notice' }, h('h2', null, '在庫は 0 から始まります'), h('p', null, '前の版の「余りの在庫」は、日持ちの終わったものが混ざるため、在庫には入れていません。いまある分を、商品ごとの在庫(＋−)で入れ直してください。')));
  }
  box.append(h('button', { class: 'btn primary block', onclick: () => productSheet(null, redraw, sets) }, sets ? '＋ セット商品を足す' : '＋ 商品を足す'));
  if (!all.length) box.append(empty(sets ? 'セット商品はまだありません。(例: クッキー3枚入りの詰め合わせ)' : '商品がありません。'));
  const act = all.filter(p => p.status !== 'ended'), end = all.filter(p => p.status === 'ended');
  box.append(h('section', { class: 'card' }, act.map((p, i) => prodRow(p, act, i, redraw))));
  if (end.length) box.append(h('section', { class: 'card' }, h('h2', null, '終売'), end.map((p, i) => prodRow(p, end, i, redraw))));
}
const setTab = box => prodTab(box, true);

function productSheet(p0, done, asSet) {
  const isNew = !p0;
  const p = p0 ? JSON.parse(JSON.stringify(p0)) : { id: util.uid(), name: '', category: '', price: 0, cost: 0, seasonMonths: [], shelfDays: null, leftoverValue: 'waste', status: 'regular', color: COLORS[products().length % COLORS.length], emoji: '🧺', order: products().length, ...(asSet ? { setOf: [] } : {}) };
  sheet(isNew ? '商品を足す' : '商品を直す', close => {
    const name = h('input', { type: 'text', value: p.name, placeholder: '例: 焼き菓子クッキー' });
    const cats = [...new Set(products().map(x => x.category).filter(Boolean))];
    const cat = h('input', { type: 'text', value: p.category, list: 'cat-list', placeholder: '例: 焼き菓子' });
    const price = h('input', { type: 'number', inputmode: 'numeric', value: p.price || '' }), cost = h('input', { type: 'number', inputmode: 'numeric', value: p.cost || '' });
    const usual = h('input', { type: 'number', inputmode: 'numeric', value: p.usualQty || '', placeholder: '例: 10' });
    const emoji = h('input', { type: 'text', value: p.emoji, maxlength: 4, class: 'emoji-in' });
    const months = h('div', { class: 'chips' }); const drawM = () => { months.innerHTML = ''; for (let m = 1; m <= 12; m++) months.append(h('button', { type: 'button', class: 'chip' + (p.seasonMonths.includes(m) ? ' on' : ''), onclick: () => { p.seasonMonths = p.seasonMonths.includes(m) ? p.seasonMonths.filter(x => x !== m) : [...p.seasonMonths, m].sort((a, b) => a - b); drawM(); } }, m + '月')); }; drawM();
    const shelfIn = h('input', { type: 'number', inputmode: 'numeric', value: p.shelfDays > 0 ? p.shelfDays : '', placeholder: '日数' });
    let shelf = p.shelfDays === null ? 'long' : p.shelfDays === 0 ? 'day' : 'n';
    const shelfBox = chips([{ value: 'long', label: '日持ちする' }, { value: 'day', label: '当日中' }, { value: 'n', label: '○日' }], shelf, v => { shelf = v; shelfIn.style.display = v === 'n' ? '' : 'none'; });
    shelfIn.style.display = shelf === 'n' ? '' : 'none';
    const disc = h('input', { type: 'number', inputmode: 'numeric', value: p.discountPrice || '', placeholder: '値引き後の値段' });
    const discF = field('値引き後の値段', disc); const showDisc = () => { discF.style.display = p.leftoverValue === 'discount' ? '' : 'none'; }; showDisc();
    const colorBox = h('div', { class: 'colors' }); const drawC = () => { colorBox.innerHTML = ''; COLORS.forEach(c => colorBox.append(h('button', { type: 'button', class: 'col' + (p.color === c ? ' on' : ''), style: { background: c }, 'aria-label': '色 ' + c, onclick: () => { p.color = c; drawC(); } }))); }; drawC();
    const emojiBox = h('div', { class: 'emojis' }, EMOJIS.map(e => h('button', { type: 'button', class: 'btn sm', onclick: () => { emoji.value = e; } }, e)));
    // セット
    let setBox = null;
    if (p.setOf) {
      setBox = h('div'); const drawS = () => { setBox.innerHTML = '';
        p.setOf.forEach((it, i) => setBox.append(h('div', { class: 'row' }, h('select', { onchange: e => { it.productId = e.target.value; } }, products().filter(x => !x.setOf).map(x => h('option', { value: x.id, selected: x.id === it.productId }, x.name))),
          h('input', { type: 'number', inputmode: 'numeric', value: it.qty, class: 'qty-in', onchange: e => { it.qty = Math.max(1, Number(e.target.value) || 1); } }), '個', h('button', { class: 'btn ghost sm', onclick: () => { p.setOf.splice(i, 1); drawS(); } }, '外す'))));
        setBox.append(h('button', { class: 'btn sm', onclick: () => { const f = products().find(x => !x.setOf); if (f) { p.setOf.push({ productId: f.id, qty: 1 }); drawS(); } } }, '＋ 中身を足す')); }; drawS();
    }
    const body = h('div', null, h('datalist', { id: 'cat-list' }, cats.map(c => h('option', { value: c }))), field('名前', name), field('種類(カテゴリ)', cat),
      h('div', { class: 'two' }, field('値段(円)', price), field('原価(円)', cost, p.setOf ? '中身の原価の合計' : '')),
      setBox && h('div', null, h('div', { class: 'lab' }, 'セットの中身'), setBox),
      field('いつも何個持っていく?', usual, '記録がまだ少ない最初のうちは、この数を目安にします'),
      h('div', { class: 'lab' }, '旬の月(選ばなければ通年)'), months,
      h('div', { class: 'lab' }, '日持ち'), shelfBox, shelfIn,
      h('div', { class: 'lab' }, '余ったら'), chips([{ value: 'waste', label: '捨てる' }, { value: 'next', label: '次回売る' }, { value: 'discount', label: '値引き' }], p.leftoverValue, v => { p.leftoverValue = v; showDisc(); }), discF,
      h('div', { class: 'lab' }, '色'), colorBox, field('絵文字', emoji), emojiBox,
      h('div', { class: 'lab' }, '状態'), chips([{ value: 'regular', label: '通常' }, { value: 'seasonal', label: '季節商品' }, { value: 'ended', label: '終売' }], p.status, v => { p.status = v; }));
    const save = h('button', { class: 'btn primary lg block', onclick: once(async () => {
      if (!name.value.trim()) { toast('名前を入れてください'); return; }
      Object.assign(p, { name: name.value.trim(), category: cat.value.trim(), price: Number(price.value) || 0, cost: Number(cost.value) || 0, usualQty: Math.max(0, Math.round(Number(usual.value) || 0)), emoji: emoji.value || '🧺', shelfDays: shelf === 'long' ? null : shelf === 'day' ? 0 : (Number(shelfIn.value) || 1) });
      if (p.leftoverValue === 'discount') p.discountPrice = Number(disc.value) || Math.round(p.price * 0.7); else delete p.discountPrice;
      await db.put('products', p); close(); toast('保存しました'); done && done();
    }) }, '保存');
    const used = !isNew && (db.all('lines').some(l => l.productId === p.id && (l.planned > 0 || l.leftover != null)) || db.all('sales').some(x => x.productId === p.id));
    const del = !isNew && h('button', { class: 'btn danger block', onclick: async () => {
      if (used) {
        if (!(await confirmDlg('この商品は記録に使われているので、消さずに「終売」にします。過去の記録はそのまま見られます。', { ok: '終売にする', title: '終売にしますか?' }))) return;
        await db.put('products', { ...db.get('products', p.id), status: 'ended' }); close(); toast('終売にしました'); done && done(); return;
      }
      if (!(await confirmDlg('この商品を消します。', { ok: '消す', danger: true }))) return;
      await db.del('products', p.id); close(); done && done(); } }, used ? 'この商品を終売にする' : 'この商品を消す');
    return [body, save, del];
  }, { full: true });
}

// ---- 会場 ----
function marketTab(box) {
  const redraw = () => { box.innerHTML = ''; marketTab(box); };
  const ms = db.all('markets');
  box.append(h('button', { class: 'btn primary block', onclick: () => marketSheet(null, redraw) }, '＋ 会場を足す'));
  if (!ms.length) box.append(empty('会場(出店する場所)を登録しましょう。'));
  box.append(h('section', { class: 'card' }, ms.map(m => h('button', { class: 'list-row link-btn', onclick: () => marketSheet(m, redraw) },
    h('span', { class: 'grow' }, h('b', null, m.name), h('small', null, `${m.indoor ? '屋内' : '屋外'} ${m.openTime}-${m.closeTime} ・出店料 ${feeText(m)}`)), h('span', { class: 'go' }, '›')))));
}
const feeText = m => m.feeType === 'percent' ? `売上の${m.feePercent}%` : m.feeType === 'both' ? `${yen(m.feeFixed)}+${m.feePercent}%` : yen(m.feeFixed || 0);
function marketSheet(m0, done) {
  const isNew = !m0;
  const m = m0 ? JSON.parse(JSON.stringify(m0)) : { id: util.uid(), name: '', address: '', lat: null, lon: null, indoor: false, openTime: '10:00', closeTime: '15:00', feeType: 'fixed', feeFixed: 0, feePercent: 0, audience: '', contact: '', memo: '', checklist: [] };
  sheet(isNew ? '会場を足す' : '会場を直す', close => {
    const name = h('input', { type: 'text', value: m.name, placeholder: '例: 〇〇公園マルシェ' }), addr = h('input', { type: 'text', value: m.address, placeholder: '地名 例: 横浜市 みなとみらい' });
    const lat = h('input', { type: 'number', step: 'any', value: m.lat ?? '' }), lon = h('input', { type: 'number', step: 'any', value: m.lon ?? '' });
    const found = h('div', { class: 'found' });
    const search = h('button', { class: 'btn', type: 'button', onclick: async () => {
      const q = addr.value.trim() || name.value.trim(); if (!q) { toast('地名を入れてください'); return; }
      found.textContent = '探しています…'; let r = null; try { r = await searchPlace(q); } catch (e) { r = null; }
      found.innerHTML = '';
      if (r === null) { found.textContent = '探せませんでした(ネットにつながっていないかもしれません)。緯度・経度を手で入れることもできます。'; return; }
      if (!r.length) { found.textContent = '見つかりませんでした。市や町の名前だけで試してください。'; return; }
      r.forEach(x => found.append(h('button', { class: 'btn block left', type: 'button', onclick: () => { lat.value = x.lat; lon.value = x.lon; if (!addr.value) addr.value = x.address + x.name; found.innerHTML = ''; found.append(h('p', { class: 'ok' }, `✓ ${x.address}${x.name} に決めました`)); } }, `${x.address} ${x.name}`)));
    } }, '地名から場所を探す');
    const open = h('input', { type: 'time', value: m.openTime }), closeT = h('input', { type: 'time', value: m.closeTime });
    const fixed = h('input', { type: 'number', inputmode: 'numeric', value: m.feeFixed || '' }), per = h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: m.feePercent || '' });
    const fixedF = field('出店料(円)', fixed), perF = field('売上に対する割合(%)', per);
    const showFee = () => { fixedF.style.display = m.feeType === 'percent' ? 'none' : ''; perF.style.display = m.feeType === 'fixed' ? 'none' : ''; }; showFee();
    const aud = h('input', { type: 'text', value: m.audience, placeholder: '例: 家族連れ・観光客' }), con = h('input', { type: 'text', value: m.contact, placeholder: '主催者の連絡先' });
    const memo = h('textarea', { rows: 2 }, m.memo), check = h('textarea', { rows: 5, placeholder: '1行に1つ\n例:\nテント\n紙袋' }, (m.checklist || []).join('\n'));
    const save = h('button', { class: 'btn primary lg block', onclick: once(async () => {
      if (!name.value.trim()) { toast('名前を入れてください'); return; }
      Object.assign(m, { name: name.value.trim(), address: addr.value.trim(), lat: lat.value === '' ? null : Number(lat.value), lon: lon.value === '' ? null : Number(lon.value), openTime: open.value || '10:00', closeTime: closeT.value || '15:00',
        feeFixed: Number(fixed.value) || 0, feePercent: Number(per.value) || 0, audience: aud.value, contact: con.value, memo: memo.value, checklist: check.value.split('\n').map(s => s.trim()).filter(Boolean) });
      await db.put('markets', m); close(); toast('保存しました'); done && done();
    }) }, '保存');
    const del = !isNew && h('button', { class: 'btn danger block', onclick: async () => {
      if (db.all('events').some(e => e.marketId === m.id)) { toast('この会場の出店記録があるので消せません'); return; }
      if (await confirmDlg('この会場を消します。', { ok: '消す', danger: true })) { await db.del('markets', m.id); close(); done && done(); } } }, 'この会場を消す');
    return [field('名前', name), field('場所(地名)', addr), search, found, h('div', { class: 'two' }, field('緯度', lat), field('経度', lon)),
      h('div', { class: 'lab' }, '屋内・屋外'), chips([{ value: false, label: '屋外' }, { value: true, label: '屋内' }], m.indoor, v => { m.indoor = v; }),
      h('div', { class: 'two' }, field('開始', open), field('終了', closeT)),
      h('div', { class: 'lab' }, '出店料'), chips([{ value: 'fixed', label: '定額' }, { value: 'percent', label: '売上の割合' }, { value: 'both', label: '両方' }], m.feeType, v => { m.feeType = v; showFee(); }), fixedF, perF,
      field('お客さんの層', aud), field('連絡先', con), field('メモ', memo), field('持ち物チェックリスト', check, '出店の「持ち物チェック」に、共通の項目といっしょに出ます'), save, del];
  }, { full: true });
}

// ---- 経費 ----
function expTab(box) {
  const redraw = () => { box.innerHTML = ''; expTab(box); };
  const list = db.all('expenses').slice().sort((a, b) => a.date < b.date ? 1 : -1);
  box.append(h('button', { class: 'btn primary block', onclick: () => expenseSheet(null, redraw) }, '＋ 経費を足す'));
  const total = list.reduce((a, x) => a + x.amount, 0);
  if (!list.length) box.append(empty('経費はまだありません。'));
  else box.append(h('section', { class: 'card' }, h('p', null, `全部で `, h('b', { class: 'num' }, yen(total))), list.slice(0, 100).map(x => h('button', { class: 'list-row link-btn', onclick: () => expenseSheet(x.eventId, redraw, x) },
    h('span', { class: 'grow' }, h('b', null, x.category), h('small', null, dateLabel(x.date) + (x.memo ? ' ' + x.memo : ''))), h('b', { class: 'num' }, yen(x.amount))))));
}

