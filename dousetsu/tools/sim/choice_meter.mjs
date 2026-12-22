// 選択の測り器(FUN §0・§2.5・§1.8):選択の回数・最初の選択までの時間・最長の空き・同接の張りつきを、第1章の初配信と塔 1→30F で測る。
//   node tools/sim/choice_meter.mjs [--quick] [--json] [ch1|tower]        全部で 1 分以内。--quick は種を減らす(テスト用)
// 数えるもの:g.tel('choice') のうち、札が 2 枚以上のもの。ただし closing*(締めのあいさつ)は配信の終わりなので別に数える。時間は配信時計(分:秒)。
//   お題・ハプニングは運まかせなので、それを除いた「道や場所の選択」も並べて出す
//   空き     … 始まり → 選択 → … → 終わりの、となりどうしの間でいちばん長いもの
//   張りつき … 同接が上限の 97% 以上で、±1% 以内のまま動かない、いちばん長い時間(「97% 以上の合計」も出す)
// bot は、お題が出たら受ける・選択のシートは種で決めた番号・案内板は policy のとおりに選ぶ。落とし穴や敵は、よけられればよける。
import { makeGame, goAdjacent, goTo, fightBattle, follow } from '../test/bot.mjs';
import { setup5, openStream } from '../test/ch5bot.mjs';
import { MAPS, DIRS, DIRV } from '../../js/maps.js';
import { G } from '../../js/mapkit.js';
import { hook } from '../../js/chapters.js';
import { RNG } from '../../js/rng.js';

const args = process.argv.slice(2), quick = args.includes('--quick'), only = args.find(a => /^(ch1|tower)$/.test(a));
const mmss = s => (s == null || !isFinite(s) ? '-' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
const med = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

// 配信 1 本に測り器を付ける。startStream のあとで呼ぶ
function meter(g, seed) {
  const L0 = g.live, m = { L0, ev: [], stuck: 0, high: 0, run: 0, base: null, end: null }, rng = new RNG(seed * 31 + 7); m.rng = rng;
  const tel = g.tel.bind(g); g.tel = (k, d) => { if (k === 'choice' && g.live === L0) m.ev.push({ ...d }); tel(k, d); };
  const adv = L0.advance.bind(L0); L0.advance = sec => {   // 1 回に進む時間のあいだ、同接は一定
    if (L0.V >= 0.97 * L0.Vmax) { m.high += sec; if (m.base != null && Math.abs(L0.V - m.base) <= 0.01 * m.base) m.run += sec; else { m.base = L0.V; m.run = sec; } m.stuck = Math.max(m.stuck, m.run); } else { m.run = 0; m.base = null; }
    adv(sec);
  };
  const tick = g.tickFeed.bind(g); g.tickFeed = dt => { tick(dt); if (g.live === L0 && !g.battle && !g.fieldOdai) { const it = g.feed.items.find(i => i.kind === 'odai'); if (it) g.tapComment(it.id); } };
  g.pickSheet = s => { let i; do i = rng.int(s.options.length); while (s.options[i].ok === false); return i; };
  return m;
}
const talk = g => g.autoDialog(() => 0, s => (g.pickSheet ? g.pickSheet(s) : s.deflt));
const result = m => {
  const T = m.L0.clock, c = m.ev.filter(e => e.n >= 2 && !/^closing/.test(e.id)), at = [0, ...c.map(e => e.clock), T], by = {}; for (const e of m.ev) if (e.n >= 2) by[e.id] = (by[e.id] || 0) + 1;
  const own = c.filter(e => !/^(odai|happen)/.test(e.id)), at2 = [0, ...own.map(e => e.clock), T];   // お題とハプニングは運まかせ。道や場所の選択だけでも測る
  return { T, n: c.length, own: own.length, ownFirst: own.length ? own[0].clock : null, ownGap: Math.max(...at2.slice(1).map((x, i) => x - at2[i])), first: c.length ? c[0].clock : null, gap: Math.max(...at.slice(1).map((x, i) => x - at[i])), stuck: m.stuck, high: m.high, by };
};

// ---------- 第1章の初配信:撮れ高を順に → 東の出口のスライム → 森の入口 → 沢の小屋で締める(autoplay.test と同じ道) ----------
function ch1(style, seed) {
  const g = makeGame(seed); g.autoDialog(); g.save.flags.E02 = true; g.save.flags.E03 = true; g.startStream('hajimari:none'); const m = meter(g, seed); talk(g);
  const busy = () => { if (g.battle) fightBattle(g, { style }); talk(g); return !g.busy(); };
  for (const s of MAPS.hajimari.spots) {
    if (g.mode !== 'LIVE_FIELD') break; if (g.spotsGot().includes(s.id)) continue;
    if (s.mode === 'step') goTo(g, 'hajimari', s.x, s.y, busy, () => true); else if (goAdjacent(g, 'hajimari', s.x, s.y, busy, () => true)) { g.interact(); busy(); } talk(g);
  }
  for (const x of [3, 12]) { goTo(g, 'uramori', x, 24, busy, () => true); talk(g); }
  const hut = MAPS.uramori.safehouses[0]; for (let k = 0; k < 3 && g.mode === 'LIVE_FIELD'; k++) if (goAdjacent(g, 'uramori', hut.x, hut.y, busy, () => true)) { g.interact(); talk(g); }
  if (g.mode !== 'BREAK') return { err: `小屋に着かない(${g.mode})` };
  g.closeScreen(); g.closeMenu(true); talk(g); return result(m);
}

// ---------- 塔 1→30F ----------
// policy: main いつも本階段 / side 寄り道があれば入る / mix 半々
// いまの地図の中の最短経路(動く歩道に押された先まで数える)。goal が無いときは、near にいちばん近い、行けるマスまで
function route(g, goal, { fight = false, near = null } = {}) {
  const M = g.M(), p = g.save.pos, W = M.w, s0 = p.x + p.y * W, prev = new Map([[s0, null]]), q = [s0]; let best = s0, bd = 1e9;
  const back = k => { const o = []; while (prev.get(k)) { const [a, d] = prev.get(k); o.push(d); k = a; } return o.reverse(); };
  for (let h = 0; h < q.length; h++) {
    const k = q[h], x = k % W, y = (k - x) / W; if (near) { const d = Math.abs(x - near.x) + Math.abs(y - near.y); if (d < bd) { bd = d; best = k; } }
    for (const d of DIRS) {
      let nx = x + DIRV[d][0], ny = y + DIRV[d][1]; const sym = g.symbolAt(M.id, nx, ny); if (sym ? !fight : g.isBlocked(M, nx, ny)) continue; if (M.warps[nx + ',' + ny]) continue;
      const pu = hook(g.cur(), 'push', g, M, nx, ny); if (pu) [nx, ny] = pu; const k2 = nx + ny * W; if (prev.has(k2)) continue; prev.set(k2, [k, d]);
      const hit = goal(M.id, nx, ny); if (hit) return back(k2); if (M.gt(nx, ny) !== G.STAIRUP && M.gt(nx, ny) !== G.PIT) q.push(k2);
    }
  }
  return near ? back(best) : null;
}
function tower(policy, seed) {
  const g = setup5(seed, { sub: 3050, luna: false }); g.save.flags.E75 = true; g.save.ch5.song.unlocked = 1; openStream(g, 'tou:yoi'); const L0 = g.live, m = meter(g, seed);
  const busy = () => { if (g.battle) { g.healAll(); fightBattle(g, { style: 'normal' }); } talk(g); if (g.screen && g.screen.neochi) g.closeScreen(); g.healAll(); return !g.busy(); };
  const pickCard = () => {   // 案内板(いまの list でも、これからの board でも)
    const s = g.screen, cs = s.cards || s.rows, side = cs.findIndex((c, i) => i > 0 && c.ok !== false && !/非常階段/.test(c.t)); if (cs[0].t === undefined) return;
    const f = g._tower.floor, i = side > 0 && g.__sided !== f && (policy === 'side' || (policy === 'mix' && m.rng.next() < 0.5)) ? side : 0; if (i) g.__sided = f; if (s.cards) g.boardPick(i); else cs[i].cb(); talk(g);
  };
  const board = () => g.screen && (g.screen.type === 'board' || /案内板/.test(g.screen.title || ''));
  let guard = 0, floors = 0, boards = 0, hops = 0;
  while (g.live === L0 && g._tower && g._tower.floor < 30 && guard++ < 4000) {
    if (board()) { boards++; const f = g._tower.floor; pickCard(); if (g._tower && g._tower.floor > f) floors++; continue; }
    busy(); if (board()) continue; if (g.mode !== 'LIVE_FIELD') break;
    const M = g.M(), side = M.id === 'tou_side', goal = (id, x, y) => id === M.id && (side ? M.exit.some(c => c.x === x && c.y === y) : M.gt(x, y) === G.STAIRUP && !(M.fake && M.fake.x === x && M.fake.y === y));
    if (side && !g.__did) { g.__did = 1; for (const s of [...M.symbols.map(q => ({ ...q, sym: 1 })), ...M.spots, ...Object.values(M.things)]) { if (g.mode !== 'LIVE_FIELD' || g.save.pos.map !== 'tou_side') break; if (s.mode === 'step') goTo(g, 'tou_side', s.x, s.y, busy, () => true); else if (goAdjacent(g, 'tou_side', s.x, s.y, busy, () => true)) { g.interact(); busy(); if (g.screen) g.closeScreen(); } } continue; }
    if (!side) g.__did = 0;
    const p = g.save.pos;   // 階段の上に立っているとき(寄り道から戻った・板を閉じた)は、いったん降りる
    const path = route(g, goal) || route(g, goal, { fight: true });
    if (path && path.length) { const h = follow(g, path, () => (board() ? false : busy())); if (h === false) hops++; continue; }
    // 道がまだ開いていない(25F の針など):上り階段にいちばん近い所まで行って、うろつきながら待つ
    hops++; const to = route(g, () => false, { near: M.up || p }); if (to.length > 1) { follow(g, to, () => (board() ? false : busy())); continue; }
    for (let k = 0; k < 8 && g.canAct() && g.M() === M; k++) { const ds = DIRS.filter(d => { const x = g.save.pos.x + DIRV[d][0], y = g.save.pos.y + DIRV[d][1]; return !g.isBlocked(M, x, y) && !g.symbolAt(M.id, x, y); }); if (!ds.length) break; g.__tick(0.4); g.tickFeed(0.4); g.walk(ds[m.rng.int(ds.length)]); }
  }
  if (!g._tower || g._tower.floor < 30) return { err: `種 ${seed}:30F に着かない(${g._tower ? `${g._tower.floor}F ${JSON.stringify(g.save.pos)}` : g.mode})` };
  return { ...result(m), zz: L0.sleep, falls: g._tower.falls || 0, boards, f1: m.ev.filter(e => e.id === 'board' && e.n < 2).length };
}

function report(name, rows) {
  const ok = rows.filter(r => !r.err), M = k => med(ok.map(r => r[k])), by = {}; for (const r of ok) for (const [k, v] of Object.entries(r.by)) by[k] = (by[k] || 0) + v;
  const o = { name, runs: ok.length, err: rows.filter(r => r.err).map(r => r.err), min: M('T'), n: M('n'), own: M('own'), ownFirst: M('ownFirst'), ownGap: M('ownGap'), first: M('first'), gap: M('gap'), gapMax: Math.max(...ok.map(r => r.gap)), stuck: M('stuck'), high: M('high'), by };
  if (!ok.length) { console.log(name + ' 全部失敗: ' + o.err.join(' / ')); return o; }
  if (!args.includes('--json')) {
    console.log(`${name}(${o.runs} 本):長さ ${mmss(o.min)}  選択 ${o.n} 回(${Math.min(...ok.map(r => r.n))}〜${Math.max(...ok.map(r => r.n))}、1 分に ${(o.n / (o.min / 60)).toFixed(2)})  最初 ${mmss(o.first)}  最長の空き ${mmss(o.gap)}(最大 ${mmss(o.gapMax)})  張りつき ${mmss(o.stuck)}(97% 以上の合計 ${mmss(o.high)})`);
    console.log(`   うち、お題とハプニングを除いた選択 ${o.own} 回  最初 ${mmss(o.ownFirst)}  最長の空き ${mmss(o.ownGap)}`);
    if (ok[0].boards != null) console.log(`   案内板 ${M('boards')} 回・うち札 1 枚 ${(100 * ok.reduce((a, r) => a + r.f1, 0) / ok.reduce((a, r) => a + r.boards, 0)).toFixed(0)}%  30F で眠気 ${M('zz').toFixed(0)}  寝落ちした率 ${(100 * ok.filter(r => r.falls).length / ok.length).toFixed(0)}%`);
    console.log('   内訳(1 本あたり): ' + (Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / ok.length).toFixed(1)}`).join('  ') || 'なし')); if (o.err.length) console.log('   失敗: ' + o.err.join(' / '));
  }
  return o;
}
const seeds = k => Array.from({ length: quick ? 1 : k }, (_, i) => i + 1), out = [], run = (f, a, k) => seeds(k).map(s => f(a, s)), t0 = Date.now();
if (only !== 'tower') for (const st of ['normal', 'good', 'lazy', 'noodai']) out.push(report(`第1章 初配信 ${st}`, run(ch1, st, 10)));
if (only !== 'ch1') for (const [p, nm] of [['main', 'いつも本階段'], ['side', 'いつも寄り道'], ['mix', '半々']]) out.push(report(`塔 1→30F ${nm}`, run(tower, p, 8)));
if (args.includes('--json')) console.log(JSON.stringify(out));
const bad = out.reduce((a, o) => a + o.err.length, 0); console.log(`${bad ? 'NG ' + bad : 'OK'} choice_meter(${out.reduce((a, o) => a + o.runs, 0)} 本・${((Date.now() - t0) / 1000).toFixed(0)} 秒)`); process.exit(bad ? 1 : 0);
