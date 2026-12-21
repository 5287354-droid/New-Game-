// コラボ配信者(仲間)のデータ(EXPANSION §3):名簿・ファン層・てぇてぇ 14 組・仲間専用装備・ペア会話。何も import しない(params.js などから読まれる)。
// 加入のしかたは crew.js の joinCrew(物語の場面が呼ぶ)。ここは「表」だけ。

// 役 / 絵(Actor/Character/…) / 色(パーティの色・ファンの四角) / ファン層
// fan.kind: コメントの種類の重み(×)。ユウ・ピコは「基準」(第1・2章の調整はこの 2 人で測ったので 1 倍)。fan.cats: お題の cat の重み ×1.5
export const CREW = {
  yu:   { name: 'ユウ', role: '勇者', sprite: 'Character/Boy', face: 'Boy', color: '#e0394c', fanName: '見守り勢', fan: { kind: {}, cats: [] } },
  pico: { name: 'ピコ', role: '妖精マネージャー', sprite: 'Character/Spirit', face: 'Spirit', color: '#71ddee', fanName: '数字勢', fan: { kind: {}, cats: [] } },
  mira: { name: 'ミラ', role: '切り抜き職人の盗賊', sprite: 'Character/Cavegirl', face: 'Cavegirl', color: '#74a334', fanName: '切り抜き勢', fan: { kind: { zatsu: 1.2 }, cats: ['finish_by', 'finish_elem', 'finish_crit'] } },
  chip: { name: 'チップ', role: '機材職人の実況者', sprite: 'Character/EggGirl', face: 'EggGirl', color: '#ffe18d', fanName: 'やりこみ勢', fan: { kind: { neta: 1.5 }, cats: ['sequence', 'forbid_item'] } },
  luna: { name: 'ルナ', role: '夜の占い配信者', sprite: 'swap:luna', face: 'swap:luna', color: '#9a86e0', fanName: '夜の住人', fan: { kind: { ouen: 1.2, arashi: 1.2 }, cats: ['predict'] } },
  gard: { name: 'ガルド', role: '元英雄の剣士', sprite: 'Character/SamuraiBlue', face: 'SamuraiBlue', color: '#3a4a7a', fanName: '硬派勢', fan: { kind: { ouen: 0.8, arashi: 0.7 }, cats: ['forbid_dmg', 'count_guard'] } },
  kira: { name: 'キラ', role: '大手のトップ勇者', sprite: 'Character/Vampire', face: 'Vampire', color: '#e8dcb0', fanName: '大手勢', fan: { kind: { arashi: 1.3 }, cats: [], star: 1 }, slot: true },
};
export const CREW_IDS = Object.keys(CREW);
export const JOINABLE = ['pico', 'mira', 'chip', 'luna', 'gard'];   // いま遊べる範囲で加入する仲間(キラは第8章。枠だけ)
// お題 cat の読み(出演タブの「この 3 人で増えるお題の傾向」)
export const CAT_JP = { within: '◯ターン以内', count_appeal: '回数指定', count_guard: '防御', finish_by: 'とどめ指定', finish_elem: 'とどめ指定', finish_crit: '会心', sequence: '順番に倒す', forbid_item: '道具なし', forbid_dmg: 'ノーダメ', predict: '予言' };

// 能力(Lv1 の値と伸び。hp mp atk mag def spd ei)
export const CREW_STATS = {
  chip: { init: [30, 20, 9, 12, 8, 12, 8], grow: [6.5, 3.2, 1.8, 2.4, 1.8, 1.8, 1.2] },
  luna: { init: [32, 26, 6, 16, 7, 13, 16], grow: [6.0, 4.2, 1.0, 3.0, 1.5, 1.8, 2.0] },
  gard: { init: [60, 6, 18, 4, 14, 7, 4], grow: [12, 1.0, 3.3, 0.8, 2.8, 1.1, 0.6] },   // 第4章:元英雄の剣士(CH4 §5.1)。映えは絆 60 から伸びる(crew.js)
  kira: { init: [44, 18, 14, 12, 10, 14, 18], grow: [8.5, 2.6, 2.7, 2.2, 2.0, 1.8, 2.2] },   // 枠だけ(第8章)
};

// スキル(kind は battle の crewSkill が解く)。slot:true は「データの枠だけ」(使えない)
export const CREW_SKILLS = {
  camera: { name: '自走カメラ', who: 'chip', lv: 1, mp: 5, tgt: 'self', kind: 'camera', pw: 60, rounds: 3 },
  noise: { name: 'ノイズキャンセル', who: 'chip', lv: 1, mp: 4, tgt: 'self', kind: 'noise', rounds: 2 },
  spare: { name: '予備電源', who: 'chip', lv: 18, mp: 6, tgt: 'ally', kind: 'mpheal', frac: 0.2 },
  flare: { name: '照明弾', who: 'chip', lv: 24, mp: 8, tgt: 'alle', kind: 'flare', pw: 120, rounds: 2 },
  repair: { name: '修理', who: 'chip', lv: 30, mp: 0, tgt: 'self', kind: 'fix' },
  drone: { name: 'ドローン編隊', who: 'chip', lv: 38, mp: 14, tgt: 'self', kind: 'drone', pw: 50, rounds: 3 },
  godgear: { name: '自作の神機材', who: 'chip', lv: 48, mp: 22, tgt: 'self', kind: 'god', rounds: 3 },
  kiss: { name: '投げキッス', who: 'luna', lv: 1, mp: 6, tgt: 'one', kind: 'kiss', ban: 20 },
  tarot: { name: 'タロット 1 枚', who: 'luna', lv: 1, mp: 4, tgt: 'self', kind: 'tarot', rounds: 3 },
  soukao: { name: '素顔で話す', who: 'luna', lv: 999, mp: 0, tgt: 'self', kind: 'talk' },   // 第5章:50F の加入戦だけ(battleStart で足す)
  yomiage: { name: '日誌を読み上げる', who: 'yu', lv: 999, mp: 0, tgt: 'self', kind: 'talk' },   // 第5章:ボス戦だけ(日誌 5 枚以上)
  omen: { name: '星詠み', who: 'luna', lv: 30, mp: 3, tgt: 'alle', kind: 'omen' },
  veil: { name: '月光の帳', who: 'luna', lv: 34, mp: 10, tgt: 'allies', kind: 'veil', eva: 0.25, rounds: 2 },
  kissall: { name: '投げキッス・全体', who: 'luna', lv: 38, mp: 14, tgt: 'alle', kind: 'kiss', all: true, ban: 35 },
  thread: { name: '運命の糸', who: 'luna', lv: 44, mp: 12, tgt: 'one', kind: 'thread', rounds: 3 },
  moon: { name: '満ちる月', who: 'luna', lv: 52, mp: 26, tgt: 'alle', kind: 'moon', pw: 260, elem: 'dark' },
  perfect: { name: '完璧な企画', who: 'kira', lv: 1, mp: 10, tgt: 'self', kind: 'perfect', rounds: 3, slot: true },
  kingsword: { name: '王者の剣', who: 'kira', lv: 1, mp: 12, tgt: 'one', kind: 'phys', pw: 260, slot: true },
  smile: { name: '営業スマイル', who: 'kira', lv: 52, mp: 8, tgt: 'alle', kind: 'smile', slot: true },
  cold: { name: '笑わない目', who: 'kira', lv: 56, mp: 0, tgt: 'self', kind: 'coldeye', slot: true },
  zero: { name: '同接ゼロの剣', who: 'kira', lv: 60, mp: 30, tgt: 'one', kind: 'phys', pw: 420, slot: true },
};
// ガルドのスキル 8 つ(CH4 §5.1。S§8.4)。seiron=荒らし・アンチ系に ×2 / cover=かばう / counter=受けて反撃 / scar=HP を払って攻を上げる / heavy=強い一撃(次のラウンド動けない)
Object.assign(CREW_SKILLS, {
  seiron: { name: '正論', who: 'gard', lv: 1, mp: 5, tgt: 'one', kind: 'seiron', pw: 170 },
  shield: { name: '不器用な盾', who: 'gard', lv: 1, mp: 7, tgt: 'self', kind: 'cover', rounds: 2 },
  endure: { name: '黙って受ける', who: 'gard', lv: 18, mp: 6, tgt: 'self', kind: 'counter', rounds: 2, pw: 130 },
  scar: { name: '古傷', who: 'gard', lv: 24, mp: 0, tgt: 'self', kind: 'scar', rounds: 3, frac: 0.15 },
  jiwari: { name: '地割り', who: 'gard', lv: 30, mp: 10, tgt: 'alle', kind: 'phys', pw: 120, elem: 'phys' },
  oneshot: { name: '元英雄の一撃', who: 'gard', lv: 38, mp: 14, tgt: 'one', kind: 'heavy', pw: 520 },
  back: { name: '背中で語る', who: 'gard', lv: 44, mp: 12, tgt: 'allies', kind: 'back', rounds: 3 },
  second: { name: '二度目の英雄', who: 'gard', lv: 52, mp: 24, tgt: 'allies', kind: 'second', frac: 0.4, rounds: 3 },
});
export const CREW_KINDS = new Set(['seiron', 'cover', 'counter', 'scar', 'heavy', 'back', 'second', 'camera', 'noise', 'mpheal', 'flare', 'fix', 'drone', 'god', 'kiss', 'tarot', 'omen', 'veil', 'thread', 'moon', 'perfect', 'smile', 'coldeye', 'talk']);

// タロット 6 枚
export const TAROT = [
  { id: 'sun', name: '太陽', text: '味方全体の攻撃が上がった(3 ラウンド)' }, { id: 'tower', name: '塔', text: '味方全体の守りが上がった(3 ラウンド)' },
  { id: 'star', name: '星', text: '熱量 +15' }, { id: 'fortune', name: '運命の輪', text: '祈り銭が 1 件 入った' },
  { id: 'hermit', name: '隠者', text: '敵全体の足が鈍った(速さ −20%)' }, { id: 'moon', name: '月', text: '何も起きなかった…(「月」)' },
];

// ---- てぇてぇ連携技(§3.5)。key は名前の順に並べた "a+b"。lead = 能力を借りる側。fx は battle の teteDo が解く。v30 / v60 は仲 30 / 60 の値 ----
export const PAIRS = {
  'pico+yu': { n: 1, name: '二人三脚', ids: ['yu', 'pico'], lead: 'yu', fx: 'allphys', pw: [200, 200], heal: [0.15, 0.25], text: '全体に物理 P200 + 味方全体の HP を回復' },
  'mira+yu': { n: 2, name: '本編と切り抜き', ids: ['yu', 'mira'], lead: 'yu', fx: 'onephys', pw: [320, 380], clipX2: true, text: '単体に物理 P320。とどめなら名場面 ×2' },
  'mira+pico': { n: 3, name: '数字と編集', ids: ['pico', 'mira'], lead: 'pico', fx: 'crits', n3: [2, 3], text: '敵全体の HP を表示 + 次の 2 行動が会心' },
  'chip+yu': { n: 4, name: '配信開始ボタン', ids: ['yu', 'chip'], ch: 3, lead: 'yu', fx: 'allthunder', pw: [220, 220], god: [3, 3], text: '全体に雷 P220 + 設置の物が 3 ラウンド ×2' },
  'chip+mira': { n: 5, name: '編集部屋', ids: ['mira', 'chip'], ch: 3, lead: 'mira', fx: 'multi', pw: [80, 80], hits: [4, 6], text: '単体に P80 × 4 + 切り抜き候補 +1' },
  'chip+pico': { n: 6, name: '管理と機材', ids: ['pico', 'chip'], ch: 3, lead: 'pico', fx: 'mpall', frac: [0.2, 0.3], text: '味方全体の MP を回復 + 機材トラブルを直す' },
  'gard+yu': { n: 7, name: '師弟', ids: ['yu', 'gard'], lead: 'yu', fx: 'onephys', pw: [360, 420], half: 1.3, text: '単体に物理 P360(仲 60 で P420)。ユウの HP が半分以下なら ×1.3' },
  'gard+luna': { n: 8, name: '大人組', ids: ['gard', 'luna'], lead: 'luna', fx: 'guardup', needFlag: 'luna.awake', text: '味方全体 守 +25%・回避 +15%(3 ラウンド)。ルナの覚醒のあと' },
  'luna+mira': { n: 9, name: '占いと編集', ids: ['luna', 'mira'], lead: 'luna', fx: 'charmall', p: [0.5, 0.65], text: '敵全体を魅了(BAN は上がらない)' },
  'luna+nemu': { n: 10, name: '夜ふかし同盟', ids: ['luna', 'nemu'], lead: 'luna', fx: 'sleepall', slot: true, text: '(ネムが仲間になったら)' },
  'nemu+pico': { n: 11, name: '声なき会話', ids: ['pico', 'nemu'], lead: 'pico', fx: 'healall', slot: true, text: '(ネムが仲間になったら)' },
  'chip+nemu': { n: 12, name: '声の機材', ids: ['chip', 'nemu'], lead: 'chip', fx: 'x2magic', slot: true, text: '(ネムが仲間になったら)' },
  'gard+kira': { n: 13, name: '元英雄と現英雄', ids: ['gard', 'kira'], lead: 'kira', fx: 'onephys', pw: [450, 520], slot: true, text: '(第8章)' },
  'kira+yu': { n: 14, name: 'ライバル', ids: ['yu', 'kira'], lead: 'yu', fx: 'alllight', pw: [300, 360], slot: true, text: '(第8章)' },
};
export const pairKey = (a, b) => [a, b].sort().join('+');
export const PAIR_KEYS = Object.keys(PAIRS);

// ---- ペア会話(宿で聞く。1 組 2 本。1 本 +10)。少なめ ----
export const PAIR_TALKS = {
  'pico+yu': [
    [['ピコ', '今日の同接の推移を、グラフにしておきました。'], ['ユウ', 'ありがとう。……この谷のところ、なに?'], ['ピコ', 'ユウさんが壺を割ったところです。']],
    [['ユウ', 'ピコが数字を言うと、なんだか安心する。'], ['ピコ', '数字は、嘘をつきませんから。'], ['ピコ', '……でも、たまには、ユウさんの勘も信じます。']],
  ],
  'mira+yu': [
    [['ミラ', '今日の切り抜き、再生数が伸びてる。'], ['ユウ', 'どこが?'], ['ミラ', '勇者が転ぶところ。……編集の腕がいいだけ。']],
    [['ユウ', 'ミラの切り抜き、ぼくより上手に「ぼく」を見せるよね。'], ['ミラ', '……撮られる側が見えてないだけ。'], ['ミラ', 'いい顔してたよ、あのとき。']],
  ],
  'mira+pico': [
    [['ピコ', 'ミラさん、タイトルの文字数が多すぎます。'], ['ミラ', '長いほうが検索に引っかかる。'], ['ピコ', 'それは数字の根拠が……いえ、あります。くやしいです。']],
    [['ミラ', 'ピコの統計、使える。切り抜きの順番が決まった。'], ['ピコ', '……編集の勘も、数字に近いものだと知りました。']],
  ],
  'chip+yu': [
    [['チップ', 'ユウさんのマイク、型番が読めないんだけど。'], ['ユウ', '拾ったやつだから……'], ['チップ', 'なおしていい? 5 分で終わるから。']],
    [['チップ', '配信開始ボタン、作ってみた。押すと勝手に画面が派手になる。'], ['ユウ', 'それ、なにが起きるの?'], ['チップ', '……わたしにも、まだ分からない。']],
  ],
  'chip+mira': [
    [['ミラ', 'チップの編集機材、貸して。'], ['チップ', '貸すけど、壊さないで。型番 MR-04 は 1 台しかないから。'], ['ミラ', '壊さない。……たぶん。']],
    [['チップ', 'ミラの切り抜き、ノイズが少ない。どうやってるの?'], ['ミラ', '……企業秘密。'], ['チップ', '企業じゃないでしょ。']],
  ],
  'chip+pico': [
    [['ピコ', 'チップさん、机の配線は私が整理しておきました。'], ['チップ', 'えっ、私のコード、色で分けてたのに!'], ['ピコ', '色が 14 種類あったので、7 種類に統一しました。']],
    [['チップ', 'ピコの管理表、すごい。機材の寿命が全部わかる。'], ['ピコ', 'チップさんの機材が壊れにくいからです。……数字に出ています。']],
  ],
  'luna+mira': [
    [['ルナ', 'ミラ、今夜の占いは、「編集の神様はあなたに微笑む」よ。'], ['ミラ', '……占いって、そういうの言っていいの?'], ['ルナ', '言うだけなら、ただでしょう。']],
    [['ミラ', 'ルナの配信、切り抜いていい?'], ['ルナ', 'あら、いいわよ。顔は映さないでね。'], ['ミラ', '……了解。うまく隠して編集する。']],
  ],
};

// ガルド(第4章。CH4 §5.3):ペア会話 3 本。3 本目は料理配信のあとだけ。1 本 +5
PAIR_TALKS['gard+yu'] = [
  [['ガルド', '剣の持ち方が違う。……手を見せてみろ。'], ['ユウ', 'えっ、こう?'], ['ガルド', '力を入れるのは握る時じゃない。振りぬく時だ。'], ['ユウ', '……あ、軽い。']],
  [['ユウ', 'ガルドは、どうして配信をやめたの?'], ['ガルド', '……見られていると、正しいことが言えなくなる時がある。'], ['ユウ', '今は?'], ['ガルド', 'お前は、見られていても、逃げないだろう。']],
  [['ガルド', '鍋は、使ったら洗え。'], ['ユウ', 'さっきの料理、おいしかったのに。'], ['ガルド', '……うまかった。それとこれとは別だ。']],
];
PAIR_TALKS['gard+yu'].cap = 3; PAIR_TALKS['gard+yu'].add = 5; PAIR_TALKS['gard+yu'].need = (sv, n) => n < 2 || !!(sv.ch4 && sv.ch4.cooked && sv.ch4.cooked.n > 0);

// 第5章:ガルド×ルナ「大人組」のペア会話 3 本(+5 ずつ。3 本目はルナ覚醒のあと)。ミラ×ルナの 3 本目は 75F の「夢の切り抜き展」のあと
PAIR_TALKS['gard+luna'] = [
  [['ルナ', 'ガルド、夜ふかしにも作法があるのよ。まず、お茶。'], ['ガルド', '……俺は寝る。'], ['ルナ', 'あら。じゃあ、寝る作法を教えてあげる。'], ['ガルド', '……頼む。']],
  [['ルナ', 'その古傷、いつの?'], ['ガルド', '昔の配信の、置きみやげだ。'], ['ルナ', '編み物でね、傷あとに合わせた手袋を作ったことがあるの。……あなたの分、編もうか?'], ['ガルド', '……あたたかそうだな。']],
  [['ガルド', '朝は、苦手だ。'], ['ルナ', 'わたしもよ。……でも、朝日は 2 人で見ると、少し眠くなくなるわ。'], ['ガルド', '……そうか。']],
];
PAIR_TALKS['gard+luna'].cap = 3; PAIR_TALKS['gard+luna'].add = 5; PAIR_TALKS['gard+luna'].need = (sv, n) => n < 2 || !!(sv.flags && sv.flags['luna.awake']);
PAIR_TALKS['luna+mira'].push([['ミラ', '塔の切り抜き展、見た?自分の切り抜きが 額に入ってた。'], ['ルナ', '夢の中でも、編集してるのね。'], ['ミラ', '……見ていてくれた人の分だけ、額があった。']]);
PAIR_TALKS['luna+mira'].cap = 3; PAIR_TALKS['luna+mira'].add = 5; PAIR_TALKS['luna+mira'].need = (sv, n) => n < 2 || !!(sv.flags && sv.flags.E85);

// ---- 仲間専用の装備(§3.7)。who = その人だけ着けられる。grant = 手に入る条件(crew.js の grantGear が毎回見る)
//   grant.kind: 'join'(その人が加入したとき)/ 'bond'(絆 n 以上)/ 'pair'(ペアの仲 n 以上)/ 'chapter'(その章をクリア)
// 効果の語(stat のほか): charm = 魅了の率 +/ banRed = BAN の上がりを −(ぶん)/ setupLife = 設置の物が残るラウンド +/ startHeat = 戦闘のはじめの熱量 + / teteStart = てぇてぇゲージのはじまり +
export const CREW_EQUIP = {
  gard_saya: { name: 'ガルドの古い鞘', slot: 'x', who: 'gard', price: 0, stat: { def: 6 }, counterP: 80, text: 'ガルド専用。守 +6、かばうと反撃(P80)', grant: { kind: 'join', who: 'gard' } },
  gard_haori: { name: '砂除けの陣羽織', slot: 'a', who: 'gard', price: 0, stat: { def: 10, hp: 40 }, text: 'ガルド専用。遺跡・上層の宝物庫にあった', grant: { kind: 'flag', flag: 'got.haori' } },
  yu_tasuki: { name: 'はじまりのたすき', slot: 'x', who: 'yu', price: 0, stat: { atk: 2, ei: 4 }, startHeat: 10, text: 'ユウ専用。第1章を終えた朝に、ピコが縫い直してくれた', grant: { kind: 'chapter', n: 1 } },
  yu_futari: { name: '二人三脚のおそろい', slot: 'a', who: 'yu', price: 0, stat: { def: 3, hp: 8 }, teteStart: 20, text: 'ユウ専用。ピコとの仲が深まると手に入る', grant: { kind: 'pair', key: 'pico+yu', n: 30 } },
  pico_memo: { name: '数字のメモ帳', slot: 'x', who: 'pico', price: 0, stat: { mag: 3, ei: 2 }, text: 'ピコ専用。絆 40 のおくりもの。びっしり数字', grant: { kind: 'bond', who: 'pico', n: 40 } },
  pico_flag: { name: 'ピコの小さな旗', slot: 'w', who: 'pico', price: 0, stat: { mag: 4, mp: 6 }, teteStart: 10, text: 'ピコ専用。絆 60 のおくりもの。旗に「同接」の字', grant: { kind: 'bond', who: 'pico', n: 60 } },
  mira_hasami: { name: '切り抜き用のハサミ', slot: 'w', who: 'mira', price: 0, stat: { atk: 3, spd: 2 }, text: 'ミラ専用。仲間になった日にもらった', grant: { kind: 'join', who: 'mira' } },
  mira_hood: { name: 'ミラの黒いフード', slot: 'a', who: 'mira', price: 0, stat: { def: 3, spd: 2 }, clip: 0.9, text: 'ミラ専用。ユウとの仲が深まると手に入る(切り抜かれにくい)', grant: { kind: 'pair', key: 'mira+yu', n: 30 } },
  chip_spanner: { name: 'チップのスパナ', slot: 'w', who: 'chip', price: 0, stat: { atk: 3, mag: 2 }, setupLife: 1, text: 'チップ専用。設置の物が 1 ラウンド長く残る', grant: { kind: 'join', who: 'chip' } },
  chip_helmet: { name: '型番入りヘルメット', slot: 'a', who: 'chip', price: 0, stat: { def: 4, hp: 10 }, text: 'チップ専用。ユウとの仲が深まると手に入る(型番が 3 つ書いてある)', grant: { kind: 'pair', key: 'chip+yu', n: 30 } },
  luna_amibou: { name: '夜明けの編み棒', slot: 'x', who: 'luna', price: 0, stat: { mag: 6, ei: 8 }, text: 'ルナ専用。魔 +6、映え +8、ダウナーの減りを受けない(覚醒のあと)', grant: { kind: 'flag', flag: 'luna.awake' } },
  luna_mic: { name: '月のマイク', slot: 'a', who: 'luna', price: 0, stat: { ei: 3 }, charm: 0.05, text: 'ルナ専用。魅了 +5%、歌枠の判定の幅 +10%', grant: { kind: 'flag', flag: 'got.lunamic' } },
  luna_shawl: { name: 'ルナのショール', slot: 'a', who: 'luna', price: 0, stat: { def: 2, mag: 3 }, charm: 0.1, banRed: 5, text: 'ルナ専用。魅了の率 +10%、BAN の上がり −5', grant: { kind: 'join', who: 'luna' } },
  luna_pin: { name: '三日月のかんざし', slot: 'x', who: 'luna', price: 0, stat: { mag: 4, ei: 6 }, text: 'ルナ専用。絆 20 のおくりもの', grant: { kind: 'bond', who: 'luna', n: 20 } },
};

// ---- 加入の場面(場所は crew.js の checkCrewJoins が決める) ----
export const JOIN_TEXT = {
  chip: [
    ['', '(夜。宿の前で、だれかが ガチャガチャ やっている。)'],
    ['チップ', '……あ、ごめん。ユウさん、だよね。くろがね村の鍛冶屋の、チップ。'],
    ['チップ', '配信、見た。マイクの型番が読めなかった。直させて。お金はいらない。'],
    ['ピコ', '機材レビュー配信をしている、同接 2 人の実況者さんです。……私は、ちゃんと数えています。'],
    ['チップ', '2 人じゃなくて、3 人に増えた日もあるから!'],
    ['', 'チップが 仲間に加わった!(設置の物で、毎ラウンド戦ってくれる)'],
  ],
  luna: [
    ['', '(夜のきつね坂。宿の窓に、紫の灯りが ひとつ。)'],
    ['ルナ', '……こんばんは、勇者さん。星が、あなたの名前を呼んでいたの。'],
    ['ルナ', '占い配信をしているわ。同接は、夜のあいだだけ、ちょっと多いのよ。'],
    ['ピコ', '配信院の「自動判定」が、よく誤作動する人です。気をつけてください。'],
    ['ルナ', 'ふふ。大げさね。……ねえ、あなたの配信、夜の枠で借りてもいい?'],
    ['', 'ルナが 仲間に加わった!(魅了と運。投げキッスは BAN ゲージが上がる)'],
  ],
};
// 宿の会話(少なめ。ルナ・チップ)。絆 +10(1 回だけ)
export const INN_TALKS = {
  chip: { id: 'chip.t1', q: 'チップ「ユウさんの配信機材、いつ買いかえる?」', opts: [['チップが直してくれたから、まだ使う', 10, 'チップ「……うん。じゃあ、型番を覚えておく。」'], ['新しいのを買おう', 6, 'チップ「いいの? それなら、いいやつを一緒に選ぼう!」'], ['わからない', 3, 'チップ「そっか。じゃあ、わたしが勝手に直しとく。」']] },
  luna: { id: 'luna.t1', q: 'ルナ「朝のわたし、見たい?」', opts: [['見たい', 10, 'ルナ「……そうね。朝は、編み物をしているの。ひみつよ。」'], ['夜のルナがいい', 6, 'ルナ「ふふ。ありがとう。……でも、朝も、悪くないのよ。」'], ['どっちも', 8, 'ルナ「欲ばりな勇者さん。」']] },
};

// ---- 予言のお題(§3.3。ルナが出ているときだけ。当たれば ★2 相当、外れても失敗の減りは ★1 相当) ----
export const ODAI_CREW = [
  { id: 'odai.predict.crit', cat: 'predict', star: 2, failStar: 1, text: ['次のラウンド、会心が出る', 'つぎ、クリ出るでしょ'], cond: { kind: 'predict', what: 'crit' }, coins: 50, weight: 8, needs: ['crew:luna'] },
  { id: 'odai.predict.weak', cat: 'predict', star: 2, failStar: 1, text: ['次のラウンド、弱点つくね', '弱点つけるほうに賭ける'], cond: { kind: 'predict', what: 'weak' }, coins: 50, weight: 6, needs: ['crew:luna'] },
  { id: 'odai.predict.kill', cat: 'predict', star: 2, failStar: 1, text: ['次のラウンドで 1 体は倒れる', '誰か落ちるに賭けた'], cond: { kind: 'predict', what: 'kill' }, coins: 50, weight: 8, needs: ['crew:luna'] },
];
