// お題(§4.3):カタログ・選び方・判定・報酬
import { P, ODAI } from './params.js';
import { ODAI_BOSSES } from './registry.js';

export function needsOk(def, ctx) {
  for (const n of def.needs || []) {
    if (n === 'boss') { if (!ctx.boss) return false; continue; }
    { const gm = n.match(/^guest:(\w+)$/); if (gm) { if (!ctx.guest || ctx.guest.kind !== gm[1]) return false; continue; } }
    { const bm = n.match(/^band:(\w+)$/); if (bm) { if (ctx.band !== bm[1]) return false; continue; } }
    { const pm = n.match(/^pair:([\w+]+)$/); if (pm) { const ids = pm[1].split('+'); if (!ids.every(i => (ctx.crew || []).includes(i)) || !ctx.awake) return false; continue; } }
    if (n === 'guest.on') { if (!ctx.guest) return false; continue; }
    { const cm = n.match(/^crew:(\w+)$/); if (cm) { if (!(ctx.crew || []).includes(cm[1])) return false; continue; } }
    if (n === 'guest.atk') { if (!ctx.guest || !['strong', 'kosan'].includes(ctx.guest.kind)) return false; continue; }
    if ((n.match(/^enemy:(\w+)$/))) { if (!(ctx.enemyIds || []).includes(n.slice(6))) return false; continue; }
    let m;
    if ((m = n.match(/^party\.has:(\w+)$/))) { if (!(ctx.partyElems || []).includes(m[1])) return false; continue; }
    if ((m = n.match(/^enemy\.count>=(\d+)$/))) { if ((ctx.enemyCount || 0) < +m[1]) return false; continue; }
    return false;
  }
  return true;
}
export function catalog() { return [...ODAI, ...ODAI_BOSSES]; }
export function odaiById(id) { return catalog().find(o => o.id === id); }

// 候補を引く:minCh、needs、飽き値(0.8 以上は ×0.3)。★は章 + rng で寄せる(第1章は ★1〜3 が 85%)
export function pickOdai(rng, ctx, boredom, scope = 'battle') {
  const pool = catalog().filter(o => o.scope === scope && o.minCh <= (ctx.ch || 1) && !(o.maxCh && (ctx.ch || 1) > o.maxCh) && needsOk(o, ctx) && !(ctx.exclude || []).includes(o.id));
  if (!pool.length) return null;
  return rng.weighted(pool, o => {
    let w = o.weight * (boredom[o.cat] >= 0.8 ? 0.3 : 1) * ((ctx.catMul || {})[o.cat] || 1);   // 出ている仲間のファンが好むお題(§3.3)
    if (ctx.boss) { if (o.id === 'odai.boss6') w *= 1.0; }
    else if (o.star >= 4) w *= 0.35;                          // 第1章は ★1〜3 が 85% ほど
    return w;
  });
}
export function starOf(def, boss) { return def.id === 'odai.boss6' ? def.star : Math.min(5, def.star + (boss ? 1 : 0)); }

export function rewardOf(def, star, { live, bored = 0, regular = false, spoil = false, ei = 10 }) {
  const [k, f] = P.odaiV[star];
  let dV = (k * live.u() + f) * (1 - bored) * (regular ? 1.5 : 1) * (spoil ? 0.7 : 1);
  if (def.cat === 'predict' && live.fxBase && live.fxBase.omen) dV *= 1.3;   // ほしよみ(モデ):予言のお題の報酬 +30%
  let coins = Math.round(def.coins * (1 + 0.2 * Math.log10(live.V + 1)) * (1 + ei / 200) * (1 - bored) * (spoil ? 0.7 : 1));
  return { dV, coins, heat: 5 * star };
}

const eq = (ev, m) => Object.entries(m).every(([k, v]) => ev[k] === v);

export class OdaiInst {
  constructor(def, star, text, { regular = false, born = 0 } = {}) {
    this.def = def; this.id = def.id; this.cat = def.cat; this.star = star; this.text = text; this.regular = regular;
    this.status = 'pending'; this.born = born; this.n = 0; this.lastKill = null; this.spoil = false; this.reward = null;
    this.killsSeen = [];
  }
}

// 戦闘イベントを渡して判定。確定したものを返す
export function judge(inst, ev, ctx) {
  if (inst.status !== 'pending') return null;
  const c = inst.def.cond, set = s => { inst.status = s; return s; };
  switch (c.kind) {
    case 'forbid':
      if (ev.type === 'end') return ev.result === 'win' ? set('cleared') : set('failed');
      if (eq(ev, c.match)) return set('failed');
      return null;
    case 'finish':
      if (ev.type === 'kill') inst.lastKill = ev;
      if (ev.type === 'end') return ev.result === 'win' && inst.lastKill && eq(inst.lastKill, c.match) ? set('cleared') : set('failed');
      return null;
    case 'within':
      if (ev.type === 'roundEnd' && ev.n >= c.rounds && !ctx.over) return set('failed');
      if (ev.type === 'end') return ev.result === 'win' && ev.rounds <= c.rounds ? set('cleared') : set('failed');
      return null;
    case 'count': {
      const { type: mt, ...mrest } = c.match, evT = mt || 'act';
      if (ev.type === evT && eq(ev, mrest)) inst.n++;
      if (c.forbid && ev.type === c.forbid.type) return set('failed');
      if (ev.type === 'end') return ev.result === 'win' && inst.n >= c.min ? set('cleared') : set('failed');
      return null;
    }
    case 'endState':
      if (ev.type !== 'end') return null;
      if (ev.result !== 'win') return set('failed');
      if (c.guestAlive) return set(ev.guestAlive ? 'cleared' : 'failed');
      if (c.allAlive) return set(ev.allAlive ? 'cleared' : 'failed');
      if (c.hpRatioMax != null) return set(Object.values(ev.hpRatio).some(r => r > 0 && r <= c.hpRatioMax) ? 'cleared' : 'failed');
      return set('failed');
    case 'only':
      if (ev.type === 'act' && ev.side === 'ally' && ev.actor !== c.actor && ev.cmd !== 'guard') return set('failed');
      if (ev.type === 'end') return ev.result === 'win' ? set('cleared') : set('failed');
      return null;
    case 'sequence':
      if (ev.type === 'kill' && c.byMaxHp) {
        const alive = ev.aliveBefore || [];
        const maxHp = Math.max(...alive.map(a => a.maxHp));
        if (ev.targetMaxHp < maxHp) return set('failed');
      }
      if (ev.type === 'end') return ev.result === 'win' ? set('cleared') : set('failed');
      return null;
    case 'zz':    // 眠気 c.min 以上のまま勝つ(第5章)
      if (ev.type === 'end') return set(ev.result === 'win' && (ev.zz || 0) >= c.min ? 'cleared' : 'failed');
      return null;
    case 'predict':    // 予言(ルナの夜の住人):次のラウンドに「会心」「弱点」「敵が倒れる」が起きるかに賭ける
      if (ev.type === 'dmg' && ev.toSide === 'enemy' && ((c.what === 'crit' && ev.crit) || (c.what === 'weak' && ev.weak))) inst.hit = true;
      if (ev.type === 'kill' && c.what === 'kill') inst.hit = true;
      if (ev.type === 'roundEnd' || ev.type === 'end') return set(inst.hit ? 'cleared' : 'failed');
      return null;
    default: return null;
  }
}
