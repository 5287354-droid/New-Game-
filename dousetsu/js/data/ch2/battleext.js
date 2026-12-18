// 第2章の敵ごとの特別ルール(CH2_3 §7)。battle.js は BATTLE_EXT[敵id] を引くだけ。
// act(e,b) → 行動  do(e,act,b,pickA) → true で通常処理を飛ばす  roundEnd(e,b)  onDown(e,b)  beforeHit(t,a,b,ctx) → true でダメージなし
import { P } from '../../params.js';
import { makeEnemy } from '../../battle.js';
import { SKILLS } from '../../params.js';

const hurtAll = (b, e, pw, msg) => {
  b.log.push({ k: 'act', who: e.key, s: msg });
  for (const t of b.alive('ally')) { const r = b.damage(e, t, { pw, kind: 'mag', noCrit: true }); b.hurt(t, r.dmg, { by: e.id }); }
  for (const g of b.guests) if (g.alive) { const r = b.damage(e, g, { pw, kind: 'mag', noCrit: true }); b.hurt(g, Math.max(1, Math.floor(r.dmg * P.totsu.guest.targetMul)), { by: e.id }); }
};
const hit = (b, e, pickA, name, pw = 100) => {
  const t = pickA(); if (!t) return; b.log.push({ k: 'act', who: e.key, s: `${e.name}の ${name}!`, fx: 'enemyhit', to: t.id });
  if (b.rng.next() > Math.max(0.75, Math.min(0.99, 0.95 + (e.spd - t.spd) / 400))) { b.log.push({ k: 'miss', to: t.id }); return; }
  const r = b.damage(e, t, { pw, kind: 'phys' }); b.hurt(t, r.dmg, { crit: r.crit, by: e.id, cmd: 'attack' });
};

export const BATTLE_EXT = {
  // 凸荒らし:荒らしを 3 つ読み上げられると改心して帰る
  troll: {
    act: (e, b) => { const r = b.round; if (r % 3 === 2) return { kind: 'spew' }; if (r === 4 && !e.renamed) return { kind: 'rename' }; return { kind: 'attack', name: 'なぐる' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'spew') {
        b.log.push({ k: 'act', who: e.key, s: `${e.name}は 荒らしコメントを3つ流した!` });
        for (const s of ['へたくそwww', '凸したったwww', 'つまらん']) b.feed.say({ kind: 'arashi', name: '凸荒らし', text: s, shown: s, owner: 'troll', life: P.life.normal + 2 });
        return true;
      }
      if (act.kind === 'rename') { e.renamed = true; e.hp = Math.min(e.maxHp, e.hp + Math.floor(e.maxHp * 0.3)); b.log.push({ k: 'text', s: `${e.name}は「凸です!」と名乗り直した。HPが回復した` }); return true; }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    onRead(e, b) { b.log.push({ k: 'text', s: `流した荒らしを 読まれた… (${e.read}/3)` }); if (e.read >= 3 && e.alive) b.vanish(e, '「…読まれると思わなかった」と改心して帰った', 40, 2); },
  },
  // 便乗配信者
  binjo: {
    act: (e, b) => { const m = b.round % 3; return m === 1 ? { kind: 'siphon' } : m === 2 ? { kind: 'selfie' } : { kind: 'collab' }; },
    do(e, act, b) {
      const L = b.live;
      if (act.kind === 'siphon') { const take = Math.max(0, Math.min(L.V * 0.05, L.V - L.vfloor)); L.lose(take / Math.max(1, L.V), 'binjo'); e.sipped = (e.sipped || 0) + take; b.log.push({ k: 'act', who: e.key, s: `${e.name}の 吸い取り! 同接 ${Math.floor(take)} を自分の配信へ` }); return true; }
      if (act.kind === 'selfie') { e.atk = Math.round(e.atk * 1.15); b.log.push({ k: 'act', who: e.key, s: `${e.name}の 自撮り! こうげきが上がった` }); return true; }
      if (act.kind === 'collab') {
        e.copyN = (e.copyN || 0) + 1; L.addHeat(-8); b.log.push({ k: 'act', who: e.key, s: `${e.name}の 便乗アピール! 熱量が下がった` });
        if (e.copyN >= 3 && b.appealedRound === b.round) {
          b.log.push({ k: 'text', s: '「コラボってことで!」勝手に合体技を撃って自滅した!' }); b.hurt(e, Math.floor(e.maxHp * 0.5), { from: 'self', by: 'self' });
          if (e.sipped) { L.gainRaw(e.sipped * 2, 'binjo.back'); e.sipped = 0; } b.toreko(e, '便乗の合体技が自滅した', 40);
        }
        return true;
      }
      return false;
    },
    onDown(e, b) { if (e.sipped) { b.live.gainRaw(e.sipped * 1.2, 'binjo.back'); b.log.push({ k: 'text', s: `吸われていた ${Math.floor(e.sipped * 1.2)} 人が戻ってきた!` }); e.sipped = 0; } },
  },
  // 化け狸
  bake: {
    act: (e, b) => { const m = b.round % 3; return m === 1 ? { kind: 'attack', name: 'ひっかく' } : m === 2 ? { kind: 'leaf' } : { kind: 'belly' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      if (act.kind === 'leaf') { e.dodge = true; b.log.push({ k: 'act', who: e.key, s: `${e.name}は 木の葉を ひらひらさせた(次の物理を外させる)` }); return true; }
      if (act.kind === 'belly') { hurtAll(b, e, 50, `${e.name}の 腹つづみ!`); return true; }
      return false;
    },
    onDown(e, b) {
      if (e.carry) { b.live.gainRaw(e.carry * P.totsu.betray.back, 'bake.back'); b.live.stolenForBoss = Math.max(0, (b.live.stolenForBoss || 0) - e.carry); b.log.push({ k: 'text', s: `持っていかれた ${Math.floor(e.carry * 1.2)} 人が戻ってきた!` }); e.carry = 0; }
      if (e.exposedStart) { b.toreko(e, '化けの皮がはがれた「…ばれたぽん」', 30); }
    },
  },
  // エコーチェンバー:同じスキルを 3 連続で当てると殻が割れる
  echo: {
    act: (e, b) => { const m = b.round % 3; if (m === 1 && !e.shell) return { kind: 'shell' }; if (e.lastSkill && m === 0) return { kind: 'echo' }; return { kind: 'attack', name: 'こうげき' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'shell') { e.shell = true; e.def *= 2; b.log.push({ k: 'act', who: e.key, s: `${e.name}は 殻にこもった(守が2倍)` }); return true; }
      if (act.kind === 'echo') {
        const sk = SKILLS[e.lastSkill]; const t = pickA(); if (!t || !sk) return false; b.log.push({ k: 'act', who: e.key, s: `${e.name}の 反響!(${sk.name}を撃ち返す)` });
        const r = b.damage(e, t, { pw: sk.pw || 100, kind: sk.kind === 'mag' ? 'mag' : 'phys', noCrit: true }); b.hurt(t, r.dmg, { by: e.id }); e.lastSkill = null; return true;
      }
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      return false;
    },
    beforeHit(t, a, b, c) {
      if (c.cmd === 'skill' && c.skill) {
        t.lastSkill = c.skill;
        t.chain = t.chainSkill === c.skill ? (t.chain || 1) + 1 : 1; t.chainSkill = c.skill;
        if (t.chain >= 3 && !t.cracked) { t.cracked = true; b.log.push({ k: 'text', s: '反響が重なって 殻が割れた!「論破…じゃない、ただの反響」' }); b.emit({ type: 'torekoOf', enemy: 'echo' }); b.toreko(t, '反響で殻が割れた', 40); b.hurt(t, t.hp, { by: a.id, cmd: 'skill' }); return true; }
      } else if (c.cmd !== 'skill') { t.chain = 0; t.chainSkill = null; }
      return false;
    },
    roundEnd(e) { if (e.shell) { e.shell = false; e.def = Math.round(e.def / 2); } },
  },
  // まとめサイトミミック
  matome: {
    act: (e, b) => { const m = b.round % 3; return m === 1 ? { kind: 'attack', name: 'かみつく' } : m === 2 ? { kind: 'bait' } : { kind: 'repost' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      if (act.kind === 'bait') { b.log.push({ k: 'act', who: e.key, s: `${e.name}の 釣り見出し!「次のダメージ ×10 !?」(表示だけ)` }); b.tag('totsu.wrongly', 4); return true; }
      if (act.kind === 'repost') {
        const L = b.live, c = [...L.clips].sort((x, y) => y.score - x.score)[0]; if (c) { L.clips.splice(L.clips.indexOf(c), 1); e.stolen = c; }
        b.log.push({ k: 'act', who: e.key, s: `${e.name}の 転載! 名場面の候補をくわえた` }); return true;
      }
      return false;
    },
    onScan(e, b) { if (!e.revealed) { e.revealed = true; e.skipNext = true; b.log.push({ k: 'text', s: '「釣り見出しがバレた」!' }); b.toreko(e, '釣り見出しがバレた', 30); b.live.dropCoins = (b.live.dropCoins || 0) + e.data.coins; } },
    onDown(e, b) { if (e.stolen) { b.live.score += e.stolen.score; e.stolen = null; b.log.push({ k: 'text', s: '転載された名場面を取り返した!' }); } },
  },
  // 逆張りトカゲ:言葉どおりでないほうを 2 回すると逃げる
  gyaku: {
    act: (e, b) => (b.round % 2 === 1 ? { kind: 'attack', name: 'しっぽ' } : { kind: 'gyaku' }),
    do(e, act, b, pickA) {
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      if (act.kind === 'gyaku') {
        const ban = b.rng.pick(['attack', 'guard', 'appeal']), txt = { attack: 'こうげきは するなよ', guard: '防御なんかするなよ', appeal: 'アピールは ぜったいするなよ' }[ban];
        e.ban = ban; b.feed.say({ kind: 'zatsu', name: '逆張りトカゲ', text: txt, shown: txt, life: P.life.normal + 3, owner: 'gyaku' }); b.log.push({ k: 'act', who: e.key, s: `${e.name}の 逆張り指示「${txt}」` }); return true;
      }
      return false;
    },
    // 味方の行動のたびに呼ばれる(battle.js の allyAct の頭)
    onAllyCmd(e, b, cmd) { if (e.ban && cmd === e.ban) { e.opp = (e.opp || 0) + 1; e.ban = null; b.log.push({ k: 'text', s: `言葉の逆をやった!(${e.opp}/2)` }); if (e.opp >= 2) b.vanish(e, '「それ俺が言いたかったやつ」と逃げた', 40); } },
  },
  // ROM専キング
  romsen: {
    act: (e, b) => (b.round >= 3 ? { kind: 'write' } : { kind: 'none' }),
    do(e, act, b) {
      if (act.kind === 'write') { if (!e.hurtEver && !e.wrote) { e.wrote = true; b.log.push({ k: 'text', s: `${e.name}「はじめて書きこみました」` }); b.vanish(e, '「はじめて書きこみました」と帰った', 40, 1); return true; } hurtAll(b, e, 90, `${e.name}は やっと書きこんだ!`); return true; }
      return false;
    },
    beforeHit(t) { t.hurtEver = true; return false; },
    roundEnd(e, b) { if (e.alive) b.live.gainRaw(3, 'rom'); },
  },
  tanuki2: {},
  // 手下(ボスが呼ぶ化け狸):凸カードなし
  bake_s: { act: (e, b) => ({ kind: 'attack', name: 'ひっかく' }), do(e, act, b, pickA) { hit(b, e, pickA, act.name); return true; } },
  // 葉っぱの像(化け比べ)
  leaf_t: {
    act: () => ({ kind: 'none' }),
    beforeHit(t, a, b) {
      t.alive = false; b.log.push({ k: 'text', s: 'ぽんっ! 葉っぱだった…' }); b.log.push({ k: 'gone', who: t.key }); b.live.addHeat(3); b.emit({ type: 'hitTrue', first: false });
      if (!b.cmp) b.cmp = {}; b.cmp.wrong = true; return true;
    },
  },
  // 中ボス:大狸(化け比べ)
  tanuki_m: {
    act: (e, b) => { const r = b.round; if (r % 2 === 0) return { kind: 'kurabe' }; return r % 4 === 1 ? { kind: 'attack', name: '体当たり' } : { kind: 'belly' }; },
    do(e, act, b, pickA) {
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      if (act.kind === 'belly') { hurtAll(b, e, 70, `${e.name}の 腹つづみ!`); return true; }
      if (act.kind === 'kurabe') {
        for (const x of b.enemies) if (x.decoy && x.alive) x.alive = false;
        const ds = [1, 2].map(i => { const d = makeEnemy('leaf_t', b.enemies.length + i); d.key = 'leaf' + b.round + i; d.hp = e.hp; d.maxHp = e.maxHp; d.name = e.name; return d; });
        const arr = [e, ...ds]; for (let i = arr.length - 1; i > 0; i--) { const j = b.rng.int(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
        b.enemies = [...arr, ...b.enemies.filter(x => !arr.includes(x) && !x.decoy)]; b.enemies.forEach((x, i) => { x.idx = i; });
        e.compareLeft = 3; b.cmp = { first: !b.cmpDone }; b.cmpDone = true;
        b.log.push({ k: 'act', who: e.key, s: `${e.name}の 化け比べ! 大狸が 3体に増えた(本物はひとつ)` });
        const mid = b.enemies.indexOf(e), lie = b.rng.next() < P.lost.liePct, say = lie ? '本物は左かも?' : (mid === 1 ? 'まんなかが本物' : mid === 0 ? '本物は左' : '本物は右');
        b.feed.say({ kind: 'shiji', name: '指示厨', text: say, shown: say, act: 'any', life: P.life.normal + 4, hold: false }); b.tag('boss:tanuki', 12);
        return true;
      }
      return false;
    },
    beforeHit(t, a, b) { if (b.cmp && b.cmp.first && !b.cmp.done) { b.cmp.done = true; if (!b.cmp.wrong) { b.emit({ type: 'hitTrue', first: true }); b.toreko(t, '化け比べ完勝', 40); } } return false; },
    roundEnd(e, b) { if (b.enemies.some(x => x.decoy && x.alive)) { e.compareLeft--; if (e.compareLeft <= 0) { for (const x of b.enemies) if (x.decoy) x.alive = false; b.log.push({ k: 'text', s: '化けの術が 解けた' }); } } },
    onDown(e, b) { for (const x of b.enemies) if (x.decoy) x.alive = false; },
  },
  // ボス:凸待ちの主・大狸
  tanuki_b: {
    init(e, b) {
      const st = b.live.stolenForBoss || 0, up = Math.min(P.totsu.betray.cap, P.totsu.betray.perAtk * Math.floor(st / P.totsu.betray.per));
      if (up > 0) { e.atk = Math.round(e.atk * (1 + up)); e.mag = Math.round(e.mag * (1 + up)); b.upnote = Math.round(up * 100); }
    },
    act(e, b) {
      const ratio = e.hp / e.maxHp, r = b.round;
      if (ratio <= 0.3) {
        if (!e.p3) { e.p3 = r; b.pending.push({ k: 'story3' }); }
        if (e.noAttack) return { kind: 'none' };
        if (r - e.p3 < 2) return { kind: 'none' };
        return r % 2 === 0 ? { kind: 'big' } : { kind: 'attack', name: '体当たり' };
      }
      if (ratio > 0.65 && r % 2 === 0 && b.enemies.filter(x => x.id === 'bake_s' && x.alive).length < 2) return { kind: 'summon' };
      return r % 2 === 0 ? { kind: 'belly' } : { kind: 'attack', name: '体当たり' };
    },
    do(e, act, b, pickA) {
      if (act.kind === 'attack') { hit(b, e, pickA, act.name); return true; }
      if (act.kind === 'belly') { hurtAll(b, e, 80, `${e.name}の 腹つづみ!`); return true; }
      if (act.kind === 'big') { hurtAll(b, e, 140, `${e.name}の 大腹つづみ!`); return true; }
      if (act.kind === 'summon') { const i = b.enemies.length, x = makeEnemy('bake_s', i); b.enemies.push(x); b.log.push({ k: 'text', s: `${e.name}は 化け狸の凸を呼んだ!` }); return true; }
      if (act.kind === 'none') { if (e.p3 && !e.noAttack) b.log.push({ k: 'text', s: `${e.name}は うつむいている…` }); return true; }
      return false;
    },
    roundEnd(e, b) {
      const ratio = e.hp / e.maxHp;
      if (ratio <= 0.65 && ratio > 0.3 && !(b.helpLeft > 0 && false)) b.pending.push({ k: 'totsu' });
      if (b.helper) { b.helper.left--; if (b.helper.left <= 0) { b.log.push({ k: 'text', s: `${b.helper.name}は 手伝いを終えて帰っていった` }); b.guests = b.guests.filter(x => x !== b.helper.g); b.helper = null; } }
      if (e.p3 && b.round - e.p3 >= 0 && !e.noAttack) b.tag('boss:tanuki', 12);
    },
    totsuru(a, b) {
      const e = b.enemies.find(x => x.id === 'tanuki_b' && x.alive); if (!e || !e.p3 || e.noAttack) { b.log.push({ k: 'text', s: 'いまは 凸するときじゃない' }); return; }
      e.noAttack = true; e.def = Math.round(e.def * 0.5); b.log.push({ k: 'act', who: a.id, s: `${a.name}は 「凸します!」と 大狸の配信に凸した!` }); b.log.push({ k: 'text', s: `${e.name}「…わしのところに、凸か。ははは。100年ぶりじゃ」` });
      b.live.gainU(0.20, 0, { ignoreCap: true, why: 'gyakutotsu' }); b.live.addClip('gyakutotsu', 90, b.frame('gyakutotsu')); b.reactions.push({ k: 'toreko', id: 'tanuki_b' }); b.live.torekoCount++;
      if (!b.save.dex.tanuki_b) b.save.dex.tanuki_b = { seen: 1, beat: 0, toreko: false }; b.save.dex.tanuki_b.toreko = true; b.tag('totsu.expose', 10);
    },
    onDown(e, b) { const st = b.live.stolenForBoss || 0; if (st > 0) { b.live.gainRaw(st * P.totsu.betray.back, 'boss.return'); b.log.push({ k: 'text', s: `上納されていた ${Math.floor(st * 1.2)} 人が戻ってきた!` }); b.live.stolenForBoss = 0; } for (const x of b.enemies) if (x.id === 'bake_s') x.alive = false; },
  },
};
