// 起動まわりの全画面と帯。保存できない/ホーム画面に追加/アプリ内ブラウザ/保存失敗の帯
import { db, dbStatus, has } from './api.js';
import { h, svgEl, backupFlow, toast } from './common.js';

const UA = navigator.userAgent || '';
export const isIOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isChromeIOS = isIOSUA() && /CriOS/.test(UA);
function isIOSUA() { return /iPhone|iPad|iPod/.test(UA); }
export const isStandalone = () => navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
export const isInApp = () => /Line\/|FBAN|FBAV|Instagram|MicroMessenger|Twitter|KAKAOTALK|; wv\)/i.test(UA);

const gate = (...kids) => { const el = h('div', { class: 'gate', role: 'alertdialog' }, h('div', { class: 'gate-in' }, kids)); document.body.append(el); document.body.classList.add('gated'); return el; };

// ---- 保存できない状態(全画面) ----
export function showFatal() {
  const st = dbStatus();
  const why = st.error ? (st.error.message || String(st.error)) : '';
  gate(h('div', { class: 'gate-ico bad' }, '!'), h('h1', null, '保存できない状態です'),
    h('p', { class: 'lead' }, 'このままだと、記録しても消えてしまいます。いまは使わないでください。'),
    h('ul', { class: 'gate-list' },
      h('li', null, 'Safari の「プライベートブラウズ」を使っていたら、やめて通常のタブで開き直してください。'),
      h('li', null, 'ホーム画面に追加したアイコンから開き直すと、直ることがあります。'),
      h('li', null, 'それでもだめなら、端末の空き容量を確かめて、アプリを閉じてからもう一度開いてください。')),
    h('p', { class: 'hint' }, 'これまでの記録は端末に残っています。保存できるようになれば、そのまま見られます。'),
    why && h('details', null, h('summary', null, 'くわしい理由(わかる人向け)'), h('p', { class: 'hint' }, why)),
    h('button', { class: 'btn primary lg block', onclick: () => location.reload() }, 'もう一度開く'));
}

// ---- 保存に失敗したときの、消えない赤い帯 ----
let band = null;
export function showSaveBand() {
  if (band && band.isConnected) return;
  band = h('div', { class: 'errband', role: 'alert' }, h('b', null, '保存できていません。アプリを開き直してください'),
    h('button', { class: 'btn sm', onclick: () => location.reload() }, '開き直す'));
  document.body.append(band); document.body.classList.add('has-errband');
}
// 古い版の画面が開いたままのとき: 全画面で案内し、閉じられたら自動で消す
let blockedGate = null;
export function showBlocked() {
  if (blockedGate && blockedGate.isConnected) return;
  blockedGate = gate(h('div', { class: 'gate-ico' }, '★'), h('h1', null, 'ほかの画面を閉じてください'),
    h('p', { class: 'lead' }, 'ほかの画面で開いている出店記録を閉じてください。'),
    h('p', { class: 'hint' }, 'ホーム画面のアプリ、ほかのタブ、Safari の別のページなど。閉じると、この画面は自動で進みます。記録は消えていません。'));
}
export function hideBlocked() { if (blockedGate) { blockedGate.remove(); blockedGate = null; if (!document.querySelector('.gate')) document.body.classList.remove('gated'); } }
// db.init より前に呼ぶ(init が待っている間も、案内を出すため)
export function watchDbErrors() {
  if (!has(db, 'onError')) return;
  db.onError((msg, ctx) => { if (ctx === 'blocked') showBlocked(); else showSaveBand(); });
}
export const hasRecords = () => ['events', 'products', 'markets'].some(k => db.all(k).length);

// Safari で記録した人が、ホーム画面のアプリに移すときの手順
export function moveRecordsCard() {
  const b = h('button', { class: 'btn primary block', onclick: async () => { b.disabled = true; try { if (await backupFlow()) toast('書き出しました。つぎは手順の 2 です'); } catch (e) { toast('書き出せませんでした'); } b.disabled = false; } }, '1. いまの記録を書き出す');
  return h('div', { class: 'move-card' }, h('b', null, 'いまの記録をアプリに移す'),
    h('ol', { class: 'steps' }, h('li', null, '下のボタンで、いまの記録を書き出す(「ファイルに保存」)。'), h('li', null, 'ホーム画面に追加する。'), h('li', null, 'ホーム画面のアイコンを開き、設定の「バックアップから戻す」で、書き出したファイルを選ぶ。')), b);
}

// ---- ホーム画面に追加(iOS) / アプリ内ブラウザ ----
function figure() {
  const S = (t, a, ...k) => svgEl(t, a, ...k);
  const step = (n, label, icon) => h('div', { class: 'ios-step' }, h('span', { class: 'n' }, n), icon, h('span', { class: 'l' }, label));
  const share = S('svg', { viewBox: '0 0 48 48', width: 48, height: 48, 'aria-hidden': 'true' },
    S('rect', { x: 9, y: 19, width: 30, height: 23, rx: 4, fill: 'none', stroke: 'currentColor', 'stroke-width': 3 }),
    S('path', { d: 'M24 29V5M15 14l9-9 9 9', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const add = S('svg', { viewBox: '0 0 48 48', width: 48, height: 48, 'aria-hidden': 'true' },
    S('rect', { x: 7, y: 7, width: 34, height: 34, rx: 7, fill: 'none', stroke: 'currentColor', 'stroke-width': 3 }),
    S('path', { d: 'M24 15v18M15 24h18', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round' }));
  const done = S('svg', { viewBox: '0 0 48 48', width: 48, height: 48, 'aria-hidden': 'true' },
    S('rect', { x: 8, y: 8, width: 32, height: 32, rx: 8, fill: '#16204a' }), S('text', { x: 24, y: 31, 'text-anchor': 'middle', 'font-size': 22, fill: '#f2d58a' }, '★'));
  return h('div', { class: 'ios-fig' }, step('1', isChromeIOS ? '画面の右上の「共有」' : '画面の下の「共有」', share), h('span', { class: 'arrow' }, '›'),
    step('2', '下へスクロールして「ホーム画面に追加」', add), h('span', { class: 'arrow' }, '›'), step('3', 'ホーム画面のアイコンから開く', done));
}

// 続けてよければ true を返す(押されるまで待つ)
export function installGate() {
  return new Promise(resolve => {
    if (isStandalone()) return resolve(true);
    if (isInApp()) {
      gate(h('div', { class: 'gate-ico' }, '🧭'), h('h1', null, 'Safari で開いてください'),
        h('p', { class: 'lead' }, 'いま開いているのは、LINE などの中の簡易ブラウザです。ここで記録すると、あとで見えなくなります。'),
        h('ol', { class: 'steps' }, h('li', null, '右上または右下の「…」を押す。'), h('li', null, '「Safari で開く」(Android は「ブラウザで開く」)を選ぶ。'), h('li', null, '開いたら、ホーム画面に追加する。')),
        h('button', { class: 'link-btn small', onclick: () => { document.querySelector('.gate').remove(); document.body.classList.remove('gated'); resolve(true); } }, 'このまま試す(おすすめしません)'));
      return;
    }
    if (isIOS) {
      if (sessionStorage.getItem('marche.iosSkip')) return resolve(true);
      const g = gate(h('div', { class: 'gate-ico' }, '★'), h('h1', null, '先にホーム画面に追加してください'),
        h('p', { class: 'lead' }, 'Safari のまま使うと、しばらくして記録が消えることがあります。先に追加してから、アイコンを開いて使ってください。'),
        figure(),
        isChromeIOS ? h('p', { class: 'hint' }, '共有ボタンは、Chrome の画面の右上にある、四角から矢印が出ているマークです。出てきた一覧を下へスクロールすると「ホーム画面に追加」があります。')
          : h('p', { class: 'hint' }, '共有ボタンは、Safari の画面の下(iPad は上)にある、四角から矢印が出ているマークです。出てきた共有シートを下へスクロールすると「ホーム画面に追加」があります。'),
        hasRecords() ? moveRecordsCard() : null,
        h('button', { class: 'link-btn small', onclick: () => { sessionStorage.setItem('marche.iosSkip', '1'); g.remove(); document.body.classList.remove('gated'); resolve(true); } }, 'このまま試す(記録は消えることがあります)'));
      return;
    }
    resolve(true);
  });
}

// ---- Android Chrome: アプリとして追加 ----
let deferred = null; const subs = new Set();
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; subs.forEach(f => f()); });
window.addEventListener('appinstalled', () => { deferred = null; subs.forEach(f => f()); });
export const canInstall = () => !!deferred && !isStandalone();
export const onInstallChange = f => { subs.add(f); return () => subs.delete(f); };
export async function installApp() { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (e) { /* */ } deferred = null; subs.forEach(f => f()); }
export function installButton(cls = 'btn primary block') {
  const b = h('button', { class: cls, onclick: installApp }, 'アプリとして追加');
  const sync = () => { b.style.display = canInstall() ? '' : 'none'; };
  sync(); const off = onInstallChange(() => { if (!b.isConnected) off(); else sync(); });
  return b;
}

// ---- 保存の状態 ----
export let persistState = null;
export async function checkPersist() {
  try {
    if (navigator.storage && navigator.storage.persisted) {
      let p = await navigator.storage.persisted();
      if (!p && navigator.storage.persist) p = await navigator.storage.persist();
      persistState = !!p;
    }
  } catch (e) { /* 不明のまま */ }
  return persistState;
}
export async function storageUsage() {
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); return { usage: e.usage || 0, quota: e.quota || 0 }; } } catch (e) { /* */ }
  return null;
}
