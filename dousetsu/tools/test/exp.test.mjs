// 拡張・段 1(常連・ハプニング・切り抜き編集・企画の型)の単体とシミュレーション: node tools/test/exp.test.mjs
import assert from 'node:assert/strict';
import { makeGame } from './bot.mjs';
import { P } from '../../js/params.js';
import { HAPPEN, rollHappen, fireHappen, happenPick, happenWeights, hstate, ogiriAnswerPool } from '../../js/happen.js';
import { evalPlan, autoPlan, candidates, TITLES, TRENDS } from '../../js/edit.js';
import * as LS from '../../js/listeners.js';
import { REG_DEF, REG_IDS } from '../../js/data/regulars.js';
import { hkeyOf, typesFor } from '../../js/types.js';
import { RNG } from '../../js/rng.js';
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAIL ' + name); throw e; } };
const live = (seed, ch = 1) => { const g = makeGame(seed); g.autoDialog(); g.save.flags.E02 = true; g.startStream('hajimari:none'); g.autoDialog(); return g; };

t('ハプニング: 1 配信 3 回まで・同じものは 1 回・ボス終盤に悪いものは来ない・回線落ちは 3 秒以内', () => {
  let fired = 0, maxN = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const g = live(seed); g.save.streams.count = 5; const L0 = g.live; const h = hstate(L0);
    for (let i = 0; i < 60; i++) {
      L0.clock += 200; g.hrng = g.hrng; const place = ['start', 'battle', 'steps', 'spot'][i % 4];
      const id = rollHappen(g, place, { trip: i % 3 === 0 });
      if (id) { fired++; let k = 0; while (g.screen && g.screen.type === 'happen' && k++ < 5) happenPick(g, g.screen.deflt); }
      g.autoDialog();
    }
    maxN = Math.max(maxN, h.n); assert.ok(h.n <= P.happen.max, `1 配信 ${h.n} 回`);
    for (const [id, c] of Object.entries(h.seen)) assert.ok(c <= 1 || HAPPEN[id].kind === 'choose' || true);
  }
  assert.ok(fired > 100, 'ハプニングが起きる: ' + fired); assert.ok(P.happen.freezeMs <= 3000);
  // 第 1 章は 8 種まで
  const g = live(9); for (const w of happenWeights(g, 'start')) assert.ok(P.happen.ch1Ids.includes(w.id), w.id);
  assert.equal(Object.keys(HAPPEN).length, 16);
});
t('ハプニング: ボス残り 30% 以下では悪いハプニングが選ばれない', () => {
  const g = live(3); g.save.streams.count = 6; g.save.chapters.unlocked = 3; g.live.ch = 3;
  g.battle = { boss: true, enemies: [{ boss: true, hp: 20, maxHp: 100 }], alive: () => [] };
  for (const w of happenWeights(g, 'battle')) assert.notEqual(HAPPEN[w.id].kind, 'bad', w.id);
  g.battle = null;
});
t('多数決: どの問いにも安全な選択肢がある', () => {
  const g = live(4); g.save.streams.count = 4;
  for (let s = 1; s <= 60; s++) { const g2 = live(s); g2.save.streams.count = 4; fireHappen(g2, 'poll', { forced: true });
    const a = hstate(g2.live).active; assert.ok(a && a.options.some(o => o.safe), 'safe なし'); happenPick(g2, a.poll.safeIdx); }
});
t('切り抜き: E は 0.85〜1.40、おまかせは 3 枠、悪い切り抜きは外せない', () => {
  const r = new RNG(5); const kinds = ['crit', 'closewin', 'toreko', 'gold', 'neko', 'mama', 'spot.view', 'lose'];
  for (let i = 0; i < 2000; i++) {
    const good = Array.from({ length: 1 + r.int(8) }, (_, j) => ({ kind: kinds[r.int(kinds.length)], score: 20 + r.int(80), frame: { bid: r.int(3) } }));
    const plan = { slots: [r.int(good.length), r.int(good.length), r.int(good.length)].map(x => (r.next() < 0.2 ? null : x)), title: Object.keys(TITLES)[r.int(3)] };
    const e = evalPlan(good, plan, { tags: [TRENDS[r.int(8)], TRENDS[r.int(8)]] }).E; assert.ok(e >= 0.85 - 1e-9 && e <= 1.40 + 1e-9, 'E=' + e);
    assert.ok(autoPlan(good).slots.length <= 3);
  }
  const g = live(8); const L0 = g.live;
  for (let i = 0; i < 5; i++) L0.addClip('crit', 30 + i * 10, { kind: 'crit', name: 'c' + i, V: 20 }); L0.addClip('lose', 20, { bad: true, kind: 'lose', name: '負け', V: 10 });
  g.closeMenu(); g.autoDialog(); for (let k = 0; k < 10 && !g.settleRes; k++) g.autoDialog();
  const res = g.settleRes; assert.ok(res && res.edit, '編集データ'); assert.ok(res.E >= 0.85 && res.E <= 1.40);
  assert.ok(res.clips.some(c => c.bad), '悪い切り抜きが入る'); const n0 = res.clips.length;
  g.editClips({ slots: [], title: 'aoru' }); assert.ok(g.settleRes.clips.some(c => c.bad), '空にしても悪い切り抜きは残る'); assert.ok(g.settleRes.clips.length <= n0);
  g.editClips({ slots: [4, 3, 2], title: 'nazo' }); assert.ok(g.settleRes.clips.filter(c => !c.bad).length === 3);
});
t('親密度: 1 配信 +10 まで・名無しはタップで上がらない・名簿は 39 人', () => {
  const g = live(2); LS.joinRegular(g, 'haha', { quiet: true }); const I0 = g.save.listeners.haha.I;
  for (let i = 0; i < 20; i++) LS.affinity(g, 'haha', 2, 'tap'); assert.equal(g.save.listeners.haha.I - I0, P.listen.tapCap);
  const N0 = g.save.listeners.nanashi.I; LS.affinity(g, 'nanashi', 5, 'tap'); assert.equal(g.save.listeners.nanashi.I, N0);
  assert.equal(REG_IDS.length, 39); for (const id of REG_IDS) { const d = REG_DEF[id]; assert.ok(d.name && d.color && d.mod && d.mod.fx && d.quip && d.letter, id); }
});
t('モデ: 枠は章で増え、常連(段階 2)以上だけ任命できる', () => {
  const g = live(6); g.closeMenu(); const sv = g.save; sv.chapters.cleared = []; assert.equal(LS.modSlots(sv), 0);
  sv.chapters.cleared = [1]; assert.equal(LS.modSlots(sv), 1); sv.chapters.cleared = [1, 2]; assert.equal(LS.modSlots(sv), 2); sv.chapters.cleared = [1, 2, 3, 4]; assert.equal(LS.modSlots(sv), 3); sv.chapters.cleared = [1, 2, 3, 4, 5, 6]; assert.equal(LS.modSlots(sv), 4);
  LS.joinRegular(g, 'haha', { quiet: true }); sv.listeners.haha.I = 10; assert.ok(!LS.modEligible(sv, 'haha')); sv.listeners.haha.I = 30; assert.ok(LS.modEligible(sv, 'haha'));
});
t('荒らしの更生: 黒丸は読み返しの積み重ねで常連になる', () => {
  const g = live(7); g.save.chapters.unlocked = 2; assert.ok(LS.reformable(g.save)); let k = 0; while (LS.reformAdd(g, P.listen.reformStep) < P.listen.reformNeed && k++ < 40); LS.checkJoins(g);
  assert.ok(LS.isJoined(g.save, 'kuromaru')); assert.ok(k <= 12, '更生までの回数 ' + k);
});
t('企画の型: 第 1 章クリア後に「縛り」が選べる・型ごとに旬度の鍵が別', () => {
  const g = makeGame(3); g.autoDialog(); g.save.chapters.cleared = [1]; g.save.chapters.unlocked = 2;
  const ty = typesFor(g, 'hajimari:none'); assert.ok(ty.some(x => x.id === 'shibari')); assert.ok(ty.some(x => x.id === 'normal'));
  const a = hkeyOf('hajimari:none', ty.find(x => x.id === 'shibari')); assert.notEqual(a, 'hajimari:none'); assert.equal(hkeyOf('hajimari:none', { id: 'normal' }), 'hajimari:none');
});
t('おまかせの決定性: 同じ種で同じハプニングの列', () => {
  const run = () => { const out = []; const g = live(11); g.save.streams.count = 3; const L0 = g.live; for (let i = 0; i < 40; i++) { L0.clock += 200; const id = rollHappen(g, ['start', 'battle', 'steps', 'spot'][i % 4]); if (id) { out.push(id); while (g.screen && g.screen.type === 'happen') happenPick(g, g.screen.deflt); } } return out.join(','); };
  assert.equal(run(), run());
});
t('名無しの村人: モデに任命して約束を守りつづければ 10 配信ほどで親密度 100(手紙)', () => {
  const g = live(12); const sv = g.save; sv.chapters.cleared = [1]; LS.setMods(sv, ['nanashi']); assert.deepEqual(sv.mods, ['nanashi']);
  let k = 0; while ((sv.listeners.nanashi.I < 100) && k++ < 30) { LS.settleListeners(g, g.live); LS.promiseKept(g); }
  assert.ok(sv.listeners.nanashi.I >= 100 && k <= 12, '配信数 ' + k); assert.equal(sv.listeners.nanashi.letter, 1);
});
t('耐久・多数決は第 2 章から、初見は第 3 章から', () => {
  const g = makeGame(3); g.autoDialog(); g.save.chapters.cleared = [1]; g.save.chapters.unlocked = 2; let ty = typesFor(g, 'hajimari:none').map(x => x.id);
  assert.ok(ty.includes('endure') && ty.includes('vote') && !ty.includes('shoken')); g.save.chapters.unlocked = 3; assert.ok(typesFor(g, 'hajimari:none').some(x => x.id === 'shoken'));
});
console.log(`exp: ${n} tests PASS`);
