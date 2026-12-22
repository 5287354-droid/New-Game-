// 第1〜4章の景色(scenery.js):飾りが道をふさがない・切り出しがシートの中に収まる・置き場のない種類のマスが残らない・見えない障害物がない
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { MAPS } from '../../js/maps.js'; import { G } from '../../js/mapkit.js'; import { MAP_CH } from '../../js/registry.js'; import { SHEETS } from '../../js/data/atlas.js'; import { urlOf } from '../../js/assets.js';
import { bakeGround, bakeOver, decalOf, lookOf, objParts, PROPS, thingParts } from '../../js/data/scenery.js';
import { BG_PARTS, SCENES, sceneOf } from '../../js/data/battlebg.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'); let n = 0; const t = (name, fn) => { fn(); n++; };
const dim = {}; const size = p => dim[p] || (dim[p] = (() => { const b = fs.readFileSync(path.join(root, urlOf(p))); return [b.readUInt32BE(16), b.readUInt32BE(20)]; })());
const inside = (s, x, y, w, h, why) => { if (s[0] === '@') { size(s.slice(1)); return; } const p = SHEETS[s]; assert.ok(p, `シート ${s} がない ${why}`); const [W, H] = size(p); assert.ok(x >= 0 && y >= 0 && (x + w) * 16 <= W + 1 && (y + h) * 16 <= H + 1, `はみ出し ${s} ${[x, y, w, h]} ${why}`); };
t('全シートの画像が実在する', () => { for (const p of Object.values(SHEETS)) size(p); });
t('足した飾りは通れないマスの上だけ・出入り口や物を隠さない', () => { for (const [id, list] of Object.entries(PROPS)) { const M = MAPS[id]; for (const [ps, x, y] of list) for (const [, , , w, , dx] of ps) for (let i = 0; i < Math.ceil(w); i++) { const k = `${x + dx + i},${y}`; assert.ok(M.blocked(x + dx + i, y), `${id} ${k} は歩ける`); assert.ok(!M.things[k] && !M.warps[k], `${id} ${k}`); } } });
t('床・壁・家・小物の切り出しがシートの中', () => {
  const put = (s, x, y, dx, dy, w = 1, h = 1) => inside(s, x, y, w, h, `(${dx},${dy})`);
  for (const [id, M] of Object.entries(MAPS)) {
    if ((MAP_CH[id] || 1) > 4 && M.theme !== 'interior') continue;
    for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const k = M.g[M.i(x, y)], done = bakeGround(M, k, x, y, put, () => {}); if (['mine', 'ruins', 'desert'].includes(lookOf(M))) assert.ok(done || k === G.RAIL || k === G.CROSS, `${id} の種類 ${k} に絵がない`); }
    bakeOver(M, put); for (const d of M.decals) inside(...decalOf(M, d.n), id); for (const o of M.objs) for (const p of objParts(M, o)) inside(p[0], p[1], p[2], p[3], p[4], `${id} ${o.n}`);
  }
});
t('食材・レバー・砂時計の柱・トロッコ・灯り台に絵がある(見えない障害物を作らない)', () => { let c = 0; for (const [id, M] of Object.entries(MAPS)) for (const th of Object.values(M.things)) { if (!['ingr', 'lever', 'pillar', 'cart', 'lamp'].includes(th.type) || th.spr) continue; for (const sv of [{}, { rail: { [th.sw]: 1 }, ch4: { sand: { [th.sw]: 1 } }, lantern: { lit: { [id + ':' + th.id]: 1 } } }]) { const ps = thingParts(M, th, sv, null); assert.ok(ps && ps.length, id + ' ' + th.type + ' ' + th.id); for (const p of ps) inside(p[0], p[1], p[2], p[3], p[4], th.type); } c++; } assert.ok(c > 30, '数 ' + c); });
t('戦闘の背景:敵のいる所すべてに、その場所の場面がある・小物の名前と切り出しが正しい', () => {
  for (const [k, p] of Object.entries(BG_PARTS)) inside(...p, 'battlebg ' + k);
  for (const [k, s] of Object.entries(SCENES)) { for (const q of [...(s.wood || []), ...(s.deco || []), ...[...s.items, ...(s.side || [])].map(i => i[0])]) assert.ok(BG_PARTS[q], `${k} の小物 ${q} がない`); assert.ok(s.wood || s.wall, k + ' の奥がない'); }
  const used = new Set(); for (const M of Object.values(MAPS)) { if (M.theme === 'interior' || M.theme === 'tower') continue; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const n = sceneOf(M, { x, y }); assert.ok(SCENES[n], `${M.id} の場面 ${n} がない`); used.add(n); } }
  assert.deepEqual(Object.keys(SCENES).filter(k => !used.has(k)), [], '使われない場面がある');
});
console.log(`OK scenery: ${n} 件`);
