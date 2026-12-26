// ゲームの出来事(js/core の events)→ 鳴らす音。audio.handle(event) がこの表を引く。
// a は audio の口。pan は水槽の x(-4〜4)から決める
const pan = (e) => Math.max(-0.8, Math.min(0.8, (e.x || 0) / 4.5));
// すくった生き物の重さ(species.js の weight と同じ値)
export const WEIGHT = {
  wakin: .32, medaka: .07, demekin: .48, ryukin: .50, shubunkin: .45, ranchu: .72, chobi: .52, tosakin: .58, tsuki: .48,
  kani: .28, namazu: .74, kame: .78, kaeru: .55, haze: .30, dojo: .26, upa: .36, zari: .42, otama: .07, fuku: .92,
};
const STEPS = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24];              // 陽の音階を上がっていく
export const comboRate = (n) => Math.pow(2, STEPS[Math.max(0, Math.min(STEPS.length - 1, n))] / 12);
export const weightRate = (w) => Math.max(0.7, Math.min(1.2, 1.22 - w * 0.55));

export const EVENT_SOUNDS = {
  splash: (a, e) => a.play('poi_in', { pan: pan(e) }),
  cancel: (a, e) => { a.play('poi_out', { pan: pan(e) }); a.play('drip', { pan: pan(e), delay: 0.25 }); },
  scoop: (a, e) => {
    a.water(0);
    a.play('scoop', { pan: pan(e), vol: e.moon ? 0.9 : 1 });
    a.play('drip', { pan: pan(e), delay: 0.38 }); a.play('drip', { pan: pan(e), delay: 0.62, vol: 0.6 });
    if (e.onBeat) a.play('don', { vol: 0.8 });
  },
  catch: (a, e) => {
    const list = e.creatures || [];
    const w = list.reduce((s, c) => s + (WEIGHT[c.kind] || 0.3), 0), top = list.reduce((s, c) => Math.max(s, WEIGHT[c.kind] || 0.3), 0);
    a.play('plop', { pan: pan(e), rate: weightRate(top), delay: 0.12 });
    if (w >= 0.7) a.play('heavy', { pan: pan(e), rate: weightRate(top) + 0.1, vol: Math.min(1, w * 0.8), delay: 0.04 });
    a.combo += 1;
    a.play('chime', { rate: comboRate(a.combo - 1), delay: 0.18, jitter: false });
    for (let i = 1; i < Math.min(5, list.length); i++) a.play('chime', { rate: comboRate(a.combo - 1 + i), delay: 0.18 + i * 0.07, vol: 0.7, jitter: false });
    if (e.bonus > 0 || list.length >= 3) a.play('big_catch', { delay: 0.45 });
    if (list.some((c) => c.kind === 'fuku')) a.play('fuku', { delay: 0.3 });
  },
  coin: (a, e) => a.play(e.n >= 5 ? 'coins' : 'coin', { pan: pan(e), delay: 0.3 }),
  miss: (a, e) => { a.combo = 0; a.play('miss', { pan: pan(e), delay: 0.1 }); },
  near_miss: (a, e) => a.play('near_miss', { pan: pan(e), delay: 0.22 }),
  tear: (a, e) => { a.combo = 0; a.water(0); a.play('tear', { pan: pan(e) }); a.play('plop', { pan: pan(e), rate: 0.9, delay: 0.22, vol: 0.7 }); },
  paper: (a) => a.play('paper', { delay: 0.5 }),
  lantern: (a, e) => { a.duck(0.45, 1.0); a.play('lantern', { pan: pan(e), rate: 1 + 0.06 * ((e.n || 1) - 1), jitter: false }); },
  moon: (a, e) => { a.duck(0.5, 0.9); a.play('moon', { rate: comboRate((e.n || 1) - 1), jitter: false }); },
  moon_full: (a) => { a.duck(0.3, 1.8); a.play('moon_full'); a.overlay('moon'); },
  moon_end: (a) => { a.overlay(null); a.play('moon_end'); },
  sawagi_start: (a, e) => {
    a.duck(0.4, 0.8);
    a.play(e.kind === 'namazu' ? 'thunder' : e.kind === 'kame' ? 'hirune' : 'gassho');
    a.music(e.kind); a.ambience(e.kind);
  },
  sawagi_end: (a) => { a.play('sawagi_end'); a.resumeScene(); },
  beat: (a, e) => a.syncBeat(e),
  mikoshi_start: (a) => { a.play('mikoshi_start', { vol: 0.8 }); a.music('mikoshi'); a.ambience('mikoshi'); },
  mikoshi_end: (a) => { a.play('mikoshi_end'); a.resumeScene(); },
  kogani: (a, e) => { a.play('kogani', { pan: pan(e) }); a.play('plop', { pan: pan(e), vol: 0.5, rate: 1.25 }); },
  nushi_appear: (a) => { a.duck(0.3, 3); a.play('nushi_appear'); },
  nushi_hit: (a, e) => a.play('nushi_hit', { pan: pan(e), rate: 0.9 + 0.035 * (e.hits || 0) }),
  nushi_up: (a) => { a.duck(0.2, 3.8); a.play('nushi_up'); },
  firework: (a, e) => {                                              // 出来事は開いた瞬間
    a.play('fw_burst', { pan: pan(e) });
    a.play('fw_crackle', { pan: pan(e), delay: 0.45 });
    a.play('fw_launch', { pan: -pan(e), delay: 2.6, vol: 0.7 });
  },
  scene_warn: (a) => { a.play('warn'); a.play('warn', { delay: 0.55, vol: 0.8 }); a.play('warn', { delay: 1.0 }); a.play('furin', { delay: 0.2 }); },
  scene_change: (a, e) => { a.setScene(e.id); if (e.index > 0) a.play('scene'); if (e.id === 'hanabi') a.play('fw_launch', { delay: 0.4 }); },
  special: (a, e) => a.play(e.kind === 'fuku' ? 'fuku' : 'special'),
  omake: (a) => a.play('omake'),
  rival_catch: (a, e) => a.play('rival_catch', { pan: pan(e) }),
  rival_tear: (a, e) => a.play('rival_tear', { pan: pan(e) }),
  night_end: (a) => { a.overlay(null); a.water(0); a.play('night_end'); a.music('result'); a.ambience('result'); },
};
