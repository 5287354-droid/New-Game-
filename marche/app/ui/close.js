import { util, db, model, has, settings, sendSheet, productOf, marketOf, activeProducts, linesOf } from './api.js';
import { h, yen, timeOf, errorDialog, toast, field, chips, pageHead, sheet, go, confirmDlg, stepper, once } from './common.js';

const CATS = ['出店料', '交通費', '駐車場', '資材', '仕入れ', 'その他'];

// 片付けのあと、残った数を入れて締める。売れた数 = 持参 − 残り。レジの売上合計と客数は任意(レジの記録から)。
export function close(root, id) {
  const ev = db.get('events', id);
  if (!ev) { go('#/events'); return; }
  const m = marketOf(ev.marketId);
  root.append(pageHead('締め', { back: '#/event/' + id }), h('p', { class: 'sub-line' }, m ? m.name : '', ' ', ev.date));
  model.ensureLines(id, activeProducts().map(p => p.id)).then(build);

  // 残った数の入力(空欄 = 未入力 / −と＋ / 数字)
  function leftInput(value, onChange) {
    let v = value;
    const inp = h('input', { type: 'number', inputmode: 'numeric', min: 0, value: v == null ? '' : v, placeholder: '—', 'aria-label': '残った数' });
    const set = n => { v = n == null || n === '' ? null : Math.max(0, Math.min(9999, Math.round(Number(n) || 0))); inp.value = v == null ? '' : v; onChange(v); };
    inp.addEventListener('input', () => { v = inp.value === '' ? null : Math.max(0, Math.round(Number(inp.value) || 0)); onChange(v); });
    inp.addEventListener('focus', () => inp.select());
    return h('div', { class: 'stepper left-in' },
      h('button', { type: 'button', class: 'btn', 'aria-label': '残りを減らす', onclick: () => set(v == null ? 0 : v - 1) }, '−'), inp,
      h('button', { type: 'button', class: 'btn', 'aria-label': '残りを増やす', onclick: () => set(v == null ? 1 : v + 1) }, '＋'));
  }

  function build() {
    const closedAlready = ev.status === 'closed';
    const lines = linesOf(id).filter(l => productOf(l.productId));
    const calc = {};  // pid -> {p, planned, left(null=未入力), waste, touchedWaste, out}
    const box = h('div'); root.append(box);
    const totalEl = h('div', { class: 'close-total' }), regDiff = h('div', { class: 'reg-diff' });

    const soldOf = c => (c.left == null ? null : Math.max(0, c.planned - c.left));
    const sums = () => {
      let rev = 0, known = 0, unknown = 0, items = 0;
      Object.values(calc).forEach(c => { const s = soldOf(c); if (s == null) unknown++; else { known++; items += s; rev += s * c.p.price; } });
      return { rev, known, unknown, items };
    };
    const regIn = h('input', { type: 'number', inputmode: 'numeric', value: ev.registerTotal ?? '', placeholder: '例: 12000', 'aria-label': 'レジの売上合計' });
    const refresh = () => {
      const t = sums();
      totalEl.innerHTML = '';
      totalEl.append(h('div', null, h('small', null, '売れた数'), h('b', { class: 'num' }, t.items + ' 個')), h('div', null, h('small', null, '売上(アプリの計算)'), h('b', { class: 'num' }, yen(t.rev))),
        t.unknown ? h('p', { class: 'warnline' }, `${t.unknown}品が未入力です`) : h('p', { class: 'hint ok' }, 'すべて入りました'));
      const v = regIn.value === '' ? null : Math.round(Number(regIn.value) || 0);
      regDiff.className = 'reg-diff' + (v != null && v !== t.rev ? (v < t.rev ? ' short' : ' over') : '');
      regDiff.textContent = v == null ? '' : v === t.rev ? 'アプリの計算と ぴったり合っています' :
        `アプリの計算 ${yen(t.rev)} との差 ${v - t.rev > 0 ? '+' : ''}${yen(v - t.rev)}` + (t.unknown ? '(未入力の商品は含みません)' : '');
    };

    // 商品ごと
    const rows = h('div'), fixRows = h('div');
    lines.sort((a, b) => productOf(a.productId).order - productOf(b.productId).order).forEach(l => {
      const p = productOf(l.productId);
      let soldLegacy = 0; try { soldLegacy = model.soldOf(id, p.id); } catch (e) { /* */ }
      if (!l.planned && !soldLegacy && !l.soldOutAt) return;
      const out = !!l.soldOutAt;
      const init = typeof l.leftover === 'number' && closedAlready ? l.leftover : (out ? 0 : null);
      const c = calc[p.id] = { p, planned: l.planned || 0, left: init, waste: l.waste ? l.waste : (p.shelfDays === 0 && init ? init : 0), touchedWaste: !!l.waste, out };
      const info = h('small', { class: 'sold-line' }), warn = h('small', { class: 'warnline' });
      const wasteWrap = h('div', { class: 'waste-wrap' });
      let wasteSt = null;
      const drawWaste = () => {
        wasteWrap.innerHTML = '';
        if (!c.left) { wasteWrap.style.display = 'none'; return; }
        wasteWrap.style.display = '';
        wasteSt = stepper(Math.min(c.waste, c.left), { onChange: n => { c.waste = n; c.touchedWaste = true; } });
        wasteWrap.append(h('small', null, '廃棄'), wasteSt);
      };
      const upd = () => {
        const s = soldOf(c);
        info.textContent = s == null ? '残った数を入れてください' : `売れた ${s} 個・売上 ${yen(s * p.price)}`;
        warn.textContent = c.left != null && c.left > c.planned ? `持参(${c.planned})より多いです。下の「持参数を直す」で直してください` : '';
        refresh();
      };
      const leftSt = leftInput(c.left, n => {
        c.left = n;
        if (!c.touchedWaste) c.waste = p.shelfDays === 0 && n ? n : 0;
        drawWaste(); upd();
      });
      c.setPlanned = n => { c.planned = n; headSmall.textContent = headText(); upd(); };
      const headText = () => `持参 ${c.planned}` + (c.out ? ` ・ 完売 ${timeOf(l.soldOutAt)}` : '');
      const headSmall = h('small', null, headText());
      drawWaste(); upd();
      rows.append(h('div', { class: 'close-row' + (c.out ? ' is-out' : '') }, h('div', { class: 'plan-row' }, h('div', { class: 'swatch', style: { background: p.color } }, p.emoji),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, p.name), headSmall, info, warn)),
        h('div', { class: 'two' }, h('div', null, h('small', null, '残った数'), leftSt), wasteWrap)));
      // 持参数を直す欄
      const planSt = stepper(c.planned, { onChange: async n => {
        try { await model.setPlanned(id, p.id, n, { recommended: l.recommended, recReason: l.recReason }); c.setPlanned(n); } catch (e) { await errorDialog('持参数を直せませんでした', e); }
      } });
      fixRows.append(h('div', { class: 'fix-row' }, h('span', { class: 'grow' }, `${p.emoji} ${p.name}`), planSt));
    });
    box.append(h('section', { class: 'card' }, h('h2', null, '1. 残った数'),
      h('p', { class: 'hint' }, '片付けのあと、商品ごとに残った数を入れます。売れた数は「持参 − 残り」で出ます。売り切れの印がある商品は 0 から始まります。'), rows, totalEl,
      h('details', { class: 'fix' }, h('summary', null, '持参数を直す(多く持って行っていたとき)'), h('p', { class: 'hint' }, '持って行った数がちがっていたら、ここで直します。'), fixRows)));

    // レジの記録から(任意)
    const cust = h('input', { type: 'number', inputmode: 'numeric', value: ev.customers ?? '', placeholder: '例: 40', 'aria-label': '客数' });
    regIn.addEventListener('input', refresh);
    box.append(h('section', { class: 'card' }, h('h2', null, '2. レジの記録から(あれば)'),
      h('p', { class: 'hint' }, '入れなくても締められます。レジの合計を入れると、アプリの計算との差が分かります。'),
      field('レジの売上合計(円)', regIn), regDiff, field('客数(レジの記録から)', cust)));
    refresh();

    // 混み具合・メモ
    let crowd = ev.crowd || null;
    let mins = {}; try { mins = ev.minutes && (ev.minutes.prep || ev.minutes.travel || ev.minutes.cleanup) ? ev.minutes : (has(model, 'lastMinutes') ? model.lastMinutes(ev.marketId) || {} : {}); } catch (e) { /* */ }
    const mIn = k => h('input', { type: 'number', inputmode: 'numeric', value: mins[k] ?? '', placeholder: '分' });
    const mPrep = mIn('prep'), mTravel = mIn('travel'), mClean = mIn('cleanup');
    const memo = h('textarea', { rows: 3, placeholder: '気づいたこと(次回の参考に)' }, ev.memo || '');
    box.append(h('section', { class: 'card' }, h('h2', null, '3. 今日のようす'),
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
      try { await model.closeEvent(id, { cancelled: true, memo: memo.value, crowd, refreshWeather: true }); }
      catch (e) { await errorDialog('締められませんでした', e, { safe: '記録は残っています。', next: 'もう一度「締める」を押してください。' }); return; }
      sessionStorage.setItem('marche.justClosed', id);
      toast('中止として締めました'); go('#/event/' + id);
    }
    async function submit() {
      if (cancelled) return submitCancelled();
      const all = Object.values(calc), unfilled = all.filter(c => c.left == null);
      const over = all.filter(c => c.left != null && c.left > c.planned);
      if (over.length) { toast(`${over[0].p.name} の残りが持参より多いです。「持参数を直す」で直してください`, 4000); return; }
      if (unfilled.length && !(await confirmDlg(`${unfilled.length}品が未入力です(0 として締めますか?)\n残り 0 = 全部売れた、として計算します。\n${unfilled.map(c => c.p.name).join('、')}`, { ok: '0 として締める', cancel: '入力にもどる' }))) return;
      const leftovers = {}, waste = {};
      all.forEach(c => { const left = c.left == null ? 0 : c.left; leftovers[c.p.id] = left; waste[c.p.id] = Math.min(c.waste, left); });
      const minutes = {}; [['prep', mPrep], ['travel', mTravel], ['cleanup', mClean]].forEach(([k, i]) => { if (i.value !== '') minutes[k] = Math.max(0, Math.round(Number(i.value) || 0)); });
      try {
        await model.closeEvent(id, { leftovers, waste, registerTotal: regIn.value === '' ? null : Math.max(0, Math.round(Number(regIn.value) || 0)), customers: cust.value === '' ? null : Math.max(0, Math.round(Number(cust.value) || 0)), crowd, memo: memo.value, minutes, refreshWeather: true });
      } catch (e) { await errorDialog('締められませんでした', e, { safe: '当日の記録は残っています。締める処理だけが終わっていません。', next: 'もう一度「締める」を押してください。直らないときは、先に設定からバックアップを書き出して、アプリを開き直してください。' }); return; }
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
      h('button', { class: 'btn primary lg block', onclick: once(async () => {
        if (!Number(amt.value)) { toast('金額を入れてください'); return; }
        try { await db.put('expenses', { ...x, id: x.id || util.uid(), category: cat, amount: Math.round(Number(amt.value)), memo: memo.value, date: date.value || x.date }); }
        catch (e) { await errorDialog('経費を保存できませんでした', e); return; }
        close(); done && done();
      }) }, '保存'));
  }, {});
}
