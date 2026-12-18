// 第3章の「できごとの差しこみ口」(前半:暗闇・穴・はしご・トロッコ・切りかえ)。イベント・ボス・信用度は後半でここに足す。
import { MUSIC, statsFor } from '../../params.js';
import { G } from '../../mapkit.js';
import { DIRV } from '../../mapkit.js';
import { ensureCh3 } from './ensure.js';
import { CART_STOPS, rideTo, railDest } from './rail.js';
import { LAMP_R } from '../../light.js';
import * as S from './story.js';
import { step as calloutStep, onBattle, resetCallout, state as coState } from './callout.js';
import { SHITA } from './maps.js';

const L = (who, t) => ({ who, t });
const PICO = 'ピコ';
const FUEL_STEP = 1, FUEL_BATTLE = 3;

// 燃料を減らす。0 になったらランタンが消える(詰まない:素の視界で歩ける)
export function burn(g, n) {
  const l = ensureCh3(g.save).lantern; if (!l.on || l.fuel <= 0) return;
  l.fuel = Math.max(0, l.fuel - n);
  if (l.fuel <= 0) { l.on = false; g.toast('ランタンの燃料が切れた。灯り台で補給しよう'); }
}
export const lampKey = (M, t) => M.id + ':' + t.id;
const l0 = g => ensureCh3(g.save).lantern;

const inRect = (p, [x, y, w, h]) => p.x >= x && p.x < x + w && p.y >= y && p.y < y + h;
export const hooks = {
  // 配信の企画を決めるとき(E38)
  planPick(g, key, begin) {
    if (key.startsWith('haikou:') && !g.save.flags.E38) { S.eventE38(g, begin); return true; }
    return false;
  },
  // 暗い地図の入口は、配信しているときだけ。炎上中の詰所は閉まる(旧風穴から入れる)
  warpBlocked(g, w) {
    if (!g.live && (w.to === 'haikou_ue' || w.to === 'haikou_shita')) {
      const [bx, by] = DIRV[g.save.pos.dir] || [0, 0]; g.save.pos = { ...g.save.pos, x: g.save.pos.x - bx, y: g.save.pos.y - by };
      g.say([L(PICO, '配信なしで廃坑に入るのは危険です。宿の企画会議で、配信を始めてから行きましょう。')]); return true;
    }
    return false;
  },
  warpEnter(g, w) {
    const sv = g.save;
    if (w.to === 'kurogane') { sv.flags['open.kurogane'] = true; if (!sv.flags.E35 && !g.live) S.eventE35(g); }
    if (w.to === 'ginn' && sv.flags.E43 && !sv.flags.E44 && !g.live) S.eventE44(g);
    if (w.pit) {   // 縦穴:落ちる。HP -10%(倒れない。1 は残る)
      for (const p of sv.party) { const mx = statsFor(p, g.lv).hp; p.hp = Math.max(1, p.hp - Math.ceil(mx * 0.1)); }
      g.toast('縦穴に落ちた!(HP -10%)'); if (g.live) g.feed.say({ name: '通りすがり', text: 'うわ落ちたw', shown: 'うわ落ちたw', kind: 'zatsu', life: 7 });
    } else if (w.ladder) g.toast('はしごをのぼった');
  },
  streamStart(g, key) {   // 配信の開始:ランタンは満タン(持ち越さない)、灯り台は全部消える
    const sv = g.save, l = ensureCh3(sv).lantern; l.fuel = 100; l.on = true; l.lit = {}; resetCallout(g);
    if (key === 'haikou:ue' && !sv.flags.E39) S.eventE39(g);
    if (key === 'haikou:shita') { l.lit['haikou_shita:d.l5'] = 1; if (!sv.flags.E45) S.eventE45(g); }   // 下層:誰かが灯した灯り台が 1 つ最初から灯っている
  },
  step(g) {
    const M = g.M(), p = g.save.pos;
    if (M.dim) burn(g, FUEL_STEP);
    if (M.g[M.i(p.x, p.y)] === G.SHALLOW) g.advClock(1);   // 浅い水は 1 歩 2 秒(配信時計)
    if (!g.live || g.dlg || g.screen) return;
    if (M.dim) {
      calloutStep(g); const C = coState(g), sv = g.save;
      if (C.lieSeen && !sv.flags.E40) S.eventE40(g); else if (C.trueSeen && sv.flags.E40 && !sv.flags.E41) S.eventE41(g);
      if (M.id === 'haikou_ue' && p.y <= 9 && !sv.flags.E42) S.eventE42(g);
      if (M.id === 'haikou_ue' && p.y <= 9 && !l0(g).on) g.fieldEvent('hall.dark');   // 水晶の広間でランタンを消す(撮れ高)
      if (M.id === 'haikou_shita') {
        if (inRect(p, SHITA.water) && !sv.flags.E46) { S.eventE46(g); C.truthUntil = C.steps + 40; }
        if (Math.hypot(p.x - 40, p.y - 3) <= 8 && !sv.flags.E47) S.eventE47(g);
        if (inRect(p, [28, 12, 10, 6]) && !sv.flags.E48) S.eventE48(g);
      }
    } else if (M.id === 'kurogane' && p.x === 25 && p.y === 17 && !g._cartShown) { g._cartShown = true; g.toast('空のトロッコが、ガタゴトと勝手に踏切を通りすぎた…'); g.feed.say({ name: '通りすがり', text: '無人じゃん…こわ', shown: '無人じゃん…こわ', kind: 'zatsu', life: 7 }); }
  },
  battleStart(g, b, sym) { if (g.M().dim) { burn(g, FUEL_BATTLE); if (sym && !b.boss) onBattle(g, b, sym); } },
  // 暗闇のコメント系のお題
  fieldOdai(g) {
    const M = g.M(), sv = g.save, out = [];
    if (!M.dim) return out;
    out.push('odai.dark.lie3', 'odai.dark.first', 'odai.dark.brave', 'odai.dark.nolamp');
    if (sv.regulars.migihidari) out.push('odai.dark.trust');
    if (M.spots.some(s => s.kind === 'ghost' && !g.spotsGot().includes(s.id))) out.push('odai.dark.ghost');
    const lit = l0(g).lit; if (Object.values(M.things).some(t => t.type === 'lamp' && !lit[lampKey(M, t)])) out.push('odai.dark.lamp');
    return out;
  },
  bossBump(g, sym, L0) {
    if (sym.id !== 'd.boss') return false;
    if (L0.key !== 'haikou:shita') { g.say([L(PICO, '奥に、水晶に映らない何かの気配があります。今日の企画では挑めません。「廃坑・下層の暗闇で配信」の企画で来ましょう。')]); return true; }
    if (g.save.bossesDown && g.save.bossesDown.utsuranai && !L0.rematchOk) {   // 倒したあとに受け直した配信:再戦するか聞く
      g.ask('灯り台のそばに、また気配がする。彼女に会いにいく?', [{ t: '会いにいく(再戦)', cb: () => { L0.rematchOk = true; g.bump(sym); } }, { t: 'やめておく', cb: () => {} }], PICO);
      return true;
    }
    return false;
  },
  bossIntro(g, b) { if (b.enemies.some(e => e.id === 'utsuranai')) S.eventE49intro(g); },
  afterBoss(g, bid) {
    if (bid !== 'utsuranai') return false;
    S.eventE49end(g, () => g.closeMenu()); return true;
  },
  settled(g, res) {
    const sv = g.save;
    if (res.key === 'haikou:ue' && !sv.flags.E43) { S.eventE43(g, () => { if (!sv.flags.E44) S.eventE44(g); }); return; }
    if (res.key === 'haikou:shita' && sv.bossesDown && sv.bossesDown.utsuranai && !sv.flags.E50) S.eventE50(g, () => { g.clearChapter(3); g.persist(1); });
  },
  thing(g, t) {
    const sv = g.save, M = g.M(), l = ensureCh3(sv).lantern;
    switch (t.type) {
      case 'counter2': return g.openShop();
      case 'tboard': return g.say([L('', '掲示板:「廃坑は暗い。ランタンの燃料に注意」「灯り台を灯すと満タン」「縦穴に注意」')]);
      case 'lamp': {
        const k = lampKey(M, t);
        if (l.lit[k]) return g.say([L('', `灯り台は もう灯っている。まわり ${LAMP_R} マスは明るい。`)]);
        l.lit[k] = 1; l.fuel = 100; l.on = true; g.toast('灯り台を灯した(ランタンの燃料が満タン)'); g.fieldEvent('lamp.lit');
        if (g.live) g.feed.say({ name: '通りすがり', text: '明るくなった!', shown: '明るくなった!', kind: 'zatsu', life: 6 });
        return;
      }
      case 'lever': { const r = sv.rail, k = t.sw; r[k] = r[k] ? 0 : 1; const to = CART_STOPS[railDest(r)].name; return g.say([L('', `切りかえ ${k} を ${r[k] ? '右' : '左'} に倒した。いまの行き先は「${to}」。`)]); }
      case 'cart': {
        let to;
        if (t.loop) to = M.loopLand[t.loop]; else to = rideTo(t.stop, sv.rail);
        const dest = t.loop ? '反対の乗り場' : CART_STOPS[t.stop === 'P0' ? railDest(sv.rail) : 'P0'].name;
        return g.say([L('', `トロッコに乗る。ガタゴト…。(${dest}へ)`)], () => { sv.pos = { map: M.id, x: to[0], y: to[1], dir: 'down' }; g.toast(`${dest}に着いた`); });
      }
      default: return g.say([L('', t.text || '…')]);
    }
  },
  home: () => ({ map: 'ginn', x: 5, y: 6, dir: 'up' }),
  previewTarget: (g, key) => key,
};
export const bgm = (mapId, mode) => {
  if (mode === 'boss') return MUSIC.boss3;
  if (mode === 'off') return mapId === 'kurogane' ? MUSIC.town3 : undefined;
  if (mode === 'field') return mapId === 'haikou_ue' ? MUSIC.cave : mapId === 'haikou_shita' ? MUSIC.crypt : mapId === 'kurogane' ? MUSIC.town3 : undefined;
  return undefined;
};
