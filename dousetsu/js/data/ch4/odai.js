// 第4章のお題(CH4 §8.4)。scope:'field' は探索のお題。ev は flow.js / race.js から g.fieldEvent で出す。
const O = (id, cat, star, text, cond, coins, weight, extra = {}) => ({ id, cat, star, text: Array.isArray(text) ? text : [text], cond, coins, weight, minCh: 4, ...extra });
export const ODAI = [
  O('odai.race.jin2', 'f_jin', 2, ['次の本道の陣、先に取って'], { kind: 'fcount', ev: 'jin.main.yu', min: 1, steps: 200 }, 60, 8, { scope: 'field', needsKey: 'iseki:ue' }),
  O('odai.race.side3', 'f_side', 2, ['キラが来ない所、3 つ見せて'], { kind: 'fcount', ev: 'jin.side', min: 3, steps: 500 }, 70, 6, { scope: 'field', needsKey: 'iseki:ue' }),
  O('odai.race.storm', 'f_storm', 2, ['砂嵐の中を突っ切って'], { kind: 'fcount', ev: 'storm.walk10', min: 1, steps: 300 }, 60, 8, { scope: 'field' }),
  O('odai.race.fair', 'f_fair', 3, ['妨害なしで門まで'], { kind: 'fforbid', ev: 'sabo', until: 'gate', steps: 900 }, 100, 6, { scope: 'field', needsKey: 'iseki:ue' }),
  O('odai.race.yuzuru', 'f_yuzuru', 1, ['キラ様に譲ってあげて'], { kind: 'fcount', ev: 'clash.yield', min: 1, steps: 400 }, 30, 6, { scope: 'field', needsKey: 'iseki:ue' }),
  O('odai.mirage', 'f_mirage', 2, ['蜃気楼、見破って'], { kind: 'fcount', ev: 'mirage.seen', min: 1, steps: 300 }, 60, 8, { scope: 'field', needsKey: 'iseki:ue' }),
  O('odai.cook.ingr3', 'f_ingr', 2, ['食材 3 種類拾ってきて'], { kind: 'fcount', ev: 'ingr.new', min: 3, steps: 400 }, 60, 8, { scope: 'field' }),
  { id: 'odai.gard.cover', cat: 'count_guard', star: 2, text: ['ガルドにかばってもらって'], cond: { kind: 'count', match: { type: 'cover' }, min: 1 }, coins: 60, weight: 8, minCh: 4, needs: ['crew:gard'] },
  { id: 'odai.gard.nodmg', cat: 'forbid_dmg', star: 3, text: ['ガルド以外ノーダメ'], cond: { kind: 'forbid', match: { type: 'dmgNg' } }, coins: 100, weight: 6, minCh: 4, needs: ['crew:gard'] },
  { id: 'odai.clash.finish', cat: 'finish_by', star: 3, text: ['キラ様よりとどめ'], cond: { kind: 'finish', match: { type: 'kill', by: 'yu' } }, coins: 100, weight: 8, minCh: 4, needs: ['guest:kira'] },
];
export const ODAI_BOSS = [
  { id: 'odai.orochi.shishou', cat: 'finish_by', star: 3, text: ['師弟でとどめ'], cond: { kind: 'finish', match: { type: 'kill', cmd: 'tete' } }, coins: 120, weight: 10, minCh: 4, needs: ['boss', 'enemy:orochi', 'crew:gard'] },
  { id: 'odai.orochi.within', cat: 'within', star: 3, text: ['12 ターン以内に倒して'], cond: { kind: 'within', rounds: 12 }, coins: 100, weight: 8, minCh: 4, needs: ['boss', 'enemy:orochi'] },
  { id: 'odai.orochi.shell', cat: 'count_shell', star: 2, text: ['脱皮の殻を割って'], cond: { kind: 'count', match: { type: 'shell' }, min: 1 }, coins: 70, weight: 10, minCh: 4, needs: ['boss', 'enemy:orochi'] },
];
