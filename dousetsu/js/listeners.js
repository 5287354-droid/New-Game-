// 常連リスナー(EXPANSION §1):親密度 I・段階・モデ・加入の条件・タップの効果・荒らしの更生・手紙。DOM を知らない。
// 保存は sv.listeners[id] = { I, joined, reform, letter } と sv.mods = [id, …]。古い sv.regulars(on:true)は消さずに残し、加入のたびに両方へ書く。
import { P } from './params.js';
import { REG_DEF, REG_IDS } from './data/regulars.js';
import { hashStr } from './rng.js';
import { DEVICES } from './data/devices.js';
import { songLive } from './data/ch5/song.js';

export const STAGE_NAME = ['まだ知らない', '顔見知り', '常連', '古参', '身内'];
export const stageOf = I => (I >= 100 ? 4 : I >= 60 ? 3 : I >= 25 ? 2 : 1);   // 1 顔見知り / 2 常連 / 3 古参 / 4 身内
export const defOf = id => REG_DEF[id];
export const nameOf = id => (REG_DEF[id] || {}).name || id;
export const shortName = id => nameOf(id).split(/[(（]/)[0];

export function ensureListeners(sv) {
  if (!sv.listeners) sv.listeners = {};
  if (!sv.mods) sv.mods = [];
  for (const id of Object.keys(sv.regulars || {})) if (sv.regulars[id].on && !sv.listeners[id]) sv.listeners[id] = { I: baseI(sv, id), joined: true, reform: 0, letter: 0 };
  return sv.listeners;
}
const baseI = (sv, id) => (id === 'nanashi' ? Math.max(0, (sv.regulars.nanashi || {}).promise || 0) * P.listen.promiseI : 0);
export const isJoined = (sv, id) => !!(sv.regulars && sv.regulars[id] && sv.regulars[id].on);
export function stageNow(sv, id) { const l = (sv.listeners || {})[id]; return l && isJoined(sv, id) ? stageOf(l.I) : 0; }
export const joinedIds = sv => REG_IDS.filter(id => isJoined(sv, id));

// ---- モデ枠 ----
export function modSlots(sv) {
  const cl = (sv.chapters && sv.chapters.cleared) || []; let n = 0;
  for (const [ch, k] of P.modSlots) if (cl.includes(ch)) n = Math.max(n, k);
  if (sv.flags && sv.flags.E57) n = Math.max(n, 3);   // 第4章 E57(ガルドが案内人を引き受ける):モデ枠が 3 つに(クリア前でも)
  return n;
}
// 任命できるのは「常連」(段階 2)以上。名無しの村人だけは、枠を「何もしない」人に使いつづけられるよう、最初から任命できる(§1.6)
export const modEligible = (sv, id) => isJoined(sv, id) && (id === 'nanashi' || stageNow(sv, id) >= 2);
export function validMods(sv) { return (sv.mods || []).filter(id => modEligible(sv, id)).slice(0, modSlots(sv)); }
export function setMods(sv, ids) { const slots = modSlots(sv); const out = []; for (const id of ids) if (id && modEligible(sv, id) && !out.includes(id) && out.length < slots) out.push(id); sv.mods = out; return out; }
// モデの効果の強さ(古参は ×1.5)。fx 名 → k
export function fxMap(sv) {
  const m = {};
  for (const id of validMods(sv)) { const d = REG_DEF[id]; if (!d || !d.mod || d.mod.fx === 'none' || d.mod.pending) continue; const k = stageNow(sv, id) >= 3 ? P.listen.modK : 1; m[d.mod.fx] = Math.max(m[d.mod.fx] || 0, k); }
  return m;
}

// ---- 加入 ----
// 加入の条件(auto:'rule')。物語で入る人(auto:'story')は、各章の場面が g.joinRegular を呼ぶ。ch 3 以降で中身が未実装の条件は `flags['cond.<id>']` を見る
const flag = id => g => !!g.save.flags['cond.' + id];
const chOk = n => g => g.unlockedCh() >= n;
const seenSpot = id => g => [g.save.spots, g.save.spotsEver].some(m => Object.values(m || {}).some(a => a.includes(id)));   // spots は配信ごとに空にしてよい。全体の記録は spotsEver
const hash3 = (g, salt, m) => hashStr(`${g.save.seed}:${g.save.streams.count}:${salt}`) % m;
export const JOIN_RULES = {
  'tsuri-oji': seenSpot('v.nakasu'),
  hanaya: g => !!g.live && g.live.spots.filter(id => { const s = g.spotById(id); return s && s.kind === 'view'; }).length >= 3,
  ganko: g => g.save.streams.count >= 2,
  furukabu: g => g.save.streams.count >= 3,
  asakatsu: g => ((g.save.ch5 || {}).dawns || 0) >= 2,
  kaidan: g => ((g.save.ch5 || {}).best || 0) >= 50,
  hatsumi: g => g.save.streams.count >= 10,
  'neta-shobou': seenSpot('k.shrine'),
  gakusei: g => !!g.live && g.live.ch >= 2 && hash3(g, 'noon', 3) === 0,
  'kitsune-ame': g => !!g.live && !!g.live.rain,
  yomiage: g => (g.save.flags.stumpN || 0) >= 3,
  kenban: g => !!g.live && g.live.ch >= 2 && (g.live.heatMax || 0) >= 90,
  nekojita: g => g.unlockedCh() >= 2 && ((g.save.happen || {}).seen || {}).neko >= 1,
  minarai: g => g.save.party.some(p => p.id === 'mira') && (g.save.flags.editN || 0) >= 2,
  hyouban: g => g.unlockedCh() >= 3 && Math.abs(g.save.rep) >= 20,
  kousatsu: g => g.unlockedCh() >= 3 && Object.values(g.save.dex || {}).filter(d => d.toreko).length >= 5,
  tsunagi: g => g.unlockedCh() >= 3 && ((g.save.happen || {}).seen || {}).kaisen >= 1,
  raidon: g => g.unlockedCh() >= 4 && ((g.save.happen || {}).seen || {}).raid >= 2,
  kuromaru: g => ((g.save.listeners || {}).kuromaru || {}).reform >= P.listen.reformNeed,
  'kira-fan': flag('kira-fan'), sekiyu: flag('sekiyu'), giata: flag('giata'), kendou: flag('kendou'), hoshiyomi: flag('hoshiyomi'), neochi: flag('neochi'),
  ajimi: flag('ajimi'), hamoru: flag('hamoru'), kirin: flag('kirin'), kiyaku: flag('kiyaku'), spy: flag('spy'), osusume: flag('osusume'), kakomon: g => !!g.save.flags.E36,
};
void chOk;
export function checkJoins(g) {
  const sv = g.save, got = [];
  for (const id of REG_IDS) {
    if (isJoined(sv, id) || (REG_DEF[id].join.auto !== 'rule')) continue;
    const f = JOIN_RULES[id]; if (f && f(g)) got.push(id);
  }
  for (const id of got) joinRegular(g, id);
  return got;
}
export function joinRegular(g, id, { I = null, quiet = false } = {}) {
  const sv = g.save, d = REG_DEF[id]; if (!d) return false;
  if (isJoined(sv, id)) return false;
  sv.regulars[id] = { ...(sv.regulars[id] || {}), on: true };
  ensureListeners(sv);
  const l = sv.listeners[id] || (sv.listeners[id] = { I: 0, joined: true, reform: 0, letter: 0 });
  if (id === 'kuromaru' && I == null) I = P.listen.stage[1];   // 更生したら「常連」(段階 2)から
  l.joined = true; if (I != null) l.I = Math.max(l.I, I); else if (id === 'nanashi') l.I = Math.max(l.I, baseI(sv, id));
  g.syncFloor();
  if (!quiet) g.toast(`常連に「${d.name}」が加わった`);
  g.emit('listener', { id, joined: true });
  return true;
}

// ---- 親密度 ----
// 1 配信 1 人 +10 まで(§5.3)。モデ・約束・更生・物語は上限の外。名無しの村人は、タップなど配信中のきっかけでは上がらない
const BYPASS = new Set(['mod', 'promise', 'story', 'reform']);
export function affinity(g, id, d, why = 'tap') {
  const sv = g.save; if (!isJoined(sv, id) || d <= 0) return 0;
  ensureListeners(sv); const l = sv.listeners[id] || (sv.listeners[id] = { I: 0, joined: true, reform: 0, letter: 0 });
  if (id === 'nanashi' && !BYPASS.has(why)) return 0;
  let add = d;
  if (!BYPASS.has(why) && g.live) { const gain = g.live.affGain || (g.live.affGain = {}); const left = P.listen.tapCap - (gain[id] || 0); add = Math.max(0, Math.min(d, left)); gain[id] = (gain[id] || 0) + add; }
  if (add <= 0) return 0;
  const s0 = stageOf(l.I); l.I = Math.min(100, l.I + add); const s1 = stageOf(l.I);
  if (s1 > s0) { g.toast(`${nameOf(id)} が「${STAGE_NAME[s1]}」になった`); g.emit('listener', { id, stage: s1 }); }
  if (l.I >= 100 && !l.letter) l.letter = 1;      // 1 = 手紙が届く(まだ読んでいない)
  return add;
}
export function promiseKept(g) { const sv = g.save; if (isJoined(sv, 'nanashi')) affinity(g, 'nanashi', P.listen.promiseI, 'promise'); }

// ---- モデの効果の入口 ----
// 古参は ×1.5(確率・割合)。結束中は ×1.2。live.fx は配信のはじめに fxMap(sv) で入れる
export function fxK(live, name) { if (!live || !live.fxBase) return 0; const b = live.fxBase[name] || 0; return b ? b * (live.kessoku ? P.listen.kessokuModK : 1) : 0; }
export function modFire(g, fxName, text) {
  const L0 = g && g.live; if (!L0 || !L0.fxBase || !L0.fxBase[fxName]) return;
  const id = validMods(g.save).find(m => (REG_DEF[m].mod || {}).fx === fxName); if (!id) return;
  g.emit('modfire', { id, text });
  if (g.feed && text) g.feed.say({ name: '◆MOD ' + shortName(id), color: REG_DEF[id].color, text, shown: text, kind: 'zatsu', life: 6, mod: id });
}

// ---- タップの効果(§1.3 の「タップ」列) ----
// ctx: { g, b(戦闘 or null), it(コメント) }。返り値は { k: 'regtap' | 'none', text? }
export function tapEffect({ g, b, it }) {
  const d = REG_DEF[it.regId]; if (!d) return { k: 'none' };
  const L0 = g.live, t = d.tap || { k: 'info' }; let text = null;
  if (it.regId === 'giata') {     // ぎあ太:机の機材の効果を 1 つ表示
    const on = Object.keys(L0.dev || {}).filter(k => !/^s\d+$/.test(k) && DEVICES[k]); const dd = on.length ? DEVICES[on[(L0.clock | 0) % on.length]] : null;
    const tx = dd ? `${dd.name}:${dd.text}` : '机に機材が置かれていない'; if (g.toast) g.toast(`ぎあ太「${tx}」`); return { k: 'regtap', text: tx };
  }
  if (it.regId === 'hamoru') { if (songLive(L0)) { L0.songWide = 5; text = 'ハモる:次の 5 拍、判定の幅 +15%'; } else { L0.addHeat(3); text = 'ハモる:熱量 +3'; } if (g.toast) g.toast(text); return { k: 'regtap', text }; }
  if (it.regId === 'kaidan') { text = `階段の人「${(g.sideHint && g.sideHint()) || 'いま何階? 塔で待ってる'}」`; if (g.toast) g.toast(text); return { k: 'regtap', text }; }
  switch (t.k) {
    case 'heat': L0.addHeat(t.n); text = `${d.name}:熱量 +${t.n}`; break;
    case 'calm': L0.addHeat(1); break;
    case 'zz': if (g._tower && L0.sleep != null) { L0.sleep = Math.max(0, L0.sleep - t.n); text = `${d.name}:眠気 −${t.n}`; } break;
    case 'coin': { if (it.regId === 'odaijin' && b) b.donateBoost = true; const c = t.n >= 1 && it.regId === 'sekiyu' ? 100 : 30; L0.coinsIn += c; text = `${d.name}の祈り ${c}銭`; break; }
    case 'weak': if (b && !b.weakShown) { b.weakShown = true; const e = b.alive('enemy')[0]; if (e) { b.hintText = `${e.name} 弱点: ${Object.keys(e.weak).join('・') || 'なし'}`; text = b.hintText; } } break;
    case 'def5': if (b) for (const a of b.alive('ally')) a.buffs.push({ stat: 'def', mul: 1.05, r: 1 }); break;
    case 'atk5': if (b) for (const a of b.alive('ally')) a.buffs.push({ stat: 'atk', mul: 1.05, r: 1 }); break;
    case 'summon': if (g.save.flags.pontaUsed !== g.save.streams.count + 1) { g.save.flags.pontaUsed = g.save.streams.count + 1; if (!hookCall(g)) L0.addHeat(3); } break;
    case 'rep': text = `評判 ${g.save.rep}`; break;
    case 'reform': return { k: 'none' };
    default: break;
  }
  if (text && g.toast) g.toast(text);
  return { k: 'regtap', text };
}
const hookCall = g => g.happenCall ? g.happenCall() : false;

// ---- 荒らしの更生(§1.5)。黒丸 ----
export function reformable(sv) { return !isJoined(sv, 'kuromaru') && (sv.chapters && sv.chapters.unlocked >= 2); }
export function reformAdd(g, d) {
  const sv = g.save; ensureListeners(sv); const l = sv.listeners.kuromaru || (sv.listeners.kuromaru = { I: 0, joined: false, reform: 0, letter: 0 });
  l.reform = Math.max(0, Math.min(P.listen.reformNeed, (l.reform || 0) + d)); return l.reform;
}

// ---- 配信のおわり(精算の中) ----
// モデ +3(名無しは +5)・結束中にいた人 +1。ありがとうで呼んだ人 +5 は、締めのあいさつ側が呼ぶ
export function settleListeners(g, live) {
  const sv = g.save, out = { mods: [], joined: [] };
  for (const id of validMods(sv)) { affinity(g, id, id === 'nanashi' ? P.listen.promiseI : P.listen.modI, 'mod'); out.mods.push(id); }
  for (const id of Object.keys(live.kessokuSeen || {})) affinity(g, id, P.listen.kessokuI, 'kessoku');
  out.joined = checkJoins(g);
  return out;
}

// ---- 手紙(段階 4)。届いた手紙を 1 通ずつ返す。思い出カードを 1 枚(sv.memories)に足す ----
export function takeLetter(g) {
  const sv = g.save; ensureListeners(sv);
  const id = REG_IDS.find(i => (sv.listeners[i] || {}).letter === 1 && isJoined(sv, i)); if (!id) return null;
  sv.listeners[id].letter = 2; const d = REG_DEF[id], m = `reg.${id}`;
  if (!sv.memories.includes(m)) sv.memories.push(m);
  const lines = [{ who: '手紙', t: `${d.name}から 手紙が届いた。` }, { who: d.name, t: d.letter }];
  if (id !== 'nanashi') lines.push({ who: d.name, t: '(追伸:あの人、いつも一番に来てるよね)' });
  let dev = null;
  if (d.dev) { dev = d.dev; if (!(sv.devices || {})[dev]) { (sv.devices || (sv.devices = {}))[dev] = true; lines.push({ who: d.name, t: `(同封:配信の机で使う「${DEVICES[dev].name}」)` }); } else dev = null; }   // 手紙に機材が同封されている
  return { id, lines, dev };
}
export const letterPending = sv => REG_IDS.some(i => ((sv.listeners || {})[i] || {}).letter === 1);

// 名簿の 1 人ぶん
export function rosterRow(sv, id) {
  const d = REG_DEF[id], on = isJoined(sv, id), l = (sv.listeners || {})[id] || { I: 0 };
  return { id, d, on, I: on ? l.I : 0, stage: on ? stageOf(l.I) : 0, mod: validMods(sv).includes(id), reform: l.reform || 0 };
}
