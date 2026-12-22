// 章の土台・装備・塩対応・序盤の短さ・第1章が土台の移行前と同じ結果であること
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process';
import { registerChapter, chapterIds, CHAPTERS, KIKAKU } from '../../js/chapters.js';
import { MAPS, ENEMIES, ODAI, EQUIP, ITEMS } from '../../js/registry.js';
import { MapB } from '../../js/mapkit.js';
import { SAVE_V, P, MUSIC, statsAt, statsFor, gearClipMul, levelFor } from '../../js/params.js';
import { makeAlly, Battle } from '../../js/battle.js';
import { clipChance } from '../../js/flame.js';
import { Store, migrate, newSave } from '../../js/save.js';
import { makeGame, memStorage, goAdjacent, goTo, findPath } from './bot.mjs';
const dir = path.dirname(fileURLToPath(import.meta.url));
let n = 0; const t = (name, fn) => { fn(); n++; };

// ---- 1) 第1章は、章の土台に移す前と同じ結果(自動プレイの記録が一字一句同じ) ----
t('第1章の自動プレイが記録(golden)と同じ', () => {
  const gdir = path.join(dir, 'golden'); const files = fs.readdirSync(gdir).filter(f => f.endsWith('.txt')); assert.ok(files.length >= 20);
  for (const f of files) { const m = f.match(/^([a-z]+)(\d+)\.txt$/); const r = spawnSync(process.execPath, [path.join(dir, 'autoplay.test.mjs'), m[1], m[2]], { encoding: 'utf8' });
    assert.equal(r.stdout + r.stderr, fs.readFileSync(path.join(gdir, f), 'utf8'), `${f} が変わった(意図した変更なら golden を取りなおす)`); }
});

// ---- 2) 章の登録:データを足すだけで章が増える ----
const mk2 = () => { const M = new MapB('ch2town', '第2章の町', 12, 10, 'town'); M.spawn = { x: 2, y: 2 }; M.spot({ id: 'c2.s', x: 5, y: 5, kind: 'view', name: 'テスト', mode: 'step' }); return { ch2town: M }; };
let hit = [];
const ch2 = { id: 9, name: '第2章 凸待ち配信', buildMaps: mk2, kikaku: { 'ch2town:none': { id: 'ch2town:none', dungeon: 'ch2town', name: '凸待ち', maps: ['ch2town'], start: { map: 'ch2town', x: 2, y: 2 }, boss: false, unlock: () => true } },
  enemies: { c2e: { name: 'テスト敵', hp: 10, atk: 1, mag: 0, def: 1, spd: 1, weak: {}, coins: 1, sprite: ['Monster/Slime3', 'Slime3.png'], scale: 6 } },
  odai: [{ id: 'odai.c2', cat: 'x', star: 1, text: ['t'], cond: { kind: 'forbid', match: {} }, coins: 1, weight: 1 }], items: { c2item: { name: 'c2', price: 1, hp: 1 } }, equip: { c2w: { name: 'c2w', slot: 'w', price: 1, stat: { atk: 1 } } },
  talk: { 'c2.npc': () => {} }, hooks: { streamStart: () => hit.push('start') }, bgm: (m, mode) => mode === 'field' && m === 'ch2town' ? 'C2BGM' : undefined };
t('章 2 を registerChapter するだけで 地図・企画・敵・お題・道具・装備が増える', () => {
  assert.deepEqual(chapterIds(), [1, 2, 3, 4, 5]); const n0 = ODAI.length;
  registerChapter(ch2);
  assert.deepEqual(chapterIds(), [1, 2, 3, 4, 5, 9]); assert.ok(MAPS.ch2town && ENEMIES.c2e && EQUIP.c2w && ITEMS.c2item); assert.equal(ODAI.length, n0 + 1); assert.equal(KIKAKU['ch2town:none'].ch, 9); assert.equal(ODAI.at(-1).minCh, 9);
  assert.throws(() => registerChapter(ch2), /登録済み/); assert.throws(() => registerChapter({ ...ch2, id: 10 }), /重複/);
});
t('章の解放:第1章をクリアするまで第2章の企画は並ばず、クリアで解放される', () => {
  const g = makeGame(5); g.save.flags.E02 = true; g.save.flags.E13 = true;
  assert.ok(!g.kikakuList().some(k => k.id === 'ch2town:none'), '解放前'); assert.equal(g.unlockedCh(), 1);
  g.clearChapter(1); assert.equal(g.unlockedCh(), 2); assert.deepEqual(g.save.chapters.cleared, [1]); assert.ok(g.kikakuList().some(k => k.id === 'kitsunezaka:street'), '第2章の企画が並ぶ'); assert.ok(!g.kikakuList().some(k => k.id === 'ch2town:none'), 'まだ第3章は開かない');
  g.clearChapter(2); assert.equal(g.unlockedCh(), 3); assert.ok(g.kikakuList().some(k => k.id === 'haikou:ue'), '第3章の企画が並ぶ'); assert.ok(!g.kikakuList().some(k => k.id === 'ch2town:none')); g.clearChapter(3); assert.equal(g.unlockedCh(), 4); g.save.chapters.unlocked = 9; assert.ok(g.kikakuList().some(k => k.id === 'ch2town:none'), '解放後');
  g.clearChapter(1); assert.deepEqual(g.save.chapters.cleared, [1, 2, 3], '二重に数えない');
  // セーブして読みなおしても進行は残る
  const st = memStorage(); const g2 = makeGame(6, st); g2.save.flags.E13 = true; g2.clearChapter(1); g2.persist(1); const r = new Store(st).load(1); assert.ok(r.ok); assert.equal(r.data.chapters.unlocked, 2);
});
t('古い(クリア済みの)セーブは、章が増えたら読んだときに解放される', () => { const g = makeGame(7); g.save.chapters = { unlocked: 1, cleared: [1] }; g.loadData(g.save); assert.equal(g.save.chapters.unlocked, 2); });
t('章の BGM は hook(bgm) 経由。章 2 の町では章 2 の曲、第1章の森は森の曲', () => {
  const g = makeGame(8); g.save.flags.E13 = true; g.save.chapters = { unlocked: 4, cleared: [1, 2, 3] }; g.save.ch = 1; g.live = null;
  g.save.pos.map = 'ch2town'; assert.equal(g.cur().id, 9, '居る場所の地図をつくった章が cur()'); g.mode = 'LIVE_FIELD'; assert.equal(g.bgmKey(), 'C2BGM');
  g.save.ch = 1; g.save.pos.map = 'uramori'; assert.equal(g.bgmKey(), MUSIC.forest);
  g.save.pos.map = 'mayoi_mae'; assert.equal(g.bgmKey(), MUSIC.mori2, '第2章の森の曲'); g.mode = 'OFF'; g.save.pos.map = 'kitsunezaka'; assert.equal(g.bgmKey(), MUSIC.town2, '宿場のオフの曲');
});

// ---- 3) セーブ v1 → v2 ----
t('v1 のセーブが v2 に移行して遊べる(章の進行・装備の持ち物が補われる / クリア済みは第1章クリアに)', () => {
  const o = newSave(); delete o.chapters; delete o.gear; o.v = 1; o.bossDown = true; o.party.forEach(p => delete p.equip); o.sub = 90;
  const m = migrate(JSON.parse(JSON.stringify(o))); assert.equal(m.v, SAVE_V); assert.deepEqual(m.gear, {}); assert.deepEqual(m.chapters.cleared, [1]); assert.equal(m.chapters.unlocked, 1); assert.deepEqual(m.party[0].equip, { w: null, a: null, x: null });
  const st = memStorage(); st.setItem('dousetsu:slot1', JSON.stringify(o)); const r = new Store(st).load(1); assert.ok(r.ok); const g = makeGame(1); g.loadData(r.data); assert.equal(g.save.sub, 90); assert.equal(g.unlockedCh(), 2, '章 2 が登録済みなので解放');
  const o2 = newSave(); delete o2.chapters; delete o2.gear; o2.v = 1; assert.deepEqual(migrate(o2).chapters, { unlocked: 1, cleared: [] });
  const o0 = { v: 0, name: 'ユウ', party: [], flags: {} }; assert.equal(migrate(o0).v, SAVE_V);
});

// ---- 4) 装備 ----
const give = (g, id) => { g.save.gear[id] = 1; };
t('装備:能力値に足し引きされ、HP/MP の最大も変わる(戦闘の味方の数値も同じ)', () => {
  const g = makeGame(11); const yu = g.save.party[0], L = g.lv, base = statsAt('yu', L);
  give(g, 'kibou'); give(g, 'kawa'); give(g, 'medatsu');
  assert.ok(g.equip('yu', 'w', 'kibou') && g.equip('yu', 'a', 'kawa') && g.equip('yu', 'x', 'medatsu'));
  const s = statsFor(yu, L); assert.equal(s.atk, base.atk + 2); assert.equal(s.def, base.def + 4 - 2); assert.equal(s.hp, base.hp + 10); assert.equal(s.ei, base.ei + 8);
  const a = makeAlly('yu', g.save); assert.equal(a.atk, s.atk); assert.equal(a.def, s.def); assert.equal(a.maxHp, s.hp); assert.equal(a.ei, s.ei);
  assert.ok(g.equip('yu', 'a', null)); assert.equal(statsFor(yu, L).hp, base.hp);
});
t('装備:枠ちがい・持っていない・ほかの人がつけている物はつけられない。はずして渡せる', () => {
  const g = makeGame(12); give(g, 'kibou'); assert.ok(!g.equip('yu', 'a', 'kibou'), '枠ちがい'); assert.ok(!g.equip('yu', 'w', 'tantou'), '持っていない'); assert.ok(!g.equip('yu', 'w', 'nanimo'));
  assert.ok(g.equip('yu', 'w', 'kibou')); assert.ok(!g.equip('pico', 'w', 'kibou'), 'ユウがつけている'); assert.equal(g.gearFree('kibou'), 0);
  assert.ok(g.equip('yu', 'w', null)); assert.ok(g.equip('pico', 'w', 'kibou'));
});
t('装備:HP が最大を超えたままにならない(重い鎧をはずしたとき)', () => {
  const g = makeGame(13); give(g, 'kusari'); g.equip('yu', 'a', 'kusari'); const yu = g.save.party[0]; yu.hp = statsFor(yu, g.lv).hp; const full = yu.hp; g.equip('yu', 'a', null); assert.ok(yu.hp < full); assert.equal(yu.hp, statsFor(yu, g.lv).hp);
});
t('行商人:装備が買える(1つまで・お金が足りないと買えない・炎上で値上がり・open の店には並ばない)', () => {
  const g = makeGame(14); const sv = g.save; sv.coins = 100; assert.ok(!g.buyGear('tantou'), '足りない'); assert.ok(g.buyGear('kibou')); assert.equal(sv.coins, 20); assert.ok(!g.buyGear('kibou'), '1つまで');
  sv.coins = 1000; sv.flaming = true; assert.ok(g.buyGear('fuku')); assert.equal(sv.coins, 1000 - Math.ceil(90 * P.flame.shopMul), '炎上値上げ');
  g.openShop(); const names = g.screen.rows.map(r => r.t).join('|'); assert.ok(names.includes('武器:') && names.includes('防具:') && names.includes('飾り:')); assert.ok(!names.includes('星くずの杖'), '森に着くまで並ばない');
  sv.flags.reachedForest = true; g.openShop(); assert.ok(g.screen.rows.map(r => r.t).join('|').includes('星くずの杖'));
});
t('装備:地味な外套は切り抜かれる確率を ×0.8 にする', () => {
  const g = makeGame(15); give(g, 'jimi'); assert.equal(gearClipMul(g.save), 1); g.equip('yu', 'x', 'jimi'); assert.equal(gearClipMul(g.save), 0.8);
  g.live = { kessoku: false, night: false, steps: 9, afterSpotUntil: 0 }; const cs = g.camState(); assert.equal(cs.gear, 0.8); assert.ok(Math.abs(clipChance(0.4, cs) - 0.32) < 1e-9);
});
t('装備のセーブ:往復・全装備の数値が控えめ(第1章の線)', () => {
  const st = memStorage(); const g = makeGame(16, st); give(g, 'kibou'); g.equip('yu', 'w', 'kibou'); g.persist(1); const g2 = makeGame(17); g2.loadData(new Store(st).load(1).data); assert.equal(g2.save.party[0].equip.w, 'kibou'); assert.equal(g2.save.gear.kibou, 1);
  for (const [id, e] of Object.entries(EQUIP)) { if (!['kibou', 'tantou', 'hoshizue', 'fuku', 'kawa', 'kusari', 'medatsu', 'jimi', 'omamori'].includes(id)) continue; for (const [k, v] of Object.entries(e.stat)) assert.ok(v <= (k === 'hp' ? 15 : k === 'mp' ? 8 : 8) && v >= -5, `${id}.${k}=${v} が強すぎる/弱すぎる`); /* Lv1 の攻 12・守 8・HP 40 に対し控えめ */ assert.ok(['w', 'a', 'x'].includes(e.slot)); }
  const per = { w: 0, a: 0, x: 0 }; for (const e of Object.values(EQUIP)) if (e.slot in per && e.price < 500) per[e.slot]++; assert.ok(per.w >= 3 && per.a >= 3 && per.x >= 3, '各 3 種');
});

// ---- 5) 塩対応 ----
t('塩対応:呼びかけを無視して離れると判定が走る(話しかければ走らない)。同じ種なら結果は同じ', () => {
  const run = (talk, seed) => {
    const g = makeGame(seed); g.autoDialog(); g.save.flags.E02 = true; g.save.pos = { map: 'hajimari', x: 33, y: 44, dir: 'down' }; g.startStream('hajimari:none'); g.autoDialog();
    const npc = MAPS.hajimari.npcs.find(q => q.id === 'villager1'); g.save.pos = { map: 'hajimari', x: npc.x, y: npc.y + 2, dir: 'up' }; g.live.steps = 1; g.stepCalls(g.live);
    assert.ok(g.calls.active && g.calls.active.id === 'villager1', '呼びかけた');
    if (talk) { g.save.pos.y = npc.y + 1; g.talk(npc); g.autoDialog(); }
    const ev = []; const o = g.tel.bind(g); g.tel = (ty, d) => { ev.push([ty, d]); o(ty, d); };
    g.save.pos.y = npc.y + 9; g.stepCalls(g.live); return { ev, g };
  };
  const a = run(false, 21); assert.equal(a.ev.filter(e => e[0] === 'shio').length, 1, '無視として数える'); const b = run(true, 21); assert.equal(b.ev.length, 0, '話しかけたので数えない');
  // 映ったとき:B+2 R-1 同接 +3%(映ったかは種で決まる。ぜんぶ試して、映る種では値が動く)
  let seen = false; for (let s = 1; s < 80 && !seen; s++) { const r = run(false, s); const e = r.ev.find(x => x[0] === 'shio'); if (e && e.clipped !== false && e[1].clipped) { seen = true; assert.equal(r.g.save.flame, P.ignore.B); assert.equal(r.g.save.rep, P.ignore.R); } }
  assert.ok(seen, '映る種が見つかる(確率 30%)');
  const x = run(false, 33), y = run(false, 33); assert.deepEqual(x.ev, y.ev, '決定的');
});

// ---- 6) 序盤の短さ・初戦のお題 ----
t('タイトル → 配信開始までの操作が少ない(机に行って企画会議だけ。出張所の往復なし)', () => {
  const g = makeGame(31); g.autoDialog(); assert.ok(!g.save.flags.E02); let steps = 0, dlg = 0;
  assert.ok(goAdjacent(g, 'yuhome', 4, 2, () => true)); steps = g.save.play ? 0 : 0;
  g.save.pos.dir = 'up'; g.interact(); assert.equal(g.screen.type, 'list'); g.screen.rows[0].cb();                // 企画会議 → 配信許可の通話
  assert.ok(g.dlg, '通話の会話'); g.autoDialog(); assert.equal(g.screen && g.screen.type, 'plan', '通話のあと企画会議が開く'); assert.ok(g.save.flags.E02);
  g.screen.rows[0].cb(); g.autoDialog(); assert.equal(g.mode, 'LIVE_FIELD'); void steps; void dlg;
  assert.ok(g.goal() === null, '配信が始まったら目印は消える');
});
t('目印(矢印):最初は机、外では家のドア。始めたら消える', () => { const g = makeGame(32); g.autoDialog(); assert.deepEqual(g.goal(), { map: 'yuhome', x: 4, y: 3 }); g.save.pos = { map: 'hajimari', x: 9, y: 44, dir: 'up' }; assert.deepEqual(g.goal(), { map: 'hajimari', x: 9, y: 43 }); g.save.pos = { map: 'office', x: 5, y: 5, dir: 'up' }; assert.equal(g.goal(), null); });
t('配信を始めて 7 歩以内に撮れ高スポットが 2 つ取れる', () => {
  const g = makeGame(33); g.autoDialog(); g.save.flags.E02 = true; g.startStream('hajimari:none'); g.autoDialog();
  const sp = MAPS.hajimari.spots.filter(s => ['v.cat', 'v.hill'].includes(s.id)); assert.equal(sp.length, 2);
  for (const s of sp) { const d = Math.abs(s.x - 9) + Math.abs(s.y - 44); assert.ok(d <= 8, s.id + ' 距離 ' + d); }
  const p1 = findPath(g, (m, x, y) => m === 'hajimari' && x === 12 && y === 45), p2 = findPath(g, (m, x, y) => m === 'hajimari' && x === 16 && y === 44);
  assert.ok(p1 && p2 && p1.length <= 5 && p2.length <= 8, `歩数 ${p1 && p1.length} / ${p2 && p2.length}`);
  const ob = () => { g.autoDialog(); return !g.busy(); }; assert.ok(goTo(g, 'hajimari', 12, 45, ob) && goTo(g, 'hajimari', 16, 44, ob)); g.autoDialog();
  assert.ok(g.spotsGot().includes('v.cat') && g.spotsGot().includes('v.hill'), '2 つ取れた ' + JSON.stringify(g.spotsGot()));
});
t('最初の戦闘のお題は ★1「1回ちゃんと防御して」。2 回目以降は通常の抽選', () => {
  const g = makeGame(41); g.autoDialog(); g.save.flags.E02 = true; g.startStream('hajimari:none'); g.autoDialog();
  g.startBattle({ id: 'x1', enemies: ['mugon'], x: 1, y: 1, name: 't' }); const b = g.battle; const o = b.makeOdai(g.feedCtx()); assert.equal(o.def.id, 'odai.guard'); assert.equal(o.star, 1); assert.ok(g.save.flags.odaiFirst);
  const o2 = b.makeOdai(g.feedCtx()); assert.ok(o2 && o2.def.id !== undefined);
});
t('探索お題「宝箱」:素通りで達成・開けると失敗・期限切れで失敗(戦闘開始では達成にならない)', () => {
  const g = makeGame(51); g.autoDialog(); g.save.flags.E02 = true; g.startStream('hajimari:none'); g.autoDialog();
  const M = g.M(); const chests = Object.values(MAPS.uramori.things).filter(c => c.type === 'chest'); assert.ok(chests.length >= 2, '森に宝箱が 2 つ以上');
  g.save.pos = { map: 'uramori', x: chests[0].x, y: chests[0].y + 1, dir: 'up' }; void M;
  const mkOdai = () => { g.fieldOdai = { def: { cond: { kind: 'nochest' } }, star: 1, text: 't', cond: 'nochest', need: 2, passed: new Set(), left: 150, reward: { dV: 1, coins: 1, heat: 0 } }; };
  mkOdai(); g.startBattle({ id: 'x2', enemies: ['mugon'], x: 1, y: 1, name: 't' }); assert.ok(g.fieldOdai, '戦闘が始まっても達成にならない'); g.battle = null; g.setMode('LIVE_FIELD');
  mkOdai(); g.stepLive(); assert.equal(g.fieldOdai.passed.size, 1); g.save.pos = { map: 'uramori', x: chests[1].x, y: chests[1].y + 1, dir: 'up' }; g.stepLive(); assert.equal(g.fieldOdai, null, '2 つ素通りで達成');
  mkOdai(); g.fieldOdai.left = 1; g.save.pos = { map: 'uramori', x: 3, y: 24, dir: 'up' }; const f0 = g.live.odaiFail; g.stepLive(); assert.equal(g.fieldOdai, null); assert.equal(g.live.odaiFail, f0 + 1, '期限切れで失敗');
});
t('ending 後の章の進行:showEnding で第1章がクリア済みになる', () => { const g = makeGame(61); g.autoDialog(); g.showEnding(); assert.deepEqual(g.save.chapters.cleared, [1]); assert.equal(g.mode, 'END'); assert.equal(g.screen.type, 'ending'); });
t('第1章のボスを倒したあと、ボス配信を受け直すと再戦できる(話しかけても何も起きない、をなくす)', () => {
  const g = makeGame(71); g.autoDialog(); g.save.bossDown = true; g.save.flags.E16 = true; g.save.flags.E18 = true; g.save.flags.E13 = true; (g.save.bossesDown = g.save.bossesDown || {}).doutou = true;
  g.startStream('uramori:boss'); g.autoDialog(); assert.equal(g.live.key, 'uramori:boss');
  const boss = MAPS.uramori.symbols.find(s => s.id === 'f.boss'); g.save.pos = { map: 'uramori', x: boss.x - 1, y: boss.y, dir: 'right' };
  assert.ok(g.symbolAt('uramori', boss.x, boss.y), 'ボスがいる'); g.interact();
  assert.ok(g.dlg && g.dlg.choices, '再戦するか聞かれる'); g.advance(0); g.autoDialog();
  assert.ok(g.battle && g.battle.boss, '再戦が始まる');
});
t('第1章のエンディングのあと、読み直しても第2章が開いていて、矢印がきつね坂への出口を指す', () => {
  const g = makeGame(5); g.autoDialog(); g.save.streams.count = 3; g.save.bossDown = true; g.save.flags.E18 = true;
  const raw = JSON.parse(JSON.stringify(g.save)); raw.chapters = { unlocked: 1, cleared: [] };   // 以前の不具合:クリアの記録が保存されなかった
  const h = makeGame(6); h.autoDialog(); h.loadData(raw);
  assert.deepEqual(h.save.chapters, { unlocked: 2, cleared: [1] }, '章のしめくくりの旗から直る');
  h.save.pos = { map: 'hajimari', x: 20, y: 30, dir: 'down' };
  const go = h.goal(); assert.equal(go.map, 'hajimari'); assert.equal(go.y, 49); assert.equal(go.to, 'kitsunezaka');
  assert.match(h.objective().t, /きつね坂/);
  h.save.pos = { map: 'yuhome', x: 4, y: 4, dir: 'down' }; const gy = h.goal(); assert.equal(gy.map, 'yuhome', '家の中からも出口を指す');
  h.doWarp({ to: 'kitsunezaka', tx: 23, ty: 34, dir: 'up' }); assert.ok(h.save.flags.reach2); assert.match(h.objective().t, /第2章:/);
  const e = makeGame(7); e.autoDialog(); e.save.bossDown = true; e.save.flags.E18 = true; e.showEnding();
  assert.equal(JSON.parse(e.__storage.getItem('dousetsu:slot1')).chapters.unlocked, 2, 'エンディングの時点で保存される');
});
t('どの章の宿でも企画会議が開け、着いた章の品が店に並ぶ', () => {
  for (const [m, n, town] of [['kinn', 2, 'kitsunezaka'], ['ginn', 3, 'kurogane'], ['sinn', 4, 'sunadokei'], ['yinn', 5, 'yofuke']]) {
    const g = makeGame(3); g.autoDialog(); g.save.chapters = { unlocked: n, cleared: Array.from({ length: n - 1 }, (_, i) => i + 1) };
    assert.ok(!g.isOpen(town), town + ' に着く前は並ばない'); g.save.pos = { map: m, x: 5, y: 6, dir: 'up' }; g.innMenu();
    assert.ok(g.screen.rows.some(r => /企画会議/.test(r.t)), m + ' に企画会議がある'); assert.equal(g.screen.title, MAPS[m].name); assert.ok(g.isOpen(town), town + ' の品が並ぶ');
  }
});
void levelFor; void CHAPTERS; void Battle;
console.log(`chapters: ${n} tests PASS`);
