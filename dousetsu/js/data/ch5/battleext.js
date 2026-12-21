// 第5章の敵ごとの特別ルール(CH5 §6)。形は第4章と同じ(init / act / do / beforeHit / hitFilter / roundEnd / onDown / onAllyCmd)。
// 時間帯は b.g._tower(塔の配信)から読む。ボス「塔の管理人」は b.endure(残りの耐久ラウンド)の間、HP が減らない(battle.js の hurt)。
import { P } from '../../params.js';
import { makeEnemy } from '../../battle.js';
import * as C from './clock.js';
import { ttNow, towerSkip } from './flow.js';

const bandNow = b => (b.g && b.g._tower && b.live ? C.bandOf(ttNow(b.g)) : 'yoi');
const hit = (b, e, pickA, name, pw = 100, kind = 'phys', to = null) => {
  const t = to || pickA(); if (!t) return null; b.log.push({ k: 'act', who: e.key, s: `${e.name}の ${name}!`, fx: 'enemyhit', to: t.id });
  if (kind === 'phys' && b.rng.next() > Math.max(0.75, Math.min(0.99, 0.95 + (e.spd - t.spd) / 400)) * (1 - evaOf(t))) { b.log.push({ k: 'miss', to: t.id }); return t; }
  const r = b.damage(e, t, { pw, kind }); b.hurt(t, r.dmg, { crit: r.crit, by: e.id, cmd: 'attack' }); return t;
};
function evaOf(t) { return (t.buffs || []).reduce((s, x) => s + (x.stat === 'eva' ? x.add : 0), 0); }
const hurtAll = (b, e, pw, msg, kind = 'mag') => {
  b.log.push({ k: 'act', who: e.key, s: msg });
  for (const t of b.alive('ally')) { const r = b.damage(e, t, { pw, kind, noCrit: true }); b.hurt(t, r.dmg, { by: e.id }); }
  for (const g of b.guests) if (g.alive) { const r = b.damage(e, g, { pw, kind, noCrit: true }); b.hurt(g, Math.max(1, Math.floor(r.dmg * P.totsu.guest.targetMul)), { by: e.id }); }
};
const addZZ = (b, n) => { const L = b.live; if (L && b.g && b.g._tower) L.sleep = Math.max(0, Math.min(99.5, (L.sleep || 0) + n)); };
function addEnemy(b, id, tag, noScale = false) {
  const x = makeEnemy(id, b.enemies.length); x.key = id + tag + b.enemies.length; const tn = b.tn;
  if (!noScale && tn && tn.enemy && tn.enemy.scale > 1 && !x.boss) { for (const k of ['atk', 'mag', 'def']) x[k] = Math.round(x[k] * tn.enemy.scale); x.maxHp = Math.round(x.maxHp * tn.enemy.scale); x.hp = x.maxHp; }
  const X = MOB[id]; if (X && X.init) X.init(x, b); b.enemies.push(x); return x;
}
const lastRound = (e, b) => (e._r = b.round);

const MOB = {
  yofukuro: {
    init(e, b) { const bd = bandNow(b); e.spd = Math.round(e.spd * ({ shinya: 1.2, ushi: 1.4 }[bd] || 1)); if (bd === 'ake') e.sleepR = 1; },
    act: (e, b) => (e.sleepR > 0 ? { kind: 'none' } : { kind: 'attack', name: '夜の羽ばたき' }),
    do(e, act, b, pickA) { if (act.kind === 'none') { b.log.push({ k: 'text', s: `${e.name}は ぐっすり 寝ている…` }); return true; } if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; } return false; },
    onAllyCmd(e, b, cmd) { if (cmd === 'appeal' && e.sleepR > 0) { e.sleepR = 0; e.woke = true; b.log.push({ k: 'text', s: `${e.name}は アピールで 目を覚ました「ホー…おはよう」` }); } },
    roundEnd(e, b) { if (e.sleepR > 0) e.sleepR--; },
    onDown(e, b) { if (e.woke) b.toreko(e, '寝ているフクロウを アピールで起こした「おはよう」', 40); },
  },
  oyatsu: {
    act: (e, b) => (b.round % 2 === 0 ? { kind: 'gnaw' } : { kind: 'attack', name: 'つまみ食い' }),
    do(e, act, b, pickA) {
      if (act.kind === 'gnaw') {
        const ids = ['nemuke', 'coffee', 'kitsuke5', 'kitsuke', 'yakusou', 'energy'], sv = b.save, id = ids.find(i => (sv.items[i] || 0) > 0);
        if (id) { sv.items[id]--; e.gnawed = id; b.log.push({ k: 'act', who: e.key, s: `${e.name}は 道具を かじった!` }); } else hit(b, e, pickA, 'かみつき');
        return true;
      }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    onDown(e, b) { if (e.gnawed) { b.save.items[e.gnawed] = (b.save.items[e.gnawed] || 0) + 1; b.log.push({ k: 'text', s: 'かじられた道具が 戻ってきた' }); } else b.toreko(e, 'かじられる前に 倒した「まだ食べてない!」', 40); },
  },
  madoromi: {
    act: (e, b) => (b.round % 2 === 0 ? { kind: 'lullaby' } : { kind: 'attack', name: 'とろけた体当たり' }),
    do(e, act, b, pickA) {
      if (act.kind === 'lullaby') { e.sang = true; b.log.push({ k: 'act', who: e.key, s: `${e.name}の 子守唄!(味方全体 眠気 +6)` }); addZZ(b, 6); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name, 100, 'mag'); return true; }
      return false;
    },
    onDown(e, b) { if (!e.sang) b.toreko(e, '子守唄の前に 倒した「歌わせなかった」', 40); },
  },
  yashoku: {
    onDown(e, b) {
      const o = b.alive('enemy').find(x => x.id === 'yashoku' && x !== e);
      if (o) { o.alive = false; o.fled = true; b.log.push({ k: 'text', s: `${o.name}は 仲間が やられて 逃げていった` }); b.log.push({ k: 'gone', who: o.key }); e.firstDown = b.round; }
      else if (e.both) b.toreko(e, '2 体とも 倒した「夜食、完食」', 40);
    },
    roundEnd(e, b) { const a = b.enemies.filter(x => x.id === 'yashoku'); if (a.length === 2 && a.every(x => !x.alive) && !a.some(x => x.fled)) b.toreko(e, '2 体とも 倒した「夜食、完食」', 40); },
  },
  take: {
    roundEnd(e, b) { if (e.alive) { const h = Math.floor(e.maxHp * 0.08); e.hp = Math.min(e.maxHp, e.hp + h); b.log.push({ k: 'text', s: `${e.name}が 伸びた(HP が少し戻った)` }); } },
    onDown(e, b) { if (b.round <= 3) b.toreko(e, '3 ラウンド以内に 刈った「剪定、完了」', 40); },
  },
  yuga: {
    roundEnd(e, b) { if (e.alive && b.live.heat >= 60 && b.alive('enemy').filter(x => x.id === 'yuga').length < 3 && !e.called) { e.called = true; const x = addEnemy(b, 'yuga', 'c'); b.log.push({ k: 'text', s: `${e.name}の 灯りに ${x.name}が 寄ってきた(熱量が高いと 増える)` }); } },
    onDown(e, b) { if (b.live.heat <= 40) b.toreko(e, '熱量 40 以下で 倒した「灯りに寄らなかった」', 40); },
  },
  mimic24: {
    act: (e, b) => ({ kind: 'attack', name: '宝箱のふた' }),
    do(e, act, b, pickA) { hit(b, e, pickA, act.name, 115); return true; },
  },
  wakatake: {
    onDown(e, b) { if (!e.called) { e.called = true; const x = addEnemy(b, 'take', 'w'); b.log.push({ k: 'text', s: `${e.name}は 倒れながら 芽を 呼んだ!` }); x.wk = b.round; } },
    roundEnd(e, b) { const ws = b.enemies.filter(x => x.id === 'wakatake' && x.called); if (ws.length && b.enemies.some(x => x.wk === b.round) && b.enemies.filter(x => x.wk === b.round).every(x => !x.alive) && !e.rooted) { e.rooted = true; b.toreko(e, '呼ばれた芽も 同じラウンドに 刈った「根こそぎ」', 40); } },
  },
  upa: {
    init(e, b) { const bd = bandNow(b); if (bd === 'asa' || bd === 'hiru') e.atk = Math.round(e.atk * 1.2); e.asaOn = bd === 'asa'; },
    onDown(e, b) { if (e.asaOn) b.toreko(e, '朝日のうちに 倒した「朝活、終了」', 40); },
  },
  yumeupa: {
    act: (e, b) => ({ kind: 'attack', name: '夢のしっぽ' }),
    do(e, act, b, pickA) { const dream = (b.live.sleep || 0) >= 70; hit(b, e, pickA, act.name, dream ? 135 : 100, 'mag'); if (dream && !e.said) { e.said = true; b.log.push({ k: 'text', s: `${e.name}は 眠い味方を 狙っている!` }); } return true; },
    onDown(e, b) { if ((b.live.sleep || 0) < 70) { addZZ(b, -5); b.toreko(e, '眠気 70 未満で 倒した「いい夢だった」', 40); } },
  },
  kintanu: {
    roundEnd(e, b) { if (b.round >= 3 && e.alive) { e.alive = false; e.fled = true; b.log.push({ k: 'text', s: `${e.name}は 寝てしまった(逃げた)…` }); b.log.push({ k: 'gone', who: e.key }); } },
    onDown(e, b) { b.live.coinsIn += 600; b.log.push({ k: 'text', s: '金色の寝息が こぼれた。祈り銭 600' }); b.toreko(e, '寝る前に 倒した「金のまくら」', 40); const sv = b.save; sv.gear = sv.gear || {}; if (!sv.gear.kin_makura) { sv.gear.kin_makura = 1; b.log.push({ k: 'text', s: '「金のまくら」を 手に入れた' }); } },
  },
  // 中ボス:鳴りやまない目覚まし(25F)
  mezamashi: {
    init(e) { e.baseAtk = e.atk; e.rang = 0; e.snooze = 0; e.snoozed = false; },
    act: (e, b) => (e.snooze > 0 ? { kind: 'none' } : (b.round % 2 ? { kind: 'attack', name: 'ベルのこぶし' } : { kind: 'bell' })),
    do(e, act, b, pickA) {
      if (act.kind === 'none') { b.log.push({ k: 'text', s: `${e.name}は スヌーズで 眠っている…(攻撃のチャンス)` }); return true; }
      if (act.kind === 'bell') { hit(b, e, pickA, 'ベルの体当たり', 120, 'mag'); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name, 110); return true; }
      return false;
    },
    roundEnd(e, b) {
      if (e.snooze > 0) { e.snooze--; if (e.snooze === 0) { e.atk = Math.round(e.baseAtk * 1.3); b.log.push({ k: 'text', s: `${e.name}が 起きた!(攻 ×1.3)` }); } }
      else if (!e.snoozed && e.hp <= e.maxHp * 0.5) { e.snoozed = true; e.snooze = 2; b.log.push({ k: 'text', s: `${e.name}は スヌーズを 押した…2 ラウンド 眠る!` }); }
      if (b.round % 3 === 0 && e.alive) { e.rang++; hurtAll(b, e, 120, `${e.name}の ジリリリリ!!(味方全体にダメージ。かわりに 眠気 −25)`); addZZ(b, -25); }
    },
    onDown(e, b) { if (!e.rang) b.toreko(e, 'ジリリリを 1 回も鳴らさず 倒した「静かな朝」', 60); },
  },
  // 覚醒戦:宵闇のルナ(50F)
  kageluna: {
    init(e, b) {
      e.ban = 0; e.stopR = 0; e.veilR = 0; e.talk = 0; e.talkR = -9;
      b.mirrorKiss = n => { if (!e.alive || e.persuaded) return; e.ban = Math.min(100, e.ban + n); b.log.push({ k: 'text', s: `鏡の BAN:${e.name}の ゲージも ${e.ban}/100` }); if (e.ban >= 100) { e.ban = 0; e.stopR = 2; b.log.push({ k: 'text', s: `${e.name}は 一時停止処分!(2 ラウンド動けない。受けるダメージ ×1.5)` }); } };
      b.onTalk = a => {
        if (a.id !== 'luna' || !e.alive) return; e.talk++; e.talkR = b.round; const need = (b.save.bond.luna || 0) >= 30 ? 2 : 3;
        b.log.push({ k: 'text', s: `ルナ「……ねえ。鎧を脱いだわたしを、見て」(${e.talk}/${need})` });
        if (e.talk >= need) {
          e.persuaded = true; b.log.push({ k: 'text', s: `${e.name}は 武器を 下ろした「……編み物と、寝ぐせ。それで、いいのね」` });
          b.toreko(e, '素顔で話して 説得した「素顔」', 60); b.live.addClip('toreko', 30, b.frame ? b.frame('toreko') : {});
          for (const x of b.alive('enemy')) b.hurt(x, x.hp + 1, { by: 'luna', silent: true });
        }
      };
    },
    act(e, b) {
      if (e.stopR > 0) return { kind: 'none' }; const m = b.round % 3; return m === 1 ? { kind: 'charmback' } : m === 2 ? { kind: 'veil' } : { kind: 'nobody' };
    },
    do(e, act, b, pickA) {
      const luna = b.alive('ally').find(x => x.id === 'luna');
      const pick = () => (luna && e.talkR === b.round - 0 && b.rng.next() < 0.6 ? luna : pickA());
      if (act.kind === 'none') { b.log.push({ k: 'text', s: `${e.name}は 動けない…` }); return true; }
      if (act.kind === 'charmback') { hit(b, e, pick, '魅了返し', 100, 'mag'); return true; }
      if (act.kind === 'veil') { e.veilR = 2; b.log.push({ k: 'act', who: e.key, s: `${e.name}の 夜の帳!(回避 +25% 2 ラウンド)` }); return true; }
      if (act.kind === 'nobody') { hit(b, e, () => luna || pickA(), '「朝のあなたは 誰も見ない」', 150, 'mag'); return true; }
      return false;
    },
    hitFilter(t, a, b, c) { if (t.veilR > 0 && b.rng.next() < 0.25 && c.cmd !== 'tete') { b.log.push({ k: 'text', s: `${t.name}は 夜の帳に 隠れた` }); return 0; } return t.stopR > 0 ? 1.5 : 1; },
    roundEnd(e, b) {
      if (e.stopR > 0) e.stopR--; if (e.veilR > 0) e.veilR--;
      const dead = b.enemies.find(x => x.id === 'yuga_b' && !x.alive && !x.fled);
      if (dead && e.alive) { dead.alive = true; dead.hp = dead.maxHp; b.log.push({ k: 'text', s: '月光のガが また寄ってきた' }); }
    },
    onDown(e, b) { for (const x of b.enemies) if (x.id === 'yuga_b' && x.alive) { x.alive = false; x.fled = true; b.log.push({ k: 'gone', who: x.key }); } if (!e.persuaded) b.log.push({ k: 'text', s: `${e.name}は 朝の光に とけていった…` }); },
  },
};

// ---- ボス:塔の管理人(CH5 §6.4)----
const pagesOf = b => Object.keys((b.save.ch5 && b.save.ch5.pages) || {}).length;
function enterEndure(e, b) {
  const tt = b.g && b.g._tower ? ttNow(b.g) : 240, R0 = C.bossEndureRounds(tt, b.mercyN || 0, b.pages), R = Math.min(P.tower.boss.endureCap, R0 + e.extra);
  e.ph = 2; e.capHp = null; b.endure = R; e.nextSprout = 0; e.teteBefore = (b.stats && b.stats.tete) || 0;
  b.log.push({ k: 'text', s: `${e.name}は 塔と 一体になった!(無敵)夜明けまで あと ${R} ラウンド` });
  b.log.push({ k: 'text', s: '管理人「この夜は、終わらない」' }); b.log.push({ k: 'text', s: 'ピコ「……終わります。朝は、来ます」' });
  b.feed.say({ kind: 'ouen', name: '名無しの村人', color: '#9fd3c7', text: 'みてる。だから、寝ていいよ', shown: 'みてる。だから、寝ていいよ', life: 14, hold: true });
  b.tag('endure', 30); if (b.g) b.g.emit('bgm', b.g.bgmKey());
}
function sunrise(e, b) {
  const L = b.live; e.ph = 3; b.endure = 0; b.sunrise = true; e.atk = Math.round(e.baseAtk * 0.8); e.def = Math.round(e.baseDef * 0.7);
  const A = (b.tn && b.tn.ally) || {}; for (const a of [...b.allies, ...b.bench]) { for (const k of ['atk', 'mag', 'def', 'spd']) if (A[k]) a[k] = Math.round(a[k] / (1 + A[k])); }
  if (b.tn) { b.tn.ally = {}; b.tn.id = 'asa'; b.tn.hit = 0; }
  if (b.g && b.g._tower) { const tt = ttNow(b.g); if (tt < 480) towerSkip(b.g, 480 - tt + 1); }
  for (const a of b.alive('ally')) { const h = Math.floor(a.maxHp * 0.25); a.hp = Math.min(a.maxHp, a.hp + h); b.log.push({ k: 'heal', to: a.id, amount: h }); }
  addZZ(b, -25); L.Vmax = Math.floor(L.Vmax * 1.15); L.gainRaw(L.V * 0.06, 'sunrise'); L.addHeat(15);
  b.log.push({ k: 'text', s: '朝日が のぼった!(管理人の攻 −20%・守 −30%。味方全体 HP +25%・眠気 −25)' }); b.log.push({ k: 'text', s: '管理人「見ている者が、いるのに……」' });
  L.addClip('happen', 40, b.frame ? b.frame('dawn') : {}); b.tag('dawn', 30); e.sunR = b.round;
  if (b.g) b.g.emit('bgm', b.g.bgmKey());
}
export const KANRININ = {
  init(e, b) {
    e.baseAtk = e.atk; e.baseDef = e.def; e.ph = 1; e.extra = 0; e.charging = 0; e.capHp = Math.floor(e.maxHp * 0.6); e.prunes = 0;
    b.endure = 0; b.pages = pagesOf(b); b.yomiUsed = false;
    b.onTalk = a => {
      if (a.id !== 'yu' || b.yomiUsed) { b.log.push({ k: 'text', s: '日誌は もう 読み上げた' }); return; } b.yomiUsed = true; e.readNow = true;
      b.log.push({ k: 'text', s: `ユウは 管理人の日誌を 読み上げた…「配信を終えた日に、視聴者が 0 になるのが 怖かった」` });
      if (e.charging > 0) { e.charging = 0; b.log.push({ k: 'text', s: '延長のお知らせが 止まった!' }); e.readNow = false; }
    };
  },
  act(e, b) {
    const r = b.round;
    if (e.ph === 1) {
      if (e.charging > 0) { e.charging--; return e.charging === 0 ? { kind: 'extend' } : { kind: 'yari' }; }
      const m = r % 4; return m === 1 ? { kind: 'yari' } : m === 2 ? { kind: 'nobiru' } : m === 3 ? { kind: 'notice' } : { kind: 'yari' };
    }
    if (e.ph === 2) { const m = r % 3; return m === 0 ? { kind: 'lullaby' } : m === 1 ? { kind: 'night' } : b.alive('enemy').some(x => x.id === 'take') ? { kind: 'yari2' } : { kind: 'sprout' }; }
    if (e.finalSay === r - 1 && !e.finalDone) { e.finalDone = true; return { kind: 'final' }; }
    if (!e.finalSay && e.ph >= 3 && e.hp <= e.maxHp * 0.15) { e.finalSay = r; return { kind: 'announce' }; }
    return r % 2 ? { kind: 'yari' } : { kind: 'night' };
  },
  do(e, act, b, pickA) {
    switch (act.kind) {
      case 'yari': hit(b, e, pickA, '竹槍', e.ph === 1 ? 170 : 200); return true;
      case 'yari2': hit(b, e, pickA, '竹のむち', 90); return true;
      case 'nobiru': if (!e.grown) { e.grown = true; e.prunes = 0; e.def = Math.round(e.baseDef * 1.2); b.log.push({ k: 'act', who: e.key, s: `${e.name}は 伸びた!(守 +20%。物理 2 発の「剪定」で戻る)` }); } else hit(b, e, pickA, '竹槍', 200); return true;
      case 'notice': e.charging = b.pages >= 3 ? 2 : 1; e.chargeHp = e.hp; b.log.push({ k: 'text', s: `${e.name}は 「延長のお知らせ」の準備をしている!(HP の 1 割を削ると 止まる)` }); return true;
      case 'extend':
        if (e.hp <= e.chargeHp - e.maxHp * 0.1 || e.readNow) { e.readNow = false; b.log.push({ k: 'text', s: '延長のお知らせを 止めた!' }); b.emit({ type: 'stopNotice' }); }
        else { e.extra = Math.min(P.tower.boss.endureCap, e.extra + 1); b.log.push({ k: 'act', who: e.key, s: `${e.name}の 延長のお知らせ!(夜が ひと晩 長くなる…耐久ラウンド +1)` }); }
        return true;
      case 'lullaby': b.log.push({ k: 'act', who: e.key, s: `${e.name}の 子守唄…(味方全体 眠気 +${Math.max(4, P.tower.boss.lullaby - P.tower.boss.mercyLullaby * (b.mercyN || 0))})` }); addZZ(b, Math.max(4, P.tower.boss.lullaby - P.tower.boss.mercyLullaby * (b.mercyN || 0))); return true;
      case 'night': hurtAll(b, e, e.ph === 2 ? 70 : 120, `${e.name}の 終わらない夜!`); return true;
      case 'sprout': { const n = b.alive('enemy').filter(x => x.id === 'take').length; for (let i = n; i < 2; i++) { const x = addEnemy(b, 'take', 'k', true); x.sproutAt = b.round; x.maxHp = Math.round(x.maxHp * 0.5); x.hp = x.maxHp; } b.log.push({ k: 'act', who: e.key, s: `${e.name}は 芽を 呼んだ!(芽が生きたままだと 夜が長くなる)` }); return true; }
      case 'announce': b.log.push({ k: 'text', s: `${e.name}は 「最後の告知」を 準備している…!(次のラウンド 全体に大ダメージ。防御か 月光の帳を)` }); return true;
      case 'final': hurtAll(b, e, 260, `${e.name}の 最後の告知!!`, 'phys'); return true;
      default: return false;
    }
  },
  hitFilter(t, a, b, c) {
    if (t.grown && c.kind === 'phys' && a && !a.guest && c.cmd !== 'prayer') { t.prunes++; if (t.prunes >= 2) { t.grown = false; t.def = t.baseDef; t.prunes = 0; b.log.push({ k: 'text', s: '剪定できた!守が 戻った' }); } }
    return 1;
  },
  roundEnd(e, b) {
    if (e.ph === 1 && e.hp <= e.maxHp * 0.6) { enterEndure(e, b); return; }
    if (e.ph === 2) {
      const L = b.live, last = b.endure === 1;
      b.endure--; if (b.g) towerSkip(b.g, P.tower.boss.roundTT); L.gainRaw(L.V * P.tower.boss.vPerRound, 'endure');
      if (b.alive('enemy').some(x => x.id === 'take' && x.sproutAt != null && x.sproutAt < b.round)) { if (b.endure < P.tower.boss.endureCap) { b.endure++; b.log.push({ k: 'text', s: '芽が 残っている…夜が 1 ラウンド 長くなった' }); } }
      if (last && b.stats && b.stats.tete > e.teteBefore) { b.toreko(e, '夜明け前の最後のラウンドに てぇてぇを撃った「夜明けの一撃」', 80); L.addClip('tete', 80, b.frame ? b.frame('tete') : {}); }
      e.teteBefore = (b.stats && b.stats.tete) || 0;
      if (b.endure <= 0) { for (const x of b.alive('enemy')) if (x.id === 'take') { x.alive = false; b.log.push({ k: 'gone', who: x.key }); } sunrise(e, b); }
      else b.log.push({ k: 'text', s: `夜明けまで あと ${b.endure} ラウンド` });
      return;
    }
    if (e.ph === 3 && e.sunR !== b.round) { /* 朝日の後は通常の攻防 */ }
  },
  onDown(e, b) { b.endure = 0; b.log.push({ k: 'text', s: `${e.name}の 竹が ほどけていく…「……おつかれさま」` }); },
};
export const BATTLE_EXT = { ...MOB, kanrinin: KANRININ };
void lastRound;
