// 曲。楽譜はここだけ。'音名:拍数' を並べる(- は休み)。打ち物は 1 小節 = 16 文字
import { SR, midi, mix, buf, level } from './dsp.js';
import * as I from './instruments.js';
import { T } from '../core/tuning.js';
import { HIRU_TRACKS, HIRU_SCENES } from './hiru.js';
import { YATAI_TRACKS } from './yatai.js';

export function parse(str) {
  const out = [];
  let t = 0;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|') continue;
    const [n, d = '1'] = tok.split(':');
    if (n !== '-') out.push({ b: t, d: +d, n: n.split('+').map(midi) });
    t += +d;
  }
  return { notes: out, len: t };
}
// 打ち物の記号
export const DRUMS = {
  p: ['pon', 1], n: ['kon_w', 0.8], m: ['kon_w2', 0.6], x: ['shaka', 0.7], q: ['awa', 0.8],
  D: ['odaiko', 1], d: ['odaiko', 0.45], S: ['shime', 1], s: ['shime', 0.45], k: ['ka', 0.8],
  C: ['kon', 1], c: ['chiki', 0.8], h: ['chiki', 0.45], W: ['wasshoi', 1], O: ['sore', 1], F: ['frog0', 1], f: ['frog2', 0.8], r: ['suzu', 0.6],
};
const HIT = {
  odaiko: I.odaiko, shime: I.shime, ka: I.ka, kon: () => I.kane(true), chiki: () => I.kane(false),
  kagura: () => I.kagura(), shizuku: () => I.shizuku(),
  pon: I.pon, kon_w: I.mokugyo(980), kon_w2: I.mokugyo(730), shaka: I.shaka, awa: () => I.shizuku(),
  wasshoi: () => I.shout('wasshoi'), sore: () => I.shout('sore'),
  frog0: () => I.croak(620, 7, 40, 5), frog2: () => I.croak(930, 5, 36, 6), suzu: () => I.suzu(95, 0.3),
};
// 楽器ごとの音量(そろえる基準 dB)と定位・残響
export const PARTS = {
  odaiko: { db: -12, pan: 0, rev: 0.15 }, shime: { db: -19, pan: 0.2, rev: 0.12 }, ka: { db: -23, pan: -0.2, rev: 0.15 },
  kon: { db: -23, pan: 0.3, rev: 0.2 }, chiki: { db: -26, pan: 0.3, rev: 0.15 }, wasshoi: { db: -15, pan: 0, rev: 0.25 }, sore: { db: -16, pan: -0.1, rev: 0.25 },
  frog0: { db: -18, pan: -0.45, rev: 0.2 }, frog2: { db: -21, pan: 0.45, rev: 0.2 }, suzu: { db: -27, pan: 0.4, rev: 0.4 },
  fue: { db: -18, pan: -0.15, rev: 0.35, gate: 0.95 }, shamisen: { db: -18, pan: 0.25, rev: 0.18 }, koto: { db: -20, pan: -0.3, rev: 0.35 },
  pad: { db: -27, pan: 0, rev: 0.4 }, yobue: { db: -17, pan: -0.2, rev: 0.6, gate: 0.95 },
  pon: { db: -20, pan: -0.1, rev: 0.12 }, kon_w: { db: -25, pan: 0.3, rev: 0.2 }, kon_w2: { db: -26, pan: -0.3, rev: 0.2 }, shaka: { db: -30, pan: 0.4, rev: 0.1 }, awa: { db: -27, pan: 0.35, rev: 0.4 },
  mokkin: { db: -19, pan: 0.15, rev: 0.25 }, takebue: { db: -20, pan: -0.2, rev: 0.3, gate: 0.95 },
  kagura: { db: -27, pan: 0.35, rev: 0.35 }, shizuku: { db: -24, pan: -0.35, rev: 0.4 }, bell: { db: -24, pan: 0.35, rev: 0.5 },
};
const TONE = { fue: I.fue, yobue: I.yobue, shamisen: I.shamisen, koto: I.koto, pad: I.pad, bell: I.suzu, mokkin: I.mokkin, takebue: I.takebue };

const cache = new Map();
export function noteKey(inst, m, dur) { return `${inst}:${m}:${TONE[inst] ? Math.round(dur * 20) / 20 : 0}`; }
export function renderNote(inst, m, dur) {
  return level(TONE[inst] ? TONE[inst](m, Math.round(dur * 20) / 20) : HIT[inst](), PARTS[inst].db);
}
export function putNote(key, data) { if (!cache.has(key)) cache.set(key, data); }
export function noteBuffer(inst, m, dur) {
  const key = noteKey(inst, m, dur);
  let b = cache.get(key);
  if (!b) { b = renderNote(inst, m, dur); cache.set(key, b); }
  return b;
}

const rep = (s, n) => Array(n).fill(s).join(' | ');

// ---- 縁日(宵の口〜蓮の池) 民謡・陽の音階 ----
const enA = 'D5:1 E5:.5 G5:.5 A5:1.5 G5:.5 | B5:1 A5:.5 G5:.5 E5:2 | D5:.5 E5:.5 G5:1 E5:1 D5:1 | B4:1 D5:1 E5:2';
const enB = 'G5:.5 A5:.5 B5:1 D6:1.5 B5:.5 | A5:1 G5:.5 A5:.5 B5:2 | A5:.5 G5:.5 E5:1 G5:1 A5:1 | G5:3 -:1';
const riff1 = 'G3:.75 D4:.25 G4:.5 D4:.5 E4:.75 D4:.25 B3:.5 D4:.5';
const riff2 = 'E3:.75 B3:.25 E4:.5 B3:.5 D4:.75 E4:.25 G4:.5 D4:.5';
const riff = `${riff1} ${riff2} ${riff1} A3:.75 E4:.25 A4:.5 E4:.5 D4:1 -:1`;
const ennichi = {
  gain: 1.2,
  bpm: 86, bars: 16, swing: 0.08,
  parts: [
    { inst: 'shamisen', notes: rep(riff, 4) },
    { inst: 'fue', notes: `-:16 | ${enA} | ${enB} | -:16` },
    { inst: 'koto', notes: `-:48 | -:.5 G5:.5 B5:.5 D6:.5 B5:2 | -:.5 E5:.5 G5:.5 B5:.5 A5:2 | -:.5 D5:.5 G5:.5 A5:.5 B5:1 D6:1 | E6:.5 D6:.5 B5:1 G5+D5:2` },
    { drum: rep('d.......s.......|d.....s.s...k...', 8) },
    { drum: rep('....h.......h...|....h.......C...', 8), vol: 0.6 },
  ],
};
// ---- 水鏡 都節の音階。静かに ----
const mizukagami = {
  gain: 3,
  bpm: 63, bars: 12,
  parts: [
    { inst: 'pad', notes: 'D3+A3:8 Bb2+F3:8 G2+D3:8 A2+Eb3:8 D3+A3:8 A2+D3:8' },
    { inst: 'koto', notes: rep('D4:.5 A4:.5 Bb4:.5 D5:.5 A4:2 | G4:.5 Bb4:.5 D5:.5 Eb5:.5 D5:2 | Bb3:.5 D4:.5 G4:.5 A4:.5 Bb4:1 A4:1 | A3:.5 D4:.5 Eb4:.5 A4:.5 D4:2', 3), vol: 0.85 },
    { inst: 'fue', notes: '-:16 | A5:3 Bb5:.5 A5:.5 | G5:4 | -:2 D5:1 Eb5:1 | G5:1 Eb5:.5 D5:2.5 | -:16', vol: 0.75 },
    { inst: 'bell', notes: '-:6 D6:2 -:8 A6:2 -:10 Eb6:2 -:6 D6:6 -:6', vol: 0.8 },
  ],
};
// ---- 花火 高まっていく ----
const haA = 'E5:.5 F#5:.5 A5:1 B5:1.5 A5:.5 | C#6:1 B5:.5 A5:.5 B5:2 | E6:1 C#6:.5 B5:.5 A5:1 B5:1 | C#6:.5 B5:.5 A5:.5 F#5:.5 E5:2';
const haB = 'A5:.5 B5:.5 C#6:.5 E6:.5 F#6:1.5 E6:.5 | C#6:1 E6:.5 C#6:.5 B5:2 | A5:.5 B5:.5 C#6:1 B5:.5 A5:.5 F#5:1 | A5:1 B5:1 E6:2';
const haR = 'E3:.5 B3:.5 E4:.25 E4:.25 B3:.5 F#4:.5 E4:.5 B3:.5 E4:.5';
const hanabi = {
  gain: -1.3,
  bpm: 108, bars: 16,
  parts: [
    { inst: 'shamisen', notes: rep(haR, 16).replace(/\|/g, ''), vol: 0.9 },
    { inst: 'fue', notes: `${haA} | -:16 | ${haB} | ${haA}` , vol: 0.9 },
    { inst: 'koto', notes: `-:16 | ${haA} | -:32`, vol: 0.8 },
    { inst: 'pad', notes: 'E3+B3:16 A2+E3:16 F#3+C#4:16 E3+B3:16', vol: 0.8 },
    { drum: `${rep('D.....d.D...S...', 7)}|D..dD..dD.ddDddd|${rep('D..sS.d.D..sS.s.', 7)}|D.ddD.ddDdddDDDD` },
    { drum: rep('c.h.c.h.c.h.C...', 16), vol: 0.55 },
  ],
};
// ---- かに神輿 祭り囃子。1 小節 = わっしょい 1 回(長さは core の tuning に合わせる) ----
const miA = 'D6:.75 E6:.25 D6:.5 B5:.5 A5:.5 B5:.5 D6:1 | E6:.5 G6:.5 E6:.5 D6:.5 E6:1.5 -:.5 | D6:.75 B5:.25 A5:.5 G5:.5 A5:.5 B5:.5 A5:.5 G5:.5 | E5:.5 G5:.5 A5:.5 B5:.5 A5:1 -:1';
const miB = 'G6:1 E6:.25 G6:.25 E6:.5 D6:.5 B5:.5 D6:1 | E6:.5 D6:.5 B5:.5 A5:.5 B5:1.5 -:.5 | A5:.25 B5:.25 D6:.5 A5:.25 B5:.25 D6:.5 E6:.5 G6:.5 E6:.5 D6:.5 | B5:.5 D6:.5 E6:.5 D6:.5 G5:1 -:1';
const mikoshi = {
  gain: -2,
  bpm: 240 / T.mikoshi.beat, bars: 8, sync: true,
  pickup: { drum: 'S.s', at: -0.75 },
  parts: [
    { inst: 'fue', notes: `${miA} | ${miB}`, vol: 0.85 },
    { drum: rep('D...D.d.D...D.d.|D..dD.d.D.ddD...', 4) },
    { drum: rep('..ssS.ss..ssS.sk', 8), vol: 0.85 },
    { drum: rep('C.cch.ccC.cch.cc', 8), vol: 0.9 },
    { drum: rep('W...............', 8) },
    { drum: rep('................|............O...', 4), vol: 0.75 },
    { inst: 'shamisen', notes: rep('G3:.5 G4:.5 D4:.5 G4:.5 E3:.5 E4:.5 B3:.5 D4:.5', 8).replace(/\|/g, ''), vol: 0.7 },
  ],
};
// ---- かえるの合唱 100 BPM。太鼓は拍ごと ----
const gassho = {
  gain: -0.3,
  bpm: 100, bars: 8, sync: true,
  parts: [
    { drum: rep('D...D...D...D...', 8) },
    { drum: rep('F...F...F...F...', 8), vol: 0.9 },
    { drum: rep('..f...f...f...f.|..f...f...f.f.f.', 4), vol: 0.7 },
    { drum: rep('..k...k...k...k.', 8), vol: 0.5 },
    { inst: 'shamisen', notes: rep('D4:.5 A4:.5 G4:.5 A4:.5 D4:.5 C5:.5 A4:.5 G4:.5 F4:.5 G4:.5 A4:.5 G4:.5 F4:.5 D4:.5 C4:.5 D4:.5', 4).replace(/\|/g, ''), vol: 0.8 },
    { inst: 'fue', notes: '-:16 | D5:1 F5:1 G5:1 A5:1 | C6:1.5 A5:.5 G5:2 | A5:.5 G5:.5 F5:1 G5:.5 F5:.5 D5:1 | F5:1 G5:1 D5:2', vol: 0.75 },
  ],
};
// ---- なまずの夕立 速く、暗く ----
const yudachi = {
  gain: -2.3,
  bpm: 132, bars: 8,
  parts: [
    { inst: 'shamisen', notes: rep('D3:.25 D3:.25 A3:.5 Bb3:.5 A3:.5 D4:.5 A3:.5 G3:.5 Eb3:.5', 8).replace(/\|/g, '') },
    { inst: 'fue', notes: '-:8 | A5:1.5 Bb5:.5 A5:1 G5:1 | Eb5:.5 G5:.5 A5:3 | D6:1.5 Eb6:.5 D6:1 Bb5:1 | A5:.5 G5:.5 A5:3 | -:8', vol: 0.8 },
    { inst: 'pad', notes: 'D3+A3:8 Eb3+Bb3:8 D3+A3:8 G2+D3:8', vol: 0.9 },
    { drum: rep('D..dD.d.D..dD.dd|D..dD.d.DddDd.D.', 4), vol: 0.9 },
    { drum: rep('s.ssS.sss.ssS.ss', 8), vol: 0.55 },
  ],
};
// ---- かめの昼寝 のんびり ----
const hirune = {
  gain: 1,
  bpm: 60, bars: 8, swing: 0.16,
  parts: [
    { inst: 'koto', notes: rep('G3:1 D4:.5 E4:.5 G4:1 D4:1 | C3:1 G3:.5 A3:.5 E4:1 A3:1', 4) },
    { inst: 'fue', notes: 'D5:3 E5:1 | G5:2 E5:2 | D5:1 E5:1 D5:1 B4:1 | A4:4 | B4:2 D5:2 | E5:1.5 G5:.5 E5:2 | D5:2 B4:1 A4:1 | G4:4', vol: 0.7 },
    { drum: rep('k...............|........k.......', 4), vol: 0.6 },
    { inst: 'bell', notes: '-:14 G6:2 -:14 D6:2', vol: 0.7 },
  ],
};
// ---- 結果・タイトル 縁日の節をゆっくり ----
const result = {
  gain: 1.2,
  bpm: 72, bars: 8,
  parts: [
    { inst: 'koto', notes: 'G3:.5 D4:.5 G4:.5 B4:.5 D4:2 | E3:.5 B3:.5 E4:.5 G4:.5 B3:2 | C3:.5 G3:.5 C4:.5 E4:.5 G3:2 | D3:.5 A3:.5 D4:.5 E4:.5 A3:2 | G3:.5 D4:.5 G4:.5 B4:.5 D4:2 | E3:.5 B3:.5 E4:.5 G4:.5 B3:2 | C3:.5 G3:.5 C4:.5 E4:.5 D4:2 | G3:.5 B3:.5 D4:.5 G4:.5 G3+D4:2' },
    { inst: 'fue', notes: `${enA} | ${enB}`, vol: 0.75 },
    { inst: 'pad', notes: 'G3+D4:8 E3+B3:8 G3+D4:8 C3+G3:4 G3+D4:4', vol: 0.6 },
  ],
};
// ---- 満月のポイ 上に重ねるきらきら ----
const moon = {
  bpm: 100, bars: 4, overlay: true,
  parts: [
    { inst: 'bell', notes: rep('D6:.5 G6:.5 A6:.5 B6:.5 D7:.5 B6:.5 A6:.5 G6:.5 E6:.5 A6:.5 B6:.5 D7:.5 E7:.5 D7:.5 B6:.5 A6:.5', 2).replace(/\|/g, ''), vol: 0.8 },
    { inst: 'koto', notes: 'G4+D5:4 E4+B4:4 G4+D5:4 A4+E5:4', vol: 0.8 },
    { drum: rep('r...r...r...r.r.', 4), vol: 0.7 },
  ],
};

export const TRACKS = { ennichi, mizukagami, hanabi, mikoshi, gassho, yudachi, hirune, result, moon, ...HIRU_TRACKS, ...YATAI_TRACKS };
export const SCENE_MUSIC = {
  ...HIRU_SCENES,
  yatai: 'yatai0',
  title: 'result', yoi: 'ennichi', hitomoshi: 'ennichi', koji: 'ennichi', kaze: 'ennichi', chozu: 'ennichi', hasu: 'ennichi',
  mizukagami: 'mizukagami', hanabi: 'hanabi', mikoshi: 'mikoshi', namazu: 'yudachi', kame: 'hirune', kaeru: 'gassho', result: 'result', hachi: null,
};

// 楽譜を「拍の位置・楽器・音程・長さ・音量」の並びにする
// 縁日ごとの色。楽器か音階を少し変えるだけ(拍と長さは同じ)
//  宵宮: 神楽鈴が入る / 川床: 三味線が箏になり、しずくが入る / 夜行: 都節に寄せ、笛は逆さの笛
export const VENUE_COLOR = {
  yoimiya: { add: { inst: 'kagura', every: 2, at: 0, g: 0.8 } },
  kawadoko: { swap: { shamisen: 'koto' }, add: { inst: 'shizuku', every: 4, at: 2.5, g: 1 } },
  yako: { swap: { fue: 'yobue' }, flat: [4, 11] },
};
const compiled = new Map();
export function compile(id, set = 'natsu') {
  const color = TRACKS[id].overlay ? null : VENUE_COLOR[set];
  const key = color ? `${id}@${set}` : id;
  if (compiled.has(key)) return compiled.get(key);
  const t = TRACKS[id], beats = t.bars * 4, spb = 60 / t.bpm, ev = [], pickup = [];
  const drumLine = (str, offset, vol, into) => {
    [...str.replace(/[|\s]/g, '')].forEach((ch, i) => {
      const d = DRUMS[ch];
      if (d) into.push({ b: offset + i / 4, inst: d[0], m: 0, d: 0, g: d[1] * vol });
    });
  };
  for (const p of t.parts) {
    const vol = p.vol ?? 1;
    if (p.drum) { drumLine(p.drum, 0, vol, ev); continue; }
    for (const n of parse(p.notes).notes) {
      if (n.b >= beats) continue;
      for (const m of n.n) ev.push({ b: n.b, inst: p.inst, m: m + (t.tr || 0), d: n.d * spb * (PARTS[p.inst].gate || 1), g: vol * (n.b % 1 ? 0.85 : 1) });
    }
  }
  if (t.swing) for (const e of ev) if (Math.abs((e.b % 1) - 0.5) < 1e-6) e.b += t.swing;
  if (t.pickup) drumLine(t.pickup.drum, t.pickup.at, 1, pickup);
  if (color) {
    for (const e of ev) {
      if (!e.m) continue;
      if (color.flat?.includes(e.m % 12)) e.m -= 1;
      const to = color.swap?.[e.inst];
      if (to) e.inst = to;
    }
    const a = color.add;
    if (a) for (let b = a.at; b < beats; b += a.every) ev.push({ b, inst: a.inst, m: 0, d: 0, g: a.g });
  }
  ev.sort((a, b) => a.b - b.b);
  const c = { id, bpm: t.bpm, beats, spb, events: ev, pickup, sync: !!t.sync, overlay: !!t.overlay, gain: Math.pow(10, (t.gain || 0) / 20) };
  compiled.set(key, c);
  return c;
}
