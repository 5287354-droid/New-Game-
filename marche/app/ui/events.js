import { util, db, model, has, marketOf, eventsSorted, weatherFor, searchPlace, products } from './api.js';
import { h, yen, dateLabel, dateLong, eventTitle, go, toast, chips, field, pageHead, empty, parseDate, isoDate, weatherText, once, monthOf, monthLabel } from './common.js';

let calMonth = null; // 'YYYY-MM'

export function events(root) {
  const today = util.todayISO();
  calMonth = calMonth || today.slice(0, 7);
  root.append(pageHead('出店', { back: '#/home', actions: h('a', { class: 'btn primary', href: '#/events/new' }, '＋ 新しい出店') }));
  const evs = eventsSorted();
  const upcoming = evs.filter(e => e.status !== 'closed' && e.date >= today);
  const unclosed = evs.filter(e => e.status !== 'closed' && e.date < today).reverse();
  const closed = evs.filter(e => e.status === 'closed').reverse();
  if (!evs.length) root.append(empty('まだ出店がありません。', h('a', { class: 'btn primary', href: '#/events/new' }, '出店を登録する')));
  if (upcoming.length) root.append(h('section', { class: 'card' }, h('h2', null, '予定'), upcoming.map(row)));
  if (unclosed.length) root.append(h('section', { class: 'card' }, h('h2', null, '販売記録がまだ'), unclosed.map(row)));
  if (closed.length) {
    root.append(h('h2', { class: 'month-h' }, '過去の出店'));
    const byMonth = new Map(); closed.forEach(e => { const k = monthOf(e.date); (byMonth.get(k) || byMonth.set(k, []).get(k)).push(e); });
    for (const [k, arr] of byMonth) root.append(h('section', { class: 'card' }, h('h2', null, monthLabel(k), h('small', null, `${arr.length}回`)), arr.map(row)));
  }
  const calBox = h('div');
  const draw = () => { calBox.innerHTML = ''; calBox.append(calendar(today, draw)); };
  root.append(h('details', { class: 'card' }, h('summary', null, 'カレンダーで見る'), calBox));
  draw();
}
function row(e) {
  const m = marketOf(e.marketId), d = parseDate(e.date);
  let sales = null; if (e.status === 'closed' && !e.cancelled) { try { sales = model.eventSummary(e.id).salesAmount; } catch (x) { /* */ } }
  return h('a', { class: 'ev-row', href: '#/event/' + e.id },
    h('span', { class: 'd' }, h('b', { class: 'num' }, d.getDate()), h('small', null, dateLabel(e.date).replace(/^\d+\/\d+/, '').replace(/[()]/g, '') + '曜')),
    h('span', { class: 'grow' }, h('b', null, e.eventName || (m ? m.name : '(会場なし)')),
      h('small', null, [e.eventName && m ? m.name : '', e.organizer, e.weather ? weatherText(e.weather) : ''].filter(Boolean).join(' ・ ')),
      sales != null && h('small', null, '売上 ' + yen(sales)), e.cancelled && h('small', null, '中止')),
    h('span', { class: 'go' }, e.status === 'closed' ? '済' : e.status === 'live' ? '当日' : '予定'));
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
  if (!ms.length) { root.append(empty('先に会場を登録します。', h('a', { class: 'btn primary', href: '#/settings/markets' }, '会場を登録する'))); return; }
  let marketId = q.market || (ms.length === 1 ? ms[0].id : null), date = q.date || util.todayISO(), weather = null, orgTouched = false;
  const wBox = h('div', { class: 'wx' }), btn = h('button', { class: 'btn primary lg block', onclick: once(create) }, '出店を登録する');
  const marketBox = h('div', { class: 'market-pick' }), memoBox = h('div');
  const nameIn = h('input', { type: 'text', placeholder: '例: 春のマルシェ', 'aria-label': 'イベント名' });
  const orgIn = h('input', { type: 'text', placeholder: '例: 〇〇商店街組合', 'aria-label': '主催者', oninput: () => { orgTouched = true; showMemo(); } });
  const orgChips = h('div', { class: 'chips compact' });
  const drawOrgs = () => {
    orgChips.innerHTML = '';
    (has(model, 'organizers') ? model.organizers() : []).slice(0, 8).forEach(o => orgChips.append(h('button', { type: 'button', class: 'chip' + (orgIn.value === o ? ' on' : ''), onclick: () => { orgIn.value = o; orgTouched = true; drawOrgs(); showMemo(); } }, o)));
  };
  const showMemo = () => {
    memoBox.innerHTML = '';
    const m = has(model, 'lastImprove') && marketId ? model.lastImprove({ marketId, organizer: orgIn.value.trim() }) : null;
    if (m) memoBox.append(memoCard(m));
  };
  const drawMarkets = () => { marketBox.innerHTML = ''; ms.forEach(m => marketBox.append(h('button', { class: 'market-card' + (m.id === marketId ? ' on' : ''), onclick: () => {
    marketId = m.id; if (!orgTouched && has(model, 'lastOrganizer')) orgIn.value = model.lastOrganizer(marketId) || ''; drawMarkets(); drawOrgs(); showMemo(); fetchWx(); check(); } },
    h('b', null, m.name), h('small', null, `${m.indoor ? '屋内' : '屋外'} ${m.openTime}-${m.closeTime}`)))); };
  const dateIn = h('input', { type: 'date', value: date, onchange: () => { date = dateIn.value; fetchWx(); check(); } });
  const check = () => { btn.disabled = !(marketId && date); };
  async function fetchWx() {
    weather = null; const m = marketOf(marketId);
    if (!m || !date) { wBox.textContent = ''; return; }
    if (m.lat == null) { wBox.textContent = ''; wBox.append(placeForm(m)); return; }
    wBox.textContent = '天気を調べています…';
    try { weather = await weatherFor({ lat: m.lat, lon: m.lon, date }); } catch (e) { weather = null; }
    wBox.textContent = weather ? '天気: ' + weatherText(weather) + (weather.source === 'forecast' ? '(予報)' : '') : '天気はまだ分かりません(約16日前から予報が出ます)。';
  }
  // 場所が未設定のとき、その場で地名を入れて決める
  function placeForm(m) {
    const q = h('input', { type: 'text', value: m.address || '', placeholder: '地名 例: 横浜市 みなとみらい', 'aria-label': '会場の地名' });
    const found = h('div', { class: 'found' });
    const search = async () => {
      const t = q.value.trim() || m.name; found.textContent = '探しています…'; let r = null;
      try { r = await searchPlace(t); } catch (e) { r = null; }
      found.innerHTML = '';
      if (r === null) { found.textContent = '探せませんでした。ネットにつながっているか確かめてください。あとから設定の「会場」でも決められます。'; return; }
      if (!r.length) { found.textContent = '見つかりませんでした。市や町の名前だけで試してください。'; return; }
      r.forEach(x => found.append(h('button', { class: 'btn block left', type: 'button', onclick: async () => {
        await db.put('markets', { ...db.get('markets', m.id), lat: x.lat, lon: x.lon, address: db.get('markets', m.id).address || (x.address + x.name) });
        found.textContent = `✓ ${x.address}${x.name} に決めました`; fetchWx(); } }, `${x.address}${x.name}`)));
    };
    return h('div', { class: 'place-form' }, h('p', null, '会場の場所が未設定なので、天気が取れません。地名を入れると決められます。'),
      h('div', { class: 'row' }, h('div', { class: 'grow' }, q), h('button', { class: 'btn', type: 'button', onclick: search }, '探す')), found);
  }
  async function create() {
    const dup = db.all('events').find(e => e.marketId === marketId && e.date === date);
    if (dup) { toast('同じ日・同じ会場の出店がすでにあります'); go('#/event/' + dup.id); return; }
    const ev = await model.createEvent({ marketId, date, eventName: nameIn.value.trim(), organizer: orgIn.value.trim() });
    if (weather) await db.put('events', { ...db.get('events', ev.id), weather });
    toast('登録しました'); go('#/event/' + ev.id);
  }
  root.append(h('section', { class: 'card' }, h('h2', null, '1. 会場'), marketBox, h('a', { class: 'link', href: '#/settings/markets' }, '＋ 会場を追加')),
    h('section', { class: 'card' }, h('h2', null, '2. 日付'), field('出店日', dateIn), wBox),
    h('section', { class: 'card' }, h('h2', null, '3. イベント名・主催者'), field('イベント名(任意)', nameIn), field('主催者(任意)', orgIn), orgChips.children.length || true ? orgChips : null), memoBox, btn);
  if (!orgIn.value && marketId && has(model, 'lastOrganizer')) orgIn.value = model.lastOrganizer(marketId) || '';
  drawMarkets(); drawOrgs(); showMemo(); check(); fetchWx();
}

// 前回の「改善点」
export function memoCard(m) {
  const who = [m.eventName, m.organizer].filter(Boolean).join(' ・ ');
  return h('div', { class: 'memo-card', role: 'note' }, h('b', null, `前回の改善点 ${dateLabel(m.date)}${who ? ' ' + who : ''}`), h('span', null, m.improve || m.memo));
}
