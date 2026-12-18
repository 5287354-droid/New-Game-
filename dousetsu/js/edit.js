// 切り抜き編集(EXPANSION §2.3):配信後に、名場面 3 つを選んで並べ、タイトルの札を選ぶ。評価の式 E で拡散 D が変わる。DOM を知らない。
import { P } from './params.js';
import { hashStr } from './rng.js';

export const TRENDS = ['動物', '負け', 'てぇてぇ', '料理', '絶景', '心霊', 'ハプニング', '縛り'];
export const TITLES = {
  aoru: { name: 'あおる', ex: '「勇者、まさかの…」', kinds: ['closewin', 'lose', 'minishu', 'ransack', 'pot'] },
  shoujiki: { name: '正直', ex: '「スライムに負けかけました」', kinds: ['crit', 'gold', 'simul', 'odai3', 'odai4', 'odai5', 'odai.field', 'spot.view', 'spot.rare', 'spot.odai'] },
  nazo: { name: 'なぞ', ex: '「この3秒を見てほしい」', kinds: ['toreko', 'gyakuten', 'happen', 'spot.hidden', 'spot.happen', 'neko', 'mama', 'miracle'] },
};
const KIND_JP = { tete: 'てぇてぇ技', crit: '会心でとどめ', closewin: 'ギリギリ勝利', toreko: '撮れ高行動', simul: '同時達成', gold: '金の祈り', gyakuten: '同接逆転', ransack: '民家に不法侵入', pot: '壺割り勇者', neko: '野良猫', mama: 'ママ乱入', miracle: '二重の虹', minishu: '民意無視', happen: 'ハプニング' };
export const kindName = c => (c.frame && c.frame.name) || KIND_JP[c.kind] || (c.kind.startsWith('spot') ? '撮れ高スポット' : c.kind.startsWith('odai') ? 'お題達成' : c.kind);
const ANIMALS = ['tanuki', 'tanuki2', 'tanuki_m', 'tanuki_b', 'tensai', 'bake', 'mugon', 'sutema'];
export function tagsOf(c) {
  const t = new Set(), f = c.frame || {}, k = c.kind;
  if (k === 'spot.view' || f.kind === 'view') t.add('絶景');
  if (k === 'neko' || (f.enemies || []).some(e => ANIMALS.includes(e) && c.kind === 'toreko') || /猫|タヌキ|鯉|カラス|カブ/.test(f.name || '')) t.add('動物');
  if (k === 'closewin' || k === 'lose') t.add('負け');
  if (k === 'happen' || k === 'neko' || k === 'mama' || k === 'miracle' || k === 'minishu' || k === 'spot.happen' || f.kind === 'happen') t.add('ハプニング');
  if (k === 'tete') t.add('てぇてぇ');
  if (f.shibari) t.add('縛り');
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

// 候補:良い切り抜きは点の高い順に最大 8 枚(見習いがモデなら 9 枚)。悪い切り抜きは別の段に固定
export function candidates(live, extra = 0, kind = null) {
  const good = live.clips.filter(c => !c.bad).sort((a, b) => b.score - a.score).slice(0, P.edit.cands + extra);
  const bad = live.clips.filter(c => c.bad).sort((a, b) => b.score - a.score).slice(0, 1);
  void kind; return { good, bad };
}
export function autoPlan(good) { return { slots: good.slice(0, P.edit.slots).map((_, i) => i), title: 'shoujiki' }; }

// 評価の式 E(0.85〜1.40)
export function evalPlan(good, plan, trend) {
  const E = P.edit, idx = plan.slots.filter(i => i != null && good[i]), cs = idx.map(i => good[i]);
  const parts = { kinds: 0, thumb: 0, trend: 0, title: 0, same: 0 };
  if (cs.length >= 2 && new Set(cs.map(c => c.kind)).size === cs.length) parts.kinds = E.eKinds;
  if (cs.length >= 1) { const best = Math.max(...cs.map(c => c.score)); if (cs[0].score >= best) parts.thumb = E.eThumb; }
  if (trend && trend.tags) { const n = cs.filter(c => { const t = tagsOf(c); return trend.tags.some(x => t.has(x)); }).length; parts.trend = Math.min(E.eTrendMax, n * E.eTrend); }
  if (cs.length >= 1 && TITLES[plan.title] && TITLES[plan.title].kinds.includes(cs[0].kind)) parts.title = E.eTitle;
  const bids = cs.map(c => c.frame && c.frame.bid).filter(b => b != null); if (new Set(bids).size < bids.length) parts.same = E.eSame;
  const e = 1 + parts.kinds + parts.thumb + parts.trend + parts.title + parts.same;
  return { E: Math.max(E.eMin, Math.min(E.eMax, e)), parts };
}
