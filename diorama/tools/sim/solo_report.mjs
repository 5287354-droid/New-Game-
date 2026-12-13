// 第3回: 「ひとりの戦い」(最初の1体 Lv5 vs つみき野の2体の群れ)と、ぬし戦の組(配合なし)を測る。
//   node tools/sim/solo_report.mjs [--n 400] [--json out.json]
import { writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDBNode } from '../../src/core/db.js';
import { simulate } from './battle_sim.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ST = ['nejiko', 'perari', 'inky'];
// 出現の表(tools/mapgen/gen.mjs)の2番目の区画: koroishi/watabou/perari、Lv 2〜3、2体の群れ
const SP2 = ['koroishi', 'watabou', 'perari'];
const LV2 = (() => { const l = JSON.parse(readFileSync(join(ROOT, 'data', 'areas', 'tsumiki.json'), 'utf8')).spawns[1].lv; return [...new Set(l)]; })(); // data の区画2の Lv(R3-L8)
export const PAIRS = [];
for (let i = 0; i < SP2.length; i++) for (let j = i; j < SP2.length; j++) for (const lv of LV2) PAIRS.push(`${SP2[i]}:${lv},${SP2[j]}:${lv}`);
// 1区画目(ネジコ/コロイシ/ペラリ)の2体
const SP1 = ['nejiko', 'koroishi', 'perari'];
export const PAIRS1 = [];
for (let i = 0; i < SP1.length; i++) for (let j = i; j < SP1.length; j++) for (const lv of [2, 3]) PAIRS1.push(`${SP1[i]}:${lv},${SP1[j]}:${lv}`);
// ぬし前: つみき野・森だけで手に入る魔物の3体(配合なし)
export const TEAMS = (st, d) => [
  { key: 'k', name: `カゲ ${st}`, preset: 'kageboushi', lvs: [14, 15, 16, 17], team: (L) => `${st}:${L},koroishi:${L},matchbo:${L - 1}` },
  { key: 't', name: `トケ ${st}`, preset: 'tokeimori', lvs: [20, 21, 22, 23], team: (L) => `${st}:${L},koroishi:${L},matchbo:${L - 1}` },
];
export const AUDIT_T = [
  { name: 'inky19,koroishi20,matchbo18', a: 'inky:19,koroishi:20,matchbo:18' },
  { name: 'perari19,tsumiking19,hotarubin19', a: 'perari:19,tsumiking:19,hotarubin:19' },
];
export async function measure(dir = join(ROOT, 'data'), n = 400) {
  const db = await loadDBNode(dir);
  const r = { solo: {}, boss: {}, audit: {} };
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  for (const st of ST) {
    const rs = [...PAIRS, ...PAIRS1].map((b) => simulate({ a: `${st}:5`, b, n, seed: 5, db }));
    const r2 = PAIRS.map((b) => simulate({ a: `${st}:5`, b, n, seed: 5, db }));
    const per = Object.fromEntries(PAIRS.map((b, i) => [b, r2[i].winRate]));
    r.solo[st] = { win: avg(r2.map((x) => x.winRate)), min: Math.min(...r2.map((x) => x.winRate)), turns: avg(r2.map((x) => x.avgTurns)), win1: avg(rs.slice(PAIRS.length).map((x) => x.winRate)), per };
  }
  for (const st of ST) for (const c of TEAMS(st)) {
    r.boss[c.key + '_' + st] = { name: c.name, lvs: c.lvs, res: c.lvs.map((L) => { const x = simulate({ a: c.team(L), preset: c.preset, n, seed: 3, db }); return { lv: L, win: x.winRate, turns: x.avgTurns }; }) };
  }
  for (const c of AUDIT_T) for (const p of ['tokeimori']) { const x = simulate({ a: c.a, preset: p, n, seed: 3, db }); r.audit[c.name] = { win: x.winRate, turns: x.avgTurns }; }
  return r;
}
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const a = process.argv.slice(2), n = a.includes('--n') ? +a[a.indexOf('--n') + 1] : 400;
  const r = await measure(join(ROOT, 'data'), n);
  const p = (x) => Math.round(x * 100) + '%';
  for (const st of ST) { const s = r.solo[st]; console.log(`ひとり ${st} Lv5 vs 2体(区画2): 平均 ${p(s.win)} 最低 ${p(s.min)} ターン ${s.turns.toFixed(1)} / 区画1の2体 ${p(s.win1)}`); }
  for (const [k, v] of Object.entries(r.boss)) console.log(v.name, v.res.map((x) => `Lv${x.lv}:${p(x.win)}(${x.turns.toFixed(0)}t)`).join(' '));
  for (const [k, v] of Object.entries(r.audit)) console.log('監査', k, p(v.win), v.turns.toFixed(1));
  if (a.includes('--json')) writeFileSync(a[a.indexOf('--json') + 1], JSON.stringify(r, null, 1));
}
// グラフと表: node tools/sim/solo_report.mjs --chart before.json after.json
if (isMain && process.argv.includes('--chart')) {
  const { bars } = await import('./starter_report.mjs');
  const { mkdirSync } = await import('node:fs');
  const a = process.argv, i = a.indexOf('--chart');
  const { readFileSync } = await import('node:fs');
  const B = JSON.parse(readFileSync(a[i + 1], 'utf8')), A = JSON.parse(readFileSync(a[i + 2], 'utf8'));
  const OUT = join(ROOT, 'docs', 'balance'); mkdirSync(OUT, { recursive: true });
  const NAME = { nejiko: 'ネジコ', perari: 'ペラリ', inky: 'インキー' };
  writeFileSync(join(OUT, 'solo_wild.svg'), bars({ title: 'ひとりの戦い: 最初の1体 Lv5 vs つみき野の2体の群れ(Lv2〜3)', sub: '帯 = 目標 40〜60%(どの1体も 35% 以上)。区画2の6通り×300戦の平均', groups: ST.map((s) => ({ label: NAME[s], sub: 'ひとり', values: [B.solo[s].win, A.solo[s].win] })), band: [0.4, 0.6] }));
  const g = [];
  for (const s of ST) for (const [k, kn, lvs] of [['k', 'カゲ', [13, 14]], ['t', 'トケ', [19, 20]]]) for (const L of lvs) g.push({ label: NAME[s], sub: `${kn} Lv${L}`, values: [B.boss[`${k}_${s}`].res.find((x) => x.lv === L).win, A.boss[`${k}_${s}`].res.find((x) => x.lv === L).win] });
  writeFileSync(join(OUT, 'solo_boss.svg'), bars({ title: 'ぬし戦: つみき野・森の魔物だけの3体(配合なし)の勝率', sub: '帯 = 目標 40〜55%付近(下の Lv で 40% 以上、上の Lv で 55% 以上)', groups: g, band: [0.4, 0.55], w: 1200 }));
  const p = (x) => Math.round(x * 100) + '%';
  const md = ['| 項目 | 調整前 | 調整後 |', '|---|---|---|'];
  for (const s of ST) md.push(`| ${NAME[s]} Lv5 ひとり vs 2体(区画2)平均/最低/ターン | ${p(B.solo[s].win)} / ${p(B.solo[s].min)} / ${B.solo[s].turns.toFixed(1)} | ${p(A.solo[s].win)} / ${p(A.solo[s].min)} / ${A.solo[s].turns.toFixed(1)} |`);
  for (const k of Object.keys(A.boss)) md.push(`| ${A.boss[k].name} Lv${A.boss[k].lvs.join('/')} | ${B.boss[k].res.map((x) => p(x.win)).join(' / ')} | ${A.boss[k].res.map((x) => p(x.win)).join(' / ')} |`);
  for (const k of Object.keys(A.audit)) md.push(`| 監査の組 ${k}(トケ) | ${p(B.audit[k].win)} | ${p(A.audit[k].win)} |`);
  writeFileSync(join(OUT, 'solo_tables.md'), md.join('\n') + '\n'); console.log(md.join('\n'));
}
