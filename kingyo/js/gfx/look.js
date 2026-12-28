// 生き物の姿の切り替え(1 か所)。'real' はもとの形、'a' 'b' 'c' はデフォルメの案。?sakana= で試せる
// 既定の a はユーザーが選んだ姿(2026-12-28)。変えたら、焼いた絵(bake_portraits)とアイコン(bake_icons)を焼き直す
const DEFAULT = 'a';
const asked = new URLSearchParams(globalThis.location?.search ?? '').get('sakana');
export let SAKANA = ['real', 'a', 'b', 'c'].includes(asked) ? asked : DEFAULT;
export const setSakana = (v) => { SAKANA = v; };       // 試し用のページで選んでもらう時だけ使う。次に現れる生き物から変わる
