// 敵の絵の表: 全敵が表にあり、画像が実在し、色ちがい(swap)を差すと path が変わる。メタ設定の流れるコメントの既定。
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { ENEMIES } from '../../js/params.js'; import { ENEMY_ART, enemyArt, setSwapIndex, SWAP_KEYS } from '../../js/data/enemyart.js';
import { Store } from '../../js/save.js'; import { memStorage } from './bot.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let n = 0; const t = (name, fn) => { fn(); n++; };
t('第1章の敵がすべて表にある・画像が実在する', () => { for (const id of Object.keys(ENEMIES)) { assert.ok(ENEMY_ART[id], id); const a = enemyArt(id, ENEMIES[id].sprite); assert.ok(fs.existsSync(path.join(root, 'assets/na', a.path)), a.path); if (a.facePath) assert.ok(fs.existsSync(path.join(root, 'assets/na', a.facePath)), a.facePath); assert.equal(a.boss, !!(ENEMIES[id].boss || ENEMIES[id].decoy || ENEMIES[id].mid)); } });
t('§3 の割り当て: 指示厨=Reptile2 / サムネ詐欺=Frog(顔は GiantFrog)', () => { assert.match(enemyArt('shiji').path, /Reptile2/); assert.match(enemyArt('samune').path, /Animal\/Frog/); assert.match(enemyArt('samune').facePath, /GiantFrog/); });
t('色ちがいの表を差すと転載カラスの絵が変わる(なければ元のまま)', () => {
  setSwapIndex({}); assert.match(enemyArt('tensai').path, /Monster\/Owl2/);
  const idx = JSON.parse(fs.readFileSync(path.join(root, 'assets/swap/index.json'), 'utf8')); for (const k of SWAP_KEYS) assert.ok(idx[k], k + ' が swap/index.json にある');
  setSwapIndex(idx); const a = enemyArt('tensai'); assert.match(a.path, /^assets\/swap\/tensai_karasu\/Owl2\.png$/); assert.ok(fs.existsSync(path.join(root, a.path))); setSwapIndex({});
});
t('設定の既定: 流れるコメントは「ふつう」、保存して読める', () => { const st = new Store(memStorage()); assert.equal(st.meta().settings.flow, 'normal'); st.setMeta({ settings: { flow: 'few' } }); assert.equal(st.meta().settings.flow, 'few'); assert.equal(st.meta().settings.mute, false); });
console.log(`OK art: ${n} 件`);
