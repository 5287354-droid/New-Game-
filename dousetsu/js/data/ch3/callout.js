// 第3章の「コメントの呼びかけ」と信用度(CH2_3 §9.4〜9.5)。DOM を知らない。暗い地図を 1 歩歩くたびに step() を呼ぶ。
// 視聴者には水晶の暗視で見えている(半径 7、壁を透かす)。主人公の視界の外にあるものを、コメントで教えてくれる。本当のこともウソのこともある。
// 答えが出たら ✓ / ✗ を札に積み、常連の記録は sv.trust に残す(配信をまたぐ)。生成視聴者の記録は配信ごとに消える。
import { DIRV } from '../../mapkit.js';
import { seeable } from '../../light.js';
import { ensureCh3 } from './ensure.js';

export const CAM_R = 7, SAME_GAP = 12, VERIFY_PHANTOM = 6, FOLLOW_STEPS = 3, CAUGHT_MAX = 10;
const ABS = ['up', 'right', 'down', 'left'], REL = ['前', '右', 'うしろ', '左'];
const GEN = [['ぬくぬく', 'genki'], ['夜更かし', 'shinya'], ['もふ', 'osekkai'], ['TAKA', 'rikutsu'], ['こたつ', 'mukuchi'], ['おでん', 'inaka'], ['ななし23', 'shoken'], ['Sora', 'shiji'], ['ゆうな', 'genki'], ['たこ焼き', 'kosan'], ['しろくま', 'hiniku'], ['ミカン', 'mukuchi']];
const GEN_H = { genki: 0.85, mukuchi: 0.9, rikutsu: 0.9, osekkai: 0.95, inaka: 0.8, shinya: 0.75, shoken: 0.65, shiji: 0.6, kosan: 0.6, hiniku: 0.4 };
const AVG_LIE = Object.values(GEN_H).reduce((a, h) => a + (1 - h), 0) / Object.keys(GEN_H).length;
// 常連の呼びかけ:h=正直さ。mayoi は E44 のあと 0.95。nanashi は 1 配信 3 回まで・いちばん危ないときだけ
export const CALLERS = {
  migihidari: { name: 'みぎひだり', h: () => 1, style: 'mukuchi' },
  nanashi: { name: '名無しの村人', h: () => 1, style: 'plain', urgentOnly: true, max: 3 },
  mayoi: { name: 'まよい人', h: sv => (sv.flags && sv.flags.E44 ? 0.95 : 0.8), style: 'genki' },
  yakin: { name: 'ふくろう夜勤', h: () => 0.9, style: 'genki' },
  'neta-shobou': { name: 'ネタ書房', h: () => 0.95, style: 'neta' },
};
// 場ごとのウソの率の目標 Lt(生成視聴者)
export const lieTarget = (g, M) => (M.id === 'haikou_shita' ? 0.40 : 0.25) + (g.save.flaming ? 0.15 : 0);
const mk = () => ({ steps: 0, pend: [], said: {}, gen: {}, nanashiN: 0, caught: 0, darkRun: 0, lastGuarantee: -99, pitWarn: -99, follows: 0, lampOff: false, seenSym: new Set() });
export const state = g => g._co || (g._co = mk());
export const resetCallout = g => { g._co = mk(); };

export const dirAbs = (p, tx, ty) => { const dx = tx - p.x, dy = ty - p.y; return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); };
export const relWord = (face, abs) => REL[(ABS.indexOf(abs) - ABS.indexOf(face) + 4) % 4];
const distWord = d => (d <= 2 ? 'すぐ' : d <= 4 ? 'ちょっと先、' : '奥、');
export const tau = r => ((r && r.h || 0) + 1) / ((r && r.h || 0) + (r && r.m || 0) + 2);
export const tauMarks = r => { const t = tau(r); return t < 0.4 ? '●○○' : t < 0.75 ? '●●○' : '●●●'; };

// 呼びかけの対象を集める(主人公の視界の外にあるものだけ)。pr 1 が最優先
function targetsOf(g) {
  const sv = g.save, M = g.M(), p = sv.pos, out = [], got = g.spotsGot();
  const [fx, fy] = DIRV[p.dir] || [0, 0];
  for (const s of g.activeSymbols(M.id)) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d <= CAM_R && !seeable(sv, M, s.x, s.y)) out.push({ k: 'enemy', x: s.x, y: s.y, d, pr: d <= 4 ? 1 : 2, thing: 'なんかいる' }); }
  for (const [key, w] of Object.entries(M.warps)) if (w.pit) { const [wx, wy] = key.split(',').map(Number); const n = [1, 2].find(n => p.x + fx * n === wx && p.y + fy * n === wy); if (n) out.push({ k: 'pit', x: wx, y: wy, d: n, pr: 1, thing: '穴' }); }
  for (const s of M.spots) if (s.kind === 'ghost' && !got.includes(s.id)) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d <= CAM_R && !seeable(sv, M, s.x, s.y)) out.push({ k: 'ghost', x: s.x, y: s.y, d, pr: 3, thing: 'なんか光ってる' }); }
  const lit = ensureCh3(sv).lantern.lit;
  for (const t of Object.values(M.things)) if (t.type === 'lamp' && !lit[M.id + ':' + t.id]) { const d = Math.hypot(t.x - p.x, t.y - p.y); if (d <= 6 && !seeable(sv, M, t.x, t.y)) out.push({ k: 'lamp', x: t.x, y: t.y, d, pr: 4, thing: '灯り台' }); }
  return out;
}
function speaker(g, pr, kind) {
  const sv = g.save, C = state(g), regs = Object.entries(CALLERS).filter(([id, c]) => sv.regulars && sv.regulars[id] && (!c.urgentOnly || pr === 1) && (!c.max || C.nanashiN < c.max) && !((sv.trust[id] || {}).mute));
  if (regs.length && g.rng.next() < 0.25) { const [id, c] = regs[g.rng.int(regs.length)]; return { id, name: c.name, h: c.h(sv), style: c.style, reg: true }; }
  const [name, style] = GEN[g.rng.int(GEN.length)], k = lieTarget(g, g.M()) / AVG_LIE;
  void kind; return { id: null, name, style, h: C.truthUntil && C.steps < C.truthUntil ? 1 : Math.max(0, 1 - (1 - GEN_H[style]) * k), reg: false };
}
function wording(sp, rel, d, thing, hide) {
  if (hide) return sp.style === 'mukuchi' ? '…なし' : '何もいないよ、まっすぐ行けば?';
  const dw = distWord(d), s = sp.style;
  if (s === 'mukuchi') return rel;
  if (s === 'rikutsu') return `${rel}に${Math.max(1, Math.round(d))}マス、${thing}`;
  if (s === 'inaka') return `${rel}に何かおるばい!`;
  if (s === 'osekkai') return 'なんか近くにいる気がする、気をつけて';
  if (s === 'neta') return `${rel}に■■`;
  if (s === 'shiji') return `${dw}${rel}!${thing}!`;
  return `${dw}${rel}!${thing}`;
}
// 1 つの呼びかけを流す。form: true=本当 / shift=ずらし / phantom=幻 / hide=隠し
function emit(g, sp, form, rel, abs, tgt) {
  const C = state(g), p = g.save.pos, thing = tgt ? tgt.thing : 'なんかいる', d = tgt ? tgt.d : 3 + g.rng.int(3);
  const text = wording(sp, rel, d, thing, form === 'hide');
  const it = g.feed.say({ kind: 'zatsu', name: sp.name, color: sp.reg ? '#ffd35c' : null, text, shown: text, life: 9, callout: true, who: sp.id || ('g:' + sp.name) });
  if (sp.id === 'nanashi') C.nanashiN++;
  C.pend.push({ fid: it.id, sp, form, abs, tgt: tgt ? { x: tgt.x, y: tgt.y, k: tgt.k } : null, t0: C.steps, follow: false, fromX: p.x, fromY: p.y, rel });
  if (tgt) C.said[tgt.k + ':' + tgt.x + ',' + tgt.y] = C.steps;
  g.emit && g.emit('callout', { name: sp.name, text });
}
// 答え合わせ:✓ / ✗ を積む。常連は sv.trust に、生成は配信のあいだだけ
export function verify(g, pe, ok) {
  const C = state(g), sv = g.save, sp = pe.sp; if (pe.done) return; pe.done = true;
  const rec = sp.reg ? (sv.trust[sp.id] || (sv.trust[sp.id] = { h: 0, m: 0, rec: '' })) : (C.gen[sp.name] || (C.gen[sp.name] = { h: 0, m: 0, rec: '' }));
  if (!ok && pe.form !== 'true') C.lieSeen = true; if (ok && pe.form === 'true') C.trueSeen = true;
  if (ok) rec.h++; else rec.m++; rec.rec = (rec.rec + (ok ? '✓' : '✗')).slice(-5);
  const it = g.feed.get(pe.fid); if (it) it.mark = ok ? '✓' : '✗';
  if (ok && pe.follow) { g.live.addHeat(2); }
  if (!ok && !pe.follow && pe.form !== 'true') {   // ウソを見破った(従わなかった)
    if (C.caught < CAUGHT_MAX) { C.caught++; g.live.addHeat(3); g.live.gainU(0.02, 0, { why: 'lie.caught' }); g.fieldEvent('lie.caught'); g.feed.say({ kind: 'zatsu', name: ['ぬくぬく', 'TAKA', 'もふ'][C.caught % 3], text: 'よく見てる!', shown: 'よく見てる!', life: 6 }); }
  }
  if (sv.regulars && sv.regulars.kakomon && g.rng.next() < 0.45) {
    const t = ok ? `さっきの『${pe.rel}』、${sp.name}さん当たり` : (rec.m >= 3 ? `${sp.name}さん今日 ${rec.m} 回外してる` : `さっきの『${pe.rel}』、${sp.name}さん外れ。記録しておきます`);
    g.feed.say({ kind: 'zatsu', name: 'かこもん', color: '#d9a066', text: t, shown: t, life: 8 });
  }
}
// 名札のタップ:信用度と記録を見せる
export function trustText(g, it) {
  const C = state(g), sv = g.save, id = it.who || ''; const rec = id.startsWith('g:') ? C.gen[id.slice(2)] : sv.trust[id];
  return `${it.name}  信用度 ${tauMarks(rec)}  当たり ${rec ? rec.h : 0} / 外れ ${rec ? rec.m : 0}  直近 ${rec && rec.rec || '(まだ記録なし)'}`;
}
// 1 歩ごとに呼ぶ(暗い地図だけ)
export function step(g) {
  const sv = g.save, M = g.M(), p = sv.pos, C = state(g), l = ensureCh3(sv).lantern;
  if (!M.dim || !g.live) return; C.steps++;
  // ランタンを消している歩数(お題)
  if (!l.on) { C.darkRun++; if (C.darkRun === 30) g.fieldEvent('dark30'); C.lampOff = true; } else { if (C.lampOff) { C.lampOff = false; g.fieldEvent('lamp.on'); } C.darkRun = 0; }
  // 見えていた敵を覚える(不意打ちの判定に使う)
  for (const s of g.activeSymbols(M.id)) if (Math.hypot(s.x - p.x, s.y - p.y) >= 2 && seeable(sv, M, s.x, s.y)) C.seenSym.add(s.id);
  // 従った?(呼びかけから 3 歩以内に、その方向へ歩いた)
  for (const pe of C.pend) if (!pe.done && !pe.follow && C.steps - pe.t0 <= FOLLOW_STEPS && p.dir === pe.abs) { pe.follow = true; C.follows++; g.fieldEvent('callout.follow', { who: pe.sp.id }); if (pe.sp.id === 'migihidari') g.fieldEvent('callout.follow.migi'); }
  // 答えが出たか
  for (const pe of C.pend) {
    if (pe.done) continue; const age = C.steps - pe.t0;
    if (pe.form === 'true') { if (pe.tgt && Math.hypot(pe.tgt.x - p.x, pe.tgt.y - p.y) <= 2.5) verify(g, pe, true); else if (age > 16) pe.done = true; }
    else if (pe.form === 'hide') { if (pe.tgt && Math.hypot(pe.tgt.x - p.x, pe.tgt.y - p.y) <= 2.5) verify(g, pe, false); else if (age > 16) pe.done = true; }
    else if (age >= VERIFY_PHANTOM) verify(g, pe, false);
  }
  C.pend = C.pend.filter(x => !x.done || C.steps - x.t0 < 40);
  // 新しい呼びかけ
  const V = g.live.V, pc0 = Math.min(0.6, 0.15 + 0.10 * Math.log10(V + 1)), tg = targetsOf(g).filter(t => C.said[t.k + ':' + t.x + ',' + t.y] == null || C.steps - C.said[t.k + ':' + t.x + ',' + t.y] >= SAME_GAP).sort((a, b) => a.pr - b.pr || a.d - b.d);
  const top = tg[0], urgent = !!top && top.pr === 1;
  if (urgent) { if (C.urgentSince == null) C.urgentSince = C.steps; } else C.urgentSince = null;
  const needTrue = urgent && C.steps - C.urgentSince >= 1 && !C.pend.some(x => !x.done && x.form === 'true' && x.tgt && x.tgt.x === top.x && x.tgt.y === top.y);   // 優先 1 は 2 歩以内に、本当の声を必ず 1 つ
  const pc = Math.min(urgent ? 0.9 : 0.6, pc0 * (urgent ? 2 : 1));
  if (!needTrue && g.rng.next() >= pc) return;
  const sp0 = speaker(g, top ? top.pr : 9), sp = needTrue ? { ...sp0, h: 1 } : sp0;
  if (!top) { if (!sp.reg && g.rng.next() < lieTarget(g, M)) { const a = ABS[g.rng.int(4)]; emit(g, sp, 'phantom', relWord(p.dir, a), a, null); } return; }
  const abs = dirAbs(p, top.x, top.y), honest = needTrue || g.rng.next() < sp.h;
  if (honest) { emit(g, sp, 'true', sp.style === 'osekkai' ? '' : relWord(p.dir, abs), abs, top); if (urgent) C.urgentSince = null; return; }
  const r = g.rng.next() * 100;
  if (r < 50) { const a2 = ABS[(ABS.indexOf(abs) + (g.rng.next() < 0.5 ? 1 : 2)) % 4]; emit(g, sp, 'shift', relWord(p.dir, a2), a2, top); }
  else if (r < 80) { const a = ABS[g.rng.int(4)]; emit(g, sp, 'phantom', relWord(p.dir, a), a, null); }
  else emit(g, sp, 'hide', '', abs, top);
}

// 戦闘のはじまり:本当の呼びかけに従っていれば先制。見えていなかった敵の不意打ち(ランタンなしのとき)
export function onBattle(g, b, sym) {
  const C = state(g), M = g.M(); if (!M.dim) return null;
  const pe = C.pend.find(x => x.form === 'true' && x.tgt && Math.hypot(x.tgt.x - sym.x, x.tgt.y - sym.y) <= 1 && x.follow && !x.done);
  if (pe) { verify(g, pe, true); b.live.addHeat(5); for (const e of b.enemies) if (!e.boss) e.skipNext = true; g.fieldEvent('battle.first'); g.toast('先制!(呼びかけどおりに振り向いた)'); return 'first'; }
  for (const x of C.pend) if (!x.done && x.form === 'true' && x.tgt && Math.hypot(x.tgt.x - sym.x, x.tgt.y - sym.y) <= 1.5) verify(g, x, true);
  if (!C.seenSym.has(sym.id) && !b.boss) { b.live.addHeat(8); b.live.gainU(0.04, 0, { why: 'scare' }); b.stun(1); g.fieldEvent('scare'); g.toast('うしろから不意打ち!(悲鳴 熱量 +8)'); b.tag('scare', 10); return 'ambush'; }
  return null;
}
