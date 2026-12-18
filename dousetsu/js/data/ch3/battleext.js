// 第3章の敵ごとの特別ルール(CH2_3 §11)。形は第2章の battleext.js と同じ(act / do / beforeHit / roundEnd / onDown)。
// ボス「映らない女」だけ、新しい口を使う:onStart(戦闘のはじめ)・hitFilter(当たりの倍率。0=空振り)・onFlash・onMie。
import { P } from '../../params.js';
import { BATTLE_EXT as B2 } from '../ch2/battleext.js';

const hit = (b, e, pickA, name, pw = 100, kind = 'phys') => {
  const t = pickA(); if (!t) return; b.log.push({ k: 'act', who: e.key, s: `${e.name}の ${name}!`, fx: 'enemyhit', to: t.id });
  if (kind === 'phys' && b.rng.next() > Math.max(0.75, Math.min(0.99, 0.95 + (e.spd - t.spd) / 400))) { b.log.push({ k: 'miss', to: t.id }); return; }
  const r = b.damage(e, t, { pw, kind }); b.hurt(t, r.dmg, { crit: r.crit, by: e.id, cmd: 'attack' });
};
const hurtAll = (b, e, pw, msg) => {
  b.log.push({ k: 'act', who: e.key, s: msg });
  for (const t of b.alive('ally')) { const r = b.damage(e, t, { pw, kind: 'mag', noCrit: true }); b.hurt(t, r.dmg, { by: e.id }); }
};

// ----- ボス:映らない女 -----
export const DIRN = ['前', '左', '右', 'うしろ'];
const GEN = ['ぬくぬく', '夜更かし', 'もふ', 'TAKA', 'こたつ', 'おでん', 'ななし23', 'Sora', 'ゆうな', 'たこ焼き'];
const phaseOf = e => { const r = e.hp / e.maxHp; return r > 0.6 ? 1 : r > 0.25 ? 2 : 3; };
const pickDir = (b, e, not) => { let d; do { d = b.rng.int(4); } while (d === not); return d; };
// 次のラウンドの入力のまえに、方角の呼びかけを流す(本当・ウソの率は段階ごと。生成視聴者は名前だけ)
function announce(b, e) {
  const ph = e.ph = phaseOf(e), sv = b.save, say = (name, text, extra = {}) => b.feed.say({ kind: 'zatsu', name, text, shown: text, life: P.life.normal + 4, ...extra });
  const truth = e.dirIdx, lie = () => { let d; do { d = b.rng.int(4); } while (d === truth); return d; };
  e.calls = [];
  if (ph === 3) { if (!e.mie) { b.feed.say({ kind: 'ouen', name: '名無しの村人', color: '#9fd3c7', text: '▲ みえてる', shown: '▲ みえてる', owner: 'mie', life: 12, hold: true }); e.mie = true; } return; }
  const n = 3 + b.rng.int(3), pH = ph === 1 ? 0.70 : 0.25;
  const reg = sv.regulars || {};
  if (reg.migihidari) { if (ph === 1) { say('みぎひだり', DIRN[truth]); e.calls.push({ who: 'migihidari', d: truth, true: true }); } else say('みぎひだり', '…わからん'); }
  if (ph === 2 && reg.nanashi && b.round % 2 === 0) { say('名無しの村人', `${DIRN[truth]}に いる`, { color: '#9fd3c7' }); e.calls.push({ who: 'nanashi', d: truth, true: true }); e.nanashiDir = truth; } else e.nanashiDir = -1;
  for (let i = 0; i < n; i++) {
    const nm = GEN[b.rng.int(GEN.length)], ok = b.rng.next() < pH, d = ok ? truth : lie(), tx = b.rng.pick(['{d}!', '{d}にいる!', '{d}っぽい', '{d}だと思う']).replace('{d}', DIRN[d]);
    say(nm, tx); e.calls.push({ who: 'gen', d, true: d === truth });
  }
}
const BOSS = {
  init(e, b) {
    b.dirs = DIRN; e.weak = {}; e.dirIdx = b.rng.int(4); e.lastDir = -1; e.ph = 1; e.nextDir = pickDir(b, e, e.dirIdx);
    const loss = (b.save.bossLoss || {}).utsuranai || 0; e.lieDown = Math.min(3, loss) * 0.10;   // 情けの補正:ウソの率 -0.10n
  },
  onStart(e, b) { announce(b, e); },
  act(e, b) {
    const ph = phaseOf(e); e.ph = ph; const r = b.round;
    if (ph === 3 && !e.said) { e.said = true; b.log.push({ k: 'text', s: '映らない女「…見て」(札のひとつに、うっすら姿が浮かんだ)' }); b.live.addHeat(5); b.tag('boss:utsuranai', 30); }
    if (ph === 3) { if (r % 3 === 0 && !e.seen) return { kind: 'kiedai' }; return r % 2 ? { kind: 'cold' } : { kind: 'voice' }; }
    if (ph === 2 && r % 3 === 0) return { kind: 'vanish' };
    return r % 2 ? { kind: 'cold' } : { kind: 'voice' };
  },
  do(e, act, b, pickA) {
    if (act.kind === 'cold') { e.glow = e.dirIdx; hit(b, e, pickA, `冷たい手(【${DIRN[e.dirIdx]}】の札が光った)`, 100); return true; }
    if (act.kind === 'voice') { hurtAll(b, e, 70, `${e.name}の 映らない声!`); for (const t of b.alive('ally')) if (b.rng.next() < 0.2) { t.st.confuse = 2; b.log.push({ k: 'text', s: `${t.name}は 混乱した!` }); } return true; }
    if (act.kind === 'vanish') { hurtAll(b, e, 110, `${e.name}は 水晶から 消えた…`); return true; }
    if (act.kind === 'kiedai') { hurtAll(b, e, 150, `${e.name}「…消えたい」`); return true; }
    return false;
  },
  hitFilter(t, a, b, c) {
    if (c.sweep) return 1;
    if (c.all) return 0.4;                                    // 全体攻撃は暗闇に散る
    const k = b.curAct, d = k && typeof k.target === 'number' && k.cmd !== 'tete' ? k.target : null;
    if (d == null) return 0.4;
    if (d === t.dirIdx) { if (t.ph === 2 && d === t.nanashiDir) t.nFollow = true; return 1; }
    b.live.addHeat(-2); b.log.push({ k: 'text', s: `【${DIRN[d]}】は 空振り…(熱量 -2)` }); return 0;
  },
  onFlash(b, d) {
    const e = b.enemies.find(x => x.id === 'utsuranai' && x.alive); if (!e) return false;
    (b.checked || (b.checked = new Set())).add(d);
    if (d === e.dirIdx) { e.lit = true; e.weak = { light: 1.3, fire: 1.3 }; return `【${DIRN[d]}】を照らした!女の姿が一瞬見えた。火・光が効く`; }
    return `【${DIRN[d]}】を照らした。何もいない`;
  },
  onScan(e, b) {
    if (e.lastScan != null && b.round - e.lastScan < 2) { b.log.push({ k: 'text', s: 'まだ 数字が出ない(2ラウンドに1回)' }); return; }
    e.lastScan = b.round; e.knownNext = e.nextDir; e.scanFor = b.round + 1; e.scanDir = e.nextDir; b.log.push({ k: 'text', s: `ピコ「次は【${DIRN[e.nextDir]}】です!」` });
    b.feed.say({ kind: 'zatsu', name: 'ピコ', text: `次は【${DIRN[e.nextDir]}】`, shown: `次は【${DIRN[e.nextDir]}】`, life: P.life.normal + 8, hold: true });
  },
  onMie(b) {
    const e = b.enemies.find(x => x.id === 'utsuranai' && x.alive); if (!e || e.seen || e.ph !== 3) return;
    e.seen = true; e.def = 0; b.log.push({ k: 'text', s: '映らない女「……ほんとうに?」(水晶に、はじめて彼女が映った)' }); b.live.gainU(0.20, 0, { why: 'utsutta', ignoreCap: true });
    b.toreko(e, '「みえてる」を拾った→水晶に彼女が映った', 90); b.tag('boss:utsuranai', 30);
  },
  roundEnd(e, b) {
    e.weak = {}; e.lit = false; e.lastDir = e.dirIdx; const ph = phaseOf(e);
    if (!e.fixed) { e.dirIdx = e.nextDir; e.nextDir = pickDir(b, e, e.dirIdx); } else e.nextDir = e.dirIdx;
    if (ph === 3) e.fixed = true;
    b.checked = new Set(); announce(b, e);
  },
  onDown(e, b) {
    if (e.nFollow) b.save.flags.promise3 = true;   // 約束 3:第 2 段階で、名無しの呼びかけを信じた(E50 の掲示板で分かる)
    b.log.push({ k: 'text', s: '映らない女「……見てくれて、ありがとう」' });
  },
};

// ----- 雑魚 -----
export const BATTLE_EXT = {
  utsuranai: BOSS,
  echo2: B2.echo,
  kosan_g: {
    act: (e, b) => { const m = b.round % 3; return m === 1 ? { kind: 'story' } : m === 2 ? { kind: 'ice' } : { kind: 'attack', name: 'ひっかく' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'story') { b.live.addHeat(-6); e.told = b.round; b.log.push({ k: 'act', who: e.key, s: `${e.name}の 昔語り!「昔はよかった…」(熱量 -6)` }); return true; }
      if (act.kind === 'ice') { hit(b, e, pickA, '冷気', 110, 'mag'); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    beforeHit(t, a, b, c) { if (c.kind === 'phys' && !t.lit && b.rng.next() < 0.3) { b.log.push({ k: 'text', s: `${t.name}は 透けて、すり抜けた` }); return true; } return false; },
    onAllyCmd(e, b, cmd) { if (cmd === 'appeal' && e.told === b.round - 1 && !e.cut) { e.cut = true; b.vanish(e, '「…そうか、今の人か」と成仏した', 40, 1); } },
  },
  me: {
    act: (e, b) => (b.round % 3 === 2 ? { kind: 'predict' } : { kind: 'attack', name: 'にらむ' }),
    do(e, act, b, pickA) {
      if (act.kind === 'predict') { const t = pickA(); if (t) { t.buffs.push({ stat: 'dmg', mul: 0.5, r: 1 }); b.log.push({ k: 'act', who: e.key, s: `${e.name}は ${t.name}の 次の行動を言い当てた!(威力 ×0.5)` }); e.predId = t.id; } return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name, 100, 'mag'); return true; }
      return false;
    },
    onAllyCmd(e, b, cmd) { if (e.predId) { e.diff = (e.diff || 0) + 1; e.predId = null; if (e.diff >= 3 && e.alive) b.vanish(e, '「読めない…」と目をそらした', 40, 1); } },
  },
  yarase: {
    act: (e, b) => { const m = b.round % 3; return m === 1 ? { kind: 'bone' } : m === 2 ? { kind: 'script' } : { kind: 'scare' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'bone') { hit(b, e, pickA, '小道具の骨', 120); return true; }
      if (act.kind === 'script') { b.log.push({ k: 'text', s: `${e.name}は 台本をめくった…(次は必ず「驚かせ」)` }); return true; }
      if (act.kind === 'scare') {
        b.log.push({ k: 'act', who: e.key, s: `${e.name}の 驚かせ!` }); b.live.addHeat(8);
        const t = pickA(); if (!t) return true; const guarded = !!t.st.guard;
        if (guarded) { e.braved = (e.braved || 0) + 1; b.log.push({ k: 'text', s: `${t.name}は ビビらなかった(${e.braved}/2)` }); if (e.braved >= 2 && !e.exposed) { e.exposed = true; e.hp = Math.min(e.hp, Math.ceil(e.maxHp / 2)); b.toreko(e, '「仕込みバレた…」で骨がばらけた', 40); } }
        else if (b.rng.next() < 0.25) { t.st.confuse = 2; b.log.push({ k: 'text', s: `${t.name}は 混乱した!` }); }
        return true;
      }
      return false;
    },
  },
  kumo: {
    act: (e, b) => { const m = b.round % 3; return m === 1 ? { kind: 'thread' } : m === 2 ? { kind: 'bite' } : { kind: 'attack', name: 'かみつき' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'thread') {
        const rm = b.feed.items.filter(i => !i.hold).slice(-2); for (const i of rm) b.feed.remove(i.id, 'cut');
        b.log.push({ k: 'act', who: e.key, s: `${e.name}の 糸!(コメント欄の行を ${rm.length} つ切り取られた)` }); e.cutN = (e.cutN || 0) + rm.length; return true;
      }
      if (act.kind === 'bite' || act.kind === 'attack') { hit(b, e, pickA, act.name || 'かみつき', act.kind === 'bite' ? 115 : 100); return true; }
      return false;
    },
    onDown(e, b, c) { if (c && c.elem === 'fire') { b.toreko(e, '火でとどめ。糸ごと燃えて、消されたコメントが戻った', 40); b.live.addHeat(10); } },
  },
  mogura: {
    act: (e, b) => (b.round % 3 === 2 ? { kind: 'dive' } : b.round % 3 === 0 && e.dived ? { kind: 'rise' } : { kind: 'attack', name: '頭突き' }),
    do(e, act, b, pickA) {
      if (act.kind === 'dive') { e.diving = true; e.dived = true; b.log.push({ k: 'act', who: e.key, s: `${e.name}は 地面に潜った!(このラウンドは当たらない)` }); return true; }
      if (act.kind === 'rise') { e.diving = false; e.dived = false; e.rose = b.round; b.live.addHeat(-3); b.log.push({ k: 'text', s: `${e.name}は 掘り返した!「過去の配信の失敗」が出てきた(熱量 -3)` }); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    beforeHit(t, a, b, c) { if (t.diving) { b.log.push({ k: 'text', s: `${t.name}は 潜っていて、当たらない` }); return true; } if (t.rose === b.round - 0 && c.elem === 'thunder' && !t.hit1) { t.hit1 = true; } return false; },
    roundEnd(e, b) { e.diving = false; },
  },
  koe: {
    act: (e, b) => (b.round % 2 ? { kind: 'whisper' } : { kind: 'clap' }),
    do(e, act, b, pickA) {
      if (act.kind === 'whisper') { const t = pickA(); hit(b, e, pickA, 'ささやき', 120, 'mag'); if (t && t.alive && b.rng.next() < 0.2) { t.st.confuse = 1; } return true; }
      if (act.kind === 'clap') { e.atk = Math.round(e.atk * 1.1); b.log.push({ k: 'act', who: e.key, s: `${e.name}の 拍手!(攻 +10%)` }); return true; }
      return false;
    },
    beforeHit(t, a, b, c) {
      if (c.elem !== 'light' && b.rng.next() < 0.3) { b.log.push({ k: 'text', s: `${t.name}は 声だけで、手ごたえがない` }); return true; }
      if (c.elem === 'light' && !t.shown1) { t.shown1 = true; t.lightHit = true; }
      return false;
    },
    onDown(e, b) { if (e.lightHit) b.toreko(e, '「顔出し NG なんで…」', 40); },
  },
};
