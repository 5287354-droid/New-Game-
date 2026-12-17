// コメントのテンプレ(§4.4)。[種類, 性格, タグ(すべて必要), 文]
// 種類: ouen 応援 / zatsu 雑談 / shiji 指示厨 / arashi 荒らし / neta ネタバレ
// 穴埋め: {enemy} {weak} {hero} {n} {spot} {item} {elem}
export const T = [];
const add = (k, p, tags, texts, extra = {}) => { for (const t of texts) T.push({ k, p, tags: tags ? tags.split(' ') : [], t, ...extra }); };

// ---- 応援 ----
add('ouen', 'genki', 'battle.start', ['きたー!{enemy}戦!', '{enemy}きたあああ', 'はじまった!がんばれー!', '待ってた!!', 'よっしゃいけー!']);
add('ouen', 'genki', 'crit', ['今の会心えぐ', 'クリきたー!!', '会心!会心!', 'いまのやばくない!?']);
add('ouen', 'genki', 'battle.win', ['勝ったー!!', 'ナイス!!', 'おつかれー!', 'つよい!!']);
add('ouen', 'genki', 'odai.clear', ['有言実行!!', 'お題クリアー!!', 'できたー!すごい!', 'やるじゃん!']);
add('ouen', 'genki', 'combo', ['寄り道の天才', 'また見つけた!', '寄り道うまい!']);
add('ouen', 'genki', 'v.up', ['人増えてる!', '同接{n}いった!', 'どんどん増えるじゃん', 'のびてる!のびてる!']);
add('ouen', 'genki', 'heat.high', ['神回の予感!', 'もりあがってきた!', 'きてるきてる!!']);
add('ouen', 'genki', 'boss', ['ボスだ!がんばれ!', 'ここが山場だー!']);
add('ouen', 'genki', 'spot.view', ['ひろーい!', 'きれい!!', 'いい景色!']);
add('ouen', 'genki', 'hero.hpLow', ['ユウ負けないで!', 'ピンチだ!がんばれ!', 'たえて!']);
add('ouen', 'genki', 'act.appeal', ['ポーズきまってる!', 'かっこいい!', 'もっとやって!']);
add('ouen', 'genki', null, ['がんばれー', 'いけいけ!', 'ファイトー!', 'みてるよー!', 'ユウくん応援してる']);
add('ouen', 'mukuchi', 'heat.high', ['神', '最高', 'いい']);
add('ouen', 'mukuchi', 'crit', ['つよ', 'おお', 'ナイス']);
add('ouen', 'mukuchi', 'battle.win', ['よし', 'おつ', 'うまい']);
add('ouen', 'mukuchi', null, ['ふぁいと', 'がんば', '応援', 'いけ']);
add('ouen', 'osekkai', 'hero.hpLow', ['ケガしてない?だいじょうぶ?', '無理しないでね', 'ちょっと休んだら?']);
add('ouen', 'osekkai', 'v.down', ['人が減っても、気にしないでね', '無理しなくていいよ']);
add('ouen', 'osekkai', null, ['ごはん食べた?', '水分とってね', '見てるよ、ゆっくりでいいよ', '足もとに気をつけて']);
add('ouen', 'shoken', 'battle.start', ['初見です!がんばって', '初見ですー、勇者さんなんだ']);
add('ouen', 'shoken', 'odai.clear', ['初見ですがすごい!', 'おお、本当にやった']);
add('ouen', 'kosan', 'v.up', ['昔は3人だったのにな…', '最初から見てた俺、鼻が高い']);
add('ouen', 'kosan', 'battle.win', ['成長したなあ', 'これは育つ配信']);
add('ouen', 'inaka', 'battle.win', ['すごかっちゃ!', 'やるっちゃねえ', 'えらい強かね']);
add('ouen', 'inaka', null, ['がんばりんしゃい', 'ええ配信やねえ']);
add('ouen', 'shinya', 'night', ['この時間の勇者、すき〜', 'ねむいけど見ちゃう〜', 'よなかの配信たすかる〜']);
add('ouen', 'shinya', null, ['みてる〜', 'いいぞ〜', 'がんば〜']);
add('ouen', 'rikutsu', 'v.up', ['同接{n}。伸びは前の配信の1.4倍', '視聴者数、順調に右肩上がり']);
add('ouen', 'rikutsu', 'crit', ['会心率はだいたい1割。今のは当たり', '今の一撃、守を半分無視してる']);
add('ouen', 'hiniku', 'battle.win', ['まあ、勝つとは思ってた', 'たまにはやるじゃん']);
// ---- 雑談 ----
add('zatsu', 'shoken', 'battle.start ch:1', ['初見です。勇者って配信するもんなの?', 'これ何のゲーム?', 'タイトルから来ました']);
add('zatsu', 'shoken', 'explore', ['初見です、BGMいいね', 'ここどこ?村?', '勇者の配信って意外と地味']);
add('zatsu', 'shoken', 'boss', ['初見だけどこいつ強そう', 'ボスの目が気になる']);
add('zatsu', 'shinya', 'explore.long', ['ねむ〜〜 どこいくの〜〜', 'ぼーっとみてる〜', 'あるいてるだけでたのしい〜']);
add('zatsu', 'shinya', 'night', ['この時間にこの森はこわい〜', 'よなかの森やばい〜']);
add('zatsu', 'shinya', 'battle.start', ['ばとるだ〜', 'ねむけがふっとんだ〜']);
add('zatsu', 'hiniku', 'odai.fail', ['口だけ勇者の誕生である', 'お題失敗は草', 'まあ難しいよね、言うだけなら']);
add('zatsu', 'hiniku', 'v.up', ['同接{n}で調子乗るなよ〜', 'のびてて草']);
add('zatsu', 'hiniku', 'battle.start', ['今日は何分もつかな', '開幕から地味']);
add('zatsu', 'osekkai', 'ransack', ['それ人んちのタンスでは……', 'あの、人の家ですよ…?', 'えっ、勝手に開けるの?']);
add('zatsu', 'osekkai', 'pot', ['壺は割らないほうが…', '壺の持ち主さん泣いちゃう']);
add('zatsu', 'inaka', 'spot.view', ['こげな景色、はじめて見たっちゃ', 'うちの村にもこげなとこあったばい', 'ええ眺めやね']);
add('zatsu', 'inaka', 'explore', ['のどかでええねえ', '村はええとこやけん']);
add('zatsu', 'kosan', 'explore', ['この村、昔はもっとにぎやかだったんだよ', '俺は初配信からずっといるからな']);
add('zatsu', 'kosan', 'v.full', ['昔は3人だったのにな', '満員だ…!古参は涙がでる']);
add('zatsu', 'rikutsu', 'explore', ['この村、60×50マスらしいよ', '歩数と同接は関係あるのか?']);
add('zatsu', 'rikutsu', 'heat.low', ['熱量が20を切ると同接が減るってさ', '地味な時間は同接が下がりやすい']);
add('zatsu', 'genki', 'spot.view', ['すごい景色!!', '絶景だー!']);
add('zatsu', 'genki', 'explore', ['おさんぽ配信いいね!', 'どこ行くのー?']);
add('zatsu', 'mukuchi', 'explore', ['ふむ', 'おさんぽ', 'いい天気']);
add('zatsu', 'mukuchi', 'spot.hidden', ['おお', '隠し', 'へえ']);
add('zatsu', 'osekkai', 'flame.on', ['みんな落ち着いて…', '燃えてるけど大丈夫?']);
add('zatsu', 'hiniku', 'flame.on', ['燃えてますねえ(ポップコーン)', '野次馬しに来ました']);
add('zatsu', 'kosan', 'flame.on', ['俺は最初から信じてたよ…たぶん', '炎上も配信者の通過儀礼']);
add('zatsu', 'shoken', 'flame.on', ['なんか燃えてるって聞いて来ました', '何があったの?']);
add('zatsu', 'genki', 'combo', ['寄り道たのしい!', 'つぎはどこ!?']);
add('zatsu', 'shinya', 'combo', ['よりみち〜、すき〜', 'さんぽ〜']);
// ---- 指示厨 ----
add('shiji', 'shiji', 'enemy.weak:fire', ['{enemy}は{weak}で殴れ', '火だ火!火を使え!'], { act: 'skill' });
add('shiji', 'shiji', 'hero.hpLow', ['回復しろって!', '薬草つかえよ!', 'ピコに回復させろ!'], { act: 'heal' });
add('shiji', 'shiji', 'explore.long', ['そこは右!右!', '北のほう行ってみろ', '戻って、さっきの道!']);
add('shiji', 'shiji', 'battle.start', ['まず防御しろ', 'とりあえず防御!', 'アピールしとけ', '先に殴れ先に!'], { act: 'any' });
add('shiji', 'shiji', 'boss', ['ボスはアピールで熱量上げろ', '火だ!ボスは火!', '吸い取られる前に殴れ']);
add('shiji', 'shiji', 'heat.low', ['もっとアピールしろ', '地味だぞ、アピール!'], { act: 'appeal' });
add('shiji', 'shiji', 'act.repeat', ['同じ技ばっかじゃん、変えろ', 'たまには防御しろ'], { act: 'guard' });
add('shiji', 'shiji', 'ransack', ['タンスは後ろ向きで漁れ', 'カメラに背を向けろって']);
add('shiji', 'shiji', null, ['はやく倒せ', '攻撃だ!', 'ガンガンいけ!', 'そこだ、たたかえ!'], { act: 'attack' });
// ---- 荒らし ----
add('arashi', 'hiniku', 'miss', ['外すのは才能', '当たらないねえ', '目つぶってる?']);
add('arashi', 'hiniku', 'act.repeat', ['同じボタンしか押せない勇者', '作業ゲーかな?']);
add('arashi', 'hiniku', 'v.down', ['同接{n}人で草も生えない', '人減ってて草']);
add('arashi', 'hiniku', 'battle.start', ['初戦敗退の予感', 'どうせ負けるでしょ', 'ザコ相手にドキドキ配信']);
add('arashi', 'hiniku', 'odai.accept', ['どうせ失敗するんでしょ', 'お題ふやすとボロが出るよ']);
add('arashi', 'hiniku', 'explore', ['歩いてるだけ配信', '地味すぎて寝た', '早送りしたい']);
add('arashi', 'hiniku', 'heat.low', ['盛り上がりゼロで草', '静かすぎる配信']);
add('arashi', 'hiniku', 'hero.hpLow', ['あ、これ負けるやつ', 'はい配信事故']);
add('arashi', 'hiniku', 'boss', ['ボス戦なのに同接それだけ?', '負け配信の予感']);
add('arashi', 'hiniku', 'ransack', ['不法侵入配信', '通報しました']);
add('arashi', 'hiniku', 'pot', ['壺割り勇者', '壺代払えよ']);
add('arashi', 'hiniku', null, ['つまんな', 'もう寝ていい?', 'さっさと終わらせろ', 'うーん…']);
// ---- ネタバレ(本文は伏せ字で出す。見ると弱点と撮れ高のヒントが出る) ----
add('neta', 'rikutsu', 'battle.start', ['{enemy}は3ターン放置すると増えるよ', '{enemy}の弱点は{weak}です', '{enemy}はこうすると面白い動きするよ', '{enemy}、実は撮れ高あるぞ']);
add('neta', 'rikutsu', 'boss', ['このボス、半分切ったら雰囲気変わるよ', 'ボスは{weak}が効く。あと撮れ高のコツがある']);
add('neta', 'kosan', 'battle.start', ['この敵、前に見たけど{weak}が弱点だよ', 'この敵は撮れ高の仕掛けがある']);
export const NETA_FALLBACK = ['ネタバレ注意'];

// ---- 常連の台詞(手書き) ----
export const REG_LINES = {
  nanashi: [
    ['', 'みてる'], ['battle.start', 'つぎ、みぎ'], ['crit', 'いまの、いい'], ['battle.win', 'よかった'], ['odai.clear', 'できた'], ['odai.fail', 'つぎがある'],
    ['spot.view', 'きれい'], ['explore', 'あるくの、すき'], ['heat.high', 'いいね'], ['boss', 'ここだ'], ['hero.hpLow', 'まだいける'], ['v.up', 'ふえた'],
    ['v.down', 'へってもみてる'], ['flame.on', 'ぼくはみてる'], ['combo', 'またみつけた'], ['night', 'よる、すき'],
  ],
  haha: [
    ['', 'ごはん冷めるよ'], ['', 'ちゃんと映ってる?'], ['battle.start', 'ケガしないようにね'], ['battle.win', 'さっきの技、かっこよかった、と父が'],
    ['hero.hpLow', 'もう帰っておいで'], ['explore', '早めに帰るのよ'], ['night', '夜は冷えるから、上着きなさい'], ['ransack', '人さまの家よ、やめなさい'],
    ['pot', '壺はごめんなさいしなさい'], ['flame.on', 'お母さん、なにがあったかわからないけど味方よ'], ['v.up', 'あら、人が増えたのね'],
    ['odai.clear', 'えらいえらい'], ['boss', '無理しなくていいからね'], ['spot.view', 'いい景色ね、お父さんも見てるわよ'],
  ],
  mayoi: [
    ['', 'まちがえて入ったけど、見てる'], ['battle.start', 'この世界の戦闘ってターン制なんだ'], ['battle.win', 'なるほど、HPが減ると不利なのか'],
    ['odai.accept', 'コメントがお題になるのか…ゲームだこれ'], ['odai.clear', 'お題って最初に報酬見えるのいいね'], ['heat.high', '熱量が高いと攻撃が強いのか、メモした'],
    ['explore', '歩くと同接が減るんだね。退屈ってことか'], ['spot.view', '撮れ高スポットって寄り道の報酬なんだ'], ['boss', 'ボスは吸い取り技を使うらしいよ(たぶん)'],
    ['ransack', 'タンスは映ると炎上するって聞いた'], ['combo', '寄り道コンボ、60歩以内がコツ'],
  ],
  migihidari: [
    ['', 'みぎ'], ['', 'ひだり'], ['battle.start', 'みぎ!'], ['explore', 'ひだり'], ['hero.hpLow', 'かいふく'], ['boss', 'ひ。ひ。ひ。'], ['enemy.weak:fire', 'ひ'],
  ],
  odaijin: [['', 'よき'], ['boss', 'よき'], ['battle.win', 'よき'], ['heat.high', 'よきかな'], ['odai.clear', 'よき']],
  yakin: [
    ['', '休憩中に見てる'], ['night', '夜勤あけです。おつかれ'], ['battle.start', '休憩あと5分、戦闘たのむ'], ['battle.win', 'ふくろうは見てた'], ['explore', '夜の森、静かでいいな'],
  ],
};
export const SYL = {
  genki: { a: ['ひな', 'そら', 'ぴか', 'れん', 'もも', 'ゆず', 'ここ', 'はる', 'みか', 'るる'], b: ['ちゃん', 'まる', 'ぽん', '☆', 'っち', 'りん'] },
  hiniku: { a: ['くろ', 'ななし', 'とおり', 'ふつう', 'ひま', 'しろ', 'あか', 'ざつ'], b: ['の人', '民', '@通りすがり', 'さん', 'ぬし'] },
  kosan: { a: ['ふる', 'げんだい', 'さいしょ', 'ながい', 'じじ', 'むかし'], b: ['参', '組', 'おじ', 'の主', 'クン'] },
  shoken: { a: ['はじめ', 'しょけん', 'ぴかぴか', 'ビギナー', 'つくし', 'まいご'], b: ['です', 'さん', 'くん', 'ちゃん', 'マン'] },
  shiji: { a: ['みぎ', 'ひだり', 'うえ', 'そこ', 'はやく', 'いけいけ'], b: ['さん', 'マスター', '先生', 'ぼう', '司令'] },
  rikutsu: { a: ['すうじ', 'ろんり', 'きろく', 'めも', 'ずかん', 'ひょう'], b: ['屋', 'の人', '博士', 'さん', '係'] },
  inaka: { a: ['のはら', 'たんぼ', 'やま', 'かわ', 'さと', 'だんご'], b: ['の民', 'ばい', 'ちゃ', 'どん', 'の人'] },
  shinya: { a: ['よなか', 'ふくろ', 'ねむい', 'ほし', 'つき', 'まくら'], b: ['〜', 'ぬ', 'さん', 'だよ〜', '族'] },
  osekkai: { a: ['おかん', 'ほけん', 'せわやき', 'あめちゃん', 'ひざかけ', 'ほっとく'], b: ['さん', 'の人', 'ママ', 'ばあば', 'くん'] },
  mukuchi: { a: ['ん', 'ぽつ', 'しずか', 'ひとこと', 'もく', 'ぼそ'], b: ['', 'さん', '氏', 'の人'] },
};
export const NG_WORDS = ['ばか', '死ね', 'ブス', 'デブ', 'ハゲ', 'きもい', 'キモい', '消えろ', 'ゴミ', '学歴', '国籍', 'YouTube', 'Twitch', 'ニコニコ', 'スパチャ', 'ツイッター', 'TikTok'];
