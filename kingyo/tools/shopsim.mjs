// 屋台通りのつり合い(設計 37 章)。同じ種で「あり」と「なし」を比べる
//   node tools/shopsim.mjs [夜の数] [items|pois]
import { createGame } from '../js/core/game.js';
import { makeBot, playNight } from '../js/core/bot.js';
import { defaultSave } from '../js/core/save.js';
import { ITEMS, POIS } from '../js/core/catalog.js';

const N = +(process.argv[2] || 100), WHAT = process.argv[3] || 'items';
const SETS = ['natsu', 'hiru', 'yoimiya', 'kawadoko', 'yako'];
const nights = (level, extra) => {
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const save = { ...defaultSave(), nights: 1, ...extra() };
    const g = createGame({ seed: 5000 + i, seat: i % 4, venueSet: SETS[i % 5], save });
    sum += playNight(g, makeBot(level, i + 1)).result.coins;
  }
  return sum / N;
};
const levels = ['novice', 'normal', 'expert'];
// 第 3 引数でひとつの行だけ(並べて走らせる時): node tools/shopsim.mjs 60 items esa
const only = process.argv[4];
const rows = WHAT === 'items'
  ? Object.keys(ITEMS).map((id) => [id, () => ({ items: [id] })])
  : Object.keys(POIS).slice(1).map((id) => [id, () => ({ pois: { own: ['momo', id], use: id } })]);
for (const [id, extra] of [['なし', () => ({})], ...rows]) {
  if (only && id !== only) continue;
  console.log(id.padEnd(10), levels.map((l) => nights(l, extra).toFixed(1).padStart(8)).join(''));
}
