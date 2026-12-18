// セーブ(§10):キーは必ず `dousetsu:` で始める。版番号つき。知らない新しい版は読まない・上書きしない。壊れたものは .broken に退避。
import { SAVE_V, KEY_PREFIX, P } from './params.js';

export const SLOTS = [1, 2, 3];
export const keyOf = n => KEY_PREFIX + 'slot' + n;

export function newSave(name = 'ユウ', seed = 123456789) {
  return {
    v: SAVE_V, savedAt: 0, name, ch: 1, state: 'OFF',
    pos: { map: 'yuhome', x: 5, y: 6, dir: 'up' },
    sub: P.start.S, coins: P.start.coins,
    party: [
      { id: 'yu', hp: null, mp: null, equip: { w: null, a: null, x: null }, on: true },
      { id: 'pico', hp: null, mp: null, equip: { w: null, a: null, x: null }, on: true },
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
  };
}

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
  addTelemetry(e) { const a = this.telemetry(); a.push({ t: Date.now(), ...e }); while (a.length > 200) a.shift(); this.set(KEY_PREFIX + 'telemetry', JSON.stringify(a)); }
  clearTelemetry() { this.set(KEY_PREFIX + 'telemetry', '[]'); }
}
