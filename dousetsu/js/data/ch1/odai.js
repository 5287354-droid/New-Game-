// 第1章のお題カタログ(§4.3)の16本とボスお題。
export const ODAI = [
  { id: 'odai.noheal', cat: 'forbid_heal', star: 2, text: ['回復なしで倒して', '回復禁止でいける?', '薬草つかったら負けな'], cond: { kind: 'forbid', match: { type: 'heal', side: 'ally' } }, coins: 60, weight: 10 },
  { id: 'odai.fire', cat: 'finish_elem', star: 1, text: ['最後は炎で', 'とどめは火で!'], cond: { kind: 'finish', match: { elem: 'fire' } }, coins: 30, weight: 10, needs: ['party.has:fire'] },
  { id: 'odai.3r', cat: 'within', star: 2, text: ['3ターン以内で', '3ターンで終わらせて'], cond: { kind: 'within', rounds: 3 }, coins: 50, weight: 10 },
  { id: 'odai.1r', cat: 'within', star: 4, text: ['1ターンで終わらせて', '一撃でいけるっしょ'], cond: { kind: 'within', rounds: 1 }, coins: 120, weight: 3 },
  { id: 'odai.hp10', cat: 'endstate', star: 4, text: ['HP1割で勝って', 'ギリギリで勝つの見たい'], cond: { kind: 'endState', hpRatioMax: 0.1 }, coins: 120, weight: 3 },
  { id: 'odai.nodmg', cat: 'forbid_dmg', star: 3, text: ['ノーダメで', '1回も殴られずに勝って'], cond: { kind: 'forbid', match: { type: 'dmg', toSide: 'ally' } }, coins: 80, weight: 6 },
  { id: 'odai.solo', cat: 'only', star: 3, text: ['勇者だけで戦って', 'ユウ1人でいけるよね'], cond: { kind: 'only', actor: 'yu' }, coins: 80, weight: 6 },
  { id: 'odai.pico', cat: 'finish_by', star: 2, text: ['ピコちゃんにとどめ', 'とどめはピコで'], cond: { kind: 'finish', match: { by: 'pico' } }, coins: 50, weight: 8 },
  { id: 'odai.appeal3', cat: 'count_appeal', star: 2, text: ['アピール3回して', 'もっと魅せて 3回'], cond: { kind: 'count', match: { cmd: 'appeal' }, min: 3 }, coins: 50, weight: 8 },
  { id: 'odai.noitem', cat: 'forbid_item', star: 1, text: ['道具なしで', 'アイテム使わないでね'], cond: { kind: 'forbid', match: { type: 'act', cmd: 'item' } }, coins: 30, weight: 10 },
  { id: 'odai.order', cat: 'sequence', star: 3, text: ['大きいやつから倒して', 'でかい順ね'], cond: { kind: 'sequence', byMaxHp: true }, coins: 80, weight: 8, needs: ['enemy.count>=2'] },
  { id: 'odai.guard', cat: 'count_guard', star: 1, text: ['1回ちゃんと防御して', '防御も見せて'], cond: { kind: 'count', match: { cmd: 'guard' }, min: 1 }, coins: 30, weight: 10 },
  { id: 'odai.crit', cat: 'finish_crit', star: 3, text: ['会心で決めて', 'クリで締めて'], cond: { kind: 'finish', match: { crit: true } }, coins: 80, weight: 6 },
  { id: 'odai.allalive', cat: 'endstate', star: 2, text: ['誰も倒れずに', '全員で帰ってきてね'], cond: { kind: 'endState', allAlive: true }, coins: 50, weight: 8 },
  { id: 'odai.field.view', cat: 'field_view', star: 2, scope: 'field', text: ['あの高い木の上、何かない?'], cond: { kind: 'reach', spotKind: 'view', steps: 80 }, coins: 60, weight: 10 },
  { id: 'odai.field.nochest', cat: 'field_chest', star: 1, scope: 'field', text: ['宝箱を2つ、開けずに通りすぎて'], cond: { kind: 'nochest' }, coins: 30, weight: 6 },
];
ODAI.forEach(o => { o.scope = o.scope || 'battle'; o.minCh = 1; o.needs = o.needs || []; });
export const ODAI_BOSS = { id: 'odai.boss6', cat: 'within', star: 3, text: ['9ターン以内に倒して', '取りこまれる前に倒して'], cond: { kind: 'within', rounds: 9 }, coins: 100, weight: 14, scope: 'battle', minCh: 1, maxCh: 1, needs: ['boss'] };
