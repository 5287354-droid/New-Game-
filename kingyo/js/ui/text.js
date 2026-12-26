// 画面に出す文章はここに集める(増やしたら tools/fonts.py で字を作り直す)
export const TITLE = '金魚夜行';
export const T = {
  go: '夜へ出かける', zukan: '図鑑', hachi: '金魚鉢', settings: '設定',
  back: 'もどる', close: 'とじる',
  pickSet: '今夜の縁日', pickSeat: 'すわる席', pickHint: '席をもう一度たたくと、始まる', locked: 'あと銭',
  seatNames: ['手前の席', '左の席', '右の席', '向かいの席'],
  noMoon: '月の子なし',
  rest: '休む', resume: 'つづける', soundOn: '音 あり', soundOff: '音 なし', howto: '操作のしかた',
  modeRelease: 'はなしてすくう', modeButton: 'ボタンですくう', quit: '夜を切り上げる', quitAsk: 'もう一度たたくと、今夜はおしまい',
  scoop: 'すくう', coins: '銭',
  put: 'おく', near: 'よせる', release: 'はなす', press: 'おす',
  hintRim: 'ふちで受けると、やぶれにくい', hintMoon: 'あと二匹で満月',
  reasons: { heavy: '重い', wet: '濡れすぎ', speed: '速すぎ', center: 'まんなかに乗った', edge: 'ふちの外', slip: 'すり抜けた' },
  multi: ['', '', '二匹', '三匹', '大漁'],
  big: { namazu: 'なまずの夕立', kame: 'かめの昼寝', kaeru: 'かえるの合唱', mikoshi: 'かに神輿', moon: '満月', nushi: '夜の主', nushiUp: '大あげ', fuku: '福亀' },
  board: '今夜の番付', resultEnd: 'ひと晩、おつかれさん', resultEarly: '銭がつきた。早じまいだ',
  tookHome: '持ち帰った銭', best: '今夜いちばん', iroMark: '色ちがい', nothing: '今夜は水をながめた。それもいい', caught: 'すくった生き物',
  newZukan: '図鑑に新しく', newSet: '開いた縁日', again: 'もう一夜', toBowl: '金魚鉢へ入れる', home: '帰る',
  bowlPick: '鉢へ入れる子をたたく', bowlFull: '鉢はいっぱい。金魚鉢で川へ放せる', bowlDone: '鉢に入れた', sheetDone: 'できた',
  zukanSeen: '見た', zukanCount: 'すくった数', zukanMax: 'いちばん大きい', zukanIro: '色ちがい', zukanIroYes: 'すくった', zukanIroNo: 'まだ',
  unknown: 'まだ見ぬもの', unknownNote: '夜のどこかにいるらしい', prev: '前', next: '次',
  hachiEmpty: '鉢はからっぽ。夜にすくって連れて帰ろう', hachiHint: 'たたくと寄ってくる', release1: '川へ放す',
  volume: '音の大きさ', control: 'すくい方', lefty: '左きき', on: 'する', off: 'しない', quality: '画質',
  q: { auto: '自動', high: '高', mid: '中', low: '低' },
  erase: '記録を消す', erase1: 'ほんとうに消すかい', erase2: 'もう戻らないよ。消す', erased: 'まっさらにした',
  glLost: '絵が出せなくなった。下の札で戻せるはず', glNone: 'このブラウザでは絵が出せない(WebGL2 が必要)', reload: 'もう一度開く',
};

// 図鑑の解説(30 字まで)
export const ZUKAN = {
  wakin: '縁日の顔。赤い群れを見ると夏がくる。',
  medaka: '三匹で銭一枚。小さいが、なめるな。',
  demekin: '横はよく見える。うしろは、まるで。',
  ryukin: '長い尾が水にひらく。夜の振り袖さ。',
  shubunkin: 'まっすぐ速い。先回りして待ちな。',
  ranchu: '背びれがない。重いからふちで受けろ。',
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
};
export const KIND_ORDER = ['wakin', 'medaka', 'demekin', 'ryukin', 'shubunkin', 'ranchu', 'chobi', 'tosakin', 'tsuki', 'kani', 'namazu', 'kame', 'kaeru', 'haze', 'dojo', 'upa', 'zari', 'otama', 'fuku', 'nushi'];
export const NAMES = { nushi: '夜の主' };
