// 第3章の会話とイベント(CH2_3 §10。E35〜E50)。flow.js が場面ごとに呼ぶ。
import { isCleared } from '../../scenes.js';
export const L = (who, t) => ({ who, t });
const PICO = 'ピコ', MIRA = 'ミラ', YU = 'ユウ';
export const TALK = {
  'ginn.keeper': g => { if (!g.save.flags.E36) return eventE36(g); if (g.save.flags.E43 && !g.save.flags.E44) return eventE44(g); return g.say([L('女将', 'いらっしゃい。「坑夫の湯」へようこそ。泊まるなら受付へどうぞ。')]); },
  'gshop.clerk': g => g.openShop(),
  'goffice.clerk': g => g.say([L('職員', 'くろがね村の配信院出張所です。企画会議は、宿でできますよ。')]),
  'glamp.keeper': g => { if (!g.save.flags.E37) return eventE37(g); return g.say([L('灯り守り', '灯り台は、わしが若いころ灯した。灯すと、そのあいだ燃料が満タンになる。')]); },
  'g.kid': g => g.say([L('子ども', '廃坑には、ランタンがないと入れないんだよ。うしろに気をつけてね。')]),
  'g.miner': g => g.say([L('老坑夫', '線路は、踏切のところしか渡れん。トロッコが来るからな。')]),
  'g.teacher': g => g.say([L('元教師', '廃校の音楽室から、夜になるとオルガンが聞こえるのよ…。')]),
  'g.guard': g => g.say([L('見張り', '詰所は炎上中は閉まっている。西の端の旧風穴なら、通れるだろう。')]),
};
export const PICO_INN = [];

export function eventE35(g) {   // くろがね村に着いた最初の朝
  g.save.flags.E35 = true;
  g.say([L(PICO, 'くろがね村です。次は心霊スポット配信。……真っ暗です。'), L(MIRA, '…暗いの、別に平気だし。'), L(PICO, '廃坑は、宿で企画会議をして配信を始めてから入りましょう。')]);
}
export function eventE36(g) {   // 女将の噂話。かこもんが常連入り
  const sv = g.save; sv.flags.E36 = true;
  g.say([L('女将', '廃坑にはね、映らない女が出るって噂なんですよ。'), L('女将', '水晶にも映らないのに、灯り台がひとつだけ、いつも点いてるんだって。'), L(PICO, '心霊スポット配信、ぴったりですね…。'), L('かこもん', '(掲示板の配信のコメント欄)第1回から全部見てます。記録係です。')],
    () => { if (!sv.regulars.kakomon) g.joinRegular('kakomon'); });
}
export function eventE37(g) {   // 灯り守りの爺さん
  g.save.flags.E37 = true;
  g.say([L('灯り守り', '灯り台はな、わしが灯す前から、ひとつだけ点いとることがある。'), L('灯り守り', '誰が灯しとるのか…40年、わからん。'), L(YU, '(写真立てには、誰も写っていない。…ひとり分、すきまが空いている)')]);
}
export function eventE38(g, then) {   // 企画会議:ネタバレ書房の予告コメント
  g.save.flags.E38 = true;
  g.say([L(PICO, '企画は「廃坑で心霊スポット配信」。'), L('ネタ書房', '伏せ字、覚えました。■■に■■がいます。(予告コメント)'), L(PICO, '暗いところは、みなさんの目が頼りです。')], then);
}
export function eventE39(g) {   // 配信 1 の開始:暗闇の説明
  g.save.flags.E39 = true;
  g.say([L(PICO, 'ここから先、みなさんの目が頼りです。水晶は暗視ができますから、みなさんには見えています。'), L(PICO, 'ランタンの燃料は歩くたびに減ります。灯り台を灯すと満タンです。縦穴にも気をつけて。'), L(PICO, 'ただし、みなさんの中には……ウソつきもいます。')],
    () => { g.feed.say({ kind: 'zatsu', name: 'みぎひだり', color: '#ffd35c', text: 'みぎ', shown: 'みぎ', life: 12 }); });
}
export function eventE40(g) {   // 最初のウソ
  g.save.flags.E40 = true;
  g.say([L('かこもん', '今の人、外れ。記録しておきます。'), L(PICO, 'コメントの名前をタップすると、その人の当たり外れ(信用度)が見えます。')]);
}
export function eventE41(g) {   // 本当の呼びかけに従う
  g.save.flags.E41 = true;
  g.say([L(PICO, '本当の呼びかけでしたね。呼びかけの向きに歩いて近づくと、先制できます。'), L(PICO, '見えていない敵に当たると、不意打ち。悲鳴は撮れ高です。')]);
}
export function eventE42(g) {   // 水晶の広間
  g.save.flags.E42 = true;
  g.say([L(PICO, '水晶の広間です。ランタン、消してみます? (メニューの「ランタン」)'), L(PICO, '消すと、水晶が自分で光るはずです。')]);
}
export function eventE43(g, then) {   // 配信 1 の締め
  g.say([L(PICO, '切り抜きカードの1枚に、写るはずのない白い手が…。'), L('コメント', 'ガチじゃん'), L(MIRA, '…気のせい。気のせいだよね。')], then);
}
export function eventE44(g, then) {   // ミラの本音 1(宿に入ったとき・女将に話しかけたときにも出る)
  const sv = g.save;
  g.say([L('宿の掲示板', 'まよい人「方向の言い方、練習してきた。ユウから見て右ね」'), L(MIRA, '…暗いとこ、ほんとはだめ。小さいころ、閉じこめられたことあって。誰にも見つけてもらえなかった。'),
    L(MIRA, '切り抜きってさ、見られなかった時間を捨てる仕事なんだよ。あたし、捨てられた時間のほうにいたことあるから。…だから、拾う側になりたかったのかも。')], () => { sv.flags.E44 = true; sv.bond.mira = (sv.bond.mira || 0) + 10; then && then(); });
}
export function eventE45(g) {   // 下層:完全な暗闇
  g.save.flags.E45 = true;
  g.say([L(PICO, '下層です。ここは、完全な暗闇。'), L(PICO, 'トロッコは、乗り場から切りかえのレバーで行き先が変わります。帰りは必ず避難所です。')]);
}
export function eventE46(g) {   // 水没区画:地底の合唱(全員ほんとうのことを言う)
  g.save.flags.E46 = true;
  g.say([L('', '水の底から、歌が聞こえる…。地底の合唱だ。'), L(PICO, 'いまは、みなさん、ウソをつきません。……こんなに安心するんですね。')]);
}
export function eventE47(g) {   // 誰かが灯した灯り
  g.save.flags.E47 = true;
  g.say([L('名無しの村人', 'だれか いる'), L('名無しの村人', 'みえなくても いる'), L(PICO, '(灯り台が、ひとつだけ最初から灯っています…)')]);
}
export function eventE48(g) {   // 灯り守りの部屋:日誌
  g.save.flags.E48 = true;
  g.say([L('', '机の上に、古い日誌がある。'), L('', '「誰も わたしを 見ない。だから わたしも 映らない」'), L(PICO, 'ここが最後の安全地帯です。奥に、何かいます。')]);
}
export function eventE49intro(g) {
  g.save.flags.E49 = true;
  g.say([L(PICO, '水晶に、何も映りません…。'), L('映らない女', 'みんな、わたしのこと、見えてないでしょう。'), L(PICO, '4つの方角の札のどこかにいます。コメントと、ランタンの光が手がかりです。「なぎ払い」なら、必ず当たります。')]);
}
export function eventE49end(g, then) {
  g.say([L('映らない女', '……見てくれて、ありがとう。'), L('', '灯り台が、ひとつ、またひとつと灯っていく。'), L(PICO, '倒しました…! 切り抜きカードの1枚に、彼女が写っています。')], then);
}
export function eventE50(g, then) {
  const sv = g.save;
  const n = sv.regulars.nanashi, kept = !!(n && n.promise > 0 && sv.flags.promise3);
  g.say([L(MIRA, '…あの人、最後、映ってたよね。'), L(PICO, '数字に映らない人がいるって、私、知ってました。名無しさんみたいに、1 行だけの人とか。'), L('宿の掲示板', kept ? '名無しの村人「みえなくても いる」' : '(……)')], () => { if (!isCleared(sv, 3)) sv.bond.pico = (sv.bond.pico || 0) + 10; then && then(); });
}
// 精算のあとの会話(scenes.js の形)
export const SCENES = [
  { id: 'E43', need: (sv, did) => did('haikou:ue'), play: eventE43 },
  { id: 'E44', need: (sv, did) => !!sv.flags.E43 || did('haikou:ue'), play: eventE44 },
  { id: 'E50', need: sv => !!(sv.bossesDown && sv.bossesDown.utsuranai), play: eventE50, clears: 3, headFlag: true },
];
