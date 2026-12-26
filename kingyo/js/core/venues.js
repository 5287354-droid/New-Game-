// 8 つの場。mix: 魚の割合の目標(主役が 4〜6 割)、formKind: 隊列を組む主役、n: 目安の数、tsuki: 場にいる月の金魚
export const VENUES = [
  { id: 'yoi', name: '宵の口', mix: { wakin: 1 }, form: 'march', formKind: 'wakin', n: 10, medaka: 1, tsuki: 1 },
  { id: 'hitomoshi', name: '灯ともし', mix: { demekin: 58, wakin: 42 }, form: 'column', formKind: 'demekin', n: 11, medaka: 0, tsuki: 1 },
  { id: 'koji', name: '金魚小路', mix: { ryukin: 58, wakin: 42 }, form: 'ring', formKind: 'ryukin', n: 12, medaka: 0, tsuki: 1 },
  { id: 'kaze', name: '風の場', mix: { shubunkin: 60, wakin: 40 }, form: 'stream', formKind: 'shubunkin', n: 11, medaka: 1, tsuki: 1, flow: { x: -0.7, z: 0 } },
  { id: 'chozu', name: '石の手水鉢', mix: { ranchu: 30, zari: 27, wakin: 30, haze: 13 }, form: 'march', formKind: 'ranchu', n: 11, medaka: 0, tsuki: 1,
    stones: [{ x: -2.2, z: -2.6, r: 0.9 }, { x: 2.3, z: 1.2, r: 0.8 }, { x: -0.4, z: 4.2, r: 0.6 }] },
  { id: 'hasu', name: '蓮の池', mix: { chobi: 36, tosakin: 18, wakin: 34, ryukin: 12 }, form: 'march', formKind: 'chobi', n: 11, medaka: 1, tsuki: 1,
    leaves: [{ x: -2.3, z: -3.5, r: 1.25 }, { x: 2.1, z: -0.8, r: 1.35 }, { x: -1.9, z: 3.0, r: 1.15 }] },
  { id: 'mizukagami', name: '水鏡', mix: { wakin: 60, demekin: 20, ryukin: 20 }, form: 'ring', formKind: 'tsuki', n: 7, medaka: 0, tsuki: 4 },
  { id: 'hanabi', name: '花火', mix: { wakin: 34, demekin: 14, ryukin: 14, shubunkin: 14, ranchu: 10, chobi: 9, tosakin: 5 }, form: 'march', formKind: 'wakin', n: 12, medaka: 1, tsuki: 2, firework: 5.5 },
];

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
