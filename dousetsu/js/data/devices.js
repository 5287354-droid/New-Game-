// 配信デスクの機材 26 種とシナジー 16 組(EXPANSION §4.2・§4.3)。数字は params.js の P.desk に置く。DOM を知らない。
// shape: 1 マス単位の座標(左上が 0,0)。■=1 マス、━=2 マス、┃┃━=3 マス一直線、L=3 マス、T=4、□=2×2、S=4、L4=4 マス L
// how: 手に入れる道。{k:'story'} 物語 / {k:'shop', shop, price} 店 / {k:'sponsor', sid} 案件 / {k:'spot', ...} 寄り道 / {k:'letter', reg} 常連の手紙
//   shop: 'inn' = 宿の雑貨(第1章) / 'kshop' = 宿場の雑貨屋(第2章) / 'chip' = チップの機材屋(第3章から。第3章はまだ無い)
// ch: その機材が手に入る章(これより前は店にも並ばない)
// icon: Ninja Adventure の既存のアイコン(assets/na/Items/…)。絵は描かない
// auto: おまかせの重み(night / vote / endure / boss は、その場面で足す点)
const S = {
  dot: [[0, 0]], two: [[0, 0], [1, 0]], line3: [[0, 0], [1, 0], [2, 0]], line4: [[0, 0], [1, 0], [2, 0], [3, 0]],
  L: [[0, 0], [0, 1], [1, 1]], T: [[0, 0], [1, 0], [2, 0], [1, 1]], sq: [[0, 0], [1, 0], [0, 1], [1, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]], L4: [[0, 0], [0, 1], [0, 2], [1, 2]],
};
const D = (id, n, name, shape, how, ch, icon, color, text, auto = {}) => ({ id, n, name, shape: S[shape], shapeName: shape, how, ch, icon: 'Items/' + icon, color, text, auto });

export const DEVICES = {
  mic: D('mic', 1, '定番マイク', 'dot', { k: 'story', where: '第1章をクリアする' }, 1, 'Object/Gourd.png', '#cfd8e8', '応援コメント 1 つごとのバフ +2% → +2.5%', { v: 5 }),
  ring: D('ring', 2, 'リングライト', 'dot', { k: 'shop', shop: 'inn', price: 180 }, 1, 'Symbol/Sun.png', '#ffe08a', '全員の映え +6', { v: 6 }),
  drone: D('drone', 3, 'ドローン', 'L', { k: 'spot', where: '第1章 裏の森の枯れ井戸(隠し部屋)', spot: 'f.dry' }, 1, 'Projectile/Shuriken.png', '#8fd3ff', '隠し撮れ高が見える:マップの撮れ高スポットが近づくと点で出る。戦闘で撮れ高行動のヒント 1 行', { v: 2 }),
  win2: D('win2', 4, '2窓モニター', 'two', { k: 'shop', shop: 'kshop', price: 600 }, 2, 'Object/ScrollEmpty.png', '#9fe0b8', 'コメント 2 つ同時:お題候補が同時に 3 本まで(受けられるのは 1 戦闘 2 本のまま)。候補の寿命 +2 秒', { v: 4 }),
  voice: D('voice', 5, 'ボイスチェンジャー', 'dot', { k: 'sponsor', sid: 'voice' }, 2, 'Equipment/Hat/MaskRaccoon.png', '#d9a4ff', '荒らし → 祈り銭:荒らしコメントをタップすると「声を変えて読む」。消えて 10〜30 銭(ブロックに数えない)', { v: 3 }),
  facecam: D('facecam', 6, '顔出しカメラ', 'sq', { k: 'shop', shop: 'chip', price: 1800 }, 3, 'Object/Mirror.png', '#ff9f9f', '熱量の上がり ×1.5。ただし 1 回で最大 HP の 30% 以上くらうと「顔が映った事故」(炎上度 +3・熱量 −10)', { v: 4 }),
  recsrv: D('recsrv', 7, '録画サーバー', 'line3', { k: 'shop', shop: 'chip', price: 1200 }, 3, 'Object/CrateEmpty.png', '#b8c4d6', '切り抜き編集の候補 +2 枚。枠が 4 つに(4 本目は評価 E に +0.05)', { v: 3 }),
  soundproof: D('soundproof', 8, '防音パネル', 'line3', { k: 'shop', shop: 'kshop', price: 500 }, 2, 'Resource/BarIron.png', '#9aa7b8', '静かな配信:荒らしの出る重み ×0.6、雑談 ×0.6', { v: 5 }),
  sampler: D('sampler', 9, 'サンプラー', 'L', { k: 'shop', shop: 'chip', price: 900 }, 3, 'Symbol/Note.png', '#ffd35c', 'アピールに効果音:熱量 +5。2 回目以降の減り(+8、+3)がなくなる', { v: 6 }),
  yoyaku: D('yoyaku', 10, '予約投稿ボット', 'dot', { k: 'sponsor', sid: 'yoyaku' }, 2, 'Object/Hourglass.png', '#a5c8ff', '次の配信の初期同接 V0 ×1.08', { v: 4 }),
  speaker: D('speaker', 11, '読み上げスピーカー', 'two', { k: 'shop', shop: 'kshop', price: 450 }, 2, 'Equipment/Hand/BraceletIron.png', '#ffb84d', '常連コメントの寿命 +3 秒。応援の読み上げが 1 ラウンド 3 回まで', { v: 3 }),
  tray: D('tray', 12, '祈り銭の受け皿', 'L', { k: 'shop', shop: 'chip', price: 1500 }, 3, 'Object/MoneyBag.png', '#f1c471', 'ふつうの祈り銭の来る率 +20%', { v: 3 }),
  alarm: D('alarm', 13, '寝落ち防止アラーム', 'dot', { k: 'shop', shop: 'inn', price: 150 }, 1, 'Equipment/Helmet/HatRoundRed.png', '#ff7a7a', '退屈の減りが始まる歩数 30 → 45', { v: 2 }),
  ambient: D('ambient', 14, '生活音マイク', 'S', { k: 'spot', where: '第6章 鳴き砂の隠し部屋' }, 6, 'Other/Moon.png', '#b9a7ff', '防御で熱量 −3 → +2。夜の企画では熱量 40 から同接が引かれる(50 → 40)', { v: 3, night: 4 }),
  notice: D('notice', 15, '告知スタンド', 'T', { k: 'sponsor', sid: 'notice' }, 3, 'Other/Letter.png', '#ffa0c4', '配信開始から 5 分間、1 分ごとに同接 +0.02u', { v: 4 }),
  vote: D('vote', 16, '投票ボタン', 'dot', { k: 'shop', shop: 'kshop', price: 400 }, 2, 'Action/Interact.png', '#7fe0c2', '多数決の重み ×2・選択肢 +1。民意に従ったときの報酬 ×1.3', { v: 2, vote: 7 }),
  hpmon: D('hpmon', 17, 'HP モニター', 'dot', { k: 'shop', shop: 'inn', price: 200 }, 1, 'Symbol/Heal.png', '#7fe08a', '敵の HP を常に数字で表示する', { v: 2 }),
  notifoff: D('notifoff', 18, '通知オフスイッチ', 'dot', { k: 'shop', shop: 'chip', price: 700 }, 3, 'Resource/GemGreen.png', '#8aa0a0', '悪いハプニングの重み ×0.5、良いハプニング ×0.7', { v: 2 }),
  cam360: D('cam360', 19, '360度カメラ', 'sq', { k: 'spot', where: '第4章 遺跡の隠し部屋' }, 4, 'Symbol/Vision.png', '#6fd8ff', '背を向けても映らなくならない:漁るのは必ず映る(切り抜き率 ×1.3)が、退屈の減りがなくなり、撮れ高スポットの同接 ×1.3', { v: 3 }),
  green: D('green', 20, 'グリーンバック', 'line3', { k: 'spot', where: '第2章 寄り道コンボを 5 まで伸ばす', combo: 5 }, 2, 'Equipment/Cloth/CapeGreen.png', '#5fe08a', '切り抜きの拡散 D ×1.10', { v: 3 }),
  honyaku: D('honyaku', 21, '翻訳字幕機', 'L4', { k: 'sponsor', sid: 'honyaku' }, 6, 'Object/Paper.png', '#ffe9a8', '同接の上限 Vmax ×1.1。お題候補の 2 割が外国語の札(読みにくいかわりに報酬 ×1.2)', { v: 3 }),
  delay: D('delay', 22, '遅延配信モジュール', 'two', { k: 'shop', shop: 'chip', price: 1400 }, 4, 'Object/Water.png', '#8aa6d6', '漁る行動の切り抜き率 ×0.6。そのかわりお題候補の寿命 −1 秒', { v: 1 }),
  crt: D('crt', 23, '古いブラウン管', 'dot', { k: 'spot', where: '第3章 廃坑の珍しい魔物', spot: 'u.eye' }, 3, 'Object/ScrollThunder.png', '#b0b0ff', '弾幕の文字のダメージ ×1.3(ボスの上限 3% はそのまま)', { v: 4 }),
  chair: D('chair', 24, 'ゲーミング椅子', 'L', { k: 'shop', shop: 'chip', price: 2000 }, 4, 'Equipment/Tool/Anvil.png', '#ff6a8a', '長すぎる配信の減りが 50 分 → 65 分から。耐久企画の眠気 ×0.8', { v: 2, endure: 6 }),
  cookcam: D('cookcam', 25, '料理用カメラ', 'two', { k: 'sponsor', sid: 'ryouri' }, 4, 'Food/Cook.png', '#ffb08a', '料理配信で料理の出来 +1 段、料理の名場面 +10', { v: 0 }),
  crystal: D('crystal', 26, '占いの水晶', 'dot', { k: 'letter', reg: 'hoshiyomi' }, 5, 'Resource/GemPurple.png', '#c9a0ff', '予言のお題の★ +1(報酬が上がる)。ルナのタロットで「月」が出ない', { v: 2 }),
};
export const DEVICE_IDS = Object.keys(DEVICES);

// 隣どうしのシナジー 16 組(1 辺以上で接していると足される)
export const SYNERGIES = [
  { n: 1, a: 'mic', b: 'soundproof', text: '応援のバフの上限 +10% → +15%' },
  { n: 2, a: 'drone', b: 'cam360', text: '珍しい魔物のシンボルもマップに点で出る' },
  { n: 3, a: 'voice', b: 'soundproof', text: '荒らしを変えた祈り銭 ×2' },
  { n: 4, a: 'facecam', b: 'ring', text: '「顔が映った事故」の炎上度 +3 → +1' },
  { n: 5, a: 'win2', b: 'speaker', text: '常連コメントの出る重み ×1.5(お題候補が増える)' },
  { n: 6, a: 'recsrv', b: 'green', text: '切り抜き候補に「合成」カード(絶景+名場面、名場面点 +20)が 1 枚' },
  { n: 7, a: 'vote', b: 'win2', text: '多数決の 5 秒が 8 秒に。民意に従ったときの熱量 +5' },
  { n: 8, a: 'tray', b: 'ring', text: '金の祈りの額 ×1.2' },
  { n: 9, a: 'yoyaku', b: 'notice', text: '次の V0 にさらに ×1.05' },
  { n: 10, a: 'alarm', b: 'chair', text: '耐久企画の眠気 さらに ×0.8。寝落ちしても同接 −30% → −15%' },
  { n: 11, a: 'ambient', b: 'soundproof', text: '夜の企画で Vmax ×1.1' },
  { n: 12, a: 'sampler', b: 'crt', text: 'アピールのたびに、熱量に関係なく弾幕が 1 発(ボスの上限 3% のまま)' },
  { n: 13, a: 'delay', b: 'voice', text: '漁る行動の切り抜き率 さらに ×0.8' },
  { n: 14, a: 'honyaku', b: 'win2', text: '外国語のお題の報酬 ×1.2 → ×1.4' },
  { n: 15, a: 'cookcam', b: 'ring', text: '料理の名場面 さらに +10。失敗料理でも効果が半分つく' },
  { n: 16, a: 'crystal', b: 'ambient', text: '予言が当たったとき熱量 +10' },
];

// 案件(スポンサーの依頼)。「まだやっていない遊びを試させる道案内」。進み方は desk.js の sponsorEvent が数える
//   ev: 数えるできごと。need 回で機材がもらえる。ch: その章から出る
export const SPONSORS = {
  voice: { id: 'voice', dev: 'voice', ch: 2, ev: 'shibari', need: 2, name: 'ボイスチェンジャーの案件', ask: '縛り企画を 2 回、守りきってほしい', who: '音響メーカー' },
  yoyaku: { id: 'yoyaku', dev: 'yoyaku', ch: 2, ev: 'edit', need: 3, name: '予約投稿ボットの案件', ask: '切り抜き編集を 3 回してほしい', who: '動画アプリ会社' },
  notice: { id: 'notice', dev: 'notice', ch: 3, ev: 'raid', need: 2, name: '告知スタンドの案件', ask: 'ハプニング「レイド」を 2 回受けてほしい', who: '看板屋' },
  honyaku: { id: 'honyaku', dev: 'honyaku', ch: 6, ev: 'vote', need: 3, name: '翻訳字幕機の案件', ask: '視聴者参加(多数決)の配信を 3 回してほしい', who: '海外の配信局' },
  ryouri: { id: 'ryouri', dev: 'cookcam', ch: 4, ev: 'cook', need: 1, name: '料理用カメラの案件', ask: 'ガルドの頼みで、料理配信を 1 回してほしい', who: 'ガルド' },
  uta: { id: 'uta', dev: null, gear: 'luna_mic', flag: 'got.lunamic', needFlag: 'E82', ch: 5, ev: 'song', need: 1, name: 'ルナの歌枠の案件', ask: '歌枠、一緒にやってみない? わたしを出して、12 拍 歌って', who: 'ルナ' },   // 報酬は装備(grantGear が got.lunamic を見て渡す)
};
