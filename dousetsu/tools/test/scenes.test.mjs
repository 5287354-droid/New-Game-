// 締めの会話(精算のあと・加入・章のクリア)を、1 枚進めるごとに読み直す。どこで閉じても、閉じなかったときと同じ記録になること。
// 対象は登録表(CHAPTERS / KIKAKU / SCENES)から作る。新しい章は scenes: [...] を書けば、ここに足さなくても試される。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeGame, memStorage, goAdjacent, fightBattle } from './bot.mjs';
import { setup5, openStream } from './ch5bot.mjs';
import { Store } from '../../js/save.js';
import { MAPS } from '../../js/maps.js';
import { KIKAKU, CHAPTERS, chapterIds, chapterOf, hook } from '../../js/chapters.js';
import { SCENES, ENEMIES } from '../../js/registry.js';
import { CREW_EQUIP } from '../../js/data/crew.js';
import { SPONSORS } from '../../js/data/devices.js';
import { joinCrew, member } from '../../js/crew.js';
import { ensureCh3 } from '../../js/data/ch3/ensure.js';
import { ensureCh4 } from '../../js/data/ch4/ensure.js';
import { ensureCh5 } from '../../js/data/ch5/ensure.js';
import { goFloor } from '../../js/data/ch5/flow.js';
let n = 0; const t = (name, f) => { try { f(); n++; } catch (e) { e.message = name + ': ' + e.message; throw e; } };

// ---------- 道具 ----------
const copyStorage = st => { const s = memStorage(); for (const [k, v] of st._m) s.setItem(k, v); return s; };
// いま端末に残っている記録だけで、アプリを開きなおす
function reload(g) { const st = copyStorage(g.__storage), h = makeGame(9, st), r = new Store(copyStorage(g.__storage)).load(1); assert.ok(r.ok, '読める'); h.__storage = st; h.dlg = null; h.loadData(r.data); return h; }
// 人がするように 1 つ進める。会話・精算・エンディング・暗転の画面だけを相手にする。進める物が無ければ false
function step(g) {
  if (g.dlg) { g.advance(0); return true; }
  if (g.mode === 'SETTLE') { g.finishSettle(); return true; }
  if (g.mode === 'END') { g.setMode('OFF'); g.setScreen(null); g.afterEnding(); return true; }
  if (g.screen && g.screen.neochi) { g.closeScreen(); return true; }
  return false;
}
const toEnd = g => { let i = 0; while (step(g)) assert.ok(i++ < 400, '会話が終わらない'); return g; };
const VOLATILE = ['savedAt', 'rngState', 'play', 'live', 'stream', 'settle', 'state', 'v'];
const snap = g => { const o = JSON.parse(JSON.stringify(g.save)); for (const k of VOLATILE) delete o[k]; o.party.sort((a, b) => a.id < b.id ? -1 : 1); const sort = x => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sort(x[k])])) : x); return sort(o); };
// 章 c に着いて遊んでいる記録(前の章までの締めは済み)
function at(c, seed) {
  const g = makeGame(seed); g.autoDialog(); const sv = g.save;
  Object.assign(sv.flags, { E02: true, E03: true, E12: true, odaiFirst: true, tutBattle: true, reachedForest: true });
  sv.bossesDown = {};
  for (const s of SCENES) if (s.ch < c && s.need) sv.flags[s.id] = true;
  for (let i = 1; i < c; i++) sv.flags['reach' + (i + 1)] = true;
  if (c > 1) { sv.bossDown = true; sv.bossesDown.doutou = true; delete sv.flags.reach2; if (c > 2) sv.flags.reach2 = true; }
  sv.chapters = { unlocked: c, cleared: Array.from({ length: c - 1 }, (_, i) => i + 1) }; sv.streams.count = c * 3; sv.sub = 100 * c * c;
  sv.flags.E13 = c > 1; if (c >= 5) sv.ch5 = { best: 90, relay: 90 };
  if (c > 1) { joinCrew(g, 'chip', { quiet: true }); sv.flags['crew.chip'] = true; } if (c > 2) for (const id of ['mira', 'luna']) joinCrew(g, id, { quiet: true }); if (c > 4) joinCrew(g, 'gard', { quiet: true });
  sv.gear = {}; ensureCh3(sv); ensureCh4(sv); ensureCh5(sv); g.syncChapters(); g.syncFloor(); g.healAll(); return g;
}
// need が見ている旗・ボスを調べて、「この会話がまだの状態」を作る(どの旗かを、ここに書かずに済むように)
function makeDue(g, s) {
  const sv = g.save; const hit = () => s.need(sv, () => true);
  for (let i = 0; i < 8 && !hit(); i++) {
    const seen = []; const spy = (o, name) => new Proxy(o || {}, { get: (x, k) => { if (typeof k === 'string' && !x[k]) seen.push([name, k]); return x[k]; } });
    s.need({ ...sv, flags: spy(sv.flags, 'flags'), bossesDown: spy(sv.bossesDown, 'bossesDown'), get bossDown() { if (!sv.bossDown) seen.push(['', 'bossDown']); return sv.bossDown; } }, () => true);
    const [name, k] = seen.at(-1) || []; if (!k) break; if (name) (sv[name] || (sv[name] = {}))[k] = true; else sv[k] = true;
  }
  return !!hit();
}
// 企画 key の配信を閉じて精算の画面にする(まだの締めをぜんぶ「出すべき状態」にして)
function closed(c, key, seed, lvup, list = SCENES) {
  const g = at(c, seed); g.startStream(key); toEnd(g); if (g.screen) g.closeScreen();
  for (const s of list) if (s.ch === c && s.need) makeDue(g, s);
  if (lvup) g.live.score += 60000;
  g.doSettle('thanks', 'close'); assert.equal(g.mode, 'SETTLE'); return g;
}

// ---------- 1) 全章:1 枚ごとの読み直し ----------
const keysOfCh = c => Object.values(KIKAKU).filter(k => k.ch === c).map(k => k.id);
const played = new Set(); let cards = 0, branches = 0;
const walkCards = (c, key, lvup, list) => t(`第${c}章 ${key} の締めを 1 枚ごとに読み直す${lvup ? '(Lv が上がる)' : ''}`, () => {
  const seed = 100 + c * 7, ref = closed(c, key, seed, lvup, list); assert.equal(ref.settleRes.lv1 > ref.settleRes.lv0, lvup, 'Lv');
  toEnd(ref); const want = snap(ref);
  for (const s of SCENES) if (s.ch === c && ref.save.flags[s.id]) played.add(s.id);
  assert.deepEqual(ref.save.todo, [], '締めが残らない');
  const g = closed(c, key, seed, lvup, list); let i = 0;
  do {
    const h = reload(g); if (g.mode === 'SETTLE') { assert.equal(h.mode, 'SETTLE', '精算の画面から続く'); assert.equal(h.settleRes.dS, g.settleRes.dS); }
    toEnd(h); branches++;
    assert.deepEqual(snap(h), want, `${i} 枚目(${g.dlg ? g.dlg.lines[g.dlg.i].t.slice(0, 24) : g.mode})で閉じたとき`);
    const h2 = reload(h); toEnd(h2); assert.deepEqual(snap(h2), want, `${i} 枚目:もう一度読み直しても二重に付かない`);
    i++; assert.ok(i < 200);
  } while (step(g));
  cards += i; assert.deepEqual(snap(g), want);
});
for (const c of chapterIds()) for (const key of keysOfCh(c)) for (const lvup of [false, true]) walkCards(c, key, lvup, SCENES);   // その章の締めが、ぜんぶたまっているとき
for (const s of SCENES) if (s.need) for (const key of keysOfCh(s.ch)) walkCards(s.ch, key, false, [s]);                            // その締め 1 本だけのとき
t('登録ずみの締めは、どれも上のテストで一度は出た', () => { const miss = SCENES.filter(s => s.need && !played.has(s.id)).map(s => s.id); assert.deepEqual(miss, []); });
t('どの章にも「クリアになる締め」がある', () => { for (const c of chapterIds()) assert.ok(SCENES.some(s => s.ch === c && s.clears === c), '第' + c + '章'); });
t('章の settled は会話を開かない(開くと、保存と会話の順が入れかわって進行が消える)', () => {
  for (const c of chapterIds()) for (const key of keysOfCh(c)) { const g = closed(c, key, 5, false); const res = g.settleRes; g.live = null; g.dlg = null; hook(CHAPTERS[c], 'settled', g, res); assert.equal(g.dlg, null, key); }
});

// ---------- 2) 旧版で壊れた記録:読むだけで直る ----------
const loadRaw = g => { g.setMode('OFF'); g.live = null; g.dlg = null; g.setScreen(null); assert.ok(g.persist(1)); const h = reload(g); return h; };
t('終章の旗だけあってクリアが無い記録は、読むだけでクリアになる(定番マイクも)。会話の途中で切れていた章は、会話ももう一度出る', () => {
  for (const s of SCENES.filter(x => x.clears)) {
    const g = at(s.ch, 40 + s.ch); makeDue(g, s); g.save.flags[s.id] = true; if (s.clears === 1) delete g.save.devices.mic;
    const h = loadRaw(g); assert.ok(h.save.chapters.cleared.includes(s.clears), s.id + ' cleared'); assert.ok(h.save.devices.mic, 'マイク'); if (chapterOf(s.clears + 1)) assert.ok(h.save.chapters.unlocked > s.clears);
    if (s.headFlag) { assert.equal(h.sceneOn && h.sceneOn.id, s.id, '会話がもう一度出る'); const z = reload(h); assert.equal(z.sceneOn && z.sceneOn.id, s.id, '途中で閉じても、また出る'); }
    toEnd(h); assert.ok(h.save.flags[s.id]); const k = reload(h); assert.equal(k.sceneOn, null, '二度は出ない');
  }
});
t('E57 だけ残った記録(ガルドが来ない)は、読むと E58 が出て加入する', () => { const g = at(4, 51); g.save.flags.E57 = true; const h = loadRaw(g); toEnd(h); assert.ok(h.save.flags.E58 && member(h.save, 'gard')); assert.ok(member(reload(h).save, 'gard')); });
t('E63 だけ残った記録は E64、E27 だけ残った記録は E29 → ルナの加入', () => {
  const g = at(4, 52); Object.assign(g.save.flags, { E57: true, E58: true, E63: true }); joinCrew(g, 'gard', { quiet: true }); const p0 = g.save.pair['gard+yu'] || 0; const h = loadRaw(g); toEnd(h); assert.ok(h.save.flags.E64); assert.equal(h.save.pair['gard+yu'], p0 + 10);
  const a = at(2, 53); a.save.flags.E19 = true; a.save.flags.E27 = true; a.save.pos = { map: 'kinn', x: 5, y: 6, dir: 'up' }; const b = loadRaw(a); toEnd(b); assert.ok(b.save.flags.E29 && member(b.save, 'luna'));
});

// ---------- 3) 保存 ----------
t('配信中の保存は、小屋のセーブも配信前の保存も消さない', () => {
  const g = at(2, 60); g._board = 'normal'; g.startStream('mayoi:mid'); toEnd(g); g.enterBreak(MAPS.mayoi_mae.safehouses[0]); assert.ok(g.persist(1)); const raw = g.__storage.getItem('dousetsu:slot1');
  g.resumeLive(); toEnd(g); assert.equal(g.persist(1), false); g.autosave(); assert.equal(g.__storage.getItem('dousetsu:slot1'), raw); assert.equal(reload(g).mode, 'BREAK');
});
t('保存に失敗したら「セーブした」と言わない', () => {
  const g = at(2, 61), got = []; g.onEvent = (k, d) => { if (k === 'toast') got.push(d); }; g.__storage.setItem = () => { throw new Error('QuotaExceeded'); };
  g.innMenu(); g.screen.rows.find(r => r.t === 'セーブする').cb(); assert.ok(got.some(x => /できなかった/.test(x))); assert.ok(!got.includes('セーブした'));
  const N = got.length; g.autosave(); g.autosave(); assert.ok(got.length <= N + 1, '自動保存の失敗は 1 回だけ知らせる');
  assert.ok(!/persist\(1\)[^\n]*セーブした/.test(fs.readFileSync(new URL('../../js/ui.js', import.meta.url), 'utf8')), 'ui.js も saveNow を使う');
});
t('自動保存:町の移動・買い物・道具・装備・善行・会話の結果が、手でセーブしなくても残る', () => {
  const g = at(3, 62), sv = g.save; sv.coins = 5000; sv.flags.E35 = true; sv.pos = { map: 'kitsunezaka', x: 5, y: 5, dir: 'up' };
  g.doWarp({ to: 'kinn', tx: 5, ty: 6, dir: 'up' }); toEnd(g); assert.equal(reload(g).save.pos.map, 'kinn');
  assert.ok(g.buyGear('kawa')); assert.ok(reload(g).save.gear.kawa); g.equip('yu', 'a', 'kawa'); assert.equal(reload(g).save.party.find(p => p.id === 'yu').equip.a, 'kawa');
  g.openShop(); const i0 = JSON.stringify(sv.items); g.screen.rows.find(r => /持っている/.test(r.s) && r.ok).cb(); assert.notEqual(JSON.stringify(sv.items), i0); assert.deepEqual(reload(g).save.items, sv.items); g.closeScreen();
  sv.quests.kmill = 'taken'; sv.quests.kparts = 3; g.talk({ id: 'k.miller' }); assert.notEqual(reload(g).save.quests.kmill, 'done', '会話の途中では書かない'); toEnd(g); assert.equal(reload(g).save.quests.kmill, 'done');
  g.rest(); toEnd(g); assert.deepEqual(reload(g).save.bond, sv.bond);
});
t('宿の人・灯り守りの会話の途中で閉じても、常連・旗が片方だけ残ることはない', () => {
  const g = at(3, 63); g.save.pos = { map: 'ginn', x: 5, y: 6, dir: 'up' }; g.persist(1); g.talk({ id: 'ginn.keeper' }); g.advance(0); g.autosave(); let h = reload(g); assert.ok(!h.save.flags.E36); toEnd(g); h = reload(g); assert.ok(h.save.flags.E36 && h.save.regulars.kakomon);
});

// ---------- 4) ボス ----------
const symOf = (m, id) => MAPS[m].symbols.find(s => s.id === id);
t('倒したボスの企画を戦わずに閉じても「勝ち」にならない。倒せば勝ち', () => {
  for (const k of Object.values(KIKAKU).filter(x => x.boss)) {
    const g = at(k.ch, 70 + k.ch); (g.save.bossesDown = g.save.bossesDown || {})[k.bossId || 'doutou'] = true; if (!k.bossId) g.save.bossDown = true;
    g.startStream(k.id); toEnd(g); if (g.screen) g.closeScreen(); assert.equal(g.bossWon(k.id), false, k.id); g.live.bossBeat = k.bossId || 'doutou'; assert.equal(g.bossWon(k.id), true, k.id);
  }
});
t('ボス・中ボスは、倒したあとに受け直しても居て、再戦するか聞く', () => {
  for (const [key, map, id, bid] of [['uramori:boss', 'uramori', 'f.boss', 'doutou'], ['mayoi:mid', 'mayoi_mae', 'm.boss', 'tanuki_m'], ['mayoi:boss', 'mayoi_oku', 'o.boss', 'tanuki_b'], ['haikou:shita', 'haikou_shita', 'd.boss', 'utsuranai'], ['iseki:ue', 'iseki_ue', 'ue.boss', 'monban'], ['iseki:oku', 'iseki_oku', 'ok.boss', 'orochi']]) {
    const g = at(KIKAKU[key].ch, 75), sv = g.save; sv.bossDown = true; sv.flags.E27 = true; sv.flags.E62 = true; sv.bossesDown[bid] = true; g.startStream(key); toEnd(g); const s = symOf(map, id); sv.pos = { map, x: s.x, y: s.y + 1, dir: 'up' };
    const a = g.symbolAt(map, s.x, s.y); assert.ok(a, id + ' が居る'); g.bump(a); assert.ok(g.dlg && g.dlg.choices, id + ' 再戦を聞く'); toEnd(g); assert.ok(g.battle, id + ' 戦える');
  }
  const g = at(2, 76); g.save.flags.E27 = true; g.startStream('mayoi:boss'); toEnd(g); assert.equal(g.symbolAt('mayoi_mae', 29, 3), null, 'ほかの企画では、大狸が道をふさがない');
});
t('宵闇のルナに負けても、出演の並びが戻る。勝ったあとに舞台を調べても、また戦いにならない', () => {
  for (const luna of [true, false]) for (const win of [true, false]) {
    const g = setup5(80, { luna, on: ['mira', 'pico'] }), sv = g.save, cast = () => sv.party.filter(p => p.on).map(p => p.id).sort().join(), c0 = cast(); openStream(g, 'tou:shinya', 50); sv.pos = { map: 'tou_50', x: 31, y: 8, dir: 'up' }; g.interact(); toEnd(g);
    const b = g.battle; assert.ok(b); assert.ok(b.allies.some(a => a.id === 'luna')); if (win) for (const e of b.enemies) { e.alive = false; e.hp = 0; } b.finalize(win ? 'win' : 'lose'); g.endBattle([]); toEnd(g); assert.equal(cast(), c0, `luna=${luna} win=${win}`);
    if (win) { g.interact(); toEnd(g); assert.equal(g.battle, null); }
  }
});
t('塔:朝に敵が入れかわっても、次の配信の夜には、もとの敵に戻る', () => {
  let tried = 0; for (const f of [25, 50, 75]) { const m = 'tou_' + f, s = MAPS[m].symbols.find(q => q.enemies.some(e => ENEMIES[e].night && !ENEMIES[e].mid && !ENEMIES[e].boss)); if (!s) continue; tried++;
    const e0 = s.enemies.join(), g = setup5(81); openStream(g, 'tou:yoi', f); g._tower.clk.bonus = 500; g.advClock(1); g.bump(g.symbolAt(m, s.x, s.y)); assert.ok(g.battle); assert.notEqual(g.battle.enemies.map(e => e.id).join(), e0, '朝は入れかわる'); assert.equal(symOf(m, s.id).enemies.join(), e0, m); }
  assert.ok(tried, '夜の敵がいる階を試した');
});
t('第5章のボス戦の始まりの会話と、締めの最初の台詞が出る', () => { const g = at(5, 82); makeDue(g, SCENES.find(s => s.id === 'E88')); for (const f of ['E77', 'E82']) g.save.flags[f] = true; const h = loadRaw(g); assert.match(h.dlg.lines[0].t, /終わって/); h.advance(); assert.ok(h.dlg.choices && h.dlg.choices.length === 3); });

// ---------- 5) 道具・装備・行き先 ----------
t('夜景の地図:配信中の塔のどの階でも使えて、1 個だけ減る', () => { const g = setup5(41), sv = g.save; openStream(g, 'tou:yoi', 3); for (const f of [3, 10, 25, 50, 75]) { goFloor(g, f); toEnd(g); sv.items.yakeimap = 2; assert.equal(g.useItemField('yakeimap', 'yu'), true, f + 'F'); assert.equal(sv.items.yakeimap, 1); assert.match(g.dlg.lines[0].t, /宝が \d+ か所/); toEnd(g); } });
t('旗で手に入る仲間専用装備には、旗を立てる所がある', () => {
  const src = []; const walk = d => { for (const f of fs.readdirSync(d)) { const p = d + '/' + f; fs.statSync(p).isDirectory() ? walk(p) : src.push(fs.readFileSync(p, 'utf8')); } }; walk(new URL('../../js', import.meta.url).pathname); const all = src.join('\n');
  for (const e of Object.values(CREW_EQUIP)) if (e.grant.kind === 'flag') { const f = e.grant.flag; assert.ok(Object.values(SPONSORS).some(s => s.flag === f) || all.includes(`flags['${f}'] = true`) || all.includes(`loot: { flag: '${f}' }`), f); }
});
t('砂除けの陣羽織:宝物庫の宝箱から。扉のレバーを倒して、本当に歩いて取れる。読み直しても残る', () => {
  const g = at(4, 83); g.save.flags.E57 = true; joinCrew(g, 'gard', { quiet: true }); g.startStream('iseki:ue'); toEnd(g); g._race.gates.treasure = 1; const c = Object.values(MAPS.iseki_ue.things).find(x => x.id === 'ue.haori');
  let i = 0; const busy = () => { if (g.battle) fightBattle(g, { style: 'good', maxRounds: 80 }); toEnd(g); if (g.screen && g.screen.onYield) g.screen.onYield(); else if (g.screen) g.closeScreen(); g.healAll(); return i++ < 400 && g.mode === 'LIVE_FIELD'; };
  assert.ok(goAdjacent(g, 'iseki_ue', c.x, c.y, busy, () => true), '宝箱の前まで行ける'); g.interact(); toEnd(g); assert.equal(g.save.gear.gard_haori, 1); assert.ok(g.equip('gard', 'a', 'gard_haori'));
});
t('いまの目標:第2章は凸待ちの練習から。宿の中からも、矢印をたどれば着く', () => {
  for (const m of ['kinn', 'koffice', 'inn']) { const g = at(2, 84); g.save.flags.E20arr = g.save.flags.reach2 = g.save.flags.E19 = true; g.save.pos = { map: m, x: 5, y: 6, dir: 'up' }; assert.match(g.objective().t, /練習/);
    let q, k = 0; while ((q = g.goal()) && q.map !== 'kitsunezaka' && k++ < 8) { assert.equal(q.map, g.save.pos.map); assert.ok(goAdjacent(g, q.map, q.x, q.y, () => { toEnd(g); return !g.busy(); })); g.walk(g.save.pos.dir); toEnd(g); }
    assert.deepEqual(g.goal(), { map: 'kitsunezaka', x: 38, y: 8 }, m); assert.ok(goAdjacent(g, 'kitsunezaka', 38, 8, () => { toEnd(g); return !g.busy(); })); g.interact(); assert.ok(g.dlg, '切り株を調べられる'); }
});
t('いまの目標が名指しする企画は、そのとき企画会議に並んでいる', () => {
  for (const c of chapterIds()) for (const s of [null, ...SCENES.filter(x => x.ch === c && x.need)]) { const g = at(c, 85); g.save.flags.E19 = true; if (c === 1) g.save.streams.count = 0; if (s) { makeDue(g, s); g.save.flags[s.id] = true; } const m = /「([^」]+)」を選ぶ/.exec((g.objective() || {}).s || ''); if (!m) continue; if (c === 1) g.save.flags.E13 = true; assert.ok(g.kikakuList().some(k => k.name.startsWith(m[1])), `第${c}章 ${s && s.id}「${m[1]}」`); }
});
t('どの章の宿でも、企画会議が開ける', () => { for (const c of chapterIds()) { const h = hook(CHAPTERS[c], 'home', {}); if (h.map === 'inn') continue; const g = at(c, 86); g.save.pos = { ...h }; g.innMenu(); assert.ok(g.screen.rows.some(r => /企画会議/.test(r.t)), h.map); } });

console.log(`scenes: ${n} tests PASS(締め ${SCENES.length} 本・${cards} 枚 → 読み直し ${branches} 回)`);
