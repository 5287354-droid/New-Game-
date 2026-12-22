// 同接勇者 縦切り:数値と表をすべてここに置く。式は docs/dousetsu/SYSTEM_SPEC.md の § 番号に対応。
export const SAVE_V = 6;   // v5 → v6: 配信デスク(机の大きさ・置いた機材・保存 3 つ・機材の入手・案件の進み)/ v4 → v5: コラボ配信者(crew:留守番の記録・加入の記録・ペア会話)を足した / v3 → v4: 常連の親密度(listeners)・モデ(mods)・企画の型・流行り・ハプニングの記録(EXPANSION §6) / v1 → v2: 章の進行(chapters)と装備の持ち物(gear)を足した / v2 → v3: 第2章(情けの補正 bossLoss・凸の記録・迷いの区画・ボスの討伐記録)
export const KEY_PREFIX = 'dousetsu:';
import { CREW_STATS, CREW_SKILLS, CREW } from './data/crew.js';

export const P = {
  // §2 同接
  mvK: 0.25,                       // Mv = 1 + 0.25 log10(V+1)
  vfloorCap1: 120,                 // 第1章の初配信ご祝儀
  dsMul: { 1: 1, 2: 0.76 },        // 章ごとの登録者の伸び(第2章は調整で下げた)
  G: { 1: 4.0, 2: 3.0, 4: 4.3, 5: 5.0 },           // 企画の格(第2章は設計書 CH2_3 §16 #1 の案 3.0)
  flameF: 1.2,
  battleStart: 0.03, win: 0.05, winFlat: 2, closeWin: 0.12, toreko: 0.15, torekoFlat: 5,
  odaiV: { 1: [0.08, 3], 2: [0.15, 6], 3: [0.25, 9], 4: [0.40, 12], 5: [0.60, 15] },
  odaiFailV: 0.05, odaiSkipV: 0.01, simul: 1.5,
  appeal: 0.04, repeatLoss: 0.03, pinch: 0.06, fleeLoss: 0.08, accidentMul: 0.5,
  prayerV: 0.05, goldV: 0.10, trollIdle: 0.01, flameCut: 0.15,
  recommend: 0.10, recommendWeak: 0.05, recommendAt: 0.5,
  pullHeat: 0.01, breakBack: 0.05,
  boredomLimit: 30, boredomLoss: 0.02, boredomEvery: 10, boredomHint: 25, boredomForeshadow: 20,
  breakLossPerMin: 0.03, breakLossMax: 5,
  longWarn: 40 * 60, longLoss: 50 * 60, longLossRate: 0.04,
  fullHeatCap: 15,
  // 旬度
  H: { sameKey: 0.55, sameDungeon: 0.85, otherDungeon: 0.10, sleep: 0.05, min: 0.15, work: 0.02, workOver: 8 },
  // 古参の結束
  kessokuIn: 0.2, kessokuOut: 0.3,
  // 撮れ高スポット
  spot: {
    view: { v: [0.10, 3], heat: 10, score: 20 },
    rare: { v: [0.15, 5], heat: 15, score: 30 },
    hidden: { v: [0.12, 4], heat: 10, score: 25 },
    happen: { v: [0.08, 3], heat: 8, score: 15 },
    odai: { v: [0.10, 3], heat: 10, score: 25 },
    ghost: { v: [0.12, 4], heat: 15, score: 30 },   // 第3章の心霊(暗闇で見える白い手・影)
  },
  comboSteps: 60, comboV: 0.02, comboHeat: 5,
  // §3 戦闘
  heatDiv: 500, weak: 1.5, half: 0.5, critMul: 1.5, critBase: 0.04, critEiDiv: 1000, critMax: 0.15,
  guardMul: 0.5, appealWeak: 1.2,
  heatFull: 100, danmakuAt: 80, goldAt: 100, goldBack: 70,
  heatNatural: 4, heatNaturalK: 2, heatCarry: 0.7, heatReturn: 20,
  prayer: { s: { cost: 100, p: 180 }, m: { cost: 500, p: 200, heat: 15 }, l: { cost: 2000, p: 480, heat: 25 } },
  coinTable: [[10, 40, 0], [30, 30, 0], [100, 15, 3], [300, 8, 3], [1000, 4, 2], [3000, 1, 1]],   // [額, 重み, w の係数]
  upkeep: 0.8,                     // 上納
  // §4 コメント
  feedRate: { min: 0.5, base: 0.5, k: 0.6, max: 3.0, kessoku: 0.5, explore: 0.5 },
  rowsPhone: 5, rowsWide: 10,
  life: { normal: 5, odai: 7, danmaku: 2 },
  odaiGuarantee: 3, odaiGap: 4, odaiMax: 2, odaiPerBattle: 2,
  kindW: {
    normal: { ouen: 34, zatsu: 20, shiji: 12, arashi: 8, neta: 4, regular: 10, odai: 12 },
    hot: { ouen: 40, zatsu: 15, shiji: 10, arashi: 5, neta: 3, regular: 10, odai: 17 },
    kessoku: { ouen: 10, zatsu: 0, shiji: 0, arashi: 0, neta: 0, regular: 70, odai: 20 },
    flame: { ouen: 15, zatsu: 20, shiji: 10, arashi: 30, neta: 5, regular: 10, odai: 10 },
    boss: { ouen: 34, zatsu: 15, shiji: 14, arashi: 8, neta: 8, regular: 10, odai: 11 },
  },
  blockFree: 3, blockCostR: 2, blockCostB: 3,
  boredomAdd: 0.35, boredomDecay: 0.10,
  // §5 精算
  settle: { avgK: 2, tPow: 0.7, peakK: 1.5, scoreK: 3, c0: 0.06, flameC: 0.5, dMilk: [0.05, 0.025], v0K: 0.2 },
  // §6 炎上
  flame: { on: 60, off: 30, shopMul: 1.3, antiCount: 3, kiraB: 3 },
  ransack: { base: 0.40, B: 15, R: -4 },
  pot: { base: 0.60, B: 8, R: -2, Rhid: -1 },
  ignore: { base: 0.30, B: 2, R: -1, v: 0.03 },
  cam: { back: 0.4, mira: 0.5, pico: 0.7, night: 0.7, kessoku: 0.5, afterSpot: 1.5 },
  turnAwayLoss: 0.01, turnAwaySteps: 5,
  goodQuest: { R: 5, B: -10 },
  restB: -5, settleB: -8,
  // §8 成長
  lvMax: 60,
  stats: {
    yu: { init: [40, 12, 12, 8, 8, 10, 10], grow: [9, 2.5, 2.6, 1.8, 2.0, 1.5, 1.2] },   // hp mp atk mag def spd ei
    pico: { init: [28, 24, 6, 14, 6, 14, 12], grow: [6, 4.0, 1.0, 2.8, 1.5, 2.0, 1.5] },
    mira: { init: [34, 14, 13, 8, 7, 18, 9], grow: [7.5, 2.0, 2.4, 1.5, 1.6, 2.8, 1.4] },   // 第2章の終わりに加入(SYSTEM_SPEC §8.2)
    ...CREW_STATS,                   // チップ・ルナ・キラ(枠だけ)(EXPANSION §3.4)
  },
  start: { S: 3, coins: 30, bond: { pico: 20, gard: 0, mira: 10, nemu: 10 } },
  legendBase: { doutou: 40, tanuki_m: 90, tanuki_b: 180, utsuranai: 310, kanrinin: 600 },
  clipTop: 3, clipMin: 15,
  // 情け(CH2_3 §1.2):ボスに負けるたびに次から弱くなる。n = 負けた回数(上限 max)。第2章からのボスはこの表。
  // 第1章のボス(doutou)は従来どおり 攻・魔 −10%/回(上限 −30%)のまま(下の legacy)。判断の理由は dousetsu/tools/sim の結果を参照。
  mercy: { atk: 0.08, hp: 0.05, heat: 10, max: 3, bakeRate: 0.15 },
  mercyLegacy: { atk: 0.10, hp: 0, heat: 0, max: 3 },
  // 第2章:凸(視聴者の実体化)と迷いの区画(CH2_3 §5.9・§6)
  totsu: {
    maxField: 1, announceSteps: 8, approachGiveUp: 30,
    stump: { wait: 20, pBase: 0.45, pK: 0.12, pMax: 0.9, tries: 3, perStump: 2, noShowV: 0.05 },
    wild: { every: 40, p: 0.20, cooldown: 60, max: 6 },
    guest: { battles: 3, guideSteps: 150, targetMul: 0.7, downHeat: -5, downV: 0.02 },
    expose: { v: 0.10, heat: 10, score: 30, wrongV: 0.03, wrongR: -2, wrongHeat: -5 },
    refuseGood: { R: -1, V: 0.02, freeCount: 2 },
    betray: { steal: 0.08, perAtk: 0.03, per: 20, cap: 0.15, back: 1.2 },
    tells: { tail: 0.55, tailGrass: 0.25, name: 0.40, line: 0.35, leaf: 0.30, nanashi: 0.10, fakeAccuse: 0.12 },
    scan: { mp: 5, perStream: 3 },
    ongaeshi: { per: 0.15, max: 0.85, rounds: 2, maxCount: 4, log: 12 },
    board: { all: { n: 1.3, good: -10, bake: 5, bad: 5, G: 1.1 }, normal: { n: 1, good: 0, bake: 0, bad: 0, G: 1 }, regular: { n: 0.6, good: 15, bake: -10, bad: -5, G: 0.9 } },
    streetG: 0.6,                    // 街ブラ配信の企画の格 ×0.6
  },
  lost: { liePct: 0.30, hintAt: [2, 3, 4], loopBoredReset: true },
  // 拡張・段 1(EXPANSION §1・§2・§5)
  listen: { tapI: 2, tapCap: 10, odaiI: 6, modI: 3, thanksI: 5, kessokuI: 1, promiseI: 5, stage: [0, 25, 60, 100], modK: 1.5, kessokuModK: 1.2, reformStep: 10, reformNeed: 100, reformHeat: -2 },
  modSlots: [[1, 1], [2, 2], [4, 3], [6, 4]],     // [章, 枠数]:その章をクリアすると枠が増える
  happen: {
    max: 3, gap: 180, p: { start: 0.10, battle: 0.05, steps: 0.03, spot: 0.07 }, spotTrip: 3, stepEvery: 60, few: 0.5, kessokuBad: 0.5,
    freezeMs: 3000, pollSec: 5, pollSecVote: 5, ch1Ids: ['raid', 'kaisen', 'mama', 'poll', 'neko', 'kirinuki', 'ogiri', 'meme'],
    raid: { u: 0.15, vmax: 1.1, sec: 120 }, kaisen: { v: 0.08, heat: -10, back: 12 }, mama: { heat: 20, u: 0.04, score: 30 },
    pollWin: { u: 0.03, heat: 10 }, pollLose: { v: 0.03, score: 25 }, neko: { u: 0.05, score: 25 }, taimono: { coins: 1000 }, doji: { v: 0.10, heat: 15 },
    audit: { sec: 180, clip: 2 }, sleepy: { sec: 120 }, kirinuki: { mul: 2, mira: 2.5 }, ogiri: { I: 5, heat: 8 }, meme: { heat: 10 }, miracle: { },
  },
  edit: { cands: 8, slots: 3, sec: 30, eMin: 0.85, eMax: 1.40, eKinds: 0.15, eThumb: 0.10, eTrend: 0.10, eTrendMax: 0.20, eTitle: 0.10, eSame: -0.15, miraBad: 0.5, trendEvery: 3 },
  types: {
    shibari: { G: 1.25, P: 40, fail: 0.10, rules: ['noheal', 'solo', 'noflee', 'nogear'] },
    endure: { G: 1.1, dsMul: 1.4, giveup: 0.8, sleepEvery: 600, sleepAdd: 10, sleepLoss: 0.30, zako: 30 },
    vote: { G: 1.15, polls: 5, followU: 0.03, shijiMul: 2 },
    shoken: { G: 1.2, spoilMul: 0.5, firstScore: 15 },
    song: { G: 1.0, sponsorN: 12, solo: { n: 16, V: 0.08, heat: 25, clip: 40, coins: 120, zz: -10, min: 3 } },   // 歌枠。solo = カラオケの機械で 1 曲(拍の数・同接・熱量・名場面・祈り銭・眠気・配信時計の分。出来 0〜1 を掛ける)
  },
  // 拡張・段 2:コラボ配信者(EXPANSION §3・§5)
  crew: {
    maxOn: 3, maxBench: 2, benchFan: 0.5, fanSec: 5,
    rusu: { per: 50, div: 10, letterP: 0.08, letterI: 3 },                       // お留守番のサブ配信:祈り銭 50 × 絆 / 10 銭、まれに常連の親密度
    pair: { use: 30, strong: 60, win: 1, talk: 10, talkMax: 2, tete: 2, start: { 'pico+yu': 10 } },   // 仲 30 で連携技・60 で強く
    tete: { consec: 15, cover: 20, focus: 10, max: 100, heat: 15, u: 0.06, score: 35, strongU: 0.10 },
    charm: { p: 0.9, rounds: 2, pBoss: 0.4, roundsBoss: 1, hitOther: 0.3 },
    ban: { gearStep: 0 },
    omen: {},
  },
  // 拡張・段 3:配信デスク(EXPANSION §4・§5)。机は育つ(第1章クリア 3×2 → 第2章 4×2 → 第3章 4×3)。数字はここだけ(balancer が動かしてよい)
  desk: {
    size: [[1, 3, 2], [2, 4, 2], [3, 4, 3]],          // [その章をクリアすると, 幅, 高さ]
    presets: 3, autoNodes: 30000,
    mic: { per: 0.025, perBase: 0.02, capSyn: 0.05 },
    ring: { ei: 6 }, win2: { cand: 1, life: 2 }, voice: { min: 10, max: 30 },
    facecam: { heat: 1.5, hit: 0.3, flame: 3, flameSyn: 1, heatLoss: -10 },
    recsrv: { cands: 2, slots: 1, E: 0.05, compose: 20 },
    soundproof: { arashi: 0.6, zatsu: 0.6 }, sampler: { heat: 5 }, yoyaku: { v0: 1.08, syn: 1.05 },
    speaker: { life: 3, read: 3 }, tray: { p: 1.2, gold: 1.2 }, alarm: { bore: 15, tower: 10 }, ambient: { guard: 2, pull: 40, vmax: 1.1 },
    notice: { min: 5, u: 0.02 }, vote: { w: 2, win: 1.3, sec: 8, heat: 5 }, notifoff: { bad: 0.5, good: 0.7 },
    cam360: { clip: 1.3, spot: 1.3 }, green: { D: 1.10 }, honyaku: { vmax: 1.1, foreign: 0.2, rw: 1.2, rwSyn: 1.4 },
    delay: { clip: 0.6, life: 1, clipSyn: 0.8 }, crt: { dm: 1.3 }, chair: { long: 15 * 60, sleep: 0.8, sleepSyn: 0.8, fall: 0.15 },
    regSyn: 1.5, syn20: 0.2, stopSec: 120, drone: { r: 9 }, shopSell: 1,
  },
};

export const MUSIC = {                // 曲は名前で引く。魔王魂に差し替えるときはここだけ直す
  title: '38 - Intro',
  village: '33 - Calm Village',
  forest: '37 - Dark Forest',
  live: '31 - Sunny',
  battle: '17 - Fight',
  boss: '28 - Tension',
  settle: '1 - Adventure Begin',
  off: '27 - Chill',
  inn: '4 - Village',
  ending: '10 - Dark Castle',
  // 第2章(曲名だけ足す。音響班が差し替える)
  town2: '36 - Village',            // きつね坂の宿場(オフ)
  mori2: '37 - Dark Forest',       // 迷いの森(配信中のフィールド)
  lost: '13 - Mystical',        // 迷いの区画
  boss2: '28 - Tension',           // 大狸(中ボス・ボス)
  // 第3章(廃坑)
  town3: '26 - Lost Village',      // くろがね村(オフ)
  cave: '2 - The Cave',            // 廃坑・上層(配信中のフィールド)
  crypt: '40 - Crypt',             // 廃坑・下層(完全な暗闇)
  boss3: '14 - Curse',             // 第3章のボス
  // 第4章(砂漠の遺跡)。音響班が聞いて合わなければ入れかえてよい(名前だけ直す)
  town4: '20 - Good Time', desert: '23 - Road', ruins: '30 - Ruins', temple: '12 - Temple', battle4: '34  - Fight', boss4: '35 - Adventure', betray: '3 - Revelation', cook: '11 - Clearing', gard: '16 - Melancholia',
  // 第5章(百層の塔。CH5 §9。魔王魂は保留で Ninja Adventure の曲)
  town5: '9 - Quiet', tower: '19 - Ascension', towerDeep: '21 - Dungeon', towerAsa: '31 - Sunny', relay: '5 - Peaceful', clock: '32 - Manor', moon: '29 - Lament', luna5: '13 - Mystical', dream: '22 - Dream', battle5: '24 - Final Area', boss5: '10 - Dark Castle', endure5: '14 - Curse', dawn: '39 - Boat',
  song: '20 - Good Time',          // 歌枠の戦闘・カラオケ(120 BPM。輪をこの拍に合わせる。audio.js の BEAT)
};
// 第5章 塔(CH5 §2.10)
P.tower = {
  perMin: 8,
  starts: [[0, 0], [120, 15], [240, 30]],
  bands: [{ id: 'yoi', at: 0, zz: 0.8, v: 1.00 }, { id: 'shinya', at: 120, zz: 1.2, v: 1.10 }, { id: 'ushi', at: 240, zz: 2.0, v: 0.95 }, { id: 'ake', at: 360, zz: 2.4, v: 0.85 }, { id: 'asa', at: 480, zz: 0.6, v: 1.15 }, { id: 'hiru', at: 600, zz: 1.5, v: 0.90, decay: 0.02 }],
  zzRound: 0.3, zzRoundDeep: 0.45,
  down: { spot: 3, gold: 5, call: 8, tete: 15, nemuke: 30, coffee: 20, energy: 40, energyBack: 25, energyBackMin: 4, bed: 40, dawn: 25 },
  stage: { uto: 40, nemui: 70, genkai: 90 }, vis: { nemui: 7, genkai: 4 }, hit: -0.05, spd: -0.10, boke: 0.20,
  fall: { V: 0.30, Vsyn: 0.15, Vpillow: 0.20, battleV: 0.15, after: 35, afterBattle: 50, clockMin: 5, clip: 15, tt: 40 },
  tension: { shinya: { atk: 0.08, mag: 0.08, crit: 0.05, heatNat: -1 }, ushi: { atk: 0.15, mag: 0.15, crit: 0.08, def: -0.10 }, ushiMax: { at: 70, atk: 0.25, mag: 0.25, def: -0.20 },
    ake: { atk: -0.08, mag: -0.08, spd: -0.10, heal: 0.20, charm: 0.15 }, asa: { hp: 0.25, flow: 1.15, flowMin: 10 }, hiru: { atk: -0.05, mag: -0.05 }, enemyNight: { ushi: 0.10, asa: -0.15 } },
  nap: { zz: -50, tt: 60, V: -0.10 }, bed: { tt: 30 }, wait: { tt: 30, zz: 3 },
  chime: { heat: 6, big: 12 },
  board: { side: 0.45, emerg: 0.12, skip: 2 },
  floor: { scale: 0.004, retry: 20, eventP: 0.25 },
  goal: { 'tou:yoi': 30, 'tou:shinya': 60, 'tou:ake': 100 }, dsMul: 1.4, dawnP: 20, allNightP: 100,
  boss: { endureMin: 3, endureMax: 8, endureCap: 10, roundTT: 10, lullaby: 10, mercyLullaby: 2, vPerRound: 0.03, sunrise: { atk: -0.20, def: -0.30, hp: 0.25, zz: -25 } },
};
export const SFX = {
  accept: 'Menu/Accept', cancel: 'Menu/Cancel', move: 'Menu/Move1',
  hit: 'Hit & Impact/Hit1', crit: 'Hit & Impact/Hit5', impact: 'Hit & Impact/Impact',
  heal: 'Magic & Skill/Heal', magic: 'Magic & Skill/Magic1',
  coin: 'Bonus/Coin', gold: 'Bonus/Gold1', bonus: 'Bonus/Bonus', up: 'Bonus/PowerUp1',
  alert: 'Alert/Alert', live: 'Alert/Alert3', fire: 'Elemental/Fire', boom: 'Elemental/Explosion', bounce: 'Jump & Bounce/Bounce',
};
export const JINGLE = { levelup: 'LevelUp1', success: 'Success1', over: 'GameOver', secret: 'Secret1' };

// §8.5 道具・§9.3 敵・§4.3 お題は章ごとのデータ(data/chN/)にあり、章の登録表(chapters.js)が registry.js の入れ物に足す。ここからは同じ入れ物を取り出せる。
export { ITEMS, ENEMIES, ODAI, EQUIP } from './registry.js';
import { EQUIP as EQUIP_ } from './registry.js';
export { ODAI_BOSS } from './data/ch1/odai.js';
import './chapters.js';

// §8.4 スキル(第1章ぶん + 近いもの)。火の初見殺しは縦切りの都合で Lv4 に前倒し(S=37 の 2 回目の配信で火を使えるように)
export const SKILLS = {
  ki: { name: '気合い斬り', who: 'yu', lv: 1, mp: 3, tgt: 'one', kind: 'phys', pw: 150 },
  mie: { name: '見せ場の構え', who: 'yu', lv: 3, mp: 4, tgt: 'self', kind: 'charge', heat: 10 },
  fire: { name: '火の初見殺し', who: 'yu', lv: 4, mp: 6, tgt: 'one', kind: 'mag', pw: 150, elem: 'fire', firstMul: 1.5 },
  koku: { name: '告知ラッシュ', who: 'yu', lv: 7, mp: 6, tgt: 'rand3', kind: 'phys', pw: 70 },
  choi: { name: 'ちょい回復', who: 'pico', lv: 1, mp: 3, tgt: 'ally', kind: 'heal', pw: 120 },
  kaku: { name: '数字の確認', who: 'pico', lv: 1, mp: 0, tgt: 'one', kind: 'scan' },
  mato: { name: 'まとめて回復', who: 'pico', lv: 4, mp: 7, tgt: 'allies', kind: 'heal', pw: 80 },
  nusumu: { name: 'ぬすむ', who: 'mira', lv: 1, mp: 0, tgt: 'one', kind: 'steal' },
  haya: { name: '早切り', who: 'mira', lv: 1, mp: 4, tgt: 'one', kind: 'phys', pw: 90, hits: 2 },
};

// §4.7 常連(中身は registry.js。章の登録が第2章以降の常連を足すので、同じ 1 つの辞書をここから取り出す)
export { REGULARS } from './registry.js';

export const BOSS_ODAI_BOOST = { 'odai.within6': true };

// 謝罪配信(§6.5):5枠 × 部品(s=誠意, f=燃料)
export const APOLOGY = [
  { slot: '呼びかけ', parts: [
    { t: '本日は、おわびのために配信しています', s: 2, f: 0 }, { t: 'みなさん、聞いてください', s: 2, f: 0 },
    { t: '拝啓 水晶の向こうの皆様におかれましては', s: 1, f: 0 }, { t: 'えー、ご存じかと思いますが', s: 1, f: 0 },
    { t: 'まず、切り抜きの編集に悪意がありまして', s: 0, f: 2 }, { t: 'ていうか見てる側もタンスくらい漁りますよね?', s: 0, f: 3 } ] },
  { slot: '事実', parts: [
    { t: '人の家のタンスを開けたのは事実です', s: 2, f: 0 }, { t: '勝手に壺を割ってしまいました', s: 2, f: 0 },
    { t: '映っていた部分には誤りがありません', s: 1, f: 0 }, { t: '一連の行動について、説明いたします', s: 1, f: 0 },
    { t: '勇者のお約束だと思っていたんです', s: 0, f: 2 }, { t: '拾った人だって同罪では?', s: 0, f: 3 } ] },
  { slot: '謝罪', parts: [
    { t: '心から、申し訳ありませんでした', s: 2, f: 0 }, { t: 'ご迷惑をおかけしました。ごめんなさい', s: 2, f: 0 },
    { t: '深くお詫び申し上げる所存でございます', s: 1, f: 0 }, { t: '重ねて、陳謝いたします', s: 1, f: 0 },
    { t: '誤解を与えたなら、遺憾に思います', s: 0, f: 2 }, { t: '不快に思った人がいたなら、まあ、すみません', s: 0, f: 3 } ] },
  { slot: 'これから', parts: [
    { t: '持ち主のところへ行って、お詫びしてきます', s: 2, f: 0 }, { t: 'これからは、人の物に手を出しません', s: 2, f: 0 },
    { t: '今後の行動には、十分に気をつけます', s: 1, f: 0 }, { t: '再発防止に努めてまいります', s: 1, f: 0 },
    { t: '次からは映らないようにやります', s: 0, f: 3 }, { t: '話題になったので結果オーライですね', s: 0, f: 2 } ] },
  { slot: '締め', parts: [
    { t: '見てくれて、ありがとうございました', s: 2, f: 0 }, { t: '最後まで聞いてくれて、ありがとう', s: 2, f: 0 },
    { t: '以上をもちまして、謝罪とさせていただきます', s: 1, f: 0 }, { t: 'ご視聴、誠にありがとうございました', s: 1, f: 0 },
    { t: '次の配信も見てもらえたらうれしいです', s: 0, f: 2 }, { t: 'じゃ、切り抜かないでね?', s: 0, f: 3 } ] },
];

// 章ごとのしきい値表
export function subForLevel(L) { return L <= 1 ? 0 : Math.ceil(3 * Math.pow(L, 1.6) * Math.pow(1.1, L - 1)); }
export function levelFor(S) { let L = 1; while (L < P.lvMax && S >= subForLevel(L + 1)) L++; return L; }
export function statsAt(id, L) {
  const s = P.stats[id]; const r = s.init.map((v, i) => Math.floor(v + s.grow[i] * (L - 1)));
  return { hp: r[0], mp: r[1], atk: r[2], mag: r[3], def: r[4], spd: r[5], ei: r[6] };
}
// §8.3 装備:能力値は 基本値 + 装備の足し引き。member は save.party の 1 人({ id, equip:{w,a,x} })
export const GEAR_STATS = ['hp', 'mp', 'atk', 'mag', 'def', 'spd', 'ei'];
const STAT_JP = { hp: 'HP', mp: 'MP', atk: '攻', mag: '魔', def: '守', spd: '速', ei: '映え' };
export const gearText = e => [...GEAR_STATS.filter(k => e.stat && e.stat[k]).map(k => `${STAT_JP[k]}${e.stat[k] > 0 ? '+' : ''}${e.stat[k]}`), ...(e.clip ? [`切り抜かれ×${e.clip}`] : []), ...(e.startHeat ? [`開始熱量+${e.startHeat}`] : []), ...(e.teteStart ? [`てぇてぇ+${e.teteStart}`] : []), ...(e.setupLife ? [`設置+${e.setupLife}R`] : []), ...(e.charm ? [`魅了+${Math.round(e.charm * 100)}%`] : []), ...(e.banRed ? [`BAN-${e.banRed}`] : [])].join(' ');
export function gearOf(member) { const e = (member && member.equip) || {}; return ['w', 'a', 'x'].map(k => EQUIP_[e[k]]).filter(Boolean); }
export function statsFor(member, L) {
  const s = statsAt(member.id, L);
  for (const g of gearOf(member)) for (const k of GEAR_STATS) if (g.stat && g.stat[k]) s[k] += g.stat[k];
  s.hp = Math.max(1, s.hp); s.mp = Math.max(0, s.mp); for (const k of ['atk', 'mag', 'def', 'spd', 'ei']) s[k] = Math.max(1, s[k]);
  return s;
}
// 切り抜かれる確率への装備の倍率(地味な外套など)。パーティ全員ぶんの掛け算
export function gearClipMul(save) { let m = 1; for (const p of save.party) if (p.on !== false) for (const g of gearOf(p)) if (g.clip) m *= g.clip; return m; }
export const CHARS = Object.fromEntries(Object.entries(CREW).map(([id, c]) => [id, { name: c.name, sprite: c.sprite, face: c.face }]));
Object.assign(SKILLS, CREW_SKILLS);
export function skillsOf(id, L) { return Object.keys(SKILLS).filter(k => SKILLS[k].who === id && SKILLS[k].lv <= L); }

// ---- 第4章(CH4 §2.9・§7.5)。同時攻略(シェア σ・陣・キラ歩・砂嵐・鉢合わせ・妨害・裏切り)と料理配信の数値 ----
export const P_RACE = { s0: 0.30, min: 0.15, max: 0.85, mK: [0.70, 0.60], back: 0.01,
  main: 0.055, mainLost: -0.01, side: 0.05, clash: 0.08, clashGap: 15,
  battleSteps: 8, puzzleDelay: 25, sabo: { detour: 40, seen: 0.5, seen360: 0.8, sigma: -0.05, B: 8 },
  fair: { P: 20, bond: 5 }, raid: 0.04,
  storm: { every: 120, dur: 20, warn: 5, r: 3, sigma: 0.01, sigmaMax: 0.03 },
  betray: { at: 0.40, take: 0.30, mercy: 0.05, rounds: 2, tete: 40, gardAtk: 0.20, bossAtk: 0.85, back: 0.90, heat: 30 } };
export const P_COOK = { G: 1.1, hutHeal: 0.30, onePerStream: 1, ingrMax: 9, stepUp: 1.25,
  spot: { fail: 40, hirameki: 30, gotta: 35, togari: 20, yose: 25, balance: 25, hiden: 35, onigiri: 10 },
  yose: [0.7, 0.3], hiden: 0.7, afterBond: [3, 5] };
P.race = P_RACE; P.cook = P_COOK;
P.types.cook = { G: P_COOK.G };
