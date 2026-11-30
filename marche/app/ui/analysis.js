import { util, db, model, has, analytics, forecast, richRows, names, products, productOf } from './api.js';
import { h, svgEl, yen, num, pct, chips, field, pageHead, empty } from './common.js';

const st = { dim: 'month', metric: 'revenue', period: 'all', from: '', to: '', marketId: '', productId: '', rowDim: 'product', colDim: 'season' };
const fmtOf = metric => ({ revenue: yen, profit: yen, perCustomer: yen, perHour: yen, wasteYen: yen, soldOutRate: pct, leftoverRate: pct }[metric] || num);

export function analysis(root) {
  const rows = richRows();
  root.append(pageHead('分析'));
  if (!rows.length) { root.append(empty('締めた出店がまだありません。出店を締めると、ここで売上や傾向を見られます。', (() => { try { return has(model, 'hasRealData') && model.hasRealData(); } catch (e) { return false; } })() ? null : h('a', { class: 'btn', href: '#/settings' }, 'サンプルデータで試す(設定)'))); return; }
  const out = h('div'), nm = names();
  // 切り口は analytics.availableDimensions(rows) から(時間帯は 1 個ずつの古い記録があるときだけ)
  const dims = (() => {
    let d = null; try { d = has(analytics, 'availableDimensions') ? analytics.availableDimensions(rows) : null; } catch (e) { d = null; }
    if (!Array.isArray(d) || !d.length) return analytics.DIMENSIONS.filter(x => x.key !== 'hour');
    return d.map(x => typeof x === 'string' ? analytics.DIMENSIONS.find(y => y.key === x) : x).filter(Boolean);
  })();
  const metrics = analytics.METRICS;
  if (!dims.some(d => d.key === st.dim)) st.dim = dims[0].key;
  if (!dims.some(d => d.key === st.rowDim)) st.rowDim = dims[0].key;
  if (!dims.some(d => d.key === st.colDim)) st.colDim = (dims[1] || dims[0]).key;
  const sel = (opts, value, fn) => { const s = h('select', { onchange: () => fn(s.value) }, opts.map(([v, l]) => h('option', { value: v, selected: v === value }, l))); return s; };
  const filterBox = h('details', { class: 'card filt' }, h('summary', null, '絞り込み(期間・マルシェ・商品)'),
    field('期間', sel([['all', 'ぜんぶ'], ['y1', '直近 12 か月'], ['ytd', '今年'], ['custom', '日付で決める']], st.period, v => { st.period = v; draw(); drawFilter(); })),
    h('div', { id: 'custom-range' }),
    field('マルシェ', sel([['', 'すべて'], ...db.all('markets').map(m => [m.id, m.name])], st.marketId, v => { st.marketId = v; draw(); })),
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
    let data = []; try { data = analytics.aggregate(rows, { dim: st.dim, metric: st.metric, filter: f, names: nm }); } catch (e) { out.append(h('p', null, '集計できませんでした: ' + e.message)); return; }
    const dl = dims.find(d => d.key === st.dim).label, ml = metrics.find(m => m.key === st.metric).label;
    out.append(h('section', { class: 'card' }, h('h2', null, `${dl}ごとの${ml}`), data.length ? [barChart(data, fmt), h('p', { class: 'hint' }, 'うすい棒は、出店が 3 回に満たない参考値です。'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', { class: 'l' }, dl), h('th', null, ml), h('th', null, '出店'))),
        h('tbody', null, data.map(d => h('tr', { class: d.note ? 'ref' : '' }, h('td', { class: 'l' }, d.label, d.note && h('small', null, ' 参考値')), h('td', null, fmt(d.value)), h('td', null, d.events))))))] : h('p', null, 'この条件のデータはありません。')));
    // クロス表
    const cross = h('section', { class: 'card' }, h('h2', null, 'クロス表'));
    const dsel = (key) => sel(dims.map(d => [d.key, d.label]), st[key], v => { st[key] = v; draw(); });
    cross.append(h('div', { class: 'row' }, dsel('rowDim'), '×', dsel('colDim'), h('small', null, `(${ml})`)));
    try { const pv = analytics.pivot(rows, { rowDim: st.rowDim, colDim: st.colDim, metric: st.metric, filter: f, names: nm }); cross.append(heat(pv, fmt)); } catch (e) { cross.append(h('p', null, '作れませんでした')); }
    out.append(cross);
    // 答え合わせ
    const acc = (() => { try { return forecast.accuracy(rows); } catch (e) { return []; } })();
    out.append(h('section', { class: 'card' }, h('h2', null, '推奨の答え合わせ'), acc.length ? [h('p', { class: 'hint' }, 'ずれ = 推奨 − 実際に売れた(推測)。プラスは多めに推奨、マイナスは少なめ。'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['商品', '回数', '平均ずれ', '平均の幅', '多すぎ', '少なすぎ'].map((x, i) => h('th', { class: i ? '' : 'l' }, x)))),
        h('tbody', null, acc.map(a => h('tr', null, h('td', { class: 'l' }, (productOf(a.productId) || {}).name || '?'), h('td', null, a.n), h('td', null, (a.meanError > 0 ? '+' : '') + a.meanError), h('td', null, a.mae), h('td', null, a.over), h('td', null, a.short))))))] : h('p', null, '推奨を使った出店が増えると、ここに答え合わせが出ます。')));
  }
  draw();
}

function barChart(data, fmt) {
  // 名前は棒の上の行に置く(長い商品名でも切れない)
  const rowH = 46, left = 0, W = 360, right = 8, valW = 92;
  const max = Math.max(1e-9, ...data.map(d => Math.abs(d.value))), H = data.length * rowH + 4;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'hbar', role: 'img', 'aria-label': '横棒グラフ' });
  data.forEach((d, i) => {
    const y = i * rowH + 4, bw = Math.max(2, Math.abs(d.value) / max * (W - left - right - valW));
    const name = String(d.label);
    svg.append(svgEl('text', { x: left, y: y + 13, class: 'hb-lab' }, name.length > 22 ? name.slice(0, 21) + '…' : name));
    svg.append(svgEl('rect', { x: left, y: y + 19, width: bw, height: 20, rx: 4, class: 'hb-bar' + (d.note ? ' ref' : '') + (d.value < 0 ? ' neg' : '') }));
    svg.append(svgEl('text', { x: left + bw + 5, y: y + 34, class: 'hb-val' }, fmt(d.value)));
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
