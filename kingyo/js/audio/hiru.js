// 昼の縁日「夏休みの昼さがり」: 8 場の曲。同じ節を、楽器と打ち物を少しずつ変えて鳴らす。夕焼けだけ別の曲
const rep = (s, n) => Array(n).fill(s).join(' | ');
// 長調の五音(ハ)。8 小節
const A = 'E5:.5 G5:.5 A5:1 G5:.5 E5:.5 D5:1 | C5:.5 D5:.5 E5:.5 G5:.5 E5:2 | A5:.5 C6:.5 A5:.5 G5:.5 E5:1 G5:1 | D5:.5 E5:.5 D5:.5 C5:.5 D5:2';
const B = 'G5:1 A5:.5 C6:.5 D6:1 C6:1 | A5:.5 G5:.5 A5:.5 C6:.5 G5:2 | E5:.5 G5:.5 A5:1 C6:.5 A5:.5 G5:1 | E5:.5 D5:.5 E5:.5 G5:.5 C5:2';
const BASS = 'C3:1 G3:.5 G3:.5 E3:1 G3:1 | A2:1 E3:.5 E3:.5 C3:1 E3:1 | F3:1 C4:.5 C4:.5 A3:1 C4:1 | G3:1 D4:.5 D4:.5 B3:1 D4:1';
const COMP = '-:.5 E4+G4:.5 -:.5 E4+G4:.5 -:.5 E4+G4:.5 -:.5 E4+G4:.5';
const PON = 'p.......p...p...', KON = '....n.......n..m', SHA = '..x...x...x...x.';

function day({ bpm = 94, lead = 'mokkin', second = 'takebue', tr = 0, comp = 'mokkin', perc = [PON, KON], extra = [], gain = 2.5, order = [A, B] }) {
  return {
    gain, bpm, bars: 8, swing: 0.09, tr,
    parts: [
      { inst: lead, notes: order[0] + ' | -:16', vol: 0.95 },
      { inst: second, notes: '-:16 | ' + order[1], vol: 0.85 },
      { inst: comp, notes: rep(COMP, 8), vol: 0.35 },
      { inst: 'koto', notes: BASS + ' | ' + BASS, vol: 0.7 },
      ...perc.map((p) => ({ drum: rep(p, 8), vol: 0.65 })),
      ...extra,
    ],
  };
}
export const HIRU_TRACKS = {
  hiru_asagao: day({ bpm: 90, perc: [PON, KON] }),                                   // やさしい始まり
  hiru_ramune: day({ gain: 3.6, bpm: 96, tr: 2, lead: 'mokkin', second: 'mokkin', perc: [KON, SHA], extra: [{ drum: rep('..............q.|......q.........', 4), vol: 0.8 }] }),
  hiru_himawari: day({ bpm: 102, lead: 'takebue', second: 'mokkin', order: [B, A], perc: [PON, KON, SHA] }),
  hiru_kokage: day({ bpm: 82, tr: -3, lead: 'takebue', second: 'takebue', comp: 'koto', perc: [KON] }),
  hiru_suika: day({ bpm: 92, tr: -5, lead: 'mokkin', comp: 'shamisen', perc: [PON, 'm...n...m...n...'] }),
  hiru_somen: day({ bpm: 112, lead: 'mokkin', perc: [PON, SHA], extra: [{ inst: 'mokkin', notes: rep('C6:.25 D6:.25 E6:.25 G6:.25 -:3', 8), vol: 0.4 }] }),
  hiru_niji: day({ gain: 3.2, bpm: 100, tr: 4, second: 'mokkin', order: [A, B], perc: [PON, KON], extra: [{ inst: 'bell', notes: rep('C6:2 G6:2 E6:2 A6:2', 4), vol: 0.5 }] }),
  // 夕焼け: ゆっくり、短調寄り(ラの五音)
  hiru_yuyake: {
    gain: 3.8, bpm: 64, bars: 8,
    parts: [
      { inst: 'takebue', notes: 'E5:3 D5:1 | C5:2 A4:2 | D5:1.5 E5:.5 G5:2 | E5:4 | A5:3 G5:1 | E5:2 D5:1 C5:1 | D5:2 E5:1 G4:1 | A4:4', vol: 0.9 },
      { inst: 'mokkin', notes: rep('A3:.5 E4:.5 A4:.5 C5:.5 E4:2 | F3:.5 C4:.5 F4:.5 A4:.5 C4:2 | G3:.5 D4:.5 G4:.5 C5:.5 D4:2 | E3:.5 B3:.5 E4:.5 A4:.5 B3:2', 2), vol: 0.55 },
      { inst: 'pad', notes: 'A2+E3:8 F2+C3:4 E2+B2:4 A2+E3:8 G2+D3:4 A2+E3:4', vol: 0.7 },
    ],
  },
  // 日ざかり(満月と同じ働き)の重ね
  hizakari: {
    bpm: 100, bars: 4, overlay: true,
    parts: [
      { inst: 'mokkin', notes: rep('C6:.25 E6:.25 G6:.25 A6:.25 C7:.5 A6:.5 G6:.25 A6:.25 C7:.25 D7:.25 E7:1', 4), vol: 0.75 },
      { drum: rep('x.x.x.x.x.x.x.xx', 4), vol: 0.6 },
    ],
  },
};
export const HIRU_SCENES = Object.fromEntries(['asagao', 'ramune', 'himawari', 'kokage', 'suika', 'somen', 'niji', 'yuyake'].map((id) => [id, 'hiru_' + id]));
