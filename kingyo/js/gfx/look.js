// 生き物の姿の切り替え(1 か所)。'real' はもとの形、'a' 'b' 'c' はデフォルメの案。?sakana= で試せる
// 仮の既定は b(ユーザーの返事が来たら、ここの 1 行を変えて、焼いた絵とアイコンを焼き直す)
const DEFAULT = 'b';
const asked = new URLSearchParams(globalThis.location?.search ?? '').get('sakana');
export let SAKANA = ['real', 'a', 'b', 'c'].includes(asked) ? asked : DEFAULT;
export const setSakana = (v) => { SAKANA = v; };       // 試し用のページで選んでもらう時だけ使う。次に現れる生き物から変わる
