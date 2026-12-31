// 画面に出す文章はここに集める(増やしたら tools/fonts.py で字を作り直す)
export const TITLE = '金魚夜行';
export const T = {
  go: '夜へ出かける', zukan: '図鑑', hachi: '金魚鉢', settings: '設定',
  back: 'もどる', close: 'とじる',
  pickSet: '今夜の縁日', pickSeat: 'すわる席', start: 'はじめる', locked: 'あと銭',
  seatNames: ['手前の席', '左の席', '右の席', '向かいの席'],
  noMoon: '月の子なし',
  rest: '休む', resume: 'つづける', soundOn: '音 あり', soundOff: '音 なし', howto: '操作のしかた',
  toBucket: '手前の桶へ引くと、\nやめる', modeRelease: 'はなしてすくう', modeButton: 'ボタンですくう', quit: '夜を切り上げる', quitAsk: 'もう一度たたくと、今夜はおしまい',
  quitHead: '今夜はおしまいにする?', keep: 'やめておく', saveFail: 'この端末には書き残せませんでした',
  scoop: 'すくう', coins: '銭',
  put: 'おく', near: 'よせる', release: 'はなす', press: 'おす',
  soon: (name) => `まもなく ${name}`, turn: (i, name) => `其の${kanji(i + 1)} ${name}`,
  big: { namazu: 'なまずの夕立', kame: 'かめの昼寝', kaeru: 'かえるの合唱', mikoshi: 'かに神輿', moon: '満月', nushi: '夜の主', nushiUp: '大あげ', fuku: '福亀' },
  board: '今夜の番付', resultEnd: 'ひと晩、おつかれさん', watched: '今夜は、ながめて帰った', nextSet: (name, n) => `次の縁日「${name}」まで あと${n}枚`, resultEarly: '銭がつきた。早じまいだ',
  tookHome: '持ち帰った銭', best: '今夜いちばん', iroMark: '色ちがい', nothing: '今夜は水をながめた。それもいい', caught: 'すくった生き物',
  newZukan: '図鑑に新しく', newSet: '開いた縁日', again: 'もう一夜', toBowl: '金魚鉢へ入れる', home: '帰る',
  bowlPick: '鉢へ入れる子をたたく', bowlFull: '鉢はいっぱい。金魚鉢で川へ放せる', bowlDone: '鉢に入れた', sheetDone: 'できた',
  zukanSeen: '見た', zukanCount: 'すくった数', zukanMax: 'いちばん大きい', zukanIro: '色ちがい', zukanIroYes: 'すくった', zukanIroNo: 'まだ',
  unknown: 'まだ見ぬもの', unknownNote: '夜のどこかにいるらしい',
  rareNote: { ahiru: '黄色いのが、たまに流れてくるらしい。', fuku: '甲羅にひと文字。めったに来ないが、来た晩は…', nushi: '花火の夜、水の底で大きなものが動くという。' }, prev: '前', next: '次',
  hachiEmpty: '鉢はからっぽ。夜にすくって連れて帰ろう', hachiHint: 'たたくと寄ってくる', release1: '川へ放す',
  papers: { nami: ['並の紙', 'ふつう'], atsu: ['厚紙', '長もち。大物に'], usu: ['薄紙', 'すぐ傷むが、銭は二倍'] },
  sheets: (n) => `${kanji(n)}枚`,
  paperSwap: '紙を替える', paperOpen: '右下の束をたたくと、紙が替わる', paperBack: '銭が足りない。並の紙にもどした', paperPoor: '銭が足りない', paperWait: '水から上げてから替える',
  odai: 'お題', stamp: '済', chase: '乗れば必ず取れる。\nつけすぎると破れる', left: 'あと', odaiResult: (n, all) => `お題 ${kanji(n) || '〇'}つ/${kanji(all)}つ`, odaiBonus: (n) => `八つそろった +${n}枚`,
  hints: { early: '沈むまで待ちな', front: '追えば、つかまる', drop: '離れて入れな', cancel: '桶へ引けば、やめられる', lantern3: 'あと二つで神輿だ', moon: (n) => `あと${kanji(n)}匹で満月`, beat: '拍で上げると紙が長もち', demekin_back: '後ろは見えてねえ' },
  oyaji: 'おやじ', setNote: { natsu: '朱の提灯の、いつもの縁日', yoimiya: '白い提灯と、朱の鳥居', kawadoko: '青竹の灯と、川の風', yako: '鬼火の提灯、紫の水', hiru: '風鈴の鳴る、昼の縁日' },
  nushiSeenAs: '会えた主', nushiNames: { sora: '空くじら', nishiki: '三色の錦鯉', gin: '白銀の鯉', ougon: '黄金の鯉', ryu: '黒い竜の鯉' },
  kazari: '飾り', kazariTitle: '鉢の飾り', purse: '持ち銭', buy: '買う', put2: '置く', stow: 'しまう', poor: '銭が足りない',
  volume: '音の大きさ', control: 'すくい方', lefty: '左きき', on: 'する', off: 'しない', quality: '画質',
  q: { auto: '自動', high: '高', mid: '中', low: '低' },
  erase: '記録を消す', erase1: 'ほんとうに消すかい', erase2: 'もう戻らないよ。消す', erased: 'まっさらにした',
  yatai: '屋台通り', shopNames: { shikake: '仕掛け屋', poi: 'ポイ職人', sodate: '育て屋', fuda: '寄進の札所' },
  again2: 'もう一度', bag: '懐', bagFull: '懐がいっぱい', using: '使用中', hold: '持つ', had: '済', later: 'あとで', plainPoi: 'いつものポイ',
  itemFx: { esa: '魚が集まる', nioi: '大物が 1 匹来る', yobi: '月の子が 3 匹来る', hanabi: '魚が止まり、銭 4 倍', dekapoi: '大きいポイで 1 回、銭 3 倍' },
  homes: 'すみか', holds: (n) => `${n}匹まで`, foodHead: 'えさ', food: 'えさ', foodFx: '食べた子は大きくなる', toPond: '鉢でまく',
  nest: '寝床', nestNeed: '大きく育った金魚が 2 匹いると使える', nestPick: '2 匹えらぶ', toNest: '寝床へ', nestBusy: '次の夜から帰ると、子が生まれる', nestWait: '子が生まれた。鉢がいっぱいで、寝床で待っている', welcome: '迎える',
  book: '品種帳', all: 'ぜんぶ', kifuNext: (n) => `次の段まで あと${n}枚`, kifuMax: '町はにぎやか', kifuGift: (n) => (n ? `夜のはじめの銭 +${n}` : '段が上がると、夜のはじめの銭 +1'),
  townUp: ['提灯がともった', 'のぼりと風車が出た', '太鼓やぐらが建った', '大鳥居が建った', '花火が上がる', '山車が通る'],
  born: '子が生まれた', bornWaiting: '子が生まれた。寝床で待っている', newGara: '品種帳に新しい柄', toYatai: '屋台通りへ寄る', feed: 'えさ', feedDone: 'みんな食べた', yourPoi: 'ポイ', gara: { sakura: '桜', yozora: '夜空', kinran: '金襴', sumie: '墨絵', garasu: '硝子', niji: '虹' },
  balloon: '水風船',
  glLost: '絵が出せなくなった。下の札で戻せるはず', glNone: 'このブラウザでは絵が出せない(WebGL2 が必要)', reload: 'もう一度開く',
};

// 昼の縁日では、夜の言葉を言いかえる
const HIRU = {
  go: '縁日へ出かける', itemFx: { esa: '魚が集まる', nioi: '大物が 1 匹来る', yobi: '日の子が 3 匹来る', hanabi: '魚が止まり、銭 4 倍', dekapoi: '大きいポイで 1 回、銭 3 倍' }, pickSet: '今日の縁日', noMoon: '日の子なし', quit: '今日は切り上げる', quitAsk: 'もう一度たたくと、今日はおしまい', quitHead: '今日はおしまいにする?',
  board: '今日の番付', resultEnd: '夏の一日、おつかれさん', watched: '今日は、ながめて帰った', best: '今日いちばん', nothing: '今日は水をながめた。それもいい', again: 'もう一日',
  hachiEmpty: '鉢はからっぽ。縁日ですくって連れて帰ろう',
  big: { moon: '日ざかり', nushi: '空くじら' },
  hints: { moon: (n) => `あと${kanji(n)}匹で日ざかり` },
};
export const say = (key, set) => (set === 'hiru' && HIRU[key] !== undefined ? HIRU[key] : T[key]);
export const sayIn = (group, key, set) => (set === 'hiru' ? HIRU[group]?.[key] : undefined) ?? T[group][key];

// 図鑑の解説(30 字まで)
export const ZUKAN = {
  wakin: '縁日の顔。赤い群れを見ると夏がくる。',
  medaka: '三匹で銭一枚。小さいが、なめるな。',
  demekin: '横はよく見える。うしろは、まるで。',
  ryukin: '長い尾が水にひらく。夜の振り袖さ。',
  shubunkin: 'まっすぐ速い。先回りして待ちな。',
  ranchu: '背びれがない。ころんと重たい宝。',
  chobi: '尾が蝶になった。めったに寄らない。',
  tosakin: '土佐の宝。影ひとつで逃げる臆病者。',
  tsuki: '水に月を映す子。三匹で満月になる。',
  kani: '甲羅の灯りが提灯にうつる。',
  namazu: 'こいつを上げると、空が泣きだす。',
  kame: 'こいつを上げると、時がまどろむ。',
  kaeru: 'こいつを上げると、合唱がはじまる。',
  haze: '止まって走る。止まった時がねらい目。',
  dojo: '雨の夜に列をなす。ひげが愛嬌。',
  upa: '昼寝の客。いつも笑っている顔。',
  zari: '後ろへ跳ぶ。追わず、尾から待て。',
  otama: '合唱の前座。足が出るのはまだ先。',
  fuku: '甲羅に福。会えた晩はついている。',
  nushi: '花火の夜、底から上がる大きな錦鯉。',
  hakuko: '宵宮の池の白い子。朱の狐もよう。',
  ayu: '川床の風のように速い。先を読め。',
  ebi: '後ろへ跳ぶ。尾の先で待て。',
  hone: '夜行の水に、骨だけで泳ぐ。',
  hinata: '日ざかりの子。三匹で水が照りかえす。',
  tancho: '白い体に赤い帽子。すまし顔の伊達者。',
  seibun: '青灰の地味者。影にまぎれて泳ぐ。',
  pinpon: 'まんまるの体で、ぷかぷか進む。',
  ahiru: '誰が浮かべた。拾えた日はついている。',
  sora: '入道雲が水に映り、くじらになる。',
  onibi: '青く燃える群れ。三匹で二枚。',
};
export const KIND_ORDER = ['wakin', 'medaka', 'demekin', 'ryukin', 'shubunkin', 'ranchu', 'chobi', 'tosakin', 'tsuki', 'kani', 'namazu', 'kame', 'kaeru', 'haze', 'dojo', 'upa', 'zari', 'otama', 'hakuko', 'ayu', 'ebi', 'hone', 'onibi', 'hinata', 'tancho', 'seibun', 'pinpon', 'ahiru', 'fuku', 'nushi'];
export const NAMES = { nushi: '夜の主', hakuko: '白狐', ayu: '鮎', ebi: '川えび', hone: '骨金魚', onibi: '鬼火めだか', hinata: '日の金魚', tancho: '丹頂', seibun: '青文魚', pinpon: 'ピンポンパール', ahiru: 'あひる', sora: '空くじら' };
const KAN = '〇一二三四五六七八九十';
export const kanji = (n) => (n <= 10 ? KAN[n] : (n < 20 ? '' : KAN[Math.floor(n / 10)]) + '十' + (n % 10 ? KAN[n % 10] : ''));

// 場が替わる時の、主役の一言(縁日ごと・場の順)
export const VENUE_LINES = {
  natsu: ['和金とめだかの刻', '出目金の刻', '琉金の刻', '朱文金、風に乗る', 'らんちゅうと、ざりがに', '蓮の下に、振り袖', '月の金魚が映る', '花火と、夜の主'],
  yoimiya: ['出目金の刻', '白狐がまぎれる', '琉金と白狐', '宵宮の白い子', '蝶尾と土佐金', '月の金魚が映る', '白狐の夜', '花火と、白銀の主'],
  kawadoko: ['鮎が走る', '和金と鮎', '川えびと蝶尾', '鮎の早瀬', '琉金と川えび', 'えびは後ろへ跳ぶ', '月の金魚が映る', '花火と、黄金の主'],
  hiru: ['朝顔と、和金', 'ラムネの泡、ピンポンパール', 'ひまわりと、丹頂', '木かげの青文魚', 'すいかが浮かぶ', '流れに乗る', '虹と、日の金魚', '夕焼けと、空くじら'],
  yako: ['骨金魚が浮かぶ', '蝶尾と骨金魚', '出目金と骨金魚', '鬼火の手水鉢', '鬼火と朱文金', '月のない水', '琉金と骨金魚', '青い花火と、黒い主'],
};
