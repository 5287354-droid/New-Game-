import { db, util } from './ui/api.js';
import { h, toast } from './ui/common.js';
import { home } from './ui/home.js';
import { events, newEvent } from './ui/events.js';
import { eventDetail } from './ui/plan.js';
import { sell } from './ui/sell.js';
import { close } from './ui/close.js';
import { analysis } from './ui/analysis.js';
import { catalog } from './ui/catalog.js';
import { settingsScreen, importScreen } from './ui/settings.js';
import { welcome } from './ui/onboarding.js';

const view = document.getElementById('view'), tabs = document.getElementById('tabs');
let guard = null, curHash = null, suppress = false;

const ROUTES = [
  [/^$|^home$/, 'home', () => home],
  [/^welcome$/, '', () => welcome],
  [/^events$/, 'events', () => events],
  [/^events\/new$/, 'events', () => newEvent],
  [/^event\/([^/]+)$/, 'events', m => (r) => eventDetail(r, m[1])],
  [/^sell\/([^/]+)$/, 'events', m => (r) => sell(r, m[1])],
  [/^close\/([^/]+)$/, 'events', m => (r) => close(r, m[1])],
  [/^analysis$/, 'analysis', () => analysis],
  [/^catalog(?:\/(\w+))?$/, 'catalog', m => (r) => catalog(r, m[1] || 'products')],
  [/^settings$/, 'settings', () => settingsScreen],
  [/^settings\/import$/, 'settings', () => importScreen],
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
  document.body.classList.remove('selling', 'has-sheet');
  document.querySelectorAll('.sheet-back').forEach(e => e.remove());
  if (!hit) { location.replace('#/home'); return; }
  const [m, [, tab, make]] = hit;
  tabs.querySelectorAll('a').forEach(a => { const on = a.dataset.tab === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  document.body.classList.toggle('no-tabs', !tab);
  try {
    const r = await make(m)(view, q);
    if (r && r.leave) guard = r;
  } catch (e) {
    console.error(e);
    view.append(h('div', { class: 'card' }, h('h2', null, '表示できませんでした'), h('p', null, e.message), h('a', { class: 'btn', href: '#/home' }, 'ホームへ')));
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

function updateBanner(reg) {
  if (document.getElementById('upd')) return;
  document.body.append(h('div', { id: 'upd', class: 'upd', role: 'status' }, h('span', null, '新しい版があります'),
    h('button', { class: 'btn sm primary', onclick: () => { reg.waiting && reg.waiting.postMessage('SKIP_WAITING'); } }, '更新')));
}
function setupSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) updateBanner(reg);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) updateBanner(reg); }); });
    setInterval(() => reg.update().catch(() => {}), 3600e3);
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded) return; reloaded = true; location.reload(); });
}

(async function boot() {
  try { await db.init(); } catch (e) { view.textContent = '保存の準備に失敗しました: ' + e.message; return; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  setupSW();
  render();
})();
