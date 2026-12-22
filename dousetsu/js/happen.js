// 配信運行情報(ハプニング 16 種。EXPANSION §2.2)。DOM を知らない。判定には専用の乱数(g.hrng)を使い、戦闘の乱数列を乱さない。
// 判定の場: start(配信開始)/ battle(戦闘開始)/ steps(探索 60 歩ごと)/ spot(撮れ高スポットの直後)。
import { P } from './params.js';
import { fxK, isJoined, affinity, modFire, shortName } from './listeners.js';
import { devOn, synOn, sm, sa, DEVICES } from './desk.js';

const H = new Proxy({}, { get: (_, k) => P.happen[k] });   // params.js の読みこみ順に左右されないよう、使うときに引く
// kind: good 良い / bad 悪い / choose 選ぶ。w は「ふつう」の重み。ch はそのハプニングの解禁の章。night=夜だけ、spot=スポットの直後だけ
export const HAPPEN = {
  raid: { n: 1, name: 'レイド', kind: 'good', w: 8, ch: 1, news: 'ほかの配信者から人がなだれこんできた!' },
  kaisen: { n: 2, name: '回線落ち', kind: 'bad', w: 6, ch: 1, news: '回線が不安定です。再接続しています…' },
  mama: { n: 3, name: 'ママ乱入', kind: 'choose', w: 6, ch: 1, news: 'ははが画面に入ってきた!' },
  poll: { n: 4, name: 'コメント多数決', kind: 'choose', w: 10, ch: 1, news: 'コメントの多数決が始まりました' },
  mic: { n: 5, name: '機材トラブル', kind: 'bad', w: 5, ch: 2, news: 'マイクが入っていません' },
  neko: { n: 6, name: '野良猫', kind: 'good', w: 6, ch: 1, news: '野良猫が画面を横切りました' },
  taimono: { n: 7, name: '大物の初見', kind: 'good', w: 4, ch: 2, news: '知らない名前から、大口の祈り銭' },
  doji: { n: 8, name: '同時配信', kind: 'bad', w: 5, ch: 2, news: 'キラが同時刻に配信を始めました' },
  audit: { n: 9, name: '配信院の抜き打ち監査', kind: 'bad', w: 3, ch: 2, news: '配信院が抜き打ち監査を行っています' },
  sleepy: { n: 10, name: '寝落ちの気配', kind: 'bad', w: 4, ch: 2, night: true, news: 'ねむけが ただよっています' },
  kirinuki: { n: 11, name: '切り抜き師の生視聴', kind: 'good', w: 5, ch: 1, news: '切り抜き師が生で見ています' },
  ogiri: { n: 12, name: '大喜利', kind: 'choose', w: 6, ch: 1, news: 'コメント欄が大喜利をはじめました' },
  meme: { n: 13, name: '言いまちがいミーム', kind: 'good', w: 4, ch: 1, news: 'ユウの言いまちがいが流行っています' },
  call: { n: 14, name: '逆凸の電話', kind: 'choose', w: 4, ch: 2, news: '視聴者から電話がかかってきました' },
  miracle: { n: 15, name: '寄り道の奇跡', kind: 'good', w: 3, ch: 2, spot: true, news: '空に、二重の虹が出ました' },
  ban: { n: 16, name: 'BAN 寸前', kind: 'bad', w: 2, ch: 2, news: '配信院の自動判定が誤作動しました' },
};
export const HAPPEN_IDS = Object.keys(HAPPEN);
export const MEMES = ['ユウ、きょうも おつかれー', 'まもるぞ! ゆうしゃ', 'ぼうけんしゃ(ひらがな)', 'つぎは ごうかくだ!', 'ぼく、ゆうなま', 'れいぎ ただしい', 'はいしん しゅうりょう(まだ)', 'ゆうしゃです(強調)'];
const OGIRI = [
  { q: '勇者の配信にありがちなこと', a: ['宿屋の天井をずっと映す', '「初見です」が全員初見', 'ピコが一番しゃべる', 'スライムに名前をつけがち', '同接より銭を見てる', 'BGMが村から変わらない'] },
  { q: 'こんな魔王はいやだ', a: ['配信の後ろで魔王が映り込む', '礼儀ただしい', '祈り銭を一番投げてる', '自分が倒される動画を切り抜いてる', '名前が「まお」ひらがな'] },
  { q: 'ピコが急に言いだした', a: ['「数字の話をします」', '「お昼にしましょう」', '「今月の目標は 4 人です」', '「私、妖精なので」', '「ちょっとだけ休憩しませんか」'] },
  { q: '宿屋の掲示板に増えていたもの', a: ['「みてる」', '同じ字の落書き', '勇者の似顔絵(濃い)', '求人:切り抜き師', '貼り紙:壺は割らないで'] },
];
const POLLS = {
  field: [
    { q: 'つぎ どうする?', o: [{ t: 'このまま道なりに', safe: true }, { t: 'あえて寄り道して', fx: 'hint' }, { t: 'ここで一息いれる', fx: 'rest' }] },
    { q: 'そこの分かれ道、どっち?', o: [{ t: 'ひだりの細道', safe: true }, { t: 'みぎの草むら', fx: 'hint' }, { t: 'まっすぐ突っ込む', fx: 'rest' }] },
  ],
  battle: [
    { q: 'この戦い、どう攻める?', o: [{ t: 'ふつうに戦う', safe: true }, { t: 'ガンガンいこうぜ', fx: 'atk' }, { t: '決めポーズで魅せる', fx: 'heat' }] },
    { q: '作戦はどうする?', o: [{ t: 'いつもどおり', safe: true }, { t: '一気にたたみかける', fx: 'atk' }, { t: 'まず目立つ', fx: 'heat' }] },
  ],
};
export const ogiriAnswerPool = () => OGIRI;

// ---- 状態 ----
export function hstate(L0) { return L0.hp || (L0.hp = { n: 0, last: -9999, seen: {}, active: null, vote: 0 }); }
export function saveSeen(g, id) { const sv = g.save; sv.happen = sv.happen || { seen: {} }; sv.happen.seen = sv.happen.seen || {}; sv.happen.seen[id] = (sv.happen.seen[id] || 0) + 1; }
const fewMul = g => ((g.settings && g.settings.happen) === 'few' ? H.few : 1);
const bossLow = g => { const b = g.battle; if (!b || !b.boss) return false; const e = b.enemies.find(x => x.boss); return !!e && e.hp <= e.maxHp * 0.3; };

// 重み(重みの表を返す。シミュレーションや検査からも使う)
export function happenWeights(g, place = 'start') {
  const L0 = g.live, sv = g.save, ch = L0.ch || 1, h = hstate(L0), out = [];
  const kiyaku = fxK(L0, 'kiyaku'), cat = fxK(L0, 'cat2'), raidon = fxK(L0, 'raidon'), rain = fxK(L0, 'rain15');
  for (const id of HAPPEN_IDS) {
    const d = HAPPEN[id]; let w = d.w;
    if (ch === 1 && !H.ch1Ids.includes(id)) continue;                         // 第1章は 8 種まで(§5.1)
    if (ch < d.ch) continue;
    if (h.seen[id]) continue;                                                  // 同じものは 1 配信 1 回
    if (d.spot && place !== 'spot') continue;
    if (d.night && !L0.night) continue;
    if (d.kind === 'bad') { if (L0.kessoku) w *= H.kessokuBad; if (bossLow(g)) continue; }
    if (id === 'neko') w *= 1 + cat;
    if (id === 'raid') w *= 1 + 0.5 * (raidon ? 1 : 0);
    if (id === 'miracle') w *= 1 + 0.5 * (rain ? 1 : 0);
    if ((id === 'audit' || id === 'ban') && kiyaku) continue;
    if (id === 'ban' && sv.party.some(p => p.id === 'luna' && p.on)) w = 6;
    if (id === 'mic' && L0.micOff) continue;
    if (id === 'doji' && place === 'spot') w *= 0.5;
    if (devOn(L0, 'notifoff')) { if (d.kind === 'bad') w *= P.desk.notifoff.bad; else if (d.kind === 'good') w *= P.desk.notifoff.good; }   // 通知オフスイッチ
    if (id === 'poll' && devOn(L0, 'vote')) w *= P.desk.vote.w;                                                                          // 投票ボタン:多数決の重み ×2
    out.push({ id, w });
  }
  return out;
}

// 判定。起きたら id を返す(fire 済み)。vote=多数決の企画は別に回数を決めて呼ぶ
export function rollHappen(g, place, { trip = false, force = null, spotDef = null } = {}) {
  const L0 = g.live; if (!L0 || g.mode === 'BREAK') return null;
  const h = hstate(L0); if (h.active || g.screen) return null;
  if (!force) {
    if (h.n >= H.max || L0.clock - h.last < H.gap) return null;
    let p = H.p[place === 'steps' ? 'steps' : place] * (trip ? H.spotTrip : 1) * fewMul(g);
    if (!(g.hrng.next() < p)) return null;
  }
  const pool = force ? [{ id: force, w: 1 }] : happenWeights(g, place);
  if (!pool.length) return null;
  const pick = force ? pool[0] : g.hrng.weighted(pool, x => x.w);
  if (!pick) return null;
  return fireHappen(g, pick.id, { place, forced: !!force, spotDef });
}

// ---- 起こす ----
export function fireHappen(g, id, o = {}) {
  const L0 = g.live, d = HAPPEN[id], h = hstate(L0); if (!d) return null;
  if (!o.forced) { h.n++; h.last = L0.clock; }
  h.seen[id] = (h.seen[id] || 0) + 1; saveSeen(g, id);
  if (id === 'raid' && g.sponsorEv) g.sponsorEv('raid');
  g.emit('happen', { id, name: d.name, kind: d.kind, news: d.news });
  g.tel && g.tel('happen', { id, place: o.place });
  const fn = FX[id]; if (fn) fn(g, L0, o);
  g.gtag && g.gtag('happen.' + id, 10);
  return id;
}
const say = (g, o) => g.feed.say({ kind: 'zatsu', life: 7, ...o, shown: o.text });
const clip = (g, L0, kind, score, name) => L0.addClip('happen', score, { kind, name, V: Math.floor(L0.V) });
function sheet(g, o) {
  const L0 = g.live, h = hstate(L0);
  const opts = o.options, deflt = o.deflt == null ? opts.length - 1 : o.deflt;
  h.active = { id: o.id, options: opts, deflt, poll: o.poll || null, left: o.sec || 0, total: o.sec || 0 };
  g.setScreen({ type: 'happen', id: o.id, name: HAPPEN[o.id].name, kind: HAPPEN[o.id].kind, q: o.q, options: opts, deflt, poll: o.poll || null, left: o.sec || 0, total: o.sec || 0, back: () => happenPick(g, deflt), backLabel: o.backLabel || 'そのまま流す' });
}
export function happenPick(g, i, auto = false) {   // auto = 時間切れ(選んだ数に入れない)
  const L0 = g.live, h = L0 && hstate(L0), a = h && h.active; if (!a) return false;
  h.active = null; g.closeScreen(); if (!auto && g.chose) g.chose('happen:' + a.id, i, a.options.length);
  const opt = a.options[Math.max(0, Math.min(i, a.options.length - 1))];
  const fn = RESOLVE[a.id]; if (fn) fn(g, L0, opt, i, a);
  return true;
}
export function happenTick(g, dt) {
  const L0 = g.live; if (!L0) return;
  const h = L0.hp; if (!h || !h.active || !h.active.poll) return;
  const a = h.active; a.left -= dt; if (g.screen && g.screen.type === 'happen') g.screen.left = a.left;
  if (a.left <= 0) happenPick(g, a.poll.timeoutIdx, true);
}

// ---- 効果 ----
const FX = {
  raid(g, L0) {
    const k = fxK(L0, 'raidon'), r = H.raid;
    L0.gainU(r.u * (1 + 0.3 * (k ? 1 : 0)), 0, { ignoreCap: true, why: 'happen.raid' });
    if (!L0.raidDone) { L0.raidDone = true; L0.Vmax = Math.floor(L0.Vmax * r.vmax); }
    L0.raidUntil = L0.clock + r.sec; say(g, { name: 'レイドの人', text: 'レイドで来ましたー!' }); g.sfx('up');
    if (k) modFire(g, 'raidon', 'レイドで来ました!(来た人 +30%)');
  },
  kaisen(g, L0) {
    const r = H.kaisen, safe = fxK(L0, 'tsunagi');
    if (safe) modFire(g, 'tsunagi', 'つないでおきます。待機所はこちら'); else L0.lose(r.v, 'happen.kaisen');
    L0.addHeat(r.heat);
    for (let i = 0; i < 5; i++) say(g, { kind: 'ouen', name: g.hrng.pick(['ひな', 'そら', 'れん', 'もも', 'はる']) + 'ちゃん', text: g.hrng.pick(['おかえり!', '待ってた!', '回線がんばれー', 'きたーーー', 'ぶじ?!']) });
    L0.addHeat(r.back); g.emit('freeze', { ms: H.freezeMs });
  },
  mama(g, L0) {
    const mod = fxK(L0, 'flame08');
    sheet(g, { id: 'mama', q: 'ははが「ごはんできたよ」と入ってきた。どうする?', options: [{ t: '紹介する', s: '熱量 +20 / 同接 +8% / 名場面' }, { t: 'あわてて隠す', s: '敵の次の行動が 1 回とぶ' }], deflt: 1, backLabel: 'もどる(あわてて隠す)' });
    L0.hp.mamaMod = mod;
  },
  poll(g, L0, o) { startPoll(g, L0, o); },
  mic(g, L0) {
    L0.micOff = { rounds: 1, until: g.feed.t + 12 }; say(g, { name: 'ピコ', text: 'マイク入ってない…!' });
    const on = Object.keys(L0.dev || {}).filter(k => !/^s\d+$/.test(k) && devOn(L0, k));   // 機材トラブル:机の機材が 1 つ、2 分だけ止まる(配信が終われば、必ず元に戻る)
    if (on.length) { const id = g.hrng.pick(on); L0.devStop = { id, until: L0.clock + P.desk.stopSec }; g.toast(`機材トラブル:${DEVICES[id].name}が止まった(2 分)`); }
  },
  neko(g, L0) {
    const r = H.neko, b = g.battle;
    if (b) { const e = b.alive('enemy').find(x => !x.boss) || b.alive('enemy')[0]; if (e) { e.skipNext = true; b.log.push({ k: 'text', s: `${e.name}は 猫に気を取られている!` }); } }
    else { L0.gainU(r.u, 0, { why: 'happen.neko' }); }
    clip(g, L0, 'neko', r.score, '野良猫が横切った'); say(g, { kind: 'ouen', name: 'ねこ好き', text: 'ねこーーー!!' }); modFire(g, 'cat2', 'うちの猫かも');
  },
  taimono(g, L0) {
    const c = H.taimono.coins; L0.coinsIn += c; L0.donors = L0.donors || {}; L0.donors['知らない名前'] = (L0.donors['知らない名前'] || 0) + c;
    g.sfx('gold'); say(g, { name: '知らない名前', text: `${c.toLocaleString()}銭を投げた`, kind: 'ouen' }); g.toast(`知らない名前さん ${c.toLocaleString()}銭`);
  },
  doji(g, L0) {
    const r = H.doji; const lost = L0.lose(0.10, 'happen.doji'); L0.hp.dojiLost = lost;
    sheet(g, { id: 'doji', q: 'キラが同時に配信を始めた。見に行く?', options: [{ t: 'キラの配信を見に行く', s: '次の 1 ラウンド行動できない / 熱量 +15 / 同接が戻る' }, { t: '無視する', s: '何もない' }], deflt: 1, backLabel: 'もどる(無視する)' });
    void r;
  },
  audit(g, L0) {
    const kiyaku = fxK(L0, 'kiyaku'); if (kiyaku) { modFire(g, 'kiyaku', '規約第◯条:本日の監査は無効です'); return; }
    L0.audit = { until: L0.clock + H.audit.sec }; L0.banMul = 1.5;
  },
  sleepy(g, L0) { L0.sleepy = { until: L0.clock + H.sleepy.sec }; say(g, { name: 'ふくろう', text: 'ねむ〜〜', kind: 'zatsu' }); },
  kirinuki(g, L0) { L0.nextClipMul = g.save.party.some(p => p.id === 'mira' && p.on) ? H.kirinuki.mira : H.kirinuki.mul; say(g, { name: '切り抜き師', text: 'いまから生で見ます', kind: 'zatsu' }); },
  ogiri(g, L0) {
    const sv = g.save, pr = g.hrng.pick(OGIRI);
    const cands = [];
    const joined = ['haha', 'mayoi', 'migihidari', 'odaijin', 'yakin', 'kaeru', 'sanpo', 'ganko', 'furukabu', 'tsuri-oji', 'hanaya'].filter(id => isJoined(sv, id));
    const pool = [...pr.a];
    for (let i = 0; i < 3; i++) {
      const j = pool.splice(g.hrng.int(pool.length), 1)[0];
      let who = null, name = g.hrng.pick(['ひなちゃん', 'ぴかまる', 'そらりん', 'ゆず☆', 'もももも']);
      if (i < 2 && joined.length && g.hrng.next() < 0.6) { who = joined.splice(g.hrng.int(joined.length), 1)[0]; name = shortName(who); }
      cands.push({ t: j, s: name, who });
    }
    if (isJoined(sv, 'nanashi') && g.hrng.next() < 0.25) cands[2] = { t: 'みてる', s: '名無しの村人', who: 'nanashi' };
    sheet(g, { id: 'ogiri', q: `お題「${pr.q}」 いちばんおもしろいのは?`, options: cands, deflt: 0, backLabel: 'もどる(ぜんぶ読んで流す)' });
  },
  meme(g, L0) {
    const m = g.hrng.pick(MEMES); L0.meme = m; g.feed.meme = m; L0.addHeat(H.meme.heat);
    say(g, { name: 'みんな', text: m, kind: 'zatsu' });
  },
  call(g, L0) {
    sheet(g, { id: 'call', q: '視聴者から電話。出る?', options: [{ t: '出る', s: 'ゲストが 1 人来る(化け狸のことも)' }, { t: '出ない', s: '何もない' }], deflt: 1, backLabel: 'もどる(出ない)' });
  },
  miracle(g, L0, o) {
    const sp = o.spotDef || { v: [0.10, 3], heat: 10, score: 25 };
    L0.gainU(sp.v[0], sp.v[1], { why: 'happen.miracle' }); L0.addHeat(sp.heat); clip(g, L0, 'miracle', 25, '二重の虹'); g.sfx('bonus');
    modFire(g, 'rain15', '降ってきたら、虹がでた');
  },
  ban(g, L0) { banAdd(g, 20); },
};
export function banAdd(g, n) {
  const L0 = g.live; const k = fxK(L0, 'kiyaku') ? 0.6 : 1;
  L0.ban = Math.min(100, (L0.ban || 0) + Math.round(n * k * (L0.banMul || 1)));
  if (L0.ban >= 50 && !L0.banWarn) { L0.banWarn = true; g.toast('配信院からの警告。コメント欄が 1 ラウンド止まる'); L0.micOff = { rounds: 1, until: g.feed.t + 8 }; }
  if (L0.ban >= 100 && !L0.banStop) { L0.banStop = true; L0.lose(0.30, 'happen.ban'); L0.heat = 0; g.toast('一時停止処分。同接 −30%(配信は続けられる)'); }
}

// ---- 選んだあと ----
const RESOLVE = {
  mama(g, L0, opt, i) {
    const r = H.mama, both = L0.hp.mamaMod, intro = i === 0 || both, hide = i === 1 || both;
    if (intro) { L0.addHeat(r.heat); L0.gainU(r.u, 0, { why: 'happen.mama' }); clip(g, L0, 'mama', r.score, 'ママ乱入'); say(g, { name: 'はは', text: 'ユウがお世話になってます〜', kind: 'ouen' }); }
    if (hide) { const b = g.battle; if (b) { const e = b.alive('enemy')[0]; if (e) { e.skipNext = true; } } else g.nextSkip = (g.nextSkip || 0) + 1; }
    if (both) modFire(g, 'flame08', 'ごはん、できたわよ〜');
  },
  doji(g, L0, opt, i) {
    if (i !== 0) return; L0.addHeat(H.doji.heat); L0.gainRaw(L0.hp.dojiLost || 0, 'happen.doji.back');
    if (g.battle) g.battle.stun(1); else g.nextStun = (g.nextStun || 0) + 1;
    say(g, { name: 'キラ推し', text: 'キラ様の配信も見よう', kind: 'zatsu' });
  },
  ogiri(g, L0, opt) {
    L0.addHeat(H.ogiri.heat);
    if (opt.who && opt.who !== 'nanashi') affinity(g, opt.who, H.ogiri.I, 'ogiri');
    say(g, { name: opt.s, text: opt.t, kind: 'ouen' }); say(g, { name: '司会', text: 'この答えが一番でした!', kind: 'zatsu' });
  },
  call(g, L0, opt, i) { if (i === 0) { if (!g.happenCall || !g.happenCall()) { L0.addHeat(5); say(g, { name: 'いたずら電話', text: 'もしもし、みてます', kind: 'zatsu' }); } } },
  poll(g, L0, opt, i, a) { resolvePoll(g, L0, opt, i, a); },
};

// ---- 多数決 ----
function startPoll(g, L0, o = {}) {
  const set = POLLS[g.battle ? 'battle' : 'field']; let pr = g.hrng.pick(set);
  if (devOn(L0, 'vote')) pr = { ...pr, o: [...pr.o, { t: 'ボタンで決選投票する', fx: 'heat' }] };   // 投票ボタン:選択肢 +1
  const n = pr.o.length, safeIdx = pr.o.findIndex(x => x.safe);
  // 賛成の割合:乱数で決める。安全な選択肢はやや多め
  const raw = pr.o.map((x, i) => (i === safeIdx ? 1.3 : 0.7) * (0.6 + g.hrng.next()));
  const sum = raw.reduce((p, q) => p + q, 0), shares = raw.map(v => v / sum);
  const maj = shares.indexOf(Math.max(...shares));
  const vote = !!(L0.type && L0.type.id === 'vote');
  const sec = devOn(L0, 'vote') && synOn(L0, 7) ? Math.round(H.pollSec + (P.desk.vote.sec - H.pollSec) * sa(L0, 1)) : H.pollSec;   // 投票ボタン+2窓モニター:5 秒 → 8 秒
  sheet(g, { id: 'poll', q: pr.q, options: pr.o.map((x, i) => ({ t: x.t, s: x.safe ? '安全' : '', fx: x.fx, safe: !!x.safe, i })), deflt: vote ? safeIdx : maj, poll: { shares, maj, safeIdx, timeoutIdx: vote ? safeIdx : maj, vote }, sec, backLabel: 'もどる(民意にまかせる)' });
}
function resolvePoll(g, L0, opt, i, a) {
  const p = a.poll, follow = i === p.maj, W = H.pollWin, Lo = H.pollLose, vt = P.types.vote;
  if (follow) {
    const vk = devOn(L0, 'vote') ? P.desk.vote.win : 1;   // 投票ボタン:民意に従ったときの報酬 ×1.3(+2窓モニターで熱量 +5)
    L0.gainU(W.u * vk, 0, { why: 'happen.poll' }); L0.addHeat(W.heat * vk + (devOn(L0, 'vote') && synOn(L0, 7) ? sa(L0, P.desk.vote.heat) : 0));
    if (L0.type && L0.type.id === 'vote') { L0.gainU(vt.followU, 0, { why: 'vote.follow' }); L0.voteFollow = (L0.voteFollow || 0) + 1; }
  } else { L0.lose(Lo.v, 'happen.poll.lose'); L0.addClip('happen', Lo.score, { kind: 'minishu', name: '民意無視', V: Math.floor(L0.V) }); say(g, { name: 'みんな', text: '民意むし〜', kind: 'zatsu' }); }
  const fx = opt.fx;
  if (fx === 'atk' && g.battle) for (const al of g.battle.alive('ally')) al.buffs.push({ stat: 'atk', mul: 1.1, r: 2 }, { stat: 'mag', mul: 1.1, r: 2 });
  else if (fx === 'heat') L0.addHeat(8);
  else if (fx === 'hint' && !g.battle) g.picoHintNow && g.picoHintNow();
  else if (fx === 'rest') g.healFrac && g.healFrac(0.1);
  L0.hp.pollN = (L0.hp.pollN || 0) + 1;
}

