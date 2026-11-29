import { util, db, model, productOf, marketOf, salesOf, activeProducts, linesOf } from './api.js';
import { h, yen, num, toast, field, chips, pageHead, sheet, go, confirmDlg, stepper } from './common.js';

const CATS = ['出店料', '交通費', '駐車場', '資材', '仕入れ', 'その他'];

export function close(root, id) {
  const ev = db.get('events', id);
  if (!ev) { go('#/events'); return; }
  const m = marketOf(ev.marketId);
  root.append(pageHead('締め', { back: '#/event/' + id }), h('p', { class: 'sub-line' }, m ? m.name : '', ' ', ev.date));
  model.ensureLines(id, activeProducts().map(p => p.id)).then(build);

  function build() {
    const lines = linesOf(id).filter(l => productOf(l.productId));
    const calc = {};  // pid -> {left, waste}
    const sales = salesOf(id), tickets = new Set(sales.map(s => s.ticket || s.id)).size;
    const box = h('div'); root.append(box);

    // 商品ごと
    const rows = h('div');
    lines.sort((a, b) => productOf(a.productId).order - productOf(b.productId).order).forEach(l => {
      const p = productOf(l.productId), sold = model.soldOf(id, p.id);
      if (!l.planned && !sold) return;
      const auto = l.leftover != null && ev.status === 'closed' ? l.leftover : Math.max(0, model.remainingOf(id, p.id));
      const defWaste = l.waste ? l.waste : (p.shelfDays === 0 ? auto : 0);
      const c = calc[p.id] = { left: auto, waste: defWaste, touchedWaste: !!l.waste };
      const wasteSt = stepper(c.waste, { onChange: n => { c.waste = n; c.touchedWaste = true; } });
      const leftSt = stepper(c.left, { onChange: n => { c.left = n; if (!c.touchedWaste) { c.waste = p.shelfDays === 0 ? n : 0; wasteSt.querySelector('input').value = c.waste; } diff(); } });
      const dif = h('small', { class: 'diff' });
      const diff = () => { const calcLeft = Math.max(0, model.remainingOf(id, p.id)); dif.textContent = c.left === calcLeft ? '' : `アプリの計算は ${calcLeft}(差 ${c.left - calcLeft > 0 ? '+' : ''}${c.left - calcLeft})`; };
      diff();
      rows.append(h('div', { class: 'close-row' }, h('div', { class: 'plan-row' }, h('div', { class: 'swatch', style: { background: p.color } }, p.emoji),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, p.name), h('small', null, `持参 ${l.planned} / 売れた ${sold}`), dif)),
        h('div', { class: 'two' }, h('div', null, h('small', null, '残り(実数)'), leftSt), h('div', null, h('small', null, '廃棄'), wasteSt))));
    });
    box.append(h('section', { class: 'card' }, h('h2', null, '1. 残りと廃棄'), h('p', { class: 'hint' }, '残りはアプリの計算で入っています。数えて違うときだけ直します。'), rows));

    // 現金
    let s0 = null; try { s0 = model.eventSummary(id); } catch (e) { /* */ }
    const expected = s0 ? s0.cashExpected : 0;
    const cashIn = h('input', { type: 'number', inputmode: 'numeric', value: ev.cashCounted ?? '', placeholder: '数えた金額' });
    const cashDiff = h('div', { class: 'cash-diff' });
    const upd = () => { const v = cashIn.value === '' ? null : Number(cashIn.value); cashDiff.className = 'cash-diff' + (v != null && v !== expected ? (v < expected ? ' short' : ' over') : ''); cashDiff.textContent = v == null ? '' : v === expected ? 'ぴったり合っています' : `差 ${v - expected > 0 ? '+' : ''}${yen(v - expected)}(${v < expected ? '足りない' : '多い'})`; };
    cashIn.addEventListener('input', upd); upd();
    box.append(h('section', { class: 'card' }, h('h2', null, '2. 現金'), h('p', null, '計算上の現金: ', h('b', { class: 'num' }, yen(expected)), h('small', null, ` (つり銭 ${yen(ev.cashStart || 0)} + 現金売上 − 現金の経費)`)), field('財布の中の実数', cashIn), cashDiff));

    // 客数・混み具合・メモ
    let crowd = ev.crowd || null;
    const cust = h('input', { type: 'number', inputmode: 'numeric', value: ev.customers ?? tickets });
    const memo = h('textarea', { rows: 3, placeholder: '気づいたこと(次回の参考に)' }, ev.memo || '');
    box.append(h('section', { class: 'card' }, h('h2', null, '3. 今日のようす'), field('客数', cust, `会計の数 ${tickets} 件を入れてあります`),
      h('div', { class: 'lab' }, '混み具合'), chips([[1, '1 すいていた'], [2, '2'], [3, '3 ふつう'], [4, '4'], [5, '5 大にぎわい']].map(([v, l]) => ({ value: v, label: l })), crowd, v => { crowd = v; }, { cls: 'crowd' }), field('メモ', memo)));

    // 経費
    const exBox = h('div'); const drawEx = () => {
      exBox.innerHTML = '';
      db.where('expenses', x => x.eventId === id).forEach(x => exBox.append(h('div', { class: 'list-row' }, h('span', { class: 'grow' }, x.category, x.memo ? ' ' + x.memo : ''), h('b', { class: 'num' }, yen(x.amount)),
        h('button', { class: 'btn ghost sm', onclick: async () => { await db.del('expenses', x.id); drawEx(); } }, '消す'))));
      if (!exBox.children.length) exBox.append(h('p', { class: 'hint' }, '経費はまだありません。出店料はマルシェの設定から自動で入ります。'));
    }; drawEx();
    box.append(h('section', { class: 'card' }, h('h2', null, '4. 経費'), exBox, h('button', { class: 'btn', onclick: () => expenseSheet(id, drawEx) }, '＋ 経費を足す')));

    box.append(h('button', { class: 'btn primary lg block', onclick: submit }, '締める'));

    async function submit() {
      if (cashIn.value === '' && !(await confirmDlg('現金の実数が空です。このまま締めますか?', { ok: '締める' }))) return;
      const leftovers = {}, waste = {};
      Object.entries(calc).forEach(([pid, c]) => { leftovers[pid] = c.left; waste[pid] = Math.min(c.waste, c.left); });
      await model.closeEvent(id, { leftovers, waste, cashCounted: cashIn.value === '' ? null : Number(cashIn.value), customers: Number(cust.value) || 0, crowd, memo: memo.value });
      toast('締めました'); go('#/event/' + id);
    }
  }
}

export function expenseSheet(eventId, done, existing) {
  sheet(existing ? '経費を直す' : '経費を足す', close => {
    const x = existing || { eventId: eventId || null, date: eventId ? db.get('events', eventId).date : util.todayISO(), category: '交通費', amount: 0, memo: '' };
    let cat = x.category;
    const amt = h('input', { type: 'number', inputmode: 'numeric', value: x.amount || '', placeholder: '金額' }), memo = h('input', { type: 'text', value: x.memo || '', placeholder: 'メモ(任意)' }), date = h('input', { type: 'date', value: x.date });
    return h('div', null, h('div', { class: 'lab' }, '種類'), chips(CATS, cat, v => { cat = v; }), field('金額(円)', amt), field('日付', date), field('メモ', memo),
      h('button', { class: 'btn primary lg block', onclick: async () => {
        if (!Number(amt.value)) { toast('金額を入れてください'); return; }
        await db.put('expenses', { ...x, id: x.id || util.uid(), category: cat, amount: Math.round(Number(amt.value)), memo: memo.value, date: date.value || x.date }); close(); done && done();
      } }, '保存'));
  });
}
