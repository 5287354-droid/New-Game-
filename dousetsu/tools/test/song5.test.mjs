// 歌枠(判定・威力・サビ・解禁・ハモる・月のマイク)と、管理人の掟 8 種・朝活おじさん・階段の人・魅了。輪の画面は song.pw.cjs
import assert from 'node:assert/strict';
import { judge, streak, MUL } from '../../js/data/ch5/song.js';
assert.equal(judge(0), 'perfect'); assert.equal(judge(-80), 'perfect'); assert.equal(judge(81), 'good'); assert.equal(judge(161), 'miss');
assert.equal(judge(85, { band: 'ushi' }), 'perfect', '深夜・丑三つは ±90ms'); assert.equal(judge(75, { band: 'ake' }), 'good', '夜明け前は ±70ms');
assert.equal(judge(300, { auto: true }), 'good', 'おまかせは常に良'); assert.equal(judge(120, { hamoru: 0.1 }), 'perfect'); assert.equal(judge(120, { hamoru: 0.9 }), 'good');
assert.equal(judge(170, { mic: true }), 'good', '月のマイクで幅 +10%');
let s = { n: 0 }; const seen = []; for (let i = 0; i < 6; i++) { s = streak(s, 'perfect'); seen.push(s.chorus); } assert.deepEqual(seen, [false, false, false, false, true, false]); assert.equal(streak({ n: 3 }, 'good').n, 0);
assert.ok(MUL.perfect === 1.15 && MUL.miss === 0.9);

// ---------- ここから、ゲームの中で ----------
import { setup5, openStream, pass } from './ch5bot.mjs';
import { typesFor, typeLabel, hkeyOf } from '../../js/types.js';
import { boardOf } from '../../js/data/ch5/gen.js';
import { announce, breakRule, ruleOf, RULES5 } from '../../js/data/ch5/rules.js';
import { BROADCAST } from '../../js/data/ch5/floors.js';
import { goFloor, towerSkip, ttNow } from '../../js/data/ch5/flow.js';
import { MAPS } from '../../js/maps.js';
import * as LS from '../../js/listeners.js';
import * as DK from '../../js/desk.js';
let n = 0; const t = (name, f) => { try { f(); n++; } catch (e) { console.error('NG', name); throw e; } };
const T_SONG = { id: 'song' };
const live = (seed, song, key = 'yofuke:street', o = {}) => { const g = setup5(seed, o); g.save.ch5.song = { perfect: 0, good: 0, miss: 0, best: 0, unlocked: 1 }; g.planType = song ? T_SONG : { id: 'normal' }; g.startStream(key); pass(g); if (g.screen) g.closeScreen(); return g; };
const fight = (g, en = ['madoromi', 'madoromi'], hp = 5000) => { g.startBattle({ id: 's' + g.battleIdx, x: 1, y: 1, enemies: [...en] }); if (g.screen) g.closeScreen(); for (const e of g.battle.enemies) { e.maxHp = e.hp = hp; } return g.battle; };
const orders = (g, b, act = a => ({ cmd: 'attack', target: 0 })) => { for (const a of b.alive('ally')) g.battleSubmit(a.id, act(a)); };
const steps = (g, b, r) => { orders(g, b); const R = g.battleSteps(); let s = R.next(null), log = [...s.log], rings = 0; while (!s.done) { rings++; s = R.next(g.songJudge(typeof r === 'function' ? r(rings) : r)); log.push(...s.log); } return { log, rings }; };
const taken = b => b.enemies.reduce((a, e) => a + e.maxHp - e.hp, 0);

t('止まれる形にしても結果は同じ:歌枠でない配信は一度も止まらない/歌枠を判定なしで回すと「良」= ふつうと同じ', () => {
  const run = song => { const g = live(901, song), b = fight(g); const out = []; for (let i = 0; i < 4; i++) { orders(g, b); out.push(JSON.stringify(g.battleRun())); } return out; };
  assert.deepEqual(run(true), run(false));
  const g = live(902, false), b = fight(g); orders(g, b); const s1 = g.battleSteps().next(null); assert.ok(s1.done && !s1.ring);
});
t('完璧 > 良 > 外し(同じ種)。完璧で熱量が上がり、5 連続のサビで、ラウンドの終わりに弾幕が 1 回', () => {
  const dmg = dt => { const g = live(903, true), b = fight(g); b.live.heat = 0; const { rings } = steps(g, b, dt); assert.equal(rings, 3); return [taken(b), g.live.heat]; };
  const p = dmg(0), q = dmg(120), m = dmg(null); assert.ok(p[0] > q[0] && q[0] > m[0], [p, q, m].join(' / ')); assert.ok(p[1] > q[1]);
  const g = live(904, true), b = fight(g); steps(g, b, 0); const r = steps(g, b, 0); assert.equal(r.log.filter(l => l.k === 'sabi').length, 1); assert.equal(r.log.filter(l => l.k === 'danmaku').length, 1); assert.equal(g.live.song.chorus, 1); assert.ok(g.live.clips.some(c => c.frame.kind === 'sabi'));
});
t('防御・道具では輪が出ない/回復の技にも威力が乗る', () => {
  const g = live(905, true), b = fight(g); orders(g, b, () => ({ cmd: 'guard' })); assert.ok(g.battleSteps().next(null).done);
  const heal = r => { const g = live(906, true), b = fight(g), pi = b.allies.find(a => a.id === 'pico') || b.allies[0], yu = b.allies.find(a => a.id === 'yu'); yu.hp = 1; yu.maxHp = 9999; b.songMul = r; pi.mp = 99; b.doSkill(pi, { skill: 'choi', target: b.allies.indexOf(yu) }, 1); return yu.hp - 1; };
  const h1 = heal(1), h2 = heal(1.15); assert.ok(h1 > 0 && Math.abs(h2 / h1 - 1.15) < 0.03, `${h1} → ${h2}`);
});
t('解禁:歌の階に入るまで選べない。6F から先の案内板に必ず出る。入ると企画会議で「歌枠」、塔では「耐久+歌枠」。機械でその配信を切りかえられる', () => {
  const g = setup5(906), sv = g.save; assert.ok(!typesFor(g, 'yofuke:street').some(x => x.id === 'song')); assert.equal(typesFor(g, 'tou:yoi').length, 1);
  openStream(g, 'tou:yoi', 6); let M = MAPS.tou_f; sv.pos = { map: 'tou_f', x: M.up.x, y: M.up.y + 1, dir: 'up' }; g.walk('up'); if (!g.screen) { sv.pos = { map: 'tou_f', x: M.up.x, y: M.up.y, dir: 'up' }; g.cur().hooks.step(g, g.live); }
  const seen = []; for (let f = 6; f <= 9; f++) { goFloor(g, f); pass(g); g.closeScreen(); M = MAPS.tou_f; sv.pos = { map: 'tou_f', x: M.up.x, y: M.up.y, dir: 'up' }; g.cur().hooks.step(g, g.live); seen.push(g.screen.rows.some(r => /寄り道/.test(r.s))); if (g.screen.rows.some(r => /歌の階/.test(r.t))) break; }
  const row = g.screen.rows.find(r => /歌の階/.test(r.t)); assert.ok(row, '歌の階の札 ' + seen); row.cb(); assert.equal(sv.ch5.song.unlocked, 1); pass(g);
  const k = Object.values(g.M().things).find(x => x.type === 'karaoke'); assert.ok(k); g.cur().hooks.thing(g, k); g.screen.rows[0].cb(); assert.ok(g.songOn());
  assert.ok(typesFor(g, 'yofuke:street').some(x => x.id === 'song')); assert.equal(typeLabel(g.validType('tou:yoi', T_SONG)), '耐久+歌枠'); assert.equal(g.validType('tou:yoi', null).song, undefined, 'ふだんの塔は耐久のまま'); assert.notEqual(hkeyOf('tou:yoi', g.validType('tou:yoi', T_SONG)), hkeyOf('tou:yoi', g.validType('tou:yoi', null)));
  assert.equal(g.typeChoices().filter(x => /歌枠/.test(typeLabel(x))).length, 1, '型の一覧に歌枠は 1 行');
});
t('歌枠を解禁するまで、6F から先のどの階の案内板にも「歌の階」がちょうど 1 枚(種 40 × 7 階)。解禁したら足さない', () => {
  for (let s = 0; s < 40; s++) { const g = setup5(5000 + s), sv = g.save; sv.ch5.song = { unlocked: 0 }; openStream(g, 'tou:yoi', 1);
    for (let f = 6; f <= 12; f++) { goFloor(g, f); pass(g); g.closeScreen(); const M = MAPS.tou_f; sv.pos = { map: 'tou_f', x: M.up.x, y: M.up.y, dir: 'up' }; g.cur().hooks.step(g, g.live); const rows = g.screen.rows; assert.equal(rows.filter(r => /歌の階/.test(r.t)).length, 1, `種 ${s} ${f}F ` + rows.map(r => r.t)); assert.ok(rows.length <= 5 && /本階段/.test(rows[0].t)); g.closeScreen(); } }
});
t('カラオケで 1 曲:配信中の 1 回目だけ同接・祈り銭・名場面。オフは練習。ハモるは完璧 10 回(おまかせは良 40 回)で加入', () => {
  const g = live(907, true); let got = null; g.onEvent = (k, d) => { if (k === 'solo') got = d; }; g.songSolo('x'); assert.equal(got.n, 16);
  const tl = { n: 0, combo: 0, max: 0, perfect: 0, good: 0, miss: 0, chorus: 0, st: { n: 0 } }; for (let i = 0; i < 9; i++) g.songJudge(0, false, tl); LS.checkJoins(g); assert.ok(!LS.isJoined(g.save, 'hamoru')); g.songJudge(0, false, tl);
  const c = g.live.coinsIn, e = g.soloEnd('x', tl); assert.ok(e.live && e.dV > 0 && g.live.coinsIn > c); assert.ok(LS.isJoined(g.save, 'hamoru')); assert.equal(g.soloEnd('x', tl).live, false);
  const g2 = live(908, true); for (let i = 0; i < 40; i++) g2.songJudge(0, true); LS.checkJoins(g2); assert.ok(LS.isJoined(g2.save, 'hamoru'));
});
const mod = (g, id) => { LS.joinRegular(g, id, { I: 40, quiet: true }); g.save.chapters.cleared = [1, 2, 3, 4]; LS.setMods(g.save, [id]); };
t('モデのハモる:良の約 30% が完璧に。タップで次の 5 拍の幅 +15%', () => {
  const g = setup5(909); g.save.ch5.song = { perfect: 0, good: 0, miss: 0, best: 0, unlocked: 1 }; mod(g, 'hamoru'); g.planType = T_SONG; g.startStream('yofuke:street'); pass(g);
  let p = 0; for (let i = 0; i < 400; i++) if (g.songJudge(120).r === 'perfect') p++; assert.ok(p > 80 && p < 170, 'p=' + p);
  LS.tapEffect({ g, b: null, it: { regId: 'hamoru' } }); assert.equal(g.songJudge(90).r, 'perfect'); assert.equal(g.live.songWide, 4);
});
t('月のマイク:ルナの案件は E82 のあと。ルナを出して歌枠で 12 拍 → 装備が手に入り、着けると判定の幅 +10%', () => {
  const g = live(910, true); g.save.flags.E82 = false; for (let i = 0; i < 12; i++) g.songJudge(0); assert.ok(!DK.sponsorList(g.save, 5).some(x => x.id === 'uta')); g.doSettle('cut'); assert.ok(!g.save.gear.luna_mic);
  g.finishSettle(); pass(g); g.save.flags.E82 = true; assert.ok(DK.sponsorList(g.save, 5).some(x => x.id === 'uta')); g.openSponsors(); assert.ok(g.screen.rows.some(r => /月のマイク/.test(r.s))); g.closeScreen(); g.setMode('OFF');
  g.planType = T_SONG; g.startStream('yofuke:street'); pass(g); for (let i = 0; i < 12; i++) g.songJudge(100); g.doSettle('cut'); assert.equal(g.save.gear.luna_mic, 1); g.finishSettle(); pass(g);
  g.planType = T_SONG; g.startStream('yofuke:street'); pass(g); assert.equal(g.songJudge(86).r, 'good'); g.equip('luna', 'a', 'luna_mic'); assert.equal(g.songOpts().mic, true); assert.equal(g.songJudge(86).r, 'perfect');
});
t('朝活おじさん:朝日の HP・眠気が ×1.5、朝の同接の上限 ×1.2/階段の人:寄り道・非常階段の札が増える・タップで札を教える', () => {
  const dawn = (m, ks = false) => { const g = setup5(911); if (m) mod(g, 'asakatsu'); openStream(g, 'tou:yoi', 5); g.live.sleep = 80; g.live.kessoku = ks; for (const p of g.save.party) p.hp = 1; towerSkip(g, 485 - ttNow(g)); return [g.live.sleep, g.save.party[0].hp, g.live.Vmax]; };
  const a = dawn(0), b = dawn(1), hi = dawn(1, true); assert.equal(80 - a[0], 25); assert.equal(80 - b[0], 38); assert.equal(80 - hi[0], 40, '古参の結束中は モデの効果 ×1.2(EXPANSION の決まり)'); assert.ok(b[1] > a[1] * 1.4); assert.ok(b[2] > a[2] * 1.15);
  let c0 = 0, c1 = 0; for (let i = 0; i < 400; i++) { c0 += boardOf('q' + i, 7, 'yoi').length - 1; c1 += boardOf('q' + i, 7, 'yoi', {}, 0, 0.1).length - 1; } assert.ok(c1 - c0 > 45 && c1 - c0 < 120, `${c0} → ${c1}`);
  const g = setup5(912); g.save.ch5.song = { unlocked: 1 }; LS.joinRegular(g, 'kaidan', { quiet: true }); openStream(g, 'tou:yoi', 7); const r = LS.tapEffect({ g, b: null, it: { regId: 'kaidan' } }); assert.ok(/階/.test(r.text), r.text);
});
t('掟 8 種:どれも表にあり、守ると効き、破ると消える。上へ抜けるとごほうび、下りると無し。階を出れば消える', () => {
  for (const nm of BROADCAST) {
    assert.ok(RULES5[nm], nm); const g = setup5(920); openStream(g, 'tou:yoi', 33); g._tower.rule = null; announce(g, nm, 33); assert.equal(g.dlg.choices.length, 2); g.advance(0); assert.equal(ruleOf(g), RULES5[nm].id);
    const V = g.live.V, c = g.live.coinsIn; goFloor(g, 34); assert.ok(g.live.V > V && g.live.coinsIn > c, nm + ' のごほうび'); assert.equal(g.save.ch5.rules.kept, 1); assert.ok(!g._tower.rule || g._tower.rule.floor === 34); assert.equal(g.live.vMul, g._tower.rule && ruleOf(g) === 'exp' ? 1.5 : 1);
  }
  const g = setup5(921); openStream(g, 'tou:yoi', 33); const rule = nm => { g._tower.rule = null; announce(g, nm, 33); g.advance(0); }; const L = g.live;
  rule('会心なし'); let b = fight(g); assert.ok(b.tn.ally.crit < -1); for (let i = 0; i < 60; i++) assert.equal(b.damage(b.allies[0], b.enemies[0], { pw: 100, kind: 'phys' }).crit, false); const atk0 = b.enemies[0].atk; g.battle = null; g.setMode('LIVE_FIELD');
  rule('回復 2 倍'); b = fight(g); assert.ok(b.tn.ally.heal >= 1 && b.enemies[0].atk > atk0); g.battle = null;
  rule('逃げられない'); b = fight(g); assert.equal(g.battleSubmit('yu', { cmd: 'flee' }), false, '逃げる命令が通らない'); g.battle = null;
  rule('敵が 2 倍'); const sym = { id: 'a', enemies: ['madoromi', 'oyatsu'] }; for (let i = 0; i < 2; i++) { const r = g.cur().hooks.bossBump(g, sym, L); assert.equal(r.enemies.length, 3); assert.equal(sym.enemies.length, 2, '地図の元データは書きかえない(何度入り直しても増えつづけない)'); }
  rule('眠気 2 倍'); L.sleep = 0; g.advClock(60); const z2 = L.sleep; g._tower.rule = null; L.sleep = 0; g.advClock(60); assert.ok(Math.abs(z2 - 2 * L.sleep) < 0.3, `${z2} / ${L.sleep}`);
  rule('撮れ高 2 倍'); const s0 = L.score; L.addClip('happen', 20, {}); assert.equal(L.score - s0, 40); rule('経験 1.5 倍'); assert.equal(L.vMul, 1.5);
  const zz = L.sleep; assert.ok(breakRule(g)); assert.equal(ruleOf(g), null); assert.equal(L.vMul, 1); assert.ok(L.sleep > zz); assert.equal(breakRule(g), false); const s2 = { id: 'b', enemies: ['madoromi'] }; assert.deepEqual(g.cur().hooks.bossBump(g, s2, L).enemies.slice(1), ['take']); assert.equal(g.cur().hooks.bossBump(g, s2, L), false, '怒りは 1 回だけ'); assert.equal(s2.enemies.length, 1);
  const kept = g.save.ch5.rules.kept; goFloor(g, 34); assert.equal(g.save.ch5.rules.kept, kept, '破った階はごほうびなし'); g._tower.rule = null; announce(g, '会心なし', 34); g.advance(0); goFloor(g, 33); assert.equal(g.save.ch5.rules.kept, kept, '下りたら無し');
  g._tower.rule = '会心なし'; goFloor(g, 35); assert.ok(!g._tower.rule || g._tower.rule.floor === 35, '古い途中セーブの形でも落ちない');
});
t('途中のセーブ:掟と歌枠の切りかえが残る', () => {
  const g = setup5(930); openStream(g, 'tou:yoi', 33); g._tower.rule = null; announce(g, '経験 1.5 倍', 33); g.advance(0); g.live.songOn = 1; g.save.ch5.song.unlocked = 1; g.songJudge(0); g.setMode('BREAK'); g.persist(1);
  const d = g.store.load(1); g.loadData(d.data || d); assert.equal(ruleOf(g), 'exp'); assert.ok(g.songOn()); assert.equal(g.live.song.perfect, 1); assert.equal(g.live.vMul, 1.5);
});
t('テンションの魅了:夜明け前(ダウナー)は魅了の率 +15%', () => {
  const rate = charm => { const g = live(940, false), b = fight(g); b.tn = { ally: { charm } }; b.gearFx.charm = 0; const lu = b.allies.find(a => a.id === 'luna'); let hit = 0; for (let i = 0; i < 600; i++) { lu.mp = 99; g.live.ban = 0; g.live.banStop = null; b.enemies[0].st.charm = 0; b.doSkill(lu, { skill: 'kiss', target: 0 }, 1); if (b.enemies[0].st.charm > 0) hit++; } return hit / 600; };
  const a = rate(0), c = rate(0.15); assert.ok(c - a > 0.08 && c - a < 0.22, `${a} → ${c}`);
  const g = setup5(941); openStream(g, 'tou:yoi', 5); towerSkip(g, 380 - ttNow(g)); assert.equal(fight(g).tn.ally.charm, 0.15);
  const cool = nat => { const q = live(942, false), b = fight(q); q.live.heat = 50; b.tn = { ally: {}, heatNat: nat }; orders(q, b, () => ({ cmd: 'guard' })); q.battleRun(); return q.live.heat; }; assert.equal(cool(-1) - cool(0), 1, '深夜は熱量の自然減が 1 少ない');
  const s = setup5(943); openStream(s, 'tou:yoi', 5); towerSkip(s, 130 - ttNow(s)); assert.equal(fight(s).tn.heatNat, -1);
});
console.log(`song5: ${n} tests PASS`);
