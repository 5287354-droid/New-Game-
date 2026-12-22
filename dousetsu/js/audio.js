// 音(ブラウザ専用)。曲は MUSIC の名前で引く。初回のタップまで鳴らない。
// WebAudio で鳴らす:ループ位置の指定(音源は加工しない)、熱量によるフィルタと音量、オフに切り替わる瞬間の消音。
// 曲:魔王魂(音楽:魔王魂 https://maou.audio/)を優先、無い場面は Ninja Adventure(CC0)。素材の記録は assets/CREDITS.md
import { MUSIC, SFX, JINGLE } from './params.js';
const ROOT = 'assets/na/Audio/';
const MAOU = 'assets/maou/';
// params.js の MUSIC の値(Ninja Adventure の曲名)を、魔王魂の曲に差し替える表。
// ls/le = ループの頭と終わり(秒)。先頭の無音と、末尾の余韻の無音をはずす位置。g = 音量合わせ(平均 -14dB ほどに揃える)。
// heat:true の曲は熱量で明るさ(ローパス)と音量が変わる。
const MAOU_TABLE = {
  [MUSIC.village]: { f: 'maou_game_village01.ogg', ls: 0.55, le: 56.21, g: 1.0 },
  [MUSIC.live]: { f: 'maou_game_field01.ogg', ls: 0.35, le: 76.30, g: 0.75, heat: true },
  [MUSIC.forest]: { f: 'maou_game_dangeon01.ogg', ls: 0.55, le: 85.60, g: 0.9, heat: true },
  [MUSIC.battle]: { f: 'maou_game_battle01.ogg', ls: 0.35, le: 93.84, g: 0.62, heat: true },
  [MUSIC.boss]: { f: 'maou_game_boss01.ogg', ls: 0.35, le: 70.30, g: 0.6 },
};
// 歌枠(第5章)で輪を合わせる拍。bpm・off(1 拍目の秒。曲ファイルの頭から)・key(判定の音の高さ。主音の MIDI 番号)・minor。値は曲を解析して測った
const BEAT = {
  [MUSIC.song]: { bpm: 120, off: 0.002, key: 67, heat: true }, [MUSIC.boss2]: { bpm: 105, off: 0.566, key: 60 }, [MUSIC.boss3]: { bpm: 140, off: 0.058, key: 62 },
  [MUSIC.boss4]: { bpm: 120, off: 0.488, key: 64, minor: true }, [MUSIC.betray]: { bpm: 180, off: 0.004, key: 67 }, [MUSIC.boss5]: { bpm: 130, off: 0.01, key: 69, minor: true },
  [MUSIC.boss]: { bpm: 148.04, off: 0.403, key: 60, minor: true },
};
const PENTA = [0, 2, 4, 7, 9], PENTAM = [0, 3, 5, 7, 10];
// 効果音の重ね。祈り銭の大口と炎上は「あの音」にするため 2 つ重ねる(at=ずらす秒、r=再生速度)
const LAYER = {
  gold: [{ k: 'gold' }, { k: 'up', at: 0.07, r: 1.5, v: 0.6 }],
  alert: [{ k: 'alert' }, { k: 'fire', at: 0.05, r: 0.7, v: 0.6 }],
  live: [{ k: 'live' }, { k: 'up', at: 0.1, r: 1.25, v: 0.5 }],
};
const JITTER = { coin: 1, hit: 1, move: 1 };

export class Sound {
  constructor() {
    this.mute = false; this.cur = null; this.vol = 0.35; this.unlocked = false;
    this.ctx = null; this.master = null; this.buf = {}; this.trk = null; this.heat = 60; this.tok = 0;
    // 熱量は game から直接読む(ui.js を変えずに済ませる)。0.4 秒ごとに見るだけで、曲は触らない
    // 画面が裏に回ったら(タブ切り替え・ホームに戻る・画面オフ)音を止め、戻ったら続きから鳴らす
    if (typeof document !== 'undefined') { const vis = () => { const c = this.ctx; if (!c) return; if (document.hidden) { if (c.state === 'running') c.suspend(); } else if (this.unlocked && c.state !== 'running') c.resume(); }; document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', () => { if (this.ctx) this.ctx.suspend(); }); }
    if (typeof setInterval === 'function') setInterval(() => { const g = typeof window !== 'undefined' && window.__g; if (g && g.live && typeof g.live.heat === 'number') this.setHeat(g.live.heat); }, 400);
  }
  _ctx() {
    if (this.ctx) return this.ctx;
    const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext); if (!AC) return null;
    this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.mute ? 0 : this.vol; this.master.connect(this.ctx.destination);
    return this.ctx;
  }
  unlock() { // 最初の1回だけ。操作のたびに曲を頭から鳴らし直さない
    if (this.unlocked) { const c0 = this.ctx; if (c0 && c0.state !== 'running') c0.resume(); return; }   // 2回目以降は、止まっていたら再開するだけ(曲は頭に戻さない。iPhone の着信・アプリ切り替え対策)
    this.unlocked = true;
    const c = this._ctx(); if (c && c.state === 'suspended') c.resume();
    if (!this.cur && typeof window !== 'undefined' && window.__g && window.__g.bgmKey) this.cur = window.__g.bgmKey();   // 起動時に曲の指定を取りこぼした場合(タイトル)
    if (this.cur) this._start(this.cur);
  }
  setMute(m) { this.mute = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, 0.02); }
  async _load(url) {
    if (this.buf[url]) return this.buf[url];
    const p = fetch(url).then(r => r.arrayBuffer()).then(b => new Promise((ok, ng) => this.ctx.decodeAudioData(b, ok, ng)));
    this.buf[url] = p; p.catch(() => { delete this.buf[url]; }); return p;
  }
  // 熱量(0〜100)。高いほど音が明るく大きくなる(同じ曲のまま、再生側のフィルタと音量だけ)
  setHeat(h) { this.heat = Math.max(0, Math.min(100, h)); this._applyHeat(); }
  _applyHeat() {
    const t = this.trk; if (!t || !t.heat || !this.ctx) return;
    const k = this.heat / 100, now = this.ctx.currentTime;
    t.lp.frequency.setTargetAtTime(1100 * Math.pow(16, k), now, 0.4);   // 1.1kHz → 17.6kHz
    t.lv.gain.setTargetAtTime(0.78 + 0.22 * k, now, 0.4);
  }
  playBgm(name, force = false) {
    if (name === this.cur && !force) return;       // 同じ曲の要求では、頭からやり直さない
    this.cur = name;
    if (this.unlocked) this._start(name);
  }
  _stopCur(fade) {
    const t = this.trk; this.trk = null; if (!t) return;
    const now = this.ctx.currentTime;
    t.out.gain.cancelScheduledValues(now); t.out.gain.setValueAtTime(t.out.gain.value, now); t.out.gain.linearRampToValueAtTime(0, now + fade);
    try { t.src.stop(now + fade + 0.02); } catch (e) { /* 既に止まっている */ }
    setTimeout(() => { try { t.out.disconnect(); } catch (e) { /* */ } }, (fade + 0.1) * 1000);
  }
  async _start(name) {
    const c = this._ctx(); if (!c) return;
    const my = ++this.tok;
    this._stopCur(name ? 0.08 : 0.12);             // オフに切り替わる瞬間(name=null)は、すっと消える
    if (!name) return;
    const m = MAOU_TABLE[name]; const url = m ? MAOU + m.f : ROOT + 'Musics/' + encodeURI(name) + '.ogg';
    let b; try { b = await this._load(url); } catch (e) { return; }
    if (my !== this.tok) return;                   // 読み込み中に別の曲が指定された
    const src = c.createBufferSource(); src.buffer = b; src.loop = true;
    if (m) { src.loopStart = m.ls; src.loopEnd = m.le; }
    const hot = !!((m && m.heat) || (BEAT[name] && BEAT[name].heat));
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = hot ? 1100 * Math.pow(16, this.heat / 100) : 20000; lp.Q.value = 0.5;
    const lv = c.createGain(); lv.gain.value = hot ? 0.78 + 0.22 * this.heat / 100 : 1;
    const tg = c.createGain(); tg.gain.value = m ? m.g : 0.9;
    const out = c.createGain(); out.gain.setValueAtTime(0, c.currentTime); out.gain.linearRampToValueAtTime(1, c.currentTime + 0.25);
    src.connect(lp); lp.connect(lv); lv.connect(tg); tg.connect(out); out.connect(this.master);
    const t0 = c.currentTime; src.start(0, m ? m.ls : 0);
    this.trk = { name, src, lp, lv, out, heat: hot, t0, ls: m ? m.ls : 0, le: m ? m.le : b.duration };
  }
  // 試験用:いまの曲の再生位置(秒、曲の中)と、はじまってからの経過(秒)
  bgmPos() {
    const t = this.trk; if (!t || !this.ctx) return null;
    const el = this.ctx.currentTime - t.t0, len = t.le - t.ls;
    return { name: t.name, el, pos: t.ls + (el % len) };
  }
  // ---- 歌枠:拍と判定の音 ----
  // いまから lead ミリ秒より後の、最初の拍。{ at(performance.now の時刻。耳に届く瞬間), beat(1 拍の ms), synced(曲に合っているか) }
  //   曲が無い・音が出せないときは、頭の中のメトロノーム(120 BPM)。div = 2 なら裏拍も使う(戦闘の速さ「はやい」)
  nextBeat(lead, div = 1) {
    const now = performance.now(), t = this.trk, c = this.ctx, B = t && BEAT[t.name];
    if (!B || !c || c.state !== 'running') { const beat = 500 / div; return { at: Math.ceil((now + lead) / beat) * beat, beat: 500, synced: false }; }
    let ct = c.currentTime, pt = now;   // 音の時計と画面の時計の対応。getOutputTimestamp があれば、耳に届く時刻で合わせる
    const ot = c.getOutputTimestamp ? c.getOutputTimestamp() : null;
    if (ot && ot.performanceTime > 0 && Math.abs(ot.performanceTime - now) < 500) { ct = ot.contextTime; pt = ot.performanceTime; } else pt += (c.outputLatency || c.baseLatency || 0) * 1000;
    const sec = 60 / B.bpm / div, len = t.le - t.ls, el = ct - t.t0, base = t.ls + (((el % len) + len) % len), want = base + (now - pt + lead) / 1000;
    let k = Math.max(0, Math.ceil((want - B.off) / sec - 1e-6)), f = B.off + k * sec;
    if (f >= t.le - 0.01) { const w2 = Math.max(t.ls, want - len); k = Math.max(0, Math.ceil((w2 - B.off) / sec - 1e-6)); f = B.off + k * sec + len; }   // 曲のつなぎ目をまたぐ
    return { at: pt + (f - base) * 1000, beat: 60000 / B.bpm, synced: true };
  }
  // 判定の音(素材ではなく、その場で鳴らす短い音)。完璧は連続するほど 1 段ずつ上がる
  songNote(kind, n = 0) {
    const c = this._ctx(); if (!c || this.mute || !this.unlocked) return;
    const B = (this.trk && BEAT[this.trk.name]) || { key: 67 }, sc = B.minor ? PENTAM : PENTA, now = c.currentTime;
    const deg = i => B.key + sc[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5), hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const tone = (m, at, dur, vol, type = 'triangle') => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = hz(m); g.gain.setValueAtTime(0.0001, now + at); g.gain.exponentialRampToValueAtTime(vol, now + at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur); o.connect(g); g.connect(this.master); o.start(now + at); o.stop(now + at + dur + 0.02); return o; };
    const clap = (vol, f = 1800) => { if (!this._nz) { const b = c.createBuffer(1, Math.floor(c.sampleRate * 0.12), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this._nz = b; } const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this._nz; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 0.8; g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1); s.connect(q); q.connect(g); g.connect(this.master); s.start(now); };
    if (kind === 'perfect') { const d = 5 + (n % 5); tone(deg(d), 0, 0.34, 0.5); tone(deg(d) + 12, 0, 0.2, 0.16, 'square'); clap(0.55); }
    else if (kind === 'good') { tone(deg(2), 0, 0.2, 0.34); clap(0.28, 1300); }
    else if (kind === 'miss') { const o = tone(deg(0) - 12, 0, 0.18, 0.3, 'sawtooth'); o.frequency.exponentialRampToValueAtTime(hz(deg(0) - 19), now + 0.16); }
    else if (kind === 'sabi') { [5, 7, 8, 10, 12].forEach((d, i) => { tone(deg(d), i * 0.055, 0.5, 0.42); tone(deg(d) - 12, i * 0.055, 0.5, 0.2, 'square'); }); clap(0.7); }
    else if (kind === 'tick') { tone(deg(5), 0, 0.05, 0.3, 'square'); }
  }
  _play(file, vol, rate, at) {
    const c = this._ctx(); if (!c) return;
    this._load(file).then(b => {
      const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const g = c.createGain(); g.gain.value = vol;
      s.connect(g); g.connect(this.master); s.start(c.currentTime + (at || 0));
    }).catch(() => {});
  }
  sfx(k) {
    if (this.mute || !this.unlocked) return;
    const ls = LAYER[k] || [{ k }];
    for (const l of ls) {
      const f = SFX[l.k] || l.k; const j = JITTER[l.k] ? 0.96 + Math.random() * 0.1 : 1;
      this._play(ROOT + 'Sounds/' + encodeURI(f) + '.wav', 0.5 * (l.v || 1), (l.r || 1) * j, l.at);
    }
  }
  jingle(k) { if (this.mute || !this.unlocked) return; this._play(ROOT + 'Jingles/' + (JINGLE[k] || k) + '.wav', 0.5, 1, 0); }
}
