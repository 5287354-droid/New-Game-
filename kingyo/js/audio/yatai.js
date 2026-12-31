// 屋台通り(第六稿): 歩くような囃子(寄進の段 0..6 で楽器が 1 つずつ増える)と、仕掛け・ポイ・買い物・育て屋の音
import { TAU, SR, buf, mix, ping, modal, noise, filter, percEnv, fade, mulberry, mtof } from './dsp.js';
import { odaiko, shime, ka, kane, suzu, fue, koto, shout, kagura, mokkin } from './instruments.js';

// ---- 曲 ----
const rep = (s, n) => Array(n).fill(s).join(' | ');
const WALK = 'G3:.75 D4:.25 G4:.5 D4:.5 E3:.75 B3:.25 D4:.5 B3:.5 | A3:.75 E4:.25 A4:.5 E4:.5 D3:.75 A3:.25 D4:.5 A3:.5';
const MEL = 'D5:.5 E5:.5 G5:1 A5:.5 G5:.5 E5:1 | D5:.5 B4:.5 D5:.5 E5:.5 D5:2 | G5:.5 A5:.5 B5:1 A5:.5 G5:.5 E5:1 | G5:.5 E5:.5 D5:.5 E5:.5 G5:2';
const LAYERS = [
  { drum: rep('s.......s...s...', 8), vol: 0.8 },                                       // 1 締太鼓
  { inst: 'koto', notes: rep('-:1 B4+D5:.5 -:.5 -:1 G4+B4:.5 -:.5', 8), vol: 0.55 },     // 2 箏の合いの手
  { drum: rep('D.......D.....d.', 8), vol: 0.85 },                                     // 3 やぐらの太鼓
  { inst: 'bell', notes: rep('G6:4 D6:4 E6:4 B5:4', 2), vol: 0.6 },                    // 4 鳥居の鈴
  { drum: rep('..k...k...k...k.', 8), vol: 0.5 },                                      // 5 ふち打ち
  [{ drum: rep('C.cch.ccC.cch.cc', 8), vol: 0.7 }, { inst: 'fue', notes: '-:16 | D6:.5 E6:.5 G6:1 E6:.5 D6:.5 B5:1 | D6:.5 B5:.5 A5:.5 B5:.5 D6:2 | E6:.5 G6:.5 E6:1 D6:.5 B5:.5 A5:1 | B5:.5 D6:.5 E6:.5 D6:.5 G5:2', vol: 0.55 }], // 6 山車の鉦と笛
];
export const YATAI_TRACKS = Object.fromEntries(Array.from({ length: 7 }, (_, level) => ['yatai' + level, {
  gain: 2.2 - level * 0.25, bpm: 100, bars: 8, swing: 0.1,
  parts: [
    { inst: 'shamisen', notes: rep(WALK, 4), vol: 0.85 },
    { inst: 'fue', notes: MEL + ' | -:16', vol: 0.7 },
    { drum: rep('....n.......n..m', 8), vol: 0.55 },
    ...LAYERS.slice(0, level).flat(),
  ],
}]));

// ---- 効果音 ----
const wood = (f, tau = 0.045) => modal(tau * 8, f, [[1, 1, tau], [2.42, 0.55, tau * 0.5], [3.9, 0.2, tau * 0.25]]);
const hiss = (sec, rng, f, q, a, tau) => percEnv(filter(noise(sec, rng), 'bp', f, q), a, tau);
const drop = (f, tau = 0.02, up = 1.7) => ping(tau * 6, f, tau, { f1: f * up, glide: tau * 2.5, attack: 0.0015 });
const coinClink = (f) => modal(0.3, f, [[1, 1, 0.06], [1.52, 0.7, 0.045], [2.31, 0.5, 0.035]]);
const glass = (m, tau = 0.3) => modal(tau * 3.5, mtof(m), [[1, 1, tau], [2.32, 0.3, tau * 0.4], [4.25, 0.1, tau * 0.2]]);
const scatter = (out, rng, n, t0, span, make, g = 1) => { for (let i = 0; i < n; i++) mix(out, make(i), t0 + span * rng(), g * rng.range(0.25, 1)); return out; };
const swell = (sec, rng, f0, f1, q = 1) => fade(filter(noise(sec, rng), 'bp', (t) => f0 + (f1 - f0) * t / sec, q), sec * 0.45, sec * 0.5);

// 屋台
const yaki = (v, rng) => { const out = buf(1.1); mix(out, fade(filter(noise(1.0, rng), 'bp', 3400 + v * 300, 0.8), 0.15, 0.4), 0, 0.3); return scatter(out, rng, 45, 0.05, 0.9, () => hiss(0.012, rng, rng.range(1400, 4200), 1.5, 0.0004, 0.002), 1.3); };
const hari = (v, rng) => { const out = buf(0.8); [0, 0.22, 0.36].forEach((t, i) => { mix(out, hiss(0.1, rng, 1600 + i * 500 + v * 150, 0.8, 0.004, 0.018), t, 1); mix(out, wood(520 + i * 60, 0.02), t, 0.35); }); mix(out, fade(filter(noise(0.2, rng), 'bp', (t) => 2000 + 9000 * t, 2), 0.1, 0.08), 0.48, 0.35); return out; };
const choro = (v, rng) => { const out = buf(1.3); mix(out, fade(filter(noise(1.2, rng), 'bp', 900 + v * 120, 1.2), 0.2, 0.4), 0, 0.16); return scatter(out, rng, 34, 0, 1.1, () => drop(rng.range(500, 1700), rng.range(0.008, 0.018)), 0.7); };
const shopSuzu = (v) => { const out = buf(1.6); mix(out, suzu(88 + v * 2, 0.9), 0, 1); mix(out, suzu(95 + v * 2, 0.6), 0.14, 0.5); return out; };
// 仕掛け
const esa = (v, rng) => {                                        // ぱらぱら → ぴちぴち
  const out = buf(1.5);
  scatter(out, rng, 38, 0, 0.4, () => mix(wood(rng.range(1700, 3400), 0.006), drop(rng.range(900, 2200), 0.006), 0, 0.6), 0.9);
  return scatter(out, rng, 16, 0.55, 0.8, () => mix(hiss(0.05, rng, rng.range(1200, 2800), 1, 0.003, 0.01), drop(rng.range(600, 1400), 0.01), 0.008, 0.7), 1);
};
const nioi = (v, rng) => { const out = buf(1.8); mix(out, swell(1.6, rng, 500, 2200, 1.2), 0, 0.5); [76, 79, 83, 86].forEach((m, i) => mix(out, fade(ping(1.0, mtof(m + v * 2), 0.4, { attack: 0.12 }), 0, 0.2), 0.25 + i * 0.14, 0.28)); return out; };
const yobi = () => { const out = buf(2.4); [84, 91, 96].forEach((m, i) => mix(out, suzu(m, 1.2), i * 0.24, 0.8 + i * 0.1)); return out; };   // 澄んだ 3 音
const tamaya = (v, rng) => {                                     // ひゅう…どん(小さなスピーカーでも割れないように低すぎる所は削る)
  const out = buf(2.6);
  let p = 0;
  const w = buf(0.8);
  for (let i = 0; i < w.length; i++) { const t = i / SR; p += TAU * (700 + 1200 * t + 30 * Math.sin(TAU * 17 * t)) / SR; w[i] = Math.sin(p) * Math.sin(Math.PI * t / 0.8) ** 0.6; }
  mix(out, w, 0, 0.28);
  mix(out, ping(1.0, 170, 0.2, { f1: 90, glide: 0.08, attack: 0.004 }), 0.85, 0.9);
  mix(out, percEnv(filter(noise(1.4, rng), 'lp', (t) => 300 + 3200 * Math.exp(-t / 0.08)), 0.003, 0.26), 0.85, 1.1);
  scatter(out, rng, 90, 1.2, 1.1, () => hiss(0.008, rng, rng.range(1800, 5500), 1, 0.0002, 0.0016), 0.5);
  return filter(fade(out, 0, 0.3), 'hp', 90);
};
const zushin = (v, rng) => {                                     // 特大ポイ ずしん
  const out = buf(1.5);
  mix(out, ping(0.8, 150, 0.14, { f1: 62, glide: 0.05, attack: 0.004 }), 0, 1.2);
  mix(out, odaiko(), 0, 0.6);
  mix(out, percEnv(filter(noise(1.2, rng), 'bp', (t) => 500 + 1800 * Math.exp(-((t - 0.1) ** 2) / 0.012), 0.6), 0.03, 0.2), 0.03, 1.6);
  return scatter(out, rng, 40, 0.1, 0.8, () => drop(rng.range(350, 1900), rng.range(0.008, 0.02)), 0.4);
};
const paku = (v) => { const out = buf(0.22); mix(out, drop(520 + v * 90, 0.012, 2.1), 0, 1); mix(out, drop(900 + v * 120, 0.008, 1.5), 0.055, 0.5); return out; };
// ポイの色(薄く足す)
const poiTake = (v) => { const out = buf(0.4); mix(out, wood(640 + v * 70, 0.04), 0, 1); return out; };                       // 竹 こん
const poiAi = (v) => { const out = buf(0.4); mix(out, drop(380 + v * 45, 0.04, 1.35), 0, 1); mix(out, drop(560 + v * 60, 0.03, 1.3), 0.07, 0.4); return out; };   // 藍 とぷん
const poiSuzu = (v, rng) => { const out = buf(0.6); [0, 0.035, 0.08].forEach((t, i) => mix(out, modal(0.4, [3150, 3720, 4200][(i + v) % 3], [[1, 1, 0.09], [1.013, 0.6, 0.09], [1.7, 0.25, 0.03]]), t, rng.range(0.5, 1))); return out; };
const poiHotaru = (v) => { const out = buf(0.9); [96, 100, 103].forEach((m, i) => mix(out, fade(ping(0.45, mtof(m + v), 0.16, { attack: 0.06 }), 0, 0.1), i * 0.09, 0.6)); return out; };
const poiOban = (v) => { const out = buf(0.5); mix(out, wood(300 + v * 30, 0.05), 0, 1); mix(out, drop(210, 0.03, 1.2), 0.004, 0.5); return out; };   // 朱の漆 ことん
const poiKitsune = (v, rng) => { const out = buf(0.7); mix(out, swell(0.55, rng, 600, 1900 + v * 200, 3), 0, 1); mix(out, fade(ping(0.5, 880 + v * 60, 0.3, { f1: 1240, glide: 0.3, attack: 0.12 }), 0, 0.1), 0.05, 0.25); return out; };
const poiNiji = (v) => { const out = buf(1.0); mix(out, glass(96 + v * 2), 0, 1); mix(out, glass(103 + v * 2, 0.2), 0.06, 0.35); return out; };   // 硝子 ちりん
const nijiFull = () => { const out = buf(2.6); [84, 86, 88, 91, 93, 96, 100].forEach((m, i) => mix(out, glass(m, 0.45), i * 0.075, 0.6 + i * 0.06)); scatter(out, mulberry(96), 34, 0.4, 1.4, () => ping(0.2, mtof(103), 0.04), 0.2); return out; };
// 買う・育てる・寄進
const buy = (v, rng) => {                                        // 銭が落ちて、木札がことん
  const out = buf(0.9);
  [0, 0.07, 0.125].forEach((t, i) => mix(out, coinClink(rng.range(2300, 3300)), t, 1 - i * 0.25));
  mix(out, wood(540 + v * 50, 0.05), 0.33, 1.4); mix(out, wood(470 + v * 40, 0.035), 0.42, 0.8);
  return out;
};
const deny = () => { const out = buf(0.4); mix(out, wood(300, 0.035), 0, 1); mix(out, wood(255, 0.04), 0.11, 0.9); return out; };       // 足りない(こつ、こつ)
const birth = (v) => { const out = buf(2.2); [79, 83, 86, 91].forEach((m, i) => mix(out, mokkin(m + v, 0.5), i * 0.12, 0.8)); mix(out, drop(700, 0.02), 0.55, 0.6); mix(out, drop(950, 0.016), 0.68, 0.45); mix(out, suzu(95 + v, 0.9), 0.62, 0.6); return out; };
const pattern = () => { const out = buf(3.0); [72, 76, 79, 84].forEach((m, i) => mix(out, koto(m, 0.8), i * 0.11, 0.7)); [88, 91, 96].forEach((m, i) => mix(out, suzu(m, 1.2), 0.5 + i * 0.1, 0.55)); mix(out, kagura(), 0.55, 0.7); return out; };
const saisen = (v, rng) => {                                     // 賽銭がことことと箱に → 本坪鈴がらん
  const out = buf(2.6);
  for (let i = 0; i < 6 + v * 2; i++) { const t = i * 0.045 + rng.range(0, 0.02); mix(out, coinClink(rng.range(1900, 3400)), t, rng.range(0.3, 0.8)); mix(out, wood(rng.range(330, 520), 0.02), t + 0.015, 0.45); }
  const bell = () => modal(0.7, 1050 + v * 40, [[1, 1, 0.12], [1.34, 0.8, 0.11], [2.17, 0.5, 0.08], [3.05, 0.3, 0.05]]);
  for (let i = 0; i < 7; i++) mix(out, bell(), 0.6 + i * 0.085 + rng.range(0, 0.02), Math.sin(Math.PI * (i + 1) / 8));
  return out;
};
const townUp = () => {                                           // 町の段が上がる
  const out = buf(3.8), d = odaiko();
  [0, 0.16, 0.32, 0.6].forEach((t, i) => mix(out, d, t, 0.6 + i * 0.2));
  mix(out, shime(), 0.45, 0.5); mix(out, ka(), 0.53, 0.5);
  [74, 79, 81, 86].forEach((m, i) => mix(out, fue(m, i === 3 ? 1.3 : 0.2), 0.62 + i * 0.2, 0.3));
  mix(out, shout('sore'), 1.0, 0.8); mix(out, kagura(), 1.25, 0.8); mix(out, kane(true), 1.25, 0.3);
  [91, 95, 98].forEach((m, i) => mix(out, suzu(m, 1.2), 1.5 + i * 0.09, 0.4));
  return fade(out, 0, 0.5);
};

const d = (n, db, make, o = {}) => ({ n, db, make, rev: 0.15, jitter: 0.04, ...o });
export const YATAI_SFX = {
  shop_shikake: d(2, -23, yaki), shop_poi: d(2, -22, hari), shop_sodate: d(2, -23, choro), shop_kishin: d(2, -22, shopSuzu, { rev: 0.4, jitter: 0.004 }),
  item_esa: d(2, -18, esa), item_nioi: d(2, -20, nioi, { rev: 0.4, jitter: 0.004 }), item_yobi: d(1, -16, yobi, { rev: 0.4, jitter: 0 }),
  item_hanabi: d(2, -16, tamaya, { rev: 0.35 }), item_dekapoi: d(2, -14, zushin, { rev: 0.2 }), paku: d(4, -27, paku, { jitter: 0.12 }),
  poi_take: d(3, -23, poiTake), poi_ai: d(3, -23, poiAi), poi_suzu: d(3, -26, poiSuzu, { rev: 0.25 }), poi_hotaru: d(3, -28, poiHotaru, { rev: 0.45, jitter: 0.004 }),
  poi_oban: d(3, -21, poiOban), poi_kitsune: d(3, -26, poiKitsune, { rev: 0.45 }), poi_niji: d(3, -25, poiNiji, { rev: 0.35, jitter: 0.004 }),
  niji_full: d(1, -16, nijiFull, { rev: 0.45, jitter: 0 }),
  buy: d(2, -18, buy), deny: d(1, -24, deny), birth: d(2, -18, birth, { rev: 0.35, jitter: 0.004 }), pattern: d(1, -17, pattern, { rev: 0.4, jitter: 0 }),
  kishin: d(2, -18, saisen, { rev: 0.35 }), town_up: d(1, -14, townUp, { rev: 0.35, jitter: 0 }),
};
