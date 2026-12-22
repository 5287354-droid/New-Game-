// 第2章の「できごとの差しこみ口」。core.js は場面ごとに hook(章, 名前, …) を呼ぶだけで、筋(E19〜E34)・凸・迷いの区画はここと totsu.js / lost.js に集めた。
import * as S from './story.js';
import { P, MUSIC } from '../../params.js';
import { ext, tickTotsu, meet, bossCard, stumpWait, villagerTalk, placeOf, phoneCard } from './totsu.js';
import { resolveWarp, stepLost, useShortcut, roomAt, footprints } from './lost.js';
import { hashStr } from '../../rng.js';

const L = S.L;
const TXT = {
  kama: '狸の茶釜だ。のぞくと、お湯が わいている…。', bamboo: '高い竹だ。てっぺんまで登れそうだ。', cart: '朽ちた馬車だ。荷台に何か引っかかっている。', rockd: '苔むした岩だ。足あとが、岩の脇を通っている。',
  shrine: '水車の裏の祠だ。小さな鈴が ちりん、と鳴った。', ladder: '屋根へかかった はしごだ。のぼると、ねこが ごろごろ…。', well: '古い井戸だ。', realorb: '割れた水晶玉だ。100 年前の型らしい。',
  tboard: '凸待ちの掲示板:「募集文は 企画会議で選べます」「しっぽの影に注意」「前に会った人は 札が出ます」',
};
const boardPick = (g, begin) => {
  const pick = (id) => () => { g._board = id; begin(); };
  g.ask('募集文を 選んでください(配信ごとに選べます)', [
    { t: '「どなたでも歓迎!」 凸 ×1.3 / 良い凸 −10 / 化け狸 +5 / 悪い凸 +5 / 格 ×1.1', cb: pick('all') },
    { t: '「ふつうに凸待ち」 いつもどおり', cb: pick('normal') },
    { t: '「常連さん限定」 凸 ×0.6 / 良い凸 +15 / 化け狸 −10 / 悪い凸 −5 / 格 ×0.9', cb: pick('regular') },
  ], PICO_, 'totsu.board');
};
const PICO_ = 'ピコ';

export const hooks = {
  footprints: g => footprints(g),
  unlocked: () => {},
  e19: g => { const sv = g.save; if (!sv.flags.E19 && !g.dlg && !g.live) S.eventE19(g); },
  goal(g) { if (g.live || g.save.flags.E20 || g.unlockedCh() !== 2 || !g.chapterReached(2)) return null; return g.routeTo('kitsunezaka', 38, 8); },
  objective(g) {
    const f = g.save.flags;
    if (!f.E20) return ['凸待ちの練習をする', 'きつね坂の宿場の東の高台「凸待ち広場」で、切り株を調べる(点滅する矢印が行き先)'];
    if (!f.E27) return ['迷いの森で凸待ちをして、化け比べの大狸をたおす', 'きつね坂の宿で企画会議 →「迷いの森で凸待ち」を選ぶ(大狸は森の北の広場)'];
    return null;
  },
  gmul(g, key) { if (key === 'kitsunezaka:street') return P.totsu.streetG; const b = g._board || (g.live && g.live.ext && g.live.ext.board) || 'normal'; return (P.totsu.board[b] || P.totsu.board.normal).G; },
  planPick(g, key, begin) {
    const sv = g.save;
    if (key === 'kitsunezaka:street') return false;
    if (!sv.flags.E22) { sv.flags.E22 = true; g.say([L('ピコ', '企画は「迷いの森で凸待ち」。募集文を選びます。「どなたでも」は凸が増えるぶん、悪い凸と化け狸も増えます。')], () => boardPick(g, begin)); return true; }
    boardPick(g, begin); return true;
  },
  streamStart(g, key) {
    const sv = g.save, L0 = g.live, e = ext(g); e.seed = ((sv.seed ^ (sv.streams.count * 7919) ^ hashStr(key)) >>> 0) || 1; e.board = g._board || 'normal'; g._board = null; g.actors = [];
    if (key === 'mayoi:boss' && !sv.flags.E30) { sv.flags.E30 = true; S.eventE30(g); }
    void L0;
  },
  step(g, L0) {
    const sv = g.save, p = sv.pos;
    if (!ext(g)) return;
    tickTotsu(g, L0);
    stepLost(g, L0);
    if (sv.guest && sv.guest.kind === 'guide') {
      sv.guest.steps--;
      if (sv.guest.steps <= 0) { const gu = sv.guest; if (gu.real !== 'bake') { sv.guestLog.push({ name: gu.name, kind: 'guide', stream: sv.streams.count }); while (sv.guestLog.length > P.totsu.ongaeshi.log) sv.guestLog.shift(); } sv.guest = null; g.toast(`${gu.name}「楽しかったです! また来ます」`); }
      else if (sv.guest.steps % 30 === 0 && roomAt(p.map, p.x, p.y) < 0) {
        const rest = g.M().spots.filter(s => s.mode !== 'event' && !(g.spotsGot()).includes(s.id)); const gu = sv.guest;
        if (rest.length) { rest.sort((a, b) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) - Math.abs(b.x - p.x) - Math.abs(b.y - p.y)); const s = gu.real === 'bake' ? rest[rest.length - 1] : rest[0]; const dx = s.x - p.x, dy = s.y - p.y; const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '東' : '西') : (dy > 0 ? '南' : '北'); g.toast(`${gu.name}「${dir}のほうに、いい所があります」`); }
      }
    }
    if (p.map === 'mayoi_oku' && p.x >= 7 && p.x <= 28 && p.y <= 21 && !sv.flags.E32 && L0.key === 'mayoi:boss') { sv.flags.E32 = true; S.eventE32(g); }
  },
  warpBlocked(g, w) {
    if (w.to === 'mayoi_mae' || w.to === 'mayoi_oku') { g.save.pos.y += 1; g.say([L('ピコ', '配信なしで森に入るのは危険です。宿の企画会議で、配信を始めてから行きましょう。')]); return true; }
    return false;
  },
  warpEnter(g, w) {
    const sv = g.save;
    if (w.to === 'kitsunezaka') { sv.flags['open.kitsunezaka'] = true; if (!sv.flags.E20arr && !g.live) { sv.flags.E20arr = true; g.say([L('ピコ', 'きつね坂の宿場です。東の高台の「凸待ち広場」で、切り株を調べると、凸待ちの練習ができます。(点滅する ▼ が行き先です)')]); } }
  },
  warpResolve: (g, w) => resolveWarp(g, w),
  actorBump(g, a) { meet(g, a.card); },
  thing(g, t) {
    const sv = g.save, M = g.M();
    switch (t.type) {
      case 'stump': return stumpWait(g, t);
      case 'counter2': return g.openShop();
      case 'sdoor': return useShortcut(g, t);
      case 'ltansu': return g.say([L('', 'タンスを あけると、中身は 木の葉だった…。')]);
      case 'purse': { if (sv.quests.kpurse !== 'taken') return g.say([L('', '草かげに、小さな財布が落ちている。(持ち主が分からない)')]); sv.quests.kpurse = 'got'; (sv.ransacked[M.id] || (sv.ransacked[M.id] = [])).push(t.id); g.toast('財布を 拾った'); return g.say([L('', '財布を 拾った。看板娘のものかもしれない。')]); }
      case 'part': { const q = sv.quests, done = (sv.ransacked[M.id] || (sv.ransacked[M.id] = [])); if (q.kmill !== 'taken') return g.say([L('', '木の部品が落ちている。(水車の部品かもしれない)')]); if (done.includes(t.id)) return g.say([L('', '(もう 拾った)')]); done.push(t.id); q.kparts = (q.kparts || 0) + 1; g.toast(`水車の部品 ${q.kparts}/3`); g.autosave(); return; }
      case 'tboard': { if (t.id === 'kinn.board') return g.say([L('', sv.flags.E34 ? (sv.regulars.nanashi && sv.regulars.nanashi.promise >= 2 ? '(掲示板に、小さな字で 1 行。「おかえり」)' : '(掲示板には、何も書いていない)') : '(掲示板:「まいごになっても、もどってきて」と、小さな字)')]); return g.say([L('掲示板', TXT.tboard)]); }
      default: {
        const sp = M.spots.find(s => s.x === t.x && s.y === t.y && s.mode === 'thing');
        const text = t.text || TXT[t.type] || '…';
        return g.say([L('', text)], () => { if (sp && g.live) g.takeSpotIf(sp); if (t.type === 'realorb' && g.live && !sv.flags.E32b) { sv.flags.E32b = true; g.say([L('ミラ', 'この水晶、100 年前の型だ。')]); } });
      }
    }
  },
  trigger() {},
  breakEnter() { return false; },
  bossBump(g, sym, L0) {
    if (sym.id === 'm.boss' && L0.key !== 'mayoi:mid') { g.say([L('ピコ', '化け比べの広場です。今日の企画は「迷いの森で凸待ち」。出直しましょう。')]); return true; }
    if (sym.id === 'o.boss' && L0.key !== 'mayoi:boss') { g.say([L('ピコ', '凸待ちの主の気配です。今日の企画では挑めません。「凸待ちの主・大狸」の企画で来ましょう。')]); return true; }
    const bid = { 'm.boss': 'tanuki_m', 'o.boss': 'tanuki_b' }[sym.id];
    if (bid && g.save.bossesDown && g.save.bossesDown[bid] && !L0.rematchOk) {   // 倒したあとに受け直した配信:再戦するか聞く
      g.ask(bid === 'tanuki_m' ? '化け比べの広場に、また大狸が来ている。もう一度 化け比べをする?' : '森の奥で、大狸が待っている。もう一度 会いにいく?', [{ t: '再戦する', cb: () => { L0.rematchOk = true; g.bump(sym); } }, { t: 'やめておく', cb: () => {} }], PICO_);
      return true;
    }
    return false;
  },
  bossIntro(g, b) { if (b.enemies.some(e => e.id === 'tanuki_m')) S.eventE27intro(g); else if (b.enemies.some(e => e.id === 'tanuki_b')) S.eventE33intro(g, b); },
  battlePending(g, b, ev) {
    if (ev.k === 'story3') { S.story3(g); return true; }
    if (ev.k === 'totsu') { bossCard(g, b); return true; }
    return false;
  },
  afterBoss(g, bid) {
    if (bid === 'tanuki_m') { S.eventE27end(g, () => {}); return true; }
    if (bid === 'tanuki_b') { g.save.flags.E33 = true; g.say([L('ピコ', '倒しました…!! 大狸が、ゆっくり うなずいています。'), L('コメント', '凸したかいがあった')], () => g.closeMenu()); return true; }
    return false;
  },
  streamEnd(g, L0, closing, result) {
    const sv = g.save, e = L0.ext;
    if (L0.key === 'mayoi:boss' && e && e.lostEntered) {   // 名無しの村人の約束 2(守る条件:区画を抜ける前に配信を閉じない)
      const n = sv.regulars.nanashi; if (n) n.promise = e.lostOut || sv.lost.cleared ? (n.promise || 1) + 1 : -99;
    }
    if (sv.guest) { const gu = sv.guest; if (gu.real !== 'bake') { sv.guestLog.push({ name: gu.name, kind: gu.kind === 'bake' ? 'ouen' : gu.kind, stream: sv.streams.count }); while (sv.guestLog.length > P.totsu.ongaeshi.log) sv.guestLog.shift(); } sv.guest = null; }
    g.actors = [];
  },
  home: () => ({ map: 'kinn', x: 5, y: 6, dir: 'up' }),
  settled(g, res) {
    const sv = g.save;
    if (res.key === 'kitsunezaka:street' && !sv.regulars.sanpo) { g.joinRegular('sanpo'); }
  },
  previewTarget: (g, key) => key,
  happenCall: g => phoneCard(g),
  fieldOdai(g) {
    const e = ext(g), M = g.M(), p = g.save.pos, out = [];
    if (!e || e.tt) return out;
    const totsuMap = M.id === 'mayoi_mae' || M.id === 'mayoi_oku' || M.id === 'kitsunezaka';
    if (totsuMap) out.push('odai.totsu.welcome3', 'odai.totsu.shut');
    if (totsuMap && M.id !== 'kitsunezaka') out.push('odai.bake.expose');
    if (M.id === 'mayoi_oku' && p.y >= 30 && !e.lostOut) out.push('odai.mayoi.straight', 'odai.mayoi.lost');
    const stumps = Object.values(M.things).filter(t => t.type === 'stump' && (e.uses[t.id] || 0) < P.totsu.stump.perStump);
    if (stumps.length) out.push('odai.stump.wait');
    return out;
  },
};
for (let i = 1; i <= 10; i++) S.TALK['bv.n' + i] = (g, n) => villagerTalk(g, n);
export const bgm = (mapId, mode, g) => {
  if (mode === 'boss') return MUSIC.boss2;
  if (mode === 'off') return ['kitsunezaka'].includes(mapId) ? MUSIC.town2 : undefined;
  if (mode === 'field') {
    if (mapId === 'mayoi_oku') { const p = g.save.pos; return roomAt(mapId, p.x, p.y) >= 0 ? MUSIC.lost : MUSIC.mori2; }
    if (mapId === 'mayoi_mae') return MUSIC.mori2;
  }
  return undefined;
};
void placeOf;
