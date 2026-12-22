// 第2章の台詞とイベント(E19〜E34)。g は Game(core.js)。ここは文章と、できごとの順番だけ。
import { REGULARS } from '../../params.js';
import { joinCrew, member, placeCrew } from '../../crew.js';
const PICO = 'ピコ';
export const L = (who, t) => ({ who, t });

export function eventE19(g, then) {
  g.say([L(PICO, 'ユウさん、次の企画です。「凸待ち配信」。視聴者さんが、直接会いに来ます。'), L(PICO, 'はじまりの村の南のはし、道のつきあたりから、きつね坂の宿場へ行けます。点滅する矢印が出口です。'), L(PICO, '企画会議は、宿場の宿から。'),
    L('キラ', '(水晶に映る)凸待ち? 古いね。…でも、がんばって。'), L(PICO, '第2章の目標は、「迷いの森」の奥にいる、凸待ちの主に会うことです。')], () => { g.save.flags.E19 = true; then && then(); });
}
export function eventE21(g) {
  g.say([L('関所の役人', 'あの森には、ずっと誰かを待っている者がいる。…昔話さ。'), L('関所の役人', '炎上中は門を閉めるぞ。西の獣道なら、通してやらんこともない。')], () => { const sp = g.spotById('k.sekisho'); if (g.live) g.takeSpotIf(sp); g.save.flags.E21 = true; });
}
export function eventE27intro(g) {
  g.say([L('大狸', 'よう来た、よう来た。凸じゃろ? …なんじゃ、勇者か。まあええ、化け比べといこう。')]);
}
export function eventE27end(g, cb) {
  g.say([L(PICO, '大狸が 奥へ逃げました…!'), L('コメント', 'おお、逃げた'), L(PICO, '森の奥の入口は 北の道の先です。この配信は、いつ閉じても大丈夫です。')], cb);
}
export function eventE29(g, cb) {
  g.say([L(PICO, '……ユウさん。少しだけ、いいですか。'), L(PICO, '凸してくれる人がいるの、うらやましいと思いました。私は、画面の外から見てる側なので。'), L('ユウ', '(ピコの顔を見る)'), L('', '宿の掲示板に、小さな文字がある。「まいごになっても、もどってきて」')], () => { g.bondUp('pico', 10); g.toast('絆 ピコ +10'); g.save.flags.E29 = true; cb && cb(); });
}
export function eventE30(g) {
  g.say([L(PICO, '迷いの区画の入口です。足あとが 2 種類あります。ミラさんの靴と、狸の足です。'), L(PICO, '細い靴あとは人の靴。丸に点 4 つは、狸の足。どちらかについていけば…たぶん。')]);
}
export function eventE31(g) {
  const sv = g.save, L0 = g.live;
  g.say([L('ミラ', '…笑えば? 盗っ人が自分で迷子とか、いい切り抜きになるでしょ'), L('ミラ', '(盗んだ名場面を差し出す)ほら、返す。'), L(PICO, '名場面の候補が 戻ってきました。')], () => {
    if (sv.miraStole && L0) { L0.clips.push(sv.miraStole); L0.score += sv.miraStole.score; sv.miraStole = null; }
    g.ask('ユウの返事は?', [
      { t: '「撮らないよ」', cb: () => { g.bondUp('mira', 5); g.say([L('ミラ', '…ふん。')], () => joinMira(g)); } },
      { t: '「撮っていい?」', cb: () => { if (L0) L0.addHeat(10); g.say([L('ミラ', '…最低。いいよ')], () => joinMira(g)); } },
      { t: '「一緒に出よう」', cb: () => { g.bondUp('mira', 3); g.say([L('ミラ', '…うん。')], () => joinMira(g)); } },
    ], 'ユウ');
  });
}
export function joinMira(g) {
  const sv = g.save; sv.flags.E31 = true;
  if (joinCrew(g, 'mira', { quiet: true }) && !member(sv, 'mira').on) placeCrew(sv, 'mira', 'on', 2);   // 出る 3 人がうまっていたら、3 人目が控えに回る(4 人にはしない)
  g.toast('ミラが 仲間に加わった(戦闘に出る)'); g.sfx('up');
}
export function eventE32(g) {
  g.say([L('ミラ', 'この水晶、100 年前の型だ。…こんな村に、誰も住んでないはずなのに'), L(PICO, '村人は全員、化け狸でした。見破れば、木の葉に戻ります。')]);
}
export function eventE33intro(g, b) {
  const n = b && b.mercyN || 0;
  g.say([L('大狸', 'ようきたの。…凸か? ちがうな。配信者じゃ。'), L(PICO, n ? `前回のデータ、見ておきました。(研究 ${n})` : '凸の人は 見分けが大事です。足もとの影、コメント、そして「前に会った」の札。')]);
}
export function story3(g) {
  g.say([L('大狸', 'わしはな、配信網ができた年に、最初に凸待ちをした者じゃ。最初の年は 100 人来た。10 年目は 10 人。50 年目に 1 人。'),
    L('大狸', '…それからずっと、誰も来ん。それでも待っとった。待つのをやめたら、本当に誰もいなかったことになるからの。'), L('コメント', '凸してやれ'), L(PICO, '(「凸する」のコマンドが使えます。使わないと、3 ラウンド目から「大腹つづみ」が来ます)')]);
}
export function eventE34(g, cb) {
  const sv = g.save;
  const kept = sv.regulars.nanashi && sv.regulars.nanashi.promise >= 2;
  const lines = [L('ミラ', '勘違いしないで。あんたの横にいるのが、一番いい素材が撮れるってだけ'), L(PICO, '数字の話をします。ミラさんの切り抜きで、次の初期同接が上がります。'),
    L('大狸', '凸待ち、たまにはやるか。…ときどきは、コメントだけ送るぞい。'), L('', kept ? '宿の掲示板に、1 行。「おかえり」' : '宿の掲示板には、何も書いていない。')];
  g.say(lines, () => {
    if (!sv.party.some(p => p.id === 'mira')) joinMira(g);
    for (const r of ['kaeru', 'sanpo', 'ponta']) g.joinRegular(r, { quiet: true });
     g.bondUp('mira', 10); sv.flags.E34 = true; g.toast('常連に かえる亭・さんぽ・ぽんた翁 が加わった'); cb && cb();
  });
}

export const TALK = {
  'kinn.keeper': g => g.say([L('宿の人', 'いらっしゃい。「たぬき寝入り」へようこそ。泊まるなら受付へどうぞ。')]),
  'kshop.clerk': g => g.openShop(),
  'koffice.clerk': g => g.say([L('係員', '凸待ち配信は、まず切り株で練習を。…荒らし凸は断ってかまいませんよ。')]),
  'k.musume': g => {
    const q = g.save.quests;
    if (q.kpurse === 'done') return g.say([L('看板娘', '凸待ちの掲示板は、ずっと私が見ていますよ。'), g.save.flags.E34 ? L('看板娘', '大狸さん、最近 ときどき来るんです。') : L('看板娘', '森へ行くなら、足もとと影に注意してね。')]);
    if (q.kpurse === 'got') return g.say([L('看板娘', 'あっ、それ私の財布! ありがとう!'), L(PICO, '善行ですね。評判が上がって、炎上が少し下がりました。')], () => g.finishQuest('kpurse', 'onigiri'));
    if (q.kpurse === 'taken') return g.say([L('看板娘', '財布を、池の島のあたりで落としたみたいで…')]);
    g.say([L('看板娘', 'いらっしゃい! ここは凸待ちの掲示板の宿場。凸には、良い人、悪い人、化ける人がいるの。'), L('看板娘', 'そうそう、財布を落としてしまって…。池の島で見たかも。'), L(PICO, '善行クエストです。')], () => { q.kpurse = 'taken'; g.toast('クエスト「看板娘の財布」'); const sp = g.spotById('k.dango'); if (g.live) g.takeSpotIf(sp); });
  },
  'k.yakunin': g => eventE21(g),
  'k.miller': g => {
    const q = g.save.quests, n = q.kparts || 0;
    if (q.kmill === 'done') return g.say([L('水車守', '水車、元気に回っとる。ありがとな。')]);
    if (q.kmill === 'taken') { if (n >= 3) return g.say([L('水車守', '部品が 3 つ そろったか! 助かった。'), L(PICO, '善行ですね。')], () => g.finishQuest('kmill', 'mizu2')); return g.say([L('水車守', `水車の部品、あと ${3 - n} つ。宿場のあちこちに落ちとるはずじゃ。`)]); }
    g.say([L('水車守', '水車の部品が 3 つ、飛んでいってしもた。さがしてくれんか。'), L(PICO, '善行クエストです。')], () => { q.kmill = 'taken'; q.kparts = 0; g.toast('クエスト「水車の部品」'); });
  },
  'k.kid': g => g.say([L('子ども', 'ねえ、切り株で待つと 人が来るんだよ! ぼくも凸されたい!')]),
  'k.tabibito': g => g.say([L('旅人', '迷いの森で、同じ道をぐるぐる回った。…足もとの足あとを見るといい。細いのが人の靴だ。')]),
  'kA.baba': g => g.say([L('おばあさん', '凸なんて、昔はなかったねえ。みんな直接 会いに行ったもんさ。')]),
  'kC.boy': g => g.say([L('男の子', 'ユウ兄ちゃん、森で化け狸に化かされないようにね!')]),
  'o.mira': g => eventE31(g),
};
export const PICO_INN = [];
// 精算のあとの会話(scenes.js の形)。E19 は第1章のエンディングのあと・読みこみのあとにも出る
export const SCENES = [
  { id: 'E19', need: sv => sv.chapters.unlocked === 2 && !sv.flags.reach2, play: eventE19 },
  { id: 'E29', need: sv => !!sv.flags.E27, play: eventE29 },
  { id: 'E34', need: sv => !!(sv.bossesDown && sv.bossesDown.tanuki_b), play: eventE34, clears: 2 },
];
