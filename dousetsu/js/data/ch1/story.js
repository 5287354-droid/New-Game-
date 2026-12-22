// 第1章の台詞とイベント(E01〜E18)。g は Game(core.js)。ここは文章と、できごとの順番だけ。

const PICO = 'ピコ';
export const L = (who, t) => ({ who, t });

export function eventE01(g) {
  g.say([
    L(PICO, 'おはようございます、ユウさん。今日が初配信です。まず数字の話をします。'),
    L(PICO, '配信中は「同接」、いま見ている人の数が、そのまま強さになります。'),
    L(PICO, 'いまは宿でも自宅でも配信していません。画面が静かなのは、そのためです。右上のゲージは、私との「絆」。'),
    L(PICO, 'まずは そこの机へ。水晶玉で配信院に通話して、配信許可をもらいます。(点滅する ▼ が行き先です)'),
  ]);
}
export const E02 = (g) => {
  g.say([
    L('係員', '配信許可ですね。はい、ユウさん、新人勇者ですね。'),
    L('係員', '規約は3つ。一、悪質な行いはBANになります。二、祈り銭の2割は上納。三、配信院の悪口は、ほどほどに。'),
    L(PICO, '許可が下りました。家の机で「企画会議」を開きましょう。'),
  ], () => { g.save.flags.E02 = true; g.toast('配信許可を もらった'); });
};
// 机の水晶玉の通話で配信許可をもらう(出張所まで往復しなくてよい)
export function eventE02call(g, then) {
  g.say([
    L(PICO, '水晶玉で配信院に つなぎます。'),
    L('係員', '配信許可ですね。はい、ユウさん、新人勇者ですね。規約は3つ。一、悪質な行いはBANになります。二、祈り銭の2割は上納。三、配信院の悪口は、ほどほどに。'),
    L(PICO, '許可が下りました。企画会議を開きましょう。'),
  ], () => { g.save.flags.E02 = true; g.toast('配信許可を もらった'); then && then(); });
}
export const TALK = {
  'office.clerk': g => { if (!g.save.flags.E02) E02(g); else g.say([L('係員', '配信、がんばってください。炎上は、ほどほどに。')]); },
  'inn.keeper': g => g.say([L('宿の人', 'いらっしゃい。泊まるなら、そこの受付へどうぞ。')]),
  'h4.obaa': g => g.say([L('おばあさん', 'うちのタンスはね、ばあちゃんの宝物がはいってるんだよ。見るだけならいいけどねえ。')]),
  'pico.home': g => g.say([L('ピコ', 'ここが配信部屋です。あの水晶玉が、みんなの画面につながっています。')]),
  'h6.boy': g => g.say([L('男の子', 'ユウ兄ちゃん、配信するの? 母ちゃんと見るね!')]),
  elder: g => {
    const sp = g.spotById('v.elder');
    g.say([
      L('村長', 'おお、ユウか。初配信とは めでたい。むかしむかし、この村の神殿には 祈りが集まっておってな…'),
      L('村長', '祈りが集まらんくなってから、もう百年。いまは水晶の向こうの みなさまが 祈ってくれる時代じゃ。'),
    ], () => { g.takeSpotIf(sp); });
  },
  baker: g => {
    const sp = g.spotById('v.bread');
    g.say([L('パン屋', 'おっ、配信中かい? ちょうど 焼きあがりだ!'), L('パン屋', 'ぱかっ… うわ! パンがはねた! 画面に映ったか!?')], () => { g.takeSpotIf(sp); g.giveItem('kanpan', 0); });
  },
  peddler: g => g.openShop(),
  priest: g => {
    const q = g.save.quests;
    if (q.temple === 'done') return g.say([L('神官見習い', 'おかげで神殿跡が きれいになりました。ありがとう。')]);
    if (q.temple === 'taken') {
      if ((q.templeLeaf || 0) >= 3) return g.say([L('神官見習い', 'すっかり きれいに! お礼です。'), L(PICO, '善行ですね。評判が上がって、炎上が少し下がりました。')], () => g.finishQuest('temple', 'kanpan'));
      return g.say([L('神官見習い', `落ち葉の山は あと ${3 - (q.templeLeaf || 0)} つ。神殿跡のあちこちに あります。`)]);
    }
    g.say([L('神官見習い', '神殿跡が 落ち葉だらけで… 3つの山を掃いてもらえませんか。'), L(PICO, '善行クエストです。炎上の影響を受けません。')], () => { q.temple = 'taken'; q.templeLeaf = 0; g.toast('クエスト「神殿跡の掃除」'); });
  },
  farmer: g => {
    const q = g.save.quests;
    if (q.goat === 'done') return g.say([L('農夫', 'ヤギは うちで元気だ。')]);
    if (q.goat === 'found') return g.say([L('農夫', 'おお、見つかったか! 南の井戸のそばに。ありがとう。'), L(PICO, '善行ですね。評判が上がりました。')], () => g.finishQuest('goat', 'yakusou'));
    if (q.goat === 'taken') return g.say([L('農夫', 'うちのヤギが 迷子に…。井戸の近くに いないかな?')]);
    g.say([L('農夫', 'うちのヤギが 迷子なんだ。さがしてくれんか?'), L(PICO, '善行クエストです。(ヤギ…ですか?)')], () => { q.goat = 'taken'; g.toast('クエスト「迷子のヤギ」'); });
  },
  pig: g => {
    const q = g.save.quests;
    if (q.goat === 'taken') g.say([L('ヤギ', 'ブヒ。'), L(PICO, 'ヤギ…ですね? 農夫さんに 知らせましょう。')], () => { q.goat = 'found'; g.toast('ヤギを 見つけた'); });
    else g.say([L('ヤギ', 'ブヒ。')]);
  },
  villager1: g => g.say([L('名無しの村人', '勇者さまの配信、うちの村の水晶でも 見られるんですよ。')]),
  child1: g => g.say([L('子ども', 'ねえねえ、タンスのなか見ると おこられるんだよ!')]),
};
export const SIGN = {};

// ----- 配信開始の前後 -----
export function eventE03(g, then) {
  g.say([
    L(PICO, '企画会議です。今日の企画は「初配信:村をおさんぽ」。'),
    L(PICO, '同接の上限は「登録者 × 旬度」。いまは3人なので、初回だけ ご祝儀で120人まで。'),
    L(PICO, '配信を始めると、家の前に出ます。村を歩いて、撮れ高スポットを探しましょう。'),
  ], then);
}
export function eventE04(g) {
  const f = g.feed;
  f.say({ kind: 'regular', regId: 'haha', name: 'はは', color: '#f2b8c6', text: '映ってる?', shown: '映ってる?', life: 14, hold: true });
  f.say({ kind: 'regular', regId: 'mayoi', name: 'まよい人', color: '#c9c3ff', text: 'まちがえて入った', shown: 'まちがえて入った', life: 14, hold: true });
  f.say({ kind: 'regular', regId: 'nanashi', name: '名無しの村人', color: '#9fd3c7', text: 'みてる', shown: 'みてる', life: 14, hold: true });
  g.say([L(PICO, '同接は 3人。親と、まちがえて入った人と、名無しの村人さん。ここから 増やしていきます。')]);
}
export function eventE05(g) {
  g.feed.say({ kind: 'ouen', name: '名無しの村人', color: '#9fd3c7', text: '▲ したのこめんと さわれる', shown: 'したのこめんと さわれる', life: 14, hold: true, tutorial: true });
  g.toast('コメントを タップすると 読み上げ。熱量が上がる');
}
export function eventE06(g) { g.say([L(PICO, 'ユウさん、それ、映ってますよ。タンスを開けるときは「背を向けて」カメラに映らないように、という手もあります。'), L(PICO, 'ただし背を向けると 画面が後頭部になって、同接がちょっと減ります。')]); }
export function eventE09(g) {
  if (g.save.flags.E09) return; g.save.flags.E09 = true;
  g.joinRegular('migihidari', { quiet: true });
  g.say([
    L('(コメント)', 'みぎひだり: みぎ'),
    L(PICO, '新しい常連さん「みぎひだり」さんです。指示厨の人は「→」のコメント。タップして従うと、その行動が強くなります。'),
    L(PICO, '無視して流してしまうと、次のラウンドは ちょっと弱くなります。'),
  ]);
}
export function eventE10(g) {
  if (g.save.flags.E10) return;
  g.say([L(PICO, '前方に荒らしコウモリです! 「×」の荒らしコメントは、タップでブロックできます。'), L(PICO, 'ただし、無料は3回まで。4回目からは「器が小さい」と評判が下がります。')], () => {
    g.save.flags.E10 = true; const s = g.activeSymbols('uramori').find(x => x.id === 'f.e10'); if (s) g.bump(s);
  });
}
export function eventE11(g, weak) {
  g.live.recommended = true;
  g.live.gainU(weak ? 0.05 : 0.10, 0, { why: 'recommend' });
  g.say([L('システム', '「おすすめ」に のりました!' + (weak ? '(ちょっとだけ)' : '')), L(PICO, '同接が 大きく伸びています。この調子です!')]);
  g.sfx('up');
}
export function eventE12(g, then) {
  g.say([
    L(PICO, 'ここは「沢のほとりの小屋」。配信のカメラは止めて、休憩中の静止画を流しています。'),
    L(PICO, '休憩が長いと 同接が少しずつ減ります。セーブも ここでできます。'),
    L(PICO, '今日は初配信にしては上出来です。ここで締めて、精算にしましょうか?'),
  ], then);
}
export function eventE13(g, then) {
  g.say([
    L('', '(夜。宿屋。配信のカメラも、コメント欄も、ない。)'),
    L(PICO, '……今日の数字、見ますか。'),
    L(PICO, '私は数字が いちばん好きです。でも、数字では泣きません。'),
    L(PICO, 'でも、3人のとき、ちょっと泣きそうでした。'),
    L('ユウ', 'ありがとう、ピコ。'),
  ], () => { g.bondUp('pico', 10); then && then(); });
}
export function eventE14(g, then) {
  g.say([
    L(PICO, '企画会議です。水晶に、キラさんの配信が映っています。'),
    L('水晶', '(同接 48万人。完璧な企画、完璧な笑顔。)'),
    L(PICO, '目標は、ずっと向こうです。次は「森の奥にボスがいるらしい」企画で いきましょう。同接泥棒スライムが出るそうです。'),
  ], then);
}
export function eventE15(g) {
  g.joinRegular('yakin', { quiet: true });
  g.feed.say({ kind: 'regular', regId: 'yakin', name: 'ふくろう夜勤', color: '#8fb4ff', text: '夜勤あけです。休憩中に見てる', shown: '夜勤あけです。休憩中に見てる', life: 14, hold: true });
  g.say([L(PICO, 'ゲーム内の時間は夜。夜勤のお仕事の人が 常連に加わりました。'), L(PICO, '「■■■」と伏せ字のコメントは ネタバレです。見ると弱点が分かりますが、お題の報酬と撮れ高が減ります。')]);
}
export function eventE16(g) {
  g.say([L(PICO, 'あれが 同接泥棒スライム…! 視聴者を吸い取ってきます。火が弱点らしいです。'), L('ボス', 'ぷるぷる……みてた? ……みてた。……ぜんぶ、ぼくの!')]);
}
export function eventE18(g, then) {
  g.say([
    L('', '(宿屋の掲示板)'),
    L('', '「みてる」'),
    L(PICO, '……これ、名無しの村人さんの文字に 似ていませんか。配信の外の掲示板に、どうして。'),
    L('ユウ', '……どういうこと?'),
  ], then);
}
export const PICO_INN = [
  { id: 'pico.t1', q: 'ピコ「数字のことしか話せない私で、いいんですか?」', opts: [['それがいい', 10, 'ピコ「……そう言われたのは、初めてです。」'], ['もっと話そう', 7, 'ピコ「では、好きな数字の話を。」'], ['うーん', 3, 'ピコ「……記録しておきます。」']] },
  { id: 'pico.t2', q: 'ピコ「配信がなくなったら、私は何をするんでしょう」', opts: [['一緒にいるよ', 10, 'ピコ「その数字は…計算外です。」'], ['何か探そう', 8, 'ピコ「探します。あなたと。」'], ['わからない', 4, 'ピコ「私もです。」']] },
  { id: 'pico.t3', q: 'ピコ「キラさんの同接、48万人。どう思います?」', opts: [['すごいと思う', 5, 'ピコ「私もです。でも、勝てないとは言っていません。」'], ['ぼくは3人から', 10, 'ピコ「……はい。3人から、です。」'], ['興味ない', 3, 'ピコ「それは…強がりですか?」']] },
];
export const HELP_LINES = {};
// 精算のあとの会話(scenes.js の形)
export const SCENES = [
  { id: 'E13', need: (sv, did) => did('hajimari:none') && !sv.bossDown, play: (g, next) => eventE13(g, () => { g.toast('絆 ピコ +10'); next(); }) },
  { id: 'E18', need: sv => !!sv.bossDown, play: eventE18, clears: 1, after: g => g.showEnding() },
];
