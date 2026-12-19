// 第4章の「できごとの差しこみ口」(前半:同時攻略・砂嵐・流砂・扉と橋・砂の水位・料理台)。イベント本文・ボス・ガルドの加入は後半でここに足す。
//   g._race … 配信ごとに消える状態(陣・キラ歩・砂嵐・橋の残り歩数・扉)。BREAK で保存するときだけ stream.race に入る(core.js の persist/loadData)。
import { MUSIC, P, statsFor } from '../../params.js';
import { G } from '../../mapkit.js';
import { DIRV } from '../../mapkit.js';
import { MAPS } from '../../maps.js';
import { RNG, hashStr } from '../../rng.js';
import { ensureCh4 } from './ensure.js';
import { raceInit, kiraAdvance, claim, clashCheck, clashResolve, saboPull, stormAt, stormMove, backPull, mSigma, kiraRoom } from './race.js';
import { cellBlocked, pushTo, stOf } from './dyn.js';
import { dishOf } from './cook.js';
import { fxK } from '../../listeners.js';
import { banAdd } from '../../happen.js';
import * as S from './story.js';

const L = (who, t) => ({ who, t });
const PICO = 'ピコ';
export const ROOM_NAME = { KI: '東の入口', M4: '東の間', M6: '北東の間', M5: '星の回廊', COURT: '中庭', M2: '砂時計の間', M1: '第一の間', M3: '南の間', GATE: '中央の門', YU: '西の入口' };
export const JIN_NAME = { m1: '第一の間', m2: '砂時計の間', m3: '南の間', m4: '東の間', m5: '星の回廊', m6: '北東の間', s1: '星見の間', s2: '隠し部屋', s3: '鏡の間', s4: '砂の書庫', s5: '天秤の間', s7: '宝物庫', xA: '蜃気楼の部屋 A', xB: '蜃気楼の部屋 B', xC: '蜃気楼の部屋 C', xD: '蜃気楼の部屋 D' };
const inRect = (p, [x, y, w, h]) => p.x >= x && p.x < x + w && p.y >= y && p.y < y + h;
const GUARD = [['hyena', 'sunakake'], ['sekizou', 'saisei'], ['pakuri', 'shinkiro', 'sunamushi']];   // 競りの守り

export function baseState(key) { return { kindR: 'base', key, bridge: 0, gates: {}, stSteps: 0, stGain: {}, warnK: -1, onK: -1, news: [], sabo: 0 }; }
export function ensureRace(g) {   // BREAK から戻ったとき・途中から入ったときも状態を作りなおす(キラ歩だけはその場から)
  const L0 = g.live; if (!L0 || !KIK(L0.key)) return null;
  if (!g._race) g._race = baseState(L0.key);
  const r = g._race; if (r.kindR === 'race' && !r.path) r.path = MAPS.iseki_ue.race.path;
  return r;
}
const KIK = key => typeof key === 'string' && (key.startsWith('iseki:') || key.startsWith('sunaumi:') || key.startsWith('sunadokei:'));
export const applySigma = (g, r) => { const L0 = g.live; if (L0 && r.vbase) L0.Vmax = Math.floor(r.vbase * mSigma(r.sigma)); };
const news = (g, r, text, kind = '') => { r.news.push({ news: text, kind }); };
const flushNews = (g, r) => { const n = r.news.shift(); if (n) g.emit('happen', { id: 'ch4', name: '運行情報', kind: n.kind, news: n.news }); };
const back1 = g => { const p = g.save.pos, [bx, by] = DIRV[p.dir] || [0, 0]; g.save.pos = { ...p, x: p.x - bx, y: p.y - by }; };
const zatsu = (g, text) => { if (g.live && g.feed) g.feed.say({ name: '通りすがり', text, shown: text, kind: 'zatsu', life: 7 }); };

function kiraEvents(g, r, ev) {
  for (const e of ev) {
    if (e.type === 'kira') { news(g, r, `キラが「${JIN_NAME[e.id]}」の陣を取った`, 'bad'); zatsu(g, 'キラ様に取られた〜'); }
    else if (e.type === 'pass') news(g, r, `キラ「もう取られてましたね〜」(${JIN_NAME[e.id]})`, 'good');
  }
  const M = MAPS.iseki_ue, room = kiraRoom(r, M.race.rooms);
  if (room && room.id !== r.lastRoom && ROOM_NAME[room.id]) { r.lastRoom = room.id; news(g, r, `キラ:『${ROOM_NAME[room.id]}』に到着`); }
  applySigma(g, r);
}

function stepJin(g, r, M, id) {
  const L0 = g.live, p = g.save.pos;
  if (clashCheck(r, id, L0.steps)) return openClash(g, r, id);
  const c = claim(r, id, 'yu'); if (!c) return;
  if (c.mirage) { g.fieldEvent('mirage.seen'); g.toast('蜃気楼だった!(陣が消えた)'); news(g, r, '蜃気楼にだまされるユウ', 'bad'); zatsu(g, '蜃気楼にだまされる勇者w'); L0.addClip('happen', 10, { kind: 'mirage', name: '蜃気楼にだまされる勇者', V: Math.floor(L0.V) }); }
  else { g.fieldEvent(r.kind[id] === 'main' ? 'jin.main.yu' : 'jin.side'); news(g, r, `ユウが「${JIN_NAME[id]}」の陣を取った`, 'good'); g.toast(`陣を取った:${JIN_NAME[id]}(シェア +${Math.round(c.delta * 100)}%)`); }
  applySigma(g, r); void p;
}
function openClash(g, r, id) {
  const show = () => g.setScreen({
    type: 'clash', id, name: JIN_NAME[id], low: true,
    yieldNote: 'キラの陣になる。評判 +3、キラ推しの親密度 +10(シェアは動かない)', fightNote: '守りの魔物とキラと一緒に戦う。勝つと陣を取れる(シェア +8%)',
    onYield: () => { const c = clashResolve(r, id, 'yield'); void c; g.fieldEvent('clash.yield'); g.closeScreen(); news(g, r, `キラ「どうぞ〜」(目は笑っていない)`, ''); g.toast('陣を譲った'); applySigma(g, r); },
    onFight: () => {
      g.closeScreen(); g.save.guest = { name: 'キラ', kind: 'kira', real: 'kira', left: 99, hp: null, who: 'kira' }; const p = g.save.pos, rng = new RNG(hashStr(`${g.save.seed}:${id}:guard`) || 1);
      g.startBattle({ id: 'clash.' + id + '.' + g.save.streams.count, x: p.x, y: p.y, enemies: rng.pick(GUARD), name: '陣の守り', clash: id });
    },
  });
  if (!g.save.flags.E61) S.eventE61(g, show); else show();
}

export const hooks = {
  planPick(g, key, begin) {
    if (key === 'iseki:ue' && !g.save.flags.E59) { S.eventE59(g, begin); return true; }
    return false;
  },
  // 遺跡は配信しているときだけ入れる。北東の道は E59(キラ事務所のテント)まで閉じている
  warpBlocked(g, w) {
    if (w.needFlag && !g.save.flags[w.needFlag]) { back1(g); g.say([L(PICO, '崩れた岩でふさがっています。キラさんの事務所のテントで、コラボの打ち合わせをしましょう。')]); return true; }
    if (!g.live && (w.to === 'iseki_ue' || w.to === 'iseki_oku')) { back1(g); g.say([L(PICO, '配信なしで遺跡に入るのは危険です。宿の企画会議で、配信を始めてから行きましょう。')]); return true; }
    return false;
  },
  warpEnter(g, w) {
    const sv = g.save; ensureCh4(sv);
    if (w.to === 'sunadokei' && !sv.flags.E51 && !g.live) S.eventE51(g);
    else if (w.to === 'sinn' && sv.flags.E51 && !sv.flags.E52 && !g.live) S.eventE52(g);
  },
  streamStart(g, key) {
    const sv = g.save, L0 = g.live; ensureCh4(sv);
    for (const m of ['sunadokei', 'sunaumi', 'iseki_ue', 'iseki_oku']) MAPS[m].stormNow = false;
    g._race = baseState(key);
    if (key === 'iseki:ue') {
      const r = Object.assign(g._race, raceInit(g, MAPS.iseki_ue), { kindR: 'race', key, news: [] });
      r.vbase = L0.Vmax / mSigma(r.sigma0); applySigma(g, r);
      r.lastRoom = null; news(g, r, `キラ:『${ROOM_NAME.KI}』から入場`);
      if (!sv.flags.E60) S.eventE60(g);
    }
    if (key === 'sunaumi:main' && !sv.flags.E53) S.eventE53(g);
  },
  step(g, L0) {
    const M = g.M(), p = g.save.pos, r = ensureRace(g); if (!r || !M.ch4) return;
    if (g.save.guest && (g.save.guest.kind === 'kira' || g.save.guest.who === 'gard') && !g.battle) g.save.guest = null;   // 戦闘のあとは、ゲストのキラは去る
    if (M.id === 'iseki_oku' && !g.save.flags.E65) S.eventE65(g);
    if (M.id === 'iseki_ue' && p.x >= 26 && p.x < 34 && p.y >= 26 && p.y < 33 && !r.gateEv) { r.gateEv = 1; g.fieldEvent('gate'); if (!g.save.flags.E62) S.eventE62(g); }
    const st = stormAt(L0.clock);
    M.stormNow = !!(M.storm && st.on && (!M.court || inRect(p, M.court)));
    if (M.storm) {
      if (st.warn && r.warnK !== st.k) { r.warnK = st.k; news(g, r, '砂嵐が近づいています', 'bad'); }
      if (st.on && r.onK !== st.k) { r.onK = st.k; news(g, r, '砂嵐が来た。視界は 3 マス' + (r.kindR === 'race' ? '。キラの配信は中断中' : ''), 'bad'); }
    }
    if (st.on && M.storm && (!M.court || inRect(p, M.court))) { r.stormWalk = (r.stormWalk || 0) + 1; if (r.stormWalk === 10) g.fieldEvent('storm.walk10'); } else r.stormWalk = 0;
    if (r.bridge > 0) { const onB = M.gt(p.x, p.y) === G.SBRIDGE; if (!(onB && r.bridge === 1)) r.bridge--; if (r.bridge === 0) g.toast('砂時計の橋が消えた'); }
    if (st.on && M.storm && (!M.court || inRect(p, M.court)) && r.kindR === 'race') { if (stormMove(r, st.k)) applySigma(g, r); }
    if (r.kindR === 'race' && M.id === 'iseki_ue') {
      if (!fxK(L0, 'kirahold') && backPull(r, L0.clock)) applySigma(g, r);
      kiraEvents(g, r, kiraAdvance(r, st.on ? 0 : 1, 0));
      const id = M.jinAt[p.x + ',' + p.y]; if (id && !r.jin[id] && !g.screen) stepJin(g, r, M, id);
    }
    if (st.on && !g.screen) for (const sp of M.spots) if (sp.storm && Math.abs(sp.x - p.x) + Math.abs(sp.y - p.y) <= 1) g.fieldEvent(sp.ev);
    if (L0.steps % 3 === 0) flushNews(g, r);
  },
  battleStart(g, b, sym) {
    const r = ensureRace(g), L0 = g.live; if (!r || !L0) return;
    if (r.kindR === 'race' && !stormAt(L0.clock).on) kiraEvents(g, r, kiraAdvance(r, 0, 1));
    const c = L0.cook; if (c && c.fx && c.fx.battleHpMp) for (const m of g.save.party) { const s = statsFor(m, g.lv); m.hp = Math.min(s.hp, m.hp + Math.ceil(s.hp * c.fx.battleHpMp)); m.mp = Math.min(s.mp, (m.mp || 0) + Math.ceil(s.mp * c.fx.battleHpMp)); }
    void b; void sym;
  },
  battleWon(g, sym) {
    const sv = g.save, b = g.battle;
    if (sym && b && b.enemies.some(e => e.id === 'ougon' && !e.fled && !e.alive)) { sv.flags['cond.sekiyu'] = true; if (!sv.flags.E55) S.eventE55(g); }
    if (sym && sym.id === 'e56') sv.guest = null;
    if (sym && sym.enemies && sym.enemies.includes('monban')) { (sv.bossesDown || (sv.bossesDown = {})).monban = true; g.say([L('キラ', 'お見事。……とどめは、私でもよかったのに。'), L(PICO, '門番を倒しました!あとは配信を閉じて、締めましょう。')]); }
    if (sym && sym.enemies && sym.enemies.includes('monban')) { const r0 = g._race; if (r0 && r0.kindR === 'race') { const gu = b && b.finisher === 'guest'; r0.sigma = Math.max(P.race.min, Math.min(P.race.max, r0.sigma + (gu ? 0.05 : 0.08))); applySigma(g, r0); g.toast(`門番を倒した(シェア +${gu ? 5 : 8}%)`); } }
    if (sym && sym.id === 'ue.boss') sv.guest = null;
    const r = g._race; if (!sym || !sym.clash || !r || r.kindR !== 'race') return;
    if (b && b.finisher === 'guest') { r.jin[sym.clash] = 'kira'; r.clash++; news(g, r, `キラが「${JIN_NAME[sym.clash]}」のとどめを取った`, 'bad'); g.toast('キラに とどめを 取られた(陣はキラのもの)'); applySigma(g, r); return; }
    const c = clashResolve(r, sym.clash, 'win'); news(g, r, `ユウが「${JIN_NAME[sym.clash]}」の陣を競り勝った`, 'good'); g.toast(`競り勝った!(シェア +${Math.round(c.delta * 100)}%)`); applySigma(g, r);
  },
  stepBlocked(g, M, x, y) { return cellBlocked(M, stOf(g), x, y); },
  push(g, M, x, y) { return pushTo(M, stOf(g), x, y); },
  vmul(g, key) { return key === 'iseki:ue' ? mSigma(sigma0(g)) : 1; },
  hud(g) {
    const r = g._race; if (!r || r.kindR !== 'race' || !g.live) return null;
    const pc = Math.round(r.sigma * 100); return { left: `ユウ ${pc}%`, right: `${100 - pc}% キラ`, ratio: r.sigma };
  },
  breakEnter(g, L0) {   // 料理配信の小屋は休憩にならない(LIVE のまま。HP は 30% 戻る)
    if (!(L0.type && L0.type.id === 'cook')) return false;
    g.setMode('LIVE_FIELD'); g.emit('live', true);
    for (const m of g.save.party) { const s = statsFor(m, g.lv); m.hp = Math.min(s.hp, m.hp + Math.ceil(s.hp * P.cook.hutHeal)); }
    openCookOrSay(g); return true;
  },
  streamEnd(g, L0) {
    const r = g._race, sv = g.save; ensureCh4(sv);
    if (r && r.kindR === 'race') {
      const c = sv.ch4.race; c.lastSigma = Math.max(0.15, Math.min(0.85, r.sigma)); c.best = Math.max(c.best, Math.round(r.sigma * 100));
      c.seenLast = r.seenSabo ? 1 : 0; c.lastYield = r.yielded; c.lastSabo = r.sabo; c.clashWin += r.wins; c.yield += r.yielded; c.sabo += r.sabo; c.sideMax = Math.max(c.sideMax, Object.entries(r.jin).filter(([id, w]) => w === 'yu' && r.kind[id] === 'side').length);
    }
    for (const m of ['sunadokei', 'sunaumi', 'iseki_ue', 'iseki_oku']) MAPS[m].stormNow = false;
    g._race = null; void L0;
  },
  settled(g, res) {
    const sv = g.save; ensureCh4(sv); sv.guest = null;
    if (res.key === 'sunaumi:main' && !sv.flags.E57) S.eventE57(g);
    else if (res.key === 'iseki:ue' && !sv.flags.E63) { if (sv.bossesDown && sv.bossesDown.monban) S.eventE63(g); else g.say([L(PICO, '門番を倒していないので、深部へは進めません。もう一度、上層で配信しましょう。')]); }
    else if (res.key === 'iseki:oku' && sv.bossesDown && sv.bossesDown.orochi && !sv.flags.E68) S.eventE68(g, () => { g.clearChapter(4); g.persist(1); });
    else if (res.key === 'sunadokei:street' && sv.flags.E64 && !sv.flags['cond.ryouri']) { /* 案件 ryouri は desk 側 */ }
  },
  bossBump(g, sym, L0) {
    const sv = g.save;
    if (sym.id !== 'ue.boss' && sym.id !== 'ok.boss') return false;
    const mid = sym.id === 'ue.boss', key = mid ? 'iseki:ue' : 'iseki:oku', bid = mid ? 'monban' : 'orochi';
    if (L0.key !== key) { g.say([L(PICO, mid ? '門番がいます。「遺跡・上層でキラと同時攻略」の企画で来ましょう。' : '奥に大蛇の気配がします。「遺跡・深部で大蛇の巣へ」の企画で来ましょう。')]); return true; }
    if (sv.bossesDown && sv.bossesDown[bid] && !L0.rematchOk) {   // 倒したあとに受け直した配信:再戦するか聞く
      g.ask(mid ? '門の前に、また門番の気配がする。再戦する?' : '巣の奥に、また大きな気配がする。大蛇に会いにいく?', [{ t: '会いにいく(再戦)', cb: () => { L0.rematchOk = true; g.bump(sym); } }, { t: 'やめておく', cb: () => {} }], PICO);
      return true;
    }
    sv.guest = { name: 'キラ', kind: 'kira', real: 'kira', left: 99, hp: null, who: 'kira' };   // キラがゲストで共闘(中ボスは裏切らない)
    return false;
  },
  bossIntro(g, b) { if (b.enemies.some(e => e.id === 'orochi')) S.eventE67intro(g); else if (b.enemies.some(e => e.id === 'monban')) { /* E62 は門に着いたとき */ } },
  afterBoss(g, bid) {
    if (bid !== 'orochi') return false;
    g.save.guest = null; S.eventE67end(g, () => g.closeMenu()); return true;
  },
  fieldOdai(g) {
    const M = g.M(), out = [];
    if (M.id === 'iseki_ue') out.push('odai.race.jin2', 'odai.race.side3', 'odai.race.fair', 'odai.race.storm', 'odai.mirage', 'odai.race.yuzuru');
    if (M.id === 'sunaumi') out.push('odai.race.storm', 'odai.cook.ingr3');
    if (M.id === 'sunadokei' || M.id === 'iseki_oku') out.push('odai.cook.ingr3');
    return out;
  },
  gmul(g, key) { const sv = g.save; let m = 1; if (key === 'iseki:ue' || key === 'iseki:oku') m *= 1.2; const j = sv.crew && sv.crew.joined && sv.crew.joined.gard; if (j != null && (sv.streams.count - j) < 2 && (sv.bond.gard || 0) < 40) m *= 0.85; return m; },
  thing(g, t) {
    const sv = g.save, M = g.M(), r = ensureRace(g); ensureCh4(sv);
    switch (t.type) {
      case 'counter2': return g.openShop();
      case 'tboard': return g.say([L('', '掲示板:「砂嵐は 2 分おき」「流砂は飛び石で渡る」「陣は先に踏んだ方のもの」')]);
      case 'ingr': {
        const have = sv.ch4.ingr[t.ingr] || 0; if (have >= P.cook.ingrMax) return g.say([L('', `${t.label}は これ以上 持てない。`)]);
        if (!have) g.fieldEvent('ingr.new'); sv.ch4.ingr[t.ingr] = have + 1; g.cleared.add('ig:' + t.id); g.toast(`${t.label}を 拾った(${have + 1})`); g.sfx('accept'); return;
      }
      case 'lever': {
        if (t.lv === 'bridge') { if (!r) return g.say([L('', 'レバーだ。砂時計の橋が出るらしい。')]); r.bridge = 30; return g.say([L('', '砂時計の橋が出た。30 歩のあいだ渡れる。')]); }
        if (t.lv === 'treasure') { if (!r) return; r.gates.treasure = 1; return g.say([L('', '宝物庫の石の扉が開いた。')]); }
        if (!r || r.kindR !== 'race') return g.say([L('', '水門のレバーだ。いまは動かない。')]);
        const rng = new RNG(hashStr(`${sv.seed}:${sv.streams.count}:${t.lv}`) || 1), res = saboPull(r, t.lv, rng, { cam360: g.dv('cam360'), delay: g.dv('delay') });
        if (!res) return g.say([L('', '水門は もう倒してある。')]);
        g.fieldEvent('sabo');
        const msg = [L('', 'レバーを倒した。水門が動き、キラの道が遠回りになった。')];
        if (res.seen) { banAdd(g, res.B); applySigma(g, r); msg.push(L('', 'キラのカメラに映った!(シェア −5%・炎上度が上がった)')); } else msg.push(L('', 'カメラには映らなかった。(でも、誰かは気づいている)'));
        return g.say(msg);
      }
      case 'pillar': {
        const s = sv.ch4.sand, k = t.sw; s[k] = s[k] ? 0 : 1;
        return g.say([L('', `砂時計の柱 ${k} を倒した。砂の水位が変わった。`)]);
      }
      case 'cooktable': return openCookOrSay(g);
      default:
        if (t.id === 'oku.memo' && !sv.flags.E66) return S.eventE66(g);
        if (t.id === 'sa.well' && g.live && !sv.flags.E56 && g.spotsGot().length >= 6) return S.eventE56(g, () => {
          sv.guest = { name: 'ガルド', kind: 'strong', real: 'strong', left: 99, hp: null, who: 'gard' };
          const p = sv.pos; g.startBattle({ id: 'e56', x: p.x, y: p.y, enemies: ['hyena', 'sunakake', 'hyena'], name: '盗掘団' });
        });
        return g.say([L('', t.text || '…')]);
    }
  },
  home: () => ({ map: 'sinn', x: 5, y: 6, dir: 'up' }),
  previewTarget: (g, key) => key,
};
const sigma0 = g => { const l = g.save.ch4 && g.save.ch4.race && g.save.ch4.race.lastSigma; return typeof l === 'number' ? Math.max(0.15, Math.min(0.85, (l + P.race.s0) / 2)) : P.race.s0; };

// ---------- 料理台 ----------
export function openCookOrSay(g) {
  const L0 = g.live, sv = g.save; ensureCh4(sv);
  if (!L0 || !(L0.type && L0.type.id === 'cook')) return g.say([L('', '焚き火と鍋がある。料理配信のときは、ここで料理ができる。')]);
  if (L0.cookDone) return g.say([L('', `今日の料理は「${L0.cook ? L0.cook.name : ''}」。料理台は 1 配信に 1 回。`)]);
  const st = { type: 'cook', low: true, pot: [], dish: null, aji: !!fxK(L0, 'ajimi'), cam: !!g.dv('cookcam'), ring: !!g.dv('ring') };
  st.back = () => g.closeScreen(); st.backLabel = 'あとで作る';
  st.add = id => { const have = sv.ch4.ingr[id] || 0; if (st.pot.length >= 3 || st.pot.filter(x => x === id).length >= have) return false; st.pot.push(id); return true; };
  st.remove = i => { st.pot.splice(i, 1); };
  st.guess = () => (st.pot.length === 3 && st.aji ? guess(st.pot) : st.pot.length === 3 ? '?' : '');
  st.decide = () => {
    const rng = new RNG(hashStr(`${sv.seed}:${sv.streams.count}:cook:${[...st.pot].sort().join(',')}`) || 1);
    const dish = dishOf(st.pot, { aji: st.aji, cam: st.cam, ring: st.ring, r: rng.next() });
    for (const id of st.pot) { sv.ch4.ingr[id] = Math.max(0, (sv.ch4.ingr[id] || 0) - 1); if (!sv.ch4.ingr[id]) delete sv.ch4.ingr[id]; sv.ch4.cooked.used[id] = 1; }
    sv.ch4.cooked.n++; sv.ch4.cooked.kinds = Object.keys(sv.ch4.cooked.used).length;
    if (sv.ch4.cooked.kinds >= 6) sv.flags['cond.ajimi'] = true;
    if (dish.kind === 'hiden') sv.ch4.recipes[dish.id.slice(6)] = 1;
    L0.cook = dish; L0.cookDone = true; st.dish = dish;
    if (dish.fx && dish.fx.hpAllNow) for (const m of sv.party) { const s = statsFor(m, g.lv); m.hp = Math.min(s.hp, m.hp + Math.ceil(s.hp * dish.fx.hpAllNow)); }
    L0.addClip('happen', dish.spot, { kind: 'cook', name: `料理「${dish.name}」`, V: Math.floor(L0.V) });
    for (const t of REACT[dish.kind] || REACT.togari) zatsu(g, t);
    g.sponsorEv && g.sponsorEv('cook'); g.sfx('bonus');
    return dish;
  };
  g.setScreen(st);
}
const REACT = {
  fail: ['なぞの黒いものw', 'それ食べ物?', '勇者…無理しないで'], hirameki: ['ひらめき料理きた!', 'おお、うまそう'], gotta: ['ごった煮www', '何入れたの'], togari: ['おいしそう', '味が濃そう'],
  yose: ['いい寄せ料理!', 'バランスいいね'], balance: ['バランス料理だ!', 'きれい'], hiden: ['秘伝レシピ!?', 'ガチ料理人じゃん'], onigiri: ['塩むすびw', '安心の味'],
};
function guess(ids) { const d = dishOf(ids, { aji: true, r: 0.5 }); return d.kind === 'fail' ? 'なぞの味' : d.kind === 'hiden' ? 'とても特別そう' : d.kind === 'togari' ? 'とがった味' : d.kind === 'balance' ? 'バランスよさそう' : '…ふしぎな味'; }

export const bgm = (mapId, mode) => {
  if (mode === 'boss') return MUSIC.boss4;
  if (mode === 'battle') return (mapId === 'iseki_ue' || mapId === 'iseki_oku') ? MUSIC.battle4 : undefined;
  if (mode === 'off') return mapId === 'sunadokei' ? MUSIC.town4 : undefined;
  if (mode === 'field') return mapId === 'sunadokei' ? MUSIC.town4 : mapId === 'sunaumi' ? MUSIC.desert : mapId === 'iseki_ue' ? MUSIC.ruins : mapId === 'iseki_oku' ? MUSIC.temple : undefined;
  return undefined;
};
