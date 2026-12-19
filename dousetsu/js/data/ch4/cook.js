// 料理配信の料理(CH4 §7)。DOM を知らない純粋な関数。食材 12 種(味 6 × 2)→ 味の組み合わせ 56 通り → 24 品。
import { P } from '../../params.js';
export const TASTES = { ama: 'あまい', kara: 'からい', shio: 'しょっぱい', suppa: 'すっぱい', umami: 'うまみ', fushigi: 'ふしぎ' };
export const TASTE_IDS = Object.keys(TASTES);
export const INGR = {
  natsume: { name: 'なつめやし', t: 'ama', icon: 'Items/Food/Nut.png' }, sumitsu: { name: '砂蜜', t: 'ama', icon: 'Items/Food/Honey.png' },
  tougarashi: { name: '砂唐辛子', t: 'kara', icon: 'Items/Food/Seed1.png' }, tokage: { name: '火トカゲの尾', t: 'kara', icon: 'Items/Food/Meat.png' },
  ganen: { name: '岩塩', t: 'shio', icon: 'Items/Food/SeedBig1.png' }, hoshiuo: { name: '干し魚', t: 'shio', icon: 'Items/Food/Fish.png' },
  lemon: { name: 'オアシスレモン', t: 'suppa', icon: 'Items/Food/Nut2.png' }, saboten: { name: 'サボテンの実', t: 'suppa', icon: 'Items/Food/Seed3.png' },
  hoshiniku: { name: '干し肉', t: 'umami', icon: 'Items/Food/Beaf.png' }, kinoko: { name: '遺跡キノコ', t: 'umami', icon: 'Items/Food/TeaLeaf.png' },
  shinkirou: { name: '蜃気楼の実', t: 'fushigi', icon: 'Items/Food/FortuneCookie.png' }, kodai: { name: '古代の種', t: 'fushigi', icon: 'Items/Food/SeedLarge.png' },
};
export const INGR_IDS = Object.keys(INGR);
// 秘伝レシピ 5(決まった 3 食材。順番なし)
export const HIDEN = {
  nikomi: { name: 'なつめやしと干し肉の煮込み', ids: ['natsume', 'hoshiniku', 'sumitsu'], fx: ['ama', 'umami'] },
  shioyaki: { name: '火トカゲの尾の岩塩焼き', ids: ['tokage', 'ganen', 'tougarashi'], fx: ['kara', 'shio'] },
  lemonboshi: { name: 'オアシスレモンの干し魚', ids: ['lemon', 'hoshiuo', 'ganen'], fx: ['suppa', 'shio'] },
  sherbet: { name: '砂蜜とサボテンの実のシャーベット', ids: ['sumitsu', 'saboten', 'natsume'], fx: ['ama', 'suppa'] },
  itame: { name: '遺跡キノコと砂唐辛子の炒め', ids: ['kinoko', 'tougarashi', 'hoshiniku'], fx: ['umami', 'kara'] },
};
// とがった効果(1 つぶん)。値は「全員の」割合
export const TOGARI = {
  ama: { name: '熱量の自然減 −1', fx: { heatDecay: -1 } }, kara: { name: '全員の攻 +8%', fx: { atk: 0.08 } }, shio: { name: '全員の守 +10%', fx: { def: 0.10 } },
  suppa: { name: '状態異常にかかりにくい 50%', fx: { ailGuard: 0.5 } }, umami: { name: '最大 HP +12%', fx: { hpMax: 0.12 } },
};
export const DISH_NAME = { ama: 'あまい', kara: 'からい', shio: 'しょっぱい', suppa: 'すっぱい', umami: 'うまみたっぷり' };
const scale = (fx, k) => { const o = {}; for (const [a, v] of Object.entries(fx)) o[a] = Math.round(v * k * 1000) / 1000; return o; };
const add = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = (o[k] || 0) + v; return o; };
export const tasteOf = ids => ids.map(i => INGR[i] ? INGR[i].t : null).filter(Boolean);
// ids:食材 id 3 つ(0〜3 つでも可。足りないぶんは「何も入れない」)。opts:{ aji(あじみのモデ), cam(料理用カメラ), ring(リングライト), r(0〜1 の乱数 1 つ) }
export function dishOf(ids, opts = {}) {
  const r = typeof opts.r === 'number' ? opts.r : 0.5, tier = (opts.aji || opts.cam) ? P.cook.stepUp : 1, S = P.cook.spot;
  const ts = tasteOf(ids), cnt = {}; for (const t of ts) cnt[t] = (cnt[t] || 0) + 1;
  const fu = cnt.fushigi || 0, others = Object.entries(cnt).filter(([t]) => t !== 'fushigi').sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const out = (id, name, kind, fx, spot, extra = {}) => ({ id, name, kind, fx: scale(fx, 1), spot, tier, ...extra });
  if (ts.length === 0) return out('onigiri', '塩むすび', 'onigiri', { hpAllNow: 0.10 }, S.onigiri);
  // 秘伝(決まった 3 食材)
  if (ids.length === 3) for (const [hid, h] of Object.entries(HIDEN)) if (h.ids.every(i => ids.filter(x => x === i).length === h.ids.filter(x => x === i).length)) {
    let fx = {}; for (const t of h.fx) fx = add(fx, scale(TOGARI[t].fx, P.cook.hiden * tier)); return out('hiden.' + hid, h.name, 'hiden', fx, S.hiden || 35, { tier });
  }
  if (ids.length < 3) return out('onigiri', '塩むすび', 'onigiri', { hpAllNow: 0.10 }, S.onigiri);
  if (fu >= 2 && !opts.aji) {
    let fx = {}; if (opts.cam && opts.ring) { const t = ['ama', 'kara', 'shio', 'suppa', 'umami'][Math.floor(r * 5) % 5]; fx = scale(TOGARI[t].fx, 0.5); }
    return out('fail', 'なぞの黒いもの', 'fail', fx, S.fail);
  }
  const fz = Math.min(fu, 1);   // あじみのモデは「失敗料理にならない」:ふしぎ 2 つ以上でもふしぎ 1 つ扱い
  const main = others[0], second = others[1];
  if (fz === 1) {
    if (others.length <= 1 || (others[0] && others[0][1] >= 2)) {   // ふしぎ 1 + 同じ味 2(あじみで ふしぎ 3 → 味が無いときは ごった煮)
      if (!others.length) return out('gotta', 'ごった煮', 'gotta', r < 0.5 ? scale({ hpMax: 0.06, atk: 0.04 }, tier) : {}, S.gotta);
      const k = 0.8 + 0.4 * r; return out('hirameki.' + main[0], 'ひらめき' + DISH_NAME[main[0]] + '料理', 'hirameki', scale(TOGARI[main[0]].fx, k * tier), S.hirameki, { k });
    }
    return out('gotta', 'ひらめき・ごった煮', 'gotta', r < 0.5 ? scale({ hpMax: 0.04, atk: 0.03, def: 0.03 }, tier) : {}, S.gotta);
  }
  if (others.length === 1) return out('togari.' + main[0], DISH_NAME[main[0]] + '料理', 'togari', scale(TOGARI[main[0]].fx, tier), S.togari);
  if (others.length === 2) { const [a, b] = [main[0], second[0]], Y = P.cook.yose; return out('yose.' + a, DISH_NAME[a] + '寄せ料理', 'yose', add(scale(TOGARI[a].fx, Y[0] * tier), scale(TOGARI[b].fx, Y[1] * tier)), S.yose); }
  return out('balance', 'バランス料理', 'balance', { battleHpMp: 0.05 * tier }, S.balance);
}
// 24 品の id 一覧(テスト用)。ふしぎの有無・味の組み合わせから、取りうる id を全部数える
export function allDishIds() {
  const s = new Set(); const rep = {}; for (const t of TASTE_IDS) rep[t] = INGR_IDS.filter(i => INGR[i].t === t);
  const pick = (t, n) => rep[t][n % 2];
  for (const a of TASTE_IDS) for (const b of TASTE_IDS) for (const c of TASTE_IDS) for (const v of [[0, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1]]) {
    const ids = [pick(a, v[0]), pick(b, v[1]), pick(c, v[2])]; for (const r of [0.1, 0.9]) s.add(dishOf(ids, { r }).id);
  }
  for (const h of Object.keys(HIDEN)) s.add('hiden.' + h); s.add('onigiri');
  return s;
}
