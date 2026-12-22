// 戦闘の中の仲間の仕事(EXPANSION §3):設置・魅了・BAN ゲージ・タロット・てぇてぇ連携技・控えとの交代。DOM を知らない。
// Battle(battle.js)から呼ばれる。結果はログ(b.log)の順に書く。見た目は ui.js の vs.view の仕組みで、ログの順に反映される。
import { P, SKILLS } from './params.js';
import { TAROT, PAIRS, pairKey } from './data/crew.js';
import { pairVal, pairAdd, pairsAmong, gearFx, crewName } from './crew.js';
import { banAdd } from './happen.js';
import { fxK } from './listeners.js';
import { devOn } from './desk.js';

const C = new Proxy({}, { get: (_, k) => P.crew[k] });
const T = new Proxy({}, { get: (_, k) => P.crew.tete[k] });

// ---- 戦闘のはじめ ----
export function crewInit(b) {
  const ids = b.allies.map(a => a.id);
  b.gearFx = { charm: b.noGear ? 0 : gearFx(b.save, ids, 'charm'), banRed: b.noGear ? 0 : gearFx(b.save, ids, 'banRed'), setupLife: b.noGear ? 0 : gearFx(b.save, ids, 'setupLife'),
    startHeat: b.noGear ? 0 : gearFx(b.save, ids, 'startHeat'), teteStart: b.noGear ? 0 : gearFx(b.save, ids, 'teteStart') };
  b.setups = []; b.fate = null; b.godR = 0; b.live.godNow = false; b.noTrollR = 0; b.critActs = 0; b.critNow = false; b.omenOn = false; b.fixUsed = false; b.swapUsed = false;
  b.tete = { gauge: Math.min(T.max, b.gearFx.teteStart), used: false, ready: false };
  b.fieldIds = new Set(ids);     // この戦闘に出た人(勝ったときのペアの仲 +1 に使う)
  b.prevAlly = null; b.hitRound = {}; b.teteRound = {};
  if (b.tete.gauge >= T.max) b.tete.ready = true;
}
export function crewStart(b) { if (b.gearFx.startHeat) b.live.addHeat(b.gearFx.startHeat); }

// ---- 控えとの交代(フリー行動・1 ラウンド 1 回。ユウは交代できない) ----
export function canSwap(b) { return b.phase === 'input' && !b.swapUsed && b.bench.length > 0 && b.rule !== 'solo' && !b.ended; }
export function doSwap(b, outId, inId) {
  if (!canSwap(b) || outId === 'yu') return false;
  const oi = b.allies.findIndex(a => a.id === outId), bi = b.bench.findIndex(a => a.id === inId);
  if (oi < 0 || bi < 0) return false;
  const out = b.allies[oi], inn = b.bench[bi];
  b.allies[oi] = inn; b.bench[bi] = out; delete b.inputs[outId]; delete b.lastInputs[outId];
  b.inputs[inId] = { cmd: 'swapin' };            // 交代した人は、そのラウンドの入力は済み(行動が 2 回にならない)
  b.swapUsed = true; b.fieldIds.add(inId);
  if (b.g) b.g.toast(`${inn.name}と交代。コメント欄の流れが変わる`);
  b.emit({ type: 'swap', out: outId, inn: inId });
  return true;
}

// ---- BAN ゲージ ----
export function addBan(b, n) {
  const L = b.live; const m = Math.max(0, n - (b.gearFx.banRed || 0));
  if (b.g) banAdd(b.g, m); else L.ban = Math.min(100, (L.ban || 0) + Math.round(m * (fxK(L, 'kiyaku') ? 0.6 : 1) * (L.banMul || 1)));
  b.log.push({ k: 'ban', v: L.ban || 0 });
}
export const banStopped = b => !!(b.live && b.live.banStop);
export function skillBlocked(b, act) { const d = act && act.cmd === 'skill' ? SKILLS[act.skill] : null; return !!(d && d.ban && banStopped(b)); }

// ---- 魅了 ----
const tnCharm = b => (b.tn && b.tn.ally && b.tn.ally.charm) || 0;   // 時間帯のテンション(第5章:夜明け前のダウナー +15%)
function charmTry(b, a, t, p0) {
  const boss = !!t.boss, p = boss ? C.charm.pBoss : Math.min(0.99, p0 + (b.gearFx.charm || 0) + tnCharm(b)), rounds = boss ? C.charm.roundsBoss : C.charm.rounds;
  if (b.rng.next() < p) { t.st.charm = Math.max(t.st.charm || 0, rounds); b.log.push({ k: 'text', s: `${t.name}は ${a.name}に 見とれている!` }); return true; }
  b.log.push({ k: 'text', s: `${t.name}には 効かなかった…` }); return false;
}
// 魅了中の敵の行動(enemyDo の頭で呼ぶ)。true なら、その敵の行動はここで終わり
export function charmAct(b, e) {
  if (!(e.st.charm > 0)) return false;
  const mates = b.alive('enemy').filter(x => x !== e);
  if (mates.length && b.rng.next() < C.charm.hitOther) {
    const t = b.rng.pick(mates); b.log.push({ k: 'act', who: e.key, s: `${e.name}は 見とれたまま ${t.name}を殴った!`, fx: 'slash', to: t.key });
    const r = b.damage(e, t, { pw: 100, kind: 'phys', noCrit: true }); b.hurt(t, r.dmg, { by: e.id, cmd: 'charm' });
  } else b.log.push({ k: 'text', s: `${e.name}は うっとりして 動かない` });
  return true;
}

// ---- スキル ----
const allyName = (b, id) => { const a = [...b.allies, ...b.bench].find(x => x.id === id); return a ? a.name : crewName(id, b.save); };
export function crewSkill(b, a, act, sk, mulFollow = 1) {
  const L = b.live, g = b.g;
  switch (sk.kind) {
    case 'camera': case 'drone': {
      const life = sk.rounds + (b.gearFx.setupLife || 0);
      b.setups = b.setups.filter(s => !(s.kind === sk.kind && s.owner === a.id)); b.setups.push({ kind: sk.kind, owner: a.id, left: life, pw: sk.pw });
      b.log.push({ k: 'text', s: sk.kind === 'camera' ? `${a.name}は 自走カメラを置いた!(${life} ラウンド、毎ラウンド敵を撮る)` : `${a.name}は ドローンを飛ばした!(${life} ラウンド、敵全体に雷)` });
      if (sk.kind === 'camera') { const e = b.alive('enemy')[0]; if (e && e.data && e.data.hint) b.hintText = `自走カメラ:${e.name}の撮れ高は「${e.data.hint}」`; }
      return;
    }
    case 'noise': {
      b.noTrollR = sk.rounds; for (const it of [...b.feed.items]) if (it.kind === 'arashi' && !it.reg) b.feed.remove(it.id, 'cancel');
      b.log.push({ k: 'text', s: `${a.name}の ノイズキャンセル。荒らしコメントが ${sk.rounds} ラウンド 出なくなった` }); return;
    }
    case 'mpheal': {
      const t = b.allies.find(x => x.id === act.target && x.alive) || b.alive('ally').sort((p, q) => p.mp / (p.maxMp || 1) - q.mp / (q.maxMp || 1))[0]; if (!t) return;
      const v = Math.floor(t.maxMp * sk.frac); t.mp = Math.min(t.maxMp, t.mp + v); b.log.push({ k: 'text', s: `${t.name}の MP が ${v} 回復` }); return;
    }
    case 'flare': {
      const es = b.alive('enemy'); for (const e of es) e.st.blind = sk.rounds;
      b.log.push({ k: 'text', s: `照明弾! 敵全体の命中が ${sk.rounds} ラウンド 下がった` });
      if (L.night) { b.log.push({ k: 'fx', fx: 'light', to: es[0] && es[0].key }); for (const e of es) { const r = b.damage(a, e, { pw: sk.pw, kind: 'mag', elem: 'light' }); b.hurt(e, Math.floor(r.dmg * mulFollow), { crit: r.crit, weak: r.weak, by: a.id, elem: 'light', cmd: 'skill' }); } }
      return;
    }
    case 'fix': {
      if (b.fixUsed) { b.log.push({ k: 'text', s: '修理は 1 戦闘に 1 回' }); return; }
      b.fixUsed = true; const was = !!L.micOff; L.micOff = null; b.log.push({ k: 'text', s: was ? `${a.name}は 止まった機材を 直した!` : `${a.name}は 機材を 点検した。異常なし` }); return;
    }
    case 'god': { b.godR = sk.rounds; b.live.godNow = true; b.log.push({ k: 'text', s: `${a.name}の 自作の神機材! 設置の物の効果が ${sk.rounds} ラウンド ×2` }); return; }
    case 'kiss': {
      if (banStopped(b)) { a.mp += sk.mp; b.log.push({ k: 'text', s: '一時停止処分のあいだは 投げキッスが使えない…' }); return; }
      const es = sk.all ? b.alive('enemy') : [b.pickEnemy(act.target)].filter(Boolean);
      for (const t of es) { b.log.push({ k: 'fx', fx: 'light', to: t.key }); charmTry(b, a, t, sk.all ? 0.6 : C.charm.p); }
      addBan(b, sk.ban); if (b.mirrorKiss) b.mirrorKiss(sk.ban); return;
    }
    case 'talk': { if (b.onTalk) b.onTalk(a, sk); else b.log.push({ k: 'text', s: '…………' }); return; }
    case 'tarot': {
      let pool = TAROT; if (devOn(L, 'crystal')) pool = TAROT.filter(x => x.id !== 'moon');   // 占いの水晶:「月(何も起きない)」が出ない
      let c = b.rng.pick(pool); if (c.id === 'moon' && b.save.flags['luna.awake'] && b.tn && (b.tn.id === 'ake' || b.tn.id === 'asa')) c = TAROT.find(x => x.id === 'sun') || c;   // ルナ覚醒(第5章):夜明け前・朝は「月」が「太陽」に
      b.log.push({ k: 'text', s: `${a.name}は タロットを 1 枚 引いた…「${c.name}」` });
      const al = b.alive('ally');
      if (c.id === 'sun') for (const x of al) x.buffs.push({ stat: 'atk', mul: 1.15, r: sk.rounds }, { stat: 'mag', mul: 1.15, r: sk.rounds });
      else if (c.id === 'tower') for (const x of al) x.buffs.push({ stat: 'def', mul: 1.15, r: sk.rounds });
      else if (c.id === 'star') L.addHeat(15);
      else if (c.id === 'fortune') b.donate();
      else if (c.id === 'hermit') for (const e of b.alive('enemy')) e.buffs.push({ stat: 'spd', mul: 0.8, r: sk.rounds });
      b.log.push({ k: 'text', s: c.text }); return;
    }
    case 'omen': { b.omenOn = true; b.log.push({ k: 'text', s: `${a.name}の 星詠み。敵の次の行動が 見える(ネタバレの減点なし)` }); return; }
    case 'veil': { for (const x of b.alive('ally')) x.buffs.push({ stat: 'eva', add: sk.eva, r: sk.rounds }); b.log.push({ k: 'text', s: `月光の帳。味方全体が ${sk.rounds} ラウンド かわしやすくなった` }); return; }
    case 'thread': {
      const t = b.pickEnemy(act.target), f = b.alive('ally').filter(x => !x.guest).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0]; if (!t || !f) return;
      b.fate = { ally: f.id, enemy: t.key, r: sk.rounds }; b.log.push({ k: 'text', s: `運命の糸。${f.name}と ${t.name}が結ばれた(${sk.rounds} ラウンド)` }); return;
    }
    case 'moon': {
      const es = b.alive('enemy'), mul = L.heat >= 80 ? 1.3 : 1; if (es[0]) b.log.push({ k: 'fx', fx: 'light', to: es[0].key });
      for (const e of es) { const r = b.damage(a, e, { pw: sk.pw, kind: 'mag', elem: sk.elem }); b.hurt(e, Math.floor(r.dmg * mulFollow * mul), { crit: r.crit, weak: r.weak, by: a.id, elem: sk.elem, cmd: 'skill' }); }
      L.ban = 0; b.log.push({ k: 'ban', v: 0 }); b.log.push({ k: 'text', s: `${a.name}「今日はここまで、いい子たち」` }); return;
    }
    // ---- ガルド(第4章。CH4 §5.1) ----
    case 'seiron': {   // 正論:荒らし・アンチ系の敵には ×2
      const t = b.pickEnemy(act.target); if (!t) return; b.log.push({ k: 'fx', fx: 'slash', to: t.key });
      const anti = ['arashi', 'anti', 'troll', 'shiji', 'sutema', 'pakuri', 'hyena'].includes(t.id); const r = b.damage(a, t, { pw: sk.pw * (anti ? 2 : 1), kind: 'phys' });
      if (anti) b.log.push({ k: 'text', s: `ガルド「……筋が通っていない」(${t.name}に 正論が刺さった ×2)` });
      b.hurt(t, Math.floor(r.dmg * mulFollow), { crit: r.crit, weak: r.weak, by: a.id, cmd: 'skill' }); return;
    }
    case 'cover': { b.cover = { id: a.id, left: sk.rounds + 1 }; b.log.push({ k: 'text', s: `${a.name}は 仲間の前に 立った!(${sk.rounds} ラウンド かばう)` }); return; }
    case 'counter': { a.buffs.push({ stat: 'def', mul: 1.4, r: sk.rounds }); a.counter = { left: sk.rounds + 1, pw: sk.pw }; b.log.push({ k: 'text', s: `${a.name}は 黙って 構えた。受けた分だけ 返す` }); return; }
    case 'scar': { const c = Math.min(a.hp - 1, Math.ceil(a.maxHp * sk.frac)); a.hp -= c; a.buffs.push({ stat: 'atk', mul: 1.4, r: sk.rounds }); b.log.push({ k: 'dmg', to: a.id, side: 'ally', amount: c, crit: false, weak: false }); b.log.push({ k: 'text', s: `${a.name}の 古傷が うずく。攻が 上がった(${sk.rounds} ラウンド)` }); return; }
    case 'heavy': {
      const t = b.pickEnemy(act.target); if (!t) return; b.log.push({ k: 'fx', fx: 'slash', to: t.key });
      const r = b.damage(a, t, { pw: sk.pw, kind: 'phys' }); b.hurt(t, Math.floor(r.dmg * mulFollow), { crit: r.crit, weak: r.weak, by: a.id, cmd: 'skill' });
      a.stunNext = true; b.log.push({ k: 'text', s: `${a.name}は 反動で 次のラウンドは 動けない` }); return;
    }
    case 'back': { for (const x of b.alive('ally')) x.buffs.push({ stat: 'def', mul: 1.25, r: sk.rounds }, { stat: 'atk', mul: 1.1, r: sk.rounds }); L.addHeat(10); b.log.push({ k: 'text', s: `${a.name}は 何も言わず 背中を向けた。味方全体の守・攻が 上がった` }); return; }
    case 'second': { for (const x of b.alive('ally')) { const h = Math.floor(x.maxHp * sk.frac); x.hp = Math.min(x.maxHp, x.hp + h); b.log.push({ k: 'heal', to: x.id, amount: h }); x.buffs.push({ stat: 'atk', mul: 1.15, r: sk.rounds }); } b.log.push({ k: 'text', s: `${a.name}「……もう一度だけ、英雄をやる」` }); return; }
    default: b.log.push({ k: 'text', s: 'まだ使えない(枠だけのスキル)' });
  }
  void g;
}

// ---- ラウンドの終わり:設置の物が働く・魅了/命中低下/運命の糸の寿命・星詠み ----
export function crewRoundEnd(b) {
  const L = b.live, mul = b.godR > 0 ? 2 : 1;
  for (const s of b.setups) {
    const owner = [...b.allies, ...b.bench].find(x => x.id === s.owner); if (!owner) continue;
    const es = b.alive('enemy'); if (!es.length) break;
    if (s.kind === 'camera') {
      const t = es[0]; b.log.push({ k: 'act', who: owner.id, s: `自走カメラが ${t.name}を撮影!`, fx: 'light', to: t.key });
      const r = b.damage(owner, t, { pw: s.pw * mul, kind: 'phys', noCrit: true }); b.hurt(t, r.dmg, { weak: r.weak, by: owner.id, cmd: 'setup' });
    } else if (s.kind === 'drone') {
      b.log.push({ k: 'act', who: owner.id, s: 'ドローン編隊が 敵全体へ!', fx: 'light', to: es[0].key });
      for (const t of es) { if (!t.alive) continue; const r = b.damage({ ...owner, mag: Math.max(owner.atk, owner.mag) }, t, { pw: s.pw * mul, kind: 'mag', elem: 'thunder', noCrit: true }); b.hurt(t, r.dmg, { weak: r.weak, by: owner.id, elem: 'thunder', cmd: 'setup' }); }
    }
    s.left--;
  }
  b.setups = b.setups.filter(s => s.left > 0);
  if (b.godR > 0) b.godR--;
  b.live.godNow = b.godR > 0;       // 自作の神機材:机のシナジーの数字も ×2(desk.js synK)
  if (b.noTrollR > 0) b.noTrollR--;
  for (const e of b.enemies) { if (e.st.charm > 0) e.st.charm--; if (e.st.blind > 0) e.st.blind--; if (e.omen) e.omen = null; }
  if (b.fate) { b.fate.r--; if (b.fate.r <= 0) b.fate = null; }
  if (b.omenOn) { b.omenOn = false; for (const e of b.alive('enemy')) e.omen = previewAct(b, e); }
  void L;
}
// 星詠み用:次の行動の見こみ(状態を変えない)
export function previewAct(b, e) {
  const r = b.round + 1;
  if (e.skipNext) return 'うごかない'; if (e.asleep) return 'ねむっている'; if (e.st.charm > 0) return 'うっとり';
  switch (e.id) {
    case 'mugon': return r % 2 === 0 ? '体当たり' : 'うごかない';
    case 'arashi': return e.unblocked >= 2 && !e.shy ? 'てれて逃げる' : r % 2 === 0 ? '荒らしコメント' : 'かみつき';
    case 'shiji': return e.followed >= 2 && !e.rock ? '岩にぶつかる' : r % 2 === 0 ? '指示' : 'なぐる';
    case 'sutema': return r % 2 === 1 ? '胞子' : '札';
    case 'tensai': return !e.grabbed && r >= 2 ? 'ぬすむ' : 'つつく';
    case 'doutou': return b.cry > 0 ? '泣く' : r % 2 === 0 ? '吸い取り' : '体当たり';
    default: return 'こうげき';
  }
}
// 運命の糸:結ばれた味方のダメージの半分が、結ばれた敵にも入る
export function fateOnHurt(b, t, dmg) {
  if (!b.fate || t.id !== b.fate.ally || dmg <= 0) return;
  const e = b.enemies.find(x => x.key === b.fate.enemy && x.alive); if (!e) return;
  b.hurt(e, Math.max(1, Math.floor(dmg * 0.5)), { by: 'luna', from: 'fate' });
}
export const evaOf = t => (t.buffs || []).reduce((s, x) => s + (x.stat === 'eva' ? x.add : 0), 0);

// ---- てぇてぇ(§3.5)。ゲージはこの戦闘だけ。出ている 3 人のうち仲 30 以上のペアで共通 ----
export const tetePairs = b => (b.rule === 'solo' ? [] : pairsAmong(b.save, b.alive('ally').filter(a => !a.guest).map(a => a.id)));
export function teteGain(b, d, why) {
  const t = b.tete; if (t.used || d <= 0 || !tetePairs(b).length) return;
  const was = t.gauge; t.gauge = Math.min(T.max, t.gauge + d); b.log.push({ k: 'teteg', v: t.gauge, why });
  if (t.gauge >= T.max && was < T.max) { t.ready = true; b.log.push({ k: 'tete.ready' }); b.tag('tete.ready', 12); }
}
// 続けて動いた(同じラウンドで、ペアの 2 人が前後して行動した)
export function teteOnAct(b, a) {
  const prev = b.prevAlly; b.prevAlly = a.id;
  if (prev && prev !== a.id) { const k = pairKey(prev, a.id); if (pairsAmong(b.save, [prev, a.id]).length && !b.teteRound[k + ':c']) { b.teteRound[k + ':c'] = 1; teteGain(b, T.consec, 'consec'); } }
}
// 2 人が同じ敵を攻撃した
export function teteOnHit(b, a, t) {
  const hr = b.hitRound[t.key] || (b.hitRound[t.key] = new Set());
  for (const o of hr) if (o !== a.id) { const k = pairKey(o, a.id); if (pairsAmong(b.save, [o, a.id]).length && !b.teteRound[k + ':f']) { b.teteRound[k + ':f'] = 1; teteGain(b, T.focus, 'focus'); } }
  hr.add(a.id);
}
// 片方がもう片方を回復した
export function teteOnHeal(b, healer, target) {
  if (!healer || !target || healer.id === target.id) return;
  if (pairsAmong(b.save, [healer.id, target.id]).length) teteGain(b, T.cover, 'cover');
}
// 撃てるペア(行動する人 a が入っているもの。相方が生きていて、まだ入力していない/していてもよい)
export function teteChoices(b, a) {
  if (!b.tete.ready || b.tete.used || b.phase !== 'input') return [];
  return tetePairs(b).filter(k => PAIRS[k].ids.includes(a.id)).map(k => { const o = PAIRS[k].ids.find(i => i !== a.id); return { key: k, name: PAIRS[k].name, partner: o, strong: pairVal(b.save, ...PAIRS[k].ids) >= C.pair.strong }; });
}
// 入力:撃つ人が選ぶと、相方の入力は「合わせる」で埋まる(2 人とも行動を使う)
export function teteSubmit(b, id, act) {
  const ch = teteChoices(b, b.allies.find(a => a.id === id) || {}); const c = ch.find(x => x.key === act.pair); if (!c) return false;
  b.inputs[id] = { cmd: 'tete', pair: c.key, target: act.target }; b.inputs[c.partner] = { cmd: 'tetep', pair: c.key, target: act.target }; return true;
}
// 実行(ペアの先に動く人のところで 1 回だけ)。ペアの片方が倒れていたら不発(ゲージはそのまま)
export function teteDo(b, a, act) {
  const d = PAIRS[act.pair]; if (!d || b.tete.used) return;
  const lead = b.allies.find(x => x.id === d.lead), other = d.ids.map(i => b.allies.find(x => x.id === i));
  if (!lead || other.some(x => !x || !x.alive)) { b.log.push({ k: 'text', s: '息が合わなかった…(てぇてぇは 取っておく)' }); return; }
  const v = pairVal(b.save, ...d.ids), s = v >= C.pair.strong ? 1 : 0, L = b.live;
  b.tete.used = true; b.tete.ready = false; b.tete.gauge = 0; b.log.push({ k: 'teteg', v: 0, why: 'use' });
  b.log.push({ k: 'tete', name: d.name, names: d.ids.map(i => allyName(b, i)), pair: act.pair });
  b.emit({ type: 'act', actor: lead.id, side: 'ally', cmd: 'tete', pair: act.pair, skill: null, elem: 'phys', target: act.target });
  const A = { ...lead, atk: Math.max(lead.atk, lead.mag), mag: Math.max(lead.atk, lead.mag) };   // 連携技は「強いほうの力」で撃つ
  const hit = (t, pw, kind, elem) => { if (!t || !t.alive) return 0; const r = b.damage(A, t, { pw, kind, elem }); b.hurt(t, r.dmg, { crit: r.crit, weak: r.weak, by: lead.id, elem, cmd: 'tete' }); return r.dmg; };
  const es = () => b.alive('enemy');
  switch (d.fx) {
    case 'allphys': {
      if (es()[0]) b.log.push({ k: 'fx', fx: 'slash', to: es()[0].key }); for (const t of [...es()]) hit(t, d.pw[s], 'phys', 'phys');
      for (const x of b.alive('ally')) { const h = Math.floor(x.maxHp * d.heal[s]); x.hp = Math.min(x.maxHp, x.hp + h); b.log.push({ k: 'heal', to: x.id, amount: h }); b.emit({ type: 'heal', from: lead.id, to: x.id, amount: h, side: 'ally' }); }
      break;
    }
    case 'onephys': {
      const t = b.pickEnemy(act.target); if (!t) break; b.log.push({ k: 'fx', fx: 'slash', to: t.key }); { const yu = b.allies.find(x => x.id === 'yu'); const hp = d.half && yu && yu.hp <= yu.maxHp / 2 ? d.half : 1; if (hp > 1) b.log.push({ k: 'text', s: '傷ついた弟子を、師が支える。威力 ×1.3' }); hit(t, Math.floor(d.pw[s] * hp), 'phys', 'phys'); }
      if (d.clipX2 && !t.alive) { L.addClip('tete', T.score, b.frame('tete')); b.log.push({ k: 'text', s: 'とどめ! 名場面が 2 倍で切り抜かれる' }); }
      break;
    }
    case 'crits': {
      b.log.push({ k: 'text', s: es().map(e => `${e.name} HP ${e.hp}/${e.maxHp}`).join(' / ') }); b.critActs = d.n3[s]; b.log.push({ k: 'text', s: `次の ${d.n3[s]} 行動が 会心になる!` }); break;
    }
    case 'allthunder': {
      if (es()[0]) b.log.push({ k: 'fx', fx: 'light', to: es()[0].key }); for (const t of [...es()]) hit(t, d.pw[s], 'mag', 'thunder');
      b.godR = Math.max(b.godR, d.god[s]); b.live.godNow = true; b.log.push({ k: 'text', s: `設置の物が ${d.god[s]} ラウンド ×2 になった` }); break;
    }
    case 'multi': {
      let t = b.pickEnemy(act.target); for (let i = 0; i < d.hits[s] && t; i++) { if (!t.alive) t = b.pickEnemy(null); if (!t) break; b.log.push({ k: 'fx', fx: 'slash', to: t.key }); hit(t, d.pw[s], 'phys', 'phys'); }
      L.addClip('tete', T.score, b.frame('tete')); b.log.push({ k: 'text', s: '切り抜き候補が 1 つ 増えた' }); break;
    }
    case 'mpall': {
      for (const x of b.alive('ally')) x.mp = Math.min(x.maxMp, x.mp + Math.floor(x.maxMp * d.frac[s])); L.micOff = null; b.log.push({ k: 'text', s: '味方全体の MP が回復。機材トラブルも直った' }); break;
    }
    case 'guardup': {
      for (const x of b.alive('ally')) x.buffs.push({ stat: 'def', mul: 1.25, r: 3 }, { stat: 'eva', add: 0.15, r: 3 });
      b.log.push({ k: 'text', s: '大人組の余裕。味方全体の 守 +25%・回避 +15%(3 ラウンド)' }); break;
    }
    case 'charmall': {
      for (const t of es()) { const boss = !!t.boss; if (b.rng.next() < (boss ? C.charm.pBoss : Math.min(0.99, d.p[s] + tnCharm(b)))) { t.st.charm = boss ? C.charm.roundsBoss : C.charm.rounds; b.log.push({ k: 'text', s: `${t.name}は 見とれている!` }); } else b.log.push({ k: 'text', s: `${t.name}には 効かなかった…` }); }
      b.log.push({ k: 'text', s: '編集でうまく隠した。BAN ゲージは 上がらない' }); break;
    }
    default: b.log.push({ k: 'text', s: 'まだ使えない' });
  }
  // 共通:弾幕・熱量・同接・名場面
  L.addHeat(T.heat); L.gainU(T.u, 0, { why: 'tete' }); L.addClip('tete', T.score, b.frame('tete'));
  const f = b.feed; for (const w of ['てぇてぇ', 'てぇてぇ…', 'てぇてぇ!!', '尊い', 'ありがとう']) f.flying.push({ text: w, born: f.t, len: w.length + 4 });
  b.tag('tete', 12); for (const i of d.ids) for (const j of d.ids) if (i < j) pairAdd(b.save, i, j, C.pair.tete);
  b.stats.tete = (b.stats.tete || 0) + 1;
}
