// ホーム: 夜空の背景に、アプリ名・次の出店・宝物のことば・目次ボタン 5 つ・小さな設定。
import { util, db, model, has, settings, marketOf, eventsSorted } from './api.js';
import { h, svgEl, toast, errorDialog, backupFlow, saveFig, dateLong, daysUntil, eventTitle } from './common.js';
import { canInstall, installButton } from './shell.js';
import { wordSheet } from './people.js';

const ICON = {
  events: ['M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', 'M8 14h3M13 14h3M8 17.5h3'],
  prep: ['M8 3h8l1 3H7zM6 6h12v15H6z', 'M9.5 12l2 2 3.5-4M9 18h6'],
  analysis: ['M4 20V10M10 20V4M16 20v-8M22 20H2'],
  catalog: ['M3 9h18l-2 11H5z', 'M8 9l3-6M16 9l-3-6'],
  people: ['M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.8a4.3 4.3 0 0 1 7.5 2.7c0 5.4-7.5 10-7.5 10z'],
  gear: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M10.3 2.8h3.4l.5 2.4 1.7.7 2.1-1.3 2.4 2.4-1.3 2.1.7 1.7 2.4.5v3.4l-2.4.5-.7 1.7 1.3 2.1-2.4 2.4-2.1-1.3-1.7.7-.5 2.4h-3.4l-.5-2.4-1.7-.7-2.1 1.3-2.4-2.4 1.3-2.1-.7-1.7-2.4-.5v-3.4l2.4-.5.7-1.7-1.3-2.1 2.4-2.4 2.1 1.3 1.7-.7z'],
};
const icon = k => svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, ...ICON[k].map(d => svgEl('path', { d })));

export function home(root) {
  const evs = eventsSorted(), today = util.todayISO(), st = settings();
  const next = evs.find(e => e.status !== 'closed' && e.date >= today);
  const unclosed = evs.filter(e => e.status !== 'closed' && e.date < today);

  root.append(h('header', { class: 'home-top' },
    h('h1', { class: 'app-name' }, h('small', null, 'IHATOV'), 'Ihatov 出店記録'),
    h('a', { class: 'gear', href: '#/settings', 'aria-label': '設定' }, icon('gear'), h('span', null, '設定'))));
  { const g = root.querySelector('.gear svg'); g.setAttribute('width', 24); g.setAttribute('height', 24); g.style.cssText = 'fill:none;stroke:#fff;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round'; }

  const bands = [];   // 警告は小さな帯にして、目次ボタンのあとに出す
  // バックアップの警告: 最後の書き出しから 14 日以上、または締めた出店が 2 回以上たまった
  {
    const closedEvs = evs.filter(e => e.status === 'closed'), lb = st.lastBackupAt;
    const unsaved = closedEvs.filter(e => !lb || (e.closedAt || e.date) > lb).length;
    const days = lb ? Math.floor((Date.now() - new Date(lb)) / 86400000) : null;
    if (closedEvs.length && (unsaved >= 2 || (days != null && days >= 14 && unsaved >= 1))) {
      const card = h('section', { class: 'panel alert band', id: 'backup-warn' },
        h('p', null, h('b', null, 'バックアップがまだです'), ' ', lb ? `最後の保存から ${days} 日・記録をつけた出店 ${unsaved} 回` : `記録をつけた出店 ${unsaved} 回・まだ一度も保存していません`),
        h('button', { class: 'btn primary', onclick: async e => { e.target.disabled = true; try { const done = await backupFlow(); e.target.disabled = false; if (done) { toast('保存しました'); card.remove(); } } catch (x) { e.target.disabled = false; await errorDialog('保存できませんでした', x); } } }, 'いま保存する'));
      bands.push(card);
    }
  }
  if (canInstall()) bands.push(h('section', { class: 'panel band' }, h('h2', null, 'アプリとして使う'), h('p', { class: 'hint' }, 'ホーム画面に追加すると、アプリのように開けて、記録も守られやすくなります。'), installButton()));
  if (unclosed.length) bands.push(h('section', { class: 'panel alert band' }, h('b', null, '販売記録がまだの出店'),
    unclosed.slice(0, 3).map(e => h('a', { class: 'list-row', style: { color: '#fff' }, href: '#/close/' + e.id }, h('span', { class: 'grow' }, e.eventName || eventTitle(e), h('small', null, eventTitle(e))), h('span', { class: 'go', style: { color: 'var(--gold)' } }, '記録する ›')))));

  // 次の出店
  if (next) {
    const d = daysUntil(next.date), m = marketOf(next.marketId);
    let prog = null;
    try { const p = has(model, 'productionPlan') ? model.productionPlan().find(x => x.eventId === next.id) : null; if (p) prog = { done: p.items.filter(i => i.madeDone || i.needBy === 0).length, total: p.items.length }; } catch (e) { /* */ }
    root.append(h('a', { class: 'panel next', href: '#/event/' + next.id, id: 'next-event' },
      h('div', { class: 'k' }, '次の出店'),
      h('div', { class: 'big' }, d === 0 ? '今日' : d < 0 ? '開催中' : ['あと ', h('b', { class: 'num' }, d), ' 日']),
      h('p', { class: 'ttl' }, next.eventName || (m ? m.name : '出店')),
      h('p', { class: 'meta' }, dateLong(next.date), m && next.eventName ? ' ・ ' + m.name : '', next.organizer ? ' ・ ' + next.organizer : ''),
      prog && prog.total > 0 ? h('div', { class: 'prog' }, h('span', null, '仕込み 製造完了 ', h('b', { class: 'num' }, `${prog.done}/${prog.total}`)), h('span', { class: 'bar' }, h('i', { style: { width: Math.round(prog.done / prog.total * 100) + '%' } })))
        : h('div', { class: 'prog' }, h('span', null, '仕込み: 目標持ち込み数をこれから決めます'))));
  } else {
    root.append(h('div', { class: 'panel next', id: 'next-event' }, h('div', { class: 'k' }, '次の出店'), h('p', { class: 'ttl' }, 'まだ予定がありません'),
      h('a', { class: 'btn primary', href: '#/events/new' }, '出店を登録する')));
  }

  // 宝物のことば(タップで次)
  const wordBox = h('div', { id: 'word-box' });
  const drawWord = () => {
    wordBox.innerHTML = '';
    const w = has(model, 'randomWord') ? model.randomWord() : null;
    if (!w) {
      wordBox.append(h('button', { class: 'panel word', onclick: () => wordSheet({ done: drawWord }) }, h('div', { class: 'k' }, '宝物のことば'), h('span', { class: 'q' }, 'うれしかった言葉を残しましょう'), h('div', { class: 'who' }, h('span', null, 'ここを押して追加'))));
      return;
    }
    wordBox.append(h('button', { class: 'panel word', 'aria-label': '宝物のことば。押すと次のことば', onclick: drawWord }, h('div', { class: 'k' }, '宝物のことば ', w.favorite ? h('span', { class: 'star' }, '★') : null),
      h('span', { class: 'q' }, `「${w.text}」`), h('div', { class: 'who' }, h('span', null, w.personName || ''), h('span', { class: 'num' }, w.date ? dateLong(w.date).replace(/\(.\)$/, '') : ''))));
  };
  drawWord();
  root.append(wordBox);

  // 目次
  const btn = (href, key, label, wide) => h('a', { class: 'menu-btn' + (wide ? ' wide' : ''), href, 'data-menu': key }, icon(key), h('span', null, label));
  root.append(h('nav', { class: 'menu', 'aria-label': '目次' },
    btn('#/events', 'events', '出店'), btn('#/prep', 'prep', '仕込み'), btn('#/analysis', 'analysis', '分析'), btn('#/catalog', 'catalog', '商品と在庫'),
    btn('#/people', 'people', 'お客様とことば', true)));
  const real = (() => { try { return has(model, 'hasRealData') && model.hasRealData(); } catch (e) { return false; } })();
  bands.forEach(b => root.append(b));
  if (!evs.length && !real) root.append(h('p', { class: 'home-foot' }, '操作を試すなら ', h('a', { href: '#/settings', style: { color: 'var(--gold)' } }, '設定のサンプルデータ'), ' が使えます'));
}
