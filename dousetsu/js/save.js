// セーブ(§10):キーは必ず `dousetsu:` で始める。版番号つき。知らない新しい版は読まない・上書きしない。壊れたものは .broken に退避。
import { SAVE_V, KEY_PREFIX, P } from './params.js';
import { ensureListeners } from './listeners.js';
import { ensureTrend } from './edit.js';
import { ensureCrew } from './crew.js';
import { ensureDesk } from './desk.js';
import { ensureChoiceQ } from './choice.js';

export const SLOTS = [1, 2, 3];
export const keyOf = n => KEY_PREFIX + 'slot' + n;

export function newSave(name = 'ユウ', seed = 123456789) {
  const sv = {
    v: SAVE_V, savedAt: 0, name, ch: 1, state: 'OFF',
    pos: { map: 'yuhome', x: 5, y: 6, dir: 'up' },
    sub: P.start.S, coins: P.start.coins,
    party: [
      { id: 'yu', hp: null, mp: null, equip: { w: null, a: null, x: null }, on: true, bench: false },
      { id: 'pico', hp: null, mp: null, equip: { w: null, a: null, x: null }, on: true, bench: false },
    ],
    items: { yakusou: 2 },
    bond: { ...P.start.bond }, memories: [],
    rep: 0, flame: 0, flaming: false, apologyCount: 0,
    chapters: { unlocked: 1, cleared: [] }, gear: {},
    kikaku: {}, boredom: {},
    regulars: { nanashi: { on: true, lines: 0, promise: 1 }, haha: { on: true }, mayoi: { on: true } },
    vfloor: 3, clips: [], nextV0Mul: 1.0, nextV0Clip: 0, thanks: false, nextAccident: false,
    dex: {}, spots: {}, ransacked: {}, legendLoss: { doutou: false },
    streams: { count: 0, history: [] },
    flags: {}, quests: {}, bossDown: false,
    bossLoss: {}, bossesDown: {}, guestLog: [], totsu: { met: 0, good: 0, bad: 0, exposed: 0, refusedGood: 0 }, trust: {}, lantern: { fuel: 100, on: true }, lost: { loops: 0, cleared: false }, rail: {},
    seed, rngState: seed, play: { ms: 0 }, live: null, stream: null,
    // v4(EXPANSION §6):常連の親密度・モデ・企画の型・流行り・ハプニングの記録。B(仲間)・A(デスク)の枠も、空のまま先に入れておく
    listeners: {}, mods: [], kikakuType: {}, trend: null, happen: { seen: {} }, ingredients: {}, sponsor: {}, pair: {}, desk: { w: 0, h: 0, placed: [], presets: [null, null, null] }, devices: {},
    // v5(EXPANSION §3):コラボ配信者。加入の記録・ペア会話の聞いた数・仲間専用装備の入手・出た配信の数
    crew: { joined: {}, talks: {}, innTalk: {}, granted: {}, streams: {} },
  };
  ensureListeners(sv); ensureTrend(sv); ensureFun(sv);
  return sv;
}

// 「単調さを直す」で足した項目を整える(セーブ版は上げない。newSave と loadData から呼ぶ。何度呼んでも同じ)
//   spotsEver  { 企画: [撮れ高id] } これまでに撮った全部(spots は配信ごとに空にしてよい)
//   intro      { at, n, all, seen } 第1章のあとに 1 つずつ開く機能。all = 全部開いている
//   kanban     null | { ch, temp:'sei'|'dou'|'wara', kind, name, score } チャンネルの看板
//   chapterEnd 0 | 章番号 見ている途中の、章の終わりの画面     choiceQ [{ id, ctx }] 選択の待ち行列(choice.js)
export const INTRO = ['desk', 'mods', 'types', 'sponsor', 'cast'];
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), nat = x => (Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);
export function ensureFun(sv) {
  const cleared = (sv.chapters && sv.chapters.cleared) || [];
  const ev = sv.spotsEver = isObj(sv.spotsEver) ? sv.spotsEver : {};
  for (const src of [ev, isObj(sv.spots) ? sv.spots : {}]) for (const [k, a] of Object.entries(src)) if (Array.isArray(a)) ev[k] = [...new Set([...(Array.isArray(ev[k]) ? ev[k] : []), ...a])]; else if (src === ev) delete ev[k];
  const it = isObj(sv.intro) ? sv.intro : {}, at = Number.isFinite(it.at) && it.at >= 0 ? it.at : null;
  // at は「順番に開く仕組み」が、第1章のクリアのときに入れる。クリアずみなのに at が無い = 仕組みより前から遊んでいる人。全部開いたままにする
  sv.intro = { at, n: nat(it.n), all: !!it.all || (cleared.includes(1) && at == null), seen: isObj(it.seen) ? it.seen : {} };
  const k = sv.kanban; sv.kanban = isObj(k) && ['sei', 'dou', 'wara'].includes(k.temp) ? { ch: nat(k.ch), temp: k.temp, kind: String(k.kind || ''), name: String(k.name || ''), score: nat(k.score) } : null;
  const n = nat(sv.chapterEnd); sv.chapterEnd = cleared.includes(n) ? n : 0;
  ensureChoiceQ(sv); return sv;
}
export const introOpen = (sv, id) => !!(sv.intro && (sv.intro.all || sv.intro.seen[id]));
export const everGot = (sv, spotId) => [sv.spotsEver, sv.spots].some(m => Object.values(m || {}).some(a => a.includes(spotId)));

// 版の移行:旧版 → 新版を 1 段ずつ。版を上げるときは段を足し、tools/test に「旧版を読んで遊べる」テストを足す
export function migrate(o) {
  if (!o || typeof o.v !== 'number') return null;
  if (o.v === 0) {   // 試作版(v0): 思い出カード・伝説の負け・図鑑・撮れ高の記録が無かった
    o.memories = o.memories || []; o.legendLoss = o.legendLoss || { doutou: false }; o.dex = o.dex || {};
    o.spots = o.spots || {}; o.ransacked = o.ransacked || {}; o.quests = o.quests || {}; o.flags = o.flags || {};
    o.boredom = o.boredom || {}; o.nextV0Clip = o.nextV0Clip || 0; o.bossDown = !!o.bossDown; o.live = o.live || null; o.stream = o.stream || null;
    o.v = 1;
  }
  if (o.v === 1) {   // v1: 章の進行と装備の持ち物が無かった。クリア済みの章は bossDown から復元する
    o.gear = o.gear || {};
    const cleared = o.bossDown || (o.flags && o.flags.E18) ? [1] : [];
    o.chapters = o.chapters || { unlocked: 1, cleared };
    for (const p of o.party || []) p.equip = p.equip || { w: null, a: null, x: null };
    o.v = 2;
  }
  if (o.v === 2) {   // v2 → v3: 第2章(CH2_3 §1.4)。第3章用の項目(信用度・ランタン・トロッコ)も先に空で入れておく
    o.bossLoss = o.bossLoss || {};                                  // 情け(ボスに負けた回数)
    o.bossesDown = o.bossesDown || (o.bossDown ? { doutou: true } : {});   // 倒したボス(第1章の bossDown から復元)
    o.guestLog = o.guestLog || [];                                  // 迎えたゲストの記録(恩返し凸)
    o.totsu = o.totsu || { met: 0, good: 0, bad: 0, exposed: 0, refusedGood: 0 };
    o.trust = o.trust || {}; o.lantern = o.lantern || { fuel: 100, on: true }; o.lost = o.lost || { loops: 0, cleared: false }; o.rail = o.rail || {};
    o.v = 3;
  }
  if (o.v === 3) {   // v3 → v4: 常連の親密度(listeners)・モデ(mods)・企画の型・流行り・ハプニング(EXPANSION §6)。古い regulars は消さずに残す
    o.regulars = o.regulars || {};
    o.listeners = o.listeners || {};
    for (const [id, r] of Object.entries(o.regulars)) {
      if (!r || !r.on || o.listeners[id]) continue;
      let I = Math.min(50, Math.max(0, (r.lines || 0) * 2));
      if (id === 'nanashi' && r.promise > 0) I = Math.max(I, r.promise * P.listen.promiseI);
      o.listeners[id] = { I, joined: true, reform: 0, letter: 0 };
    }
    o.mods = o.mods || [];
    const cleared = (o.chapters && o.chapters.cleared) || [];
    o.party = o.party || [];
    let on = 0; for (const p of o.party) { if (p.bench == null) p.bench = false; if (p.on) { on++; if (on > 3 && p.id !== 'yu') { p.on = false; p.bench = true; } } }
    o.pair = o.pair || (cleared.includes(1) ? { 'pico+yu': 10 } : {});
    o.desk = o.desk || { w: cleared.includes(2) ? 4 : cleared.includes(1) ? 3 : 0, h: cleared.includes(1) ? 2 : 0, placed: [], presets: [] };
    o.devices = o.devices || (cleared.includes(1) ? { mic: true } : {});
    o.kikakuType = o.kikakuType || {}; o.ingredients = o.ingredients || {}; o.happen = o.happen || { seen: {} }; o.sponsor = o.sponsor || {};
    o.trend = o.trend || null; ensureTrend(o);
    o.v = 4;
  }
  if (o.v === 4) {   // v4 → v5: コラボ配信者(出る 3 人+控え 2 人・ペアの仲・加入の記録・仲間専用装備)。古い party / pair は残して、形をそろえる
    o.party = o.party || [];
    for (const p of o.party) { if (p.bench == null) p.bench = false; if (!p.equip) p.equip = { w: null, a: null, x: null }; }
    o.pair = o.pair || {};
    const cleared = (o.chapters && o.chapters.cleared) || [];
    if (cleared.includes(1) && o.pair['pico+yu'] == null) o.pair['pico+yu'] = 10;
    for (const p of o.party) if (p.id !== 'yu' && p.id !== 'pico' && o.pair[['yu', p.id].sort().join('+')] == null) o.pair[['yu', p.id].sort().join('+')] = 10;   // いる仲間は、ユウとの仲 10 から
    o.crew = o.crew || {}; ensureCrew(o);
    o.v = 5;
  }
  if (o.v === 5) {   // v5 → v6: 配信デスク(机の大きさ・置いた機材・保存 3 つ・機材の入手・案件の進み)。持ち物と進み具合は全部残し、形をそろえるだけ
    const cleared = (o.chapters && o.chapters.cleared) || [];
    o.devices = (o.devices && typeof o.devices === 'object') ? o.devices : {};
    if (cleared.includes(1) && !o.devices.mic) o.devices.mic = true;       // 第1章の終わりの「定番マイク」(物語でもらう)。v5 でクリア済みの人にも渡す
    o.sponsor = (o.sponsor && typeof o.sponsor === 'object') ? o.sponsor : {};
    o.desk = (o.desk && typeof o.desk === 'object') ? o.desk : { w: 0, h: 0, placed: [], presets: [] };
    ensureDesk(o);                                                         // 大きさ(1章クリア 3×2 / 2章 4×2)・保存枠 3 つ・置き場所の検査
    o.v = 6;
  }
  return o.v === SAVE_V ? o : null;     // 知らない新しい版は読まない(上書きもしない)
}

export class Store {
  constructor(storage) { this.ls = storage; this.locked = {}; }
  get(k) { try { return this.ls.getItem(k); } catch (e) { return null; } }
  set(k, v) { try { if (!k.startsWith(KEY_PREFIX)) throw new Error('保存キーが dousetsu: で始まらない: ' + k); this.ls.setItem(k, v); return true; } catch (e) { if (String(e.message).includes('dousetsu:')) throw e; return false; } }
  del(k) { try { if (!k.startsWith(KEY_PREFIX)) throw new Error('キー違反'); this.ls.removeItem(k); } catch (e) { if (String(e.message).includes('キー')) throw e; } }
  // 読む:{ ok, data } | { ok:false, reason:'none'|'broken'|'newer' }
  load(n) {
    const k = keyOf(n), raw = this.get(k);
    if (raw == null) return { ok: false, reason: 'none' };
    let o; try { o = JSON.parse(raw); } catch (e) { this.set(k + '.broken', raw); return { ok: false, reason: 'broken' }; }
    if (o && typeof o.v === 'number' && o.v > SAVE_V) { this.locked[n] = true; return { ok: false, reason: 'newer' }; }
    const m = migrate(o);
    if (!m) { this.set(k + '.broken', raw); return { ok: false, reason: 'broken' }; }
    return { ok: true, data: m };
  }
  save(n, data) {
    if (this.locked[n]) return false;
    const old = this.get(keyOf(n));
    if (old) { try { const o = JSON.parse(old); if (typeof o.v === 'number' && o.v > SAVE_V) { this.locked[n] = true; return false; } } catch (e) { /* 壊れたものは上書きしてよいが退避する */ this.set(keyOf(n) + '.broken', old); } }
    data.savedAt = Date.now();
    const ok = this.set(keyOf(n), JSON.stringify(data));
    if (ok) this.setMeta({ lastSlot: n });
    return ok;
  }
  meta() { try { const o = JSON.parse(this.get(KEY_PREFIX + 'meta')); if (o && o.v === 1) return o; } catch (e) { /* */ } return { v: 1, lastSlot: 1, settings: { speed: 'normal', textSize: 'm', mute: false, oneHand: false, flow: 'normal' } }; }
  setMeta(patch) { const m = this.meta(); const prev = m.settings; Object.assign(m, patch); if (patch.settings) m.settings = { ...prev, ...patch.settings }; this.set(KEY_PREFIX + 'meta', JSON.stringify(m)); return m; }
  telemetry() { try { const a = JSON.parse(this.get(KEY_PREFIX + 'telemetry')); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  addTelemetry(e) { const a = this.telemetry(); a.push({ t: Date.now(), ...e }); while (a.length > 200) { const c = a.filter(x => x.type === 'choice').length > 100 ? a.findIndex(x => x.type === 'choice') : 0; a.splice(c, 1); }   // 選択の記録が多いときは、そこから古い順に消す(配信・戦闘の記録を押し出さない)
    this.set(KEY_PREFIX + 'telemetry', JSON.stringify(a)); }
  clearTelemetry() { this.set(KEY_PREFIX + 'telemetry', '[]'); }
}
