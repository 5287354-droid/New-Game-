// 敵の絵の表: 全敵が表にあり、画像が実在し、色ちがい(swap)を差すと path が変わる。メタ設定の流れるコメントの既定。
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { ENEMIES } from '../../js/params.js'; import { ENEMY_ART, enemyArt, setSwapIndex, SWAP_KEYS } from '../../js/data/enemyart.js';
import { ATLAS, SHEETS, BASE } from '../../js/data/atlas.js'; import { FLOOR, FACE, RIM, PANEL, PROP, FLAT, ZONES, SKY, TYPES, SIDES, HANDC, MOONFLAG } from '../../js/data/ch5/look.js'; import { FLOOR_TYPES, SIDE_TYPES } from '../../js/data/ch5/floors.js';
import { Store } from '../../js/save.js'; import { memStorage } from './bot.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const urlOf = p => p.startsWith('assets/') ? p : BASE + p;
let n = 0; const t = (name, fn) => { fn(); n++; };
t('第1章の敵がすべて表にある・画像が実在する', () => { for (const id of Object.keys(ENEMIES)) { assert.ok(ENEMY_ART[id], id); const a = enemyArt(id, ENEMIES[id].sprite); assert.ok(fs.existsSync(path.join(root, 'assets/na', a.path)), a.path); if (a.facePath) assert.ok(fs.existsSync(path.join(root, 'assets/na', a.facePath)), a.facePath); assert.equal(a.boss, !!(ENEMIES[id].boss || ENEMIES[id].decoy || ENEMIES[id].mid)); } });
t('§3 の割り当て: 指示厨=Reptile2 / サムネ詐欺=Frog(顔は GiantFrog)', () => { assert.match(enemyArt('shiji').path, /Reptile2/); assert.match(enemyArt('samune').path, /Animal\/Frog/); assert.match(enemyArt('samune').facePath, /GiantFrog/); });
t('色ちがいの表を差すと転載カラスの絵が変わる(なければ元のまま)', () => {
  setSwapIndex({}); assert.match(enemyArt('tensai').path, /Monster\/Owl2/);
  const idx = JSON.parse(fs.readFileSync(path.join(root, 'assets/swap/index.json'), 'utf8')); for (const k of SWAP_KEYS) assert.ok(idx[k], k + ' が swap/index.json にある');
  setSwapIndex(idx); const a = enemyArt('tensai'); assert.match(a.path, /^assets\/swap\/tensai_karasu\/Owl2\.png$/); assert.ok(fs.existsSync(path.join(root, a.path))); setSwapIndex({});
});
t('設定の既定: 流れるコメントは「ふつう」、保存して読める', () => { const st = new Store(memStorage()); assert.equal(st.meta().settings.flow, 'normal'); st.setMeta({ settings: { flow: 'few' } }); assert.equal(st.meta().settings.flow, 'few'); assert.equal(st.meta().settings.mute, false); });
t('塔の見た目の表(look.js):使う名前がすべてあり、シートが実在し、切り出しが画像の中におさまる', () => {
  const size = f => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }, file = s => { assert.ok(SHEETS[s], 'シート ' + s); const f = path.join(root, urlOf(SHEETS[s])); assert.ok(fs.existsSync(f), f); return f; };
  const rect = (s, x, y, w = 1, h = 1) => { const [W, H] = size(file(s)); assert.ok((x + w) * 16 <= W && (y + h) * 16 <= H, `${s} ${x},${y},${w},${h}`); };
  for (const s of Object.keys(SHEETS)) file(s); for (const a of Object.values(ATLAS)) rect(...a); for (const p of [...Object.values(PROP), ...Object.values(PANEL)]) rect(...p); for (const p of [...Object.values(FLAT), ...Object.values(FACE).flat(), ...Object.values(HANDC)]) rect(...p); for (const f of MOONFLAG) file(f);
  const prop = n => assert.ok(PROP[n] || n === 'hour' || n === 'note', 'PROP ' + n), look = (L, id) => { if (L.floor) assert.ok(FLOOR[L.floor], id + ' ' + L.floor); if (L.face) assert.ok(FACE[L.face], id); if (L.rim) assert.ok(RIM[L.rim], id); if (L.panel) assert.ok(PANEL[L.panel], id); (L.props || []).forEach(prop); (L.flats || []).forEach(n => assert.ok(FLAT[n], id + ' FLAT ' + n)); (L.flat || []).forEach(([n]) => assert.ok(FLAT[n], id + ' FLAT ' + n)); (L.top || []).forEach(([n]) => prop(n)); (L.rugs || []).forEach(([n]) => assert.ok(PANEL[n], id + ' ' + n)); if (typeof L.sky === 'string') assert.ok(SKY[L.sky], id); };
  assert.equal(ZONES.length, 11); ZONES.slice(1).forEach((L, i) => look(L, '区' + (i + 1)));
  for (const ty of FLOOR_TYPES) if (ty.id !== 'plain') { assert.ok(TYPES[ty.id], '型 ' + ty.id); look(TYPES[ty.id], ty.id); } for (const sd of SIDE_TYPES) { assert.ok(SIDES[sd.id], '部屋 ' + sd.id); look(SIDES[sd.id], sd.id); }
});
console.log(`OK art: ${n} 件`);
