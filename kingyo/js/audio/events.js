// ゲームの出来事(js/core の events)→ 鳴らす音。audio.handle(event) がこの表を引く。
// a は audio の口。pan は水槽の x(-4〜4)から決める
const pan = (e) => Math.max(-0.8, Math.min(0.8, (e.x || 0) / 4.5));
// すくった生き物の重さ(species.js の weight と同じ値)
export const WEIGHT = {
  wakin: .32, medaka: .07, demekin: .48, ryukin: .50, shubunkin: .45, ranchu: .72, chobi: .52, tosakin: .58, tsuki: .48,
  kani: .28, namazu: .74, kame: .78, kaeru: .55, haze: .30, dojo: .26, upa: .36, zari: .42, otama: .07, fuku: .92,
  hinata: .48, tancho: .50, seibun: .46, pinpon: .55, ahiru: .92,
  hakuko: .55, ayu: .34, ebi: .24, hone: .40, onibi: .07,
};
const STEPS = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24];              // 陽の音階を上がっていく
export const comboRate = (n) => Math.pow(2, STEPS[Math.max(0, Math.min(STEPS.length - 1, n))] / 12);
export const weightRate = (w) => Math.max(0.7, Math.min(1.2, 1.22 - w * 0.55));

const SFX_PAPER = { nami: 'paper_nami', atsu: 'paper_atsu', usu: 'paper_usu' };

export const EVENT_SOUNDS = {
  splash: (a, e) => { a.play('poi_in', { pan: pan(e) }); a.flavor(0.8, 0.03, pan(e)); },
  cancel: (a, e) => { a.play('poi_out', { pan: pan(e) }); a.play('drip', { pan: pan(e), delay: 0.25 }); },
  scoop: (a, e) => {
    a.water(0);
    a.play('scoop', { pan: pan(e), vol: e.moon ? 0.9 : 1 });
    a.play('drip', { pan: pan(e), delay: 0.38 }); a.play('drip', { pan: pan(e), delay: 0.62, vol: 0.6 });
    if (e.onBeat) a.play('don', { vol: 0.8 });
    a.flavor(1, 0.06, pan(e));
  },
  catch: (a, e) => {
    const list = e.creatures || [];
    const w = list.reduce((s, c) => s + (WEIGHT[c.kind] || 0.3), 0), top = list.reduce((s, c) => Math.max(s, WEIGHT[c.kind] || 0.3), 0);
    a.play('plop', { pan: pan(e), rate: weightRate(top), delay: 0.12 });
    if (w >= 0.7) a.play('heavy', { pan: pan(e), rate: weightRate(top) + 0.1, vol: Math.min(1, w * 0.8), delay: 0.04 });
    a.combo += 1;
    // まとめた数と後ろ寄せの連で、銭の音が上がり、飾りがふえる(字の代わり)
    const tier = Math.max(0, (e.count || list.length || 1) - 1) + (e.ushiroChain || 0);
    a.coinTier = Math.min(6, tier);
    if (tier >= 1) a.play('kazari1', { rate: comboRate(Math.min(5, tier - 1)), delay: 0.34, jitter: false });
    if (tier >= 3) a.play('kazari2', { rate: comboRate(Math.min(3, tier - 3)), delay: 0.5, jitter: false });
    if (e.rainbow) a.play('niji_full', { delay: 0.4 });                          // 虹が 5 つ満ちた
    if (e.hanabi) a.play('kazari2', { delay: 0.55, rate: 1.19, jitter: false });   // 花火玉のあいだは銭 2 倍
    if (list.some((c) => c.kind === 'ahiru')) a.play('ahiru', { pan: pan(e), delay: 0.2 });
    a.play('chime', { rate: comboRate(a.combo - 1), delay: 0.18, jitter: false });
    for (let i = 1; i < Math.min(5, list.length); i++) a.play('chime', { rate: comboRate(a.combo - 1 + i), delay: 0.18 + i * 0.07, vol: 0.7, jitter: false });
    if (tier >= 5 || e.bonus >= 3) a.play('big_catch', { delay: 0.62, vol: 0.85 });
    if (e.ushiro) a.play('sui', { pan: pan(e), delay: 0.05 });
    if (e.doubled) { a.play('coin', { delay: 0.5 }); a.play('coin', { delay: 0.62, rate: 1.12 }); }
    if (list.some((c) => c.kind === 'onibi')) a.play('onibi', { pan: pan(e), delay: 0.1 });
    if (list.some((c) => c.kind === 'hone')) a.play('hone', { pan: pan(e), delay: 0.14 });
    if (list.some((c) => c.kind === 'hakuko')) a.play('kitsune', { delay: 0.25 });
    if (list.some((c) => c.kind === 'fuku')) a.play('fuku', { delay: 0.3 });
  },
  coin: (a, e) => { a.play(e.n >= 5 ? 'coins' : 'coin', { pan: pan(e), delay: 0.3, rate: 2 ** (a.coinTier * 1.5 / 12) }); a.coinTier = 0; },
  miss: (a, e) => { a.combo = 0; a.play('miss', { pan: pan(e), delay: 0.1 }); },
  near_miss: (a, e) => a.play('near_miss', { pan: pan(e), delay: a.tornAt === (e.t ?? -2) ? 0.95 : 0.22 }),   // 破れた時は音のあとに
  tear: (a, e) => {                                                  // ぴり…ぺしょ → 魚の ぽちゃん → しずく
    a.combo = 0; a.water(0);
    const load = e.lost ? e.lost.reduce((s, c) => s + (WEIGHT[c.kind] || 0.3), 0) : (e.load || 0);
    const size = load < 0.45 ? 's' : load < 0.85 ? 'm' : 'l';
    const fall = { s: 0.42, m: 0.52, l: 0.64 }[size];
    a.tornAt = e.t ?? -1;
    a.play('tear_' + size, { pan: pan(e), rate: Math.max(0.88, Math.min(1.08, 1.06 - load * 0.08)) });
    if (!e.lost || e.lost.length) a.play('plop', { pan: pan(e), rate: weightRate(load) * 0.9, delay: fall, vol: 0.75 });   // 乗っていた物がある時だけ
    a.play('drip', { pan: pan(e), delay: fall + 0.3, vol: 0.7, rate: 0.85 });
    a.play('drip', { pan: pan(e), delay: fall + 0.62, vol: 0.45, rate: 0.95 });
  },
  paper: (a, e) => a.play('paper', { delay: a.tornAt === (e.t ?? -2) || a.spentAt === (e.t ?? -2) ? 1.5 : 0.5 }),                 // 破れた直後に乾いた音を重ねない
  flee: (a, e) => a.flee(e),
  lantern: (a, e) => {
    a.duck(0.45, 1.0);
    const n = Math.max(1, Math.min(5, e.n || 1));
    if (!a.day()) return a.play('lantern', { pan: pan(e), rate: 1 + 0.06 * (n - 1), jitter: false });
    a.play('furin_note', { pan: pan(e), rate: 2 ** ([0, 4, 7, 9, 12][n - 1] / 12), jitter: false });    // 昼は風鈴
    if (n >= 5) a.play('furin_chord', { delay: 0.55 });
  },
  moon: (a, e) => { a.duck(0.5, 0.9); a.play(a.day() ? 'sun' : 'moon', { rate: comboRate((e.n || 1) - 1), jitter: false }); },
  moon_full: (a) => { a.cancelWarn(); a.duck(0.3, 1.8); a.play(a.day() ? 'hizakari' : 'moon_full'); a.overlay(a.day() ? 'hizakari' : 'moon'); },
  moon_end: (a) => { a.overlay(null); a.play('moon_end'); },
  sawagi_start: (a, e) => {
    a.cancelWarn();
    a.duck(0.4, 0.8);
    a.play(e.kind === 'namazu' ? 'thunder' : e.kind === 'kame' ? 'hirune' : 'gassho');
    a.music(e.kind); a.ambience(e.kind);
  },
  sawagi_end: (a) => { a.play('sawagi_end'); a.resumeScene(); },
  beat: (a, e) => { a.syncBeat(e); if (e.last) a.play('mikoshi_last'); },
  mikoshi_start: (a) => { a.cancelWarn(); a.play('mikoshi_start', { vol: 0.8 }); a.music('mikoshi'); a.ambience('mikoshi'); },
  mikoshi_end: (a) => { a.play('mikoshi_end'); a.resumeScene(); },
  kogani: (a, e) => {
    const k = Math.min(3, Math.ceil((e.n || 1) / 3));                 // 数が多いほど、にぎやかに
    for (let i = 0; i < k; i++) a.play('kogani', { pan: pan(e) + (i - 1) * 0.3, delay: i * 0.07 });
    a.play('plop', { pan: pan(e), vol: 0.5, rate: 1.25 });
  },
  nushi_appear: (a, e) => { a.duck(0.3, 3.5); if (a.day() || e.variant === 'sora' || e.variant === 'kujira') a.play('kujira'); else a.play('nushi_appear'); },
  nushi_hit: (a, e) => {                                             // 当てるほど高まる。自分は鉦と鈴、客はくぐもった太鼓
    const hits = e.hits || 1, you = e.by === 'you', left = e.left ?? (e.need || 8) - hits;
    a.duck(0.5, 0.9);
    if (a.day()) a.play('kujira_chirp', { pan: pan(e), delay: 0.2 });
    a.play('nushi_hit', { pan: pan(e), rate: 0.9 + 0.035 * hits, vol: you ? 1 : 0.55 });
    a.play(you ? 'nushi_you' : 'nushi_other', { pan: pan(e), delay: 0.05 });
    a.play('nushi_rise', { rate: comboRate(hits - 1), delay: 0.18, vol: 0.6 + 0.06 * hits, jitter: false });
    if (left > 0 && left <= 2) a.play('nushi_roll', { delay: 0.35, vol: left === 1 ? 1 : 0.7 });
  },
  nushi_up: (a) => { a.duck(0.2, 3.8); a.play('nushi_up'); if (a.day()) a.play('kujira', { delay: 0.8 }); },
  firework: (a, e) => {                                              // 出来事は開いた瞬間
    if (a.day()) return a.play('mizufusen', { pan: pan(e) });          // 昼は水風船
    a.play('fw_burst', { pan: pan(e) });
    a.play('fw_crackle', { pan: pan(e), delay: 0.45 });
    a.play('fw_launch', { pan: -pan(e), delay: 2.6, vol: 0.7 });
  },
  // 場が替わる合図: venue_warn(5..1 秒前)→ venue_turn → scene_change。scene_warn は同時に出るので鳴らさない
  venue_warn: (a, e) => a.warn(e.left),
  scene_warn: () => {},
  venue_turn: (a, e) => a.turn(e.next?.id ?? e.next),
  scene_change: (a, e) => {
    const turned = a.turned();                                       // 合図を鳴らしたあとは、重ねて鳴らさない
    a.setScene(e.id);
    if (e.index > 0 && !turned) a.turn(e.id);
    if (e.id === 'hanabi' && !a.day()) a.play('fw_launch', { delay: turned ? 0.6 : 1.8 });
  },
  ride: (a, e) => a.ride(e),
  special: (a, e) => a.play(e.kind === 'fuku' ? 'fuku' : e.kind === 'ahiru' ? 'ahiru' : 'special'),
  omake: (a) => a.play('omake'),
  item_start: (a, e) => {                                            // 仕掛けを使う
    a.duck(0.55, 0.9);
    if (e.id === 'hanabi' && a.day()) { a.play('mizufusen', { pan: pan(e) }); a.play('mizufusen', { pan: -pan(e), delay: 0.18 }); return; }
    a.play('item_' + e.id, { pan: pan(e) });
  },
  item_end: (a, e) => { if (e.id === 'dekapoi') a.play('heavy', { pan: pan(e), delay: 0.05 }); },
  pay: (a, e) => { a.play('coin', { vol: 0.55, rate: 0.9 }); a.play(SFX_PAPER[e.paper] || 'paper_nami', { delay: 0.1, vol: 0.6 }); },   // 新しい紙を使いはじめる
  paper_spent: (a, e) => { a.water(0); a.spentAt = e.t ?? -1; a.play('spent', { pan: pan(e), delay: 1.0 }); },   // 獲物が桶に入ったあと
  paper_open: (a) => { a.play('paper_atsu'); a.play('paper_usu', { delay: 0.3 }); },
  paper_change: (a, e) => a.play(SFX_PAPER[e.id] || 'paper_nami', { vol: e.reason === 'coins' ? 0.6 : 1 }),
  odai_new: (a) => a.play('odai_new', { delay: 0.4 }),
  odai_done: (a) => { a.duck(0.6, 0.5); a.play('hanko', { delay: 0.55 }); a.play('coins', { delay: 0.8, vol: 0.7 }); },
  hint: (a) => a.play('hint'),
  rival_catch: (a, e) => a.play('rival_catch', { pan: pan(e) }),
  rival_tear: (a, e) => a.play('rival_tear', { pan: pan(e) }),
  night_end: (a, e) => {
    a.cancelWarn();
    a.overlay(null); a.water(0); a.play('night_end'); a.music('result'); a.ambience('result');
    const born = e.result?.born;                                     // 寝床で子が生まれた
    if (born) { a.play('birth', { delay: 2.8 }); if (born.first) a.play('pattern', { delay: 4.4 }); }
    if (e.result?.odaiBonus > 0) { a.play('banzuke', { delay: 1.6 }); a.play('coins', { delay: 2.3 }); }
  },
};
