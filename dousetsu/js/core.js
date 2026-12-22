// ゲーム本体の状態機械(§1):DOM を知らない。UI は g.walk / g.interact / g.advance / g.battle* / g.tickFeed を呼び、
// g.onEvent で「何が起きたか」を受けとる。テストの自動プレイも同じ入口を使う。
import { P, ITEMS, ENEMIES, MUSIC, REGULARS, SKILLS, levelFor, subForLevel, statsAt, statsFor, gearClipMul, gearText, EQUIP, skillsOf } from './params.js';
import { KIKAKU, TALK, PICO_INN, SLOT_NAME } from './registry.js';
import { chapterOf, chapterOfKikaku, chapterOfMap, chapterIds, hook } from './chapters.js';
import { RNG, hashStr } from './rng.js';
import { MAPS, DIRV, G } from './maps.js';
import { Live, calcVmax, calcV0, applyHAfter } from './live.js';
import { Feed } from './comments.js';
import { Battle, elemName, isOffline } from './battle.js';
import { settleStream, applyEdit } from './settle.js';
import * as LS from './listeners.js';
import * as SG from './data/ch5/song.js';
import { ensureCh3 } from './data/ch3/ensure.js';
import { ensureCh4 } from './data/ch4/ensure.js';
import { ensureCh5 } from './data/ch5/ensure.js';
import { trustText } from './data/ch3/callout.js';
import { rollHappen, happenPick, happenTick, fireHappen, hstate, banAdd } from './happen.js';
import { RULES as LS_RULES, typesFor, typeG, typeLabel, hkeyOf, newTypeState, ruleBlocks, RULE_CATS, zakoTotal } from './types.js';
import { ensureTrend } from './edit.js';
import { clipChance, updateFlaming, shopMul, apologyChoices, apologyDelta, apologyVerdict } from './flame.js';
import { odaiById, OdaiInst, rewardOf } from './odai.js';
import { newSave, ensureFun, everGot } from './save.js';
import { openChoice, pumpChoice, resolveChoice, dropLive } from './choice.js';
import * as CR from './crew.js';
import * as DK from './desk.js';
import { sceneOf, dueScenes, repairScenes } from './scenes.js';

export { KIKAKU };
const L = (who, t) => ({ who, t }); const PICO = 'ピコ';
const END_SCREEN = new Set([1]);   // クリアすると「章の終わり」の画面が出る章
const SAVE_NG = 'セーブできなかった。端末の空き容量や、ブラウザの設定(シークレット モードなど)を確かめてください';
const WATER = ['hajimari', 'uramori', 'kitsunezaka', 'mayoi_mae'];   // 釣りおじ(モデ)の効く水辺のマップ

export class Game {
  constructor({ store, now = () => Date.now(), onEvent = null } = {}) {
    this.store = store; this.now = now; this.onEvent = onEvent; this.events = [];
    this.save = null; this.mode = 'TITLE'; this.screen = null; this.dlg = null;
    this.live = null; this.feed = null; this.battle = null; this.rng = new RNG(1); this.cleared = new Set();
    this.gtags = new Map(); this.fieldOdai = null; this.battleSym = null; this.settleRes = null; this.vHist = []; this.breakMs = 0;
    this.tapLog = []; this.toastQ = []; this.battleIdx = 0;
    this.settings = {}; this.hrng = new RNG(1); this.planType = { id: 'normal' }; this.pendingLetters = false;
  }
  // ---------- 基本 ----------
  emit(type, data) { const e = { type, data }; this.events.push(e); if (this.onEvent) this.onEvent(type, data); }
  sfx(n) { this.emit('sfx', n); }
  toast(t) { this.emit('toast', t); }
  // 画面(list/plan/settle/ending…)を変える入口はここ 1 本。必ず 'screen' を emit する(UI は毎回描き直す)
  // 案内板 { type:'board', title, sub, cards:[{ t, gain, zz, from, to, risk, hidden, ok?, cb? }], pick?(i, card), back } は、ここで章の口 boardCards を通す
  setScreen(s) { this.screen = s; this.boardHook(s); this.emit('screen', s); return s; }
  boardHook(s) { if (s && s.type === 'board' && !s.ready) { s.ready = true; s.cards = hook(this.cur(), 'boardCards', this, s.cards) || s.cards; } }
  // 札を選ぶ(UI もテストも同じ入口)。板を閉じてから、札の cb か、板の pick(i, 札) を呼ぶ
  boardPick(i) {
    const s = this.screen, c = s && s.type === 'board' && s.cards[i]; if (!c || c.ok === false) return false;
    this.closeScreen(); this.chose(s.id || 'board', i, s.cards.length, () => (c.cb ? c.cb() : s.pick && s.pick(i, c))); return true;
  }
  setMode(m) { this.mode = m; this.emit('mode', m); this.emit('bgm', this.bgmKey()); }
  bgmKey() {
    switch (this.mode) {
      case 'TITLE': return MUSIC.title; case 'LIVE_BATTLE': if (this.battle && isOffline(this.battle)) return null; if (this.battle && !this.battle.boss && SG.songLive(this.live)) return MUSIC.song; return this.battle && this.battle.boss ? ((this.cur().bgm && this.cur().bgm(this.save.pos.map, 'boss', this)) || MUSIC.boss) : ((this.cur().bgm && this.cur().bgm(this.save.pos.map, 'battle', this)) || MUSIC.battle);
      case 'BREAK': return null; case 'SETTLE': return MUSIC.settle; case 'APOLOGY': case 'PLAN': return MUSIC.off;
      case 'LIVE_FIELD': case 'LIVE_SCENE': return (this.cur().bgm && this.cur().bgm(this.save.pos.map, 'field', this)) || MUSIC.live;
      case 'OFF': return (this.cur().bgm && this.cur().bgm(this.save.pos.map, 'off', this)) || (this.M().theme === 'interior' ? MUSIC.inn : MUSIC.village);
      case 'END': return MUSIC.ending; default: return null;
    }
  }
  M() { return MAPS[this.save.pos.map]; }
  // 章の進行:save.chapters = { unlocked, cleared[] }。解放は登録されている章までしか進まない
  // 第3章の暗闇:ランタンのつけ消し(燃料があるときだけ点く)
  toggleLantern() { const l = ensureCh3(this.save).lantern; if (!l.on && l.fuel <= 0) { this.toast('燃料がない。灯り台で補給しよう'); return false; } l.on = !l.on; this.toast(l.on ? 'ランタンをつけた' : 'ランタンを消した'); return l.on; }
  goal() { return this.save ? hook(this.cur(), 'goal', this) || (!this.live && (this.chapterRoute() || hook(chapterOf(this.unlockedCh()), 'goal', this))) || null : null; }
  // 開いたばかりの章へ、まだ着いていないとき:いまの地図で次に踏む出口(地図をまたいで最短)。着いたら null
  chapterReached(n) { const sv = this.save; return n <= 1 || !!sv.flags['reach' + n] || ((sv.chapters && sv.chapters.cleared) || []).includes(n) || chapterOfMap(sv.pos.map)?.id >= n; }
  chapterRoute() {
    const n = this.unlockedCh(); if (this.chapterReached(n)) return null;
    const r = this.exitTo(w => w.needCh === n); return r && { ...r, ch: n };
  }
  // 地図 map の (x,y) への矢印。ほかの地図にいるときは、そこへ向かう次の出口を指す
  routeTo(map, x, y) { return this.save.pos.map === map ? { map, x, y } : this.exitTo(w => w.to === map); }
  // hit(出口) が真の出口まで、いまの地図で次に踏む出口:{ map, x, y, to, last }(last = いまの地図の出口がそれ)
  exitTo(hit) {
    const start = this.save.pos.map, prev = new Map([[start, null]]), q = [start];
    while (q.length) {
      const id = q.shift(), M = MAPS[id]; if (!M) continue;
      for (const [k, w] of Object.entries(M.warps)) {
        const [x, y] = k.split(',').map(Number);
        if (hit(w) && !(w.needCh > this.unlockedCh())) { let cur = { map: id, x, y }; const last = !prev.get(id); while (prev.get(cur.map)) cur = prev.get(cur.map); return { ...cur, to: w.to, last }; }
        if (w.lost || w.needCh > this.unlockedCh() || prev.has(w.to)) continue;
        prev.set(w.to, { map: id, x, y }); q.push(w.to);
      }
    }
    return null;
  }
  // メニューの「いまの目標」:{ t, s }
  objective() {
    const sv = this.save, n = this.unlockedCh(), cl = (sv.chapters && sv.chapters.cleared) || [];
    const r = this.chapterRoute();
    if (r) { const to = MAPS[r.to], here = MAPS[sv.pos.map]; return { t: `第${n}章へ:「${to ? to.name : '次の町'}」へ向かう`, s: r.last ? `${here ? here.name : 'この地図'}の、点滅する矢印のところから行けます` : `点滅する矢印の出口をたどってください(いまは${here ? here.name : 'この地図'})` }; }
    if (cl.includes(n)) return { t: `${chapterOf(n) ? chapterOf(n).name : '第' + n + '章'} クリア!`, s: '次の章は準備中です。寄り道や、ボスの再戦もできます' };
    const T = hook(chapterOf(n), 'objective', this) || {
      1: sv.streams.count > 0 ? ['裏の森の奥のボスをたおす', '家の机で企画会議 →「森の奥にボスがいるらしい」を選ぶ'] : ['はじめての配信をする', '家の机で企画会議を開く'],
      2: ['迷いの森の奥にいる、凸待ちの主に会う', 'きつね坂の宿で企画会議を開く'],
      3: ['廃坑の下層にいる「映らない女」に会う', 'くろがね村の宿で企画会議を開く'],
      4: ['遺跡の深部にいる「砂の大蛇」をたおす', '砂時計の町の宿で企画会議を開く(キラと陣取り)'],
      5: ['百層の塔の屋上で「塔の管理人」に会う', '夜更の町の宿で企画会議を開く(塔の配信は、宵の部から 30F → 60F → 100F)'],
    }[n];
    return T ? { t: `第${n}章:${T[0]}`, s: T[1] } : null;
  }
  cur() { return this.live && KIKAKU[this.live.key] ? chapterOfKikaku(this.live.key) : (this.save && chapterOfMap(this.save.pos.map)) || chapterOf(this.save.ch || 1) || chapterOf(1); }
  unlockedCh() { return Math.max(1, (this.save.chapters && this.save.chapters.unlocked) || 1); }
  // 章をクリアにする、ただ 1 つの場所(台帳の clears も showChapterEnd も、ここを通る)
  clearChapter(n) {
    const c = this.save.chapters || (this.save.chapters = { unlocked: 1, cleared: [] });
    if (!c.cleared.includes(n)) c.cleared.push(n);
    ensureFun(this.save);   // 順番に開く仕組み(intro.at)がまだ無いうちは、クリアした時点で全部開いている扱い
    this.deskGrow(n);
    const next = n + 1; if (chapterOf(next) && c.unlocked < next) { c.unlocked = next; this.toast(`第${next}章が開いた!メニューの「いまの目標」と、点滅する矢印が行き先`); hook(chapterOf(next), 'unlocked', this); }
    return c;
  }
  // 配信デスク:章をクリアすると机が広がる。第1章の終わりに「定番マイク」(物語でもらう)
  deskGrow(n) {
    const sv = this.save, d0 = sv.desk ? sv.desk.w * sv.desk.h : 0, d = DK.ensureDesk(sv);
    if (n === 1) this.getDevice('mic');
    if (d.w * d.h > d0) this.toast(`配信デスクが ${d.w}×${d.h} に広がった`);
  }
  // ---------- 選択(choice.js) ----------
  openChoice(id, ctx) { return openChoice(this, id, ctx); }
  pumpChoice() { return pumpChoice(this); }
  choicePick(i) { return resolveChoice(this, i); }
  // 選んだことを 1 回数える。id 種類 / i 何番 / n 札の数 / run 選んだ中身。前からある選択(案内板・お題・掟・ハプニング…)も、みなここを通す
  chose(id, i, n, run = null) {
    const ch = this.cur(); this.tel('choice', { id, clock: this.live ? Math.floor(this.live.clock) : null, i, n });
    if (run) run(); hook(ch, 'choice', this, { id, i, n });
  }
  // 章が画面に出したいもの:宣言・予告の進み / 時計盤 / 眠気の棒(無ければ null)
  pledge() { return (this.live && hook(this.cur(), 'pledge', this)) || null; }
  clockFace() { return (this.live && hook(this.cur(), 'clockFace', this)) || null; }
  sleepBar() { return (this.live && hook(this.cur(), 'sleepBar', this)) || null; }
  getDevice(id) { if (!DK.giveDevice(this.save, id)) return false; this.toast(`機材「${DK.DEVICES[id].name}」を手に入れた`); this.sfx('up'); return true; }
  // 配信中の機材の効果(0/1)。機材トラブルで止まっているものは効かない
  // 案件(スポンサー)の数え上げ:できごと ev が起きるたびに呼ぶ。そろったら機材がもらえる
  sponsorEv(ev, n = 1) { for (const id of DK.sponsorEvent(this.save, ev, this.unlockedCh(), n)) this.getDevice(id); if (this.save.crew) CR.grantGear(this); }   // 報酬が装備の案件(月のマイク)は、旗が立つので grantGear が渡す
  dv(id) { return DK.devOn(this.live, id) ? 1 : 0; }
  sy(n) { return DK.synOn(this.live, n) ? 1 : 0; }
  get lv() { return levelFor(this.save.sub); }
  // 常連が加わる入口(regulars と listeners の両方に書く)。物語の場面もここを使う
  joinRegular(id, o) { return LS.joinRegular(this, id, o); }
  affinity(id, d, why) { return LS.affinity(this, id, d, why); }
  fx(name) { return this.live ? LS.fxK(this.live, name) : 0; }
  vfloorNow() { return Object.values(this.save.regulars).filter(r => r.on).length; }
  syncFloor() { this.save.vfloor = this.vfloorNow(); if (this.live) { this.live.vfloor = this.save.vfloor; if (this.live.V < this.live.vfloor) this.live.V = this.live.vfloor; } }

  newGame(name = 'ユウ', seed = (Date.now() & 0x7fffffff) || 1) {
    this.save = newSave(name, seed); this.rng = new RNG(seed); this.feed = new Feed(new RNG(seed ^ 0x5bd1e995));
    this.cleared = new Set(); this.live = null; this.battle = null; this.dlg = null; this.sceneOn = null; this.settleRes = null; this.setScreen(null);
    ensureCh5(this.save); LS.ensureListeners(this.save); CR.ensureCrew(this.save); DK.ensureDesk(this.save); this.initParty(true); this.setMode('OFF'); this.emit('map', this.save.pos.map); hook(this.cur(), 'newGame', this);
  }
  initParty(full) { for (const p of this.save.party) { const s = statsFor(p, this.lv); if (full || p.hp == null) { p.hp = s.hp; p.mp = s.mp; } } }
  healAll() { for (const p of this.save.party) { const s = statsFor(p, this.lv); p.hp = s.hp; p.mp = s.mp; } }
  loadData(data) {
    this.save = data; this.rng = new RNG(data.rngState || data.seed); this.feed = new Feed(new RNG((data.seed ^ 0x5bd1e995) >>> 0));
    this.cleared = new Set(); this.live = null; this.battle = null; this.dlg = null; this.sceneOn = null; this.settleRes = null; this.setScreen(null); this.choiceOn = null; this.initParty(false); this.syncChapters(); ensureCh3(this.save); ensureCh4(this.save); ensureCh5(this.save); LS.ensureListeners(this.save); CR.ensureCrew(this.save); DK.ensureDesk(this.save); this.repairFlags(); CR.grantGear(this, true);
    if (data.state === 'BREAK' && data.live) { this.live = Object.assign(new Live({ V0: 1, Vmax: 1, vfloor: 1, key: data.live.key, dungeon: data.live.dungeon }), data.live); if (data.live.Vmax0 == null) { this.live.Vmax0 = this.live.Vmax; this.live.areaCnt = this.live.area; }   // Vmax0 の無い記録
      this.cleared = new Set(data.stream && data.stream.cleared || []); this._race = (data.stream && data.stream.race) || null; this._tower = (data.stream && data.stream.tower) || null; hook(this.cur(), 'restore', this); this.enterBreak((this.M().safehouses || []).find(s => s.id === (data.stream && data.stream.hut)) || null, true); }
    else if (data.state === 'SETTLE' && data.settle && data.settle.res && KIKAKU[data.settle.res.key]) { this.settleRes = data.settle.res; this.setMode('SETTLE'); this.setScreen({ type: 'settle', res: this.settleRes }); }   // 精算の画面で閉じた:同じ画面から続ける(結果はもう入っている)
    else { this.save.state = 'OFF'; dropLive(this); this.setMode('OFF'); }
    this.emit('map', this.save.pos.map);
    if (this.mode === 'OFF' && this.save.chapterEnd) this.showChapterEnd(this.save.chapterEnd, true);   // 章の終わりの画面で閉じた:同じ画面から
    else if (this.mode === 'OFF') { this.queueDue(); this.idle(); }   // 済んでいない締め・手紙・仲間の加入を続きから
  }
  // 保存。配信中(休憩と精算のほか)は書かない:途中から始める手だてが無く、小屋のセーブや配信前の保存を消してしまうため
  persist(slot = 1, at = null) {
    const sv = this.save, brk = this.mode === 'BREAK' || !!at, stl = this.mode === 'SETTLE' && !!this.settleRes;
    if (this.live && !brk && !stl) return false;
    sv.rngState = this.rng.state; sv.state = brk ? 'BREAK' : stl ? 'SETTLE' : 'OFF';
    sv.live = brk && this.live ? JSON.parse(JSON.stringify(this.live)) : null;
    sv.settle = stl ? { res: this.settleRes } : null;
    sv.stream = brk ? { cleared: [...this.cleared], hut: at ? null : this.hutId, ...(this._tower ? { tower: JSON.parse(JSON.stringify(this._tower)) } : {}), ...(this._race ? { race: JSON.parse(JSON.stringify(this._race, (k, v) => (k === 'path' ? undefined : v))) } : {}) } : null;
    const pos = sv.pos; if (stl) sv.pos = this.homeOf(this.settleRes.key);   // 精算のあとは宿へ戻るので、宿を書く
    const ok = this.store.save(slot, sv); sv.pos = pos;
    this.emit('saved', ok); if (ok) this._saveNg = false; return ok;
  }
  // 配信の途中の保存(塔の中継など)。次に開くと「休憩中」の画面から、いまの場所・眠気・階のまま続く。会話・戦闘・画面のあいだは書かない
  checkpoint() { return !!this.live && this.mode === 'LIVE_FIELD' && !this.battle && !this.dlg && !this.screen && this.persist(1, 'field'); }
  // 「セーブする」を選んだとき:できたかどうかを、そのまま伝える
  saveNow() { const ok = this.persist(1); this.toast(ok ? 'セーブした' : SAVE_NG); return ok; }
  // 自動保存:配信していないとき、町の移動・買い物・会話の終わりなどで呼ぶ。会話の途中では書かない(終わったときに書く)
  autosave() {
    if (!this.save || this.live || this.battle || this.dlg || (this.mode !== 'OFF' && this.mode !== 'PLAN')) return false;
    const ok = this.persist(1); if (!ok && !this._saveNg) { this._saveNg = true; this.toast(SAVE_NG); } return ok;
  }

  // ---------- 済んでいない締め(scenes.js) ----------
  sceneLater(id) { const q = this.save.todo || (this.save.todo = []); if (!q.includes(id)) q.push(id); }
  queueDue() { for (const id of dueScenes(this.save)) this.sceneLater(id); }
  // 先頭の締めを開く。終わったら、旗・章のクリアをまとめて付けて保存する。開いた(または開いている)なら true
  runTodo() {
    if (this.dlg || this.screen || this.live || this.battle || this.mode !== 'OFF') return false;
    if (this.sceneOn) return true;
    const sv = this.save, q = sv.todo || (sv.todo = []); while (q.length && (!sceneOf(q[0]) || (sv.flags[q[0]] && !sceneOf(q[0]).repeat))) q.shift();   // 別の入口(宿の人など)で、もう見た会話はとばす
    if (!q.length) return false;
    const s = sceneOf(q[0]), token = this.sceneOn = { id: s.id };
    s.play(this, () => {
      if (this.sceneOn !== token) return; this.sceneOn = null;
      if (!s.repeat) sv.flags[s.id] = true; if (s.clears) this.clearChapter(s.clears);
      q.splice(q.indexOf(s.id), 1); this.persist(1); if (s.after) s.after(this); if (s.clears && END_SCREEN.has(s.clears)) this.showChapterEnd(s.clears);
    });
    return true;
  }
  // 会話も画面も無くなったとき、順に出すもの:済んでいない締め → 手紙 → 仲間の加入
  idle() { return !!this.dlg || this.runTodo() || this.maybeLetter() || CR.checkCrewJoins(this) || this.pumpChoice(); }

  // ---------- 会話 ----------
  say(lines, cb = null) {
    const ls = lines.map(l => typeof l === 'string' ? { who: '', t: l } : l);
    this.dlg = { lines: ls, i: 0, cb, choices: null }; this.emit('dlg', this.dlg);
  }
  // id を渡すと、選んだことを数える(得と損のある分かれ道だけ。「はい/やめる」の確認には付けない)
  ask(prompt, choices, who = '', id = null) { this.dlg = { lines: [{ who, t: prompt }], i: 0, cb: null, choices, id }; this.emit('dlg', this.dlg); }
  advance(ci = 0) {
    const d = this.dlg; if (!d) return;
    if (d.choices && d.i >= d.lines.length - 1) {
      const k = Math.max(0, Math.min(ci, d.choices.length - 1)), c = d.choices[k]; this.dlg = null; this.emit('dlg', null);
      if (d.id) this.chose(d.id, k, d.choices.length, c.cb); else if (c && c.cb) c.cb(); this.autosave(); this.pumpChoice(); return;
    }
    d.i++; if (this.live && this.mode.startsWith('LIVE')) { this.advClock(3); this.live.boredom = 0; }
    if (d.i >= d.lines.length) { this.dlg = null; this.emit('dlg', null); if (d.cb) d.cb(); this.autosave(); this.idle(); } else this.emit('dlg', d);
  }
  // 自動プレイ用:会話を最後まで送る。ハプニングの選ぶシートも、そのまま流す(標準の答え)で閉じる
  autoDialog(policy = () => 0, pick = s => s.deflt) {
    let n = 0;
    while ((this.dlg || (this.screen && ['happen', 'choice'].includes(this.screen.type))) && n++ < 200) {
      if (this.dlg) this.advance(this.dlg.choices ? policy(this.dlg) : 0); else if (this.screen.type === 'choice') { if (!this.choicePick(pick(this.screen))) this.choicePick(this.screen.deflt); this.pumpChoice(); } else happenPick(this, this.screen.deflt);
    }
  }
  busy() { return !!(this.dlg || this.screen || this.battle || this.mode === 'TITLE' || this.mode === 'SETTLE' || this.mode === 'ACCIDENT' || this.mode === 'APOLOGY' || this.mode === 'BREAK' || this.mode === 'END'); }

  // ---------- 時計と同接 ----------
  advClock(sec) {
    const L0 = this.live; if (!L0) return;
    const before = Math.floor(L0.clock / 60);
    L0.advance(sec);
    if (!L0.warned40 && L0.clock >= P.longWarn) { L0.warned40 = true; this.feed.say({ name: 'ピコ', color: '#fff', text: 'そろそろ締めないと…(40分)', shown: 'そろそろ締めないと…', life: 8 }); }
    const after = Math.floor(L0.clock / 60);
    const endure = L0.type && L0.type.id === 'endure';
    const longAt = P.longLoss + (this.dv('chair') ? P.desk.chair.long : 0);        // ゲーミング椅子:長すぎる配信の減りが 50 分 → 65 分から
    if (!endure) for (let m = before + 1; m <= after; m++) if (m * 60 >= longAt) L0.lose(P.longLossRate, 'long');
    if (this.dv('notice')) for (let m = before + 1; m <= after; m++) if (m <= P.desk.notice.min) L0.gainU(P.desk.notice.u, 0, { why: 'dev.notice' });   // 告知スタンド:最初の 5 分、1 分ごとに +0.02u
    if (endure) this.tickSleep(L0);
  }
  // 耐久:眠気ゲージ(配信時計 10 分ごと +10。100 で「寝落ち」を 1 回だけ)
  tickSleep(L0) {
    const sl = hook(chapterOfKikaku(L0.key), 'sleep', this, L0);   // 第5章:塔は眠気の増え方と寝落ちを章が持つ({ add, fall }。add は眠気に足す量、fall は寝落ちの処理)
    if (sl) { L0.sleep = Math.max(0, Math.min(100, (L0.sleep || 0) + (sl.add || 0))); if (sl.fall) sl.fall(); return; }
    const e = P.types.endure;
    while (L0.clock >= L0.sleepAt) {
      L0.sleepAt += e.sleepEvery; { let k = 1; if (this.dv('chair')) { k *= P.desk.chair.sleep; if (this.sy(10)) k *= DK.sm(L0, P.desk.chair.sleepSyn); } L0.sleep = Math.min(100, (L0.sleep || 0) + e.sleepAdd * k); }
      if (L0.sleep >= 100 && !L0.sleepFell) { L0.sleepFell = true; L0.lose(this.sy(10) ? Math.max(0, e.sleepLoss - (e.sleepLoss - P.desk.chair.fall) * DK.synK(L0)) : e.sleepLoss, 'sleep'); L0.heat = 0; this.toast('寝落ちしてしまった…同接 −30%。でも、起きた!'); this.sfx('alert'); }
    }
  }
  tensionMul() { return this.live ? hook(chapterOfKikaku(this.live.key), 'tension', this, this.live) || null : null; }
  towerRound(b) { if (this.live) hook(chapterOfKikaku(this.live.key), 'battleRound', this, b); }
  gtag(k, sec = 8) { this.gtags.set(k, this.feed.t + sec); }

  // ---------- 配信の開始・終了 ----------
  kikakuList() {
    const un = this.unlockedCh();
    return Object.values(KIKAKU).filter(k => k.ch <= un && (!k.unlock || k.unlock(this.save)));
  }
  hOf(key, type) { return (this.save.kikaku[hkeyOf(key, type)] || { H: 1 }).H; }
  estimate(key, type = this.planType) {
    const sv = this.save, H = this.hOf(key, type);
    const dp = this.devPlan(key);   // 机に置いた機材:同接の上限・初期同接に効くもの(翻訳字幕機・予約投稿ボット・生活音マイク+防音パネル・予約投稿+告知スタンド)
    let vm = 1; if (DK.devOn(dp, 'honyaku')) vm *= P.desk.honyaku.vmax; if (DK.synOn(dp, 11) && KIKAKU[key].night) vm *= DK.sm(dp, P.desk.ambient.vmax);
    let v0m = 1; if (DK.devOn(dp, 'yoyaku')) { v0m *= P.desk.yoyaku.v0; if (DK.synOn(dp, 9)) v0m *= DK.sm(dp, P.desk.yoyaku.syn); }
    if (sv.nextV0Mul > 0) v0m *= sv.nextV0Mul;   // 切り抜きの届け先(次の 1 回だけ。startStream で 1 に戻る)
    const Vmax = Math.floor(calcVmax({ S: sv.sub, ch: KIKAKU[key].ch, H, flaming: sv.flaming, gmul: (hook(chapterOfKikaku(key), 'gmul', this, key) || 1) * typeG(type) }) * vm * (hook(chapterOfKikaku(key), 'vmul', this, key) || 1));
    const clipD = sv.clips.reduce((a, c) => a + c.D, 0);
    const V0 = calcV0({ vfloor: this.vfloorNow(), S: sv.sub, H, clipD, thanks: sv.thanks, accident: sv.nextAccident, VmaxNext: Vmax, mul: v0m });
    return { Vmax, V0, H };
  }
  // 配信前の机の効果を、配信中と同じ形(live.dev)で返す(上限・初期同接の見積り用)
  devPlan(key) { const sv = this.save; return { dev: DK.effects(sv), fxBase: LS.fxMap(sv), clock: 0, night: !!(KIKAKU[key] && KIKAKU[key].night), godNow: false }; }
  // 「歌枠」を選んで塔の企画に行くと「耐久+歌枠」になる。使えない型は、その企画の最初の型(ふつう/塔は耐久)
  validType(key, type) { const t = type || { id: 'normal' }, ts = typesFor(this, key); return ts.find(x => hkeyOf(key, x) === hkeyOf(key, t)) || (t.id === 'song' && ts.find(x => x.song)) || ts[0]; }
  startStream(key, type = this.planType) {
    type = this.validType(key, type); this.planType = { id: 'normal' };
    const k = KIKAKU[key], sv = this.save, est = this.estimate(key, type), hkey = hkeyOf(key, type);
    if (!sv.kikaku[hkey]) sv.kikaku[hkey] = { H: 1, last: 0 };
    sv.kikakuType = sv.kikakuType || {}; sv.kikakuType[key] = type;
    this.persist(1);                                   // 配信開始の直前の状態を残す(途中で閉じたときはここから)
    this.live = new Live({ V0: est.V0, Vmax: est.Vmax, vfloor: this.vfloorNow(), key, dungeon: k.dungeon, ch: k.ch, night: !!k.night });
    this.live.dropCoins = 0; this.live.donors = {};
    const L0 = this.live; L0.hkey = hkey; L0.type = newTypeState(type); L0.fxBase = LS.fxMap(sv); L0.dev = DK.effects(sv); L0.devStop = null;
    L0.rain = k.ch >= 2 && hashStr(`${sv.seed}:${sv.streams.count}:rain`) % 3 === 0;
    if (type.id === 'shibari') L0.shibariOk = true;
    if (type.id === 'endure') { L0.sleep = 0; L0.sleepAt = P.types.endure.sleepEvery; }
    if (type.id === 'vote') { L0.voteLeft = P.types.vote.polls; L0.voteStep = 15; }
    if (L0.fxBase.kirin) L0.Vmax = Math.floor(L0.Vmax * 1.05);
    L0.Vmax0 = L0.Vmax;   // 始めの上限。ここから先に伸びた分は、精算で 3 割だけ数える(live.cntOf)
    L0.fromClip = sv.nextClip || null; sv.nextClip = null; sv.nextV0Mul = 1; if (L0.fromClip && L0.fromClip.safeSec) L0.safeUntil = L0.fromClip.safeSec;   // 前の切り抜きから持ちこすもの
    if (L0.dev.honyaku) sv.flags['cond.kirin'] = true;          // 翻訳字幕機を机に置いて配信すると、きりん(海外勢)が来る条件
    this.hrng = new RNG(hashStr(`${sv.seed}:${sv.streams.count}:happen`) || 1);
    this.cleared = new Set(); this.fieldOdai = null; this.gtags = new Map(); this.vHist = []; this.calls = { active: null, done: new Set() }; this.nextSkip = 0; this.nextStun = 0;
    this.feed = new Feed(new RNG(((sv.seed ^ (sv.streams.count * 7919)) >>> 0) || 1));
    sv.nextAccident = false; this.live.kikakuName = k.name; sv.stream = null;
    sv.pos = { map: k.start.map, x: k.start.x, y: k.start.y, dir: k.start.dir || 'down' };
    this.setScreen(null); this.setMode('LIVE_FIELD'); this.emit('map', sv.pos.map); this.sfx('live'); this.emit('live', true);
    this.tel('streamStart', { key, V0: est.V0, Vmax: est.Vmax, type: typeLabel(type) });
    hook(chapterOfKikaku(key), 'streamStart', this, key);
    if (sv.kanban) hook(chapterOfKikaku(key), 'kanban', this, sv.kanban);
    if (L0.fromClip && L0.fromClip.choice) this.openChoice(L0.fromClip.choice, L0.fromClip);
    if (sv.streams.count > 0) rollHappen(this, 'start');   // 最初の配信は筋書きどおり(ハプニングなし)
  }
  bossWon(key) { const k = KIKAKU[key]; return !!(k && k.boss && this.live && this.live.bossBeat === (k.bossId || 'doutou')); }   // この配信で倒したか(前に倒したことがあるだけでは「勝ち」にしない)
  closeMenu(fromBreak = false) {   // 配信を閉じる:締めのあいさつ → 精算(休憩画面から来たときは「もう少し休む」で休憩画面に戻れる)
    const res = this.bossWon(this.live && this.live.key) ? 'win' : 'close';
    const o = (id, t) => ({ t, cb: () => this.closing(id, res) });
    const ch = [o('thanks', 'ありがとう、また見てね(次回の初期同接 +5%)'), o('preview', '次回予告をする(次の企画の旬度 +0.05)'), o('cut', '何も言わずに切る(名場面 +10)')];
    const L0 = this.live;
    if (L0 && L0.type && L0.type.id === 'endure' && !this.endureMet(L0, res)) ch.push({ t: 'ギブアップする(登録者の伸び ×0.8)', cb: () => this.doSettle('thanks', res, null, { giveup: true }) });
    if (fromBreak && this._breakOpen) ch.push({ t: 'もう少し休む', cb: () => this._breakOpen() });
    this.ask('締めのあいさつを選んでください', ch, 'ピコ', 'closing');
  }
  // 「ありがとう」のときは、名前を呼ぶ人を 1 人えらべる(親密度 +5)
  closing(id, res) {
    const sv = this.save, L0 = this.live;
    if (id !== 'thanks' || !L0) return this.doSettle(id, res);
    const cands = [...new Set([...LS.validMods(sv), ...Object.keys(L0.affGain || {})])].filter(i => i !== 'nanashi' && LS.isJoined(sv, i)).slice(0, 5);
    if (!cands.length) return this.doSettle(id, res);
    this.ask('ありがとうのとき、だれかの名前を呼ぶ?', [{ t: 'みんなに(だれも呼ばない)', cb: () => this.doSettle(id, res) }, ...cands.map(i => ({ t: `${LS.nameOf(i)} さん`, cb: () => { this.affinity(i, P.listen.thanksI, 'thanks'); this.doSettle(id, res); } }))], 'ピコ', 'closing.name');
  }
  endureMet(L0, result) {
    const goal = L0.type && L0.type.goal;
    if (goal === 'spots') return this.spotsGot().length >= this.spotTotal();
    if (goal === 'zako') return (L0.kills || 0) >= P.types.endure.zako;
    if (goal === 'boss') return result === 'win';
    if (goal === 'tower') return !!L0.towerMet || result === 'win';
    return false;
  }
  doSettle(closing, result = 'close', legend = null, extra = {}) {
    const L0 = this.live; if (!L0) return;
    const sv = this.save, key = L0.key; dropLive(this);
    const lv0 = this.lv;
    hook(chapterOfKikaku(key), 'streamEnd', this, L0, closing, result);
    // 企画の型の精算(§2.1)
    let dsMul = P.dsMul[(chapterOfKikaku(key) || {}).id] || 1, typeRes = null; const T0 = L0.type;
    if (T0) {
      if (T0.id === 'shibari') { typeRes = L0.shibariOk ? 'ok' : 'fail'; if (L0.shibariOk) L0.score += P.types.shibari.P; }
      else if (T0.id === 'endure') { const met = this.endureMet(L0, result); typeRes = met ? 'ok' : extra.giveup ? 'giveup' : 'none'; if (met) dsMul *= P.types.endure.dsMul; else if (extra.giveup) dsMul *= P.types.endure.giveup; }
      else if (T0.id === 'vote') { typeRes = 'vote'; }
      else if (T0.id === 'song') { typeRes = 'song'; }
      else if (T0.id === 'shoken') { if (L0.shokenSpoiled) L0.score *= P.types.shoken.spoilMul; if (this.fx('shoken30')) dsMul *= 1.3; typeRes = 'shoken'; }
    }
    if (T0 && T0.id === 'shibari' && typeRes === 'ok') this.sponsorEv('shibari');
    if (T0 && T0.id === 'vote') this.sponsorEv('vote');
    if (SG.songLive(L0) && L0.song && L0.song.n >= P.types.song.sponsorN && (CR.onIds(sv).includes('luna') || CR.benchIds(sv).includes('luna'))) this.sponsorEv('song');
    const res = settleStream(sv, L0, { closing, result, legend, dsMul, flameMul: this.fx('flame08') ? 1 - 0.2 * this.fx('flame08') : 1 });
    CR.rusuSettle(this, res); CR.countStreams(this);   // お留守番のサブ配信の精算(§3.1)
    const bossWin = result === 'win';
    const hk = L0.hkey || key;
    if (KIKAKU[key].boss) { if (bossWin) applyHAfter(sv.kikaku, hk, L0.dungeon, { bossDefeated: true }); }
    else applyHAfter(sv.kikaku, hk, L0.dungeon, { bossDefeated: true });
    if (closing === 'preview') { const nk = hook(chapterOfKikaku(key), 'previewTarget', this, key) || key; if (!sv.kikaku[nk]) sv.kikaku[nk] = { H: 1, last: 0 }; sv.kikaku[nk].H = Math.min(1, sv.kikaku[nk].H + 0.05); }
    updateFlaming(sv); this.healAll();
    const ls = LS.settleListeners(this, L0);
    res.lv0 = lv0; res.lv1 = this.lv; res.key = key; res.result = result; res.legend = !!legend; res.toreko = L0.torekoCount; res.spotsGot = (sv.spots[key] || []).length;
    res.hpoint = Math.floor(L0.peak); res.reachedAt = L0.reachedAt; res.name = L0.kikakuName; res.type = T0; res.song = L0.song || null; res.typeRes = typeRes; res.typeName = typeLabel(T0); res.mods = ls.mods; res.joined = ls.joined;
    res.happenN = (L0.hp && L0.hp.n) || 0; res.min = L0.minutes();
    this.settleRes = res; this.dlg = null; this.setScreen({ type: 'settle', res });
    this.setMode('SETTLE'); this.sfx('up');
    this.tel('streamEnd', { key, peak: Math.floor(L0.peak), avg: +L0.avg().toFixed(1), reachedAt: L0.reachedAt, T: +L0.minutes().toFixed(1), dS: res.dS, graph: res.graph.map(v => +v.toFixed(0)), result, flat3min: flatSpan(L0.graph), type: typeLabel(T0), E: +res.E.toFixed(2) });
    if (!this.persist(1)) this.toast(SAVE_NG);   // 精算の画面で閉じても、配信の結果(ボス・登録者・回数)が残る
  }
  // 切り抜き編集を決める(精算の画面から)。plan = { slots:[候補の番号 x3], title }。「おまかせ」は何もしなくてよい
  editClips(plan) { const res = this.settleRes; if (!res || !res.edit) return false; applyEdit(this.save, res, plan); this.sponsorEv('edit'); this.persist(1); this.emit('screen', this.screen); return true; }
  finishSettle() {
    const sv = this.save, res = this.settleRes; if (!res) return;
    this.settleRes = null; this.setScreen(null); this.live = null; this.feed.reset(); this.cleared = new Set(); this.fieldOdai = null; this.battle = null; CR.grantGear(this);
    const home = this.homeOf(res.key);
    sv.pos = home; this.setMode('OFF'); this.emit('map', home.map); this.emit('live', false);
    // 締めの会話は「済んでいない締め」に積んでから保存する。会話を開くのは、保存のあと
    this.sceneOn = null; if (res.lv1 > res.lv0) this.sceneLater(`lv:${res.lv0}:${res.lv1}`);
    hook(chapterOfKikaku(res.key), 'settled', this, res); this.queueDue();
    this.persist(1); this.idle();
  }
  homeOf(key) { return { ...(hook(chapterOfKikaku(key), 'home', this) || { map: 'inn', x: 5, y: 6, dir: 'up' }) }; }
  // 段階 4(身内)の常連の手紙。オフで、会話がひとつ終わったときに 1 通ずつ
  maybeLetter() {
    if (this.dlg || this.screen || this.mode !== 'OFF' || !LS.letterPending(this.save)) return false;
    const l = LS.takeLetter(this); if (!l) return false;
    this.say(l.lines, () => { this.toast('思い出カードを 1 枚もらった'); if (l.dev) { this.toast(`機材「${DK.DEVICES[l.dev].name}」を手に入れた`); this.sfx('up'); } this.maybeLetter(); }); return true;
  }
  // エンディングの「つづける」のあと:次の章への行き先をピコが言う(第2章は E19 の予告がそれ)
  afterEnding() {
    if (this.save.chapterEnd) { this.save.chapterEnd = 0; this.persist(1); }
    this.queueDue(); if (this.runTodo()) return;
    const ob = this.objective(); if (ob) this.say([L(PICO, ob.t + '。'), L(PICO, ob.s + '。')]);
  }
  // 章の終わりの画面(どの章も、ここから)。出す前に保存するので、閉じても同じ画面から続く。again = 読み直して、もう一度出すとき
  showChapterEnd(n, again = false) {
    const sv = this.save; if (!((sv.chapters && sv.chapters.cleared) || []).includes(n)) this.clearChapter(n);
    sv.chapterEnd = n; this.persist(1); this.setMode('END'); this.endScreen();
    if (!again) this.tel(n === 1 ? 'ch1clear' : 'chclear', { n, sub: sv.sub, streams: sv.streams.count });
  }
  endScreen() { const n = this.save.chapterEnd || 1, c = chapterOf(n); return this.setScreen({ type: 'ending', n, name: c ? c.name : `第${n}章`, ...(hook(c, 'chapterEnd', this, n) || {}) }); }
  showEnding() { this.showChapterEnd(1); }
  // 配信中に町(配信の範囲外)へ出ようとしたとき
  confirmClose(back) {
    this.ask('配信を閉じますか?', [{ t: '閉じる', cb: () => this.closeMenu() }, { t: 'まだ配信する', cb: () => { back && back(); } }], 'ピコ');
  }

  // ---------- 歩く ----------
  canAct() { return !this.busy() && (this.mode === 'OFF' || this.mode === 'LIVE_FIELD'); }
  activeSymbols(mapId) {
    if (!this.live) return [];
    const M = MAPS[mapId], out = [];
    for (const s of M.symbols) { if (this.cleared.has(s.id) || (s.once && this.save.flags[s.once] && s.again !== this.live.key)) continue; out.push(s); }
    if (this.save.flaming) M.antis.forEach((a, i) => { const id = 'anti' + mapId + i; if (!this.cleared.has(id)) out.push({ id, x: a[0], y: a[1], enemies: ['anti'], name: 'アンチ', anti: true }); });
    return out;
  }
  symbolAt(mapId, x, y) { return this.activeSymbols(mapId).find(s => s.x === x && s.y === y) || null; }
  isGone(M, x, y) { const t = M.things[x + ',' + y]; if (t && t.type === 'ingr') return this.cleared.has('ig:' + t.id); return !!(t && t.id && (this.save.ransacked[M.id] || []).includes(t.id) && (t.type === 'pot' || t.type === 'leaf')); }
  gateShut(M, x, y) { return !!(M.flameGate && this.save.flaming && M.flameGate.cells.some(c => c[0] === x && c[1] === y)); }
  npcGone(n) { return !!((n.until && this.save.flags[n.until]) || (n.vanish && this.live && this.live.ext && this.live.ext.gone && this.live.ext.gone[n.id])); }
  actorAt(mapId, x, y) { return (this.actors || []).find(a => a.map === mapId && a.x === x && a.y === y) || null; }
  isBlocked(M, x, y) {
    if (!M.inb(x, y)) return true;
    if (M.flameGate && this.gateShut(M, x, y)) return true;
    if ((M.ch4 || M.ch5) && hook(this.cur(), 'stepBlocked', this, M, x, y)) return true;   // 第4章:扉・橋・砂の水位など、状態で通れないマス
    const k = M.i(x, y);
    if (M.b[k]) {
      if (M.symbols.some(s => s.x === x && s.y === y) && !this.symbolAt(M.id, x, y) && !M.things[x + ',' + y]) return false;   // いまはいないシンボルのマス
      if (this.isGone(M, x, y)) return false;
      if (M.npcs.some(n => n.x === x && n.y === y && this.npcGone(n)) && !M.things[x + ',' + y]) return false;
      return true;
    }
    return false;
  }
  walk(dir) { const r = this._walk(dir); this.pumpChoice(); return r; }
  _walk(dir) {
    if (!this.canAct()) return { moved: false, reason: 'busy' };
    const sv = this.save, p = sv.pos, M = this.M(); p.dir = dir;
    const [dx, dy] = DIRV[dir]; let nx = p.x + dx, ny = p.y + dy;
    if (!M.inb(nx, ny)) return { moved: false };
    const sym = this.symbolAt(M.id, nx, ny);
    if (sym) { this.bump(sym); return { moved: false, bump: sym }; }
    if (this.actors && this.actors.length) { const ac = this.actorAt(M.id, nx, ny); if (ac) { hook(this.cur(), 'actorBump', this, ac); return { moved: false, actor: ac }; } }
    if (M.flameGate && this.gateShut(M, nx, ny)) { this.toast(M.flameGate.msg); return { moved: false, gate: true }; }
    if (this.isBlocked(M, nx, ny)) return { moved: false };
    p.x = nx; p.y = ny;
    if (M.ch4 || M.ch5) { const pu = hook(this.cur(), 'push', this, M, nx, ny); if (pu && (pu[0] !== nx || pu[1] !== ny)) { nx = pu[0]; ny = pu[1]; p.x = nx; p.y = ny; this.toast('流砂に押された'); } }   // 第4章:流砂は 1 歩ごとに流れの向きへ 1 マス押す
    this.emit('step', { x: nx, y: ny, dir });
    if (this.live) this.stepLive();
    const w = M.warps[nx + ',' + ny];
    if (w) { this.doWarp(w); return { moved: true, warp: w }; }
    const tr = M.triggers[nx + ',' + ny];
    if (tr) this.fireTrigger(tr);
    if (this.live) this.stepSpot(M, nx, ny);
    return { moved: true };
  }
  stepLive() {
    const L0 = this.live; L0.steps++; L0.boredom++; this.advClock(1);
    if (L0.turnAway > 0) { L0.lose(P.turnAwayLoss, 'turnaway'); L0.turnAway--; }
    const bl = P.boredomLimit + (this.fx('bore40') && WATER.includes(this.save.pos.map) ? 10 : 0) + (this.dv('alarm') ? P.desk.alarm.bore : 0);   // 寝落ち防止アラーム:30 → 45 歩
    if (L0.boredom > bl && !L0.kessoku && !this.dv('cam360') && (L0.boredom - bl) % P.boredomEvery === 0) L0.lose(P.boredomLoss * (L0.night && this.fx('neochi') ? 0.5 : 1), 'bored');
    if (L0.boredom >= P.boredomForeshadow) this.gtag('explore.long', 10);
    if (L0.boredom === P.boredomHint) this.picoHint();
    if (L0.steps % 10 === 0) L0.addHeat(L0.sleepy && L0.clock < L0.sleepy.until ? -2 : -1);
    if (L0.steps % 30 === 0) { if (L0.heat >= (L0.night && this.dv('ambient') ? P.desk.ambient.pull : 50)) L0.gainU(P.pullHeat, 0, { why: 'pull' }); else if (L0.heat < 20 && !L0.kessoku) L0.lose(P.pullHeat, 'pull'); }
    this.stepCalls(L0);
    hook(chapterOfKikaku(L0.key), 'step', this, L0);
    if (L0.steps % P.happen.stepEvery === 0) rollHappen(this, 'steps');
    if (L0.type && L0.type.id === 'vote' && L0.voteLeft > 0 && L0.steps >= L0.voteStep) { L0.voteStep = L0.steps + 40; L0.voteLeft--; rollHappen(this, 'steps', { force: 'poll' }); }
    // 探索お題
    if (L0.boredom >= 15 && L0.steps % 5 === 0 && !this.fieldOdai && !this.feed.active('odai') && this.rng.next() < 0.25) this.spawnFieldOdai();
    if (this.fieldOdai && this.fieldOdai.kind) { if (--this.fieldOdai.left <= 0) this.failFieldOdai(); }
    else if (this.fieldOdai && this.fieldOdai.cond === 'reach') { this.fieldOdai.left--; if (this.fieldOdai.left <= 0) this.failFieldOdai(); }
    else if (this.fieldOdai && this.fieldOdai.cond === 'nochest') {   // 開けずに素通り(となりのマスまで近づいた)した宝箱が 2 つで達成。150 歩で期限切れ
      const fo = this.fieldOdai, M = this.M(), p = this.save.pos;
      for (const t of Object.values(M.things)) if (t.type === 'chest' && Math.abs(t.x - p.x) + Math.abs(t.y - p.y) <= 1 && !(this.save.ransacked[M.id] || []).includes(t.id)) fo.passed.add(M.id + ':' + t.id);
      if (fo.passed.size >= fo.need) this.clearFieldOdai(); else if (--fo.left <= 0) this.failFieldOdai();
    }
    if (L0.V >= 0.97 * L0.Vmax && L0.fullAt !== L0.Vmax) { L0.fullAt = L0.Vmax; hook(chapterOfKikaku(L0.key), 'vFull', this, L0); }   // 上限ごとに 1 回
    this.vHist.push(L0.V); if (this.vHist.length > 12) this.vHist.shift();
  }
  // 塩対応(§6.2):村人の呼びかけ(npc.call)を、話しかけずに離れたら「無視」。映ったとき B+2 R-1、ただし塩対応が受けて同接 +3%。
  // 映るかどうかは乱数を使わず、種・村人・配信回数から決める(自動プレイの乱数列を乱さない)
  stepCalls(L0) {
    const M = this.M(), p = this.save.pos, c = this.calls || (this.calls = { active: null, done: new Set() });
    const dist = n => Math.abs(n.x - p.x) + Math.abs(n.y - p.y);
    if (c.active) {
      if (dist(c.active) > 5 || c.active.map !== M.id) { const n = c.active; c.active = null; this.ignoreCall(n, L0); }
      return;
    }
    for (const n of M.npcs) {
      if (!n.call || c.done.has(M.id + ':' + n.id) || dist(n) > 2) continue;
      c.done.add(M.id + ':' + n.id); c.active = { ...n, map: M.id };
      this.feed.say({ name: n.id === 'child1' ? '子ども' : '村人', color: '#fff', text: n.call, shown: n.call, life: 7 }); this.toast(`「${n.call}」`); break;
    }
  }
  ignoreCall(n, L0) {
    const sv = this.save, roll = (hashStr(`${sv.seed}:${n.id}:${sv.streams.count}`) % 1000) / 1000;
    const p = clipChance(P.ignore.base, this.camState());
    this.tel('shio', { npc: n.id, clipped: roll < p });
    if (roll >= p) return;      // 映らなかった:何も起きない
    sv.flame = Math.min(100, sv.flame + P.ignore.B); sv.rep = Math.max(-100, sv.rep + P.ignore.R); L0.gainU(P.ignore.v, 0, { why: 'shio' });
    this.feed.say({ name: '通りすがり', text: '勇者、村人をスルーw 塩対応', shown: '勇者、村人をスルーw 塩対応', kind: 'zatsu', life: 7 });
    this.toast('塩対応が映った(炎上度 +2 / 評判 -1 / 同接 +3%)'); this.updateFlameSoft();
  }
  flameUp(d) { const sv = this.save, k = this.fx('flame08'); sv.flame = Math.min(100, sv.flame + d * (k ? 1 - 0.2 * k : 1)); }
  updateFlameSoft() { if (updateFlaming(this.save)) { this.sfx('alert'); this.emit('flame', true); } }
  picoHint() {
    const M = this.M(), p = this.save.pos; const got = this.save.spots[this.live.key] || [];
    const rest = M.spots.filter(s => !got.includes(s.id)); if (!rest.length) return;
    rest.sort((a, b) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) - Math.abs(b.x - p.x) - Math.abs(b.y - p.y));
    const s = rest[0], dx = s.x - p.x, dy = s.y - p.y;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '東' : '西') : (dy > 0 ? '南' : '北');
    this.feed.say({ name: 'ピコ', color: '#fff', text: `${dir}のほう、何かありそう`, shown: `${dir}のほう、何かありそう`, life: 9, hold: true });
    this.toast(`ピコ「${dir}のほう、何かありそう」`);
  }
  doWarp(w) {
    const sv = this.save;
    if (w.needCh && this.unlockedCh() < w.needCh) { const [bx, by] = DIRV[sv.pos.dir] || [0, 0]; sv.pos = { ...sv.pos, x: sv.pos.x - bx, y: sv.pos.y - by }; this.say([L(PICO, `この先は、第${w.needCh}章で行けるようになります。`), L(PICO, `いまは第${this.unlockedCh()}章です。メニューの「いまの目標」に、やることが出ています。`)]); return; }
    if (w.lost) { const r = hook(chapterOfMap(sv.pos.map), 'warpResolve', this, w); if (!r) return; w = r; }
    if (this.live) {
      const k = KIKAKU[this.live.key];
      if (!k.maps.includes(w.to)) { const [bx, by] = DIRV[sv.pos.dir] || [0, 0]; sv.pos = { ...sv.pos, x: sv.pos.x - bx, y: sv.pos.y - by }; this.confirmClose(); return; }
    } else if (hook(this.cur(), 'warpBlocked', this, w)) return;
    sv.pos = { map: w.to, x: w.tx, y: w.ty, dir: w.dir }; this.emit('map', w.to); this.emit('bgm', this.bgmKey()); this.sfx('move');
    hook(this.cur(), 'warpEnter', this, w);
    { const c = chapterOfMap(w.to); if (c && c.id > 1 && !sv.flags['reach' + c.id]) sv.flags['reach' + c.id] = true; }
    if (!this.live && w.to === 'inn' && sv.chapters.unlocked >= 2 && !sv.flags.E19) hook(chapterOf(2), "e19", this);   // 第1章のあと、宿に入ると E19(第2章の予告)
    if (!this.live) this.autosave();
    if (!this.live && !this.dlg) CR.checkCrewJoins(this);        // 仲間の加入(チップ=第1章のあとの宿、ルナ=第2章の宿場の宿)
  }
  fireTrigger(ev) {
    const sv = this.save;
    void sv; hook(this.cur(), 'trigger', this, ev);
  }
  // ---------- スポット ----------
  // 探索のできごと(第2章の凸・迷いの区画など)。お題の数え上げと、event 型の撮れ高スポットを動かす
  fieldEvent(ev, data = {}) {
    const fo = this.fieldOdai; if (this.live && fo && fo.kind) {
      const c = fo.def.cond;
      if (fo.kind === 'fcount' && ev === c.ev && (!c.good || data.good !== false)) { fo.n++; if (fo.n >= c.min) this.clearFieldOdai(); }
      else if (fo.kind === 'fforbid') { if (ev === c.ev) this.failFieldOdai(); else if (ev === c.until && this.fieldOdai) this.clearFieldOdai(); }
    }
    if (!this.live) return;
    const M = this.M(), sp = M.spots.find(q => q.mode === 'event' && q.ev === ev); if (sp) this.takeSpotIf(sp);
  }
  spotById(id) { for (const m of Object.values(MAPS)) { const s = m.spots.find(x => x.id === id); if (s) return s; } return null; }
  spotsGot() { return (this.save.spots[this.live ? this.live.key : ''] || []); }
  spotTotal() { const k = this.live ? KIKAKU[this.live.key].maps : []; return k.reduce((a, m) => a + MAPS[m].spots.length, 0); }
  stepSpot(M, x, y) {
    const s = M.spots.find(q => q.x === x && q.y === y && q.mode === 'step'); if (s) this.takeSpotIf(s);
  }
  takeSpotIf(s) {
    if (!s || !this.live) return false;
    const key = this.live.key, list = this.save.spots[key] || (this.save.spots[key] = []);
    if (list.includes(s.id)) return false;
    return this.takeSpot(s, list);
  }
  takeSpot(s, list) {
    const L0 = this.live, d = P.spot[s.kind], was = everGot(this.save, s.id); list.push(s.id);
    { const ev = this.save.spotsEver || (this.save.spotsEver = {}), a = ev[L0.key] || (ev[L0.key] = []); if (!a.includes(s.id)) a.push(s.id); }
    if (L0.steps - L0.lastSpotStep <= P.comboSteps + (this.fx('combo80') ? 20 : 0) && L0.spots.length) L0.combo++; else L0.combo = 0;
    L0.comboMax = Math.max(L0.comboMax, L0.combo);
    let mul = 1; const fo = this.fieldOdai;
    if (fo && fo.cond === 'reach' && (fo.spotKind === s.kind) && fo.left > 0) { mul = 1.5; this.clearFieldOdai(); }
    const vmul = (s.kind === 'view' && this.fx('view13') ? 1 + 0.3 * this.fx('view13') : 1) * (this.dv('cam360') ? P.desk.cam360.spot : 1) * (hook(chapterOfKikaku(L0.key), 'spotMul', this, s, L0) || 1);
    const first = !was && L0.type && L0.type.id === 'shoken';
    L0.gainU((d.v[0] * mul + P.comboV * L0.combo) * vmul, d.v[1] * mul, { why: 'spot.' + s.kind });
    L0.addHeat(d.heat + P.comboHeat * L0.combo); L0.addClip('spot.' + s.kind, d.score + (first ? P.types.shoken.firstScore : 0), { kind: s.kind, name: s.name, V: Math.floor(L0.V) });
    L0.boredom = 0; L0.lastSpotStep = L0.steps; L0.afterSpotUntil = L0.steps + 10; L0.spots.push(s.id);
    this.gtag(s.kind === 'view' ? 'spot.view' : s.kind === 'hidden' ? 'spot.hidden' : 'spot.view', 10); if (L0.combo >= 3) this.gtag('combo', 12);
    if (s.kind === 'happen') this.save.rep = Math.min(100, this.save.rep + 1);
    if (s.kind === 'hidden') { this.giveItem(this.rng.pick(['yakusou', 'mizu', 'dokukeshi']), 1); }
    this.sfx('bonus'); this.toast(`撮れ高「${s.name}」 ${list.length}/${this.spotTotal()}${L0.combo >= 1 ? '  寄り道コンボ ×' + L0.combo : ''}`);
    this.emit('spot', { s, n: list.length, combo: L0.combo });
    LS.checkJoins(this);
    for (const dd of Object.values(DK.DEVICES)) if (dd.how.k === 'spot' && ((dd.how.spot && dd.how.spot === s.id) || (dd.how.combo && L0.combo >= dd.how.combo && L0.ch >= dd.ch))) this.getDevice(dd.id);   // 寄り道の置き場(隠し部屋・寄り道コンボ)
    rollHappen(this, 'spot', { trip: L0.combo >= 1 || s.kind === 'hidden' || s.kind === 'rare', spotDef: d });
    hook(chapterOfKikaku(L0.key), 'spotTaken', this, s, { n: list.length, combo: L0.combo });
    if (!this.save.flags.E08) { this.save.flags.E08 = true; this.say([L(PICO, '撮れ高スポットです! 寄り道するほど同接が伸びます。60歩以内に次のスポットを取ると「寄り道コンボ」。')]); }
    return true;
  }
  // ---------- 調べる ----------
  facing() { const p = this.save.pos, [dx, dy] = DIRV[p.dir]; return [p.x + dx, p.y + dy]; }
  interact() { const r = this._interact(); this.pumpChoice(); return r; }
  _interact() {
    if (!this.canAct()) return false;
    const M = this.M(), [x, y] = this.facing();
    const sym = this.symbolAt(M.id, x, y); if (sym) { this.bump(sym); return true; }
    const ac = this.actorAt(M.id, x, y); if (ac) { hook(this.cur(), 'actorBump', this, ac); return true; }
    const npc = M.npcs.find(n => n.x === x && n.y === y && !this.npcGone(n));
    if (npc) { this.talk(npc); return true; }
    const t = M.things[x + ',' + y];
    if (t && !this.isGone(M, x, y)) { this.useThing(t); return true; }
    const sp = M.spots.find(q => q.x === x && q.y === y && (q.mode === 'thing'));
    if (sp) { this.takeSpotIf(sp); return true; }
    return false;
  }
  talk(npc) {
    if (this.calls && this.calls.active && this.calls.active.id === npc.id) this.calls.active = null;   // 話しかけた:無視にはならない
    const f = TALK[npc.id]; if (f) f(this, npc); else this.say([L('', '…………')]);
    if (this.live && !this.dlg) this.advClock(3);
  }
  useThing(t) {
    const sv = this.save;
    switch (t.type) {
      case 'desk': { if (t.partOf) t = this.M().things[t.partOf]; return this.deskMenu(); }
      case 'counter': return this.talk({ id: 'office.clerk' });
      case 'inn': return this.innMenu();
      case 'board': return sv.flags.E13 && !sv.bossDown ? this.say([L('', '(掲示板:「村のおたずねもの」「落とし物」)')]) : this.say([L('', sv.bossDown ? '(掲示板に、1 行だけ「みてる」と書いてある)' : '(掲示板:「村のおたずねもの」「落とし物」)')]);
      case 'tansu': case 'chest': return this.ransack(t);
      case 'pot': return this.breakPot(t);
      case 'sign': return this.say([L('看板', t.text || '(古い看板)')], () => { const sp = this.M().spots.find(s => s.x === t.x && s.y === t.y && s.mode === 'thing'); if (sp) this.takeSpotIf(sp); });
      case 'bell': return this.say([L('', 'ごーん……。割れた鐘の音が、村中に ひびいた。')], () => { this.takeSpotIf(this.spotById('v.bell')); });
      case 'well': { const sp = this.M().spots.find(s => s.x === t.x && s.y === t.y); if (!sp) return this.say([L('', '古い井戸だ。')]); if (!this.live) return this.say([L('', '井戸のそこに、はしごが見える…配信中なら 撮れ高になりそうだ。')]); return this.say([L('', '井戸の底に はしごが。おりていくと、ひみつの小部屋が!')], () => this.takeSpotIf(sp)); }
      case 'leaf': return this.sweep(t);
      case 'safe': return this.enterBreak(this.M().safehouses.find(s => s.id === t.hut));
      case 'nest': return this.say([L('', 'カラスの巣だ。何かくわえて帰ってきそうだ…')]);
      default: return hook(chapterOfMap(this.save.pos.map) || this.cur(), 'thing', this, t);
    }
  }
  deskMenu() {
    if (this.save.pos.map !== 'yuhome') return;
    const rows = [
      { t: '企画会議(配信の準備)', cb: () => this.openPlan() },
      { t: 'セーブする', cb: () => { this.saveNow(); this.setScreen(null); } },
    ];
    if (this.save.flame >= 30) rows.splice(1, 0, { t: `謝罪配信をする(炎上度 ${Math.floor(this.save.flame)})`, cb: () => this.startApology() });
    this.openList('ユウの机', rows);
  }
  openList(title, rows, opt = {}) { this.setScreen({ type: 'list', title, rows, back: opt.back === undefined ? (() => this.setScreen(null)) : opt.back, sub: opt.sub }); }
  closeScreen() { this.setScreen(null); }
  // ---------- 企画会議 ----------
  openPlan() {
    const sv = this.save;
    if (!sv.flags.E02) { this.closeScreen(); if (!hook(this.cur(), 'needPermit', this, () => this.openPlan())) this.say([L(PICO, 'まず配信許可をもらいましょう。')]); return; }
    this.setMode('PLAN');
    const go = (key) => {
      this.closeScreen(); this.setMode('OFF');
      const begin = () => this.startStream(key);
      if (!hook(chapterOfKikaku(key), 'planPick', this, key, begin)) begin();
    };
    const ks = this.kikakuList();
    const rows = ks.map(k => { const ty = this.validType(k.id, this.planType), e = this.estimate(k.id, ty); return { t: k.name, s: `${ty.id !== 'normal' ? '【' + typeLabel(ty) + '】 ' : ''}旬度 ${e.H.toFixed(2)}  同接の上限 ${e.Vmax}  はじまり ${e.V0}`, h: e.H, cb: () => go(k.id) }; });
    const types = this.typeChoices();
    if (types.length > 1) rows.push({ t: `企画の型:${typeLabel(this.planType)}`, s: `ふつう・縛り・耐久・視聴者参加${types.some(t => t.id === 'song') ? '・歌枠' : ''}…(タップで変える)`, cb: () => this.openTypePick() });
    { const d = DK.ensureDesk(sv); if (d.w * d.h > 0) rows.push({ t: `デスク ${d.w}×${d.h}`, s: `使用 ${DK.usedCells(sv)}/${DK.deskCells(sv)} マス  置いた機材 ${d.placed.length}  シナジー ${DK.synergies(sv).length}  (持っている機材 ${DK.ownedIds(sv).length}/26)`, cb: () => this.openDesk() });
      const sp = DK.sponsorList(sv, this.unlockedCh()); if (sp.length) rows.push({ t: `スポンサーの案件(${sp.filter(x => x.done).length}/${sp.length})`, s: sp.filter(x => !x.done).map(x => `${x.name.replace(/の案件$/, '')} ${x.step}/${x.need}`).join('  ') || 'ぜんぶ達成した', cb: () => this.openSponsors() }); }
    rows.push({ t: `出演(${CR.onIds(sv).map(i => CR.crewName(i, sv)).join('・')})`, s: `控え ${CR.benchIds(sv).length}/${P.crew.maxBench}  お留守番 ${CR.restIds(sv).length}  ${CR.tendencyText(sv)}`, cb: () => this.openCast() });
    if (LS.modSlots(sv) > 0) rows.push({ t: `モデレーター(${LS.validMods(sv).length}/${LS.modSlots(sv)} 枠)`, s: LS.validMods(sv).map(LS.nameOf).join('・') || 'まだだれも任命していない', cb: () => this.openMods() });
    const tr = ensureTrend(sv); rows.push({ t: `今週の流行り:${tr.tags.join('・')}`, s: '切り抜き編集で、この札に合う場面を並べると伸びやすい', ok: false, cb: () => {} });
    rows.push({ t: 'やめる', cb: () => { this.closeScreen(); this.setMode('OFF'); } });
    this.setScreen({ type: 'plan', title: '企画会議', rows, back: () => { this.closeScreen(); this.setMode('OFF'); } });
  }
  // ---------- 配信デスク(EXPANSION §4) ----------
  openDesk() { if (this.live || this.battle) return; DK.ensureDesk(this.save); this.setScreen({ type: 'desk', back: () => this.openPlan() }); }
  deskCtx() { const t = this.planType || { id: 'normal' }; return { vote: t.id === 'vote', endure: t.id === 'endure', night: false }; }
  // 机の操作(UI もテストも同じ入口)。変えたら画面を描きなおす。置けないときは理由の文を返す
  deskPlace(id, x, y, rot = 0) { if (this.live) return { ok: false, why: '配信中は動かせない' }; const why = DK.whyNot(this.save, id, x, y, rot); if (why) return { ok: false, why }; DK.place(this.save, id, x, y, rot); this.autosave(); this.emit('screen', this.screen); return { ok: true }; }
  deskRemove(id) { if (this.live) return false; const ok = DK.remove(this.save, id); this.autosave(); this.emit('screen', this.screen); return ok; }
  deskRotate(id) { if (this.live) return false; const ok = DK.rotatePlaced(this.save, id); this.autosave(); this.emit('screen', this.screen); return ok; }
  deskAuto(ctx = this.deskCtx()) { if (this.live) return []; const r = DK.applyAuto(this.save, ctx); this.autosave(); this.emit('screen', this.screen); return r; }
  deskSave(i) { const ok = DK.savePreset(this.save, i); this.autosave(); this.emit('screen', this.screen); return ok; }
  deskLoad(i) { if (this.live) return false; const ok = DK.loadPreset(this.save, i); this.autosave(); this.emit('screen', this.screen); return ok; }
  openSponsors() {
    const sv = this.save, rows = DK.sponsorList(sv, this.unlockedCh()).map(x => ({ t: `${x.done ? '◆ ' : ''}${x.name}`, s: `${x.who}「${x.ask}」 ${x.done ? '達成ずみ' : `${x.step}/${x.need}`}  →  ${DK.sponsorReward(x)}`, ok: !x.done }));
    this.openList('スポンサーの案件', rows.length ? rows : [{ t: '(まだ案件はない)', ok: false }], { back: () => this.openPlan(), sub: '案件の中身は、まだやっていない遊び。そろうと機材や装備がもらえる' });
  }
  // 機材屋。shop: 'inn'(宿の雑貨)/ 'kshop'(宿場の雑貨屋)/ 'chip'(チップの機材屋・第3章から)
  openDeviceShop(shop, back) {
    const sv = this.save, mul = shopMul(sv), ids = DK.shopList(sv, shop, this.unlockedCh());
    const rows = ids.map(id => { const d = DK.DEVICES[id], price = DK.priceOf(id, mul), have = DK.owned(sv, id);
      return { t: d.name, s: have ? 'もっている' : `${price}銭  ${d.text}`, ok: !have && sv.coins >= price, cb: () => { if (sv.coins >= price && !have) { sv.coins -= price; this.getDevice(id); this.sfx('coin'); this.autosave(); } this.openDeviceShop(shop, back); } }; });
    this.openList(`配信機材(所持金 ${sv.coins}銭)`, rows.length ? rows : [{ t: '(いまは並んでいない)', ok: false }], { back: back || (() => this.setScreen(null)) });
  }
  // 企画の型の候補(全企画の和集合。企画に使えない型は「ふつう」になる)
  typeChoices() {
    const seen = new Map(); for (const k of this.kikakuList()) for (const t of typesFor(this, k.id)) if (!t.song) seen.set(hkeyOf('x', t), t);   // 塔の「耐久+歌枠」は「歌枠」を選ぶとそうなるので、並べない
    return [...seen.values()];
  }
  openTypePick() {
    const rows = this.typeChoices().map(t => ({ t: (this.planType && hkeyOf('x', this.planType) === hkeyOf('x', t) ? '◆ ' : '') + typeLabel(t), s: this.typeText(t), cb: () => { this.planType = t; this.openPlan(); } }));
    this.openList('企画の型をえらぶ', rows, { back: () => this.openPlan() });
  }
  typeText(t) {
    const T = P.types;
    switch (t.id) {
      case 'normal': return 'いつものルール';
      case 'shibari': return `${LS_RULES[t.rule].text}。同接の上限 ×${T.shibari.G}。守りきると名場面 +${T.shibari.P}。ボス戦だけは外せる`;
      case 'endure': return `50 分ルールなし・眠気あり。達成で登録者 ×${T.endure.dsMul}。いつでもギブアップできる`;
      case 'vote': return `コメントの多数決で決める(5 回)。民意に従うと得。同接の上限 ×${T.vote.G}`;
      case 'song': return `戦闘中、輪が重なった瞬間に画面の下をタップ。完璧で威力 ×${SG.MUL.perfect}・熱量 +${SG.HEAT}、${SG.CHORUS} 連続でサビ(弾幕)。塔では「耐久+歌枠」になる`;
      case 'shoken': return `ネタバレを見ると名場面が半分。初めてのものは +${T.shoken.firstScore}。同接の上限 ×${T.shoken.G}`;
      default: return '';
    }
  }
  // 出演(出る 3 人+控え 2 人+お留守番。配信前だけ)
  openCast() { this.setScreen({ type: 'cast', back: () => this.openPlan() }); }
  placeCrew(id, group, i = 0) { if (this.live || this.battle) return false; const ok = CR.placeCrew(this.save, id, group, i); if (ok) { this.emit('screen', this.screen); this.autosave(); } return ok; }
  // 戦闘中の交代(フリー行動・1 ラウンド 1 回)
  battleSwap(outId, inId) { return this.battle ? this.battle.swap(outId, inId) : false; }
  // モデレーターの任命(配信前だけ)
  openMods() { this.setScreen({ type: 'mods', back: () => this.openPlan() }); }
  setMod(slot, id) {
    const sv = this.save; if (this.live) return false;
    const cur = [...LS.validMods(sv)]; const n = LS.modSlots(sv); while (cur.length < n) cur.push(null);
    if (slot < 0 || slot >= n) return false;
    if (id && cur.includes(id)) cur[cur.indexOf(id)] = null;
    cur[slot] = id || null; LS.setMods(sv, cur.filter(Boolean)); this.autosave(); this.emit('screen', this.screen); return true;
  }

  // ---------- タンス・壺 ----------
  camState() { const L0 = this.live; return { gear: gearClipMul(this.save) * (L0 && L0.audit && L0.clock < L0.audit.until ? P.happen.audit.clip : 1), kessoku: L0 ? L0.kessoku : false, night: L0 ? L0.night : false, afterSpot: L0 ? L0.steps <= L0.afterSpotUntil : false, mira: false }; }
  ransack(t) {
    const sv = this.save, M = this.M(); const done = sv.ransacked[M.id] || (sv.ransacked[M.id] = []);
    if (done.includes(t.id)) return this.say([L('', '(もう 中を見た)')]);
    const take = (opt = {}) => {
      done.push(t.id);
      const lo = t.loot || { coins: 30 };
      if (t.type === 'chest') { /* 宝箱はお約束:炎上しない */ }
      if (lo.item) { this.giveItem(lo.item, 1); this.toast(`${ITEMS[lo.item].name}を手に入れた`); }
      if (lo.flag) { sv.flags[lo.flag] = true; CR.grantGear(this); }
      if (lo.coins) { sv.coins += lo.coins; this.toast(`${lo.coins}銭 手に入れた`); }
      this.sfx('coin');
      if (t.type === 'chest') { if (this.live) this.live.boredom = 0; if (this.fieldOdai && this.fieldOdai.cond === 'nochest') this.failFieldOdai(); return; }
      if (!this.live) { this.autosave(); return; }
      const L0 = this.live;
      const p = Math.min(1, clipChance(P.ransack.base, { turned: opt.turned, picoWatch: opt.pico, ...this.camState() }) * this.ransackMul());
      if (opt.turned) L0.turnAway = P.turnAwaySteps;
      this.gtag('ransack', 12);
      if (this.rng.next() < p) {
        this.flameUp(P.ransack.B); sv.rep = Math.max(-100, sv.rep + P.ransack.R);
        L0.gainU(P.flameCut, 0, { why: 'ransack.clip' }); L0.addClip('ransack', 60, { bad: true, kind: 'ransack', name: '民家に不法侵入' });
        this.feed.say({ name: '通りすがり', text: '勇者、民家に不法侵入…', shown: '勇者、民家に不法侵入…', kind: 'arashi', life: 8 });
        this.say([L(PICO, '映ってました! 「勇者、民家に不法侵入」で切り抜かれています…!'), ...this.e06()], () => this.afterFlame());
      } else {
        this.say([L(PICO, '映っていません、セーフです。'), ...this.e06()]);
      }
    };
    if (!this.live) return take();
    const opts = [
      { t: 'ふつうにあける', cb: () => take({}) },
      ...(this.dv('cam360') ? [] : [{ t: 'カメラに背を向けてあける(同接 -1%/歩 5歩)', cb: () => take({ turned: true }) }]),
      { t: sv.bond.pico >= 20 ? 'ピコに見張ってもらう' : '(ピコの見張りは 絆 20 から)', cb: () => take(sv.bond.pico >= 20 ? { pico: true } : {}) },
      { t: 'やめる', cb: () => {} },
    ];
    this.ask(t.type === 'chest' ? '宝箱をあける?' : 'タンスを あける?', t.type === 'chest' ? [{ t: 'あける', cb: () => take({}) }, { t: 'やめる', cb: () => {} }] : opts, '', t.type === 'chest' ? null : 'ransack');
  }
  // 漁る行動(タンス・壺)の切り抜かれ率への機材の倍率:360度カメラ ×1.3(背を向けても映る)/ 遅延配信モジュール ×0.6(+ボイスチェンジャーで ×0.8)
  ransackMul() {
    let m = 1; if (this.dv('cam360')) m *= P.desk.cam360.clip;
    if (this.dv('delay')) { m *= P.desk.delay.clip; if (this.sy(13)) m *= DK.sm(this.live, P.desk.delay.clipSyn); }
    return m;
  }
  e06() {
    if (this.save.flags.E06) return []; this.save.flags.E06 = true;
    return [L(PICO, 'タンスを開けるときは「背を向けて」カメラに映らないようにする手もあります。'), L(PICO, 'ただし背を向けると 画面が後頭部になって、同接がちょっと減ります。')];
  }
  breakPot(t) {
    const sv = this.save, M = this.M(); const done = sv.ransacked[M.id] || (sv.ransacked[M.id] = []);
    if (done.includes(t.id)) return;
    done.push(t.id);
    const c = 10 + this.rng.int(41); sv.coins += c; this.toast(`壺から ${c}銭`); this.sfx('coin'); this.emit('fx', { fx: 'vase', x: t.x, y: t.y });
    if (!this.live) { sv.rep = Math.max(-100, sv.rep - 1); this.autosave(); return; }
    const L0 = this.live; this.gtag('pot', 12);
    const p = Math.min(1, clipChance(P.pot.base, this.camState()) * this.ransackMul());
    if (this.rng.next() < p) {
      this.flameUp(P.pot.B); sv.rep = Math.max(-100, sv.rep + P.pot.R);
      L0.addClip('pot', 40, { bad: true, kind: 'pot', name: '壺割り勇者' });
      this.feed.say({ name: 'おばあさん', color: '#f2b8c6', text: 'うちの壺を割ったのはだれだい!', shown: 'うちの壺を割ったのはだれだい!', kind: 'arashi', life: 8 });
      this.afterFlame();
    } else sv.rep = Math.max(-100, sv.rep + P.pot.Rhid);
  }
  afterFlame() {
    const sv = this.save; if (updateFlaming(sv)) {
      this.sfx('alert'); this.emit('flame', true);
      this.say([L(PICO, '炎上中です!(炎上度 60 以上)店の値段が上がり、アンチが村と森に出ます。'), L(PICO, '鎮火は 宿で泊まる/謝罪配信/善行クエストで。時間でも下がります。キラさんの「お気持ち表明」も出ました…読むと炎上度がさらに上がるので、読まないほうがいいです。')]);
    }
  }
  sweep(t) {
    const sv = this.save, q = sv.quests, M = this.M(); const done = sv.ransacked[M.id] || (sv.ransacked[M.id] = []);
    if (q.temple !== 'taken') return this.say([L('', '落ち葉の山だ。(神官見習いに 話しかけてみよう)')]);
    done.push(t.id); q.templeLeaf = (q.templeLeaf || 0) + 1; this.toast(`落ち葉を掃いた ${q.templeLeaf}/3`); this.sfx('move'); this.autosave();
  }
  finishQuest(id, item) {
    const sv = this.save; sv.quests[id] = 'done';
    this.giveItem(item, 1); sv.rep = Math.min(100, sv.rep + Math.round(P.goodQuest.R * (1 + 0.3 * (LS.fxMap(sv).rep13 || 0)))); sv.flame = Math.max(0, sv.flame + P.goodQuest.B); updateFlaming(sv);
    this.sfx('up'); this.toast('善行! 評判 +5 / 炎上度 -10'); this.autosave();
  }
  useItemField(id, who) {
    const sv = this.save, it = ITEMS[id]; if (!it || !(sv.items[id] > 0)) return false;
    if (this.live && this.live.type && this.live.type.rule === 'noheal' && this.live.shibariOk && (it.hp || it.hpAll || it.rev)) { this.toast('縛り中:回復はできない'); return false; }
    if (it.fuel) { const l = ensureCh3(sv).lantern; if (l.fuel >= 100) { this.toast('燃料は満タンだ'); return false; } l.fuel = Math.min(100, l.fuel + it.fuel); l.on = true; sv.items[id]--; if (sv.items[id] <= 0) delete sv.items[id]; this.sfx('heal'); this.toast('ランタンに油をさした'); return true; }
    if (it.reveal === 'mirage') {   // 方位磁石(第4章):その配信の蜃気楼の陣を全部見せる(踏んでもだまされない)
      const r = this._race; if (!(this.live && r && r.kindR === 'race' && r.mirage && r.mirage.length)) { this.toast('蜃気楼は ここには ない'); return false; }
      if (r.revealed) { this.toast('もう 蜃気楼は 見えている'); return false; }
      r.revealed = true; for (const id of r.mirage) if (!r.jin[id]) r.jin[id] = 'seen'; sv.items[id]--; if (sv.items[id] <= 0) delete sv.items[id];
      this.sfx('heal'); this.toast('方位磁石が 蜃気楼の陣を 指した(その陣は ふんでも だまされない)'); this.fieldEvent('mirage.seen'); return true;
    }
    if (it.reveal === 'tower') {   // 夜景の地図(第5章):この階の撮れ高・宝・敵の数と、いちばん近い撮れ高の向きを教える
      const M = this.M(); if (!(this._tower && this.live && M && M.ch5)) { this.toast('塔の中で 使う地図だ'); return false; }
      const p = sv.pos, got = this.spotsGot(), took = sv.ransacked[M.id] || [], sp = (M.spots || []).filter(q => q.mode !== 'event' && !got.includes(q.id)), box = Object.values(M.things).filter(t => t.type === 'chest' && !took.includes(t.id)).length, foe = this.activeSymbols(M.id).length, nr = sp.sort((u, v) => Math.abs(u.x - p.x) + Math.abs(u.y - p.y) - Math.abs(v.x - p.x) - Math.abs(v.y - p.y))[0];
      sv.items[id]--; if (sv.items[id] <= 0) delete sv.items[id]; this.sfx('heal');
      this.say([L(PICO, `この階には 撮れ高が ${sp.length} か所、宝が ${box} か所、敵が ${foe} 体 います。`), ...(nr ? [L(PICO, `いちばん近い撮れ高は ${nr.x < p.x ? '西' : nr.x > p.x ? '東' : ''}${nr.y < p.y ? '北' : nr.y > p.y ? '南' : ''} の方です。`)] : [])]); return true;
    }
    const targets = it.hpAll ? sv.party : [sv.party.find(p => p.id === who)]; let used = false;
    for (const t of targets) {
      if (!t) continue; const s = statsFor(t, this.lv);
      if (it.hp && t.hp > 0 && t.hp < s.hp) { t.hp = Math.min(s.hp, t.hp + it.hp); used = true; }
      if (it.hpAll && t.hp > 0 && t.hp < s.hp) { t.hp = Math.min(s.hp, t.hp + it.hpAll); used = true; }
      if (it.mp && t.mp < s.mp) { t.mp = Math.min(s.mp, t.mp + it.mp); used = true; }
      if (it.rev && t.hp <= 0) { t.hp = Math.max(1, Math.floor(s.hp * it.rev)); used = true; }
    }
    // 全体の道具でも、熱量・眠気・反動は 1 回だけ(第5章で全体 × 眠気が出たため、対象のループの外に出した)
    if (it.heat && this.live) { this.live.addHeat(it.heat); used = true; }
    if (it.zz && this.live && this.live.sleep != null) { this.live.sleep = Math.max(0, this.live.sleep + it.zz); used = true; }   // 眠気ざまし(zz は負の数)
    if (it.back && this._tower && this.live) { this._tower.energy = this.live.clock + it.back.min * 60; used = true; }   // 魔力ドリンクの反動の予約(第5章)
    if (!used) { this.toast('いまは使う必要がない'); return false; }
    sv.items[id]--; if (sv.items[id] <= 0) delete sv.items[id]; this.sfx('heal'); this.autosave(); return true;
  }
  // ---------- 装備(武器 w / 防具 a / 飾り x。各 1 枠) ----------
  gearOwned(id) { return (this.save.gear && this.save.gear[id]) || 0; }
  gearWorn(id) { return this.save.party.reduce((a, p) => a + (['w', 'a', 'x'].filter(k => p.equip && p.equip[k] === id).length), 0); }
  gearFree(id) { return this.gearOwned(id) - this.gearWorn(id); }
  buyGear(id) {
    const sv = this.save, e = EQUIP[id]; if (!e) return false;
    const price = Math.ceil(e.price * shopMul(sv));
    if (sv.coins < price || this.gearOwned(id) >= 1) return false;     // 同じ装備は 1 つまで
    sv.coins -= price; sv.gear = sv.gear || {}; sv.gear[id] = (sv.gear[id] || 0) + 1; this.sfx('coin'); this.autosave(); return true;
  }
  // id=null ではずす。使えない(持っていない/枠ちがい/ほかの人がつけている)ときは false
  equip(pid, slot, id) {
    const p = this.save.party.find(x => x.id === pid); if (!p || !['w', 'a', 'x'].includes(slot)) return false;
    p.equip = p.equip || { w: null, a: null, x: null };
    if (id != null) { const e = EQUIP[id]; if (!e || e.slot !== slot || !CR.canWear(e, pid) || (p.equip[slot] !== id && this.gearFree(id) <= 0)) return false; }
    p.equip[slot] = id;
    const s = statsFor(p, this.lv); p.hp = Math.min(p.hp, s.hp); p.mp = Math.min(p.mp, s.mp);   // 最大値が下がったぶん切りつめる(上がっても現在値は増やさない)
    this.sfx('move'); this.autosave(); return true;
  }
  syncChapters() {
    const c = this.save.chapters || (this.save.chapters = { unlocked: 1, cleared: [] });
    // 章のしめくくりの旗から、クリアの記録を直す(以前は第1章のエンディング直後に保存されず、読み直すと第2章が開かないことがあった)
    repairScenes(this.save);
    for (const n of c.cleared) if (chapterOf(n + 1) && c.unlocked < n + 1) c.unlocked = n + 1;
    ensureFun(this.save);
    if (c.cleared.includes(1)) DK.giveDevice(this.save, 'mic');   // 旗から直した人にも、第1章の終わりの「定番マイク」を渡す
  }
  // 旗を立てる所が無かった物:宝物庫の宝箱を開けた人に「砂除けの陣羽織」
  repairFlags() { const sv = this.save; for (const M of Object.values(MAPS)) for (const t of Object.values(M.things)) if (t.loot && t.loot.flag && (sv.ransacked[M.id] || []).includes(t.id)) sv.flags[t.loot.flag] = true; }
  // 店に並ぶか:その町に着いていれば並ぶ(open.町 の旗が無い章・前の版の記録でも、章に着いていれば開く)
  isOpen(o) { if (o === 'mori') return !!this.save.flags.reachedForest; const c = chapterOfMap(o); return !!this.save.flags['open.' + o] || !!(c && c.id > 1 && this.chapterReached(c.id)); }
  giveItem(id, n) { if (n <= 0) return; this.save.items[id] = (this.save.items[id] || 0) + n; }
  bondUp(id, d) {
    const b = this.save.bond, before = b[id] || 0; b[id] = Math.min(100, before + d);
    for (const th of [20, 40, 60, 80, 100]) if (before < th && b[id] >= th) { const m = `${id}.${th}`; if (!this.save.memories.includes(m)) this.save.memories.push(m); this.toast('思い出カードを 1 枚もらった'); }
    this.emit('bond', { id, v: b[id] });
  }
  // ---------- 宿屋・店 ----------
  innMenu() {
    const sv = this.save;
    const rows = [
      { t: '泊まる(HP/MP 全回復・炎上度 -5)', cb: () => this.rest() },
    ];
    if (sv.pos.map !== 'inn') rows.splice(1, 0, { t: '企画会議(配信の準備)', cb: () => this.openPlan() });   // 第2章は宿で企画会議(E22)
    if (sv.flame >= 30) rows.push({ t: `謝罪配信をする(炎上度 ${Math.floor(sv.flame)})`, cb: () => this.startApology() });
    if (DK.shopList(sv, 'inn', this.unlockedCh()).length) rows.push({ t: '雑貨(配信機材)を見る', s: 'リングライト・寝落ち防止アラーム・HP モニター', cb: () => this.openDeviceShop('inn', () => this.innMenu()) });
    if (DK.shopList(sv, 'chip', this.unlockedCh()).length) rows.push({ t: 'チップの機材屋', cb: () => this.openDeviceShop('chip', () => this.innMenu()) });
    { const tk = CR.innTalkRows(this); if (tk.length) rows.push({ t: '仲間の会話を聞く', s: `${tk.length} 件`, cb: () => this.openList('仲間の会話', tk, { back: () => this.innMenu() }) }); }
    rows.push({ t: 'セーブする', cb: () => { this.saveNow(); this.closeScreen(); } });
    this.openList(MAPS[sv.pos.map] ? MAPS[sv.pos.map].name : '宿', rows);
  }
  rest() {
    const sv = this.save; this.closeScreen(); this.healAll();
    sv.flame = Math.max(0, sv.flame + P.restB); updateFlaming(sv);
    for (const k of Object.keys(sv.kikaku)) sv.kikaku[k].H = Math.min(1, sv.kikaku[k].H + P.H.sleep);
    const t = PICO_INN.find(x => !sv.flags[x.id]);
    this.sfx('heal'); CR.grantGear(this);
    if (!t) return this.say([L('', 'ぐっすり眠った。'), L('', '(絆の会話は ここまで。)')]);
    sv.flags[t.id] = true;
    this.ask(t.q, t.opts.map(o => ({ t: o[0], cb: () => this.say([L(PICO, o[2].replace(/^ピコ「|」$/g, ''))], () => { this.bondUp('pico', o[1]); this.toast(`絆 ピコ +${o[1]}`); }) })), 'ピコ');
  }
  openShop() {
    const sv = this.save, mul = shopMul(sv);
    const rows = Object.entries(ITEMS).filter(([, it]) => !it.open || this.isOpen(it.open)).map(([id, it]) => {
      const price = Math.ceil(it.price * mul);
      return { t: `${it.name}`, s: `${price}銭 (持っている ${sv.items[id] || 0})`, ok: sv.coins >= price, cb: () => { if (sv.coins >= price) { sv.coins -= price; this.giveItem(id, 1); this.sfx('coin'); this.autosave(); this.openShop(); } } };
    });
    for (const [id, e] of Object.entries(EQUIP)) {
      if (e.open && !this.isOpen(e.open)) continue;
      if (e.who) continue;   // 仲間専用の装備は店に並ばない(場面・絆・仲で手に入る)
      const price = Math.ceil(e.price * mul), have = this.gearOwned(id) >= 1;
      rows.push({ t: `${SLOT_NAME[e.slot]}:${e.name}`, s: have ? `もっている(${gearText(e)})` : `${price}銭  ${gearText(e)}`, ok: !have && sv.coins >= price, cb: () => { if (this.buyGear(id)) this.openShop(); } });
    }
    if (sv.pos.map === 'kshop' && DK.shopList(sv, 'kshop', this.unlockedCh()).length) rows.unshift({ t: '雑貨(配信機材)を見る', s: '2窓モニター・防音パネル・読み上げスピーカー・投票ボタン', cb: () => this.openDeviceShop('kshop', () => this.openShop()) });
    this.openList(`行商人(所持金 ${sv.coins}銭${sv.flaming ? ' / 炎上値上げ中' : ''})`, rows);
  }
  // ---------- 休憩(セーフハウス) ----------
  enterBreak(hut, restored = false) {
    const L0 = this.live; if (!L0) return;
    this.hutId = hut ? hut.id : null; this.breakMs = 0; this.breakLoss = 0;
    this.setMode('BREAK'); this.emit('live', false);
    const open = () => {
      const rows = [
        { t: '休憩する(HP/MP 全回復・ピコと雑談)', cb: () => { this.healAll(); this.bondUp('pico', 3); this.sfx('heal'); this.toast('絆 ピコ +3'); } },
        { t: 'セーブする', cb: () => { this.saveNow(); } },
        { t: '配信に戻る(おかえり +5%)', cb: () => this.resumeLive() },
        { t: '今日はここまで(配信を閉じる)', cb: () => { this.closeScreen(); this.closeMenu(true); } },
      ];
      this.setScreen({ type: 'break', title: hut ? hut.name : '休憩中', rows, back: () => this.resumeLive(), backLabel: 'もどる(配信に戻る)' });
    };
    this._breakOpen = open;
    const sv = this.save;
    if (!restored && hook(chapterOfKikaku(L0.key), 'breakEnter', this, L0, open)) return;
    open();
  }
  tickBreak(dtSec) {
    if (this.mode !== 'BREAK' || !this.live) return;
    this.breakMs += dtSec * 1000; const mins = Math.floor(this.breakMs / 60000);
    while (this.breakLoss < Math.min(mins, P.breakLossMax)) { this.breakLoss++; this.live.lose(P.breakLossPerMin, 'break'); this.emit('breakloss', this.breakLoss); }
  }
  resumeLive() {
    const L0 = this.live; this.closeScreen(); L0.gainU(0, 0, {}); L0.gainRaw(L0.V * P.breakBack, 'okaeri'); L0.heat = 20; L0.boredom = 0;
    this.setMode('LIVE_FIELD'); this.emit('live', true); this.sfx('live'); this.say([L('コメント', 'おかえり〜!')]);
  }
  // ---------- 戦闘 ----------
  bump(sym) {
    const L0 = this.live; if (!L0) return;
    const r = hook(chapterOfKikaku(L0.key), 'bossBump', this, sym, L0); if (r && r.enemies) sym = r; else if (r) return;   // { …敵 } が返ったら、その顔ぶれで戦う(時間帯で入れかわる敵など)
    // 縛り:ボス戦だけは、縛りを外すか聞く(外すと縛り失敗)
    if (L0.type && L0.type.id === 'shibari' && L0.shibariOk && !L0.shibariAsked && sym.enemies.some(e => ENEMIES[e] && ENEMIES[e].boss)) {
      L0.shibariAsked = true;
      return this.ask('ボス戦です。縛り(' + typeLabel(L0.type) + ')を外しますか?', [{ t: '縛りのまま挑む', cb: () => this.startBattle(sym) }, { t: '縛りを外す(縛り失敗:上乗せなし・同接 −10%)', cb: () => { this.shibariFail(); this.startBattle(sym); } }], 'ピコ', 'shibari.boss');
    }
    this.startBattle(sym);
  }
  shibariFail() { const L0 = this.live; if (!L0 || !L0.shibariOk) return; L0.shibariOk = false; L0.type = { ...L0.type, failed: true }; L0.Vmax = Math.max(L0.vfloor, Math.floor(L0.Vmax / P.types.shibari.G)); L0.lose(P.types.shibari.fail, 'shibari.fail'); this.toast('縛り失敗…上乗せが消えた'); }
  startBattle(sym) {
    const L0 = this.live, sv = this.save;
    const en = sym.enemies; const boss = en.some(e => ENEMIES[e] && ENEMIES[e].boss);
    this.battleSym = sym; this.setMode('LIVE_BATTLE');
    this.gtags.clear();
    const rule = L0.type && L0.type.id === 'shibari' && L0.shibariOk ? L0.type.rule : null;
    this.battle = new Battle({ save: sv, live: L0, feed: this.feed, rng: this.rng, enemies: en, boss, ch: (chapterOfMap(sv.pos.map) || this.cur()).id, exposed: !!sym.exposed, g: this, rule });
    this.emit('bgm', this.bgmKey());   // 戦闘の中身が決まってから選び直す(setMode のときはまだ空で、ボスの曲も歌枠の曲も鳴っていなかった)
    const b = this.battle; b.start(); this.battleIdx++;
    if (this.nextStun) { b.stun(this.nextStun); this.nextStun = 0; }
    if (this.nextSkip) { const e0 = b.alive('enemy')[0]; if (e0) e0.skipNext = true; this.nextSkip = 0; }
    hook(this.cur(), 'battleStart', this, b, sym);
    for (const e of b.enemies) { const d = sv.dex[e.id] || (sv.dex[e.id] = { seen: 0, beat: 0, toreko: false }); d.seen++; }
    if (boss) hook(chapterOfKikaku(L0.key), 'bossIntro', this, b);
    if (this.fx('hintrec')) { const e1 = b.enemies.find(e => sv.dex[e.id] && sv.dex[e.id].seen > 1 && !sv.dex[e.id].toreko && e.data.hint); if (e1) { b.hintText = `かこもん:${e1.name}は「${e1.data.hint}」`; LS.modFire(this, 'hintrec', b.hintText); } }
    if (L0.type && L0.type.id === 'vote' && L0.voteLeft > 0 && !this.screen) { L0.voteLeft--; rollHappen(this, 'battle', { force: 'poll' }); }
    else rollHappen(this, 'battle');
    // 探索お題:宝箱を開けなかった → クリア
    this.feed.rows = this.rows || P.rowsPhone;
    this.emit('battle', b);
  }
  feedCtx() {
    const b = this.battle, L0 = this.live, sv = this.save;
    const tags = b ? b.tags() : new Set(['explore']);
    tags.add('ch:' + (KIKAKU[L0.key] ? KIKAKU[L0.key].ch : 1)); tags.add('map:' + sv.pos.map);
    if (this._tower) { const bd = hook(this.cur(), 'band', this); tags.add('tower'); tags.add('band:' + bd); if ((L0.sleep || 0) >= 70) tags.add('sleep'); if (sv.pos.map === 'tou_50') tags.add('moon'); if (sv.pos.map === 'tou_75') tags.add('dream'); if (bd === 'shinya' || bd === 'ushi') tags.add('luna_yoru'); }
    for (const [k, t] of this.gtags) if (t > this.feed.t) tags.add(k); else this.gtags.delete(k);
    if (SG.songLive(L0)) tags.add('song');
    if (this.M().dim) tags.add('dark'); if (L0.night) tags.add('night'); if (sv.flaming) tags.add('flame.on');
    if (L0.heat >= 70) tags.add('heat.high'); if (L0.heat < 20) tags.add('heat.low');
    if (L0.full) tags.add('v.full');
    if (this.vHist.length >= 6) { const a = this.vHist[0], z = this.vHist[this.vHist.length - 1]; if (z > a * 1.1 + 1) tags.add('v.up'); else if (z < a * 0.92) tags.add('v.down'); }
    if (b) { const hp = b.allies.find(a => a.id === 'yu'); if (hp && hp.alive && hp.hp / hp.maxHp < 0.4) tags.add('hero.hpLow'); }
    const regs = Object.keys(sv.regulars).filter(r => sv.regulars[r].on && !(r === 'hatsumi' && sv.streams.count < 10));
    const mods = LS.validMods(sv), modPending = mods.filter(m => !(L0.modSeen || {})[m]);
    const enemies = b ? b.alive('enemy').map(e => ({ name: e.name, weakText: Object.keys(e.weak).map(elemName).join('・') || '火' })) : [];
    return {
      V: L0.V, heat: L0.heat, kessoku: L0.kessoku, flaming: sv.flaming, boss: !!(b && b.boss), mode: b ? 'battle' : 'field', tags, rows: this.rows || P.rowsPhone,
      slow: !!this.slow, regulars: regs, enemies, spotName: '', odaiOk: !!b && b.odai.length < P.odaiMax, odaiAccepted: b ? b.odaiAccepted : 0,
      makeOdai: b ? () => b.makeOdai({}) : null, paused: !!this.dlg && this.mode !== 'LIVE_BATTLE',
      dev: DK.devCtx(L0), mods, modPending, fx: L0.fxBase || {}, noTroll: !!(L0.audit && L0.clock < L0.audit.until) || !!(b && b.noTrollR > 0), fanShare: CR.fanShare(sv, b ? { on: b.allies.map(a => a.id), bench: b.bench.map(a => a.id) } : undefined), reform: LS.reformable(sv), reformV: ((sv.listeners || {}).kuromaru || {}).reform || 0, netaWeak: enemies[0] ? enemies[0].weakText : null,
    };
  }
  tickFeed(dt) {
    if (!this.live || !this.feed || (this.mode !== 'LIVE_FIELD' && this.mode !== 'LIVE_BATTLE')) return;
    if (this.battle && isOffline(this.battle)) return;   // 回線落ち:コメント・お題の時計・ハプニングが止まる(第4章)
    happenTick(this, dt);
    const ctx = this.feedCtx();
    const gone = this.feed.tick(dt, ctx);
    for (const it of gone) { if (this.battle) this.battle.onFeedGone(it, 'expire'); else if (it.kind === 'odai' && this.fieldOdai && this.fieldOdai.itemId === it.id) this.fieldOdai = null; }
    const L0 = this.live;
    this.pumpChoice();
    for (const e of this.feed.drainEvents()) if (e.type === 'spawn' && e.item.regId) { (L0.modSeen || (L0.modSeen = {}))[e.item.regId] = 1; if (L0.kessoku) L0.kessokuSeen[e.item.regId] = 1; }
  }
  // コメントのタップ(戦闘中も探索中も)
  tapComment(id) {
    const it = this.feed.get(id); this.tapLog.push({ t: this.now(), id, hit: !!it, mode: this.mode }); if (this.tapLog.length > 400) this.tapLog.shift();
    if (!it) return { k: 'gone' };
    const L0 = this.live;
    if (L0.micOff && (this.feed.t < L0.micOff.until || L0.micOff.rounds > 0) && it.kind !== 'arashi') { this.toast('マイクが入っていない…コメントが反応しない'); return { k: 'mute' }; }
    if (it.callout) { this.toast(trustText(this, it)); return { k: 'none' }; }   // 第3章:名札のタップで信用度
    if (it.kind === 'arashi' && it.reg) return this.tapReform(it);
    if (this.battle) {
      const r = this.battle.tap(id); if (r && r.k === 'odai') this.chose('odai', 0, 2); if (r && r.k === 'hint' && r.text) this.toast(r.text); if (r && r.k === 'spoil') this.toast(r.text); if (r && r.k === 'haha') this.toast('ははの「読む」:みんなの HP が回復'); this.emit('tap', r);
      if (it.kind === 'regular' && r && r.k !== 'none' && r.k !== 'gone') this.affinity(it.regId, P.listen.tapI, 'tap');
      return r;
    }
    // 探索中
    if (it.kind === 'regular') { const r = LS.tapEffect({ g: this, b: null, it }); if (it.regId === 'haha') { this.healFrac(0.05); this.toast('ははの「読む」:みんなの HP が回復'); } this.feed.remove(id, 'read'); this.affinity(it.regId, P.listen.tapI, 'tap'); return { k: 'regtap', r }; }
    if (it.kind === 'ouen') { this.live.addHeat(3); this.feed.remove(id, 'read'); if (it.tutorial) this.toast('熱量 +3'); return { k: 'read' }; }
    if (it.kind === 'arashi' && !it.owner && this.dv('voice')) return this.voiceRead(it);
    if (it.kind === 'arashi') { this.feed.remove(id, 'block'); this.live.blocks++; if (this.live.blocks > P.blockFree) { this.save.rep = Math.max(-100, this.save.rep - P.blockCostR); this.flameUp(P.blockCostB); this.toast('器が小さい… 評判 -2 / 炎上度 +3'); this.afterFlame(); return { k: 'block.cost' }; } return { k: 'block' }; }
    if (it.kind === 'odai' && it.odai.field) { const fo = this.acceptFieldOdai(it); this.chose('odai.field', 0, 2); return { k: 'odai', field: fo }; }
    return { k: 'none' };
  }
  // ボイスチェンジャー:荒らしを「声を変えて読む」。ブロックに数えず、荒らしは祈り銭になって消える
  voiceRead(it) {
    const L0 = this.live, c = DK.voiceAmount(L0, it); this.feed.remove(it.id, 'read'); L0.coinsIn += c;
    L0.donors = L0.donors || {}; L0.donors['声を変えた荒らし'] = (L0.donors['声を変えた荒らし'] || 0) + c;
    this.toast(`声を変えて読んだ ${c}銭`); this.sfx('coin'); return { k: 'voice', coins: c };
  }
  // 名札つきの荒らし(黒丸)。「ブロック」か「読み返す」(§1.5)。会話の選択肢で選ぶ(どちらも選ばなければ、そのまま流れる)
  tapReform(it) {
    const id = it.reg, name = LS.nameOf(id), L0 = this.live;
    this.ask(`${name}:「${it.text}」`, [
      { t: '読み返して、返事をする(熱量 −2 / 更生 +10)', cb: () => this.reformPick(it.id, 'read') },
      { t: 'ブロックする(更生 −10)', cb: () => this.reformPick(it.id, 'block') },
      { t: 'そのまま流す', cb: () => {} },
    ], 'ピコ', 'reform');
    void L0; return { k: 'reform.ask' };
  }
  reformPick(itemId, how) {
    const it = this.feed.get(itemId), L0 = this.live; if (!it || !L0) return null; const id = it.reg;
    this.feed.remove(itemId, how === 'read' ? 'read' : 'block');
    if (how === 'read') {
      L0.addHeat(P.listen.reformHeat); const v = LS.reformAdd(this, P.listen.reformStep); if (this.battle) this.battle.reformBonus = true;
      this.feed.say({ name: LS.nameOf(id), color: it.color, text: v >= P.listen.reformNeed ? '…まあ、悪くない' : '…ふん', shown: '…', kind: 'zatsu', life: 5 }); this.toast(`${LS.nameOf(id)}に返事をした(更生 ${v}/${P.listen.reformNeed})`);
    } else {
      L0.blocks++; LS.reformAdd(this, -P.listen.reformStep);
      if (L0.blocks > P.blockFree) { this.save.rep = Math.max(-100, this.save.rep - P.blockCostR); this.flameUp(P.blockCostB); this.afterFlame(); }
    }
    this.sfx('accept'); return { k: how === 'read' ? 'reform.read' : 'reform.block' };
  }
  healFrac(f) { for (const p of this.save.party) { const s = statsFor(p, this.lv); if (p.hp > 0) p.hp = Math.min(s.hp, p.hp + Math.floor(s.hp * f)); } }
  picoHintNow() { if (this.live) this.picoHint(); }
  // ハプニング「逆凸の電話」:章ごとの口(第2章は凸のカード)があれば開く
  sideHint() { return hook(chapterOfMap(this.save.pos.map) || this.cur(), 'sideHint', this) || null; }   // 階段の人:いまの階の案内板の札
  happenCall() { return !!hook(this.cur(), 'happenCall', this); }
  // 探索お題
  spawnFieldOdai2() {
    const ids = hook(this.cur(), 'fieldOdai', this) || []; if (!ids.length) return;
    const def = this.rng.weighted(ids.map(odaiById).filter(Boolean), d => d.weight); if (!def) return;
    const rw = rewardOf(def, def.star, { live: this.live, bored: this.save.boredom[def.cat] || 0, regular: false, ei: 10 }), text = this.rng.pick(def.text);
    const od = { def, star: def.star, text, reward: rw, field: true };
    const ctx = this.feedCtx(); ctx.makeOdai = () => od; const it = this.feed.spawnOdai(ctx);
    if (it) this.toast('コメントがお題になりそうだ(タップで受ける)');
  }
  spawnFieldOdai() {
    if (this.cur().id > 1) return this.spawnFieldOdai2();
    const L0 = this.live, M = this.M(), got = this.spotsGot();
    const views = M.spots.filter(s => s.kind === 'view' && !got.includes(s.id));
    const chests = Object.values(M.things).filter(t => t.type === 'chest' && !(this.save.ransacked[M.id] || []).includes(t.id));
    const opts = []; if (views.length) opts.push('view'); if (chests.length >= 2) opts.push('nochest');
    if (!opts.length) return;
    const kind = this.rng.pick(opts), def = odaiById(kind === 'view' ? 'odai.field.view' : 'odai.field.nochest');
    const star = def.star, text = kind === 'view' ? 'あの高い木の上、何かない?' : '宝箱を2つ、開けずに通りすぎて';
    const rw = rewardOf(def, star, { live: L0, bored: this.save.boredom[def.cat] || 0, regular: false, ei: 10 });
    const od = { def, star, text, reward: rw, field: true };
    const ctx = this.feedCtx(); ctx.makeOdai = () => od; const it = this.feed.spawnOdai(ctx);
    if (it) { this.toast('コメントがお題になりそうだ(タップで受ける)'); this.fieldOdaiPending = { itemId: it.id, kind }; }
  }
  acceptFieldOdai(it) {
    const od = it.odai, def = od.def;
    this.feed.remove(it.id, 'accept');
    this.save.boredom[def.cat] = Math.min(1, (this.save.boredom[def.cat] || 0) + P.boredomAdd);
    if (def.cond.kind === 'fcount' || def.cond.kind === 'fforbid') this.fieldOdai = { def, star: od.star, text: od.text, kind: def.cond.kind, n: 0, left: def.cond.steps || 300, reward: od.reward, itemId: it.id };
    else if (def.cond.kind === 'reach') this.fieldOdai = { def, star: od.star, text: od.text, cond: 'reach', spotKind: def.cond.spotKind || 'view', left: def.cond.steps, reward: od.reward, itemId: it.id };
    else this.fieldOdai = { def, star: od.star, text: od.text, cond: 'nochest', need: 2, passed: new Set(), left: 150, reward: od.reward, itemId: it.id };
    this.live.addHeat(5); this.toast(`お題「${od.text}」を受けた`); return this.fieldOdai;
  }
  clearFieldOdai() {
    const fo = this.fieldOdai; if (!fo) return; const L0 = this.live;
    const rw = fo.reward; L0.gainU(0, rw.dV, { why: 'odai.field' }); L0.coinsIn += rw.coins; L0.addHeat(rw.heat); L0.odaiDone++; L0.boredom = 0;
    L0.addClip('odai.field', 10 * fo.star, { kind: 'odai' }); this.fieldOdai = null; this.sfx('bonus'); this.toast('お題クリア! 同接と祈り銭'); this.gtag('odai.clear', 8);
  }
  failFieldOdai() { const fo = this.fieldOdai; if (!fo) return; this.live.lose(P.odaiFailV * fo.star * (this.fx('ganko07') ? 0.7 : 1), 'odai.field.fail'); this.live.odaiFail++; this.fieldOdai = null; this.toast('お題失敗…「口だけ勇者」'); this.gtag('odai.fail', 8); }

  // 戦闘の入力
  battleSubmit(id, act) { return this.battle ? this.battle.submit(id, act) : false; }
  battleRun() {
    const b = this.battle; if (!b || b.phase !== 'input' || !b.ready()) return null;
    const log = b.resolveRound(); this._runEnd(b, log); return log;
  }
  _runEnd(b, log) { if (b.phase === 'done') this.endBattle(log); for (const r of b.reactions.splice(0)) this.afterReaction(r); }
  // ---------- 歌枠(第5章。CH5 §7) ----------
  // 1 ラウンドを、輪のところで止まりながら進める。r = battleSteps(); s = r.next(判定) → { log(前に止まってからの記録), ring(次の行動 or null), done }
  battleSteps() {
    const b = this.battle; if (!b || b.phase !== 'input' || !b.ready()) return null;
    const it = b.roundSteps(); let at = 0, end = false;
    return { next: j => { if (end) return { log: [], ring: null, done: true }; const s = it.next(j || null), all = b.log, log = all.slice(at); at = all.length; if (s.done) { end = true; this._runEnd(b, all); LS.checkJoins(this); } return { log, ring: s.done ? null : s.value, done: !!s.done }; } };
  }
  songOn() { return SG.songLive(this.live); }
  // 判定の幅に効くもの:塔の時間帯・ルナの月のマイク(出演中で着けているとき)・ハモるのタップ(次の 5 拍)
  songOpts() {
    const sv = this.save, L0 = this.live, b = this.battle, lu = sv.party.find(p => p.id === 'luna'), on = b ? b.allies.some(a => a.id === 'luna' && a.alive) : !!(lu && lu.on);
    return { band: this._tower ? hook(chapterOfMap(sv.pos.map) || this.cur(), 'band', this) : null, mic: on && Object.values((lu && lu.equip) || {}).includes('luna_mic'), wide: L0 && L0.songWide > 0 ? 1.15 : 1 };
  }
  // 1 拍の判定。dt = 輪が重なった瞬間からのずれ(ms、遅れが +)。null は「たたかなかった」
  songJudge(dt, auto = false, t = null) {
    const sv = ensureCh5(this.save), L0 = this.live, so = sv.ch5.song, k = LS.fxK(L0, 'hamoru'), o = { ...this.songOpts(), auto }; if (k) o.hamoru = this.rng.next() / k;
    const base = SG.judge(dt == null ? 9999 : dt, { ...o, hamoru: null }), r = dt == null && !auto ? 'miss' : SG.judge(dt || 0, o);
    if (L0 && L0.songWide > 0) L0.songWide--;
    if (r !== base) LS.modFire(this, 'hamoru', '(上ハモ)');
    const T = t || (L0.song || (L0.song = SG.newTally())), j = SG.tally(T, r); so[r]++; so.best = Math.max(so.best, T.max);
    if (so.perfect >= SG.JOIN.perfect || so.good >= SG.JOIN.good) sv.flags['cond.hamoru'] = true;
    if (j.chorus) this.gtag('sabi', 10);
    this.songLast = { r, dt, at: this.now ? this.now() : 0 }; return { ...j, up: r !== base };
  }
  // カラオケの機械で 1 曲。UI は 'solo' を受けて輪を出し、終わったら soloEnd(tally)。place ごとに 1 配信 1 回だけ成果が出る(2 回目からは練習)
  songSolo(place) { this.emit('solo', { n: P.types.song.solo.n, place }); }
  soloEnd(place, t) {
    const L0 = this.live, S = P.types.song.solo, { s, rank } = SG.songScore(t); LS.checkJoins(this); if (!L0) return { s, rank, live: false };
    const done = L0.soloDone || (L0.soloDone = {}), first = !done[place] && t.n > 0; this.advClock(S.min * 60);
    if (!first) return { s, rank, live: false }; done[place] = 1;
    const dV = L0.gainU(S.V * s, 0, { why: 'solo' }), coins = Math.round(S.coins * s); L0.addHeat(Math.round(S.heat * s)); L0.coinsIn += coins; L0.boredom = 0;
    if (this._tower && L0.sleep != null) L0.sleep = Math.max(0, L0.sleep + S.zz);
    L0.addClip('happen', Math.round(S.clip * (0.4 + 0.6 * s)), { kind: 'solo', name: `一曲「${rank}」`, V: Math.floor(L0.V) }); this.sfx('gold');
    return { s, rank, live: true, dV: Math.round(dV), coins };
  }
  // 1 ラウンドが終わったあと(演出を見せ終えてから)呼ぶ。戦闘の途中で止める場面(ボスの凸・身の上話)を開く
  afterRound() {
    const b = this.battle; if (!b || b.phase !== 'input' || !b.pending || !b.pending.length) return false;
    const ev = b.pending.shift(); return !!hook(this.cur(), 'battlePending', this, b, ev);
  }
  afterReaction(r) {
    if (r.k === 'flame') this.afterFlame();
    if (r.k === 'toreko') { this.sfx('bonus'); }
    if (r.k === 'odai.clear' && r.o && r.o.regId) this.affinity(r.o.regId, P.listen.odaiI, 'odai');
    if (r.k === 'guestLeave') { const sv = this.save; sv.guestLog.push({ name: r.g.name, kind: r.g.kind === 'bake' ? 'ouen' : r.g.kind, stream: sv.streams.count }); while (sv.guestLog.length > P.totsu.ongaeshi.log) sv.guestLog.shift(); sv.guest = null; this.toast(`${r.g.name}「楽しかったです! また来ます」`); }
    if (r.k === 'guestDown') this.toast('凸者が倒れた…(熱量 -5)');
  }
  endBattle(log) {
    const b = this.battle, sv = this.save, L0 = this.live, sym = this.battleSym;
    const res = b.result; const sum = b.summary();
    L0.kills = (L0.kills || 0) + b.enemies.filter(e => !e.boss && !e.alive).length;
    this.tel('battle', { ...sum, V: Math.floor(L0.V), heat: Math.floor(L0.heat), kessoku: L0.kessoku, odaiStars: b.odaiAll.map(o => o.star), odaiStatus: b.odaiAll.map(o => o.status), clock: L0.clock });
    this.battleEnd = { res, sum, sym, log }; hook(chapterOfKikaku(L0.key), 'battleEnd', this, res, b, sym);
    if (res === 'win') {
      CR.pairWin(sv, [...b.fieldIds]);   // 同じ戦闘に出て勝つと、ペアの仲 +1(§3.5)
      this.cleared.add(sym.id); hook(this.cur(), 'battleWon', this, sym, b);
      sv.coins += 0;
      this.gtag('battle.win', 8); this.fieldEvent('battle.win');
      if (sym.spot) { const sp = this.spotById(sym.spot); this.takeSpotIf(sp); }

      if (sym.story === 'E10') sv.flags.E10 = true;
      if (sym.once) sv.flags[sym.once] = true;
      if (sym.anti) { /* 論破 */ }
      L0.boredom = 0;
      const bid = b.boss ? (sym.enemies.find(e => ENEMIES[e] && ENEMIES[e].boss) || 'doutou') : null;
      if (bid && bid !== 'doutou') (sv.bossesDown || (sv.bossesDown = {}))[bid] = true;
      else if (b.boss) { sv.bossDown = true; sv.flags.E16 = true; (sv.bossesDown || (sv.bossesDown = {})).doutou = true; }
      this.battle = null; this.setMode('LIVE_FIELD'); this.emit('battleEnd', this.battleEnd);
      if (b.boss) { L0.bossBeat = bid; this.afterBoss(bid); }
    } else if (res === 'flee') {
      this.battle = null; this.setMode('LIVE_FIELD'); this.emit('battleEnd', this.battleEnd);
      this.save.pos = { ...this.save.pos }; const p = sv.pos; const [dx, dy] = DIRV[p.dir]; if (!this.isBlocked(this.M(), p.x - dx, p.y - dy)) { p.x -= dx; p.y -= dy; }
    } else {
      this.battle = null; this.emit('battleEnd', this.battleEnd);
      const eb = b.enemies.find(x => x.boss), legend = b.legendLoss() ? { legendBase: P.legendBase[eb.id] || P.legendBase.doutou } : null;
      if (legend) { sv.legendLoss[eb.id] = true; this.say([L('', '【伝説の負け配信】派手に負けたが、視聴者は忘れない。')], () => this.doSettle('thanks', 'lose', legend)); }
      else { this.setMode('ACCIDENT'); this.sfx('boom'); this.say([L('コメント', 'え'), L('コメント', '落ちた?'), L(PICO, '配信事故です…同接が半分になりました。HP も MP も 全回復して、町に戻ります。お金と道具は、無事です。')], () => this.doSettle('cut', 'accident')); }
    }
  }
  afterBoss(bid = 'doutou') {
    if (bid !== 'doutou' && hook(this.cur(), 'afterBoss', this, bid)) return;
    this.say([L(PICO, '倒しました…!! 同接が、戻ってきます!'), L('コメント', 'おだいじん: よき')], () => {
      if (!this.save.regulars.odaijin) this.joinRegular('odaijin', { quiet: true });
      this.closeMenu();
    });
  }
  // ---------- 謝罪配信 ----------
  startApology() {
    this.closeScreen(); this.setMode('APOLOGY');
    this.apo = { slots: apologyChoices(this.rng), i: 0, picks: [], reacts: [] };
    this.setScreen({ type: 'apology', apo: this.apo });
  }
  apologyPick(j) {
    const a = this.apo; if (!a) return;
    const part = j == null ? null : a.slots[a.i].parts[j];
    a.picks.push(part); a.reacts.push(part ? (part.f >= 3 ? '余計な一言で草' : part.f > 0 ? '言い訳きた' : part.s >= 2 ? 'ちゃんと謝ってる' : 'ていねいすぎて逆に…') : '……(沈黙)');
    a.i++;
    if (a.i >= a.slots.length) {
      const sv = this.save, d = apologyDelta(a.picks, sv.apologyCount);
      sv.flame = Math.max(0, Math.min(100, sv.flame + d)); sv.apologyCount++; updateFlaming(sv);
      a.result = { d, verdict: apologyVerdict(d), flame: sv.flame };
    }
    this.emit('screen', this.screen); return a;
  }
  apologyDone() { this.apo = null; this.closeScreen(); this.setMode('OFF'); this.persist(1); }
  // ---------- ログ(縦切りで確かめる5項目) ----------
  tel(type, data) { try { this.store.addTelemetry({ type, ...data }); } catch (e) { /* 計測は遊びを止めない */ } }
}

export function flatSpan(graph) {      // 同接がほぼ横ばい(±2%)のまま続いた最長の長さ(秒)
  let best = 0, run = 0;
  for (let i = 1; i < graph.length; i++) { const a = graph[i - 1], b = graph[i]; if (Math.abs(b - a) <= Math.max(1, 0.02 * a)) run++; else run = 0; best = Math.max(best, run); }
  return best * 10;
}
void subForLevel; void REGULARS; void SKILLS; void skillsOf; void ENEMIES; void OdaiInst; void G;
