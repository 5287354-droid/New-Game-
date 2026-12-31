// 金魚夜行の音。createAudio({base}) → unlock() / handle(event) / play / music / ambience / water ...
// どこで失敗しても例外は外へ出さない(音が出ないだけ)。
import { SR, peak, mulberry } from './dsp.js';
import { SFX, renderSfx } from './sfx.js';
import { LOOPS, AMBIENCE, VENUE_AMBIENCE, ambienceFor, renderLoop } from './ambience.js';
import { compile, noteBuffer, noteKey, putNote, PARTS, SCENE_MUSIC, TRACKS } from './music.js';
import { EVENT_SOUNDS, WEIGHT } from './events.js';

export { EVENT_SOUNDS, SFX, LOOPS, AMBIENCE, VENUE_AMBIENCE, TRACKS, SCENE_MUSIC };

const AHEAD = 0.25;            // 何秒先まで予約するか
const MUSIC_VOL = 0.55, AMB_VOL = 0.75, SFX_VOL = 1;

export function toBuffer(ctx, data, sr = SR) {
  const b = ctx.createBuffer(1, data.length, sr);
  b.getChannelData(0).set(data);
  return b;
}
export function makeImpulse(ctx, sec = 1.3) {          // 屋外の夜のやわらかい残響
  const n = Math.round(sec * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), r = mulberry(300 + c);
    let lp = 0;
    for (let i = Math.round(0.012 * ctx.sampleRate); i < n; i++) { lp += 0.45 * ((r() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - i / n, 3); }
  }
  return b;
}
function panner(ctx, pan, dest) {
  if (!ctx.createStereoPanner) return dest;
  const p = ctx.createStereoPanner();
  p.pan.value = pan; p.connect(dest);
  return p;
}

// 1 曲ぶんの予約係。origin = 1 小節目の頭(ctx の時刻)
export class Track {
  constructor(ctx, id, out, rev, origin, set = 'natsu') {
    this.ctx = ctx; this.set = set; this.score = compile(id, set); this.origin = origin; this.i = 0; this.loop = 0; this.live = new Set();
    this.gain = ctx.createGain(); this.gain.connect(out);
    this.send = ctx.createGain(); this.send.connect(rev);
    this.gain.gain.value = this.send.gain.value = this.score.gain;
    this.chan = {};
    this.buffers = new Map();
    this.pick = this.score.pickup.slice();
  }
  channel(inst) {
    let c = this.chan[inst];
    if (!c) {
      const P = PARTS[inst];
      c = this.ctx.createGain();
      c.connect(panner(this.ctx, P.pan, this.gain));
      const s = this.ctx.createGain(); s.gain.value = P.rev; c.connect(s); s.connect(this.send);
      this.chan[inst] = c;
    }
    return c;
  }
  timeOf(e, loop = this.loop) { return this.origin + (loop * this.score.beats + e.b) * this.score.spb; }
  note(e, when) {
    const data = noteBuffer(e.inst, e.m, e.d);
    let b = this.buffers.get(data);
    if (!b) { b = toBuffer(this.ctx, data); this.buffers.set(data, b); }
    const s = this.ctx.createBufferSource(); s.buffer = b;
    let dest = this.channel(e.inst);
    if (e.g !== 1) { const g = this.ctx.createGain(); g.gain.value = e.g; g.connect(dest); dest = g; }
    s.connect(dest);
    s.start(Math.max(0, when));
    this.live.add(s);
    s.onended = () => { this.live.delete(s); s.disconnect(); if (dest !== this.chan[e.inst]) dest.disconnect(); };
  }
  schedule(until) {
    const now = this.ctx.currentTime, ev = this.score.events;
    while (this.pick.length && this.timeOf(this.pick[0], 0) < until) {
      const e = this.pick.shift(), t = this.timeOf(e, 0);
      if (t >= now - 0.02) this.note(e, t);
    }
    for (let guard = 0; guard < 4000 && ev.length; guard++) {
      const e = ev[this.i], t = this.timeOf(e);
      if (t >= until) break;
      if (t >= now - 0.04) this.note(e, t);        // 止まっていた間の音は捨てる
      if (++this.i >= ev.length) { this.i = 0; this.loop++; }
    }
  }
  fadeIn(t, sec) { for (const g of [this.gain, this.send]) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(this.score.gain, t + sec); } }
  stop(t, sec) {
    for (const g of [this.gain, this.send]) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + sec); }
    for (const s of this.live) { try { s.stop(t + sec + 0.02); } catch {} }
    setTimeoutSafe(() => { this.gain.disconnect(); this.send.disconnect(); }, (sec + 0.3) * 1000);
  }
}
function setTimeoutSafe(f, ms) { if (typeof setTimeout === 'function') { const h = setTimeout(() => { try { f(); } catch {} }, ms); h?.unref?.(); } }

export function createAudio({ base = '', context = null } = {}) {
  let ctx = context, master, comp, buses = {}, rev, ducker;
  let muted = false, volume = 1;
  let track = null, over = null, musicScene = null, ambScene = null, baseScene = 'title', venueSet = 'natsu', kazariSuzu = false, kifu = 0, skin = 'momo';
  let amb = { loops: new Map(), calls: [] }, waterNodes = null, waterSpeed = 0, timer = 0;
  const sfxCache = new Map(), loopCache = new Map(), last = new Map(), files = { sfx: {}, loops: {} };
  const rng = mulberry((Date.now() & 0xffffff) || 1);
  const pending = new Set();
  let worker = null;
  const root = base && !base.endsWith('/') ? base + '/' : base;

  const safe = (fn) => (...args) => { try { return fn(...args); } catch (e) { if (globalThis.KINGYO_AUDIO_DEBUG) console.warn('audio', e); return undefined; } };
  const ready = () => !!ctx && !!master;

  function build() {
    master = ctx.createGain(); master.gain.value = muted ? 0 : volume;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);
    const bus = (v, dest) => { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g; };
    ducker = bus(1, master);
    buses = { music: bus(MUSIC_VOL, ducker), sfx: bus(SFX_VOL, master), amb: bus(AMB_VOL, ducker) };
    rev = ctx.createConvolver(); rev.buffer = makeImpulse(ctx);
    rev.connect(bus(0.5, master));
    buses.musicRev = bus(MUSIC_VOL, rev);
  }

  // 録音の素材に差し替える口: assets/audio/manifest.json {"sfx":{"tear":["a.mp3"]},"loops":{"rain":"r.mp3"}}
  async function loadFiles() {
    if (typeof fetch !== 'function') return;
    let m;
    try { const r = await fetch(root + 'assets/audio/manifest.json'); if (!r.ok) return; m = await r.json(); } catch { return; }
    const get = async (file) => {
      const r = await fetch(root + 'assets/audio/' + file);
      if (!r.ok) return null;
      const b = await ctx.decodeAudioData(await r.arrayBuffer());
      const d = b.getChannelData(0);
      const p = peak(d), th = p * 0.01;
      let i = 0;
      while (i < d.length && Math.abs(d[i]) < th) i++;
      return { buffer: b, offset: Math.max(0, i / b.sampleRate - 0.005), gain: p > 0 ? Math.min(3, 0.6 / p) : 1 };
    };
    for (const [name, list] of Object.entries(m.sfx || {})) {
      const got = (await Promise.all([].concat(list).map((f) => get(f).catch(() => null)))).filter(Boolean);
      if (got.length) files.sfx[name] = got;
    }
    for (const [name, f] of Object.entries(m.loops || {})) {
      const got = await get(f).catch(() => null);
      if (got) { files.loops[name] = got; if (amb.loops.has(name)) { amb.loops.get(name).stop(); amb.loops.delete(name); const s = ambScene; ambScene = null; setAmbience(s); } }
    }
  }

  function sfxBuffer(name, v) {
    const key = name + ':' + v;
    let b = sfxCache.get(key);
    if (!b) { b = toBuffer(ctx, renderSfx(name, v)); sfxCache.set(key, b); }
    return b;
  }
  // 環境音は作るのに時間がかかる。裏で作っている間は null(できたら鳴り始める)
  function loopBuffer(name) {
    let b = loopCache.get(name);
    if (b) return b;
    if (worker) { ask('loop', name, [name]); return null; }
    b = toBuffer(ctx, renderLoop(name)); loopCache.set(name, b);
    return b;
  }

  function ask(kind, key, args) {
    const id = kind + ':' + key;
    if (pending.has(id)) return;
    pending.add(id);
    worker.postMessage({ kind, key, args });
  }
  function received({ kind, key, data }) {
    if (!data) return;
    if (kind === 'sfx') { if (!sfxCache.has(key)) sfxCache.set(key, toBuffer(ctx, data)); }
    else if (kind === 'note') putNote(key, data);
    else {
      loopCache.set(key, toBuffer(ctx, data));
      const s = ambScene;
      if (s) { const d = ambienceFor(s, venueSet, kifu); if (d.loops[key] && !amb.loops.has(key)) startLoops(d); }
    }
  }
  // 使う前に裏で全部作っておく
  function warmup() {
    if (typeof Worker !== 'function') return;
    try {
      worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = safe((e) => received(e.data));
      worker.onerror = safe(() => { worker.terminate(); worker = null; const s = ambScene; ambScene = null; setAmbience(s); });
    } catch { worker = null; return; }
    const first = ['poi_in', 'scoop', 'drip', 'plop', 'koron', 'poi_take', 'poi_ai', 'poi_suzu', 'poi_hotaru', 'poi_oban', 'poi_kitsune', 'poi_niji', 'kishimi', 'spent', 'ki_kan', 'ki_chon', 'ki_cho', 'ki_turn', 'tear_s', 'tear_m', 'tear_l', 'chime', 'coin', 'paper'];
    const sfx = (n) => { for (let v = 0; v < (SFX[n]?.n || 0); v++) ask('sfx', n + ':' + v, [n, v]); };
    first.forEach(sfx);
    for (const n of Object.keys(LOOPS)) ask('loop', n, [n]);
    Object.keys(SFX).forEach(sfx);
    askNotes();
  }
  function askNotes() {
    if (!worker) return;
    for (const id of Object.keys(TRACKS)) {
      const sc = compile(id, venueSet);
      for (const e of [...sc.pickup, ...sc.events]) ask('note', noteKey(e.inst, e.m, e.d), [e.inst, e.m, e.d]);
    }
  }

  function play(name, { pan = 0, vol = 1, rate = 1, delay = 0, jitter = true } = {}) {
    if (!ready() || muted || !SFX[name]) return;
    if (ctx.state === 'suspended' && !context) return;
    const d = SFX[name], custom = files.sfx[name], n = custom ? custom.length : d.n;
    let v = Math.floor(rng() * n);
    if (n > 1 && v === last.get(name)) v = (v + 1) % n;
    last.set(name, v);
    const s = ctx.createBufferSource();
    s.buffer = custom ? custom[v].buffer : sfxBuffer(name, v);
    s.playbackRate.value = rate * (jitter ? 1 + (rng() * 2 - 1) * d.jitter : 1);
    const g = ctx.createGain(); g.gain.value = vol * (custom ? custom[v].gain : 1) * (jitter ? 0.9 + rng() * 0.2 : 1);
    s.connect(g);
    g.connect(panner(ctx, Math.max(-1, Math.min(1, pan)), buses.sfx));
    if (d.rev > 0) { const r = ctx.createGain(); r.gain.value = d.rev; g.connect(r); r.connect(rev); }
    const at = ctx.currentTime + Math.max(0, delay);
    s.start(at, custom ? custom[v].offset : 0);
    s.onended = () => { s.disconnect(); g.disconnect(); };
    return { at, cancel() { if (at > ctx.currentTime + 0.01) { g.gain.value = 0; try { s.stop(); } catch {} } } };   // 鳴る前だけ取り消せる
  }

  function duck(to = 0.4, sec = 1, hold = sec * 0.65) {
    if (!ready()) return;
    const g = ducker.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(to, t + 0.06); g.setValueAtTime(to, t + Math.max(0.07, hold)); g.linearRampToValueAtTime(1, t + Math.max(sec, hold + 0.05) + 0.4);
  }

  function setMusic(sceneId) {
    musicScene = sceneId;
    if (!ready()) return;
    const id = sceneId == null ? null : sceneId === 'yatai' ? 'yatai' + kifu : venueSet === 'hiru' && sceneId === 'title' ? 'hiru_asagao' : (sceneId in SCENE_MUSIC ? SCENE_MUSIC[sceneId] : TRACKS[sceneId] ? sceneId : 'ennichi');
    const set = id?.startsWith('yatai') ? 'natsu' : venueSet;
    if (track && track.score.id === id && track.set === set) return;
    const walking = track && id?.startsWith('yatai') && track.score.id.startsWith('yatai');   // 段が上がる: 拍を保ったまま重ね替える
    const t = ctx.currentTime, quick = id === 'mikoshi' || id === 'gassho';
    let grid = null;
    if (walking) { const bar = track.score.spb * 4; grid = track.origin + Math.ceil((t + 0.1 - track.origin) / bar) * bar; }
    if (track) track.stop(t, quick ? 0.35 : 1.6);
    track = null;
    if (!id) return;
    const sc = compile(id);
    // 拍を合わせる曲は、遅れなく今から(神輿は 1 拍の呼び込みのあとに頭)
    const origin = grid ?? (id === 'mikoshi' ? t + 0.6 : id === 'gassho' ? t : t + 0.12);       // 神輿は最初の「わっしょい」が 0.6 秒後
    track = new Track(ctx, id, buses.music, buses.musicRev, origin, set);
    track.fadeIn(t, quick ? 0.02 : walking ? 0.5 : 1.6);
    track.schedule(t + AHEAD);
  }
  function overlay(id) {
    if (!ready()) return;
    const t = ctx.currentTime;
    if (over) { over.stop(t, 0.6); over = null; }
    if (!id || !TRACKS[id]) return;
    let origin = t + 0.05;
    if (track) { const spb = track.score.spb; origin = track.origin + Math.ceil((t + 0.05 - track.origin) / spb) * spb; }
    over = new Track(ctx, id, buses.music, buses.musicRev, origin);
    over.schedule(t + AHEAD);
  }

  function setAmbience(sceneId) {
    if (!ready()) { ambScene = sceneId; return; }
    if (sceneId === ambScene && amb.loops.size) return;
    ambScene = sceneId;
    const def = ambienceFor(sceneId, venueSet, kifu);
    const calls = sceneId === 'hachi' && kazariSuzu ? [...def.calls, ['kazari_suzu', 6, 0.8]] : def.calls;
    const t = ctx.currentTime;
    for (const [name, node] of amb.loops) {
      if (def.loops[name]) continue;
      node.gain.gain.setTargetAtTime(0, t, 0.5);
      try { node.src.stop(t + 3); } catch {}
      amb.loops.delete(name);
    }
    startLoops(def);
    amb.calls = calls.map(([name, every, vol]) => ({ name, every, vol, at: t + every * (0.2 + rng()) }));
  }

  function startLoops(def) {
    const t = ctx.currentTime;
    for (const [name, v] of Object.entries(def.loops)) {
      let node = amb.loops.get(name);
      if (!node) {
        const custom = files.loops[name], data = custom ? custom.buffer : loopBuffer(name);
        if (!data) continue;
        const src = ctx.createBufferSource(), gain = ctx.createGain();
        src.buffer = data; src.loop = true;
        gain.gain.value = 0;
        src.connect(gain); gain.connect(buses.amb);
        src.start(t, rng() * src.buffer.duration * 0.9);
        node = { src, gain, k: custom ? custom.gain : 1, stop() { try { src.stop(); } catch {} gain.disconnect(); } };
        amb.loops.set(name, node);
      }
      node.gain.gain.setTargetAtTime(v * node.k, t, 0.6);
    }
  }

  function water(speed) {
    waterSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
    if (!ready()) return;
    if (!waterNodes) {
      if (waterSpeed <= 0.05) return;
      const data = ['water_slow', 'water_fast'].map((name) => files.loops[name]?.buffer || loopBuffer(name));
      if (data.some((d) => !d)) return;
      waterNodes = data.map((d) => {
        const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), gain = ctx.createGain();
        src.buffer = d; src.loop = true;
        lp.type = 'lowpass'; lp.frequency.value = 900; gain.gain.value = 0;
        src.connect(lp); lp.connect(gain); gain.connect(buses.sfx);
        src.start();
        return { src, lp, gain };
      });
    }
    const t = ctx.currentTime, s = waterSpeed;
    const [slow, fast] = waterNodes;
    const g1 = Math.min(1, s / 1.8) * (1 - 0.3 * Math.min(1, s / 8)), g2 = Math.pow(Math.max(0, Math.min(1, (s - 1.5) / 6)), 1.3);
    slow.gain.gain.setTargetAtTime(g1 * 0.8, t, 0.07); fast.gain.gain.setTargetAtTime(g2, t, 0.06);
    slow.lp.frequency.setTargetAtTime(700 + s * 450, t, 0.08); fast.lp.frequency.setTargetAtTime(1500 + s * 900, t, 0.08);
    slow.src.playbackRate.setTargetAtTime(0.9 + Math.min(0.35, s * 0.04), t, 0.1);
  }

  // ゲームの拍(core の 'beat')に、曲の拍をそっと合わせる
  function syncBeat(e) {
    if (!ready() || !track || !track.score.sync) return;
    const spb = track.score.spb, t = ctx.currentTime;
    const step = e && e.wasshoi ? spb * 4 : spb;
    let err = (t - track.origin) % step;
    if (err > step / 2) err -= step;
    if (err < -step / 2) err += step;
    if (Math.abs(err) > 0.025) track.origin += err * (Math.abs(err) > 0.2 ? 1 : 0.5);
    if (over) over.origin = track.origin;
  }
  function beatAt(t) {
    if (!ready() || !track) return null;
    const time = Number.isFinite(t) ? t : ctx.currentTime, spb = track.score.spb;
    const beat = (time - track.origin) / spb, i = Math.floor(beat);
    return { track: track.score.id, bpm: track.score.bpm, beat, index: i, phase: beat - i, nextTime: track.origin + (i + 1) * spb, next: (i + 1 - beat) * spb };
  }

  function pump() {
    if (!ready() || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    // タブが裏に回るとタイマーが遅くなるので、そのときは先まで予約
    const ahead = typeof document !== 'undefined' && document.hidden ? 1.5 : AHEAD;
    track?.schedule(t + ahead); over?.schedule(t + ahead);
    for (const c of amb.calls) {
      if (t < c.at) continue;
      c.at = t + c.every * (0.5 + rng());
      play(c.name, { vol: c.vol * (0.6 + rng() * 0.4), pan: rng() * 1.6 - 0.8 });
    }
  }

  function unlock() {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return Promise.resolve(false);
      ctx = new AC({ latencyHint: 'interactive' });
    }
    if (!master) {
      build();
      loadFiles().catch(() => {});
      if (!context) { warmup(); timer = setInterval(safe(pump), 60); timer?.unref?.(); }
      // iPhone はタップの中で 1 回鳴らすと開く
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start();
      const wantM = musicScene, wantA = ambScene;
      ambScene = null;
      if (wantM != null) setMusic(wantM);
      if (wantA != null) setAmbience(wantA);
    }
    const p = !context && ctx.state !== 'running' ? ctx.resume() : null;
    return Promise.resolve(p).then(() => true, () => false);
  }

  // 逃げる魚の水の音。近い時だけ、続けては鳴らさない
  let fledAt = -9;
  const fleeing = new Set();
  function flee(e, dist = 0) {
    if (!ready() || ctx.currentTime - fledAt < 0.22) return;
    fledAt = ctx.currentTime;
    play('dart', { pan: Math.max(-0.8, Math.min(0.8, (e?.x || 0) / 4.5)), vol: Math.max(0.35, 1 - dist / 4) });
  }
  // ---- 場が替わる合図 ----
  // 柝の割りふり: [替わる何秒前, 音]。カン…カン… チョン、チョン、チョチョチョ
  const CLACKS = [[5, 'ki_kan'], [4, 'ki_kan'], [3, 'ki_chon'], [2, 'ki_chon'], [1, 'ki_cho'], [0.72, 'ki_cho'], [0.46, 'ki_cho']];
  let pend = [], turnedAt = -9;
  function cancelWarn() { for (const h of pend) h.cancel(); pend = []; }
  // core は 1 秒ごとに呼ぶ(left = 5..1)。その 1 秒ぶんだけ予約するので、一時停止しても鳴り続けない
  function warn(left) {
    if (!ready() || !(left > 0)) return;
    cancelWarn();
    for (const [before, name] of CLACKS) {
      if (before > left + 0.05 || before <= left - 0.95) continue;
      const h = play(name, { delay: Math.max(0, left - before) });
      if (h) pend.push(h);
    }
    duck(0.55, 1.4, 1.15);                                             // 曲を少し下げて合図を立てる
  }
  function turn(next) {
    cancelWarn();
    if (!ready()) return;
    turnedAt = ctx.currentTime;
    duck(0.25, 1.5, 1.0);
    play('ki_turn');
    play('noren', { delay: 0.07 });
    if (SFX['jingle_' + next]) play('jingle_' + next, { delay: 0.3 });
    play('akeru', { delay: 1.25 });
  }
  const turned = () => ready() && ctx.currentTime - turnedAt < 3;

  // 紙に魚が乗った瞬間の ころん(重いほど低く)
  let rodeAt = -9;
  const riding = new Set();
  function ride(e) {
    if (!ready() || ctx.currentTime - rodeAt < 0.14) return;
    rodeAt = ctx.currentTime;
    const w = WEIGHT[e?.kind] ?? 0.32;
    play('koron', { pan: Math.max(-0.8, Math.min(0.8, (e?.x || 0) / 4.5)), rate: Math.max(0.75, Math.min(1.25, 1.2 - w * 0.55)) });
  }

  // 紙がきしむ: 傷みが満ちる少し前(wet 0.68 あたり)から、満ちるほど細かく
  let creakAt = 0;
  function creak(p) {
    if (!ready() || p.phase !== 'water' || p.moon || p.sinking) return;
    const k = p.warn ? Math.max(0, (p.wet - 0.68) / 0.32) : (p.wet - 0.68) / 0.32;
    if (!(k >= 0) || ctx.currentTime < creakAt) return;
    creakAt = ctx.currentTime + 0.52 - 0.32 * Math.min(1, k);
    play('kishimi', { pan: Math.max(-0.8, Math.min(0.8, p.x / 4.5)), vol: 0.55 + 0.45 * Math.min(1, k), rate: 0.95 + 0.2 * Math.min(1, k) });
  }

  // ---- 自分のポイの色: 水に入れる・動かす・すくう音に薄く足す ----
  function flavor(vol = 1, delay = 0, pan = 0) {
    if (skin !== 'momo' && SFX['poi_' + skin]) play('poi_' + skin, { vol, delay, pan });
  }
  let flavorAt = 0, rainbow = 0, pakuAt = 0;
  function watch(state) {
    const p = state.poi;
    skin = p.skin || 'momo';
    if (ready() && p.phase === 'water' && !p.sinking && p.speed > 2 && ctx.currentTime >= flavorAt) {
      const k = Math.min(1, (p.speed - 2) / 6), bell = skin === 'suzu';          // 鈴は速いほど細かく鳴る。ほかは、ときどき薄く
      flavorAt = ctx.currentTime + (bell ? 0.3 - 0.14 * k : 0.75);
      flavor(bell ? 0.4 + 0.4 * k : 0.35, 0, Math.max(-0.8, Math.min(0.8, p.x / 4.5)));
    }
    const n = p.rainbow || 0;                                                     // 虹が 1 つ満ちる
    if (n > rainbow) play('poi_niji', { rate: Math.pow(2, [0, 2, 4, 7, 9][Math.min(4, n)] / 12), delay: 0.45, jitter: false });
    rainbow = n;
    if (ready() && ctx.currentTime >= pakuAt && (state.creatures || []).some((c) => c.feeding)) {   // 撒き餌: ぱくぱく
      pakuAt = ctx.currentTime + 0.18 + rng() * 0.35;
      play('paku', { pan: Math.max(-0.8, Math.min(0.8, (state.item?.x || 0) / 4.5)), vol: 0.5 + rng() * 0.5 });
    }
  }

  // 毎フレーム state を渡す: ポイの近くで逃げだした生き物、紙に乗った生き物がいれば鳴らす
  function observe(state) {
    const p = state?.poi;
    if (!p) return;
    creak(p);
    watch(state);
    const seenIds = new Set();
    for (const c of state.creatures || []) {
      if (c.mode !== 'flee') continue;
      seenIds.add(c.id);
      if (fleeing.has(c.id)) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (p.phase === 'water' && d < 2.4) flee(c, d);
    }
    fleeing.clear();
    for (const id of seenIds) fleeing.add(id);
    const on = new Set();
    for (const c of state.creatures || []) {
      if (!c.on) continue;
      on.add(c.id);
      if (!riding.has(c.id) && p.phase === 'water' && !p.sinking) ride(c);
    }
    riding.clear();
    for (const id of on) riding.add(id);
  }

  const api = {
    combo: 0,
    tornAt: -1,
    spentAt: -1,
    coinTier: 0,
    day: () => venueSet === 'hiru',
    flavor: safe(flavor),
    // 寄進の段 0..6: 屋台通りの囃子とにぎわい(state.kifuStage / kifuStage(save))
    setKifu: safe((n) => {
      const next = Math.max(0, Math.min(6, Math.floor(+n || 0)));
      if (next === kifu) return;
      kifu = next;
      if (!ready()) return;
      if (musicScene === 'yatai') setMusic('yatai');
      const s = ambScene;
      ambScene = null;
      if (s != null) setAmbience(s);
    }),
    // 持っているポイ(店で試し鳴らし。遊ぶ画面では observe が state から読む)
    setPoi: safe((id) => { skin = id || 'momo'; }),
    warn: safe(warn),
    cancelWarn: safe(cancelWarn),
    turn: safe(turn),
    turned: safe(turned),
    ride: safe(ride),
    flee: safe(flee),
    observe: safe(observe),
    unlock: () => { try { return unlock(); } catch (err) { if (globalThis.KINGYO_AUDIO_DEBUG) console.warn('unlock', err); worker?.terminate(); worker = null; pending.clear(); ctx = context; master = null; return Promise.resolve(false); } },
    play: safe(play),
    music: safe(setMusic),
    ambience: safe(setAmbience),
    overlay: safe(overlay),
    water: safe(water),
    duck: safe(duck),
    syncBeat: safe(syncBeat),
    beatAt: safe(beatAt),
    // 場が変わる: 曲と環境音をまとめて
    setScene: safe((id) => { baseScene = id; setMusic(id); setAmbience(id); }),
    // 縁日 'natsu'|'yoimiya'|'kawadoko'|'yako'(state.venueSet)
    setVenueSet: safe((id) => {
      const next = VENUE_AMBIENCE[id] ? id : 'natsu';
      if (next === venueSet) return;
      venueSet = next;
      if (!ready()) return;
      askNotes();
      const m = musicScene, s = ambScene;
      ambScene = null;
      if (m != null) setMusic(m);
      if (s != null) setAmbience(s);
    }),
    // 鉢の飾り(save.kazari)。沈んだ鈴が置いてあれば、鉢の画面でときどき鳴る
    setKazari: safe((list) => {
      kazariSuzu = !!list?.some((k) => k.id === 'suzu' && k.on !== false);
      if (ambScene === 'hachi') { ambScene = null; setAmbience('hachi'); }
    }),
    resumeScene: safe(() => { setMusic(baseScene); setAmbience(baseScene); }),
    // core の出来事を 1 つ渡す
    handle: safe((e, state) => {
      if (state?.venueSet) api.setVenueSet(state.venueSet);
      if (state?.kifuStage !== undefined) api.setKifu(state.kifuStage);
      if (e?.type === 'scene_change') baseScene = e.id;
      EVENT_SOUNDS[e?.type]?.(api, e);
    }),
    setMuted: safe((m) => { muted = !!m; if (ready()) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.03); }),
    setVolume: safe((v) => { volume = Math.max(0, Math.min(1, +v || 0)); if (ready()) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.03); }),
    suspend: safe(() => { if (ctx && !context) ctx.suspend().catch(() => {}); }),
    resume: safe(() => { if (ctx && !context) ctx.resume().catch(() => {}); }),
    pump: safe(pump),
    get context() { return ctx; },
    get playing() { return track?.score.id || null; },
  };
  return api;
}
