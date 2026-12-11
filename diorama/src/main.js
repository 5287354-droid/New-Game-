// 入口: データを読み、描画・音・UI・ゲームの流れをつなぐ。window.__debug は通しプレイの自動テスト用。
import { loadDBFetch } from './core/db.js';
import { createRenderAdapter } from './app/render.js';
import { initSound } from './app/audio.js';
import { createGame } from './app/game.js';
import { makeAppDebug } from './app/debug.js';

const canvas = document.getElementById('scene');
const db = await loadDBFetch('./data/');
await initSound();
const R = await createRenderAdapter(canvas, { monsters: db.raw.monsters });
R.resize();
addEventListener('resize', () => R.resize());

const game = createGame({ db, R });
window.__debug = makeAppDebug(game);

// タップ・クリックで歩く(ドラッグはカメラの傾き)
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && performance.now() - down.t < 400) game.tapAt(e.clientX, e.clientY);
  down = null;
});

game.start();
document.documentElement.classList.add('is-ready');
window.__debug.ready = true;

if ('serviceWorker' in navigator && location.protocol !== 'file:' && !new URLSearchParams(location.search).has('nosw')) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('sw:', e.message));
}
