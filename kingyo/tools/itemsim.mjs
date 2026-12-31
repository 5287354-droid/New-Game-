// 仕掛けの戻り(設計 37 章)。使ったときから W 秒の銭の増えを、同じ種の「使わない」と比べる
//   node tools/itemsim.mjs [回数] [id ...]
import { createGame } from '../js/core/game.js';
import { makeBot } from '../js/core/bot.js';
import { defaultSave } from '../js/core/save.js';
import { ITEMS } from '../js/core/catalog.js';

const N = +(process.argv[2] || 200), ids = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(ITEMS);
const SETS = ['natsu', 'hiru', 'yoimiya', 'kawadoko', 'yako'], W = 40;
const window_ = (level, id, i) => {
  const at = 20 + (i * 37) % 80;
  const g = createGame({ seed: 5000 + i, seat: i % 4, venueSet: SETS[i % 5], save: { ...defaultSave(), nights: 1, items: id ? [id] : [] } });
  const bot = makeBot(level, i + 1, 'auto', at);
  let start = null;
  while (!g.state.over && g.state.t < at + W) {
    bot(g); g.step(1 / 60); g.drainEvents();
    if (start == null && g.state.t >= at) start = g.state.coins;
  }
  return start == null ? 0 : g.state.coins - start;
};
const levels = ['novice', 'normal', 'expert'];
const base = levels.map((l) => Array.from({ length: N }, (_, i) => window_(l, null, i)));
for (const id of ids) {
  const d = levels.map((l, k) => Array.from({ length: N }, (_, i) => window_(l, id, i) - base[k][i]).reduce((a, b) => a + b, 0) / N);
  console.log(id.padEnd(8), '増え', d.map((v) => v.toFixed(1).padStart(6)).join(''), ' 値', ITEMS[id].price, ' 戻り', d.map((v) => (v / ITEMS[id].price).toFixed(2)).join(' / '));
}
