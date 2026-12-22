// 配信状態(§1,§2):同接・熱量・配信時計・グラフ・名場面。DOM を知らない。
import { P } from './params.js';
import { fxK } from './listeners.js';
import { devOn } from './desk.js';

export const mvOf = V => 1 + P.mvK * Math.log10(V + 1);

export class Live {
  constructor({ V0, Vmax, vfloor, key, dungeon, ch = 1, night = false }) {
    this.key = key; this.dungeon = dungeon; this.ch = ch; this.night = night;
    this.vfloor = vfloor; this.Vmax = Vmax; this.V = Math.max(vfloor, V0);
    this.Vmax0 = Vmax;   // 配信を始めたときの上限(伸びた分は、精算で 3 割だけ数える)
    this.heat = 0; this.clock = 0; this.graph = [this.V]; this.nextSample = 10;
    this.areaCnt = 0; this.safeUntil = 0;   // areaCnt = Vcnt の面積 / safeUntil = この時刻まで同接が減らない(切り抜きの届け先)
    this.area = 0; this.peak = this.V; this.score = 0; this.clips = [];
    this.kessoku = false; this.boredom = 0; this.steps = 0; this.recommended = false;
    this.coinsIn = 0; this.coinsSpent = 0; this.torekoCount = 0; this.odaiDone = 0; this.odaiFail = 0; this.odaiFailStreak = 0;
    this.fleeCount = 0; this.blocks = 0; this.combo = 0; this.comboMax = 0; this.lastSpotStep = -9999; this.afterSpotUntil = -1;
    this.spots = []; this.log = []; this.flameClip = 0; this.killsBySpecies = {}; this.reachedAt = null; this.breakMs = 0;
    this.stolen = null; this.full = false; this.longWarned = false; this.turnAway = 0;
    this.fxBase = {}; this.dev = null; this.devStop = null; this.godNow = false; this.heatMax = 0; this.type = null; this.kills = 0; this.nextClipMul = 1; this.affGain = {}; this.kessokuSeen = {};
    this.updateKessoku();
  }
  u() { return Math.max(this.V, 0.1 * this.Vmax, 5); }
  // 精算で数える同接:始めの上限までは全部、こえた分は 3 割(FUN §2.3)
  cntOf(V) { return Math.min(V, this.Vmax0) + 0.3 * Math.max(0, V - this.Vmax0); }
  avgCnt() { return this.clock > 0 ? this.areaCnt / this.clock : this.cntOf(this.V); }
  peakCnt() { return this.cntOf(this.peak); }
  mv() { return mvOf(this.V); }
  mheat() { return 1 + this.heat / P.heatDiv; }
  updateKessoku() {
    if (!this.kessoku && this.V < P.kessokuIn * this.Vmax) this.kessoku = true;
    else if (this.kessoku && this.V >= P.kessokuOut * this.Vmax) this.kessoku = false;
  }
  _commit(nv) {
    this.V = Math.max(this.vfloor, nv);
    if (this.V > this.peak) this.peak = this.V;
    if (this.reachedAt === null && this.V >= 100) this.reachedAt = this.clock;
    this.updateKessoku();
  }
  // 増える:基準量 u に掛ける。上限を超えた分は熱量へ
  gainU(coef, flat = 0, { ignoreCap = false, why = '' } = {}) {
    if (this.frozen) return 0;   // 回線落ち(第4章)
    let amt = coef * this.u() + flat; if (amt <= 0) return 0;
    if (fxK(this, 'osusume')) amt *= 1.15;   // おすすめさんをモデにすると、同接の伸び ×1.15(第9章の迷宮の学習は章の側で)
    if (this.vMul > 1) amt *= this.vMul;   // 塔の掟「経験 1.5 倍」(第5章)
    let nv = this.V + amt;
    if (!ignoreCap && nv > this.Vmax) {
      const over = nv - Math.max(this.V, this.Vmax); nv = Math.max(this.V, this.Vmax);
      if (over > 0) { this.full = true; this.addHeat(Math.min(P.fullHeatCap, over / this.u() * 20)); }
    }
    const before = this.V; this._commit(nv); this.log.push(['+', why, +(this.V - before).toFixed(2)]);
    return this.V - before;
  }
  gainRaw(amt, why = '') { if (this.frozen) return 0; const b = this.V; this._commit(this.V + amt); this.log.push(['+', why, +(this.V - b).toFixed(2)]); return this.V - b; }
  lose(frac, why = '') { if (this.frozen || this.clock < this.safeUntil) return 0; if (this.vMul > 1) frac = Math.min(0.9, frac * this.vMul); const b = this.V; this._commit(this.V - frac * this.V); this.log.push(['-', why, +(this.V - b).toFixed(2)]); return b - this.V; }
  addHeat(d) {
    if (this.frozen) return;
    if (d > 0 && this.dev && devOn(this, 'facecam')) d *= P.desk.facecam.heat;   // 顔出しカメラ:熱量の上がり ×1.5
    const h0 = this.heat; this.heat = Math.max(0, Math.min(100, this.heat + d)); if (this.heat > this.heatMax) this.heatMax = this.heat;
    if (d > 0 && fxK(this, 'heat3x')) { const got = this.tierGot || (this.tierGot = {}); for (const t of [30, 60, 90]) if (h0 < t && this.heat >= t && !got[t]) { got[t] = 1; this.heat = Math.min(100, this.heat + 3); } }   // けんばん(モデ):段をこえるたび熱量 +3
  }
  // 配信時計を進める(秒)。10 秒ごとにグラフへ
  advance(sec) {
    let left = sec;
    while (left > 0) {
      const d = Math.min(left, this.nextSample - this.clock > 0 ? this.nextSample - this.clock : 10);
      this.area += this.V * d; this.areaCnt += this.cntOf(this.V) * d; this.clock += d; left -= d;
      if (this.clock >= this.nextSample - 1e-9) { this.graph.push(this.V); this.nextSample += 10; if (this.graph.length > 360) this.compress(); }
    }
    if (!this.longWarned && this.clock >= P.longWarn) this.longWarned = true;
  }
  compress() { const g = []; for (let i = 0; i < this.graph.length; i += 2) g.push(((this.graph[i] + (this.graph[i + 1] ?? this.graph[i])) / 2)); this.graph = g; this.sampleStride = (this.sampleStride || 1) * 2; }
  avg() { return this.clock > 0 ? this.area / this.clock : this.V; }
  minutes() { return this.clock / 60; }
  addClip(kind, score, frame = {}) {
    if (this.nextClipMul > 1 && score >= P.clipMin && !frame.bad) { score *= this.nextClipMul; this.nextClipMul = 1; }   // 切り抜き師の生視聴
    if (this.clipMul > 1 && !frame.bad) score *= this.clipMul;   // 塔の掟「撮れ高 2 倍」
    if (this.type && this.type.id === 'shibari' && !frame.bad) frame = { ...frame, shibari: 1 };
    this.score += score;
    if (score >= P.clipMin || frame.bad) this.clips.push({ kind, score, t: this.clock, frame, bad: !!frame.bad });
  }
  // 長すぎる配信(§1.2)。1 分ごとに呼ぶ側が使う
  longLoss() { if (this.clock >= P.longLoss) this.lose(P.longLossRate, 'long'); }
  clockText() { const s = Math.floor(this.clock); const h = String(Math.floor(s / 3600)).padStart(2, '0'), m = String(Math.floor(s / 60) % 60).padStart(2, '0'), ss = String(s % 60).padStart(2, '0'); return `${h}:${m}:${ss}`; }
}

// 上限 Vmax = max(cap, floor(S × F))、F = G × H × flameF
export function calcVmax({ S, ch = 1, H = 1, flaming = false, hot = false, gmul = 1 }) {
  const G = (P.G[ch] || 3) * (hot ? 1.5 : 1) * gmul;
  const F = G * H * (flaming ? P.flameF : 1);
  const cap = ch === 1 ? P.vfloorCap1 : 30 * ch;
  return Math.max(cap, Math.floor(S * F));
}
// 次回の初期同接 V0(§5.5)
export function calcV0({ vfloor, S, H, clipD = 0, thanks = false, accident = false, VmaxNext, mul = 1 }) {
  let v = vfloor + Math.floor(S * 0.08 * H) + Math.floor(clipD * P.settle.v0K);
  if (thanks) v = Math.floor(v * 1.05) + (v < 20 ? 1 : 0);
  if (mul !== 1) v = Math.floor(v * mul) + (v < 20 ? 1 : 0);        // 予約投稿ボット(机の機材)。小さい数でも 1 は増える
  if (accident) v = Math.max(vfloor, Math.floor(v * 0.5));
  return Math.max(vfloor, Math.min(v, Math.floor(0.5 * VmaxNext)));
}
// 旬度(§2.4)
export function applyHAfter(kikaku, key, dungeon, { bossDefeated = true } = {}) {
  for (const k of Object.keys(kikaku)) {
    if (k === key) { if (bossDefeated) kikaku[k].H = Math.max(P.H.min, kikaku[k].H * P.H.sameKey); }
    else if (k.split(':')[0] === dungeon) kikaku[k].H = Math.max(P.H.min, kikaku[k].H * P.H.sameDungeon);
    else kikaku[k].H = Math.min(1, kikaku[k].H + P.H.otherDungeon);
  }
  if (!kikaku[key]) kikaku[key] = { H: bossDefeated ? P.H.sameKey : 1, last: 1 };
}
