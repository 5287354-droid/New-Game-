// 「寄り道なし・塔ではスカウトしない」遊び手(2026-12 第2回、BALANCE.md)。
//   node tools/sim/notower_report.mjs --measure out.json [--data dir] [--runs 100]
//   node tools/sim/notower_report.mjs --chart before.json after.json
// 最初の1体 ×3 + つみき野・森のスカウトだけ(塔のスカウトなし)の通しで、カゲボウシ・トケイモリの勝率とターン数を測る。
// あわせて、総司令官の通しプレイ(e2e)で出た Lv の組を battle_sim で直接測る。
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDBNode } from '../../src/core/db.js';
import { runMany } from './progress_sim.mjs';
import { simulate } from './battle_sim.mjs';
import { bars } from './starter_report.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ST = ['nejiko', 'perari', 'inky'], NAME = { nejiko: 'ネジコ', perari: 'ペラリ', inky: 'インキー' };
const FIX = [
  { key: 'e2eK', label: 'カゲ e2e(15/14/14+控え11)', a: 'nejiko:15,perari:14,koroishi:14,inky:11', preset: 'kageboushi' },
  { key: 'e2eT', label: 'トケ e2e(18/18/20+控え15)', a: 'nejiko:18,perari:18,koroishi:20,inky:15', preset: 'tokeimori' },
  { key: 'e2eT20', label: 'トケ Lv20 三体+控え17', a: 'nejiko:20,perari:20,koroishi:20,inky:17', preset: 'tokeimori' },
];
export async function measure(dir, runs) {
  const db = await loadDBNode(dir);
  const out = { prog: {}, fix: {} };
  for (const ts of [false, true]) for (const st of ST) for (const bm of [false, true]) {
    const s = runMany(db, { runs, seed: 21, breedMode: bm, bossN: 8, starter: st, towerScout: ts }).sum;
    out.prog[`${ts ? 'avg' : 'notower'}_${st}_${bm ? 'bre' : 'nob'}`] = { kage: s.boss.kageboushi, toke: s.boss.tokeimori, lv: [s.lv.kageboushi.avg, s.lv.tokeimori.avg], lose: s.area ? Object.fromEntries(Object.entries(s.area).map(([k, v]) => [k, v.loseRate])) : {} };
  }
  for (const c of FIX) { const r = simulate({ a: c.a, preset: c.preset, n: 400, seed: 3, db }); out.fix[c.key] = { label: c.label, win: r.winRate, turns: r.avgTurns }; }
  return out;
}
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const a = process.argv.slice(2), at = (k) => a.indexOf(k);
  if (at('--measure') >= 0) {
    const dir = at('--data') >= 0 ? a[at('--data') + 1] : join(ROOT, 'data');
    writeFileSync(a[at('--measure') + 1], JSON.stringify(await measure(dir, at('--runs') >= 0 ? +a[at('--runs') + 1] : 100), null, 1));
  } else if (at('--chart') >= 0) {
    const B = JSON.parse(readFileSync(a[at('--chart') + 1], 'utf8')), A = JSON.parse(readFileSync(a[at('--chart') + 2], 'utf8'));
    const OUT = join(ROOT, 'docs', 'balance'); mkdirSync(OUT, { recursive: true });
    const g = [];
    for (const st of ST) for (const [m, nm] of [['nob', '配合なし'], ['bre', '配合あり']]) for (const [k, kn] of [['kage', 'カゲ'], ['toke', 'トケ']]) g.push({ label: NAME[st], sub: `${kn}・${nm}`, values: [B.prog[`notower_${st}_${m}`][k].win, A.prog[`notower_${st}_${m}`][k].win] });
    writeFileSync(join(OUT, 'notower_boss.svg'), bars({ title: '塔でスカウトしない遊び手の ぬし・ボス勝率(寄り道なし)', sub: '帯 = 配合なしの目標 50〜65%。配合ありは 80% 以上', groups: g, band: [0.5, 0.65], w: 1100 }));
    const g2 = [];
    for (const st of ST) for (const k of ['toke']) g2.push({ label: NAME[st], sub: '平均(塔スカウトあり)・配合あり', values: [B.prog[`avg_${st}_bre`].toke.win, A.prog[`avg_${st}_bre`].toke.win] });
    for (const c of FIX) g2.push({ label: c.key, sub: c.label.slice(0, 14), values: [B.fix[c.key].win, A.fix[c.key].win] });
    writeFileSync(join(OUT, 'notower_guard.svg'), bars({ title: '歯止め: 平均の仲間(配合あり)は 95% を超えない / e2e の Lv の組', sub: 'battle_sim 400 戦・通し 100 回', groups: g2, band: [0.5, 0.65], w: 1100 }));
    const p = (x) => `${Math.round(x * 100)}%`, f = (x) => x.toFixed(1);
    const md = ['| 仲間 | 項目 | 調整前 | 調整後 |', '|---|---|---|---|'];
    for (const pre of ['notower', 'avg']) for (const st of ST) for (const m of ['nob', 'bre']) {
      const b = B.prog[`${pre}_${st}_${m}`], x = A.prog[`${pre}_${st}_${m}`];
      md.push(`| ${pre === 'avg' ? '平均(塔でもスカウト)' : '塔スカウトなし'}・${NAME[st]}・${m === 'nob' ? '配合なし' : '配合あり'} | カゲ / トケ 勝率(ターン) | ${p(b.kage.win)}(${f(b.kage.turns)}) / ${p(b.toke.win)}(${f(b.toke.turns)}) | ${p(x.kage.win)}(${f(x.kage.turns)}) / ${p(x.toke.win)}(${f(x.toke.turns)}) |`);
    }
    for (const c of FIX) md.push(`| 固定の組 | ${c.label} | ${p(B.fix[c.key].win)}(${f(B.fix[c.key].turns)}) | ${p(A.fix[c.key].win)}(${f(A.fix[c.key].turns)}) |`);
    writeFileSync(join(OUT, 'notower_tables.md'), md.join('\n') + '\n'); console.log(md.join('\n'));
  }
}
