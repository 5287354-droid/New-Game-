import { util, db, model, marketOf, eventsSorted, weatherFor, products } from './api.js';
import { h, yen, dateLabel, dateLong, eventTitle, go, toast, chips, field, pageHead, empty, parseDate, isoDate, weatherText } from './common.js';

let calMonth = null; // 'YYYY-MM'

export function events(root) {
  const today = util.todayISO();
  calMonth = calMonth || today.slice(0, 7);
  root.append(pageHead('出店', { actions: h('a', { class: 'btn primary', href: '#/events/new' }, '＋ 新しい出店') }));
  const calBox = h('div', { class: 'card' });
  const listBox = h('div');
  root.append(calBox, listBox);
  const draw = () => { calBox.innerHTML = ''; calBox.append(calendar(today, draw)); };
  draw();
  const evs = eventsSorted();
  const upcoming = evs.filter(e => e.status !== 'closed' && e.date >= today);
  const unclosed = evs.filter(e => e.status !== 'closed' && e.date < today);
  const closed = evs.filter(e => e.status === 'closed').reverse();
  const group = (title, arr) => arr.length ? h('section', { class: 'card' }, h('h2', null, title), arr.map(row)) : null;
  listBox.append(group('これから', upcoming), group('締めていない', unclosed), group('済', closed.slice(0, 40)));
  if (!evs.length) listBox.append(empty('まだ出店がありません。'));
}
function row(e) {
  const dest = e.status === 'closed' || e.status === 'planned' || e.status === 'live' ? '#/event/' + e.id : '#/event/' + e.id;
  return h('a', { class: 'list-row', href: dest }, h('span', { class: 'dot ' + e.status }),
    h('span', { class: 'grow' }, eventTitle(e), h('small', null, e.weather ? weatherText(e.weather) : '')),
    h('span', { class: 'go' }, e.status === 'closed' ? '済' : e.status === 'live' ? '販売中' : '予定'));
}
function calendar(today, redraw) {
  const [y, m] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), start = first.getDay(), days = new Date(y, m, 0).getDate();
  const byDate = {}; db.all('events').forEach(e => (byDate[e.date] = byDate[e.date] || []).push(e));
  const shift = n => { const d = new Date(y, m - 1 + n, 1); calMonth = isoDate(d).slice(0, 7); redraw(); };
  const grid = h('div', { class: 'cal' }, ['日', '月', '火', '水', '木', '金', '土'].map((w, i) => h('div', { class: 'cal-w' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') }, w)));
  for (let i = 0; i < start; i++) grid.append(h('div'));
  for (let d = 1; d <= days; d++) {
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, es = byDate[iso] || [];
    const st = es.length ? (es.some(e => e.status !== 'closed') ? 'planned' : 'closed') : '';
    grid.append(h('button', { class: 'cal-d' + (iso === today ? ' today' : '') + (st ? ' has ' + st : ''), 'aria-label': `${m}月${d}日` + (es.length ? ' 出店あり' : ''),
      onclick: () => es.length === 1 ? go('#/event/' + es[0].id) : es.length ? go('#/event/' + es[0].id) : go('#/events/new?date=' + iso) },
      h('span', null, d), st && h('i', { class: 'mark ' + st }, st === 'closed' ? '済' : '予')));
  }
  return h('div', null, h('div', { class: 'cal-head' }, h('button', { class: 'btn sm', onclick: () => shift(-1), 'aria-label': '前の月' }, '‹'),
    h('b', null, `${y}年${m}月`), h('button', { class: 'btn sm', onclick: () => shift(1), 'aria-label': '次の月' }, '›')), grid,
    h('div', { class: 'legend' }, h('i', { class: 'mark planned' }, '予'), '予定 ', h('i', { class: 'mark closed' }, '済'), '済'));
}

export function newEvent(root, q) {
  const ms = db.all('markets');
  root.append(pageHead('新しい出店', { back: '#/events' }));
  if (!ms.length) { root.append(empty('先にマルシェ(会場)を登録します。', h('a', { class: 'btn primary', href: '#/catalog/markets' }, '会場を登録する'))); return; }
  let marketId = q.market || (ms.length === 1 ? ms[0].id : null), date = q.date || util.todayISO(), weather = null;
  const wBox = h('div', { class: 'wx' }), btn = h('button', { class: 'btn primary lg', onclick: create }, '出店を登録する');
  const marketBox = h('div', { class: 'market-pick' });
  const drawMarkets = () => { marketBox.innerHTML = ''; ms.forEach(m => marketBox.append(h('button', { class: 'market-card' + (m.id === marketId ? ' on' : ''), onclick: () => { marketId = m.id; drawMarkets(); fetchWx(); check(); } },
    h('b', null, m.name), h('small', null, `${m.indoor ? '屋内' : '屋外'} ${m.openTime}-${m.closeTime}`)))); };
  const dateIn = h('input', { type: 'date', value: date, onchange: () => { date = dateIn.value; fetchWx(); check(); } });
  const check = () => { btn.disabled = !(marketId && date); };
  async function fetchWx() {
    weather = null; const m = marketOf(marketId);
    if (!m || !date) { wBox.textContent = ''; return; }
    if (m.lat == null) { wBox.textContent = '会場の場所が未設定なので、天気は取れません。'; return; }
    wBox.textContent = '天気を調べています…';
    try { weather = await weatherFor({ lat: m.lat, lon: m.lon, date }); } catch (e) { weather = null; }
    wBox.textContent = weather ? '天気: ' + weatherText(weather) + (weather.source === 'forecast' ? '(予報)' : '') : '天気はまだ分かりません(約16日前から予報が出ます)。';
  }
  async function create() {
    btn.disabled = true;
    const dup = db.all('events').find(e => e.marketId === marketId && e.date === date);
    if (dup) { toast('同じ日の出店がすでにあります'); go('#/event/' + dup.id); return; }
    const ev = await model.createEvent({ marketId, date });
    if (weather) await db.put('events', { ...db.get('events', ev.id), weather });
    toast('登録しました'); go('#/event/' + ev.id);
  }
  root.append(h('section', { class: 'card' }, h('h2', null, '1. マルシェを選ぶ'), marketBox, h('a', { class: 'link', href: '#/catalog/markets' }, '＋ 会場を追加')),
    h('section', { class: 'card' }, h('h2', null, '2. 日付'), field('出店日', dateIn), wBox), btn);
  drawMarkets(); check(); fetchWx();
}
