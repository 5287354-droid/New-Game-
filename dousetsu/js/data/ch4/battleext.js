// 第4章の敵ごとの特別ルール(CH4 §6)。形は第3章と同じ(act / do / beforeHit / hitFilter / roundEnd / onDown / onAllyCmd / onScan)。
// ボス「砂の大蛇」だけ、回線落ち(b.offline。isOffline(b) で見る)と、ゲストのキラの裏切りを持つ。
import { P, SKILLS } from '../../params.js';
import * as CB from '../../crewbattle.js';

const hit = (b, e, pickA, name, pw = 100, kind = 'phys') => {
  const t = pickA(); if (!t) return null; b.log.push({ k: 'act', who: e.key, s: `${e.name}の ${name}!`, fx: 'enemyhit', to: t.id });
  if (kind === 'phys' && b.rng.next() > Math.max(0.75, Math.min(0.99, 0.95 + (e.spd - t.spd) / 400))) { b.log.push({ k: 'miss', to: t.id }); return t; }
  const r = b.damage(e, t, { pw, kind }); b.hurt(t, r.dmg, { crit: r.crit, by: e.id, cmd: 'attack' }); return t;
};
const hurtAll = (b, e, pw, msg) => {
  b.log.push({ k: 'act', who: e.key, s: msg });
  for (const t of b.alive('ally')) { const r = b.damage(e, t, { pw, kind: 'mag', noCrit: true }); b.hurt(t, r.dmg, { by: e.id }); }
  for (const g of b.guests) if (g.alive) { const r = b.damage(e, g, { pw, kind: 'mag', noCrit: true }); b.hurt(g, Math.max(1, Math.floor(r.dmg * P.totsu.guest.targetMul)), { by: e.id }); }
};
const ailOk = b => b.rng.next() >= (b.ailGuard || 0);   // 料理の「状態異常にかかりにくい」

// 砂をかけられた味方は、命中が下がる(敵に当たらないことがある)
const sandMiss = (a, b, e, p) => { if (a && a.sandR > 0 && b.rng.next() < p) { b.log.push({ k: 'text', s: `${a.name}の 攻撃は 砂で ${e.name}に 当たらなかった` }); return true; } return false; };
const sandTick = b => { for (const a of b.allies) if (a.sandR > 0) a.sandR--; };

const MOB = {
  hyena: {
    act: (e, b) => { const low = b.alive('enemy').find(x => x !== e && x.hp <= x.maxHp * 0.4 && !x.boss); return low ? { kind: 'steal', t: low } : { kind: 'attack', name: 'かみつき' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'steal') { const t = act.t; if (!t.alive) return false; b.log.push({ k: 'act', who: e.key, s: `${e.name}が ${t.name}の とどめを 横取りした!` }); t.hp = 0; t.alive = false; b.log.push({ k: 'gone', who: t.key }); b.kills++; e.stole = b.round; e.atk = Math.round(e.atk * 1.1); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    onDown(e, b) { if (e.stole != null) b.toreko(e, '横取りされたとどめを 取り返した!「横取り返し」', 40); },
  },
  shinkiro: {
    init: (e) => { e.fakes = 2; },
    act: (e, b) => (b.round % 2 ? { kind: 'attack', name: '毒の牙' } : { kind: 'mirage' }),
    do(e, act, b, pickA) {
      if (act.kind === 'mirage') { hit(b, e, pickA, '蜃気楼の幻', 115, 'mag'); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    beforeHit(t, a, b) { if (t.fakes > 0 && !t.known) { t.fakes--; b.log.push({ k: 'text', s: `にせものだった!砂になって消えた(残り ${t.fakes})` }); return true; } return false; },
    onScan(e, b) { e.known = true; e.fakes = 0; b.log.push({ k: 'text', s: 'ピコ「本物はこれです!」(分身が 消えた)' }); },
    onDown(e, b) { if (e.known || e.fakes === 0) b.toreko(e, '本物を 当てた!分身が 砂になった', 40); },
  },
  sunakake: {
    act: (e, b) => (b.round % 3 === 2 ? { kind: 'sand' } : { kind: 'attack', name: 'しっぽ' }),
    do(e, act, b, pickA) {
      if (act.kind === 'sand') {
        b.log.push({ k: 'act', who: e.key, s: `${e.name}は 砂を かけた!(命中 −30% 2 ラウンド)` });
        for (const t of b.alive('ally')) if (ailOk(b)) t.sandR = 2; if (b.alive('ally').some(t => t.st.guard)) e.guarded = true; return true;
      }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    beforeHit(t, a, b) { return sandMiss(a, b, t, 0.3); },
    roundEnd(e, b) { sandTick(b); },
    onDown(e, b) { if (e.guarded) b.toreko(e, '防御で受けてから 反撃!「砂ごと 返した」', 40); },
  },
  pakuri: {
    act: (e, b) => ({ kind: 'copy' }),
    do(e, act, b, pickA) {
      const prev = e.mimic, now = Object.values(b.inputs).filter(i => i && i.cmd === 'skill').map(i => i.skill);
      if (prev && SKILLS[prev]) {
        if (now.includes(prev)) { hit(b, e, pickA, `${SKILLS[prev].name}の まね`, 150, SKILLS[prev].kind === 'mag' ? 'mag' : 'phys'); }
        else { e.miss = (e.miss || 0) + 1; b.log.push({ k: 'act', who: e.key, s: `${e.name}は ${SKILLS[prev].name}を まねようとした…が 空振り!` }); }
      } else hit(b, e, pickA, 'にらみ', 100, 'mag');
      return true;
    },
    roundEnd(e, b) { const used = Object.values(b.lastInputs || {}).filter(i => i && i.cmd === 'skill').map(i => i.skill); if (used.length) e.mimic = used[0]; },
    onDown(e, b) { if (e.miss) b.toreko(e, '真似を 空振りさせた!「パクれなかった…」', 40); },
  },
  sunamushi: {
    act: (e, b) => { if (e.diveNext) { e.diveNext = false; e.diving = true; return { kind: 'dived' }; } return { kind: 'attack', name: '逆巻きのかみつき' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'dived') { b.log.push({ k: 'act', who: e.key, s: `${e.name}は 砂に 潜った!(このラウンドは 当たらない)` }); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    beforeHit(t, a, b) { if (t.diving) { b.log.push({ k: 'text', s: `${t.name}は 潜っていて 当たらない` }); return true; } return false; },
    roundEnd(e, b) {
      if (e.diving) { e.diving = false; e.dived = (e.dived || 0) + 1; const h = Math.floor(e.maxHp * 0.08); e.hp = Math.min(e.maxHp, e.hp + h); b.log.push({ k: 'text', s: `${e.name}が 巻き戻って 出てきた(HP が少し戻った)` }); }
      else if (b.round % 2 === 1) { e.diveNext = true; b.log.push({ k: 'text', s: `${e.name}の 体が 巻き戻りはじめた…(次は 潜る)` }); }
    },
    onDown(e, b) { if (!e.dived) b.toreko(e, '潜る前に 倒した!「巻き戻せなかった」', 40); },
  },
  sekizou: {
    act: (e, b) => (e.awake ? { kind: 'attack', name: '石の拳' } : { kind: 'none' }),
    do(e, act, b, pickA) {
      if (act.kind === 'attack') { hit(b, e, pickA, act.name, 130); return true; }
      if (act.kind === 'none') { b.log.push({ k: 'text', s: `${e.name}は 動かない…` }); return true; }
      return false;
    },
    onAllyCmd(e, b, cmd) { if (cmd === 'appeal' && !e.awake) { e.awake = true; b.log.push({ k: 'text', s: `${e.name}は アピールを 見て 動き出した!(攻 ×1.3)` }); } },
    onDown(e, b) { if (!e.awake) b.toreko(e, 'アピールせずに 倒した。静かに 崩れた', 40); },
  },
  saisei: {
    act: (e, b) => ({ kind: 'attack', name: '数字の光線' }),
    do(e, act, b, pickA) { const hot = b.live.heat >= 60; if (hot && !e.hotSaid) { e.hotSaid = true; b.log.push({ k: 'text', s: `${e.name}は 熱量に 反応して 強くなっている!` }); } hit(b, e, pickA, act.name, hot ? 130 : 100, 'mag'); return true; },
    onDown(e, b) { if (b.live.heat <= 40) b.toreko(e, '熱量が低いまま 倒した。「数字が…ない」', 40); },
  },
  ougon: {
    act: (e, b) => (b.round % 2 ? { kind: 'attack', name: '砂のブレス' } : { kind: 'breath' }),
    do(e, act, b, pickA) {
      if (act.kind === 'breath') { hit(b, e, pickA, '黄金の尾', 120); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name, 110, 'mag'); return true; }
      return false;
    },
    roundEnd(e, b) { if (b.round >= 3 && e.alive) { e.alive = false; e.fled = true; b.log.push({ k: 'text', s: `${e.name}は 砂に もぐって 逃げてしまった…` }); b.log.push({ k: 'gone', who: e.key }); } },
    onDown(e, b) { b.live.coinsIn += 400; b.log.push({ k: 'text', s: '黄金の砂が 降ってきた。祈り銭 400' }); b.toreko(e, '逃げる前に 倒した!石油王が 現れた', 40); },
  },
  // 中ボス:遺跡の門番。毎ラウンド味方かキラの 1 人を「見る」。見られていない側の攻撃は ×1.3(背後)
  monban: {
    act(e, b) { const t = b.rng.pick([...b.alive('ally'), ...b.guests.filter(g => g.alive)]); e.eye = t ? t.id : null; e.eyeName = t ? t.name : ''; b.log.push({ k: 'text', s: `${e.name}の 目は ${e.eyeName}を 見ている` }); const m = b.round % 3; return m === 1 ? { kind: 'fist' } : m === 2 ? { kind: 'glare' } : { kind: 'attack', name: '石の拳' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'glare') { hurtAll(b, e, 75, `${e.name}の にらみつけ!`); return true; }
      if (act.kind === 'fist') { const t = b.alive('ally').find(x => x.id === e.eye) || pickA(); hit(b, e, () => t, '大きな こぶし', 125); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name, 105); return true; }
      return false;
    },
    hitFilter(t, a, b, c) { if (c.cmd === 'prayer' || c.cmd === 'tete') return 1; if (a && a.id === t.eye) return 1; t.backHit = true; return 1.3; },
    onDown(e, b) { if (e.backHit) b.toreko(e, '見られていない背後から 一撃!「目が 回った」', 50); },
  },
};

// ---- ボス:砂の大蛇(CH4 §6.3) ----
const phaseOf = (e, b) => { if (e.betrayed) return b.offline > 0 ? 3 : 4; const r = e.hp / e.maxHp; return r > 0.7 ? 1 : 2; };
function betray(e, b) {
  const sv = b.save, L = b.live, R = P.race.betray, n = Math.min(P.mercy.max, (sv.bossLoss || {}).orochi || 0);
  e.betrayed = true; e.offStart = b.round; e.vBefore = L.V; e.teteAt = (b.stats && b.stats.tete) || 0;
  b.log.push({ k: 'text', s: 'キラ「ごめんね。コラボって、最後に映ってる方が勝ちなの」' });
  b.log.push({ k: 'text', s: 'キラ「完璧な企画」……画面が 暗くなった。回線が 落ちた!' });
  const gu = b.guests.find(x => x.kind === 'kira'); if (gu) { gu.alive = false; b.guests = b.guests.filter(x => x !== gu); sv.guest = null; }
  L.lose(R.take - R.mercy * n, 'betray.kira');
  b.offline = sv.flags['kira.memo'] ? 1 : R.rounds; L.frozen = true;
  b.log.push({ k: 'text', s: sv.flags['kira.memo'] ? 'ピコ「台本の切れ端を 見ていたので 早く 気づけました…!」' : 'ピコ「配信が……届いて いません」' });
  e.baseAtk = e.atk; e.atk = Math.round(e.atk * R.bossAtk);
  const gard = b.allies.find(x => x.id === 'gard' && x.alive); if (gard) { gard.buffs.push({ stat: 'atk', mul: 1 + R.gardAtk, r: b.offline + 1 }); b.log.push({ k: 'text', s: 'ガルド「……見られていなくても、斬る」' }); }
  CB.teteGain(b, R.tete, 'offline');
  b.feed.say({ kind: 'ouen', name: '名無しの村人', color: '#9fd3c7', text: 'みてる', shown: 'みてる', life: 12, hold: true });
  b.tag('betray', 20); b.emit({ type: 'betray' });
  if (b.g) b.g.emit('bgm', b.g.bgmKey());
}
function resume(e, b) {
  const L = b.live, R = P.race.betray; L.frozen = false; b.offline = 0;
  const want = e.vBefore * R.back; if (L.V < want) L.gainRaw(want - L.V, 'resume'); L.addHeat(R.heat);
  e.atk = e.baseAtk; e.spd = Math.round(e.spd * 1.3); e.drain = true;
  b.log.push({ k: 'text', s: 'ユウの配信、再開!(同情の流入。熱量 +30)' }); b.log.push({ k: 'text', s: `${e.name}は 怒り狂っている!(速 +30%)` });
  if (((b.stats && b.stats.tete) || 0) > e.teteAt) { b.toreko(e, '回線の外で「師弟」を撃った。誰も見ていない一撃', 90); L.addClip('happen', 60, b.frame ? b.frame('tete') : {}); }
  if (b.g) { b.g.emit('bgm', b.g.bgmKey()); b.g.toast && b.g.toast('ユウの配信、再開'); }
}
export const OROCHI = {
  init(e, b) { e.dive = false; e.shellDone = false; e.baseAtk = e.atk; e.baseDef = e.def; void b; },
  act(e, b) {
    const ph = phaseOf(e, b); e.ph = ph; const r = b.round;
    if (ph === 2 && !e.shellDone) { e.shellDone = true; e.shell = true; e.shellLeft = 3; e.shellHits = 0; e.def = Math.round(e.baseDef * 1.3); return { kind: 'molt' }; }
    if (e.diveNext) { e.diveNext = false; e.diving = true; return { kind: 'tail' }; }
    if (ph === 4) return r % 2 ? { kind: 'squeeze' } : { kind: 'quicksand' };
    return r % 2 ? { kind: 'squeeze' } : { kind: 'breath' };
  },
  do(e, act, b, pickA) {
    if (act.kind === 'molt') { b.log.push({ k: 'act', who: e.key, s: `${e.name}は 脱皮した!(守 +30%。殻を 物理 2 発で 割れる)` }); return true; }
    if (act.kind === 'tail') { hit(b, e, pickA, '砂の中から 尾の一撃', 120); return true; }
    if (act.kind === 'squeeze') { hit(b, e, pickA, '締めつけ', 180); return true; }
    if (act.kind === 'breath') { hurtAll(b, e, 90, `${e.name}の 砂の息!(命中 −20%)`); for (const a of b.allies) if (ailOk(b)) a.sandR = 2; return true; }
    if (act.kind === 'quicksand') { hurtAll(b, e, 120, `${e.name}の 流砂!(毎ラウンド HP 3% 減)`); return true; }
    return false;
  },
  hitFilter(t, a, b, c) {
    let m = 1;
    if (t.diving) m *= 0.5;
    if (a && a.sandR > 0 && c.cmd !== 'tete' && b.rng.next() < 0.2) { b.log.push({ k: 'text', s: `${a.name}の 攻撃は 砂で 外れた` }); return 0; }
    if (t.shell && c.kind === 'phys' && a && !a.guest && c.cmd !== 'prayer') {
      t.shellHits++; if (t.shellHits >= 2) { t.shell = false; t.def = t.baseDef; b.log.push({ k: 'text', s: '殻が 割れた!守が 戻った' }); b.emit({ type: 'shell' }); }
    }
    return m;
  },
  roundEnd(e, b) {
    if (e.diving) { e.diving = false; }
    else if (!e.betrayed && b.round % 2 === 1 && !e.shell) { e.diveNext = true; b.log.push({ k: 'text', s: '砂が鳴っている…(次のラウンドは 尾しか 当たらない)' }); }
    if (e.shell) { e.shellLeft--; if (e.shellLeft <= 0) { e.shell = false; e.def = e.baseDef; b.log.push({ k: 'text', s: '殻が はがれ落ちた' }); } }
    if (e.betrayed && b.offline > 0 && e.offStart !== b.round) { b.offline--; if (b.offline <= 0) resume(e, b); }
    else if (!e.betrayed && e.alive && e.hp <= e.maxHp * P.race.betray.at) betray(e, b);
    else if (e.drain) for (const a of b.alive('ally')) { const d = Math.max(1, Math.floor(a.maxHp * 0.03)); b.hurt(a, Math.min(d, a.hp - 1 > 0 ? d : 0), { by: e.id, silent: true }); }
  },
  onDown(e, b) { b.log.push({ k: 'text', s: `${e.name}は 砂に くずれていった…` }); b.live.frozen = false; b.offline = 0; },
};
export const BATTLE_EXT = { ...MOB, orochi: OROCHI };
