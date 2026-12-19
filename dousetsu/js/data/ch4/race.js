// 第4章の同時攻略(シェアと陣取り。CH4 §2)。DOM を知らない純粋な関数。状態 r は配信ごとに作り、保存しない(BREAK のときだけ stream.race へ)。
//   r = { sigma, sigma0, kira(キラ歩), jin{ id:'yu'|'kira'|'mirage' }, d{ id:キラが着く歩 }, c{ id:仕掛けの遅れ }, order[本道の陣をキラが通る順], kind{ id:'main'|'side' },
//         mirage[蜃気楼の陣の id], detour(妨害の遠回り), gates{ L1..L3 }, sabo, seenSabo, backN, stSteps, stGain{ 嵐の番号:ぶん }, path[[x,y]…](キラの道順), LK }
import { P } from '../../params.js';
import { RNG, hashStr } from '../../rng.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = () => P.race;
export const mSigma = s => R().mK[0] + R().mK[1] * s;
export const sigma0Of = sv => { const l = (sv.ch4 && sv.ch4.race && sv.ch4.race.lastSigma); return typeof l === 'number' ? clamp((l + R().s0) / 2, R().min, R().max) : R().s0; };
// M.race = { jin:[{id,kind,x,y,cand?}], order:[本道の陣の id(キラの順)], d:{id:歩}, c:{id:遅れ}, path:[[x,y]…], LK }(地図を作るときに計算)
export function raceInit(g, M) {
  const sv = g.save, D = M.race, s0 = sigma0Of(sv);
  const rng = new RNG(hashStr(`${sv.seed}:${sv.streams ? sv.streams.count : 0}:mirage`) || 1);
  const cands = D.jin.filter(j => j.cand).map(j => j.id), mir = [];
  while (mir.length < 2 && cands.length) mir.push(cands.splice(rng.int(cands.length), 1)[0]);
  const kind = {}; for (const j of D.jin) kind[j.id] = j.kind;
  const c = {}; { let acc = 0; for (const id of D.order) { acc += D.c[id] || 0; c[id] = acc; } }   // 仕掛けのある部屋の遅れは、そこから先のキラ歩に積もる
  return { sigma: s0, sigma0: s0, kira: 0, jin: {}, d: { ...D.d }, c, order: [...D.order], kind, mirage: mir.sort(), detour: 0, gates: {}, sabo: 0, seenSabo: false, backN: 0,
    stSteps: 0, stGain: {}, clash: 0, yielded: 0, wins: 0, bridge: 0, LK: D.LK, path: D.path, passed: {}, lastNear: null };
}
const move = (r, dv) => { const o = r.sigma; r.sigma = clamp(r.sigma + dv, R().min, R().max); return r.sigma - o; };
export const sigmaOf = r => r.sigma;
const arrive = (r, id) => r.d[id] + (r.c[id] || 0) + r.detour;
// キラ歩を進める。steps = ユウの歩数、battles = ユウの戦闘の回数(1 回 +8)。着いた陣を返す(ユウが先に取っていれば素通り)。砂嵐のあいだは呼ぶ側が steps=0 にする
export function kiraAdvance(r, steps, battles = 0) {
  r.kira += Math.max(0, steps) + Math.max(0, battles) * R().battleSteps; const ev = [];
  for (const id of r.order) {
    if (r.kira < arrive(r, id)) continue;
    if (r.jin[id]) { if (!r.passed[id]) { r.passed[id] = 1; ev.push({ type: 'pass', id, by: r.jin[id] }); } continue; }
    const c = claim(r, id, 'kira'); ev.push({ type: 'kira', id, delta: c.delta });
  }
  return ev;
}
// 陣を取る。取られていれば null。蜃気楼の陣は何も起きない(踏むと消える)
export function claim(r, id, who) {
  if (r.jin[id]) return null;
  if (r.mirage.includes(id)) { r.jin[id] = 'mirage'; return { id, who, mirage: true, delta: 0 }; }
  r.jin[id] = who; const k = r.kind[id];
  const dv = k === 'main' ? (who === 'yu' ? R().main : R().mainLost) : (who === 'yu' ? R().side : 0);
  return { id, who, kind: k, delta: move(r, dv) };
}
// ユウが本道の陣に着いた。キラ歩の差が clashGap 以内なら鉢合わせ(まだ取られていないとき)
export function clashCheck(r, id, yuSteps) {
  void yuSteps;
  if (r.kind[id] !== 'main' || r.jin[id] || r.mirage.includes(id)) return false;
  return Math.abs(r.kira - arrive(r, id)) <= R().clashGap;
}
// 鉢合わせの結果:'yield' 譲る(陣はキラのもの。σ そのまま。評判 +3 など)/ 'win' 競り勝つ(ユウが取る。σ +0.08 を足し、陣は取った扱い)/ 'lose'
export function clashResolve(r, id, how) {
  r.clash++;
  if (how === 'yield') { r.jin[id] = 'kira'; r.yielded++; return { delta: 0, yielded: true }; }
  r.jin[id] = 'yu'; r.wins++; return { delta: move(r, R().clash), won: true };
}
// 妨害のレバー(L1〜L3)。キラの道が +detour 歩ぶん遠くなる。devs = { cam360, delay }。映ると σ −0.05・炎上度 B +8
export function saboPull(r, lever, rng, devs = {}) {
  if (r.gates[lever]) return null; r.gates[lever] = 1; r.detour += R().sabo.detour; r.sabo++;
  let p = devs.cam360 ? R().sabo.seen360 : R().sabo.seen; if (devs.delay) p *= 0.6; if (devs.shade) p = Math.max(0, p - 0.3);
  const seen = rng.next() < p; let delta = 0; if (seen) { r.seenSabo = true; delta = move(r, R().sabo.sigma); }
  return { seen, delta, B: seen ? R().sabo.B : 0 };
}
// 砂嵐:配信時計 clockSec(秒)。every 秒ごとに dur 秒。始まる warn 秒前から warn=true。k = 何回目の嵐か(0 始まり)
export function stormAt(clockSec) {
  const S = R().storm, m = clockSec % S.every, start = S.every - S.dur, k = Math.floor(clockSec / S.every);
  return { on: m >= start, warn: m >= start - S.warn && m < start, k, left: m >= start ? S.every - m : 0, until: m >= start ? 0 : start - m };
}
// 砂嵐の中で歩く:10 歩ごとに +0.01(1 回の嵐で最大 +0.03)
export function stormMove(r, k) {
  const S = R().storm; r.stSteps++; if (r.stSteps % 10) return 0;
  const got = r.stGain[k] || 0; if (got >= S.sigmaMax - 1e-9) return 0;
  r.stGain[k] = got + S.sigma; return move(r, S.sigma);
}
// 何もしないと 1 分ごとに σ0 へ 0.01 戻る(大手の引力)
export function backPull(r, clockSec) {
  const n = Math.floor(clockSec / 60); let d = 0;
  while (r.backN < n) { r.backN++; const to = r.sigma0 - r.sigma; if (Math.abs(to) > 1e-9) d += move(r, Math.sign(to) * Math.min(R().back, Math.abs(to))); }
  return d;
}
export const kiraCell = r => r.path[Math.min(r.path.length - 1, Math.floor(r.kira))] || null;
export const kiraRoom = (r, rooms) => { const c = kiraCell(r); if (!c) return null; return (rooms || []).find(q => c[0] >= q.x && c[0] < q.x + q.w && c[1] >= q.y && c[1] < q.y + q.h) || null; };
