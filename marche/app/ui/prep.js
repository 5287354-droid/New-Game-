// 仕込み: 近い出店の順に、商品ごとの「目標」「在庫」「作る数」と製造完了チェック。
// 必要な製造数(大きく出す数) = その出店までの予定すべての目標持ち込み数の合計 − 現在庫(model.productionPlan の needBy)。小さく出す need はその出店だけのぶん。
// 製造完了を押すと、その数が在庫に入る(もう一度押すと取り消して在庫から戻す)。
import { util, db, model, has, productOf } from './api.js';
import { h, stepper, toast, errorDialog, dateLabel, daysUntil, pageHead, empty, once, buzz } from './common.js';

export function prep(root) {
  root.append(pageHead('仕込み', { back: '#/home' }));
  const box = h('div'); root.append(box);
  const draw = () => {
    box.innerHTML = '';
    let plan = [];
    try { plan = has(model, 'productionPlan') ? model.productionPlan() : []; } catch (e) { console.error(e); }
    if (!plan.length) { box.append(empty('予定の出店がありません。出店を登録すると、ここに作るものが出ます。', h('a', { class: 'btn primary', href: '#/events/new' }, '出店を登録する'))); return; }
    box.append(h('p', { class: 'hint' }, '作る数 = その出店までの目標の合計 − いまの在庫(大きい数字)。小さい数字は、その出店だけのぶんです。多め・少なめに作ったときは、数を直してから「作った」を押してください。在庫に入ります。'));
    plan.forEach(p => box.append(card(p)));
  };
  const toggle = once(async e => {
    const b = e.currentTarget, ev = b.dataset.ev, pid = b.dataset.pid;
    try {
      if (b.dataset.done === '1') { await model.unmarkMade(ev, pid); toast('取り消しました。在庫を戻しました'); }
      else { const n = Number(b.dataset.qty); if (!(n >= 0)) return; await model.markMade(ev, pid, n); buzz(15); toast('在庫に入れました'); }
    } catch (x) { await errorDialog('保存できませんでした', x); }
    draw();
  });
  function card(p) {
    const items = p.items || [];
    const done = items.length > 0 && items.every(i => i.needBy === 0);
    const d = daysUntil(p.date);
    const rows = items.map(i => {
      const pr = productOf(i.productId) || { name: '?', emoji: '', color: '#e9e1d0' };
      const finished = i.madeDone;
      let qty = i.needBy;   // 実際に作った数(初期値は「この日までに必要な数」)
      const btn = h('button', { class: 'btn made-btn' + (finished ? ' on' : ' primary'), 'data-ev': p.eventId, 'data-pid': i.productId, 'data-qty': qty, 'data-done': finished ? '1' : '', 'aria-pressed': finished, 'aria-label': `${pr.name} 製造完了`, onclick: toggle }, finished ? `✓ 作った ${i.madeQty}` : '作った');
      const ctl = !finished && i.needBy > 0 ? h('div', { class: 'made-qty' }, h('small', null, '作った数'), stepper(qty, { onChange: n => { qty = n; btn.dataset.qty = n; } })) : null;
      const short = finished && i.needBy > 0 ? h('small', { class: 'warnline' }, `まだ ${i.needBy} 足りません`) : null;
      return h('div', { class: 'prep-row' }, h('div', { class: 'swatch', style: { background: pr.color } }, pr.emoji),
        h('div', { class: 'grow' }, h('b', null, pr.name),
          h('div', { class: 'nums' }, h('span', null, '目標 ', h('b', { class: 'num' }, i.target)), h('span', null, '在庫 ', h('b', { class: 'num' }, i.stock)),
            !finished && i.needBy > 0 && h('span', { class: 'make' }, '作る数 ', h('b', { class: 'num' }, i.needBy)), !finished && i.needBy > 0 && h('small', null, `この出店のぶん ${i.need}`), !finished && i.needBy > 0 && i.needBy - i.need > 0 && h('small', { class: 'carry' }, `(前の出店のぶん ${i.needBy - i.need} を含みます)`)), short),
        i.needBy === 0 && !finished ? h('span', { class: 'badge ok' }, '足りている') : btn, ctl);
    });
    return h('section', { class: 'card prep-card' + (done ? ' done' : ''), 'data-ev': p.eventId },
      h('div', { class: 'prep-head' }, h('h2', null, `${dateLabel(p.date)} ${p.eventName || p.marketName || '出店'}`, h('small', null, d === 0 ? '今日' : `あと ${d} 日`)), done && h('span', { class: 'done-mark', role: 'img', 'aria-label': '仕込み完了' }, '✓')),
      p.eventName && p.marketName && h('p', { class: 'hint' }, p.marketName + (p.organizer ? ' ・ ' + p.organizer : '')),
      rows.length ? rows : h('p', { class: 'hint' }, '目標持ち込み数がまだ入っていません。出店の画面で入れてください。'),
      h('a', { class: 'link', href: '#/event/' + p.eventId }, '出店の画面へ ›'));
  }
  draw();
}
