// 第3章のコメント定型(CH2_3 §12.2 の一部)。章の登録(chapters.js)が installTemplates() を呼んで T に足す。
import { T } from '../templates.js';
const add = (k, p, tags, texts, extra = {}) => { for (const t of texts) T.push({ k, p, tags: tags ? tags.split(' ') : [], t, ...extra }); };
let done = false;
export function installTemplates() {
  if (done) return; done = true;
  add('zatsu', 'shinya', 'ch:3 dark', ['まっくら〜〜こわ〜〜', '何も見えない、でも見たい']);
  add('ouen', 'genki', 'ch:3 dark', ['ランタンの光、あったかい', '足もと気をつけて!']);
  add('zatsu', 'kosan', 'ch:3 explore', ['前の心霊配信でもここで出た', '廃坑は昔から出るって有名']);
  add('zatsu', 'shoken', 'ch:3 explore', ['え、今の演出?ガチ?', '心霊配信って初めて見る']);
  add('ouen', 'genki', 'ch:3 battle.start', ['暗闇の魔物きた!', '光に弱いよ、きっと']);
  add('arashi', 'hiniku', 'ch:3 battle.start', ['どうせ迷子になる', 'ランタン切れろ']);
  add('zatsu', 'mukuchi', 'boss:utsuranai', ['どこ', '見えない', '……']);
  add('ouen', 'osekkai', 'boss:utsuranai', ['あの人、さみしそう', 'ちゃんと見てあげたい']);
  add('ouen', 'genki', 'scare', ['ひいいい', '今の悲鳴最高']);
  add('zatsu', 'hiniku', 'scare', ['ビビり勇者、切り抜き確定']);
  add('ouen', 'osekkai', 'lamp.lit', ['明るくなった、よかった…']);
}
