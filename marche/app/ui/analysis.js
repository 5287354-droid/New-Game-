import { util, db, model, has, analytics, forecast, richRows, names, products, productOf } from './api.js';
import { h, svgEl, yen, num, pct, chips, field, pageHead, empty, dateLabel, thumb } from './common.js';

const st = { dim: 'month', metric: 'revenue', period: 'all', from: '', to: '', marketId: '', productId: '', rowDim: 'product', colDim: 'market' };
const fmtOf = metric => ({ revenue: yen, profit: yen, perCustomer: yen, perHour: yen, soldOutRate: pct, leftoverRate: pct, sellRate: pct }[metric] || num);

export function analysis(root) {
  const rows = richRows();
  root.append(pageHead('分析', { back: '#/home' }));
  if (!rows.length) { root.append(empty('販売記録がまだありません。出店の販売記録をつけると、ここでレポートが見られます。', (() => { try { return has(model, 'hasRealData') && model.hasRealData(); } catch (e) { return false; } })() ? null : h('a', { class: 'btn', href: '#/settings' }, 'サンプルデータで試す(設定)'))); return; }
  const nm = names();
  const fin = n => (n == null || !isFinite(n)) ? 0 : n;
  const orgName = o => o || '(主催者なし)';
  // 1. 商品ごと
  let pr = []; try { pr = analytics.productReport(rows); } catch (e) { console.error(e); }
  root.append(h('section', { class: 'card rep', id: 'rep-product' }, h('h2', null, '商品ごと'), h('p', { class: 'lead2' }, '平均販売数・完売回数・販売率'),
    pr.length ? [hbars(pr.map(r => ({ label: nm.product[r.productId] || '?', value: fin(r.avgSold), photo: (productOf(r.productId) || {}).photo })), v => num(v) + '個'),
      table(['商品', '平均販売数', '完売回数', '販売率'], pr.map(r => [pn(r.productId, nm.product[r.productId] || '?'), num(fin(r.avgSold)), num(r.soldOutCount) + '回', r.sellRate == null ? '-' : pct(r.sellRate)]))] : h('p', null, 'データがありません。')));
  // 2. 月別
  let mo = []; try { mo = analytics.monthlyReport(rows); } catch (e) { console.error(e); }
  root.append(h('section', { class: 'card rep', id: 'rep-month' }, h('h2', null, '月別'), h('p', { class: 'lead2' }, '売上・会計数・出店回数(会計数は、入力した出店だけの合計です。中止の回は出店回数に入りません)'),
    mo.length ? [cols(mo.slice(-12).map(r => ({ label: (+r.month.slice(5)) + '月', value: fin(r.revenue) })), v => yen(v)),
      table(['月', '売上', '会計数(入力分)', '出店'], mo.slice().reverse().map(r => [r.month.replace('-', '年') + '月', yen(fin(r.revenue)), r.accounts > 0 ? num(r.accounts) : '-', num(r.events) + '回']))] : h('p', null, 'データがありません。')));
  // 3. 主催者ごと
  let og = []; try { og = analytics.organizerReport(rows); } catch (e) { console.error(e); }
  root.append(h('section', { class: 'card rep', id: 'rep-organizer' }, h('h2', null, '主催者ごと'), h('p', { class: 'lead2' }, '平均売上・平均会計数'),
    og.length ? [hbars(og.map(r => ({ label: orgName(r.organizer), value: fin(r.avgRevenue) })), v => yen(v)),
      table(['主催者', '平均売上', '平均会計数', '出店'], og.map(r => [orgName(r.organizer), yen(fin(r.avgRevenue)), r.avgAccounts != null && isFinite(r.avgAccounts) ? num(r.avgAccounts) : '-', num(r.events) + '回']))] : h('p', null, 'データがありません。')));
  // 4. 出店ごとの比較
  let ec = []; try { ec = analytics.eventCompare(rows); } catch (e) { console.error(e); }
  root.append(h('section', { class: 'card rep', id: 'rep-event' }, h('h2', null, '出店ごとの比較'), h('p', { class: 'lead2' }, '売上と会計数(新しい12回)'),
    ec.length ? [cols(ec.slice(-12).map(r => ({ label: r.date.slice(5).replace('-', '/').replace(/^0/, ''), value: fin(r.revenue) })), v => yen(v)),
      table(['日付', 'イベント', '売上', '会計数'], ec.slice().reverse().slice(0, 30).map(r => [dateLabel(r.date), r.eventName || nm.market[r.marketId] || '-', yen(fin(r.revenue)), r.accounts > 0 ? num(r.accounts) : '-']))] : h('p', null, 'データがありません。')));
  // くわしく(これまでの切り口×数字)
  const det = h('details', { class: 'card detail-sum', id: 'detail' }, h('summary', null, 'くわしく(切り口と数字を選ぶ)'));
  const inner = h('div'); det.append(inner);
  root.append(det);
  detail(inner, rows);
}

const pn = (pid, label) => { const p = productOf(pid); return p && p.photo ? h('span', { class: 'pn' }, thumb(p, { size: 32, cls: 'inl' }), label) : label; };
const pnByName = label => { const p = products().find(x => x.name === label); return p && p.photo ? h('span', { class: 'pn' }, thumb(p, { size: 32, cls: 'inl' }), label) : label; };
function table(head, body) {
  return h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, head.map((x, i) => h('th', { class: i ? '' : 'l' }, x)))),
    h('tbody', null, body.map(r => h('tr', null, r.map((c, i) => h('td', { class: i ? '' : 'l' }, c)))))));
}
function hbars(data, fmt) {
  return barChart(data.map(d => ({ ...d })), fmt);
}
// 縦棒(左から古い順)
function cols(data, fmt) {
  const n = data.length, W = 360, H = 170, padL = 6, padB = 22, padT = 20;
  const max = Math.max(1e-9, ...data.map(d => d.value));
  const gap = (W - padL * 2) / n, bw = Math.min(34, gap * 0.7);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': '縦棒グラフ' });
  svg.append(svgEl('line', { x1: padL, x2: W - padL, y1: H - padB, y2: H - padB, class: 'ax' }));
  data.forEach((d, i) => {
    const bh = Math.max(d.value > 0 ? 2 : 0, d.value / max * (H - padB - padT)), x = padL + gap * i + (gap - bw) / 2, y = H - padB - bh;
    svg.append(svgEl('rect', { x, y, width: bw, height: bh, rx: 2, class: i === n - 1 ? 'bar-gold' : 'b1' }));
    if (n <= 8) svg.append(svgEl('text', { x: x + bw / 2, y: y - 4, 'text-anchor': 'middle' }, fmt(d.value).replace('円', '')));
    svg.append(svgEl('text', { x: x + bw / 2, y: H - 6, 'text-anchor': 'middle', class: 'lab-s' }, d.label));
  });
  return svg;
}

function detail(root, rows) {
  const out = h('div'), nm = names();
  // 切り口は analytics.availableDimensions(rows) から(時間帯は 1 個ずつの古い記録があるときだけ)
  const dims = (() => {
    let d = null; try { d = has(analytics, 'availableDimensions') ? analytics.availableDimensions(rows) : null; } catch (e) { d = null; }
    if (!Array.isArray(d) || !d.length) return analytics.DIMENSIONS.filter(x => x.key !== 'hour');
    return d.map(x => typeof x === 'string' ? analytics.DIMENSIONS.find(y => y.key === x) : x).filter(Boolean);
  })().map(d => d.key === 'market' ? { ...d, label: '会場' } : d);
  const metrics = analytics.METRICS.filter(m => !/cost|原価/i.test(m.key + m.label));
  if (!dims.some(d => d.key === st.dim)) st.dim = dims[0].key;
  if (!dims.some(d => d.key === st.rowDim)) st.rowDim = dims[0].key;
  if (!dims.some(d => d.key === st.colDim)) st.colDim = (dims[1] || dims[0]).key;
  const sel = (opts, value, fn) => { const s = h('select', { onchange: () => fn(s.value) }, opts.map(([v, l]) => h('option', { value: v, selected: v === value }, l))); return s; };
  const filterBox = h('details', { class: 'card filt' }, h('summary', null, '絞り込み(期間・会場・商品)'),
    field('期間', sel([['all', 'ぜんぶ'], ['y1', '直近 12 か月'], ['ytd', '今年'], ['custom', '日付で決める']], st.period, v => { st.period = v; draw(); drawFilter(); })),
    h('div', { id: 'custom-range' }),
    field('会場', sel([['', 'すべて'], ...db.all('markets').map(m => [m.id, m.name])], st.marketId, v => { st.marketId = v; draw(); })),
    field('商品', sel([['', 'すべて'], ...products().map(p => [p.id, p.name])], st.productId, v => { st.productId = v; draw(); })));
  const drawFilter = () => {
    const box = filterBox.querySelector('#custom-range'); box.innerHTML = '';
    if (st.period === 'custom') box.append(h('div', { class: 'row' }, h('input', { type: 'date', value: st.from, onchange: e => { st.from = e.target.value; draw(); } }), '〜', h('input', { type: 'date', value: st.to, onchange: e => { st.to = e.target.value; draw(); } })));
  };
  drawFilter();
  root.append(h('section', { class: 'card' }, h('div', { class: 'lab' }, '切り口'), chips(dims.map(d => ({ value: d.key, label: d.label })), st.dim, v => { st.dim = v; draw(); }, { cls: 'compact' }),
    h('div', { class: 'lab' }, '数字'), chips(metrics.map(d => ({ value: d.key, label: d.label })), st.metric, v => { st.metric = v; draw(); }, { cls: 'compact' })), filterBox, out);

  function filter() {
    const f = {}, t = util.todayISO();
    if (st.period === 'y1') f.from = util.addDaysISO(t, -365);
    if (st.period === 'ytd') f.from = t.slice(0, 4) + '-01-01';
    if (st.period === 'custom') { if (st.from) f.from = st.from; if (st.to) f.to = st.to; }
    if (st.marketId) f.marketId = st.marketId;
    if (st.productId) f.productId = st.productId;
    return f;
  }
  function draw() {
    out.innerHTML = '';
    const f = filter(), fmt = fmtOf(st.metric);
    const noProfit = (...ds) => st.metric === 'profit' && ds.some(d => (analytics.PROFIT_FREE_DIMS || []).includes(d));
    let data = []; if (noProfit(st.dim)) { out.append(h('section', { class: 'card' }, h('h2', null, '利益'), h('p', null, '利益(売上金額 − 出店料)は出店ごとの数字なので、商品・種類・時間帯では出しません。会場・月などの切り口で見てください。'))); }
    else try { data = analytics.aggregate(rows, { dim: st.dim, metric: st.metric, filter: f, names: nm }); } catch (e) { out.append(h('p', null, '集計できませんでした: ' + e.message)); return; }
    const dl = dims.find(d => d.key === st.dim).label, ml = metrics.find(m => m.key === st.metric).label;
    if (!noProfit(st.dim)) out.append(h('section', { class: 'card' }, h('h2', null, `${dl}ごとの${ml}`), data.length ? [barChart(data, fmt), h('p', { class: 'hint' }, 'うすい棒は、出店が 3 回に満たない参考値です。'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', { class: 'l' }, dl), h('th', null, ml), h('th', null, '出店'))),
        h('tbody', null, data.map(d => h('tr', { class: d.note ? 'ref' : '' }, h('td', { class: 'l' }, st.dim === 'product' ? pnByName(d.label) : d.label, d.note && h('small', null, ' 参考値')), h('td', null, fmt(d.value)), h('td', null, d.events))))))] : h('p', null, 'この条件のデータはありません。')));
    // クロス表
    const cross = h('section', { class: 'card' }, h('h2', null, 'クロス表'));
    const dsel = (key) => sel(dims.map(d => [d.key, d.label]), st[key], v => { st[key] = v; draw(); });
    cross.append(h('div', { class: 'row' }, dsel('rowDim'), '×', dsel('colDim'), h('small', null, `(${ml})`)));
    if (noProfit(st.rowDim, st.colDim)) cross.append(h('p', { class: 'hint' }, '利益は出店ごとの数字なので、商品・種類・時間帯とのクロス表は出しません。'));
    else try { const pv = analytics.pivot(rows, { rowDim: st.rowDim, colDim: st.colDim, metric: st.metric, filter: f, names: nm }); cross.append(heat(pv, fmt)); } catch (e) { cross.append(h('p', null, '作れませんでした')); }
    out.append(cross);
    // 答え合わせ
    const acc = (() => { try { return forecast.accuracy(rows); } catch (e) { return []; } })();
    out.append(h('section', { class: 'card' }, h('h2', null, '推奨の答え合わせ'), acc.length ? [h('p', { class: 'hint' }, 'ずれ = 推奨 − 実際に売れた(推測)。プラスは多めに推奨、マイナスは少なめ。'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['商品', '回数', '平均ずれ', '平均の幅', '多すぎ', '少なすぎ'].map((x, i) => h('th', { class: i ? '' : 'l' }, x)))),
        h('tbody', null, acc.map(a => h('tr', null, h('td', { class: 'l' }, pn(a.productId, (productOf(a.productId) || {}).name || '?')), h('td', null, a.n), h('td', null, (a.meanError > 0 ? '+' : '') + a.meanError), h('td', null, a.mae), h('td', null, a.over), h('td', null, a.short))))))] : h('p', null, '推奨を使った出店が増えると、ここに答え合わせが出ます。')));
  }
  draw();
}

function barChart(data, fmt) {
  // 名前は棒の上の行に置く(長い商品名でも切れない)
  const rowH = 46, left = 0, W = 360, right = 8, valW = 92;
  const max = Math.max(1e-9, ...data.map(d => Math.abs(d.value))), H = data.length * rowH + 4;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'hbar', role: 'img', 'aria-label': '横棒グラフ' });
  data.forEach((d, i) => {
    const y = i * rowH + 4, off = d.photo ? 42 : 0, bw = Math.max(2, Math.abs(d.value) / max * (W - left - off - right - valW));
    const name = String(d.label);
    if (d.photo) svg.append(svgEl('image', { href: d.photo, x: left, y: y + 3, width: 36, height: 36, 'aria-hidden': 'true' }));
    svg.append(svgEl('text', { x: left + off, y: y + 13, class: 'hb-lab' }, name.length > 22 ? name.slice(0, 21) + '…' : name));
    svg.append(svgEl('rect', { x: left + off, y: y + 19, width: bw, height: 20, rx: 4, class: 'hb-bar' + (d.note ? ' ref' : '') + (d.value < 0 ? ' neg' : '') }));
    svg.append(svgEl('text', { x: left + off + bw + 5, y: y + 34, class: 'hb-val' }, fmt(d.value)));
  });
  return svg;
}
function heat(pv, fmt) {
  const flat = pv.cells.flat().filter(v => v != null), max = Math.max(1e-9, ...flat.map(Math.abs));
  return h('div', { class: 'table-wrap' }, h('table', { class: 'tbl heat' }, h('thead', null, h('tr', null, h('th', null), pv.cols.map(c => h('th', null, c.label)))),
    h('tbody', null, pv.rows.map((r, i) => h('tr', null, h('td', { class: 'l' }, r.label), pv.cells[i].map((v, j) => {
      const ref = pv.events && pv.events[i][j] < 3;
      return h('td', { class: ref ? 'ref' : '', style: v == null ? {} : { '--a': Math.min(1, Math.abs(v) / max).toFixed(2) } }, v == null ? '' : fmt(v));
    }))))));
}
