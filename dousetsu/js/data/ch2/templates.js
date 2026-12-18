// 第2章のコメント定型(CH2_3 §8.2)と常連の口ぐせ。章の登録(chapters.js)が templates() を呼んで T に足す。
import { T } from '../templates.js';
const add = (k, p, tags, texts, extra = {}) => { for (const t of texts) T.push({ k, p, tags: tags ? tags.split(' ') : [], t, ...extra }); };
let done = false;
export function installTemplates() {
  if (done) return; done = true;
  add('ouen', 'genki', 'totsu.coming', ['凸きた!!', 'だれだれ!?', '凸だー!']);
  add('zatsu', 'shoken', 'totsu.coming', ['凸って森の中まで来れるんだ', '初見です、凸ってなに?']);
  add('ouen', 'osekkai', 'totsu.guest', ['{guest}さん、無理しないでね', '{guest}さん、ありがとう!']);
  add('zatsu', 'kosan', 'totsu.guest', ['昔は凸ってもっと殺伐としてた', '凸待ち文化、まだ生きてたのか']);
  add('zatsu', 'hiniku', 'totsu.betray', ['知ってた', '味方面して狸', 'ほらね']);
  add('ouen', 'genki', 'totsu.expose', ['見破ったー!!', '化けの皮!', 'すげえ!']);
  add('zatsu', 'rikutsu', 'totsu.expose', ['しっぽの影、3マス前から出てた', '手がかりは足もとにあった']);
  add('zatsu', 'osekkai', 'totsu.wrongly', ['あの人ほんとにファンだったのに…', 'ちょっとかわいそう']);
  add('arashi', 'hiniku', 'totsu.wrongly', ['疑心暗鬼勇者', '人を見る目なし']);
  add('arashi', 'hiniku', 'bake.suspect', ['こいつ狸じゃね?(適当)', 'その人あやしくない?']);
  add('zatsu', 'shinya', 'lost.loop', ['さっきも見た木〜〜', 'ループしてない?']);
  add('ouen', 'genki', 'lost.loop', ['迷子回きた!', '戻ってきたw']);
  add('shiji', 'shiji', 'lost.loop', ['出口はそこじゃない!', 'ぜったい あっち!'], { act: 'any' });
  add('ouen', 'genki', 'lost.out', ['抜けたー!!', 'やっと出口!']);
  add('zatsu', 'hiniku', 'stump.noshow', ['誰も来ない凸待ち、それはそれで味']);
  add('zatsu', 'osekkai', 'stump.noshow', ['わたしが行ければなあ']);
  add('zatsu', 'kosan', 'boss:tanuki', ['この狸、昔見たことある気がする', '100年前にもこんな配信あった']);
  add('ouen', 'mukuchi', 'boss:tanuki', ['凸してやれ', '凸だ', '凸して']);
  add('ouen', 'genki', 'ch:2 battle.start', ['森の魔物きた!', '化かされるなよー!']);
  add('ouen', 'genki', 'ch:2 explore', ['迷いの森、雰囲気ある', '足もと見て足もと!']);
  add('zatsu', 'shoken', 'ch:2 explore', ['狸の森って聞いて来ました', '凸待ちって初めて見る']);
  add('zatsu', 'shinya', 'ch:2 explore night', ['夜の森って怖いけどすき〜']);
  add('arashi', 'hiniku', 'ch:2 battle.start', ['どうせ化かされる', '迷子になれ']);
  add('ouen', 'kosan', 'ch:2 battle.win', ['凸待ち勇者、板についてきた', '古参ヅラ失礼、成長したな']);
}
export const REG_LINES_2 = {
  kaeru: [['', 'げこ。森は地元です'], ['', 'げこ'], ['explore', 'そっちの木、見覚えあるげこ'], ['battle.start', 'がんばれ、げこ'], ['battle.win', 'ナイスげこ'], ['lost.loop', 'ここ、さっき通ったげこ'], ['totsu.coming', '凸の人、げこ!']],
  sanpo: [['', 'そっちの切り株、まだ行ってないよね'], ['explore', 'さんぽ、たのしいね'], ['spot.view', 'いい景色〜'], ['stump.noshow', '待つのもさんぽのうち'], ['totsu.coming', '凸の人だ、のんびり迎えよう'], ['battle.win', 'お疲れさま、ちょっと歩こ']],
};
export const REGULARS_2 = {
  kaeru: { name: 'かえる亭', color: '#8bd17c', join: 'E34' },
  sanpo: { name: 'さんぽ', color: '#ffc78a', join: 'E34' },
};
