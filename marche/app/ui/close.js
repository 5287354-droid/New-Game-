import { util, db, model, has, settings, sendSheet, productOf, marketOf, activeProducts, linesOf } from './api.js';
import { h, yen, timeOf, errorDialog, toast, field, chips, pageHead, sheet, go, confirmDlg, choiceDlg, stepper, once } from './common.js';

const CATS = ['出店料', '交通費', '駐車場', '資材', '仕入れ', 'その他'];

// 販売記録(締め): 片付けのあと、売れ残り数を入れる。販売数 = 持ち込み − 売れ残り、販売率 = 販売数 ÷ 持ち込み。会計数・売上金額は任意(レジの記録から)。
// 売れ残りは在庫に戻る(当日中に捨てる商品は廃棄)。
export function close(root, id) {
  const ev = db.get('events', id);
  if (!ev) { go('#/events'); return; }
  const m = marketOf(ev.marketId);
  { const t0 = document.getElementById('toast'); if (t0) t0.classList.remove('show'); }   // 当日の画面の toast を持ち越さない
  root.append(pageHead('販売記録', { back: '#/event/' + id }), h('p', { class: 'sub-line' }, m ? m.name : '', ' ', ev.date));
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
    const calc = {};  // pid -> {p, planned, left(null=未入力), waste, touchedWaste, out, isSet, legacy, setSold, outTime, outTouched, asks, asksTouched}
    const box = h('div'); root.append(box);
    const totalEl = h('div', { class: 'close-total' }), regDiff = h('div', { class: 'reg-diff' });
    let cancelled = ev.cancelled === true;

    // 締め画面の表示と保存は、同じ model.previewClose / closeEvent の計算を使う
    const buildInput = () => {
      const leftovers = {}, waste = {}, setSold = {}, soldOutTimes = {}, asks = {}, planned = {};
      Object.values(calc).forEach(c => {
        const pid = c.p.id;
        if (c.plannedTouched) planned[pid] = c.planned;
        if (c.isSet && !c.legacy) { if (c.setTouched) setSold[pid] = c.setSold; }
        else if (c.left != null) { leftovers[pid] = c.left; if (!c.isSet) waste[pid] = Math.min(c.waste, c.left); }
        if (c.outTouched) soldOutTimes[pid] = c.outTime || null;
        if (c.asksTouched) asks[pid] = c.asks;
      });
      return { leftovers, waste, setSold, soldOutTimes, asks, planned };
    };
    const effOut = c => (c.outTouched ? !!c.outTime : c.out);
    let pv = null;
    const cust = h('input', { type: 'number', inputmode: 'numeric', value: ev.customers ?? '', placeholder: '例: 40', 'aria-label': '会計数' });
    const regIn = h('input', { type: 'number', inputmode: 'numeric', value: ev.registerTotal ?? '', placeholder: '例: 12000', 'aria-label': '売上金額' });
    let leftMode = null;   // 売れ残り数が 1 つも未入力のとき選んだ答え: 'allSold' | 'unknown'
    const unfilledList = () => (pv ? pv.unfilled.filter(pid => !pv.unknown.includes(pid)) : []).filter(pid => calc[pid] && !calc[pid].legacy);
    const refresh = () => {
      try { pv = model.previewClose(id, { ...buildInput(), salesAmount: regIn.value === '' ? null : Number(regIn.value) || 0, accounts: cust.value === '' ? null : Number(cust.value) || 0, cancelled: cancelled || undefined, ...(leftMode ? { leftoverMode: leftMode } : {}) }); } catch (e) { console.error(e); return; }
      const by = {}; pv.byProduct.forEach(r => { by[r.productId] = r; });
      Object.values(calc).forEach(c => {
        const r = by[c.p.id] || { sold: 0, revenue: 0 };
        c.eleft = c.isSet ? r.leftover : c.left;
        if (r.unknown) c.info.textContent = '残りはわからないまま締めます(売れた数は不明・在庫は戻しません)';
        else if (c.isSet && !c.legacy && r.unfilled) c.info.textContent = '売れたセット数を入れてください(入れないと 売れ 0 として締めます)';
        else if (!c.isSet && c.left == null && !c.legacy && r.unfilled) c.info.textContent = '残った数を入れてください(入れないと 売れ 0 として締めます)';
        else if (!c.isSet && c.left == null && !c.legacy) c.info.textContent = `空欄なので 残り ${r.leftover} 個として締めます ・ 売れた ${r.sold} 個・売上 ${yen(r.revenue)}`;
        else c.info.textContent = `売れた ${r.sold} 個・売上 ${yen(r.revenue)}`;
        c.warn.textContent = r.over ? 'セットの分が持参に入っていないかもしれません(持参 − 残り がセットの消費より少ないです)' : c.left != null && c.left > c.planned ? `持参(${c.planned})より多いです。下の「持参数を直す」で直してください`
          : (c.eleft != null && c.eleft > 0 && effOut(c) ? `売り切れの印がありますが、残りが ${c.eleft} 個です。締めるときに印を外すか選びます` : '')
          || (!c.isSet && c.left === 0 && c.planned > 0 && !effOut(c) ? '残り 0 です。売り切れの時刻が分かれば入れてください(なくても完売として扱います)' : '');
        c.drawOut();
      });
      const unf = unfilledList();
      totalEl.innerHTML = '';
      totalEl.append(...[h('div', null, h('small', null, '販売数'), h('b', { class: 'num', id: 'close-sold' }, pv.soldCount + ' 個')), h('div', null, h('small', null, '販売率'), h('b', { class: 'num', id: 'close-rate' }, pv.sellRate != null ? Math.round(pv.sellRate * 100) + '%' : '-')), h('div', null, h('small', null, '売上(アプリの計算)'), h('b', { class: 'num' }, yen(pv.sales))),
        pv.needsLeftover ? h('p', { class: 'warnline' }, '売れ残り数が未入力です(「販売記録を保存」を押すと、どうするか選べます)') : null,
        unf.length ? h('p', { class: 'warnline' }, `${unf.length}品が未入力です(未入力は 売れ 0 として締めます)`) : pv.unknown.length || pv.needsLeftover ? null : h('p', { class: 'hint ok' }, 'すべて入りました'),
        pv.cancelled && !cancelled && !unf.length ? h('p', { class: 'warnline' }, '売れた数が 0 なので、中止として扱います(次回の推奨の学習には入りません)') : null].filter(Boolean));
      const v = regIn.value === '' ? null : Math.round(Number(regIn.value) || 0);
      regDiff.className = 'reg-diff' + (v != null && v !== pv.sales ? (v < pv.sales ? ' short' : ' over') : '') + (v == null ? ' plain' : '');
      regDiff.textContent = v == null ? `空のままなら、アプリの計算 ${yen(pv.sales)} を売上金額にします` : v === pv.sales ? 'アプリの計算と ぴったり合っています' :
        `アプリの計算 ${yen(pv.sales)} との差 ${v - pv.sales > 0 ? '+' : ''}${yen(v - pv.sales)}` + (unf.length ? '(未入力の商品は売れ 0 で計算しています)' : '');
    };

    // 商品ごと
    const rows = h('div'), fixRows = h('div', { class: 'fix-plan' }), fixAsks = [];
    const hasLegacy = pid => db.all('sales').some(x => x.eventId === id && x.productId === pid && (!x.aggregate || x.imported));
    const compBrought = p => (p.setOf || []).some(c2 => { const cl = db.get('lines', id + ':' + c2.productId); return cl && cl.planned > 0; });
    lines.sort((a, b) => productOf(a.productId).order - productOf(b.productId).order).forEach(l => {
      const p = productOf(l.productId);
      const isSet = !!p.setOf, legacy = hasLegacy(p.id);
      let soldLegacy = 0; try { soldLegacy = model.soldOf(id, p.id); } catch (e) { /* */ }
      if (!l.planned && !soldLegacy && !l.soldOutAt && !(isSet && compBrought(p))) return;
      const out = !!l.soldOutAt;
      const init = typeof l.leftover === 'number' && closedAlready ? l.leftover : (out ? 0 : null);
      const aggQty = db.all('sales').filter(x => x.eventId === id && x.productId === p.id && x.aggregate && !x.imported).reduce((a, x) => a + x.qty, 0);
      const c = calc[p.id] = { p, planned: l.planned || 0, left: isSet ? null : init, waste: l.waste ? l.waste : (p.shelfDays === 0 && init ? init : 0), touchedWaste: !!l.waste, out, isSet, legacy,
        setSold: closedAlready ? aggQty : (out ? (l.planned || 0) : 0), setTouched: false, plannedTouched: false, outTime: out ? timeOf(l.soldOutAt) : '', outTouched: false, asks: l.asks || 0, asksTouched: false };
      c.info = h('small', { class: 'sold-line' }); c.warn = h('small', { class: 'warnline' });
      const wasteWrap = h('div', { class: 'waste-wrap' });
      const drawWaste = () => {
        wasteWrap.innerHTML = '';
        if (isSet || !c.left) { wasteWrap.style.display = 'none'; return; }
        wasteWrap.style.display = '';
        wasteWrap.append(h('small', null, '廃棄'), stepper(Math.min(c.waste, c.left), { onChange: n => { c.waste = n; c.touchedWaste = true; } }));
      };
      // 売り切れ時刻(空 = 印なし・分からない)。印と残りの食い違いは締めるときに選ばせる
      const outWrap = h('div', { class: 'out-time' });
      let outInp = null;
      c.drawOut = () => {
        const show = c.planned > 0 && (effOut(c) || c.eleft === 0);
        if (!show) { outWrap.style.display = 'none'; return; }
        outWrap.style.display = '';
        if (outInp && outWrap.contains(outInp)) { if (document.activeElement !== outInp) outInp.value = effOut(c) ? c.outTime : ''; return; }
        outInp = h('input', { type: 'time', value: c.outTime || '', 'aria-label': `${p.name} 売り切れ時刻` });
        outInp.addEventListener('input', () => { c.outTime = outInp.value; c.outTouched = true; refresh(); });
        outWrap.append(h('small', null, '売り切れた時刻'), outInp, h('small', { class: 'hint' }, '空 = 印なし'));
      };
      const headText = () => `持参 ${c.planned}` + (c.out ? ` ・ 完売 ${timeOf(l.soldOutAt)}` : '');
      const headSmall = h('small', null, headText());
      c.setPlanned = n => { c.planned = n; headSmall.textContent = headText(); drawWaste(); refresh(); };
      let inputBlock;
      if (isSet && legacy) inputBlock = h('p', { class: 'hint' }, 'セットは中身の売れ方から決まります。');
      else if (isSet) {
        const st = stepper(c.setSold, { onChange: n => { c.setSold = n; c.setTouched = true; refresh(); } });
        inputBlock = h('div', { class: 'two' }, h('div', null, h('small', null, '売れたセット数'), st),
          h('p', { class: 'hint' }, '中身の「持参」と「残った数」には、セットに使った分も含めて入れてください。'));
      } else {
        const leftSt = leftInput(c.left, n => {
          c.left = n;
          if (!c.touchedWaste) c.waste = p.shelfDays === 0 && n ? n : 0;
          drawWaste(); refresh();
        });
        inputBlock = h('div', { class: 'two' }, h('div', null, h('small', null, '残った数'), leftSt), wasteWrap);
      }
      drawWaste();
      rows.append(h('div', { class: 'close-row' + (c.out ? ' is-out' : '') }, h('div', { class: 'plan-row' }, h('div', { class: 'swatch', style: { background: p.color } }, p.emoji),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, p.name), headSmall, c.info, c.warn)), inputBlock, outWrap));
      // 持参数・欠品の声を直す欄
      if (!isSet) {
        const planSt = stepper(c.planned, { onChange: async n => {
          c.plannedTouched = true; c.setPlanned(n);   // 保存は「締める」で、ほかの入力といっしょに
        } });
        fixRows.append(h('div', { class: 'fix-row' }, h('span', { class: 'grow' }, `${p.emoji} ${p.name}`), planSt));
      }
      fixAsks.push(h('div', { class: 'fix-row' }, h('span', { class: 'grow' }, `${p.emoji} ${p.name}`),
        stepper(c.asks, { onChange: n => { c.asks = n; c.asksTouched = true; } })));
    });
    box.append(h('section', { class: 'card' }, h('h2', null, '1. 売れ残り数'),
      h('p', { class: 'hint' }, '片付けのあと、商品ごとに売れ残った数を入れます。販売数は「持ち込み − 売れ残り」、販売率は「販売数 ÷ 持ち込み」で自動で出ます。売り切れの印がある商品は 0 から始まります。売れ残りは在庫に戻ります(当日中に捨てる商品は廃棄にします)。'), rows, totalEl,
      h('details', { class: 'fix' }, h('summary', null, '持参数を直す(多く持って行っていたとき)'), h('p', { class: 'hint' }, '持って行った数がちがっていたら、ここで直します。「締める」を押すまで保存されません。'), fixRows),
      h('details', { class: 'fix' }, h('summary', null, '欠品の声の回数を直す'), h('p', { class: 'hint' }, 'まちがえて押したときは、回数を減らします。'), ...fixAsks)));

    // レジの記録から(任意)
    regIn.addEventListener('input', refresh);
    box.append(h('section', { class: 'card' }, h('h2', null, '2. 会計数・売上金額'),
      h('p', { class: 'hint' }, 'レジの記録から入れます。空でも保存できます。売上金額が空なら、アプリの計算を使います。'),
      field('会計数(件)', cust), field('売上金額(円)', regIn), regDiff));
    refresh();

    // 混み具合・メモ
    let crowd = ev.crowd || null;
    let mins = {}; try { mins = ev.minutes && (ev.minutes.prep || ev.minutes.travel || ev.minutes.cleanup) ? ev.minutes : (has(model, 'lastMinutes') ? model.lastMinutes(ev.marketId) || {} : {}); } catch (e) { /* */ }
    const mIn = k => h('input', { type: 'number', inputmode: 'numeric', value: mins[k] ?? '', placeholder: '分' });
    const mPrep = mIn('prep'), mTravel = mIn('travel'), mClean = mIn('cleanup');
    const memo = h('textarea', { rows: 3, placeholder: '気づいたこと(次回の参考に)' }, ev.memo || '');
    box.append(h('section', { class: 'card' }, h('h2', null, '3. 今日のようす'),
      h('div', { class: 'lab' }, '混み具合'), chips([1, 2, 3, 4, 5].map(v => ({ value: v, label: String(v) })), crowd, v => { crowd = v; }, { cls: 'crowd' }), h('div', { class: 'crowd-ends' }, h('span', null, 'すいていた'), h('span', null, 'ふつう'), h('span', null, '大にぎわい')), field('メモ', memo)));

    box.append(h('section', { class: 'card' }, h('h2', null, '4. 準備・移動・片付け(分)'), h('p', { class: 'hint' }, '時給の計算に使います。前回の値が入っています。わからなければ空でも大丈夫です。'),
      h('div', { class: 'three' }, field('準備', mPrep), field('移動(片道)', mTravel), field('片付け', mClean))));

    // 経費
    const exBox = h('div'); const drawEx = () => {
      exBox.innerHTML = '';
      db.where('expenses', x => x.eventId === id).forEach(x => exBox.append(h('div', { class: 'list-row' }, h('span', { class: 'grow' }, x.category, x.memo ? ' ' + x.memo : ''), h('b', { class: 'num' }, yen(x.amount)),
        h('button', { class: 'btn ghost sm', onclick: async () => { await db.del('expenses', x.id); drawEx(); } }, '消す'))));
      if (!exBox.children.length) exBox.append(h('p', { class: 'hint' }, '経費はまだありません。出店料はマルシェの設定から自動で入ります。'));
      try { const sm = model.eventSummary(id); if (sm.feeConflict) exBox.append(h('p', { class: 'warnline' }, `出店料が二重に入っています。会場の設定の出店料 ${yen(sm.fee)} と、経費の「出店料」が重なっています。どちらかを消してください。`)); } catch (e) { /* */ }
    }; drawEx();
    box.append(h('section', { class: 'card' }, h('h2', null, '5. 経費'), exBox, h('button', { class: 'btn', onclick: () => expenseSheet(id, drawEx) }, '＋ 経費を足す')));

    // 中止(雨など): オンなら残数を省いて締める。学習からも外れる
    const canSw = h('input', { type: 'checkbox', checked: cancelled, 'aria-label': '中止だった' });
    const body = h('div'); [...box.children].forEach(c => body.append(c));
    const showBody = () => { body.style.display = cancelled ? 'none' : ''; };
    canSw.addEventListener('change', () => { cancelled = canSw.checked; showBody(); refresh(); }); showBody();
    box.append(h('label', { class: 'check big cancel-sw' }, canSw, '中止だった(雨など)・売らなかった'), h('p', { class: 'hint' }, '中止にすると、残りの入力はいりません。次回の推奨の学習からも外れます。'), body);
    box.append(h('button', { class: 'btn primary lg block', onclick: once(submit) }, '販売記録を保存'));

    async function submitCancelled() {
      if (!(await confirmDlg('中止として締めます。売上は 0 円で、次回の推奨の学習には入りません。', { ok: '中止で締める' }))) return;
      try { await model.closeEvent(id, { cancelled: true, memo: memo.value, crowd, refreshWeather: true }); }
      catch (e) { await errorDialog('締められませんでした', e, { safe: '記録は残っています。', next: 'もう一度「締める」を押してください。' }); return; }
      sessionStorage.setItem('marche.justClosed', id);
      toast('中止として記録しました'); go('#/event/' + id);
    }
    async function submit() {
      if (cancelled) return submitCancelled();
      const all = Object.values(calc);
      const over = all.filter(c => c.left != null && c.left > c.planned);
      if (over.length) { toast(`${over[0].p.name} の残りが持参より多いです。「持参数を直す」で直してください`, 4000); return; }
      leftMode = null; refresh();
      if (pv.needsLeftover) {   // 売れ残り数が 1 つも入っていないのに、売上金額か会計数がある
        const pick = await choiceDlg('売れ残り数が未入力です。\n黙って在庫に戻すと、持ち込みが全部売れ残ったことになってしまいます。どうしますか?', [
          { label: '売れ残りを入れる', value: 'enter', primary: true }, { label: '全部売れた(売れ残り 0)', value: 'allSold' },
          { label: 'このまま(在庫は動かさず、販売数は不明として学習から外す)', value: 'unknown' }]);
        if (pick === 'enter') { const f = box.querySelector('.left-in input'); if (f) { f.scrollIntoView({ block: 'center' }); f.focus(); } return; }
        leftMode = pick; refresh();
      }
      const unfilled = unfilledList().map(pid => calc[pid]);
      if (unfilled.length && !(await confirmDlg(`${unfilled.length}品が未入力です。\n未入力の商品は「持って行った数のまま残った(売れ 0)」として締めます。全部売れたなら、戻って 0 を入れてください。${pv && pv.cancelled ? '\n売れた数が 0 で売上金額もないので、中止として記録されます。' : ''}\n${unfilled.map(c => c.p.name).join('、')}`, { ok: '売れ 0 として締める', cancel: '入力にもどる' }))) return;
      // 売り切れの印があるのに残りがある商品は、印を外すか選ばせる
      const strip = [];
      for (const c of all) {
        if (c.eleft != null && c.eleft > 0 && effOut(c)) {
          if (!(await confirmDlg(`${c.p.name} は売り切れの印がありますが、残りが ${c.eleft} 個です。印を外しますか?\n(残りが 0 なら、入力にもどって 0 にしてください)`, { ok: '印を外す', cancel: '入力にもどる' }))) { refresh(); return; }
          strip.push(c);
        }
      }
      strip.forEach(c => { c.outTime = ''; c.outTouched = true; });   // 全部に答えてから外す
      const inp = buildInput();
      const minutes = {}; [['prep', mPrep], ['travel', mTravel], ['cleanup', mClean]].forEach(([k, i]) => { if (i.value !== '') minutes[k] = Math.max(0, Math.round(Number(i.value) || 0)); });
      try {
        await model.closeEvent(id, { ...inp, ...(leftMode ? { leftoverMode: leftMode } : {}), salesAmount: regIn.value === '' ? null : Math.max(0, Math.round(Number(regIn.value) || 0)), accounts: cust.value === '' ? null : Math.max(0, Math.round(Number(cust.value) || 0)), crowd, memo: memo.value, minutes, refreshWeather: true });
      } catch (e) { await errorDialog('締められませんでした', e, { safe: '当日の記録は残っています。締める処理だけが終わっていません。', next: 'もう一度「締める」を押してください。直らないときは、先に設定からバックアップを書き出して、アプリを開き直してください。' }); return; }
      sessionStorage.setItem('marche.justClosed', id);
      const url = settings().sheetUrl;
      if (url) sendSheet(url).then(() => toast('スプレッドシートにも送りました'), () => toast('スプレッドシートには送れませんでした。あとで設定から送れます', 4000));
      toast('販売記録を保存しました'); go('#/event/' + id);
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
      if (fee > 0) warn.textContent = `会場の設定の出店料 ${yen(fee)} と重なります。会場の設定にすでに入れているなら、ここには入れないでください。`;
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
