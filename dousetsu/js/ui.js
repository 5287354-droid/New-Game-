// 画面(DOM)とキー・タップ入力。ゲームの状態は core.js が持つ。ここは見せるのと、入力を渡すだけ。
import { P, ITEMS, SKILLS, ENEMIES, levelFor, subForLevel, statsFor, REGULARS, SFX, EQUIP, gearText } from './params.js';
import { SLOT_NAME } from './registry.js';
import { MAPS, DIRV } from './maps.js';
import { KIKAKU } from './core.js';
import { Renderer } from './render.js';
import { apologyDelta } from './flame.js';
import { elemName, isOffline } from './battle.js';
import { T as TEMPLATES, REG_LINES } from './data/templates.js';
import { img, ready, eart, urlOf } from './assets.js';
import { CREW, PAIRS } from './data/crew.js';
import { charPath } from './data/enemyart.js';
import * as CR from './crew.js';
import * as CB from './crewbattle.js';
import * as LS from './listeners.js';
import { happenPick } from './happen.js';
import { REG_DEF } from './data/regulars.js';
import { typeLabel } from './types.js';
import { TITLES, kindName, evalPlan, autoPlan, tagsOf } from './edit.js';
import { boardLines } from './choice.js';
import * as DK from './desk.js';
import { P as PP } from './params.js';
import { INGR, TASTES } from './data/ch4/cook.js';
import { MUSIC } from './params.js';
import { perfectMs, goodMs, WORD, newTally } from './data/ch5/song.js';
import { ruleOf, reverseText } from './data/ch5/rules.js';

const $ = id => document.getElementById(id);
const SYNERGIES_OF = id => DK.SYNERGIES.filter(s => s.a === id || s.b === id).map(s => DK.DEVICES[s.a === id ? s.b : s.a].name).join('・');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 通知の種類(文面から見分けて、ラベルと色の線をつける)
function toastKind(t) {
  if (/お題クリア|撮れ高「/.test(t)) return { c: 'good', l: /撮れ高/.test(t) ? '撮れ高' : 'お題達成' };
  if (/お題失敗|器が小さい/.test(t)) return { c: 'bad', l: '失敗' };
  if (/お題/.test(t)) return { c: 'odai', l: 'お題' };
  if (/さん \d|壺から|銭 手に入れた/.test(t)) return { c: 'coin', l: '祈り銭' };
  if (/登録/.test(t)) return { c: 'sub', l: '登録' };
  if (/絆|思い出/.test(t)) return { c: 'bond', l: '絆' };
  if (/^ピコ「/.test(t)) return { c: 'pico', l: 'ピコ' };
  if (/熱量/.test(t)) return { c: 'heat', l: '熱量' };
  return { c: 'info', l: 'お知らせ' };
}
const TITLE_CHAT = [['名無しの村人', '待機'], ['まよい人', '初見です'], ['はは', 'ユウくん ケガしないでね', 'reg'], ['名無しの村人', 'ピコちゃん待ち'], ['まよい人', 'wktk'], ['名無しの村人', '今日は3人から始まるのか'], ['はは', 'お弁当たべた?', 'reg'], ['名無しの村人', '魔王てほんとに倒すんか']];
const TLC = { hajimari: '#adbc3a', uramori: '#56864c', boss: '#e0394c', interior: '#71ddee', kitsunezaka: '#e8a33d', mayoi_mae: '#5aa17d', mayoi_oku: '#9a86e0', kurogane: '#a5608b', haikou_ue: '#a5608b', haikou_shita: '#a5608b', sunadokei: '#f1c471', sunaumi: '#f1c471', iseki_ue: '#f1c471', iseki_oku: '#f1c471' };
// 顔(Faceset)の引き方:話し手の名前 → キャラ素材
const FACE_OF = { 'ユウ': 'Boy', 'ピコ': 'Spirit', '村長': 'OldMan2', '神官見習い': 'Monk', '係員': 'Inspector', '宿の人': 'Villager4', 'おばあさん': 'OldWoman', '男の子': 'Child', '子ども': 'Child', 'パン屋': 'Villager3', '農夫': 'Villager2', '名無しの村人': 'Villager', '村人': 'Villager', 'ミラ': 'Cavegirl', 'かえる亭': 'MaskFrog', '看板娘': 'Village6', '関所の役人': 'Samurai', '水車守': 'OldMan3', '旅人': 'Villager5', '宿の人': 'Villager4', 'ミナモ': 'Villager3', '通りすがりの編集者': 'Cavegirl', 'まよい人': 'Villager3', 'おばあさん': 'OldWoman', '男の子': 'Child', '子ども': 'Child' };
const FACE_ID = { yu: 'Boy', pico: 'Spirit', mira: 'Cavegirl' };
const faceUrl = id => { const c = CREW[id]; if (!c) return null; return urlOf(String(c.face).startsWith('swap:') ? charPath(c.face, 'Faceset.png') : `Actor/Character/${c.face}/Faceset.png`); };
const FLOWLV = { off: 0, few: 0.5, normal: 1, many: 1.7 }, FLOWCAP = { few: 3, normal: 6, many: 10 };
const FLOWCOL = { ouen: '#adbc3a', shiji: '#ef914f', arashi: '#e0394c', neta: '#a5608b', zatsu: '#f2eaf1', regular: '#71ddee' };
const FLOWNAME = { off: 'オフ', few: '少なめ', normal: 'ふつう', many: '多め' };

export class UI {
  constructor(game, sound) {
    game.choiceReady = () => !this.animating && !this.vs.showing && !this.frozen && !this.titleOn;   // 選択のシートを出してよい瞬間
    this.g = game; this.snd = sound; this.rd = new Renderer($('cv')); this.animating = false; this.bs = null; this.vs = { shake: {}, fx: [], floaters: [], dying: new Map(), last: null, showing: false };
    this.hold = null; this.lastHud = 0; this.lastT = performance.now(); this.menu = 'main'; this.cur = 0; this.pend = null; this.settings = game.store.meta().settings; if (!FLOWNAME[this.settings.flow]) this.settings.flow = 'normal'; this.flowAcc = 0; this.flowN = 0; this.keys = new Set();
    this.apoTimer = null; this.started = false; this.lastLiveV = 0; this.pv = null; this.pheat = 0; this.ghosts = []; this.seen = new Map(); this.ghostFor = null; this.pendingEnd = null; this.moveAt = 0; this.shots = { n: 0 };
  }
  init() {
    const g = this.g;
    g.slow = this.settings.speed === 'slow'; this.snd.setMute(!!this.settings.mute); $('app').classList.toggle('onehand', !!this.settings.oneHand);
    g.settings = this.settings; g.onEvent = (t, d) => this.onEvent(t, d);
    window.addEventListener('resize', () => this.resize()); this.resize();
    if (window.ResizeObserver) { let lw = 0, lh = 0; new ResizeObserver(() => { const st = $('stage'); if (st.clientWidth !== lw || st.clientHeight !== lh) { lw = st.clientWidth; lh = st.clientHeight; this.resize(); } }).observe($('stage')); }   // 舞台の大きさが変わったら(戦闘の欄、アドレスバー等)描画も合わせる
    $('feed').addEventListener('pointerdown', e => { const li = e.target.closest('li'); this.snd.unlock(); if (li && (li.classList.contains('gh') || li.dataset.id == null)) return; this.tapFeed(li ? +li.dataset.id : null, e); });   // うすい過去ログは触っても何も起きない(押し間違いにも数えない)
    $('dlg').addEventListener('pointerdown', e => { if (e.target.closest('button')) return; this.snd.unlock(); this.advance(); });
    const rel = e => { if (e.type === 'pointerup' || e.type === 'pointercancel' || e.type === 'lostpointercapture') { if (this.holdPtr == null || e.pointerId === this.holdPtr) { this.hold = null; this.holdPtr = null; this.keys.clear(); } /* 指を離しただけでは、タップ移動の行き先は消さない */ } else this.releaseInput(); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(t, rel, true);
    // 押した瞬間に開いた画面の行が、同じ指の「はなす」で押されてしまうのを防ぐ(行商人に話しただけで品を買ってしまった)
    const boxOf = e => e && e.closest && e.closest('#screen, #hsheet, #ctl .list'); let downBox = null, downAt = 0;
    document.addEventListener('pointerdown', e => { downBox = boxOf(e.target); downAt = e.timeStamp; }, true);
    document.addEventListener('click', e => { const b = boxOf(e.target); if (e.isTrusted && e.detail > 0 && b && !downBox && e.timeStamp - downAt < 1500) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    window.addEventListener('blur', rel); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.releaseInput(); this.g.autosave(); } }); window.addEventListener('pagehide', rel);
    $('stage').addEventListener('pointerdown', () => { this._skip && this._skip(); });
    $('cv').addEventListener('pointerdown', e => this.tapWorld(e));   // 画面のマスをタップすると、そこまで歩く(人や物なら、となりまで行って話す・調べる)
    document.addEventListener('keydown', e => this.onKey(e, true)); document.addEventListener('keyup', e => this.onKey(e, false));
    document.addEventListener('pointerdown', () => this.snd.unlock(), { once: true });
    requestAnimationFrame(t => this.loop(t));
    setInterval(() => { if (!document.hidden) this.g.save && (this.g.save.play.ms += 1000); }, 1000);
    this.initWood(); this.showTitle(); this.renderCtl();
  }
  // オフの会話枠: パックの DialogBox.png(木の枠)の本体だけを切り出して、9分割(border-image)の整数倍で使う
  initWood() {
    const im = img('Ui/Dialog/DialogBox.png'); const go = () => { try { const c = document.createElement('canvas'); c.width = 300; c.height = 50; c.getContext('2d').drawImage(im, 0, 8, 300, 50, 0, 0, 300, 50); document.documentElement.style.setProperty('--wood', `url(${c.toDataURL()})`); } catch (e) { /* なし */ } }; if (ready('Ui/Dialog/DialogBox.png')) go(); else im.addEventListener('load', go);
  }
  // 押しっぱなしの状態をすべて解除(戦闘や画面が変わって pointerup が届かないときの暴走を防ぐ)
  releaseInput() { this.hold = null; this.holdPtr = null; this.keys.clear(); this.stopPath(); }
  stopPath() { this.path = null; this.pathEnd = null; if (this.rd) this.rd.tapMark = null; }
  // ----- タップ移動 -----
  tapWorld(e) {
    const g = this.g; if (!g.save || g.battle || this.animating || g.dlg || g.screen || !g.canAct() || this.frozen) return;
    this.snd.unlock();
    const rd = this.rd, r = $('cv').getBoundingClientRect(); if (!r.width) return;
    const tx = Math.floor(((e.clientX - r.left) / r.width * rd.W + (rd.camX || 0)) / 16), ty = Math.floor(((e.clientY - r.top) / r.height * rd.H + (rd.camY || 0)) / 16);
    const M = g.M(); if (!M.inb(tx, ty)) return;
    const p = g.save.pos; if (tx === p.x && ty === p.y) { this.stopPath(); return; }
    const res = this.findPath(M, p.x, p.y, tx, ty);
    if (!res) { this.snd.sfx('cancel'); this.stopPath(); return; }
    this.path = res.dirs; this.pathEnd = res.act; this.moveAt = 0; rd.tapMark = { map: M.id, x: tx, y: ty };
  }
  // 話せる・調べられる・戦えるマスか(そこへは入らず、となりから向く)
  tapTarget(M, x, y) {
    const g = this.g; if (g.symbolAt(M.id, x, y) || g.actorAt(M.id, x, y)) return true;
    if (M.npcs.some(n => n.x === x && n.y === y && !g.npcGone(n))) return true;
    const t = M.things[x + ',' + y]; if (t && !g.isGone(M, x, y)) return true;
    return M.spots.some(q => q.x === x && q.y === y && q.mode === 'thing');
  }
  // 幅優先で最短の道。出入口(ワープ)と敵のマスは、行き先でなければ通らない
  findPath(M, sx, sy, tx, ty) {
    const g = this.g, act = this.tapTarget(M, tx, ty), goalOpen = !act && !g.isBlocked(M, tx, ty);
    if (!act && !goalOpen) return null;
    const D = [['down', 0, 1], ['up', 0, -1], ['left', -1, 0], ['right', 1, 0]], W = M.w, prev = new Map(), start = sx + sy * W; prev.set(start, null);
    const isGoal = (x, y) => act ? Math.abs(x - tx) + Math.abs(y - ty) === 1 : (x === tx && y === ty);
    const q = [[sx, sy]]; let end = isGoal(sx, sy) ? [sx, sy] : null;
    while (q.length && !end && prev.size < 6000) {
      const [x, y] = q.shift();
      for (const [d, dx, dy] of D) {
        const nx = x + dx, ny = y + dy, k = nx + ny * W; if (prev.has(k) || !M.inb(nx, ny)) continue;
        if (g.isBlocked(M, nx, ny) || g.symbolAt(M.id, nx, ny) || g.actorAt(M.id, nx, ny)) continue;
        if (M.warps[nx + ',' + ny] && !(nx === tx && ny === ty)) continue;
        if (M.flameGate && g.gateShut(M, nx, ny)) continue;
        prev.set(k, [x + y * W, d]); if (isGoal(nx, ny)) { end = [nx, ny]; break; } q.push([nx, ny]);
      }
    }
    if (!end) return null;
    const dirs = []; let k = end[0] + end[1] * W; while (prev.get(k)) { const [pk, d] = prev.get(k); dirs.unshift(d); k = pk; }
    let face = null; if (act) face = D.find(([, dx, dy]) => end[0] + dx === tx && end[1] + dy === ty)[0];
    return { dirs, act: face };
  }
  // 1 マスずつ進む(十字キーと同じ速さ)。最後に向きを変えて、話す・調べる・戦う
  stepPath() {
    const g = this.g;
    if (this.path.length) { const d = this.path.shift(); const r = g.walk(d); if (r.moved) this.moveAt = performance.now(); if (!r.moved || r.warp || g.dlg || g.screen || g.battle) { this.stopPath(); this.renderAll(); } return; }
    const f = this.pathEnd; this.stopPath();
    if (f) { const r = g.walk(f); if (!r.moved && !r.bump && !r.actor && !g.dlg && !g.screen && !g.battle) { if (!g.interact()) this.snd.sfx('cancel'); } }
    this.renderAll();
  }
  resize() { const st = $('stage'); this.rd.resize(st.clientWidth, st.clientHeight); }
  // ----- イベント -----
  onEvent(t, d) {
    const g = this.g;
    switch (t) {
      case 'sfx': this.snd.sfx(d); break;
      case 'bgm': this.snd.playBgm(d); break;
      case 'toast': this.toast(d); break;
      case 'dlg': this.renderDlg(); break;
      case 'mode': this.syncMode(); break;
      case 'screen': this.renderScreen(); break;
      case 'map': this.resize(); this.syncMode(); break;
      case 'battle': this.onBattleStart(d); break;
      case 'battleEnd': this.pendingEnd = d; break;
      case 'flame': this.banner('炎上中', '店の値段が上がり、アンチが出る'); break;
      case 'happen': this.showTicker(d); break;
      case 'freeze': this.freezeScreen(d.ms); break;
      case 'modfire': this.modFlash(d); break;
      case 'listener': this.renderModbar(true); break;
      case 'solo': this.songSolo(d); break;
      case 'spot': break;
      case 'bond': break;
      case 'live': break;
    }
  }
  // ----- 拡張段 1:運行情報の帯・回線落ち・モデの帯・型の帯 -----
  showTicker(d) {
    const el = $('ticker'); if (!el) return; $('tkText').textContent = d.news || d.name; el.className = d.kind || ''; el.hidden = false;
    clearTimeout(this.tkT); this.tkT = setTimeout(() => { el.hidden = true; }, 2600);
  }
  freezeScreen(ms) {
    const el = $('freeze'); if (!el) return; el.hidden = false; this.releaseInput(); this.frozen = true;
    clearTimeout(this.frT); this.frT = setTimeout(() => { el.hidden = true; this.frozen = false; }, Math.min(3000, ms || 3000));
  }
  modFlash(d) { this.modFire = this.modFire || {}; this.modFire[d.id] = performance.now(); this.renderModbar(true); if (d.text) this.toast(`${LS.shortName(d.id)}「${d.text}」`); }
  renderModbar(force) {
    const g = this.g, sv = g.save, el = $('modbar'), tb = $('tybar'); if (!el || !sv) return;
    const L = g.live, slots = LS.modSlots(sv), mods = LS.validMods(sv), now = performance.now();
    const live = !!L && $('app').dataset.v === 'live';
    const hs = live && slots > 0 ? mods.map(id => { const d = REG_DEF[id], st = LS.stageNow(sv, id), fire = this.modFire && now - (this.modFire[id] || -1e9) < 1200; return `<span class="mc st${st}${fire ? ' fire' : ''}" style="--rc:${d.color}"><i style="background:${d.color}"></i>${esc(LS.shortName(id))}</span>`; }).join('') + Array.from({ length: slots - mods.length }, () => '<span class="mc empty">空き</span>').join('') : '';
    const mh = hs ? `<small>モデ</small>${hs}` : ''; if (force || mh !== this._mh) { this._mh = mh; el.innerHTML = mh; el.hidden = !mh; }
    let th = ''; const T = live && L.type && L.type.id !== 'normal' ? L.type : null;
    if (T) {
      th = `<b>${esc(typeLabel(T))}</b>`;
      if (T.id === 'endure' && !g._tower) th += `<span class="g"><i style="width:${Math.min(100, L.sleep || 0)}%"></i></span><span class="${(L.sleep || 0) >= 70 ? 'bad' : ''}">眠気 ${Math.floor(L.sleep || 0)}</span>`;
      else if (T.id === 'shibari') th += `<span class="${L.shibariOk === false ? 'bad' : ''}">${L.shibariOk === false ? '縛りが破れた' : '縛り中'}</span>`;
      else if (T.id === 'song') { const s = L.song; th += `<span>完璧 ${s ? s.perfect : 0}  最高の連続 ${s ? s.max : 0}</span>`; }
      else if (T.id === 'shoken') th += '<span>先の展開は まだ知らない</span>';
    }
    if (live && L.songOn && !(T && (T.id === 'song' || T.song))) th += '<b>歌枠</b>';
    { const r = live && g._tower && g._tower.rule; if (r && r.name) th += `<span class="okite ${r.on ? '' : 'bad'}">掟:${esc(r.name)}${r.on ? '' : '(破った)'}</span>`; }   // 塔の管理人の放送
    { const p = live && g.pledge(); if (p) th += `<span class="g"><i style="width:${p.of ? Math.min(100, 100 * p.n / p.of) : 0}%"></i></span><span>${esc(p.t)}${p.of ? ` ${p.n}/${p.of}` : ''}</span>`; }   // 宣言・予告の進み
    if (th !== this._th) { this._th = th; tb.innerHTML = th; tb.hidden = !th; }
  }
  // ハプニングのシート(画面の下半分。上は配信が見える)
  renderHappen(s) {
    const g = this.g, el = $('hsheet'), sc = $('screen'); sc.hidden = true; el.hidden = false;
    const po = s.poll; const pct = i => po ? Math.round(po.shares[i] * 100) : 0;
    const cho = s.type === 'choice', t0 = performance.now(), opts = s.options.map((o, i) => `<button class="sbtn ho${o.ok === false ? ' dis' : ''}${po && i === po.maj ? ' maj' : ''}" data-h="${i}" data-sh="${po ? po.shares[i] : 0}"><span>${esc(o.t)}</span>${o.s ? `<small>${esc(o.s)}</small>` : ''}${po ? `<span class="pc">0%</span><i class="bar" style="width:0"></i>` : ''}</button>`).join('');
    el.innerHTML = `<div class="hh"><b>${cho ? '◆ 選択' : s.kind === 'bad' ? '▼ ハプニング' : s.kind === 'good' ? '▲ ハプニング' : '◆ ハプニング'}</b><span>${esc(s.name)}</span></div><div class="hq">${esc(s.q)}</div>${po ? '<div class="tm"><i id="hTm" style="width:100%"></i></div>' : ''}${opts}${s.back ? `<button class="sbtn skip" id="hSkip" style="justify-content:center">${esc(s.backLabel)}</button>` : ''}`;
    el.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { if (cho) { if (performance.now() - t0 < 250) return; if (!g.choicePick(+b.dataset.h)) return this.snd.sfx('cancel'); this.snd.sfx('accept'); return this.renderAll(); }   // 出た瞬間の続けタップで選ばせない
      this.snd.sfx('accept'); happenPick(g, +b.dataset.h); this.renderAll(); });
    if (s.back) $('hSkip').onclick = () => { if (cho && performance.now() - t0 < 250) return; this.snd.sfx('cancel'); s.back(); this.renderAll(); };
    this.tickHappenSheet();
  }
  tickHappenSheet() {
    const s = this.g.screen; if (!s || s.type !== 'happen' || !s.poll) return;
    const k = s.total ? 1 - Math.max(0, s.left) / s.total : 1;
    $('hsheet').querySelectorAll('[data-sh]').forEach(b => { const sh = +b.dataset.sh, w = Math.round(sh * 100 * Math.min(1, k * 1.4)); b.querySelector('.bar').style.width = w + '%'; b.querySelector('.pc').textContent = w + '%'; });
    const tm = $('hTm'); if (tm) tm.style.width = Math.max(0, 100 * s.left / (s.total || 1)) + '%';
  }
  // 名簿・モデ任命・切り抜き編集
  rosterScreen(sel) {
    const g = this.g, sv = g.save; LS.ensureListeners(sv);
    const ids = Object.keys(REG_DEF);
    const rows = ids.map(id => LS.rosterRow(sv, id));
    const have = rows.filter(r => r.on).length;
    const tag = r => r.on ? `<button class="rtag st${r.stage}${r.mod ? ' mod' : ''}${sel === r.id ? ' sel' : ''}" data-r="${r.id}" style="--rc:${r.d.color}"><i></i>${esc(LS.shortName(r.id))}<small>${['', '顔見知り', '常連', '古参', '身内'][r.stage]} ${r.I}</small></button>`
      : `<button class="rtag off" data-r="${r.id}" style="--rc:#333"><i></i>？？？<small>未登場</small></button>`;
    let det = '';
    if (sel) {
      const r = rows.find(x => x.id === sel);
      if (r && r.on) { const d = r.d; det = `<div class="rsheet" style="--rc:${d.color}"><h3>${esc(d.name)}</h3><div class="ib"><i style="width:${Math.min(100, r.I)}%"></i></div><div class="q">${esc((d.quip) || '')}</div><div class="e">モデの効果 ${r.stage >= 2 || sel === 'nanashi' ? `<b>${esc(d.mod && d.mod.text || '')}</b>` : '(「常連」から任命できる)'}</div></div>`; }
      else if (r) det = `<div class="rsheet"><h3>？？？</h3><div class="q">まだ会っていない。${esc((r.d.join && r.d.join.hint) || 'いろいろな場所で配信してみよう')}</div></div>`;
    }
    this.setCustom(`<h2>名簿 ${have}/${rows.length}</h2><div class="rgrid">${rows.map(tag).join('')}</div><div class="dock">${det}<button class="sbtn" id="sBack" style="justify-content:center">もどる</button></div>`, () => {
      document.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { this.snd.sfx('accept'); this.rosterScreen(b.dataset.r); this.renderScreen(); });
      $('sBack').onclick = () => this.openMenu();
    });
  }
  renderMods(s) {
    const g = this.g, sv = g.save, el = $('screen'); const n = LS.modSlots(sv); const cur = [...LS.validMods(sv)]; while (cur.length < n) cur.push(null);
    const sl = this.modSel == null || this.modSel >= n ? 0 : this.modSel;
    const slots = cur.map((id, i) => `<button class="sbtn${i === sl ? ' on' : ''}" data-slot="${i}">${id ? esc(LS.shortName(id)) : '空き'}<small>枠 ${i + 1}</small></button>`).join('');
    const cand = Object.keys(REG_DEF).filter(id => LS.modEligible(sv, id)).map(id => { const d = REG_DEF[id], st = LS.stageNow(sv, id); return `<button class="rtag st${st}${cur.includes(id) ? ' mod' : ''}" data-m="${id}" style="--rc:${d.color}"><i></i>${esc(LS.shortName(id))}<small>${esc(d.mod && d.mod.text || '')}</small></button>`; }).join('') || '<div class="dim">まだ任命できる人がいない(常連になると任命できる)</div>';
    el.innerHTML = `<h2>モデレーター(${n}枠)</h2><div class="dim">配信のあいだ、この人たちの効果が働く。配信前にしか変えられない。</div><div class="slotrow">${slots}</div><div class="rgrid one">${cand}</div><div class="dock"><button class="sbtn" id="mDel" style="justify-content:center">この枠を空ける</button><button class="sbtn" id="sBack" style="justify-content:center">もどる</button></div>`;
    el.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => { this.modSel = +b.dataset.slot; this.snd.sfx('accept'); this.renderScreen(); });
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { this.snd.sfx('accept'); g.setMod(sl, b.dataset.m); });
    $('mDel').onclick = () => { g.setMod(sl, null); };
    $('sBack').onclick = () => { s.back(); this.renderAll(); };
  }
  // 出演タブ:出る 3 人(1 枠目はユウ固定)・控え 2 人・お留守番。顔をタップ→枠をタップで入れかえ
  renderCast(s) {
    const g = this.g, sv = g.save, el = $('screen'); const sl = CR.slotsOf(sv); const sel = this.castSel && CR.member(sv, this.castSel) ? this.castSel : null;
    const face = id => `<img class="cf" alt="" src="${faceUrl(id) || ''}">`;
    const card = (id, grp, i) => { const c = id ? CREW[id] : null; const fixed = grp === 'on' && i === 0; return `<button class="sbtn cs${id && id === sel ? ' on' : ''}${fixed ? ' fixed' : ''}" data-g="${grp}" data-i="${i}" data-id="${id || ''}" style="--rc:${c ? c.color : '#444'}">${id ? face(id) : '<span class="cf em"></span>'}<span class="cn">${id ? esc(CR.crewName(id, sv)) : '空き'}</span><small>${id ? esc(c.role) : grp === 'on' ? '出る' : '控え'}${fixed ? '(固定)' : ''}</small></button>`; };
    const on = sl.on.map((id, i) => card(id, 'on', i)).join(''), bn = sl.bench.map((id, i) => card(id, 'bench', i)).join('');
    const rest = sl.rest.map(id => card(id, 'rest', 0)).join('') || '<div class="dim">お留守番の人はいない</div>';
    const ids = CR.onIds(sv).concat(CR.benchIds(sv), CR.restIds(sv)); const prs = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const k = [ids[i], ids[j]].sort().join('+'); const d = PAIRS[k]; if (!d || d.slot || (d.needFlag && !sv.flags[d.needFlag])) continue; const v = CR.pairVal(sv, ids[i], ids[j]); const both = CR.onIds(sv).includes(ids[i]) && CR.onIds(sv).includes(ids[j]); prs.push(`<div class="pr${both && v >= P.crew.pair.use ? ' ok' : ''}"><span>${esc(CR.crewName(ids[i], sv))} × ${esc(CR.crewName(ids[j], sv))}</span><span class="bar2"><i style="width:${v}%"></i></span><b class="num">${v}</b><small>${esc(d.name)}${v >= P.crew.pair.use ? (both ? '' : '(2 人とも出ると使える)') : '(仲 30 から)'}</small></div>`); }
    el.innerHTML = `<h2>出演</h2><div class="dim">顔をタップして、入れかえたい枠をタップ。ユウは外せない。</div>
      <div class="dim cl">出る(3 人まで)</div><div class="slotrow cast">${on}</div>
      <div class="dim cl">控え(戦闘で交代できる・ファンは半分だけ流れ込む)</div><div class="slotrow cast">${bn}</div>
      <div class="dim cl">お留守番(別の配信でお小遣いを稼ぐ)</div><div class="slotrow cast wrap" data-rest="1">${rest}</div>
      <div class="tend">この顔ぶれ:${esc(CR.tendencyText(sv))}</div>
      <div class="dim cl">てぇてぇ(仲 30 以上のペアは、戦闘で連携技)</div><div class="prs">${prs.join('') || '<div class="dim">まだペアがいない</div>'}</div>
      <div class="dock"><button class="sbtn" id="sBack" style="justify-content:center">もどる</button></div>`;
    el.querySelectorAll('button.cs').forEach(b => b.onclick = () => {
      const id = b.dataset.id, grp = b.dataset.g, i = +b.dataset.i;
      if (sel && grp !== 'rest') { if (g.placeCrew(sel, grp, i)) { this.snd.sfx('accept'); this.castSel = null; } else { this.snd.sfx('cancel'); } this.renderScreen(); return; }
      if (sel && grp === 'rest' && !id) { g.placeCrew(sel, 'rest'); this.castSel = null; this.renderScreen(); return; }
      if (sel && grp === 'rest' && id) { if (id === sel) this.castSel = null; else { g.placeCrew(sel, 'rest'); this.castSel = id; } this.snd.sfx('accept'); this.renderScreen(); return; }
      if (!id || id === 'yu') { this.snd.sfx('cancel'); return; }
      this.castSel = id; this.snd.sfx('accept'); this.renderScreen();
    });
    const rz = el.querySelector('[data-rest]'); if (rz) rz.onclick = e => { if (e.target !== rz || !sel) return; g.placeCrew(sel, 'rest'); this.castSel = null; this.snd.sfx('accept'); this.renderScreen(); };
    $('sBack').onclick = () => { this.castSel = null; s.back(); this.renderAll(); };
  }
  // 配信デスク:「機材をタップ → マスをタップ」で置く(ドラッグはなくてもよい)。置いた機材をタップで選んで、回す・外す。
  // 下の 60% に押せる物を集める(片手)。置けないマスは赤い斜線、シナジーの組は路線色の直線で結ぶ
  renderDesk(s) {
    const g = this.g, sv = g.save, el = $('screen'), d = DK.ensureDesk(sv); const D = DK.DEVICES;
    const st = this.deskSt = this.deskSt || { sel: null, rot: 0, slot: 0 };
    if (st.sel && !DK.owned(sv, st.sel)) st.sel = null;
    const placed = d.placed, selP = st.sel ? placed.find(p => p.id === st.sel) : null;
    const rot = selP ? selP.rot : st.rot;
    const avail = Math.min(el.clientWidth || 400, 520) - 28, cw = Math.max(40, Math.min(72, Math.floor(avail / Math.max(1, d.w)))), occ = DK.occupied(placed);
    const syn = DK.synergies(sv);
    const cell = (x, y) => {
      const id = occ.get(x + ',' + y), p = id ? placed.find(q => q.id === id) : null; let cls = 'dc', inner = '', sty = '';
      if (p) {
        const cs = DK.cellsOf(p), has = (dx, dy) => cs.some(c => c[0] === x + dx && c[1] === y + dy), dd = D[id];
        cls += ' fill' + (has(-1, 0) ? ' jl' : '') + (has(1, 0) ? ' jr' : '') + (has(0, -1) ? ' ju' : '') + (has(0, 1) ? ' jd' : '') + (st.sel === id ? ' sel' : '');
        sty = `--dc:${dd.color}`; if (cs[0][0] === x && cs[0][1] === y) inner = `<img alt="${esc(dd.name)}" src="${urlOf(dd.icon)}">`;
      }
      if (st.sel) { const ok = DK.canPlace(sv, st.sel, x, y, rot); if (!ok) { if (!p) cls += ' ng'; } else if (!p) cls += ' ok'; }
      return `<button class="${cls}" data-x="${x}" data-y="${y}" style="${sty}" aria-label="${x + 1}列${y + 1}行">${inner}</button>`;
    };
    let cells = ''; for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) cells += cell(x, y);
    // シナジーの線(路線色)。接している辺を短くまたぐ(機材の絵には重ならない)
    const lines = syn.map(sy => { const A = DK.cellsOf(sy.pa), B = DK.cellsOf(sy.pb); let pr = null; for (const a of A) for (const b of B) if (!pr && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1) pr = [a, b];
      const c = q => [(q[0] + 0.5) * cw + (q[0]) * 3, (q[1] + 0.5) * cw + (q[1]) * 3], p = c(pr[0]), q = c(pr[1]), L = Math.max(3, Math.min(14, (cw - 32) / 2 - 4)), ux = Math.sign(q[0] - p[0]), uy = Math.sign(q[1] - p[1]), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; const a = [mx - ux * L, my - uy * L], b = [mx + ux * L, my + uy * L];
      return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><rect x="${a[0] - 4}" y="${a[1] - 4}" width="8" height="8"/><rect x="${b[0] - 4}" y="${b[1] - 4}" width="8" height="8"/>`; }).join('');
    const gw = d.w * cw + (d.w - 1) * 3, gh = d.h * cw + (d.h - 1) * 3;
    const shapeMini = (id, r) => { const sh = DK.shapeOf(id, r), [w, h] = DK.sizeOfShape(sh); let h2 = ''; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) h2 += `<i${sh.some(c => c[0] === x && c[1] === y) ? ' class="on"' : ''}></i>`; return `<span class="shp" style="grid-template-columns:repeat(${w},8px)">${h2}</span>`; };
    const inv = DK.ownedIds(sv).map(id => { const dd = D[id], used = placed.some(p => p.id === id); return `<button class="dchip${st.sel === id ? ' on' : ''}${used ? ' used' : ''}" data-d="${id}" style="--dc:${dd.color}"><img alt="" src="${urlOf(dd.icon)}"><span class="nm">${esc(dd.name)}</span>${shapeMini(id, st.sel === id ? rot : 0)}<small>${used ? '置いてある' : dd.shape.length + 'マス'}</small></button>`; }).join('') || '<div class="dim">まだ機材を持っていない(宿の雑貨・案件・寄り道で手に入る)</div>';
    const synH = syn.map(sy => `<div class="dsy"><span class="ln"></span><b>${esc(D[sy.a].name)} + ${esc(D[sy.b].name)}</b><span>${esc(sy.text)}</span></div>`).join('') || '<div class="dim">シナジーなし(機材どうしを辺で隣り合わせに置くと足される)</div>';
    const sd = st.sel ? D[st.sel] : null;
    const info = sd ? `<b style="color:${sd.color}">${esc(sd.name)}</b> <small>${sd.shape.length}マス${selP ? '・置いてある' : '・マスをタップで置く'}</small><br>${esc(sd.text)}${(() => { const m = SYNERGIES_OF(sd.id); return m ? `<br><small>相手:${esc(m)}</small>` : ''; })()}` : '<span class="dim">持ち物の機材をタップ → 机のマスをタップ。置いた機材をタップすると、回す・外すができる。</span>';
    const pre = d.presets.map((pr, i) => `<button class="dpre${st.slot === i ? ' on' : ''}" data-p="${i}"><span>${esc(DK.PRESET_NAMES[i])}</span><small>${pr ? pr.placed.length + '個' : '空'}</small></button>`).join('');
    el.innerHTML = `<div class="deskwrap"><h2>デスク <span class="num">${d.w}×${d.h}</span></h2>
      <div class="dhead"><span>使用 <b class="num">${DK.usedCells(sv)}/${DK.deskCells(sv)}</b> マス</span><span>シナジー <b class="num">${syn.length}</b></span><span>機材 <b class="num">${placed.length}</b></span></div>
      <div class="dgw" style="width:${gw}px;height:${gh}px"><div class="dgrid" style="grid-template-columns:repeat(${d.w},${cw}px);grid-auto-rows:${cw}px">${cells}</div><svg class="dlines" width="${gw}" height="${gh}" viewBox="0 0 ${gw} ${gh}">${lines}</svg></div>
      <div class="dsyns">${synH}</div><div class="dinfo">${info}</div>
      <div class="dinv">${inv}</div><div class="dpres">${pre}</div>
      <div class="dbtns"><button class="sbtn${sd ? '' : ' dis'}" id="dRot">回す</button><button class="sbtn${selP ? '' : ' dis'}" id="dDel">外す</button><button class="sbtn" id="dAuto">おまかせ</button></div>
      <div class="dbtns"><button class="sbtn${d.presets[st.slot] ? '' : ' dis'}" id="dLoad">呼ぶ</button><button class="sbtn" id="dSave">保存</button><button class="sbtn" id="dOk">決定</button></div></div>`;
    const toast = t => { this.toast(t); this.snd.sfx('cancel'); };
    el.querySelectorAll('.dchip').forEach(b => b.onclick = () => { const id = b.dataset.d; this.snd.sfx('accept'); st.sel = st.sel === id ? null : id; if (st.sel) { const p = placed.find(q => q.id === id); st.rot = p ? p.rot : 0; } this.renderScreen(); });
    el.querySelectorAll('.dc').forEach(b => b.onclick = () => {
      const x = +b.dataset.x, y = +b.dataset.y, oid = occ.get(x + ',' + y);
      if (st.sel) {
        const r = g.deskPlace(st.sel, x, y, rot);
        if (r.ok) { this.snd.sfx('accept'); return; }
        if (oid && oid !== st.sel) { st.sel = oid; st.rot = placed.find(q => q.id === oid).rot; this.snd.sfx('accept'); this.renderScreen(); return; }
        toast(r.why); return;
      }
      if (oid) { st.sel = oid; st.rot = placed.find(q => q.id === oid).rot; this.snd.sfx('accept'); this.renderScreen(); }
    });
    $('dRot').onclick = () => { if (!st.sel) return toast('機材を選んでください'); if (selP) { if (!g.deskRotate(st.sel)) toast('回せる場所がない'); else this.snd.sfx('accept'); } else { st.rot = (st.rot + 1) % 4; this.snd.sfx('accept'); this.renderScreen(); } };
    $('dDel').onclick = () => { if (!selP) return toast('置いてある機材を選んでください'); g.deskRemove(st.sel); this.snd.sfx('accept'); };
    $('dAuto').onclick = () => { st.sel = null; g.deskAuto(); this.snd.sfx('accept'); this.toast('おまかせで置いた'); };
    el.querySelectorAll('.dpre').forEach(b => b.onclick = () => { st.slot = +b.dataset.p; this.snd.sfx('accept'); this.renderScreen(); });
    $('dLoad').onclick = () => { if (!d.presets[st.slot]) return toast('この枠は空です'); st.sel = null; g.deskLoad(st.slot); this.snd.sfx('accept'); this.toast(`「${DK.PRESET_NAMES[st.slot]}」を呼んだ`); };
    $('dSave').onclick = () => { g.deskSave(st.slot); this.snd.sfx('accept'); this.toast(`「${DK.PRESET_NAMES[st.slot]}」に保存した`); };
    $('dOk').onclick = () => { this.deskSt = null; this.snd.sfx('accept'); s.back(); this.renderAll(); };
  }
  renderEdit(s) {
    const g = this.g, el = $('screen'), r = g.settleRes, ed = r && r.edit; if (!ed) { g.closeScreen(); return; }
    const st = this.editSt = this.editSt || { slots: [...(ed.plan ? ed.plan.slots : [])], title: ed.plan ? ed.plan.title : 'shoujiki', pick: 0 };
    clearTimeout(this.editT); this.editT = setTimeout(() => { if (g.screen && g.screen.type === 'edit') { this.editSt = null; g.screen.back(); this.renderAll(); } }, 30000);   // 30 秒で、おまかせの結果のまま閉じる
    const plan = { slots: st.slots.filter(i => i != null), title: st.title }; const ev = evalPlan(ed.good, plan, ed.trend, ed.rec);
    const cc = ed.good.map((c, i) => { const used = st.slots.includes(i); const tg = ed.trend.tags.some(t => tagsOf(c).has(t)); return `<button class="sbtn cc${used ? ' used' : ''}${tg ? ' tg' : ''}" data-c="${i}"><em>${esc(kindName(c))}</em><b>${Math.round(c.score)}</b></button>`; }).join('');
    const sl = Array.from({ length: ed.nslots || PP.edit.slots }, (_, i) => { const ci = st.slots[i]; const c = ci != null ? ed.good[ci] : null; return `<button class="sbtn${st.pick === i ? ' on' : ''}" data-s="${i}">${i === 0 ? 'サムネ ' : ''}${c ? `${esc(kindName(c))}<b>${Math.round(c.score)}</b>` : '(空き)'}</button>`; }).join('');
    const ti = Object.entries(TITLES).map(([id, t]) => `<button class="sbtn${st.title === id ? ' on' : ''}" data-t="${id}">${esc(t.name)}<small>${esc(t.ex)}</small></button>`).join('');
    const bad = ed.bad.map(c => `<span class="dim">必ず入る:${esc(kindName(c))}</span>`).join('');
    el.innerHTML = `<h2>切り抜き編集</h2><div><span class="trend">今週の流行り ${esc(ed.trend.tags.join('・'))}</span></div><div class="dim">候補を選んで 3 つの枠へ。1 つ目がサムネ。</div><div class="cgrid">${cc}</div><div class="tslot">${sl}</div><div class="dim">タイトル</div><div class="etitle">${ti}</div>${bad}<div class="eres"><small>評価 E(0.85〜1.40)</small><b>×${ev.E.toFixed(2)}</b></div><div class="dock"><button class="sbtn" id="eAuto" style="justify-content:center">おまかせ</button><button class="sbtn" id="eOk" style="justify-content:center">この内容で決める</button><button class="sbtn" id="sBack" style="justify-content:center">もどる</button></div>`;
    el.querySelectorAll('.cgrid [data-c]').forEach(b => b.onclick = () => { const i = +b.dataset.c; this.snd.sfx('accept'); const at = st.slots.indexOf(i); if (at >= 0) st.slots[at] = null; st.slots[st.pick] = i; this.renderScreen(); });
    el.querySelectorAll('.tslot [data-s]').forEach(b => b.onclick = () => { st.pick = +b.dataset.s; this.snd.sfx('accept'); this.renderScreen(); });
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.title = b.dataset.t; this.snd.sfx('accept'); this.renderScreen(); });
    $('eAuto').onclick = () => { const a = autoPlan(ed.good, ed.nslots || PP.edit.slots); st.slots = [...a.slots]; st.title = a.title; this.snd.sfx('accept'); this.renderScreen(); };
    $('eOk').onclick = () => { clearTimeout(this.editT); this.snd.sfx('accept'); g.editClips({ slots: plan.slots, title: plan.title }); this.editSt = null; s.back(); this.renderAll(); };
    $('sBack').onclick = () => { clearTimeout(this.editT); this.editSt = null; s.back(); this.renderAll(); };
  }
  syncMode() {
    const g = this.g, m = g.mode; const live = m === 'LIVE_FIELD' || m === 'LIVE_BATTLE' || m === 'LIVE_SCENE' || m === 'ACCIDENT';
    const pv = $('app').dataset.v, nv = live ? 'live' : 'off'; $('app').dataset.v = nv;
    $('app').dataset.b = (g.battle || this.vs.showing) ? '1' : '0';
    if (this._lm !== m) this.releaseInput();
    if (this._lm !== m) { if (this._lm === 'LIVE_BATTLE' || m === 'LIVE_BATTLE') this.clearToasts(); this._lm = m; }
    if (pv !== nv) { this.clearToasts(); }
    if (pv !== nv && this.started) this.liveCut(live);
    const map = g.save ? g.save.pos.map : 'hajimari';
    const col = g.live && (g.live.key === 'uramori:boss' || g.live.key === 'mayoi:boss') ? TLC.boss : (TLC[map] && map !== 'hajimari' ? TLC[map] : MAPS[map] && MAPS[map].theme === 'interior' ? TLC.interior : TLC.hajimari);
    document.documentElement.style.setProperty('--tl', col);
    $('place').textContent = g.save ? (MAPS[map] ? MAPS[map].name : '') : '同接勇者';
    this.renderCtl();
  }
  toast(t) {
    const k0 = toastKind(t); if (k0.c === 'coin') this.sideLog(t);
    if (this.g.screen && ['list', 'break'].includes(this.g.screen.type)) { this.screenNote = { t, at: performance.now() }; this.renderScreen(); return; }   // 画面の下に隠れる通知は、画面の中に出す
    if (this.g.battle || this.vs.showing || this.g.mode === 'TITLE') return;   // 戦闘中は通知を出さない(絵にかぶるため)
    const box = $('toasts'); if ([...box.children].some(c => c.dataset.t === t)) return;
    const k = toastKind(t); const d = document.createElement('div'); d.className = 'toast t-' + k.c; d.dataset.t = t;
    d.innerHTML = `<b class="tg">${k.l}</b><span>${esc(k.c === 'pico' ? t.replace(/^ピコ「|」$/g, '') : t)}</span>`; box.appendChild(d); setTimeout(() => d.remove(), 2600);
    while (box.children.length > 1) box.firstChild.remove();   // 同時に 1 枚(古いものから消す)
  }
  clearToasts() { $('toasts').innerHTML = ''; }
  // 配信のオン/オフの切りかわり:黒い帯を一瞬出す(オフは帯のあと急に静かになる)
  liveCut(on) {
    const e = $('cut'); if (!e) return;
    e.className = ''; void e.offsetWidth;
    e.innerHTML = on ? '<b>LIVE</b><small>配信開始</small>' : `<b>OFFLINE</b><small>配信終了${this.lastLiveV ? `  最後の同接 ${this.lastLiveV}` : ''}</small>`;
    e.className = on ? 'on' : 'off';
    const a = $('app'); a.classList.remove('hush'); void a.offsetWidth; if (!on) a.classList.add('hush');
  }
  banner(a, b = '') { const e = $('banner'); e.innerHTML = esc(a) + (b ? `<small>${esc(b)}</small>` : ''); e.style.display = 'block'; clearTimeout(this.bt); this.bt = setTimeout(() => { e.style.display = 'none'; }, 1500); }
  // ----- ダイアログ -----
  renderDlg() {
    const d = this.g.dlg, el = $('dlg'); $('screen').style.visibility = d && this.g.screen && this.g.screen.type !== 'settle' ? 'hidden' : '';   // 画面の上に会話が出るときは画面を隠す(会話が隠れて詰まないように)
    if (!d || this.animating) { el.hidden = !d || this.animating; if (!d) return; }
    el.hidden = false;
    const l = d.lines[Math.min(d.i, d.lines.length - 1)];
    const nm = l.who === (this.g.save && this.g.save.name) ? 'ユウ' : l.who; const fc = FACE_OF[nm]; const wood = $('app').dataset.v === 'off';
    el.className = wood ? 'wood' : ''; $('dwho').textContent = l.who || ''; $('dtext').textContent = l.t;
    const fe = $('dface'); if (wood && fc) { fe.style.display = 'block'; fe.firstElementChild.src = urlOf(`Actor/Character/${fc}/Faceset.png`); el.classList.add('hasface'); } else fe.style.display = 'none';
    const ch = $('dchoices'); ch.innerHTML = '';
    const last = d.i >= d.lines.length - 1;
    if (d.choices && last) { $('dnext').style.display = 'none'; d.choices.forEach((c, i) => { const b = document.createElement('button'); b.textContent = c.t; b.onpointerdown = ev => { ev.preventDefault(); this.snd.sfx('accept'); this.g.advance(i); this.renderDlg(); this.renderAll(); }; ch.appendChild(b); }); }
    else $('dnext').style.display = '';
  }
  advance() { const d = this.g.dlg; if (!d) return; if (d.choices && d.i >= d.lines.length - 1) return; this.snd.sfx('move'); this.g.advance(0); this.renderDlg(); this.renderAll(); }
  renderAll() { this.renderCtl(); this.renderScreen(); }
  // ----- キー -----
  onKey(e, down) {
    const k = e.key; const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    if (map[k]) { e.preventDefault(); if (down) { this.stopPath(); this.keys.add(map[k]); } else this.keys.delete(map[k]); return; }
    if (!down) return;
    if (k === 'z' || k === 'Z' || k === 'Enter' || k === ' ') { e.preventDefault(); if (this._ring) { if (!e.repeat) this._ring.tap(e.timeStamp); return; } this.pressA(); }
    if (k === 'x' || k === 'X' || k === 'Escape') { e.preventDefault(); this.pressB(); }
  }
  pressA() {
    const g = this.g; this.snd.unlock();
    if (g.dlg) return this.advance();
    if (g.canAct() && !this.animating) { if (!g.interact()) this.snd.sfx('cancel'); this.renderAll(); }
  }
  pressB() { const g = this.g; if (g.dlg || this.animating) return; if (g.screen && g.screen.back) { g.screen.back(); this.renderAll(); return; } if (g.canAct()) this.openMenu(); }
  tryMove(dir) { const g = this.g; if (this.animating || g.busy()) return; const r = g.walk(dir); if (r.moved) { this.moveAt = performance.now(); } if (g.dlg || g.screen || g.battle) this.renderAll(); }
  // ----- ループ -----
  loop(ts) {
    const dt = Math.min(0.1, (ts - this.lastT) / 1000); this.lastT = ts; const g = this.g;
    if (this.titleOn && g.mode === 'TITLE') this.titleTick(ts);
    this.renderSide(ts);
    if (g.save) {
      // 十字キーの長押し
      if (g.busy() || this.animating) this.releaseInput();   // 戦闘・会話・画面のあいだは押しっぱなしを持ち越さない
      let dir = null; for (const d of this.keys) dir = d; if (this.hold) dir = this.hold;
      if (dir && this.path) this.stopPath();   // 十字キーを押したら、タップの行き先はやめる
      if (dir && ts - this.moveAt > 125) { this.moveAt = ts; this.tryMove(dir); }
      else if (!dir && this.path && ts - this.moveAt > 125 && !g.busy() && !this.animating) { this.moveAt = ts; this.stepPath(); }
      if (g.live && !this.animating) g.tickFeed(dt);
      if (g.pumpChoice()) { this.releaseInput(); this.renderAll(); }   // 会話も戦闘も画面も無くなった瞬間に、待っている選択を 1 枚
      if (g.mode === 'BREAK') g.tickBreak(dt);
      this.draw(ts);
      if (ts - this.lastHud > 100) { this.flushVWhy(); this.tickFlow((ts - this.lastHud) / 1000); this.lastHud = ts; this.renderHud(); }
    }
    requestAnimationFrame(t => this.loop(t));
  }
  draw(ts) {
    const g = this.g; this.renderShare();
    if (!g.save || g.mode === 'TITLE') { this.rd.ctx.fillStyle = '#000'; this.rd.ctx.fillRect(0, 0, this.rd.W, this.rd.H); return; }
    if (g.battle || this.vs.showing) { this.rd.reserve = Math.ceil(($('blog').offsetHeight + 10) / this.rd.s); /* ログの帯だけ確保(高さ固定)。お題の札は上にかさねる */ this.rd.drawBattle(g, this.vs, ts); this.renderEnemyBars(); const bg = this.rd.big ? (this.rd.tall ? '2' : '1') : '0'; if ($('app').dataset.big !== bg) $('app').dataset.big = bg; /* 大きいボスの並べ方(ゲージの場所を変える) */ } else { this.rd.drawWorld(g, ts); if (this.ebm) this.clearEnemyBars(); if ($('app').dataset.b === '1') { $('app').dataset.b = '0'; this.blogClear(); } }   // 戦闘が終わったら実況の帯を必ず消す
  }
  // ----- 第4章:シェアの帯(上の帯のすぐ下。1 行 18px)・鉢合わせの 2 択・料理台。どれも画面の下 60% に出す(片手) -----
  renderShare() {
    const os = $('offsign'); if (os) os.hidden = !(this.g.battle && isOffline(this.g.battle));
    const es = $('endsign'); if (es) { const bt = this.g.battle, on = !!(bt && bt.endure > 0); es.hidden = !on; if (on) { const h = `<b>夜明けまで あと ${bt.endure} ラウンド</b><small>耐えろ — 管理人は 塔と一体になっている</small>`; if (es._h !== h) { es._h = h; es.innerHTML = h; } } }
    const el = $('sharebar'); if (!el) return; const g = this.g;
    const c = g.save && g.live && g.cur && g.cur(), f = c && c.hooks && c.hooks.hud, h = f && $('app').dataset.v === 'live' ? f(g) : null;
    const key = h ? `${h.left}|${h.right}|${h.ratio.toFixed(3)}` : ''; if (key === this._sh) return; this._sh = key;
    if (!h) { el.hidden = true; return; }
    el.hidden = false; el.innerHTML = `<b class="l">${esc(h.left)}</b><span class="bar"><i style="width:${(h.ratio * 100).toFixed(1)}%"></i></span><b class="r">${esc(h.right)}</b>`;
  }
  renderClash(s) {
    const el = $('screen');
    el.innerHTML = `<h2>鉢合わせ:${esc(s.name)}の陣</h2><div class="say">キラと同時に着いた。陣はひとつ。どうする?</div>
      <button class="sbtn" id="cYield"><span>譲る<br><small>${esc(s.yieldNote)}</small></span></button>
      <button class="sbtn" id="cFight"><span>競る<br><small>${esc(s.fightNote)}</small></span></button>`;
    $('cYield').onclick = () => { this.snd.sfx('accept'); s.onYield(); this.renderAll(); };
    $('cFight').onclick = () => { this.snd.sfx('accept'); s.onFight(); this.renderAll(); };
  }
  renderCook(s) {
    const g = this.g, el = $('screen'), have = (g.save.ch4 && g.save.ch4.ingr) || {}, ids = Object.keys(have).filter(k => INGR[k]);
    const tag = t => `<span class="tt tt-${t}"><i></i>${TASTES[t]}</span>`;
    const pot = [0, 1, 2].map(i => { const id = s.pot[i]; return id ? `<button class="slot full" data-p="${i}"><img src="${urlOf(INGR[id].icon)}" alt="">${esc(INGR[id].name)}${tag(INGR[id].t)}</button>` : `<div class="slot"><span class="dim">からっぽ</span></div>`; }).join('');
    const grid = ids.map(id => { const left = have[id] - s.pot.filter(x => x === id).length; return `<button class="ing ${left <= 0 ? 'dis' : ''}" data-i="${id}"><img src="${urlOf(INGR[id].icon)}" alt=""><b>${esc(INGR[id].name)}</b><small>×${left}</small>${tag(INGR[id].t)}</button>`; }).join('') || '<div class="dim">食材がない。塩むすびなら、何も入れなくても作れる。</div>';
    if (s.dish) {
      const d = s.dish, fx = Object.entries(d.fx || {}).map(([k, v]) => `${({ atk: '攻', def: '守', hpMax: '最大HP', ailGuard: '状態異常ガード', heatDecay: '熱量の自然減', hpAllNow: '全体HP', battleHpMp: '戦闘ごとHP/MP' })[k] || k} ${typeof v === 'number' && Math.abs(v) < 1 ? '+' + Math.round(v * 100) + '%' : v}`).join(' / ') || '効果なし';
      el.innerHTML = `<h2>できた:${esc(d.name)}</h2><div class="say">${esc(fx)}${d.tier > 1 ? '(出来が 1 段上がった)' : ''}</div><button class="sbtn" id="kOk" style="justify-content:center">配信にもどる</button>`;
      $('kOk').onclick = () => { this.snd.sfx('accept'); g.closeScreen(); this.renderAll(); }; return;
    }
    el.innerHTML = `<h2>料理台:鍋に食材を 3 つ</h2><div class="pot">${pot}</div><div class="dim">${esc(s.pot.length === 3 ? '予想:' + (s.guess() || '?') : '食材をタップで鍋へ。鍋の食材をタップで戻す。')}</div><div class="ings">${grid}</div>
      <button class="sbtn" id="kGo" style="justify-content:center">${s.pot.length === 0 ? '塩むすびを作る' : '決める'}</button><button class="sbtn" id="sBack" style="justify-content:center">あとで作る</button>`;
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { if (s.add(b.dataset.i)) this.snd.sfx('accept'); else this.snd.sfx('cancel'); this.renderCook(s); });
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { s.remove(+b.dataset.p); this.snd.sfx('cancel'); this.renderCook(s); });
    $('kGo').onclick = () => { if (s.pot.length !== 0 && s.pot.length !== 3) { this.toast('食材は 3 つ(0 なら塩むすび)'); return; } s.decide(); this.snd.sfx('accept'); this.renderCook(s); };
    $('sBack').onclick = () => { s.back(); this.renderAll(); };
  }
  // タイトル:配信の待機画面(まもなく配信開始)
  titleTick(ts) {
    const c = $('tcv'); if (!c) return; const w = this.tw;
    if (!w.sized || ts - w.sized > 600) { const r = c.parentElement.getBoundingClientRect(); const cw0 = Math.floor(r.width / 2); if (r.width > 10 && cw0 !== c.width) { w.sized = ts; const cw = Math.floor(r.width / 2), ch = Math.floor(r.height / 2); c.width = cw; c.height = ch; c.style.width = cw * 2 + 'px'; c.style.height = ch * 2 + 'px'; c.style.objectFit = 'none'; } else w.sized = ts; }
    this.rd.drawTitle(c, ts);
    const sec = (ts - w.t0) / 1000;
    const cd = 9 - Math.floor(sec % 10); if (cd !== w.cd) { w.cd = cd; $('tcd').textContent = '00:0' + cd; }
    if (!w.nextJump || sec >= w.nextJump) { w.nextJump = sec + 1.2 + Math.random() * 1.6; w.n += Math.random() < 0.8 ? 1 : -1; w.n = Math.max(2, Math.min(40, w.n)); $('twait').textContent = w.n; this.popEl($('twait')); }
    if (sec >= w.chatAt) {
      w.chatAt = sec + 1.1 + Math.random() * 0.8; const L = TITLE_CHAT[w.chat++ % TITLE_CHAT.length];
      const ol = $('tchat'); const li = document.createElement('li'); li.className = L[2] || ''; li.innerHTML = `<span class="nm">${esc(L[0])}</span><span class="tx">${esc(L[1])}</span>`; ol.appendChild(li); while (ol.children.length > 3) ol.firstChild.remove();
    }
  }
  renderHud() {
    const g = this.g, L = g.live, sv = g.save; if (!sv) return;
    const spotText = L ? `撮れ高 ${g.spotsGot().length}/${g.spotTotal()}` : ''; $('spotc').textContent = spotText;
    if (L) {
      $('clock').textContent = L.clockText(); const v = Math.floor(L.V); this.lastLiveV = v;
      if (this.pv !== null && v !== this.pv) { this.popV(v - this.pv); } $('vnum').textContent = v; this.pv = v;
      const tr = g.vHist.length > 3 ? (L.V - g.vHist[0]) : 0; $('varrow').textContent = tr > 0.5 ? '▲' : tr < -0.5 ? '▼' : ''; $('varrow').style.color = tr > 0 ? '#adbc3a' : '#ef9597';
      const ht = L.heat; $('heatbar').style.width = ht + '%'; $('heatnum').textContent = Math.floor(ht);
      const tier = ht >= 90 ? 3 : ht >= 60 ? 2 : ht >= 30 ? 1 : 0; if (this.tier !== undefined && tier > this.tier) this.popEl($('heatnum')); this.tier = tier; $('heatBox').dataset.tier = tier;
      $('coin').textContent = Math.max(0, Math.floor(L.coinsIn - L.coinsSpent)).toLocaleString();
      $('kessoku').hidden = !L.kessoku;
      $('feed').style.setProperty('--rows', this.g.rows || P.rowsPhone);
      this.renderFeed(); this.renderCards();
    }
    this.renderHp(); this.renderModbar(); this.tickHappenSheet();
    if (!L) this.pv = null;
    if (!L || $('app').dataset.v === 'off') { const b = sv.bond.pico || 0; const seg = Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.round(b / 10) ? 'on' : ''}"></i>`).join(''); $('bondBox').innerHTML = `絆 ピコ <span class="seg">${seg}</span><b class="num">${b}</b>`; }
  }
  // PC横長の左右パネル(配信ソフト風):左=同接グラフ、右=常連と祈り銭ログ
  sideLog(t) { (this.coinLog = this.coinLog || []).push(t); if (this.coinLog.length > 8) this.coinLog.shift(); }
  renderSide(ts) {
    if (window.innerWidth < 900 || !$('sideL') || ts - (this.sideAt || 0) < 500) return; this.sideAt = ts;
    const g = this.g, L = g.live, live = !!L && $('app').dataset.v === 'live';
    const hs = this.vSeries = this.vSeries || []; if (live) { hs.push(Math.floor(L.V)); if (hs.length > 90) hs.shift(); } else if (hs.length) hs.length = 0;
    const cv = $('sgraph'), x = cv.getContext('2d'), W = cv.width, H = cv.height; x.fillStyle = '#050505'; x.fillRect(0, 0, W, H);
    const mx = Math.max(10, ...hs); x.strokeStyle = '#2a2a2a'; x.lineWidth = 1; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(0, H * i / 4); x.lineTo(W, H * i / 4); x.stroke(); }
    if (hs.length > 1) { x.strokeStyle = '#e0394c'; x.lineWidth = 2; x.beginPath(); hs.forEach((v, i) => { const px = W * i / 89, py = H - 4 - (H - 10) * v / mx; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); }
    $('sInfo').innerHTML = live ? `<div class="row"><span>同接</span><b>${Math.floor(L.V)}</b></div><div class="row"><span>最高</span><b>${Math.max(0, ...hs)}</b></div><div class="row"><span>熱量</span><b>${Math.floor(L.heat)}</b></div><div class="row"><span>経過</span><b>${L.clockText()}</b></div>` : '<div class="dim">配信オフ</div>';
    const regs = g.save ? Object.keys(g.save.regulars || {}).filter(r => g.save.regulars[r].on) : [];
    $('sRegs').innerHTML = !live ? '<div class="dim">配信オフ</div>' : regs.length ? regs.map(r => `<div class="rg"><i style="background:${REGULARS[r].color}"></i>${esc(REGULARS[r].name)}</div>`).join('') : '<div class="dim">まだ常連はいない</div>';
    $('sCoin').innerHTML = (this.coinLog || []).slice().reverse().map(t => `<div class="cl">${esc(t)}</div>`).join('') || '<div class="dim">まだ祈り銭はない</div>';
  }
  popEl(el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  popV(d) {
    const n = $('vnum'); n.classList.remove('up', 'dn'); void n.offsetWidth; n.classList.add(d > 0 ? 'up' : 'dn');
    const w = this.vwhy && performance.now() - this.vwhy.at < 1500 ? ' ' + this.vwhy.t.replace(/^同接 [+-]?\d+\s*/, '') : ''; const e = $('vdelta'); e.textContent = (d > 0 ? '+' : '') + d + w; e.className = d > 0 ? 'up' : 'dn'; void e.offsetWidth; e.classList.add('go');
  }
  renderHp() {
    this.bindHpHold();
    const g = this.g, sv = g.save, b = g.battle || this.vs.last; const box = $('hpBox'); const inB = !!(b && (g.battle || this.vs.showing));
    const cur = inB && g.battle ? this.curAlly() : null;
    const list = inB ? [...b.allies, ...(b.guests || [])].map(a => ({ id: a.id, name: a.name + (a.guest ? '【凸】' : ''), hp: this.vw(a).hp, max: a.maxHp, mp: a.mp, maxMp: a.maxMp, alive: this.vw(a).alive, guest: a.guest, kind: a.kind })) : sv.party.map(p => { const s = statsFor(p, g.lv); return { id: p.id, name: CR.crewName(p.id, sv), hp: p.hp ?? s.hp, max: s.hp, mp: p.mp ?? s.mp, maxMp: s.mp, alive: (p.hp ?? 1) > 0 }; });
    const hpCol = r => r > 0.5 ? '#adbc3a' : r > 0.25 ? '#f1c471' : '#e0394c';
    const h = list.map(a => `<div class="hp ${a.hp / a.max < 0.3 ? 'low' : ''} ${a.alive ? '' : 'dead'} ${cur && cur.id === a.id ? 'cur' : ''}"><img class="fc" alt="" src="${faceUrl(a.id) || urlOf(`Actor/Character/${FACE_ID[a.id] || (a.guest ? (a.kind === 'strong' ? 'FighterRed' : a.kind === 'kosan' ? 'OldMan2' : a.kind === 'kira' ? 'Vampire' : 'Villager3') : 'Spirit')}/Faceset.png`)}"><div class="hv"><div class="l"><span>${esc(a.name)}</span><b>${a.hp}/${a.max}</b></div><div class="b"><i style="width:${Math.max(0, 100 * a.hp / a.max)}%;background:${hpCol(a.hp / a.max)}"></i></div></div></div>`).join('');
    if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; }
    box.querySelectorAll('.hp').forEach((el, i) => { el.dataset.id = list[i].id; });
    this.renderCgauge();
  }
  // 戦闘中の てぇてぇ・BAN ゲージ(ステージの左上。ログに合わせて動く)
  renderCgauge() {
    const g = this.g, el = $('cgauge'); if (!el) return; const b = g.battle; const L = g.live;
    if (!b || !L || !(g.battle)) { el.hidden = true; return; }
    const gg = this.vs.gg || {}; const t = gg.tete != null ? gg.tete : b.tete.gauge, ban = gg.ban != null ? gg.ban : (L.ban || 0);
    const tp = CB.tetePairs(b).length > 0; const rd = t >= P.crew.tete.max;
    const hasKiss = b.allies.some(a => a.id === 'luna') || ban > 0;
    let h = '';
    if (tp) h += `<div class="cg tt${rd ? ' rd' : ''}"><small>てぇてぇ</small><span class="b"><i style="width:${Math.min(100, t)}%"></i></span><b class="num">${rd ? 'MAX' : Math.floor(t)}</b></div>`;
    if (hasKiss) h += `<div class="cg bn${ban >= 50 ? ' wr' : ''}"><small>BAN</small><span class="b"><i style="width:${Math.min(100, ban)}%"></i></span><b class="num">${Math.floor(ban)}</b></div>`;
    el.hidden = !h; if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  }
  bindHpHold() {
    const box = $('hpBox'); if (!box || box.__hold) return; box.__hold = true; let tm = null;
    const clr = () => { clearTimeout(tm); tm = null; };
    box.addEventListener('pointerdown', e => { const hp = e.target.closest('.hp'); if (!hp || !this.g.battle) return; clr(); tm = setTimeout(() => { tm = null; this.openSwap(hp.dataset.id); }, 450); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'pointermove']) box.addEventListener(ev, e => { if (ev === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return; clr(); });
  }
  // 交代の選び方(出ている人 → 控えの人)。フリー行動・1 ラウンド 1 回
  openSwap(outId) {
    const g = this.g, b = g.battle; if (!b || this.animating) return;
    if (!CB.canSwap(b)) { this.toast(b.swapUsed ? 'このラウンドは もう交代した' : b.bench.length ? 'いまは交代できない' : '控えがいない'); return; }
    this.snd.sfx('accept'); this.menu = 'swap'; this.swapOut = outId && outId !== 'yu' && b.allies.some(a => a.id === outId) ? outId : null; this.renderCtl();
  }
  // 敵の名前と HP の棒(DOM。ドットの絵の下に置く)
  clearEnemyBars() { if ($('btut')) $('btut').hidden = true; const e = $('ebars'); if (e) { e.innerHTML = ''; this.ebm = null; } }
  renderEnemyBars() {
    const g = this.g, b = g.battle || this.vs.last, box = $('ebars'); if (!box) return;
    if (b && b.dirs && (g.battle || this.vs.showing)) this.renderDirCards(b, box);
    if (!b || !(g.battle || this.vs.showing)) { if (box.firstChild) this.clearEnemyBars(); return; }
    const cv = $('cv'), s = this.rd.s; box.style.left = cv.offsetLeft + 'px'; box.style.top = cv.offsetTop + 'px'; box.style.width = cv.width * s + 'px'; box.style.height = cv.height * s + 'px';
    this.ebm = this.ebm || new Map();
    for (const e of b.enemies) {
      if (e.__cx == null) continue; let el = this.ebm.get(e.key);
      if (!el) { el = document.createElement('div'); el.className = 'eb'; el.innerHTML = '<span class="en"></span><span class="eh"><i></i></span>'; el.firstChild.textContent = e.name; box.appendChild(el); this.ebm.set(e.key, el); }
      { const nm = el.firstChild, want = g.dv('hpmon') ? `${e.name} ${Math.max(0, this.vw(e).hp)}/${e.maxHp}` : e.name; if (nm.textContent !== want) nm.textContent = want; }   // HP モニター:敵の HP を数字で常に表示
      el.style.left = Math.round(e.__cx * s) + 'px'; el.style.top = Math.round((e.__base + 3) * s) + 'px'; const ev = this.vw(e); el.style.display = ev.alive ? '' : 'none';
      const r = Math.max(0, ev.hp / e.maxHp), hi = el.querySelector('i'); hi.style.width = Math.max(r > 0 ? 3 : 0, r * 100) + '%'; hi.style.background = r > 0.5 ? '#adbc3a' : r > 0.25 ? '#f1c471' : '#e0394c';
      const st = e.asleep ? 'ねむり中' : (b.boss && b.absorbed > 0 && e === b.enemies[0]) ? `とりこみ中 ${Math.floor(b.absorbed)}` : e.split ? 'ぶんれつ中' : e.shy ? 'てれている' : e.stolen ? 'めいばめんを くわえている' : e.omen ? '星詠み:' + e.omen : (e.id === 'samune' && !e.toreko) ? '見た目ほど大きくない?' : '';
      let es = el.querySelector('.es'); if (!es) { es = document.createElement('span'); es.className = 'es'; el.appendChild(es); } es.textContent = st; es.style.display = st ? '' : 'none';
      const ac = this.vs.acting && this.vs.acting.key === e.key; el.classList.toggle('act', !!ac); el.classList.toggle('zz', !!e.asleep);
    }
  }
  // 第3章のボス:方角の札(前・左・右・うしろ)。駅のサイン調の小さな札。照らした札・手が光った札・姿の見える札だけ明るい
  renderDirCards(b, box) {
    const e = b.enemies.find(x => x.id === 'utsuranai'); if (!e) return; const POS = [[50, 12], [14, 33], [86, 33], [50, 80]];
    let wrap = box.querySelector('.dirs'); if (!wrap) { wrap = document.createElement('div'); wrap.className = 'dirs'; wrap.innerHTML = b.dirs.map((n, i) => `<span class="dcard" style="left:${POS[i][0]}%;top:${i === 3 ? 'min(80%, calc(100% - 62px))' : POS[i][1] + '%'}"><b>${n}</b><i></i></span>`).join(''); box.appendChild(wrap); }
    [...wrap.children].forEach((c, i) => {
      const on = (e.fixed && e.dirIdx === i) || (e.lit && e.dirIdx === i), glow = e.glow === i, no = b.checked && b.checked.has(i) && e.dirIdx !== i;
      c.classList.toggle('on', !!on); c.classList.toggle('glow', glow && !on); c.classList.toggle('no', !!no); c.querySelector('i').textContent = on ? '姿' : no ? '×' : glow ? '手' : '';
    });
  }
  renderFeed() {
    const g = this.g, f = g.feed, t = f.t; const rows = this.g.rows || P.rowsPhone;
    if (this.ghostFor !== g.live) { this.ghostFor = g.live; this.ghosts = []; this.seen = new Map(); }
    const items = f.items.slice(-rows); this.flowSeen = this.flowSeen || new Set(); this.flowQ = this.flowQ || [];
    for (const it of items) if (!this.flowSeen.has(it.id)) { this.flowSeen.add(it.id); if (['zatsu', 'ouen', 'shiji', 'arashi'].includes(it.kind) && Math.random() < 0.5 && this.flowQ.length < 4) this.flowQ.push({ k: it.kind, text: (x => (ruleOf(g) === 'reverse' ? reverseText(x) : x))(String(it.text).replace(/^[▲→×]\s*/, '')) }); }
    const rv = ruleOf(g) === 'reverse';   // 塔の掟「コメントが逆再生」
    const mk = it0 => {
      const it = rv && ['zatsu', 'ouen', 'regular', 'arashi'].includes(it0.kind) ? { ...it0, text: reverseText(String(it0.text).replace(/^[▲→×]\s*/, '')) } : it0;
      const age = t - it.born, life = it.life * (g.slow ? 1.5 : 1), p = Math.max(0, Math.min(1, 1 - age / life));
      const fs = it.fan && CREW[it.fan] ? `<i class="fan" style="background:${CREW[it.fan].color}" title="${esc(CREW[it.fan].fanName)}"></i>` : ''; const nm = fs + (it.name ? `<span class="nm">${esc(it.name)}</span>` : '');
      const tut = it.tutorial ? ' tut' : '';
      switch (it.kind) {
        case 'ouen': return `<li class="k-ouen${tut}" data-id="${it.id}"><span class="mk">▲</span>${nm}<span class="tx">${esc(it.text.replace(/^▲\s*/, ''))}</span></li>`;
        case 'shiji': return `<li class="k-shiji" data-id="${it.id}"><span class="mk">→</span><span class="kt">指示</span>${nm}<span class="tx">${esc(it.text)}</span></li>`;
        case 'arashi': return `<li class="k-arashi" data-id="${it.id}"><span class="mk">×</span><span class="kt">荒らし</span>${nm}<span class="tx">${esc(it.text)}</span></li>`;
        case 'neta': return `<li class="k-neta" data-id="${it.id}"><span class="mk">!</span><span class="tag">ネタバレ</span><span class="tx">${esc(it.shown)}</span></li>`;
        case 'regular': return `<li class="k-regular" data-id="${it.id}" style="--rc:${it.color}"><i class="chip" style="background:${it.color}"></i><span class="nm">${esc(it.name)}</span><span class="tx">${esc(it.text)}</span>${it.hint ? '<span class="hint">ヒント</span>' : ''}<span class="ring" style="--p:${p}"></span></li>`;
        case 'odai': { const od = it.odai, rw = od.reward; const mata = od.bored >= 0.5 ? '<span class="mata">またそれ</span>' : ''; return `<li class="k-odai" data-id="${it.id}"><span class="star">★${od.star}</span><span class="tx">${esc(od.text)}</span>${mata}<span class="rw">同接 +${Math.max(1, Math.round(rw.dV))}<br>${rw.coins}銭</span><span class="ring" style="--p:${p}"></span></li>`; }
        default: return `<li class="k-zatsu" data-id="${it.id}"><span class="mk"></span>${nm}${it.mark ? `<span class="vf ${it.mark === '✓' ? 'ok' : 'ng'}">${it.mark}</span>` : ''}<span class="tx">${esc(it.text)}</span></li>`;
      }
    };
    // 消えたコメントは、うすい過去ログとして残す(空きを埋める。タップはできない)
    const cur = new Set(items.map(i => i.id));
    for (const [id, r] of this.seen) if (!cur.has(id)) { this.seen.delete(id); if (r.ghost) this.ghosts.push(r.ghost); }
    if (this.ghosts.length > 12) this.ghosts.splice(0, this.ghosts.length - 12);
    const htmls = items.map(it => {
      const h = mk(it);
      if (['zatsu', 'ouen', 'regular'].includes(it.kind) || !['shiji', 'arashi', 'neta', 'odai'].includes(it.kind)) this.seen.set(it.id, { ghost: h.replace(/ data-id="\d+"/, '').replace(/<span class="ring"[^>]*><\/span>/, '').replace(/<span class="hint">ヒント<\/span>/, '').replace('<li class="', '<li class="gh ') });
      return h;
    });
    // 過去ログは、いま出ている行と同じ文・同じ文どうしを重ねない
    const txOf = h => ((h.match(/<span class="tx">(.*?)<\/span>/) || [])[1] || h);
    const live = new Set(htmls.map(txOf)); const uniq = [];
    for (let i = this.ghosts.length - 1; i >= 0; i--) { const k = txOf(this.ghosts[i]); if (live.has(k)) continue; live.add(k); uniq.unshift(this.ghosts[i]); }
    const gh = uniq.slice(Math.max(0, uniq.length - Math.max(0, rows - items.length)));
    const wait = (gh.length + htmls.length) < rows ? '<li class="gh wait">コメントを待っています</li>' : '';
    const html = wait + gh.join('') + htmls.join('');
    const el = $('feed'); if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  }
  odaiProgress(o, b) {
    const c = o.def.cond, r = b.round || 0;
    switch (c.kind) {
      case 'within': return `あと ${Math.max(0, c.rounds - r)} ターン`;
      case 'count': return `${o.n || 0} / ${c.min}`;
      case 'forbid': return 'いまのところ OK';
      case 'finish': return 'とどめを待つ';
      case 'endState': return c.allAlive ? '全員生存で' : '終わるまで';
      case 'only': return 'いまのところ OK';
      case 'sequence': return '順番に';
      default: return '…';
    }
  }
  renderCards() {
    const g = this.g, b = g.battle, out = [];
    if (b) for (const o of b.odai) out.push(`<div class="card ${o.status === 'cleared' ? 'ok' : o.status === 'failed' ? 'ng' : ''}"><b class="num">★${o.star}</b><span class="ct">${esc(o.text)}</span><span class="st">${o.status === 'cleared' ? '◯ 達成' : o.status === 'failed' ? '× 失敗' : esc(this.odaiProgress(o, b))}</span></div>`);
    else if (g.fieldOdai) out.push(`<div class="card"><b class="num">★${g.fieldOdai.star}</b><span class="ct">${esc(g.fieldOdai.text)}</span><span class="st">${g.fieldOdai.left != null ? 'あと ' + g.fieldOdai.left + '歩' : '…'}</span></div>`);
    if (b && b.hintText) out.push(`<div class="card hintc"><span class="ct">${esc(b.hintText)}</span></div>`);
    const h = out.join(''); if ($('cards').dataset.h !== h) { $('cards').innerHTML = h; $('cards').dataset.h = h; }
  }
  tapFeed(id, e) {
    const g = this.g; if (!g.live) return;   // 戦闘の演出中でも拾える(売りの操作なので止めない。受けたお題は次のターンから効く)
    const r = id != null ? g.tapComment(id) : (g.tapLog.push({ t: g.now(), id: null, hit: false, mode: g.mode }), { k: 'miss' });
    if (r && r.k !== 'none' && r.k !== 'miss' && r.k !== 'gone') this.snd.sfx('accept');
    if (r && r.k === 'odai') this.toast('お題を受けた!');
    if (r && r.k === 'block.cost') this.toast('器が小さい… 評判 -2');
    void e; this.renderCtl();
  }
  // ----- 流れるコメント(盛り上がりの見える化。下のコメント欄とは別。見るためだけで、タップは拾わない) -----
  flowBand() {
    const g = this.g, st = $('stage'), sh = st.clientHeight, inB = !!(g.battle || this.vs.showing);
    if (!inB) { const n = Math.max(0, Math.min(3, Math.floor((sh / 2 - 22 - 32) / 15))); return { y0: 32, n }; }
    const cb = $('cards').getBoundingClientRect(), sr = st.getBoundingClientRect(); const y0 = Math.max(6, cb.height ? cb.bottom - sr.top + 3 : 6);
    const y1 = (this.rd.topFree || 0) * this.rd.s - 4; return { y0, n: Math.max(0, Math.min(3, Math.floor((y1 - y0) / 15))) };
  }
  flowPick() {
    const kinds = ['zatsu', 'zatsu', 'ouen', 'ouen', 'shiji', 'arashi', 'neta']; const k = kinds[Math.floor(Math.random() * kinds.length)];
    const a = TEMPLATES.filter(t => t.k === k); const t = a.length ? a[Math.floor(Math.random() * a.length)] : { t: 'みてる' };
    const txt = t.t.replace(/\{.*?\}/g, '敵');
    return { k, text: k === 'neta' ? '■'.repeat(Math.min(txt.length, 8)) : txt };
  }
  tickFlow(dt) {
    const g = this.g, L = g.live, el = $('flow'); if (!el) return;
    const lv = this.settings.flow || 'normal', mul = FLOWLV[lv] || 0;
    const blocked = !L || g.dlg || g.screen || !(g.mode === 'LIVE_FIELD' || g.mode === 'LIVE_BATTLE') || $('app').dataset.v !== 'live' || !mul;
    el.classList.toggle('hide', !!blocked); if (blocked) { if (!mul && el.firstChild) el.innerHTML = ''; this.flowN = el.childElementCount; return; }
    const heat = L.heat; const rate = (heat < 30 ? 0.04 : heat < 60 ? 0.04 + (heat - 30) / 30 * 0.5 : heat < 90 ? 0.55 + (heat - 60) / 30 * 1.2 : 2.4 + Math.min(1.6, (heat - 90) * 0.16)) * mul;
    const cap = Math.round((FLOWCAP[lv] || 6) * (heat >= 90 ? 1.5 : 1)); this.flowN = el.childElementCount;
    this.flowAcc += rate * dt; if (this.flowAcc < 1) return; this.flowAcc = 0;
    if (this.flowN >= cap) return; const band = this.flowBand(); if (band.n < 1) return;
    const it = this.flowQ && this.flowQ.length ? this.flowQ.shift() : this.flowPick();
    this.flowAdd(it, band, heat);
  }
  flowAdd(it, band, heat) {
    const el = $('flow'), sp = document.createElement('span'); sp.className = 'fl'; sp.textContent = it.text; sp.style.color = it.color || FLOWCOL[it.k] || '#f2eaf1';
    const lane = Math.floor(Math.random() * band.n); sp.style.top = (band.y0 + lane * 15) + 'px';
    const W = $('stage').clientWidth, dx = W + 14 * it.text.length + 20, sec = dx / (heat >= 90 ? 110 : 70);
    sp.style.setProperty('--dx', '-' + dx + 'px'); sp.style.animationDuration = sec.toFixed(2) + 's'; sp.addEventListener('animationend', () => sp.remove()); el.appendChild(sp);
  }
  // 弾幕(熱量80の攻撃): コメントが一斉に敵へ飛ぶ
  flowBurst() {
    const el = $('flow'), b = this.g.battle || this.vs.last; if (!el || (this.settings.flow || 'normal') === 'off' || !b) return;
    const e = b.enemies.find(q => q.alive && q.__cx != null) || b.enemies[0]; if (!e) return; const s = this.rd.s, cv = $('cv'), W = $('stage').clientWidth;
    const tx = cv.offsetLeft + (e.__cx || 0) * s, ty = cv.offsetTop + ((e.__top != null ? e.__top : 60) + 20) * s; el.classList.remove('hide');
    const n = (FLOWCAP[this.settings.flow || 'normal'] || 6) + 4;
    for (let i = 0; i < n; i++) { const it = this.flowPick(); const sp = document.createElement('span'); sp.className = 'fl fly'; sp.textContent = it.text; sp.style.color = FLOWCOL[it.k]; const y = 30 + Math.random() * 60; sp.style.top = y + 'px'; sp.style.left = (W - 20 - Math.random() * 40) + 'px'; sp.style.setProperty('--tx', (tx - W + 40) + 'px'); sp.style.setProperty('--ty', (ty - y - 8) + 'px'); sp.style.animationDelay = (i * 45) + 'ms'; sp.addEventListener('animationend', () => sp.remove()); el.appendChild(sp); }
  }
  // ----- 操作パネル -----
  renderCtl() {
    const g = this.g, c = $('ctl'); if (!g.save) { c.innerHTML = ''; return; }
    if (g.mode === 'LIVE_BATTLE' && g.battle && !this.animating) return this.renderBattleCtl();
    if (this.animating) { c.innerHTML = '<div class="who"><span>…</span></div>'; return; }
    if (g.mode === 'OFF' || g.mode === 'LIVE_FIELD') {
      c.innerHTML = `<div class="pad"><button class="u" data-d="up">▲</button><button class="l" data-d="left">◀</button><button class="r" data-d="right">▶</button><button class="d" data-d="down">▼</button>${g.M().dim ? '<button class="lt" id="bL">灯り</button>' : ''}</div>
      <div class="acts"><button class="a" id="bA">調べる / 話す</button><button class="m" id="bM">メニュー</button></div>`;
      c.querySelectorAll('.pad button[data-d]').forEach(b => {
        const d = b.dataset.d;
        b.addEventListener('pointerdown', e => { e.preventDefault(); this.snd.unlock(); this.stopPath(); this.hold = d; this.holdPtr = e.pointerId; this.moveAt = 0; });
        const up = () => { if (this.hold === d) this.hold = null; };
        b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
      });
      $('bA').onpointerdown = e => { e.preventDefault(); this.pressA(); }; $('bM').onpointerdown = e => { e.preventDefault(); this.openMenu(); };
      if ($('bL')) $('bL').onpointerdown = e => { e.preventDefault(); g.toggleLantern(); this.renderAll(); };
    } else c.innerHTML = '';
  }
  // ----- 戦闘 -----
  onBattleStart(b) {
    this.vs = { shake: {}, fx: [], floaters: [], dying: new Map(), last: b, showing: true }; this.cur = 0; this.menu = 'main'; this.pend = null;
    this.clearToasts(); this.releaseInput(); this.clearEnemyBars(); this.rd.reserve = 0; this.blogClear(); this.vlogN = null; $('app').dataset.b = '1'; this.battleTutorial(); this.banner(b.boss ? 'BOSS' : '戦闘', b.enemies.map(e => e.name).join(' / ') + (b.mercyN ? `   研究 ${b.mercyN}` : '')); this.renderCtl(); this.resize();
  }
  // はじめての戦闘で 1 度だけ、短い操作説明
  battleTutorial() {
    const sv = this.g.save; if (!sv || sv.flags.tutBattle) return; sv.flags.tutBattle = true; const el = $('btut'); if (!el) return;
    el.innerHTML = '<b>戦闘のしかた</b>下のボタンで行動を選ぶ。コメントの <em>★お題</em> をタップで受けると、達成で同接アップ。<span>タップで閉じる</span>'; el.hidden = false;
    el.onpointerdown = e => { e.stopPropagation(); el.hidden = true; }; clearTimeout(this.tutT); this.tutT = setTimeout(() => { el.hidden = true; }, 12000);
  }
  curAlly() { const b = this.g.battle; return b ? b.alive('ally').find(a => !b.inputs[a.id]) : null; }
  renderBattleCtl() {
    const g = this.g, b = g.battle, c = $('ctl'), a = this.curAlly();
    if (!a) { if (b.ready()) { this.runRound(); } return; }
    const head = `<div class="who"><span>${esc(a.name)} のコマンド</span><span class="num">HP ${a.hp}/${a.maxHp}  MP ${a.mp}/${a.maxMp}</span></div>`;
    const btn = (t, id, cls = '', sub = '') => `<button data-c="${id}" class="${cls}">${t}${sub ? `<small>${sub}</small>` : ''}</button>`;
    let body = '';
    const back = '<div class="sub"><button data-c="back">もどる</button></div>';
    if (this.menu === 'main') {
      const tiers = b.prayerTiers(); const anyP = tiers.some(t => t.ok);
      body = `<div class="grid">${btn('たたかう', 'attack')}${btn('スキル', 'skill')}${btn('アピール', 'appeal')}${btn('道具', 'item')}${btn('防御', 'guard')}${btn('祈り銭技', 'prayer', anyP ? '' : 'dis', b.prayerUsed ? '使用済み' : `${Math.floor(b.prayerBelt())}銭`)}</div>
      <div class="sub"><button data-c="repeat">いつもの</button>${CB.teteChoices(b, a).length ? '<button data-c="tete" class="tt">てぇてぇ</button>' : ''}${CB.canSwap(b) ? '<button data-c="swap">交代</button>' : ''}${(a.id === 'yu' && b.enemies.some(e => e.id === 'tanuki_b' && e.alive && e.p3 && !e.noAttack)) ? '<button data-c="totsuru">凸する</button>' : ''}${b.dirs ? `<button data-c="sweep">なぎ払い</button><button data-c="flash" class="${b.canFlash() ? '' : 'dis'}">照らす</button>` : ''}<button data-c="flee" ${b.boss || b.blocked({ cmd: 'flee' }) ? 'class="dis"' : ''}>にげる</button></div>`;
    } else if (this.menu === 'skill') {
      body = `<div class="list">${a.skills.map(s => { const d = SKILLS[s]; const ok = a.mp >= d.mp && !b.blocked({ cmd: 'skill', skill: s }); return `<button data-c="sk:${s}" class="${ok ? '' : 'dis'}"><span>${d.name}</span><span class="num">MP ${d.mp}</span></button>`; }).join('')}</div>${back}`;
    } else if (this.menu === 'item') {
      const its = Object.entries(g.save.items).filter(([, n]) => n > 0);
      body = `<div class="list">${its.length ? its.map(([id, n]) => `<button data-c="it:${id}" class="${b.blocked({ cmd: 'item', item: id }) ? 'dis' : ''}"><span>${ITEMS[id].name}</span><span class="num">× ${n}</span></button>`).join('') : '<div class="dim">道具がない</div>'}</div>${back}`;
    } else if (this.menu === 'prayer') {
      const nm = b.topDonor();
      body = `<div class="dim">${esc(nm)}さんの祈りが技名に入ります</div><div class="list">${b.prayerTiers().map(t => `<button data-c="pr:${t.k}" class="${t.ok ? '' : 'dis'}"><span>${{ s: '小:単体 物理', m: '中:全体 光', l: '大:単体 光(全部のせ)' }[t.k]}</span><span class="num">${t.cost}銭</span></button>`).join('')}</div>${back}`;
    } else if (this.menu === 'tete') {
      body = `<div class="dim">てぇてぇ技(この戦闘で 1 回。2 人ぶんの行動を使う)</div><div class="list">${CB.teteChoices(b, a).map(c => `<button data-c="te:${c.key}"><span>${esc(c.name)}${c.strong ? ' ★' : ''}</span><span class="num">${esc(CR.crewName(c.partner, g.save))}と</span></button>`).join('')}</div>${back}`;
    } else if (this.menu === 'swap') {
      const outs = b.allies.filter(x => x.id !== 'yu' && !x.guest), ins = b.bench;
      const rows = [];
      for (const o of outs) for (const n of ins) if (!this.swapOut || this.swapOut === o.id) rows.push(`<button data-c="sw:${o.id}:${n.id}"><span>${esc(o.name)} → ${esc(n.name)}</span><span class="num">HP ${n.hp}/${n.maxHp}</span></button>`);
      body = `<div class="dim">交代(行動は消費しない・1 ラウンド 1 回・ユウは代われない)</div><div class="list">${rows.join('') || '<div class="dim">代われる人がいない</div>'}</div>${back}`;
    } else if (this.menu === 'target') {
      const list = this.pend.side === 'ally' ? b.allies.filter(x => x.alive || this.pend.rev).map(x => ({ id: x.id, t: `${x.name}  ${x.hp}/${x.maxHp}` })) : b.dirs ? b.dirs.map((n, i) => ({ id: i, t: `【${n}】の札${(b.checked && b.checked.has(i)) ? '(照らした:いない)' : ''}` })) : b.alive('enemy').map(e => ({ id: e.idx, t: `${e.name}  HP ${e.data.fake && e.id === 'samune' ? e.data.fake : e.hp}` }));
      body = `<div class="dim">対象をえらぶ</div><div class="list">${list.map(x => `<button data-c="tg:${x.id}">${esc(x.t)}</button>`).join('')}</div>${back}`;
    }
    c.innerHTML = head + body; this.renderHp();
    c.querySelectorAll('[data-c]').forEach(el => { el[el.closest('.list') ? 'onclick' : 'onpointerdown'] = ev => { ev.preventDefault(); if (el.classList.contains('dis')) { this.snd.sfx('cancel'); return; } this.onCmd(el.dataset.c, a); }; });
  }
  onCmd(id, a) {
    const g = this.g, b = g.battle; this.snd.sfx('accept'); if ($('btut')) $('btut').hidden = true;
    const submit = act => { g.battleSubmit(a.id, act); this.menu = 'main'; this.pend = null; this.renderCtl(); };
    const needTarget = (act, side = 'enemy', rev = false) => { if (side === 'enemy' && !b.dirs && b.alive('enemy').length === 1) return submit({ ...act, target: b.firstAlive() }); this.pend = { act, side, rev }; this.menu = 'target'; this.renderCtl(); };
    if (id === 'back') { this.menu = 'main'; this.pend = null; return this.renderCtl(); }
    if (id === 'tete') { const ch = CB.teteChoices(b, a); if (ch.length === 1) return needTarget({ cmd: 'tete', pair: ch[0].key }); this.menu = 'tete'; return this.renderCtl(); }
    if (id.startsWith('te:')) return needTarget({ cmd: 'tete', pair: id.slice(3) });
    if (id === 'swap') { this.swapOut = null; this.menu = 'swap'; return this.renderCtl(); }
    if (id.startsWith('sw:')) { const [, o, n] = id.split(':'); g.battleSwap(o, n); this.menu = 'main'; this.snd.sfx('accept'); this.renderAll(); return; }
    if (id === 'attack') return needTarget({ cmd: 'attack' });
    if (id === 'skill') { this.menu = 'skill'; return this.renderCtl(); }
    if (id === 'item') { this.menu = 'item'; return this.renderCtl(); }
    if (id === 'prayer') { this.menu = 'prayer'; return this.renderCtl(); }
    if (id === 'appeal') return submit({ cmd: 'appeal' });
    if (id === 'guard') return submit({ cmd: 'guard' });
    if (id === 'flee') return submit({ cmd: 'flee' });
    if (id === 'sweep') return submit({ cmd: 'sweep', target: 0 });
    if (id === 'flash') { this.pend = { act: { cmd: 'flash' }, side: 'enemy' }; this.menu = 'target'; return this.renderCtl(); }
    if (id === 'totsuru') return submit({ cmd: 'totsuru' });
    if (id === 'repeat') { b.repeat(); for (const x of b.alive('ally')) if (!b.inputs[x.id]) b.inputs[x.id] = { cmd: 'guard' }; this.renderCtl(); return; }
    if (id.startsWith('sk:')) { const s = id.slice(3), d = SKILLS[s]; if (d.tgt === 'ally') return needTarget({ cmd: 'skill', skill: s }, 'ally'); if (d.tgt === 'one') return needTarget({ cmd: 'skill', skill: s }); return submit({ cmd: 'skill', skill: s, target: b.firstAlive() }); }
    if (id.startsWith('it:')) { const it = id.slice(3); const d = ITEMS[it]; if (d.atk) return needTarget({ cmd: 'item', item: it }); if (d.hp || d.mp || d.rev || d.cure) return needTarget({ cmd: 'item', item: it }, 'ally', !!d.rev); return submit({ cmd: 'item', item: it, target: a.id }); }
    if (id.startsWith('pr:')) { const t = id.slice(3); if (t === 'm') return submit({ cmd: 'prayer', tier: t }); return needTarget({ cmd: 'prayer', tier: t }); }
    if (id.startsWith('tg:')) { const v = id.slice(3); const act = { ...this.pend.act }; if (act.cmd === 'flash') { const m = b.flash(+v); if (m) { this.toast(m); } else this.toast('燃料が足りない'); this.menu = 'main'; this.pend = null; return this.renderAll(); } act.target = this.pend.side === 'ally' ? v : +v; return submit(act); }
  }
  async runRound() {
    const g = this.g, b = g.battle; if (this.animating || !b) return;
    const L0 = g.live;   // 勝ったあと、会話や精算で g.live が null になっても、勝利表示は戦闘中の値で出す
    this.animating = true; $('dlg').hidden = true; $('ctl').innerHTML = '<div class="who"><span>…</span></div>';
    this.vs.gg = { tete: b.tete.gauge, ban: (L0 && L0.ban) || 0 }; this.vs.banSaid = (L0 && L0.ban >= 50) || false;
    this.vs.view = this.snapView(b);   // 見た目は、ログを1行ずつ見せるのに合わせて変える(結果を先に見せない)
    if (g.songOn()) await this.runSong(b);
    else { const log = g.battleRun() || []; await this.playLog(log, b); }
    this.vs.view = null; this.vs.gg = null;
    this.animating = false;
    if (g.battle && !this.pendingEnd) g.afterRound();
    if (this.pendingEnd) {
      const end = this.pendingEnd; this.pendingEnd = null;
      const r = end.res; this.clearToasts();
      if (r === 'win') { this.snd.jingle('success'); this.banner('勝利', L0 ? `同接 ${Math.floor(L0.V)}  熱量 ${Math.floor(L0.heat)}` : ''); }
      else if (r === 'flee') this.banner('にげた', ''); else this.banner('全滅', '');
      await sleep(900); if (g.battle && g.battle !== b) return;   // 勝利の表示のあいだに次の戦闘が始まっていたら、その画面と選びかけのコマンドに触らない
      this.vs.showing = false; this.vs.last = null; $('app').dataset.b = '0'; this.clearEnemyBars();
    }
    this.menu = 'main'; this.renderDlg(); this.renderAll();
  }
  // ----- 歌枠(第5章。CH5 §7)-----
  // 1 ラウンド:輪のところで止まりながら、記録を少しずつ見せる。輪は前の行を見せている間に縮みはじめ、当てた瞬間に技が出る
  async runSong(b) {
    const g = this.g, R = g.battleSteps(); if (!R) return; let j = null, hit = null, s; this.songReset();
    try {
      do {
        s = R.next(j); j = null;
        await this.playLog(s.log, b, { hit, tail: !!s.ring }); hit = null;
        if (s.ring) { const r = await this.ring({ head: s.ring.name, label: s.ring.skill ? SKILLS[s.ring.skill].name : { attack: 'たたかう', sweep: 'なぎ払い', prayer: '祈り銭技', tete: 'てぇてぇ' }[s.ring.cmd] }); j = g.songJudge(r.dt, r.auto); this.songShow(j); hit = j.r; }
      } while (!s.done);
    } finally { this.songClose(); }
  }
  // 輪を 1 つ出して、たたかれるのを待つ。返り値 { dt(ms。遅い = +。たたかなければ null), auto }
  //   raw: 調整の画面用(おまかせ・端末の遅れを使わない。幅を広く取る)
  ring({ head = '', label = '', raw = false, lead = null, tick = false } = {}) {
    const st = this.settings, g = this.g, el = $('song'), rg = $('sgring'), auto = !raw && !!st.songAuto, lag = raw ? 0 : st.songLag || 0, fast = st.bspeed === 'fast' && !raw;
    const o = g.live ? g.songOpts() : {}, late = raw ? 350 : goodMs(o), early = raw ? 400 : 350;
    if (lead == null) lead = fast ? 420 : 620;
    const arm = () => { const n = this.snd.nextBeat(lead, fast ? 2 : 1); return { t0: performance.now(), at: n.at }; };
    let W = arm(), last = performance.now(), ticked = false; el.hidden = false; el.classList.toggle('auto', auto); el.classList.toggle('raw', raw); clearTimeout(this.sgT);
    $('sghead').innerHTML = `<b>${esc(head)}</b><span>${esc(label)}</span>`; $('sgtarget').className = '';
    const so = g.save && g.save.ch5 && g.save.ch5.song; $('sghint').textContent = raw ? '' : auto ? 'おまかせ中' : so && so.perfect + so.good + so.miss < 10 ? '重なったら\nタップ!\n(下の どこでも)' : '';
    rg.className = ''; rg.style.transform = 'scale(1.95)'; rg.style.opacity = 1;
    return new Promise(res => {
      const done = dt => { if (!this._ring) return; this._ring = null; cancelAnimationFrame(raf); el.onpointerdown = null; rg.style.opacity = 0; res({ dt, auto }); };
      const tap = ts => { const now = performance.now(), at = ts && Math.abs(ts - now) < 1000 ? ts : now; if (auto) return done(0); const dt = at - W.at - lag; if (dt < -early) { $('sgtarget').classList.remove('dull'); void $('sgtarget').offsetWidth; $('sgtarget').classList.add('dull'); return; } done(dt); };   // 早すぎるタップ(連打)は数えない
      this._ring = { tap, at: () => W.at + lag };
      const frame = () => {
        if (!this._ring) return; const now = performance.now();
        if (now - last > 400 && now > W.at - 150) { W = arm(); ticked = false; }   // 画面が裏に回った・ひどく重かった:その輪は無かったことにして出し直す
        last = now;
        const p = (now - W.t0) / (W.at - W.t0), k = 1 + 0.95 * (1 - p); rg.style.transform = `scale(${Math.max(0.72, k).toFixed(3)})`;
        const near = Math.abs(now - W.at); rg.className = near <= perfectMs(o) ? 'hot' : now > W.at ? 'late' : '';
        if (tick && !ticked && now >= W.at - 8) { ticked = true; this.snd.songNote('tick'); }
        if (auto && now >= W.at) return done(0);
        if (now > W.at + lag + late + 25) return done(null);
        raf = requestAnimationFrame(frame);
      };
      let raf = requestAnimationFrame(frame);
      el.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); this.snd.unlock(); tap(e.timeStamp); };
    });
  }
  // 判定を見せる:円の中の文字・広がる輪・連続の数・サビまでの点・音
  songShow(j) {
    const w = $('sgword'), bu = $('sgburst'), tg = $('sgtarget'), c = $('sgcombo');
    w.textContent = WORD[j.r]; w.className = ''; bu.className = ''; tg.className = ''; void w.offsetWidth; w.className = 'go ' + j.r; bu.className = 'go ' + j.r; tg.className = 'hit ' + j.r;
    c.textContent = j.combo > 1 ? j.combo : ''; $('sgcl').style.visibility = j.combo > 1 ? 'visible' : 'hidden'; if (j.combo > 1) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
    this.songDots(j.dots, j.chorus); this.songN = j.r === 'perfect' ? (this.songN || 0) + 1 : 0;
    this.snd.songNote(j.chorus ? 'sabi' : j.r, this.songN - 1); if (j.r === 'perfect' && navigator.vibrate && !this.settings.mute) { try { navigator.vibrate(12); } catch (e) { /* なし */ } }
  }
  songReset() { const L = this.g.live, t = (L && L.song) || newTally(); this.songN = t.st.n; $('sgcombo').textContent = t.combo > 1 ? t.combo : ''; $('sgcl').style.visibility = t.combo > 1 ? 'visible' : 'hidden'; $('sgword').className = ''; $('sgburst').className = ''; $('sgtarget').className = ''; this.songDots(t.st.n); }
  songDots(n, full) { const d = $('sgdots'); [...d.children].forEach((x, i) => { x.className = i < n ? 'on' : ''; }); d.className = full ? 'full' : ''; }
  songClose() { this._ring = null; clearTimeout(this.sgT); this.sgT = setTimeout(() => { if (this._ring) return; $('song').hidden = true; $('sgword').className = ''; $('sghead').textContent = ''; }, 120); }
  // カラオケの機械:1 曲(16 拍)。戦闘と同じ輪を、拍ごとに続けて出す
  async songSolo({ n, place }) {
    const g = this.g; if (this.animating) return; this.animating = true; this.releaseInput(); this.renderCtl();
    const t = newTally(), r0 = this.snd.cur; this.songReset(); this.songN = 0; this.songDots(0); $('sgcombo').textContent = ''; $('sgcl').style.visibility = 'hidden'; this.snd.playBgm(MUSIC.song); this.banner('1 曲目', '輪が 重なったら、画面の下を タップ'); await sleep(900);
    for (let i = 0; i < n; i++) {
      const r = await this.ring({ head: `${i + 1} / ${n}`, label: '拍', lead: i ? (i % 4 === 3 ? 800 : 420) : 900 }), j = g.songJudge(r.dt, r.auto, t); this.songShow(j);
      if (g.live) { g.live.addHeat(j.r === 'perfect' ? 1 : 0); if (j.r !== 'miss' && i % 3 === 0) this.flowBurst(); if (j.chorus) this.banner('サビ!', '通りの みんなが 歌いだした'); }
    }
    this.songClose(); this.animating = false; const e = g.soloEnd(place, t); this.snd.playBgm(g.bgmKey ? g.bgmKey() : r0);
    g.say([{ who: '', t: `歌いおわった。「${e.rank}」 完璧 ${t.perfect}・良 ${t.good}・外し ${t.miss}(最高の連続 ${t.max})` }, ...(e.live ? [{ who: 'ピコ', t: `同接 +${e.dV}、祈り銭 ${e.coins}銭です!${g._tower ? '眠気も すこし さめました。' : ''}` }] : [])]);
    this.renderAll(); this.renderDlg();
  }
  // 設定「タイミングの調整」:8 回たたいて、ずれの真ん中を端末の遅れにする。± でも直せる
  lagScreen(msg = '') {
    const st = this.settings, v = () => (st.songLag || 0), set = x => { st.songLag = Math.max(-250, Math.min(250, Math.round(x))) || 0; this.g.store.setMeta({ settings: st }); };
    this.setCustom(`<h2>歌枠のタイミングの調整</h2><div class="say">いつも「遅い」側に ずれるときは +、「早い」側なら − にします。<br>「たたいて合わせる」で、音と輪に合わせて 8 回 たたくと、自動で 決まります。</div>
      <div class="lagv num">${v() > 0 ? '+' : ''}${v()}<small> ms</small></div>${msg ? `<div class="say note">${esc(msg)}</div>` : ''}
      <div class="lagb"><button class="sbtn" data-l="-10">−10</button><button class="sbtn" data-l="0">0 に戻す</button><button class="sbtn" data-l="10">+10</button></div>
      <button class="sbtn go" id="lagTap" style="justify-content:center">たたいて合わせる(8 回)</button><button class="sbtn" id="sBack" style="justify-content:center">もどる</button>`, el => {
      el.querySelectorAll('[data-l]').forEach(b => { b.onclick = () => { const d = +b.dataset.l; set(d ? v() + d : 0); this.snd.sfx('move'); this.lagScreen(); }; });
      $('lagTap').onclick = () => this.lagRun(set); $('sBack').onclick = () => { this.snd.sfx('cancel'); this.settingsScreen(); };
    });
  }
  async lagRun(set) {
    const out = []; if (this._ring || this.lagOn) return; this.lagOn = true; this.snd.unlock(); this.songDots(0); $('sgcombo').textContent = ''; $('sgcl').style.visibility = 'hidden'; $('sgword').className = '';
    for (let i = 0; i < 8; i++) { const r = await this.ring({ head: `${i + 1} / 8`, label: 'ここを タップ', raw: true, lead: i ? 700 : 1200, tick: true }); if (r.dt != null) { out.push(r.dt); this.songShow({ r: 'good', combo: 0, dots: 0 }); } }
    this.songClose(); this.lagOn = false; out.sort((p, q) => p - q);
    if (out.length < 4) return this.lagScreen('たたけた回数が 足りませんでした。もう一度 ためしてください');
    const m = out.length % 2 ? out[(out.length - 1) / 2] : (out[out.length / 2 - 1] + out[out.length / 2]) / 2; set(m); this.lagScreen(`合わせました(${out.length} 回の 真ん中)`);
  }
  // ----- 戦闘ログの帯(画面上部。1 行ずつ見せる。タップで早送り。直近 3 行は残す) -----
  blogAdd(text, kind = '') {
    const box = $('blog'); if (!box) return; const d = document.createElement('div'); d.className = 'bl ' + kind; d.textContent = text; box.appendChild(d);
    while (box.children.length > 3) box.firstChild.remove();
    [...box.children].forEach((c, i, a) => c.classList.toggle('old', i < a.length - 1));
  }
  blogClear() { const box = $('blog'); if (box) box.innerHTML = ''; }
  // 1 行を見せる間。ふつう=そのまま、はやい=短く。ステージをタップすると今の待ちを飛ばす
  beat(ms) { const k = this.settings.bspeed === 'fast' ? 0.4 : 1; return new Promise(res => { const t = setTimeout(done, ms * k); const self = this; function done() { clearTimeout(t); if (self._skip === done) self._skip = null; res(); } this._skip = done; }); }
  nameOf(b, key) { const e = b.enemies.find(x => x.key === key) || b.allies.find(x => x.id === key) || (b.guests || []).find(x => x.id === key); return e ? e.name : ''; }
  // 戦闘の見た目用の HP と生死。ラウンドの結果は一度に決まるが、画面にはログの順に反映する
  snapView(b) { const m = new Map(); for (const u of [...b.enemies, ...b.allies, ...(b.guests || [])]) m.set(u.side === 'enemy' ? u.key : u.id, { hp: u.hp, alive: u.alive, max: u.maxHp }); return m; }
  vw(u) { const v = this.vs.view && this.vs.view.get(u.side === 'enemy' ? u.key : u.id); return v || u; }
  viewHit(key, f) { const v = this.vs.view && this.vs.view.get(key); if (v) f(v); }
  //   opt(歌枠)= { hit: 1 行目は判定の直後(待たせない), tail: 最後の 1 行は次の輪と重ねて見せる }
  async playLog(log, b, opt = {}) {
    const SILENT = ['teteg', 'ban']; let li = -1, lastI = log.length - 1; while (lastI > 0 && SILENT.includes(log[lastI].k)) lastI--;
    const jr = opt.hit, jm = jr === 'perfect' ? ' ♪×1.15' : jr === 'miss' ? ' ×0.9' : ''; let mine = !!jr;   // mine: 判定した人の行動のあいだ
    const beat0 = this.beat.bind(this), beat = ms => (opt.tail && li >= lastI ? Promise.resolve() : beat0(opt.hit && li === 0 ? Math.min(ms, 110) : ms));
    const vs = this.vs, now = () => performance.now(), nm = k => this.nameOf(b, k);
    const show = (s, kind) => this.blogAdd(s, kind);
    vs.acting = null;
    for (const l of log) {
      li++; if (l.k === 'act' && li > 0 && !(b.allies.some(a => a.id === l.who))) mine = false;
      switch (l.k) {
        case 'sabi': this.banner('サビ!', '全員で歌え — ラウンドの終わりに 弾幕が来る'); this.flowBurst(); show('サビに入った! 視聴者が 歌いだした', 'good'); await beat(350); break;
        case 'act': { show(l.s, 'act'); vs.acting = { key: l.who, t0: now() }; const tgt = l.to || (b.enemies.find(e => e.alive) || {}).key; if (l.fx) vs.fx.push({ kind: l.fx === 'fire' ? 'fire' : l.fx === 'light' ? 'light' : 'slash', to: tgt, t0: now(), dur: 380 }); if (l.fx === 'enemyhit') this.snd.sfx('hit'); await beat(750); vs.acting = null; break; }
        case 'fx': vs.fx.push({ kind: l.fx, to: l.to, t0: now(), dur: 420 }); this.snd.sfx(l.fx === 'fire' ? 'fire' : 'magic'); await beat(300); break;
        case 'text': show(l.s, 'txt'); await beat(800); break;
        case 'miss': { const p = this.flPos(b, l.to); vs.floaters.push({ x: p.x, y: p.y, text: 'MISS', color: '#f2eaf1', t0: now() }); show(`→ ${nm(l.to)}には 当たらなかった`, 'res'); await beat(550); break; }
        case 'dmg': { this.viewHit(l.to, v => { v.hp = Math.max(0, v.hp - l.amount); }); const p = this.flPos(b, l.to); vs.floaters.push({ x: p.x, y: p.y, text: String(l.amount), color: l.crit || (mine && jr === 'perfect' && l.side !== 'ally') ? '#ffe18d' : l.side === 'ally' ? '#ef9597' : '#ffffff', crit: l.crit, t0: now() }); vs.shake[l.to] = now() + 360; this.snd.sfx(l.crit ? 'crit' : 'hit'); show(`→ ${nm(l.to)}に ${l.amount} ダメージ${l.crit ? '(会心!)' : ''}${l.weak ? '(弱点!)' : ''}${mine && l.side !== 'ally' ? jm : ''}`, l.side === 'ally' ? 'res bad' : 'res'); await beat(650); break; }
        case 'heal': { this.viewHit(l.to, v => { if (!v.alive) { v.alive = true; v.hp = 0; } v.hp = Math.min(v.max || 1e9, v.hp + l.amount); }); const p = this.flPos(b, l.to); vs.floaters.push({ x: p.x, y: p.y, text: '+' + l.amount, color: '#adbc3a', t0: now() }); this.snd.sfx('heal'); show(`→ ${nm(l.to)}の HP が ${l.amount} 回復`, 'res good'); await beat(550); break; }
        case 'down': case 'gone': this.viewHit(l.who, v => { v.alive = false; v.hp = 0; }); vs.dying.set(l.who, now()); show(`→ ${nm(l.who) || '相手'}は 倒れた`, 'res'); await beat(550); break;
        case 'toreko': this.banner('撮れ高!', l.s); this.snd.sfx('bonus'); show('撮れ高! ' + l.s, 'good'); await beat(1100); break;
        case 'donate': this.snd.sfx(l.amt >= 1000 ? 'gold' : 'coin'); show(`祈り銭 ${l.name}さん ${l.amt.toLocaleString()}銭`, 'coin'); this.sideLog(`${l.name}さん ${l.amt.toLocaleString()}銭`); await beat(350); break;
        case 'gold': this.banner('金の祈り!', `${l.coins.toLocaleString()}銭`); this.snd.sfx('gold'); show(`金の祈り! ${l.coins.toLocaleString()}銭`, 'coin'); await beat(900); break;
        case 'teteg': vs.gg = vs.gg || {}; vs.gg.tete = l.v; this.renderCgauge(); break;
        case 'ban': vs.gg = vs.gg || {}; vs.gg.ban = l.v; this.renderCgauge(); if (l.v >= 50 && !vs.banSaid) { vs.banSaid = true; show('BAN ゲージが 半分をこえた', 'res bad'); } break;
        case 'tete.ready': this.banner('てぇてぇ MAX', 'コマンドに「てぇてぇ」が出た'); this.snd.sfx('bonus'); show('てぇてぇゲージが たまった!', 'good'); await beat(700); break;
        case 'tete': this.banner(l.name, (l.names || []).join(' × ')); this.snd.sfx('gold'); this.flowBurst(); show(`てぇてぇ技「${l.name}」 ${(l.names || []).join(' × ')}`, 'act'); await beat(1100); break;
        case 'danmaku': show(`弾幕「${l.text}」! 敵全体に ${l.dmg}`, 'act'); this.flowBurst(); await beat(500); break;
        default: break;
      }
      this.flushVWhy();
    }
    vs.acting = null; if (!opt.tail) await this.beat(150);
  }
  flPos(b, key) { const e = b.enemies.find(x => x.key === key) || b.allies.find(x => x.id === key); if (!e) return { x: this.rd.W / 2, y: this.rd.H / 2 }; return e.side === 'enemy' ? { x: e.__cx || this.rd.W / 2, y: this.rd.big && e.__top != null ? e.__top + 40 : (e.__top != null ? e.__top : (e.__base || 80) - 40) - 18 } : { x: e.__x || 60, y: (e.__y || 120) - 16 * (this.rd.bs || 3) - 18 }; }
  // 同接の増減の理由(Live.log の増えた分)を短く出す
  flushVWhy() {
    const L = this.g.live; if (!L) return; const lg = L.log; if (this.vlogN == null || this.vlogLive !== L || lg.length < this.vlogN) { this.vlogN = lg.length; this.vlogLive = L; return; }
    const names = { 'odai.clear': 'お題達成', 'odai.fail': 'お題失敗', repeat: '同じ技の繰り返し', troll: '荒らし放置', toreko: '撮れ高', win: '勝利', closewin: 'ギリギリ勝利', appeal: 'アピール', prayer: '祈り銭技', gold: '金の祈り', pinch: 'ピンチ', absorb: '吸いとり', flee: 'にげた', 'battle.start': '戦闘開始', skip: 'お題スキップ', okaeri: 'おかえり', solo: '一曲', 'rule.keep': '掟を守った', 'rule.break': '乗っ取り' };
    for (let i = this.vlogN; i < lg.length; i++) { const [sg, why, dv] = lg[i]; const nmw = names[why]; if (!nmw || Math.abs(dv) < 0.5) continue; const t = `同接 ${dv > 0 ? '+' : ''}${Math.round(dv)}  ${nmw}`; this.vwhy = { t, at: performance.now() }; if (this.g.battle || this.vs.showing) this.blogAdd(t, 'v ' + (dv > 0 ? 'good' : 'bad')); }
    this.vlogN = lg.length;
  }
  // ----- メニュー・画面 -----
  openMenu() {
    const g = this.g; if (g.mode === 'END') { g.endScreen(); return; }   // エンディングの画面から開いた記録・設定は、開いた元(エンディング)へもどる
    if (g.screen && ['happen', 'choice', 'board'].includes(g.screen.type)) return;   // 選ぶシートの上にメニューを重ねない(重ねると、選ばないままシートが消えた)
    const inMenu = !!g.screen && !g.dlg && !g.battle && (g.mode === 'OFF' || g.mode === 'LIVE_FIELD');   // 画面の「もどる」からも開き直せる
    if (!g.canAct() && !inMenu) return;
    const ob = g.objective && g.objective();
    const rows = [
      ...(ob ? [{ t: '★ いまの目標:' + ob.t, s: ob.s, cb: () => { g.closeScreen(); g.say([{ who: 'ピコ', t: ob.t + '。' + ob.s + '。' }]); this.renderAll(); } }] : []),
      { t: '持ち物', cb: () => this.itemScreen() }, { t: 'ステータス', cb: () => this.statusScreen() }, { t: 'そうび', cb: () => this.equipScreen() }, { t: '図鑑', cb: () => this.dexScreen() }, { t: '名簿', cb: () => { this.rosterScreen(); } },
      { t: '設定', cb: () => this.settingsScreen() }, { t: '記録を書き出す', cb: () => this.exportScreen() },
    ];
    if (g.mode === 'OFF') rows.push({ t: 'セーブ', cb: () => { g.saveNow(); g.closeScreen(); } });
    if (g.live) rows.push({ t: '配信を閉じる', cb: () => { g.closeScreen(); g.closeMenu(); } });
    rows.push({ t: '素材のクレジット', cb: () => this.creditsScreen() });
    g.openList('メニュー', rows); this.renderScreen();
  }
  screenEl() { return $('screen'); }
  renderScreen() {
    const g = this.g, s = g.screen, el = $('screen');
    if (!s && this.titleOn) return;   // タイトルは同じ要素を使う
    if (!s) { el.hidden = true; el.innerHTML = ''; const hs = $('hsheet'); if (hs) hs.hidden = true; this.renderCtl(); return; }
    if (s.type !== 'happen' && s.type !== 'choice') { const hs = $('hsheet'); if (hs) hs.hidden = true; }
    if (s.type === 'happen' || s.type === 'choice') { this.renderHappen(s); return; }
    el.hidden = false; el.classList.toggle('low', !!s.low);   // 下 60% の高さのシート(片手で届く。第4章の鉢合わせ・料理台)
    const back = s.back ? `<button class="sbtn" id="sBack" style="justify-content:center">${esc(s.backLabel || 'もどる')}</button>` : '';
    const note = this.screenNote && performance.now() - this.screenNote.at < 6000 ? `<div class="say note">${esc(this.screenNote.t)}</div>` : '';
    if (s.type === 'list' || s.type === 'plan' || s.type === 'break') {
      const rows = s.rows.map((r, i) => `<button class="sbtn ${r.ok === false ? 'dis' : ''}" data-i="${i}"><span>${esc(r.t)}${r.s ? `<br><small>${esc(r.s)}</small>` : ''}</span>${r.h != null ? `<span class="bar2"><i style="width:${r.h * 100}%"></i></span>` : ''}</button>`).join('');
      el.innerHTML = `<h2>${esc(s.title)}</h2>${note}${s.type === 'break' ? '<div class="dim">配信は止まっています(休憩中の静止画)。長く休むと同接が減ります。</div>' : ''}${s.type === 'list' && s.sub ? `<div class="dim">${esc(s.sub)}</div>` : ''}${s.type === 'plan' ? `<div class="dim">旬度の棒は、その企画の鮮度。同じ企画を続けると下がります。上限 = 登録者 × 旬度。</div>` : ''}<div style="display:flex;flex-direction:column;gap:6px">${rows}</div>${back}`;
      el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const r = s.rows[+b.dataset.i]; if (r.ok === false) return this.snd.sfx('cancel'); this.snd.sfx('accept'); this.screenNote = null; r.cb && r.cb(); this.renderAll(); });
      const bb = $('sBack'); if (bb) bb.onclick = () => { s.back(); this.renderAll(); };
    } else if (s.type === 'board') this.renderBoard(s, back);
    else if (s.type === 'settle') this.renderSettle(s.res);
    else if (s.type === 'apology') this.renderApology(s.apo);
    else if (s.type === 'ending') this.renderEnding();
    else if (s.type === 'mods') this.renderMods(s);
    else if (s.type === 'cast') this.renderCast(s);
    else if (s.type === 'edit') this.renderEdit(s);
    else if (s.type === 'desk') this.renderDesk(s);
    else if (s.type === 'totsu') this.renderTotsu(s);
    else if (s.type === 'clash') this.renderClash(s);
    else if (s.type === 'cook') this.renderCook(s);
    else if (s.type === 'custom') { el.innerHTML = s.html; s.bind && s.bind(el); }
  }
  // 凸カード(CH2_3 §5.4):判断の材料は全部カードの上。時間制限なし。ボタンは [迎える][断る][見破る]([戦う])
  renderTotsu(s) {
    const c = s.card, el = $('screen'), g = this.g;
    const face = `Actor/Character/${c.face}/Faceset.png`;
    const shadow = `<svg class="tshadow" width="64" height="22" viewBox="0 0 64 22" aria-label="足もとの影"><ellipse cx="22" cy="14" rx="14" ry="5" fill="#141b1b" opacity=".45"/>${c.tail ? '<path d="M34 14 C46 12 50 5 58 8 C52 10 50 16 38 16 Z" fill="#141b1b" opacity=".45"/>' : ''}</svg>`;
    const clues = c.clues.map(k => `<div class="tclue ${k.liar ? 'liar' : ''}"><b>${k.liar ? '×' : '■'}${esc(k.who)}</b> ${esc(k.text)}</div>`).join('');
    const rv = c.revealed ? `<div class="treveal ${c.revealed}">${c.revealed === 'bake' ? '正体は 化け狸!' : '本物の凸の人'}</div>` : '';
    const btn = (id, t, cls = '') => `<button class="sbtn ${cls}" data-t="${id}" id="${id}" style="justify-content:center">${t}</button>`;
    const bad = c.bad;
    el.innerHTML = `<div class="tcard"><div class="thead"><span class="tag">凸</span>${c.prior ? '<span class="tprior">前に会った</span>' : ''}<small>${esc(c.claimJp)}</small></div>
      <div class="tbody"><img class="tface" alt="" src="${urlOf(face)}">${c.leaf ? '<i class="tleaf" title="木の葉"></i>' : ''}<div><b class="tname">${esc(c.name)}</b><div class="tline">「${esc(c.line)}」</div>${c.priorLine ? `<div class="tprior2">${esc(c.priorLine)}</div>` : ''}</div></div>
      <div class="tfoot"><small>足もと</small>${shadow}</div>${rv}<div class="tclues"><small>コメント</small>${clues}</div>
      <div class="tbtns">${btn('tt-accept', '迎える')}${btn('tt-refuse', '断る')}${bad ? btn('tt-fight', '戦う') : btn('tt-expose', '見破る')}</div>
      <div class="tsub"><button class="sbtn mini ${s.scans > 0 ? '' : 'dis'}" data-t="tt-scan" id="tt-scan">ピコの身元確認(MP5・あと${s.scans}回)</button>${s.konoha > 0 ? `<button class="sbtn mini" data-t="tt-leaf" id="tt-leaf">狸よけの葉(${s.konoha})</button>` : ''}</div></div>`;
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { if (b.classList.contains('dis')) return this.snd.sfx('cancel'); this.snd.sfx('accept'); g.screen.act(b.dataset.t); this.renderAll(); });
  }
  // 塔の案内板の受け皿:いまは一覧の形で、1 行目 = 札の名前と得るもの、2 行目 = 払うもの
  renderBoard(s, back) {
    const el = $('screen'), g = this.g; el.classList.add('low');
    const rows = s.cards.map((c, i) => { const [a, b] = boardLines(c); return `<button class="sbtn ${c.ok === false ? 'dis' : ''}" data-i="${i}"><span>${esc(a)}${b ? `<br><small>${esc(b)}</small>` : ''}</span></button>`; }).join('');
    el.innerHTML = `<h2>${esc(s.title || '案内板')}</h2>${s.sub ? `<div class="dim">${esc(s.sub)}</div>` : ''}<div style="display:flex;flex-direction:column;gap:6px">${rows}</div>${back}`;
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const ok = g.boardPick(+b.dataset.i); this.snd.sfx(ok ? 'accept' : 'cancel'); if (ok) this.renderAll(); });
    const bb = $('sBack'); if (bb) bb.onclick = () => { s.back(); this.renderAll(); };
  }
  setCustom(html, bind, back) { const g = this.g; g.setScreen({ type: 'custom', html, bind, back: back === undefined ? (() => g.mode === 'END' ? g.endScreen() : this.openMenu()) : back }); }
  itemScreen() {
    const g = this.g, sv = g.save; const its = Object.entries(sv.items).filter(([, n]) => n > 0);
    g.openList('持ち物', its.length ? its.map(([id, n]) => ({ t: ITEMS[id].name, s: `× ${n}`, cb: () => this.itemTarget(id) })) : [{ t: '(なにもない)', ok: false }], { back: () => this.openMenu() });
  }
  itemTarget(id) {
    const g = this.g, sv = g.save, d = ITEMS[id];
    if (d.reveal) { g.useItemField(id, 'yu'); this.itemScreen(); return; }
    if (!(d.hp || d.hpAll || d.mp || d.rev || d.cure || d.fuel || d.zz)) { this.toast('いまは使えない'); return; }
    g.openList(`${ITEMS[id].name} を だれに?`, sv.party.map(p => { const s = statsFor(p, g.lv); return { t: CR.crewName(p.id, sv), s: `HP ${p.hp}/${s.hp}  MP ${p.mp}/${s.mp}`, cb: () => { g.useItemField(id, p.id); this.itemScreen(); } }; }), { back: () => this.itemScreen() });
  }
  // ----- 装備(武器・防具・飾りが 1 枠ずつ) -----
  partyName(p) { return CR.crewName(p.id, this.g.save); }
  equipScreen() {
    const g = this.g, sv = g.save;
    g.openList('そうび(だれの?)', sv.party.map(p => { const e = p.equip || {}; return { t: this.partyName(p), s: ['w', 'a', 'x'].map(k => `${SLOT_NAME[k]}:${e[k] ? EQUIP[e[k]].name : '-'}`).join(' / '), cb: () => this.equipMember(p.id) }; }), { back: () => this.openMenu() });
  }
  equipMember(pid) {
    const g = this.g, p = g.save.party.find(x => x.id === pid), e = p.equip || {};
    g.openList(`${this.partyName(p)} のそうび`, ['w', 'a', 'x'].map(k => ({ t: `${SLOT_NAME[k]}:${e[k] ? EQUIP[e[k]].name : 'なし'}`, s: e[k] ? gearText(EQUIP[e[k]]) : 'タップで えらぶ', cb: () => this.equipPick(pid, k) })), { back: () => this.equipScreen() });
  }
  equipPick(pid, slot) {
    const g = this.g, p = g.save.party.find(x => x.id === pid), cur = (p.equip || {})[slot];
    const rows = [];
    if (cur) rows.push({ t: 'はずす', cb: () => { g.equip(pid, slot, null); this.equipMember(pid); } });
    for (const [id, e] of Object.entries(EQUIP)) {
      if (e.slot !== slot || g.gearOwned(id) < 1 || !CR.canWear(e, pid)) continue;
      const mine = cur === id, free = g.gearFree(id) > 0;
      rows.push({ t: `${e.name}${mine ? '(つけている)' : ''}`, s: `${gearText(e)}${!mine && !free ? '  ほかの人がつけている' : ''}`, ok: mine || free, cb: () => { if (!mine) g.equip(pid, slot, id); this.equipMember(pid); } });
    }
    if (!rows.length) rows.push({ t: '(もっていない。行商人で買える)', ok: false });
    g.openList(`${SLOT_NAME[slot]}を えらぶ`, rows, { back: () => this.equipMember(pid) });
  }
  statusScreen() {
    const g = this.g, sv = g.save, L = g.lv; const next = subForLevel(L + 1);
    const pc = sv.party.map(p => { const s = statsFor(p, L); return `<div class="row"><span>${esc(CR.crewName(p.id, sv))}</span><span>HP ${p.hp}/${s.hp} MP ${p.mp}/${s.mp} 攻${s.atk} 魔${s.mag} 守${s.def} 速${s.spd} 映え${s.ei}</span></div><div class="row"><span></span><span class="dim">${['w', 'a', 'x'].map(k => `${SLOT_NAME[k]}:${p.equip && p.equip[k] ? esc(EQUIP[p.equip[k]].name) : '-'}`).join(' ')}</span></div>`; }).join('');
    const regs = Object.keys(sv.regulars).filter(k => sv.regulars[k].on).map(k => REGULARS[k].name).join('、');
    this.setCustom(`<h2>ステータス</h2><div class="row"><span>チャンネル Lv</span><b>${L}</b></div><div class="row"><span>登録者</span><b>${sv.sub} / 次 ${next}</b></div><div class="row"><span>所持金</span><b>${sv.coins} 銭</b></div>${pc}
      <div class="row"><span>評判</span><b>${sv.rep}</b></div><div class="row"><span>炎上度</span><b>${Math.floor(sv.flame)}${sv.flaming ? ' (炎上中)' : ''}</b></div>
      <div class="row"><span>絆 ピコ</span><b>${sv.bond.pico}</b></div><div class="row"><span>常連 (${g.vfloorNow()}人)</span><span>${esc(regs)}</span></div>
      <button class="sbtn" id="sBack" style="justify-content:center">もどる</button>`, el => { $('sBack').onclick = () => this.openMenu(); });
  }
  dexScreen() {
    const sv = this.g.save; const ids = Object.keys(ENEMIES);
    const rows = ids.map(id => { const d = ENEMIES[id], r = sv.dex[id]; return `<div class="row"><span>${r ? esc(d.name) : '？？？'}</span><span>${r ? `遭遇${r.seen} 撃破${r.beat}  撮れ高 ${r.toreko ? '★ ' + esc(d.toreko) : '？ ' + (r.seen ? esc(d.hint) : '')}` : ''}</span></div>`; }).join('');
    this.setCustom(`<h2>撮れ高図鑑</h2>${rows}<button class="sbtn" id="sBack" style="justify-content:center">もどる</button>`, () => { $('sBack').onclick = () => this.openMenu(); });
  }
  settingsScreen() {
    const g = this.g, st = this.settings;
    const html = () => `<h2>設定</h2>
      <button class="sbtn" data-s="slow">コメントを ゆっくり<small>${st.speed === 'slow' ? 'ON' : 'OFF'}</small></button>
      <button class="sbtn" data-s="mute">音を ミュート<small>${st.mute ? 'ON' : 'OFF'}</small></button>
      <button class="sbtn" data-s="bspeed">戦闘の速さ<small>${st.bspeed === 'fast' ? 'はやい' : 'ふつう'}</small></button>
      <button class="sbtn" data-s="songauto"><span>歌枠のタイミングは おまかせ<br><small>輪は出るが、たたかなくても いつも「良」</small></span><small>${st.songAuto ? 'ON' : 'OFF'}</small></button>
      <button class="sbtn" data-s="songlag"><span>歌枠のタイミングの調整<br><small>音や画面が おくれる端末・無線イヤホンのとき</small></span><small>${st.songLag ? (st.songLag > 0 ? '+' : '') + st.songLag + ' ms' : 'なし'}</small></button>
      <button class="sbtn" data-s="flow">流れるコメント<small>${FLOWNAME[st.flow || 'normal']}</small></button>
      <button class="sbtn" data-s="happen">ハプニングの頻度<small>${st.happen === 'few' ? '少なめ' : 'ふつう'}</small></button>
      <button class="sbtn" data-s="one">片手持ちの配置(十字キーを右へ)<small>${st.oneHand ? 'ON' : 'OFF'}</small></button>
      <button class="sbtn" id="sBack" style="justify-content:center">もどる</button>`;
    const bind = () => { document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const k = b.dataset.s; if (k === 'songlag') return this.lagScreen(); if (k === 'songauto') st.songAuto = !st.songAuto; if (k === 'slow') st.speed = st.speed === 'slow' ? 'normal' : 'slow'; if (k === 'mute') st.mute = !st.mute; if (k === 'happen') st.happen = st.happen === 'few' ? 'normal' : 'few'; if (k === 'one') st.oneHand = !st.oneHand; if (k === 'bspeed') st.bspeed = st.bspeed === 'fast' ? 'normal' : 'fast'; if (k === 'flow') { const o = ['off', 'few', 'normal', 'many']; st.flow = o[(o.indexOf(st.flow || 'normal') + 1) % 4]; $('flow').innerHTML = ''; } g.slow = st.speed === 'slow'; this.snd.setMute(!!st.mute); $('app').classList.toggle('onehand', !!st.oneHand); g.store.setMeta({ settings: st }); $('screen').innerHTML = html(); bind(); }); $('sBack').onclick = () => this.openMenu(); };
    this.setCustom(html(), bind);
  }
  exportScreen() {
    const g = this.g; const data = JSON.stringify({ app: 'dousetsu', v: 1, settings: this.settings, telemetry: g.store.telemetry() }, null, 1);
    this.setCustom(`<h2>記録を書き出す(端末の中だけ)</h2><div class="dim">遊んだ記録です。外へは送りません。テストする人が、この JSON を渡してください。</div><textarea id="tj" readonly style="height:240px;background:#111;color:#ccc;border:1px solid #333;font-size:10px">${esc(data)}</textarea>
      <button class="sbtn" id="cp">クリップボードへコピー</button><button class="sbtn" id="dl">ファイルとして保存</button><button class="sbtn" id="sBack" style="justify-content:center">もどる</button>`, () => {
      $('cp').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(data).then(() => this.toast('コピーした')).catch(() => { $('tj').select(); }); };
      $('dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = 'dousetsu-telemetry.json'; a.click(); };
      $('sBack').onclick = () => this.openMenu();
    });
  }
  creditsScreen() {
    this.setCustom(`<h2>クレジット(素材台帳より)</h2><div class="say">絵・効果音:Ninja Adventure by Pixel-boy &amp; AAA (CC0)<br>音楽:魔王魂 (https://maou.audio/)</div><div class="dim">台帳:assets/CREDITS.md</div><button class="sbtn" id="sBack" style="justify-content:center">もどる</button>`, () => { $('sBack').onclick = () => this.openMenu(); });
  }
  // ----- タイトル -----
  showTitle() {
    const g = this.g; g.setMode('TITLE'); $('app').dataset.v = 'off'; document.documentElement.style.setProperty('--tl', '#e5473b');
    const has = g.store.load(1);
    const el = $('screen'); el.hidden = false;
    el.innerHTML = `<div class="title2">
      <div class="stby"><canvas id="tcv" width="176" height="99"></canvas>
        <div class="stop"><span class="chip"><i class="lamp2"></i>まもなく配信開始</span><span class="wait">待機 <b id="twait" class="num">3</b> 人</span></div>
        <div class="sbot"><span>開始まで</span><b id="tcd" class="num">00:09</b></div></div>
      <h1>同接勇者</h1><p>魔王討伐、生配信中。</p>
      <ol class="tchat" id="tchat"></ol>
      <button class="sbtn go" id="tNew"><span>はじめから</span><small>配信開始</small></button>
      <button class="sbtn ${has.ok ? '' : 'dis'}" id="tCont"><span>つづきから</span> <small>${has.ok ? `S ${has.data.sub} / ${has.data.state === 'BREAK' ? '配信中の休憩' : has.data.state === 'SETTLE' ? '配信の結果' : 'オフ'}` : has.reason === 'newer' ? '新しい版のセーブ(読めません)' : has.reason === 'broken' ? '壊れたセーブ(退避済み)' : 'セーブなし'}</small></button>
      <div class="two"><button class="sbtn sm" id="tTest">コメントの見分けテスト</button><button class="sbtn sm" id="tExp">計測の記録</button></div>
      <div class="dim keys">矢印=移動 / Z=決定 / X=メニュー・戻る。画面のボタンだけでも遊べます。</div></div>`;
    this.titleOn = true; this.tw = { n: 3, shown: 3, cd: 9, t0: performance.now(), chatAt: 0, chat: 0 };
    let newAsk = false;
    $('tNew').onclick = () => { this.snd.unlock(); if (has.ok && !newAsk) { newAsk = true; $('tNew').innerHTML = '<span>もう一度おすと はじめる</span><small>前の記録は消えます</small>'; return; } el.hidden = true; el.innerHTML = ''; g.newGame('ユウ'); this.started = true; this.titleOn = false; this.syncMode(); this.renderDlg(); };
    $('tCont').onclick = () => { if (!has.ok) return; this.snd.unlock(); el.hidden = true; g.loadData(has.data); this.started = true; this.titleOn = false; this.syncMode(); if (g.screen) this.renderScreen(); };
    $('tTest').onclick = () => this.test5(); $('tExp').onclick = () => { g.save = null; this.exportTitle(); };
  }
  exportTitle() { const data = JSON.stringify({ app: 'dousetsu', v: 1, telemetry: this.g.store.telemetry() }, null, 1); $('screen').innerHTML = `<h2>記録を書き出す</h2><textarea style="height:300px;background:#111;color:#ccc;font-size:10px" readonly>${esc(data)}</textarea><button class="sbtn" id="xb">もどる</button>`; $('xb').onclick = () => this.showTitle(); }
  // 縦切り確認 5:コメントの見分け
  test5() {
    const rng = Math.random; const kinds = ['regular', 'arashi', 'neta', 'other'];
    const mk = () => {
      const k = kinds[Math.floor(rng() * 4)];
      if (k === 'regular') { const id = ['nanashi', 'haha', 'mayoi', 'migihidari'][Math.floor(rng() * 4)]; const ls = REG_LINES[id]; return { k, kind: 'regular', name: REGULARS[id].name, color: REGULARS[id].color, text: ls[Math.floor(rng() * ls.length)][1] }; }
      const pick = kk => { const a = TEMPLATES.filter(t => t.k === kk); return a[Math.floor(rng() * a.length)]; };
      if (k === 'arashi') return { k, kind: 'arashi', name: '通りすがり', text: pick('arashi').t.replace(/\{.*?\}/g, '敵') };
      if (k === 'neta') { const t = pick('neta').t.replace(/\{.*?\}/g, '敵'); return { k, kind: 'neta', name: '', shown: '■'.repeat(Math.min(t.length, 14)), text: t }; }
      const kk = ['ouen', 'zatsu', 'shiji'][Math.floor(rng() * 3)]; const t = pick(kk); return { k: 'other', kind: kk, name: 'ひな', text: t.t.replace(/\{.*?\}/g, '敵') };
    };
    const res = { color: [], gray: [] }; let phase = 'color', n = 0; const total = 10;
    const el = $('screen');
    const next = () => {
      if (n >= total) { if (phase === 'color') { phase = 'gray'; n = 0; } else { const acc = a => a.length ? Math.round(100 * a.filter(Boolean).length / a.length) : 0; const r = { color: acc(res.color), gray: acc(res.gray), n: total * 2 }; this.g.tel('test5', r); el.innerHTML = `<h2>結果</h2><div class="row"><span>色あり 正解率</span><b>${r.color}%</b></div><div class="row"><span>色なし 正解率</span><b>${r.gray}%</b></div><div class="dim">合格の線:色あり 90%、色なし 85%</div><button class="sbtn" id="xb">もどる</button>`; $('xb').onclick = () => this.showTitle(); return; } }
      const it = mk(); n++;
      const cls = it.kind === 'regular' ? 'k-regular' : 'k-' + it.kind;
      const li = it.kind === 'regular' ? `<li class="${cls}"><i class="chip" style="background:${it.color}"></i><span class="nm">${esc(it.name)}</span><span class="tx">${esc(it.text)}</span></li>`
        : it.kind === 'neta' ? `<li class="k-neta"><span class="mk">!</span><span class="tag">ネタバレ</span><span class="tx">${esc(it.shown)}</span></li>`
        : it.kind === 'arashi' ? `<li class="k-arashi"><span class="mk">×</span><span class="nm">${esc(it.name)}</span><span class="tx">${esc(it.text)}</span></li>`
        : it.kind === 'shiji' ? `<li class="k-shiji"><span class="mk">→</span><span class="nm">${esc(it.name)}</span><span class="tx">${esc(it.text)}</span></li>`
        : it.kind === 'ouen' ? `<li class="k-ouen"><span class="mk">▲</span><span class="nm">${esc(it.name)}</span><span class="tx">${esc(it.text)}</span></li>`
        : `<li class="k-zatsu"><span class="mk"></span><span class="nm">${esc(it.name)}</span><span class="tx">${esc(it.text)}</span></li>`;
      el.innerHTML = `<h2>見分けテスト(${phase === 'color' ? '色あり' : '色なし'} ${n}/${total})</h2><div class="dim">1秒で消えます。どの種類?</div><ol id="feed" style="height:34px;${phase === 'gray' ? 'filter:grayscale(1)' : ''}">${li}</ol>
        <div class="grid" style="grid-template-columns:1fr 1fr"><button data-a="regular" style="height:56px">常連</button><button data-a="arashi" style="height:56px">荒らし</button><button data-a="neta" style="height:56px">ネタバレ</button><button data-a="other" style="height:56px">それ以外</button></div>`;
      let answered = false; const t0 = setTimeout(() => { const f = el.querySelector('#feed li'); if (f) f.style.visibility = 'hidden'; }, 1000);
      el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { if (answered) return; answered = true; clearTimeout(t0); res[phase].push(b.dataset.a === it.k); setTimeout(next, 150); });
    };
    next();
  }
  // ----- 精算 -----
  renderSettle(r) {
    const g = this.g, el = $('screen'), sv = g.save;
    const clips = r.clips.map((c, i) => `<canvas data-c="${i}" width="300" height="200"></canvas>`).join('');
    const star = (id) => `<div class="stars" data-q="${id}">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}">${n}</button>`).join('')}</div>`;
    el.innerHTML = `<h2>配信の結果 — ${esc(r.name || '')}</h2>
      ${r.accident ? '<div class="say">配信事故。同接が半分になった。お金と道具は無事。</div>' : ''}${r.legend ? '<div class="say">伝説の負け配信。登録者が増えた(ボス初回のみ)。</div>' : ''}
      <canvas id="graph" width="360" height="120"></canvas>
      <div class="row"><span>ピーク / 平均 / 長さ</span><b>${Math.floor(r.peak)} / ${Math.floor(r.avg)} / ${(r.min || 0).toFixed(1)}分</b></div>
      <div class="row"><span>アーカイブ再生</span><b>${r.A.toLocaleString()}</b></div>
      <div class="row"><span>登録者</span><b id="subn">${r.S0} → ${r.S1}</b></div>
      <div class="row"><span>チャンネル Lv</span><b>${r.lv0} → ${r.lv1}</b></div>
      <div class="row"><span>祈り銭 入った / 技で使った</span><b>${r.coinsIn.toLocaleString()} / ${r.spent.toLocaleString()}</b></div>
      <div class="row"><span>上納(2割)</span><b>- ${r.upkeep.toLocaleString()}</b></div>
      <div class="row"><span>持ち帰り</span><b>+ ${r.coinsTake.toLocaleString()} 銭</b></div>
      <div class="row"><span>撮れ高スポット / 撮れ高行動</span><b>${r.spotsGot} / ${r.toreko}</b></div>
      <div class="row"><span>炎上度 / 評判</span><b>${Math.floor(sv.flame)} / ${sv.rep}${sv.flaming ? '(炎上中)' : ''}</b></div>
      ${r.song && r.song.n ? `<div class="row"><span>歌枠</span><b>完璧 ${r.song.perfect}・良 ${r.song.good}・外し ${r.song.miss}(連続 ${r.song.max})</b></div>` : ''}
      ${r.typeName && r.type && r.type.id !== 'normal' ? `<div class="row"><span>企画の型:${esc(r.typeName)}</span><b>${{ ok: '達成', fail: '失敗', giveup: 'ギブアップ', none: '未達', vote: '民意', shoken: '初見', song: '歌いきった' }[r.typeRes] || ''}</b></div>` : ''}
      ${r.rusu && r.rusu.length ? r.rusu.map(x => `<div class="row"><span>${esc(CR.crewName(x.id, sv))} の留守番配信</span><b>+ ${x.coins} 銭${x.letter ? '  ' + esc(LS.shortName(x.letter)) + 'から手紙' : ''}</b></div>`).join('') : ''}
      ${r.joined && r.joined.length ? `<div class="row"><span>新しい常連</span><b>${r.joined.map(i => esc(LS.shortName(i))).join('・')}</b></div>` : ''}${r.mods && r.mods.length ? `<div class="row"><span>モデの親密度</span><b>${r.mods.map(i => esc(LS.shortName(i))).join('・')} +</b></div>` : ''}
      <h2>切り抜きカード${r.E ? ` <small class="num">評価 ×${r.E.toFixed(2)}</small>` : ''}</h2><div class="clips">${clips || '<div class="dim">今回は切り抜きなし</div>'}</div>
      <h2>アンケート</h2><div class="dim">お題は楽しかった?</div>${star('odai')}<div class="dim">同接の伸びは気持ちよかった?</div>${star('growth')}
      ${r.edit && r.edit.good.length ? '<button class="sbtn" id="sEdit" style="justify-content:center">切り抜きを編集する</button>' : ''}
      <button class="sbtn" id="sOk" style="justify-content:center;margin-top:6px">OK(町にもどる)</button>`;
    if ($('sEdit')) $('sEdit').onclick = () => { this.snd.sfx('accept'); this.editSt = null; const back = () => { g.setScreen({ type: 'settle', res: g.settleRes }); }; g.setScreen({ type: 'edit', back }); this.renderScreen(); };
    this.drawGraph($('graph'), r.graph, r.peak);
    el.querySelectorAll('canvas[data-c]').forEach(cv => this.drawClip(cv, r.clips[+cv.dataset.c], r.graph));
    const ans = {}; el.querySelectorAll('.stars').forEach(s => s.querySelectorAll('button').forEach(b => b.onclick = () => { s.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); ans[s.dataset.q] = +b.dataset.n; }));
    $('sOk').onclick = () => { if (ans.odai || ans.growth) g.tel('survey', { odai: ans.odai || null, growth: ans.growth || null, key: r.key, oneHand: !!this.settings.oneHand }); this.reportTaps(); g.finishSettle(); this.syncMode(); this.renderAll(); this.renderScreen(); this.renderDlg(); };
    this.snd.jingle(r.lv1 > r.lv0 ? 'levelup' : 'success');
  }
  reportTaps() { const t = this.g.tapLog; if (!t.length) return; const miss = t.filter(x => !x.hit).length; this.g.tel('taps', { n: t.length, miss, missRate: +(miss / t.length).toFixed(3), oneHand: !!this.settings.oneHand }); this.g.tapLog.length = 0; }
  drawGraph(cv, g, peak) {
    const c = cv.getContext('2d'); c.fillStyle = '#050505'; c.fillRect(0, 0, cv.width, cv.height);
    const max = Math.max(10, ...g) * 1.1; const n = g.length; c.strokeStyle = '#2a2a2a'; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(0, i * 30); c.lineTo(cv.width, i * 30); c.stroke(); }
    c.beginPath(); g.forEach((v, i) => { const x = n > 1 ? i * (cv.width - 8) / (n - 1) + 4 : 4, y = cv.height - 6 - v / max * (cv.height - 14); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.strokeStyle = '#adbc3a'; c.lineWidth = 3; c.stroke();
    const pi = g.indexOf(Math.max(...g)); const px = n > 1 ? pi * (cv.width - 8) / (n - 1) + 4 : 4, py = cv.height - 6 - g[pi] / max * (cv.height - 14);
    c.fillStyle = '#e0394c'; c.fillRect(px, py - 16, 2, 16); c.fillRect(px, py - 16, 12, 7); c.fillStyle = '#fff'; c.font = 'bold 14px sans-serif'; c.fillText(String(Math.floor(peak)), Math.min(px + 14, cv.width - 36), py - 8);
  }
  // 切り抜きカード(SNSに出る看板): その戦闘の敵の顔(Faceset ×2)+ ユウの顔(×2)+ コメント 3 行 + 同接グラフ。補間なし・整数倍
  drawClip(cv, cl, graph) {
    const W = 300, H = 200; cv.width = W; cv.height = H; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const col = cl.bad ? '#e0394c' : '#adbc3a'; c.fillStyle = col; c.fillRect(0, 0, W, 22);
    const kindName = { crit: '会心でとどめ', closewin: 'ギリギリ勝利', toreko: '撮れ高行動', simul: '同時達成', gold: '金の祈り', gyakuten: '同接逆転', ransack: '民家に不法侵入', pot: '壺割り勇者' };
    const k = cl.kind; const nm = (cl.frame && cl.frame.name) || kindName[k] || (k.startsWith('spot') ? '撮れ高スポット' : k.startsWith('odai') ? 'お題達成' : k);
    const F = '"BIZ UDPGothic","Noto Sans JP","Hiragino Kaku Gothic ProN",sans-serif';
    c.fillStyle = '#141b1b'; c.font = `900 13px ${F}`; c.textBaseline = 'middle'; c.fillText(`切り抜き ${cl.bad ? '(悪い) ' : ''}${nm}`, 8, 12);
    c.textAlign = 'right'; c.font = '700 17px "Barlow Condensed","Arial Narrow",sans-serif'; c.fillText(`${Math.floor(cl.score)}点`, W - 8, 12); c.textAlign = 'left';
    const fr = cl.frame || {}; const en = fr.enemies && fr.enemies[0];
    const face = (path, x, y) => { if (path && ready(path)) { c.fillStyle = '#141b1b'; c.fillRect(x - 2, y - 2, 80, 80); c.drawImage(img(path), x, y, 76, 76); } else { c.fillStyle = '#2a2a2a'; c.fillRect(x, y, 76, 76); } };
    face('Actor/Character/Boy/Faceset.png', 8, 30);
    const lines = fr.lines && fr.lines.length ? fr.lines : ['みてる', 'ごはん冷めるよ', 'よき'];
    const A = en && ENEMIES[en] ? eart(en) : null; face(A ? A.facePath : 'Actor/Character/Spirit/Faceset.png', 96, 30);
    c.fillStyle = '#f2eaf1'; c.font = `900 13px ${F}`; const nmE = A ? ENEMIES[en].name : 'ピコ'; for (let i = 0; i * 5 < nmE.length && i < 4; i++) c.fillText(nmE.slice(i * 5, i * 5 + 5), 182, 42 + i * 17);
    c.font = `900 12px ${F}`; lines.slice(0, 3).forEach((l, i) => { c.fillStyle = ['#71ddee', '#adbc3a', '#f2eaf1'][i]; c.fillRect(8, 118 + i * 15 - 4, 6, 8); c.fillStyle = '#f2eaf1'; c.fillText(String(l).slice(0, 22), 20, 118 + i * 15); });
    // 同接グラフ(「同接」の字はグラフの左下)
    const gx = 8, gy = 158, gw = W - 16, gh = 38; c.fillStyle = '#111'; c.fillRect(gx, gy, gw, gh);
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); const mx = Math.max(10, ...graph); graph.forEach((v, i) => { const x = gx + 34 + i * ((gw - 42) / Math.max(1, graph.length - 1)), y = gy + gh - 6 - v / mx * (gh - 14); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
    c.fillStyle = '#8d977f'; c.font = `700 11px ${F}`; c.fillText('同接', gx + 4, gy + gh - 8);
    c.textBaseline = 'alphabetic';
    cv.onclick = () => { cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'kirinuki.png'; a.click(); }); };
  }
  // ----- 謝罪配信 -----
  renderApology(a) {
    const el = $('screen'); clearTimeout(this.apoTimer);
    if (a.result) {
      el.innerHTML = `<h2>謝罪配信 — 結果</h2><div class="big">${a.result.verdict}</div><div class="row"><span>炎上度の変化</span><b>${a.result.d > 0 ? '+' : ''}${a.result.d}</b></div><div class="row"><span>炎上度</span><b>${Math.floor(a.result.flame)}</b></div><div class="dim">謝罪配信は 登録者も祈り銭も入りません。</div>${a.reacts.map((r, i) => `<div class="say">${esc(a.picks[i] ? a.picks[i].t : '……')}<br><span class="dim">コメント: ${esc(r)}</span></div>`).join('')}<button class="sbtn" id="aOk" style="justify-content:center">OK</button>`;
      $('aOk').onclick = () => { this.g.apologyDone(); this.syncMode(); this.renderAll(); }; return;
    }
    const sl = a.slots[a.i]; const slow = this.g.slow;
    el.innerHTML = `<h2>謝罪配信 ${a.i + 1}/5 — ${esc(sl.slot)}</h2><div class="dim">1枠 8秒。時間切れは「……(沈黙)」。言い訳と余計な一言は、燃えます。</div>${slow ? '' : '<div class="tm" id="tm" style="width:100%"></div>'}
      ${a.reacts.length ? `<div class="say">コメント: ${esc(a.reacts[a.reacts.length - 1])}</div>` : '<div class="say">コメント: (みんな見ている)</div>'}
      <div class="apo">${sl.parts.map((p, i) => `<button data-i="${i}">${esc(p.t)}</button>`).join('')}</div>`;
    el.querySelectorAll('.apo button').forEach(b => b.onclick = () => { clearTimeout(this.apoTimer); this.snd.sfx('accept'); this.g.apologyPick(+b.dataset.i); this.renderScreen(); });
    if (!slow) { const tm = $('tm'); requestAnimationFrame(() => { tm.style.transition = 'width 8s linear'; tm.style.width = '0%'; }); this.apoTimer = setTimeout(() => { this.g.apologyPick(null); this.renderScreen(); }, 8000); }
  }
  renderEnding() {
    const g = this.g, sv = g.save, el = $('screen');
    el.innerHTML = `<div class="title"><div class="dim">第${(g.screen && g.screen.n) || 1}章 おわり</div><h1>同接 3 → ${Math.floor(sv.streams.history.reduce((m, h) => Math.max(m, h.peak), 0))}</h1><p>見られているあいだだけ、勇者は強い。</p></div>
      <div class="row"><span>チャンネル Lv</span><b>${g.lv}</b></div><div class="row"><span>登録者</span><b>${sv.sub}</b></div><div class="row"><span>配信回数</span><b>${sv.streams.count}</b></div>
      <div class="say">宿屋の掲示板の「みてる」の主は、まだ分からない。(つづく)</div>
      <button class="sbtn" id="eExp">計測の記録を書き出す</button><button class="sbtn" id="eCont" style="justify-content:center">村にもどる(自由に遊ぶ)</button>`;
    $('eExp').onclick = () => this.exportScreen(); $('eCont').onclick = () => { g.setMode('OFF'); g.setScreen(null); g.afterEnding && g.afterEnding(); this.syncMode(); this.renderAll(); };
  }
}
void DIRV; void KIKAKU; void levelFor; void SFX; void apologyDelta; void elemName;
