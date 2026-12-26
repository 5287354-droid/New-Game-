// 稼ぎの内訳(場面ごとの回数・成功率・銭): node tools/breakdown.mjs [level] [夜の数]
import { createGame } from '../js/core/game.js';
import { makeBot } from '../js/core/bot.js';
const level = process.argv[2] || 'normal', N = +(process.argv[3] || 30), acc = {};
for (let i = 0; i < N; i++) {
  const g = createGame({ seed: 1000 + i, seat: i % 4 }), bot = makeBot(level, i + 1);
  let where = 'base';
  while (!g.state.over) {
    bot(g); g.step(1 / 60);
    for (const e of g.drainEvents()) {
      if (e.type === 'scoop') where = e.moon ? 'moon' : g.state.mikoshi ? 'mikoshi' : g.state.sawagi ? g.state.sawagi.kind : 'base';
      const a = (acc[where] ||= { scoop: 0, hit: 0, tear: 0, coins: 0, n: 0 });
      if (e.type === 'scoop') a.scoop++;
      if (e.type === 'catch') { a.hit++; a.coins += e.coins; a.n += e.creatures.length; }
      if (e.type === 'tear') a.tear++;
    }
  }
}
for (const [k, a] of Object.entries(acc)) console.log(k.padEnd(8), 'scoops', (a.scoop / N).toFixed(1), 'hit%', (100 * a.hit / a.scoop).toFixed(0), 'tear%', (100 * a.tear / a.scoop).toFixed(0), 'coins/scoop', (a.coins / a.scoop).toFixed(2), 'n/hit', (a.n / a.hit).toFixed(2), 'coins/night', (a.coins / N).toFixed(1));
