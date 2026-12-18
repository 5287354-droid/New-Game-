// 第2章のお題(CH2_3 §8.1)。scope:'field' は探索のお題(core の探索お題が fcount / fforbid / reach で判定する)
const O = (id, cat, star, text, cond, coins, weight, extra = {}) => ({ id, cat, star, text: Array.isArray(text) ? text : [text], cond, coins, weight, minCh: 2, ...extra });
export const ODAI = [
  O('odai.totsu.protect', 'guest_alive', 2, ['凸の人を守りきって', '凸者さん倒れさせないで'], { kind: 'endState', guestAlive: true }, 50, 8, { needs: ['guest.on'] }),
  O('odai.totsu.finish', 'guest_finish', 2, ['とどめは凸の人に', '凸者さんに決めさせて'], { kind: 'finish', match: { by: 'guest' } }, 60, 6, { needs: ['guest.atk'] }),
  O('odai.totsu.combo', 'guest_combo', 3, ['凸の人と連携して'], { kind: 'count', match: { type: 'assist' }, min: 2 }, 80, 6, { needs: ['guest.atk'] }),
  O('odai.totsu.welcome3', 'f_welcome', 2, ['次の凸、3人迎えて'], { kind: 'fcount', ev: 'totsu.accept', good: true, min: 3, steps: 400 }, 60, 8, { scope: 'field' }),
  O('odai.totsu.shut', 'f_shut', 1, ['荒らし凸は門前払いで'], { kind: 'fcount', ev: 'totsu.refuseBad', min: 1, steps: 300 }, 30, 8, { scope: 'field' }),
  O('odai.bake.expose', 'f_expose', 3, ['化け狸、見破ってみて'], { kind: 'fcount', ev: 'totsu.expose', min: 1, steps: 300 }, 80, 6, { scope: 'field' }),
  O('odai.mayoi.straight', 'f_straight', 3, ['迷わずに抜けて'], { kind: 'fforbid', ev: 'lost.loop', until: 'lost.out', steps: 400 }, 90, 6, { scope: 'field', near: 'lost' }),
  O('odai.mayoi.lost', 'f_lost', 1, ['1回くらい迷ってよ(迷子回が見たい)'], { kind: 'fcount', ev: 'lost.loop', min: 1, steps: 300 }, 30, 8, { scope: 'field', near: 'lost' }),
  O('odai.echo.crack', 'echo_crack', 2, ['エコーの殻割って'], { kind: 'count', match: { type: 'torekoOf', enemy: 'echo' }, min: 1 }, 50, 8, { needs: ['enemy:echo'] }),
  O('odai.stump.wait', 'f_stump', 1, ['切り株で凸待ちして'], { kind: 'fcount', ev: 'stump.wait', min: 1, steps: 200 }, 30, 8, { scope: 'field', near: 'stump' }),
];
export const ODAI_BOSS = [
  { id: 'odai.tanuki.true', cat: 'hitTrue', star: 2, text: ['本物を一発で当てて', '化け比べ、一発で当ててみて'], cond: { kind: 'count', match: { type: 'hitTrue', first: true }, min: 1 }, coins: 60, weight: 14, minCh: 2, needs: ['boss', 'enemy:tanuki_m'] },
  { id: 'odai.tanuki.accept3', cat: 'guestAccept', star: 3, text: ['凸の人を3人迎えて勝って'], cond: { kind: 'count', match: { type: 'guestAccept' }, min: 3 }, coins: 90, weight: 12, minCh: 2, needs: ['boss', 'enemy:tanuki_b'] },
  { id: 'odai.tanuki.expose', cat: 'expose', star: 4, text: ['化け狸を全部見抜いて'], cond: { kind: 'count', match: { type: 'expose' }, min: 2, forbid: { type: 'betray' } }, coins: 120, weight: 8, minCh: 2, needs: ['boss', 'enemy:tanuki_b'] },
  { id: 'odai.tanuki.within', cat: 'within', star: 3, text: ['10ターン以内に倒して', '早めに終わらせて'], cond: { kind: 'within', rounds: 10 }, coins: 100, weight: 10, minCh: 2, needs: ['boss'] },
];
