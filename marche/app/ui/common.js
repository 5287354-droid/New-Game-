import { util, marketOf, backupNow, markBackedUp } from './api.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') { for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b); }
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const svgEl = (tag, attrs, ...kids) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  for (const k of kids) if (k != null) el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
};

// 保存ボタンの二重送信を止める共通の仕組み: 押したらすぐ disabled にして、終わるまで入れない
// 失敗したら黙らずに、日本語の理由を画面に出す(errorDialog)
export const once = (fn, what = '保存できませんでした') => async function (ev) {
  const b = ev && ev.currentTarget; if (!b || b.disabled || b.dataset.busy) return;
  b.dataset.busy = '1'; b.disabled = true;
  try { return await fn.call(this, ev); }
  catch (e) { await errorDialog(what, e); }
  finally { delete b.dataset.busy; b.disabled = false; }
};
// 商品の小さな絵: 写真があれば丸角の写真、なければ絵文字(size は 32〜40px)
export function thumb(p, { size = 36, cls = '', emojiCls = '' } = {}) {
  p = p || {};
  if (p.photo) return h('img', { class: 'pthumb ' + cls, src: p.photo, alt: '', 'aria-hidden': 'true', width: size, height: size, style: { width: size + 'px', height: size + 'px' } });
  return h('span', { class: emojiCls, 'aria-hidden': 'true' }, p.emoji || '・');
}
export const go = hash => { location.hash = hash; };
export const yen = n => (n == null || isNaN(n)) ? '-' : (util.yen ? util.yen(Math.round(n)) : Math.round(n).toLocaleString('ja-JP') + '円');
export const num = n => (n == null || isNaN(n)) ? '-' : Math.round(n * 10) / 10 === Math.round(n) ? Math.round(n).toLocaleString('ja-JP') : (Math.round(n * 10) / 10).toLocaleString('ja-JP');
export const pct = n => (n == null || isNaN(n)) ? '-' : Math.round(n * 100) + '%';
const WD = ['日', '月', '火', '水', '木', '金', '土'];
export const parseDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const dateLabel = iso => { if (!iso) return ''; const d = parseDate(iso); return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`; };
export const dateLong = iso => { if (!iso) return ''; const d = parseDate(iso); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日(${WD[d.getDay()]})`; };
export const timeOf = iso => { if (!iso) return ''; const d = new Date(iso); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daysUntil = iso => Math.round((parseDate(iso) - parseDate(util.todayISO())) / 86400000);
export const eventTitle = ev => { const m = marketOf(ev.marketId); return `${dateLabel(ev.date)} ${m ? m.name : '(会場なし)'}`; };
export const WEATHER_EMOJI = { '晴れ': '☀️', 'くもり': '☁️', '雨': '🌧️', '雪': '❄️', '霧': '🌫️' };
export const weatherText = w => w ? `${WEATHER_EMOJI[w.label] || ''} ${w.label}${w.tMax != null ? ` ${Math.round(w.tMax)}℃/${Math.round(w.tMin ?? w.tMax)}℃` : ''}` : '天気 未取得';

// ---- 部品 ----
let toastTimer;
// action: {label, fn} を渡すと、トーストに押せるボタンが付く(取り消しの「元に戻す」など)
export function toast(msg, ms = 2200, action) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  t.classList.toggle('act', !!action);
  if (action) t.append(h('button', { class: 'toast-act', onclick: () => { t.classList.remove('show'); try { action.fn(); } catch (e) { console.error(e); } } }, action.label));
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
// エラーは「何が起きた / データは無事か / 次に何をすれば」の3点で出す
export function errorDialog(what, e, { safe = 'ここまでの記録は消えていません。', next = 'もう一度ためしてください。直らないときは、アプリを閉じて開き直してください。' } = {}) {
  console.error(e);
  return new Promise(res => {
    const back = h('div', { class: 'sheet-back center' });
    const done = () => { back.remove(); res(); };
    back.append(h('div', { class: 'dialog err', role: 'alertdialog' }, h('b', null, what),
      h('dl', null, h('dt', null, '何が起きた'), h('dd', null, humanError(e)), h('dt', null, 'データは'), h('dd', null, safe), h('dt', null, '次にすること'), h('dd', null, next)),
      h('div', { class: 'row end' }, h('button', { class: 'btn primary', onclick: done }, 'わかった'))));
    document.body.append(back);
  });
}
export function humanError(e) {
  const m = (e && e.message) || String(e || '');
  if (/[ぁ-んァ-ン一-龥]/.test(m)) return m;
  if (/quota/i.test(m)) return 'この端末の保存場所がいっぱいです。';
  if (/network|fetch|failed to/i.test(m)) return '通信できませんでした。';
  if (/indexeddb|transaction|database|connection/i.test(m)) return 'この端末への保存に失敗しました。';
  return '思いがけないエラーが出ました。';
}
// 用語の一行説明(最初に見たときだけ)
export function termNote(key, text) {
  const k = 'marche.term.' + key;
  try { if (localStorage.getItem(k)) return null; localStorage.setItem(k, '1'); } catch (e) { /* 出す */ }
  return h('p', { class: 'term' }, h('b', null, 'メモ '), text);
}
// 版は sw.js の VERSION だけが正。sw に聞く(だめなら sw.js を読んで探す)
export async function getVersion() {
  try {
    const c = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (c) {
      const v = await new Promise(res => { const ch = new MessageChannel(); ch.port1.onmessage = ev => res(ev.data && ev.data.version); setTimeout(() => res(null), 1500); c.postMessage({ type: 'VERSION' }, [ch.port2]); });
      if (v) return v;
    }
  } catch (e) { /* 次へ */ }
  try { const t = await (await fetch('./sw.js')).text(); const m = /const VERSION = '([^']+)'/.exec(t); if (m) return m[1]; } catch (e) { /* */ }
  return '?';
}
export const buzz = (n = 10) => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) { /* 何もしない */ } };

// 下から出る画面。build(close) が中身の要素(または配列)を返す
export function sheet(title, build, { full = false } = {}) {
  const back = h('div', { class: 'sheet-back' });
  const box = h('div', { class: 'sheet' + (full ? ' full' : ''), role: 'dialog', 'aria-label': title });
  const close = () => { back.remove(); document.body.classList.remove('has-sheet'); };
  box.append(h('div', { class: 'sheet-head' }, h('b', null, title), h('button', { class: 'btn ghost sm', onclick: close }, '閉じる')));
  const body = h('div', { class: 'sheet-body' }, build(close));
  box.append(body); back.append(box);
  back.addEventListener('click', e => { if (e.target === back) close(); });
  document.body.append(back); document.body.classList.add('has-sheet');
  return close;
}
export function confirmDlg(message, { ok = 'はい', cancel = 'やめる', danger = false, title = '' } = {}) {
  return new Promise(res => {
    const back = h('div', { class: 'sheet-back center' });
    const done = v => { back.remove(); res(v); };
    back.append(h('div', { class: 'dialog', role: 'alertdialog' },
      title && h('b', null, title), h('p', null, message),
      h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => done(false) }, cancel),
        h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => done(true) }, ok))));
    document.body.append(back);
  });
}
// 3 つ以上から選ぶ確認。options = [{label, value, primary}]。戻り値は選んだ value(外をタップしても閉じない)
export function choiceDlg(message, options, { title = '' } = {}) {
  return new Promise(res => {
    const back = h('div', { class: 'sheet-back center' });
    const done = v => { back.remove(); res(v); };
    back.append(h('div', { class: 'dialog choice', role: 'alertdialog' }, title && h('b', null, title), h('p', { style: { whiteSpace: 'pre-line' } }, message),
      h('div', { class: 'choices' }, ...options.map(o => h('button', { class: 'btn block' + (o.primary ? ' primary' : ''), 'data-choice': o.value, onclick: () => done(o.value) }, o.label)))));
    document.body.append(back);
  });
}
export function chips(options, value, onSelect, { cls = '' } = {}) {
  const wrap = h('div', { class: 'chips ' + cls, role: 'group' });
  const draw = v => { wrap.innerHTML = ''; options.forEach(o => {
    const val = typeof o === 'object' ? o.value : o, lab = typeof o === 'object' ? o.label : o;
    wrap.append(h('button', { type: 'button', class: 'chip' + (val === v ? ' on' : ''), 'aria-pressed': val === v, onclick: () => { draw(val); onSelect(val); } }, lab));
  }); };
  draw(value); return wrap;
}
export function stepper(value, { min = 0, max = 9999, onChange, big = false } = {}) {
  let v = value;
  const inp = h('input', { type: 'number', inputmode: 'numeric', min, value: v, 'aria-label': '数' });
  const set = n => { v = Math.max(min, Math.min(max, Math.round(Number(n) || 0))); inp.value = v; onChange && onChange(v); };
  inp.addEventListener('change', () => set(inp.value));
  inp.addEventListener('focus', () => inp.select());
  return h('div', { class: 'stepper' + (big ? ' big' : '') },
    h('button', { type: 'button', class: 'btn', 'aria-label': '減らす', onclick: () => set(v - 1) }, '−'), inp,
    h('button', { type: 'button', class: 'btn', 'aria-label': '増やす', onclick: () => set(v + 1) }, '＋'));
}
export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'lab' }, label), input, hint && h('span', { class: 'hint' }, hint));
}
// 左上は「‹ ホーム」(ホームへ戻るとき)か「‹ もどる」(ひとつ前)。見出しは大きく
export function pageHead(title, { back, backLabel, actions } = {}) {
  const lab = backLabel || (back === '#/home' ? 'ホーム' : 'もどる');
  return h('header', { class: 'page-head' }, back ? h('a', { class: 'back', href: back, 'aria-label': lab + 'へ戻る' }, h('span', { 'aria-hidden': 'true' }, '‹'), ' ', lab) : null,
    h('div', { class: 'ph-row' }, h('h1', null, title), h('div', { class: 'actions' }, actions)));
}
export function download(filename, content, mime = 'text/plain') {
  let text = content;
  if (content && typeof content === 'object' && !(content instanceof Blob)) text = content.text ?? JSON.stringify(content);
  const blob = content instanceof Blob ? content : new Blob([mime.startsWith('text/csv') ? '﻿' + text : text], { type: mime + ';charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export const empty = (msg, action) => h('div', { class: 'empty' }, h('p', null, msg), action);

// ---- バックアップ(書き出し) ----
const IOS_UA = /iPhone|iPad|iPod/.test(typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');
// 書き出して、本当に保存できたと確かめられたときだけ「最後の書き出し」を記録する。true = 記録した
export async function backupFlow() {
  const r = await backupNow();
  if (r === 'cancelled') { toast('保存していません(共有を閉じました)。もう一度押してください', 4000); return false; }
  if (r === 'shared' && !(await confirmDlg('共有のあと、「ファイルに保存」を選びましたか?', { ok: 'はい、保存した', cancel: 'いいえ', title: '保存できましたか?' }))) { toast('保存していません。もう一度押してください', 4000); return false; }
  await markBackedUp();
  return true;
}
// iPhone の共有シートで選ぶ順番の小さな図(iPhone のときだけ)
export function saveFig() {
  if (!IOS_UA) return null;
  const st = (n, t) => h('span', { class: 'sf-step' }, h('i', null, n), t);
  return h('div', { class: 'save-fig', 'aria-label': '共有、ファイルに保存、このiPhone内の順に選ぶ' }, st('1', '共有'), h('span', { class: 'sf-arrow' }, '›'), st('2', 'ファイルに保存'), h('span', { class: 'sf-arrow' }, '›'), st('3', 'このiPhone内'));
}

export const monthOf = iso => (iso || '').slice(0, 7);
export const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${y}年${m}月`; };
// 見出し+中身のカード
export const section = (title, ...kids) => h('section', { class: 'card' }, title ? h('h2', null, title) : null, kids);

// 写真を選んだファイルを、中央を正方形に切り抜いて 192px の JPEG(品質 0.8)にする。戻り値は dataURL
export async function resizePhoto(file, size = 192) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('画像のファイルを選んでください');
  let src, w, h0, revoke = null;
  try {
    if (window.createImageBitmap) { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); w = src.width; h0 = src.height; }
  } catch (e) { src = null; }
  if (!src) {
    const url = URL.createObjectURL(file); revoke = url;
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('この写真は読み込めませんでした。別の写真を選んでください')); im.src = url; });
    w = src.naturalWidth; h0 = src.naturalHeight;
  }
  try {
    if (!w || !h0) throw new Error('この写真は読み込めませんでした。別の写真を選んでください');
    const side = Math.min(w, h0), sx = (w - side) / 2, sy = (h0 - side) / 2;
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, size, size);
    cx.drawImage(src, sx, sy, side, side, 0, 0, size, size);
    const url = cv.toDataURL('image/jpeg', 0.8);
    if (!/^data:image\/jpeg/.test(url)) throw new Error('写真を縮められませんでした');
    return url;
  } finally { if (src && src.close) src.close(); if (revoke) URL.revokeObjectURL(revoke); }
}
