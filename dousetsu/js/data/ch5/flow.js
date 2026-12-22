// 第5章の「できごとの差しこみ口」(前半:塔の登り・塔時刻・眠気・寝落ち・テンション・案内板・中継の階・25F/50F/75F のしかけ)。
//   g._tower … 配信ごとに消える状態。BREAK で保存するときだけ stream.tower に入る(core.js の persist/loadData)。
//   { seed, floor, startFloor, maxFloor, clk(clock.js の状態), opened, layer, hands, hs(長針の歩数), sTT(短針の塔時刻), lastBell, sideUsed, ret, vbase }
import { MUSIC, P, statsFor } from '../../params.js';
import { G, DIRV } from '../../mapkit.js';
import { MAPS } from '../../maps.js';
import { hashStr } from '../../rng.js';
import { ensureCh5 } from './ensure.js';
import * as C from './clock.js';
import { floorKind, relayType, SPECIAL, skipTarget, sideDef, SIDE_TYPES } from './floors.js';
import { genFloor, buildSide, boardOf } from './gen.js';
import { cellBlocked5, pushTo5, stOf5, handsOf, FLOW } from './dyn.js';
import { START_FLOOR } from './kikaku.js';
import { ENEMIES } from '../../registry.js';
import * as S from './story.js';
import * as RU from './rules.js';
import { songLive } from './song.js';
import { fxK, modFire } from '../../listeners.js';
import { promiseKept } from '../../listeners.js';
import { hasCrew, joinCrew, member, onIds, benchIds } from '../../crew.js';

const L = (who, t) => ({ who, t });
const PICO = 'ピコ';
export const isTowerKey = key => typeof key === 'string' && key.startsWith('tou:');
const back1 = g => { const p = g.save.pos, [bx, by] = DIRV[p.dir] || [0, 0]; g.save.pos = { ...p, x: p.x - bx, y: p.y - by }; };
const zatsu = (g, text) => { if (g.live && g.feed) g.feed.say({ name: '通りすがり', text, shown: text, kind: 'zatsu', life: 7 }); };
const news = (g, text, kind = '') => g.emit('happen', { id: 'ch5', name: '運行情報', kind, news: text });
const dev = g => ({ chair: !!g.dv('chair'), syn: !!g.sy(10) });
export const ttNow = g => { const T = g._tower, L0 = g.live; return T && L0 ? C.ttOf(L0.clock, T.clk.start, T.clk.bonus) : 0; };
const MAP_OF = { f1: 'tou_1f', big25: 'tou_25', big50: 'tou_50', big75: 'tou_75', roof: 'tou_100' };
const FLOOR_MAPS = ['tou_1f', 'tou_relayA', 'tou_relayB', 'tou_relayC', 'tou_f', 'tou_side', 'tou_25', 'tou_50', 'tou_75', 'tou_100'];
const setZZ = (g, M) => { if (M && M.ch5 && g._tower && g.live) M.zzNow = C.visOf(g.live.sleep || 0); };

// ---------- 状態 ----------
export function newTower(g, key, startIdx) {
  const sv = g.save, L0 = g.live; ensureCh5(sv);
  const startFloor = START_FLOOR(key, sv.ch5.relay), clk = C.newClockState(startIdx);
  return { key, seed: `${sv.seed}:tou:${sv.streams.count}`, tag: String(sv.streams.count), floor: startFloor, startFloor, maxFloor: startFloor, clk, opened: {}, layer: 0, hands: { L: 0, S: 0 }, hs: 0, sTT: 0, lastBell: null, sideUsed: {}, ret: null,
    vbase: L0 ? L0.Vmax / C.mtOf(clk.band) : 1, napPending: 0, energy: null, fall1: false, seenFloors: {} };
}
const goalOf = key => P.tower.goal[key] || 100;

// ---------- 階の出入り ----------
export function buildFloor(g, n) {   // 階 n の地図を作って MAPS に入れ、地図 id を返す(同じ種なら同じ階)
  const T = g._tower, k = floorKind(n);
  if (MAP_OF[k]) return MAP_OF[k];
  if (k === 'relay') return 'tou_relay' + relayType(n);
  const M = genFloor(T.seed, n, { tag: T.tag }); MAPS.tou_f = M; return 'tou_f';
}
const M75 = g => !!(g._tower && g._tower.layer === 1);
const band4 = g => C.bandOf(ttNow(g));
export function goFloor(g, n, o = {}) {
  const sv = g.save, T = g._tower, L0 = g.live; if (!T || !L0) return;
  n = Math.max(1, Math.min(100, n)); if (T.rule && T.rule.floor !== n) RU.leaveRule(g, n > T.rule.floor);
  const id = buildFloor(g, n), M = MAPS[id];
  T.floor = n; T.maxFloor = Math.max(T.maxFloor, n); T.opened = {}; T.layer = 0; ensureCh5(sv); sv.ch5.best = Math.max(sv.ch5.best, n);
  let x = M.spawn.x, y = M.spawn.y;
  if (o.at) { x = o.at.x; y = o.at.y; }
  sv.pos = { map: id, x, y, dir: 'up' }; g.emit('map', id); g.emit('bgm', g.bgmKey());
  const isRelay = floorKind(n) === 'relay' || n === 50;
  if (isRelay && n > sv.ch5.relay) { sv.ch5.relay = n; g.toast(`${n}F の昇降機に登録した`); }
  if (n >= goalOf(T.key) && !L0.towerMet) { L0.towerMet = true; g.toast(`目標の ${goalOf(T.key)}F に着いた!(完走おめ)`); zatsu(g, '完走おめ!'); }
  setZZ(g, M); g.toast(M.name || `${n}F`);
  if (M.rule && !T.seenFloors[n]) { L0.addClip('happen', 10, { kind: 'broadcast', name: '管理人の放送', V: Math.floor(L0.V) }); RU.announce(g, M.rule, n); }
  T.seenFloors[n] = 1;
  if (n === 10 && !sv.flags.E74) S.eventE74(g);
  if (isRelay) g.fieldEvent('relay');
  if (n === 30 && !sv.flags.E76) S.eventE76(g);
  if (n === 40 && !sv.flags.E79) S.eventE79(g);
  if (n === 50 && !sv.flags.E80) S.eventE80(g);
  if (n === 60 && !sv.flags.E83) S.eventE83(g);
  if (n === 90 && !sv.flags.E86) S.eventE86(g);
  if (M.ch5 && M.id === 'tou_f' && band4(g) === 'ushi' && (M.symbols || []).some(q => (q.enemies || []).length > 1)) g.fieldEvent('floor.strong.ushi');
  if (n === 2 && !sv.flags.E73) { sv.flags.E73 = true; g.say([L(PICO, '階段の前で 案内板が出ます。次の階を選べます。')]); }
}
function enterSide(g, type) {
  const T = g._tower, sv = g.save, L0 = g.live, f = T.floor, M0 = g.M(); T.ret = { floor: f, map: M0.id }; T.sideUsed[type] = (T.sideUsed[type] || 0) + 1;
  const M = buildSide(type, { tag: `${T.tag}.${f}.${T.sideUsed[type]}`, zone: Math.ceil(f / 10) }); MAPS.tou_side = M;
  sv.pos = { map: 'tou_side', x: M.spawn.x, y: M.spawn.y, dir: 'up' }; g.emit('map', 'tou_side'); g.emit('bgm', g.bgmKey()); setZZ(g, M);
  g.toast(`寄り道:${M.name}`); g.advClock(60 * 2); g.fieldEvent('floor.side'); void L0;
  if (type === 'rest') L0.sleepHint = 1;
  if (type === 'uta' && !sv.ch5.song.unlocked) {   // 歌の階に初めて入る:歌枠が解禁(CH5 §7)
    sv.ch5.song.unlocked = 1; g.sfx('up');
    g.say([L('', '防音の小部屋だ。真ん中で、カラオケの機械が ぼんやり 光っている。'), L(PICO, '「歌枠」が 解禁されました! 輪が 重なった瞬間に 画面の下を タップすると、技に 声が のります。'), L(PICO, '完璧を 5 連続で「サビ」。機械を調べると、この配信を そのまま 歌枠に できます。次からは 企画会議でも 選べます。')]);
  }
}
function leaveSide(g) {
  const T = g._tower; if (!T || !T.ret) return; const f = T.ret.floor; T.ret = null;
  const id = buildFloor(g, f), M = MAPS[id]; T.floor = f;
  g.save.pos = { map: id, x: (M.upFront || M.spawn).x, y: (M.upFront || M.spawn).y, dir: 'down' }; g.emit('map', id); g.emit('bgm', g.bgmKey()); setZZ(g, M);
}
// いまの階の案内板の札(階段の人のモデで、寄り道・非常階段の札の率 +10%)。歌枠がまだなら、6F から先の案内板には必ず「歌の階」を足す(ほかの寄り道があっても)
function cardsOf(g, f, tt = ttNow(g)) {
  const T = g._tower, band = C.bandOf(tt), up = 0.1 * fxK(g.live, 'kaidan'), cards = boardOf(T.seed, f, band, T.sideUsed, tt, up);
  if (f >= 6 && !g.save.ch5.song.unlocked && !cards.some(c => c.type === 'uta')) cards.splice(1, 0, { id: 'side', type: 'uta', name: '歌の階', icon: '歌' });
  if (up && cards.length > boardOf(T.seed, f, band, T.sideUsed, tt).length) cards.kaidan = 1;
  return cards;
}
function openBoard(g) {
  const T = g._tower, L0 = g.live, f = T.floor, tt = ttNow(g), band = C.bandOf(tt); if (f >= 100) return; ensureCh5(g.save);
  const cards = cardsOf(g, f, tt); if (cards.kaidan) modFire(g, 'kaidan', 'その札、わたしが 見つけた');
  if (f === 2 && !g.save.flags.E73b) { /* 最初の寄り道の札は必ず夜景の窓(E73) */ for (let i = cards.length - 1; i >= 0; i--) if (cards[i].id === 'side') cards.splice(i, 1); cards.splice(1, 0, { id: 'side', type: 'night', name: '夜景の窓', icon: '窓' }); }
  const rows = cards.map(c => {
    if (c.id === 'main') return { t: `本階段:${f + 1}F へ`, s: '次の階(ふつう)', cb: () => { g.closeScreen(); goFloor(g, f + 1); } };
    if (c.id === 'emerg') { const to = skipTarget(f); return { t: `非常階段:${to}F へ`, s: '2 階とばす(何もない)', cb: () => { g.closeScreen(); g.fieldEvent('floor.emerg'); goFloor(g, to); } }; }
    const d = sideDef(c.type); return { t: `[${c.icon || d.icon}] ${c.name}`, s: (c.id === 'timed' ? `いまだけ(${C.BAND_NAME[band]})/` : '') + '寄り道(配信時計 +2 分)', cb: () => { g.closeScreen(); if (f === 2) g.save.flags.E73b = true; enterSide(g, c.type); } };
  });
  g.setScreen({ type: 'list', title: `${f}F の案内板`, rows, low: true, back: () => { g.closeScreen(); back1(g); }, sub: `${C.clockStr(tt)} ${C.BAND_NAME[band]}` });
  void L0;
}

// ---------- 眠気・寝落ち ----------
function fallAsleep(g) {
  const T = g._tower, L0 = g.live, sv = g.save; if (!T || !L0) return; const F = P.tower.fall;
  ensureCh5(sv); sv.ch5.falls++;
  if (g.battle) {   // 戦闘中:同接 −15%、Z は 50 に戻る
    L0.lose(F.battleV, 'neochi'); L0.sleep = F.afterBattle; g.battle.sleepYu = 1; g.fieldEvent('sleep.fall'); g.toast('戦闘中に 寝落ちした…(同接 −15%)'); g.sfx('alert'); return;
  }
  g.fieldEvent('sleep.fall'); T.falledAny = true; T.falls = (T.falls || 0) + 1;
  L0.lose(g.sy(10) ? F.Vsyn : F.V, 'neochi'); L0.heat = 0; L0.sleep = F.after;
  const ev = C.skip(T.clk, L0.clock, F.tt); handleEvents(g, ev);
  if (!T.fall1) { T.fall1 = true; L0.addClip('happen', F.clip, { kind: 'neochi', name: '寝落ち', V: Math.floor(L0.V) }); }
  if (T.layer === 1) { T.layer = 0; if (T.lastBell) sv.pos = { ...sv.pos, ...T.lastBell }; g.toast('夢の中で寝落ちして、鐘の上で起きた'); }
  g.sfx('alert');
  const lines = ['寝た?', '寝落ち助かる', '起きろー', '放送事故', 'みてる'];
  const t = Date.now(); void t;
  g.setScreen({ type: 'custom', html: `<div class="neochi" style="background:#000;color:#ddd;padding:28px 12px;min-height:60vh"><h2 style="color:#888">…………</h2>${lines.map(x => `<div class="say" style="color:${x === 'みてる' ? '#71ddee' : '#bbb'}">${x}</div>`).join('')}<button class="sbtn" id="nwake" style="justify-content:center">起きる(タップ)</button></div>`, low: true, bind: el => { const b = el.querySelector('#nwake'); if (b) b.onclick = () => { g.closeScreen(); g.toast('起きた!(同接が溶けた…)'); }; }, neochi: true });
  if (typeof document !== 'undefined' && typeof setTimeout === 'function') setTimeout(() => { if (g.screen && g.screen.neochi) { g.closeScreen(); g.toast('起きた!(同接が溶けた…)'); } }, 2500);
}
function handleEvents(g, evs) {
  const T = g._tower, L0 = g.live; if (!T || !L0) return;
  for (const e of evs) {
    if (e.type === 'band') {
      const nm = C.BAND_NAME[e.band], clock = C.clockStr(C.ttOf(L0.clock, T.clk.start, T.clk.bonus));
      news(g, `${e.band === 'yoi' ? '宵' : nm}(${clock})になりました`); L0.Vmax = Math.floor(T.vbase * C.mtOf(e.band) * (e.band === 'asa' ? 1 + 0.2 * fxK(L0, 'asa15') : 1)); g.emit('bgm', g.bgmKey());
      const lines = { yoi: '今夜も塔か', shinya: '0 時すぎた!', ushi: '丑三つだ…', ake: '空が白くなってきた', asa: 'おはよう!', hiru: 'もう昼だよ' }; zatsu(g, lines[e.band]);
    }
    if (e.type === 'dawn') {
      const ak = fxK(L0, 'asa15'), dk = 1 + 0.5 * ak, zd = Math.round(P.tower.down.dawn * dk), hd = P.tower.tension.asa.hp * dk;   // 朝活おじさん(モデ):朝日の効果 ×1.5
      L0.sleep = Math.max(0, (L0.sleep || 0) - zd); for (const m of g.save.party) { const s = statsFor(m, g.lv); m.hp = Math.min(s.hp, m.hp + Math.ceil(s.hp * hd)); }
      if (ak) modFire(g, 'asa15', '朝活の時間です!(朝日の効果 ×1.5)');
      g.toast(`朝日だ!(全員の HP +${Math.round(hd * 100)}%・眠気 −${zd})`); g.fieldEvent('dawn'); g.gtag && g.gtag('dawn', 20); ensureCh5(g.save); g.save.ch5.dawns++; L0.addClip('happen', P.tower.dawnP, { kind: 'dawn', name: '朝まで配信', V: Math.floor(L0.V) });
    }
    if (e.type === 'chime') { L0.addHeat(e.big ? P.tower.chime.big : P.tower.chime.heat); zatsu(g, `${((e.hour % 24) + 24) % 24}時!`); }
  }
}

export const towerSkip = (g, min) => { const T = g._tower, L0 = g.live; if (T && L0) handleEvents(g, C.skip(T.clk, L0.clock, min)); };
export const towerBand = g => (g._tower && g.live ? C.bandOf(ttNow(g)) : 'yoi');
// ---------- フック ----------
export const hooks = {
  planPick(g, key, begin) {
    const sv = g.save; ensureCh5(sv);
    if (!isTowerKey(key)) return false;
    g._planStart = 0;
    if (key === 'tou:okujo' || !(sv.flags.E74 || sv.ch5.best >= 30)) { begin(); return true; }   // 開始時刻の選択は E74(10F)のあとに解禁
    g.setScreen({ type: 'list', title: '塔の配信を始める時刻', low: true, sub: '時刻で、眠気もテンションも同接も変わる', back: () => g.closeScreen(), rows: P.tower.starts.map(([at, zz], i) => ({ t: `${C.clockStr(at)} から`, s: zz ? `眠気 ${zz} から始まる(${['', '宵をとばす', 'いきなり丑三つ'][i]})` : 'ふつうの始まり(眠気 0)', cb: () => { g._planStart = i; g.closeScreen(); begin(); } })) });
    return true;
  },
  warpBlocked(g, w) {
    if (!g.live && /^tou_/.test(w.to)) { back1(g); g.say([L(PICO, '配信なしで塔に入るのは危険です。宿の企画会議で、配信を始めてから行きましょう。')]); return true; }
    return false;
  },
  warpEnter(g, w) {
    const sv = g.save; ensureCh5(sv);
    if (w.to === 'yofuke' && !sv.flags.E69 && !g.live) S.eventE69(g);
  },
  streamStart(g, key) {
    const sv = g.save, L0 = g.live; ensureCh5(sv);
    for (const id of FLOOR_MAPS) MAPS[id].zzNow = 0;
    if (!isTowerKey(key)) { g._tower = null; return; }
    sv.ransacked.tou_f = []; sv.ransacked.tou_side = [];
    const T = g._tower = newTower(g, key, g._planStart || 0); g._planStart = 0;
    L0.warned40 = true; L0.sleep = T.clk.zz0; L0.towerMet = false; L0.type = L0.type || null;
    if (T.startFloor > 1) { L0.sleep = T.clk.zz0; }
    goFloor(g, T.startFloor);
    if (!sv.flags.E72) S.eventE72(g);
    else if (key === 'tou:shinya' && !sv.flags.E78) S.eventE78(g);
    else if ((key === 'tou:ake' || key === 'tou:okujo') && !sv.flags.E84) S.eventE84(g);
  },
  sleep(g, L0) {
    const T = g._tower; if (!T || !L0 || !g.live) return undefined;
    const r = C.advance(T.clk, L0.clock, dev(g)); handleEvents(g, r.events);
    // 昼:配信時計 1 分ごとに同接 −2%
    const min = Math.floor(L0.clock / 60); if (r.band === 'hiru' && T.lastMin != null && min > T.lastMin) L0.lose(P.tower.bands[5].decay * (min - T.lastMin), 'hiru'); T.lastMin = min;
    // 魔力ドリンクの反動(予約)
    if (T.energy && L0.clock >= T.energy) { T.energy = null; L0.sleep = Math.min(100, (L0.sleep || 0) + P.tower.down.energyBack); g.toast('魔力ドリンクの反動が来た(眠気 +25)'); }
    if (RU.ruleOf(g) === 'sleep') r.add *= 2;   // 掟「眠気 2 倍」
    const add = r.add, will = (L0.sleep || 0) + add >= 100;
    setZZ(g, g.M());
    return { add, fall: will ? () => fallAsleep(g) : null };
  },
  step(g, L0) {
    const T = g._tower, M = g.M(), p = g.save.pos; if (!T || !M.ch5) return;
    setZZ(g, M);
    if (M.id === 'tou_25') {   // 針は、人が針の上にいるあいだは動かない
      const on = M.gt(p.x, p.y) === G.HAND; if (!on) { T.hs++; T.sTT = ttNow(g); T.hands = handsOf(T.hs, T.sTT, g.save.ch5.stop); }
    }
    if (g.screen || g.dlg) return;
    const t = M.gt(p.x, p.y);
    if (t === G.STAIRUP) {
      if (M.id === 'tou_f' && M.reverse && M.fake && p.x === M.fake.x && p.y === M.fake.y) { g.toast('偽の階段だった!(1 階下へ)'); goFloor(g, T.floor - 1 || 1, { at: floorKind(T.floor - 1) === 'gen' ? undefined : undefined }); return; }
      return openBoard(g);
    }
    if (t === G.ESTAIR) { const to = skipTarget(T.floor); g.toast('非常階段だ!'); g.fieldEvent('floor.emerg'); return goFloor(g, to); }
    if (t === G.PIT) { const f = Math.max(1, T.floor - 1); g.toast('落とし穴だ!(1 階下へ)'); const id = buildFloor(g, f), M2 = MAPS[id]; return goFloor(g, f, { at: M2.landing || M2.upFront || M2.spawn }); }
    if (t === G.STAIRDN && M.id === 'tou_side' && M.exit && M.exit.some(c => c.x === p.x && c.y === p.y)) return leaveSide(g);
  },
  stepBlocked(g, M, x, y) { return cellBlocked5(M, stOf5(g), x, y); },
  push(g, M, x, y) { return pushTo5(M, stOf5(g), x, y, (a, b) => !!g.symbolAt(M.id, a, b)); },
  vmul(g, key) { return isTowerKey(key) ? C.mtOf(C.bandOf(P.tower.starts[g._planStart || 0][0])) : 1; },
  hud(g) {
    const kb = g.battle && g.battle.enemies.find(e => e.id === 'kageluna' && e.alive);
    if (kb) return { left: '宵闇のルナ BAN', right: `${kb.ban || 0}/100${kb.stopR > 0 ? ' 停止' : ''}`, ratio: (kb.ban || 0) / 100 };
    const T = g._tower; if (!T || !g.live) return null; const tt = ttNow(g), band = C.bandOf(tt), zz = g.live.sleep || 0;
    return { left: `${T.floor}F ${C.clockStr(tt)} ${C.BAND_NAME[band]}`, right: `${C.TENSION_NAME[C.tensionOf(band, zz)]} 眠気 ${Math.floor(zz)}`, ratio: Math.max(0, Math.min(1, zz / 100)) };
  },
  tension(g, L0) {
    const T = g._tower; if (!T || !L0) return null; const tt = ttNow(g), band = C.bandOf(tt), zz = L0.sleep || 0, id = C.tensionOf(band, zz);
    const ally = { ...C.tensionMul(id) }; if (C.stageOf(zz) >= 2) { ally.spd = (ally.spd || 0) + P.tower.spd; }
    return RU.ruleTension(g, { id, ally, enemy: { atk: C.enemyNight(band), scale: 1 + P.tower.floor.scale * T.floor }, hit: C.stageOf(zz) >= 2 ? P.tower.hit : 0, heatNat: (P.tower.tension[id] || {}).heatNat || 0 });
  },
  battleRound(g, b) {
    const T = g._tower, L0 = g.live; if (!T || !L0) return;
    const band = C.bandOf(ttNow(g)); L0.sleep = (L0.sleep || 0) + C.zzRound(band) * (RU.ruleOf(g) === 'sleep' ? 2 : 1); void b;
    if (L0.sleep >= 100) fallAsleep(g);
  },
  breakEnter(g, L0) {   // 小屋の仮眠:眠気 −50、塔時刻 +1 時間、同接 −10%(BREAK = 途中のセーブ)
    const T = g._tower; if (!T) return false; const N = P.tower.nap;
    L0.sleep = Math.max(0, (L0.sleep || 0) + N.zz); handleEvents(g, C.skip(T.clk, L0.clock, N.tt)); L0.lose(Math.abs(N.V), 'nap'); g.toast('仮眠した(眠気 −50・1 時間たった・同接 −10%)');
    return false;
  },
  restore(g) { const T = g._tower; if (T) { for (const id of FLOOR_MAPS) if (MAPS[id]) MAPS[id].zzNow = 0; } },
  streamEnd(g, L0) {
    const T = g._tower, sv = g.save; ensureCh5(sv);
    if (T) { if (!T.falls && sv.ch5.promise && !sv.flags.promise5 && T.maxFloor - T.startFloor >= 5) { sv.flags.promise5 = true; promiseKept(g); }
      sv.ch5.best = Math.max(sv.ch5.best, T.maxFloor); if (T.maxFloor >= 100 && T.startFloor <= 1) L0.addClip('happen', P.tower.allNightP, { kind: 'ichiya', name: '一夜百層', V: Math.floor(L0.V) }); }
    for (const id of FLOOR_MAPS) if (MAPS[id]) MAPS[id].zzNow = 0;
    g._tower = null;
  },
  settled(g, res) {
    const sv = g.save; ensureCh5(sv); const key = res && res.key; if (!isTowerKey(key) && key !== 'yofuke:street') return;
    if (sv.bossesDown && sv.bossesDown.kanrinin && !sv.flags.E88) return S.eventE88(g, () => { g.clearChapter(5); g.persist(1); });
    if (sv.flags.E81 && !sv.flags.E82 && sv.ch5.best >= 50) return S.eventE82(g);
    if (sv.flags.E76 && !sv.flags.E77) return S.eventE77(g);
  },
  band: g => towerBand(g),
  sideHint(g) {   // 階段の人のタップ:この階(寄り道が無ければ、上の階)の寄り道の札を 1 つ教える
    const T = g._tower; if (!T || !g.live) return null; ensureCh5(g.save);
    for (let f = T.floor; f < Math.min(100, T.floor + 8); f++) { const c = cardsOf(g, f).find(x => x.id === 'side' || x.id === 'timed'); if (c) return f === T.floor ? `この階の階段に「${c.name}」の札が 出ている` : `いま ${T.floor} 階。次の寄り道は ${f} 階の「${c.name}」`; }
    return `いま ${T.floor} 階。しばらく 寄り道は ない`;
  },
  bossBump(g, sym, L0) {
    const sv = g.save, T = g._tower; if (!T) return false;
    if (sym.id === 't25.boss') {
      if (!sv.flags.E75) { S.eventE75(g, () => g.startBattle(sym)); return true; }
      return false;
    }
    // 朝・昼は夜の魔物が朝活ウーパーに入れかわる。眠気 90 以上だと、たまに黄金の寝落ちタヌキ
    if (sym.en0) sym.enemies = [...sym.en0]; else sym.en0 = [...sym.enemies];   // 逃げて入り直しても、元の並びから作る
    const bd = towerBand(g); sym.enemies = sym.enemies.map(id => ((bd === 'asa' || bd === 'hiru') && ENEMIES[id] && ENEMIES[id].night && !ENEMIES[id].mid ? 'upa' : id));
    if (!sym.enemies.includes('upa') && sym.enemies.length && !sym.enemies.some(e => ENEMIES[e] && (ENEMIES[e].boss || ENEMIES[e].mid))) { const m = g.M(); if (((g.live.sleep || 0) >= 90 || (bd === 'ushi' && m && m.id === 'tou_50')) && g.rng.next() < 0.3) sym.enemies = ['kintanu']; }
    if (M75(g) && sym.enemies.length && !sym.enemies.some(e => ENEMIES[e].boss || ENEMIES[e].mid)) sym.enemies = sym.enemies.map(() => 'yumeupa');
    sym.enemies = RU.ruleEnemies(g, sym.enemies, sym.enemies.some(e => ENEMIES[e] && (ENEMIES[e].boss || ENEMIES[e].mid)));
    return false;
  },
  bossIntro(g, b) { if (b.enemies.some(e => e.id === 'kanrinin')) S.eventE87intro(g, ensureCh5(g.save).ch5.rules); },
  afterBoss(g, bid) {
    if (bid !== 'kanrinin') return false;
    g.say([L('', '塔の管理人の 竹が、ほどけていく。'), L(PICO, '倒しました……!朝日の中で、塔が 静かに なっていきます。')], () => g.closeMenu()); return true;
  },
  battleStart(g, b, sym) {
    const sv = g.save;
    if (b.enemies.some(e => e.id === 'kageluna')) { const lu = b.allies.find(a => a.id === 'luna'); if (lu && !lu.skills.includes('soukao')) lu.skills.push('soukao'); }
    if (b.enemies.some(e => e.id === 'kanrinin') && Object.keys(sv.ch5.pages).length >= 5) { const yu = b.allies.find(a => a.id === 'yu'); if (yu && !yu.skills.includes('yomiage')) yu.skills.push('yomiage'); }
    if (RU.ruleOf(g) === 'noflee' && !b.boss && !b.rule) { b.rule = 'noflee'; b.ruleWhy = '管理人の掟'; }
    void sym;
  },
  battleWon(g, sym, b) {
    const sv = g.save; if (!sym) return; ensureCh5(sv);
    if (sym.id === 't25.boss') (sv.bossesDown || (sv.bossesDown = {})).mezamashi = true;
    if (sym.id === 't50.luna') { (sv.bossesDown || (sv.bossesDown = {})).kageluna = true; sv.flags.E81 = true; if (g._castSnap) { for (const [id, on, bench] of g._castSnap) { const p = sv.party.find(x => x.id === id); if (p) { p.on = on; p.bench = bench; } } g._castSnap = null; } }
    if (b && sv.flags['luna.awake']) for (const o of b.odaiAll || []) if (o.cat === 'predict' && o.status === 'cleared') { sv.ch5.predict++; if (sv.ch5.predict >= 3) sv.flags['cond.hoshiyomi'] = true; }
  },
  fieldOdai(g) {
    const M = g.M(), T = g._tower; if (!T || !M || !M.ch5) return [];
    const out = ['odai.tou.nofall', 'odai.tou.side2', 'odai.tou.emerg', 'odai.tou.view3'], bd = towerBand(g); if (bd === 'ake' || bd === 'asa') out.push('odai.tou.dawn'); return out;
  },
  thing(g, t) {
    const sv = g.save, T = g._tower, L0 = g.live, M = g.M(); ensureCh5(sv);
    switch (t.type) {
      case 'counter2': return g.openShop();
      case 'tboard': return g.say([L('', '掲示板:「塔は ひと晩で 登るもの」「眠くなったら 小屋で仮眠」「階段の前で 案内板が出る」')]);
      case 'wait': {
        if (!T || !L0) return g.say([L('', '待合の椅子だ。')]);
        return g.openList('待つ', [{ t: '30 分 待つ(塔時刻 +30 分・眠気 +3)', s: '時間がたつ。時刻の扉や針が動く', cb: () => { handleEvents(g, C.skip(T.clk, L0.clock, P.tower.wait.tt)); L0.sleep = Math.min(100, (L0.sleep || 0) + P.tower.wait.zz); g.closeScreen(); g.toast(`待った(${C.clockStr(ttNow(g))})`); } }], { sub: `いま ${C.clockStr(ttNow(g))}` });
      }
      case 'lift': {
        if (!T) return g.say([L('', '昇降機だ。配信中に使える。')]);
        const floors = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90].filter(n => n === 1 || n <= sv.ch5.relay);
        return g.openList('昇降機(届いた階へ)', floors.map(n => ({ t: `${n}F`, s: n === T.floor ? 'いまここ' : '', cb: () => { g.closeScreen(); goFloor(g, n); } })), { sub: '次の配信は、届いた中継の階から' });
      }
      case 'pin': { const k = t.pin; sv.ch5.stop[k] = sv.ch5.stop[k] ? 0 : 1; if (T) T.hands = handsOf(T.hs || 0, T.sTT || 0, sv.ch5.stop); return g.say([L('', sv.ch5.stop[k] ? `止め金を倒した。長針が ${({ N: '12', E: '3', S: '6', W: '9' })[k]} の向きで止まった。` : '止め金を外した。長針が動き出した。')]); }
      case 'chime': { if (!T || !L0) return g.say([L('', '時報の鐘だ。')]); const m = (Math.floor(ttNow(g)) + 22 * 60) % 60; if (m < 8 && !T.chimeClip) { T.chimeClip = 1; L0.addClip('happen', 25, { kind: 'jihou', name: '時報', V: Math.floor(L0.V) }); return g.say([L('', 'ちょうど正時。鐘が鳴りひびいた!(名場面)')]); } return g.say([L('', '正時に鐘の前に立っていると、いい画が撮れそうだ。')]); }
      case 'pedestal': sv.ch5.moon = t.phase; return g.say([L('', `${t.label}に 月をかけた。${['新月', '三日月', '半月', '満月'][t.phase]}の光の床だけ、歩ける。`)]);
      case 'pillow': if (!T || !L0) return g.say([L('', '枕だ。')]); T.layer = 1; L0.sleep = Math.max(L0.sleep || 0, 60); return g.say([L('', '枕に頭をのせた。……夢の層に入った。(眠気 60 以上・増え方 ×2)')]);
      case 'dbell': if (!T || !L0) return g.say([L('', '鐘だ。')]); T.layer = 0; L0.sleep = Math.max(0, (L0.sleep || 0) - 20); T.lastBell = { x: t.x, y: t.y + 1 }; return g.say([L('', '鐘が鳴った。現の層に戻った。(眠気 −20)')]);
      case 'sheep': if (L0) L0.sleep = Math.min(99, (L0.sleep || 0) + 15); return g.say([L('', '羊の時計を調べると、ひつじが 1 匹 2 匹……(眠気 +15)')]);
      case 'gallery': { if (!sv.flags.E85) S.eventE85(g); const cl = [...(sv.clips || [])].sort((a, b) => b.score - a.score).slice(0, 3); return g.say([L('', cl.length ? '夢の切り抜き展:' + cl.map(c => `「${(c.frame && c.frame.name) || c.kind}」${c.score}`).join(' / ') : '額縁に「みてる」と書いてある。')]); }
      case 'tkey': { if (!T) return; if (T.opened[t.door]) return g.say([L('', '(もう 手にした)')]); T.opened[t.door] = 1; g.toast(t.label === 'スイッチ' ? 'スイッチを踏んだ。どこかで扉が開く音' : '鍵を手に入れた。どこかの扉が開く音'); return; }
      case 'window': g.fieldEvent('window'); if (C.bandOf(ttNow(g)) === 'ushi') { const sp = M.spots.find(s => s.x === t.x && s.y === t.y); if (sp) g.takeSpotIf(sp); return g.say([L('', '天井の窓に 流れ星が 走った!')]); } return g.say([L('', '天井の窓だ。丑三つ(2:00〜4:00)になると、流れ星が見える。')]);
      case 'relayNpc': return g.say([L('', T ? (RELAY_TEXT[T.floor] || '階の隅に、だれかの荷物が置いてある。') : '…')]);
      case 'bedtower': { if (!T || !L0) return; if (T.bedUsed === T.floor + ':' + M.id + t.id) return g.say([L('', '(ベッドは もう使った)')]); T.bedUsed = T.floor + ':' + M.id + t.id; L0.sleep = Math.max(0, (L0.sleep || 0) - P.tower.down.bed); handleEvents(g, C.skip(T.clk, L0.clock, P.tower.bed.tt)); return g.say([L('', '仮眠ベッドで少し眠った。(眠気 −40・30 分たった)')]); }
      case 'nisshi': { const pg = sv.ch5.pages; let k = 1; while (pg['p' + k] && k < 10) k++; if (!pg['p' + k]) pg['p' + k] = 1; return g.say([L('', t.text), L('', `日誌のページを集めた(${Object.keys(pg).length} / 10)`)]); }
      case 'spring': g.healAll(); g.sfx('heal'); return g.say([L('', '泉の水で、HP と MP が戻った。')]);
      case 'stage': {
        if (!T || !L0) return g.say([L('', '月の舞台だ。')]);
        if (sv.bossesDown && sv.bossesDown.kageluna && sv.flags.E82) return g.say([L('', '月の舞台だ。もう 影は いない。')]);
        const sym = { id: 't50.luna', x: t.x, y: t.y, enemies: ['kageluna', 'yuga_b', 'yuga_b'], name: '宵闇のルナ' };
        return S.eventE81(g, () => { if (!hasCrew(sv, 'luna')) { joinCrew(g, 'luna', { quiet: true }); sv.flags['crew.luna'] = true; g.toast('ルナが 仲間に加わった'); }
          g._castSnap = sv.party.map(p => [p.id, p.on, p.bench]); const lu = member(sv, 'luna'); if (lu && !lu.on) { const ons = onIds(sv).filter(i => i !== 'yu'); if (onIds(sv).length >= 3) { const out = member(sv, ons[ons.length - 1]); if (out) { out.on = false; out.bench = true; } } lu.on = true; lu.bench = false; }
          g.startBattle(sym); });
      }
      case 'bossdoor': {
        if (!T || !L0) return g.say([L('', '管理人の部屋への扉。')]);
        if (!(L0.key === 'tou:ake' || L0.key === 'tou:okujo')) return g.say([L(PICO, '管理人の部屋です。「明け方の部で屋上へ」か「屋上へ(再挑戦)」の企画で来ましょう。')]);
        return g.ask('管理人の部屋の扉を 開けますか?', [{ t: '開ける(ボス戦)', cb: () => g.startBattle({ id: 't100.boss', x: t.x, y: t.y, enemies: ['kanrinin'], name: '塔の管理人' }) }, { t: 'まだ', cb: () => {} }], PICO);
      }
      case 'karaoke': return karaoke(g, t);
      case 'tarot': {   // 占いの部屋:1 部屋 1 枚
        if (!T || !L0) return g.say([L('', '占いの机だ。')]); const u = T.tarot || (T.tarot = {}); if (u[t.id]) return g.say([L('', '(もう 引いた)')]); u[t.id] = 1;
        const c = g.rng.pick(TAROT); c.run(g, L0); g.sfx('magic'); return g.say([L('', `伏せたカードを めくった。……「${c.name}」。${c.text}`), ...(hasCrew(sv, 'luna') ? [L('ルナ', c.luna)] : [])]);
      }
      default: return g.say([L('', t.text || '…')]);
    }
  },
  home: () => ({ map: 'yinn', x: 5, y: 6, dir: 'up' }),
  previewTarget: (g, key) => key,
};
// 占いの部屋のカード。どれも引いて損だけにはならない
const TAROT = [
  { name: '太陽', text: '眠気 −15。', luna: '朝のカードね。……嫌いじゃないわ。', run: (g, L0) => { L0.sleep = Math.max(0, (L0.sleep || 0) - 15); } },
  { name: '星', text: '熱量 +15。', luna: '流れてるわね、今夜は。', run: (g, L0) => L0.addHeat(15) },
  { name: '恋人', text: '同接 +5%。', luna: 'だれかが、あなたを見つけたみたい。', run: (g, L0) => L0.gainU(0.05, 0, { why: 'tarot' }) },
  { name: '塔', text: '眠気 +8。でも 名場面 +25。', luna: 'ここで「塔」を引くなんて。出来すぎよ。', run: (g, L0) => { L0.sleep = Math.min(99, (L0.sleep || 0) + 8); L0.addClip('happen', 25, { kind: 'tarot', name: '塔で「塔」を引く', V: Math.floor(L0.V) }); } },
];
// カラオケの機械(歌の階・夜更の町の広場):この配信を歌枠にする/1 曲歌う(輪 16 拍)/練習
function karaoke(g, t) {
  const L0 = g.live, sv = ensureCh5(g.save), so = sv.ch5.song, on = songLive(L0), place = t.id, rows = [];
  if (!so.unlocked) return g.say([L('', 'カラオケの機械だ。電源が 入っていない。「歌の階で 電源を 入れてください」と 書いてある。')]);
  if (L0 && !on) rows.push({ t: 'この配信を 歌枠にする', s: '戦闘中、味方の技に 輪が出る。完璧で威力 ×1.15、5 連続でサビ', cb: () => { L0.songOn = 1; g.closeScreen(); g.sfx('live'); g.toast('この配信は 歌枠になった'); zatsu(g, '歌枠きた!'); g.emit('listener', {}); } });
  const first = L0 && !(L0.soloDone || {})[place];
  rows.push({ t: `1 曲 歌う${first ? '' : '(練習)'}`, s: first ? '16 拍。出来で 同接・熱量・祈り銭・名場面。眠気も さめる' : '16 拍。何度でも 練習できる', cb: () => { g.closeScreen(); g.songSolo(place); } });
  return g.setScreen({ type: 'list', title: `カラオケの機械(完璧 ${so.perfect} 回・最高の連続 ${so.best})`, low: true, rows, back: () => g.closeScreen() });
}
const RELAY_TEXT = { 10: '先人の墓標だ。「ここで寝落ち 第 312 回」', 20: '自販機のおじさん「眠気ざましは、ここが最後だよ」', 30: '管理人の放送「夜を、終わらせるな」', 40: '夜の住人の書き置き:「眠くなったら、星を見なさい」', 60: '管理人の放送:「まだ 登るのですか」', 70: '先人の配信部屋の入口だ。つけっぱなしの画面が光っている。', 80: '朝活の人「朝は 来ますよ。たぶん」', 90: '管理人の部屋の前だ。扉の向こうから、竹の葉の音がする。' };

export const bgm = (mapId, mode, g) => {
  if (mode === 'boss') return MUSIC.boss5;
  if (mode === 'battle') return MUSIC.battle5;
  const T = g && g._tower, band = T && g.live ? C.bandOf(ttNow(g)) : 'yoi';
  if (mapId === 'yofuke' || mapId === 'yinn' || mapId === 'ystore' || mapId === 'ystall' || mapId === 'yoffice') return MUSIC.town5;
  if (mapId === 'tou_25') return MUSIC.clock; if (mapId === 'tou_50') return MUSIC.moon; if (mapId === 'tou_75') return MUSIC.dream;
  if (/^tou_relay/.test(mapId)) return MUSIC.relay;
  if (/^tou_/.test(mapId)) return band === 'asa' || band === 'hiru' ? MUSIC.towerAsa : (band === 'ushi' || band === 'ake') ? MUSIC.towerDeep : MUSIC.tower;
  return undefined;
};
void FLOW; void SPECIAL; void SIDE_TYPES; void hashStr; void buildSide;
