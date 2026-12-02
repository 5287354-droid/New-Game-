import { util, db, model, settings, richRows, forecast, productOf, marketOf, names } from './api.js';
import { h, yen, termNote, errorDialog, num, pct, dateLong, go, pageHead, timeOf, weatherText, toast, confirmDlg, backupFlow, saveFig } from './common.js';

// 締めた直後に出る「いまのうちに保存」のカード(出さないときは null)
export function saveCard(ev) {
  if (sessionStorage.getItem('marche.justClosed') !== ev.id) return null;
  const st = settings(), card = h('div', { class: 'save-card card' });
  const draw = () => {
    card.innerHTML = '';
    card.append(h('h2', null, '記録しました。いまのうちに保存'), h('p', { class: 'hint' }, 'データはこの端末の中だけにあります。端末をなくしたり壊したりすると、記録も消えます。'),
      h('button', { class: 'btn primary lg block bigsave', onclick: async e => {
        e.target.disabled = true;
        try { const done = await backupFlow(); e.target.disabled = false; if (done) { sessionStorage.removeItem('marche.justClosed'); toast('保存しました'); card.remove(); } }
        catch (x) { e.target.disabled = false; await errorDialog('保存できませんでした', x, { safe: '記録は消えていません。', next: '設定の「バックアップを書き出す」からもう一度ためしてください。' }); }
      } }, '今日の分を保存(バックアップ)'),
      saveFig(),
      st.sheetUrl && h('small', null, st.lastSheetSentAt ? `スプレッドシートには ${new Date(st.lastSheetSentAt).toLocaleString('ja-JP')} に送りました。` : 'スプレッドシートへの送信は、まだ終わっていません。'),
      h('button', { class: 'link-btn small', onclick: () => { sessionStorage.removeItem('marche.justClosed'); card.remove(); } }, 'あとで'));
  };
  draw();
  const off = db.onChange(c => { if (c.store === 'settings') { if (!card.isConnected) off(); else draw(); } });
  return card;
}

// 利益(売上 − 出店料 − 経費)・商品ごと・おすすめの答え合わせ(出店の画面の「くわしい結果」)
export function resultDetails(ev) {
  const box = h('div');
  let s = null; try { s = model.eventSummary(ev.id); } catch (e) { /* */ }
  if (!s) { box.append(h('p', null, '集計できませんでした。')); return box; }
  const k = (lab, val, cls = '') => h('div', { class: 'kpi ' + cls }, h('small', null, lab), h('b', { class: 'num' }, val));
  // 客数・客単価・レジとの差は、入力がある時だけ
  const hasCust = ev.customers != null && s.customers != null && s.customers > 0;
  const regDiff = s.registerDiff != null ? s.registerDiff : (typeof ev.registerTotal === 'number' ? ev.registerTotal - s.sales : null);
  box.append(h('section', { class: 'card' },
    h('div', { class: 'kpi-big' }, h('small', null, '利益'), h('b', { class: 'num xl ' + (s.profit < 0 ? 'down' : '') }, yen(s.profit))),
    h('div', { class: 'kpi-grid' }, k('売上(計算)', yen(s.sales)), k('出店料', yen(s.fee)), k('経費', yen(s.expenses)),
      k('売れた数', num(s.items)), hasCust && k('会計数', num(s.customers)), hasCust && k('1会計あたり', yen(s.perCustomer)), k('時給', yen(s.perHour)),
      k('売り切れ', num(s.soldOutCount) + '品'), k('余り', num(s.leftoverCount) + '個'), s.wasteYen != null && k('廃棄', yen(s.wasteYen)),
      typeof ev.registerTotal === 'number' && k('入れた売上金額', yen(ev.registerTotal)),
      regDiff != null && k('アプリの計算との差', (regDiff > 0 ? '+' : '') + yen(regDiff), regDiff === 0 ? '' : 'warn'))));
  // 商品別
  const rows = (() => { try { return richRows().filter(r => r.eventId === ev.id); } catch (e) { return []; } })();
  const tr = s.byProduct.filter(b => b.planned || b.sold).map(b => {
    const p = productOf(b.productId) || { name: '?', emoji: '' };
    return h('tr', null, h('td', { class: 'l' }, p.emoji + ' ' + p.name), h('td', null, b.planned), h('td', null, b.sold + (b.soldOutAt ? '✓' : '')), h('td', null, b.leftover ?? '-'), h('td', null, yen(b.revenue)), h('td', null, yen(b.profit)));
  });
  box.append(h('section', { class: 'card' }, h('h2', null, '商品ごと'), h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' },
    h('thead', null, h('tr', null, ['商品', '持参', '売れた', '余り', '売上', '利益'].map((x, i) => h('th', { class: i ? '' : 'l' }, x)))), h('tbody', null, tr))),
    h('small', null, '✓ は売り切れ')));
  // 答え合わせ
  const lines = s.byProduct.filter(b => b.planned || b.sold).map(b => {
    const l = db.get('lines', ev.id + ':' + b.productId), p = productOf(b.productId) || { name: '?' };
    const row = rows.find(r => r.productId === b.productId);
    let dem = null, cens = !!b.soldOutAt;
    try { if (row) { const t = forecast.trueDemand(row); dem = Math.round(t.demand); cens = t.censored; } } catch (e) { /* */ }
    if (dem == null) dem = b.sold;
    const rec = l && l.recommended != null ? l.recommended : null;
    let verdict, cls;
    if (cens && dem >= b.planned) { verdict = '足りなかった'; cls = 'green'; } else if (b.planned - dem >= Math.max(2, b.planned * 0.25)) { verdict = '持って行きすぎ'; cls = 'terra'; } else { verdict = 'ちょうどよい'; cls = ''; }
    return h('div', { class: 'ans-row' }, h('div', { class: 'grow' }, h('b', null, p.name), h('small', null, `おすすめ ${rec ?? '-'} / 持参 ${b.planned} / 売れた ${b.sold}${cens ? '(売り切れ)' : ''} / 実需の推測 ${dem}${cens ? '以上' : ''}`)), h('span', { class: 'verdict ' + cls }, verdict));
  });
  box.append(h('section', { class: 'card' }, h('h2', null, 'おすすめとの答え合わせ'), termNote('demand', '「実需」は、売り切れで売れなかった分も入れた「本当はこれだけ欲しかった数」の推測です。'), lines.length ? lines : h('p', null, '記録がありません。')));
  if (ev.memo) box.append(h('section', { class: 'card' }, h('h2', null, 'メモ'), h('p', null, ev.memo)));
  return box;
}
