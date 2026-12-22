// 第5章の会話とイベント E69〜E88(CH5 §4.2)。文はシナリオ班が直す前提の最小の本文。
import { grantGear } from '../../crew.js';
export const L = (who, t) => ({ who, t });
const PICO = 'ピコ';
export const TALK = {
  'yinn.keeper': g => { if (!g.save.flags.E71) return eventE71(g); return g.say([L('女将', 'いらっしゃい。「よふかし亭」へようこそ。時計はぜんぶ ちがうけど、気にしないでね。泊まるなら受付へどうぞ。')]); },
  'ystore.clerk': g => g.openShop(),
  'ystall.clerk': g => g.openShop(),
  'yoffice.clerk': g => g.say([L('職員', '配信院の夜間窓口です。企画会議は、宿でできますよ。')]),
  'yf.coach': g => g.say([L('御者', '夜行馬車は、砂時計の町のキャラバン停留所行きだ。')]),
  'yf.kid': g => g.say([L('子ども', '時計がぜんぶ ちがうのは、町の人が ねむくて 直さないから。……塔の大時計は、止め金をたおすと 針が止まるよ。')]),
  'yf.owl': g => g.say([L('夜の住人', 'この町は、朝が こないんだ。……こないことに なっている。')]),
  'yf.guard': g => g.say([L('見張り', '塔は 北だ。登るなら、配信を始めてから。')]),
  'tou.old': g => { if (!g.save.flags.E70) return eventE70(g); return g.say([L('受付のからくり', '百層の塔へ ようこそ。……お気をつけて。')]); },
  'tf.sleeper': g => { const T = g._tower; if (T && !T.gaveLetter) { T.gaveLetter = 1; g.giveItem('nemuke', 1); return g.say([L('寝落ちした先人', 'むにゃ……この実を……やる……'), L('', '置き手紙と一緒に、眠気ざましの実を 1 個 もらった。')]); } return g.say([L('寝落ちした先人', 'すぅ……すぅ……')]); },
};
export const PICO_INN = [];
export function eventE69(g) {   // 夜更の町に初めて着く
  g.save.flags.E69 = true;
  g.say([L('', '夜行馬車を降りると、空にとどく塔が立っていた。町の時計は、全部ちがう時刻をさしている。'), L(PICO, 'この町、だれも寝てないです。……塔の受付へ行ってみましょう。')]);
}
export function eventE70(g) {   // 塔 1F に初めて入る
  g.save.flags.E70 = true;
  g.say([L('受付のからくり', '百層の塔は、ひと晩で登る塔ではありません。……けれど、皆さま、ひと晩で登ろうとなさいます。'), L(PICO, '掲示に「到達階:キラ 100F」とあります。')]);
}
export function eventE72(g) {   // 配信 5-1 の開始
  g.save.flags.E72 = true;
  g.say([L(PICO, '塔の中は、配信の 1 分が 塔の 8 分です。時間帯で 強さも 眠気も 同接も 変わります。'), L(PICO, '眠気が 100 になると 寝落ち。上の帯で 時刻と 眠気を 見ましょう。'), L(PICO, '階段を踏むと 案内板が出ます。次の階を選べます。')]);
}
export function eventE71(g) {   // 宿に初めて泊まる(受付に話しかける):耐久配信の説明と、名無しの村人の約束
  const sv = g.save; sv.flags.E71 = true; sv.ch5.promise = 1;
  g.say([L('女将', '百層の塔に登るのね。……ひと晩で登る人が多いけど、眠気は 登るより 手ごわいわよ。'), L(PICO, '耐久配信です。眠気に気をつけて。眠気が 100 になると 寝落ちして、同接が溶けます。'), L('コメント', '名無しの村人: ちゃんと寝てね')]);
}
export function eventE74(g) {   // 初めての中継の階(10F)
  g.save.flags.E74 = true;
  g.say([L(PICO, '中継の階です。昇降機に登録されました。小屋で仮眠もできます。'), L('', '石碑がある。「ここで寝落ち 第 312 回」'), L(PICO, '次からは、企画会議で 配信を始める時刻を 選べます。')]);
}
export function eventE75(g, then) {   // 25F 中ボスの広間
  g.save.flags.E75 = true;
  g.say([L('', '広間の奥から、ジリリリ……と、目覚ましの音が 鳴りひびいている。'), L(PICO, '起こしてくれる……敵?'), L(PICO, '3 ラウンドごとに鳴ります。鳴ると 眠気は −25 ですが、痛いです。速く倒すか、鳴らさせないか。')], then);
}
export function eventE76(g) { g.save.flags.E76 = true; g.say([L('放送', '……夜を、終わらせるな。'), L(PICO, '管理人の放送です。5-1 はここまでが 完走の目安です。')]); }
export function eventE77(g, then) {   // 宿(オフ):5-1 のあと
  const sv = g.save, has = sv.party.some(p => p.id === 'luna');
  if (has) g.say([L('', '(宿の窓から、ルナが 塔を見ている。しばらく 黙っている。)'), L('ルナ', '……あの塔、百夜 登った人がいるのよ。'), L('ガルド', '夜ふかしの作法なら、俺も少しは知っている。'), L('ルナ', 'あら。じゃあ、あとで教えて。')], () => { addPair(sv, 'gard', 'luna', 5); then && then(); });
  else g.say([L(PICO, '50F の到達者に「ルナ」という人がいます。夜の占い配信者だそうです。……会えるかもしれません。')], then);
}
export function eventE78(g) { g.save.flags.E78 = true; g.say([L('コメント', '深夜の部きた'), L('コメント', '夜の住人です。今夜は よろしくお願いします')]); }
export function eventE79(g) {   // 40F
  g.save.flags.E79 = true; const has = g.save.party.some(p => p.id === 'luna');
  g.say([L('', '書き置きがある。「ルナ様は、この塔で百夜、配信をなさいました。誠に、ありがたいことでございます。」'), ...(has ? [L('ルナ', '……覚えてくれてたのね。')] : [])]);
}
export function eventE80(g) { g.save.flags.E80 = true; g.say([L(PICO, '50F、月見の庭です。月の門は 夜のあいだだけ 開いています。早く着いたら、待つのも 手です。')]); }
export function eventE81(g, then) {   // 月の舞台:宵闇のルナ。ルナが仲間でなければ、先に月の舞台のルナに会う
  const sv = g.save, has = sv.party.some(p => p.id === 'luna');
  const pre = has ? [] : [L('', '(月の舞台で、ひとりの占い師が 眠れずに 配信を続けている。)'), L('ルナ', '……こんばんは、勇者さん。星が、あなたの名前を呼んでいたの。'), L('ルナ', '一緒に来てくれる? ちょうど、わたしの影が 来るところなの。')];
  g.say([...pre, L('宵闇のルナ', '朝のあなたなんて、だれも見ない。'), L('宵闇のルナ', '夜のわたしは 鎧よ。脱いだら、何が残るの?'), L('ルナ', '編み物と、寝ぐせ。……それで、いいの。'), L(PICO, '「素顔で話す」を 3 回で説得勝ちです。投げキッスは、この戦いでは 攻めの手になります。')], then);
}
export function eventE82(g, then) {   // 月見の庭(オフ):ルナ覚醒
  const sv = g.save;
  const kind = (sv.flags['luna.t1'] || sv.flags['luna.t1.yes']);
  g.say([L('', '(配信を切ったあと。月見の庭で、ルナと ユウが 朝を待っている。)'), L('ルナ', '朝のわたし、見る?'), ...(kind ? [L('ルナ', 'ふふ。……見たいって、言ってくれたものね。')] : []), L('', '東の空が、白くなる。ルナは、朝日を 初めて 最後まで見た。'), L('ルナ', '……眠いわね。'), L(PICO, 'ルナさんが 覚醒しました!星詠みが Lv に関係なく使えます。タロットの「月」は、夜明け前と朝には「太陽」になります。'), L(PICO, 'ガルドさんとの「大人組」も 使えるようになりました。')], () => {
    sv.flags['luna.awake'] = true; sv.flags['crew.luna'] = true; addPair(sv, 'gard', 'luna', 10); sv.bond.luna = Math.min(100, (sv.bond.luna || 0) + 10);
    grantGear(g); then && then();
  });
}
export function eventE83(g) { g.save.flags.E83 = true; g.say([L('放送', 'なぜ 終わる。見ている者が いるのに。')]); }
export function eventE84(g) { g.save.flags.E84 = true; g.say([L('コメント', '明け方の部きた'), L('コメント', '今日こそ屋上')]); }
export function eventE85(g) { g.save.flags.E85 = true; g.say([L('', '額縁に、自分の切り抜きが ならんでいる。……ひとつだけ、どの配信のものでもない額がある。'), L('', '「みてる」'), L(PICO, '……名無しの村人さんの額、ですね。')]); addPair(g.save, 'luna', 'mira', 5); }
export function eventE86(g) {   // 90F 管理人の部屋の前
  const n = Object.keys((g.save.ch5 && g.save.ch5.pages) || {}).length; g.save.flags.E86 = true;
  g.say([L('', '管理人の部屋の机に、日誌の 最後のページが ある。'), ...(n >= 9 ? [L('日誌', '「配信を終えた日に、視聴者が 0 になるのが 怖かった。だから、終えなかった。」'), L(PICO, '……管理人さんは、終わるのが 怖かっただけなんです。')] : [L('', '字が かすれていて 読めない。(日誌を 9 枚以上 集めると 読める)')])]);
}
export function eventE87intro(g, ru = {}) { g.save.flags.E87 = true; const k = ru.kept || 0, b = ru.broken || 0;
  g.say([L('塔の管理人', '……また、挑戦者か。夜は 長い。ゆっくり していけ。'), ...(k + b ? [L('塔の管理人', b > k ? '放送を 壊したのは、おまえか。……ひさしぶりに、静かな夜だった。' : 'おまえは、わたしの放送を 最後まで 聞いていたな。……ひさしぶりだ。')] : []), L(PICO, '途中で「倒す」から「耐える」に 変わります。夜明けまで 耐えれば、朝日が 来ます。')]); }
export function eventE88(g, then) {   // 締め:挨拶 3 択 → 管理人 → 灯りが消える → 寝る(3 秒暗転)→ 起きると遠くから鳴き砂
  const after = () => {
    g.say([L('塔の管理人', '……おつかれさま。'), L('', '管理人は ただの竹に もどった。塔の灯りが、1 階ずつ 消えていく。'), L('', '全員で 宿に帰って、そのまま 眠った。')], () => {
      const done = () => g.say([L('', '(目が覚める。遠くの洞窟から、鳴き砂の音がする。)'), L('???', '……ねむ……い……(小さな囁き声の配信が 聞こえる)'), L(PICO, '第6章へ つづきます。')], then);
      if (typeof setTimeout === 'function' && typeof document !== 'undefined') {
        g.setScreen({ type: 'custom', html: '<div class="neochi" style="background:#000;color:#555;padding:28px 12px;min-height:60vh"><h2>…………</h2><div class="say">すぅ……すぅ……</div></div>', low: true, neochi: true, bind: () => {} });
        setTimeout(() => { if (g.screen && g.screen.neochi) g.closeScreen(); done(); }, 3000);
      } else done();
    });
  };
  g.say([L('塔の管理人', '見ている者が いるのに、終わって いいのか。')], () =>
    g.ask('配信を 締める挨拶は?', [{ t: 'また明日', cb: after }, { t: 'おやすみ', cb: after }, { t: 'ありがとう', cb: after }], 'ユウ'));
}
export function addPair(sv, a, b, n) { const k = [a, b].sort().join('+'); sv.pair[k] = Math.min(100, (sv.pair[k] || 0) + n); }
// 精算のあとの会話(scenes.js の形)
export const SCENES = [
  { id: 'E77', need: sv => !!sv.flags.E76, play: eventE77 },
  { id: 'E82', need: sv => !!sv.flags.E81, play: eventE82 },
  { id: 'E88', need: sv => !!(sv.bossesDown && sv.bossesDown.kanrinin), play: eventE88, clears: 5, headFlag: true },
];
