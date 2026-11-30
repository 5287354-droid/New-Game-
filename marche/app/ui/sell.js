import { util, db, model, has, settings, saveSettings, productOf, marketOf, salesOf, activeProducts } from './api.js';
import { h, yen, timeOf, toast, buzz, confirmDlg, sheet, go } from './common.js';
import { showSaveBand } from './shell.js';

const GROUP_MS = 20000;   // 前のタップから 20 秒以内は同じ会計(ticket)
const LONG_MS = 900;      // 長押しでその商品の直前 1 件を取り消す(押している間、タイルに輪が満ちる)
const UNDO_GAP = 1000;    // 「直前を取り消す」の二度押しは 1 回にする
const UNDO_BATCH = 6000;  // この間に続けて取り消した分は、「元に戻す」でまとめて戻る

// 販売開始時の「つり銭はいくら?」。null = 出店の画面に戻る
function askCash(init) {
  return new Promise(res => {
    const back = h('div', { class: 'sheet-back center' });
    const inp = h('input', { type: 'number', inputmode: 'numeric', value: init, class: 'cash-in', 'aria-label': 'つり銭の金額' });
    const done = v => { back.remove(); res(v); };
    const plus = v => h('button', { class: 'btn sm', onclick: () => { inp.value = (Number(inp.value) || 0) + v; } }, '+' + v.toLocaleString('ja-JP'));
    back.append(h('div', { class: 'dialog', role: 'dialog' }, h('b', null, 'つり銭はいくら?'),
      h('p', { class: 'hint' }, '財布に最初に入れてきた現金です。締めのとき、現金が合っているか確かめるのに使います。'),
      h('div', { class: 'cash-row' }, inp, h('span', null, '円')),
      h('div', { class: 'row wrap' }, plus(1000), plus(5000), plus(10000), h('button', { class: 'btn sm', onclick: () => { inp.value = 0; } }, '0')),
      h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => done(null) }, 'もどる'), h('button', { class: 'btn primary', onclick: () => done(Math.max(0, Math.round(Number(inp.value) || 0))) }, '販売を始める'))));
    document.body.append(back); setTimeout(() => { inp.focus(); inp.select(); }, 50);
  });
}

export function sell(root, id) {
  const ev0 = db.get('events', id);
  if (!ev0) { go('#/events'); return; }
  const m = marketOf(ev0.marketId);
  let mode = localStorage.getItem('sellMode') || 'quick';
  const cart = new Map(); let pulse = null, queue = Promise.resolve(), wake = null, dead = false, wakeFail = false;
  let nextPay = 'cash', paySince = 0, lastTap = null, showOthers = false, ovr = null, pending = 0, payTimer = null, inflight = 0, skipGuard = false, lastUndoAt = 0, batch = null, redrawT = null;
  const cartTickets = new Set();
  const enqueue = fn => { inflight++; return queue.then(fn).finally(() => { inflight--; }); };
  const el = h('div', { class: 'sell' });
  root.append(el);
  document.body.classList.add('selling');

  (async () => {
    const e0 = db.get('events', id);
    if (e0.status === 'planned' || (e0.cashStart == null && !salesOf(id).length)) {
      const init = settings().cashStartDefault ?? e0.cashStart ?? 0;
      const v = await askCash(init);
      if (dead) return;
      if (v == null) { skipGuard = true; go('#/event/' + id); return; }
      if (e0.status === 'planned') await model.startEvent(id, { cashStart: v });
      const e1 = db.get('events', id); if (e1 && e1.cashStart !== v) await db.put('events', { ...e1, cashStart: v });
      await saveSettings({ cashStartDefault: v });
    }
    await model.ensureLines(id, activeProducts().map(p => p.id));
    draw();
  })().catch(e => { console.error(e); showSaveBand(); });

  // 画面を消さない
  const getWake = async () => {
    try { if (!dead && 'wakeLock' in navigator && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen'); else if (!('wakeLock' in navigator)) wakeFail = true; }
    catch (e) { wakeFail = true; if (!dead) draw(); }
  };
  // 他のタブ・もう 1 台の変更で描き直す。自分の書き込み中(inflight)は無視 = 二重に描かない
  const offChange = db.onChange(c => {
    if (dead || inflight > 0 || pending > 0 || !['sales', 'lines', 'events', 'products', '*'].includes(c.store)) return;
    clearTimeout(redrawT); redrawT = setTimeout(() => { if (!dead && !inflight && !pending && el.querySelector('.sell-bar')) draw(); }, 120);
  });
  const onVis = () => { getWake(); if (document.visibilityState === 'visible' && expireCashless()) draw(); };
  document.addEventListener('visibilitychange', onVis); getWake();

  const lineOf = p => db.get('lines', id + ':' + p.id) || { planned: 0, asks: 0 };
  const soldNow = p => { try { return model.soldOf(id, p.id); } catch (e) { return 0; } };
  const remain = p => { try { return model.remainingOf(id, p.id); } catch (e) { return 0; } };
  const remShown = p => (ovr && ovr.rem.has(p.id)) ? ovr.rem.get(p.id) : remain(p);
  const cartQty = pid => cart.get(pid) || 0;
  const cartTotal = () => [...cart].reduce((a, [pid, q]) => a + q * productOf(pid).price, 0);
  const cartCount = () => [...cart.values()].reduce((a, b) => a + b, 0);
  const real = () => { const sales = salesOf(id); return { total: sales.reduce((a, s) => a + s.qty * s.unitPrice, 0), items: sales.reduce((a, s) => a + s.qty, 0), cust: new Set(sales.map(s => s.ticket || s.id)).size }; };
  const shown = () => (ovr ? ovr : real());

  function draw() {
    if (dead) return;
    const st = shown();
    const act = activeProducts();
    const mainList = act.filter(p => lineOf(p).planned > 0 || soldNow(p) > 0), others = act.filter(p => !mainList.includes(p));
    el.innerHTML = '';
    el.append(h('div', { class: 'sell-top' },
      h('button', { class: 'btn sm', onclick: leave, 'aria-label': '販売画面を出る' }, '‹ 出る'),
      h('div', { class: 'sell-title' }, m ? m.name : ''),
      h('div', { class: 'seg', role: 'group', 'aria-label': '記録のしかた' },
        ['quick', 'cart'].map(k => h('button', { class: mode === k ? 'on' : '', 'aria-pressed': mode === k, onclick: () => switchMode(k) }, k === 'quick' ? 'すぐ記録' : 'まとめ会計')))));
    if (mode === 'quick') {
      const cl = nextPay === 'cashless', n = cl && lastTap && lastTap.pay === 'cashless' ? lastTap.n : 0;
      el.append(h('div', { class: 'payrow' + (cl ? ' cl' : '') },
        h('div', { class: 'seg', role: 'group', 'aria-label': 'お客さんの支払い' },
          [['cash', '現金'], ['cashless', 'キャッシュレス']].map(([k, l]) => h('button', { class: nextPay === k ? 'on' : '', 'aria-pressed': nextPay === k, onclick: () => { if (k === nextPay) return; nextPay = k; paySince = Date.now(); lastTap = null; clearTimeout(payTimer); if (k === 'cashless') armPayTimer(); draw(); } }, l))),
        cl ? h('div', { class: 'cl-band grow' }, h('b', null, n ? `キャッシュレスの客: ${n}点` : 'キャッシュレスの客'), h('button', { class: 'btn sm', onclick: nextCustomer }, '次の客へ'))
          : h('small', null, 'キャッシュレスのお客さんは、先に右を押します')));
    }
    const cols = mainList.length > 6 ? 3 : 2;
    const grid = h('div', { class: 'tiles c' + cols });
    mainList.forEach(p => grid.append(tile(p)));
    const wrap = h('div', { class: 'tiles-wrap' });
    if (wakeFail && !localStorage.getItem('marche.wakeTip')) wrap.append(h('div', { class: 'tipcard' }, h('span', { class: 'grow' }, '画面が暗くなるときは、端末の「設定」→「画面表示と明るさ」→「自動ロック」を「なし」にしてください。'),
      h('button', { class: 'btn sm', onclick: () => { localStorage.setItem('marche.wakeTip', '1'); draw(); } }, '閉じる')));
    wrap.append(mainList.length ? grid : h('p', { class: 'tip' }, '持参数が入った商品がありません。下の「ほかの商品」から選べます。'));
    if (others.length) {
      const g2 = h('div', { class: 'tiles c2' }); others.forEach(p => g2.append(tile(p)));
      wrap.append(h('details', { class: 'others', open: showOthers, ontoggle: e => { showOthers = e.target.open; } }, h('summary', null, `ほかの商品(${others.length})`), h('p', { class: 'hint' }, '持参数が 0 の商品です。押すと「売れた」か「欠品の声」を選べます。'), g2));
    }
    wrap.append(mode === 'quick' ? h('p', { class: 'tip' }, 'タップで「売れた」を記録。まちがえたら、商品を長押し(輪が満ちるまで)でその商品の直前 1 件を取り消します。') : h('p', { class: 'tip' }, '商品をタップしてカートに入れ、「会計へ」で記録します。'));
    el.append(wrap);
    if (mode === 'cart') el.append(h('div', { class: 'cartbar' + (cart.size ? ' on' : '') },
      h('div', { class: 'grow' }, h('small', null, `カート ${cartCount()}点`), h('b', { class: 'num' }, yen(cartTotal()))),
      h('button', { class: 'btn ghost', disabled: !cart.size, onclick: () => { cart.clear(); draw(); } }, 'カラにする'),
      h('button', { class: 'btn primary lg', disabled: !cart.size, onclick: checkout }, '会計へ')));
    el.append(h('div', { class: 'sell-bar' },
      stat('今日の売上', yen(st.total), 'big'), stat('点数', st.items), stat('客数', st.cust),
      h('button', { class: 'btn undo', disabled: !(st.items > 0), onclick: undo }, '直前を\n取り消す')));
    pulse = null;
  }
  // キャッシュレスは「この客のあいだ」続く。最後のタップから 20 秒たつか「次の客へ」で現金に戻る
  function nextCustomer() { clearTimeout(payTimer); nextPay = 'cash'; lastTap = null; draw(); }
  // タイマーが遅れても(画面を消した・別のアプリにいた)、時刻で確かめて現金に戻す
  function expireCashless() {
    if (nextPay !== 'cashless') return false;
    const now = Date.now(), base = lastTap && lastTap.pay === 'cashless' ? lastTap.t : paySince;
    if (now - base < GROUP_MS) return false;
    clearTimeout(payTimer); nextPay = 'cash'; lastTap = null; return true;
  }
  // すぐ記録の会計まとめ(tap と 1 個多く で共通): 同じ客なら同じ ticket
  function account() {
    expireCashless();
    const now = Date.now(), pay = nextPay;
    const grouped = !!(lastTap && now - lastTap.t < GROUP_MS && lastTap.pay === pay && !lastTap.cart);
    const ticket = grouped ? lastTap.ticket : util.uid();
    lastTap = { t: now, ticket, pay, n: grouped ? lastTap.n + 1 : 1 };
    if (pay === 'cashless') armPayTimer();
    return { pay, ticket, grouped };
  }
  const armPayTimer = () => { clearTimeout(payTimer); payTimer = setTimeout(() => { if (nextPay === 'cashless' && !dead) nextCustomer(); }, GROUP_MS); };
  const stat = (lab, v, cls = '') => h('div', { class: 'stat ' + cls }, h('small', null, lab), h('b', { class: 'num' }, v));

  async function switchMode(k) {
    if (k === mode) return;
    if (cart.size && !(await confirmDlg('カートに入れた商品が消えます。切り替えますか?', { ok: '切り替える', cancel: 'やめる' }))) return;
    mode = k; localStorage.setItem('sellMode', k); cart.clear(); draw();
  }

  function tile(p) {
    const l = lineOf(p);
    const rem = remShown(p), inCart = cartQty(p.id), left = rem - inCart;
    const base = Math.max(l.recommended || 0, l.planned || 0);
    const out = rem <= 0, low = !out && (left <= 2 || left <= base * 0.15);
    const none = out && !l.soldOutAt && !(l.planned > 0);
    const cls = 'tile' + (out ? ' out' : low ? ' low' : '') + (pulse === p.id ? ' pulse' : '') + (inCart ? ' incart' : '');
    let timer = null, fired = false;
    const ring = h('span', { class: 'ring', 'aria-hidden': 'true' });
    ring.innerHTML = '<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" pathLength="100"/></svg>';
    const clear = () => { clearTimeout(timer); timer = null; btn.classList.remove('holding'); };
    const btn = h('button', { class: cls, style: { '--c': p.color || '#e9e1d0' }, 'aria-label': `${p.name} ${p.price}円 残り${rem}`,
      onpointerdown: () => { fired = false; clear(); if (mode === 'cart') return; btn.classList.add('holding'); timer = setTimeout(() => { fired = true; btn.classList.remove('holding'); buzz(30); undoProduct(p); }, LONG_MS); },
      onpointerup: clear, onpointerleave: clear, onpointercancel: clear, oncontextmenu: e => e.preventDefault(),
      onclick: () => { if (fired) { fired = false; return; } tap(p, out); } },
      ring, inCart > 0 && h('span', { class: 'cnt' }, '×' + inCart),
      h('span', { class: 'em' }, p.emoji || '🧺'), h('span', { class: 'nm' }, p.name), h('span', { class: 'pr num' }, yen(p.price)),
      h('span', { class: 'rem num' }, out ? (none ? '持参なし' : l.soldOutAt ? '完売 ' + timeOf(l.soldOutAt) : '完売') : `残り ${left}`),
      out && h('span', { class: 'ask' }, 'タップで選ぶ' + (l.asks ? `(欠品の声 ${l.asks})` : '')));
    return btn;
  }

  // 失敗したら画面を元に戻して赤い帯を出す
  const fail = async (e, before) => {
    console.error(e);
    try { for (const s of salesOf(id)) if (before && !before.has(s.id)) await db.del('sales', s.id); } catch (x) { /* */ }
    showSaveBand();
  };

  function tap(p, out) {
    buzz(10);
    if (out) { extraSheet(p); return; }
    if (mode === 'cart') {
      if (cartQty(p.id) >= remain(p)) { toast('残りがありません'); return; }
      cart.set(p.id, cartQty(p.id) + 1); pulse = p.id; draw(); return;
    }
    // すぐ記録: 画面は先に更新し(楽観更新)、保存に失敗したら戻す
    const { pay, ticket, grouped } = account();
    const cur = shown();
    if (!ovr) ovr = { rem: new Map(), total: cur.total, items: cur.items, cust: cur.cust };
    ovr.rem.set(p.id, remShown(p) - 1); ovr.total += p.price; ovr.items += 1; if (!grouped) ovr.cust += 1;
    pending++; pulse = p.id; draw();
    queue = enqueue(async () => {
      const before = new Set(salesOf(id).map(s => s.id));
      try { await model.recordSale(id, p.id, { qty: 1, pay, ticket }); }
      catch (e) { await fail(e, before); }
    }).finally(() => { pending--; if (!pending) ovr = null; draw(); });
  }

  // 完売・持参 0 の商品をタップしたとき
  function extraSheet(p) {
    const l = lineOf(p);
    sheet(p.name, close => h('div', { class: 'extra' },
      h('p', null, `持参 ${l.planned || 0}・売れた ${soldNow(p)}。いま残りがありません。`),
      h('button', { class: 'btn primary lg block', onclick: () => { close(); recordExtra(p); } }, mode === 'cart' ? '1個多く持ってきていた(カートに入れる)' : '1個多く持ってきていた(売れた)'),
      h('button', { class: 'btn lg block', onclick: () => { close(); ask(p); } }, '欠品の声 +1'),
      h('small', { class: 'hint' }, '「多く持ってきていた」を選ぶと、持参数を 1 増やして売上に入れます。')));
  }
  function recordExtra(p) {
    if (mode === 'cart') {   // まとめ会計: 持参を 1 個増やして、カートに入れる
      queue = enqueue(async () => {
        try {
          if (has(model, 'extendPlanned')) await model.extendPlanned(id, p.id, 1);
          else { const l = lineOf(p); await model.setPlanned(id, p.id, (l.planned || 0) + 1, { recommended: l.recommended, recReason: l.recReason }); }
          cart.set(p.id, cartQty(p.id) + 1); pulse = p.id; buzz(15); toast(`${p.name} をカートに入れました(持参数を ${lineOf(p).planned} に直しました)`);
        } catch (e) { await fail(e); }
        draw();
      });
      return;
    }
    const { pay, ticket } = account();
    queue = enqueue(async () => {
      const before = new Set(salesOf(id).map(s => s.id));
      try {
        await model.recordSale(id, p.id, { qty: 1, pay, ticket, extra: true });
        const l = lineOf(p), sold = soldNow(p);
        if (sold > (l.planned || 0)) await model.setPlanned(id, p.id, sold, { recommended: l.recommended, recReason: l.recReason }); // 持参数が売れた数に追いつく
        buzz(15); toast(`${p.name} 売れた(持参数を ${soldNow(p)} に直しました)`);
      } catch (e) { await fail(e, before); }
      draw();
    });
  }
  function ask(p) {
    queue = enqueue(async () => {
      try { await model.addAsk(id, p.id); const l = db.get('lines', id + ':' + p.id); toast(`${p.name}: 欠品の声 +1(${l ? l.asks : 1}回)`); } catch (e) { await fail(e); }
      draw();
    });
  }

  // 取り消し: 対象は queue の中で決める(連打しても同じ売上を2回消さない)。
  // 6 秒以内に続けて取り消した分は 1 つのまとまり(batch)にして、「元に戻す」で全部戻す
  const restore = removed => async () => {
    batch = null;
    queue = enqueue(async () => { try { for (const s of removed) await model.recordSale(id, s.productId, { qty: s.qty, pay: s.pay, ticket: s.ticket, at: s.at, unitPrice: s.unitPrice }); toast('元に戻しました'); } catch (e) { await fail(e); } draw(); });
  };
  const undoneToast = removed => {
    const now = Date.now();
    if (!batch || now - batch.t > UNDO_BATCH) batch = { t: now, all: [] };
    batch.t = now; batch.all.push(...removed);
    const all = batch.all.slice(), p = productOf(all[0].productId);
    toast(`取り消しました(${p ? p.name : ''}${all.length > 1 ? ` ほか計 ${all.length} 点` : ''} ${yen(all.reduce((a, s) => a + s.unitPrice * s.qty, 0))})`, 5000, { label: all.length > 1 ? `元に戻す(${all.length}点)` : '元に戻す', fn: restore(all.slice().reverse()) });
  };
  function undo() {
    const now = Date.now();
    if (now - lastUndoAt < UNDO_GAP) return;   // 二度押しは 1 回
    lastUndoAt = now;
    buzz(20);
    queue = enqueue(async () => {
      const sales = salesOf(id); if (!sales.length) return;
      const last = sales[sales.length - 1];
      const n = cartTickets.has(last.ticket) ? sales.filter(s => s.ticket === last.ticket).length : 1;
      const removed = [];
      try { for (let i = 0; i < n; i++) { const s = await model.undoLastSale(id); if (s) removed.push(s); } } catch (e) { await fail(e); }
      if (removed.length) undoneToast(removed);
      draw();
    });
  }
  function undoProduct(p) {
    lastUndoAt = Date.now();
    queue = enqueue(async () => {
      const mine = salesOf(id).filter(s => s.productId === p.id);
      if (!mine.length) { toast(`${p.name} の売上はまだありません`); return; }
      const target = mine[mine.length - 1], all = salesOf(id);
      try {
        let removed = null;
        if (all[all.length - 1].id === target.id) removed = await model.undoLastSale(id);
        else {
          await db.del('sales', target.id); removed = target;
          const l = db.get('lines', id + ':' + p.id);
          if (l && l.soldOutAt && remain(p) > 0) await db.put('lines', { ...l, soldOutAt: null });
        }
        if (removed) undoneToast([removed]);
      } catch (e) { await fail(e); }
      draw();
    });
  }

  function checkout() {
    let given = '', bills = {};
    sheet('会計', close => {
      const lines = h('div'), tot = h('div', { class: 'co-total' }), chg = h('div', { class: 'co-change' }), gv = h('div', { class: 'co-given num' });
      const bPay = h('button', { class: 'btn primary lg grow' }, '現金で会計'), bCard = h('button', { class: 'btn lg grow' }, 'キャッシュレスで会計');
      const billSum = () => Object.entries(bills).reduce((a, [v, n]) => a + Number(v) * n, 0);
      const givenNum = () => (given === '' && !billSum()) ? null : billSum() + (Number(given) || 0);
      const refresh = () => {
        lines.innerHTML = '';
        cart.forEach((q, pid) => { const p = productOf(pid); lines.append(h('div', { class: 'co-line' }, h('span', { class: 'grow' }, `${p.emoji} ${p.name}`), h('span', { class: 'num' }, yen(p.price)),
          h('button', { class: 'btn sm', 'aria-label': '減らす', onclick: () => { if (q <= 1) cart.delete(pid); else cart.set(pid, q - 1); if (!cart.size) { close(); draw(); } else refresh(); } }, '−'), h('b', { class: 'num' }, q),
          h('button', { class: 'btn sm', 'aria-label': '増やす', onclick: () => { if (q < remain(p)) { cart.set(pid, q + 1); refresh(); } else toast('残りがありません'); } }, '＋'))); });
        const t = cartTotal(), g = givenNum();
        const bl = Object.entries(bills).filter(([, n]) => n).map(([v, n]) => `${yen(Number(v))}×${n}`);
        tot.innerHTML = ''; tot.append(h('small', null, '合計'), h('b', { class: 'num xl' }, yen(t)));
        gv.textContent = g == null ? '預かり金 ー' : '預かり ' + yen(g) + (bl.length ? '(' + bl.join(' + ') + (given ? ' + ' + yen(Number(given)) : '') + ')' : '');
        chg.className = 'co-change' + (g != null && g < t ? ' short' : '');
        chg.innerHTML = ''; chg.append(h('small', null, g == null ? 'お釣り' : g < t ? '足りない' : 'お釣り'), h('b', { class: 'num xl' }, g == null ? '-' : g < t ? yen(t - g) : yen(g - t)));
        bPay.disabled = g != null && g < t;
      };
      const key = k => { if (k === 'C') { given = ''; bills = {}; } else if (k === '⌫') given = given.slice(0, -1); else if (given.length < 7) given = (given + k).replace(/^0+(?=\d)/, ''); refresh(); };
      const pad = h('div', { class: 'keypad' }, ['7', '8', '9', '4', '5', '6', '1', '2', '3', '00', '0', '⌫'].map(k => h('button', { class: 'btn key', onclick: () => key(k) }, k)));
      const quick = h('div', { class: 'row wrap' }, h('button', { class: 'btn sm', onclick: () => { bills = {}; given = String(cartTotal()); refresh(); } }, 'ちょうど'),
        [1000, 5000, 10000].map(v => h('button', { class: 'btn sm', onclick: () => { bills[v] = (bills[v] || 0) + 1; refresh(); } }, '+' + yen(v))), h('button', { class: 'btn sm', onclick: () => key('C') }, 'クリア'));
      const pay = how => {
        const t = cartTotal(), gg = givenNum(), g = gg == null ? t : gg, items = [...cart], ticket = util.uid();
        close(); cart.clear(); cartTickets.add(ticket); lastTap = null;
        queue = enqueue(async () => {
          const before = new Set(salesOf(id).map(s => s.id));
          try {
            for (const [pid, q] of items) await model.recordSale(id, pid, { qty: q, pay: how, ticket });
            buzz(15); toast(`会計 ${yen(t)}` + (how === 'cash' && g > t ? ` / お釣り ${yen(g - t)}` : how === 'cashless' ? '(キャッシュレス)' : ''));
          } catch (e) { await fail(e, before); }
          draw();
        });
      };
      bPay.onclick = () => pay('cash'); bCard.onclick = () => pay('cashless');
      refresh();
      return h('div', null, lines, tot, gv, chg, quick, pad, h('div', { class: 'row' }, bPay, bCard));
    }, { full: true });
  }

  function leave() { go('#/event/' + id); }
  async function canLeave() {
    if (skipGuard) return true;
    return confirmDlg(cart.size ? '販売画面を出ます。カートの中身は消えます(記録済みの売上は残ります)。' : '販売画面を出ます。記録した売上は残ります。', { ok: '出る', cancel: '続ける', title: '販売画面を出ますか?' });
  }
  function dispose() { dead = true; offChange(); clearTimeout(payTimer); clearTimeout(redrawT); document.body.classList.remove('selling'); document.removeEventListener('visibilitychange', onVis); try { wake && wake.release(); } catch (e) { /* */ } }
  return { leave: canLeave, dispose };
}
