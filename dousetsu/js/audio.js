// 音(ブラウザ専用)。曲は MUSIC の名前で引く。初回のタップまで鳴らない。
import { MUSIC, SFX, JINGLE } from './params.js';
const ROOT = 'assets/na/Audio/';
export class Sound {
  constructor() { this.mute = false; this.cur = null; this.bgm = null; this.vol = 0.35; this.unlocked = false; this.pool = {}; }
  unlock() { if (this.unlocked) return; this.unlocked = true; if (this.cur) this.playBgm(this.cur, true); } // 最初の1回だけ。操作のたびに曲を頭から鳴らし直さない
  setMute(m) { this.mute = m; if (this.bgm) this.bgm.volume = m ? 0 : this.vol; }
  playBgm(name, force = false) {
    if (name === this.cur && !force) return;
    this.cur = name;
    if (this.bgm) { this.bgm.pause(); this.bgm = null; }                      // 切り替えは一瞬で消す
    if (!name || !this.unlocked) return;
    const a = new Audio(ROOT + 'Musics/' + encodeURI(name) + '.ogg'); a.loop = true; a.volume = this.mute ? 0 : this.vol;
    a.play().catch(() => {}); this.bgm = a;
  }
  sfx(k) {
    if (this.mute || !this.unlocked) return;
    const f = SFX[k] || k; const a = new Audio(ROOT + 'Sounds/' + encodeURI(f) + '.wav'); a.volume = 0.5; a.play().catch(() => {});
  }
  jingle(k) { if (this.mute || !this.unlocked) return; const a = new Audio(ROOT + 'Jingles/' + (JINGLE[k] || k) + '.wav'); a.volume = 0.5; a.play().catch(() => {}); }
}
void MUSIC;
