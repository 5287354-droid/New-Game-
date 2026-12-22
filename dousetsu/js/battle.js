// 戦闘(§3):DOM を知らないコマンドバトル。UI は submit() と resolveRound() を呼ぶだけ。
import { P, ENEMIES, ITEMS, SKILLS, REGULARS, statsAt, statsFor, levelFor, skillsOf } from './params.js';
import { OdaiInst, judge, rewardOf, odaiById, pickOdai, starOf, catalog } from './odai.js';
import { fxK, tapEffect, modFire } from './listeners.js';
import { ruleBlocks, RULE_CATS } from './types.js';
import { banAdd } from './happen.js';
import { BATTLE_EXT } from './registry.js';
import { mvOf } from './live.js';
import { CREW_KINDS } from './data/crew.js';
import { crewName, fanShare, fanCatMul } from './crew.js';
import * as CB from './crewbattle.js';
import { devOn, synOn, sm, sa, voiceAmount } from './desk.js';
import { ensureCh3 } from './data/ch3/ensure.js';
import { songLive, RING_CMDS, MUL as SONG_MUL, HEAT as SONG_HEAT } from './data/ch5/song.js';

const ELEM_NAME = { fire: '火', ice: '氷', thunder: '雷', wind: '風', light: '光', dark: '闇', phys: '物理' };
export const elemName = e => ELEM_NAME[e] || e;

export function makeAlly(id, save, nogear = false) {
  const p = save.party.find(x => x.id === id);
  const L = levelFor(save.sub), s = statsFor(nogear ? { id } : (p || { id }), L);
  const b = { id, name: crewName(id, save), side: 'ally', maxHp: s.hp, maxMp: s.mp, atk: s.atk, mag: s.mag, def: s.def, spd: s.spd, ei: s.ei, lv: L };
  b.hp = p && p.hp != null ? Math.min(p.hp, s.hp) : s.hp; b.mp = p && p.mp != null ? Math.min(p.mp, s.mp) : s.mp;
  Object.assign(b, { alive: b.hp > 0, st: {}, buffs: [], last: [] });
  b.skills = skillsOf(id, L);
  if (id === 'luna' && save.flags && save.flags['luna.awake'] && !b.skills.includes('omen')) b.skills.push('omen');   // 第5章:覚醒したルナは、Lv に関係なく「星詠み」が使える
  return b;
}
// ゲスト(凸の人)。ユウの能力を元に、種類ごとの倍率(CH2_3 §5.5)。行動は AI
const GUEST_MUL = { ouen: [0.6, 0.4, 0.6, 0.6, 0.8], strong: [0.8, 0.8, 0.3, 0.8, 1.0], kosan: [0.7, 0.5, 0.7, 0.7, 0.9] };
// 回線落ち(第4章のボス戦):b.offline = 残りラウンド。熱量・同接・お題・祈り銭・コメントを止める判定は、すべてこの 1 つの関数を見る
export const isOffline = b => !!b && (b.offline | 0) > 0;
export function makeGuest(sv) {
  if (sv.guest && sv.guest.kind === 'kira') {   // キラ:Lv + 3 のユウ相当(CREW_STATS.kira)。やられない(HP 1 で残る)
    const g = sv.guest, L = levelFor(sv.sub) + 3, s = statsAt('kira', L);
    return { id: 'guest', name: 'キラ', side: 'ally', guest: true, kind: 'kira', real: 'kira', who: 'kira', maxHp: s.hp, hp: s.hp, maxMp: 0, mp: 0, atk: s.atk, mag: s.mag, def: s.def, spd: s.spd, ei: 0, lv: L, alive: true, st: {}, buffs: [], last: [], cheer: 0, skills: [] };
  }
  const g = sv.guest, L = levelFor(sv.sub), s = statsFor({ id: 'yu' }, L), kind = g.kind === 'guide' ? 'ouen' : g.kind, m = GUEST_MUL[kind] || GUEST_MUL.ouen;
  const maxHp = Math.max(8, Math.floor(s.hp * m[0]));
  return { id: 'guest', name: g.name, side: 'ally', guest: true, kind, real: g.real || g.kind, who: g.who, maxHp, hp: Math.min(maxHp, g.hp == null ? maxHp : g.hp), maxMp: 0, mp: 0,
    atk: Math.max(1, Math.floor(s.atk * m[1])), mag: Math.max(1, Math.floor(s.mag * m[2])), def: Math.max(1, Math.floor(s.def * m[3])), spd: Math.max(1, Math.floor(s.spd * m[4])), ei: 0, lv: L, alive: true, st: {}, buffs: [], last: [], cheer: 0, skills: [] };
}
// キラのゲストの AI(第4章。CH4 §2.5):敵の HP 25% 以下になったら、とどめを狙う(読める癖)。ふだんは本体の HP が多い敵を殴る
function kiraAct(b, gu, foes) {
  const real = foes.filter(e => e.alive); if (!real.length) return;
  const low = real.filter(e => e.hp <= e.maxHp * 0.25).sort((p, q) => p.hp - q.hp)[0];
  const t = low || real.filter(e => !e.shell).sort((p, q) => q.hp - p.hp)[0] || real[0];
  b.log.push({ k: 'act', who: 'guest', s: low ? `キラの とどめ狙い! 「いただきます」` : 'キラの 王者の剣!', fx: 'slash', to: t.key });
  b.strike(gu, t, { pw: low ? 320 : 170, kind: 'phys', cmd: 'attack' });
}
export function makeEnemy(eid, idx) {
  const d = ENEMIES[eid];
  return { id: eid, key: eid + idx, idx, name: d.name, side: 'enemy', maxHp: d.hp, hp: d.hp, mp: 0, atk: d.atk, mag: d.mag, def: d.def, spd: d.spd, weak: d.weak, alive: true, st: {}, buffs: [], boss: !!d.boss,
    asleep: !!d.asleep, idle: 0, followed: 0, unblocked: 0, shown: false, data: d };
}

export class Battle {
  constructor({ save, live, feed, rng, enemies, boss = false, onSpot = null, ch = 1, exposed = false, g = null, rule = null }) {
    this.save = save; this.live = live; this.feed = feed; this.rng = rng; this.boss = boss;
    this.hitBy = {}; this.ch = ch; this.exposed = exposed; this.pending = []; this.guests = []; this.mercyN = 0;
    this.dirs = null; this.curAct = null; this.g = g; this.rule = rule; this.stunRounds = 0; this.bid = live.battleSeq = (live.battleSeq || 0) + 1; this.weakShown = false; this.coverUsed = false;
    this.allies = save.party.filter(p => p.on && !(rule === 'solo' && p.id !== 'yu')).map(p => makeAlly(p.id, save, rule === 'nogear'));
    this.noGear = rule === 'nogear'; this.bench = rule === 'solo' ? [] : save.party.filter(p => p.bench && !p.on).map(p => makeAlly(p.id, save, rule === 'nogear'));   // 控え(戦闘中にフリー行動で交代)
    if (save.guest && (save.guest.kind !== 'guide' || save.guest.real === 'bake')) this.guests.push(makeGuest(save));
    this.enemies = enemies.map((e, i) => makeEnemy(e, i));
    // ボスに負けるたびに、次からボスの攻撃・魔力を 10% ずつ下げる(最大 30%)。守りの遊び方でも、何度か挑めば必ず倒せる
    { const lost = (save.bossLoss || {}); for (const e of this.enemies) if (e.boss) {
      if (e.data.mercy) {   // 第2章からの情け(CH2_3 §1.2):攻・魔 −8%、HP −5%、はじまりの熱量 +10(1 回ごと。最大 3 回ぶん)
        const n = Math.min(P.mercy.max, lost[e.id] || 0); this.mercyN = Math.max(this.mercyN, n); const ka = 1 - P.mercy.atk * n, kh = 1 - P.mercy.hp * n;
        e.atk = Math.round(e.atk * ka); e.mag = Math.round(e.mag * ka); e.maxHp = Math.round(e.maxHp * kh); e.hp = e.maxHp;
      } else { const k = 1 - Math.min(0.3, 0.1 * (lost[e.id] || 0)); e.atk = Math.round(e.atk * k); e.mag = Math.round(e.mag * k); }
    } }
    if (exposed) for (const e of this.enemies) if (e.id === 'bake') { e.hp = Math.floor(e.maxHp * 0.7); e.skipNext = true; e.exposedStart = true; }
    for (const e of this.enemies) { const X = BATTLE_EXT[e.id]; if (X && X.init) X.init(e, this); }
    if (devOn(live, 'ring')) for (const a of [...this.allies, ...this.bench]) a.ei += P.desk.ring.ei;      // リングライト:全員の映え +6
    this.round = 0; this.phase = 'input'; this.result = null; this.inputs = {}; this.lastInputs = {};
    this.odai = []; this.odaiAccepted = 0; this.odaiAll = []; this.skipRun = 0; this.spoiled = false; this.spoilClip = false;
    this.evlog = []; this.log = []; this.tagT = new Map(); this.t0 = feed.t;
    this.prayerUsed = false; this.goldUsed = false; this.pinched = false; this.appealCount = 0; this.blocksThis = 0; this.heatAtStart = live.heat;
    this.absorbed = 0; this.cry = 0; this.bossStream = false; this.torekoDone = new Set(); this.kills = 0; this.nanashiHint = false; this.hahaUsed = false;
    this.comboRound = 0; this.followAct = null; this.followMul = 1; this.shown = []; this.unfollowedShiji = 0; this.reactions = [];
    this.stats = { candidates: 0, accepted: 0, cleared: 0, failed: 0, acceptDelays: [], startReal: Date.now(), taps: 0 };
    this.firstTarget = new Set(); this.hintText = null; this.donors = {};
    this.heat0 = live.heat; this.ended = false; this.simul = 0;
    CB.crewInit(this);
    { const tn = g && g.tensionMul ? g.tensionMul() : null;   // 第5章:夜中のテンション(戦闘の始まりに 1 回。味方の能力に倍率。CH5 §2.5)
      if (tn) { this.tn = tn; const A = tn.ally || {};
        for (const a of [...this.allies, ...this.bench]) { if (A.atk) a.atk = Math.round(a.atk * (1 + A.atk)); if (A.mag) a.mag = Math.round(a.mag * (1 + A.mag)); if (A.def) a.def = Math.round(a.def * (1 + A.def)); if (A.spd) a.spd = Math.round(a.spd * (1 + A.spd)); }
        if (tn.enemy && tn.enemy.scale > 1) for (const e of this.enemies) if (!e.boss && !(e.data && e.data.mid)) { for (const k of ['atk', 'mag', 'def']) e[k] = Math.round(e[k] * tn.enemy.scale); e.maxHp = Math.round(e.maxHp * tn.enemy.scale); e.hp = e.maxHp; }   // 塔の階の敵の強さ ×(1 + 0.004 × 階)
        if (tn.enemy && tn.enemy.all) for (const e of this.enemies) if (!e.boss) { e.atk = Math.round(e.atk * (1 + tn.enemy.all)); e.mag = Math.round(e.mag * (1 + tn.enemy.all)); }   // 掟「回復 2 倍」の代わり
        if (tn.enemy && tn.enemy.atk) for (const e of this.enemies) if (e.data && e.data.night) { e.atk = Math.round(e.atk * (1 + tn.enemy.atk)); e.mag = Math.round(e.mag * (1 + tn.enemy.atk)); } } }
    const cf = live.cook && live.cook.fx;   // 料理の効果(第4章。CH4 §7):攻・守・最大 HP・状態異常ガード
    this.ailGuard = (cf && cf.ailGuard) || 0;
    if (cf) for (const a of [...this.allies, ...this.bench]) {
      if (cf.atk) { a.atk = Math.ceil(a.atk * (1 + cf.atk)); a.mag = Math.ceil(a.mag * (1 + cf.atk)); }
      if (cf.def) a.def = Math.ceil(a.def * (1 + cf.def));
      if (cf.hpMax) { const m = Math.ceil(a.maxHp * (1 + cf.hpMax)); a.hp += m - a.maxHp; a.maxHp = m; }
    }
  }
  tags(extra = []) {
    const s = new Set(['battle', ...extra]);
    for (const [k, exp] of this.tagT) if (exp > this.feed.t) s.add(k); else this.tagT.delete(k);
    return s;
  }
  tag(k, sec = 8) { this.tagT.set(k, this.feed.t + sec); }
  alive(side) { return (side === 'ally' ? this.allies : this.enemies).filter(x => x.alive); }
  start() {
    const L = this.live; L.gainU(P.battleStart, 0, { why: 'battle.start' });
    L.boredom = 0; this.feed.startBattle(); this.tag('battle.start', 10); CB.crewStart(this);
    if (this.boss) { this.tag('boss', 999); this.feed.bossStream = false; }
    for (const e of this.enemies) { const X = BATTLE_EXT[e.id]; if (X && X.onStart) X.onStart(e, this); }
    if (this.mercyN) L.addHeat(P.mercy.heat * this.mercyN);
    if (this.guests.length) this.tag('totsu.guest', 999);
    if (this.enemies.some(e => e.id === 'tanuki_m' || e.id === 'tanuki_b')) this.tag('boss:tanuki', 999);
    for (const e of this.enemies) { this.tag('enemy:' + e.id, 999); for (const w of Object.keys(e.weak)) this.tag('enemy.weak:' + w, 999); }
    if (this.boss) this.say('boss');
    if (devOn(L, 'drone')) { const e = this.enemies.find(x => x.data && x.data.hint); if (e) { this.hintText = `ドローン:${e.name}は「${e.data.hint}」`; this.droneHint = true; } }   // ドローン:撮れ高行動のヒント 1 行
  }
  // ハプニング「同時配信」:次の 1 ラウンド、味方は行動できない(入力は「見ている」で埋める)
  stun(n = 1) { this.stunRounds += n; this.applyStun(); }
  applyStun() { if (this.phase === 'input') for (const a of this.alive('ally')) if (a.stunNext) { a.stunNext = false; this.inputs[a.id] = { cmd: 'idle' }; }
    if (this.stunRounds > 0 && this.phase === 'input') { this.stunRounds--; for (const a of this.alive('ally')) this.inputs[a.id] = { cmd: 'idle' }; } }
  say(tag) { /* 戦闘のきっかけのコメントはフィード側のタグで拾う */ void tag; }
  mvA() { return mvOf(this.live.V); }
  buffMul(b, stat) { let m = 1; for (const x of b.buffs) if (x.stat === stat || x.stat === 'all') m *= x.mul; return m; }
  commentBuff() {
    // 応援コメント1つごとに攻魔 +2%(最大+10%)、指示を無視して流れたら次のラウンド -5%
    const n = this.feed.items.filter(i => i.kind === 'ouen' || (i.kind === 'regular' && i.regId === 'mayoi')).reduce((a, i) => a + (i.regId === 'mayoi' ? 2 : 1), 0);
    const L = this.live, mic = devOn(L, 'mic');      // 定番マイク:1 つごとのバフ +2% → +2.5%。防音パネルが隣なら上限 +10% → +15%
    const cap = 0.10 + 0.03 * (fxK(L, 'mayoi13') ? 1 : 0) + (mic && synOn(L, 1) ? sa(L, P.desk.mic.capSyn) : 0);
    return 1 + Math.min(cap, n * (mic ? P.desk.mic.per : P.desk.mic.perBase));
  }
  trollCount() { return this.feed.items.filter(i => i.kind === 'arashi').length; }

  // ---- 入力 ----
  needInput() { return this.alive('ally').filter(a => !this.inputs[a.id]); }
  submit(id, act) { if (this.phase !== 'input') return false; if (this.blocked(act)) return false; if (act.cmd === 'tete') return CB.teteSubmit(this, id, act); this.inputs[id] = act; return true; }
  swap(outId, inId) { return CB.doSwap(this, outId, inId); }
  canSwap() { return CB.canSwap(this); }
  // 縛り中に禁じられている行動か(UI は灰色にする)
  blocked(act) { return ruleBlocks(this.rule, act, { SKILLS, ITEMS }) || CB.skillBlocked(this, act); }
  ready() { return this.alive('ally').every(a => this.inputs[a.id]); }
  repeat() { for (const a of this.alive('ally')) { if (!this.inputs[a.id] && this.lastInputs[a.id]) { const l = { ...this.lastInputs[a.id] }; if (l.target != null && l.cmd === 'attack' && !this.enemies[l.target]?.alive) l.target = this.firstAlive(); this.inputs[a.id] = l; } } }
  firstAlive() { const e = this.enemies.find(x => x.alive); return e ? e.idx : 0; }
  canSkill(a, sk) { const d = SKILLS[sk]; return a.mp >= d.mp; }

  // ---- イベント → お題 ----
  emit(e) {
    this.evlog.push(e);
    for (const o of this.odai) { const r = judge(o, e, this); if (r) this.onOdaiResolved(o, r); }
  }
  acceptOdai(item) {
    if (this.odai.length >= P.odaiMax || this.odaiAccepted >= P.odaiPerBattle) return null;
    const od = item.odai, def = od.def;
    const inst = new OdaiInst(def, od.star, od.text, { regular: od.regular, born: this.feed.t }); inst.regId = od.regId || null;
    inst.reward = od.reward; inst.__bored = od.bored || 0; inst.foreign = !!od.foreign; this.odai.push(inst); this.odaiAll.push(inst); this.odaiAccepted++; this.stats.accepted++;
    this.stats.acceptDelays.push(+(this.feed.t - item.born).toFixed(2));
    this.save.boredom[def.cat] = Math.min(1, (this.save.boredom[def.cat] || 0) + P.boredomAdd);
    this.live.addHeat(5); this.skipRun = 0; this.live.boredom = 0; this.tag('odai.accept', 8);
    this.feed.remove(item.id, 'accept');
    return inst;
  }
  makeOdai(ctxBase) {
    const bored = this.save.boredom;
    const used = [...this.odai.map(o => o.id), ...this.feed.items.filter(i => i.kind === 'odai').map(i => i.odai.def.id)];
    const ruleCats = RULE_CATS[this.rule] || [];
    for (const cat0 of ruleCats) for (const o0 of catalog().filter(o => o.cat === cat0)) used.push(o0.id);
    const ctx = { ...ctxBase, boss: this.boss, enemyCount: this.alive('enemy').length, partyElems: this.partyElems(), ch: (this.ch || this.save.ch || 1), exclude: used, enemyIds: this.enemies.map(e => e.id), band: this.g && this.g._tower && this.g.cur().hooks.band ? this.g.cur().hooks.band(this.g) : null, awake: !!this.save.flags['luna.awake'], guest: this.guests[0] || null, crew: this.allies.map(a => a.id), catMul: fanCatMul(fanShare(this.save, { on: this.allies.map(a => a.id), bench: this.bench.map(a => a.id) })) };
    let def = null;
    // 最初の戦闘の最初のお題は、仕様どおり ★1「1回ちゃんと防御して」に固定(E07)
    if (this.save.flags && !this.save.flags.odaiFirst && !this.boss && !used.includes('odai.guard')) { this.save.flags.odaiFirst = true; def = odaiById('odai.guard'); }
    if (!def) def = pickOdai(this.rng, ctx, bored, 'battle'); if (!def) return null;
    // 同じ cat は同時に出さない
    const star = Math.min(5, starOf(def, this.boss) + (this.live.raidUntil && this.live.raidUntil > this.live.clock ? 1 : 0) + (def.cat === 'predict' && devOn(this.live, 'crystal') ? 1 : 0));
    const text = this.rng.pick(def.text);
    const rw = rewardOf(def, star, { live: this.live, bored: bored[def.cat] || 0, regular: false, ei: this.allies[0] ? this.allies[0].ei : 10 });
    this.stats.candidates++;
    return { def, star, text, reward: rw, bored: bored[def.cat] || 0 };
  }
  partyElems() { const out = []; for (const a of this.allies) for (const s of a.skills) { const e = SKILLS[s].elem; if (e && !out.includes(e)) out.push(e); } return out; }
  onOdaiResolved(o, r) {
    const L = this.live, bored = o.__bored ?? (this.save.boredom[o.cat] - P.boredomAdd);
    if (r === 'cleared') {
      const rw = rewardOf(o.def, o.star, { live: L, bored: Math.max(0, bored), regular: o.regular, spoil: this.spoiled, ei: this.allies[0].ei });
      if (o.star <= 2 && fxK(L, 'odai12')) { rw.dV *= 1.15; rw.coins = Math.round(rw.coins * 1.15); }
      if (o.foreign) { const k = synOn(L, 14) ? 1 + (P.desk.honyaku.rwSyn - 1) * sa(L, 1) : P.desk.honyaku.rw; rw.dV *= k; rw.coins = Math.round(rw.coins * k); }   // 翻訳字幕機:外国語の札は報酬が増える
      if (o.def.cat === 'predict' && synOn(L, 16)) L.addHeat(sa(L, 10));      // 占いの水晶+生活音マイク:予言が当たると熱量 +10
      L.gainU(0, rw.dV, { why: 'odai.clear', ignoreCap: false });
      L.coinsIn += rw.coins; L.addHeat(rw.heat); L.boredom = 0; L.odaiDone++; L.odaiFailStreak = 0; this.stats.cleared++; o.got = rw;
      this.tag('odai.clear', 8);
      if (o.star >= 3) L.addClip('odai' + o.star, 10 * o.star * (this.spoiled ? 0.5 : 1), this.frame('odai'));
      this.reactions.push({ k: 'odai.clear', o });
    } else if (r === 'failed') {
      const predict = o.def.cat === 'predict';   // 予言は賭けなので、外れの減りは ★1 相当で、「口だけ」の連続には数えない
      L.lose(P.odaiFailV * (o.def.failStar || o.star) * (fxK(L, 'ganko07') ? 0.7 : 1), 'odai.fail'); L.addHeat(-10); L.odaiFail++; if (!predict) L.odaiFailStreak++; this.stats.failed++;
      if (L.odaiFailStreak >= 3) { this.save.flame = Math.min(100, this.save.flame + 5); L.odaiFailStreak = 0; this.reactions.push({ k: 'flame', d: 5 }); }
      this.tag('odai.fail', 8); this.reactions.push({ k: 'odai.fail', o });
    }
  }
  frame(kind) {
    const lines = this.feed.items.slice(-3).map(i => (i.name ? i.name + ': ' : '') + (i.spoiler ? '■■■' : i.text));
    return { kind, enemies: this.enemies.map(e => e.id), boss: this.boss, lines, V: Math.floor(this.live.V), bid: this.bid };
  }
  // ---- コメントのタップ ----
  tap(id) {
    if (this.phase === 'done' || this.ended) return null;   // 戦闘が終わったあと(勝利の演出中)のタップは何もしない
    const it = this.feed.get(id); if (!it) return null; this.stats.taps++;
    if (it.owner === 'mie') { const X = BATTLE_EXT.utsuranai; this.feed.remove(id, 'read'); if (X && X.onMie) X.onMie(this); return { k: 'read' }; }   // 第3章ボス:「みえてる」を拾う
    switch (it.kind) {
      case 'odai': { const inst = this.acceptOdai(it); return inst ? { k: 'odai', inst } : { k: 'odai.full' }; }
      case 'ouen': { this.readCount = this.readCount || {}; const r = this.readCount[this.round] || 0; if (r >= (devOn(this.live, 'speaker') ? P.desk.speaker.read : 2)) return { k: 'none' }; this.readCount[this.round] = r + 1; this.live.addHeat(3); this.feed.remove(id, 'read'); return { k: 'read' }; }
      case 'shiji': {
        this.feed.remove(id, 'follow'); this.unfollowedShiji = 0;
        if (it.owner !== 'shiji') { this.followAct = it.act; this.followMul = it.real ? 1.25 : (this.live.type && this.live.type.id === 'vote' ? 1.3 : 1.15); if (it.real) modFire(this.g, 'shiji30', '本当の指示:' + (it.act === 'guard' ? 'ガード' : 'こうげき')); }
        if (it.owner === 'shiji') { const gob = this.enemies.find(e => e.id === 'shiji' && e.alive); if (gob) gob.followed++; }
        return { k: 'follow', act: it.act };
      }
      case 'arashi': {
        if (it.owner === 'troll') { const t = this.enemies.find(e => e.id === 'troll' && e.alive); this.feed.remove(id, 'read'); if (t) { t.read = (t.read || 0) + 1; const X = BATTLE_EXT.troll; if (X && X.onRead) X.onRead(t, this); } return { k: 'read' }; }
        if (!it.owner && devOn(this.live, 'voice')) { const c = voiceAmount(this.live, it); this.feed.remove(id, 'read'); this.live.coinsIn += c; this.live.donors = this.live.donors || {}; this.live.donors['声を変えた荒らし'] = (this.live.donors['声を変えた荒らし'] || 0) + c; return { k: 'voice', coins: c, text: `声を変えて読んだ ${c}銭` }; }
        this.feed.remove(id, 'block'); this.live.blocks++;
        let r = { k: 'block' };
        if (this.live.blocks > P.blockFree) { this.save.rep = Math.max(-100, this.save.rep - P.blockCostR); this.save.flame = Math.min(100, this.save.flame + P.blockCostB); r = { k: 'block.cost' }; }
        return r;
      }
      case 'neta': {
        if (it.used) return { k: 'none' };
        this.spoiled = true; if (this.live.type && this.live.type.id === 'shoken') this.live.shokenSpoiled = true; this.live.addHeat(-10); this.feed.remove(id, 'view');
        const e = this.alive('enemy')[0]; const d = e ? e.data : ENEMIES.mugon;
        const wk = e ? Object.keys(e.weak).map(elemName).join('・') || 'なし' : '?';
        this.hintText = `${e ? e.name : '敵'}  弱点: ${wk}  撮れ高: ${d.hint}`;
        return { k: 'spoil', text: this.hintText };
      }
      case 'regular': return this.tapRegular(it);
      default: return { k: 'none' };
    }
  }
  tapRegular(it) {
    const id = it.regId;
    if (id === 'nanashi') {
      if (this.nanashiHint) return { k: 'none' };
      if (it.hint || this.live.kessoku) {
        this.nanashiHint = true; this.feed.remove(it.id, 'hint');
        const e = this.alive('enemy')[0];
        const wk = e ? Object.keys(e.weak).map(elemName).join('・') : '';
        this.hintText = e ? `${e.name}は ${wk || 'なし'} が弱点らしい。${e.data.hint}` : null;
        return { k: 'hint', text: this.hintText };
      }
      return { k: 'none' };
    }
    if (id === 'haha') {
      if (this.hahaUsed) return { k: 'none' }; this.hahaUsed = true;
      for (const a of this.alive('ally')) a.hp = Math.min(a.maxHp, a.hp + Math.floor(a.maxHp * 0.05));
      this.feed.remove(it.id, 'read'); return { k: 'haha' };
    }
    if (id === 'migihidari') { this.followAct = it.act || 'attack'; this.followMul = 1.25; this.feed.remove(it.id, 'follow'); return { k: 'follow', act: this.followAct }; }
    if (!this.g) return { k: 'none' };
    this.regTapped = this.regTapped || {}; if (this.regTapped[id] && this.regTapped[id] >= 1) return { k: 'none' };   // 1 戦闘に 1 回ずつ
    this.regTapped[id] = 1; this.feed.remove(it.id, 'read');
    return tapEffect({ g: this.g, b: this, it });
  }
  onFeedGone(it, why) {
    if (why !== 'expire') return;
    if (it.kind === 'odai') { this.skipRun++; if (this.skipRun >= 3) this.live.lose(P.odaiSkipV, 'skip'); }
    if (it.kind === 'shiji' && it.owner !== 'shiji') this.unfollowedShiji++;
    if (it.kind === 'arashi' && it.owner === 'arashi') { const b = this.enemies.find(e => e.id === 'arashi' && e.alive); if (b) b.unblocked++; }
  }

  // ---- ダメージ ----
  hitChance(a, d) { return Math.max(0.7, Math.min(0.99, 0.95 + (a.spd - d.spd) / 400 + (a.side === 'ally' && this.tn ? (this.tn.hit || 0) : 0))); }
  calc(att, def, { pw, kind, elem = 'phys' }) {
    const A = kind === 'mag' ? att.mag * this.buffMul(att, 'mag') : att.atk * this.buffMul(att, 'atk');
    const raw = A * pw / 100;
    return { raw, A };
  }
  damage(att, tgt, { pw, kind, elem = 'phys', forceCrit = null, noCrit = false }) {
    const ally = att.side === 'ally';
    let crit = false;
    if (ally && this.critNow && forceCrit == null && !noCrit) forceCrit = true;   // てぇてぇ「数字と編集」:次の行動が会心
    if (!noCrit) { const cp = Math.max(0, Math.min(P.critMax, P.critBase + (att.ei || 0) / P.critEiDiv + (ally && this.tn && this.tn.ally ? (this.tn.ally.crit || 0) : 0))); crit = forceCrit != null ? forceCrit : this.rng.next() < (ally ? cp : 0.04); }
    const defv = tgt.def * (tgt.side === 'ally' ? this.buffMul(tgt, 'def') : 1) * (crit ? 0.5 : 1);
    const { raw } = this.calc(att, tgt, { pw, kind });
    let base = kind === 'mag' ? raw - defv / 4 : raw - defv / 2;
    base = Math.max(base, raw * 0.15);
    let mul = 1;
    let weak = false;
    if (ally) { mul *= this.mvA() * (1 + this.live.heat / P.heatDiv) * (att.guest ? 1 : this.songMul || 1); }
    const em = tgt.weak && tgt.weak[elem]; if (em) { mul *= em; weak = em > 1; }
    if (tgt.data && tgt.data.physMul && kind === 'phys') mul *= tgt.data.physMul;
    if (crit) mul *= P.critMul;
    let mb = ally ? this.commentBuff() * this.buffMul(att, 'dmg') : this.buffMul(att, 'dmg');
    if (ally && this.followAct) mb *= 1;           // 指示の ×1.15 は行動側で掛ける
    if (!ally && tgt.st.appealed) mul *= P.appealWeak;
    if (!ally && tgt.st.guard) mul *= P.guardMul;
    mb = Math.max(0.5, Math.min(2.0, mb)); mul *= mb;
    if (!ally && att.data && att.data.boss && this.absorbed) mul *= 1 + 0.03 * Math.floor(this.absorbed / 10);
    if (ally && att.st.charge) { mul *= 2; att.st.charge = false; }
    const dmg = Math.max(1, Math.floor(base * mul * (0.9 + 0.2 * this.rng.next())));
    return { dmg, crit, weak };
  }

  // ---- ラウンド解決 ----
  //   roundSteps は 1 行動ずつ止まれる形(歌枠:味方の行動の直前で { who, cmd } を渡して止まり、next(判定) で続ける)。
  //   resolveRound はそれを最後まで回すだけ。歌枠でないときは一度も止まらない。歌枠の判定を渡さなければ「良」(×1.0)
  resolveRound() { const it = this.roundSteps(); let r = it.next(); while (!r.done) r = it.next(null); return r.value; }
  // 歌枠の判定を、次の 1 行動の威力に掛ける(完璧 ×1.15・熱量 +4、外し ×0.9)。j = { r, combo, chorus }
  songApply(j) {
    this.songMul = j ? SONG_MUL[j.r] || 1 : 1; if (!j) return;
    if (j.r === 'perfect') this.live.addHeat(SONG_HEAT);
    if (j.chorus) { this.chorusUp = true; this.log.push({ k: 'sabi' }); if (!this.live.sabiClip) { this.live.sabiClip = 1; this.live.addClip('happen', 20, { ...this.frame('happen'), kind: 'sabi', name: 'サビの大合唱' }); } }
  }
  *roundSteps() {
    if (this.phase !== 'input') return [];
    this.round++; this.log = []; this.phase = 'run'; this.prevAlly = null; this.hitRound = {}; this.teteRound = {};
    const L = this.live;
    const alliesAt = this.alive('ally');
    for (const a of this.allies) { a.st.guard = false; a.st.appealed = false; }
    for (const e of this.enemies) { e.st.guard = false; e.dmgThisRound = 0; }
    if (this.unfollowedShiji > 0) { this.unfollowedShiji = 0; for (const a of alliesAt) a.buffs.push({ stat: 'atk', mul: 0.95, r: 1 }, { stat: 'mag', mul: 0.95, r: 1 }); }
    // 行動表
    const acts = [];
    const yuAsleep = this.sleepYu > 0; if (yuAsleep) { this.sleepYu--; this.log.push({ k: 'text', s: 'ユウは 寝落ちしていて 動けない…(このラウンドは 防御だけ)' }); }
    for (const a of alliesAt) acts.push({ who: a, act: (yuAsleep && a.id === 'yu') ? { cmd: 'guard' } : (this.inputs[a.id] || { cmd: 'guard' }), p: a.spd * (0.9 + 0.2 * this.rng.next()) + 1000 * 0 });
    if (this.round === 2) for (const gu of this.guests) if (gu.alive && gu.real === 'bake') this.betray(gu);
    this.hitBy = {};
    for (const gu of this.guests) if (gu.alive) acts.push({ who: gu, act: { cmd: 'guest' }, p: gu.spd * (0.9 + 0.2 * this.rng.next()) });
    for (const e of this.alive('enemy')) acts.push({ who: e, act: this.enemyAct(e), p: e.spd * this.buffMul(e, 'spd') * (0.9 + 0.2 * this.rng.next()) - 0.001 });
    acts.sort((x, y) => (y.act.first ? 1000 : 0) + y.p - ((x.act.first ? 1000 : 0) + x.p));
    this.roundStartHP = Object.fromEntries(alliesAt.map(a => [a.id, a.hp]));
    // 同じ行動の連続(#11)
    for (const a of alliesAt) { const ia = this.inputs[a.id]; if (ia) { a.last.push(ia.cmd + ':' + (ia.skill || '')); if (a.last.length > 3) a.last.shift(); } }
    for (const x of acts) {
      if (!x.who.alive || this.phase === 'done') continue;
      if (this.alive('ally').length === 0 || this.alive('enemy').length === 0) break;
      if (x.who.guest) this.guestAct(x.who); else if (x.who.side === 'ally') {
        if (RING_CMDS.has(x.act.cmd) && songLive(L)) this.songApply(yield { who: x.who.id, name: x.who.name, cmd: x.act.cmd, skill: x.act.skill || null });
        CB.teteOnAct(this, x.who); this.allyAct(x.who, x.act); this.songMul = 1;
      } else this.enemyDo(x.who, x.act);
    }
    for (const a of alliesAt) if (this.inputs[a.id] && !['swapin', 'tete', 'tetep'].includes(this.inputs[a.id].cmd)) this.lastInputs[a.id] = this.inputs[a.id];
    this.inputs = {};
    // 勝敗
    if (this.alive('enemy').length === 0) return this.finish('win');
    if (this.alive('ally').length === 0) return this.finish('lose');
    if (this.result === 'flee') return this.log;
    this.roundEnd();
    if (this.alive('enemy').length === 0) return this.finish('win');
    if (this.round === 1 && fxK(L, 'weakauto')) { const e = this.enemies.find(x => x.alive && this.save.dex[x.id] && this.save.dex[x.id].seen === 1); if (e) { this.hintText = `${e.name} 弱点: ${Object.keys(e.weak).map(elemName).join('・') || 'なし'}`; this.log.push({ k: 'text', s: `考察班のヨミ「${this.hintText}」` }); modFire(this.g, 'weakauto', '考察:' + this.hintText); } }
    this.phase = 'input'; this.swapUsed = false; this.critNow = false; this.applyStun();
    return this.log;
  }
  roundEnd() {
    const L = this.live;
    // 敵ごとのラウンド末
    for (const e of this.alive('enemy')) {
      if (e.id === 'mugon') { e.idle = e.dmgThisRound > 0 ? 0 : e.idle + 1; if (e.idle >= 3 && !e.split) { e.split = true; this.toreko(e, '99匹に分裂した!', 40); } }
      if (e.id === 'tensai' && e.stolen) { e.stolenR--; if (e.stolenR <= 0) { this.log.push({ k: 'text', s: `${e.name}は 名場面をくわえて逃げた…` }); L.score = Math.max(0, L.score - e.stolen.score); e.alive = false; e.stolen = null; this.log.push({ k: 'gone', who: e.key }); } }
    }
    for (const e of [...this.alive('enemy')]) { const X = BATTLE_EXT[e.id]; if (X && X.roundEnd) X.roundEnd(e, this); }
    CB.crewRoundEnd(this);
    if (this.g && this.g.towerRound) this.g.towerRound(this);   // 第5章:戦闘 1 ラウンドごとの眠気(CH5 §2.3)
    if (!isOffline(this)) {   // 回線落ちのあいだは、熱量・同接・祈り銭・弾幕が止まる
    if (this.chorusUp) { this.chorusUp = false; if (this.alive('enemy').length) this.deviceDanmaku(); }   // 歌枠のサビ:ラウンドの終わりに弾幕 1 回
    // 弾幕(熱量 80 以上)
    if (L.heat >= P.danmakuAt && this.alive('enemy').length) {
      const d = this.feed.danmakuText(); this.feed.flying.push({ text: d.text, born: this.feed.t, len: d.len });
      let dm = Math.floor(d.len * (1 + Math.log10(L.V + 1)) * (devOn(L, 'crt') ? P.desk.crt.dm : 1));   // 古いブラウン管:弾幕の文字 ×1.3
      for (const e of this.alive('enemy')) { let x = dm; if (e.boss) x = Math.min(x, Math.floor(e.maxHp * 0.03)); this.hurt(e, x, { silent: true, from: 'danmaku' }); }
      this.log.push({ k: 'danmaku', text: d.text, dmg: dm });
    }
    // 祈り銭
    if (this.rng.next() < (0.03 + L.heat / 300) * (devOn(L, 'tray') ? P.desk.tray.p : 1)) this.donate();   // 祈り銭の受け皿:来る率 +20%
    // 金の祈り
    if (L.heat >= P.goldAt && !this.goldUsed) {
      this.goldUsed = true; const w = Math.ceil(Math.log10(L.V + 1)); const c = Math.floor(100 * w * w * (1 + 0.5 * (fxK(L, 'gold15') ? 1 : 0)) * (devOn(L, 'tray') && synOn(L, 8) ? sm(L, P.desk.tray.gold) : 1));
      L.coinsIn += c; L.gainU(P.goldV, 0, { why: 'gold' }); L.heat = P.goldBack; L.addClip('gold', 25, this.frame('gold'));
      this.log.push({ k: 'gold', coins: c }); this.tag('heat.high', 8);
    }
    // 同接のいろいろ
    for (const a of this.alive('ally')) { if (a.last.length >= 3 && a.last.every(x => x === a.last[0])) { L.lose(P.repeatLoss, 'repeat'); L.addHeat(-5); this.tag('act.repeat', 8); a.last = []; break; } }
    if (this.trollCount() >= 3) L.lose(P.trollIdle, 'troll');
    if (L.heat >= (L.night && devOn(L, 'ambient') ? P.desk.ambient.pull : 50)) L.gainU(P.pullHeat, 0, { why: 'pull' }); else if (L.heat < 20) L.lose(P.pullHeat, 'pull');
    { let nat = L.kessoku ? P.heatNaturalK : P.heatNatural; if (L.cook && L.cook.fx && L.cook.fx.heatDecay) nat = Math.max(0, nat + L.cook.fx.heatDecay); if (L.night && fxK(L, 'night3')) nat = Math.max(0, nat - 1); if (this.tn && this.tn.heatNat) nat = Math.max(0, nat + this.tn.heatNat); if (L.sleepy && L.clock < L.sleepy.until) nat *= 2; if (this.calmRound) { nat = 0; this.calmRound = false; } L.addHeat(-nat); }
    if (fxK(L, 'gold15') && L.heat >= 90 && !L.sekiyuDone) { L.sekiyuDone = true; L.coinsIn += 3000; L.donors = L.donors || {}; L.donors['石油王'] = (L.donors['石油王'] || 0) + 3000; this.log.push({ k: 'donate', amt: 3000, name: '石油王' }); modFire(this.g, 'gold15', '……(3,000 銭)'); }
    if (L.micOff && L.micOff.rounds > 0) L.micOff.rounds--;
    if (L.ban) L.ban = Math.max(0, L.ban - 5);
    if (L.heat >= 80) this.tag('heat.high', 6); if (L.heat < 20) this.tag('heat.low', 8);
    }
    // 状態の寿命
    if (this.cover) this.cover.left--; for (const a of this.allies) if (a.counter) a.counter.left--;
    for (const b of [...this.allies, ...this.enemies]) { b.buffs.forEach(x => x.r--); b.buffs = b.buffs.filter(x => x.r > 0); if (b.st.confuse) b.st.confuse--; }
    if (this.cry > 0) this.cry--;
    this.emit({ type: 'roundEnd', n: this.round });
    L.advance(8);
    for (const e of this.alive('enemy')) if (e.shown) { /* noop */ }
    this.appealThisRound = 0;
  }
  // 熱量に関係なく弾幕を 1 発(ボスの上限 3% はそのまま)
  deviceDanmaku() {
    const L = this.live, d = this.feed.danmakuText(); this.feed.flying.push({ text: d.text, born: this.feed.t, len: d.len });
    const dm = Math.floor(d.len * (1 + Math.log10(L.V + 1)) * (devOn(L, 'crt') ? P.desk.crt.dm : 1));
    for (const e of this.alive('enemy')) { let x = dm; if (e.boss) x = Math.min(x, Math.floor(e.maxHp * 0.03)); this.hurt(e, x, { silent: true, from: 'danmaku' }); }
    this.log.push({ k: 'danmaku', text: d.text, dmg: dm });
  }
  donate() {
    const L = this.live, w = Math.log10(L.V + 1);
    const odaijin = (this.save.regulars.odaijin && this.save.regulars.odaijin.on) || this.donateBoost;
    const amt = this.rng.weighted(P.coinTable, r => (r[1] + r[2] * w) * (odaijin && r[0] >= 1000 ? 2 : 1))[0];
    L.coinsIn += amt;
    let name = this.feed.pool.length ? this.rng.pick(this.feed.pool).name : '名無しの村人';
    if (odaijin && amt >= 1000) name = 'おだいじん'; else if (amt >= 300 && this.rng.next() < 0.4) name = '名無しの村人';
    L.donors = L.donors || {}; L.donors[name] = (L.donors[name] || 0) + amt; L.lastDonor = name;
    this.log.push({ k: 'donate', amt, name });
    return amt;
  }
  topDonor() { const d = this.live.donors || {}; const ks = Object.keys(d); if (!ks.length) return '名無しの村人'; ks.sort((a, b) => d[b] - d[a]); return ks[0]; }

  hurt(t, dmg, { crit = false, weak = false, from = null, elem = 'phys', by = null, cmd = null, silent = false } = {}) {
    if (!t.alive) return 0;
    if (t.side === 'enemy' && t.boss && this.endure > 0) { if (this.endureMsg !== this.round) { this.endureMsg = this.round; this.log.push({ k: 'text', s: `${t.name}は 塔と一体になっている…ダメージは「塔」に吸われた` }); } this.log.push({ k: 'dmg', to: t.key, side: 'enemy', amount: '塔', crit: false, weak: false }); return 0; }
    if (t.side === 'enemy' && t.capHp != null && t.hp - dmg < t.capHp) dmg = Math.max(0, t.hp - t.capHp);   // 管理人:HP 60% の線までは一撃で割れない(第5章)
    if (t.guest && t.kind === 'kira') dmg = Math.min(dmg, Math.max(0, t.hp - 1));
    if (t.side === 'ally' && !t.guest && this.cover && this.cover.left > 0 && t.id !== this.cover.id) {   // ガルドのかばう(第4章):ダメージを肩代わり ×0.7
      const c = this.allies.find(x => x.id === this.cover.id && x.alive);
      if (c) { this.log.push({ k: 'text', s: `${c.name}が ${t.name}を かばった!` }); this.emit({ type: 'cover' }); if (t.id === 'yu') CB.teteGain(this, 20, 'cover'); dmg = Math.floor(dmg * 0.7); t = c;
        const sa = this.save.party.find(p => p.id === c.id); const gear = sa && sa.equip && sa.equip.x; if (gear === 'gard_saya' && by) { const en = this.enemies.find(x => x.id === by && x.alive); if (en) { const rr = this.damage(c, en, { pw: 80, kind: 'phys', noCrit: true }); this.hurt(en, rr.dmg, { by: c.id, cmd: 'counter' }); } } }
    }
    if (t.side === 'ally' && t.counter && t.counter.left > 0 && dmg > 0 && by) { const en = this.enemies.find(x => x.id === by && x.alive); if (en) { const rr = this.damage(t, en, { pw: t.counter.pw, kind: 'phys', noCrit: true }); this.hurt(en, rr.dmg, { by: t.id, cmd: 'counter' }); } }
    if (t.side === 'ally' && !t.guest && dmg >= t.hp && t.hp > 1 && !this.coverUsed && fxK(this.live, 'cover')) { this.coverUsed = true; dmg = t.hp - 1; this.log.push({ k: 'text', s: `古株のトメが かばった! ${t.name}は HP 1 で残った` }); modFire(this.g, 'cover', 'かばいました'); }
    const before = t.hp; t.hp = Math.max(0, t.hp - dmg);
    if (t.side === 'enemy' && t.data && t.data.fleeAt && t.hp > 0 && t.hp <= t.maxHp * t.data.fleeAt) { t.hp = 0; this.log.push({ k: 'text', s: `${t.name}「凸待ちの続きは奥でな。わしは、待つのは得意じゃ」` }); }
    if (t.side === 'enemy') t.dmgThisRound = (t.dmgThisRound || 0) + dmg;
    if (t.asleep && t.side === 'enemy' && from !== 'danmaku') { t.asleep = false; this.log.push({ k: 'text', s: `${t.name}は 目を覚ました` }); }
    this.log.push({ k: 'dmg', to: t.side === 'ally' ? t.id : t.key, side: t.side, amount: dmg, crit, weak });
    this.emit({ type: 'dmg', from: by, to: t.id, toSide: t.side, amount: dmg, elem, crit, weak });
    if (t.side === 'ally' && !t.guest && t.id !== 'gard' && dmg > 0) this.emit({ type: 'dmgNg', to: t.id });   // お題「ガルド以外ノーダメ」
    if (t.side === 'ally') CB.fateOnHurt(this, t, before - t.hp);
    if (crit) this.live.addHeat(8);
    if (t.side === 'ally') {
      if (dmg >= t.maxHp * 0.3) this.live.addHeat(6);
      if (dmg >= t.maxHp * P.desk.facecam.hit && devOn(this.live, 'facecam') && this.faceRound !== this.round) { this.faceRound = this.round; this.faceAccident(); }   // 顔出しカメラ:顔が映った事故
      if (!this.pinched && t.hp > 0 && t.hp <= t.maxHp * 0.25) { this.pinched = true; this.live.gainU(P.pinch, 0, { why: 'pinch' }); this.tag('hero.hpLow', 10); }
    }
    if (t.hp <= 0) {
      t.alive = false; t.hp = 0;
      if (t.side === 'enemy') this.onEnemyDown(t, { by, elem, crit, cmd });
      else { this.log.push({ k: 'down', who: t.id }); this.tag('ally.down', 8); }
    }
    return before - t.hp;
  }
  faceAccident() {
    const L = this.live, F = P.desk.facecam, k = synOn(L, 4) ? Math.max(0, F.flame - (F.flame - F.flameSyn) * (sa(L, 1))) : F.flame;
    if (this.g) this.g.flameUp(k); else this.save.flame = Math.min(100, this.save.flame + k);
    L.addHeat(F.heatLoss); this.log.push({ k: 'text', s: `顔が映った事故! 炎上度 +${+k.toFixed(1)} / 熱量 ${F.heatLoss}` }); this.reactions.push({ k: 'flame', d: k });
  }
  onEnemyDown(e, { by, elem, crit, cmd }) {
    if (!this.alive('enemy').length) this.finisher = by;   // とどめを刺した側(第4章の鉢合わせ:とどめを刺した側が陣を取る)
    this.kills++;
    const aliveBefore = [...this.alive('enemy'), e].map(x => ({ maxHp: x.maxHp }));
    this.emit({ type: 'kill', by, target: e.id, targetMaxHp: e.maxHp, aliveBefore, elem, cmd, crit, overkill: 0 });
    this.log.push({ k: 'down', who: e.key });
    const L = this.live; L.dropCoins = (L.dropCoins || 0) + e.data.coins;
    L.killsBySpecies[e.id] = (L.killsBySpecies[e.id] || 0) + 1;
    if (L.killsBySpecies[e.id] > P.H.workOver) { /* 作業配信:旬度を下げる */ L.workPenalty = (L.workPenalty || 0) + P.H.work; L.Vmax = Math.max(L.vfloor, L.Vmax * 0.97); }
    if (crit) { L.addClip('crit', 10, this.frame('crit')); }
    if (e.id === 'sutema' && elem === 'fire') this.toreko(e, '「案件じゃないです!」と焼けながら言った', 40, true);
    if (e.id === 'samune' && this.round <= 1) this.toreko(e, '本当の小ささが映った「サムネと違う!」', 40, true);
    if (e.id === 'tensai' && e.stolen) { const s = e.stolen; L.score += s.score * 0.5; this.log.push({ k: 'text', s: `くわえられた名場面を取り返した!(×1.5)` }); L.addClip('toreko', 0, this.frame('recover')); e.stolen = null; this.toreko(e, '転載カラスから名場面を取り返した', 0, true); }
    if (e.id === 'mugon') { if (e.split) this.log.push({ k: 'text', s: '「99人が退出しました」' }); }
    if (e.id === 'anti') { this.save.flame = Math.max(0, this.save.flame - 2); this.toreko(e, '論破!', 40, true); }
    { const X = BATTLE_EXT[e.id]; if (X && X.onDown) X.onDown(e, this, { by, elem, crit, cmd }); }
    if (e.boss) this.onBossDown(e);
  }
  onBossDown(e) {
    const back = Math.floor(this.absorbed * 1.2);
    if (back > 0) { this.live.gainRaw(back, 'boss.return'); this.log.push({ k: 'text', s: `取りこまれていた ${back} 人が戻ってきた!` }); }
    this.absorbed = 0;
  }
  // 撮れ高行動
  toreko(e, text, score, allowCount = true) {
    const key = e.id; const L = this.live;
    this.log.push({ k: 'toreko', who: e.key, s: text });
    this.reactions.push({ k: 'toreko', id: e.id });
    const first = !this.save.dex[key] || !this.save.dex[key].toreko;
    if (!this.save.dex[key]) this.save.dex[key] = { seen: 0, beat: 0, toreko: false };
    this.save.dex[key].toreko = true;
    if (this.torekoDone.has(key + ':' + e.idx)) return;
    this.torekoDone.add(key + ':' + e.idx);
    L.gainU(P.toreko, P.torekoFlat, { why: 'toreko' }); L.addHeat(20); L.torekoCount++;
    if (score && first && L.type && L.type.id === 'shoken') score += P.types.shoken.firstScore;
    if (score) L.addClip('toreko', score * (this.spoiled ? 0.5 : 1), this.frame('toreko'));
    this.tag('toreko', 10);
    this.firstToreko = first;
  }

  // ---- 味方の行動 ----
  allyAct(a, act) {
    const L = this.live;
    if (a.st.confuse > 0 && this.rng.next() < 0.5) {
      const tgt = this.rng.pick(this.alive('ally').filter(x => x !== a).concat([a]));
      this.log.push({ k: 'text', s: `${a.name}は 混乱して ${tgt.name}を殴った!` });
      const r = this.damage(a, tgt, { pw: 60, kind: 'phys', noCrit: true }); this.hurt(tgt, Math.max(1, Math.floor(r.dmg * 0.4)), { by: a.id }); return;
    }
    const cmd = act.cmd; this.curAct = act;
    for (const e of this.alive('enemy')) { const X = BATTLE_EXT[e.id]; if (X && X.onAllyCmd) X.onAllyCmd(e, this, cmd); }
    this.emit({ type: 'act', actor: a.id, side: 'ally', cmd, skill: act.skill || null, elem: act.skill ? SKILLS[act.skill].elem || 'phys' : 'phys', target: act.target });
    this.critNow = this.critActs > 0 && (cmd === 'attack' || cmd === 'prayer' || (cmd === 'skill' && ['phys', 'mag'].includes((SKILLS[act.skill] || {}).kind))); if (this.critNow) this.critActs--;
    // 指示に従った行動か
    let mulFollow = 1;
    if (this.followAct) {
      const ok = this.followAct === 'any' || this.followAct === cmd || (this.followAct === 'skill' && cmd === 'skill') || (this.followAct === 'attack' && (cmd === 'attack' || cmd === 'skill')) || (this.followAct === 'heal' && (act.skill === 'choi' || act.skill === 'mato' || cmd === 'item'));
      if (ok) { mulFollow = this.followMul; this.log.push({ k: 'text', s: '指示に従った!' }); this.followAct = null; }
    }
    switch (cmd) {
      case 'attack': { const t = this.pickEnemy(act.target); if (!t) break; this.log.push({ k: 'act', who: a.id, s: `${a.name}の こうげき!`, fx: 'slash', to: t.key }); this.strike(a, t, { pw: 100, kind: 'phys', cmd, mulFollow }); break; }
      case 'skill': this.doSkill(a, act, mulFollow); break;
      case 'appeal': this.doAppeal(a); break;
      case 'guard': a.st.guard = true; L.addHeat(fxK(L, 'guardheat') || devOn(L, 'ambient') ? 2 : -3); this.log.push({ k: 'act', who: a.id, s: `${a.name}は 身をまもっている` }); break;
      case 'item': this.doItem(a, act); break;
      case 'prayer': this.doPrayer(a, act); break;
      case 'flee': this.doFlee(a); break;
      case 'idle': this.log.push({ k: 'text', s: `${a.name}は キラの配信に見入っている…` }); break;
      case 'swapin': a.st.guard = true; this.log.push({ k: 'text', s: `${a.name}は 交代して 身がまえている` }); break;
      case 'tete': case 'tetep': CB.teteDo(this, a, cmd === 'tete' ? act : (act.pair ? act : { pair: null })); break;
      case 'sweep': { const t = this.alive('enemy')[0]; if (!t) break; this.log.push({ k: 'act', who: a.id, s: `${a.name}の なぎ払い!(4つの札ぜんぶ)`, fx: 'slash', to: t.key }); this.strike(a, t, { pw: 55, kind: 'phys', cmd: 'attack', sweep: true, mulFollow }); break; }
      case 'totsuru': { const X = BATTLE_EXT.tanuki_b; if (X && X.totsuru) X.totsuru(a, this); break; }
    }
  }
  // 第3章のボス:ランタンで方角の札を 1 つ照らす(フリー行動。燃料 -10)。ボスがいれば、そのラウンドは火・光が弱点
  canFlash() { return !!this.dirs && this.phase === 'input' && ensureCh3(this.save).lantern.fuel >= 10; }
  flash(dir) {
    if (!this.canFlash()) return false;
    const l = ensureCh3(this.save).lantern; l.fuel -= 10; const X = BATTLE_EXT.utsuranai; this.emit({ type: 'act', actor: 'yu', side: 'ally', cmd: 'flash' });
    return X && X.onFlash ? X.onFlash(this, dir) : false;
  }
  pickEnemy(idx) { let t = idx != null ? this.enemies[idx] : null; if (!t || !t.alive) t = this.enemies.find(e => e.alive); return t; }
  strike(a, t, { pw, kind, elem = 'phys', cmd, mulFollow = 1, name = null, p = 1, skill = null, all = false, sweep = false }) {
    if (t.dodge && kind === 'phys') { t.dodge = false; this.log.push({ k: 'text', s: `${t.name}は 木の葉を身代わりにした!` }); this.log.push({ k: 'miss', to: t.key }); return 0; }
    { const X = BATTLE_EXT[t.id]; if (X && X.beforeHit && X.beforeHit(t, a, this, { kind, elem, cmd, skill }) === true) return 0; }
    let hm = 1; { const X = BATTLE_EXT[t.id]; if (X && X.hitFilter) { hm = X.hitFilter(t, a, this, { kind, elem, cmd, skill, all, sweep }); if (!hm) return 0; } }
    if (a.side === 'ally' && !a.guest) { this.hitBy[t.key] = true; CB.teteOnHit(this, a, t); }
    if (a.guest && this.hitBy[t.key]) this.emit({ type: 'assist' });
    if (kind === 'phys' && this.rng.next() > this.hitChance(a, t) * (1 - 0.03 * this.trollCount())) { this.log.push({ k: 'miss', to: t.key }); this.tag('miss', 6); return 0; }
    const r = this.damage(a, t, { pw, kind, elem });
    let d = Math.floor(r.dmg * mulFollow * hm);
    if (a.id === 'yu' && elem === 'fire' && !this.firstTarget.has(t.key)) { d = Math.floor(d * SKILLS.fire.firstMul); this.firstTarget.add(t.key); }
    if (r.weak && !this.weakDone) { this.weakDone = true; L_heat(this.live, 5); }
    this.hurt(t, d, { crit: r.crit, weak: r.weak, by: a.id, elem, cmd });
    if (r.crit) { this.tag('crit', 8); }
    return d;
  }
  doSkill(a, act, mulFollow) {
    const sk = SKILLS[act.skill]; if (!sk || !this.canSkill(a, act.skill)) { this.log.push({ k: 'text', s: 'MPが足りない!' }); return; }
    a.mp -= sk.mp;
    const L = this.live;
    this.log.push({ k: 'act', who: a.id, s: `${a.name}の ${sk.name}!` });
    if (CREW_KINDS.has(sk.kind)) { CB.crewSkill(this, a, act, sk, mulFollow); return; }
    switch (sk.kind) {
      case 'phys': case 'mag': {
        if (sk.tgt === 'rand3') { for (let i = 0; i < 3; i++) { const t = this.rng.pick(this.alive('enemy')); if (!t) break; this.strike(a, t, { pw: sk.pw, kind: sk.kind, elem: sk.elem || 'phys', cmd: 'skill', mulFollow, all: true }); } break; }
        const t = this.pickEnemy(act.target); if (!t) break;
        this.log.push({ k: 'fx', fx: sk.elem === 'fire' ? 'fire' : 'slash', to: t.key });
        for (let h = 0; h < (sk.hits || 1) && t.alive; h++) this.strike(a, t, { pw: sk.pw, kind: sk.kind, elem: sk.elem || 'phys', cmd: 'skill', mulFollow, skill: act.skill });
        break;
      }
      case 'charge': a.st.charge = true; L.addHeat(sk.heat); this.log.push({ k: 'text', s: `${a.name}は 次の攻撃に力をためた!` }); break;
      case 'heal': {
        const targets = sk.tgt === 'allies' ? this.alive('ally') : [this.allies.find(x => x.id === act.target && x.alive) || this.alive('ally').sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0]];
        for (const t of targets) {
          const h = Math.floor(a.mag * sk.pw / 100 * this.mvA() * (this.songMul || 1) * (0.95 + 0.1 * this.rng.next()) * (1 + (this.tn && this.tn.ally ? (this.tn.ally.heal || 0) : 0)));
          t.hp = Math.min(t.maxHp, t.hp + h);
          this.log.push({ k: 'heal', to: t.id, amount: h });
          this.emit({ type: 'heal', from: a.id, to: t.id, amount: h, side: 'ally' }); CB.teteOnHeal(this, a, t);
        }
        break;
      }
      case 'scan': { const t = this.pickEnemy(act.target); if (t) { this.scanText = t.decoy ? `${t.name}は 葉っぱだ!` : (this.enemies.some(x => x.decoy && x.alive) ? `${t.name}は 本物だ!` : `${t.name} HP ${t.hp}/${t.maxHp}`); this.log.push({ k: 'text', s: this.scanText }); const X = BATTLE_EXT[t.id]; if (X && X.onScan) X.onScan(t, this); } break; }
      case 'steal': {
        const t = this.pickEnemy(act.target); if (!t) break;
        if (t.stolenFrom || t.decoy) { this.log.push({ k: 'text', s: 'もう 何も持っていない…' }); break; }
        t.stolenFrom = true; const c = Math.max(1, Math.floor((t.data.coins || 5) * 0.6)); L.dropCoins = (L.dropCoins || 0) + c;
        this.log.push({ k: 'text', s: `${a.name}は ${t.name}から ${c}銭 ぬすんだ!` }); L.addHeat(3); break;
      }
    }
  }
  doAppeal(a) {
    const L = this.live; this.appealCount++; this.appealedRound = this.round;
    const n = this.appealCount;
    const inc = devOn(L, 'sampler') ? 15 + P.desk.sampler.heat : n === 1 ? 15 : n === 2 ? 8 : 3;   // サンプラー:+5。2 回目以降の減りがなくなる
    L.addHeat(inc + (a.ei >= 30 ? 5 : 0));
    if (devOn(L, 'sampler') && synOn(L, 12) && this.alive('enemy').length) this.deviceDanmaku();   // サンプラー+ブラウン管:アピールのたびに弾幕 1 発
    L.gainU(n === 1 ? P.appeal : n === 2 ? P.appeal / 2 : 0, 0, { why: 'appeal' });
    a.st.appealed = true; this.tag('act.appeal', 8);
    this.log.push({ k: 'act', who: a.id, s: `${a.name}は 決めポーズ!` });
    for (const e of this.alive('enemy')) {
      if (e.id === 'tanuki' && e.asleep) { e.asleep = false; this.toreko(e, '寝ていたタヌキが踊り出した!', 40); L.addHeat(20); for (const al of this.alive('ally')) al.buffs.push({ stat: 'dmg', mul: 1.1, r: 3 }); this.log.push({ k: 'text', s: '味方の攻撃力が 3ラウンド 上がった!' }); e.skipNext = true; }
    }
    if (this.cry > 0 && this.absorbed > 0) { const back = Math.floor(this.absorbed * 0.5); this.absorbed -= back; L.gainRaw(back, 'cry.return'); this.log.push({ k: 'text', s: `取りこまれた視聴者が ${back} 人 先に戻ってきた!` }); }
  }
  doItem(a, act) {
    const it = ITEMS[act.item]; if (!it || !(this.save.items[act.item] > 0)) { this.log.push({ k: 'text', s: '道具がない!' }); return; }
    this.save.items[act.item]--; if (this.save.items[act.item] <= 0) delete this.save.items[act.item];
    this.log.push({ k: 'act', who: a.id, s: `${a.name}は ${it.name}を使った` });
    if (it.fuel) { const l = ensureCh3(this.save).lantern; l.fuel = Math.min(100, l.fuel + it.fuel); l.on = true; this.log.push({ k: 'text', s: 'ランタンに油をさした' }); return; }
    if (it.atk) { const t = this.pickEnemy(act.target); if (t) { this.log.push({ k: 'fx', fx: it.atk.elem === 'thunder' ? 'light' : 'slash', to: t.key }); this.strike(a, t, { pw: it.atk.pw, kind: 'mag', elem: it.atk.elem, cmd: 'item' }); } return; }
    const tg = this.allies.find(x => x.id === act.target) || a;
    if (it.hp) { if (tg.alive) { tg.hp = Math.min(tg.maxHp, tg.hp + it.hp); this.log.push({ k: 'heal', to: tg.id, amount: it.hp }); this.emit({ type: 'heal', from: a.id, to: tg.id, amount: it.hp, side: 'ally' }); } }
    if (it.hpAll) for (const t of this.alive('ally')) { t.hp = Math.min(t.maxHp, t.hp + it.hpAll); this.log.push({ k: 'heal', to: t.id, amount: it.hpAll }); this.emit({ type: 'heal', from: a.id, to: t.id, amount: it.hpAll, side: 'ally' }); }
    if (it.mp) tg.mp = Math.min(tg.maxMp, tg.mp + it.mp);
    if (it.rev && !tg.alive) { tg.alive = true; tg.hp = Math.max(1, Math.floor(tg.maxHp * it.rev)); this.log.push({ k: 'heal', to: tg.id, amount: tg.hp }); }
    if (it.cure) { tg.st.confuse = 0; }
    if (it.heat) this.live.addHeat(it.heat);
    if (it.zz && this.live && this.live.sleep != null) this.live.sleep = Math.max(0, this.live.sleep + it.zz);
    if (it.back && this.g && this.g._tower) this.g._tower.energy = this.live.clock + it.back.min * 60;
    if (it.tarot) { const lu = this.alive('ally').find(x => x.id === 'luna'); for (const x of this.alive('ally')) x.buffs.push({ stat: 'atk', mul: 1.1, r: 3 }, ...(lu ? [{ stat: 'mag', mul: 1.1, r: 3 }] : [])); this.log.push({ k: 'text', s: lu ? 'ルナ「あら、いい運勢」(味方全体 攻・魔 +10% 3 ラウンド)' : '味方全体 攻 +10% 3 ラウンド' }); }
  }
  prayerBelt() { return Math.max(0, this.live.coinsIn - this.live.coinsSpent); }
  prayerCost(k) { return Math.floor(P.prayer[k].cost * (1 - 0.1 * (fxK(this.live, 'pray10') ? 1 : 0))); }
  prayerTiers() { return ['s', 'm', 'l'].map(k => ({ k, cost: this.prayerCost(k), ok: !this.prayerUsed && this.prayerBelt() >= this.prayerCost(k) })); }
  doPrayer(a, act) {
    const tier0 = P.prayer[act.tier]; const L = this.live; const tier = tier0 && { ...tier0, cost: Math.floor(tier0.cost * (1 - 0.1 * (fxK(L, 'pray10') ? 1 : 0))) };
    if (!tier || this.prayerUsed || this.prayerBelt() < tier.cost) { this.log.push({ k: 'text', s: '祈り銭が足りない!' }); return; }
    this.prayerUsed = true; L.coinsSpent += tier.cost;
    const nm = this.topDonor();
    const label = `${nm}さんの ${tier.cost.toLocaleString()}銭${act.tier === 's' ? '斬り' : act.tier === 'm' ? 'の雨' : '、全部のせ'}`;
    this.log.push({ k: 'act', who: a.id, s: label, fx: 'light' });
    this.emit({ type: 'act', actor: a.id, side: 'ally', cmd: 'prayer', skill: null, elem: act.tier === 'm' || act.tier === 'l' ? 'light' : 'phys' });
    const elem = act.tier === 'm' || act.tier === 'l' ? 'light' : 'phys';
    const kind = act.tier === 's' ? 'phys' : 'mag';
    const A = { ...a, atk: Math.max(a.atk, a.mag) , mag: Math.max(a.atk, a.mag) };
    const targets = act.tier === 'm' ? this.alive('enemy') : [this.pickEnemy(act.target)];
    for (const t of targets) { if (!t) continue; let hm = 1; { const X = BATTLE_EXT[t.id]; if (X && X.hitFilter) { hm = X.hitFilter(t, a, this, { kind, elem, cmd: 'prayer', all: act.tier === 'm' }); if (!hm) continue; } } const r = this.damage(A, t, { pw: tier.p, kind, elem }); this.hurt(t, Math.max(1, Math.floor(r.dmg * hm)), { crit: r.crit, weak: r.weak, by: a.id, elem, cmd: 'prayer' }); }
    L.gainU(P.prayerV * (act.tier === 'l' ? 2 : 1), 0, { why: 'prayer' }); if (tier.heat) L.addHeat(tier.heat); else L.addHeat(15);
    this.tag('heat.high', 6);
  }
  doFlee(a) {
    if (this.boss) { this.log.push({ k: 'text', s: 'ボス戦からは にげられない!' }); return; }
    if (this.rule === 'noflee') { this.log.push({ k: 'text', s: `${this.ruleWhy || '縛り中'}:にげられない!` }); return; }
    const L = this.live;
    if (this.rng.next() < 0.7) {
      L.lose(P.fleeLoss, 'flee'); L.addHeat(-20); L.fleeCount++; this.result = 'flee'; this.phase = 'done';
      if (L.fleeCount === 3) { this.save.flame = Math.min(100, this.save.flame + 2); this.reactions.push({ k: 'flame', d: 2, s: 'ビビり勇者' }); }
      this.log.push({ k: 'text', s: 'うまく にげきれた' }); this.finalize('flee');
    } else this.log.push({ k: 'text', s: 'にげられなかった!' });
  }

  // ---- ゲスト(凸の人)の行動(AI。CH2_3 §5.5) ----
  guestAct(gu) {
    const L = this.live, foes = this.alive('enemy').filter(e => !e.decoy);
    this.emit({ type: 'act', actor: 'guest', side: 'guest', cmd: 'guest', skill: null, elem: 'phys', target: null });
    const hitWeak = pw => { const t = [...foes].sort((p, q) => p.hp - q.hp)[0]; if (!t) return; this.log.push({ k: 'act', who: 'guest', s: `${gu.name}の こうげき!`, fx: 'slash', to: t.key }); this.strike(gu, t, { pw, kind: 'phys', cmd: 'attack' }); };
    if (gu.kind === 'ouen') {
      gu.cheer = Math.min(3, gu.cheer + 1); this.log.push({ k: 'act', who: 'guest', s: `${gu.name}の エール!` });
      for (const a of this.alive('ally')) a.buffs.push({ stat: 'atk', mul: 1 + 0.05 * gu.cheer, r: 2 }, { stat: 'mag', mul: 1 + 0.05 * gu.cheer, r: 2 });
      const low = this.alive('ally').filter(a => a.hp / a.maxHp <= 0.4).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
      if (low) { const h = Math.floor(gu.mag * 0.6 * this.mvA() + 6); low.hp = Math.min(low.maxHp, low.hp + h); this.log.push({ k: 'heal', to: low.id, amount: h }); this.emit({ type: 'heal', from: 'guest', to: low.id, amount: h, side: 'ally' }); }
    } else if (gu.kind === 'kira') kiraAct(this, gu, foes);
    else if (gu.kind === 'strong') hitWeak(90);
    else if (gu.kind === 'kosan') {
      if (gu.who === 'haha') for (const a of this.alive('ally')) { const h = Math.floor(a.maxHp * 0.03); a.hp = Math.min(a.maxHp, a.hp + h); }
      if (gu.who === 'migihidari') { this.followMul = Math.max(this.followMul, 1.4); }
      this.log.push({ k: 'act', who: 'guest', s: `${gu.name}の 応援!` }); hitWeak(60);
    }
  }
  // 化け狸の裏切り(§5.6):煙 → 敵の列へ。同接の 8% を親分への上納として持っていく
  betray(gu) {
    const L = this.live; gu.alive = false; this.guests = this.guests.filter(x => x !== gu); this.save.guest = null;
    const idx = this.enemies.length, e = makeEnemy('bake', idx); e.key = 'bake' + idx; e.carry = Math.floor(L.V * P.totsu.betray.steal);
    L.lose(P.totsu.betray.steal, 'betray'); L.stolenForBoss = (L.stolenForBoss || 0) + e.carry; this.enemies.push(e);
    this.log.push({ k: 'text', s: `ぽん! ${gu.name}は 化け狸だった! 同接 ${e.carry} を持っていかれた` }); this.tag('totsu.betray', 10);
    this.emit({ type: 'betray' }); this.reactions.push({ k: 'betray' });
  }
  // 敵が自分から去る(撮れ高行動。勝利扱い)
  vanish(e, text, score = 40, coinMul = 1) {
    this.toreko(e, text, score); e.alive = false; this.log.push({ k: 'gone', who: e.key }); this.kills++;
    this.emit({ type: 'kill', by: 'toreko', target: e.id, targetMaxHp: e.maxHp, aliveBefore: [{ maxHp: e.maxHp }], elem: 'phys', cmd: 'toreko', crit: false, overkill: 0 });
    this.live.dropCoins = (this.live.dropCoins || 0) + e.data.coins * coinMul;
  }
  endGuests(result) {
    const sv = this.save, gu = this.guests[0], L = this.live; if (!gu && !sv.guest) return;
    if (gu && !gu.alive) { sv.guest = null; L.addHeat(P.totsu.guest.downHeat); L.lose(P.totsu.guest.downV, 'guest.down'); this.reactions.push({ k: 'guestDown' }); return; }
    if (gu && sv.guest) { sv.guest.hp = gu.hp; if (result === 'win') sv.guest.left--; if (sv.guest.left <= 0) this.reactions.push({ k: 'guestLeave', g: sv.guest }); }
  }

  // ---- 敵の行動 ----
  enemyAct(e) {
    const r = this.round;
    if (e.skipNext) { e.skipNext = false; return { kind: 'none' }; }
    if (e.asleep) return { kind: 'sleep' };
    { const X = BATTLE_EXT[e.id]; if (X && X.act) { const a = X.act(e, this); if (a) return a; } }
    switch (e.id) {
      case 'mugon': return r % 2 === 0 ? { kind: 'attack', name: '体当たり' } : { kind: 'none' };
      case 'arashi': if (e.unblocked >= 2 && !e.shy) return { kind: 'shy' }; return r % 2 === 0 ? { kind: 'troll' } : { kind: 'attack', name: 'かみつき' };
      case 'shiji': if (e.followed >= 2 && !e.rock) return { kind: 'rock' }; return r % 2 === 0 ? { kind: 'order' } : { kind: 'attack', name: 'なぐる' };
      case 'sutema': return r % 2 === 1 ? { kind: 'spore' } : { kind: 'card' };
      case 'tensai': if (!e.grabbed && r >= 2) return { kind: 'grab' }; return { kind: 'attack', name: 'つつく' };
      case 'samune': return { kind: 'attack', name: '舌' };
      case 'tanuki': return { kind: 'attack', name: '寝返り' };
      case 'doutou': return this.bossAct(e);
      default: return { kind: 'attack', name: 'こうげき' };
    }
  }
  bossAct(e) {
    if (this.cry > 0) return { kind: 'cry' };
    const ratio = e.hp / e.maxHp;
    if (ratio <= 0.25 && !e.cried) { e.cried = true; this.cry = 3; this.bossStream = false; this.feed.bossStream = false; return { kind: 'cry', start: true }; }
    if (ratio < 0.6 && !this.bossStream && ratio > 0.25 && this.absorbed >= 0.5 * this.live.V && !e.streamed) { e.streamed = true; this.bossStream = true; this.feed.bossStream = true; return { kind: 'stream' }; }
    if (this.round % 2 === 0) return { kind: 'absorb' };
    return { kind: 'attack', name: '体当たり' };
  }
  enemyDo(e, act) {
    const L = this.live;
    const pickA = () => { const al = this.alive('ally'); const gs = this.guests.filter(x => x.alive); if (!gs.length) return this.rng.pick(al); return this.rng.weighted([...al, ...gs], x => x.guest ? P.totsu.guest.targetMul : 1); };
    this.emit({ type: 'act', actor: e.id, side: 'enemy', cmd: act.kind, skill: null, elem: 'phys', target: null });
    if (act.kind !== 'none' && act.kind !== 'sleep' && CB.charmAct(this, e)) return;
    { const X = BATTLE_EXT[e.id]; if (X && X.do && X.do(e, act, this, pickA)) return; }
    switch (act.kind) {
      case 'none': return;
      case 'sleep': this.log.push({ k: 'text', s: `${e.name}は ぐっすり眠っている…` }); return;
      case 'attack': {
        const t = pickA(); if (!t) return;
        this.log.push({ k: 'act', who: e.key, s: `${e.name}の ${act.name}!`, fx: 'enemyhit', to: t.id });
        if (this.rng.next() > Math.max(0.75, Math.min(0.99, 0.95 + (e.spd - t.spd) / 400)) * (e.st.blind > 0 ? 0.8 : 1) * (1 - CB.evaOf(t))) { this.log.push({ k: 'miss', to: t.id }); return; }
        const r = this.damage(e, t, { pw: 100, kind: 'phys' }); this.hurt(t, r.dmg, { crit: r.crit, by: e.id, cmd: 'attack' }); return;
      }
      case 'troll': {
        this.log.push({ k: 'act', who: e.key, s: `${e.name}は 荒らしコメントを流した!` });
        const lines = ['へたくそwww', '雑魚勇者', 'つまらん', 'やめちまえ配信']; for (let i = 0; i < 2; i++) this.feed.say({ kind: 'arashi', name: '荒らしコウモリ', text: this.rng.pick(lines), shown: null, owner: 'arashi', life: P.life.normal });
        return;
      }
      case 'shy': e.shy = true; this.log.push({ k: 'text', s: `${e.name}は 自分の荒らしコメントを読み上げてしまった…` }); this.toreko(e, '自分の荒らしを読み上げて、照れて逃げた', 40); e.alive = false; this.log.push({ k: 'gone', who: e.key }); this.kills++; this.emit({ type: 'kill', by: 'toreko', target: e.id, targetMaxHp: e.maxHp, aliveBefore: [{ maxHp: e.maxHp }], elem: 'phys', cmd: 'toreko', crit: false, overkill: 0 }); L.dropCoins = (L.dropCoins || 0) + e.data.coins; return;
      case 'order': {
        this.log.push({ k: 'act', who: e.key, s: `${e.name}の「そこは右!」` });
        this.feed.say({ kind: 'shiji', name: '指示厨ゴブリン', text: 'そこは右!', shown: 'そこは右!', owner: 'shiji', act: 'goblin', life: P.life.normal, hold: false });
        return;
      }
      case 'rock': e.rock = true; this.log.push({ k: 'text', s: `${e.name}は 指示どおり右へ動いて、岩にぶつかった!` }); this.toreko(e, '自分で岩にぶつかった', 40); this.hurt(e, Math.floor(e.maxHp * 0.4), { from: 'self', by: 'self' }); e.skipNext = true; return;
      case 'spore': {
        this.log.push({ k: 'act', who: e.key, s: `${e.name}の 胞子!` });
        for (const t of this.alive('ally')) { const r = this.damage(e, t, { pw: 70, kind: 'mag', noCrit: true }); this.hurt(t, r.dmg, { by: e.id }); if (this.rng.next() < 0.3) { t.st.confuse = 2; this.log.push({ k: 'text', s: `${t.name}は 混乱した!` }); } }
        return;
      }
      case 'card': this.log.push({ k: 'text', s: `${e.name}は「提供:キノコ組合」の札を出した!(映え−5)` }); for (const t of this.alive('ally')) t.ei = Math.max(0, t.ei - 5); this.cardUsed = true; return;
      case 'grab': {
        e.grabbed = true;
        const cand = [...L.clips].sort((x, y) => y.score - x.score)[0];
        if (cand) { L.clips.splice(L.clips.indexOf(cand), 1); e.stolen = cand; } else e.stolen = { kind: 'draft', score: 15, t: L.clock, frame: {} };
        e.stolenR = 3; this.log.push({ k: 'text', s: `${e.name}は 名場面候補をくわえた! 3ラウンドで逃げられる` });
        return;
      }
      case 'absorb': {
        const take = Math.max(0, Math.min(L.V * 0.15, L.V - L.vfloor)); L.lose(take / Math.max(1, L.V), 'absorb'); this.absorbed += take;
        this.log.push({ k: 'act', who: e.key, s: `${e.name}の 吸い取り! 同接 ${Math.floor(take)} をとりこんだ`, fx: 'absorb' }); return;
      }
      case 'stream': this.log.push({ k: 'text', s: `${e.name}は「スライムの配信」を始めた! コメント欄が荒れる` }); this.tag('boss.stream', 30); return;
      case 'cry': if (act.start) this.log.push({ k: 'text', s: `${e.name}は ガチ泣きした…(3ラウンド動けない。アピールで視聴者が戻る)` }); else this.log.push({ k: 'text', s: `${e.name}は 泣いている…` }); return;
    }
  }

  // ---- 終了 ----
  allyHpRatio() { return Object.fromEntries(this.allies.map(a => [a.id, a.alive ? a.hp / a.maxHp : 0])); }
  finish(result) {
    const L = this.live; this.phase = 'done';
    const hpRatio = this.allyHpRatio(); const allAlive = this.allies.every(a => a.alive);
    this.emit({ type: 'end', result, zz: (this.live && this.live.sleep) || 0, hpRatio, allAlive, rounds: this.round, guestAlive: this.guests.length > 0 && this.guests.every(x => x.alive) });
    if (result === 'win') {
      L.gainU(P.win, P.winFlat, { why: 'win' }); this.tag('battle.win', 10);
      const close = Object.values(hpRatio).some(r => r > 0 && r <= 0.1);
      if (close) { L.gainU(P.closeWin, 0, { why: 'closewin' }); L.addHeat(20); L.addClip('closewin', 35, this.frame('closewin')); }
      // 同時達成
      const cleared = this.odaiAll.filter(o => o.status === 'cleared');
      if (cleared.length >= 2) {
        const sum = cleared.reduce((s, o) => s + (o.got ? o.got.dV : 0), 0);
        L.gainRaw(sum * (P.simul - 1), 'simul'); L.addClip('simul', 50, this.frame('simul')); this.simul = cleared.length;
        if (this.bossStream && this.absorbed > 0) { L.gainRaw(this.absorbed, 'gyakuten'); L.addClip('gyakuten', 40, this.frame('gyakuten')); this.log.push({ k: 'text', s: '同接逆転! 視聴者がまとめて寝返った!' }); this.absorbed = 0; this.torekoBossDone = true; this.reactions.push({ k: 'toreko', id: 'doutou' }); L.torekoCount++; if (!this.save.dex.doutou) this.save.dex.doutou = { seen: 1, beat: 0, toreko: false }; this.save.dex.doutou.toreko = true; }
      }
      if (this.bossStream && this.absorbed > 0) this.bossStream = false;
      for (const e of this.enemies) { const d = this.save.dex[e.id] || (this.save.dex[e.id] = { seen: 0, beat: 0, toreko: false }); d.beat++; }
    }
    this.finalize(result);
    return this.log;
  }
  finalize(result) {
    this.offline = 0; this.live.frozen = false;
    if (this.ended) return; this.ended = true;
    const L = this.live; this.heatAtEnd = L.heat;
    // 能力値の書きもどし
    for (const a of [...this.allies, ...this.bench]) { const p = this.save.party.find(x => x.id === a.id); if (p) { p.hp = result === 'lose' ? a.maxHp : Math.max(1, a.hp); p.mp = result === 'lose' ? a.maxMp : a.mp; } }
    // 飽き値:使わなかった種類は -0.10
    const used = new Set(this.odaiAll.map(o => o.cat));
    for (const k of Object.keys(this.save.boredom)) if (!used.has(k)) this.save.boredom[k] = Math.max(0, this.save.boredom[k] - P.boredomDecay);
    // 開いていたお題は戦闘が終わると消える
    this.feed.endBattle(); this.feed.bossStream = false;
    this.endGuests(result);
    if (result === 'lose') for (const e of this.enemies) if (e.boss) { const bl = this.save.bossLoss || (this.save.bossLoss = {}); bl[e.id] = (bl[e.id] || 0) + 1; }
    L.heat = result === 'lose' ? 0 : Math.floor(L.heat * P.heatCarry); if (L.ban) L.ban = Math.max(0, L.ban - 10);
    L.boredom = 0;
    this.result = this.result === 'flee' ? 'flee' : result;
    this.phase = 'done';
    if (result !== 'lose') { for (const e of this.enemies) { const d = this.save.dex[e.id] || (this.save.dex[e.id] = { seen: 0, beat: 0, toreko: false }); void d; } }
  }
  summary() {
    const t = (Date.now() - this.stats.startReal) / 1000;
    return { rounds: this.round, boss: this.boss, result: this.result, candidates: this.stats.candidates, accepted: this.stats.accepted, cleared: this.stats.cleared, failed: this.stats.failed, delays: this.stats.acceptDelays, taps: this.stats.taps, realSec: +t.toFixed(1), enemies: this.enemies.map(e => e.id) };
  }
  // 全滅の種類(§3.7)
  legendLoss() {
    if (!this.boss || this.result !== 'lose') return false;
    const e = this.enemies.find(x => x.boss); if (!e) return false;
    return !this.save.legendLoss[e.id] && this.heatAtEnd >= 70 && e.hp <= e.maxHp * 0.5;
  }
  markLoseHeat() { this.heatAtEnd = this.live.heat; }
}
function L_heat(live, d) { live.addHeat(d); }
