// 第5章の自動プレイ用の小さな部品(ch5story.test.mjs と tools/sim/sim5.mjs が使う)
import { makeGame } from './bot.mjs';
import { joinCrew } from '../../js/crew.js';
import { goFloor } from '../../js/data/ch5/flow.js';
const pass = g => { for (let i = 0; i < 40 && g.dlg; i++) g.autoDialog(); };
export { pass };
export function setup5(seed, { luna = true, sub = 4200, on = null } = {}) {
  const g = makeGame(seed); g.autoDialog(); const sv = g.save;
  Object.assign(sv.flags, { E02: true, E13: true, odaiFirst: true, tutBattle: true, E69: true, E70: true, E71: true, E72: true, E73: true, E73b: true, E74: true });
  sv.chapters = { unlocked: 5, cleared: [1, 2, 3, 4] }; sv.sub = sub; sv.ch5 = { ...(sv.ch5 || {}), promise: 1 };
  for (const id of ['mira', 'chip', 'gard']) joinCrew(g, id, { quiet: true });
  if (luna) joinCrew(g, 'luna', { quiet: true });
  const want = on || (luna ? ['gard', 'luna'] : ['gard', 'pico']); for (const p of sv.party) { p.on = p.id === 'yu' || want.includes(p.id); p.bench = !p.on && ['pico', 'mira', 'chip', 'luna'].includes(p.id) && sv.party.filter(q => q.bench).length < 2; }
  sv.items = { ...sv.items, yakusou: 5, nemuke: 3 }; g.syncFloor(); g.healAll(); return g;
}
export function openStream(g, key, floor) { g.startStream(key); pass(g); if (floor) { goFloor(g, floor); pass(g); } return g._tower; }
