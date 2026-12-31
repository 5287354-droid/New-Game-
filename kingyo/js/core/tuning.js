// 調整する数字はここ(生き物ごとの数字は species.js、場は venues.js)。
export const T = {
  STEP: 1 / 60,
  TANK: { x: 4, z: 6.5, floorY: -2 },
  INNER: { x: 3.75, z: 6.25 },      // 生き物の中心が出ない箱
  CANCEL_Z: 6.6,
  // 見た目のずれ: 真上寄りのカメラ(高さ H、真下が z=zc)から、ポイの面 (y=poiY) に写した位置で当てる
  view: { H: 37, zc: 8.5, poiY: -0.255 },                    // これより手前ではなすと「やめる」

  poi: {
    R: 1.0, reach: 0.88,
    sink: 0.25, moonSink: 0.15, maxSoakSpeed: 6,        // 沈む途中は魚が乗らない
    lift: 0.18, cooldown: 0.45, moonCooldown: 0.4, follow: 28, velSmooth: 14,
    wetRate: 0.05, wetSpeed: 0.08, dryRate: 0.25, freshWet: 0.05,
  },
  paper: { wetLoss: 0.62, wear: 0.3, spent: 0.8, warn: 0.75, kigenMin: 0.85, kigenMax: 1.15, waveAmp: 0.12, jitter: 0.03 },
  load: { base: 0.65, center: 0.45, rel: 0.45, relFull: 3 },
  odai: { coins: 5, total: 8, bonus: 30 },
  sep: { min: 0.45, small: 0.2, bigLen: 1.3 },
  hintWait: 4,                      // 水に入れたまま何秒で「桶へ引けば」
  multiBonus: { 3: 1, 4: 3, 5: 6 },
  turn: 1.2,                        // 場が替わる演出の秒数
  push: { speed: 5.5, decay: 6 },   // 紙が入る水の勢いで、輪の中の生き物が流れる

  // 警戒(設計 18 章)。距離はポイの「輪(円の縁)」から、体長を単位に測る
  alert: {
    flee: 0.7, decay: 0.6, splash: 0.4, splashRange: 2.2, tearSplash: 0.7,
    blind: 140,                     // 後ろの見えない角度(度)
    notice: 1.0,                    // 輪がこの体長ぶんまで近づいてくると身をひるがえす
    delay: 0.09,                    // 気づいてから蹴り出すまで
    approach: 0.12,                 // 「寄ってくる」とみなすポイの速さ
    lat: 2.0,                       // 後ろから: 魚との速さの差がこれを超えると水の動きで気づく
    ride: [0.9, 1.6],               // 紙の上でそわそわするまで
    together: 0.7, togetherRate: 0.45,  // 一緒に進んでいる時は、ゆっくりしか そわそわしない
    onIn: 0.85, onOut: 1.1,         // 紙に乗った/降りた(R の倍数)
    drop: 0.5, dropFar: 1.4,        // 水に入れた所(輪から)の散り方
    kick: 0.35, flee_: 1.05,         // 蹴る時間、逃げの全体
    burst: 3.6, burstRate: 2.3, burstMax: 4.6, glide: 5.0,  // 蹴り出しの速さと、滑りの止まり方(逃げはポイ 1 個ぶん)
    tiredTime: 5, tired: 0.45, dullBurst: 0.55, dullDelay: 3,   // 1 回逃げたら、次は鈍い
    loose: 0.45,                    // さわぎ・神輿・最初の場の警戒
    rival: 0.6,                     // 客のポイに対する近さの倍率
    ushiro: 0.75,                   // 後ろ寄せ: 重さの倍率
    ushiroTravel: 0.8, ushiroStart: 1.65, ushiroBoard: 1.0, ushiroBehind: 2.1, // ポイを滑らせた長さ、寄せ始め・乗った時の角度
    chainMax: 3,                    // おみごと連続の加点の上限
  },

  night: {
    coins: 20, omake: 3, venueTime: 35, warn: 5, maxTime: 1500,
  },
  pop: { min: 9, max: 16 },

  rival: { r: 0.8 },                // 客のポイの半径(プレイヤーは poi.R = 1)
  // 月が 2 つ満ちると、三匹目は数が減り、用心深く・すばしこくなる
  moon: { need: 3, time: 18, lastWary: 1.0, lastSpeed: 1.0, lastKeep: 1, lastDelay: 8, firstExtra: 4, firstDelay: 3, firstEase: 0.35, ease: 0.45 },
  leaveTime: 1.2,                   // 出ていく生き物が消えるまで
  maxCreatures: 40,                 // 出ていく途中も含めた上限
  mikoshiOthers: 16,                // 神輿のあいだ、子ガニ以外の数
  lantern: { need: 5 },
  mikoshi: { time: 20, beat: 2.6, burst: [5, 7], lastBurst: 10, maxAlive: 24, life: 6, value: 4, weight: 0.14, speed: 1.4, speed2: 2.1 },
  sawagi: { min: 18, max: 25, time: 18, kameSlow: 0.5, kameWet: 0.4, beat: 0.6, beatWindow: 0.13, beatLoad: 0.7 },
  spawn: {
    // カニは少なく(後半の場は 2 匹)。近づくと横へ走って、物かげで止まる
    kani: { keep: 1, late: 2, lateFrom: 4, delay: 34, more: 0.4 },
    tsuki: { delay: 24, richDelay: 9 },
    special: { times: [25, 90, 160, 230], stay: 32 },   // なまず・かめ・かえる
    fuku: { chance: 0.35, stay: 22 },
  },
  // かにの逃げ: react(輪からの距離)まで近づくと走る。走る速さ、止まるまで、その後しばらくは鈍い
  crab: { react: 0.7, speed: 4.2, time: 0.9, tired: 5 },
  nushi: { appear: 4, need: 8, reach: 1.0, tail: -1.9, head: 2.2, speed: 1.3, reward: 20, rivalEvery: [18, 30] },
  unlock: [
    { id: 'natsu', name: '町内の夏祭り', need: 0, wary: 1.0, moon: 0 },
    { id: 'hiru', name: '夏休みの昼さがり', need: 0, wary: 1.0, moon: 0 },
    { id: 'yoimiya', name: '神社の宵宮', need: 260, wary: 1.08, moon: 1 },
    { id: 'kawadoko', name: '川床', need: 680, wary: 1.1, moon: 0 },
    { id: 'yako', name: '夜行', need: 1200, wary: 1.18, moon: 1 },
  ],
};

// 紙(設計 11・26 章)。cost: 1 枚の値段(使いはじめに払う)、strength: 丈夫さの倍率、wet: 濡れる速さの倍率、mult: すくえた銭の倍率
export const PAPERS = {
  nami: { name: '並の紙', cost: 6, strength: 1, wet: 1, mult: 1 },
  atsu: { name: '厚紙', cost: 10, strength: 1.45, wet: 0.5, mult: 1, big: 0.7, plus: 1 },  // 大物に強い。二匹以上の加点 +1
  usu: { name: '薄紙', cost: 7, strength: 0.45, wet: 1, mult: 2, multi: 2.2 },           // 一匹なら得。二匹以上は 1 回きり
};
export const PAPER_FROM = 2;        // はじめての夜は 3 つ目の場から
