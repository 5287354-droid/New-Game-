// 第5章のお題(CH5 §8.4)。scope:'field' は探索のお題(ev は flow.js から g.fieldEvent で出す)。needs: 'band:ushi' などは odai.js の needsOk が見る
const O = (id, cat, star, text, cond, coins, weight, extra = {}) => ({ id, cat, star, text: Array.isArray(text) ? text : [text], cond, coins, weight, minCh: 5, ...extra });
export const ODAI = [
  O('odai.tou.nofall', 'f_nofall', 3, ['寝落ちせずに次の中継まで'], { kind: 'fforbid', ev: 'sleep.fall', until: 'relay', steps: 1200 }, 100, 6, { scope: 'field' }),
  O('odai.tou.side2', 'f_side2', 2, ['寄り道の階、2 つ行って'], { kind: 'fcount', ev: 'floor.side', min: 2, steps: 900 }, 70, 8, { scope: 'field' }),
  O('odai.tou.emerg', 'f_emerg', 1, ['非常階段つかって'], { kind: 'fcount', ev: 'floor.emerg', min: 1, steps: 600 }, 30, 6, { scope: 'field' }),
  O('odai.tou.view3', 'f_view3', 2, ['窓の景色、3 つ見せて'], { kind: 'fcount', ev: 'window', min: 3, steps: 1200 }, 70, 6, { scope: 'field' }),
  O('odai.tou.ushi', 'f_ushi', 2, ['丑三つに強敵いこう'], { kind: 'fcount', ev: 'floor.strong.ushi', min: 1, steps: 900 }, 70, 6, { scope: 'field' }),
  O('odai.tou.dawn', 'f_dawn', 3, ['朝まで配信して'], { kind: 'fcount', ev: 'dawn', min: 1, steps: 2400 }, 120, 4, { scope: 'field' }),
  { id: 'odai.night.high2', cat: 'count_kill', star: 2, text: ['ハイのうちに 2 体まとめて'], cond: { kind: 'count', match: { type: 'kill' }, min: 2 }, coins: 70, weight: 8, minCh: 5, needs: ['band:ushi'] },
  { id: 'odai.zz.sleepy', cat: 'zz', star: 2, text: ['眠いまま(70+)勝って'], cond: { kind: 'zz', min: 70 }, coins: 70, weight: 4, minCh: 5, needs: ['band:ushi'] },
  { id: 'odai.luna.nokiss', cat: 'forbid_kiss', star: 2, text: ['ルナ、投げキッスなしで'], cond: { kind: 'forbid', match: { type: 'act', skill: 'kiss' } }, coins: 70, weight: 8, minCh: 5, needs: ['crew:luna'] },
  { id: 'odai.pair.otona', cat: 'count_tete', star: 3, text: ['大人組、見せて'], cond: { kind: 'count', match: { type: 'act', cmd: 'tete', pair: 'gard+luna' }, min: 1 }, coins: 100, weight: 8, minCh: 5, needs: ['pair:gard+luna'] },
];
export const ODAI_BOSS = [
  { id: 'odai.kanri.nofall', cat: 'endState', star: 3, text: ['耐久ラウンドを誰も倒れずに'], cond: { kind: 'endState', allAlive: true }, coins: 120, weight: 10, minCh: 5, needs: ['boss', 'enemy:kanrinin'] },
  { id: 'odai.kanri.sprout', cat: 'count_sprout', star: 2, text: ['芽を全部刈って'], cond: { kind: 'count', match: { type: 'kill', target: 'take' }, min: 2 }, coins: 90, weight: 8, minCh: 5, needs: ['boss', 'enemy:kanrinin'] },
  { id: 'odai.kanri.dawn3', cat: 'within', star: 3, text: ['16 ターン以内に倒して'], cond: { kind: 'within', rounds: 16 }, coins: 120, weight: 8, minCh: 5, needs: ['boss', 'enemy:kanrinin'] },
];
export const ODAI_MID = [];
