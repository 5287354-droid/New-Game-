// コラボ配信者(仲間 8 人。EXPANSION §3):出る 3 人+控え 2 人+お留守番・ファン流入・ペアの仲・加入・仲間専用装備。DOM を知らない。
// 保存: sv.party[].on / .bench(どちらでもなければ「お留守番」)、sv.pair{ "a+b": 0〜100 }、sv.crew{ joined, talks, innTalk, granted, streams }。
import { P, EQUIP, statsFor } from './params.js';
import { CREW, CREW_EQUIP, PAIRS, PAIR_TALKS, INN_TALKS, JOIN_TEXT, CAT_JP, pairKey } from './data/crew.js';
import { hashStr } from './rng.js';
import { affinity, joinedIds, nameOf as regName } from './listeners.js';

export { CREW, PAIRS, pairKey };
const C = new Proxy({}, { get: (_, k) => P.crew[k] });
const EMPTY = () => ({ w: null, a: null, x: null });

export const crewName = (id, sv) => (id === 'yu' ? (sv && sv.name) || 'ユウ' : (CREW[id] || {}).name || (id === 'pico' ? 'ピコ' : id));
export const crewColor = id => (CREW[id] || {}).color || '#aaa';
export const member = (sv, id) => (sv.party || []).find(p => p.id === id) || null;
export const hasCrew = (sv, id) => !!member(sv, id);
export const onIds = sv => (sv.party || []).filter(p => p.on).map(p => p.id);
export const benchIds = sv => (sv.party || []).filter(p => p.bench && !p.on).map(p => p.id);
export const restIds = sv => (sv.party || []).filter(p => !p.on && !p.bench).map(p => p.id);

// ---- 保存の形(古いセーブも新しいセーブも、何度かけても同じ) ----
export function ensureCrew(sv) {
  if (!sv.crew || typeof sv.crew !== 'object') sv.crew = {};
  const c = sv.crew; for (const k of ['joined', 'talks', 'innTalk', 'granted', 'streams']) if (!c[k] || typeof c[k] !== 'object') c[k] = {};
  sv.pair = sv.pair && typeof sv.pair === 'object' ? sv.pair : {};
  normalizeParty(sv); return c;
}
// 出る 3 人(ユウは必ず)・控え 2 人・残りはお留守番。数があふれたら控え → お留守番へ送る
export function normalizeParty(sv) {
  const ps = sv.party || (sv.party = []);
  for (const p of ps) { if (!p.equip) p.equip = EMPTY(); if (p.bench == null) p.bench = false; if (p.on && p.bench) p.bench = false; }
  const yu = ps.find(p => p.id === 'yu'); if (yu) { yu.on = true; yu.bench = false; }
  let on = 0, bn = 0;
  for (const p of ps) {
    if (p.on) { on++; if (on > C.maxOn) { p.on = false; p.bench = true; } }
  }
  for (const p of ps) if (p.bench && !p.on) { bn++; if (bn > C.maxBench) p.bench = false; }
  return ps;
}
// 並び順を [出る…, 控え…, お留守番…] にそろえる(戦闘の味方の並びはこの順)
export function sortParty(sv) {
  const rank = p => (p.id === 'yu' ? -1 : p.on ? 0 : p.bench ? 1 : 2);
  const idx = new Map(sv.party.map((p, i) => [p, i])); sv.party.sort((a, b) => rank(a) - rank(b) || idx.get(a) - idx.get(b));
}
// 出演の枠:on = [ユウ, 枠 2, 枠 3](空き=null)、bench = [枠 1, 枠 2]
export function slotsOf(sv) {
  const on = onIds(sv), bn = benchIds(sv);
  return { on: [on[0] || null, on[1] || null, on[2] || null], bench: [bn[0] || null, bn[1] || null], rest: restIds(sv) };
}
// 顔 id を枠(group:'on'|'bench'|'rest', i)に置く。置き先に人がいれば、元の場所と入れかえる。ユウと「出る」1 枠目は動かせない
export function placeCrew(sv, id, group, i = 0) {
  if (!member(sv, id) || id === 'yu') return false;
  if (group === 'on' && i === 0) return false;
  const s = slotsOf(sv); const from = s.on.includes(id) ? ['on', s.on.indexOf(id)] : s.bench.includes(id) ? ['bench', s.bench.indexOf(id)] : ['rest', -1];
  const to = group === 'rest' ? ['rest', -1] : [group, i];
  if (from[0] === to[0] && from[1] === to[1]) return true;
  const occ = to[0] === 'rest' ? null : s[to[0]][to[1]];
  if (occ === 'yu') return false;
  if (to[0] !== 'rest') s[to[0]][to[1]] = id; if (from[0] !== 'rest') s[from[0]][from[1]] = occ;
  const inOn = x => s.on.includes(x), inBn = x => s.bench.includes(x);
  for (const p of sv.party) { if (p.id === 'yu') { p.on = true; p.bench = false; continue; } p.on = inOn(p.id); p.bench = !p.on && inBn(p.id); }
  sortParty(sv); return true;
}

// ---- ファン流入(§3.3):出る人は 1、控えは半分。コメントの種類・お題の重みに混ぜる ----
export function fanShare(sv, ids) {
  const out = {}; const on = ids ? ids.on : onIds(sv), bn = ids ? ids.bench : benchIds(sv);
  for (const id of on) out[id] = 1; for (const id of bn) out[id] = C.benchFan; return out;
}
// 種類ごとの倍率(混ぜた平均)。ユウ・ピコは基準(1 倍)なので、2 人だけのときは 1 のまま
export function fanKindMul(share) {
  const tot = Object.values(share).reduce((a, b) => a + b, 0), m = {};
  if (!tot) return { ouen: 1, zatsu: 1, shiji: 1, arashi: 1, neta: 1 };
  for (const k of ['ouen', 'zatsu', 'shiji', 'arashi', 'neta']) { let x = 0; for (const [id, w] of Object.entries(share)) { const mk = (((CREW[id] || {}).fan || {}).kind || {})[k]; x += w * (mk === undefined ? 1 : mk); } m[k] = x / tot; }
  return m;
}
// お題の cat ごとの倍率:出る人が持つ cat は ×1.5、控えは ×1.25
export function fanCatMul(share) {
  const m = {};
  for (const [id, w] of Object.entries(share)) for (const c of ((CREW[id] || {}).fan || {}).cats || []) m[c] = Math.max(m[c] || 1, 1 + 0.5 * Math.min(1, w));
  return m;
}
// 流れが変わる 5 秒:現在の混ぜぐあいを目標へ寄せる(Feed が毎 tick 呼ぶ)
export function fanStep(cur, target, dt) {
  const k = Math.min(1, dt / C.fanSec), out = {}; const keys = new Set([...Object.keys(cur || {}), ...Object.keys(target || {})]);
  for (const id of keys) { const a = (cur || {})[id] || 0, b = (target || {})[id] || 0, v = a + (b - a) * k; if (v > 0.001 || b > 0) out[id] = v; }
  return out;
}
export function fanPick(mix, r) {
  const ids = Object.keys(mix); const tot = ids.reduce((a, id) => a + mix[id], 0); if (!tot) return null;
  let x = r * tot; for (const id of ids) { x -= mix[id]; if (x < 0) return id; } return ids[ids.length - 1];
}
// 出演タブの 1 行「この 3 人で増えるお題の傾向」
export function tendencyText(sv) {
  const cm = fanCatMul(fanShare(sv)); const names = []; for (const c of Object.keys(cm)) { const n = CAT_JP[c]; if (n && !names.includes(n)) names.push(n); }
  return names.length ? `${names.join('・')} が増えます` : 'ふだんどおりのお題です';
}

// ---- ペアの仲(0〜100) ----
export const pairVal = (sv, a, b) => ((sv.pair || {})[pairKey(a, b)]) || 0;
export function pairAdd(sv, a, b, d) { sv.pair = sv.pair || {}; const k = pairKey(a, b); sv.pair[k] = Math.max(0, Math.min(100, (sv.pair[k] || 0) + d)); return sv.pair[k]; }
export const pairUsable = (sv, key) => { const d = PAIRS[key]; return !!d && !d.slot && (!d.needFlag || !!(sv.flags && sv.flags[d.needFlag])) && d.ids.every(i => hasCrew(sv, i)) && (!d.ch || ((sv.chapters && sv.chapters.unlocked) || 1) >= d.ch); };
// 仲 30 以上で連携技が使えるペア(sv 全体。出ている 3 人の中のものは pairsAmong)
export function pairsAmong(sv, ids) {
  const out = []; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const k = pairKey(ids[i], ids[j]); if (pairUsable(sv, k) && pairVal(sv, ids[i], ids[j]) >= C.pair.use) out.push(k); }
  return out;
}
// 出演タブの「ペアの線」:出る 3 人のうち仲 30 以上
export const pairLines = sv => pairsAmong(sv, onIds(sv));
// 戦闘のおわり(勝ち):同じ戦闘に出ていた 2 人の仲 +1
export function pairWin(sv, ids) { const done = []; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const k = pairKey(ids[i], ids[j]); if (PAIRS[k] && !PAIRS[k].slot && (!PAIRS[k].needFlag || sv.flags[PAIRS[k].needFlag])) { pairAdd(sv, ids[i], ids[j], C.pair.win); done.push(k); } } return done; }

// ---- 加入 ----
const NEW_BOND = { chip: 10, luna: 10, gard: 10 };
export function joinCrew(g, id, { quiet = false } = {}) {
  const sv = g.save; if (!CREW[id] || hasCrew(sv, id)) return false;
  ensureCrew(sv);
  sv.party.push({ id, hp: null, mp: null, equip: EMPTY(), on: false, bench: false });
  const on = onIds(sv).length, bn = benchIds(sv).length;
  const p = member(sv, id); if (on < C.maxOn) p.on = true; else if (bn < C.maxBench) p.bench = true;
  sortParty(sv); sv.crew.joined[id] = sv.streams ? sv.streams.count : 0;
  if (sv.bond[id] == null) sv.bond[id] = NEW_BOND[id] || 10;
  for (const [k, v] of Object.entries(C.pair.start)) if (sv.pair[k] == null) sv.pair[k] = v;
  if (sv.pair[pairKey('yu', id)] == null && PAIRS[pairKey('yu', id)]) sv.pair[pairKey('yu', id)] = 10;
  g.initParty(false); if (p.hp == null) g.healAll();
  grantGear(g, true);
  if (!quiet) { g.toast(`${crewName(id, sv)}が 仲間に加わった`); g.sfx('up'); }
  g.emit('crew', { id, joined: true });
  return true;
}
// 加入の場面:ちょうどよい場所(宿)でだけ出す。出したら true。会話が終わるたびに呼ばれる
export function checkCrewJoins(g) {
  const sv = g.save; if (!sv || g.dlg || g.screen || g.live || g.battle || g.mode !== 'OFF') return false;
  const map = sv.pos.map, inInn = map === 'inn' || map === 'kinn' || map === 'ginn' || map === 'sinn' || map === 'yinn';
  const cleared = (sv.chapters && sv.chapters.cleared) || [];
  const scene = id => {
    const lines = JOIN_TEXT[id].map(([who, t]) => ({ who, t }));
    g.say(lines, () => { sv.flags['crew.' + id] = true; joinCrew(g, id); g.persist(1); });   // 旗は加入と同時に(先に立てると、会話の途中で保存されたとき二度と入らない)
    return true;
  };
  if (inInn && cleared.includes(1) && !hasCrew(sv, 'chip') && !sv.flags['crew.chip']) return scene('chip');                                   // 第1章の終わりの宿(ボス戦には出ない)
  if (map === 'kinn' && g.unlockedCh() >= 2 && sv.flags.E29 && !hasCrew(sv, 'luna') && !sv.flags['crew.luna']) return scene('luna');           // 第2章の宿場(中ボスのあとの夜)
  return false;
}

// ---- お留守番のサブ配信(§3.1 変更 3):精算で 祈り銭 50 × 絆 / 10 銭、まれに常連の親密度 ----
export function rusuSettle(g, res) {
  const sv = g.save, out = []; ensureCrew(sv);
  for (const id of restIds(sv)) {
    const bond = sv.bond[id] || 0, coins = Math.floor(C.rusu.per * bond / C.rusu.div);
    sv.coins += coins; const row = { id, coins, letter: null };
    const joined = joinedIds(sv).filter(x => x !== 'nanashi');
    if (joined.length && hashStr(`${sv.seed}:${sv.streams.count}:rusu:${id}`) % 1000 < C.rusu.letterP * 1000) {
      const r = joined[hashStr(`${sv.seed}:${sv.streams.count}:rusuR:${id}`) % joined.length];
      if (affinity(g, r, C.rusu.letterI, 'story')) row.letter = r;
    }
    out.push(row);
  }
  res.rusu = out; return out;
}
// 配信 1 回ごとに、出ていた仲間を数える(「仲間を出すほど、その仲間の常連が育つ」の土台)
export function countStreams(g) { const sv = g.save; ensureCrew(sv); for (const id of onIds(sv)) sv.crew.streams[id] = (sv.crew.streams[id] || 0) + 1; }

// ---- 仲間専用の装備(§3.7) ----
const grantOk = (sv, e) => {
  const gr = e.grant || {};
  switch (gr.kind) {
    case 'join': return hasCrew(sv, gr.who);
    case 'bond': return hasCrew(sv, gr.who) && (sv.bond[gr.who] || 0) >= gr.n;
    case 'pair': return pairVal(sv, ...gr.key.split('+')) >= gr.n;
    case 'flag': return !!(sv.flags && sv.flags[gr.flag]);
    case 'chapter': return ((sv.chapters && sv.chapters.cleared) || []).includes(gr.n);
    default: return false;
  }
};
export function grantGear(g, quiet = false) {
  const sv = g.save; ensureCrew(sv); const got = [];
  for (const [id, e] of Object.entries(CREW_EQUIP)) {
    if (sv.crew.granted[id] || !EQUIP[id] || !grantOk(sv, e)) continue;
    sv.crew.granted[id] = true; sv.gear = sv.gear || {}; sv.gear[id] = Math.max(1, sv.gear[id] || 0); got.push(id);
    if (!quiet) g.toast(`「${e.name}」を 手に入れた(${crewName(e.who, sv)}専用)`);
  }
  return got;
}
export const canWear = (e, pid) => !e || !e.who || e.who === pid;
// 装備の特別な効果(出ている人の合計)
export function gearFx(sv, ids, key) { let s = 0; for (const id of ids) { const m = member(sv, id); if (!m) continue; for (const k of ['w', 'a', 'x']) { const e = EQUIP[(m.equip || {})[k]]; if (e && e[key]) s += e[key]; } } return s; }

// ---- 宿の会話(§3.5:ペア会話・ルナとチップの宿の会話) ----
export function innTalkRows(g, back) {
  const sv = g.save; ensureCrew(sv); const rows = [];
  for (const id of ['chip', 'luna']) {
    const t = INN_TALKS[id]; if (!t || !hasCrew(sv, id) || sv.flags[t.id]) continue;
    rows.push({ t: `${crewName(id, sv)}と 話す`, s: '絆が深まる', cb: () => { sv.flags[t.id] = true; g.ask(t.q, t.opts.map(o => ({ t: o[0], cb: () => g.say([{ who: crewName(id, sv), t: o[2].replace(/^[^「]*「|」$/g, '') }], () => { g.bondUp(id, o[1]); g.toast(`絆 ${crewName(id, sv)} +${o[1]}`); grantGear(g); }) })), crewName(id, sv)); } });
  }
  for (const [k, talks] of Object.entries(PAIR_TALKS)) {
    const [a, b] = k.split('+'); if (!hasCrew(sv, a) || !hasCrew(sv, b)) continue;
    const n = sv.crew.talks[k] || 0; if (n >= Math.min(talks.length, talks.cap || C.pair.talkMax)) continue;
    if (talks.need && !talks.need(sv, n)) continue;   // ペア会話の出る条件(第4章:料理配信のあとかたづけ)
    rows.push({ t: `${crewName(a, sv)} と ${crewName(b, sv)} の会話`, s: `仲 ${pairVal(sv, a, b)}`, cb: () => {
      sv.crew.talks[k] = n + 1; const lines = talks[n].map(([who, t]) => ({ who: who === 'ユウ' ? crewName('yu', sv) : who, t }));
      g.say(lines, () => { const v = pairAdd(sv, a, b, talks.add || C.pair.talk); g.toast(`${crewName(a, sv)}×${crewName(b, sv)} の仲 ${v}`); grantGear(g); });
    } });
  }
  void back; return rows;
}

// 検査用:ルナ・ファンの文に入れてはいけない語(§7 #14。体の部位・性的な言葉・実在のサービス名)
export const NG_WORDS = ['胸', '尻', '太もも', '脚', '谷間', '下着', '裸', 'エロ', 'セクシー', 'えっち', 'おっぱい', 'YouTube', 'ユーチューブ', 'Twitch', 'ツイッチ', 'TikTok', 'Instagram', 'Twitter'];
void regName;
