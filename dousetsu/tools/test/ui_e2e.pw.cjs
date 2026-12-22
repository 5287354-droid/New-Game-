// 同接勇者(第1章)を、画面に見えているボタンと十字キーの本物のタップだけで最後まで遊ぶ(Playwright, Pixel 7 の幅 412・タッチ)。
// 単体で動く: node tools/test/ui_e2e.pw.cjs   結果: tools/test/e2e_shots/ui_e2e_result.json とスクショ
// window.__g / __ui は「状態を読む」「経路の目標を知る」ためだけに使う。操作は画面の要素へのタップと、十字キーの押して離す(CDP のタッチ)。
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
let chromium, devices;
try { ({ chromium, devices } = require('playwright')); } catch (e) { console.log('SKIP ui_e2e (playwright なし)'); process.exit(0); }

const ROOT = path.resolve(__dirname, '..', '..');
const SHOTS = path.join(__dirname, 'e2e_shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now(), LIMIT = 420 * 1000;   // 5 分の目安(少し余裕を持つ)
const bugs = [], oks = [];
const debugLog = []; // 例外の本文(起動時の確認用)
let cur = '起動', page, cdp, shotN = 0, tapFails = 0;
const fightState = { script: [], comments: true, lastC: 0 };
const persistAt = new Map();
const el = () => ((Date.now() - T0) / 1000).toFixed(0) + 's';
const log = (...a) => console.log(`[${el()}]`, ...a);
const ok = m => { oks.push(`${cur}: ${m}`); log('OK  ', m); };
const brief = s => s ? { mode: s.mode, screen: s.screen, scrTitle: s.screenTitle, dlg: s.dlg, dtext: (s.dtext || '').slice(0, 40), choices: s.choices, rows: (s.rows || []).map(r => r.t).slice(0, 8), ctl: s.ctl, battle: s.battle, sBack: s.sBack, sOk: s.sOk, pad: s.pad, bA: s.bA, pos: s.pos, hit: s.hit, bgm: s.bgm, audio: s.audio, flags: s.flags && s.flags.length, spots: s.spotIds && s.spotIds.length, V: s.V, items: s.items, hp: s.hp } : null;
async function snap(name) { const f = path.join(SHOTS, `${String(++shotN).padStart(2, '0')}_${name}.png`); await page.screenshot({ path: f }).catch(() => {}); return f; }
async function bug(title, expected, actual, s, tag = 'bug') {
  if (bugs.some(b => b.stage === cur && b.title === title)) return;   // 同じ不具合は 1 度だけ記録
  const shot = await snap(tag);
  const b = { n: bugs.length + 1, stage: cur, title, expected, actual: String(actual).slice(0, 400), shot, state: brief(s) };
  bugs.push(b); log('BUG ', `#${b.n} [${cur}] ${title}`, '→', shot);
}
// 条件が一定時間続いたら不具合にする(一瞬の描画のずれは無視)
async function persist(key, on, ms, title, expected, s, tag) {
  if (!on) { persistAt.delete(key); return; }
  if (!persistAt.has(key)) { persistAt.set(key, Date.now()); return; }
  if (Date.now() - persistAt.get(key) > ms) await bug(title, expected, JSON.stringify(brief(s)), s, tag);
}

// ---- 状態の読み取り(操作はしない) ----
async function S() {
  return page.evaluate(() => {
    const g = window.__g, u = window.__ui, $ = id => document.getElementById(id), sv = g.save;
    const vis = e => { if (!e) return false; for (let n = e; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (n.hidden || cs.display === 'none' || cs.visibility === 'hidden') return false; } const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const top = e => { if (!e || !vis(e)) return null; const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === e || e.contains(t)); };
    const scr = vis($('screen'));
    const rows = scr ? [...document.querySelectorAll('#screen [data-i]')].map(b => ({ t: b.textContent.replace(/\s+/g, ' ').trim(), dis: b.classList.contains('dis') })) : [];
    const choices = vis($('dchoices')) ? [...document.querySelectorAll('#dchoices button')].map(b => b.textContent.trim()) : [];
    const ctl = vis($('ctl')) ? [...document.querySelectorAll('#ctl [data-c]')].map(b => b.dataset.c + (b.classList.contains('dis') ? '(dis)' : '')) : [];
    const b = g.battle, bgm = window.__snd && window.__snd.bgmPos ? window.__snd.bgmPos() : null;
    const padU = document.querySelector('.pad .u'), bA = $('bA'), sb = $('sBack');
    const eb = [...document.querySelectorAll('#ebars .eb')].map(e => ({ t: e.firstChild ? e.firstChild.textContent : '', s: e.style.display !== 'none' }));
    const note = scr && $('screen').querySelector('.note');
    return {
      mode: g.mode, screen: g.screen ? g.screen.type : null, screenTitle: (g.screen && g.screen.title) || '', scrVis: scr, scrText: scr ? $('screen').textContent.replace(/\s+/g, ' ').slice(0, 80) : '', rows,
      sBack: vis(sb), sOk: vis($('sOk')), tNew: vis($('tNew')),
      dlg: !!g.dlg, dlgVis: vis($('dlg')), dtext: $('dtext').textContent, choices, ctl,
      battle: !!b, bphase: b ? b.phase : null, enemies: b ? b.enemies.map(e => ({ n: e.name, a: !!e.alive })) : [], eb,
      pad: vis(padU), bA: vis(bA), bM: vis($('bM')), anim: !!u.animating, appV: $('app').dataset.v,
      P: sv ? { map: sv.pos.map, x: sv.pos.x, y: sv.pos.y, dir: sv.pos.dir } : null,
      pos: sv ? `${sv.pos.map}:${sv.pos.x},${sv.pos.y}` : '', hold: u.hold, keys: [...u.keys],
      liveKey: g.live ? g.live.key : null, V: g.live ? Math.floor(g.live.V) : null,
      spotIds: g.live ? g.spotsGot().slice() : [], flags: sv ? Object.keys(sv.flags).filter(k => sv.flags[k]) : [],
      bossDown: sv ? !!sv.bossDown : false, items: sv ? { ...sv.items } : {}, hp: sv ? sv.party.map(p => p.hp) : [],
      frozen: !!($('freeze') && !$('freeze').hidden),
      blog: $('blog') ? $('blog').textContent.slice(-30) : '', note: note ? note.textContent : '',
      bgm: bgm ? { name: bgm.name, el: bgm.el } : null, audio: window.__snd && window.__snd.ctx ? window.__snd.ctx.state : null,
      hit: { dtext: top($('dtext')), choice: choices.length ? top(document.querySelector('#dchoices button')) : null, sBack: top(sb), sOk: top($('sOk')), tNew: top($('tNew')), bA: top(bA), padU: top(padU), row: rows.length ? top(document.querySelector('#screen [data-i]')) : null },
    };
  });
}
const idx = (rows, re) => rows.findIndex(r => re.test(r.t));

// ---- 入力(タップと十字キーだけ) ----
async function tapL(loc, label) {
  await page.waitForFunction(() => { const f = document.getElementById('freeze'); return !f || f.hidden; }, null, { timeout: 6000 }).catch(() => {});   // 回線落ちの暗転(3 秒)は待つ
  try { await loc.tap({ timeout: 3000 }); return true; }
  catch (e) {
    const m = String(e.message).split('\n').slice(0, 3).join(' ').slice(0, 300);
    if (/intercepts pointer events/.test(m)) await bug(`「${label}」が別の要素に隠れていて押せない`, '見えているボタンは押せる', m, await S().catch(() => null), 'hidden');
    else { tapFails++; log('    (タップ失敗)', label, m.slice(0, 120)); }
    return false;
  }
}
const tapAt = (sel, i, label) => tapL(page.locator(sel).nth(i), label || sel);
const posKey = () => page.evaluate(() => { const p = window.__g.save && window.__g.save.pos; return p ? `${p.map}:${p.x},${p.y}` : 'none'; });
// 十字キーを押して離す(CDP の本物のタッチ)。1 マス動けば true。動かなければ、押しっぱなしを 600ms で離す
const bgmNow = () => page.evaluate(() => { const b = window.__snd && window.__snd.bgmPos ? window.__snd.bgmPos() : null; return { mode: window.__g.mode, name: b ? b.name : null, el: b ? b.el : 0 }; });
async function press(dir) {
  const box = await page.locator(`.pad button[data-d="${dir}"]`).boundingBox().catch(() => null);
  if (!box) return false;
  const x = box.x + box.width / 2, y = box.y + box.height / 2, before = await posKey(), b0 = await bgmNow();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  let moved = false; const t = Date.now();
  while (Date.now() - t < 600) { await sleep(20); if ((await posKey()) !== before) { moved = true; break; } }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(30);
  // 十字キーの 1 回の操作で、同じ曲が頭から鳴り直していないか(モードが同じままのとき)
  const b1 = await bgmNow();
  if (moved && b0.name && b1.name === b0.name && b1.mode === b0.mode && b1.el < b0.el - 0.3) await bug('BGMが十字キーのたびに頭から鳴り直す', 'BGM は操作で途切れず続く', `${b1.mode} ${b1.name}: ${b0.el.toFixed(2)}s → ${b1.el.toFixed(2)}s`, null, 'bgm');
  return moved;
}
// 経路の計算(内部の地図データから。歩くのは press)
async function routeTo(T) {
  return page.evaluate(async T => {
    const bot = await import('/tools/test/bot.mjs'); const g = window.__g;
    const goal = (m, x, y) => T.adj ? (m === T.map && Math.abs(x - T.x) + Math.abs(y - T.y) === 1) : (m === T.map && x === T.x && y === T.y);
    return bot.findPath(g, goal, { allowSym: T.allowSym ? (s => s.id === T.allowSym) : null });
  }, T);
}
function dirToward(P, x, y) { const dx = x - P.x, dy = y - P.y; if (dx === 0 && dy === 1) return 'down'; if (dx === 0 && dy === -1) return 'up'; if (dx === 1 && dy === 0) return 'right'; if (dx === -1 && dy === 0) return 'left'; return null; }

// ---- 画面の処理(見えている会話・一覧・精算・もどる) ----
async function handleUi(s, pol) {
  if (s.dlg) {
    if (s.choices.length) { let i = pol.choice ? pol.choice(s.choices) : 0; if (i < 0) i = 0; return tapAt('#dchoices button', i, `選択肢「${s.choices[i]}」`); }
    return tapAt('#dtext', 0, '会話を進める(画面をタップ)');
  }
  if (s.screen === 'happen' || s.screen === 'choice') return tapAt('#hsheet [data-h]', 0, 'ハプニングの選択肢');   // 配信中のハプニング(下のシート)は 1 つ目を選ぶ
  if (s.battle) return false;
  if (s.screen === 'settle' && s.sOk) {
    const need = await page.evaluate(() => [...document.querySelectorAll('#screen .stars')].map((g, i) => g.querySelector('button.on') ? -1 : i).filter(i => i >= 0));
    if (need.length) return tapL(page.locator('#screen .stars').nth(need[0]).locator('button').nth(3), 'アンケートの星');
    return tapAt('#sOk', 0, 'OK(町にもどる)');
  }
  if (s.screen === 'ending') return false;
  if (s.scrVis && s.rows.length) {
    const i = pol.row ? pol.row(s.rows, s) : (s.rows.findIndex(r => !r.dis));
    if (i >= 0) return tapAt('#screen [data-i]', i, `「${s.rows[i].t}」`);
  }
  if (s.sBack && s.scrVis) return tapAt('#sBack', 0, 'もどる');
  return false;
}
// 戦闘: 1 回ぶんの操作(コメントを拾う → コマンドを選ぶ)。script の先頭から、出ているものだけ押す
async function battleAct(s) {
  const st = fightState;
  if (st.comments && s.battle && Date.now() - st.lastC > 900) {
    st.lastC = Date.now();
    // 押せるコメント = data-id を持つ生きた li(うすい過去ログ .gh は押せない)。流れて入れ替わるので、位置(nth)ではなく data-id で指す
    const id = await page.evaluate(() => { const lis = [...document.querySelectorAll('#feed li[data-id]:not(.gh)')]; for (const c of ['k-odai', 'k-ouen', 'k-arashi', 'k-shiji', 'k-regular']) { const li = lis.find(x => x.classList.contains(c)); if (li) return li.dataset.id; } return null; });
    if (id !== null) {
      const loc = page.locator(`#feed li[data-id="${id}"]:not(.gh)`);
      if (await loc.waitFor({ state: 'visible', timeout: 800 }).then(() => true, () => false)) {
        try { await loc.tap({ timeout: 1200 }); return true; } catch (e) { fightState.miss = (fightState.miss || 0) + 1; }   // 流れて消えた。次の周回で別のものを拾う
      }
    }
  }
  // コマンドが出ていない間(演出の途中)は、画面をタップして演出を飛ばす(プレイヤーの普通の操作)
  if (s.battle && !s.ctl.length) { await page.locator('#stage').tap({ timeout: 400 }).catch(() => {}); return false; }
  if (!s.battle || !s.ctl.length) return false;
  const live = s.ctl.filter(c => !c.endsWith('(dis)'));
  while (st.script.length) {
    const w = st.script.shift();
    const hit = live.find(c => c === w || (w.endsWith(':*') && c.startsWith(w.slice(0, -1))));
    if (hit) return tapAt(`#ctl [data-c="${hit}"]`, 0, `コマンド ${hit}`);
  }
  const pick = live.find(c => c.startsWith('tg:')) || live.find(c => c === 'attack') || live.find(c => c === 'back');
  if (pick) return tapAt(`#ctl [data-c="${pick}"]`, 0, `コマンド ${pick}`);
  return false;
}

// ---- 駆動: 見えているものを処理し、done になるまで act を繰り返す。10 秒変化がなければ不具合 ----
async function drive(label, done, act, { timeout = 120, pol = {} } = {}) {
  const t0 = Date.now(); let sig = null, since = Date.now(), stalls = 0;
  while (true) {
    if (Date.now() - T0 > LIMIT) throw new Error('5分の目安を超えた');
    const s = await S();
    if (await done(s)) return true;
    if (Date.now() - t0 > timeout * 1000) { await bug(`${label}: 時間内に終わらない`, '先へ進める', JSON.stringify(brief(s)), s, 'timeout'); return false; }
    // 操作のあいだ(モードが同じまま)に、同じ曲が頭から鳴り直したら不具合。モードの切り替えによる曲の頭出しは仕様なので除く
    // 見えているのに押せない・画面が残る・会話が隠れる
    const H = s.hit, names = { dtext: '会話の画面', choice: '会話の選択肢', sBack: 'もどるボタン', sOk: 'OKボタン', tNew: 'はじめからボタン', bA: '調べる/話すボタン', padU: '十字キー', row: '一覧の項目' };
    for (const k of Object.keys(names)) await persist('hit:' + k, H[k] === false && !s.frozen && !['happen', 'choice'].includes(s.screen), 1200, `${names[k]}が別の要素に隠れていて押せない`, '見えているものは押せる', s, 'hidden');
    await persist('frozen', !!s.frozen, 6000, '回線落ちの暗転が明けない', '暗転は数秒で明ける', s, 'frozen');   // 回線落ち(ハプニング)の 3 秒は仕様
    await persist('residue', !s.screen && !s.dlg && s.scrVis && (s.mode === 'OFF' || s.mode === 'LIVE_FIELD'), 1500, '何も開いていないのに画面の表示が残っている', '閉じた画面は消える', s, 'residue');
    await persist('dlgHidden', !!s.dlg && !s.dlgVis && !s.anim && s.mode !== 'LIVE_BATTLE', 1500, '会話があるのに表示されていない', '会話が見える', s, 'dlghidden');
    if (s.battle) {
      const alive = s.enemies.filter(e => e.a).length, shown = s.eb.filter(e => e.s).length;
      await persist('ebar', alive > 0 && shown < alive, 2500, '戦闘中に敵が見えない(名前とHPの表示が足りない)', '生きている敵は見える', s, 'enemy');
    }
    const k = JSON.stringify([s.mode, s.screen, s.dlg, s.dtext, s.choices, s.rows.map(r => r.t), s.ctl, s.blog, s.pos, s.battle, s.bphase, s.sBack, s.hp, s.scrText]);
    if (k !== sig) { sig = k; since = Date.now(); stalls = 0; }
    else if (Date.now() - since > 10000) {
      stalls++;
      await bug(`${label}: 10秒以上 画面が変わらない`, '操作すると進む', JSON.stringify(brief(s)), s, 'stall');
      since = Date.now();
      if (stalls >= 2) return false;
      if (s.sBack) await tapAt('#sBack', 0, 'もどる(回復)'); else if (s.dlg) await tapAt('#dtext', 0, '会話(回復)');
      continue;
    }
    if (await handleUi(s, pol)) { await sleep(40); continue; }
    if (act && await act(s)) continue;
    await sleep(60);
  }
}
// 目的地まで歩く → (interact なら)向きを合わせて「調べる」 / (bump なら)ぶつかって戦闘へ
async function goTo(label, T, { mode = 'walk', pol = {}, done, timeout = 150 } = {}) {
  let phase = 'walk', tAct = 0, tFace = 0, tDbg = 0, noRoute = 0, gone = false;
  // ぶつかる相手(敵)が、戦う前に消えていたら(話の進みで消える等)、もう歩かない。以前は同じ所を行き来して止まった
  const enemyGone = () => page.evaluate(T => { const g = window.__g; return !g.symbolAt(T.map, T.x, T.y); }, T);
  return drive(label, async s => (await done(s)) || (gone && !s.battle && !s.dlg && !s.screen), async s => {
    if (s.battle) return battleAct(s);
    if (mode === 'bump' && !gone && phase === 'walk' && await enemyGone()) { gone = true; log('  (相手が見当たらない: 歩くのをやめる)', label); return false; }
    if (phase === 'walk') {
      const r = await routeTo(T);
      if (process.env.UI_E2E_DEBUG && Date.now() - tDbg > 3000) { tDbg = Date.now(); log('  [dbg]', label, 'P', s.P && `${s.P.x},${s.P.y}`, 'T', `${T.x},${T.y}`, 'route', r && r.length, 'mode', s.mode); }
      if (!r) { if (!noRoute) noRoute = Date.now(); if (Date.now() - noRoute > 4000) { await bug(`${label}: 目的地への道が見つからない`, '目的地まで歩ける', `P ${s.P && s.P.x},${s.P && s.P.y} / T ${T.x},${T.y}`, s, 'noroute'); noRoute = 0; phase = 'arrived'; } return false; }
      noRoute = 0;
      if (r.length) return press(r[0]);
      phase = mode === 'walk' ? 'arrived' : 'face'; return false;
    }
    // ぶつかる(bump): 隣から向きを合わせて押す。押しても戦闘にならない・隣でなくなったら、歩き直す(以前は何もせず止まっていた)
    if (phase === 'face' && mode === 'bump') {
      if (s.P && s.P.map === T.map && Math.abs(s.P.x - T.x) + Math.abs(s.P.y - T.y) === 1) { const d = dirToward(s.P, T.x, T.y); if (d && await press(d)) return true; tFace = tFace || Date.now(); if (Date.now() - tFace > 1500) { phase = 'walk'; tFace = 0; } return false; }
      phase = 'walk'; return false;
    }
    if (phase === 'face') { const d = dirToward(s.P, T.x, T.y); if (d) await press(d); phase = 'act'; return true; }
    if (phase === 'act') { phase = 'wait'; tAct = Date.now(); return tapAt('#bA', 0, `${label}: 調べる`); }
    if (phase === 'wait' && Date.now() - tAct > 1500 && !s.dlg && !s.screen) phase = 'walk';
    return false;
  }, { timeout, pol });
}
async function fightOver(label, script, timeout = 160) {
  fightState.script = [...script]; fightState.lastC = 0;
  return drive(label, async s => s.mode === 'END' || (!s.battle && s.mode !== 'LIVE_BATTLE' && !s.dlg && !s.screen && !s.anim && s.mode !== 'ACCIDENT'), async s => battleAct(s), { timeout });
}
// メニュー(bM)を開き、行を選ぶ。rowRe が無いときは「もどる」
async function nav(label, want, rowRe, extra = {}) {
  return drive(label, want, async s => { if (!s.screen && s.mode === 'LIVE_FIELD' && s.bM) return tapAt('#bM', 0, 'メニュー'); return false; },
    { pol: { row: rows => rowRe ? idx(rows, rowRe) : -1 }, ...extra });
}
const toField = label => drive(label, async s => !s.screen && !s.dlg && (s.mode === 'LIVE_FIELD' || s.mode === 'OFF') && s.pad, null, { pol: { row: () => -1 }, timeout: 40 });

async function run() {
  // 1 タイトル
  cur = '1 タイトル→はじめから';
  let s = await S(); if (!s.tNew) throw new Error('タイトルの「はじめから」が見えない');
  await snap('title'); if (!await tapAt('#tNew', 0, 'はじめから')) throw new Error('はじめから を押せない');
  ok('「はじめから」を本物のタップで開始');
  // 2 家の会話
  cur = '2 家の会話';
  await drive('家の会話', async s => s.mode === 'OFF' && !s.dlg && !s.screen, null, { timeout: 60 });
  s = await S(); if (!s.pad || !s.bM) bug('家に戻ったのに十字キー/メニューが見えない', '十字キーとメニューが見える', JSON.stringify(brief(s)), s, 'nocontrol');
  ok('家の会話を最後まで読めた。十字キー・メニューが見える'); await snap('home');
  // 3 出張所 → 配信許可
  cur = '3 出張所(配信許可)';
  await goTo('出張所', { map: 'office', x: 5, y: 3, adj: true }, { mode: 'interact', done: async s => s.flags.includes('E02') && s.mode === 'OFF' && !s.dlg && !s.screen, timeout: 120 });
  ok('出張所で配信許可をもらった'); await snap('office');
  // 4 机 → 企画会議 → 配信開始
  cur = '4 机→企画会議→配信開始';
  const plan = want => (rows, s) => s.screenTitle === '企画会議' ? idx(rows, want) : 0;
  await goTo('机', { map: 'yuhome', x: 4, y: 2, adj: true }, { mode: 'interact', pol: { row: plan(/初配信/) }, done: async s => s.mode === 'LIVE_FIELD' && !s.dlg && !s.screen && !s.anim && s.appV === 'live', timeout: 150 });
  s = await S(); ok(`配信開始(同接 ${s.V})。画面は live 表示`); await snap('live_start');
  // 5 村の撮れ高スポット(歩く・調べる)
  cur = '5 村の撮れ高スポット';
  const spots = await page.evaluate(async () => { const { MAPS } = await import('/js/maps.js'); return MAPS.hajimari.spots.map(q => ({ id: q.id, x: q.x, y: q.y, mode: q.mode })); });
  // 近いものから順に回る(歩く距離を縮める)。取れていないものだけ。同じものへの試みは 2 回まで
  const tries = new Map();
  for (;;) {
    const c = await S();
    const todo = spots.filter(q => !c.spotIds.includes(q.id) && (tries.get(q.id) || 0) < 2);
    if (!todo.length || c.liveKey === null) break;
    const P0 = c.P || { x: 0, y: 0 };
    todo.sort((a, b) => (Math.abs(a.x - P0.x) + Math.abs(a.y - P0.y)) - (Math.abs(b.x - P0.x) + Math.abs(b.y - P0.y)));
    const sp = todo[0]; tries.set(sp.id, (tries.get(sp.id) || 0) + 1);
    const T = sp.mode === 'step' ? { map: 'hajimari', x: sp.x, y: sp.y } : { map: 'hajimari', x: sp.x, y: sp.y, adj: true };
    await goTo(`撮れ高 ${sp.id}`, T, { mode: sp.mode === 'step' ? 'walk' : 'interact', done: async s => s.spotIds.includes(sp.id) || s.liveKey === null, timeout: 90 });
  }
  s = await S(); ok(`撮れ高スポット ${s.spotIds.length}/${spots.length}`); await snap('spots');
  // 6 メニュー: 持ち物(使う→一覧に戻る→もどる)・ステータス・図鑑・設定
  cur = '6 メニュー・持ち物';
  await nav('持ち物を開く', async s => s.screenTitle === '持ち物', /持ち物/);
  await nav('やくそうを選ぶ', async s => /だれに/.test(s.screenTitle), /やくそう/);
  await nav('ユウに使う', async s => s.screenTitle === '持ち物', /ユウ/);
  s = await S(); ok(`持ち物でやくそうを使い、一覧に戻れた(やくそう ${s.items.yakusou ?? 0})`);
  await toField('持ち物からフィールドへ戻る');
  s = await S(); if (!s.pad) bug('持ち物から戻ったあと十字キーが見えない', '戻ったら操作できる', JSON.stringify(brief(s)), s, 'nocontrol');
  cur = '6b メニュー・ステータス/図鑑/設定';
  await nav('ステータス', async s => s.screen === 'custom', /ステータス/); await toField('ステータスから戻る');
  await nav('図鑑', async s => s.screen === 'custom', /図鑑/); await toField('図鑑から戻る');
  await nav('設定', async s => s.screen === 'custom', /設定/);
  await tapAt('[data-s="bspeed"]', 0, '設定: 戦闘の速さ');   // 戦闘の待ち時間を短く(5分の目安のため)
  await toField('設定から戻る');
  ok('メニューの各画面から、もどるでフィールドに戻れる');
  // 7 戦闘(ゲートのスライム): 色々押す → たたかう
  cur = '7 戦闘(ゲートのスライム)';
  const gate = await page.evaluate(() => { const q = window.__g.activeSymbols('hajimari').find(x => x.id === 'v.gate'); return q ? { x: q.x, y: q.y } : null; });
  if (!gate) throw new Error('v.gate が見つからない');
  await goTo('ゲートのスライム', { map: 'hajimari', x: gate.x, y: gate.y, adj: true }, { mode: 'bump', done: async s => s.battle, timeout: 90 });
  const yak0 = (await S()).items.yakusou || 0;
  await fightOver('ゲートの戦闘(色々押す)', ['skill', 'back', 'appeal', 'guard', 'item', 'it:yakusou', 'tg:*', 'item', 'back', 'prayer', 'back', 'attack']);
  ok(`戦闘: コマンドを順に選び、道具を使って勝った(やくそう ${yak0} → ${(await S()).items.yakusou || 0})`);
  s = await S(); if (s.mode === 'LIVE_FIELD' && !s.dlg) {
    const p1 = s.pos; await sleep(2500); const s2 = await S();
    if (s2.pos !== p1) await bug('戦闘のあと、何も押していないのに勝手に歩く', '操作しなければ止まる', `${p1} → ${s2.pos}`, s2, 'autowalk');
    else ok('戦闘のあと、操作しなければ止まったまま');
  }
  await snap('after_gate');
  // 8 uramori(森): 逃げる → もう一度戦って勝つ
  cur = '8 森: 逃げる';
  await goTo('森の入口', { map: 'uramori', x: 3, y: 24 }, { done: async s => s.P && s.P.map === 'uramori', timeout: 120 });
  const en = await page.evaluate(async () => { const { MAPS } = await import('/js/maps.js'); const q = MAPS.uramori.symbols.find(x => x.enemies && x.enemies.length && x.id !== 'f.boss'); return q ? { id: q.id, x: q.x, y: q.y } : null; });
  if (en) {
    await goTo('森の敵', { map: 'uramori', x: en.x, y: en.y, adj: true }, { mode: 'bump', done: async s => s.battle, timeout: 120 });
    const before = (await S()).P;
    // にげるは 7 割で成功(失敗すると戦闘は続く)。何度か選び、本当に逃げられたかを戦闘の結果で確かめる
    await fightOver('森の戦闘(にげる)', ['flee', 'flee', 'flee', 'flee']);
    const after = await S(); const res = await page.evaluate(() => window.__g.battleEnd && window.__g.battleEnd.res);
    if (after.mode === 'LIVE_FIELD' && res === 'flee') ok(`にげる → フィールドに戻った(${before && before.x},${before && before.y} → ${after.P.x},${after.P.y})`);
    else log('   (にげきれず、戦闘の結果:', res, ')');
    await goTo('森の敵(再戦)', { map: 'uramori', x: en.x, y: en.y, adj: true }, { mode: 'bump', done: async s => s.battle || s.mode === 'ACCIDENT', timeout: 120 });
    await fightOver('森の戦闘(たたかう)', []);
  } else bug('森に戦える敵がいない', '敵がいる', '見つからない', null, 'nodata');
  // 9 休憩画面: 全ボタン → もどる → 今日はここまで
  cur = '9 休憩画面';
  const safe = await page.evaluate(async () => { const { MAPS } = await import('/js/maps.js'); const h = MAPS.uramori.safehouses[0]; return { x: h.x, y: h.y }; });
  const toBreak = () => goTo('セーフハウス', { map: 'uramori', x: safe.x, y: safe.y, adj: true }, { mode: 'interact', done: async s => s.screen === 'break', timeout: 120 });
  await toBreak(); await snap('break');
  await drive('休憩する', async s => /絆/.test(s.note), null, { pol: { row: r => idx(r, /休憩する/) }, timeout: 30 }); ok('休憩する: 結果が画面に出た');
  await drive('セーブする', async s => /セーブ/.test(s.note), null, { pol: { row: r => idx(r, /セーブする/) }, timeout: 30 }); ok('セーブする: 画面に「セーブした」');
  await drive('配信に戻る', async s => s.mode === 'LIVE_FIELD' && !s.screen, null, { pol: { row: r => idx(r, /配信に戻る/) }, timeout: 40 }); ok('配信に戻る: フィールドへ');
  await toBreak();
  await drive('もどる(画面下のボタン)', async s => s.mode === 'LIVE_FIELD' && !s.screen && !s.dlg, null, { pol: { row: () => -1 }, timeout: 40 }); ok('休憩画面の「もどる」で配信に戻れた');
  await toBreak();
  await drive('今日はここまで', async s => s.mode === 'SETTLE' || s.screen === 'settle', null, { pol: { row: r => idx(r, /今日はここまで/), choice: c => c.findIndex(t => /ありがとう/.test(t)) }, timeout: 60 });
  ok('今日はここまで → 締めのあいさつ → 精算画面');
  // 10 精算 → OK → 町
  cur = '10 精算→OK';
  await drive('精算のOK', async s => s.mode === 'OFF' && !s.screen && !s.dlg, null, { timeout: 90 });
  s = await S(); if (s.scrVis || s.screen) bug('精算のOKを押したあと、精算画面が残っている', '町に戻る', JSON.stringify(brief(s)), s, 'residue');
  ok(`精算のOKで町に戻った(位置 ${s.pos})`); await snap('town_after_settle');
  // 11 2回目の配信 → ボス(最大 5 回。負けたら精算 → 家から再挑戦)
  const boss = await page.evaluate(async () => { const { MAPS } = await import('/js/maps.js'); const q = MAPS.uramori.symbols.find(x => x.id === 'f.boss'); return q ? { x: q.x, y: q.y } : null; });
  if (!boss) throw new Error('f.boss が見つからない');
  fightState.script = [];
  for (let att = 1; att <= 5; att++) {
    cur = `11 2回目の配信・ボス #${att}`;
    await goTo('机(2回目)', { map: 'yuhome', x: 4, y: 2, adj: true }, { mode: 'interact', pol: { row: plan(/ボス|森の奥/) }, done: async s => s.mode === 'LIVE_FIELD' && s.liveKey === 'uramori:boss' && !s.dlg && !s.screen && !s.anim, timeout: 150 });
    ok('2回目の配信(ボス)を開始');
    await goTo('ボス', { map: 'uramori', x: boss.x, y: boss.y, adj: true }, { mode: 'bump', done: async s => s.battle || s.mode === 'SETTLE' || s.mode === 'END', timeout: 150 });
    await fightOver('ボス戦', ['sk:fire', 'tg:*', 'sk:ki', 'tg:*', 'it:yakusou', 'tg:*', 'sk:fire', 'tg:*', 'sk:ki', 'tg:*'], 200);
    cur = `11b ボス後の精算 #${att}`;
    const end = await drive('ボス後の精算→町', async s => s.mode === 'END' || (s.mode === 'OFF' && !s.screen && !s.dlg), null, { pol: { choice: c => c.findIndex(t => /ありがとう/.test(t)) }, timeout: 120 });
    s = await S(); const bres = await page.evaluate(() => window.__g.battleEnd && window.__g.battleEnd.res); log('   ボス結果: bossDown=', s.bossDown, 'mode=', s.mode, '戦闘の結果=', bres);
    if (s.mode === 'END' || s.bossDown) break;
    if (!end) log('   ボス後の精算が時間内に終わらなかった(負荷時)。もう一度挑む');   // 負けても止まらず、再挑戦する
  }
  // 12 エンディング(第1章のおわり)。会話(第2章の予告まで)を読み進め、「村にもどる」が出たら押す。第2章の画面が出たら、ここで終わり
  cur = '12 エンディング';
  await drive('エンディング', async s => s.mode === 'END', null, { timeout: 60 });
  s = await S();
  if (s.mode === 'END' && s.scrVis && s.scrText.length > 10) { ok(`エンディングの画面が出た: ${s.scrText.slice(0, 40)}`); }
  const backBtn = () => page.locator('#screen button', { hasText: '村にもどる' }).first().isVisible().catch(() => false);
  await drive('エンディングの会話を読み進める', async s => !s.dlg && (await backBtn()), null, { timeout: 60 }).catch(() => false);
  if (await backBtn()) {
    if (await tapL(page.locator('#screen button', { hasText: '村にもどる' }).first(), 'エンディング: 村にもどる')) {
      await drive('村にもどる', async s => s.mode === 'OFF' && !s.screen && !s.dlg && s.pad, null, { timeout: 60 });
      ok('エンディングの「村にもどる」で自由に歩ける状態に戻れた');
    }
  } else {
    s = await S();
    if (s.mode === 'END') ok('エンディング(第1章のおわり)まで到達。第2章の画面はここで終了');
    else bug('エンディングに届かない', 'エンディング画面が出る', JSON.stringify(brief(s)), s, 'ending');
  }
  await snap('ending');
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });   // Android Chrome(幅 412)のタッチ端末
  page = await ctx.newPage(); cdp = await ctx.newCDPSession(page);
  page.on('pageerror', e => { const m = (e.stack || e.message).split('\n').slice(0, 4).join(' | '); debugLog.push(m); bug('ページの例外(JS)', '例外なし', m, null, 'jserr').catch(() => {}); });
  page.on('console', m => { if (m.type() === 'error') bug('コンソールにエラー', 'エラーなし', m.text(), null, 'console').catch(() => {}); });
  await page.goto(`http://localhost:${port}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready, null, { timeout: 60000 }).catch(e => { throw new Error('起動できない(__ready にならない): ' + (debugLog.join(' | ') || e.message)); });
  let aborted = null;
  try { await run(); }
  catch (e) { aborted = e.message; log('中断:', e.message); await bug(`${cur} で止まって先へ進めない`, '最後まで進める', e.message, await S().catch(() => null), 'abort'); }
  await browser.close(); server.close();
  const res = { sec: Math.round((Date.now() - T0) / 1000), aborted, tapFails, oks, bugs };
  fs.writeFileSync(path.join(SHOTS, 'ui_e2e_result.json'), JSON.stringify(res, null, 2));
  console.log(`\n通ったところ ${oks.length} 件 / 不具合 ${bugs.length} 件 / ${res.sec} 秒${aborted ? ' / 中断あり' : ''}`);
  process.exit(bugs.length || aborted ? 1 : 0);
}
main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
