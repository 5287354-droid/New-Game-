// トケイモリ戦の「仲間の Lv ごとの勝率」の曲線(BALANCE.md §11)。固定の4体(ペラリ/コロイシ/ネジコ/オリガラス)と、控えなしの3体。
//   node tools/sim/tower_curve.mjs [--old]   … 前(Lv22 HP×2.6)と今(data と BOSS)を重ねて docs/balance/pt5_toke_curve.svg に書く
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDBNode } from '../../src/core/db.js';
import { BOSS } from '../../src/core/battle.js';
import { simulate } from './battle_sim.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const db = await loadDBNode(join(ROOT, 'data'));
const now = { lv: BOSS.tokeimori.lv, hp: db.sp('tokeimori').hpMul };
const OLD = { lv: 22, hp: 2.6 };
const LVS = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
const team = (lv, n) => ['perari', 'koroishi', 'nejiko', 'origarasu'].slice(0, n).map((s) => `${s}:${lv}`).join(',');
const curve = (cfg, n) => { BOSS.tokeimori.lv = cfg.lv; db.sp('tokeimori').hpMul = cfg.hp; return LVS.map((lv) => simulate({ a: team(lv, n), preset: 'tokeimori', n: 300, db }).winRate); };
const S = { 'before4': curve(OLD, 4), 'before3': curve(OLD, 3), 'after4': curve(now, 4), 'after3': curve(now, 3) };
const W = 640, H = 340, X0 = 50, Y0 = 20, PW = 560, PH = 260;
const px = (i) => X0 + (i / (LVS.length - 1)) * PW, py = (v) => Y0 + (1 - v) * PH;
const line = (a, col, dash) => `<polyline fill="none" stroke="${col}" stroke-width="3" ${dash ? 'stroke-dasharray="6 4"' : ''} points="${a.map((v, i) => `${px(i)},${py(v)}`).join(' ')}"/>`;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="sans-serif"><rect width="${W}" height="${H}" fill="#111"/>`;
for (const v of [0, 0.25, 0.5, 0.75, 1]) svg += `<line x1="${X0}" x2="${X0 + PW}" y1="${py(v)}" y2="${py(v)}" stroke="#333"/><text x="8" y="${py(v) + 4}" fill="#aaa" font-size="12">${v * 100}%</text>`;
svg += `<rect x="${X0}" y="${py(0.75)}" width="${PW}" height="${py(0.6) - py(0.75)}" fill="#2a6" opacity="0.25"/>`;
LVS.forEach((lv, i) => { svg += `<text x="${px(i) - 8}" y="${Y0 + PH + 18}" fill="#aaa" font-size="12">${lv}</text>`; });
svg += `<text x="${X0}" y="${H - 8}" fill="#ccc" font-size="12">仲間の Lv(横)/ トケイモリ勝率(縦)。緑の帯=目標 60〜75%。破線=前(Lv22 HP×2.6)、実線=今(Lv${now.lv} HP×${now.hp})。橙=4体、青=控えなし3体</text>`;
svg += line(S.before4, '#e8a33a', true) + line(S.before3, '#4a90e2', true) + line(S.after4, '#e8a33a') + line(S.after3, '#4a90e2') + '</svg>';
writeFileSync(join(ROOT, 'docs', 'balance', 'pt5_toke_curve.svg'), svg);
const f = (a) => a.map((v) => (v * 100).toFixed(0)).join(' ');
console.log('Lv      ', LVS.join(' '));
for (const [k, a] of Object.entries(S)) console.log(k.padEnd(8), f(a));
