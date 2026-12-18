// 切り抜き編集(EXPANSION §2.3):配信後に、名場面 3 つを選んで並べ、タイトルの札を選ぶ。評価の式 E で拡散 D が変わる。DOM を知らない。
import { P } from './params.js';
import { hashStr } from './rng.js';
import { devHas, synHas, sa } from './desk.js';

export const TRENDS = ['動物', '負け', 'てぇてぇ', '料理', '絶景', '心霊', 'ハプニング', '縛り'];
export const TITLES = {
  aoru: { name: 'あおる', ex: '「勇者、まさかの…」', kinds: ['closewin', 'lose', 'minishu', 'ransack', 'pot'] },
  shoujiki: { name: '正直', ex: '「スライムに負けかけました」', kinds: ['crit', 'gold', 'simul', 'odai3', 'odai4', 'odai5', 'odai.field', 'spot.view', 'spot.rare', 'spot.odai'] },
  nazo: { name: 'なぞ', ex: '「この3秒を見てほしい」', kinds: ['toreko', 'gyakuten', 'compose', 'happen', 'spot.hidden', 'spot.happen', 'spot.ghost', 'neko', 'mama', 'miracle'] },
};
const KIND_JP = { tete: 'てぇてぇ技', crit: '会心でとどめ', closewin: 'ギリギリ勝利', toreko: '撮れ高行動', simul: '同時達成', gold: '金の祈り', gyakuten: '同接逆転', ransack: '民家に不法侵入', pot: '壺割り勇者', neko: '野良猫', mama: 'ママ乱入', miracle: '二重の虹', compose: '合成', minishu: '民意無視', happen: 'ハプニング' };
export const kindName = c => (c.frame && c.frame.name) || KIND_JP[c.kind] || (c.kind.startsWith('spot') ? '撮れ高スポット' : c.kind.startsWith('odai') ? 'お題達成' : c.kind);
const ANIMALS = ['tanuki', 'tanuki2', 'tanuki_m', 'tanuki_b', 'tensai', 'bake', 'mugon', 'sutema'];
export function tagsOf(c) {
  const t = new Set(), f = c.frame || {}, k = c.kind;
  if (k === 'spot.view' || f.kind === 'view') t.add('絶景');
  if (k === 'neko' || (f.enemies || []).some(e => ANIMALS.includes(e) && c.kind === 'toreko') || /猫|タヌキ|鯉|カラス|カブ/.test(f.name || '')) t.add('動物');
  if (k === 'closewin' || k === 'lose') t.add('負け');
  if (k === 'happen' || k === 'neko' || k === 'mama' || k === 'miracle' || k === 'minishu' || k === 'spot.happen' || f.kind === 'happen') t.add('ハプニング');
  if (k === 'spot.ghost' || f.kind === 'ghost') t.add('心霊');
  if (k === 'tete') t.add('てぇてぇ');
  if (f.shibari) t.add('縛り');
  for (const x of f.tags || []) t.add(x);      // 合成カードは、元の 2 枚の札を両方持つ
  if (/心霊|幽霊|おばけ/.test(f.name || '')) t.add('心霊');
  return t;
}
export const titleOf = c => { const k = c.kind; for (const [id, d] of Object.entries(TITLES)) if (d.kinds.includes(k)) return id; return 'shoujiki'; };

// 今週の流行り(配信 3 回ごとに入れかえ)
export function ensureTrend(sv) {
  const tr = sv.trend;
  if (tr && tr.tags && tr.left > 0) return tr;
  const h = hashStr(`${sv.seed}:trend:${(sv.streams && sv.streams.count) || 0}`), a = h % TRENDS.length; let b = (h >>> 8) % TRENDS.length; if (b === a) b = (b + 1) % TRENDS.length;
  sv.trend = { tags: [TRENDS[a], TRENDS[b]], left: P.edit.trendEvery }; return sv.trend;
}
export function tickTrend(sv) { const tr = ensureTrend(sv); tr.left--; if (tr.left <= 0) { sv.trend = null; } }

// 候補:良い切り抜きは点の高い順に最大 8 枚(見習いがモデなら 9 枚・録画サーバーで +2 枚)。悪い切り抜きは別の段に固定
// 録画サーバー+グリーンバック(シナジー 6):絶景の切り抜きと、いちばん点の高い名場面を合わせた「合成」カードが 1 枚(名場面点 +20)
export function candidates(live, extra = 0, kind = null) {
  const all = live.clips.filter(c => !c.bad).sort((a, b) => b.score - a.score);
  const rec = devHas(live, 'recsrv');
  const good = all.slice(0, P.edit.cands + extra + (rec ? P.desk.recsrv.cands : 0));
  if (rec && synHas(live, 6)) {
    const view = all.find(c => c.kind === 'spot.view' || (c.frame && c.frame.kind === 'view')), other = all.find(c => c !== view);
    if (view && other) {
      const tags = [...new Set([...tagsOf(view), ...tagsOf(other)])];
      const c = { kind: 'compose', score: other.score + sa(live, P.desk.recsrv.compose), t: other.t, bad: false, frame: { kind: 'compose', name: `合成:${(view.frame && view.frame.name) || '絶景'}+${(other.frame && other.frame.name) || kindName(other)}`, tags, V: (other.frame && other.frame.V) || 0, bid: other.frame && other.frame.bid } };
      good.push(c); good.sort((a, b) => b.score - a.score);
    }
  }
  const bad = live.clips.filter(c => c.bad).sort((a, b) => b.score - a.score).slice(0, 1);
  void kind; return { good, bad };
}
export const slotsFor = live => P.edit.slots + (devHas(live, 'recsrv') ? P.desk.recsrv.slots : 0);
export function autoPlan(good, n = P.edit.slots) { return { slots: good.slice(0, n).map((_, i) => i), title: 'shoujiki' }; }

// 評価の式 E(0.85〜1.40)
export function evalPlan(good, plan, trend, rec = false) {
  const E = P.edit, idx = plan.slots.filter(i => i != null && good[i]), cs = idx.map(i => good[i]);
  const parts = { kinds: 0, thumb: 0, trend: 0, title: 0, same: 0 };
  if (cs.length >= 2 && new Set(cs.map(c => c.kind)).size === cs.length) parts.kinds = E.eKinds;
  if (cs.length >= 1) { const best = Math.max(...cs.map(c => c.score)); if (cs[0].score >= best) parts.thumb = E.eThumb; }
  if (trend && trend.tags) { const n = cs.filter(c => { const t = tagsOf(c); return trend.tags.some(x => t.has(x)); }).length; parts.trend = Math.min(E.eTrendMax, n * E.eTrend); }
  if (cs.length >= 1 && TITLES[plan.title] && TITLES[plan.title].kinds.includes(cs[0].kind)) parts.title = E.eTitle;
  const bids = cs.map(c => c.frame && c.frame.bid).filter(b => b != null); if (new Set(bids).size < bids.length) parts.same = E.eSame;
  parts.slot4 = rec && cs.length >= P.edit.slots + 1 ? P.desk.recsrv.E : 0;      // 録画サーバー:4 本目を入れると評価 E に +0.05
  const e = 1 + parts.kinds + parts.thumb + parts.trend + parts.title + parts.same + parts.slot4;
  return { E: Math.max(E.eMin, Math.min(E.eMax, e)), parts };
}
