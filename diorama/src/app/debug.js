// window.__debug: 通しプレイ(Playwright)用の操作口。core の部分(src/core/debug.js)に、画面の操作を足す。
// どれも「本物のゲームの関数」を呼ぶ(ゲームを飛ばして状態を書きかえるのは skipTo / give / addMon / setLv だけ)。
import * as UI from '../ui/index.js';
import * as G from '../core/grid.js';
import { makeCoreDebug } from '../core/debug.js';
import { getView } from '../core/battle.js';
import { nextGoal } from '../core/story.js';
import { calcStats } from '../core/stats.js';
import { reorderParty } from '../core/inventory.js';

export function makeAppDebug(game) {
  const g = game;
  const core = makeCoreDebug({
    db: g.db, getSave: () => g.save, setSave: (s) => { g.flowRun(() => g.loadSave(s)); }, store: g.store, getBattle: () => g.battle,
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const idle = () => g.flow === 0 && !g.battle && !UI.hasLayer() && g.scene !== 'boot' && (!g.field || (!g.field.path && !g.field.busy && !g.field.held));
  async function waitIdle(timeout = 120000) {
    const t0 = performance.now();
    let calm = 0;
    while (performance.now() - t0 < timeout) {
      calm = idle() ? calm + 1 : 0;
      if (calm >= 3) return true;
      await sleep(20);
    }
    throw new Error('waitIdle: 止まらない ' + JSON.stringify(status()));
  }
  function status() {
    const f = g.field;
    return {
      scene: g.scene, area: g.areaId, pos: f ? f.pos() : null, dir: f?.player.dir, flow: g.flow, layer: UI.hasLayer(), busy: f?.busy || null,
      held: f?.gs.held || null, gold: g.save?.gold, clock: g.save?.clock, goal: g.save ? nextGoal(g.save)?.id || 'done' : null,
      flags: g.save ? Object.keys(g.save.flags) : [], party: g.save ? g.save.party.map((u) => { const m = g.save.monsters[u]; return `${m.sp}:${m.lv}:${m.hp}`; }) : [],
      battle: g.battle ? { turn: g.battle.turn, kind: g.battle.kind, over: g.battle.over } : null, render: g.R.stats(),
    };
  }
  const run = (fn) => new Promise((res, rej) => { g.flowRun(async () => { try { res(await fn()); } catch (e) { rej(e); } }); });
  const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

  // 1つの場所まで歩く(本物の walkTo。魔物に触れたら戦闘 → 自動なら勝ってから歩きなおす)
  async function walk(goal, tries = 25) {
    const startArea = g.areaId;
    for (let i = 0; i < tries; i++) {
      await waitIdle();
      if (!g.field) return 'left';
      if (g.areaId !== startArea) return 'left'; // 出口でエリアを出た
      if (same(g.field.pos(), goal)) return true;
      let ev = g.field.walkTo(goal);
      if (ev[0]?.t === 'noPath') {
        // field の経路は出口・ランプ台を通らない。grid の経路で1マスずつ
        const p = G.findPath(g.field.view, g.field.gs, g.field.pos(), (l, x, z) => l === goal[0] && x === goal[1] && z === goal[2], 200000);
        if (!p) throw new Error('歩けない: ' + goal + ' から ' + g.field.pos());
        const nx = p[1];
        ev = g.field.walkTo(nx);
        if (ev[0]?.t === 'noPath') {
          const d = G.DIRS.findIndex(([dx, dz]) => g.field.player.x + dx === nx[1] && g.field.player.z + dz === nx[2]);
          if (d < 0) throw new Error('となりでない ' + nx);
          g.field.hold(d); await sleep(10);
          g.handle(g.field.update(400)); g.field.release();
          continue;
        }
      }
      g.handle(ev);
      await sleep(30);
    }
    await waitIdle();
    if (!g.field || g.areaId !== startArea) return 'left';
    if (!same(g.field.pos(), goal)) throw new Error('着かない: ' + goal + ' いま ' + g.field.pos());
    return true;
  }
  async function use(id) {
    await waitIdle();
    const ev = g.field.use(id);
    if (ev.some((e) => e.t === 'tooFar')) throw new Error('となりにいない: ' + id + ' ' + g.field.pos());
    g.handle(ev);
    await sleep(30);
    await waitIdle();
    return ev.map((e) => e.t);
  }

  // ---------------------------------------------------------------- ふつうに戦って育てる(通しプレイ用)
  const AREA_IDX = { village: 0, tsumiki: 1, forest: 2 };
  const top3 = () => g.save.party.slice(0, 3).map((u) => g.save.monsters[u]);
  function hpRatio() {
    const ms = top3();
    return ms.reduce((a, m) => a + Math.max(0, m.hp) / calcStats(g.db, m).hp, 0) / ms.length;
  }
  // 宿屋(ワタおかみ)に泊まる: 話す → 宿屋の窓の「とまる」を押す
  async function innStay() {
    await waitIdle();
    g.handle(g.field.tapObject('wata'));
    for (let i = 0; i < 600; i++) {
      const b = document.querySelector('.ui-inn .ui-btn--ink');
      if (b && !b.disabled) { b.click(); break; }
      await sleep(50);
    }
    await waitIdle();
  }
  // いちばん近い人形まで歩いて触れる(戦闘になる)。人形がいなければ false
  async function hunt() {
    const f = g.field;
    const pups = f.puppets.filter((p) => !p.rare && !(p.stun > 0));
    let best = null;
    for (const p of pups) {
      const path = G.findPath(f.view, f.gs, f.pos(), (l, x, z) => l === p.l && Math.abs(x - p.x) + Math.abs(z - p.z) === 1, 30000);
      if (path && (!best || path.length < best.n)) best = { p, n: path.length, end: path[path.length - 1] };
    }
    if (!best) return false;
    const b0 = g.save.stats.battles || 0;
    await walk(best.end, 3).catch(() => {});
    await waitIdle();
    if ((g.save.stats.battles || 0) > b0) return true;
    // となりに着いたら、人形の方へ1歩
    const p = g.field?.puppets.find((q) => q.id === best.p.id);
    if (p && g.field) {
      const d = G.DIRS.findIndex(([dx, dz]) => g.field.player.x + dx === p.x && g.field.player.z + dz === p.z);
      if (d >= 0) { g.field.hold(d); await sleep(30); g.handle(g.field.update(300)); g.field.release(); }
    }
    await waitIdle();
    return (g.save.stats.battles || 0) > b0;
  }
  async function backTo(areaId) {
    await waitIdle();
    if (g.areaId === areaId) return;
    if (areaId === 'tower') {
      if (g.areaId !== 'village') { g.debug.choices.push(0); await run(() => g.workbench()); await waitIdle(); }
      await walk([0, 23, 12]); await waitIdle();
      return;
    }
    g.debug.choices.push(Object.keys(AREA_IDX).filter((a) => g.save.flags[{ village: 'named', tsumiki: 'openTsumiki', forest: 'openForest' }[a]]).indexOf(areaId));
    await run(() => g.workbench());
    await waitIdle();
  }
  async function healTrip(areaId) {
    if (g.areaId !== 'village') { g.debug.choices.push(0); await run(() => g.workbench()); await waitIdle(); }
    await innStay();
    await backTo(areaId);
  }
  /**
   * そのエリアの魔物とふつうに戦って、台に出る3体がみな minLv になるまで育てる。
   * 手持ちが scoutTo 体より少なければスカウトもする。HP が heal より少なくなったら宿屋へ。負けたら宿屋で目覚めて、もどる
   */
  async function grind(areaId, { minLv = 5, scoutTo = 3, heal = 0.45, maxBattles = 80 } = {}) {
    g.debug.autoScout = scoutTo;
    let n = 0, lost = 0, idle = 0;
    const d0 = g.save.stats.defeats || 0;
    try {
      while (n < maxBattles) {
        const ms = top3();
        if (ms.length >= Math.min(3, scoutTo) && ms.every((m) => m.lv >= minLv)) break;
        if (g.areaId !== areaId) await backTo(areaId);
        if (hpRatio() < heal || top3().some((m) => m.hp <= 0)) { await healTrip(areaId); continue; }
        const fought = await hunt();
        if (!fought) {
          // 近くに人形がいない: 90 秒ぶん待つかわりに、エリアに入りなおして人形を出しなおす(ふつうの遊び手も出入りする)。塔は階をまたぐ人形に届かないことが多い
          if (++idle >= 2) { idle = 0; await run(() => g.enterArea(areaId, { entry: g.areas[areaId]?.entry || undefined, fresh: true })); await waitIdle(); n += 0.5; continue; }
          await sleep(300); g.handle(g.field?.update(2000) || []); n += 0.2; continue;
        }
        idle = 0;
        n++;
        // 仲間の並び: 強い3体を前へ(メニューの「ならび」と同じ関数)
        const order = g.save.party.slice().sort((a, b) => g.save.monsters[b].lv - g.save.monsters[a].lv);
        reorderParty(g.save, order);
      }
    } finally { g.debug.autoScout = 0; }
    lost = (g.save.stats.defeats || 0) - d0;
    return { battles: Math.round(n), lost, party: status().party };
  }

  const api = {
    ...core,
    grind, innStay, healTrip, backTo, hunt,
    ready: false,
    game: g,
    status, waitIdle, walk, use,
    // 自動モード: 会話は A を押しつづけ、選択肢は choices の順。戦闘はおまかせ。speed は歩く速さの倍率
    auto(on = true, { speed = 1 } = {}) { g.debug.auto = on; g.debug.speed = speed; return status(); },
    choices(list) { g.debug.choices.push(...list); },
    noEncounter(on = true) { g.debug.noEncounter = on; },
    timeScale(n) { g.debug.timeScale = n; },
    advanceTime(min) { g.save.clock = (g.save.clock + min) % 1440; if (g.field) g.handle(g.field.setClock(g.save.clock)); return g.save.clock; },
    press: (k) => UI.press(k),
    log: () => g.debug.log.slice(),
    // 場面
    newGame: (name = 'ピン') => run(() => g.newGame(name)),
    continueGame: () => run(() => g.continueGame()),
    goto: (area, o = {}) => run(() => g.enterArea(area, o)),
    workbench: () => run(() => g.workbench()),
    talkTo: async (id) => { await waitIdle(); g.handle(g.field.tapObject(id)); await sleep(50); await waitIdle(); return status(); },
    menu: () => g.openMenu(),
    dex: () => run(() => g.openDexUI()),
    // 戦闘をはじめる(野生 [{sp,lv}] か 'kageboushi' / 'tokeimori')
    battleWith: (who) => run(async () => {
      const B = await import('../core/battle.js');
      const enemies = typeof who === 'string' ? B.bossEnemies(g.db, who, g.rng) : B.wildEnemies(g.db, who, g.rng);
      return g.runBattle({ enemies, boss: typeof who === 'string' ? who : null });
    }),
    battleView: () => (g.battle ? getView(g.battle) : null),
    // ソルバーの手順(tools/solver/plans/<area>.json)を本物の操作で再生する
    async playPlan(areaId, targetId, { fresh = true } = {}) {
      const plans = await (await fetch('tools/solver/plans/' + areaId + '.json')).json();
      const plan = plans.targets[targetId];
      if (!plan) throw new Error('手順がない: ' + areaId + ' ' + targetId);
      await waitIdle();
      if (fresh || g.areaId !== areaId) await run(() => g.enterArea(areaId, { entry: g.areas[areaId]?.entry || undefined, fresh: true }));
      await waitIdle();
      const defeats0 = g.save.stats.defeats || 0;
      const done = [];
      for (const [i, st] of plan.steps.entries()) {
        if ((g.save.stats.defeats || 0) > defeats0) throw new Error(`負けて宿屋へ(手順${i}の前): ${JSON.stringify(status())}`);
        try {
          if (st.walk) await walk(st.walk);
          else if (st.use) await use(st.use);
          else if (st.exit) { await run(() => g.enterArea(areaId, { entry: g.area.entry })); await waitIdle(); }
          // reach: 着いていればよい
          done.push(i);
        } catch (e) { throw new Error(`手順${i} ${JSON.stringify(st)}: ${e.message}`); }
        if (g.areaId !== areaId && i < plan.steps.length - 1) break; // 出口でエリアを出た
      }
      await waitIdle();
      if ((g.save.stats.defeats || 0) > defeats0) throw new Error('負けて宿屋へ: ' + JSON.stringify(status()));
      return { steps: done.length, ...status() };
    },
  };
  return api;
}
