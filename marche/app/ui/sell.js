// 当日の画面。やることは 2 つだけ: 「売り切れた」を押す(時刻を記録) と「欠品の声 +1」。
// 売れた数は、締めで「持参 − 残った数」から出す(レジとの二重入力をしない)。
import { db, model, has, activeProducts } from './api.js';
import { h, timeOf, toast, buzz, confirmDlg, go, thumb } from './common.js';
import { showSaveBand } from './shell.js';

const LONG_MS = 800;     // 完売タイルの長押しで取り消し(確認つき)
const UNDO_MS = 5000;    // 記録した直後の「元に戻す」

export function sell(root, id) {
  const ev0 = db.get('events', id);
  if (!ev0) { go('#/events'); return { leave: async () => true, dispose() {} }; }
  const m = db.get('markets', ev0.marketId);
  let wake = null, dead = false, wakeFail = false, showOthers = false, redrawT = null, clockT = null, pulse = null;
  const busy = new Set();   // 二重押しの防止(保存が終わるまで同じ商品は受けない)
  const el = h('div', { class: 'sell' });
  root.append(el);
  document.body.classList.add('selling');

  (async () => {
    const e0 = db.get('events', id);
    if (e0.status === 'planned') await model.startEvent(id);
    await model.ensureLines(id, activeProducts().map(p => p.id));
    draw();
  })().catch(e => { console.error(e); showSaveBand(); });

  // 画面を消さない
  const getWake = async () => {
    try { if (!dead && 'wakeLock' in navigator && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen'); else if (!('wakeLock' in navigator)) wakeFail = true; }
    catch (e) { wakeFail = true; if (!dead) draw(); }
  };
  const onVis = () => { getWake(); tick(); };
  document.addEventListener('visibilitychange', onVis); getWake();
  // 他のタブ・もう 1 台の変更で描き直す
  const offChange = db.onChange(c => {
    if (dead || busy.size || !['lines', 'events', 'products', '*'].includes(c.store)) return;
    clearTimeout(redrawT); redrawT = setTimeout(() => { if (!dead && !busy.size && el.querySelector('.today-bar')) draw(); }, 120);
  });

  const lineOf = p => db.get('lines', id + ':' + p.id) || { planned: 0, asks: 0, soldOutAt: null };
  const nowText = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const clockEl = h('b', { class: 'clock num', 'aria-label': 'いまの時刻' }, nowText());
  const tick = () => { clockEl.textContent = nowText(); };
  clockT = setInterval(tick, 15000);

  function draw() {
    if (dead) return;
    const act = activeProducts();
    const mainList = act.filter(p => lineOf(p).planned > 0 || lineOf(p).soldOutAt), others = act.filter(p => !mainList.includes(p));
    const outN = mainList.filter(p => lineOf(p).soldOutAt).length;
    el.innerHTML = '';
    tick();
    el.append(h('div', { class: 'sell-top' },
      h('button', { class: 'btn sm', onclick: leave, 'aria-label': '当日の画面を出る' }, '‹ 出る'),
      h('div', { class: 'sell-title' }, h('span', null, m ? m.name : ''), h('small', null, `開場 ${ev0.startTime || (m && m.openTime) || '-'} 〜 閉場 ${ev0.endTime || (m && m.closeTime) || '-'}`)),
      h('div', { class: 'clock-box' }, h('small', null, 'いま'), clockEl)));
    const wrap = h('div', { class: 'tiles-wrap' });
    if (wakeFail && !localStorage.getItem('marche.wakeTip')) wrap.append(h('div', { class: 'tipcard' }, h('span', { class: 'grow' }, '画面が暗くなるときは、端末の「設定」→「画面表示と明るさ」→「自動ロック」を「なし」にしてください。'),
      h('button', { class: 'btn sm', onclick: () => { localStorage.setItem('marche.wakeTip', '1'); draw(); } }, '閉じる')));
    wrap.append(h('p', { class: 'tip first' }, '売り切れたら、その商品を押します。まちがえたら 5 秒以内に「元に戻す」。'));
    if (mainList.length) { const grid = h('div', { class: 'tiles c2' }); mainList.forEach(p => grid.append(tile(p))); wrap.append(grid); }
    else wrap.append(h('p', { class: 'tip' }, '持参数が入った商品がありません。下の「ほかの商品」から選べます。'));
    if (others.length) {
      const g2 = h('div', { class: 'tiles c2' }); others.forEach(p => g2.append(tile(p)));
      wrap.append(h('details', { class: 'others', open: showOthers, ontoggle: e => { showOthers = e.target.open; } }, h('summary', null, `ほかの商品(${others.length})`), h('p', { class: 'hint' }, '持参数が 0 の商品です。'), g2));
    }
    wrap.append(h('p', { class: 'tip' }, '完売の印を消すときは、完売したタイルを長押しします。'));
    el.append(wrap);
    el.append(h('div', { class: 'today-bar' },
      h('div', { class: 'grow' }, h('small', null, '売り切れ'), h('b', { class: 'num' }, `${outN} / ${mainList.length} 品`)),
      h('button', { class: 'btn primary lg', onclick: toClose }, '販売記録へ')));
    pulse = null;
  }

  function tile(p) {
    const l = lineOf(p), out = !!l.soldOutAt;
    let timer = null, fired = false;
    const ring = h('span', { class: 'ring', 'aria-hidden': 'true' });
    ring.innerHTML = '<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" pathLength="100"/></svg>';
    const clear = () => { clearTimeout(timer); timer = null; btn.classList.remove('holding'); };
    const btn = h('button', { class: 'tile' + (out ? ' out' : '') + (pulse === p.id ? ' pulse' : ''), style: { '--c': p.color || '#e9e1d0' }, 'aria-label': out ? `${p.name} 完売 ${timeOf(l.soldOutAt)}` : `${p.name} 持参${l.planned || 0} 売り切れた`,
      onpointerdown: () => { fired = false; clear(); if (!out) return; btn.classList.add('holding'); timer = setTimeout(() => { fired = true; btn.classList.remove('holding'); buzz(30); cancelOut(p); }, LONG_MS); },
      onpointerup: clear, onpointerleave: clear, onpointercancel: clear, oncontextmenu: e => e.preventDefault(),
      onclick: () => { if (fired) { fired = false; return; } if (out) { toast('完売の印を消すときは、長押しします'); return; } soldOut(p); } },
      ring, (p.photo ? thumb(p, { size: 40, cls: 'em-photo' }) : h('span', { class: 'em' }, p.emoji || '🧺')), h('span', { class: 'nm' }, p.name),
      h('span', { class: 'rem num' }, out ? '完売 ' + timeOf(l.soldOutAt) : `持参 ${l.planned || 0}`),
      !out && h('span', { class: 'say' }, '売り切れた!'));
    const asks = l.asks || 0;
    const askBtn = h('button', { class: 'askbtn' + (out ? ' hot' : ''), 'aria-label': `${p.name} 欠品の声 +1(いま ${asks} 回)`, onclick: () => ask(p) }, '欠品の声 +1');
    const askRow = h('div', { class: 'ask-row' }, askBtn,
      asks > 0 && h('span', { class: 'ask-badge num', 'aria-label': `欠品の声 ${asks}回` }, `${asks}回`),
      asks > 0 && h('button', { class: 'ask-undo', 'aria-label': `${p.name} 欠品の声を 1 回取り消す`, onclick: () => unask(p) }, '−1'));
    return h('div', { class: 'tile-box' }, btn, askRow);
  }

  // 失敗したら赤い帯を出す(記録は変わっていない)
  const fail = e => { console.error(e); showSaveBand(); };

  async function setOut(p, at) {
    if (has(model, 'markSoldOut')) return model.markSoldOut(id, p.id, { at });
    const [l] = await model.ensureLines(id, [p.id]); return db.put('lines', { ...l, soldOutAt: at });
  }
  async function clearOut(p) {
    if (has(model, 'unmarkSoldOut')) return model.unmarkSoldOut(id, p.id);
    const l = db.get('lines', id + ':' + p.id); return l && db.put('lines', { ...l, soldOutAt: null });
  }

  async function soldOut(p) {
    if (busy.has(p.id) || lineOf(p).soldOutAt) return;   // 二重押し
    busy.add(p.id); buzz([12, 40, 12]);
    try {
      await setOut(p, new Date().toISOString());
      pulse = p.id; draw();
      toast(`${p.name} 完売 ${timeOf(lineOf(p).soldOutAt)}`, UNDO_MS, { label: '元に戻す', fn: async () => {
        if (busy.has(p.id)) return; busy.add(p.id);
        try { await clearOut(p); toast('元に戻しました'); } catch (e) { fail(e); } finally { busy.delete(p.id); draw(); }
      } });
    } catch (e) { fail(e); } finally { busy.delete(p.id); }
  }
  async function cancelOut(p) {
    if (!(await confirmDlg(`${p.name} の完売の印を消します。`, { ok: '消す', cancel: 'やめる', title: '完売を取り消しますか?' }))) return;
    if (busy.has(p.id)) return; busy.add(p.id);
    try { await clearOut(p); toast('完売の印を消しました'); } catch (e) { fail(e); } finally { busy.delete(p.id); draw(); }
  }
  async function ask(p) {
    const k = 'ask:' + p.id;
    if (busy.has(k)) return; busy.add(k); buzz(10);
    try { await model.addAsk(id, p.id); toast(`${p.name}: 欠品の声 +1(${lineOf(p).asks || 1}回)`, UNDO_MS, { label: '元に戻す', fn: async () => { await unask(p); } }); } catch (e) { fail(e); } finally { busy.delete(k); draw(); }
  }

  async function unask(p) {
    const k = 'ask:' + p.id;
    if (busy.has(k)) return; busy.add(k);
    try { await model.undoAsk(id, p.id); toast(`${p.name}: 欠品の声を取り消しました(${lineOf(p).asks || 0}回)`); } catch (e) { fail(e); } finally { busy.delete(k); draw(); }
  }

  function toClose() { go('#/close/' + id); }
  function leave() { go('#/event/' + id); }
  function dispose() { dead = true; offChange(); clearInterval(clockT); clearTimeout(redrawT); document.body.classList.remove('selling'); document.removeEventListener('visibilitychange', onVis); try { wake && wake.release(); } catch (e) { /* */ } }
  return { leave: async () => true, dispose };
}
