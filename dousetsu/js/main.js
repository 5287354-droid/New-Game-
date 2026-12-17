import { Game } from './core.js';
import { Store } from './save.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { preload, allPaths, loadSwap } from './assets.js';

const store = new Store(window.localStorage);
const game = new Game({ store });
const snd = new Sound();
window.__g = game; window.__snd = snd;
loadSwap().then(() => preload(allPaths())).then(() => {
  const ui = new UI(game, snd); window.__ui = ui; ui.init();
  window.__ready = true;
});

// オフライン用 Service Worker:dousetsu/ だけ(sw.js はこのフォルダにあり、範囲もここだけ)。更新は次の起動で切り替わる
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' })
      .then(reg => { reg.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); }); })
      .catch(() => { /* 登録できなくても遊べる */ });
  });
}
