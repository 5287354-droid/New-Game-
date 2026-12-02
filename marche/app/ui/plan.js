// 出店の画面(#/event/id)。セクションを縦に並べる:
// 前回の改善点 / 持って行く数 / 基本情報 / 持ち物チェック / 当日の画面へ / 販売記録 / 振り返り / 宝物のことば
import { util, db, model, has, forecast, richRows, settings, marketOf, linesOf, activeProducts, productOf, weatherFor, salesOf } from './api.js';
import { h, yen, pct, num, termNote, errorDialog, dateLong, dateLabel, go, toast, chips, field, pageHead, stepper, confirmDlg, weatherText, empty, once } from './common.js';
import { resultDetails, saveCard } from './result.js';
import { memoCard } from './events.js';
import { wordSheet } from './people.js';

export function eventDetail(root, id) {
  const ev = db.get('events', id);
  if (!ev) { root.append(pageHead('出店', { back: '#/events' }), empty('この出店は見つかりません。')); return; }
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
  const body = h('div'); root.append(body);
  const mk = () => marketOf((db.get('events', id) || ev0).marketId);
  // 初回: 推奨を計算して目標持ち込み数の初期値にする
  const lines0 = linesOf(id);
  const firstTime = !lines0.length || lines0.every(l => l.recommended == null);
  if (firstTime && ev0.status === 'planned') { body.append(h('div', { class: 'loading' }, '推奨の数を計算しています…')); await computeRecs(ev0, { setPlan: true }); body.innerHTML = ''; }
  else await model.ensureLines(id, activeProducts().map(p => p.id));
  draw();

  const put = async patch => { const e = db.get('events', id); if (!e) return null; return db.put('events', { ...e, ...patch }); };
  const saved = () => toast('保存しました', 1200);

  function draw() {
    const ev = db.get('events', id); if (!ev) return;
    const m = mk();
    body.innerHTML = '';
    body.append(pageHead(ev.eventName || (m ? m.name : '出店'), { back: '#/events', actions: h('button', { class: 'btn ghost sm', onclick: del }, '削除') }),
      h('p', { class: 'sub-line' }, dateLong(ev.date), ' ', m ? m.name : '', ev.status === 'closed' ? ' ・済' : ev.status === 'live' ? ' ・当日' : ''));
    if (ev.status === 'closed') body.append(recordCard(ev), reviewCard(ev), wordsCard(ev), memoBox(ev), targetCard(ev), infoCard(ev), checkCard(ev));   // 締めた出店は、結果と振り返りを先頭に
    else body.append(memoBox(ev), targetCard(ev), infoCard(ev), checkCard(ev), liveCard(ev), recordCard(ev), reviewCard(ev), wordsCard(ev));
  }
  async function del() {
    if (!(await confirmDlg('この出店と、その持参数・売上の記録を消します。', { ok: '消す', danger: true, title: '出店を削除' }))) return;
    try {
      if (has(model, 'deleteEvent')) await model.deleteEvent(id);
      else { for (const l of linesOf(id)) await db.del('lines', l.id); for (const s of salesOf(id)) await db.del('sales', s.id); for (const x of db.where('expenses', x => x.eventId === id)) await db.del('expenses', x.id); await db.del('events', id); }
    } catch (e) { await errorDialog('削除できませんでした', e); return; } toast('削除しました'); go('#/events');
  }

  // ---- 1. 基本情報 ----
  function infoCard(ev) {
    const m = marketOf(ev.marketId);
    const dateIn = h('input', { type: 'date', value: ev.date, 'aria-label': '開催日', onchange: async () => {
      if (!dateIn.value) { dateIn.value = ev.date; return; }
      const dup = db.all('events').find(e => e.id !== id && e.marketId === ev.marketId && e.date === dateIn.value);
      if (dup) { toast('同じ日・同じ会場の出店がすでにあります'); dateIn.value = ev.date; return; }
      await put({ date: dateIn.value }); saved(); draw();
    } });
    const nameIn = h('input', { type: 'text', value: ev.eventName || '', placeholder: '例: 春のマルシェ', 'aria-label': 'イベント名', onchange: async () => { await put({ eventName: nameIn.value.trim() }); saved(); draw(); } });
    const orgIn = h('input', { type: 'text', value: ev.organizer || '', placeholder: '例: 〇〇商店街組合', 'aria-label': '主催者', onchange: async () => { await put({ organizer: orgIn.value.trim() }); saved(); draw(); } });
    const orgs = (has(model, 'organizers') ? model.organizers() : []).slice(0, 8);
    const orgChips = orgs.length ? h('div', { class: 'chips compact' }, orgs.map(o => h('button', { type: 'button', class: 'chip' + (o === ev.organizer ? ' on' : ''), onclick: async () => { await put({ organizer: o }); saved(); draw(); } }, o))) : null;
    const mSel = h('select', { 'aria-label': '会場', onchange: async () => {
      const nm = marketOf(mSel.value); if (!nm) return;
      const dup = db.all('events').find(e => e.id !== id && e.marketId === nm.id && e.date === ev.date);
      if (dup) { toast('同じ日・同じ会場の出店がすでにあります'); mSel.value = ev.marketId; return; }
      await put({ marketId: nm.id, ...(ev.status === 'planned' ? { startTime: nm.openTime || ev.startTime, endTime: nm.closeTime || ev.endTime } : {}) }); saved(); draw();
    } }, db.all('markets').map(x => h('option', { value: x.id, selected: x.id === ev.marketId }, x.name)));
    const wx = h('div', { class: 'wx-line' }, h('b', null, weatherText(ev.weather)), ev.weather && h('small', null, { forecast: '予報', archive: '実績', manual: '手入力' }[ev.weather.source] || ''));
    const setW = async w => { await put({ weather: w }); if (ev.status === 'planned') await computeRecs(db.get('events', id), {}); draw(); };
    const refresh = h('button', { class: 'btn sm', onclick: async () => {
      if (!m || m.lat == null) { toast('会場の場所が未設定です'); return; }
      toast('天気を調べています…');
      try { const w = await weatherFor({ lat: m.lat, lon: m.lon, date: ev.date }); if (w) { await setW(w); toast('天気を更新しました'); } else toast('まだ予報が出ていません'); } catch (e) { toast('天気を取れませんでした'); }
    } }, '天気を更新');
    const manual = chips(['晴れ', 'くもり', '雨', '雪'], ev.weather && ev.weather.label, async lab => {
      const code = { '晴れ': 0, 'くもり': 3, '雨': 61, '雪': 71 }[lab], o = ev.weather || {};
      await setW({ code, label: lab, tMax: o.tMax ?? null, tMin: o.tMin ?? null, precip: lab === '雨' ? 5 : 0, source: 'manual' });
    });
    const feeIn = h('input', { type: 'number', inputmode: 'numeric', min: 0, value: typeof ev.fee === 'number' ? ev.fee : '', placeholder: m && m.feeType !== 'percent' ? String(m.feeFixed || 0) : '会場の設定どおり', 'aria-label': '出店料(円)',
      onchange: async () => { const e = db.get('events', id); const n = { ...e }; if (feeIn.value === '') delete n.fee; else n.fee = Math.max(0, Math.round(Number(feeIn.value) || 0)); await db.put('events', n); saved(); } });
    const dl = h('input', { type: 'date', value: ev.applyDeadline || '', 'aria-label': '申込締切', onchange: async () => { const e = db.get('events', id); const n = { ...e }; if (dl.value) n.applyDeadline = dl.value; else delete n.applyDeadline; await db.put('events', n); saved(); } });
    const paid = h('input', { type: 'checkbox', checked: !!ev.feePaid, onchange: async () => { await put({ feePaid: paid.checked }); } });
    return h('section', { class: 'card', id: 'sec-info' }, h('h2', null, '基本情報'),
      field('開催日', dateIn), field('イベント名', nameIn), field('主催者', orgIn), orgChips, field('会場', mSel),
      h('div', { class: 'lab' }, '天気'), wx, h('div', { class: 'row wrap' }, refresh, h('small', null, '手で直す:')), manual,
      field('出店料(円)', feeIn, '空なら会場の設定どおり'), h('label', { class: 'check' }, paid, '出店料を払った'), field('申込の締切', dl));
  }

  // ---- 2. 前回の改善点(同じ会場・主催者) ----
  function memoBox(ev) {
    const box = h('div', { id: 'sec-memo' });
    const m = has(model, 'lastImprove') ? model.lastImprove({ marketId: ev.marketId, organizer: ev.organizer, excludeEventId: id, before: ev.date }) : null;
    if (m) box.append(h('section', { class: 'card improve-card' }, h('h2', null, '前回の改善点'), memoCard(m)));
    return box;
  }

  // ---- 3. 持って行く数(1 商品 1 行。理由は名前を押したときだけ) ----
  function targetCard(ev) {
    const prods = activeProducts();
    const editable = ev.status === 'planned';
    const sum = h('div', { class: 'plan-sum2', id: 'plan-sum' });
    const rows = h('div', { class: 'tg-list' });
    const lineOf = p => db.get('lines', id + ':' + p.id);
    const calc = () => {
      let rev = 0, cnt = 0;
      prods.forEach(p => { const l = lineOf(p); if (!l) return; const n = editable ? l.planned : (typeof l.target === 'number' ? l.target : l.planned); rev += n * p.price; cnt += n; });
      sum.innerHTML = ''; sum.append(h('span', null, '合計 ', h('b', { class: 'num' }, cnt), ' 個'), h('span', null, '見込み売上 ', h('b', { class: 'num' }, yen(rev))));
    };
    const shown = prods.filter(p => lineOf(p));
    shown.forEach(p => {
      const l = lineOf(p);
      const tgt = typeof l.target === 'number' ? l.target : l.planned;
      const dot = h('i', { class: 'tg-dot', 'aria-label': 'おすすめと違う数', role: 'img' });
      const why = h('div', { class: 'tg-why', hidden: true });
      const cur = () => editable ? l.planned : tgt;
      const mark = () => { dot.style.visibility = l.recommended != null && cur() !== l.recommended ? 'visible' : 'hidden'; };
      const whyText = () => {
        const bits = [];
        bits.push(p.name);
        if (l.recommended != null) bits.push(`おすすめ ${l.recommended} 個`);
        if (l.recReason) bits.push((l.recWarn ? '注意: ' : '') + l.recReason);
        if (editable && l.suggestZero && l.planned === 0) bits.push('2回続けて売れませんでした。持って行かない? 持って行くなら ＋ で戻せます');
        return bits.join('。') || 'おすすめはまだありません';
      };
      const ctl = editable
        ? stepper(l.planned, { onChange: async n => { await model.setPlanned(id, p.id, n, { recommended: l.recommended, recReason: l.recReason }); l.planned = n; l.target = n; calc(); mark(); if (!why.hidden) why.textContent = whyText(); } })
        : h('span', { class: 'num tg-fixed' }, h('b', null, tgt), ' 個', l.planned !== tgt ? h('small', null, ` (持参 ${l.planned})`) : null);
      mark();
      const nameBtn = h('button', { type: 'button', class: 'tg-name', 'aria-expanded': 'false', onclick: () => { why.hidden = !why.hidden; nameBtn.setAttribute('aria-expanded', String(!why.hidden)); if (!why.hidden) why.textContent = whyText(); } },
        h('span', { class: 'tg-emoji', style: { background: p.color }, 'aria-hidden': 'true' }, p.emoji), h('span', { class: 'tg-nm' }, p.name), dot);
      rows.append(h('div', { class: 'tg-item', 'data-pid': p.id }, h('div', { class: 'target-row' }, nameBtn, h('div', { class: 'ctl' }, ctl)), why));
    });
    calc();
    return h('section', { class: 'card', id: 'sec-target' }, h('h2', null, '持って行く数'),
      h('div', { class: 'tg-top' }, sum,
        editable && h('div', { class: 'row wrap' }, h('button', { class: 'btn', id: 'all-rec', onclick: async () => {
          const prev = [];   // 戻すための、変える前の数
          for (const p of prods) { const l = lineOf(p); if (l && l.recommended != null && l.planned !== l.recommended) prev.push({ pid: p.id, n: l.planned, rec: l.recommended, why: l.recReason }); }
          if (prev.length && !(await confirmDlg(`手で直した ${prev.length} 品も、おすすめの数に変わります。`, { ok: 'おすすめにする', title: '全部おすすめにしますか?' }))) return;
          for (const p of prods) { const l = lineOf(p); if (l && l.recommended != null) await model.setPlanned(id, p.id, l.recommended, { recommended: l.recommended, recReason: l.recReason }); }
          toast('おすすめの数にしました', 6000, prev.length ? { label: '元に戻す', fn: async () => { for (const x of prev) await model.setPlanned(id, x.pid, x.n, { recommended: x.rec, recReason: x.why }); toast('元に戻しました'); draw(); } } : undefined); draw(); } }, '全部おすすめにする'),
          h('button', { class: 'btn ghost sm', onclick: async () => { await computeRecs(db.get('events', id), {}); toast('おすすめを計算し直しました'); draw(); } }, '計算し直す'))),
      rows, editable && shown.length ? h('p', { class: 'hint' }, '名前を押すと、おすすめの理由が出ます。点(●)は、おすすめと違う数です。') : null,
      ev.status === 'planned' && h('a', { class: 'link', href: '#/prep' }, '仕込みの画面へ ›'));
  }

  // ---- 4. 持ち物チェック ----
  function checkCard(ev) {
    const items = has(model, 'checklistItems') ? model.checklistItems() : [];
    const m = marketOf(ev.marketId);
    const extra = ((m && m.checklist) || []).filter(x => !items.includes(x));
    const all = [...items, ...extra];
    const checks = { ...(ev.checks || {}) };
    const cnt = h('small', { class: 'check-prog' });
    const upd = () => { cnt.textContent = `${all.filter(x => checks[x]).length}/${all.length}`; };
    const list = h('div', null, all.map(x => h('label', { class: 'check big' }, h('input', { type: 'checkbox', checked: !!checks[x], onchange: async e => {
      checks[x] = e.target.checked; upd();
      try { await model.setCheck(id, x, e.target.checked); } catch (err) { await errorDialog('保存できませんでした', err); }
    } }), x)));
    upd();
    return h('section', { class: 'card', id: 'sec-check' }, h('h2', null, '持ち物チェック ', cnt), all.length ? list : h('p', { class: 'hint' }, 'チェックの項目がありません。設定で足せます。'),
      h('a', { class: 'link', href: '#/settings' }, '共通の項目を直す(設定) ›'));
  }

  // ---- 5. 当日の画面へ(小さめ) ----
  function liveCard(ev) {
    const outN = linesOf(id).filter(l => l.soldOutAt).length;
    return h('section', { class: 'card', id: 'sec-live' }, h('h2', null, '当日'),
      h('p', { class: 'hint' }, '売り切れた時刻と、欠品の声を押して残します。当日の画面を開くと、持って行く数は直せなくなります。' + (outN ? `(いま売り切れ ${outN} 品)` : '')),
      h('div', { class: 'row end' }, h('button', { class: 'btn sm', onclick: () => start(ev) }, '当日の画面へ ›')));
  }
  async function start(ev) {
    if (ev.date !== today && ev.status !== 'live' && !(await confirmDlg(`出店日は ${dateLong(ev.date)} です。今から当日の画面を開きますか?`, { ok: '開く' }))) return;
    go('#/sell/' + id);
  }

  // ---- 6. 販売記録 ----
  function recordCard(ev) {
    const sec = h('section', { class: 'card', id: 'sec-record' }, h('h2', null, '販売記録'));
    if (ev.status !== 'closed') {
      sec.append(h('p', { class: 'hint' }, '片付けのあと、商品ごとの売れ残り数と、会計数・売上金額を入れます。販売数と販売率は自動で出ます。'),
        h('a', { class: 'btn primary block', href: '#/close/' + id }, '販売記録をつける'));
      return sec;
    }
    let s = null; try { s = model.eventSummary(id); } catch (e) { /* */ }
    if (!s) { sec.append(h('p', null, '集計できませんでした。')); return sec; }
    if (ev.cancelled) sec.append(h('p', { class: 'warnline' }, '中止の回として記録しています(次回のおすすめの学習には入りません)。'));
    const k = (lab, val, cls = '') => h('div', { class: 'kpi ' + cls }, h('small', null, lab), h('b', { class: 'num' }, val));
    sec.append(h('div', { class: 'kpi-grid', id: 'rec-kpi' },
      k('販売数', s.carried > 0 ? `${num(s.soldCount)} / ${num(s.carried)} 個` : num(s.soldCount) + ' 個'), k('販売率', pct(s.sellRate)),
      k('会計数', s.accounts != null ? num(s.accounts) + ' 件' : '-'), k('売上金額', yen(s.salesAmount) + (s.salesSource === 'calc' ? '(計算)' : ''))));
    const pr = r => { const p = productOf(r.productId) || { name: '?', emoji: '' }; return h('div', { class: 'ans-row' }, h('div', { class: 'grow' }, h('b', null, `${p.emoji} ${p.name}`), h('small', null, `販売 ${r.sold} / 持ち込み ${r.planned}` + (r.sellRate != null ? `(${pct(r.sellRate)})` : ''))), h('span', { class: 'badge ' + (r.leftover > 0 ? 'left' : 'sold') }, r.leftover > 0 ? `売れ残り ${r.leftover}` : '完売')); };
    if (s.soldOutProducts.length) sec.append(h('h3', null, '完売 ', h('span', { class: 'badge sold' }, s.soldOutProducts.length + '品')), ...s.soldOutProducts.map(pr));
    if (s.leftoverProducts.length) sec.append(h('h3', null, '売れ残り ', h('span', { class: 'badge left' }, s.leftoverProducts.length + '品')), ...s.leftoverProducts.map(pr));
    sec.append(...[saveCard(ev)].filter(Boolean), h('div', { class: 'row wrap' }, h('a', { class: 'btn', href: '#/close/' + id }, '販売記録を直す')),
      h('details', { class: 'fix' }, h('summary', null, 'くわしい結果(利益・おすすめの答え合わせ)'), resultDetails(ev)));
    return sec;
  }

  // ---- 7. 振り返り(4 つ: 様子 / まとめ / 改善点 / 来てくれた知り合い) ----
  function reviewCard(ev) {
    const r = (has(model, 'reviewOf') ? model.reviewOf(ev) : null) || {};
    const summary0 = r.summary != null ? r.summary : [r.moments, r.good, r.nextMemo].filter(Boolean).join('\n');
    const F = [['scene', '会場やお客様の様子', '例: 家族連れが多かった', r.scene], ['summary', 'まとめ', '今日のこと・よかったこと', summary0], ['improve', '改善点', '次に直したいこと(次の出店の画面に出ます)', r.improve]];
    const ins = {};
    const form = F.map(([k, lab, ph, v]) => { ins[k] = h('textarea', { rows: 2, value: v || '', placeholder: ph, 'aria-label': lab }); return field(lab, ins[k]); });
    // 来てくれた知り合い・リピーター
    const picked = new Set((has(model, 'eventPeople') ? model.eventPeople(id) : []).map(x => x.id));
    const known = has(model, 'knownPeople') ? model.knownPeople() : [];
    let showAll = false;
    const chipBox = h('div', { class: 'chips compact', id: 'people-chips' });
    const drawChips = () => {
      chipBox.innerHTML = '';
      const sel = known.filter(k => picked.has(k.id)), rest = known.filter(k => !picked.has(k.id));
      const list = showAll ? known : [...sel, ...rest].slice(0, Math.max(20, sel.length)).sort((a, b) => known.indexOf(a) - known.indexOf(b));
      list.forEach(k => chipBox.append(h('button', { type: 'button', class: 'chip' + (picked.has(k.id) ? ' on' : ''), 'aria-pressed': String(picked.has(k.id)), 'data-pid': k.id, onclick: () => { if (picked.has(k.id)) picked.delete(k.id); else picked.add(k.id); drawChips(); } }, (picked.has(k.id) ? '✓ ' : '') + k.name)));
      if (!showAll && known.length > list.length) chipBox.append(h('button', { type: 'button', class: 'chip more', onclick: () => { showAll = true; drawChips(); } }, `もっと見る(${known.length - list.length})`));
    };
    drawChips();
    const newNames = h('textarea', { rows: 1, id: 'new-people', placeholder: '名前を書き足す(カンマや改行で、まとめて)', 'aria-label': '名前を書き足す' });
    const note = h('textarea', { rows: 2, value: r.peopleNote || '', placeholder: 'リピーターのことなど、ひとこと', 'aria-label': '知り合い・リピーターのメモ' });
    const splitNames = t => [...new Set(String(t || '').split(/[,、，\n]+/).map(x => x.trim()).filter(Boolean))];
    async function save() {
      try {
        let ids = [...picked];
        if (has(model, 'setEventPeople')) { ids = await model.setEventPeople(id, ids, splitNames(newNames.value)); newNames.value = ''; }
        await model.saveReview(id, { scene: ins.scene.value, summary: ins.summary.value, improve: ins.improve.value, people: ids, peopleNote: note.value });
        ids.forEach(x => picked.add(x));
        known.splice(0, known.length, ...(has(model, 'knownPeople') ? model.knownPeople() : []));
        drawChips();
        toast('振り返りを保存しました', 1500);
      } catch (e) { await errorDialog('保存できませんでした', e); }
    }
    return h('section', { class: 'card rev-in', id: 'sec-review' }, h('h2', null, '振り返り'), h('p', { class: 'hint' }, 'どれも空のままで大丈夫です。'), form,
      h('div', { class: 'lab' }, '来てくれた知り合い・リピーター'), chipBox, field('名前を書き足す', newNames), (r.peopleNote ? field('ひとこと', note) : null),
      h('button', { class: 'btn primary block', id: 'save-review', onclick: once(save) }, '振り返りを保存'));
  }

  // ---- 8. 宝物のことば ----
  function wordsCard(ev) {
    const ws = has(model, 'wordsList') ? model.wordsList().filter(w => w.eventId === id) : [];
    return h('section', { class: 'card', id: 'sec-words' }, h('h2', null, '宝物のことば'),
      ws.map(w => h('div', { class: 'word-row' }, h('div', { class: 'grow' }, h('span', { class: 'word-q' }, `「${w.text}」`), h('small', null, [w.personName, dateLabel(w.date)].filter(Boolean).join(' ・ '))))),
      h('button', { class: 'btn block', onclick: () => wordSheet({ eventId: id, done: draw }) }, '＋ この出店で、うれしかった言葉を残す'));
  }
}
