// 第4章の会話とイベント(前半は E51・E53・E57・E59・E60 の最小の文だけ。本文は後半・シナリオ班)。
import { joinCrew } from '../../crew.js';
import { isCleared } from '../../scenes.js';
export const L = (who, t) => ({ who, t });
const PICO = 'ピコ', GARD = 'ガルド', KIRA = 'キラ', YU = 'ユウ';
export const TALK = {
  'sinn.keeper': g => g.say([L('女将', 'いらっしゃい。「砂時計亭」へようこそ。泊まるなら受付へどうぞ。')]),
  'smarket.clerk': g => g.openShop(),
  'smarket.granny': g => g.say([L('おばあさん', '砂唐辛子はからいよ。ふしぎな実は、料理をおかしくするからね。')]),
  'sstall.clerk': g => g.openShop(),
  'soffice.clerk': g => g.say([L('職員', '砂時計の町の配信院出張所です。企画会議は、宿でできますよ。')]),
  'stent.kira': g => { if (!g.save.flags.E59) return eventE59(g); return g.say([L(KIRA, 'お互い、いい画を撮りましょうね。')]); },
  'sd.caravan': g => g.say([L('隊商の長', '砂嵐は 2 分おきに来る。嵐のあいだは、遠くまで見えなくなるぞ。')]),
  'sd.kid': g => g.say([L('子ども', 'オアシスの水面に影が落ちないのは、ぜんぶ蜃気楼だよ。')]),
  'sd.merchant': g => g.say([L('商人', '遺跡の旗は、キラさんの事務所のだよ。大手は、いつも最短の道しか通らないんだ。')]),
  'sd.guard': g => g.say([L('見張り', '北東の遺跡の道は、崩れた岩でふさがっている。案内人が見つかるまで通れない。')]),
  'sa.gard': g => {
    if (!g.save.flags.E54) return eventE54(g);
    if (!g.save.flags.E57) return g.say([L(GARD, '……遺跡は見せ物じゃない。')]);
    return g.say([L(GARD, '案内はする。ただし、遺跡を荒らすな。')]);
  },
};
export const PICO_INN = [];
export function eventE51(g) {   // 砂時計の町に初めて着く
  g.save.flags.E51 = true;
  g.say([L('隊商の長', '砂嵐は 2 分おきだ。嵐のあいだは、遠くまで見えなくなる。'), L(PICO, 'あれは……遺跡の入口の旗ですね。キラさんの事務所の旗です。'), L(YU, '(遠くの遺跡に、白い旗が揺れている)')]);
}
export function eventE53(g) {   // 砂の海・配信 4-1 の開始
  g.save.flags.E53 = true;
  g.say([L(PICO, '砂の海です。川に見えるのは流砂。乗ると流れの向きへ押されます。飛び石の砂の柱で渡りましょう。'), L(PICO, '砂嵐は 2 分おき。嵐のあいだは、視界が 3 マスになります。')]);
}
export function eventE52(g) {   // 宿:キラの事務所からコラボの打診
  g.save.flags.E52 = true;
  g.say([L(PICO, 'ユウさん、キラさんの事務所からコラボの打診です。条件は「遺跡に入れる人を連れてくること」。'), L('コメント', '名無しの村人: コラボでも、自分の配信を見失わないで'), L(PICO, '遺跡の見張り塔に、元英雄がいるそうです。会いに行きましょう。')]);
}
export function eventE54(g) {   // 見張り塔:追い返される
  g.save.flags.E54 = true;
  g.say([L(GARD, '……帰れ。遺跡は見せ物じゃない。'), L('コメント', '感じ悪'), L('コメント', 'なにあのおっさん'), L('名無しの村人', 'この人、前に みたことある'), L(PICO, '……砂の海で配信をして、認めてもらいましょう。')]);
}
export function eventE55(g) {   // 黄金の砂竜を倒す(寄り道):石油王
  g.save.flags.E55 = true; g.say([L('石油王', '……'), L(PICO, '額だけで 1,000 銭の祈り銭が飛んできました。常連さんです。')]);
}
export function eventE56(g, then) {   // 砂の海・東の井戸:盗掘団に囲まれる → ガルドが割って入る
  g.save.flags.E56 = true;
  g.say([L('盗掘団', 'ここの井戸は 俺たちの縄張りだ。配信なんか切れ。'), L(GARD, '……遺跡の周りで 手荒なことをするな。'), L('コメント', '誰このおっさん'), L('コメント', '元英雄じゃね?'), L(PICO, 'ガルドさんが 助けに来てくれました!(この戦闘は ガルドがゲスト)')], then);
}
export function eventE57(g, then) {   // 配信 4-1 の締め:モデ枠 3。つぎに見張り塔の夜(E58)
  g.say([L(GARD, '……コラボの案内人、引き受けてもいい。ただし遺跡を荒らすな。'), L(PICO, 'モデ枠が 3 つになりました。コラボには手が要ります。')], then);
}
export function eventE58(g, then) {   // 見張り塔(オフ):ガルド加入
  const sv = g.save;
  g.say([L('', '(砂嵐の夜。見張り塔の火が、2 人の影をゆらしている。)'), L(GARD, '昔、カメラの前で 正しいことをした。……それが切り抜かれて、逆の意味になった。'), L(GARD, '以来、見られるのは苦手だ。だが、お前の配信は……逃げないで見せているな。'), L(YU, '(うなずく)'), L(GARD, '剣は貸す。この古い鞘は、持っていけ。'), L(PICO, 'ガルドさんが 仲間に加わりました!')], () => {
    joinCrew(g, 'gard'); sv.bond.gard = (sv.bond.gard || 0) + 10; sv.pair['gard+yu'] = Math.min(100, (sv.pair['gard+yu'] || 0) + 10); sv.flags['cond.kendou'] = true; then && then();
  });
}
export function eventE59(g, then) {   // キラ事務所のテント:企画会議。北東の道が開く
  const sv = g.save; sv.flags.E59 = true;
  g.say([L(KIRA, 'はじめまして。キラです。同じ遺跡を、同時に配信しましょう。'), L(KIRA, '視聴者はひとつ。先に「陣」を踏んだ方へ流れます。……お互い、いい画を撮りましょうね。'), L(PICO, '北東の遺跡の道が開きました。')], then);
}
export function eventE60(g) {   // 遺跡・上層・配信 4-2 の開始
  g.save.flags.E60 = true;
  g.say([L(PICO, '上の帯の色は、ユウとキラの視聴者の割合(シェア)です。陣を先に踏むと、割合が動きます。'), L(KIRA, 'お互い、いい画を撮りましょうね。'), L(PICO, '本道の陣はキラさんも来ます。寄り道の陣は、キラさんは来ません。')]);
}
export function eventE61(g, then) {   // 最初の鉢合わせ
  g.save.flags.E61 = true; g.say([L(PICO, '鉢合わせです!陣はひとつ。譲るか、守りの魔物を倒してとどめを取るか、選んでください。'), L(KIRA, 'あら、同じ部屋ですね。お先にどうぞ?')], then);
}
export function eventE62(g) {   // 中央の門:中ボス「遺跡の門番」
  g.save.flags.E62 = true; g.say([L(KIRA, 'ここで合流ですね。一緒に倒しましょう。(目は笑っていない)'), L(PICO, '門番の目は 1 つ。見られていない側の攻撃が 強くなります。')]);
}
export function eventE63(g, then) {   // 配信 4-2 の締め
  const sv = g.save;
  const R = (sv.ch4 && sv.ch4.race) || {}, sd = R.lastSigma || 0, seen = !!R.seenLast;
  const fan = !seen && (sd >= 0.5 || (R.lastYield || 0) > 0);
  g.say([L(KIRA, '次は深部で。……一緒に、ね。'), L(PICO, fan ? 'キラさんの視聴者から、ユウさんのファンになってくれた人が出ました。' : '遺跡・深部の道が開きました。')], () => { if (fan) g.joinRegular('kira-fan', { quiet: true }); g.toast('遺跡・深部の道が開いた'); then && then(); });
}
export function eventE64(g, then) {   // 宿(オフ):ガルドとの会話 1
  const sv = g.save;
  const sabo = (sv.ch4 && sv.ch4.race && sv.ch4.race.lastSabo) || 0;
  g.say([L('', '(宿の裏。ガルドが、剣の手入れをしている。)'), L(GARD, sabo ? '……水門を倒したな。勝ち方は選べ。' : '……水門に手を出さなかったな。それでいい。'), L(GARD, '頼みがある。料理配信を 1 回、やってくれ。見る側に、鍋の火を教えたい。')], () => { sv.pair['gard+yu'] = Math.min(100, (sv.pair['gard+yu'] || 0) + 10); then && then(); });
}
export function eventE65(g) {   // 深部:キラがゲストで同行
  g.save.flags.E65 = true; g.say([L(KIRA, '深部ですね。後ろは任せて。'), L('コメント', 'てぇてぇ'), L('コメント', 'キラ様が後ろにいる安心感')]);
}
export function eventE66(g) {   // キラの忘れ物
  const sv = g.save; sv.flags.E66 = true; sv.flags['kira.memo'] = true;
  g.say([L('', '台本の切れ端が落ちている。「4 ラウンド目:回線」。'), L(PICO, '……これ、何でしょうね。'), L(GARD, '(黙って 紙を見ている)')]);
}
export function eventE67intro(g) {
  g.save.flags.E67 = true; g.say([L(PICO, '砂の大蛇です!HP が 4 割を切るまでは、キラさんと一緒に戦えます。'), L(KIRA, 'お互い、いい画を撮りましょうね。')]);
}
export function eventE67end(g, then) {
  g.say([L('', '大蛇は 砂に くずれていった。'), L(PICO, '倒しました…!')], then);
}
export function eventE67betray(g) { g.say([L(KIRA, 'ごめんね。コラボって、最後に映ってる方が勝ちなの。')]); }
export function eventE68(g, then) {   // 締め(オフ):回線の外の場所
  const sv = g.save;
  g.say([L('', '(配信は切れたまま。見張り塔の屋根に、2 人だけ座っている。)'), L(GARD, '見られていないところで、お前は逃げなかった。'), L(PICO, '今日の同接は……見なくていいです。'), L('', '(キラの事務所から 公式の「お気持ち表明」が出た。)'), L(PICO, '次は第5章。耐久配信です。百層の塔が、待っています。')], () => { if (!isCleared(sv, 4)) sv.pair['gard+yu'] = Math.min(100, (sv.pair['gard+yu'] || 0) + 10); then && then(); });
}
// 精算のあとの会話(scenes.js の形)
const downed = (sv, id) => !!(sv.bossesDown && sv.bossesDown[id]);
export const SCENES = [
  { id: 'E57', need: (sv, did) => did('sunaumi:main'), play: eventE57 },
  { id: 'E58', need: (sv, did) => !!sv.flags.E57 || did('sunaumi:main'), play: eventE58 },
  { id: 'monbanYet', repeat: true, play: (g, next) => g.say([L(PICO, '門番を倒していないので、深部へは進めません。もう一度、上層で配信しましょう。')], next) },
  { id: 'E63', need: sv => downed(sv, 'monban'), play: eventE63 },
  { id: 'E64', need: sv => !!sv.flags.E63 || downed(sv, 'monban'), play: eventE64 },
  { id: 'E68', need: sv => downed(sv, 'orochi'), play: eventE68, clears: 4, headFlag: true },
];
