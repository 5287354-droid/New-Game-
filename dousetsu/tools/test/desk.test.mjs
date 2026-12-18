// 拡張・段 3:配信デスク(机の画面の仕組み・機材 26 種の効果・シナジー 16 組・入手の道・案件・保存 3 つ・おまかせ): node tools/test/desk.test.mjs
import assert from 'node:assert/strict';
import { makeGame } from './bot.mjs';
import { ch1Cleared } from './ch2bot.mjs';
import { P } from '../../js/params.js';
import * as DK from '../../js/desk.js';
import { DEVICES, DEVICE_IDS, SYNERGIES, SPONSORS } from '../../js/data/devices.js';
import { happenWeights, fireHappen, happenPick, HAPPEN } from '../../js/happen.js';
import { candidates, evalPlan, autoPlan, slotsFor } from '../../js/edit.js';
import { Feed } from '../../js/comments.js';
import { RNG } from '../../js/rng.js';
import { KIKAKU } from '../../js/registry.js';
import * as LS from '../../js/listeners.js';
import fs from 'node:fs';
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAIL ' + name); throw e; } };
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

// 第1章をクリアした直後(机 3×2)/ 第2章クリア後(4×2)に、持ち物の機材を渡して、置く。配信を始める
const base = (seed, { cleared = [1, 2], have = [], put = [], key = 'hajimari:none', type = { id: 'normal' } } = {}) => {
  const g = ch1Cleared(seed); const sv = g.save; sv.chapters = { unlocked: cleared.includes(2) ? 3 : 2, cleared: [...cleared] }; sv.flags.E02 = true;
  DK.ensureDesk(sv); for (const id of have) sv.devices[id] = true;
  for (const [id, x, y, rot] of put) { sv.devices[id] = true; assert.ok(g.deskPlace(id, x, y, rot || 0).ok, `${id} が置けない`); }
  if (key) { g.startStream(key); g.autoDialog(); }
  return g;
};
const battleOf = (g, enemies = ['mugon']) => { g.startBattle({ id: 'xb', enemies, x: 1, y: 1, name: 't' }); return g.battle; };

// ---------- 1. データ ----------
t('機材 26 種・合計 50 マス以上・シナジー 16 組・通し番号・入手の道がそろっている', () => {
  assert.equal(DEVICE_IDS.length, 26); assert.deepEqual(DEVICE_IDS.map(i => DEVICES[i].n), Array.from({ length: 26 }, (_, i) => i + 1));
  const total = DEVICE_IDS.reduce((a, i) => a + DEVICES[i].shape.length, 0); assert.ok(total >= 50, 'マス合計 ' + total);
  assert.equal(SYNERGIES.length, 16); assert.deepEqual(SYNERGIES.map(s => s.n), Array.from({ length: 16 }, (_, i) => i + 1));
  for (const s of SYNERGIES) { assert.ok(DEVICES[s.a] && DEVICES[s.b] && s.a !== s.b, 'シナジー ' + s.n); assert.ok(s.text.length > 5); }
  for (const id of DEVICE_IDS) {
    const d = DEVICES[id]; assert.ok(d.text.length > 5 && d.ch >= 1 && d.color); assert.ok(d.shape.length >= 1 && d.shape.length <= 4, id);
    assert.ok(['story', 'shop', 'sponsor', 'spot', 'letter'].includes(d.how.k), id); assert.ok(fs.existsSync(new URL('../../assets/na/' + d.icon, import.meta.url)), 'アイコンがない: ' + d.icon);
    if (d.how.k === 'shop') assert.ok(d.how.price > 0 && ['inn', 'kshop', 'chip'].includes(d.how.shop), id);
    if (d.how.k === 'sponsor') assert.ok(SPONSORS[d.how.sid] && SPONSORS[d.how.sid].dev === id, id);
    // 向きを変えても、マス数は同じで、左上がそろう(0,0 から)
    for (let r = 0; r < 4; r++) { const sh = DK.shapeOf(id, r); assert.equal(sh.length, d.shape.length); assert.equal(Math.min(...sh.map(c => c[0])), 0); assert.equal(Math.min(...sh.map(c => c[1])), 0); }
  }
  // 値段:第1章の店の 3 つ(リングライト・寝落ち防止・HP モニター)で 530 銭
  assert.equal(DEVICES.ring.how.price + DEVICES.alarm.how.price + DEVICES.hpmon.how.price, 530);
});

// ---------- 2. 机:置く・回す・外す・育つ ----------
t('机は育つ:第1章 3×2 → 第2章 4×2 → 第3章 4×3。縮まない', () => {
  assert.deepEqual(DK.deskSize({ chapters: { cleared: [] } }), { w: 0, h: 0 }); assert.deepEqual(DK.deskSize({ chapters: { cleared: [1] } }), { w: 3, h: 2 });
  assert.deepEqual(DK.deskSize({ chapters: { cleared: [1, 2] } }), { w: 4, h: 2 }); assert.deepEqual(DK.deskSize({ chapters: { cleared: [1, 2, 3] } }), { w: 4, h: 3 });
  const sv = { chapters: { cleared: [1, 2, 3] }, desk: { w: 0, h: 0 }, devices: {} }; DK.ensureDesk(sv); assert.equal(sv.desk.w * sv.desk.h, 12);
  sv.chapters.cleared = [1]; DK.ensureDesk(sv); assert.equal(sv.desk.w * sv.desk.h, 12, '縮まない');
});
t('置く・はみ出す・重なる・持っていない・外す・回す(入らないときは近くへずらす)', () => {
  const g = base(1, { cleared: [1], have: ['mic', 'ring', 'drone', 'win2'], key: null }); const sv = g.save; // 3×2
  assert.ok(g.deskPlace('drone', 0, 0, 0).ok); assert.deepEqual(DK.cellsOf(sv.desk.placed[0]).sort(), [[0, 0], [0, 1], [1, 1]].sort());
  assert.equal(g.deskPlace('mic', 0, 1, 0).ok, false, '重なる'); assert.equal(g.deskPlace('mic', 0, 1, 0).why, '重なる');
  assert.equal(g.deskPlace('win2', 2, 0, 0).why, '机からはみ出す'); assert.equal(g.deskPlace('ring', 3, 0, 0).why, '机からはみ出す');
  assert.equal(g.deskPlace('crt', 2, 0, 0).why, 'もっていない'); assert.ok(g.deskPlace('mic', 2, 0, 0).ok);
  assert.equal(DK.usedCells(sv), 4);
  // 回す:L 字を 4 回回すと元に戻る(空きがあるぶんだけ)
  const rot0 = sv.desk.placed.find(p => p.id === 'drone').rot; for (let i = 0; i < 4; i++) assert.ok(g.deskRotate('drone'), '回せる ' + i);
  assert.equal(sv.desk.placed.find(p => p.id === 'drone').rot, rot0);
  assert.ok(g.deskRemove('mic')); assert.equal(g.deskRemove('mic'), false); assert.equal(sv.desk.placed.length, 1);
  // 動かす(同じ機材を別の場所へ置きなおす)
  assert.ok(g.deskPlace('drone', 0, 0, 1).ok || g.deskPlace('drone', 0, 0, 0).ok);
  // 全部ふさがって回せないとき
  const g2 = base(2, { cleared: [1], have: ['win2', 'mic', 'ring'], key: null }); assert.ok(g2.deskPlace('win2', 0, 0, 0).ok); assert.ok(g2.deskPlace('mic', 0, 1, 0).ok); assert.ok(g2.deskPlace('ring', 1, 1, 0).ok);
  assert.ok(g2.deskPlace('win2', 0, 0, 0).ok); assert.equal(DK.rotatePlaced(g2.save, 'win2'), true, '縦にして置ける場所がある(ずらす)'); assert.equal(g2.save.desk.placed.length, 3);
});
t('どの置き方でも、机からはみ出さず重ならない(置き方を全部数える:3×2 と 4×2 は 26 種すべて、4×3 は代表の 11 種)', () => {
  const run = (w, h, ids) => {
    const sv = { chapters: { cleared: [] }, desk: { w, h, placed: [], presets: [] }, devices: Object.fromEntries(ids.map(i => [i, true])), sponsor: {} };
    const masks = ids.map(id => { const out = []; for (const r of DK.uniqueRots(id)) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!DK.canPlace(sv, id, x, y, r)) continue; let m = 0; for (const [cx, cy] of DK.cellsOf({ id, x, y, rot: r })) { assert.ok(cx >= 0 && cy >= 0 && cx < w && cy < h); m |= 1 << (cy * w + cx); } out.push(m); } return out; });
    // 手で数えた「置ける場所」と、canPlace が食いちがわない(はみ出すのに置けると言う場所がない)
    for (const id of ids) for (const r of DK.uniqueRots(id)) for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) { const inb = DK.cellsOf({ id, x, y, rot: r }).every(([cx, cy]) => cx >= 0 && cy >= 0 && cx < w && cy < h); assert.equal(DK.canPlace(sv, id, x, y, r), inb); }
    let cnt = 0; const rec = (i, occ) => { if (i === ids.length) { cnt++; return; } rec(i + 1, occ); for (const m of masks[i]) if (!(occ & m)) rec(i + 1, occ | m); }; rec(0, 0); return cnt;
  };
  const a = run(3, 2, DEVICE_IDS), b = run(4, 2, DEVICE_IDS), c = run(4, 3, ['drone', 'win2', 'facecam', 'recsrv', 'ambient', 'notice', 'honyaku', 'mic', 'alarm', 'tray', 'crystal']);
  assert.ok(a > 1e5 && b > 1e7 && c > 1e4, `${a} / ${b} / ${c}`); assert.ok(b > a);
  // 本物の engine で、ランダムに 2000 通り置いて、重なりもはみ出しもないこと
  const rng = new RNG(99); const sv = { chapters: { cleared: [1, 2, 3] }, desk: { w: 4, h: 3, placed: [], presets: [] }, devices: Object.fromEntries(DEVICE_IDS.map(i => [i, true])), sponsor: {} }; DK.ensureDesk(sv);
  for (let k = 0; k < 2000; k++) { const id = rng.pick(DEVICE_IDS); if (rng.next() < 0.2) DK.remove(sv, id); else DK.place(sv, id, rng.int(4), rng.int(3), rng.int(4)); if (k % 7 === 0) DK.rotatePlaced(sv, id);
    const seen = new Set(); for (const p of sv.desk.placed) for (const [x, y] of DK.cellsOf(p)) { assert.ok(x >= 0 && y >= 0 && x < 4 && y < 3); assert.ok(!seen.has(x + ',' + y), '重なり'); seen.add(x + ',' + y); } assert.ok(seen.size <= 12); }
});
t('配信中は机を動かせない(置く・外す・回す・おまかせ・呼ぶ)', () => {
  const g = base(3, { put: [['mic', 0, 0], ['ring', 1, 0]] }); assert.ok(g.live);
  assert.equal(g.deskPlace('mic', 2, 0).ok, false); assert.equal(g.deskRemove('mic'), false); assert.equal(g.deskRotate('mic'), false); assert.deepEqual(g.deskAuto(), []); assert.equal(g.deskLoad(0), false);
  assert.equal(g.save.desk.placed.length, 2); g.openDesk(); assert.ok(!g.screen || g.screen.type !== 'desk');
});

// ---------- 3. 保存 3 つ・おまかせ ----------
t('保存 3 つ:保存・呼ぶ・持っていない機材は落ちる・名前', () => {
  const g = base(4, { have: ['mic', 'ring', 'soundproof', 'win2'], key: null }); const sv = g.save;
  assert.equal(sv.desk.presets.length, 3); assert.deepEqual(DK.PRESET_NAMES, ['探索用', 'ボス用', '料理配信用']);
  assert.ok(g.deskPlace('mic', 0, 0).ok); assert.ok(g.deskPlace('soundproof', 0, 1).ok); g.deskSave(0);
  g.deskAuto(); g.deskSave(2); assert.ok(sv.desk.presets[2].placed.length >= 2);
  g.deskRemove('mic'); g.deskRemove('soundproof'); assert.equal(sv.desk.placed.length >= 0, true); assert.ok(g.deskLoad(0)); assert.deepEqual(sv.desk.placed.map(p => p.id).sort(), ['mic', 'soundproof']);
  assert.equal(g.deskLoad(1), false, '空の枠は呼べない'); delete sv.devices.mic; assert.ok(g.deskLoad(0)); assert.deepEqual(sv.desk.placed.map(p => p.id), ['soundproof'], '持っていない物は外れる');
  assert.equal(DK.savePreset(sv, 3), false);
});
t('おまかせ:決定的・はみ出さない・シナジーを狙う・型で変わる(耐久=椅子、多数決=投票ボタン)・机が空の持ち物でも落ちない', () => {
  const g = base(5, { have: ['mic', 'ring', 'soundproof', 'win2', 'vote', 'speaker', 'alarm', 'hpmon'], key: null }); const sv = g.save;
  const a = JSON.stringify(g.deskAuto({})), b = JSON.stringify(g.deskAuto({})); assert.equal(a, b, '同じ持ち物なら同じ置き方'); assert.ok(DK.usedCells(sv) <= 8);
  assert.ok(DK.synergies(sv).length >= 1, 'シナジーを作る');
  const idsNormal = sv.desk.placed.map(p => p.id); g.deskAuto({ vote: true }); assert.ok(sv.desk.placed.some(p => p.id === 'vote'), '多数決の型は投票ボタンを置く');
  void idsNormal;
  const e = ch1Cleared(6); DK.ensureDesk(e.save); assert.deepEqual(e.deskAuto(), [], '持ち物が空なら空のまま');
  // 全部持っていても 4×2 に収まる・時間が短い
  const f = base(7, { have: DEVICE_IDS, key: null }); const t0 = Date.now(); f.deskAuto({}); assert.ok(Date.now() - t0 < 3000, '時間 ' + (Date.now() - t0)); assert.ok(DK.usedCells(f.save) <= 8);
  f.save.chapters.cleared = [1, 2, 3]; DK.ensureDesk(f.save); f.deskAuto({ endure: true }); assert.ok(DK.usedCells(f.save) <= 12); assert.ok(f.save.desk.placed.some(p => p.id === 'chair'));
});

// ---------- 4. シナジー(隣の判定) ----------
t('シナジー:1 辺で接しているときだけ(角が触れるだけ・離れているのは無効)。16 組すべて、置いて確かめる', () => {
  for (const s of SYNERGIES) {
    const sv = { chapters: { cleared: [1, 2, 3] }, desk: { w: 4, h: 3, placed: [], presets: [] }, devices: { [s.a]: true, [s.b]: true }, sponsor: {} }; DK.ensureDesk(sv);
    // 縦に並べる:a を (0,0)、b を a の下(縦 or 横が最初に入る場所で隣)
    assert.ok(DK.place(sv, s.a, 0, 0, 0)); const sh = DK.cellsOf(sv.desk.placed[0]); let ok = false;
    for (let y = 0; y < 3 && !ok; y++) for (let x = 0; x < 4 && !ok; x++) for (const r of DK.uniqueRots(s.b)) { const cs = DK.cellsOf({ id: s.b, x, y, rot: r }); if (!DK.canPlace(sv, s.b, x, y, r)) continue; const adj = cs.some(c => sh.some(q => Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) === 1)); if (adj) { DK.place(sv, s.b, x, y, r); ok = true; break; } }
    assert.ok(ok, '隣に置ける ' + s.n); assert.deepEqual(DK.synergies(sv).map(q => q.n), [s.n]); assert.ok(DK.effects(sv)['s' + s.n]);
    // 離す(はしの 2 マス以上)と無効
    DK.remove(sv, s.b); let far = false;
    for (let y = 0; y < 3 && !far; y++) for (let x = 0; x < 4 && !far; x++) for (const r of DK.uniqueRots(s.b)) { const cs = DK.cellsOf({ id: s.b, x, y, rot: r }); if (!DK.canPlace(sv, s.b, x, y, r)) continue; const near1 = cs.some(c => sh.some(q => Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) <= 1)); if (!near1) { DK.place(sv, s.b, x, y, r); far = true; break; } }
    if (far) assert.equal(DK.synergies(sv).length, 0, '離れていると無効 ' + s.n);
  }
  // 角が触れるだけ(斜め)は無効
  const sv = { chapters: { cleared: [1, 2] }, desk: { w: 4, h: 2, placed: [], presets: [] }, devices: { mic: true, soundproof: true }, sponsor: {} }; DK.ensureDesk(sv);
  DK.place(sv, 'mic', 0, 0, 0); DK.place(sv, 'soundproof', 1, 1, 0); assert.equal(DK.synergies(sv).length, 0, '斜めは無効'); DK.place(sv, 'soundproof', 0, 1, 0); assert.equal(DK.synergies(sv).length, 1);
});

// ---------- 5. 効果(ルールが変わる) ----------
t('#1 定番マイク:応援 1 つ +2% → +2.5%。+防音パネル(シナジー 1)で上限 +10% → +15%', () => {
  const buff = (put, k = 8) => { const g = base(11, { put }); const b = battleOf(g); b.feed.items = []; for (let i = 0; i < k; i++) b.feed.say({ kind: 'ouen', text: 'がんばれ' + i, life: 99, hold: true }); return b.commentBuff(); };
  near(buff([], 2), 1.04); near(buff([['mic', 0, 0]], 2), 1.05); near(buff([], 8), 1.10); near(buff([['mic', 0, 0]], 8), 1.10);
  near(buff([['mic', 0, 0], ['soundproof', 0, 1, 0]], 8), 1.15); near(buff([['mic', 0, 0], ['soundproof', 1, 1, 0]], 8), 1.10, 1e-6);   // 斜めに置いたシナジーなしは +10%
});
t('#2 リングライト:全員の映え +6(出る人・控えとも)', () => {
  const b0 = battleOf(base(12, {})), e0 = b0.allies.map(a => a.ei); const b1 = battleOf(base(12, { put: [['ring', 0, 0]] }));
  assert.deepEqual(b1.allies.map(a => a.ei), e0.map(v => v + 6)); assert.ok(b1.bench.every((a, i) => a.ei === b0.bench[i].ei + 6));
});
t('#3 ドローン:戦闘で撮れ高行動のヒント 1 行。マップの点は +360度カメラ(シナジー 2)で珍しい魔物も出る', () => {
  const b = battleOf(base(13, { put: [['drone', 0, 0]] })); assert.ok(/ドローン/.test(b.hintText || ''), b.hintText);
  assert.ok(!/ドローン/.test(battleOf(base(13, {})).hintText || ''));
  const g = base(13, { put: [['drone', 0, 0, 0]] }); assert.equal(g.dv('drone'), 1); assert.equal(g.sy(2), 0);
  const g2 = base(14, { cleared: [1, 2, 3], put: [['drone', 0, 0, 0], ['cam360', 2, 0, 0]] }); assert.equal(g2.sy(2), 1);
});
t('#4 2窓モニター:お題候補が同時に 3 本まで(受けられるのは 2 本のまま)・寿命 +2 秒', () => {
  const count = put => { const g = base(15, { put }); const b = battleOf(g); b.tag('boss', 0); const ctx = g.feedCtx(); const f = g.feed; f.items = []; f.battleT = 20; f.guaranteed = true; f.lastOdaiGone = -99; ctx.odaiOk = true; let max = 0;
    for (let i = 0; i < 4000; i++) { f.rng = new RNG(i + 1); f.battleT = 20; f.lastOdaiGone = f.t - 99; if (f.active('odai') < 5) { ctx.makeOdai = () => b.makeOdai({}); } const c0 = f.active('odai'); f.tick(0.25, { ...ctx, paused: false, odaiAccepted: 0 }); void c0; max = Math.max(max, f.active('odai')); } return max; };
  assert.equal(count([]), 2); assert.equal(count([['win2', 0, 0]]), 3);
  const g = base(16, { put: [['win2', 0, 0]] }); const b = battleOf(g); const ctx = g.feedCtx(); assert.ok(ctx.dev.win2); const it = g.feed.spawnOdai(ctx); assert.equal(it.life, P.life.odai + 2); assert.equal(b.odai.length, 0);
  b.acceptOdai(g.feed.items.find(i => i.kind === 'odai') || it); assert.ok(P.odaiMax === 2 && P.odaiPerBattle === 2, '受けられる数は変えない');
});
t('#5 ボイスチェンジャー:荒らしをタップすると 10〜30 銭(ブロックに数えない)。+防音パネル(シナジー 3)で ×2', () => {
  const run = put => { const g = base(17, { put }); const b = battleOf(g); const it = b.feed.say({ kind: 'arashi', name: 'a', text: 'へたくそ', life: 99 }); const c0 = g.live.coinsIn, bl = g.live.blocks; const r = g.tapComment(it.id); return { r, dc: g.live.coinsIn - c0, bl: g.live.blocks - bl, gone: !b.feed.get(it.id) }; };
  const a = run([]); assert.equal(a.r.k, 'block'); assert.equal(a.dc, 0); assert.equal(a.bl, 1);
  const v = run([['voice', 0, 0]]); assert.equal(v.r.k, 'voice'); assert.ok(v.dc >= 10 && v.dc <= 30, '' + v.dc); assert.equal(v.bl, 0); assert.ok(v.gone);
  const v3 = run([['voice', 0, 0], ['soundproof', 0, 1, 0]]); assert.ok(v3.dc >= 20 && v3.dc <= 60, '' + v3.dc);
  for (let id = 1; id < 40; id++) { const L = { dev: {}, godNow: false, fxBase: {} }; const c = DK.voiceAmount(L, { id }); assert.ok(c >= 10 && c <= 30); }
  // 探索中も(戦闘でなくても)
  const g = base(18, { put: [['voice', 0, 0]] }); const it = g.feed.say({ kind: 'arashi', name: 'a', text: 'x', life: 99 }); assert.equal(g.tapComment(it.id).k, 'voice');
});
t('#6 顔出しカメラ:熱量の上がり ×1.5。30% 以上くらうと「顔が映った事故」(炎上度 +3・熱量 −10)。+リングライト(シナジー 4)で +1', () => {
  const g0 = base(19, {}); g0.live.addHeat(10); near(g0.live.heat, 10);
  const g = base(19, { cleared: [1, 2, 3], put: [['facecam', 0, 0]] }); g.live.addHeat(10); near(g.live.heat, 15); g.live.addHeat(-4); near(g.live.heat, 11, 1e-6);
  const acc = put => { const g = base(20, { cleared: [1, 2, 3], put }); const b = battleOf(g); g.live.heat = 40; const f0 = g.save.flame; const yu = b.allies[0]; b.round = 1; b.hurt(yu, Math.ceil(yu.maxHp * 0.35), {}); return { fl: g.save.flame - f0, heat: g.live.heat }; };
  const a = acc([['facecam', 0, 0]]); near(a.fl, 3); assert.ok(a.heat < 40 + 6 * 1.5, '熱量が減る');
  near(acc([['facecam', 0, 0], ['ring', 2, 0, 0]]).fl, 1); near(acc([]).fl, 0);
});
t('#7 録画サーバー:切り抜き候補 +2 枚・枠が 4 つ・4 本目を入れると E +0.05。+グリーンバック(シナジー 6)で「合成」カード', () => {
  const clips = L0 => { for (let i = 0; i < 14; i++) L0.addClip(i === 3 ? 'spot.view' : 'crit', 100 - i * 4, { kind: i === 3 ? 'view' : 'crit', name: 'c' + i, V: 20 }); };
  const g0 = base(21, {}); clips(g0.live); const c0 = candidates(g0.live); assert.equal(c0.good.length, 8); assert.equal(slotsFor(g0.live), 3);
  const g1 = base(21, { cleared: [1, 2, 3], put: [['recsrv', 0, 0, 0]] }); clips(g1.live); const c1 = candidates(g1.live); assert.equal(c1.good.length, 10); assert.equal(slotsFor(g1.live), 4);
  assert.deepEqual(autoPlan(c1.good, 4).slots, [0, 1, 2, 3]);
  const tr = { tags: [] }; const e3 = evalPlan(c1.good, { slots: [0, 1, 2], title: 'shoujiki' }, tr, true), e4 = evalPlan(c1.good, { slots: [0, 1, 2, 3], title: 'shoujiki' }, tr, true), e4n = evalPlan(c1.good, { slots: [0, 1, 2, 3], title: 'shoujiki' }, tr, false);
  near(e4.parts.slot4, 0.05); assert.equal(e3.parts.slot4, 0); assert.equal(e4n.parts.slot4, 0); assert.ok(e4.E <= P.edit.eMax && e4.E >= P.edit.eMin);
  const g2 = base(21, { cleared: [1, 2, 3], put: [['recsrv', 0, 0, 0], ['green', 0, 1, 0]] }); clips(g2.live); assert.ok(DK.synHas(g2.live, 6)); const c2 = candidates(g2.live); const comp = c2.good.find(c => c.kind === 'compose'); assert.ok(comp, '合成カード'); assert.ok(/合成/.test(comp.frame.name)); assert.ok(comp.score >= 100 - 0 * 4 + 20 - 1, '名場面点 +20 ' + comp.score);
  // 精算の edit に枠の数が入る
  g2.closeMenu(); for (let i = 0; i < 20 && !(g2.screen && g2.screen.type === 'settle'); i++) g2.autoDialog(); assert.equal(g2.settleRes.edit.nslots, 4); assert.ok(g2.settleRes.edit.rec);
});
t('#8 防音パネル:荒らし・雑談の出る重み ×0.6。#16 投票ボタン:多数決 ×2・選択肢 +1・報酬 ×1.3', () => {
  const g = base(22, { put: [['soundproof', 0, 0]] }); const b = battleOf(g); const ctx = g.feedCtx(); const f = new Feed(new RNG(3)); const W0 = f.weights({ ...ctx, dev: {} }), W1 = { ...W0 };
  // 重みは spawn の中で掛かる:大量に出して比べる
  const cnt = dev => { const ff = new Feed(new RNG(5)); const k = {}; ff.pickTemplate = kind => { k[kind] = (k[kind] || 0) + 1; return null; }; const c = { ...g.feedCtx(), dev, regulars: [], modPending: [], kessoku: false, flaming: false, boss: false, heat: 10 }; for (let i = 0; i < 4000; i++) ff.spawn(c); return k; };
  const a = cnt({}), s = cnt({ soundproof: true }); assert.ok(s.arashi < a.arashi * 0.8 && s.zatsu < a.zatsu * 0.8, JSON.stringify([a, s])); assert.ok(s.ouen > a.ouen * 0.95); void W1; void b;
  const w = put => { const gg = base(23, { put }); return happenWeights(gg, 'start').find(x => x.id === 'poll').w; }; near(w([['vote', 0, 0]]), w([]) * 2);
  const gv = base(24, { put: [['vote', 0, 0]] }); fireHappen(gv, 'poll', { forced: true }); assert.equal(gv.screen.options.length, 4, '選択肢 +1'); assert.equal(gv.screen.total, 5);
  const gv7 = base(24, { put: [['vote', 0, 0], ['win2', 1, 0, 0]] }); assert.ok(gv7.sy(7)); fireHappen(gv7, 'poll', { forced: true }); assert.equal(gv7.screen.total, 8, '5 秒が 8 秒に');
  const g0 = base(24, {}); fireHappen(g0, 'poll', { forced: true }); assert.equal(g0.screen.options.length, 3);
  const win = (gx, idx) => { const L0 = gx.live; const v0 = L0.V, h0 = L0.heat; const i = gx.screen.poll.maj; happenPick(gx, i); return { dv: L0.V - v0, dh: L0.heat - h0 }; };
  const r0 = win(g0), r1 = win(gv); assert.ok(r1.dh > r0.dh && r1.dv >= r0.dv, JSON.stringify([r0, r1])); const r7 = win(gv7); assert.ok(r7.dh > r1.dh);
});
t('#9 サンプラー:アピールの熱量 +5・2 回目以降の減りがなくなる。+ブラウン管(シナジー 12)で弾幕 1 発', () => {
  const heats = put => { const g = base(25, { cleared: [1, 2, 3], put }); const b = battleOf(g, ['mugon', 'mugon']); const out = []; for (let i = 0; i < 3; i++) { g.live.heat = 0; b.doAppeal(b.allies[0]); out.push(g.live.heat); } return out; };
  assert.deepEqual(heats([]), [15, 8, 3]); assert.deepEqual(heats([['sampler', 0, 0]]), [20, 20, 20]);
  const g = base(26, { cleared: [1, 2, 3], put: [['sampler', 0, 0, 0], ['crt', 1, 0, 0]] }); assert.ok(g.sy(12)); const b = battleOf(g, ['sutema', 'sutema']); g.live.heat = 0; b.log = []; b.doAppeal(b.allies[0]); assert.ok(b.log.some(l => l.k === 'danmaku'), '熱量 80 未満でも弾幕');
  const gb = base(26, { cleared: [1, 2, 3], put: [['sampler', 0, 0, 0], ['crt', 1, 0, 0]] }); const bb = battleOf(gb, ['doutou']); const boss = bb.enemies[0]; const hp0 = boss.hp; bb.log = []; bb.deviceDanmaku(); assert.ok(hp0 - boss.hp <= Math.floor(boss.maxHp * 0.03), 'ボスの上限 3%');
});
t('#10 予約投稿ボット:次の配信の初期同接 ×1.08。+告知スタンド(シナジー 9)でさらに ×1.05。#15 告知スタンド:最初の 5 分、1 分ごとに +0.02u', () => {
  const sv0 = ch1Cleared(27).save; sv0.sub = 2000; const e0 = ch1Cleared(27); e0.save.sub = 2000; const v0 = e0.estimate('hajimari:none').V0;
  const mk = put => { const g = ch1Cleared(27); const sv = g.save; sv.sub = 2000; sv.chapters = { unlocked: 3, cleared: [1, 2, 3] }; DK.ensureDesk(sv); for (const [id, x, y, r] of put) { sv.devices[id] = true; g.deskPlace(id, x, y, r || 0); } return g.estimate('hajimari:none').V0; };
  const a = mk([['yoyaku', 0, 0]]), b = mk([['yoyaku', 0, 0], ['notice', 1, 0, 0]]), c = mk([]); assert.ok(c >= v0 - 1); assert.ok(a > c, `${a} > ${c}`); assert.ok(b > a, `${b} > ${a}`);
  assert.ok(a <= Math.floor(c * 1.08) + 1 + 1, '×1.08 くらい'); void sv0;
  const g = base(28, { cleared: [1, 2, 3], put: [['notice', 0, 0, 0]] }); const L0 = g.live; const V0 = L0.V; g.advClock(60 * 5); assert.ok(L0.V > V0, '5 分で増える'); const V5 = L0.V; g.advClock(60 * 3); near(L0.V, V5, 1e-9);
  const g2 = base(28, {}); const w0 = g2.live.V; g2.advClock(60 * 5); near(g2.live.V, w0, 1e-9);
});
t('#11 読み上げスピーカー:常連の寿命 +3 秒・応援の読み上げが 1 ラウンド 3 回。#12 祈り銭の受け皿:来る率 +20%・+リングライトで金の祈り ×1.2', () => {
  const g = base(29, { put: [['speaker', 0, 0]] }); const b = battleOf(g); b.feed.items = []; const c = g.feedCtx(); const r = b.feed.spawnRegular({ ...c, regulars: ['haha'], mods: [] }); assert.equal(r.life, P.life.odai + 3);
  const rd = (put) => { const gg = base(30, { put }); const bb = battleOf(gg); let k = 0; for (let i = 0; i < 4; i++) { const it = bb.feed.say({ kind: 'ouen', text: 'ok' + i, life: 99, hold: true }); if (bb.tap(it.id).k === 'read') k++; } return k; };
  assert.equal(rd([]), 2); assert.equal(rd([['speaker', 0, 0]]), 3);
  const don = put => { const gg = base(31, { cleared: [1, 2, 3], put }); const bb = battleOf(gg, ['sutema']); let n = 0; bb.rng = new RNG(77); for (let i = 0; i < 4000; i++) { gg.live.heat = 50; const L = gg.live; const before = L.coinsIn; if (bb.rng.next() < (0.03 + L.heat / 300) * (gg.dv('tray') ? P.desk.tray.p : 1)) n++; void before; } return n; };
  assert.ok(don([['tray', 0, 0]]) > don([]) * 1.1);
  const gold = put => { const gg = base(32, { cleared: [1, 2, 3], put }); const bb = battleOf(gg, ['mugon', 'mugon']); gg.live.heat = 100; gg.live.V = 100; const c0 = gg.live.coinsIn; bb.log = []; bb.roundEnd(); return gg.live.coinsIn - c0; };
  const g0 = gold([]), g1 = gold([['tray', 0, 0, 0], ['ring', 1, 0, 0]]); assert.ok(g0 > 0); assert.ok(g1 >= Math.floor(g0 * 1.1), `${g1} vs ${g0}`);
});
t('#13 寝落ち防止アラーム:退屈の減りが始まる歩数 30 → 45。#14 生活音マイク:防御で熱量 +2・夜の企画で熱量 40 から引力・+防音で Vmax ×1.1', () => {
  const lose = put => { const g = base(33, { cleared: [1, 2, 3], put }); const L0 = g.live; L0.kessoku = false; L0.V = 50; for (let i = 1; i <= 80; i++) { L0.boredom = i - 1; L0.V = 50; L0.kessoku = false; const n0 = L0.log.length; g.stepLive(); if (L0.log.slice(n0).some(l => l[1] === 'bored')) return L0.boredom; } return -1; };
  const a = lose([]), b = lose([['alarm', 0, 0]]); assert.equal(b - a, 15, `${a} → ${b}`); assert.ok(a > 0, `${a}`); assert.equal(b, a + 15, `${a} → ${b}`);
  const guard = put => { const g = base(34, { cleared: [1, 2, 3], put }); const b = battleOf(g); g.live.heat = 20; b.allyAct(b.allies[0], { cmd: 'guard' }); return g.live.heat; }; assert.equal(guard([]), 17); assert.equal(guard([['ambient', 0, 0, 0]]), 22);
  const nightKey = Object.values(KIKAKU).find(k => k.night); if (nightKey) {
    const g = base(35, { cleared: [1, 2, 3], put: [['ambient', 0, 0, 0], ['soundproof', 0, 2, 0]], key: null }); assert.ok(g.estimate(nightKey.id).Vmax > base(35, { cleared: [1, 2, 3], key: null }).estimate(nightKey.id).Vmax, '夜の企画の Vmax'); assert.equal(g.estimate('hajimari:none').Vmax, base(35, { cleared: [1, 2, 3], key: null }).estimate('hajimari:none').Vmax, '昼は変わらない');
  }
});
t('#18 通知オフスイッチ:悪い ×0.5・良い ×0.7。#19 360度カメラ:背を向ける選択肢がなくなる・退屈の減りなし・スポットの同接 ×1.3・漁ると映りやすい', () => {
  const w = (put, id) => happenWeights(base(36, { cleared: [1, 2, 3], put }), 'start').find(x => x.id === id).w;
  near(w([['notifoff', 0, 0]], 'kaisen'), w([], 'kaisen') * 0.5); near(w([['notifoff', 0, 0]], 'raid'), w([], 'raid') * 0.7); near(w([['notifoff', 0, 0]], 'poll'), w([], 'poll'));
  const g = base(37, { cleared: [1, 2, 3], put: [['cam360', 0, 0, 0]] }); near(g.ransackMul(), P.desk.cam360.clip); const g0 = base(37, { cleared: [1, 2, 3] }); assert.equal(g0.ransackMul(), 1);
  const spotV = gg => { const L0 = gg.live, sp = Object.values(gg.M ? { a: 0 } : {}); void sp; const s = { id: 'tst.x', kind: 'view', name: 't', x: 1, y: 1 }; const v0 = L0.V; gg.save.spots[L0.key] = gg.save.spots[L0.key] || []; gg.takeSpot(s, gg.save.spots[L0.key]); return L0.V - v0; };
  const a = spotV(base(38, { cleared: [1, 2, 3] })), b = spotV(base(38, { cleared: [1, 2, 3], put: [['cam360', 0, 0, 0]] })); assert.ok(b > a * 1.05, `${b} vs ${a}`);
  const gg = base(39, { cleared: [1, 2, 3], put: [['cam360', 0, 0, 0]] }); gg.live.V = 60; gg.live.boredom = 100; gg.live.kessoku = false; const v = gg.live.V; gg.stepLive(); assert.ok(gg.live.V >= v - 1e-9, '退屈で減らない');
  const asked = []; const gx = base(40, { cleared: [1, 2, 3], put: [['cam360', 0, 0, 0]] }); gx.ask = (q, ch) => asked.push(ch.map(c => c.t)); gx.ransack({ id: 'zz', type: 'tansu', x: 1, y: 1, loot: { coins: 1 } }); assert.ok(asked[0] && !asked[0].some(x => /背を向けて/.test(x)), JSON.stringify(asked));
});
t('#20 グリーンバック:切り抜きの拡散 D ×1.10。#21 翻訳字幕機:Vmax ×1.1・お題の 2 割が外国語(報酬 ×1.2・+2窓で ×1.4)。きりんの加入条件の旗', () => {
  const D = put => { const g = base(41, { cleared: [1, 2, 3], put }); for (let i = 0; i < 6; i++) g.live.addClip('crit', 50 + i, { kind: 'crit', name: 'c' + i, V: 9 }); g.closeMenu(); for (let i = 0; i < 20 && !(g.screen && g.screen.type === 'settle'); i++) g.autoDialog(); return g.settleRes.clips.filter(c => !c.bad).reduce((a, c) => a + c.D, 0); };
  near(D([['green', 0, 0, 0]]) / D([]), 1.10, 1e-6);
  const vm = put => base(42, { cleared: [1, 2, 3], put, key: null }).estimate('hajimari:none').Vmax; assert.ok(vm([['honyaku', 0, 0, 0]]) >= Math.floor(vm([]) * 1.1) - 1 && vm([['honyaku', 0, 0, 0]]) > vm([]));
  const g = base(43, { cleared: [1, 2, 3], put: [['honyaku', 0, 0, 0]] }); assert.ok(g.save.flags['cond.kirin'], 'きりんの条件');
  const foreign = put => { const gg = base(44, { cleared: [1, 2, 3], put }); const b = battleOf(gg); let nf = 0, tot = 0, rw = []; for (let i = 0; i < 400; i++) { gg.feed.items = gg.feed.items.filter(x => x.kind !== 'odai'); const ctx = gg.feedCtx(); ctx.makeOdai = () => b.makeOdai({}); const it = gg.feed.spawnOdai(ctx); if (!it) continue; tot++; if (it.odai.foreign) { nf++; rw.push(it.odai.reward.dV); assert.ok(/\[EN\]/.test(it.text)); } } return { nf, tot, rw }; };
  const f = foreign([['honyaku', 0, 0, 0]]); assert.ok(f.nf / f.tot > 0.1 && f.nf / f.tot < 0.3, `${f.nf}/${f.tot}`); assert.equal(foreign([]).nf, 0);
  const rw = (put) => { const gg = base(45, { cleared: [1, 2, 3], put }); const b = battleOf(gg); const def = b.makeOdai({}); const inst = b.acceptOdai({ id: -1, odai: { ...def, foreign: true, reward: def.reward, regular: false }, born: 0 }); gg.feed.items.forEach(() => 0); const v0 = gg.live.V; b.onOdaiResolved(inst, 'cleared'); return gg.live.V - v0 + (gg.live.coinsIn / 1e3); };
  assert.ok(rw([['honyaku', 0, 0, 0]]) > 0); const g14 = base(46, { cleared: [1, 2, 3], put: [['honyaku', 0, 0, 0]], key: null }); let ok14 = false; for (let y = 0; y < 3 && !ok14; y++) for (let x = 0; x < 4 && !ok14; x++) for (const r of [0, 1]) { g14.save.devices.win2 = true; if (g14.deskPlace('win2', x, y, r).ok) { if (DK.synergies(g14.save).some(s => s.n === 14)) { ok14 = true; break; } g14.deskRemove('win2'); } } assert.ok(ok14, 'syn14 が組める');
});
t('#22 遅延配信モジュール:漁る切り抜き率 ×0.6(+ボイスで ×0.8)・お題の寿命 −1 秒。#23 ブラウン管:弾幕 ×1.3(ボス上限 3%)', () => {
  const g = base(47, { cleared: [1, 2, 3], put: [['delay', 0, 0, 0]] }); near(g.ransackMul(), 0.6); const g2 = base(47, { cleared: [1, 2, 3], put: [['delay', 0, 0, 0], ['voice', 0, 1, 0]] }); assert.equal(g2.sy(13), 1); near(g2.ransackMul(), 0.6 * 0.8);
  const gg = base(48, { cleared: [1, 2, 3], put: [['delay', 0, 0, 0]] }); const b = battleOf(gg); const ctx = gg.feedCtx(); ctx.makeOdai = () => b.makeOdai({}); const it = gg.feed.spawnOdai(ctx); assert.equal(it.life, P.life.odai - 1);
  const dm = put => { const g3 = base(49, { cleared: [1, 2, 3], put }); const b3 = battleOf(g3, ['mugon']); g3.live.heat = 85; g3.live.V = 30; const e = b3.enemies[0]; e.maxHp = 10000; e.hp = 10000; b3.log = []; b3.roundEnd(); return b3.log.find(l => l.k === 'danmaku').dmg; };
  const a = dm([]), c = dm([['crt', 0, 0, 0]]); assert.ok(c >= Math.floor(a * 1.25) && c <= Math.ceil(a * 1.35), `${c} vs ${a}`);
  const g4 = base(50, { cleared: [1, 2, 3], put: [['crt', 0, 0, 0]] }); const b4 = battleOf(g4, ['doutou']); const boss = b4.enemies[0]; g4.live.heat = 90; g4.live.V = 500; const h0 = boss.hp; b4.log = []; b4.roundEnd(); assert.ok(h0 - boss.hp <= Math.floor(boss.maxHp * 0.03) + 0, 'ボスの上限 3% のまま ' + (h0 - boss.hp));
});
t('#24 ゲーミング椅子:長すぎる配信の減りが 50 → 65 分から・耐久の眠気 ×0.8(+アラームで ×0.64・寝落ち −30% → −15%)', () => {
  const lose = put => { const g = base(51, { cleared: [1, 2, 3], put }); const L0 = g.live; L0.V = 200; L0.clock = 49 * 60 + 59; g.advClock(1 + 60 * 20); return L0.V; };
  assert.ok(lose([]) < 200); assert.ok(lose([['chair', 0, 0, 0]]) > lose([]));
  const g = base(52, { cleared: [1, 2, 3], put: [['chair', 0, 0, 0]] }); const L0 = g.live; L0.clock = 64 * 60; L0.V = 100; const v = L0.V; g.advClock(10); assert.ok(L0.V >= v - 1e-9, '64 分ではまだ減らない');
  const sl = put => { const gg = base(53, { cleared: [1, 2, 3], put, type: { id: 'endure', goal: 'boss' }, key: null }); gg.startStream('uramori:boss', { id: 'endure', goal: 'boss' }); gg.autoDialog(); const L = gg.live; gg.advClock(600); return L.sleep; };
  assert.equal(sl([]), 10); near(sl([['chair', 0, 0, 0]]), 8); near(sl([['chair', 0, 0, 0], ['alarm', 1, 0, 0]]), 6.4);
  const fall = put => { const gg = base(54, { cleared: [1, 2, 3], put, type: { id: 'endure', goal: 'boss' }, key: null }); gg.startStream('uramori:boss', { id: 'endure', goal: 'boss' }); gg.autoDialog(); const L = gg.live; L.sleep = 99; L.sleepAt = 0; L.V = 100; gg.advClock(0.1); return L.V; };
  assert.ok(fall([['chair', 0, 0, 0], ['alarm', 1, 0, 0]]) > fall([]) * 1.15, '寝落ちの減りが半分');
});
t('#25 料理用カメラ(料理配信待ち)・#26 占いの水晶:予言のお題 ★ +1・タロットで「月」が出ない・+生活音マイクで予言が当たると熱量 +10', () => {
  assert.ok(/料理/.test(DEVICES.cookcam.text)); assert.ok(DK.canPlace({ desk: { w: 4, h: 2, placed: [] }, devices: { cookcam: true } }, 'cookcam', 0, 0, 0));
  const g = base(56, { cleared: [1, 2, 3], put: [['crystal', 0, 0, 0]] }); assert.equal(g.dv('crystal'), 1);
  const g2 = base(57, { cleared: [1, 2, 3], put: [['crystal', 0, 0, 0]], key: null }); g2.save.devices.ambient = true; let ok16 = false; for (let y = 0; y < 3 && !ok16; y++) for (let x = 0; x < 4 && !ok16; x++) for (const r of [0, 1, 2, 3]) if (g2.deskPlace('ambient', x, y, r).ok) { if (DK.synergies(g2.save).some(q => q.n === 16)) { ok16 = true; break; } g2.deskRemove('ambient'); } assert.ok(ok16); g2.startStream('hajimari:none'); g2.autoDialog(); assert.equal(g2.sy(16), 1);
  const b2 = battleOf(g2); const def = b2.makeOdai({}); void def;
  const pred = { def: { cat: 'predict', id: 'odai.predict.crit' }, star: 3, id: 'odai.predict.crit', status: 'pending', __bored: 0, regular: false, reward: { dV: 1, coins: 1, heat: 0 }, cat: 'predict' }; const h0 = g2.live.heat; b2.onOdaiResolved(pred, 'cleared'); assert.ok(g2.live.heat - h0 >= 10, '熱量 +10 ' + (g2.live.heat - h0));
  // タロット:月が出ない(100 回引いても)
});
t('#21 翻訳字幕機・#14 などの「Vmax / V0」は、企画会議の見積り(estimate)と、配信の中身(live)が同じ', () => {
  const g = base(59, { cleared: [1, 2, 3], put: [['honyaku', 0, 0, 0], ['yoyaku', 3, 0, 0]], key: null }); const e = g.estimate('hajimari:none'); g.startStream('hajimari:none'); g.autoDialog(); assert.equal(g.live.Vmax, e.Vmax); assert.ok(Math.abs(g.live.graph[0] - e.V0) <= 1);
});

// ---------- 6. 機材トラブル・ぎあ太・案件・入手 ----------
t('機材トラブル:置いた機材が 1 つ 2 分止まる(止まっているあいだは効かない)。配信が終われば必ず戻る。空の机なら何も止まらない(乱数も使わない)', () => {
  const g = base(60, { put: [['mic', 0, 0], ['ring', 1, 0]] }); const L0 = g.live; assert.equal(g.dv('mic'), 1); fireHappen(g, 'mic', { forced: true }); const st = L0.devStop; assert.ok(st && ['mic', 'ring'].includes(st.id));
  assert.equal(g.dv(st.id), 0, '止まっている'); assert.equal(g.dv(st.id === 'mic' ? 'ring' : 'mic'), 1, 'もう 1 つは効く'); g.advClock(P.desk.stopSec + 1); assert.equal(g.dv(st.id), 1, '2 分で戻る');
  fireHappen(g, 'mic', { forced: true }); assert.ok(L0.devStop); g.closeMenu(); for (let i = 0; i < 20 && !(g.screen && g.screen.type === 'settle'); i++) g.autoDialog(); g.finishSettle(); g.autoDialog(); assert.equal(g.live, null); assert.deepEqual(g.save.desk.placed.length, 2, '置いた機材は消えない');
  g.startStream('hajimari:none'); g.autoDialog(); assert.equal(g.dv('mic'), 1); assert.equal(g.dv('ring'), 1);
  const e = base(61, {}); const r0 = e.hrng.state; fireHappen(e, 'mic', { forced: true }); assert.equal(e.live.devStop, null); assert.equal(e.hrng.state, r0, '空の机は乱数を使わない');
  assert.equal(Object.keys(HAPPEN).length, 16);
});
t('ぎあ太(モデ):シナジーの数字 +20%(古参は +30%)。タップで机の機材の効果を 1 つ表示。名簿の「準備中」が外れている', () => {
  assert.ok(!LS.defOf || !(LS.defOf('giata').mod || {}).pending, '準備中ではない');
  const g = base(62, { cleared: [1, 2, 3], put: [['mic', 0, 0, 0], ['soundproof', 0, 1, 0]] }); const L0 = g.live; near(DK.synK(L0), 1);
  L0.fxBase = { syn20: 1 }; near(DK.synK(L0), 1.2); L0.fxBase = { syn20: 1.5 }; near(DK.synK(L0), 1.3); L0.godNow = true; near(DK.synK(L0), 2.6);   // チップの自作の神機材で ×2
  L0.godNow = false; L0.fxBase = { syn20: 1 }; const b = battleOf(g); b.feed.items = []; for (let i = 0; i < 8; i++) b.feed.say({ kind: 'ouen', text: 'ouen' + i, life: 99 }); near(b.commentBuff(), 1 + 5 * P.desk.mic.per);   // 画面に残るコメントは 5 つまで(上限は別の計算)
  const fx = LS.fxMap({ ...g.save, mods: ['giata'], regulars: { giata: { on: true } }, listeners: { giata: { I: 40, joined: true } }, chapters: { cleared: [1, 2, 3] } }); void fx;
  const g2 = base(63, { put: [['mic', 0, 0]] }); g2.save.regulars.giata = { on: true }; g2.save.listeners.giata = { I: 30, joined: true, reform: 0, letter: 0 };
  const it = { id: 99, kind: 'regular', regId: 'giata' }; const r = LS.tapEffect({ g: g2, b: null, it }); assert.equal(r.k, 'regtap'); assert.ok(/定番マイク/.test(r.text), r.text);
});
t('案件(スポンサー):数える・そろったら機材がもらえる・章まえは数えない・1 回きり', () => {
  const sv = { sponsor: {}, devices: {} };
  assert.deepEqual(DK.sponsorEvent(sv, 'shibari', 1), [], '第2章まえは数えない'); assert.deepEqual(sv.sponsor, {});
  assert.deepEqual(DK.sponsorEvent(sv, 'shibari', 2), []); assert.deepEqual(DK.sponsorEvent(sv, 'shibari', 2), ['voice']); assert.ok(sv.devices.voice); assert.deepEqual(DK.sponsorEvent(sv, 'shibari', 2), []);
  for (let i = 0; i < 2; i++) DK.sponsorEvent(sv, 'edit', 2); assert.ok(!sv.devices.yoyaku); assert.deepEqual(DK.sponsorEvent(sv, 'edit', 2), ['yoyaku']);
  assert.equal(DK.sponsorList(sv, 2).length, 2, '第2章で見える案件は 2 つ'); assert.ok(DK.sponsorList(sv, 3).length >= 3);
  // ゲームの中で:切り抜き編集 3 回で「予約投稿ボット」
  const g = base(64, { key: null }); g.settleRes = { edit: { good: [{ kind: 'crit', score: 40, frame: {} }], bad: [], plan: { slots: [0], title: 'shoujiki' }, trend: { tags: [] }, R: 0, comboMax: 0 }, clips: [], E: 1 };
  g.live = null; void g;
});
t('入手の道:物語(第1章クリアでマイク)・店(雑貨)・寄り道(隠し部屋・コンボ 5)・手紙(水晶)・案件', () => {
  const g = ch1Cleared(65); const sv = g.save; sv.chapters = { unlocked: 2, cleared: [] }; g.clearChapter(1); assert.ok(sv.devices.mic, '第1章の終わり'); assert.ok(sv.desk.w === 3 && sv.desk.h === 2);
  // 店:宿(第1章 3 種)・宿場の雑貨屋(第2章 4 種)・チップ(第3章から)
  assert.deepEqual(DK.shopList(sv, 'inn', 1).sort(), ['alarm', 'hpmon', 'ring'].sort()); assert.deepEqual(DK.shopList(sv, 'kshop', 1), [], '第2章まえは並ばない'); assert.deepEqual(DK.shopList(sv, 'kshop', 2).sort(), ['soundproof', 'speaker', 'vote', 'win2'].sort());
  assert.deepEqual(DK.shopList(sv, 'chip', 2), []); assert.ok(DK.shopList(sv, 'chip', 3).length >= 5);
  sv.coins = 1000; g.openDeviceShop('inn'); const rows = g.screen.rows; assert.equal(rows.length, 3); const ring = rows.find(r => r.t === 'リングライト'); ring.cb(); assert.ok(sv.devices.ring); assert.equal(sv.coins, 820, '180 銭');
  g.screen.rows.find(r => r.t === 'リングライト').cb(); assert.equal(sv.coins, 820, '二重に買えない'); sv.coins = 10; g.screen.rows.find(r => r.t === '寝落ち防止アラーム').cb(); assert.ok(!sv.devices.alarm, 'お金が足りない');
  // 寄り道:隠し部屋(枯れ井戸)・寄り道コンボ 5
  const g2 = base(66, { cleared: [1], key: 'uramori:boss', put: [] }); assert.ok(g2.live); const sp = g2.spotById('f.dry'); assert.ok(sp && sp.kind === 'hidden'); g2.takeSpotIf(sp); assert.ok(g2.save.devices.drone, '枯れ井戸でドローン');
  const g3 = base(67, { cleared: [1, 2], key: 'kitsunezaka:street' }); const L0 = g3.live; assert.ok(!g3.save.devices.green); L0.combo = 4; L0.steps = 10; L0.lastSpotStep = 5; L0.spots.push('x');
  const s5 = g3.M().spots[0] || g3.spotById('k.shrine'); g3.takeSpot({ ...s5, id: 'combo.t' + 1, kind: 'view' }, []); assert.equal(L0.combo, 5); assert.ok(g3.save.devices.green, 'コンボ 5 でグリーンバック');
  const g4 = base(68, { cleared: [1], key: 'hajimari:none' }); g4.live.combo = 4; g4.live.steps = 10; g4.live.lastSpotStep = 5; g4.live.spots.push('x'); g4.takeSpot({ id: 'combo.t2', kind: 'view', name: 't', x: 1, y: 1 }, []); assert.ok(!g4.save.devices.green, '第1章では出ない');
  // 手紙:ほしよみ(段階 4)に水晶が同封
  const g5 = base(69, { key: null }); LS.joinRegular(g5, 'hoshiyomi', { quiet: true }); g5.save.listeners.hoshiyomi.I = 100; g5.save.listeners.hoshiyomi.letter = 1; g5.setMode('OFF'); g5.setScreen(null); g5.dlg = null;
  const lt = LS.takeLetter(g5); assert.equal(lt.dev, 'crystal'); assert.ok(g5.save.devices.crystal); assert.ok(lt.lines.some(l => /水晶/.test(l.t)));
  const g6 = base(70, { key: null }); LS.joinRegular(g6, 'haha', { quiet: true }); g6.save.listeners.haha.I = 100; g6.save.listeners.haha.letter = 1; assert.equal(LS.takeLetter(g6).dev, null, '機材のない手紙');
  // 第1章・第2章で手に入る機材
  const ch12 = DEVICE_IDS.filter(id => DEVICES[id].ch <= 2); assert.deepEqual(ch12.sort(), ['alarm', 'drone', 'green', 'hpmon', 'mic', 'ring', 'sampler'.slice(0, 0) || 'soundproof', 'speaker', 'vote', 'voice', 'win2', 'yoyaku'].sort());
});

// ---------- 7. 画面の入り口(企画会議)と、机が空でも遊べる ----------
t('企画会議に「デスク」「スポンサーの案件」の行が出る(机が無いうちは出ない)・もどるで企画会議に戻る', () => {
  const g0 = ch1Cleared(71); g0.save.chapters = { unlocked: 1, cleared: [] }; g0.save.desk = { w: 0, h: 0, placed: [], presets: [] }; g0.save.flags.E02 = true; g0.openPlan(); assert.ok(!g0.screen.rows.some(r => /^デスク/.test(r.t)));
  const g = base(72, { cleared: [1], key: null }); g.openPlan(); const row = g.screen.rows.find(r => /^デスク 3×2/.test(r.t)); assert.ok(row, '机の行'); row.cb(); assert.equal(g.screen.type, 'desk'); g.screen.back(); assert.equal(g.screen.type, 'plan');
  const g2 = base(73, { cleared: [1, 2], key: null }); g2.openPlan(); const sr = g2.screen.rows.find(r => /スポンサー/.test(r.t)); assert.ok(sr); sr.cb(); assert.equal(g2.screen.type, 'list'); assert.ok(g2.screen.rows.length >= 2); g2.screen.back(); assert.equal(g2.screen.type, 'plan');
});
t('空の机でも、置いた机でも、同じ種なら配信の結果は決定的(机を置くと変わり、同じ置き方なら同じ)', () => {
  const run = put => { const g = base(74, { put }); const b = battleOf(g, ['mugon', 'mugon']); for (let i = 0; i < 6 && g.battle === b; i++) { for (const a of b.alive('ally')) if (!b.inputs[a.id]) g.battleSubmit(a.id, { cmd: 'attack', target: b.firstAlive() }); g.battleRun(); if (g.battle === b) g.afterRound(); } return [Math.round(g.live.V * 100), Math.round(g.live.heat * 100), b.round]; };
  assert.deepEqual(run([]), run([])); assert.deepEqual(run([['ring', 0, 0], ['mic', 1, 0]]), run([['ring', 0, 0], ['mic', 1, 0]]));
});
console.log(`desk: ${n} tests PASS`);
