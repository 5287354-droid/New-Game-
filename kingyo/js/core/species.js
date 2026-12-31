// 生き物の表(設計書 5 章)。
// value: 銭(small は 3 匹で 1)、weight: 重さ、speed: 速さ、wary: 警戒の上がりやすさ、len: 体長
// style: 泳ぎの性格、school: 群れ方、turn: 曲がる速さの上限(rad/s)、accel: 加速の上限、y: 泳ぐ深さ
import { T } from './tuning.js';

const S = (name, value, weight, speed, wary, len, style, extra = {}) =>
  ({ name, value, weight, speed, wary, len, style, school: 'none', mid: 0, grip: 0, blind: T.alert.blind, notice: 1, lat: 1, delay: 1, ride: 1, flees: true, turn: 3.2, accel: 3.5, y: -0.7, small: false, side: false, ...extra });

export const SPECIES = {
  wakin:     S('和金', 1, .32, 1.5, 1.0, 1.3, 'kick', { school: 'loose' }),
  medaka:    S('めだか', 1, .07, 2.0, 1.5, 0.55, 'school', { school: 'tight', small: true, turn: 7, accel: 7, y: -0.35, lat: 0.9, ride: 0.9 }),
  demekin:   S('黒出目金', 2, .48, 0.9, 0.55, 1.4, 'idle', { side: true, turn: 1.8, accel: 2, notice: 0.9, lat: 1.15 }),
  ryukin:    S('更紗琉金', 2, .50, 1.1, 1.0, 1.4, 'kick', { turn: 2.4 }),
  shubunkin: S('朱文金', 2, .45, 2.4, 1.45, 1.45, 'straight', { turn: 2.6, accel: 4.5, notice: 1.3, lat: 0.85, delay: 0.6, ride: 0.85 }),
  ranchu:    S('らんちゅう', 3, .72, 0.7, 0.55, 1.35, 'idle', { turn: 1.6, accel: 1.8, y: -1.0, notice: 0.6, lat: 1.4, delay: 3, ride: 1.4 }),
  chobi:     S('蝶尾', 3, .52, 1.0, 1.0, 1.35, 'kick', { turn: 2.2 }),
  tosakin:   S('土佐金', 5, .58, 1.0, 1.6, 1.35, 'kick', { turn: 2.6, blind: 90, notice: 1.2, lat: 0.9 }),
  tsuki:     S('月の金魚', 2, .48, 1.6, 1.0, 1.35, 'kick', { turn: 3 }),
  kani:      S('提灯ガニ', 1, .28, 1.2, 0.5, 0.9, 'crab', { turn: 4, accel: 5, y: -1.85, flees: false, ride: 1.8 }),
  namazu:    S('なまず', 3, .74, 0.8, 0.55, 1.9, 'idle', { turn: 1.6, accel: 1.8, y: -1.4, notice: 0.6, lat: 1.3, delay: 2, ride: 1.3 }),
  kame:      S('かめ', 3, .78, 0.6, 0.55, 1.4, 'idle', { turn: 1.5, accel: 1.5, y: -0.6, flees: false, ride: 2 }),
  kaeru:     S('かえる', 3, .55, 2.8, 1.4, 0.9, 'frog', { turn: 6, accel: 14, y: -0.15 }),
  haze:      S('はぜ', 1, .30, 2.2, 1.0, 1.0, 'dart', { turn: 6, accel: 9, y: -1.75 }),
  dojo:      S('どじょう', 1, .26, 1.6, 0.9, 1.3, 'kick', { turn: 3.5, y: -1.5 }),
  upa:       S('うーぱーるーぱー', 1, .36, 0.6, 0.5, 1.1, 'idle', { turn: 1.5, accel: 1.2, y: -1.3, notice: 0.5, lat: 1.4, delay: 3, ride: 1.6 }),
  zari:      S('ざりがに', 2, .42, 1.0, 0.55, 1.1, 'zari', { turn: 2.5, accel: 6, y: -1.82 }),
  otama:     S('おたまじゃくし', 1, .07, 1.2, 1.0, 0.45, 'school', { school: 'tight', small: true, turn: 6, accel: 5, y: -0.4 }),
  hakuko:    S('白狐', 3, .50, 1.3, 1.1, 1.4, 'kick', { turn: 2.6 }),
  ayu:       S('鮎', 3, .38, 2.8, 1.2, 1.4, 'straight', { turn: 2.8, accel: 5, notice: 1.3, lat: 0.85, delay: 0.6, ride: 0.85 }),
  ebi:       S('川えび', 2, .22, 1.0, 1.0, 0.8, 'zari', { turn: 3, accel: 7, y: -1.7 }),
  hone:      S('骨金魚', 4, .40, 1.2, 1.3, 1.35, 'kick', { turn: 2.6 }),
  onibi:     S('鬼火めだか', 2, .07, 1.8, 1.4, 0.55, 'school', { school: 'tight', small: true, turn: 7, accel: 7, y: -0.35 }),
  fuku:      S('福亀', 15, .92, 1.4, 1.0, 1.7, 'straight', { turn: 2, accel: 2.5, notice: 0.8, lat: 1.2 }),
  // 昼の縁日(31 章)
  hinata:    S('日の金魚', 2, .48, 1.6, 1.0, 1.35, 'kick', { turn: 3 }),
  tancho:    S('丹頂', 3, .50, 1.1, 1.0, 1.4, 'kick', { turn: 2.4 }),
  seibun:    S('青文魚', 2, .46, 1.3, 1.1, 1.35, 'straight', { turn: 2.6, accel: 4 }),
  pinpon:    S('ピンポンパール', 3, .55, 0.8, 0.6, 1.0, 'idle', { turn: 1.8, accel: 2, notice: 0.7, lat: 1.3, delay: 2, ride: 1.3 }),
  ahiru:     S('あひる', 15, .92, 1.4, 1.0, 1.7, 'straight', { turn: 2, accel: 2.5, notice: 0.8, lat: 1.2 }),
};
// mid: 原点から見た目の体の中心まで(頭の向きが +。size 1 のとき)。生き物の形(style b)を測った値
const MID = { wakin: 0.24, medaka: 0.09, demekin: 0.25, ryukin: 0.19, shubunkin: 0.22, ranchu: 0.12, chobi: 0.22, tosakin: 0.16, tsuki: 0.22, namazu: 0.14, kame: 0.04, kaeru: 0, haze: 0.15, dojo: 0.11, upa: 0.09, zari: 0.1, otama: 0.02, hakuko: 0.1, ayu: 0.2, ebi: -0.02, hone: 0.18, onibi: 0.1, fuku: 0.04, hinata: 0.22, tancho: 0.18, seibun: 0.17, pinpon: 0.12, ahiru: 0.01 };
const GRIP = { demekin: 0.06, chobi: 0.06, ryukin: 0.05, ranchu: 0.05, kame: 0.08, fuku: 0.08, namazu: 0.04, pinpon: 0.08, ahiru: 0.08 };
for (const [k, v] of Object.entries(MID)) SPECIES[k].mid = v;
for (const [k, v] of Object.entries(GRIP)) SPECIES[k].grip = v;
export const isMoon = (kind) => kind === 'tsuki' || kind === 'hinata';
export const SPECIAL_SAWAGI = ['namazu', 'kame', 'kaeru'];
