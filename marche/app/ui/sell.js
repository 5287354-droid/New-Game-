import { util, db, model, productOf, marketOf, linesOf, salesOf, activeProducts } from './api.js';
import { h, yen, timeOf, toast, buzz, confirmDlg, sheet, go } from './common.js';

export function sell(root, id) {
  const ev = db.get('events', id);
  if (!ev) { go('#/events'); return; }
  const m = marketOf(ev.marketId);
  let mode = localStorage.getItem('sellMode') || 'quick';
  const cart = new Map(); let pulse = null, queue = Promise.resolve(), wake = null, dead = false;
  const el = h('div', { class: 'sell' });
  root.append(el);
  document.body.classList.add('selling');

  (async () => {
    if (ev.status === 'planned') await model.startEvent(id);
    await model.ensureLines(id, activeProducts().map(p => p.id));
    draw();
  })();

  // 画面を消さない
  const getWake = async () => { try { if (!dead && 'wakeLock' in navigator && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen'); } catch (e) { /* 使えない */ } };
  const onVis = () => getWake();
  document.addEventListener('visibilitychange', onVis); getWake();

  const prods = () => activeProducts().filter(p => { const l = db.get('lines', id + ':' + p.id); return l && (l.planned > 0 || salesOf(id).some(s => s.productId === p.id) || true); });
  const remain = p => { try { return model.remainingOf(id, p.id); } catch (e) { return 0; } };
  const cartQty = pid => cart.get(pid) || 0;
  const cartTotal = () => [...cart].reduce((a, [pid, q]) => a + q * productOf(pid).price, 0);
  const cartCount = () => [...cart.values()].reduce((a, b) => a + b, 0);

  function draw() {
    if (dead) return;
    const sales = salesOf(id);
    const total = sales.reduce((a, s) => a + s.qty * s.unitPrice, 0), items = sales.reduce((a, s) => a + s.qty, 0);
    const cust = new Set(sales.map(s => s.ticket || s.id)).size;
    const list = prods();
    el.innerHTML = '';
    el.append(h('div', { class: 'sell-top' },
      h('button', { class: 'btn sm', onclick: leave, 'aria-label': '販売画面を出る' }, '‹ 出る'),
      h('div', { class: 'sell-title' }, m ? m.name : ''),
      h('div', { class: 'seg', role: 'group', 'aria-label': '記録のしかた' },
        ['quick', 'cart'].map(k => h('button', { class: mode === k ? 'on' : '', 'aria-pressed': mode === k, onclick: () => { mode = k; localStorage.setItem('sellMode', k); cart.clear(); draw(); } }, k === 'quick' ? 'すぐ記録' : 'まとめ会計')))));
    const cols = list.length > 6 ? 3 : 2;
    const grid = h('div', { class: 'tiles c' + cols });
    list.forEach(p => grid.append(tile(p)));
    el.append(h('div', { class: 'tiles-wrap' }, grid, mode === 'quick' ? h('p', { class: 'tip' }, 'タップで「売れた」を記録します。') : h('p', { class: 'tip' }, '商品をタップしてカートに入れ、「会計へ」で記録します。')));
    if (mode === 'cart') el.append(h('div', { class: 'cartbar' + (cart.size ? ' on' : '') },
      h('div', { class: 'grow' }, h('small', null, `カート ${cartCount()}点`), h('b', { class: 'num' }, yen(cartTotal()))),
      h('button', { class: 'btn ghost', disabled: !cart.size, onclick: () => { cart.clear(); draw(); } }, 'カラにする'),
      h('button', { class: 'btn primary lg', disabled: !cart.size, onclick: checkout }, '会計へ')));
    el.append(h('div', { class: 'sell-bar' },
      stat('今日の売上', yen(total), 'big'), stat('点数', items), stat('客数', cust),
      h('button', { class: 'btn undo', disabled: !sales.length, onclick: undo }, '直前を\n取り消す')));
    pulse = null;
  }
  const stat = (lab, v, cls = '') => h('div', { class: 'stat ' + cls }, h('small', null, lab), h('b', { class: 'num' }, v));

  function tile(p) {
    const l = db.get('lines', id + ':' + p.id) || { planned: 0, asks: 0 };
    const rem = remain(p), inCart = cartQty(p.id), left = rem - inCart;
    const base = Math.max(l.recommended || 0, l.planned || 0);
    const out = rem <= 0, low = !out && (left <= 2 || left <= base * 0.15);
    const none = out && !l.soldOutAt && !(l.planned > 0);
    const cls = 'tile' + (out ? ' out' : low ? ' low' : '') + (pulse === p.id ? ' pulse' : '') + (inCart ? ' incart' : '');
    return h('button', { class: cls, style: { '--c': p.color || '#e9e1d0' }, 'aria-label': `${p.name} ${p.price}円 残り${rem}`, onclick: () => tap(p, out) },
      inCart > 0 && h('span', { class: 'cnt' }, '×' + inCart),
      h('span', { class: 'em' }, p.emoji || '🧺'), h('span', { class: 'nm' }, p.name), h('span', { class: 'pr num' }, yen(p.price)),
      h('span', { class: 'rem num' }, out ? (none ? '持参なし' : l.soldOutAt ? '完売 ' + timeOf(l.soldOutAt) : '完売') : `残り ${left}`),
      out && h('span', { class: 'ask' }, '欠品の声 +1' + (l.asks ? `(${l.asks})` : '')));
  }

  function tap(p, out) {
    buzz(10);
    if (out) { queue = queue.then(async () => { await model.addAsk(id, p.id); const l = db.get('lines', id + ':' + p.id); toast(`${p.name}: 欠品の声 +1(${l ? l.asks : 1}回)`); draw(); }); return; }
    if (mode === 'cart') {
      if (cartQty(p.id) >= remain(p)) { toast('残りがありません'); return; }
      cart.set(p.id, cartQty(p.id) + 1); pulse = p.id; draw(); return;
    }
    pulse = p.id;
    queue = queue.then(async () => { await model.recordSale(id, p.id, { qty: 1, pay: 'cash', ticket: util.uid() }); draw(); }).catch(e => toast('記録できませんでした: ' + e.message));
  }

  async function undo() {
    const sales = salesOf(id); if (!sales.length) return;
    const last = sales[sales.length - 1], n = sales.filter(s => s.ticket && s.ticket === last.ticket).length || 1;
    buzz(20);
    queue = queue.then(async () => { for (let i = 0; i < n; i++) await model.undoLastSale(id); toast(`取り消しました(${productOf(last.productId)?.name || ''}${n > 1 ? ' ほか' : ''} ${yen(last.unitPrice * last.qty)})`); draw(); });
  }

  function checkout() {
    let given = '';
    sheet('会計', close => {
      const lines = h('div'), tot = h('div', { class: 'co-total' }), chg = h('div', { class: 'co-change' }), gv = h('div', { class: 'co-given num' });
      const bPay = h('button', { class: 'btn primary lg grow' }, '現金で会計'), bCard = h('button', { class: 'btn lg grow' }, 'キャッシュレスで会計');
      const refresh = () => {
        lines.innerHTML = '';
        cart.forEach((q, pid) => { const p = productOf(pid); lines.append(h('div', { class: 'co-line' }, h('span', { class: 'grow' }, `${p.emoji} ${p.name}`), h('span', { class: 'num' }, yen(p.price)),
          h('button', { class: 'btn sm', 'aria-label': '減らす', onclick: () => { if (q <= 1) cart.delete(pid); else cart.set(pid, q - 1); if (!cart.size) { close(); draw(); } else refresh(); } }, '−'), h('b', { class: 'num' }, q),
          h('button', { class: 'btn sm', 'aria-label': '増やす', onclick: () => { if (q < remain(p)) { cart.set(pid, q + 1); refresh(); } else toast('残りがありません'); } }, '＋'))); });
        const t = cartTotal(), g = given === '' ? null : Number(given);
        tot.innerHTML = ''; tot.append(h('small', null, '合計'), h('b', { class: 'num xl' }, yen(t)));
        gv.textContent = g == null ? '預かり金 ー' : '預かり ' + yen(g);
        chg.className = 'co-change' + (g != null && g < t ? ' short' : '');
        chg.innerHTML = ''; chg.append(h('small', null, g == null ? 'お釣り' : g < t ? '足りない' : 'お釣り'), h('b', { class: 'num xl' }, g == null ? '-' : g < t ? yen(t - g) : yen(g - t)));
        bPay.disabled = g != null && g < t;
      };
      const key = k => { if (k === 'C') given = ''; else if (k === '⌫') given = given.slice(0, -1); else if (given.length < 7) given = (given + k).replace(/^0+(?=\d)/, ''); refresh(); };
      const pad = h('div', { class: 'keypad' }, ['7', '8', '9', '4', '5', '6', '1', '2', '3', '00', '0', '⌫'].map(k => h('button', { class: 'btn key', onclick: () => key(k) }, k)));
      const quick = h('div', { class: 'row wrap' }, h('button', { class: 'btn sm', onclick: () => { given = String(cartTotal()); refresh(); } }, 'ちょうど'),
        [1000, 5000, 10000].map(v => h('button', { class: 'btn sm', onclick: () => { given = String(v); refresh(); } }, yen(v))), h('button', { class: 'btn sm', onclick: () => key('C') }, 'クリア'));
      const pay = async how => {
        const t = cartTotal(), g = given === '' ? t : Number(given), items = [...cart], ticket = util.uid();
        close(); cart.clear();
        queue = queue.then(async () => {
          for (const [pid, q] of items) await model.recordSale(id, pid, { qty: q, pay: how, ticket });
          buzz(15); toast(`会計 ${yen(t)}` + (how === 'cash' && g > t ? ` / お釣り ${yen(g - t)}` : how === 'cashless' ? '(キャッシュレス)' : '')); draw();
        }).catch(e => toast('記録できませんでした: ' + e.message));
      };
      bPay.onclick = () => pay('cash'); bCard.onclick = () => pay('cashless');
      refresh();
      return h('div', null, lines, tot, gv, chg, quick, pad, h('div', { class: 'row' }, bPay, bCard));
    }, { full: true });
  }

  async function leave() { if (await canLeave()) { dispose(); go('#/event/' + id); } }
  async function canLeave() {
    return confirmDlg(cart.size ? '販売画面を出ます。カートの中身は消えます(記録済みの売上は残ります)。' : '販売画面を出ます。記録した売上は残ります。', { ok: '出る', cancel: '続ける', title: '販売画面を出ますか?' });
  }
  function dispose() { dead = true; document.body.classList.remove('selling'); document.removeEventListener('visibilitychange', onVis); try { wake && wake.release(); } catch (e) { /* */ } }
  return { leave: canLeave, dispose };
}
