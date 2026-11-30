import { util, db, model, has, analytics, richRows, settings, marketOf, linesOf, eventsSorted, names, productOf } from './api.js';
import { h, svgEl, toast, errorDialog, backupFlow, saveFig, yen, num, dateLabel, eventTitle, daysUntil, go, empty, pct } from './common.js';
import { canInstall, installButton } from './shell.js';

export function home(root) {
  const evs = eventsSorted(), today = util.todayISO(), st = settings();
  const next = evs.find(e => e.status !== 'closed' && e.date >= today);
  const unclosed = evs.filter(e => e.status !== 'closed' && e.date < today);
  const rows = richRows();
  root.append(h('header', { class: 'page-head' }, h('h1', null, st.shopName || 'ihatov'), h('span', { class: 'sub' }, 'マルシェ帳')));

  // バックアップの警告: 最後の書き出しから 14 日以上、または締めた出店が 2 回以上たまった
  {
    const closedEvs = evs.filter(e => e.status === 'closed'), lb = st.lastBackupAt;
    const unsaved = closedEvs.filter(e => !lb || (e.closedAt || e.date) > lb).length;
    const days = lb ? Math.floor((Date.now() - new Date(lb)) / 86400000) : null;
    if (closedEvs.length && (unsaved >= 2 || (days != null && days >= 14 && unsaved >= 1))) {
      const card = h('section', { class: 'card alert' }, h('h2', null, 'バックアップがまだです'),
        h('p', null, lb ? `最後に保存してから ${days} 日、締めた出店が ${unsaved} 回あります。` : `締めた出店が ${unsaved} 回ありますが、まだ一度も保存していません。`), h('p', { class: 'hint' }, '記録はこの端末の中だけにあります。端末をなくすと消えます。'),
        h('button', { class: 'btn primary lg block', onclick: async e => { e.target.disabled = true; try { const done = await backupFlow(); e.target.disabled = false; if (done) { toast('保存しました'); card.remove(); } } catch (x) { e.target.disabled = false; await errorDialog('保存できませんでした', x); } } }, 'いま保存する'), saveFig());
      root.append(card);
    }
  }
  if (canInstall()) root.append(h('section', { class: 'card' }, h('h2', null, 'アプリとして使う'), h('p', { class: 'hint' }, 'ホーム画面に追加すると、アプリのように開けて、記録も守られやすくなります。'), installButton()));

  // 次の出店
  if (next) {
    const d = daysUntil(next.date), m = marketOf(next.marketId);
    const planned = linesOf(next.id).filter(l => l.planned > 0).length;
    const dl = next.applyDeadline ? daysUntil(next.applyDeadline) : null;
    root.append(h('a', { class: 'card hero', href: '#/event/' + next.id },
      h('div', { class: 'k' }, '次の出店'),
      h('div', { class: 'big' }, d === 0 ? '今日' : d < 0 ? '開催中' : ['あと ', h('b', null, d), ' 日']),
      h('div', { class: 'title' }, m ? m.name : '', ' ', dateLabel(next.date)),
      h('div', { class: 'tags' },
        h('span', { class: 'tag ' + (planned ? 'ok' : 'warn') }, planned ? `持参計画 ${planned}品 済` : '持参計画 まだ'),
        next.status === 'live' && h('span', { class: 'tag ok' }, '当日'),
        dl != null && h('span', { class: 'tag ' + (dl < 0 ? '' : dl <= 3 ? 'warn' : '') }, dl < 0 ? `申込締切 ${dateLabel(next.applyDeadline)} 過ぎ` : `申込締切 ${dateLabel(next.applyDeadline)}(あと${dl}日)`))));
  } else {
    root.append(h('div', { class: 'card hero' }, h('div', { class: 'k' }, '次の出店'), h('div', { class: 'title' }, 'まだ予定がありません'),
      h('a', { class: 'btn primary', href: '#/events/new' }, '出店を登録する')));
  }

  root.append(h('ol', { class: 'flow', 'aria-label': '使い方の流れ' },
    h('li', null, h('b', null, '前日'), h('span', null, '持って行く数を決める')),
    h('li', null, h('b', null, '当日'), h('span', null, '売り切れたら押す')),
    h('li', null, h('b', null, '片付け後'), h('span', null, '残った数を入れて締める'))));

  if (unclosed.length) root.append(h('section', { class: 'card alert' }, h('h2', null, '締めていない出店'),
    unclosed.map(e => h('a', { class: 'list-row', href: '#/close/' + e.id }, h('span', null, eventTitle(e)), h('span', { class: 'go' }, '締める ›')))));

  // 今月の売上
  const ym = today.slice(0, 7);
  let mc = null; try { mc = analytics.monthCompare(rows, ym); } catch (e) { /* ない */ }
  const val = x => x == null ? 0 : typeof x === 'object' ? (x.revenue ?? x.value ?? 0) : x;
  const cur = mc ? val(mc.thisMonth) : 0, ly = mc ? val(mc.lastYearSameMonth) : 0;
  const ratio = mc && mc.ratio != null ? mc.ratio : (ly ? cur / ly : null);
  root.append(h('section', { class: 'card' }, h('h2', null, `${+ym.slice(5)}月の売上`),
    h('div', { class: 'kpi-row' }, h('div', { class: 'num xl' }, yen(cur)),
      h('div', { class: 'cmp' }, ratio != null && isFinite(ratio) ? [h('span', { class: ratio >= 1 ? 'up' : 'down' }, (ratio >= 1 ? '▲ ' : '▼ ') + Math.abs(Math.round((ratio - 1) * 100)) + '%'), h('small', null, `前年同月 ${yen(ly)}`)] : h('small', null, '前年同月のデータなし')))));

  // 直近5回の利益
  const closed = evs.filter(e => e.status === 'closed').slice(-5);
  if (closed.length) {
    const data = closed.map(e => { let p = 0; try { p = model.eventSummary(e.id).profit; } catch (x) { /* */ } return { e, p }; });
    root.append(h('section', { class: 'card' }, h('h2', null, '直近の利益'), profitBars(data)));
  }

  // 持って行きすぎ / 足りなかった
  let tl = null; try { tl = analytics.topLists(rows, { names: names() }); } catch (e) { /* */ }
  if (tl && ((tl.overPacked || []).length || (tl.short || []).length)) {
    const nm = names().product;
    const list = (title, arr, cls, kind) => h('div', { class: 'toplist' }, h('h3', { class: cls }, title),
      (arr || []).slice(0, 3).map((x, i) => h('div', { class: 'top-row' }, h('span', { class: 'rank' }, i + 1), h('span', { class: 'nm' }, x.name || nm[x.productId] || x.label || ''),
        h('small', null, kind === 'over' ? (x.avgLeftover ? `平均 ${num(x.avgLeftover)}個 余り` : '') + (x.wasteYen ? ` 廃棄 ${yen(x.wasteYen)}` : '') : `完売 ${pct(x.soldOutRate)}` + (x.asks ? ` 欠品の声 ${x.asks}` : '')))));
    root.append(h('section', { class: 'card' }, h('h2', null, '持ち物の見直し'), list('持って行きすぎ', tl.overPacked, 'terra', 'over'), list('足りなかった', tl.short, 'green', 'short')));
  }
  const real = (() => { try { return has(model, 'hasRealData') && model.hasRealData(); } catch (e) { return false; } })();
  if (!rows.length && !evs.length && !real) root.append(empty('出店を記録すると、ここに数字が出ます。', h('a', { class: 'btn', href: '#/settings' }, 'サンプルデータで試す(設定)')));
}

function profitBars(data) {
  const W = 340, H = 120, pad = 18, bw = 40;
  const max = Math.max(1, ...data.map(d => Math.abs(d.p)));
  const zero = data.some(d => d.p < 0) ? H * 0.65 : H - 22;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H + 14}`, class: 'bars', role: 'img', 'aria-label': '直近の利益' });
  const gap = (W - pad * 2) / data.length;
  data.forEach((d, i) => {
    const x = pad + gap * i + (gap - bw) / 2, hh = Math.max(2, Math.abs(d.p) / max * (zero - 14));
    svg.append(svgEl('rect', { x, y: d.p >= 0 ? zero - hh : zero, width: bw, height: hh, rx: 4, class: d.p >= 0 ? 'bar-pos' : 'bar-neg' }));
    svg.append(svgEl('text', { x: x + bw / 2, y: d.p >= 0 ? zero - hh - 4 : zero + hh + 11, 'text-anchor': 'middle', class: 'bar-val' }, Math.round(d.p / 100) / 10 + 'k'));
    svg.append(svgEl('text', { x: x + bw / 2, y: H + 10, 'text-anchor': 'middle', class: 'bar-lab' }, dateLabel(d.e.date).replace(/\(.\)/, '')));
  });
  svg.append(svgEl('line', { x1: pad - 4, x2: W - pad + 4, y1: zero, y2: zero, class: 'bar-axis' }));
  return svg;
}

