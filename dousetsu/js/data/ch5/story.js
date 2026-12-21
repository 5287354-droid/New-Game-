// 第5章の会話とイベント(前半は E69・E70・E72・E74 の最小の文だけ。本文は後半・シナリオ班)。
export const L = (who, t) => ({ who, t });
const PICO = 'ピコ';
export const TALK = {
  'yinn.keeper': g => g.say([L('女将', 'いらっしゃい。「よふかし亭」へようこそ。泊まるなら受付へどうぞ。')]),
  'ystore.clerk': g => g.openShop(),
  'ystall.clerk': g => g.openShop(),
  'yoffice.clerk': g => g.say([L('職員', '配信院の夜間窓口です。企画会議は、宿でできますよ。')]),
  'yf.coach': g => g.say([L('御者', '夜行馬車は、砂時計の町のキャラバン停留所行きだ。')]),
  'yf.kid': g => g.say([L('子ども', '時計がぜんぶ ちがうのは、町の人が ねむくて 直さないから。')]),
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
export function eventE74(g) {   // 初めての中継の階(10F)
  g.save.flags.E74 = true;
  g.say([L(PICO, '中継の階です。昇降機に登録されました。小屋で仮眠もできます。'), L('', '石碑がある。「ここで寝落ち 第 312 回」'), L(PICO, '次からは、企画会議で 配信を始める時刻を 選べます。')]);
}
