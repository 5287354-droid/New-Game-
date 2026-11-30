import { db, util, model, has, migrateAfter } from './ui/api.js';
import { h, toast, humanError } from './ui/common.js';
import { dbStatus } from './ui/api.js';
import { showFatal, watchDbErrors, hideBlocked, installGate, checkPersist } from './ui/shell.js';
import { home } from './ui/home.js';
import { events, newEvent } from './ui/events.js';
import { eventDetail } from './ui/plan.js';
import { sell } from './ui/sell.js';
import { close } from './ui/close.js';
import { analysis } from './ui/analysis.js';
import { catalog } from './ui/catalog.js';
import { prep } from './ui/prep.js';
import { people, personDetail } from './ui/people.js';
import { settingsScreen, importScreen } from './ui/settings.js';
import { welcome } from './ui/onboarding.js';

const view = document.getElementById('view');
let guard = null, curHash = null, suppress = false;

const ROUTES = [
  [/^$|^home$/, 'home', () => home],
  [/^welcome$/, '', () => welcome],
  [/^events$/, '', () => events],
  [/^events\/new$/, '', () => newEvent],
  [/^event\/([^/]+)$/, '', m => (r) => eventDetail(r, m[1])],
  [/^sell\/([^/]+)$/, '', m => (r) => sell(r, m[1])],
  [/^close\/([^/]+)$/, '', m => (r) => close(r, m[1])],
  [/^prep$/, '', () => prep],
  [/^analysis$/, '', () => analysis],
  [/^catalog(?:\/(\w+))?$/, '', m => (r) => catalog(r, m[1] || 'products')],
  [/^people(?:\/(\w+))?$/, '', m => (r) => people(r, m[1] || 'customers')],
  [/^person\/([^/]+)$/, '', m => (r) => personDetail(r, m[1])],
  [/^settings$/, '', () => settingsScreen],
  [/^settings\/import$/, '', () => importScreen],
];

function parse() {
  const raw = location.hash.replace(/^#\/?/, ''), [path, qs] = raw.split('?');
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  return { path: decodeURIComponent(path || ''), q };
}
const onboarded = () => localStorage.getItem('marche.onboarded') || db.all('products').length || db.all('markets').length || db.all('events').length;

async function render() {
  const { path, q } = parse();
  if (!onboarded() && !/^(welcome|settings)/.test(path)) { location.replace('#/welcome'); return; }
  curHash = location.hash;
  if (guard) { guard.dispose && guard.dispose(); guard = null; }
  const hit = ROUTES.map(r => [r[0].exec(path), r]).find(x => x[0]);
  view.innerHTML = ''; window.scrollTo(0, 0);
  document.body.classList.remove('selling', 'has-sheet', 'on-home');
  document.querySelectorAll('.sheet-back').forEach(e => e.remove());
  if (!hit) { location.replace('#/home'); return; }
  const [m, [, , make]] = hit;
  document.body.classList.toggle('on-home', /^$|^home$/.test(path));   // ホームだけ夜空の背景
  try {
    const r = await make(m)(view, q);
    if (r && r.leave) guard = r;
  } catch (e) {
    console.error(e);
    view.append(h('div', { class: 'card' }, h('h2', null, '表示できませんでした'), h('dl', { class: 'err' }, h('dt', null, '何が起きた'), h('dd', null, humanError(e)), h('dt', null, 'データは'), h('dd', null, 'この画面を開く前までの記録は消えていません。'), h('dt', null, '次にすること'), h('dd', null, 'ホームに戻ってもう一度ためしてください。直らないときはアプリを閉じて開き直してください。')), h('a', { class: 'btn', href: '#/home' }, 'ホームへ')));
  }
}

window.addEventListener('hashchange', async () => {
  if (suppress) { suppress = false; return; }
  if (guard && location.hash !== curHash) {
    const target = location.hash; suppress = true; location.hash = curHash;
    if (await guard.leave()) { guard.dispose(); guard = null; curHash = null; location.hash = target; }
    return;
  }
  render();
});

const selling = () => /^#\/sell\//.test(location.hash);
let pendingReg = null;
function updateBanner(reg) {
  pendingReg = reg;
  if (document.getElementById('upd') || selling()) return; // 当日の画面では出さない(開いたまま再読み込みしないため)
  document.body.append(h('div', { id: 'upd', class: 'upd', role: 'status' }, h('span', null, '新しい版があります'),
    h('button', { class: 'btn sm primary', onclick: () => { reg.waiting && reg.waiting.postMessage('SKIP_WAITING'); } }, '更新')));
}
window.addEventListener('hashchange', () => {
  const u = document.getElementById('upd');
  if (selling()) { u && u.remove(); } else if (pendingReg && pendingReg.waiting) updateBanner(pendingReg);
});
function setupSW() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller; // 初回(controller なし)は再読み込みしない
  navigator.serviceWorker.register('./sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) updateBanner(reg);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) updateBanner(reg); }); });
    setInterval(() => reg.update().catch(() => {}), 3600e3);
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloaded || selling()) return; reloaded = true; location.reload(); });
}

(async function boot() {
  window.__marcheBooted = true;   // ここまで来た = 全部のファイルが読み込めた(index.html の見張りを止める)
  // style.css が古い版のまま(ブラウザに残った写し)なら、写しを取り替えて読み直す
  {
    const link = document.querySelector('link[rel=stylesheet]'), want = link && /[?&]v=([^&#]*)/.test(link.getAttribute('href')) ? decodeURIComponent(RegExp.$1) : null;   // searchParams は + を空白にするので使わない
    const got = getComputedStyle(document.documentElement).getPropertyValue('--app-css').trim().replace(/^"|"$/g, '');
    if (want && got !== want && window.__marcheRecover) { window.__marcheRecover('css'); return; }
  }
  if (window.__marcheBootOK) window.__marcheBootOK();
  watchDbErrors();   // db.init より前に(古い版の画面が開いたままだと init は待ち続けるため)
  try { await db.init(); } catch (e) { console.error(e); hideBlocked(); showFatal(); return; }
  hideBlocked();
  if (dbStatus().ok === false) { showFatal(); return; }
  await migrateAfter();
  if (has(model, 'refreshPendingWeather')) { try { Promise.resolve(model.refreshPendingWeather()).catch(() => {}); } catch (e) { /* 待たない */ } }
  checkPersist();
  setupSW();
  await installGate();
  render();
})();
