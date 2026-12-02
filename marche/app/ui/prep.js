// 仕込み(3.1): 出店ごとに 1 商品 1 行。行を押すと「できた」のチェック。作る数の数字を押すと −/＋ が出て直せる。
// 在庫は持たない。作る数 = その出店の持ち込み数(直したいときだけ数字から)。
import { model, has, productOf } from './api.js';
import { h, toast, errorDialog, dateLabel, daysUntil, pageHead, empty, buzz } from './common.js';

const edits = new Map();   // 'eventId:productId' → 直した作る数(画面を開いているあいだだけ)
const qtyOf = i => (i.qty ?? i.make ?? i.target ?? i.need ?? 0);
const doneOf = i => !!(i.madeDone ?? i.done);

export function prep(root) {
  root.append(pageHead('仕込み', { back: '#/home' }));
  const box = h('div', { id: 'prep-box' }); root.append(box);
  const draw = () => {
    box.innerHTML = '';
    let plan = [];
    try { plan = has(model, 'productionPlan') ? model.productionPlan() : []; } catch (e) { console.error(e); }
    if (!plan.length) { box.append(empty('予定の出店がありません。出店を登録すると、ここに作るものが出ます。', h('a', { class: 'btn primary', href: '#/events/new' }, '出店を登録する'))); return; }
    box.append(h('p', { class: 'hint prep-hint' }, '作ったら行を押してチェック。数を直すときは数字を押します。'));
    plan.forEach(p => box.append(card(p)));
  };
  async function toggle(p, i, qty) {
    try {
      if (doneOf(i)) await model.unmarkMade(p.eventId, i.productId);
      else { await model.markMade(p.eventId, i.productId, qty); buzz(15); }
    } catch (x) { await errorDialog('保存できませんでした', x); }
    draw();
  }
  function card(p) {
    const items = (p.items || []).filter(i => qtyOf(i) > 0 || doneOf(i));
    const nDone = items.filter(doneOf).length, d = daysUntil(p.date);
    const all = items.length > 0 && nDone === items.length;
    const rows = items.map(i => {
      const pr = productOf(i.productId) || { name: '?', emoji: '', color: '#e9e1d0' };
      const key = p.eventId + ':' + i.productId, fin = doneOf(i);
      let qty = fin ? (i.madeQty ?? qtyOf(i)) : (edits.has(key) ? edits.get(key) : qtyOf(i));
      const row = h('div', { class: 'prep-line' + (fin ? ' done' : ''), 'data-pid': i.productId });
      const numBox = h('div', { class: 'pl-qty' });
      const showNum = () => {
        numBox.innerHTML = '';
        numBox.append(h('button', { type: 'button', class: 'pl-num num', 'aria-label': `${pr.name} 作る数 ${qty}。押すと直せます`, onclick: showStep }, String(qty)));
      };
      const apply = async n => {
        qty = Math.max(0, n); edits.set(key, qty); showStep();
        if (fin) { try { await model.markMade(p.eventId, i.productId, qty); } catch (x) { await errorDialog('保存できませんでした', x); } }
      };
      function showStep() {
        numBox.innerHTML = '';
        numBox.append(h('button', { type: 'button', class: 'pl-step', 'aria-label': '減らす', onclick: () => apply(qty - 1) }, '−'),
          h('button', { type: 'button', class: 'pl-num num on', 'aria-label': '直し終わり', onclick: showNum }, String(qty)),
          h('button', { type: 'button', class: 'pl-step', 'aria-label': '増やす', onclick: () => apply(qty + 1) }, '＋'));
      }
      showNum();
      row.append(h('button', { type: 'button', class: 'pl-main', role: 'checkbox', 'aria-checked': String(fin), 'aria-label': `${pr.name} できた`, onclick: () => toggle(p, i, qty) },
        h('span', { class: 'pl-emoji', 'aria-hidden': 'true' }, pr.emoji || '・'), h('span', { class: 'pl-name' }, pr.name), h('span', { class: 'pl-check', 'aria-hidden': 'true' }, fin ? '✓' : '')), numBox);
      return row;
    });
    const pctDone = items.length ? Math.round(nDone / items.length * 100) : 0;
    return h('section', { class: 'card prep-card' + (all ? ' done' : ''), 'data-ev': p.eventId },
      h('div', { class: 'prep-head' }, h('h2', null, `${dateLabel(p.date)} ${p.eventName || p.marketName || '出店'}`, h('small', null, d === 0 ? '今日' : `あと ${d} 日`)),
        h('a', { class: 'pl-link', href: '#/event/' + p.eventId }, '出店の画面 ›')),
      items.length ? h('div', { class: 'prep-prog', 'data-role': 'progress' }, h('b', { class: 'num' }, `${nDone} / ${items.length}`), h('span', null, ' できた'), h('span', { class: 'bar' }, h('i', { style: { width: pctDone + '%' } }))) : null,
      items.length ? h('div', { class: 'prep-list' }, rows) : h('p', { class: 'hint' }, '持って行く数がまだ入っていません。出店の画面で入れてください。'));
  }
  draw();
}
