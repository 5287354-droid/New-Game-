// 宝物のことば(#/words): ★お気に入り・絞り込み・追加。お客様の一覧ページは 3.1 でなくした。
import { util, db, model, has, marketOf, eventsSorted } from './api.js';
import { h, toast, errorDialog, dateLabel, dateLong, go, pageHead, sheet, field, empty, confirmDlg, once, buzz } from './common.js';

const evLabel = e => { const m = marketOf(e.marketId); return `${dateLabel(e.date)} ${e.eventName || (m ? m.name : '出店')}`; };
const evOptions = (sel, extra) => [h('option', { value: '' }, 'なし'), ...eventsSorted().slice().reverse().map(e => h('option', { value: e.id, selected: e.id === sel }, evLabel(e))), ...(extra || [])];

export function words(root) {
  root.append(pageHead('宝物のことば', { back: '#/home' }));
  const box = h('div'); root.append(box);
  wordsTab(box);
}

// ---- 宝物のことば ----
let onlyFav = false;
function wordsTab(box) {
  const redraw = () => { box.innerHTML = ''; wordsTab(box); };
  box.append(h('button', { class: 'btn primary block', onclick: () => wordSheet({ done: redraw }) }, '＋ ことばを足す'));
  box.append(h('div', { class: 'seg2' }, h('button', { class: onlyFav ? '' : 'on', 'aria-pressed': !onlyFav, onclick: () => { onlyFav = false; redraw(); } }, 'すべて'),
    h('button', { class: onlyFav ? 'on' : '', 'aria-pressed': onlyFav, onclick: () => { onlyFav = true; redraw(); } }, '★ お気に入りだけ')));
  const list = model.wordsList({ favoriteOnly: onlyFav });
  if (!list.length) { box.append(empty(onlyFav ? 'お気に入りのことばはまだありません。' : 'うれしかった言葉を残しましょう。')); return; }
  box.append(h('section', { class: 'card' }, list.map(w => {
    const e = w.eventId ? db.get('events', w.eventId) : null;
    return h('div', { class: 'word-row', 'data-word': w.id },
      h('button', { class: 'star-btn' + (w.favorite ? ' on' : ''), 'aria-pressed': !!w.favorite, 'aria-label': w.favorite ? 'お気に入りを外す' : 'お気に入りにする', onclick: async () => { try { await model.toggleFavoriteWord(w.id); } catch (x) { await errorDialog('保存できませんでした', x); } redraw(); } }, w.favorite ? '★' : '☆'),
      h('button', { class: 'grow link-btn', onclick: () => wordSheet({ word: w, done: redraw }) }, h('span', { class: 'word-q' }, `「${w.text}\u2060」`),
        h('small', null, [w.personName, e && e.date === w.date ? '' : dateLabel(w.date), e ? evLabel(e) : ''].filter(Boolean).join(' ・ ')), w.episode && h('small', null, w.episode)));
  })));
}

// ことばの追加・直し。{word?, eventId?, personId?, done}
export function wordSheet({ word, eventId, personId, done } = {}) {
  sheet(word ? 'ことばを直す' : '宝物のことばを足す', close => {
    const ev0 = eventId ? db.get('events', eventId) : word && word.eventId ? db.get('events', word.eventId) : null;
    const text = h('textarea', { rows: 3, placeholder: '例: 「ここのジャム、毎年楽しみにしてるの」', 'aria-label': 'ことば' }, word ? word.text : '');
    const date = h('input', { type: 'date', value: word ? word.date : ev0 ? ev0.date : util.todayISO(), 'aria-label': '日付' });
    const ppl = model.peopleList();
    const curP = word ? word.personId : personId;
    const who = h('select', { 'aria-label': '相手(知り合いから選ぶ)' }, h('option', { value: '' }, '自由に入力する'), ppl.map(p => h('option', { value: p.id, selected: p.id === curP }, p.name)));
    const free = h('input', { type: 'text', value: word && !word.personId ? word.personName || '' : '', placeholder: '相手の名前 例: 近所のおばあちゃん', 'aria-label': '相手の名前' });
    const showFree = () => { freeF.style.display = who.value ? 'none' : ''; }; who.addEventListener('change', showFree);
    const freeF = field('相手の名前', free);
    const ev = h('select', { 'aria-label': '出来事(出店から選ぶ)' }, evOptions(ev0 ? ev0.id : ''));
    const touched = { d: !!word };
    date.addEventListener('change', () => { touched.d = true; });
    ev.addEventListener('change', () => { const e = db.get('events', ev.value); if (e && !touched.d) date.value = e.date; });
    const episode = h('input', { type: 'text', value: word ? word.episode : '', placeholder: '出来事 例: ジャムを3つ買ってくれた', 'aria-label': '出来事のメモ' });
    let fav = word ? !!word.favorite : false;
    const favB = h('button', { type: 'button', class: 'btn' + (fav ? ' gold' : ''), 'aria-pressed': fav, onclick: () => { fav = !fav; favB.className = 'btn' + (fav ? ' gold' : ''); favB.setAttribute('aria-pressed', fav); favB.textContent = fav ? '★ お気に入り' : '☆ お気に入りにする'; } }, fav ? '★ お気に入り' : '☆ お気に入りにする');
    const save = h('button', { class: 'btn primary lg block', onclick: once(async () => {
      if (!text.value.trim()) { toast('ことばを入れてください'); return; }
      const rec = { text: text.value, date: date.value, personId: who.value || null, personName: who.value ? '' : free.value, eventId: ev.value || null, episode: episode.value, favorite: fav };
      try { if (word) await model.updateWord(word.id, rec); else await model.addWord(rec); }
      catch (e) { await errorDialog('保存できませんでした', e); return; }
      buzz(15); close(); toast('宝物に追加しました'); done && done();
    }) }, '保存');
    const del = word && h('button', { class: 'btn danger block', onclick: async () => { if (!(await confirmDlg('このことばを消します。', { ok: '消す', danger: true }))) return; await model.deleteWord(word.id); close(); done && done(); } }, 'このことばを消す');
    showFree();
    return [field('ことば', text), field('日付', date), field('相手(知り合いから選ぶ)', who), freeF, field('出来事(出店から選ぶ)', ev), field('出来事のメモ', episode), favB, h('div', { style: { height: '12px' } }), save, del];
  }, { full: true });
}
