// 描画の試作(Phase 2)のスクショを撮り、renderer.info(影の描画と後処理を含む1フレーム)を残す。
//   cd diorama && python3 -m http.server 8102 &   node tools/proto/shoot_render.cjs [名前の一部,…]
//   → docs/shots/<PREFIX>_render_<名前>_<portrait|landscape>.png と docs/shots/<PREFIX>_render_stats.json(PREFIX は環境変数、既定 p3)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:8102/tools/proto/render.html';
const OUT = path.join(__dirname, '../../docs/shots');
const PREFIX = process.env.PREFIX || 'p3';
const SIZES = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };
const d = 'window.__debug';
// [名前, エリア, 画質, 始める場所, ページの中で順に実行する式, 待ち ms]
const SHOTS = [
  ['village_out', 'village', 'mid', '0,23,22', []],
  ['village_in_attic', 'village', 'mid', '0,6,5', []],
  ['village_in_chief', 'village', 'mid', '0,40,5', []],
  ['village_section', 'village', 'mid', '0,9,6', [`window.__zoom = 0.42`, `${d}.tilt(-10, -8)`]],
  ['village_rotate', 'village', 'mid', '0,30,22', [`${d}.rotate(1)`, `${d}.tilt(-12, 8)`]],
  ['tsumiki_disc', 'tsumiki', 'mid', '0,30,31', [`${d}.use('D_h21_21')`, `${d}.use('D_h21_21')`]],
  ['tsumiki_tweezers', 'tsumiki', 'mid', '0,30,45', [`${d}.hold('ts_block')`, `(() => { const s = ${d}.area.objects.find(o => o.type === 'socket' && o.kind === 'block'); return s ? ${d}.near(s.l, s.x, s.z) : ${d}.near(0, 31, 21); })()`]],
  ['forest_lamp_east', 'forest', 'mid', '0,20,31', [`${d}.setGS(g => { g.lamp = 0; return g; }, true)`]],
  ['forest_lamp_west', 'forest', 'mid', '0,12,41', [`${d}.setGS(g => { g.lamp = 2; return g; }, true)`]],
  ['tower_1f_ring', 'tower', 'mid', '0,12,21', [`${d}.use('dial0')`, `${d}.snapGimmicks()`]],
  ['tower_4f_pendulum', 'tower', 'mid', '3,12,2', [`${d}.hold('tw_gear_large')`, `${d}.near(3, 4, 7)`, `${d}.rotate(1)`]],
  ['battle', 'village', 'mid', '0,23,23', [`${d}.startBattle()`]],
  ['battle_hit', 'village', 'mid', '0,23,23', [`${d}.startBattle()`, `new Promise(r => setTimeout(r, 4500))`, `${d}.S.wobble('f1', 'head'); ${d}.S.fall('f2'); ${d}.S.hop('a0'); 1`], 900],
  ['q_low', 'village', 'low', '0,23,22', []],
  ['q_high', 'village', 'high', '0,23,22', []],
];

(async () => {
  const filter = process.argv[2];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const statsPath = path.join(OUT, PREFIX + '_render_stats.json');
  const stats = fs.existsSync(statsPath) ? JSON.parse(fs.readFileSync(statsPath, 'utf8')) : {};
  for (const [orient, vp] of Object.entries(SIZES)) {
    for (const [name, area, q, at, steps, wait] of SHOTS) {
      const id = `${name}_${orient}`;
      if (filter && !filter.split(',').some((f) => id.includes(f))) continue;
      const p = await b.newPage({ viewport: vp, deviceScaleFactor: 2 });
      p.on('pageerror', (e) => console.log('[err]', id, e.message));
      await p.goto(`${BASE}?area=${area}&q=${q}&at=${at}`);
      await p.waitForFunction(() => window.__debug?.ready, null, { timeout: 60000 });
      for (const js of steps) await p.evaluate(js);
      await p.evaluate(() => window.__debug.snap());
      await p.waitForTimeout(wait ?? 4500);   // 屋根・切り抜き・回転・せり上がりが落ち着くまで
      const s = await p.evaluate(() => ({ ...window.__debug.stats(), anchors: window.__debug.anchors() }));
      const file = `${PREFIX}_render_${id}.png`;
      await p.screenshot({ path: path.join(OUT, file) });
      stats[id] = { file, area, quality: s.quality, triangles: s.triangles, calls: s.calls, geometries: s.geometries, textures: s.textures, programs: s.programs, open: s.open, player: s.player, battle: s.battle, anchors: Object.keys(s.anchors || {}).length };
      console.log(id, JSON.stringify(stats[id]));
      await p.close();
    }
  }
  fs.writeFileSync(statsPath, JSON.stringify(stats, null, 1));
  await b.close();
  // 画像を 256 色にまとめて軽くする(python3 + PIL があれば)
  try { require('child_process').execSync(`python3 -c "
from PIL import Image;import glob
for f in glob.glob('${OUT}/${PREFIX}_render_*.png'):
  im=Image.open(f)
  if im.mode!='P': im.convert('RGB').quantize(256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.FLOYDSTEINBERG).save(f,optimize=True)
"`); } catch (e) { console.log('PIL なし: 圧縮しない'); }
})();
