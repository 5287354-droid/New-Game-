// 第4章のコメント定型(CH4 §8.5 の一部。文はシナリオ班。まず各 5 行の仮)。NG 語(体の部位・性的な言葉・実在のサービス名)は使わない。
import { T } from '../templates.js';
const add = (k, p, tags, texts, extra = {}) => { for (const t of texts) T.push({ k, p, tags: tags ? tags.split(' ') : [], t, ...extra }); };
let done = false;
export function installTemplates() {
  if (done) return; done = true;
  add('zatsu', 'shinya', 'ch:4 race', ['取られた〜', '寄り道勢の勝ち', 'キラ様に先を越された', '先に踏んだ方が勝ちなのね', '陣ってそういうルールなの']);
  add('zatsu', 'hiniku', 'ch:4 storm', ['何も見えん', 'キラ止まってるぞ今だ', '砂嵐きた', '前が見えない、でも配信は続く', '3 マスしか見えないの怖い']);
  add('zatsu', 'shoken', 'ch:4 mirage', ['それ蜃気楼', '今の水面、影がなかった', 'ぜんぶ幻だったりして', 'だまされる勇者w', '蜃気楼かも']);
  add('ouen', 'genki', 'ch:4 cook', ['おいしそう!', '味が濃そう', '何入れたの', 'ごった煮www', '秘伝レシピ出た?']);
  add('zatsu', 'hiniku', 'ch:4 gard', ['誰このおっさん', '元英雄じゃね?', 'なんか頼もしい', '背中が語ってる', '師匠って呼んでいい?']);
  add('arashi', 'hiniku', 'ch:4 kira', ['キラ様の方が映える', 'どうせ大手には勝てない', 'コラボ相手が強すぎ', 'キラ様のおこぼれ配信', '大手に頼るなよ']);
  add('ouen', 'osekkai', 'ch:4 betray', ['回線きた!', 'おかえり!', '待ってたよ', 'ユウの配信、再開だ', 'みんな待ってた']);
  add('zatsu', 'mukuchi', 'boss:orochi', ['でかい', '長い', '……']);
}
