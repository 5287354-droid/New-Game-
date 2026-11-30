import { util, db, model, has, forecast, richRows, settings, marketOf, linesOf, activeProducts, productOf, weatherFor, salesOf } from './api.js';
import { h, yen, termNote, errorDialog, num, dateLong, eventTitle, go, toast, chips, field, pageHead, stepper, confirmDlg, weatherText, timeOf, empty } from './common.js';
import { result } from './result.js';

const DEFAULT_CHECK = ['値札・POP', '釣り銭(小銭・お札)', '袋・紙袋', 'テーブルクロス', '電卓・スマホの充電', '日よけ・雨よけ'];

export function eventDetail(root, id) {
  const ev = db.get('events', id);
  if (!ev) { root.append(pageHead('出店', { back: '#/events' }), empty('この出店は見つかりません。')); return; }
  if (ev.status === 'closed') return result(root, ev);
  return planScreen(root, ev);
}

async function computeRecs(ev, { setPlan }) {
  const rows = (() => { try { return richRows(); } catch (e) { return []; } })();
  const prods = activeProducts();
  await model.ensureLines(ev.id, prods.map(p => p.id));
  const market = marketOf(ev.marketId), markets = db.all('markets');
  for (const p of prods) {
    const l = db.get('lines', ev.id + ':' + p.id);
    let r = null;
    try { r = forecast.recommend({ product: p, market, event: ev, rows, markets, weather: ev.weather, settings: settings() }); } catch (e) { r = null; }
    let rec = r ? r.qty : null, reason = r ? r.reason : '';
    const nHist = r && r.nHistory != null ? r.nHistory : null;
    const noHist = nHist != null ? nHist === 0 : !rows.some(x => x.productId === p.id);
    if (noHist && p.usualQty > 0) { rec = p.usualQty; reason = `いつも持っていく数(${p.usualQty}個)`; }
    const planned = setPlan && (l.planned || 0) === 0 && l.recommended == null && rec != null ? rec : (l.planned || 0);
    await model.setPlanned(ev.id, p.id, planned, { recommended: rec, recReason: reason });
    const l2 = db.get('lines', ev.id + ':' + p.id);
    if (l2) await db.put('lines', { ...l2, suggestZero: !!(r && r.suggestZero), recN: nHist != null ? nHist : rows.filter(x => x.productId === p.id).length, recConf: r ? r.confidence || null : null, recWarn: !!(r && Array.isArray(r.factors) && r.factors.some(f => f && f.warn)) }); // 画面の「目安/記録N回」用
  }
}

async function planScreen(root, ev0) {
  const id = ev0.id; const today = util.todayISO();
  const m = marketOf(ev0.marketId);
  const body = h('div'); root.append(body);
  // 初回: 推奨を計算して持参数に入れる
  const lines0 = linesOf(id);
  const firstTime = !lines0.length || lines0.every(l => l.recommended == null);
  if (firstTime && ev0.status === 'planned') { body.append(h('div', { class: 'loading' }, '推奨の数を計算しています…')); await computeRecs(ev0, { setPlan: true }); body.innerHTML = ''; }
  else await model.ensureLines(id, activeProducts().map(p => p.id));
  draw();

  function draw() {
    const ev = db.get('events', id); if (!ev) return;
    body.innerHTML = '';
    body.append(pageHead(m ? m.name : '出店', { back: '#/events', actions: h('button', { class: 'btn ghost sm', onclick: del }, '削除') }),
      h('p', { class: 'sub-line' }, dateLong(ev.date), ' ', ev.startTime || '', '-', ev.endTime || ''));
    if (ev.status === 'live' || ev.date === today) body.append(liveCard(ev));
    else body.append(h('div', { class: 'row end top-start' }, h('button', { class: 'btn sm', onclick: () => start(ev) }, '▶ 当日の販売画面へ')));
    body.append(infoCard(ev), planCard(ev), checkCard(ev));
    if (ev.status !== 'live') body.append(h('button', { class: 'btn primary lg block', onclick: () => start(ev) }, '当日の販売を始める'));
  }
  async function start(ev) {
    if (ev.date !== today && !(await confirmDlg(`出店日は ${dateLong(ev.date)} です。今から販売を始めますか?`, { ok: '始める' }))) return;
    go('#/sell/' + id); // 販売画面で「つり銭」を聞いてから始める
  }
  async function del() {
    if (!(await confirmDlg('この出店と、その持参数・売上の記録を消します。', { ok: '消す', danger: true, title: '出店を削除' }))) return;
    try {
      if (has(model, 'deleteEvent')) await model.deleteEvent(id);
      else { for (const l of linesOf(id)) await db.del('lines', l.id); for (const s of salesOf(id)) await db.del('sales', s.id); for (const x of db.where('expenses', x => x.eventId === id)) await db.del('expenses', x.id); await db.del('events', id); }
    } catch (e) { await errorDialog('削除できませんでした', e); return; } toast('削除しました'); go('#/events');
  }
  function liveCard(ev) {
    const sales = salesOf(id), total = sales.reduce((a, s) => a + s.qty * s.unitPrice, 0);
    return h('section', { class: 'card hero live' }, h('div', { class: 'k' }, ev.status === 'live' ? '販売中' : '今日は出店日'),
      ev.status === 'live' && h('div', { class: 'big' }, yen(total)),
      h('div', { class: 'row' }, h('a', { class: 'btn primary lg grow', href: '#/sell/' + id, onclick: async e => { if (ev.status !== 'live' && ev.date !== today) { e.preventDefault(); if (await confirmDlg(`出店日は ${dateLong(ev.date)} です。今から販売を始めますか?`, { ok: '始める' })) go('#/sell/' + id); } } }, ev.status === 'live' ? '販売画面へ' : '販売を始める'),
        ev.status === 'live' && h('a', { class: 'btn lg', href: '#/close/' + id }, '締める')));
  }
  function infoCard(ev) {
    const wx = h('div', { class: 'wx-line' }, h('b', null, weatherText(ev.weather)), ev.weather && h('small', null, { forecast: '予報', archive: '実績', manual: '手入力' }[ev.weather.source] || ''));
    const setW = async w => { await db.put('events', { ...db.get('events', id), weather: w }); await computeRecs(db.get('events', id), {}); draw(); };
    const refresh = h('button', { class: 'btn sm', onclick: async () => {
      if (!m || m.lat == null) { toast('会場の場所が未設定です'); return; }
      toast('天気を調べています…');
      try { const w = await weatherFor({ lat: m.lat, lon: m.lon, date: ev.date }); if (w) { await setW(w); toast('天気を更新しました'); } else toast('まだ予報が出ていません'); } catch (e) { toast('天気を取れませんでした'); }
    } }, '天気を更新');
    const manual = chips(['晴れ', 'くもり', '雨', '雪'], ev.weather && ev.weather.label, async lab => {
      const code = { '晴れ': 0, 'くもり': 3, '雨': 61, '雪': 71 }[lab], o = ev.weather || {};
      await setW({ code, label: lab, tMax: o.tMax ?? null, tMin: o.tMin ?? null, precip: lab === '雨' ? 5 : 0, source: 'manual' });
    });
    const dl = h('input', { type: 'date', value: ev.applyDeadline || '', onchange: async () => { await db.put('events', { ...db.get('events', id), applyDeadline: dl.value || undefined }); toast('保存しました'); } });
    const fee = h('input', { type: 'checkbox', checked: !!ev.feePaid, onchange: async () => { await db.put('events', { ...db.get('events', id), feePaid: fee.checked }); } });
    return h('section', { class: 'card' }, h('h2', null, '天気と手続き'), wx, h('div', { class: 'row wrap' }, refresh, h('small', null, '手で直す:')), manual,
      field('申込の締切', dl), h('label', { class: 'check' }, fee, '出店料を払った'));
  }
  function planCard(ev) {
    const prods = activeProducts();
    const stockOf = pid => db.where('stock', s => s.productId === pid).reduce((a, s) => a + (s.qty || 0), 0);
    const sum = h('div', { class: 'plan-sum' });
    const rows = h('div');
    const calc = () => {
      let rev = 0, cost = 0, make = 0;
      prods.forEach(p => { const l = db.get('lines', id + ':' + p.id); if (!l) return; rev += l.planned * p.price; cost += l.planned * (p.cost || 0); make += Math.max(0, l.planned - stockOf(p.id)); });
      sum.innerHTML = ''; sum.append(h('div', null, h('small', null, '見込み売上(全部売れたら)'), h('b', { class: 'num' }, yen(rev))), h('div', null, h('small', null, '仕込む数(持参−在庫)'), h('b', { class: 'num' }, make + ' 個')), h('div', null, h('small', null, '原価'), h('b', { class: 'num' }, yen(cost))));
    };
    prods.forEach(p => {
      const l = db.get('lines', id + ':' + p.id); if (!l) return;
      const tail = h('small', { class: 'make' });
      const setTail = n => { const s = stockOf(p.id); tail.textContent = `仕込み ${Math.max(0, n - s)}` + (s ? `(在庫 ${s})` : ''); };
      setTail(l.planned);
      const st = stepper(l.planned, { onChange: async n => { await model.setPlanned(id, p.id, n, { recommended: l.recommended, recReason: l.recReason }); l.planned = n; setTail(n); calc(); mark(); markZero(); } });
      const metaText = () => { const n = l.recN; if (l.recommended == null) return ''; return (n === 0 || (n == null && l.recConf === 'low')) ? ' ・目安(記録0回)' : n != null ? ` ・記録${n}回` : ''; };
      const mark = () => { badge.textContent = l.recommended == null ? '' : (l.planned === l.recommended ? '推奨どおり' : `推奨 ${l.recommended}`) + metaText(); badge.className = 'badge' + (l.planned === l.recommended ? ' ok' : '') + (metaText().includes('目安') ? ' guess' : ''); };
      const badge = h('span', { class: 'badge' }); mark();
      const zeroNote = h('div', { class: 'zero-note' });
      const markZero = () => { zeroNote.textContent = l.suggestZero && l.planned === 0 ? '2回続けて売れませんでした。0 個・持って行かない? 持って行くなら ＋ で戻せます' : ''; };
      markZero();
      rows.append(h('div', { class: 'plan-row' }, h('div', { class: 'swatch', style: { background: p.color } }, p.emoji),
        h('div', { class: 'info' }, h('div', { class: 'nm' }, p.name, ' ', badge), h('div', { class: 'why' + (l.recWarn ? ' warn' : '') }, l.recWarn ? '注意: ' : '', l.recReason || ''), zeroNote), h('div', { class: 'ctl' }, tail, st)));
    });
    calc();
    return h('section', { class: 'card' }, h('h2', null, '持参計画'), termNote('rec', '「推奨」は、これまでの記録から計算した「持っていくとよい数」です。記録が少ないうちは「目安」です。'),
      h('div', { class: 'row wrap' }, h('button', { class: 'btn', onclick: async () => {
        for (const p of prods) { const l = db.get('lines', id + ':' + p.id); if (l && l.recommended != null) await model.setPlanned(id, p.id, l.recommended, { recommended: l.recommended, recReason: l.recReason }); }
        toast('推奨の数にしました'); draw(); } }, '全部推奨にする'),
        h('button', { class: 'btn', onclick: async () => { await computeRecs(db.get('events', id), {}); toast('推奨を計算し直しました'); draw(); } }, '推奨を計算し直す')),
      rows, sum);
  }
  function checkCard(ev) {
    const key = 'chk:' + id; let state = {}; try { state = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { /* */ }
    const items = [];
    const dim = new Set();
    activeProducts().forEach(p => { const l = db.get('lines', id + ':' + p.id); if (l && l.planned > 0) items.push(`${p.emoji} ${p.name} × ${l.planned}`); else if (l && l.suggestZero) { const t = `${p.emoji} ${p.name}(持って行かない?)`; items.push(t); dim.add(t); } });
    ((m && m.checklist && m.checklist.length) ? m.checklist : DEFAULT_CHECK).forEach(x => items.push(x));
    const total = items.length;
    const head = h('h2', null, '積み込みチェック ');
    const cnt = h('small', null); head.append(cnt);
    const upd = () => { cnt.textContent = `${items.filter(x => state[x]).length}/${total}`; };
    const list = h('div', null, items.map(x => h('label', { class: 'check big' + (dim.has(x) ? ' dim' : '') }, h('input', { type: 'checkbox', checked: !!state[x], onchange: e => { state[x] = e.target.checked; localStorage.setItem(key, JSON.stringify(state)); upd(); } }), x)));
    upd();
    return h('section', { class: 'card' }, head, list);
  }
}
