// お客様とことば: 「お客様」(名前・特徴・最後に会った日 / 詳細で時系列)と「宝物のことば」(★お気に入り・絞り込み・追加)
import { util, db, model, has, marketOf, eventsSorted } from './api.js';
import { h, toast, errorDialog, dateLabel, dateLong, go, pageHead, sheet, field, empty, confirmDlg, once, buzz } from './common.js';

const evLabel = e => { const m = marketOf(e.marketId); return `${dateLabel(e.date)} ${e.eventName || (m ? m.name : '出店')}`; };
const evOptions = (sel, extra) => [h('option', { value: '' }, 'なし'), ...eventsSorted().slice().reverse().map(e => h('option', { value: e.id, selected: e.id === sel }, evLabel(e))), ...(extra || [])];
const lastMet = pid => { const v = model.personTimeline(pid).find(x => x.kind === 'visit'); return v ? v.date : ''; };

export function people(root, tab = 'customers') {
  root.append(pageHead('お客様とことば', { back: '#/home' }),
    h('div', { class: 'seg2', role: 'tablist' }, h('a', { href: '#/people/customers', class: tab === 'customers' ? 'on' : '', role: 'tab', 'aria-selected': tab === 'customers' }, 'お客様'),
      h('a', { href: '#/people/words', class: tab === 'words' ? 'on' : '', role: 'tab', 'aria-selected': tab === 'words' }, '宝物のことば')));
  const box = h('div'); root.append(box);
  if (tab === 'words') wordsTab(box); else customersTab(box);
}

// ---- お客様 ----
function customersTab(box) {
  const redraw = () => { box.innerHTML = ''; customersTab(box); };
  box.append(h('button', { class: 'btn primary block', onclick: () => personSheet(null, redraw) }, '＋ お客様を足す'));
  const list = model.peopleList();
  if (!list.length) { box.append(empty('知り合い・リピーターのお客様を、名前やあだ名で残せます。')); return; }
  box.append(h('section', { class: 'card' }, list.map(p => {
    const lm = lastMet(p.id);
    return h('a', { class: 'person-row', href: '#/person/' + p.id },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, (p.name || '?').slice(0, 1)),
      h('span', { class: 'grow' }, h('b', null, p.name), h('small', null, p.traits || ''), h('small', null, lm ? '最後に会った日 ' + dateLabel(lm) : 'まだ会った記録なし')),
      h('span', { class: 'go' }, '›'));
  })));
}

function personSheet(p0, done) {
  sheet(p0 ? 'お客様を直す' : 'お客様を足す', close => {
    const name = h('input', { type: 'text', value: p0 ? p0.name : '', placeholder: '名前やあだ名 例: パンのおばあちゃん', 'aria-label': '名前' });
    const traits = h('input', { type: 'text', value: p0 ? p0.traits : '', placeholder: '特徴 例: 毎回ジャムを買ってくれる', 'aria-label': '特徴' });
    const memo = h('textarea', { rows: 3, 'aria-label': 'メモ', placeholder: 'メモ' }, p0 ? p0.memo : '');
    const save = h('button', { class: 'btn primary lg block', onclick: once(async () => {
      if (!name.value.trim()) { toast('名前を入れてください'); return; }
      try { if (p0) await model.updatePerson(p0.id, { name: name.value, traits: traits.value, memo: memo.value }); else await model.addPerson({ name: name.value, traits: traits.value, memo: memo.value }); }
      catch (e) { await errorDialog('保存できませんでした', e); return; }
      close(); toast('保存しました'); done && done();
    }) }, '保存');
    return [field('名前(あだ名でも)', name), field('特徴', traits), field('メモ', memo), save];
  });
}

export function personDetail(root, id) {
  const p = db.get('people', id);
  if (!p) { root.append(pageHead('お客様', { back: '#/people/customers' }), empty('このお客様は見つかりません。')); return; }
  root.append(pageHead(p.name, { back: '#/people/customers', actions: h('button', { class: 'btn sm', onclick: () => personSheet(p, () => { root.innerHTML = ''; personDetail(root, id); }) }, '直す') }));
  const redraw = () => { root.innerHTML = ''; personDetail(root, id); };
  root.append(h('section', { class: 'card' }, p.traits && h('p', null, h('b', null, '特徴 '), p.traits), p.memo && h('p', null, p.memo), !p.traits && !p.memo && h('p', { class: 'hint' }, '特徴やメモはまだありません。')));
  root.append(h('div', { class: 'fab-row' },
    h('button', { class: 'btn primary', onclick: () => visitSheet(id, null, redraw) }, '＋ 会った出店・会話'),
    h('button', { class: 'btn', onclick: () => wordSheet({ personId: id, done: redraw }) }, '＋ ことば')));
  const tl = model.personTimeline(id);
  root.append(h('section', { class: 'card' }, h('h2', null, '時系列'), tl.length ? h('div', { class: 'timeline' }, tl.map(x => h('div', { class: 'tl-item', 'data-kind': x.kind },
    h('small', null, dateLong(x.date)), h('b', null, x.kind === 'word' ? `★ 「${x.note}」` : (x.eventName || x.marketName || '出店なし')),
    x.kind === 'visit' && x.note && h('span', null, x.note), x.kind === 'visit' && (x.eventName && x.marketName) && h('small', null, x.marketName),
    h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', onclick: () => x.kind === 'visit' ? visitSheet(id, db.get('visits', x.id), redraw) : wordSheet({ word: db.get('words', x.id), done: redraw }) }, '直す'))))) : h('p', { class: 'hint' }, 'まだ記録がありません。会った出店や会話を足しましょう。')));
  root.append(h('button', { class: 'btn danger block', onclick: async () => {
    if (!(await confirmDlg('このお客様と、会った記録を消します。この人からのことばは残ります(相手は名前だけになります)。', { ok: '消す', danger: true, title: 'お客様を消す' }))) return;
    try { await model.deletePerson(id); } catch (e) { await errorDialog('消せませんでした', e); return; }
    toast('消しました'); go('#/people/customers');
  } }, 'このお客様を消す'));
}

function visitSheet(personId, v0, done) {
  sheet(v0 ? '会った記録を直す' : '会った出店・会話を足す', close => {
    const ev = h('select', { 'aria-label': '会った出店' }, evOptions(v0 ? v0.eventId : ''));
    const date = h('input', { type: 'date', value: v0 ? v0.date : util.todayISO(), 'aria-label': '日付' });
    let touched = !!v0;
    date.addEventListener('change', () => { touched = true; });
    ev.addEventListener('change', () => { const e = db.get('events', ev.value); if (e && !touched) date.value = e.date; });
    const note = h('textarea', { rows: 3, placeholder: '会話や印象に残ったこと', 'aria-label': '会話メモ' }, v0 ? v0.note : '');
    const save = h('button', { class: 'btn primary lg block', onclick: once(async () => {
      try { if (v0) await model.updateVisit(v0.id, { eventId: ev.value || null, date: date.value, note: note.value }); else await model.addVisit({ personId, eventId: ev.value || null, date: date.value, note: note.value }); }
      catch (e) { await errorDialog('保存できませんでした', e); return; }
      close(); toast('保存しました'); done && done();
    }) }, '保存');
    const del = v0 && h('button', { class: 'btn danger block', onclick: async () => { if (!(await confirmDlg('この記録を消します。', { ok: '消す', danger: true }))) return; await model.deleteVisit(v0.id); close(); done && done(); } }, 'この記録を消す');
    return [field('会った出店', ev), field('日付', date), field('会話メモ', note), save, del];
  });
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
    const who = h('select', { 'aria-label': '相手(お客様から選ぶ)' }, h('option', { value: '' }, '自由に入力する'), ppl.map(p => h('option', { value: p.id, selected: p.id === curP }, p.name)));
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
    return [field('ことば', text), field('日付', date), field('相手(お客様から選ぶ)', who), freeF, field('出来事(出店から選ぶ)', ev), field('出来事のメモ', episode), favB, h('div', { style: { height: '12px' } }), save, del];
  }, { full: true });
}
