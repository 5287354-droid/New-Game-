// コメント欄(§4):流れ方・種類・寿命・生成。時間は tick(dt 秒) で進める(テストでは仮想時間を渡す)
import { P, REGULARS } from './params.js';
import { T, REG_LINES, SYL, NETA_FALLBACK } from './data/templates.js';
import { REG_DEF } from './data/regulars.js';
import { fanKindMul, fanStep, fanPick } from './crew.js';

const KUROMARU = ['つまんな', '見て損した', 'またそれ?', 'へたくそ', 'やめちまえ配信', '…(ため息)'];

export const KIND_MARK = { ouen: '▲', zatsu: '', shiji: '→', arashi: '×', neta: '!', regular: '', odai: '' };

export class Feed {
  constructor(rng) {
    this.rng = rng; this.t = 0; this.items = []; this.nextId = 1; this.acc = 0;
    this.recent = []; this.pool = []; this.lastOdaiGone = -99; this.battleT = null;
    this.flying = []; this.guaranteed = false; this.events = []; this.fanMix = {};   // 出ている仲間のファンの混ぜぐあい(交代すると 5 秒かけて入れかわる)
  }
  reset() { this.items = []; this.acc = 0; this.recent = []; this.pool = []; this.battleT = null; this.flying = []; this.guaranteed = false; this.lastOdaiGone = -99; this.events = []; this.fanMix = {}; }
  startBattle() { this.items = this.items.filter(i => !(i.kind === 'odai' && i.odai && i.odai.field)); this.battleT = 0; this.guaranteed = false; this.lastOdaiGone = this.t - 99; }
  endBattle() { this.battleT = null; this.items = this.items.filter(i => { if (i.kind === 'odai') { this.events.push({ type: 'odaiDrop', item: i }); return false; } return true; }); }

  rate(ctx) {
    const f = P.feedRate;
    if (ctx.kessoku) return f.kessoku;
    let r = Math.min(f.max, f.base + f.k * Math.log10(ctx.V + 1));
    if (ctx.mode === 'field') r *= f.explore;
    return r * (ctx.slow ? 0.6 : 1);
  }
  weights(ctx) {
    if (ctx.kessoku) return P.kindW.kessoku;
    if (ctx.flaming) return P.kindW.flame;
    if (ctx.boss) return P.kindW.boss;
    if (ctx.heat >= 80) return P.kindW.hot;
    return P.kindW.normal;
  }
  active(kind) { return this.items.filter(i => i.kind === kind).length; }

  viewer(pers, ctx) {
    const cap = Math.max(3, Math.min(Math.floor(ctx.V), 40));
    const same = this.pool.filter(v => v.pers === pers);
    if (same.length && (this.pool.length >= cap || this.rng.next() < 0.5)) return this.rng.pick(same);
    const s = SYL[pers] || SYL.genki;
    const v = { name: this.rng.pick(s.a) + this.rng.pick(s.b), pers };
    this.pool.push(v); return v;
  }
  say(o) {
    const it = { id: this.nextId++, kind: 'zatsu', name: '', color: null, text: '', born: this.t, life: P.life.normal, hold: false, ...o };
    this.items.push(it); this._push(it); return it;
  }
  _push(it) {
    const rows = this.rows || P.rowsPhone;
    while (this.items.length > rows) {
      const idx = this.items.findIndex(i => !i.hold && i !== it);
      if (idx < 0) break;
      const [gone] = this.items.splice(idx, 1); this._gone(gone, 'push');
    }
  }
  _gone(it, why) { if (it.kind === 'odai') this.lastOdaiGone = this.t; this.events.push({ type: 'gone', item: it, why }); }
  remove(id, why = 'tap') { const i = this.items.findIndex(x => x.id === id); if (i < 0) return null; const [it] = this.items.splice(i, 1); this._gone(it, why); return it; }
  get(id) { return this.items.find(i => i.id === id); }

  fill(t, ctx) {
    const e = ctx.enemies && ctx.enemies.length ? this.rng.pick(ctx.enemies) : null;
    const eName = e ? e.name : 'この敵', weak = e && e.weakText ? e.weakText : '火';
    return t.replace('{enemy}', eName).replace('{weak}', weak).replace('{elem}', weak).replace('{hero}', 'ユウ').replace('{n}', Math.floor(ctx.V)).replace('{spot}', ctx.spotName || 'あそこ').replace('{item}', 'やくそう').replace('{guest}', ctx.guestName || '凸の人');
  }
  pickTemplate(kind, ctx) {
    const tags = ctx.tags;
    const cand = T.filter(x => x.k === kind && x.tags.every(g => tags.has(g)) && !this.recent.includes(x));
    const pool = cand.length ? cand : T.filter(x => x.k === kind && x.tags.length === 0);
    return this.rng.weighted(pool, x => (1 + x.tags.length) ** 2);
  }
  spawn(ctx) {
    let W = this.weights(ctx); const joined = ctx.regulars || [];
    { const km = fanKindMul(this.fanMix); W = { ...W }; for (const k of Object.keys(km)) if (W[k] !== undefined) W[k] *= km[k]; }   // ファン流入(§3.3)
    if (ctx.dev) {   // 机の機材(desk.js):防音パネル=荒らし・雑談 ×0.6 / 2窓モニター+読み上げスピーカー=常連の重み ×1.5
      W = { ...W }; if (ctx.dev.soundproof) { W.arashi *= P.desk.soundproof.arashi; W.zatsu *= P.desk.soundproof.zatsu; }
      if (ctx.dev.s5) W.regular *= 1 + (P.desk.regSyn - 1) * (ctx.dev.k || 1);
    }
    if (ctx.modPending && ctx.modPending.length) W = { ...W, regular: W.regular * 3 };   // モデは配信に必ず来る(まだ来ていないモデがいるあいだは、常連の出る率を上げる)
    const kinds = Object.keys(W).filter(k => {
      if (k === 'odai') return false;                       // お題は別の保証ロジック
      if (k === 'arashi' && ctx.noTroll) return false;       // 抜き打ち監査のあいだは荒らしが出ない
      if (k === 'regular' && !joined.length) return false;
      if (k === 'neta' && ctx.mode !== 'battle') return false;
      if (k === 'shiji' && ctx.mode === 'field' && false) return false;
      return true;
    });
    let kind = this.rng.weighted(kinds, k => W[k]);
    if (kind === 'regular') return this.spawnRegular(ctx);
    if (kind === 'arashi' && ctx.reform && !this.items.some(i => i.reg) && this.rng.next() < 0.45) return this.spawnReform(ctx);
    if (kind === 'arashi' && ctx.fx && ctx.fx.troll50 && this.rng.next() < 0.5 * ctx.fx.troll50) { this.events.push({ type: 'mod', fx: 'troll50' }); return this.say({ kind: 'zatsu', name: '◆MOD 黒丸', color: REG_DEF.kuromaru.color, text: 'おまえが言うな', shown: 'おまえが言うな', life: 5 }); }
    let t = this.pickTemplate(kind, ctx); if (!t) return null;
    // 画面にある/直近6件と同じ文は出さない(3回までえらびなおし、だめなら今回は見送り)
    const dup = tt => { const x = this.fill(tt.t, ctx); return this.items.some(i => i.text === x) || (this.lastTexts || []).includes(x); };
    for (let k = 0; k < 3 && t && dup(t); k++) t = this.pickTemplate(kind, ctx);
    if (!t || dup(t)) return null;
    this.recent.push(t); if (this.recent.length > 40) this.recent.shift();
    const v = this.viewer(t.p, ctx);
    const text = this.fill(t.t, ctx);
    (this.lastTexts = this.lastTexts || []).push(text); if (this.lastTexts.length > 6) this.lastTexts.shift();
    const it = { id: this.nextId++, kind, name: v.name, pers: t.p, color: null, text, shown: text, born: this.t, life: P.life.normal, hold: false, act: t.act || null };
    if (['ouen', 'zatsu', 'shiji', 'neta'].includes(kind)) { const f = fanPick(this.fanMix, ((it.id * 2654435761) >>> 0) / 4294967296); if (f) it.fan = f; }   // 名前の左に、その仲間の色の四角(乱数を使わず、番号から決める)
    if (kind === 'neta') { it.shown = '■'.repeat(Math.min(text.length, 14)); it.spoiler = true; if (ctx.fx && ctx.fx.neta && ctx.netaWeak) it.shown += `〔${ctx.netaWeak}〕`; }
    if (kind === 'shiji') { it.act = t.act || 'attack'; if (ctx.fx && ctx.fx.shiji30 && this.rng.next() < 0.3 * ctx.fx.shiji30) { it.real = true; it.name = 'みぎひだり'; it.act = this.rng.next() < 0.5 ? 'attack' : 'guard'; } }
    this.items.push(it); this._push(it); this.events.push({ type: 'spawn', item: it });
    return it;
  }
  // 荒らし型の常連(黒丸):名札つきの荒らし。タップで「ブロック」か「読み返す」を選ぶ(§1.5)
  spawnReform(ctx) {
    const d = REG_DEF.kuromaru, text = this.rng.pick(KUROMARU);
    const it = { id: this.nextId++, kind: 'arashi', reg: 'kuromaru', name: d.name.split(/[(（]/)[0], color: d.color, text, shown: text, born: this.t, life: P.life.normal + 2, hold: false };
    this.items.push(it); this._push(it); this.events.push({ type: 'spawn', item: it }); return it;
  }
  spawnRegular(ctx) {
    const joined = ctx.regulars; const mods = ctx.mods || [];
    const pend = (ctx.modPending || []).filter(m => joined.includes(m));
    const id = pend.length ? this.rng.pick(pend) : this.rng.weighted(joined, r => (r === 'nanashi' && ctx.kessoku ? 3 : 1) * (mods.includes(r) ? 2 : 1));
    let lines = (REG_LINES[id] || [['', 'みてる']]).filter(([g]) => !g || ctx.tags.has(g)); if (!lines.length) lines = [['', 'みてる']];
    const pri = lines.filter(([g]) => g);
    const pick = (pri.length && this.rng.next() < 0.7 ? pri : lines);
    const [, text] = this.rng.pick(pick);
    const R = REGULARS[id];
    const it = { id: this.nextId++, kind: 'regular', regId: id, name: R.name, color: R.color, text, shown: text, born: this.t, life: P.life.odai + (ctx.fx && ctx.fx.life9 ? 2 : 0) + (ctx.dev && ctx.dev.speaker ? P.desk.speaker.life : 0), hold: true, mod: mods.includes(id), act: id === 'migihidari' ? (this.rng.next() < 0.5 ? 'attack' : 'guard') : null };
    if (id === 'nanashi' && ctx.mode === 'battle' && (ctx.kessoku || this.rng.next() < 0.3)) { it.hint = true; }
    this.items.push(it); this._push(it); this.events.push({ type: 'spawn', item: it });
    return it;
  }
  spawnOdai(ctx) {
    const od = ctx.makeOdai ? ctx.makeOdai() : null; if (!od) return null;
    const regular = !!ctx.kessoku && (ctx.regulars || []).length > 0;
    let name, color = null;
    if (regular) { const id = this.rng.pick(ctx.regulars); name = REGULARS[id].name; color = REGULARS[id].color; od.regular = true; od.regId = id; }
    else name = this.viewer('genki', ctx).name;
    const dv = ctx.dev || {};
    if (dv.honyaku && !od.foreign && !od.field && this.rng.next() < P.desk.honyaku.foreign) {   // 翻訳字幕機:お題の 2 割が外国語の札(読みにくいかわりに報酬が増える)
      od.foreign = true; const k = dv.s14 ? 1 + (P.desk.honyaku.rwSyn - 1) * (dv.k || 1) : P.desk.honyaku.rw; od.text = '[EN] ' + od.text;
      if (od.reward) od.reward = { ...od.reward, dV: od.reward.dV * k, coins: Math.round(od.reward.coins * k) };
    }
    const it = { id: this.nextId++, kind: 'odai', name, color, text: od.text, shown: od.text, born: this.t, life: P.life.odai + (dv.win2 ? P.desk.win2.life : 0) - (dv.delay ? P.desk.delay.life : 0), hold: true, odai: od, regular };
    this.items.push(it); this._push(it); this.events.push({ type: 'spawn', item: it });
    return it;
  }
  // dt 秒進める。期限切れの一覧を返す
  tick(dt, ctx) {
    this.rows = ctx.rows || P.rowsPhone;
    const gone = [];
    this.fanTarget = ctx.fanShare || null;
    const step = Math.min(dt, 0.25);
    let left = dt;
    while (left > 1e-9) {
      const d = Math.min(left, step); left -= d;
      this.t += d; if (this.battleT !== null) this.battleT += d;
      if (this.fanTarget) this.fanMix = Object.keys(this.fanMix).length ? fanStep(this.fanMix, this.fanTarget, d) : { ...this.fanTarget };
      for (const it of [...this.items]) {
        const life = it.life * (ctx.slow ? 1.5 : 1);
        if (this.t - it.born >= life) { this.items.splice(this.items.indexOf(it), 1); this._gone(it, 'expire'); gone.push(it); }
      }
      this.flying = this.flying.filter(f => this.t - f.born < P.life.danmaku);
      if (ctx.paused) continue;
      this.acc += d * this.rate(ctx);
      while (this.acc >= 1) { this.acc -= 1; this.spawn(ctx); }
      // お題候補:戦闘開始 3 秒以内に必ず 1 本。1 本消えたら次まで 4 秒あける。同時 2 本まで
      if (ctx.mode === 'battle' && this.battleT !== null && ctx.odaiOk) {
        const n = this.active('odai'), xc = ctx.dev && ctx.dev.win2 ? P.desk.win2.cand : 0;   // 2窓モニター:候補は同時に 3 本まで
        const gapOk = this.t - this.lastOdaiGone >= P.odaiGap;
        const wantFirst = !this.guaranteed && this.battleT >= 1.0;
        const wantMore = this.guaranteed && gapOk && n < P.odaiMax + xc && ctx.odaiAccepted + n < P.odaiPerBattle + xc && this.battleT > 6 &&
          this.rng.next() < d * (this.weights(ctx).odai / 100) * this.rate(ctx);
        if ((wantFirst && n === 0) || wantMore) { const it = this.spawnOdai(ctx); if (it) this.guaranteed = true; }
        else if (wantFirst && n > 0) this.guaranteed = true;
      }
    }
    return gone;
  }
  drainEvents() { const e = this.events; this.events = []; return e; }
  // 弾幕用:画面にあるコメントの文字をちぎる
  danmakuText() { if (this.meme) { const m = this.meme; return { text: m.slice(0, 12), len: Math.min(12, Math.max(4, m.length)) }; } const pool = this.items.filter(i => i.kind !== 'neta').map(i => i.text); const s = pool.length ? this.rng.pick(pool) : 'がんばれ'; const n = Math.min(12, Math.max(4, s.length)); return { text: s.slice(0, n), len: n }; }
}
