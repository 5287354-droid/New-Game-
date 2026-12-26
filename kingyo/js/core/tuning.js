// 調整する数字はここ(生き物ごとの数字は species.js、場は venues.js)。
export const T = {
  STEP: 1 / 60,
  TANK: { x: 4, z: 6.5, floorY: -2 },
  INNER: { x: 3.75, z: 6.25 },      // 生き物の中心が出ない箱
  CANCEL_Z: 6.6,
  // 見た目のずれ: 真上寄りのカメラ(高さ H、真下が z=zc)から、ポイの面 (y=poiY) に写した位置で当てる
  view: { H: 37, zc: 8.5, poiY: -0.255 },                    // これより手前ではなすと「やめる」

  poi: {
    R: 1.0, reach: 0.85, slipRing: 0.6, slipAlert: 0.6, slipChance: 0.5,
    lift: 0.18, cooldown: 0.45, moonCooldown: 0.4, follow: 28, velSmooth: 14,
    wetRate: 0.09, wetSpeed: 0.12, dryRate: 0.06, freshWet: 0.05,
  },
  paper: { wetLoss: 0.62, lo: 0.75, hi: 1.35, kigenMin: 0.85, kigenMax: 1.15, waveAmp: 0.12, jitter: 0.03 },
  load: { base: 0.65, center: 0.6, rel: 0.5, relFull: 3 },
  multiBonus: { 3: 1, 4: 3, 5: 6 },
  nearMissP: 0.35,

  alert: {
    range: 3.2, calmSpeed: 1.3, speedGain: 0.55, linger: 0.05, lingerRange: 1.1,
    enter: 0.22, decay: 0.45, flee: 0.7, splash: 0.55, splashRange: 2.4, tearSplash: 0.85,
    rivalScale: 0.45, fleeTime: [0.6, 1.1], tiredAfter: 2, tiredTime: 4, tiredScale: 0.25,
  },

  night: {
    coins: 20, omake: 3, venueTime: 35, warn: 3, maxTime: 1500,
  },
  pop: { min: 9, max: 16 },

  rival: { r: 0.8 },                // 客のポイの半径(プレイヤーは poi.R = 1)
  // 月が 2 つ満ちると、三匹目は数が減り、用心深く・すばしこくなる
  moon: { need: 3, time: 15, lastWary: 1.7, lastSpeed: 1.25, lastKeep: 1, lastDelay: 23, firstExtra: 4, firstDelay: 5 },
  leaveTime: 1.2,                   // 出ていく生き物が消えるまで
  maxCreatures: 40,                 // 出ていく途中も含めた上限
  mikoshiOthers: 16,                // 神輿のあいだ、子ガニ以外の数
  lantern: { need: 5 },
  mikoshi: { time: 20, beat: 2.6, burst: [5, 7], lastBurst: 10, maxAlive: 24, life: 6, value: 3, weight: 0.12, speed: 1.4 },
  sawagi: { min: 18, max: 25, time: 18, kameSlow: 0.5, kameWet: 0.4, beat: 0.6, beatWindow: 0.13, beatLoad: 0.7 },
  spawn: {
    kani: { keep: 2, delay: 26 },
    tsuki: { delay: 70, richDelay: 16 },
    special: { times: [25, 90, 160, 230], stay: 32 },   // なまず・かめ・かえる
    fuku: { chance: 0.35, stay: 22 },
  },
  nushi: { appear: 4, need: 8, reach: 1.0, tail: -1.9, head: 2.2, speed: 1.3, reward: 20, rivalEvery: [18, 30] },
  unlock: [
    { id: 'natsu', name: '町内の夏祭り', need: 0, wary: 1.0, moon: 0, flow: 0 },
    { id: 'yoimiya', name: '神社の宵宮', need: 250, wary: 1.08, moon: 1, flow: 0 },
    { id: 'kawadoko', name: '川床', need: 640, wary: 1.1, moon: 0, flow: 0.25 },
    { id: 'yako', name: '夜行', need: 1180, wary: 1.18, moon: 1, flow: 0.1 },
  ],
};
