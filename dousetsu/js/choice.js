// 選択の共通の口。DOM を知らない。中身は表 CHOICES[id] から引き、関数は保存しない(待ち行列 sv.choiceQ に残るのは id と、ただのデータの ctx だけ)。
//
// 表の 1 行(章のデータの choices: { id: {…} }、または registerChoices):
//   q        文 | (g, ctx) => 文                      name  見出し(省くと「選択」)
//   options  [ { t, s, ok?, run(g, ctx, i) } ] | (g, ctx) => […]   2 つ以上。s = 選ぶ前に見せる得と損。ok:false は押せない
//   deflt    何番を「ふつうの答え」にするか(自動プレイ用。省くと 0)     skip  番号を書くと、下に「skipLabel」のボタンが出て、押すとその番号を選ぶ
//   need     (g, ctx) => 真でなければ、出す番が来ても捨てる(もう場所を離れた、など)
//   once     'stream' = 1 配信 1 回 / 'save' = ずっとで 1 回             prio  大きいほど先(省くと 0)
//   where    'live'(既定。配信中の探索)/ 'off'(配信していないとき)
// openChoice は「積む」だけ。会話・戦闘・ほかの画面・ハプニングが出ていない瞬間に、pumpChoice が 1 枚ずつ出す。
import { CHOICES } from './registry.js';

const whereOf = d => d.where || 'live';
const val = (x, ...a) => (typeof x === 'function' ? x(...a) : x);

export function registerChoices(table) {
  for (const [id, d] of Object.entries(table || {})) {
    if (id in CHOICES) throw new Error(`選択 ${id} が重複`);
    if (!d || !d.q || !(typeof d.options === 'function' || (Array.isArray(d.options) && d.options.length >= 2))) throw new Error(`選択 ${id}:q と、2 つ以上の options がいる`);
    CHOICES[id] = d;
  }
}
// 読みこんだ記録の待ち行列を整える。知らない id・形のおかしいものは捨てる
export function ensureChoiceQ(sv) {
  const q = Array.isArray(sv.choiceQ) ? sv.choiceQ : [];
  sv.choiceQ = q.filter((e, i) => e && CHOICES[e.id] && q.findIndex(x => x && x.id === e.id) === i).map(e => ({ id: e.id, ctx: e.ctx && typeof e.ctx === 'object' ? e.ctx : {} }));
  return sv.choiceQ;
}
const done = (g, id, d) => (d.once === 'stream' ? !!(g.live && g.live.choiceSeen && g.live.choiceSeen[id]) : d.once === 'save' ? !!g.save.flags['choice.' + id] : false);

// 積む。true = 積めた。もう積んである・もう済んだ・配信中の選択を配信の外で積もうとした、は false
export function openChoice(g, id, ctx = {}) {
  const d = CHOICES[id], sv = g.save; if (!d) { console.warn('知らない選択: ' + id); return false; }
  if (whereOf(d) === 'live' && !g.live) return false;
  const q = sv.choiceQ || (sv.choiceQ = []); if (q.some(e => e.id === id) || done(g, id, d)) return false;
  const e = { id, ctx: JSON.parse(JSON.stringify(ctx || {})) }, p = d.prio || 0;
  const at = q.findIndex(x => !(g.choiceOn && g.choiceOn.id === x.id) && ((CHOICES[x.id] || {}).prio || 0) < p);
  if (at < 0) q.push(e); else q.splice(at, 0, e);
  return true;
}
// いま出してよいか
export function choiceFree(g) {
  const L0 = g.live; if (!g.save || g.dlg || g.screen || g.battle || g.sceneOn || (L0 && L0.hp && L0.hp.active)) return null;
  if (g.choiceReady && !g.choiceReady()) return null;   // UI:戦闘の見せ場・固まった画面のあいだは待つ
  return L0 && g.mode === 'LIVE_FIELD' ? 'live' : !L0 && g.mode === 'OFF' ? 'off' : null;
}
// 先頭の 1 枚を出す。出したら true
export function pumpChoice(g) {
  const q = g.save && g.save.choiceQ; if (!q || !q.length) return false;
  const w = choiceFree(g); if (!w) return false;
  for (let i = 0; i < q.length;) {
    const e = q[i], d = CHOICES[e.id]; if (d && whereOf(d) !== w) { i++; continue; }
    const opts = d && !done(g, e.id, d) && (!d.need || d.need(g, e.ctx)) ? val(d.options, g, e.ctx) : null;
    if (!opts || opts.length < 2 || !opts.some(o => o.ok !== false)) { q.splice(i, 1); continue; }
    let deflt = d.deflt || 0; if (!opts[deflt] || opts[deflt].ok === false) deflt = opts.findIndex(o => o.ok !== false);
    g.choiceOn = { id: e.id, ctx: e.ctx, opts };
    const skip = d.skip != null && opts[d.skip] && opts[d.skip].ok !== false ? d.skip : null;
    g.setScreen({ type: 'choice', id: e.id, name: d.name || '選択', kind: 'choose', q: val(d.q, g, e.ctx), options: opts.map(o => ({ t: o.t, s: o.s || '', ok: o.ok !== false })), deflt, poll: null, left: 0, total: 0,
      back: skip == null ? null : () => resolveChoice(g, skip), backLabel: d.skipLabel || 'そのまま進む' });
    g.sfx('alert'); return true;
  }
  return false;
}
// 選ぶ。押せない番号・シートが出ていないときは false
export function resolveChoice(g, i) {
  const on = g.choiceOn; if (!on || !g.screen || g.screen.type !== 'choice') return false;
  const o = on.opts[i]; if (!o || o.ok === false) return false;
  const sv = g.save, L0 = g.live, d = CHOICES[on.id]; g.choiceOn = null; sv.choiceQ = sv.choiceQ.filter(e => e.id !== on.id);
  if (d.once === 'stream' && L0) (L0.choiceSeen || (L0.choiceSeen = {}))[on.id] = 1; else if (d.once === 'save') sv.flags['choice.' + on.id] = true;
  g.closeScreen(); g.chose(on.id, i, on.opts.length, () => o.run && o.run(g, on.ctx, i));
  if (!g.live) g.autosave();
  return true;
}
// 配信が終わった:配信中の選択は持ちこさない
export function dropLive(g) { g.choiceOn = null; if (g.save.choiceQ) g.save.choiceQ = g.save.choiceQ.filter(e => CHOICES[e.id] && whereOf(CHOICES[e.id]) === 'off'); }

// 案内板の札 1 枚 → [1 行目, 2 行目]。{ t, gain, zz, from, to, risk, hidden }。hidden = true か ['time','zz','risk'] の中の、読めなくなったもの
export function boardLines(c) {
  const hid = k => c.hidden === true || (Array.isArray(c.hidden) && c.hidden.includes(k)), out = [];
  if (c.zz != null) out.push(`眠気 ${hid('zz') ? '?' : (c.zz < 0 ? '−' : '+') + Math.abs(c.zz)}`);
  if (c.from != null || c.to != null) out.push(hid('time') ? '?→?' : [c.from, c.to].filter(x => x != null).join('→'));
  if (c.risk != null) out.push(`危険 ${hid('risk') ? '?' : c.risk > 0 ? '★'.repeat(c.risk) : 'なし'}`);
  return [c.t + (c.gain ? `  ${c.gain}` : ''), out.join('  ')];
}
