// 第3章のお題(CH2_3 §12.1)。scope:'field' は探索のお題。★4「名無しの言う方だけ攻撃」は判定が未実装のため入れていない。
const O = (id, cat, star, text, cond, coins, weight, extra = {}) => ({ id, cat, star, text: Array.isArray(text) ? text : [text], cond, coins, weight, minCh: 3, ...extra });
export const ODAI = [
  O('odai.dark.nolamp', 'f_nolamp', 3, ['ランタン消して30歩'], { kind: 'fforbid', ev: 'lamp.on', until: 'dark30', steps: 200 }, 80, 6, { scope: 'field' }),
  O('odai.dark.trust', 'f_trust', 2, ['みぎひだりを信じて'], { kind: 'fcount', ev: 'callout.follow.migi', min: 3, steps: 300 }, 60, 8, { scope: 'field' }),
  O('odai.dark.lie3', 'f_lie', 3, ['ウソのコメ3つ見破って'], { kind: 'fcount', ev: 'lie.caught', min: 3, steps: 400 }, 90, 6, { scope: 'field' }),
  O('odai.dark.first', 'f_first', 2, ['呼びかけどおり振り向いて先制して'], { kind: 'fcount', ev: 'battle.first', min: 1, steps: 300 }, 60, 8, { scope: 'field' }),
  O('odai.dark.brave', 'f_brave', 2, ['次の戦闘までビビらないで'], { kind: 'fforbid', ev: 'scare', until: 'battle.win', steps: 250 }, 50, 8, { scope: 'field' }),
  O('odai.dark.ghost', 'f_ghost', 2, ['心霊写真撮ってきて'], { kind: 'reach', spotKind: 'ghost', steps: 80 }, 60, 8, { scope: 'field' }),
  O('odai.dark.lamp', 'f_lamp', 1, ['灯り台つけてあげて'], { kind: 'fcount', ev: 'lamp.lit', min: 1, steps: 200 }, 30, 8, { scope: 'field' }),
];
export const ODAI_BOSS = [
  { id: 'odai.dark.nolight', cat: 'forbid_flash', star: 3, text: ['照らさずに勝って'], cond: { kind: 'forbid', match: { type: 'act', cmd: 'flash' } }, coins: 100, weight: 12, minCh: 3, needs: ['boss', 'enemy:utsuranai'] },
  { id: 'odai.dark.within', cat: 'within', star: 3, text: ['10ターン以内に倒して'], cond: { kind: 'within', rounds: 10 }, coins: 100, weight: 8, minCh: 3, needs: ['boss', 'enemy:utsuranai'] },
];
