// 環境音。敷きっぱなしのループ(LOOPS)と、ときどき鳴る音(場面ごとの表)
import { SR, buf, mix, noise, filter, percEnv, fade, mulberry, level, seamless, ping } from './dsp.js';
import { odaiko, shime, kane, fue, voice, kagura, yobue } from './instruments.js';

const XF = 0.8;

// ざわめき: たくさんの声を、ことばにならないように重ねる
function crowd() {
  const sec = 12 + XF, out = buf(sec), rng = mulberry(201);
  const V = [[800, 1200, 2600], [450, 900, 2500], [300, 2200, 3000], [500, 1800, 2600], [350, 800, 2300]];
  for (let p = 0; p < 16; p++) {
    let t = rng.range(-0.5, 1.5);
    const f0 = rng.range(110, 290), g = rng.range(0.3, 1);
    while (t < sec) {
      const n = 2 + Math.floor(rng() * 6);
      for (let i = 0; i < n && t < sec; i++) {
        const d = rng.range(0.09, 0.2), a = rng.pick(V), b = rng.pick(V);
        mix(out, voice(f0 * rng.range(0.85, 1.2), d, [[0, ...a, 0], [d * 0.25, ...a, 1], [d * 0.7, ...b, 0.8], [d, ...b, 0]], Math.floor(rng() * 1e6), 0.2), t, g);
        t += d * rng.range(0.85, 1.15);
      }
      t += rng.range(0.2, 1.6);
    }
  }
  mix(out, filter(noise(sec, rng), 'bp', 500, 0.5), 0, 0.12);
  return filter(filter(out, 'lp', 1700), 'hp', 180);
}
// 遠くの祭り: 太鼓・鉦・笛を、遠くの音にする
function faraway() {
  const beat = 0.6, sec = beat * 24 + XF, out = buf(sec), rng = mulberry(202);
  const d = odaiko(), s = shime(), k = kane(false), ko = kane(true);
  for (let i = 0; i * beat < sec; i++) {
    const t = i * beat;
    mix(out, d, t, i % 4 === 0 ? 1 : 0.4);
    mix(out, s, t + beat * 0.5, 0.4); mix(out, s, t + beat * 0.75, 0.25);
    mix(out, i % 2 ? ko : k, t, 0.25); mix(out, k, t + beat * 0.5, 0.2);
  }
  const mel = [81, 83, 86, 83, 81, 79, 81, 0, 76, 79, 81, 83, 79, 76, 74, 0];
  for (let i = 0; i * beat < sec; i++) { const m = mel[i % 16]; if (m) mix(out, fue(m, beat * 0.9), i * beat, 0.16); }
  const far = filter(filter(out, 'lp', 1100), 'hp', 90);
  const wet = Float32Array.from(far);
  for (const [dt, g] of [[0.093, 0.5], [0.171, 0.38], [0.311, 0.24], [0.47, 0.14]]) mix(wet, far, dt, g);
  for (let i = 0; i < wet.length; i++) wet[i] *= 0.75 + 0.25 * Math.sin(i / SR * 0.8);   // 風にのって揺れる
  return wet;
}
function insects() {                                              // 鈴虫とこおろぎの群れ(遠め)
  const sec = 10 + XF, out = buf(sec), rng = mulberry(203);
  for (let v = 0; v < 6; v++) {
    const f = rng.range(3600, 4800), rate = rng.range(28, 60), per = rng.range(0.9, 2.2), g = rng.range(0.25, 1);
    let t = rng.range(0, per);
    while (t < sec) {
      const len = rng.range(0.35, 0.8), b = buf(len);
      for (let i = 0; i < b.length; i++) {
        const tt = i / SR, ph = (tt * rate) % 1;
        b[i] = (ph < 0.6 ? Math.sin(Math.PI * ph / 0.6) ** 2 : 0) * Math.sin(Math.PI * tt / len) * Math.sin(2 * Math.PI * f * tt);
      }
      mix(out, b, t, g);
      t += per * rng.range(0.8, 1.3);
    }
  }
  return out;
}
function rain() {
  const sec = 8 + XF, rng = mulberry(204);
  const out = filter(filter(noise(sec, rng), 'hp', 500), 'lp', 6500);
  for (let i = 0; i < out.length; i++) out[i] *= 0.35;
  for (let i = 0; i < 1800; i++) mix(out, ping(0.03, rng.range(700, 4200), 0.004), rng.range(0, sec), rng.range(0.05, 0.7) ** 1.5);
  return out;
}
function breeze() {                                               // 夜風と水槽のかすかな水音
  const sec = 9 + XF, rng = mulberry(205), out = buf(sec);
  mix(out, filter(noise(sec, rng), 'lp', (t) => 300 + 180 * Math.sin(t * 2 * Math.PI / 4.5)), 0, 0.5);
  for (let i = 0; i < 40; i++) {
    const f = rng.range(350, 1400);
    mix(out, ping(0.12, f, 0.018, { f1: f * 1.5, glide: 0.04 }), rng.range(0, sec), rng.range(0.05, 0.3));
  }
  return out;
}
// ポイを動かす水音(速さで音量と明るさを変える)
function waterSlow() {
  const sec = 4 + XF, rng = mulberry(206), out = buf(sec);
  const n = filter(noise(sec, rng), 'bp', (t) => 520 + 220 * Math.sin(t * 7.1) * Math.sin(t * 2.3), 1.3);
  for (let i = 0; i < n.length; i++) { const t = i / SR; out[i] = n[i] * (0.65 + 0.35 * Math.sin(t * 9.7) * Math.sin(t * 4.3)); }
  for (let i = 0; i < 90; i++) { const f = rng.range(300, 1500); mix(out, ping(0.1, f, 0.015, { f1: f * 1.6, glide: 0.03 }), rng.range(0, sec), rng.range(0.05, 0.28)); }
  return out;
}
function waterFast() {
  const sec = 3 + XF, rng = mulberry(207), out = buf(sec);
  const n = filter(noise(sec, rng), 'bp', (t) => 2100 + 900 * Math.sin(t * 13) * Math.sin(t * 3.7), 0.8);
  for (let i = 0; i < n.length; i++) { const t = i / SR; out[i] = n[i] * (0.7 + 0.3 * Math.sin(t * 23) * Math.sin(t * 6.1)); }
  for (let i = 0; i < 140; i++) { const f = rng.range(700, 3200); mix(out, ping(0.06, f, 0.008, { f1: f * 1.5, glide: 0.015 }), rng.range(0, sec), rng.range(0.05, 0.3)); }
  return out;
}

// ---- 縁日ごとの空気 ----
function miya() {                                                 // 遠くの神楽鈴と笛
  const sec = 16 + XF, out = buf(sec), k = kagura();
  for (let t = 0.3; t < sec - 0.8; t += 1.6) { mix(out, k, t, 0.5); mix(out, k, t + 0.8, 0.25); }
  [[81, 0.5, 2.4], [83, 3.2, 0.7], [86, 4.0, 2.6], [83, 6.8, 0.7], [81, 7.6, 3], [79, 11.2, 0.7], [76, 12, 2.8]]
    .forEach(([m, t, d]) => mix(out, fue(m, d), t, 0.35));
  const far = filter(out, 'lp', 3200), wet = Float32Array.from(far);
  for (const [dt, g] of [[0.11, 0.45], [0.23, 0.3], [0.41, 0.18]]) mix(wet, far, dt, g);
  return wet;
}
function seseragi() {                                             // 川のせせらぎ
  const sec = 10 + XF, rng = mulberry(208), out = buf(sec);
  mix(out, filter(filter(noise(sec, rng), 'hp', 350), 'lp', 3200), 0, 0.16);
  for (let i = 0; i < 1100; i++) {
    const f = rng.range(380, 2200);
    mix(out, ping(0.07, f, 0.011, { f1: f * rng.range(1.2, 1.9), glide: 0.025 }), rng.range(0, sec), rng.range(0.03, 0.3));
  }
  return out;
}
function unari() {                                                // 低いうなり(こわすぎないように、和音で)
  const sec = 12 + XF, out = buf(sec);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, w = 2 * Math.PI * t;
    out[i] = (Math.sin(w * 73.4) + 0.7 * Math.sin(w * 73.65) + 0.5 * Math.sin(w * 110) + 0.2 * Math.sin(w * 146.9)) * (0.75 + 0.25 * Math.sin(w / 6));
  }
  return out;
}
function sakaLoop() {                                             // 遠くの逆さの笛
  const sec = 18 + XF, out = buf(sec);
  [[69, 1, 2.2], [70, 5.5, 1.6], [74, 9, 2.6], [63, 14, 2]].forEach(([m, t, d]) => mix(out, yobue(m, d), t, 1));
  const wet = Float32Array.from(out);
  for (const [dt, g] of [[0.19, 0.5], [0.37, 0.35], [0.61, 0.2]]) mix(wet, out, dt, g);
  return wet;
}
function hachiWater() {                                           // 鉢: 静かな水
  const sec = 9 + XF, rng = mulberry(209), out = buf(sec);
  mix(out, filter(noise(sec, rng), 'lp', 420), 0, 0.12);
  for (let i = 0; i < 26; i++) {
    const f = rng.range(420, 1500);
    mix(out, ping(0.15, f, 0.025, { f1: f * 1.7, glide: 0.05 }), rng.range(0, sec), rng.range(0.1, 0.5));
  }
  return out;
}

// ---- 昼の空気 ----
function semi() {                                                 // 蝉しぐれ(遠く、波のように)
  const sec = 14 + XF, out = buf(sec);
  [[4300, 118, 7], [5200, 143, 4.7], [3500, 96, 9.3]].forEach(([f, am, per], k) => {
    const n = filter(noise(sec, mulberry(220 + k)), 'bp', f, 11);
    for (let i = 0; i < n.length; i++) {
      const t = i / SR, swell = Math.max(0, Math.sin(2 * Math.PI * t / per + k * 2)) ** 2 * 0.8 + 0.2;
      out[i] += n[i] * (0.55 + 0.45 * Math.sin(2 * Math.PI * am * t)) * swell;
    }
  });
  return out;
}
function hazure() {                                               // 葉ずれ
  const sec = 11 + XF, rng = mulberry(224), out = filter(filter(noise(sec, rng), 'bp', 3200, 0.6), 'lp', 5000);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, g = Math.max(0, Math.sin(2 * Math.PI * t / 5.3) + 0.5 * Math.sin(2 * Math.PI * t / 1.9));
    out[i] *= (0.08 + 0.6 * g * g) * (0.65 + 0.35 * Math.sin(2 * Math.PI * 11 * t) * Math.sin(2 * Math.PI * 7.3 * t));
  }
  return out;
}

export const LOOPS = {
  semi: { db: -33, make: semi }, hazure: { db: -31, make: hazure },
  miya: { db: -30, make: miya }, seseragi: { db: -27, make: seseragi }, unari: { db: -28, make: unari },
  sakabue: { db: -33, make: sakaLoop }, hachi: { db: -30, make: hachiWater },
  crowd: { db: -27, make: crowd }, faraway: { db: -26, make: faraway }, insects: { db: -31, make: insects },
  rain: { db: -23, make: rain }, breeze: { db: -31, make: breeze },
  water_slow: { db: -21, make: waterSlow }, water_fast: { db: -18, make: waterFast },
};
export function renderLoop(name) {
  const d = LOOPS[name];
  return level(seamless(d.make(), XF), d.db);
}

// 場面ごとの敷き方。loops: 名前→音量、calls: [効果音, 平均の間隔(秒), 音量]
const base = { loops: { crowd: 0.8, faraway: 0.7, insects: 0.7 }, calls: [['furin', 11, 0.7], ['suzumushi', 6, 0.8], ['korogi', 8, 0.7]] };
export const AMBIENCE = {
  title: { loops: { faraway: 1, insects: 1, breeze: 0.8 }, calls: [['furin', 8, 1], ['suzumushi', 4, 1], ['korogi', 6, 1]] },
  yoi: { loops: { crowd: 1, faraway: 0.8, insects: 0.4 }, calls: [['furin', 9, 0.8], ['korogi', 12, 0.6]] },
  hitomoshi: base, koji: { loops: { crowd: 1, faraway: 0.8, insects: 0.5 }, calls: [['furin', 9, 0.8], ['suzumushi', 9, 0.6]] },
  kaze: { loops: { breeze: 1.5, crowd: 0.5, insects: 0.6 }, calls: [['furin', 3, 1], ['korogi', 9, 0.7]] },
  chozu: { loops: { breeze: 1, insects: 1, faraway: 0.5 }, calls: [['suzumushi', 3.5, 1], ['korogi', 5, 0.9], ['drip', 4, 0.8]] },
  hasu: { loops: { breeze: 0.9, insects: 0.9, faraway: 0.4 }, calls: [['kaeru', 3.5, 0.8], ['suzumushi', 6, 0.8], ['drip', 5, 0.8]] },
  mizukagami: { loops: { insects: 1, breeze: 0.8 }, calls: [['suzumushi', 3, 1], ['furin', 14, 0.6], ['drip', 6, 0.9]] },
  hanabi: { loops: { crowd: 1.2, faraway: 0.9 }, calls: [['furin', 14, 0.5]] },
  namazu: { loops: { rain: 1 }, calls: [['thunder', 9, 0.45], ['kaeru', 3, 0.5]] },
  kame: { loops: { breeze: 1.2, insects: 0.7 }, calls: [['furin', 4, 0.8], ['drip', 3, 0.8]] },
  kaeru: { loops: { insects: 0.5 }, calls: [['kaeru', 2.4, 0.5]] },
  mikoshi: { loops: { crowd: 1.4 }, calls: [] },
  // 昼の 8 場
  asagao: { loops: { breeze: 1, semi: 0.6 }, calls: [['furin', 8, 0.9], ['chirin', 17, 0.7]] },
  ramune: { loops: { semi: 0.8, breeze: 0.7 }, calls: [['drip', 3, 0.8], ['furin', 11, 0.7], ['chirin', 19, 0.6]] },
  himawari: { loops: { semi: 1, breeze: 1 }, calls: [['minmin', 8, 0.8], ['chirin', 14, 0.7]] },
  kokage: { loops: { hazure: 1.3, semi: 0.45 }, calls: [['minmin', 13, 0.5], ['furin', 12, 0.7]] },
  suika: { loops: { seseragi: 0.45, semi: 0.6, breeze: 0.6 }, calls: [['drip', 3.5, 0.9], ['furin', 9, 0.8]] },
  somen: { loops: { seseragi: 1.3, semi: 0.6 }, calls: [['drip', 4, 0.8], ['chirin', 16, 0.6]] },
  niji: { loops: { seseragi: 0.35, breeze: 1, semi: 0.7 }, calls: [['furin', 7, 0.9], ['drip', 5, 0.8]] },
  yuyake: { loops: { breeze: 1, hazure: 0.4 }, calls: [['higurashi', 5.5, 1], ['furin', 13, 0.6]] },
  yatai: { loops: { crowd: 0.35, insects: 0.7, faraway: 0.25 }, calls: [['furin', 11, 0.7], ['korogi', 9, 0.6]] },
  hachi: { loops: { hachi: 1, insects: 0.35 }, calls: [['drip', 7, 0.7], ['suzumushi', 9, 0.6]] },
  result: { loops: { insects: 1, faraway: 0.5, breeze: 0.6 }, calls: [['suzumushi', 4, 1], ['furin', 10, 0.8]] },
};

// 縁日ごとの空気: 場面の敷き方に重ねる。mute は元の音の倍率
export const VENUE_AMBIENCE = {
  hiru: { loops: {}, mute: { insects: 0, faraway: 0, crowd: 0.4 }, calls: [] },
  yoimiya: { loops: { miya: 1 }, mute: { faraway: 0.3, crowd: 0.7 }, calls: [['kagura', 11, 0.7]] },
  kawadoko: { loops: { seseragi: 1, breeze: 1 }, mute: { crowd: 0.45, faraway: 0.5 }, calls: [['furin', 9, 0.6], ['kaeru', 14, 0.5]] },
  yako: { loops: { unari: 1, sakabue: 1 }, mute: { crowd: 0.2, faraway: 0.15, insects: 0.6 }, calls: [['sakabue', 17, 0.7], ['drip', 8, 0.6]] },
};
const PLAIN = new Set(['title', 'result', 'hachi', 'yatai']);
const NIGHT_CALLS = new Set(['suzumushi', 'korogi']);
// 屋台通りは、寄進の段が上がるほど人が増え、にぎやかになる
export function yataiAmbience(level) {
  const calls = [...AMBIENCE.yatai.calls];
  if (level >= 1) calls.push(['shop_kishin', 16, 0.35]);
  if (level >= 2) calls.push(['furin', 6, 0.6]);
  if (level >= 5) calls.push(['fw_burst', 9, 0.3], ['fw_crackle', 11, 0.4]);
  return { loops: { crowd: 0.35 + 0.17 * level, insects: 0.7 - 0.07 * level, faraway: 0.25 + 0.1 * level }, calls };
}
export function ambienceFor(scene, set, kifu = 0) {
  if (scene === 'yatai') return yataiAmbience(kifu);
  const d = venueAmbience(scene, set);
  if (scene === 'title' && kifu > 0) return { loops: { ...d.loops, crowd: Math.max(d.loops.crowd || 0, 0.08 * kifu) }, calls: d.calls };
  if (kifu >= 5 && scene != null && !PLAIN.has(scene)) return { loops: d.loops, calls: [...d.calls, ['fw_burst', 22, 0.2]] };   // 寄進の段 5: 遠くの花火
  return d;
}
function venueAmbience(scene, set) {
  if (set === 'hiru' && (scene === 'title' || scene === 'result')) scene = scene === 'title' ? 'asagao' : 'yuyake';
  const def = AMBIENCE[scene] || (scene == null ? { loops: {}, calls: [] } : AMBIENCE.yoi);
  const v = VENUE_AMBIENCE[set];
  if (!v || scene == null || PLAIN.has(scene)) return def;
  const loops = {};
  for (const [n, g] of Object.entries(def.loops)) loops[n] = g * (v.mute[n] ?? 1);
  for (const [n, g] of Object.entries(v.loops)) loops[n] = Math.max(loops[n] || 0, g);
  const calls = set === 'hiru' ? def.calls.filter(([n]) => !NIGHT_CALLS.has(n)) : def.calls;
  return { loops, calls: [...calls, ...v.calls] };
}
