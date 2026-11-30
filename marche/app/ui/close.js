import { util, db, model, has, settings, saveSettings, sendSheet, productOf, marketOf, salesOf, activeProducts, linesOf } from './api.js';
import { h, yen, num, termNote, errorDialog, toast, field, chips, pageHead, sheet, go, confirmDlg, stepper, once } from './common.js';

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

    // 現金: 経費・つり銭・実数を変えるたびに、計算上の現金と差を取り直す(結果画面と同じ数字)
    let s0 = null; try { s0 = model.eventSummary(id); } catch (e) { /* */ }
    const startIn = h('input', { type: 'number', inputmode: 'numeric', value: ev.cashStart ?? 0, 'aria-label': 'つり銭' });
    const cashIn = h('input', { type: 'number', inputmode: 'numeric', value: ev.cashCounted ?? '', placeholder: '数えた金額' });
    const cashDiff = h('div', { class: 'cash-diff' }), expEl = h('b', { class: 'num' }), expNote = h('small');
    let expected = 0;
    const upd = () => {
      let sm = s0; try { sm = model.eventSummary(id); } catch (e) { /* 前の値 */ }
      s0 = sm;
      const start = startIn.value === '' ? 0 : Math.max(0, Math.round(Number(startIn.value) || 0));
      expected = sm ? sm.cashExpected - (sm.cashStart || 0) + start : 0;
      expEl.textContent = yen(expected);
      expNote.textContent = ` = つり銭 ${yen(start)} + 現金の売上 ${yen(sm ? sm.cashSales : 0)} − 「現金で払った」にした経費 ${yen(sm ? sm.cashExpenses : 0)}`;
      const v = cashIn.value === '' ? null : Number(cashIn.value);
      cashDiff.className = 'cash-diff' + (v != null && v !== expected ? (v < expected ? ' short' : ' over') : '');
      cashDiff.textContent = v == null ? '' : v === expected ? 'ぴったり合っています' : `差 ${v - expected > 0 ? '+' : ''}${yen(v - expected)}(${v < expected ? '足りない' : '多い'})`;
    };
    cashIn.addEventListener('input', upd); startIn.addEventListener('input', upd); upd();
    box.append(h('section', { class: 'card' }, h('h2', null, '2. 現金'), field('つり銭(最初に財布に入れてきた現金)', startIn, '入れまちがえていたら、ここで直せます'),
      h('p', null, '計算上の現金: ', expEl, expNote), field('財布の中の実数', cashIn), cashDiff));

    // 客数・混み具合・メモ
    let crowd = ev.crowd || null;
    const tk = s0 && s0.ticketCount != null ? s0.ticketCount : tickets;
    const cust = h('input', { type: 'number', inputmode: 'numeric', value: ev.customers ?? tk });
    let mins = {}; try { mins = ev.minutes && (ev.minutes.prep || ev.minutes.travel || ev.minutes.cleanup) ? ev.minutes : (has(model, 'lastMinutes') ? model.lastMinutes(ev.marketId) || {} : {}); } catch (e) { /* */ }
    const mIn = k => h('input', { type: 'number', inputmode: 'numeric', value: mins[k] ?? '', placeholder: '分' });
    const mPrep = mIn('prep'), mTravel = mIn('travel'), mClean = mIn('cleanup');
    const memo = h('textarea', { rows: 3, placeholder: '気づいたこと(次回の参考に)' }, ev.memo || '');
    box.append(h('section', { class: 'card' }, h('h2', null, '3. 今日のようす'), field('客数', cust, `会計 ${tk} 件を入れてあります。数えた客数があれば直してください`),
      h('div', { class: 'lab' }, '混み具合'), chips([[1, '1 すいていた'], [2, '2'], [3, '3 ふつう'], [4, '4'], [5, '5 大にぎわい']].map(([v, l]) => ({ value: v, label: l })), crowd, v => { crowd = v; }, { cls: 'crowd' }), field('メモ', memo)));

    box.append(h('section', { class: 'card' }, h('h2', null, '4. 準備・移動・片付け(分)'), h('p', { class: 'hint' }, '時給の計算に使います。前回の値が入っています。わからなければ空でも大丈夫です。'),
      h('div', { class: 'three' }, field('準備', mPrep), field('移動(片道)', mTravel), field('片付け', mClean))));

    // 経費
    const exBox = h('div'); const drawEx = () => {
      exBox.innerHTML = '';
      db.where('expenses', x => x.eventId === id).forEach(x => exBox.append(h('div', { class: 'list-row' }, h('span', { class: 'grow' }, x.category, x.memo ? ' ' + x.memo : ''), h('b', { class: 'num' }, yen(x.amount)),
        h('button', { class: 'btn ghost sm', onclick: async () => { await db.del('expenses', x.id); drawEx(); } }, '消す'))));
      if (!exBox.children.length) exBox.append(h('p', { class: 'hint' }, '経費はまだありません。出店料はマルシェの設定から自動で入ります。'));
      try { const sm = model.eventSummary(id); if (sm.feeConflict) exBox.append(h('p', { class: 'warnline' }, `出店料が二重に入っています。マルシェ設定の出店料 ${yen(sm.fee)} と、経費の「出店料」が重なっています。どちらかを消してください。`)); } catch (e) { /* */ }
      upd();
    }; drawEx();
    box.append(h('section', { class: 'card' }, h('h2', null, '5. 経費'), exBox, h('button', { class: 'btn', onclick: () => expenseSheet(id, drawEx) }, '＋ 経費を足す')));

    // 中止(雨など): オンなら残数を省いて締める。学習からも外れる
    let cancelled = ev.cancelled === true;
    const canSw = h('input', { type: 'checkbox', checked: cancelled, 'aria-label': '中止だった' });
    const body = h('div'); [...box.children].forEach(c => body.append(c));
    const showBody = () => { body.style.display = cancelled ? 'none' : ''; };
    canSw.addEventListener('change', () => { cancelled = canSw.checked; showBody(); }); showBody();
    box.append(h('label', { class: 'check big cancel-sw' }, canSw, '中止だった(雨など)・売らなかった'), h('p', { class: 'hint' }, '中止にすると、残りの入力はいりません。次回の推奨の学習からも外れます。'), body);
    box.append(h('button', { class: 'btn primary lg block', onclick: once(submit) }, '締める'));

    async function submitCancelled() {
      if (!(await confirmDlg('中止として締めます。売上は 0 円で、次回の推奨の学習には入りません。', { ok: '中止で締める' }))) return;
      try {
        if (has(model, 'closeEvent')) await model.closeEvent(id, { cancelled: true, memo: memo.value, crowd, refreshWeather: true });
      } catch (e) { await errorDialog('締められませんでした', e, { safe: '記録は残っています。', next: 'もう一度「締める」を押してください。' }); return; }
      sessionStorage.setItem('marche.justClosed', id);
      toast('中止として締めました'); go('#/event/' + id);
    }
    async function submit() {
      if (cancelled) return submitCancelled();
      if (cashIn.value === '' && !(await confirmDlg('現金の実数が空です。このまま締めますか?', { ok: '締める' }))) return;
      const leftovers = {}, waste = {};
      Object.entries(calc).forEach(([pid, c]) => { leftovers[pid] = c.left; waste[pid] = Math.min(c.waste, c.left); });
      const minutes = {}; [['prep', mPrep], ['travel', mTravel], ['cleanup', mClean]].forEach(([k, i]) => { if (i.value !== '') minutes[k] = Math.max(0, Math.round(Number(i.value) || 0)); });
      try {
        await model.closeEvent(id, { leftovers, waste, cashStart: startIn.value === '' ? undefined : Math.max(0, Math.round(Number(startIn.value) || 0)), cashCounted: cashIn.value === '' ? null : Number(cashIn.value), customers: Number(cust.value) || 0, crowd, memo: memo.value, minutes, refreshWeather: true });
      } catch (e) { await errorDialog('締められませんでした', e, { safe: '売上の記録は残っています。締める処理だけが終わっていません。', next: 'もう一度「締める」を押してください。直らないときは、先に設定からバックアップを書き出して、アプリを開き直してください。' }); return; }
      sessionStorage.setItem('marche.justClosed', id);
      const url = settings().sheetUrl;
      if (url) sendSheet(url).then(() => toast('スプレッドシートにも送りました'), () => toast('スプレッドシートには送れませんでした。あとで設定から送れます', 4000));
      toast('締めました'); go('#/event/' + id);
    }
  }
}

export function expenseSheet(eventId, done, existing) {
  sheet(existing ? '経費を直す' : '経費を足す', close => {
    const x = existing || { eventId: eventId || null, date: eventId ? db.get('events', eventId).date : util.todayISO(), category: '交通費', amount: 0, memo: '' };
    let cat = x.category;
    const amt = h('input', { type: 'number', inputmode: 'numeric', value: x.amount || '', placeholder: '金額' }), memo = h('input', { type: 'text', value: x.memo || '', placeholder: 'メモ(任意)' }), date = h('input', { type: 'date', value: x.date });
    const paidCash = h('input', { type: 'checkbox', checked: !!x.paidCash });
    const warn = h('p', { class: 'warnline' });
    const evId = x.eventId || eventId;
    const showWarn = () => {
      warn.textContent = ''; if (cat !== '出店料' || !evId) return;
      let fee = 0; try { fee = model.eventSummary(evId).fee || 0; } catch (e) { /* */ }
      if (!fee) { const ev = db.get('events', evId), mk = ev && db.get('markets', ev.marketId); fee = mk ? (mk.feeFixed || 0) : 0; }
      if (fee > 0) warn.textContent = `マルシェ設定の出店料 ${yen(fee)} と重なります。マルシェ設定にすでに入れているなら、ここには入れないでください。`;
    };
    showWarn();
    return h('div', null, h('div', { class: 'lab' }, '種類'), chips(CATS, cat, v => { cat = v; showWarn(); }), warn, field('金額(円)', amt), field('日付', date), field('メモ', memo),
      h('label', { class: 'check big' }, paidCash, '現金で払った(財布の現金から出した)'),
      h('button', { class: 'btn primary lg block', onclick: once(async () => {
        if (!Number(amt.value)) { toast('金額を入れてください'); return; }
        try { await db.put('expenses', { ...x, id: x.id || util.uid(), category: cat, amount: Math.round(Number(amt.value)), memo: memo.value, date: date.value || x.date, paidCash: paidCash.checked }); }
        catch (e) { await errorDialog('経費を保存できませんでした', e); return; }
        close(); done && done();
      }) }, '保存'));
  }, {});
}
