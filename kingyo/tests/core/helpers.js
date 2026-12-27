import { createGame } from '../../js/core/game.js';
export { createGame };
export const run = (g, sec) => { const ev = []; for (let i = 0; i < Math.round(sec * 60); i++) { g.step(1 / 60); ev.push(...g.drainEvents()); } return ev; };
// ポイを入れて、指定の生き物だけを真下に置いて上げる(紙のきげん任せ)
export function scoopThese(g, list, at = { x: 0, z: 0 }) {
  const s = g.state;
  g.input({ ...at, down: true }); run(g, 0.35);
  assertWater(s);
  const pin = () => {
    for (const c of s.creatures) if (!list.includes(c) && Math.hypot(c.x - s.poi.x, c.z - s.poi.z) < 2) { c.x = s.poi.x > 0 ? -3 : 3; c.z = 5; }
    list.forEach((c, i) => { c.x = s.poi.x + i * 0.05; c.z = s.poi.z; c.y = -0.7; c.alert = 0; c.fleeT = 0; c.speed = 0; c.vx = c.vz = 0; c.leave = null; c.form = null; c.jumpT = null; });
  };
  pin(); g.scoop();
  const ev = [];
  while (s.poi.phase === 'lift') { pin(); g.step(1 / 60); ev.push(...g.drainEvents()); }
  ev.push(...run(g, 0.6));
  return ev;
}
function assertWater(s) { if (s.poi.phase !== 'water') throw new Error('poi not in water: ' + s.poi.phase); }
