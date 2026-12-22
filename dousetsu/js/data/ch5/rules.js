// 塔の管理人の「放送のルール」(掟)。DOM を知らない。
//   放送の階(区 4 から)に着くと、管理人が掟を告げる。選べるのは 2 つ:
//     守る … その階にいるあいだ掟が効く(得と損の両方)。上の階へ抜けると「守りぬいた」ごほうび
//     破る … 掟は効かない。放送を乗っ取った熱狂と名場面。ただし管理人が怒る(眠気が上がり、次の雑魚戦に竹の芽が 1 体まざる)
//   g._tower.rule = { id, name, floor, on(守っている), angry(怒りの戦闘が残っている) }。階を離れると消える。JSON にそのまま入る。
import { ensureCh5 } from './ensure.js';

// id は floors.js の BROADCAST(名前)から引く
export const RULES5 = {
  '会心なし': { id: 'crit', good: '', bad: '味方の会心が 出ない' },
  '回復 2 倍': { id: 'heal', good: '回復の技が 2 倍', bad: '敵の攻撃 +15%' },
  '敵が 2 倍': { id: 'twice', good: '', bad: '雑魚が 2 倍 出てくる(最大 3 体)' },
  'コメントが逆再生': { id: 'reverse', good: '荒らしの言葉も 読めない(熱量 +8)', bad: 'コメントが さかさまに 流れる' },
  '経験 1.5 倍': { id: 'exp', good: '同接の伸び 1.5 倍', bad: '同接の減りも 1.5 倍' },
  '眠気 2 倍': { id: 'sleep', good: '', bad: '眠気の増えかた 2 倍' },
  '逃げられない': { id: 'noflee', good: '', bad: '戦闘から 逃げられない' },
  '撮れ高 2 倍': { id: 'clip', good: '名場面の点 2 倍', bad: 'いまの眠気 +10' },
};
export const R5 = { V: 0.06, heat: 8, coins: 60, coinsPer: 3, breakV: 0.03, breakHeat: 12, breakClip: 25, breakZZ: 12, foeAtk: 0.15, mul: 1.5 };
export const ruleOf = g => { const r = g && g._tower && g._tower.rule; return r && r.on ? r.id : null; };
// 同接の伸び・減り、名場面の点に掛かる倍率(live.js が見る)
const applyLive = (g, id) => { const L = g.live; if (!L) return; L.vMul = id === 'exp' ? R5.mul : 1; L.clipMul = id === 'clip' ? 2 : 1; };
const reward = floor => R5.coins + R5.coinsPer * floor;

export function announce(g, name, floor) {
  const T = g._tower, d = RULES5[name]; if (!T || !d) return;
  T.rule = { id: d.id, name, floor, on: true, angry: 0 }; applyLive(g, d.id);   // 答える前も「守っている」扱い
  if (d.id === 'clip') T.rule.pay = 1;
  const eff = [d.good, d.bad].filter(Boolean).join('。そのかわり、');
  g.sfx('alert'); g.emit('happen', { id: 'ch5', name: '運行情報', kind: 'bad', news: `管理人の放送:この階は「${name}」` });
  g.ask(`『……こちら、塔の管理人。${floor} 階の掟は「${name}」。』\n(${eff})`, [
    { t: `守って登る(上の階へ抜けると 同接 +${Math.round(R5.V * 100)}%・${reward(floor)}銭)`, cb: () => keep(g) },
    { t: `放送を乗っ取って 掟を破る(熱量 +${R5.breakHeat}・名場面/眠気 +${R5.breakZZ}・竹が怒る)`, cb: () => breakRule(g) },
  ], '管理人の放送', 'okite');
}
export function keep(g) {
  const r = g._tower && g._tower.rule, L = g.live; if (!r || !L) return;
  if (r.id === 'reverse') L.addHeat(8);
  if (r.pay) { r.pay = 0; L.sleep = Math.min(99, (L.sleep || 0) + 10); }
  g.toast(`掟「${r.name}」を 守って登る`); say(g, ['律儀だ', '守るんかい', '掟、把握']);
}
export function breakRule(g) {
  const r = g._tower && g._tower.rule, L = g.live, sv = ensureCh5(g.save); if (!r || !L || !r.on) return false;
  r.on = false; r.pay = 0; r.angry = 1; applyLive(g, null); sv.ch5.rules.broken++;
  L.addHeat(R5.breakHeat); L.gainU(R5.breakV, 0, { why: 'rule.break' }); L.sleep = Math.min(99, (L.sleep || 0) + R5.breakZZ);
  L.addClip('happen', R5.breakClip, { kind: 'hijack', name: '放送ジャック', V: Math.floor(L.V) });
  g.sfx('boom'); g.toast('放送を乗っ取った! 管理人が 怒っている(眠気 +' + R5.breakZZ + ')'); say(g, ['乗っ取ったwww', '破ったーー!', '管理人おこ']); return true;
}
// 階を離れるとき(up = 上へ抜けた)。守っていれば、ごほうび
export function leaveRule(g, up) {
  const T = g._tower, r = T && T.rule; if (!r) return; T.rule = null; applyLive(g, null); if (!r.on || !g.live) return;
  if (!up) { g.toast('掟の階を 下りてしまった(ごほうびは なし)'); return; }
  const L = g.live, sv = ensureCh5(g.save), c = reward(r.floor); sv.ch5.rules.kept++;
  L.gainU(R5.V, 0, { why: 'rule.keep' }); L.addHeat(R5.heat); L.coinsIn += c; L.addClip('happen', 15, { kind: 'okite', name: `掟「${r.name}」を守りぬいた`, V: Math.floor(L.V) });
  g.sfx('gold'); g.toast(`掟を 守りぬいた! 同接 +${Math.round(R5.V * 100)}%・${c}銭`); say(g, ['守りきった', 'えらい', '管理人も にっこり']);
}
// 戦闘に入る前:敵が 2 倍/怒った管理人の竹の芽。元の配列は変えない(逃げて入り直しても増えつづけない)
export function ruleEnemies(g, list, isBoss) {
  const r = g._tower && g._tower.rule; if (!r || isBoss || !list.length) return list;
  if (r.on && r.id === 'twice') return [...list, ...list].slice(0, 3);
  if (!r.on && r.angry && list.length < 3) { r.angry = 0; g.toast('怒った管理人が 竹の芽を けしかけてきた!'); return [...list, 'take']; }
  return list;
}
export function ruleTension(g, t) {   // 戦闘の能力(tension の口が返すもの)に掟を足す
  const id = ruleOf(g); if (!t || !id) return t;
  if (id === 'crit') t.ally.crit = -9; if (id === 'heal') { t.ally.heal = (t.ally.heal || 0) + 1; t.enemy.all = R5.foeAtk; }
  return t;
}
export const reverseText = s => [...String(s)].reverse().join('');
let k = 0; const say = (g, a) => { const text = a[k++ % a.length]; if (g.feed) g.feed.say({ name: '通りすがり', text, shown: text, kind: 'zatsu', life: 7 }); };
