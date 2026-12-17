// 同接勇者 縦切り:数値と表をすべてここに置く。式は docs/dousetsu/SYSTEM_SPEC.md の § 番号に対応。
export const SAVE_V = 1;
export const KEY_PREFIX = 'dousetsu:';

export const P = {
  // §2 同接
  mvK: 0.25,                       // Mv = 1 + 0.25 log10(V+1)
  vfloorCap1: 120,                 // 第1章の初配信ご祝儀
  G: { 1: 4.0 },                   // 企画の格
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
  },
  start: { S: 3, coins: 30, bond: { pico: 20, gard: 0, mira: 10, nemu: 10 } },
  legendBase: { doutou: 40 },
  clipTop: 3, clipMin: 15,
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
};
export const SFX = {
  accept: 'Menu/Accept', cancel: 'Menu/Cancel', move: 'Menu/Move1',
  hit: 'Hit & Impact/Hit1', crit: 'Hit & Impact/Hit5', impact: 'Hit & Impact/Impact',
  heal: 'Magic & Skill/Heal', magic: 'Magic & Skill/Magic1',
  coin: 'Bonus/Coin', gold: 'Bonus/Gold1', bonus: 'Bonus/Bonus', up: 'Bonus/PowerUp1',
  alert: 'Alert/Alert', live: 'Alert/Alert3', fire: 'Elemental/Fire', boom: 'Elemental/Explosion', bounce: 'Jump & Bounce/Bounce',
};
export const JINGLE = { levelup: 'LevelUp1', success: 'Success1', over: 'GameOver', secret: 'Secret1' };

// §8.5 道具
export const ITEMS = {
  yakusou: { name: 'やくそう', price: 20, hp: 40 },
  kanpan: { name: '差し入れの乾パン', price: 60, hpAll: 30 },
  mizu: { name: '魔力の湧き水', price: 50, mp: 15 },
  kitsuke: { name: '気つけの鈴', price: 120, rev: 0.3 },
  dokukeshi: { name: 'どくけし草', price: 15, cure: true },
  nemuke: { name: '眠気ざましの実', price: 40, heat: 15, open: 'mori' },
};

// §8.4 スキル(第1章ぶん + 近いもの)。火の初見殺しは縦切りの都合で Lv4 に前倒し(S=37 の 2 回目の配信で火を使えるように)
export const SKILLS = {
  ki: { name: '気合い斬り', who: 'yu', lv: 1, mp: 3, tgt: 'one', kind: 'phys', pw: 150 },
  mie: { name: '見せ場の構え', who: 'yu', lv: 3, mp: 4, tgt: 'self', kind: 'charge', heat: 10 },
  fire: { name: '火の初見殺し', who: 'yu', lv: 4, mp: 6, tgt: 'one', kind: 'mag', pw: 150, elem: 'fire', firstMul: 1.5 },
  koku: { name: '告知ラッシュ', who: 'yu', lv: 7, mp: 6, tgt: 'rand3', kind: 'phys', pw: 70 },
  choi: { name: 'ちょい回復', who: 'pico', lv: 1, mp: 3, tgt: 'ally', kind: 'heal', pw: 120 },
  kaku: { name: '数字の確認', who: 'pico', lv: 1, mp: 0, tgt: 'one', kind: 'scan' },
  mato: { name: 'まとめて回復', who: 'pico', lv: 4, mp: 7, tgt: 'allies', kind: 'heal', pw: 80 },
};

// §4.7 常連
export const REGULARS = {
  nanashi: { name: '名無しの村人', color: '#9fd3c7', join: 'start' },
  haha: { name: 'はは', color: '#f2b8c6', join: 'start' },
  mayoi: { name: 'まよい人', color: '#c9c3ff', join: 'start' },
  migihidari: { name: 'みぎひだり', color: '#ffd35c', join: 'E09' },
  odaijin: { name: 'おだいじん', color: '#ffb84d', join: 'boss' },
  yakin: { name: 'ふくろう夜勤', color: '#8fb4ff', join: 'E15' },
};

// §9.3 敵。sprite: [フォルダ, ファイル, 行, [列...]] / boss は [フォルダ, 'Idle.png', フレーム幅]
export const ENEMIES = {
  mugon: { name: '無言勢スライム', hp: 66, atk: 10, mag: 0, def: 4, spd: 5, weak: { fire: 1.5 }, coins: 6, sprite: ['Monster/Slime3', 'Slime3.png'], scale: 6,
    hint: '放っておくと増えるらしい', toreko: '3ラウンド放置で99匹に分裂' },
  arashi: { name: '荒らしコウモリ', hp: 54, atk: 13, mag: 0, def: 3, spd: 14, weak: { wind: 1.5 }, coins: 8, sprite: ['Monster/BlueBat', 'SpriteSheet.png'], scale: 6,
    hint: '自分の荒らしを読み上げさせたい', toreko: '自分の荒らしコメントを2回見逃す→照れて逃げる' },
  shiji: { name: '指示厨ゴブリン', hp: 90, atk: 14, mag: 0, def: 6, spd: 8, weak: { fire: 1.5 }, coins: 10, sprite: ['Monster/Larva', 'Larva.png'], scale: 6,
    hint: '指示に従ってみる?', toreko: '自分の指示に2回従われる→岩にぶつかる' },
  sutema: { name: 'ステマ茸', hp: 78, atk: 8, mag: 10, def: 5, spd: 6, weak: { fire: 1.5 }, coins: 12, sprite: ['Monster/Mushroom', 'mushroom.png'], scale: 6,
    hint: '火に弱い。でも案件じゃないらしい', toreko: '火でとどめ→「案件じゃないです!」' },
  tensai: { name: '転載カラス', hp: 72, atk: 15, mag: 0, def: 4, spd: 16, weak: { thunder: 1.5 }, coins: 14, sprite: ['Monster/Owl2', 'Owl2.png'], scale: 6,
    hint: '切り抜きをくわえて逃げる', toreko: '逃げる前に倒す→名場面を取り返す' },
  samune: { name: 'サムネ詐欺ガエル', hp: 105, atk: 13, mag: 0, def: 5, spd: 9, weak: { ice: 1.5 }, coins: 20, sprite: ['Monster/Reptile2', 'Reptile2.png'], scale: 6, fake: 999,
    hint: '見た目ほど大きくない', toreko: '1ラウンドで倒す→本当の小ささが映る' },
  tanuki: { name: '寝落ちタヌキ', hp: 120, atk: 11, mag: 0, def: 7, spd: 4, weak: { light: 1.5 }, coins: 15, sprite: ['Monster/Racoon', 'SpriteSheet.png'], scale: 6, asleep: true,
    hint: '寝ている。起こしてあげて', toreko: '眠っているうちにアピール→踊り出す' },
  anti: { name: 'アンチ', hp: 84, atk: 13, mag: 0, def: 5, spd: 8, weak: {}, coins: 10, sprite: ['Monster/Skull', 'SpriteSheet.png'], scale: 6,
    hint: '論破すると炎上が少し下がる', toreko: '論破' },
  doutou: { name: '同接泥棒スライム', hp: 260, atk: 40, mag: 30, def: 8, spd: 7, weak: { fire: 1.5 }, physMul: 0.8, coins: 120, boss: true, sprite: ['Boss/GiantSlime', 'Idle.png', 62, 52, 5], scale: 3,
    hint: '火が効く。取りこまれる前に', toreko: 'スライムの配信中に同時達成→同接逆転' },
};

// §4.3 お題カタログ(第1章の16本)
export const ODAI = [
  { id: 'odai.noheal', cat: 'forbid_heal', star: 2, text: ['回復なしで倒して', '回復禁止でいける?', '薬草つかったら負けな'], cond: { kind: 'forbid', match: { type: 'heal', side: 'ally' } }, coins: 60, weight: 10 },
  { id: 'odai.fire', cat: 'finish_elem', star: 1, text: ['最後は炎で', 'とどめは火で!'], cond: { kind: 'finish', match: { elem: 'fire' } }, coins: 30, weight: 10, needs: ['party.has:fire'] },
  { id: 'odai.3r', cat: 'within', star: 2, text: ['3ターン以内で', '3ターンで終わらせて'], cond: { kind: 'within', rounds: 3 }, coins: 50, weight: 10 },
  { id: 'odai.1r', cat: 'within', star: 4, text: ['1ターンで終わらせて', '一撃でいけるっしょ'], cond: { kind: 'within', rounds: 1 }, coins: 120, weight: 3 },
  { id: 'odai.hp10', cat: 'endstate', star: 4, text: ['HP1割で勝って', 'ギリギリで勝つの見たい'], cond: { kind: 'endState', hpRatioMax: 0.1 }, coins: 120, weight: 3 },
  { id: 'odai.nodmg', cat: 'forbid_dmg', star: 3, text: ['ノーダメで', '1回も殴られずに勝って'], cond: { kind: 'forbid', match: { type: 'dmg', toSide: 'ally' } }, coins: 80, weight: 6 },
  { id: 'odai.solo', cat: 'only', star: 3, text: ['勇者だけで戦って', 'ユウ1人でいけるよね'], cond: { kind: 'only', actor: 'yu' }, coins: 80, weight: 6 },
  { id: 'odai.pico', cat: 'finish_by', star: 2, text: ['ピコちゃんにとどめ', 'とどめはピコで'], cond: { kind: 'finish', match: { by: 'pico' } }, coins: 50, weight: 8 },
  { id: 'odai.appeal3', cat: 'count_appeal', star: 2, text: ['アピール3回して', 'もっと魅せて 3回'], cond: { kind: 'count', match: { cmd: 'appeal' }, min: 3 }, coins: 50, weight: 8 },
  { id: 'odai.noitem', cat: 'forbid_item', star: 1, text: ['道具なしで', 'アイテム使わないでね'], cond: { kind: 'forbid', match: { type: 'act', cmd: 'item' } }, coins: 30, weight: 10 },
  { id: 'odai.order', cat: 'sequence', star: 3, text: ['大きいやつから倒して', 'でかい順ね'], cond: { kind: 'sequence', byMaxHp: true }, coins: 80, weight: 8, needs: ['enemy.count>=2'] },
  { id: 'odai.guard', cat: 'count_guard', star: 1, text: ['1回ちゃんと防御して', '防御も見せて'], cond: { kind: 'count', match: { cmd: 'guard' }, min: 1 }, coins: 30, weight: 10 },
  { id: 'odai.crit', cat: 'finish_crit', star: 3, text: ['会心で決めて', 'クリで締めて'], cond: { kind: 'finish', match: { crit: true } }, coins: 80, weight: 6 },
  { id: 'odai.allalive', cat: 'endstate', star: 2, text: ['誰も倒れずに', '全員で帰ってきてね'], cond: { kind: 'endState', allAlive: true }, coins: 50, weight: 8 },
  { id: 'odai.field.view', cat: 'field_view', star: 2, scope: 'field', text: ['あの高い木の上、何かない?'], cond: { kind: 'reach', spotKind: 'view', steps: 80 }, coins: 60, weight: 10 },
  { id: 'odai.field.nochest', cat: 'field_chest', star: 1, scope: 'field', text: ['次の宝箱は開けずに進んで'], cond: { kind: 'nochest' }, coins: 30, weight: 6 },
];
ODAI.forEach(o => { o.scope = o.scope || 'battle'; o.minCh = 1; o.needs = o.needs || []; });

export const BOSS_ODAI_BOOST = { 'odai.within6': true };
export const ODAI_BOSS = { id: 'odai.boss6', cat: 'within', star: 3, text: ['9ターン以内に倒して', '取りこまれる前に倒して'], cond: { kind: 'within', rounds: 9 }, coins: 100, weight: 14, scope: 'battle', minCh: 1, needs: ['boss'] };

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
    { t: 'チャンネル登録もよろしくお願いします', s: 0, f: 2 }, { t: 'じゃ、切り抜かないでね?', s: 0, f: 3 } ] },
];

// 章ごとのしきい値表
export function subForLevel(L) { return L <= 1 ? 0 : Math.ceil(3 * Math.pow(L, 1.6) * Math.pow(1.1, L - 1)); }
export function levelFor(S) { let L = 1; while (L < P.lvMax && S >= subForLevel(L + 1)) L++; return L; }
export function statsAt(id, L) {
  const s = P.stats[id]; const r = s.init.map((v, i) => Math.floor(v + s.grow[i] * (L - 1)));
  return { hp: r[0], mp: r[1], atk: r[2], mag: r[3], def: r[4], spd: r[5], ei: r[6] };
}
export const CHARS = {
  yu: { name: 'ユウ', sprite: 'Character/Boy', face: 'Character/Boy' },
  pico: { name: 'ピコ', sprite: 'Character/Spirit', face: 'Character/Spirit' },
};
export function skillsOf(id, L) { return Object.keys(SKILLS).filter(k => SKILLS[k].who === id && SKILLS[k].lv <= L); }
