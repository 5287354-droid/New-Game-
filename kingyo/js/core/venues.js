// 場所ごとの下地。mix: 魚の割合の目標(主役が 4〜6 割)、formKind: 隊列を組む主役、n: 目安の数、tsuki: 場にいる月の金魚
const STONES = [{ x: -2.2, z: -2.6, r: 0.9 }, { x: 2.3, z: 1.2, r: 0.8 }, { x: -0.4, z: 4.2, r: 0.6 }];
const LEAVES = [{ x: -2.3, z: -3.5, r: 1.25 }, { x: 2.1, z: -0.8, r: 1.35 }, { x: -1.9, z: 3.0, r: 1.15 }];
export const PLACES = {
  yoi: { id: 'yoi', name: '宵の口', mix: { wakin: 1 }, form: 'march', formKind: 'wakin', n: 10, school: 'medaka', tsuki: 1 },
  hitomoshi: { id: 'hitomoshi', name: '灯ともし', mix: { demekin: 58, wakin: 42 }, form: 'column', formKind: 'demekin', n: 11, tsuki: 0 },
  koji: { id: 'koji', name: '金魚小路', mix: { ryukin: 58, wakin: 42 }, form: 'ring', formKind: 'ryukin', n: 12, tsuki: 1 },
  kaze: { id: 'kaze', name: '風の場', mix: { shubunkin: 55, wakin: 45 }, form: 'stream', formKind: 'shubunkin', n: 11, school: 'medaka', tsuki: 0, flow: { x: -0.7, z: 0 } },
  chozu: { id: 'chozu', name: '石の手水鉢', mix: { ranchu: 30, zari: 27, wakin: 30, haze: 13 }, form: 'march', formKind: 'ranchu', n: 11, tsuki: 0, stones: STONES },
  hasu: { id: 'hasu', name: '蓮の池', mix: { ryukin: 30, demekin: 20, wakin: 50 }, form: 'march', formKind: 'ryukin', n: 11, school: 'medaka', tsuki: 1, leaves: LEAVES },
  mizukagami: { id: 'mizukagami', name: '水鏡', mix: { wakin: 60, demekin: 20, ryukin: 20 }, form: 'ring', formKind: 'tsuki', n: 7, tsuki: 4 },
  hanabi: { id: 'hanabi', name: '花火', mix: { wakin: 40, demekin: 18, ryukin: 18, shubunkin: 14, ranchu: 10 }, form: 'march', formKind: 'wakin', n: 12, school: 'medaka', tsuki: 1, firework: 5.5, nushi: true },
  // 昼の縁日(31 章)
  asagao: { id: 'asagao', name: '朝顔棚', mix: { wakin: 78, seibun: 22 }, form: 'march', formKind: 'wakin', n: 10, school: 'medaka', tsuki: 1 },
  ramune: { id: 'ramune', name: 'ラムネ水', mix: { seibun: 40, pinpon: 16, wakin: 44 }, form: 'column', formKind: 'seibun', n: 11, tsuki: 0 },
  himawari: { id: 'himawari', name: 'ひまわり小路', mix: { tancho: 45, ryukin: 13, wakin: 42 }, form: 'ring', formKind: 'tancho', n: 12, tsuki: 1 },
  kokage: { id: 'kokage', name: '木かげ', mix: { pinpon: 26, demekin: 20, wakin: 54 }, form: 'march', formKind: 'pinpon', n: 11, school: 'medaka', tsuki: 1, leaves: LEAVES },
  suika: { id: 'suika', name: '井戸水', mix: { ranchu: 30, zari: 24, wakin: 32, haze: 14 }, form: 'march', formKind: 'ranchu', n: 11, tsuki: 0,
    stones: [{ x: -1.6, z: -2.4, r: 0.85 }, { x: 1.5, z: 1.8, r: 0.85 }], drift: true },
  somen: { id: 'somen', name: '流しそうめん', mix: { seibun: 40, shubunkin: 18, wakin: 42 }, form: 'stream', formKind: 'seibun', n: 11, school: 'medaka', tsuki: 0, flow: { x: -0.9, z: 0 } },
  niji: { id: 'niji', name: '虹の水', mix: { wakin: 56, tancho: 24, seibun: 20 }, form: 'ring', formKind: 'hinata', n: 7, tsuki: 4 },
  yuyake: { id: 'yuyake', name: '夕焼け', mix: { wakin: 34, tancho: 18, seibun: 18, pinpon: 14, ranchu: 10, chobi: 6 }, form: 'march', formKind: 'wakin', n: 12, school: 'medaka', tsuki: 1, firework: 5.5, nushi: true },
};
const P = (id, over = {}) => ({ ...PLACES[id], ...over });
const RARE_HASU = { mix: { chobi: 36, tosakin: 18, wakin: 34, ryukin: 12 }, formKind: 'chobi' };
const drift = (x) => ({ x, z: 0 });

// 縁日ごとの場の順・主役・限定の生き物・夜の主(設計 14 章)
export const SETS = {
  natsu: {
    nushi: 'nishiki', guests: ['chobi', 'tosakin', 'upa'], guestChance: 0.08, fuku: 0.05,
    venues: ['yoi', 'hitomoshi', 'koji', 'kaze', 'chozu', 'hasu', 'mizukagami', 'hanabi'].map((id) => P(id)),
  },
  hiru: {
    nushi: 'sora', guests: ['pinpon', 'upa', 'chobi'], guestChance: 0.12, fuku: 0.12, fukuKind: 'ahiru', moonKind: 'hinata',
    venues: ['asagao', 'ramune', 'himawari', 'kokage', 'suika', 'somen', 'niji', 'yuyake'].map((id) => P(id)),
  },
  yoimiya: {
    nushi: 'gin', guests: ['upa'], guestChance: 0.1, fuku: 0.1,
    venues: [
      P('hitomoshi'),
      P('chozu', { mix: { ranchu: 27, zari: 20, hakuko: 25, wakin: 28 } }),
      P('koji', { mix: { ryukin: 55, hakuko: 15, wakin: 30 } }),
      P('yoi', { mix: { wakin: 75, hakuko: 25 } }),
      P('hasu', RARE_HASU),
      P('mizukagami'),
      P('chozu', { variant: 'night', name: '手水鉢の夜', formKind: 'hakuko', mix: { hakuko: 50, ranchu: 25, wakin: 25 } }),
      P('hanabi', { mix: { wakin: 34, demekin: 12, ryukin: 12, hakuko: 18, ranchu: 10, chobi: 9, tosakin: 5 } }),
    ],
  },
  kawadoko: {
    nushi: 'ougon', guests: ['upa'], guestChance: 0.5, fuku: 0.35,
    venues: [
      P('kaze', { mix: { shubunkin: 45, ayu: 20, wakin: 35 } }),
      P('yoi', { mix: { wakin: 72, ayu: 28 }, flow: drift(-0.25) }),
      P('hasu', { ...RARE_HASU, mix: { chobi: 30, ebi: 26, wakin: 34, tosakin: 10 }, flow: drift(-0.25) }),
      P('kaze', { variant: 'strong', name: '早瀬', formKind: 'ayu', mix: { ayu: 55, wakin: 45 }, flow: drift(-1.2), school: null }),
      P('koji', { mix: { ryukin: 55, ebi: 18, wakin: 27 }, flow: drift(-0.25) }),
      P('chozu', { mix: { ranchu: 26, ebi: 30, zari: 14, wakin: 30 }, flow: drift(-0.25) }),
      P('mizukagami', { flow: drift(-0.25) }),
      P('hanabi', { mix: { wakin: 32, ayu: 20, ebi: 16, ryukin: 16, chobi: 10, tosakin: 6 }, flow: drift(-0.25) }),
    ],
  },
  yako: {
    nushi: 'ryu', guests: ['upa'], guestChance: 0.5, fuku: 0.35,
    venues: [
      P('mizukagami', { mix: { wakin: 45, hone: 35, demekin: 20 } }),
      P('hasu', { ...RARE_HASU, mix: { chobi: 30, hone: 25, tosakin: 15, wakin: 30 } }),
      P('hitomoshi', { mix: { demekin: 52, hone: 23, wakin: 25 } }),
      P('chozu', { mix: { ranchu: 30, zari: 24, wakin: 30, hone: 16 }, school: 'onibi' }),
      P('kaze', { school: 'onibi', mix: { shubunkin: 52, hone: 18, wakin: 30 } }),
      P('mizukagami', { variant: 'shingetsu', name: '新月の水鏡', formKind: 'hone', mix: { hone: 55, wakin: 45 }, n: 11, tsuki: 0, school: 'onibi' }),
      P('koji', { mix: { ryukin: 52, hone: 22, wakin: 26 } }),
      P('hanabi', { variant: 'aobi', school: 'onibi', mix: { wakin: 30, hone: 24, demekin: 14, ryukin: 14, chobi: 10, tosakin: 8 } }),
    ],
  },
};
export const VENUES = SETS.natsu.venues;

export function pickKind(venue, rng) {
  const e = Object.entries(venue.mix);
  let r = rng() * e.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of e) { r -= w; if (r <= 0) return k; }
  return e[0][0];
}

// 入ってくる形ごとの行き先。f: {type, ...}、t: 形ができてからの秒
export function formTarget(f, t) {
  const s = t * f.v - f.lag;                        // 道のりにそった位置
  if (f.type === 'ring') {
    const a = f.a0 + f.dir * (t * f.v / f.r);
    return { x: f.cx + Math.sin(a) * f.r, z: f.cz + Math.cos(a) * f.r };
  }
  // 直線の道を往復する(行進・隊列・流れ・帯)
  const span = f.span;
  let u = s % (2 * span); if (s < 0) u = s; else if (u > span) u = 2 * span - u;
  const x = f.x0 + f.dx * u, z = f.z0 + f.dz * u;
  return { x: x + (f.wave || 0) * f.dz * Math.sin(u * 0.9), z: z + (f.wave || 0) * f.dx * Math.sin(u * 0.9) };
}

// 波をひとつ作る: n 匹分の {x,z,h,form} を返す
export function makeWave(type, n, rng, opts = {}) {
  const out = [];
  if (type === 'ring') {
    const cx = rng.range(-1.2, 1.2), cz = rng.range(-2, 3), r = rng.range(1.35, 1.8), dir = rng.sign(), a0 = rng.range(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = a0 - dir * i * (0.95 / r);
      const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      out.push({ x, z, h: a + dir * Math.PI / 2, form: { type, cx, cz, r, dir, a0: a, v: 0.9, lag: 0 } });
    }
    return out;
  }
  const z = opts.z ?? rng.range(-3, 3.5);
  const side = opts.side ?? rng.sign();
  const gap = type === 'column' ? 0.95 : type === 'stream' ? 1.0 : 0.9;
  const v = opts.v ?? (type === 'column' ? 0.85 : type === 'stream' ? 1.9 : 1.15);
  for (let i = 0; i < n; i++) {
    // 行進は両端から交互に。2 列はすれちがうので、重なる瞬間ができる
    const s = type === 'march' ? (i % 2 ? -side : side) : side;
    const rank = type === 'march' ? Math.floor(i / 2) : i;
    const zz = type === 'march' ? z + (i % 2 ? 0.35 : -0.35) : z + (i % 3 - 1) * 0.12;
    const x0 = -s * 3.5;
    out.push({
      x: x0, z: zz, h: s > 0 ? Math.PI / 2 : -Math.PI / 2, delay: rank * gap / v,
      form: { type, x0, z0: zz, dx: s, dz: 0, span: 7, v, lag: 0, wave: opts.wave || 0 },
    });
  }
  return out;
}
