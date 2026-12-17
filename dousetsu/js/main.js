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
