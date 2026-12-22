// 締めの会話の台帳(精算のあと・宿で出る会話)。章は scenes: [ … ] を持つだけでよい。
//   { id, need(sv, did), play(g, next), clears?, after?(g), headFlag?, repeat? }
//     need     … 「この会話がまだなら出すべき状態」。did(企画key) = その企画の配信を終えたことがある
//     play     … 会話を開き、終わったら next() を呼ぶ。結果(旗・加入・仲)は会話の「終わり」でまとめて付ける。先頭で付けない
//     clears   … 終わるとクリアになる章の番号。after … 保存のあとに続けること(エンディングの画面など)
//     headFlag … 旧版が会話の先頭で旗を立てていた。旗だけあってクリアが無い記録は、会話をもう一度出す
//     repeat   … 何度でも出る知らせ(旗を立てない)。need は無く、章の settled から g.sceneLater(id) で積む
// 済んでいない締めは save.todo に id で残る。1 つ終わるごとに保存するので、どこで閉じても、読み直すと同じ会話の頭から続く。
import { SCENES } from './registry.js';

export const sceneOf = id => {
  const m = /^lv:(\d+):(\d+)$/.exec(id);
  if (m) return { id, repeat: true, play: (g, next) => g.say([{ who: '', t: `チャンネルレベルが ${m[1]} → ${m[2]} に上がった!` }], next) };
  return SCENES.find(s => s.id === id) || null;
};
export const isCleared = (sv, n) => ((sv.chapters && sv.chapters.cleared) || []).includes(n);
// いま出すべき締め。配信の履歴とボスの記録から決める(旧版で壊れた記録も、これで拾う)
export function dueScenes(sv) {
  const hist = (sv.streams && sv.streams.history) || [], did = key => hist.some(h => h.kikaku === key);
  return SCENES.filter(s => s.need && !sv.flags[s.id] && !(s.clears && isCleared(sv, s.clears)) && s.need(sv, did)).map(s => s.id);
}
// 読みこんだ記録を整える:save.todo の形・章のクリア・見ていない終章の会話。何度かけても同じ
export function repairScenes(sv) {
  const fl = sv.flags || (sv.flags = {}), todo = Array.isArray(sv.todo) ? sv.todo : [];
  for (const s of SCENES) {
    if (!s.clears || !fl[s.id] || isCleared(sv, s.clears)) continue;
    sv.chapters.cleared.push(s.clears);
    if (s.headFlag) { delete fl[s.id]; if (!todo.includes(s.id)) todo.push(s.id); }
  }
  sv.todo = todo.filter((id, i) => sceneOf(id) && !fl[id] && todo.indexOf(id) === i);
  return sv;
}
