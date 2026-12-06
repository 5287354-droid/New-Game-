// ゲームの流れ: 場面の切り替え・フィールド ⇄ 戦闘・会話・お店・配合・メニュー・セーブ。
// 計算は src/core、フィールドの動きは src/field、表示は src/ui と描画のアダプター(./render.js)、音は ./audio.js。
import * as UI from '../ui/index.js';
import * as G from '../core/grid.js';
import { makeRng } from '../core/rng.js';
import { createMonster, calcStats, displayName, xpForLevel, usableSkills, partsOf, learnSkill, healFull } from '../core/stats.js';
import { createBattle, submit, autoAction, availableCommands, applyBattleResult, bossEnemies, wildEnemies, phaseFor, handFor, getView, forceFinish } from '../core/battle.js';
import { breedPreview, breedInSave, canBreed, BREED_MIN_LV } from '../core/breed.js';
import { newSave, createStore, exportText, importText } from '../core/save.js';
import { addItem, count, useFieldItem, shopList, buy, sell, sellPrice, addCaught, toBox, toParty, reorderParty, restAtInn, hasAbleMonster, isFieldItem, isBattleItem, partyMons } from '../core/inventory.js';
import { storyEvent, setFlag, has, areaOpen, nextGoal, advanceClock, completion, clockText, STARTERS } from '../core/story.js';
import { createField } from '../field/field.js';
import * as S from './script.js';
import * as A from './audio.js';

export const VERSION = '0.3';
const AREA_NAMES = { village: 'ネジマキ村', tsumiki: 'つみき野', forest: 'ランプの森', tower: 'ゼンマイ時計塔', workbench: '作業台' };
const BOX_AREAS = ['village', 'tsumiki', 'forest'];

export function createGame({ db, R, base = './' }) {
  const g = {
    db, R, store: createStore(), save: null, scene: 'boot', area: null, areaId: null, field: null, battle: null,
    rng: makeRng(Date.now() & 0xffff), flow: 0, areas: {}, settings: { quality: 'mid', bgm: 3, se: 3 },
    debug: { auto: false, choices: [], speed: 1, timeScale: 1, noEncounter: false, log: [] },
    keys: new Set(), run: false, lastHold: null, sessionMs: 0,
  };
  const dlg = UI.createDialog({ speed: 26 });
  const bossDefs = { kageboushi: true, tokeimori: true };

  // ---------------------------------------------------------------- 小さな道具
  const log = (...a) => { g.debug.log.push(a.join(' ')); if (g.debug.log.length > 200) g.debug.log.shift(); };
  async function loadArea(id) {
    if (!g.areas[id]) g.areas[id] = await (await fetch(base + 'data/areas/' + id + '.json')).json();
    return g.areas[id];
  }
  // 会話: 1行ずつ。自動(デバッグ)なら A を押しつづけ、選択肢は debug.choices の順に選ぶ
  async function say(line, opts = {}) {
    const o = typeof line === 'string' ? { text: line, name: opts.name } : { ...line };
    if (opts.code) o.code = opts.code;
    const p = dlg.say(o);
    if (g.debug.auto) {
      let done = false;
      p.then(() => { done = true; });
      let pressedChoice = false;
      while (!done) {
        await sleep(12);
        const items = o.choices ? document.querySelectorAll('.ui-dlg.is-choice .ui-dlg__choices .ui-sel') : [];
        if (items.length && !pressedChoice) {
          // 選択肢は番号で直接えらぶ(マウスの位置でカーソルが動いても同じ結果になるように)
          pressedChoice = true;
          const n = g.debug.choices.length ? g.debug.choices.shift() : 0;
          (items[n] || items[0]).click();
          continue;
        }
        if (!o.choices) UI.press('a');
        else if (!document.querySelector('.ui-dlg.is-choice')) UI.press('a');
      }
    }
    return p;
  }
  async function talk(lines, name) {
    let last;
    for (const l of lines) last = await say(typeof l === 'string' ? { name, text: l } : l);
    dlg.close();
    return last;
  }
  async function ask(text, choices, name, cancel) { const r = await say({ name, text, choices, cancel }); dlg.close(); return r; }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function flowRun(fn) {
    g.flow++;
    try { return await fn(); } catch (e) { console.error(e); } finally { g.flow--; }
  }
  function got(o) { return g.debug.auto ? Promise.resolve() : UI.showGot(o); }
  const itemName = (id) => db.items[id]?.name || id;

  // ---------------------------------------------------------------- 表示用のデータ
  function monView(mon, i) {
    const s = db.sp(mon.sp), st = calcStats(db, mon);
    const parts = {};
    for (const p of partsOf(db, mon)) parts[p.slot] = { label: p.def.label, stat: p.def.stat, pct: p.def.pct, trait: p.def.trait, skill: p.def.skill, ...(p.inherited ? { from: db.sp(p.from).name, star: p.star } : {}) };
    return {
      id: mon.uid || String(i), name: displayName(db, mon), species: s.name, lv: mon.lv, mat: s.mat, hp: mon.hp, maxHp: st.hp, mp: mon.mp, maxMp: st.mp,
      status: mon.status || undefined, color: s.color, stats: { atk: st.atk, def: st.def, spd: st.spd, int: st.int },
      xp: mon.xp, nextXp: xpForLevel(mon.lv + 1), gen: mon.gen, bonus: mon.bonus,
      skills: usableSkills(db, mon).map((k) => { const sk = db.sk(k); return { id: k, name: sk.name, el: sk.el, mp: sk.mp, part: !mon.skills.includes(k) }; }),
      parts,
    };
  }
  const bagView = () => Object.entries(g.save.bag).filter(([, n]) => n > 0).map(([id, n]) => {
    const it = db.items[id];
    return { id, name: it?.name || id, count: n, desc: it?.desc, price: sellPrice(it || {}), field: isFieldItem(it), target: it?.hpAll ? 'all' : it?.rev ? 'down' : isFieldItem(it) ? 'one' : 'none' };
  });
  const playTime = () => { const m = Math.floor((g.save?.playMs || 0) / 60000); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

  // ---------------------------------------------------------------- セーブ
  function snapshot() {
    const s = g.save;
    if (g.field && g.areaId) {
      const p = g.field.player;
      s.player = { ...s.player, area: g.areaId, l: p.l, x: p.x, z: p.z, dir: p.dir };
      s.areas[g.areaId] = g.field.leaveState();
    } else if (g.scene === 'workbench') s.player = { ...s.player, area: 'workbench' };
    return s;
  }
  function autosave() { if (!g.save) return; try { g.store.save(snapshot(), 'auto'); log('autosave'); } catch (e) { console.error(e); } }
  function manualSave() { try { g.store.save(snapshot(), 'manual'); return { ok: true, msg: 'セーブしました' }; } catch (e) { return { ok: false, msg: String(e.message) }; } }

  // ---------------------------------------------------------------- タイトル
  function title() {
    g.scene = 'title';
    g.field = null; g.areaId = null;
    A.bgm('title');
    UI.setArea('workbench');
    g.titleUI = UI.openTitle({
      hasSave: g.store.has('manual') || g.store.has('auto'), version: VERSION,
      onNew: () => { g.titleUI = null; flowRun(nameEntry); },
      onContinue: () => { g.titleUI = null; flowRun(continueGame); },
      onSettings: () => flowRun(settingsFromTitle),
    });
  }
  async function settingsFromTitle() {
    const q = await ask('画質を えらんでください', ['低', '中', '高'], '設定', 1);
    applySettings({ ...g.settings, quality: ['low', 'mid', 'high'][q ?? 1] });
    title();
  }
  function nameEntry() {
    return new Promise((res) => {
      UI.openNameEntry({ title: 'お名前シールに なまえを書く', initial: 'ピン', max: 6, onDone: (n) => { res(newGame(n)); }, onCancel: () => { title(); res(); } });
    });
  }
  function closeTitle() { if (g.titleUI) { try { g.titleUI.close(); } catch { /* もう閉じている */ } g.titleUI = null; } }
  async function newGame(name = 'ピン') {
    closeTitle();
    g.save = newSave(name);
    storyEvent(g.save, 'name', { name });
    await enterArea('village', { entry: 'home', quiet: true });
    await talk(S.INTRO);
    storyEvent(g.save, 'wake');
    autosave();
  }
  async function continueGame() {
    const s = g.store.loadLatest();
    if (!s) return title();
    await loadSave(s);
  }
  async function loadSave(s) {
    closeTitle();
    if (g.battle) return;
    g.save = s;
    const p = s.player || {};
    if (!p.area || p.area === 'workbench') return workbench();
    await enterArea(p.area, { at: [p.l, p.x, p.z], dir: p.dir });
  }

  // ---------------------------------------------------------------- エリア
  async function enterArea(id, o = {}) {
    if (g.battle) return;
    if (g.field && g.areaId) g.save.areas[g.areaId] = g.field.leaveState();
    const area = await loadArea(id);
    const state = o.fresh ? { ...(g.save.areas[id] || {}), gs: G.newGimmickState(area) } : g.save.areas[id];
    const f = createField(area, {
      state, flags: g.save.flags, abilities: g.save.abilities, clock: g.save.clock, rng: g.rng,
      beat: () => A.beatNo(), entry: o.at ? undefined : (o.entry || area.entry), at: o.at ? { l: o.at[0], x: o.at[1], z: o.at[2] } : undefined, dir: o.dir,
      monsters: !g.debug.noEncounter,
    });
    g.field = f; g.area = area; g.areaId = id; g.scene = 'field';
    g.save.player = { ...g.save.player, area: id };
    if (!g.save.areas[id]) g.save.areas[id] = f.leaveState();
    R.showArea(f.view, f.gs, { opened: f.state.opened, player: f.pos(), dir: f.player.dir });
    R.setPuppets(f.puppets);
    R.setHeld(f.gs.held);
    UI.setArea(id);
    A.bgm(area.bgm || id);
    handle(f.update(0));
    if (!o.quiet && !g.debug.auto) UI.showAreaPlate(id, { floor: id === 'tower' ? (f.player.l + 1) + 'F' : undefined });
    if (!o.noSave) autosave();
    log('enter', id, f.pos().join(','));
  }

  // ---------------------------------------------------------------- 作業台(箱を選ぶ)
  async function workbench() {
    if (g.field && g.areaId) { g.save.areas[g.areaId] = g.field.leaveState(); }
    g.field = null; g.areaId = null; g.scene = 'workbench';
    UI.setArea('workbench');
    A.bgm('workbench');
    autosave();
    const opts = BOX_AREAS.filter((a) => areaOpen(g.save, a));
    const labels = opts.map((a) => AREA_NAMES[a] + (a === 'village' ? '(工房・宿屋)' : ''));
    const i = await ask('作業台の上に、ジオラマの箱が ならんでいる。どの箱へ 入る?', labels, '作業台');
    const id = opts[i ?? 0] || 'village';
    await enterArea(id, { entry: 'south' });
  }

  // ---------------------------------------------------------------- フィールドの出来事
  function handle(ev) {
    if (!ev || !ev.length) return;
    const f = g.field;
    let pups = false, refresh = false, markers = false;
    const flows = [];
    for (const e of ev) {
      switch (e.t) {
        case 'move': R.setPlayer(e.to, e.dir, e.dur); stepSound(e.to); break;
        case 'turn': R.setPlayer(f.pos(), e.dir, 0); break;
        case 'stairs': R.setPlayer(e.to, f.player.dir, 0); onFloor(e.to[0]); break;
        case 'fall': R.setPlayer(e.back, f.player.dir, 160); A.sfx('fall'); break;
        case 'pushed': R.setPlayer(e.to, f.player.dir, 160); break;
        case 'rotate': refresh = true; A.sfx(e.kind === 'disc' ? 'turntable' : 'tick'); if (e.puppets?.length) pups = true; break;
        case 'gearHalf': A.sfx('gear'); break;
        case 'lamp': refresh = true; A.sfx('lamp'); break;
        case 'pick': markers = true; A.sfx('pickup'); break;
        case 'place': refresh = true; A.sfx('place'); break;
        case 'flag': flows.push(() => onFlag(e.flag)); break;
        case 'spawn': case 'despawn': case 'puppetMove': case 'puppetTurn': pups = true; break;
        case 'chest': flows.push(() => onChest(e)); markers = true; break;
        case 'chestEmpty': flows.push(() => talk(['からっぽだ。'])); break;
        case 'talk': flows.push(() => onTalk(e)); break;
        case 'read': flows.push(() => onRead(e)); break;
        case 'encounter': flows.push(() => onEncounter(e)); break;
        case 'boss': flows.push(() => onBoss(e)); break;
        case 'goal': flows.push(() => onGoal(e)); break;
        case 'exit': flows.push(() => onExit(e)); break;
        case 'exitClosed': flows.push(() => talk([S.EXIT_CLOSED[e.needFlag] || 'まだ 通れない。'])); break;
        case 'say': if (e.key === 'dropFirst') flows.push(() => talk(['部品を置いてから 出よう。'])); break;
        case 'gimmickFail': flows.push(() => talk([S.GIMMICK_FAIL[e.msg] || 'うまく いかない。'])); break;
        case 'lost': break;
        default: break;
      }
    }
    if (refresh) R.refresh(f.gs, f.state.opened);
    else if (markers) R.refreshMarkers(f.gs, f.state.opened);
    R.setHeld(f.gs.held);
    if (pups || refresh) R.setPuppets(f.puppets);
    if (flows.length) flowRun(async () => { for (const fn of flows) await fn(); });
  }
  let stepN = 0;
  function stepSound([l, x, z]) {
    if (stepN++ % 2) return;
    const L = g.area.levels[l];
    A.sfx('step', { ground: L.t[z * L.w + x] });
  }
  function onFloor(l) {
    if (g.areaId !== 'tower') return;
    const n = l + 1;
    if (n >= 2 && storyEvent(g.save, 'floor', { n }).set.length) {
      if (!g.debug.auto) UI.showAreaPlate('tower', { floor: n + 'F' });
      autosave();
    }
  }
  async function onFlag(flag) {
    if (flag === 'openTower') {
      storyEvent(g.save, 'openTower');
      await talk(['ガチン! ……扉の歯車が まわりだした。'], S.NAMES.zen);
    } else storyEvent(g.save, 'place', { id: flag }) || setFlag(g.save, flag);
    log('flag', flag);
  }
  async function onChest(e) {
    if (e.book) { g.save.books = [...new Set([...(g.save.books || []), e.book])]; }
    if (e.item) {
      addItem(g.save, e.item, e.qty || 1);
      A.sfx('chest');
      await got({ name: itemName(e.item), count: e.qty || 1, kind: e.shelf ? 'item' : 'chest', desc: db.items[e.item]?.desc });
      if (g.debug.auto) log('got', e.item);
      else await talk([`${itemName(e.item)}${(e.qty || 1) > 1 ? ' ×' + e.qty : ''} を 手に入れた!`]);
    }
    if (e.flag) setFlag(g.save, e.flag);
  }
  async function onRead(e) {
    const role = e.role;
    if (role === 'breed') return openBreedUI();
    if (role === 'storage') return openStorageUI();
    if (role === 'shop') return openShopUI();
    if (role === 'inn') return openInnUI();
    if (e.text === 'beaten') return talk(['もう、ここには だれもいない。']);
    if (e.book) g.save.books = [...new Set([...(g.save.books || []), e.book])];
    if (e.text) return talk([e.text]);
  }

  // ---------------------------------------------------------------- 人と話す
  async function onTalk(e) {
    const f = g.save.flags;
    const name = e.name;
    switch (e.role) {
      case 'master': return talkMaster(name);
      case 'chief': {
        const r = storyEvent(g.save, 'talkChief');
        await talk(r.say === 'chief.hint' ? S.CHIEF.hint(f) : S.CHIEF[r.say] || S.CHIEF.hint(f), name);
        if (r.set.length) autosave();
        return;
      }
      case 'towerGuard': return talk(S.ZEN(f), name);
      case 'shop': await talk([S.SHOP.hello], name); return openShopUI();
      case 'inn': return openInnUI(name);
      default: return talk(e.lines.length ? e.lines : ['……'], name);
    }
  }
  async function talkMaster(name) {
    if (!has(g.save, 'gotStarter')) {
      await talk(S.MASTER['bolt.starter'], name);
      const i = await ask(S.MASTER.starterPick, STARTERS.map((s) => S.MASTER.starterDesc[s]), name);
      const sp = STARTERS[i ?? 0];
      const mon = createMonster(db, { sp, lv: 5, rng: g.rng, born: 'starter', shiny: false });
      addCaught(g.save, mon);
      storyEvent(g.save, 'starter', { sp });
      A.jingle('scout');
      await got({ name: db.sp(sp).name, kind: 'key', head: 'なかまに なった!' });
      await talk([`${db.sp(sp).name}が なかまに なった!`, ...S.MASTER.starterAfter], name);
      autosave();
      return;
    }
    const r = storyEvent(g.save, 'talkBolt');
    if (r.say === 'bolt.tweezers' || r.say === 'bolt.breed') { await talk(S.MASTER[r.say], name); autosave(); return; }
    if (has(g.save, 'ending')) await talk(S.MASTER.ending, name);
    else await talk(S.MASTER[r.say] || S.MASTER['bolt.hint'], name);
    const opts = ['預かり棚', ...(has(g.save, 'breedUnlocked') ? ['配合台'] : []), 'やめる'];
    const i = await ask('なにをする?', opts, name, opts.length - 1);
    if (opts[i] === '預かり棚') return openStorageUI();
    if (opts[i] === '配合台') return openBreedUI();
  }

  // ---------------------------------------------------------------- お店・宿屋・預かり
  function waitClose(open) { return new Promise((res) => open(res)); }
  function openShopUI() {
    const stock = () => shopList(db, g.save).map((it) => ({ id: it.id, name: it.name, price: it.price, desc: it.desc }));
    return waitClose((done) => UI.openShop({
      name: S.SHOP.name, money: g.save.gold, stock: stock(), bag: bagView(),
      onBuy: (id, n) => { const r = buy(db, g.save, id, n); if (r.ok) A.sfx('buy'); return { ok: r.ok, money: g.save.gold, bag: bagView(), msg: r.ok ? 'まいど!' : { gold: 'おかねが たりない', full: 'もう もてない' }[r.why] || 'うれない' }; },
      onSell: (id, n) => { const r = sell(db, g.save, id, n); return { ok: r.ok, money: g.save.gold, bag: bagView(), msg: r.ok ? 'まいど!' : 'それは うれない' }; },
      onClose: done,
    }));
  }
  function openInnUI(name) {
    return waitClose((done) => UI.openInn({
      name: S.INN.name, price: 0, money: g.save.gold, party: partyMons(g.save).map(monView),
      onStay: () => { restAtInn(db, g.save, 'village'); if (g.field) g.field.setClock(g.save.clock); A.sfx('heal'); const r = manualSave(); autosave(); return { ok: true, msg: S.INN.after + (r.ok ? '' : '(セーブできなかった)') }; },
      onClose: done,
    }));
  }
  function openStorageUI() {
    const views = () => ({ party: g.save.party.map((u) => monView(g.save.monsters[u])), box: g.save.box.map((u) => monView(g.save.monsters[u])) });
    return waitClose((done) => UI.openStorage({
      ...views(), maxParty: 6,
      onMove: (from, i) => {
        const r = from === 'party' ? toBox(g.save, g.save.party[i]) : toParty(g.save, g.save.box[i]);
        return { ok: r.ok, ...views(), msg: r.ok ? '' : { last: '最後の1体は あずけられない', partyFull: '手持ちが いっぱい', boxFull: '棚が いっぱい' }[r.why] };
      },
      onClose: done,
    }));
  }
  function openBreedUI() {
    if (!has(g.save, 'breedUnlocked')) return talk(['配合台。親方に 教わってから 使おう。']);
    const all = [...g.save.party, ...g.save.box];
    const cands = all.map((u) => ({ ...monView(g.save.monsters[u]), id: u }));
    const items = ['goldscrew', 'screw'].filter((id) => count(g.save, id) > 0);
    const useItems = items.length ? [items[0]] : [];
    return waitClose((done) => UI.openBreed({
      candidates: cands, minLv: BREED_MIN_LV, maxParts: useItems.length ? 1 + db.it(useItems[0]).breed.extraPart : 1, maxSkills: 2,
      predict: (a, b) => {
        const A1 = g.save.monsters[a], B1 = g.save.monsters[b];
        const p = breedPreview(db, A1, B1, { flags: g.save.flags, items: useItems, save: g.save });
        if (!p.child) return { ok: false, reason: 'この2体は 配合できない', species: { name: '???', mat: 'tin' }, stats: {}, native: {} };
        const s = db.sp(p.child.id);
        const tmp = createMonster(db, { sp: s.id, lv: 1, bonus: p.bonus, shiny: false });
        const st = calcStats(db, tmp);
        return {
          ok: p.ok, reason: { lv: `Lv${BREED_MIN_LV} から`, same: '同じ魔物', noBreed: '配合できない' }[p.why],
          species: { name: s.name, mat: s.mat, body: s.body, no: s.no }, stats: st, bonus: p.bonus, gen: p.gen,
          native: Object.fromEntries(['head', 'back', 'tail'].map((k) => [k, { label: s.parts[k].label }])),
          skills: p.skillChoices.map((k) => ({ id: k, name: db.sk(k).name, el: db.sk(k).el })),
          note: p.child.special ? p.child.special.hint : null,
        };
      },
      onConfirm: ({ a, b, parts, skills }) => {
        const r = breedInSave(db, g.save, a, b, { parts, skills, items: useItems, rng: g.rng });
        if (!r.ok) return { name: '失敗' };
        A.jingle('breed');
        if (r.newParts.some((p) => p.gold)) A.sfx('kintsugi');
        return { name: db.sp(r.child.sp).name, species: { name: db.sp(r.child.sp).name }, uid: r.uid };
      },
      onDone: () => { autosave(); },
      onClose: done,
    }));
  }

  // ---------------------------------------------------------------- 戦闘
  function encounterEnemies(e) {
    const rule = g.area.spawns?.[e.rule];
    const list = [{ sp: e.species, lv: e.lv }];
    for (let i = 1; i < (e.count || 1) && rule; i++) {
      const tot = rule.species.reduce((a, [, w]) => a + w, 0);
      let r = g.rng.next() * tot, sp = rule.species[0][0];
      for (const [id, w] of rule.species) { if ((r -= w) < 0) { sp = id; break; } }
      list.push({ sp, lv: g.rng.int(rule.lv[0], rule.lv[1]) });
    }
    return wildEnemies(db, list, g.rng, e.shinyRate);
  }
  async function onEncounter(e) {
    const enemies = encounterEnemies(e);
    const first = e.first === 'player' ? 'ally' : e.first === 'enemy' ? 'enemy' : null;
    const res = await runBattle({ enemies, first, puppet: e.puppet });
    return afterBattle(res, e.puppet);
  }
  async function onBoss(e) {
    A.sfx('alarm');
    await talk(S.BOSS[e.species]?.before || ['……!'], db.sp(e.species).name);
    const res = await runBattle({ enemies: bossEnemies(db, e.species, g.rng), boss: e.species });
    if (res === 'win') {
      storyEvent(g.save, e.flag);
      await talk(S.BOSS[e.species]?.after || [], db.sp(e.species).name);
      autosave();
    }
    return afterBattle(res, null);
  }
  async function afterBattle(res, puppet) {
    const f = g.field;
    if (!f) return;
    const map = { win: 'win', scout: 'scout', escape: 'flee', lose: 'lose', timeout: 'flee' };
    const ev = f.battleEnd(puppet, map[res] || 'flee');
    if (res === 'lose') {
      const lost = ev.find((x) => x.t === 'lost');
      if (lost) g.save.areas[g.areaId] = lost.state;
      g.field = null;
      await talk(['……目の前が まっしろに なった。', 'ワタおかみの 宿屋で 目をさました。']);
      await enterArea(g.save.lastInn || 'village', { at: innSpot() });
      return;
    }
    A.bgm(g.area.bgm || g.areaId, { restart: true });
    R.setPuppets(f.puppets);
    handle(ev);
  }
  function innSpot() {
    const v = g.areas.village;
    const wata = v.objects.find((o) => o.id === 'wata');
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]]) {
      const c = G.cell(v, G.newGimmickState(v), 0, wata.x + dx, wata.z + dz);
      if (G.walkable(c)) return [0, wata.x + dx, wata.z + dz];
    }
    return [0, v.entries.home.x, v.entries.home.z];
  }

  // UI の札の場所: p0 p1 = 前列、p2 = 後列 / f0 f1 f2
  const slotOf = (b, key) => { const u = b.units[key]; const i = b.field[u.side].indexOf(key); return i < 0 ? null : (u.side === 'ally' ? 'p' : 'f') + i; };
  const unitAt = (b, slot) => b.units[b.field[slot[0] === 'p' ? 'ally' : 'enemy'][+slot[1]]];
  function slotView(b, side, i) {
    const k = b.field[side][i];
    if (!k) return null;
    const u = b.units[k];
    return { id: (side === 'ally' ? 'p' : 'f') + i, name: u.name, lv: u.mon.lv, mat: u.mat, hp: u.hp, maxHp: u.maxHp, mp: u.mp, maxMp: u.maxMp, row: i === 2 ? 'back' : 'front', status: u.status?.id, boss: u.isBoss };
  }
  function renderSlots(b) {
    const out = {};
    for (const side of ['ally', 'enemy']) for (let i = 0; i < 3; i++) {
      const k = b.field[side][i];
      out[(side === 'ally' ? 'a' : 'e') + i] = k ? { id: k, mon: b.units[k].mon, alive: b.units[k].alive } : null;
    }
    return out;
  }
  const fxSlot = (b, key) => { const u = b.units[key]; const i = b.field[u.side].indexOf(key); return i < 0 ? null : (u.side === 'ally' ? 'a' : 'e') + i; };

  async function runBattle({ enemies, first = null, boss = null, puppet = null }) {
    const allies = partyMons(g.save);
    if (!hasAbleMonster(g.save)) for (const m of allies) healFull(db, m);
    const b = createBattle(db, { allies, enemies, rng: g.rng, bag: g.save.bag, first, flags: g.save.flags });
    g.battle = b; g.scene = 'battle';
    A.bgm(boss === 'tokeimori' ? 'boss' : boss ? 'nushi' : 'battle', { restart: true });
    R.enterBattle(renderSlots(b), g.area?.accent);
    const views = (side) => [0, 1, 2].map((i) => slotView(b, side, i)).filter(Boolean);
    const ui = UI.createBattleUI({ allies: views('ally'), foes: views('enemy'), turn: 1 });
    g.battleUI = ui;
    const fast = () => g.debug.auto;
    const anchorTimer = setInterval(() => { const a = R.anchors(); const m = {}; for (const [k, v] of Object.entries(a)) m[(k[0] === 'a' ? 'p' : 'f') + k[1]] = v; ui.setAnchors(m); }, 100);
    const msg = (t, hold = 450) => (fast() ? Promise.resolve() : ui.message(t, { hold }));
    const nm = (key) => { const u = b.units[key]; return u.side === 'enemy' ? (b.kind === 'boss' && u.isBoss ? u.name : 'てきの ' + u.name) : u.name; };
    const syncAll = () => {
      for (const side of ['ally', 'enemy']) for (let i = 0; i < 3; i++) {
        const v = slotView(b, side, i);
        if (v) { try { ui.setMon(v.id, { hp: Math.max(0, v.hp), mp: v.mp, status: v.status || null }); } catch { /* 札がない場所 */ } }
      }
    };
    const replaceAll = () => {
      for (const side of ['ally', 'enemy']) for (let i = 0; i < 3; i++) { const v = slotView(b, side, i); if (v) { try { ui.replace(v.id, v); } catch { /* 札がない */ } } }
      R.setBattleSlots(renderSlots(b));
    };
    const phaseUI = (turn) => {
      if (b.rule === 'kageboushi') ui.setPhase({ lamp: { now: phaseFor(b, turn), next: [phaseFor(b, turn + 1), phaseFor(b, turn + 2)] } });
      if (b.rule === 'tokeimori') { const hnd = handFor(turn); ui.setPhase({ clock: { hand: hnd, nextIn: hnd === 1 || hnd === 3 ? 1 : 2 } }); }
    };

    async function play(ev) {
      for (const e of ev) {
        const s = e.target && b.units[e.target] ? slotOf(b, e.target) : null;
        switch (e.type) {
          case 'start':
            await msg(b.kind === 'boss' ? `${nm(b.roster.enemy[0])}が あらわれた!` : `やせいの ${b.units[b.roster.enemy[0]].name}${b.roster.enemy.length > 1 ? 'たち' : ''}が あらわれた!`, 700);
            if (e.first === 'ally') await msg('先手を とった!'); else if (e.first === 'enemy') await msg('後ろから おそわれた!');
            break;
          case 'turnStart': ui.setTurn(e.turn); phaseUI(e.turn); if (e.phase === 'shadow') await msg('ランプが 影を落とした……'); break;
          case 'phase': if (e.forced) await msg('光の粒で、つぎのターンは 光になる!'); phaseUI(b.turn + (e.forced ? 0 : 1)); break;
          case 'trait': if (e.trait === 'rattle') await msg('鈴の音が ひびいた!'); break;
          case 'surprised': break;
          case 'reinforce': replaceAll(); await msg(`${b.units[e.unit].name}が かけつけた!`); break;
          case 'action': R.battleFx('act', fxSlot(b, e.actor)); await msg(e.skill === 'attack' ? `${nm(e.actor)}の こうげき!` : `${nm(e.actor)}の ${e.name}!`); break;
          case 'fail': await msg(e.why === 'mp' ? 'MP が たりない!' : 'うまく 出せない!'); break;
          case 'cantAct': await msg(`${nm(e.actor)}は ねむっている……`); break;
          case 'wait': break;
          case 'miss': if (s) ui.pop(s, 0, 'miss'); A.sfx('miss'); await msg('はずれた!', 250); break;
          case 'damage': {
            if (s) ui.pop(s, e.amount, e.crit ? 'crit' : e.elem > 1 ? 'weak' : e.elem < 1 ? 'resist' : 'dmg', { newHp: e.hp });
            R.battleFx('hit', fxSlot(b, e.target)); A.sfx(e.elem > 1 || e.crit ? 'hitWeak' : 'hit');
            if (e.crit) await msg('急所に 当たった!', 250); else if (e.elem > 1) await msg('こうかは ばつぐんだ!', 250); else await (fast() ? 0 : sleep(260));
            break;
          }
          case 'endure': await msg(`${nm(e.target)}は つぎはぎで ふんばった!`); break;
          case 'faint': R.battleFx('faint', fxSlot(b, e.target)); A.sfx('faint'); await msg(`${nm(e.target)}は たおれた!`); break;
          case 'heal': if (s && e.amount > 0) ui.pop(s, e.amount, 'heal', { newHp: e.hp }); if (e.amount > 0) A.sfx('heal'); break;
          case 'status': await msg(`${nm(e.target)}は ${{ sleep: 'ねむって', burn: 'こげて', stain: 'しみに', rust: 'さびて' }[e.status]}しまった!`); break;
          case 'statusBlocked': await msg(e.why === 'immune' ? `${nm(e.target)}には きかない!` : 'もう かかっている!'); break;
          case 'statusMiss': await msg('きかなかった!', 250); break;
          case 'statusEnd': case 'wake': case 'cure': await msg(`${nm(e.target)}は もとに もどった!`, 250); break;
          case 'buff': await msg(`${nm(e.target)}の ${{ atk: 'こうげき', def: 'まもり', spd: 'すばやさ', int: 'かしこさ', eva: 'かくれみ' }[e.stat] || e.stat}が ${e.by >= 1 ? '上がった' : '下がった'}!`, 300); break;
          case 'buffEnd': break;
          case 'shield': await msg(`${nm(e.target)}の前に 紙の盾!`, 300); break;
          case 'shieldBreak': break;
          case 'guard': await msg(`${nm(e.actor)}は ${nm(e.target)}を かばっている!`, 300); break;
          case 'cover': await msg(`${nm(e.by)}が かわりに うけた!`, 250); break;
          case 'swap': case 'enter': case 'advance': replaceAll(); break;
          case 'rotate': replaceAll(); A.sfx('turntable'); await msg('台が回って、前と後ろが 入れかわった!'); break;
          case 'item': if (e.item !== 'varnish' || e.actor) await msg(`${itemName(e.item)}を つかった!`, 300); break;
          case 'revive': replaceAll(); if (s) ui.pop(s, e.hp, 'heal', { newHp: e.hp }); break;
          case 'mp': if (s) ui.pop(s, e.amount, 'mp'); break;
          case 'varnish': await msg('ニスで つやつや! スカウトしやすくなった', 300); break;
          case 'scout': {
            await msg('スカウト!……' + '…'.repeat(e.shakes), 500);
            if (!e.success) await msg(e.chance === 0 ? 'この あいては スカウトできない!' : 'にげられた!');
            break;
          }
          case 'run': await msg(e.success ? 'うまく にげきれた!' : e.why === 'boss' ? 'ぬしからは にげられない!' : 'にげられなかった!'); break;
          case 'burnTick': if (s) ui.pop(s, e.amount, 'dmg', { newHp: e.hp }); break;
          case 'flee': break;
          case 'end': break;
        }
      }
      syncAll();
    }

    await play(b.startEvents);
    let guard = 0;
    while (!b.over && guard++ < 300) {
      const cmds = {};
      const actors = b.field.ally.filter((k) => k && b.units[k].alive);
      if (!g.debug.auto && !(b.turn === 0 && b.first === 'enemy')) {
        for (let i = 0; i < actors.length && !g.debug.auto; i++) {
          const key = actors[i];
          const r = await askOne(b, ui, key, i > 0);
          if (r === 'back') { i = Math.max(-1, i - 2); continue; }
          cmds[key] = r;
          if (r.cmd === 'run' || r.cmd === 'scout') break;
        }
      }
      const ev = submit(b, cmds);
      await play(ev);
    }
    clearInterval(anchorTimer);
    if (!b.over) forceFinish(b, 'lose');
    const res = b.result.outcome;
    // 結果
    if (res === 'win') { A.bgm(null, { fade: 0.3 }); A.jingle('victory'); if (!fast()) await ui.banner('勝った!', { kind: 'win' }); }
    if (res === 'scout') { A.jingle('scout'); if (!fast()) await ui.banner('スカウト成功!', { kind: 'scout' }); }
    if (res === 'lose') { if (!fast()) await ui.banner('負けた……', { kind: 'lose' }); }
    const more = applyBattleResult(db, g.save, b);
    for (const e of more) {
      if (e.type === 'levelUp') { A.jingle('levelup'); await msg(`${b.units[e.unit].name}は Lv${e.lv}に 上がった!`, 500); }
      if (e.type === 'learn') await msg(`${b.units[e.unit].name}は ${db.sk(e.skill).name}を おぼえた!`, 500);
      if (e.type === 'gold' && e.amount) await msg(`${e.amount} G を 手に入れた`, 300);
      if (e.type === 'caught') await msg(`${db.sp(e.sp).name}が なかまに なった!${e.where === 'box' ? '(工房の預かり棚へ)' : ''}`, 700);
      if (e.type === 'defeat') await msg(`おかねを ${e.goldLost} G おとした……`, 500);
    }
    ui.destroy();
    R.leaveBattle();
    g.battle = null; g.battleUI = null; g.scene = g.field ? 'field' : 'workbench';
    for (const e of more) if (e.type === 'learnFull') await learnFullFlow(b.units[e.unit].mon, e.skill);
    log('battle', res, b.turn);
    return res;
  }
  async function learnFullFlow(mon, skill) {
    const names = mon.skills.map((k) => db.sk(k).name);
    const i = await ask(`${displayName(db, mon)}は ${db.sk(skill).name}を おぼえたい。どれを わすれる?`, [...names, 'おぼえない'], null, names.length);
    if (i != null && i < names.length) learnSkill(mon, skill, i);
  }

  async function askOne(b, ui, key, canBack) {
    const av = availableCommands(b, key);
    const skills = av.skills.map((s) => {
      const sk = db.sk(s.id);
      return { id: s.id, name: sk.name, el: sk.el, mp: sk.mp || 0, kind: sk.kind, range: sk.range || 'ranged', target: sk.target === 'allies' ? 'allAllies' : sk.target, desc: sk.desc, part: s.part };
    });
    const items = av.items.map((id) => { const it = db.it(id); return { id, name: it.name, count: g.save.bag[id], target: it.hpAll ? 'all' : it.rev ? 'down' : it.scout || it.escape ? 'none' : 'ally' }; });
    const slot = slotOf(b, key);
    // おまかせ(デバッグの自動)に切りかわったら、コマンドの窓を閉じて自動で動く
    let stop = false;
    const toAuto = new Promise((res) => { const t = setInterval(() => { if (g.debug.auto || stop) { clearInterval(t); res({ cmd: 'auto' }); } }, 50); });
    const r = await Promise.race([ui.askCommand(slot, { skills, items, canScout: av.scout, canRun: av.run, canBack }), toAuto]);
    stop = true;
    if (r.cmd === 'auto') ui.cancel();
    const tk = (t) => (t && t !== 'all' && /^[pf]\d$/.test(t) ? unitAt(b, t)?.key : undefined);
    switch (r.cmd) {
      case 'back': return 'back';
      case 'attack': return { cmd: 'attack', target: tk(r.target) };
      case 'skill': return { cmd: 'skill', skill: r.skillId, target: tk(r.target) };
      case 'swap': return { cmd: 'swap', with: tk(r.swapWith) };
      case 'item': return { cmd: 'item', item: r.itemId, target: tk(r.target) };
      case 'scout': return { cmd: 'scout', target: tk(r.target) };
      case 'run': return { cmd: 'run' };
      default: return autoAction(b, key);
    }
  }

  // ---------------------------------------------------------------- ゴール・出口・エンディング
  async function onGoal(e) {
    if (e.flag === 'ending') return endingFlow();
    if (has(g.save, e.flag)) return talk(['つなぎ目は しっかり 留まっている。']);
    await talk(S.GOAL[e.id] || [e.text || 'ゴール!']);
    storyEvent(g.save, e.flag);
    autosave();
    const i = await ask('村に もどる?', ['もどる', 'まだ いる'], null, 1);
    if (i === 0) await enterArea('village', { entry: 'south' });
  }
  async function onExit(e) {
    const f = g.field;
    g.save.areas[g.areaId] = e.state;
    if (e.to === 'workbench') {
      if (g.areaId === 'village' && !has(g.save, 'gotStarter')) {
        f.busy = null;
        const ev = []; f.pushBack(ev, 'exitClosed');
        handle(ev);
        return talk([S.EXIT_CLOSED.gotStarter]);
      }
      return workbench();
    }
    A.sfx('door');
    return enterArea(e.to, { entry: e.entry });
  }
  async function endingFlow() {
    if (!has(g.save, 'beatTokeimori')) return;
    storyEvent(g.save, 'ending');
    A.bgm('ending');
    await talk(S.ENDING);
    const c = completion(db, g.save);
    if (!g.debug.auto) await UI.fx.banner('体験版は ここまで', { sub: `図鑑 ${c.caught}/${c.total}(${c.dexPct}%) ・ 部品表 ${c.parts}/${c.partsTotal}`, kind: 'done', hold: 2600 });
    await talk([`図鑑 ${c.caught} / ${c.total} しゅ(${c.dexPct}%)、部品表 ${c.parts} / ${c.partsTotal}(金 ${c.goldParts})。`, 'あそんでくれて ありがとう!']);
    autosave();
    if (!g.debug.auto) await openDexUI();
    const i = await ask('クリアの記録を セーブする?', ['セーブする', 'しない'], null, 1);
    if (i === 0) manualSave();
    A.bgm(g.area?.bgm || 'tower');
  }

  // ---------------------------------------------------------------- メニュー・図鑑・設定
  function openDexUI() {
    const state = {};
    for (const s of Object.values(db.species)) state[s.id] = g.save.dex.caught[s.id] ? 'caught' : g.save.dex.seen[s.id] ? 'seen' : 'unseen';
    return waitClose((done) => UI.openDex({ species: Object.values(db.species).sort((a, b) => a.no - b.no), state, bom: g.save.dex.parts, bodies: db.bodies, onClose: done }));
  }
  function openMenu() {
    if (!g.save || g.scene !== 'field') return;
    flowRun(() => new Promise((done) => {
      let openDex = false;
      UI.openMenu({
        money: g.save.gold, playTime: playTime(), place: (g.area?.name || '') + ' ' + clockText(g.save.clock) + ' — ' + (nextGoal(g.save)?.goal || 'クリアずみ'),
        party: partyMons(g.save).map(monView), items: bagView(),
        settings: { ...g.settings },
        onUseItem: (id, idx) => {
          const mon = idx != null ? partyMons(g.save)[idx] : null;
          const r = useFieldItem(db, g.save, id, mon);
          return { ok: r.ok, msg: r.ok ? `${itemName(id)}を つかった` : { noEffect: 'つかっても こうかがない', none: 'もっていない', notField: 'いまは つかえない' }[r.why], party: partyMons(g.save).map(monView), items: bagView() };
        },
        onSwap: (i, j) => { const o = g.save.party.slice(); [o[i], o[j]] = [o[j], o[i]]; reorderParty(g.save, o); return partyMons(g.save).map(monView); },
        onOpenDex: () => { openDex = true; },
        onSettings: (s) => applySettings(s),
        getExport: () => exportText(snapshot()),
        onImport: (t) => { try { const s = importText(t); setTimeout(() => flowRun(() => loadSave(s)), 50); return { ok: true, msg: '読みこみました' }; } catch (e) { return { ok: false, msg: '読みこめない: ' + e.message }; } },
        onSave: () => manualSave(),
        onClose: async () => { if (openDex) await openDexUI(); done(); },
      });
    }));
  }
  function applySettings(s) {
    g.settings = { ...g.settings, ...s };
    R.setQuality(g.settings.quality);
    A.setLevels({ bgm: Math.min(4, g.settings.bgm), se: Math.min(4, g.settings.se) });
    g.store.saveSettings(g.settings);
  }

  // ---------------------------------------------------------------- 入力
  const DIRKEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
  addEventListener('keydown', (e) => {
    if (DIRKEYS[e.key] && !e.repeat) g.keys.add(DIRKEYS[e.key]);
    if (e.key === 'x' || e.key === 'X' || e.key === 'Shift') g.run = true;
  });
  addEventListener('keyup', (e) => {
    if (DIRKEYS[e.key]) g.keys.delete(DIRKEYS[e.key]);
    if (e.key === 'x' || e.key === 'X' || e.key === 'Shift') g.run = false;
  });
  addEventListener('blur', () => { g.keys.clear(); g.run = false; });
  const fieldReady = () => g.scene === 'field' && g.field && !g.field.busy && g.flow === 0 && !UI.hasLayer();
  UI.setFallback((k) => {
    if (k === 'rotL') return R.rotateCam(-1);
    if (k === 'rotR') return R.rotateCam(1);
    if (!fieldReady()) return;
    if (k === 'a') handle(g.field.interact());
    if (k === 'menu') openMenu();
  });
  const pad = UI.createPad({ auto: true, onButton: (name, down) => {
    if (name === 'b') { g.run = down; return; }
    if (!down) return;
    if (name === 'rotL') R.rotateCam(-1);
    else if (name === 'rotR') R.rotateCam(1);
    else if (!fieldReady()) return;
    else if (name === 'a') handle(g.field.interact());
    else if (name === 'menu') openMenu();
  } });
  function dirFromKeys() {
    if (!g.keys.size) return null;
    const k = [...g.keys].pop();
    const { up, right } = R.gridDirs();
    const v = k === 'up' ? up : k === 'down' ? [-up[0], -up[1]] : k === 'right' ? right : [-right[0], -right[1]];
    return G.DIRS.findIndex(([dx, dz]) => dx === Math.round(v[0]) && dz === Math.round(v[1]));
  }
  // タップで歩く
  function tapAt(clientX, clientY) {
    if (!fieldReady() || !R.pick) return;
    const c = R.pick(clientX, clientY, g.field.player.l);
    if (!c) return;
    const [l, x, z] = c;
    const o = g.field.view.objects.find((q) => q.l === l && q.x === x && q.z === z && !['tree', 'arch', 'stairs', 'exit', 'decor'].includes(q.type));
    handle(o ? g.field.tapObject(o.id) : g.field.walkTo([l, x, z]));
  }

  // ---------------------------------------------------------------- 毎フレーム
  let last = performance.now();
  function tick(now) {
    const dtR = Math.min(100, now - last); last = now;
    const dt = dtR * (g.debug.speed || 1);
    if (fieldReady()) {
      const d = dirFromKeys();
      const hold = d == null || d < 0 ? null : d + (g.run ? 'r' : '');
      if (hold !== g.lastHold) { if (hold == null) g.field.release(); else g.field.hold(d, g.run); g.lastHold = hold; }
    } else if (g.lastHold != null && g.field) { g.field.release(); g.lastHold = null; }
    if (g.scene === 'field' && g.field && g.flow === 0 && !UI.hasLayer()) {
      handle(g.field.update(dt));
      const before = g.save.clock;
      advanceClock(g.save, dtR * g.debug.timeScale);
      if (Math.floor(before / 60) !== Math.floor(g.save.clock / 60)) handle(g.field.setClock(g.save.clock));
    }
    R.frame(dtR / 1000);
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- はじめる
  function start() {
    const s = g.store.loadSettings();
    const lv = A.getLevels();
    applySettings({ quality: s.quality || R.quality || 'mid', bgm: s.bgm ?? lv.bgm, se: s.se ?? lv.se });
    UI.setSfx((name, opt) => A.uiSfx(name, opt));
    UI.setMaterials(db.materials);
    requestAnimationFrame(tick);
    title();
  }

  Object.assign(g, {
    start, title, newGame, continueGame, loadSave, enterArea, workbench, handle, runBattle, openMenu, openDexUI, openBreedUI, openShopUI, openInnUI, openStorageUI,
    autosave, manualSave, snapshot, say, talk, flowRun, tapAt, fieldReady, loadArea, pad, dlg, endingFlow,
  });
  return g;
}
