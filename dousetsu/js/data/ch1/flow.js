// 第1章の「できごとの差しこみ口」。core.js は場面ごとに hook(章, 名前, …) を呼ぶだけで、第1章の筋(E01〜E18)はここに集めた。
import * as S from './story.js';
import { P } from '../../params.js';
const L = S.L;

export const hooks = {
  newGame: g => S.eventE01(g),
  // いま行くべき場所の目印(点滅する矢印)。最初の配信までは「家の机」
  goal(g) {
    const sv = g.save; if (g.live || sv.streams.count > 0 || sv.flags.E03) return null;
    return sv.pos.map === 'yuhome' ? { map: 'yuhome', x: 4, y: 3 } : sv.pos.map === 'hajimari' ? { map: 'hajimari', x: 9, y: 43 } : null;
  },
  needPermit: (g, then) => { S.eventE02call(g, then); return true; },
  // 企画会議で企画を選んだあと。true を返したら begin はこちらが呼ぶ
  planPick(g, key, begin) {
    const sv = g.save;
    if (key === 'hajimari:none' && !sv.flags.E03) { sv.flags.E03 = true; S.eventE03(g, begin); return true; }
    if (key === 'uramori:boss' && !sv.flags.E14) { sv.flags.E14 = true; S.eventE14(g, begin); return true; }
    return false;
  },
  streamStart(g, key) { if (key === 'hajimari:none') S.eventE04(g); else S.eventE15(g); },
  step(g, L0) {
    if (L0.steps === 12 && L0.key === 'hajimari:none' && !g.save.flags.E05) { g.save.flags.E05 = true; S.eventE05(g); }
    if (!L0.recommended && L0.V >= P.recommendAt * L0.Vmax && g.save.pos.map !== 'yuhome') { S.eventE11(g, false); }
  },
  // 配信なしで入れない場所。true で止めた
  warpBlocked(g, w) {
    if (w.to !== 'uramori') return false;
    g.save.pos.x -= 1; g.say([L('ピコ', '配信なしで森に入るのは危険です。家の机で企画会議を開いてから、にしましょう。')]); return true;
  },
  warpEnter(g, w) { if (g.live && w.to === 'uramori') g.save.flags.reachedForest = true; },
  trigger(g, ev) { if (ev === 'E09' && g.live) S.eventE09(g); if (ev === 'E10' && g.live) S.eventE10(g); },
  previewTarget: (g, key) => (g.save.flags.E13 || key === 'hajimari:none') ? 'uramori:boss' : key,
  home: () => ({ map: 'inn', x: 5, y: 6, dir: 'up' }),
  // 精算のあと。会話のあとに旗を立てる(done は会話を終えたあとに呼ぶ)
  settled(g, res) {
    const sv = g.save;
    if (res.key === 'uramori:boss' && sv.bossDown && !sv.flags.E18) S.eventE18(g, () => { sv.flags.E18 = true; g.persist(1); g.showEnding(); });
    else if (res.key === 'hajimari:none' && !sv.flags.E13) S.eventE13(g, () => { sv.flags.E13 = true; g.persist(1); g.toast('絆 ピコ +10'); });
  },
  // 休憩に入るとき。true で自前の会話を出す(open は休憩画面)
  breakEnter(g, L0, open) {
    const sv = g.save;
    if (L0.key === 'hajimari:none' && !sv.flags.E12) {
      sv.flags.E12 = true;
      if (!L0.recommended) S.eventE11(g, true);
      g.dlg = null; S.eventE12(g, open); return true;
    }
    return false;
  },
  bossBump(g, sym, L0) {
    if (sym.id === 'f.boss' && L0.key !== 'uramori:boss') { g.say([L('ピコ', '奥から ただならぬ気配です。でも今日の企画は「村のおさんぽ」。出直しましょう。')]); return true; }
    if (sym.id === 'f.boss' && g.save.bossDown && !L0.rematchOk) {   // 倒したあとに受け直した配信:再戦するか聞く(黙って何も起きない、をなくす)
      g.ask('同接泥棒スライムが、また視聴者を吸っている。もう一度戦う?', [{ t: '再戦する(リベンジ配信)', cb: () => { L0.rematchOk = true; g.bump(sym); } }, { t: 'やめておく', cb: () => {} }], 'ピコ');
      return true;
    }
    return false;
  },
  bossIntro: g => S.eventE16(g),
};
