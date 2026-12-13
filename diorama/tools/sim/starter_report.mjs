// 最初の1体ごとの強さ(監査 H2 への答え)。実際にそのエリアまでに手に入る魔物だけで組んだ仲間で測る。
//   node tools/sim/starter_report.mjs [--runs 100] [--out file.json]            … 測って JSON
//   node tools/sim/starter_report.mjs --chart before.json after.json            … docs/balance/starter_*.svg と表(markdown)
// 測るもの:
//   1) 寄り道なしの通し(progress_sim。スカウトは遅め: つみき野の西と北東・森の中・塔の2階)を最初の1体ごとに
//   2) 監査官が使った組み合わせ(最初の1体ひとり / つみき野と森の魔物だけの3体・控えなし)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMany, dbNow, loadAreas } from './progress_sim.mjs';
import { simulate } from './battle_sim.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const STARTERS = ['nejiko', 'perari', 'inky'];
const NAME = { nejiko: 'ネジコ', perari: 'ペラリ', inky: 'インキー' };

// 監査 H2 の表と同じ「型」の戦い。出現 Lv は data/areas/*.json から読む(R3-L7: 手書きの古い Lv をやめた)
const AREAS = loadAreas();
const hiLv = (a, i) => AREAS[a].spawns[i].lv[1];
export const AUDIT_CASES = (st) => {
  const k2 = hiLv('tsumiki', 1), nw = AREAS.tsumiki.spawns[3].lv[0], fm = hiLv('forest', 1), fe = hiLv('forest', 2);
  return [
    { key: 'solo6', label: `${NAME[st]} Lv5 ひとり vs コロイシ Lv${k2} 2体(つみき野 区画2 の最大)`, a: `${st}:5`, b: `koroishi:${k2},koroishi:${k2}` },
    { key: 'solo8', label: `${NAME[st]} Lv7 ひとり vs コロイシ+ワタボウシ Lv${nw}(つみき野 北西の最小 Lv)`, a: `${st}:7`, b: `koroishi:${nw},watabou:${nw}` },
    { key: 'forest', label: `${NAME[st]}13+コロイシ13+マッチボウ12 vs 森の東の群れ 3体 Lv${fe}(ジャリヘビ・フェルトン・インキー)`, a: `${st}:13,koroishi:13,matchbo:12`, b: `jarihebi:${fe},felton:${fe},inky:${fe}` },
    { key: 'forest10', label: `同じ3体 vs 森の中の群れ 3体 Lv${fm}`, a: `${st}:13,koroishi:13,matchbo:12`, b: `jarihebi:${fm},felton:${fm},inky:${fm}` },
    { key: 'kage13', label: `同じ3体(控えなし)Lv13 vs カゲボウシ`, a: `${st}:13,koroishi:13,matchbo:12`, preset: 'kageboushi' },
    { key: 'kage15', label: `同じ3体(控えなし)Lv15 vs カゲボウシ`, a: `${st}:15,koroishi:15,matchbo:14`, preset: 'kageboushi' },
  ];
};

export function measure({ runs = 100 } = {}) {
  const out = {};
  for (const st of STARTERS) {
    const nob = runMany(dbNow, { runs, seed: 21, breedMode: false, bossN: 8, starter: st }).sum;
    const bre = runMany(dbNow, { runs, seed: 21, breedMode: true, bossN: 8, starter: st }).sum;
    const audit = Object.fromEntries(AUDIT_CASES(st).map((c) => [c.key, { label: c.label, ...pick(simulate({ a: c.a, b: c.b, preset: c.preset || null, n: 300, seed: 5, db: dbNow })) }]));
    out[st] = { nob: slim(nob), bre: slim(bre), audit };
  }
  return out;
}
const pick = (r) => ({ win: r.winRate, turns: r.avgTurns });
const slim = (s) => ({ lv: s.lv, turns: s.turns.avg, area: s.area, boss: s.boss, zone: s.zone, losses: s.losses, goldLost: s.goldLost, lossesBy: s.lossesBy });

// ---------- グラフ ----------
const C = { before: '#257de0', after: '#f47230', band: '#ebebeb', text: '#191919', sub: '#666666', grid: '#e2e2e2' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function bars({ title, sub, groups, band, w = 900, h = 380 }) {
  const L = 56, T = 70, W = w - L - 24, H = h - T - 74, Y = (v) => T + H - Math.min(1, v) * H;
  let b = '';
  for (let v = 0; v <= 1.0001; v += 0.25) b += `<line x1='${L}' x2='${L + W}' y1='${Y(v)}' y2='${Y(v)}' stroke='${C.grid}'/><text x='${L - 6}' y='${Y(v) + 4}' font-size='11' fill='${C.sub}' text-anchor='end'>${Math.round(v * 100)}%</text>`;
  if (band) b += `<rect x='${L}' y='${Y(band[1])}' width='${W}' height='${Y(band[0]) - Y(band[1])}' fill='${C.band}' opacity='0.8'/>`;
  const gw = W / groups.length, bw = Math.min(24, (gw - 12) / 2);
  groups.forEach((g, i) => {
    const cx = L + gw * i + gw / 2;
    g.values.forEach((v, j) => {
      const x = cx - bw - 1 + j * (bw + 2), y = Y(v), hh = T + H - y;
      b += `<path d='M${x},${T + H} V${y + Math.min(4, hh)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${T + H} Z' fill='${j ? C.after : C.before}'><title>${esc(g.label)} ${g.sub || ''} ${j ? '調整後' : '調整前'}: ${Math.round(v * 100)}%</title></path>`;
      b += `<text x='${x + bw / 2}' y='${y - 4}' font-size='10' fill='${C.text}' text-anchor='middle'>${Math.round(v * 100)}</text>`;
    });
    b += `<text x='${cx}' y='${T + H + 14}' font-size='11' fill='${C.text}' text-anchor='middle'>${esc(g.label)}</text>`;
    if (g.sub) b += `<text x='${cx}' y='${T + H + 28}' font-size='10' fill='${C.sub}' text-anchor='middle'>${esc(g.sub)}</text>`;
  });
  const lg = [['調整前', C.before], ['調整後', C.after], ...(band ? [['目標', C.band]] : [])];
  b += lg.map(([t, c], i) => `<rect x='${L + i * 150}' y='${h - 23}' width='14' height='10' rx='2' fill='${c}'/><text x='${L + i * 150 + 20}' y='${h - 14}' font-size='12' fill='${C.text}'>${t}</text>`).join('');
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}' font-family='Hiragino Sans, Noto Sans JP, sans-serif'><rect width='${w}' height='${h}' fill='#fff'/><text x='16' y='26' font-size='16' font-weight='700' fill='${C.text}'>${esc(title)}</text><text x='16' y='46' font-size='12' fill='${C.sub}'>${esc(sub)}</text>${b}</svg>\n`;
}

export function chart(before, after) {
  const OUT = join(ROOT, 'docs', 'balance');
  mkdirSync(OUT, { recursive: true });
  const g1 = [];
  for (const st of STARTERS) for (const [m, nm] of [['nob', '配合なし'], ['bre', '配合あり']]) for (const k of ['kageboushi', 'tokeimori']) g1.push({ label: `${NAME[st]}`, sub: `${k === 'kageboushi' ? 'カゲ' : 'トケ'}・${nm}`, values: [before[st][m].boss[k].win, after[st][m].boss[k].win] });
  writeFileSync(join(OUT, 'starter_boss.svg'), bars({ title: '最初の1体ごとの ぬし・ボスの勝率(寄り道なしの通し・スカウト遅め)', sub: '帯 = 配合なしの目標 55〜70%。配合ありの目標は 80% 以上', groups: g1, band: [0.55, 0.7], w: 1100 }));
  const g2 = [];
  for (const st of STARTERS) for (const a of ['tsumiki', 'forest', 'tower']) g2.push({ label: NAME[st], sub: { tsumiki: 'つみき野', forest: '森', tower: '塔' }[a], values: [1 - before[st].nob.area[a].loseRate, 1 - after[st].nob.area[a].loseRate] });
  writeFileSync(join(OUT, 'starter_wild.svg'), bars({ title: '最初の1体ごとの 野生戦の勝率(配合なし・道具なしの自動戦闘)', sub: '帯 = 目標 90% 以上', groups: g2, band: [0.9, 1.0] }));
  const g3 = [];
  for (const st of STARTERS) for (const k of ['solo6', 'solo8', 'forest', 'kage13', 'kage15']) g3.push({ label: NAME[st], sub: { solo6: 'Lv5 vs コロイシ2', solo8: 'Lv7 vs 北西', forest: '森の東3体', kage13: 'カゲ Lv13', kage15: 'カゲ Lv15' }[k], values: [before[st].audit[k].win, after[st].audit[k].win] });
  writeFileSync(join(OUT, 'starter_audit.svg'), bars({ title: '監査 H2 の組み合わせ(最初の1体ひとり / つみき野の魔物だけの3体・控えなし)', sub: 'battle_sim の自動戦闘 300 戦。H2 の表と同じ相手', groups: g3, w: 1200 }));
  // 表
  const p = (x) => `${Math.round(x * 100)}%`, f = (x) => x.toFixed(1);
  const md = ['| 最初の1体 | 項目 | 調整前 | 調整後 |', '|---|---|---|---|'];
  for (const st of STARTERS) {
    const B = before[st], A = after[st];
    md.push(`| ${NAME[st]} | Lv(つみき野後/カゲ前/トケ前・台の3体) | ${f(B.nob.lv.tsumiki.avg)} / ${f(B.nob.lv.kageboushi.avg)} / ${f(B.nob.lv.tokeimori.avg)} | ${f(A.nob.lv.tsumiki.avg)} / ${f(A.nob.lv.kageboushi.avg)} / ${f(A.nob.lv.tokeimori.avg)} |`);
    md.push(`| | 野生戦の負け(つみき野/森/塔) | ${['tsumiki', 'forest', 'tower'].map((a) => p(B.nob.area[a].loseRate)).join(' / ')} | ${['tsumiki', 'forest', 'tower'].map((a) => p(A.nob.area[a].loseRate)).join(' / ')} |`);
    md.push(`| | 野生戦の平均ターン | ${f(B.nob.turns)} | ${f(A.nob.turns)} |`);
    md.push(`| | カゲボウシ 配合なし / あり | ${p(B.nob.boss.kageboushi.win)} / ${p(B.bre.boss.kageboushi.win)} | ${p(A.nob.boss.kageboushi.win)} / ${p(A.bre.boss.kageboushi.win)}(${f(A.nob.boss.kageboushi.turns)} ターン) |`);
    md.push(`| | トケイモリ 配合なし / あり | ${p(B.nob.boss.tokeimori.win)} / ${p(B.bre.boss.tokeimori.win)} | ${p(A.nob.boss.tokeimori.win)} / ${p(A.bre.boss.tokeimori.win)}(${f(A.nob.boss.tokeimori.turns)} ターン) |`);
    md.push(`| | 通しで負ける回数・失うお金 | ${f(B.nob.losses)} 回・${Math.round(B.nob.goldLost)} | ${f(A.nob.losses)} 回・${Math.round(A.nob.goldLost)} |`);
    for (const k of Object.keys(A.audit)) md.push(`| | ${A.audit[k].label} | ${p(B.audit[k].win)} | ${p(A.audit[k].win)} |`);
  }
  writeFileSync(join(OUT, 'starter_tables.md'), md.join('\n') + '\n');
  return md.join('\n');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  if (args[0] === '--chart') console.log(chart(JSON.parse(readFileSync(args[1], 'utf8')), JSON.parse(readFileSync(args[2], 'utf8'))));
  else {
    const i = args.indexOf('--runs'), o = args.indexOf('--out');
    const r = measure({ runs: i >= 0 ? +args[i + 1] : 100 });
    if (o >= 0) writeFileSync(args[o + 1], JSON.stringify(r, null, 1)); else console.log(JSON.stringify(r, null, 1));
  }
}
