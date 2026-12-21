// 第5章の塔時刻・時間帯・眠気・テンション。DOM も g も知らない純粋な関数(CH5 §2)。単体テストは tools/test/clock5.test.mjs。
//   tt = 「22:00 からの分」。tt = 開始 + 配信時計(分)× perMin + 仮眠などで足した分(bonus)
import { P } from '../../params.js';

export const BAND_ORDER = ['yoi', 'shinya', 'ushi', 'ake', 'asa', 'hiru'];
export const BAND_NAME = { yoi: '宵', shinya: '深夜', ushi: '丑三つ', ake: '夜明け前', asa: '朝', hiru: '昼' };
export const TENSION_NAME = { sho: '素', shinya: '深夜テンション', ushi: 'ハイ', ushiMax: '限界ハイ', ake: 'ダウナー', asa: '朝日', hiru: 'だるい' };
const W = () => P.tower;

export const ttOf = (clockSec, start = 0, bonus = 0) => start + (clockSec / 60) * W().perMin + bonus;
export function bandOf(tt) { const b = W().bands; let id = b[0].id; for (const x of b) if (tt >= x.at) id = x.id; return id; }
const bandDef = id => W().bands.find(b => b.id === id);
// 配信時計 1 分あたりの眠気の増え。dev = { chair, syn }(ゲーミング椅子 ×0.8、シナジー 10 でさらに ×0.8)
export function zzRate(band, dev = {}) { let k = bandDef(band).zz; if (dev.chair) { k *= 0.8; if (dev.syn) k *= 0.8; } return k; }
// 戦闘 1 ラウンドの眠気(丑三つ・夜明け前は深い)
export const zzRound = band => (band === 'ushi' || band === 'ake') ? W().zzRoundDeep : W().zzRound;
export const mtOf = band => bandDef(band).v;
// 時間帯のテンション(戦闘の始まりに決まる)。丑三つで眠気 70 以上なら限界ハイ
export function tensionOf(band, zz = 0) {
  if (band === 'yoi') return 'sho'; if (band === 'shinya') return 'shinya';
  if (band === 'ushi') return zz >= W().tension.ushiMax.at ? 'ushiMax' : 'ushi';
  return band;
}
// テンションの能力の倍率(味方)。{ atk, mag, def, spd, crit, hit, heal, charm }(足す割合)
export function tensionMul(id) {
  const t = W().tension, o = id === 'sho' ? {} : id === 'ushiMax' ? { atk: t.ushiMax.atk, mag: t.ushiMax.mag, def: t.ushiMax.def, crit: t.ushi.crit } : { ...(t[id] || {}) };
  delete o.heatNat; delete o.hp; delete o.flow; delete o.flowMin; return o;
}
export const enemyNight = band => (W().tension.enemyNight[band] || 0);
// 眠気の段(0 ふつう 1 うとうと 2 ねむい 3 限界)と視界の半径(99 = 制限なし)
export function stageOf(zz) { const s = W().stage; return zz >= s.genkai ? 3 : zz >= s.nemui ? 2 : zz >= s.uto ? 1 : 0; }
export const visOf = zz => { const s = stageOf(zz); return s === 3 ? W().vis.genkai : s === 2 ? W().vis.nemui : 0; };
// 時計の表示 `02:40`(tt は 22:00 からの分。24 時間で回る)
export function clockStr(tt) { const m = ((Math.floor(tt) + 22 * 60) % 1440 + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
export const hourOf = tt => Math.floor((Math.floor(tt) + 22 * 60) / 60);   // 通しの「時」(正時をまたいだか調べる用)
// 夜明けまで耐えるラウンド数(CH5 §6.4。bossEndureRounds)。tt が遅い(夜明けが近い)ほど短く、情けで −1(最少 2)、日誌 1 枚ごとに −0.1(切り捨て)
export function bossEndureRounds(tt, mercyN = 0, pages = 0) {
  const b = W().boss, left = Math.max(0, 480 - tt);   // 朝(6:00 = tt 480)まであと何分
  let n = Math.ceil(left / b.roundTT) / 4;             // 1 ラウンド = 塔時刻 10 分。4 で割って 3〜8 に収める
  n = Math.round(n) - Math.floor(pages / 3);
  n = Math.max(b.endureMin, Math.min(b.endureMax, n)) - mercyN;
  return Math.max(2, Math.min(b.endureCap, n));
}

// ---- 配信 1 本ぶんの塔の状態 T(g._tower の中身のうち、時刻と眠気の部分)----
export function newClockState(startIdx = 0) {
  const [at, zz] = W().starts[startIdx] || W().starts[0];
  return { start: at, zz0: zz, bonus: 0, lastClock: 0, band: bandOf(at), hour: hourOf(at), falls: 0, dawn: false, dawnGot: 0 };
}
// 配信時計が dSec 進んだ。{ add(眠気), events[] } を返す(状態 T の時刻の記録は更新するが、眠気 zz そのものは呼び出し側が持つ)
//   events: { type:'band', band } / { type:'chime', hour, big } / { type:'dawn' }
export function advance(T, clockSec, dev = {}) {
  const dSec = Math.max(0, clockSec - T.lastClock); T.lastClock = clockSec;
  const tt = ttOf(clockSec, T.start, T.bonus), band = bandOf(tt), ev = [];
  let add = 0;
  if (dSec > 0) {
    // 時間帯をまたぐ区間は細かく刻む(1 秒ずつ)ほどではないので、前後の中点の帯で近似する
    const mid = bandOf(ttOf(clockSec - dSec / 2, T.start, T.bonus));
    add = zzRate(mid, dev) * dSec / 60;
  }
  if (band !== T.band) { T.band = band; ev.push({ type: 'band', band }); if (band === 'asa' && !T.dawn) { T.dawn = true; T.dawnGot++; ev.push({ type: 'dawn' }); } }
  const h = hourOf(tt);
  if (h > T.hour) { for (let k = T.hour + 1; k <= h; k++) ev.push({ type: 'chime', hour: k, big: (k % 24 === 0 || k % 24 === 4) }); T.hour = h; }
  return { add, events: ev, tt, band };
}
// 時間を足す(仮眠・ベッド・待つ・寝落ち)。分(塔時刻)を bonus に足し、またいだ時間帯のイベントを返す
export function skip(T, clockSec, minutes) { T.bonus += minutes; return advance(T, clockSec, {}).events; }
// 寝落ちのあとの眠気と、塔時刻の増加
export function fallResult(inBattle) { const f = W().fall; return { zz: inBattle ? f.afterBattle : f.after, tt: f.tt }; }
