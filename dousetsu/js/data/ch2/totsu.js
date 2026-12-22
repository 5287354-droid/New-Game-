// 第2章の大ギミック「凸」(CH2_3 §5)。状態: IDLE → ANNOUNCE(8歩) → APPROACH(歩いてくる) → MEET(凸カード) → 迎える/断る/見破る/戦う。
// 画面(カード)は g.setScreen({type:'totsu'}) で出す。結果は fieldEvent で探索お題・撮れ高スポットに伝える。
import { P, ITEMS, REGULARS } from '../../params.js';
import { DIRV, DIRS } from '../../mapkit.js';
import { makeGuest } from '../../battle.js';

import { hashStr } from '../../rng.js';

const L = (who, t) => ({ who, t });
const PICO = 'ピコ';
const T = new Proxy({}, { get: (_, k) => P.totsu[k] });   // params.js との循環 import のため、使うときに引く
export const KIND_ORDER = ['ouen', 'guide', 'gift', 'kosan', 'strong', 'bake', 'troll', 'binjo', 'neta'];
export const KINDS = {
  ouen:   { jp: '応援凸', good: true, line: 'ずっと見てました! 手伝います', wrong: 'この森、はじめてです' },
  guide:  { jp: '道案内凸', good: true, line: 'この森、地元なんで案内します', wrong: 'ここ、はじめて来ました' },
  gift:   { jp: '差し入れ凸', good: true, line: '差し入れです! 受け取ってください', wrong: '手ぶらです' },
  kosan:  { jp: '古参凸', good: true, line: '最初から見てました。古参ヅラですみません', wrong: '今日はじめて見ました' },
  strong: { jp: '腕自慢凸', good: true, line: '腕に自信あります! 戦わせてください', wrong: '戦いは苦手です' },
  bake:   { jp: '化け狸凸', good: false, line: '' },
  troll:  { jp: '凸荒らし', bad: true, line: '凸でーす!ww 配信つまんなw' },
  binjo:  { jp: '便乗配信者', bad: true, line: 'コラボしません? 俺の配信にも来てよ' },
  neta:   { jp: 'ネタバレ凸', bad: true, line: 'この先のあれね、実はさ…' },
};
const WEIGHT = { omote: [18, 10, 12, 6, 8, 16, 14, 8, 8], oku: [14, 16, 10, 6, 10, 20, 10, 8, 6], village: [0, 0, 0, 0, 0, 100, 0, 0, 0] };
const NAMES = ['ナギサ', 'ハルト', 'ミナモ', 'ソウタ', 'リン', 'カイ', 'ユズ', 'トモヤ', 'アオイ', 'レン', 'ヒビキ', 'サクラ'];
const FACES = ['Villager2', 'Villager3', 'Villager4', 'Woman', 'Child', 'Noble', 'OldMan2', 'Monk'];
const GIFTS = ['yakusou', 'mizu', 'kanpan', 'dokukeshi', 'yakusou2', 'mizu2', 'onigiri'];

export const ext = g => { const L0 = g.live; if (!L0) return null; return L0.ext || (L0.ext = { seed: 1, n: 0, uses: {}, wild: { cool: 0, count: 0, step: 0 }, scan: T.scan.perStream, board: 'normal', accepted: 0, goodAccepted: 0, exposed: 0, refusedGood: 0, stolenSum: 0, lostLoops: 0, gone: {}, follow: 0, tt: null, noShow: false }); };
export const placeOf = g => { const m = g.save.pos.map; if (m === 'mayoi_oku') { const p = g.save.pos; return p.x >= 7 && p.x <= 28 && p.y <= 21 ? 'village' : 'oku'; } return m === 'mayoi_mae' ? 'omote' : 'omote'; };
const board = g => T.board[(ext(g) || {}).board || 'normal'] || T.board.normal;
const worn = (g, key) => g.save.party.reduce((a, p) => a + (['w', 'a', 'x'].some(k => p.equip && p.equip[k] && ((g.EQ || {})[p.equip[k]] || {})[key]) ? 1 : 0), 0);
import { EQUIP } from '../../registry.js';
const gearHas = (g, key) => g.save.party.some(p => p.on !== false && ['w', 'a', 'x'].some(k => p.equip && p.equip[k] && EQUIP[p.equip[k]] && EQUIP[p.equip[k]][key]));
void worn;

// ---- 重み(§5.3) ----
export function weights(g, place, boss = false) {
  const w = [...WEIGHT[place] || WEIGHT.omote], L0 = g.live, sv = g.save, b = board(g);
  const cat = { good: [0, 1, 2, 3, 4], bake: [5], bad: [6, 7, 8] };
  const adj = (c, d) => { const idx = cat[c], sum = idx.reduce((a, i) => a + w[i], 0); if (sum <= 0) return; const to = Math.max(0, sum + d); idx.forEach(i => { w[i] = w[i] * to / sum; }); };
  if (place !== 'village') {
    if (L0 && L0.heat >= 60) { adj('good', 8); adj('bad', -4); }
    if (sv.rep >= 30) { adj('good', 6); adj('bad', -6); } else if (sv.rep <= -30) { adj('good', -6); adj('bad', 10); }
    if (sv.flaming) { adj('good', -10); adj('bake', 5); adj('bad', 15); }
    adj('good', b.good); adj('bake', b.bake); adj('bad', b.bad);
    if (L0 && L0.kessoku && (sv.regulars.haha || sv.regulars.migihidari)) return [0, 0, 0, 100, 0, 0, 0, 0, 0];
    const e = ext(g); if (e && e.exposed >= 3) adj('bake', -(w[5] * 0.5));
    if (boss) adj('bake', 0);
  }
  return w;
}
export function pickKind(g, place) { const w = weights(g, place); return KIND_ORDER[KIND_ORDER.indexOf(g.rng.weighted(KIND_ORDER.map((k, i) => ({ k, w: w[i] })), x => x.w).k)]; }

// ---- カードをつくる(§5.4) ----
export function makeCard(g, kind, o = {}) {
  const rng = g.rng, tell = !!gearHas(g, 'tell');
  const real = kind, K = KINDS[kind];
  const goodClaims = ['ouen', 'guide', 'kosan', 'strong'];
  const claim = kind === 'bake' ? (o.claim || rng.pick(goodClaims)) : kind;
  const C = KINDS[claim];
  const name = o.name || rng.pick(NAMES), face = o.face || (kind === 'troll' ? 'FighterRed' : kind === 'binjo' ? 'KnightGold' : rng.pick(FACES));
  const card = { id: ++g._cardId || (g._cardId = 1), name, face, real, claim, claimJp: C.jp, line: kind === 'bake' ? C.line : K.line, bad: !!K.bad, canExpose: !K.bad, tail: false, leaf: false, nanashi: false, clues: [], revealed: null, prior: !!o.prior, priorLine: o.priorLine || '', ctx: o.ctx || 'field', practice: !!o.practice, who: o.who || null };
  const M = g.M(), dark = M && M.dark;
  const regs = [g.save.regulars.migihidari ? 'みぎひだり' : null, 'まよい人'].filter(Boolean);
  if (kind === 'bake') {
    const t = o.tells || {};
    let tail = t.tail != null ? t.tail : rng.next() < (dark ? T.tells.tailGrass : T.tells.tail);
    let nm = t.name != null ? t.name : rng.next() < T.tells.name, ln = t.line != null ? t.line : rng.next() < T.tells.line, lf = t.leaf != null ? t.leaf : rng.next() < T.tells.leaf, na = t.nanashi != null ? t.nanashi : rng.next() < (g.live && g.live.kessoku ? 1 : T.tells.nanashi);
    if (tell && !(tail && nm && ln && lf)) { if (!tail) tail = true; else if (!lf) lf = true; else if (!ln) ln = true; else nm = true; }
    if (!(tail || nm || ln || lf || na)) tail = true;
    card.tail = tail; card.leaf = lf; card.nanashi = na;
    if (ln) card.line = C.wrong;
    if (nm) card.clues.push({ who: rng.pick(regs), text: 'その人 さっき ちがうなまえ', true: true });
    if (na && g.save.regulars.nanashi) card.clues.push({ who: '名無しの村人', text: 'たぬき', true: true });
    if (card.prior && !card.priorLine) card.priorLine = '前に会いましたよね?';
  } else if (!K.bad) {
    card.clues.push({ who: 'ゆるふわ', text: `${name}さん初見!よろしく`, true: false });
    if (rng.next() < T.tells.fakeAccuse) card.clues.push({ who: '荒らし', text: 'こいつ狸じゃね?(適当)', liar: true });
  } else card.clues.push({ who: '荒らし', text: kind === 'troll' ? 'うおw 来たw' : kind === 'binjo' ? 'あー、また便乗' : 'ネタバレだー!', liar: true });
  if (card.clues.length === 0) card.clues.push({ who: 'ゆるふわ', text: `${name}さん、いらっしゃい`, true: false });
  return card;
}

// ---- アクター(歩いてくる凸の人) ----
function bfsDist(M, g, from, limit = 60) {
  const d = new Map([[from.x + ',' + from.y, 0]]), q = [[from.x, from.y]];
  while (q.length) { const [x, y] = q.shift(); const c = d.get(x + ',' + y); if (c >= limit) continue; for (const dr of DIRS) { const nx = x + DIRV[dr][0], ny = y + DIRV[dr][1], k = nx + ',' + ny; if (d.has(k) || !M.inb(nx, ny) || g.isBlocked(M, nx, ny) || g.symbolAt(M.id, nx, ny) || M.warps[k]) continue; d.set(k, c + 1); q.push([nx, ny]); } }
  return d;
}
function spawnActor(g, card) {
  const M = g.M(), p = g.save.pos, d = bfsDist(M, g, p, 9); const cand = [];
  for (const [k, v] of d) if (v >= 4 && v <= 6) { const [x, y] = k.split(',').map(Number); cand.push([x, y]); }
  if (!cand.length) for (const [k, v] of d) if (v >= 2) { const [x, y] = k.split(',').map(Number); cand.push([x, y]); }
  if (!cand.length) return null;
  const [x, y] = g.rng.pick(cand), faceSpr = card.face === 'MaskFrog' ? 'Character/MaskFrog' : `Character/${card.face}`;
  g.actors = [{ id: 'tt' + card.id, map: M.id, x, y, dir: 'down', sprite: faceSpr, emote: true, card }];
  return g.actors[0];
}
function stepActor(g) {
  const a = (g.actors || [])[0]; if (!a) return;
  const M = g.M(), p = g.save.pos; if (a.map !== M.id) return;
  const d = bfsDist(M, g, p, 70), cur = d.get(a.x + ',' + a.y);
  if (cur == null) { a.x = p.x; a.y = p.y + 1; return; }
  if (cur <= 1) return;
  let best = null;
  for (const dr of DIRS) { const nx = a.x + DIRV[dr][0], ny = a.y + DIRV[dr][1], v = d.get(nx + ',' + ny); if (v != null && v < cur && !(nx === p.x && ny === p.y) && (!best || v < best.v)) best = { v, nx, ny, dr }; }
  if (best) { a.x = best.nx; a.y = best.ny; a.dir = best.dr; }
}

// ---- 凸を呼ぶ ----
function pickCard(g, place, o = {}) {
  const e = ext(g), live = g.live; e.n++;
  const key = live && live.key; let forced = null;
  if (key === 'mayoi:mid' && !g.save.flags.E26) {
    if (e.n === 1 && !g.save.flags.E23) { g.save.flags.E23 = true; forced = makeCard(g, 'guide', { name: 'ミナモ', face: 'Villager3' }); forced.line = '凸です! この森、地元なんで案内します'; forced.intro = 'E23'; }
    else if (e.n === 2 && !g.save.flags.E24) { g.save.flags.E24 = true; forced = makeCard(g, 'bake', { claim: 'ouen', tells: { tail: true, name: true, line: false, leaf: false, nanashi: false }, name: 'ハルト', face: 'Villager2' }); forced.line = '凸です。ファンです。ずっと見てました'; forced.intro = 'E24'; }
  }
  if (forced) return forced;
  const kind = o.kind || pickKind(g, place);
  let prior = false;
  if (kind === 'bake' && live && g.save.guestLog.length && g.rng.next() < 0.1) prior = true;
  return makeCard(g, kind, { ...o, prior, priorLine: prior ? '前に会いましたよね?' : '' });
}
export function announce(g, card, place) {
  const e = ext(g); if (!e || e.tt || (g.actors || []).length) return false;
  e.tt = { state: 'announce', left: T.announceSteps, card, place, age: 0 };
  g.feed.say({ name: card.name, color: '#ffd35c', text: 'いまから凸しまーす', shown: 'いまから凸しまーす', kind: 'ouen', life: 7, hold: false }); g.gtag('totsu.coming', 12);
  g.toast('凸の予告「いまから凸しまーす」'); return true;
}
export function tickTotsu(g, L0) {
  const e = ext(g); if (!e) return;
  if (e.follow > 0) { e.follow--; L0.lose(0.003, 'binjo.follow'); }
  const tt = e.tt;
  if (tt) {
    tt.age++;
    if (tt.state === 'announce') { if (--tt.left <= 0) { if (spawnActor(g, tt.card)) { tt.state = 'approach'; tt.age = 0; } else { e.tt = null; } } }
    else if (tt.state === 'approach') {
      const a = (g.actors || [])[0];
      if (!a) { e.tt = null; }
      else {
        stepActor(g);
        const p = g.save.pos, dist = Math.abs(a.x - p.x) + Math.abs(a.y - p.y);
        if (a.map !== g.save.pos.map) { /* 地図をまたいだ:消える */ g.actors = []; e.tt = null; g.toast('凸の人は 迷子になりました'); }
        else if (dist <= 1) { meet(g, tt.card); }
        else if (tt.age > T.approachGiveUp) { g.actors = []; e.tt = null; g.toast('凸の人は 迷子になって帰った'); }
      }
    }
    return;
  }
  // 野良凸:40 歩ごとに p = 0.20(切り株の直後 60 歩は 0。1 配信 6 人まで)
  e.wild.step++; if (e.wild.cool > 0) e.wild.cool--;
  if (e.wild.step % T.wild.every === 0 && e.wild.cool <= 0 && e.wild.count < T.wild.max && g.save.pos.map !== 'yuhome') {
    const place = placeOf(g); if (place === 'village') return;
    const p = Math.min(1, T.wild.p * board(g).n * (gearHas(g, 'totsuMul') ? 1.2 : 1));
    if (g.rng.next() < p) { e.wild.count++; announce(g, pickCard(g, place), place); }
  }
}
// 凸の人が隣に着いた(凸カード)。配信時計は止まる
export function meet(g, card) {
  const e = ext(g); if (e) e.tt = null; g.actors = [];
  const sv = g.save; sv.totsu.met++;
  const mira = e && g.live && g.live.key === 'mayoi:mid' && !sv.flags.E26 && e.n >= 3;
  if (mira) return miraScene(g);
  const go = () => openCard(g, card);
  if (card.intro === 'E23') g.say([L('まよい人', '森の中から凸とか、どうやって? …あ、来た来た。'), L(PICO, 'ゲストです。3回の戦いのあいだ、一緒に戦ってくれます。倒れたら帰っちゃうので、守ってあげてください。(道案内の人は 150 歩ついてきます)')], go);
  else if (card.intro === 'E24') g.say([L(PICO, '凸です。…ユウさん、足もとの影を見てください。'), L('みぎひだり', 'その人 さっき ちがうなまえ')], go);
  else go();
}
const accessories = ['しっぽの影', '木の葉'];
void accessories;
export function openCard(g, card, after = null) {
  const res = (id) => resolve(g, card, id, after);
  g.setScreen({ type: 'totsu', card, act: res, scans: (ext(g) || { scan: 0 }).scan, konoha: g.save.items.konoha || 0, back: null });
}
function finish(g, card, lines, after) {
  g.setScreen(null); g.actors = [];
  const done = () => { if (after) after(); };
  if (lines && lines.length) g.say(lines, done); else done();
}

// ---- カードの操作 ----
export function resolve(g, card, id, after) {
  const sv = g.save, L0 = g.live, e = ext(g), K = KINDS[card.real], inB = !!g.battle;
  const pico = sv.party.find(p => p.id === 'pico');
  if (id === 'tt-scan' || id === 'tt-leaf') {
    if (id === 'tt-scan') { if (!e || e.scan <= 0 || !pico || pico.mp < T.scan.mp) { g.toast('身元確認は 1 配信 3 回まで(MP 5)'); return; } pico.mp -= T.scan.mp; e.scan--; }
    else { if (!(sv.items.konoha > 0)) return; sv.items.konoha--; if (sv.items.konoha <= 0) delete sv.items.konoha; }
    card.revealed = card.real === 'bake' ? 'bake' : 'real'; g.sfx('bonus'); g.setScreen({ ...g.screen, scans: e ? e.scan : 0, konoha: sv.items.konoha || 0 }); return;
  }
  if (card.ctx === 'boss') return resolveBoss(g, card, id, after);
  const prac = card.practice, ci = ['tt-accept', 'tt-refuse', 'tt-expose', 'tt-fight'].indexOf(id); if (!prac && ci >= 0) g.chose('totsu', Math.min(ci, 2), 3);
  if (id === 'tt-accept') {
    if (card.real === 'troll' || card.real === 'binjo') return fightCard(g, card, prac, after);
    if (card.real === 'neta') { const lines = [L(card.name, 'あのね、この先のスポットはね…')]; const rest = (g.M().spots || []).filter(s => s.mode !== 'event' && !(g.spotsGot() || []).includes(s.id)); if (rest.length && !prac) { const s = rest[0]; lines.push(L(PICO, `ネタバレです…「${s.name}」が、${s.x < sv.pos.x ? '西' : '東'}${s.y < sv.pos.y ? '北' : '南'}のほうにあるそうです。`)); L0.addHeat(-3); } return finish(g, card, lines, after); }
    if (prac) { sv.flags.E20a = true; return finish(g, card, [L(card.name, 'ありがとうございます! 次の凸も、お楽しみに')], after); }
    countAccept(g, card);
    if (card.real === 'bake') {
      const k = card.claim; sv.guest = { name: card.name, kind: k, real: 'bake', left: T.guest.battles, steps: T.guest.guideSteps, hp: null, who: null };
      return finish(g, card, [L(card.name, k === 'guide' ? 'こっちです、ついてきてください!' : 'よろしくお願いします!')], after);
    }
    if (card.real === 'gift') { const it = g.rng.pick(GIFTS.filter(x => ITEMS[x] && (!ITEMS[x].open || g.isOpen(ITEMS[x].open)))); g.giveItem(it, 1); sv.guestLog.push({ name: card.name, kind: 'gift', stream: sv.streams.count }); trimLog(sv); return finish(g, card, [L(card.name, `${ITEMS[it].name}、どうぞ!`), L('', `${ITEMS[it].name}を もらった`)], after); }
    const who = card.real === 'kosan' ? (card.who || g.rng.pick(['haha', 'mayoi', 'migihidari'].filter(r => sv.regulars[r] && sv.regulars[r].on !== false))) : null;
    sv.guest = { name: who ? REGULARS[who].name : card.name, kind: card.real, real: card.real, who, left: T.guest.battles, steps: T.guest.guideSteps, hp: null };
    g.tag2 = 'totsu.guest'; g.gtag('totsu.guest', 14);
    return finish(g, card, [L(sv.guest.name, card.real === 'guide' ? '案内しますね!' : card.real === 'strong' ? 'まかせてください!' : 'いっしょに行きます!'), L(PICO, `${sv.guest.name}さんがゲストに加わりました。${card.real === 'guide' ? '150 歩のあいだ、撮れ高のほうへ案内してくれます。' : '3 戦のあいだ、一緒に戦ってくれます。'}`)], after);
  }
  if (id === 'tt-refuse') {
    if (prac) return finish(g, card, [L(card.name, 'あ、はい…また来ます')], after);
    if (!K.bad && card.real !== 'bake') {
      sv.totsu.refusedGood++; e.refusedGood++; const k = e.refusedGood > T.refuseGood.freeCount ? 2 : 1;
      sv.rep = Math.max(-100, sv.rep + T.refuseGood.R * k); L0.lose(T.refuseGood.V * k, 'totsu.refuse'); g.gtag('totsu.refuse', 8);
      return finish(g, card, [L(card.name, e.refusedGood > T.refuseGood.freeCount ? '…そうですか。(しょんぼり)' : 'あ、忙しいですよね。また来ます!')], after);
    }
    if (card.real === 'bake') return finish(g, card, [], after);
    L0.blocks++; if (L0.blocks > P.blockFree) { sv.rep = Math.max(-100, sv.rep - P.blockCostR); sv.flame = Math.min(100, sv.flame + P.blockCostB); g.afterFlame(); }
    g.fieldEvent('totsu.refuseBad'); if (card.real === 'binjo') { e.follow = 20; return finish(g, card, [L(card.name, 'ええー、つれないなあ。ついていきますね!')], after); }
    return finish(g, card, [], after);
  }
  if (id === 'tt-expose') {
    if (card.real === 'bake') {
      if (prac) return finish(g, card, [], after);
      sv.totsu.exposed++; e.exposed++; L0.gainU(T.expose.v, 0, { why: 'expose' }); L0.addHeat(T.expose.heat);
      if (!e.bakeClip) { e.bakeClip = true; L0.addClip('bake', T.expose.score, { kind: 'expose', name: '化けの皮', V: Math.floor(L0.V) }); }
      g.gtag('totsu.expose', 12); g.fieldEvent('totsu.expose', { true: true });
      g.setScreen(null); g.actors = [];
      g.say([L(card.name, '…ばれたぽん'), L(PICO, '化け狸です! 戦います。こちらの先制です!')], () => { startFight(g, 'bake', card, true, after); });
      return;
    }
    if (prac) return finish(g, card, [L(card.name, 'え、ひどい…')], after);
    L0.lose(T.expose.wrongV, 'expose.wrong'); sv.rep = Math.max(-100, sv.rep + T.expose.wrongR); L0.addHeat(T.expose.wrongHeat); g.gtag('totsu.wrongly', 10);
    return finish(g, card, [L(card.name, 'え、ひどい…。ほんとに ファンなのに…'), L(PICO, '疑いすぎました。この方は本物の視聴者さんでした。')], after);
  }
  if (id === 'tt-fight') return fightCard(g, card, prac, after);
  void inB;
}
function trimLog(sv) { while (sv.guestLog.length > T.ongaeshi.log) sv.guestLog.shift(); }
function countAccept(g, card) {
  const e = ext(g), sv = g.save; sv.totsu.good++; e.accepted++; e.goodAccepted++; g.gtag('totsu.guest', 10);
  g.fieldEvent('totsu.accept', { good: card.real !== 'bake' }); if (e.goodAccepted === 1) g.fieldEvent('totsu.good'); if (e.goodAccepted === 5) g.fieldEvent('totsu.good5');
}
function fightCard(g, card, prac, after) {
  if (prac) { g.setScreen(null); g.actors = []; g.say([L(card.name, 'うおw 凸だw')], () => { g.save.flags.E20b = true; after && after(); }); return; }
  g.setScreen(null); g.actors = []; startFight(g, FIGHT_OF[card.real] || (['bake','troll','binjo'].includes(card.real) ? card.real : 'troll'), card, false, after);
}
const FIGHT_OF = { neta: 'matome' };
function startFight(g, enemy, card, exposed, after) {
  void after; g.setScreen(null);
  const p = g.save.pos, sym = { id: 'tt' + card.id, x: p.x, y: p.y, enemies: [enemy], name: card.name, exposed, totsu: true };
  g.startBattle(sym);
}
// 凸が来る(切り株など)。カードを直接開く
export function summon(g, card) { meetNow(g, card); }
function meetNow(g, card) { g.sfx('bonus'); meet(g, card); }

// ---- 切り株で凸待ち(§5.2a) ----
export function stumpWait(g, t) {
  const sv = g.save;
  if (!g.live) {
    if (sv.flags.E20) return g.say([L('', '練習用の切り株だ。配信中なら 凸待ちができる。')]);
    // E20 の練習:茶屋の常連客(良い凸)→ 凸荒らし(悪い凸)
    const c1 = makeCard(g, 'ouen', { name: '茶屋の常連客', face: 'Villager4', practice: true, ctx: 'field' });
    return g.say([L(PICO, 'ここは凸待ち広場です。切り株で待つと、視聴者さんが会いにきます。練習してみましょう。')], () => openCard(g, c1, () => {
      const c2 = makeCard(g, 'troll', { name: '凸荒らし', practice: true });
      g.say([L(PICO, '見えている悪い凸は、断るか、戦うか。悪い人かどうかは、カードの名乗りと、コメントの色で見分けます。')], () => openCard(g, c2, () => {
        sv.flags.E20 = true; g.persist(1);
        g.say([L(PICO, '(カードの見かたは「迎える」「断る」「見破る」。化け狸は、足もとの影としっぽ、コメントの「その人 さっき ちがうなまえ」で見分けます)'), L(PICO, 'これで 凸待ちの練習はおしまいです。配信は、宿の企画会議から。')]);
      }));
    }));
  }
  const e = ext(g), id = t.id, used = e.uses[id] || 0;
  if (used >= T.stump.perStump) return g.say([L('', '今日は もう、この切り株では来ないだろう。')]);
  if (e.tt) return g.say([L('', 'いま 凸の人が こちらへ向かっている。')]);
  g.ask('切り株で 凸待ちする?(配信時計 20 秒/回)', [{ t: '凸待ちする', cb: () => doWait(g, t) }, { t: 'やめる', cb: () => {} }]);
}
function doWait(g, t) {
  const e = ext(g), L0 = g.live; e.uses[t.id] = (e.uses[t.id] || 0) + 1; e.wild.cool = T.wild.cooldown;
  g.save.flags.stumpN = (g.save.flags.stumpN || 0) + 1;   // 常連「よみあげ」の加入(切り株で待った回数)
  const place = placeOf(g);
  for (let i = 0; i < T.stump.tries; i++) {
    g.advClock(T.stump.wait); g.tickFeed(T.stump.wait); L0.boredom = 0;
    const p = Math.min(T.stump.pMax, (T.stump.pBase + 0.2 * g.fx('stump20') + T.stump.pK * Math.log10(L0.V + 1)) * board(g).n * (gearHas(g, 'totsuMul') ? 1.2 : 1));
    g.fieldEvent('stump.wait');
    let forced = null;
    if (!g.save.flags.E25 && L0.key === 'mayoi:mid' && (t.id === 'm.s2' || t.id === 'm.s3') && e.uses[t.id] === 2) { g.save.flags.E25 = true; forced = makeCard(g, 'ouen', { name: 'かえる亭', face: 'MaskFrog' }); forced.line = 'げこ。森は地元です。手伝います'; }
    if (forced || g.rng.next() < p) { g.sfx('bonus'); return meet(g, forced || pickCard(g, place)); }
    g.toast(i < T.stump.tries - 1 ? 'まだ 誰も来ない…もう少し待つ' : '');
  }
  e.noShow = true; g.gtag('stump.noshow', 12);
  g.say([L('', '…誰も 来なかった。'), L('コメント', '誰も来ない凸待ち、それはそれで味')], () => { if (!e.noShowBonus) { e.noShowBonus = true; L0.gainU(T.stump.noShowV, 0, { why: 'noshow' }); L0.addClip('noshow', 15, { kind: 'noshow', name: '誰も来ない凸待ち', V: Math.floor(L0.V) }); } });
}

// ---- 化け村の村人(§5.8):話しかけると凸カード ----
export function villagerTalk(g, n) {
  if (!g.live) return g.say([L('村人', '………(にこにこしている)')]);
  const e = ext(g); if (e.gone[n.id]) return;
  const card = makeCard(g, 'bake', { name: n.name || '村人', face: 'Villager', claim: 'ouen', tells: { tail: true, name: g.rng.next() < 0.5, line: false, leaf: g.rng.next() < 0.5, nanashi: false } });
  card.line = 'ようこそ、旅の方'; card.village = n.id;
  card.after = true;
  openCard(g, card, null);
  const sc = g.screen; const act = sc.act; sc.act = (id) => {
    if (id === 'tt-expose') { e.gone[n.id] = true; const left = Object.keys(e.gone).length; g.setScreen(null); g.actors = [];
      g.say([L(n.name || '村人', '…ばれたぽん'), L('', `村人は 木の葉になって消えた。(${left}/10)`)], () => { g.fieldEvent('totsu.expose', { true: true }); if (left >= 10) { g.toast('撮れ高「化け村の真相」'); g.live.addClip('bakevillage', 25, { kind: 'village', name: '化け村の真相', V: Math.floor(g.live.V) }); g.live.gainU(0.1, 3, { why: 'bakevillage' }); } }); return; }
    if (id === 'tt-accept') { g.setScreen(null); return g.say([L(n.name || '村人', 'ゆっくりしていってください')]); }
    if (id === 'tt-refuse') { g.setScreen(null); return; }
    return act(id);
  };
}

// ---- ミラの凸(E26) ----
function miraScene(g) {
  const sv = g.save, L0 = g.live, e = ext(g); sv.flags.E26 = true;
  const lastGood = e.goodAccepted > 0;
  const steal = [...L0.clips].sort((a, b) => lastGood ? a.score - b.score : b.score - a.score)[0];
  g.say([L('通りすがりの編集者', 'どーも、通りすがりの編集者です。'), L('通りすがりの編集者', 'あんたの「99匹スライム」、あたしの切り抜きで 3 万回回ったよ。…お礼に、これ、もらってくね'),
    L(PICO, 'あっ! 名場面の候補を 持っていかれました!'), L('通りすがりの編集者', '返してほしければ、森の奥へ。')], () => {
    if (steal) { L0.clips.splice(L0.clips.indexOf(steal), 1); L0.score = Math.max(0, L0.score - steal.score); sv.miraStole = steal; } else sv.miraStole = null;
    g.toast('名場面の候補が 盗まれた');
  });
}

// ---- ボス戦の凸(§7.2 第 2 段階。戦闘は止まり、カードで選ぶ) ----
export function bossCard(g, b) {
  const sv = g.save, log = sv.guestLog, pr = Math.min(T.ongaeshi.max, T.ongaeshi.per * Math.max(0, log.length) * 1);
  const adj = 1 - T.ongaeshi.per * 0; void adj; const hel = b.helperCount || 0;
  let card;
  if (log.length && hel < T.ongaeshi.maxCount && g.rng.next() < pr) {
    const rec = log[Math.floor(g.rng.next() * log.length)];
    card = makeCard(g, rec.kind === 'gift' ? 'ouen' : rec.kind, { name: rec.name, prior: true, priorLine: '前に会った者です! 森で助けてもらいました!', ctx: 'boss' }); card.ongaeshi = rec; card.fakeBake = false;
  } else {
    const claim = g.rng.pick(['ouen', 'guide', 'strong']), mercy = Math.max(0, b.mercyN || 0);
    card = makeCard(g, 'bake', { claim, ctx: 'boss', prior: g.rng.next() < 0.3, priorLine: '前に会いましたよね。森で…', tells: undefined });
    if (mercy && g.rng.next() < mercy * P.mercy.bakeRate) card = makeCard(g, 'bake', { claim, ctx: 'boss', tells: { tail: true } });
  }
  card.ctx = 'boss';
  openCard(g, card, null);
}
function resolveBoss(g, card, id, after) {
  const b = g.battle, sv = g.save, L0 = g.live, boss = b.enemies.find(x => x.id === 'tanuki_b'), real = card.real, onga = !!card.ongaeshi;
  const down = () => { b.bossAtkDown = (b.bossAtkDown || 0); if (b.bossAtkDown < 3 && boss) { b.bossAtkDown++; boss.atk = Math.round(boss.atk * 0.95); boss.mag = Math.round(boss.mag * 0.95); } };
  const out = lines => { g.setScreen(null); g.actors = []; g.say(lines, after || null); };
  if (id === 'tt-accept') {
    b.emit({ type: 'guestAccept' });
    if (real === 'bake') {
      const take = Math.floor(L0.V * 0.05); L0.lose(0.05, 'betray.boss'); if (boss) boss.hp = Math.min(boss.maxHp, boss.hp + Math.floor(boss.maxHp * 0.03)); b.emit({ type: 'betray' }); b.tag('totsu.betray', 10);
      return out([L(card.name, 'ぽん! …ばれてなかったぽん'), L(PICO, `化け狸でした! 同接が ${take} 持っていかれ、大狸のHPが少し戻りました…`)]);
    }
    const kind = ['ouen', 'strong', 'kosan'].includes(card.real) ? card.real : 'ouen';
    const gsv = { guest: { name: card.name, kind, real: kind, hp: null }, sub: sv.sub }, gu = makeGuest(gsv); b.guests = b.guests.filter(x => !x.helper); gu.helper = true; b.guests.push(gu); b.helper = { g: gu, left: T.ongaeshi.rounds, name: card.name }; b.helperCount = (b.helperCount || 0) + 1;
    return out([L(card.name, '恩返しに来ました! 手伝います!'), L(PICO, `${card.name}さんが ${T.ongaeshi.rounds} ラウンド手伝ってくれます。`)]);
  }
  if (id === 'tt-refuse') {
    if (real === 'bake') { down(); L0.addHeat(5); return out([L(PICO, '化け狸を 追い返しました。大狸の力が 少し弱まった気がします。')]); }
    L0.addHeat(-5); return out([L(card.name, '…そうですか。(悲しい顔で帰っていった)')]);
  }
  if (id === 'tt-expose') {
    if (real === 'bake') { b.emit({ type: 'expose' }); down(); L0.addHeat(5); sv.totsu.exposed++; return out([L(card.name, '…ばれたぽん'), L(PICO, '見破りました! 大狸の力が 少し弱まります。')]); }
    L0.lose(T.expose.wrongV, 'expose.wrong'); L0.addHeat(T.expose.wrongHeat); return out([L(card.name, 'え、ひどい…')]);
  }
  void hashStr;
}

// ハプニング「逆凸の電話」(EXPANSION §2.2 #14):出ると、凸のカードが開く(化け狸のことも)
export function phoneCard(g) { const e = ext(g); if (!e) return false; const card = pickCard(g, placeOf(g) === 'village' ? 'omote' : placeOf(g)); meet(g, card); return true; }
