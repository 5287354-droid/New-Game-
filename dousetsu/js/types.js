// 企画の型(EXPANSION §2.1):ふつう・縛り・耐久・視聴者参加(多数決)・初見。型を変えると旬度 H の鍵が変わるので、同じダンジョンを遊び直せる。DOM を知らない。
import { P } from './params.js';
import { MAPS } from './maps.js';
import { KIKAKU } from './registry.js';
import { ENEMIES } from './registry.js';

export const RULES = {
  noheal: { name: '回復禁止', text: '回復の技・薬が使えない' },
  solo: { name: 'ユウ 1 人', text: '戦うのはユウだけ' },
  noflee: { name: '逃走禁止', text: 'にげられない' },
  nogear: { name: '装備なし', text: '装備の効果が 0' },
};
export const GOALS = { spots: '撮れ高ぜんぶ', zako: '雑魚 30 体', boss: 'ボスを倒すまで', tower: '目標の階まで登る' };   // (zako は P.types.endure.zako と同じ値)
export const TYPE_NAME = { normal: 'ふつう', shibari: '縛り', endure: '耐久', vote: '視聴者参加', shoken: '初見プレイ', cook: '料理配信', song: '歌枠' };
// 縛りと同じ cat のお題は出さない(ただで達成になるので)
export const RULE_CATS = { noheal: ['forbid_heal'], solo: ['only'], noflee: [], nogear: [] };

export const typeLabel = t => !t || t.id === 'normal' ? 'ふつう' : t.id === 'shibari' ? `縛り:${RULES[t.rule].name}` : t.id === 'endure' ? (t.song ? '耐久+歌枠' : `耐久:${GOALS[t.goal]}`) : TYPE_NAME[t.id];
export const typeKeySuffix = t => (!t || t.id === 'normal' ? '' : '#' + t.id + (t.rule ? '.' + t.rule : t.goal ? '.' + t.goal : '') + (t.song ? '.song' : ''));
export const hkeyOf = (key, t) => key + typeKeySuffix(t);

const spotsAll = k => k.maps.reduce((a, m) => a + MAPS[m].spots.length, 0);
export const hasEventSpots = k => k.maps.some(m => MAPS[m].spots.some(s => s.mode === 'event'));
export function zakoTotal(k) {
  let n = 0; for (const m of k.maps) for (const s of MAPS[m].symbols) { if (s.story || s.anti) continue; n += s.enemies.filter(e => ENEMIES[e] && !ENEMIES[e].boss).length; } return n;
}
// 耐久の目標のうち、その企画で出してよいもの。「撮れ高ぜんぶ」は、ソルバーで全部に届き、運まかせのイベントが無いマップだけ
export function enduranceGoals(k) {
  const out = [];
  if (!k.boss && !hasEventSpots(k) && spotsAll(k) > 0) out.push('spots');
  if (!k.boss && zakoTotal(k) >= P.types.endure.zako) out.push('zako');
  if (k.boss) out.push('boss');
  return out;
}
// いま選べる型の一覧(企画 key ごと)
export function typesFor(g, key) {
  if (typeof key === 'string' && key.startsWith('tou:')) return [{ id: 'endure', goal: 'tower' }, ...(songOpen(g.save) ? [{ id: 'endure', goal: 'tower', song: 1 }] : [])];   // 第5章の塔の企画は型を「耐久」に固定(眠気・寝落ちは章の口 sleep が持つ)。歌枠はその上に重ねる
  const k = KIKAKU[key], sv = g.save, un = g.unlockedCh(), cleared = (sv.chapters && sv.chapters.cleared) || [], out = [{ id: 'normal' }];
  if (cleared.includes(1)) for (const r of P.types.shibari.rules) out.push({ id: 'shibari', rule: r });
  if (un >= 2) for (const goal of enduranceGoals(k)) out.push({ id: 'endure', goal });
  if (un >= 2) out.push({ id: 'vote' });
  if (un >= 3) out.push({ id: 'shoken' });
  if (un >= 4 && sv.flags && sv.flags.E58 && k && k.ch === 4 && !k.boss) out.push({ id: 'cook' });   // 第4章:料理配信(ガルドの案内のあと。ボスの配信は除く)
  if (songOpen(sv)) out.push({ id: 'song' });   // 第5章:歌枠(塔の「歌の階」に初めて入ると解禁)
  return out;
}
export const songOpen = sv => !!(sv && sv.ch5 && sv.ch5.song && sv.ch5.song.unlocked);
export const typeG = t => (t && P.types[t.id] ? P.types[t.id].G : 1);
export function newTypeState(t) { return t && t.id !== 'normal' ? { ...t } : null; }

// ---- 縛りの検査(戦闘の入力で使う) ----
export function ruleBlocks(rule, act, { SKILLS, ITEMS }) {
  if (!rule) return false;
  if (rule === 'noheal') {
    if (act.cmd === 'skill' && SKILLS[act.skill] && SKILLS[act.skill].kind === 'heal') return true;
    if (act.cmd === 'item' && ITEMS[act.item] && (ITEMS[act.item].hp || ITEMS[act.item].hpAll || ITEMS[act.item].rev)) return true;
  }
  if (rule === 'noflee' && act.cmd === 'flee') return true;
  return false;
}
