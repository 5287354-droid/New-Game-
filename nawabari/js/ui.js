/* なわばりねこ — 画面・操作・保存 */
{
const E = Engine, $ = (s, r = document) => r.querySelector(s), app = $('#app'), dlg = $('#dlg');
$('#catHeadP').setAttribute('d', catHeadPath);
const ico = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const paw = on => `<svg class="${on ? 'on' : ''}" aria-hidden="true"><use href="#paw"/></svg>`;
const cat = (i, c) => `<svg viewBox="0 -6 100 110" ${c ? `class="${c}"` : ''} aria-hidden="true">${catSVG(i)}</svg>`;

const CH = [
  { id: 'c1', name: '路地裏', c: '#f2b632', t: '#231f36', size: '8×8', d: '1匹ずつ。まずはここで、ねこの気持ちになる', lives: 3 },
  { id: 'c2', name: '商店街', c: '#e4573d', t: '#231f36', size: '8〜9マス', d: '盤が少し広がる。なわばりを2つ3つ、まとめて考える', lives: 3 },
  { id: 'c3', name: '神社の境内', c: '#3aa583', t: '#231f36', size: '8〜9マス', d: '足あとの数字は、まわり8マスのねこの数', lives: 3 },
  { id: 'c4', name: '朝霧の港', c: '#8fc1d4', t: '#231f36', size: '8〜9マス', d: '霧で、なわばりの色が見えない。そばのねこを見つけると晴れる', lives: 3 },
  { id: 'c5', name: '屋根の上', c: '#ee9296', t: '#231f36', size: '9〜10マス', d: '行・列・なわばりに、2匹ずついる', lives: 3 },
  { id: 'c6', name: '真夜中の集会', c: '#34316b', t: '#fff6df', size: '10〜12マス', d: '最大12×12。足あとも霧も2匹もまざる。にぼしは2本だけ', lives: 2 },
];
const chOf = id => CH.find(c => c.id === id), OPEN = 5, PER = 3;

/* ---- 保存 ---- */
const KEY = 'nawabari1';
let D = { st: {}, day: {}, free: {}, opt: { auto: true, snd: true }, seen: {}, cur: null };
try { const x = JSON.parse(localStorage.getItem(KEY)); if (x) D = { ...D, ...x, opt: { ...D.opt, ...x.opt } }; } catch (e) { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { } };
const cleared = c => PUZZLES[c].stage.filter((_, i) => D.st[c + '-' + i]).length;
const opened = i => i === 0 || cleared(CH[i - 1].id) >= OPEN;
const dexOf = c => Math.min(5, cleared(c) / PER | 0);
const dexList = () => CH.flatMap((c, i) => Array.from({ length: dexOf(c.id) }, (_, j) => i * 5 + j));
const mmss = t => { t = Math.floor(t); const h = t / 3600 | 0, m = (t / 60 | 0) % 60, s = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; };
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---- 音 ---- */
let ac = null;
const tone = (f0, f1, len, type, vol, at = 0) => {
  if (!D.opt.snd) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02);
  } catch (e) { }
};
const meow = (p = 1, at = 0) => { tone(520 * p, 900 * p, .11, 'triangle', .16, at); tone(900 * p, 430 * p, .24, 'triangle', .16, at + .1); tone(1800 * p, 900 * p, .2, 'sine', .04, at + .1); };
const SND = {
  x: () => tone(320, 210, .05, 'triangle', .1), un: () => tone(210, 300, .05, 'triangle', .08), cat: () => meow(.9 + Math.random() * .35),
  bad: () => { tone(240, 90, .3, 'sawtooth', .09); tone(180, 70, .3, 'square', .04, .03); }, hint: () => { tone(660, 660, .1, 'sine', .1); tone(990, 990, .16, 'sine', .1, .09); },
  fog: () => tone(300, 900, .5, 'sine', .05, .15), win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .22, 'triangle', .14, i * .11)); meow(1.1, .5); meow(.85, .74); },
};
let toastT; const toast = s => { const e = $('#toast'); e.textContent = s; e.className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => e.className = '', 2400); };
const ground = (c, dark) => { document.documentElement.style.setProperty('--g', c); $('meta[name=theme-color]').content = c; document.body.classList.toggle('dark', !!dark); };
function sheet(html, acts = {}, lock) {
  dlg.innerHTML = html; dlg.oncancel = e => { if (lock) e.preventDefault(); };
  dlg.onclick = e => { const b = e.target.closest('[data-a]'); if (b) { const f = acts[b.dataset.a]; if (f && f(b) === false) return; dlg.close(); } else if (e.target === dlg && !lock) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close(); } };
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}

/* ---- なわばりの色 ---- */
const COL = [['#f4c93f', '黄色'], ['#ea6f55', '赤'], ['#86c5e8', '空色'], ['#8cc468', '緑'], ['#f7afc4', '桃色'], ['#b394dc', '紫'], ['#f59d3d', 'だいだい'], ['#45a698', '青緑'], ['#e3d3ae', '砂色'], ['#6e8fd6', '青'], ['#d3e36b', 'きみどり'], ['#b4b3c0', '灰色']];
const lab = h => { const x = parseInt(h.slice(1), 16), f = v => { v /= 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; }, r = f(x >> 16), g = f(x >> 8 & 255), b = f(x & 255), q = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, X = q((.4124 * r + .3576 * g + .1805 * b) / .95), Y = q(.2126 * r + .7152 * g + .0722 * b), Z = q((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
const LAB = COL.map(c => lab(c[0])), DIST = LAB.map(a => LAB.map(b => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])));
function paint(p) { // となり合うなわばりが、なるべく遠い色になるように配る
  const n = p.n, n4 = E.geo(n).n4, pairs = new Set(), R = rng(hash(p.reg.join()));
  p.reg.forEach((x, i) => n4[i].forEach(j => { if (p.reg[j] > x) pairs.add(x * 20 + p.reg[j]); }));
  const pr = [...pairs].map(k => [k / 20 | 0, k % 20]), cost = m => pr.reduce((s, [a, b]) => s + 1e6 / DIST[m[a]][m[b]] ** 3, 0);
  let m = COL.map((_, i) => i), c = cost(m);
  for (let i = 0; i < 1500; i++) { const a = R() * n | 0, b = R() * n | 0, q = m.slice(); [q[a], q[b]] = [q[b], q[a]]; const d = cost(q); if (d < c) { m = q; c = d; } }
  return m;
}

/* ---- 表紙 ---- */
function heroSVG() {
  const rays = Array.from({ length: 18 }, (_, i) => { const a = i * Math.PI / 9, b = a + Math.PI / 18, f = (t) => `${200 + 2400 * Math.cos(t)} ${235 + 2400 * Math.sin(t)}`; return `<path d="M200 235L${f(a)} ${f(b)}Z" fill="#f2b632"/>`; }).join('');
  const T = [['#f59d3d', -480, 306], ['#b394dc', -410, 288], ['#45a698', -340, 312], ['#ea6f55', -270, 292], ['#f4c93f', -200, 318], ['#86c5e8', -130, 300], ['#8cc468', -60, 322], ['#f7afc4', 10, 296], ['#b394dc', 300, 300], ['#f59d3d', 370, 320], ['#45a698', 440, 298], ['#86c5e8', 510, 316], ['#ea6f55', 580, 290], ['#8cc468', 650, 310], ['#f7afc4', 720, 294], ['#f4c93f', 790, 314]];
  const roofs = T.map(([c, x, y], i) => `<g stroke="#231f36" stroke-width="4" stroke-linejoin="round"><path d="M${x + 6} ${y + 34}H${x + 84}V440H${x + 6}Z" fill="#fff6df"/><path d="M${x - 6} ${y + 36}L${x + 14} ${y}H${x + 76}L${x + 96} ${y + 36}Z" fill="${c}"/><path d="M${x + 24} ${y + 54}h18v22h-18zM${x + 50} ${y + 54}h18v22h-18z" fill="${i % 2 ? '#f2b632' : '#86c5e8'}"/></g>`).join('');
  const sit = (i, x, y, z) => `<g transform="translate(${x} ${y}) scale(${z})">${catSVG(i)}</g>`;
  return `<svg viewBox="0 0 400 420" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><rect x="-2000" y="-600" width="4400" height="1020" fill="#d8392b"/>${rays}<circle cx="200" cy="250" r="128" fill="#fff6df" stroke="#231f36" stroke-width="4"/>
  ${roofs}${sit(2, -46, 276, .5)}${sit(0, 34, 251, .5)}${sit(10, 322, 253, .5)}${sit(15, 392, 274, .5)}${sit(4, -254, 245, .5)}${sit(13, 596, 243, .5)}
  <path d="M108 440Q104 330 148 300H252Q296 330 292 440Z" fill="#fffaf0" stroke="#231f36" stroke-width="5"/><path d="M232 300H252Q296 330 292 440H238Q262 360 232 300Z" fill="#ec8f3c" stroke="#231f36" stroke-width="4"/>
  <g transform="translate(108 126) scale(1.84)">${catSVG(5)}</g></svg>`;
}
const DOW = [5, 0, 1, 2, 3, 4, 5]; // 日曜はいちばんむずかしい
function daily(key = today()) {
  const [y, m, d] = key.split('-').map(Number), c = CH[DOW[new Date(y, m - 1, d).getDay()]], h = hash('neko' + key), pool = PUZZLES[c.id].free;
  return { pid: `d:${key}`, ch: c, p: E.turn(E.unpack(pool[h % pool.length]), (h >>> 12) % 8), title: `${m}月${d}日の町` };
}
function streak() { let n = 0; const d = new Date(); if (!D.day[today(d)]) d.setDate(d.getDate() - 1); while (D.day[today(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }
function load(pid) {
  const [k, a, b, t] = pid.split(':');
  if (k === 'd') return daily(a);
  const ch = chOf(a);
  if (k === 's') return { pid, ch, p: E.unpack(PUZZLES[a].stage[+b]), title: `${ch.name} ${+b + 1}` };
  return { pid, ch, p: E.turn(E.unpack(PUZZLES[a].free[+b]), +t), title: `${ch.name}・はてなし` };
}
// 途中の記録は、同じ問題のときだけ使う(問題を入れかえた版のあとに、ちがう盤へ重ねない)
const sigOf = p => hash(E.pack(p));
function checkCur() { const c = D.cur; if (!c) return; try { const q = load(c.pid); if (c.sig === undefined ? q.ch.id !== 'c6' : c.sig !== sigOf(q.p)) throw 0; } catch (e) { D.cur = null; save(); } }
function nextStage() { for (let i = 0; i < CH.length; i++) if (opened(i)) for (let j = 0; j < 15; j++) if (!D.st[CH[i].id + '-' + j]) return `s:${CH[i].id}:${j}`; return null; }

function home() {
  stop(); ground('#f2b632');
  const nx = D.cur ? D.cur.pid : nextStage(), dn = D.day[today()], total = CH.reduce((s, c) => s + cleared(c.id), 0), dex = dexList().length, sk = streak(), dy = daily();
  app.innerHTML = `<div class="hero">${heroSVG()}<h1>なわばりねこ</h1><p>1つのなわばりに、ねこは1匹</p></div>
  <div class="wrap"><div class="top">
    <button class="btn main" data-go="next">${nx ? (D.cur ? `つづきから(${load(nx).title})` : total ? `つぎの面へ(${load(nx).title})` : 'はじめる') : '全90面クリア! はてなしで遊ぶ'}</button>
    <button class="btn" data-go="day">${dn ? `きょうの町は クリア ${mmss(dn.t)}` : `きょうの町(${dy.ch.name})`}${sk ? `<span>${sk}日つづき</span>` : ''}</button>
  </div>
  <h2 class="sec">町をめぐる <small>${total} / 90面</small></h2>
  <div class="chs">${CH.map((c, i) => { const o = opened(i), n = cleared(c.id); return `<button class="ch ${o ? '' : 'lock'}" data-ch="${i}" style="--c:${c.c}"><span class="art">${o ? cat(i * 5 + 0) : ico('lock')}</span><span class="tx"><h3>${c.name}</h3><span class="n">${o ? `${c.size}。${c.d}` : `「${CH[i - 1].name}」を${OPEN}面クリアすると開く(いま${cleared(CH[i - 1].id)}面)`}</span>${o ? `<span class="bar" role="img" aria-label="${n}面クリア"><i style="width:${n / 15 * 100}%"></i></span>` : ''}</span></button>`; }).join('')}</div>
  <h2 class="sec">はてなし <small>どの町も、はじめから遊べる</small></h2>
  <div class="pick">${CH.map(c => `<button class="btn" data-free="${c.id}" style="--c:${c.c};--t:${c.t}">${c.name}<small>${D.free[c.id] ? D.free[c.id] + '問クリア' : c.size}</small></button>`).join('')}</div>
  <h2 class="sec">ねこ図鑑 <small>${dex} / 30匹。同じ町を${PER}面クリアするごとに1匹</small></h2>
  <div class="dex">${CATS.map((c, i) => dexCell(i)).join('')}</div>
  <div class="top" style="margin-top:28px"><button class="btn" data-go="how">遊び方</button><button class="btn" data-go="set">設定</button></div></div>`;
  scrollTo(0, 0);
}
const has = i => dexList().includes(i);
const dexCell = i => has(i) ? `<button data-cat="${i}" aria-label="${CATS[i].name}">${cat(i)}</button>` : `<button class="un" data-cat="${i}" aria-label="まだ会っていないねこ"><svg viewBox="0 -6 100 110"><path d="${catHeadPath}"/></svg></button>`;
function chapter(i) {
  stop(); const c = CH[i]; ground(c.c, i === 5); const n = cleared(c.id);
  app.innerHTML = `<div class="wrap"><div class="bar0"><button class="ib" data-go="home" aria-label="表紙へもどる">${ico('back')}</button><h2>${c.name}</h2><button class="ib" data-go="set" aria-label="設定">${ico('gear')}</button></div>
  <div class="note">${c.size}。${c.d}。</div>
  <div class="sts">${PUZZLES[c.id].stage.map((_, j) => { const r = D.st[c.id + '-' + j]; return `<button class="st" data-st="${c.id}:${j}" aria-label="${j + 1}面${r ? ' クリアずみ' : ''}"><b>${j + 1}</b><span class="paws">${[1, 2, 4].map(b => paw(r && r.p & b)).join('')}</span></button>`; }).join('')}</div>
  <h2 class="sec">この町のねこ <small>${n < 15 ? `あと${PER - n % PER}面で新しいねこ` : 'みんな友だち'}</small></h2><div class="dex" style="grid-template-columns:repeat(5,1fr)">${[0, 1, 2, 3, 4].map(j => dexCell(i * 5 + j)).join('')}</div></div>`;
  scrollTo(0, 0);
}
app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.go === 'home') home(); else if (d.go === 'how') how(); else if (d.go === 'set') settings();
  else if (d.go === 'next') { const nx = D.cur ? D.cur.pid : nextStage(); nx ? start(nx) : free('c6'); }
  else if (d.go === 'day') start('d:' + today());
  else if (d.ch) opened(+d.ch) ? chapter(+d.ch) : toast(`「${CH[d.ch - 1].name}」をあと${OPEN - cleared(CH[d.ch - 1].id)}面クリアすると開きます`);
  else if (d.st) start('s:' + d.st); else if (d.free) free(d.free);
  else if (d.cat) { const i = +d.cat; has(i) ? (meow(.8 + i % 7 * .1), sheet(`<h2>${CATS[i].name}</h2>${cat(i, 'big')}<p>${CATS[i].note}</p><div class="st2"><button class="btn main" data-a="x">とじる</button></div>`)) : toast(`${CH[i / 5 | 0].name}を${(i % 5 + 1) * PER}面クリアすると会えます`); }
  else if (d.t) TOOL[d.t]();
});
function free(id) {
  const pool = PUZZLES[id].free.length, seen = D.seen[id] || []; let k; for (let i = 0; i < 40; i++) { k = Math.random() * pool | 0; if (!seen.includes(k)) break; }
  D.seen[id] = [...seen, k].slice(-Math.floor(pool * .7)); start(`f:${id}:${k}:${Math.random() * 8 | 0}`);
}

/* ---- 遊び方と設定 ---- */
const mini = (reg, put, n = 3) => { const u = 96 / n; let s = ''; reg.forEach((c, i) => { s += `<rect x="${i % n * u}" y="${(i / n | 0) * u}" width="${u}" height="${u}" fill="${c}" stroke="#231f36" stroke-width="1"/>`; const x = i % n * u, y = (i / n | 0) * u; if (put[i] === 'x') s += `<path d="M${x + u * .34} ${y + u * .34}l${u * .32} ${u * .32}m0 ${-u * .32}l${-u * .32} ${u * .32}" stroke="#231f36" stroke-width="3" stroke-linecap="round"/>`; else if (typeof put[i] === 'number') s += `<g transform="translate(${x + u * .08} ${y + u * .08}) scale(${u * .0084})">${catSVG(put[i])}</g>`; else if (put[i]) s += clueArt(x, y, u, put[i].slice(1)); }); return `<svg viewBox="0 0 96 96" aria-hidden="true">${s}</svg>`; };
const clueArt = (x, y, u, t) => `<rect x="${x + u * .12}" y="${y + u * .12}" width="${u * .76}" height="${u * .76}" rx="${u * .14}" fill="#231f36"/><svg x="${x + u * .16}" y="${y + u * .3}" width="${u * .34}" height="${u * .4}" fill="#f2b632"><use href="#paw"/></svg><text x="${x + u * .67}" y="${y + u * .68}" font-size="${u * .5}" text-anchor="middle" fill="#fff6df" font-family="Dela,sans-serif">${t}</text>`;
const y = COL[0][0], r = COL[1][0], b = COL[2][0], g = COL[3][0];
const RULES = {
  base: () => [mini([y, y, b, y, r, b, r, r, b], [0, 'x', , 'x', , , , ,]), '同じ色のかたまりが、ひとつのなわばり。<b>ねこは1匹だけ</b>いる。'],
  line: () => [mini([y, y, b, y, r, b, r, r, b], [0, 'x', 'x', 'x', 'x', , 'x', ,]), '<b>縦と横の列にも1匹ずつ</b>。ねこ同士は、ななめでもとなり合わない。'],
  tap: () => [mini([y, y, b, y, r, b, r, r, b], ['x', 'x', 5, , , , , ,]), '<b>タップかなぞって✕</b>、いると思ったマスを<b>ダブルタップ(長押しでも)</b>。まちがえると、にぼしが1本へる。'],
  clue: () => [mini([g, g, g, b, b, b, y, y, y], ['x', 10, 'x', 'x', 'n2', 'x', 'x', 'x', 11]), '足あとの数字は、<b>まわり8マスにいるねこの数</b>。足あとのマスには、ねこはいない。'],
  fog: () => [mini([y, y, '#eceff3', b, '#eceff3', '#eceff3', b, b, '#eceff3'], [, , , , , , , ,]), '霧のマスは、どのなわばりかわからない。<b>となりのねこを見つけると晴れる</b>。霧の中にもねこはいる。'],
  two: () => [mini([y, y, y, y, b, b, b, b, r, r, b, b, r, r, r, r], [20, 'x', 23, 'x', 'x', 'x', 'x', 'x', , , , , , , , ,], 4), '行・列・なわばりに<b>2匹ずつ</b>。1匹見つけても、安心できない。となり合わないのは同じ。'],
};
const howRows = k => `<div class="how">${k.map(x => RULES[x]()).map(([a, t]) => `${a}<p>${t}</p>`).join('')}</div>`;
const how = f => sheet(`<h2>遊び方</h2>${howRows(['base', 'line', 'tap', 'clue', 'fog', 'two'])}<p style="margin-top:14px;font-size:15px">どの問題も、答えはひとつ。当てずっぽうなしで、考えれば必ず解けます。行きづまったら「ヒント」が、次の一手の理由を、1歩ずつ教えます。</p><div class="st2"><button class="btn main" data-a="ok">わかった</button></div>`, { ok: () => { f && f(); } });
const INTRO = { c1: ['路地裏', ['base', 'line', 'tap']], c2: null, c3: ['足あとが出る', ['clue']], c4: ['霧が出てきた', ['fog']], c5: ['2匹ずついる', ['two']], c6: ['全部まざる夜', ['clue', 'fog', 'two']] };
function settings() {
  const sw = (k, t, d) => `<button class="sw" role="switch" aria-checked="${D.opt[k]}" data-a="${k}"><span>${t}<small>${d}</small></span><i></i></button>`, fl = k => b => { D.opt[k] = !D.opt[k]; b.setAttribute('aria-checked', D.opt[k]); save(); if (k === 'snd' && D.opt.snd) SND.cat(); return false; };
  sheet(`<h2>設定</h2>${sw('auto', '✕を自動でつける', 'ねこを見つけたとき、いないとわかるマスに✕')}${sw('snd', '音', '鳴き声と効果音')}<div class="st2"><button class="btn" data-a="how">遊び方</button><button class="btn main" data-a="x">とじる</button></div>`, { auto: fl('auto'), snd: fl('snd'), how: () => { setTimeout(how, 0); } });
}

/* ---- あそぶ ---- */
let S = null, tick = 0;
function stop() { if (S) { keep(); clearInterval(tick); S = null; } }
function keep() { if (S && !S.done && S.lives > 0) { const { pid, v, bad, lives, hints, miss, time, fog, any } = S; if (any) D.cur = { pid, sig: sigOf(S.p), v: v.join(''), bad: [...bad], lives, hints, miss, time, fog: [...fog], t: S.t && S.t.join('') }; } save(); }
function start(pid, fresh) {
  stop(); let q; try { q = load(pid); } catch (e) { D.cur = null; save(); return home(); }
  const c = !fresh && D.cur && D.cur.pid === pid ? D.cur : null, p = q.p, N = p.n * p.n;
  S = { ...q, n: p.n, v: c ? [...c.v].map(Number) : new Array(N).fill(0), bad: new Set(c ? c.bad : []), lives: c ? c.lives : q.ch.lives, hints: c ? c.hints : 0, miss: c ? c.miss : 0, time: c ? c.time : 0, fog: new Set(c ? c.fog : p.fog), t: c && c.t ? [...c.t].map(Number) : null, hist: [], hint: null, any: !!c, keys: [], cur: -1 };
  S.sol = new Set(p.sol); S.cm = paint(p); S.coat = {};
  const R = rng(hash(pid)), own = dexList(), pool = [...new Set([...own, 0, 1, 2, 4, 6, 7, 10, 12, 14, 18, 20, 23, 24])].map(x => [R(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  p.sol.forEach((x, i) => S.coat[x] = pool[i % pool.length]);
  ground(q.ch.c, q.ch.id === 'c6');
  const kinds = Object.keys(p.clue).length, k = p.k;
  app.innerHTML = `<div class="play"><div class="ph"><button class="ib" data-t="back" aria-label="もどる">${ico('back')}</button><div class="t"><h2>${q.title}</h2><span id="clk"></span></div><button class="ib" data-t="set" aria-label="設定">${ico('gear')}</button></div>
  <div class="inf"><div class="c"><svg viewBox="0 -6 100 110">${catSVG(0)}</svg><span>あと</span><b id="left"></b><span>匹</span></div><div class="lv" id="lv"></div></div>
  <div class="rule"><span><i>${k}</i>各行・各列・各色に${k}匹</span><span><i>✕</i>となり・ななめは不可</span>${kinds ? '<span><i><svg><use href="#paw"/></svg></i>まわり8マスのねこの数</span>' : ''}${p.fog.length ? '<span><i>霧</i>そばのねこで晴れる</span>' : ''}</div>
  <svg id="bd" viewBox="0 0 ${p.n * 40} ${p.n * 40}" tabindex="0" role="application" aria-label="盤面。矢印で動き、スペースで✕、エンターでねこ"><g id="base"></g><g id="cells"></g><g id="over"></g><g id="cursor"></g></svg>
  <div class="msg" id="msg"></div>
  <div class="tools"><button class="tool" data-t="undo">${ico('undo')}もどす</button><button class="tool" data-t="try" id="bTry">${ico('try')}仮おき</button><button class="tool" data-t="hint">${ico('hint')}ヒント</button><button class="tool" data-t="redo">${ico('redo')}最初から</button></div></div>`;
  drawBase(); draw(true); wire(); scrollTo(0, 0);
  clearInterval(tick); let last = Date.now();
  tick = setInterval(() => { const n = Date.now(); if (S && !S.done && S.lives > 0 && !document.hidden && !dlg.open) S.time += Math.min(2, (n - last) / 1000); last = n; const c = $('#clk'); if (c && S) c.textContent = mmss(S.time); }, 500); $('#clk').textContent = mmss(S.time);
  const intro = INTRO[q.ch.id]; if (intro && !D.seen['i' + q.ch.id]) { D.seen['i' + q.ch.id] = 1; save(); sheet(`<h2>${intro[0]}</h2>${howRows(intro[1])}<div class="st2"><button class="btn main" data-a="x">はじめる</button></div>`); }
}
function drawBase(lift) {
  const { p, n, fog } = S, U = 40; let f = '', thin = '', thick = '', fg = '';
  for (let i = 0; i < n * n; i++) {
    const r = i / n | 0, c = i % n, x = c * U, y = r * U, F = fog.has(i);
    f += `<rect x="${x}" y="${y}" width="40.5" height="40.5" fill="${F ? '#eceff3' : COL[S.cm[p.reg[i]]][0]}"/>`;
    if (F) fg += `<path d="M${x + 7} ${y + 15}q6 -7 13 0t13 0M${x + 7} ${y + 27}q6 -7 13 0t13 0" />`;
    for (const [j, d] of [[c < n - 1 ? i + 1 : -1, `M${x + U} ${y}V${y + U}`], [r < n - 1 ? i + n : -1, `M${x} ${y + U}H${x + U}`]]) if (j >= 0) (!F && !fog.has(j) && p.reg[i] !== p.reg[j]) ? thick += d : thin += d;
  }
  let cl = ''; for (const c in p.clue) cl += clueArt(c % n * U, (c / n | 0) * U, U, p.clue[c]);
  $('#base').innerHTML = f + `<path d="${thin}" stroke="#231f36" stroke-opacity=".28" stroke-width="1"/><g fill="none" stroke="#b9c1cd" stroke-width="2.4" stroke-linecap="round">${fg}</g><path d="${thick}" stroke="#231f36" stroke-width="3.4" stroke-linecap="square"/>` + cl
    + (lift || []).map(i => `<rect class="fogout" x="${i % n * U}" y="${(i / n | 0) * U}" width="40" height="40" fill="#eceff3"/>`).join('');
}
function draw(quiet) {
  const { n, v, t, p } = S, U = 40, H = S.hint, host = $('#cells');
  if (!host.childNodes.length || S.keys.length !== n * n) { host.innerHTML = Array.from({ length: n * n }, (_, i) => `<g transform="translate(${i % n * U} ${(i / n | 0) * U})"></g>`).join(''); S.keys = new Array(n * n).fill(''); }
  for (let i = 0; i < n * n; i++) {
    const q = i in p.clue ? '' : v[i] === 1 ? 'c' : v[i] === 2 ? (S.bad.has(i) ? 'b' : 'x') : t && t[i] ? 't' + t[i] : S.over && S.sol.has(i) ? 'g' : '';
    if (S.keys[i] === q) continue; const had = S.keys[i]; S.keys[i] = q; const e = host.childNodes[i];
    const X = (c, w, o) => `<path d="M13 13 27 27M27 13 13 27" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
    e.innerHTML = q === 'c' ? `<g transform="translate(2.200 3) scale(.356)">${catSVG(S.coat[i], quiet ? '' : 'pop')}</g>` : q === 'g' ? `<g transform="translate(2.200 3) scale(.356)" opacity=".5">${catSVG(S.coat[i])}</g>`
      : q === 'x' ? X('#231f36', 3.2, .62) : q === 'b' ? `<rect x="3" y="3" width="34" height="34" rx="4" fill="#fff6df"/>` + X('#d8392b', 5.5, 1) : q === 't2' ? `<rect x="6" y="6" width="28" height="28" rx="4" fill="#fff" opacity=".6"/>` + X('#1f4fa3', 3.6, 1)
      : q === 't1' ? `<circle cx="20" cy="20" r="17" fill="#fff"/><g transform="translate(5 6) scale(.3)"><path d="${catHeadPath}" fill="#cfe0f7" stroke="#1f4fa3" stroke-width="8" stroke-dasharray="14 9"/></g><text x="20" y="28" font-size="15" text-anchor="middle" fill="#1f4fa3" font-family="Dela">?</text>` : '';
  }
  const bx = (i, a) => `<rect x="${i % n * U + 2}" y="${(i / n | 0) * U + 2}" width="36" height="36" rx="4" ${a}/>`; let o = '';
  if (H) { // ヒント中は、いま話しているところ以外を暗くする
    const T = H.steps[H.i], lit = new Set([...T.look, ...(T.x || []), ...(T.cat || [])]), xy = i => [i % n * U, (i / n | 0) * U];
    for (let i = 0; i < n * n; i++) if (!lit.has(i)) { const [x, y] = xy(i); o += `<rect x="${x}" y="${y}" width="40.4" height="40.4" fill="#231f36" opacity=".6"/>`; }
    for (const i of T.gx || []) if (!v[i] && lit.has(i)) { const [x, y] = xy(i); o += `<path d="M${x + 13} ${y + 13}l14 14m0 -14l-14 14" stroke="#1f4fa3" stroke-width="4" stroke-linecap="round"/>`; }
    if (T.frame && T.frame.length) { const F = new Set(T.frame); let e = ''; for (const i of F) { const [x, y] = xy(i), c = i % n; if (!F.has(i - n)) e += `M${x} ${y}h40`; if (!F.has(i + n)) e += `M${x} ${y + 40}h40`; if (!c || !F.has(i - 1)) e += `M${x} ${y}v40`; if (c === n - 1 || !F.has(i + 1)) e += `M${x + 40} ${y}v40`; } o += `<path d="${e}" stroke="#231f36" stroke-width="9" stroke-linecap="square"/><path d="${e}" stroke="#fff6df" stroke-width="5" stroke-linecap="square"/>`; }
    for (const i of T.x || []) o += bx(i, 'fill="none" stroke="#fff" stroke-width="9"') + bx(i, 'class="glow" fill="none" stroke="#d8392b" stroke-width="5"');
    for (const i of T.cat || []) o += bx(i, 'class="glow" fill="none" stroke="#fff" stroke-width="6"') + bx(i, 'fill="none" stroke="#231f36" stroke-width="2"');
    for (const i of T.gc || []) { const [x, y] = xy(i); o += `<circle cx="${x + 20}" cy="${y + 20}" r="17" fill="#fff"/><g transform="translate(${x + 5} ${y + 6}) scale(.3)"><path d="${catHeadPath}" fill="#cfe0f7" stroke="#1f4fa3" stroke-width="8"/></g>` + (i === T.gc[0] ? `<text x="${x + 20}" y="${y + 27}" font-size="16" text-anchor="middle" fill="#1f4fa3" font-family="Dela">?</text>` : ''); }
    for (const i in T.lab || {}) { const [x, y] = xy(+i); o += `<circle cx="${x + 20}" cy="${y + 20}" r="12" fill="#231f36" stroke="#fff6df" stroke-width="2"/><text x="${x + 20}" y="${y + 25.5}" font-size="15" fill="#fff6df" text-anchor="middle" font-family="Dela,sans-serif">${T.lab[i]}</text>`; }
  }
  $('#over').innerHTML = o;
  const left = p.sol.length - v.filter(x => x === 1).length; $('#left').textContent = left;
  $('#lv').innerHTML = Array.from({ length: S.ch.lives }, (_, i) => `<svg class="${i < S.lives ? '' : 'x'}"><use href="#nibo"/></svg>`).join(''); $('#lv').setAttribute('aria-label', `にぼし のこり${S.lives}本`); $('#lv').setAttribute('role', 'img');
  $('#bTry').classList.toggle('on', !!t); $('#bd').classList.toggle('try', !!t); message();
}
function message() {
  const m = $('#msg'), H = S.hint; let s = '';
  if (H) { const last = H.i === H.steps.length - 1; s = `<div class="hh0"><span>ヒント ${H.steps.length > 1 ? `${H.i + 1} / ${H.steps.length}` : ''}</span><button data-t="hx">とじる</button></div><div class="ht">${H.steps[H.i].t}</div><div class="row">${H.i ? '<button class="btn" data-t="hb">まえへ</button>' : ''}<button class="btn main" data-t="hn">${!last ? 'つぎへ' : H.fix ? '✕を消す' : H.cat && H.cat.length ? 'ねこを置く' : '✕を書く'}</button></div>`; }
  else if (S.t) s = `<div>仮おき中。まちがえても、にぼしはへりません</div><div class="row"><button class="btn" data-t="tx">消してもどる</button><button class="btn main" data-t="tk">これで決める</button></div>`;
  m.className = 'msg' + (s ? ' on' : ''); m.parentNode.classList.toggle('hh', !!H); m.innerHTML = s || (S.any ? '' : 'タップで✕、ダブルタップでねこ');
}
const snap = () => { S.hist.push([S.v.slice(), S.t && S.t.slice()]); if (S.hist.length > 300) S.hist.shift(); S.any = true; };
const eng = (v = S.v) => new E.State(S.p, v, S.fog);
function closure(s) { let d; const out = []; while ((d = E.basic(s)) && (d.why === 'touch' || d.why === 'full')) { d.x.forEach(c => { s.setX(c); out.push(c); }); } return out; }
const G = g => g.t === 'row' ? `上から${g.id + 1}行目` : g.t === 'col' ? `左から${g.id + 1}列目` : g.t === 'reg' ? `${COL[S.cm[g.id]][1]}のなわばり` : `足あとの${g.q}`;
function live() { return S && !S.done && S.lives > 0 && !S.hint; }
function mark(i, to) { // to: 2=✕ 0=消す
  if (i in S.p.clue || S.v[i] === 1 || S.bad.has(i)) return false;
  if (S.t) { if (S.v[i] === 2 || S.t[i] === to) return false; S.t[i] = to; } else { if (S.v[i] === to) return false; S.v[i] = to; }
  return true;
}
function clashText(i) { // もう見つけたねこと、はっきりぶつかるなら教える(にぼしはへらさない)
  const v = S.t ? S.v.map((x, j) => x || S.t[j]) : S.v, s = eng(v.map((x, j) => j === i ? 0 : x));
  if (s.g.n8[i].some(j => v[j] === 1)) return 'となりに、もうねこがいます';
  const g = s.of[i].find(g => s.need[g] <= 0); return g == null ? '' : s.gs[g].t === 'clue' ? '足あとの数をこえてしまいます' : G(s.gs[g]) + 'は、もういっぱいです';
}
function putCat(i) {
  if (i in S.p.clue) return toast('足あとのマスには、ねこはいません');
  if (S.v[i] === 1) return; if (S.bad.has(i)) return toast('ここにはいないと、もうわかっています');
  if (S.t) { if (S.t[i] === 1) { snap(); S.t[i] = 0; SND.un(); return draw(); } if (S.v[i] === 2) return toast('✕のマスです'); }
  const w = clashText(i); if (w) return toast(w);
  snap();
  if (S.t) { S.t[i] = 1; if (D.opt.auto) { const v = S.v.map((x, j) => x || S.t[j]), s = eng(v); closure(s).forEach(c => S.t[c] = 2); } tone(700, 760, .08, 'sine', .1); return draw(); }
  if (!S.sol.has(i)) {
    S.v[i] = 2; S.bad.add(i); S.lives--; S.miss++; SND.bad(); draw(); keep(); const b = $('#bd'); b.classList.remove('bad'); void b.getBoundingClientRect(); b.classList.add('bad');
    if (S.lives <= 0) { D.cur = null; save(); setTimeout(lose, 700); } else toast(`ここにはいなかった。にぼし、あと${S.lives}本`); return false;
  }
  S.v[i] = 1; SND.cat(); const lift = [i, ...E.geo(S.n).n8[i]].filter(j => S.fog.delete(j)); if (lift.length) { drawBase(lift); SND.fog(); }
  if (D.opt.auto) closure(eng()).forEach(c => S.v[c] = 2);
  if (S.v.filter(x => x === 1).length === S.p.sol.length) { S.done = true; draw(); return win(); }
  draw(); keep(); return true;
}
function wire() {
  const bd = $('#bd'); let down = null, tap = { i: -1, t: 0 }, hold = 0;
  const at = e => { const r = bd.getBoundingClientRect(), k = parseFloat(getComputedStyle(bd).borderLeftWidth), w = r.width - 2 * k, c = Math.floor((e.clientX - r.left - k) / w * S.n), y = Math.floor((e.clientY - r.top - k) / w * S.n); return c < 0 || y < 0 || c >= S.n || y >= S.n ? -1 : y * S.n + c; };
  bd.addEventListener('pointerdown', e => {
    if (e.button || down) return; if (S && S.hint) return; if (!live()) return; const i = at(e); if (i < 0) return; e.preventDefault(); bd.focus({ preventScroll: true }); $('#cursor').innerHTML = ''; try { bd.setPointerCapture(e.pointerId); } catch (x) { }
    down = { i, x: e.clientX, y: e.clientY, last: i, drag: false, id: e.pointerId };
    hold = setTimeout(() => { if (down && !down.drag && live()) { const k = down.i; down.dead = true; tap.i = -1; putCat(k); } }, 480);
  });
  bd.addEventListener('pointermove', e => {
    if (!down || down.dead || e.pointerId !== down.id || !live()) return; const i = at(e);
    if (!down.drag) { if (i === down.i || Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9) return; clearTimeout(hold); down.drag = true; const cur = (S.t && S.t[down.i]) || S.v[down.i]; down.to = cur === 2 && !S.bad.has(down.i) && !(S.t && S.v[down.i] === 2) ? 0 : 2; snap(); if (mark(down.i, down.to)) SND.x(); }
    if (i < 0) return; const n = S.n, a = down.last, dr = (i / n | 0) - (a / n | 0), dc = i % n - a % n, st = Math.max(Math.abs(dr), Math.abs(dc)); let hit = false;
    for (let k = 1; k <= st; k++) hit = mark(((a / n | 0) + Math.round(dr * k / st)) * n + a % n + Math.round(dc * k / st), down.to) || hit;
    down.last = i; if (hit) SND.x(); draw();
  });
  const up = e => {
    if (!down || (e.pointerId !== down.id)) return; clearTimeout(hold); const d = down; down = null; if (!S) return; if (d.dead) return; if (d.drag) return keep(); if (e.type === 'pointercancel' || !live()) return;
    const now = performance.now(), i = d.i;
    if (tap.i === i && now - tap.t < 300) { tap.i = -1; if (tap.did) { const h = S.hist.pop(); S.v = h[0]; S.t = h[1]; } putCat(i); return; }
    tap = { i, t: now, did: false }; if (i in S.p.clue || S.v[i] === 1) return; snap(); const cur = (S.t && S.t[i]) || S.v[i];
    if (S.t && S.t[i] === 1) S.t[i] = 0, tap.did = true; else tap.did = mark(i, cur === 2 ? 0 : 2);
    if (!tap.did) S.hist.pop(); else (cur ? SND.un : SND.x)(); draw(); keep();
  };
  bd.addEventListener('pointerup', up); bd.addEventListener('pointercancel', up); bd.addEventListener('contextmenu', e => e.preventDefault());
  bd.addEventListener('keydown', e => {
    if (!live()) return; const n = S.n, mv = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key]; let c = S.cur;
    if (mv) { e.preventDefault(); if (c < 0) c = 0; else if (!(Math.abs(mv) === 1 && (c % n + mv < 0 || c % n + mv >= n)) && c + mv >= 0 && c + mv < n * n) c += mv; S.cur = c; $('#cursor').innerHTML = `<rect x="${c % n * 40 + 2}" y="${(c / n | 0) * 40 + 2}" width="36" height="36" fill="none" stroke="#fff" stroke-width="5"/><rect x="${c % n * 40 + 2}" y="${(c / n | 0) * 40 + 2}" width="36" height="36" fill="none" stroke="#1f4fa3" stroke-width="3"/>`; }
    else if (c >= 0 && (e.key === ' ' || e.key === 'x')) { e.preventDefault(); snap(); if (mark(c, ((S.t && S.t[c]) || S.v[c]) === 2 ? 0 : 2)) SND.x(); draw(); keep(); }
    else if (c >= 0 && e.key === 'Enter') { e.preventDefault(); putCat(c); } else if (e.key === 'z') TOOL.undo();
  });
}

/* ---- ヒント ---- */
/* 1歩ずつ進む説明を作る。1歩 = { t: 文, look: 明るくするマス, frame: わくで囲むマス, lab: {マス: 記号}, gc/gx: 「もしも」のねこと✕, x/cat: 答え } */
const chip = r => `<b class="chip" style="background:${COL[S.cm[r]][0]}">${COL[S.cm[r]][1]}</b>`;
function lineName(ls) { // 「下の2行」「上から3・4行目」
  const row = ls[0].t === 'row', u = row ? '行' : '列', id = ls.map(l => l.id).sort((a, b) => a - b), m = id.length, tight = id[m - 1] - id[0] === m - 1, num = m === 1 ? '' : m;
  if (tight && id[0] === 0) return m === 1 ? `いちばん${row ? '上' : '左'}の${u}` : `${row ? '上' : '左'}の${num}${u}`;
  if (tight && id[m - 1] === S.n - 1) return m === 1 ? `いちばん${row ? '下' : '右'}の${u}` : `${row ? '下' : '右'}の${num}${u}`;
  return `${row ? '上' : '左'}から${id.map(x => x + 1).join('・')}${u}目`;
}
function findHint() {
  const wrong = S.v.findIndex((x, i) => x === 2 && S.sol.has(i));
  if (wrong >= 0) return { i: 0, fix: true, x: [wrong], steps: [{ t: 'その前に、まちがった✕がひとつあります。赤わくのマスの✕は消しましょう。ここにねこがいないとは、まだ言えません。', look: [wrong], x: [wrong] }] };
  let s = eng(); const easy = closure(s);
  if (easy.length) return { i: 0, free: true, x: easy, steps: [{ t: '見つけたねこの<b>となり</b>と、<b>同じ行・列・色</b>に、まだ✕のないマスがあります。ここは、すぐ✕にできます。', look: [...easy, ...S.v.map((x, i) => x === 1 ? i : -1).filter(i => i >= 0)], x: easy }] };
  const d = E.next(s, 6); if (!d) return null;
  const k = S.p.k, gs = (d.groups || []).map(i => s.gs[i]), ln = (d.lines || []).map(i => s.gs[i]), g = gs[0], x = d.x || [], cats = d.cat || [], op = q => q.cells.filter(c => !s.v[c]), all = a => [...new Set(a.flat())], sum = a => a.reduce((t, i) => t + s.need[i], 0);
  const done = w => s.need[w] < s.gs[w].q, u = ln.length ? (ln[0].t === 'row' ? '行' : '列') : '', box = q => q.t === 'reg' ? [] : q.t === 'clue' ? [q.id, ...q.cells] : q.cells;
  const nm = q => q.t === 'reg' ? chip(q.id) : q.t === 'clue' ? `足あとの「${q.q}」のまわり` : lineName([q]), steps = [], add = (t, o) => steps.push({ t, look: [], ...o });
  const many = (i, w = '') => `${done(i) ? 'あと' : ''}${s.need[i]}匹${w}`, X = '赤わくのマスは<b>✕</b>です。';
  const intro = (q, i) => q.t === 'clue' ? `足あとの「${q.q}」は、まわり8マスにねこが${q.q}匹いるしるし。${done(i) ? `見つけたねこを引くと、あと${s.need[i]}匹です。` : ''}` : `<b>${nm(q)}</b>を見てください。ここには、ねこが${many(i)}います。`;
  const W = d.why;
  if (W === 'only') {
    add(intro(g, d.groups[0]), { look: box(g).length ? box(g) : g.cells, frame: box(g) });
    add(`✕をのぞくと、ねこが入れるマスは<b>${cats.length === 1 ? 'ここひとつ' : `この${cats.length}つ`}</b>しかのこっていません。だから、${cats.length === 1 ? 'ここに' : '全部に'}ねこがいます。`, { look: cats, frame: box(g), cat: cats });
  } else if (W === 'setout' || W === 'setin') {
    const regs = gs.map(q => q.id), cs = regs.map(chip).join('と'), m = regs.length, nd = sum(d.lines), F = ln.flatMap(q => q.cells), ins = F.filter(c => !s.v[c]), name = lineName(ln), some = d.lines.some(done), fogX = x.some(c => S.fog.has(c));
    const cnt = `1${u}にねこは${k}匹なので、`, one = k === 1;
    if (W === 'setout') {
      add(`わくの中、<b>${name}</b>を見てください。${ln.length === 1 ? `ここには、ねこが${some ? 'あと' : ''}${nd}匹います。` : `${cnt}ここには${some ? 'あと' : '全部で'}<b>${nd}匹</b>います。`}`, { look: F, frame: F });
      add(m === 1 ? `✕をのぞくと、わくの中にのこっている色は${cs}<b>だけ</b>。だから、ここにいるのは${cs}のねこです。`
        : `✕をのぞくと、わくの中にある色は${cs}の<b>${m}色だけ</b>。${one ? `1色に1匹ずつだから、この${nd}匹は${cs}のねこで決まりです。` : `この${m}色の、まだ見つけていないねこも、ちょうど${nd}匹。だから、全員がわくの中にいます。`}`, { look: ins, frame: F });
      const out = all(x.map(c => [S.p.reg[c]])).map(chip).join('と');
      add(`${out}のねこは、わくの<b>中</b>にいるとわかりました。ということは、わくの<b>外</b>にある${out}のマスにはいません。${X}`, { look: [...ins, ...x], frame: F, x });
    } else {
      const mine = gs.flatMap(op);
      add(`${cs}を見てください。✕をのぞくと、のこっているマスは<b>全部</b>わくの中、<b>${name}</b>にあります。`, { look: mine, frame: F });
      add(m === 1 && one ? `だから${cs}のねこは、かならずわくの中にいます。そして1${u}にねこは1匹だけ。この${u}のねこは、${cs}のねこで決まりです。`
        : `だから${cs}のねこ${sum(d.groups)}匹は、全員わくの中にいます。わくの中に入れるねこは${ln.length === 1 ? '' : `、${cnt}`}${some ? 'あと' : ''}${nd}匹。これで<b>満員</b>です。`, { look: mine, frame: F });
      add(`わくの中に、ほかの色のねこが入る場所はもうありません。${X}${fogX ? `(${cs}は霧にふれていないので、霧のマスはほかの色です)` : ''}`, { look: [...mine, ...x], frame: F, x });
    }
  } else if (W === 'kill') {
    const cd = op(g), nd = s.need[d.groups[0]];
    const why = (a, c) => { if (s.g.n8s[a].has(c)) return 'となり'; const i = s.of[a].find(i => s.need[i] === 1 && s.of[c].includes(i)); return { row: '同じ行', col: '同じ列', reg: '同じ色', clue: '同じ足あとのまわり' }[s.gs[i].t]; };
    add(`${intro(g, d.groups[0])}入れるのは、明るい<b>${cd.length}マス</b>のどこかです。`, { look: [...cd, ...(g.t === 'clue' ? [g.id] : [])], frame: box(g) });
    if (nd === 1) {
      const star = x.map(c => [new Set(cd.map(a => why(a, c))).size, c]).sort((a, b) => a[0] - b[0])[0][1], R = new Map(); cd.forEach((a, i) => { const w = why(a, star); R.set(w, [...(R.get(w) || []), 'ABCDEFGHIJKL'[i]]); });
      const lab = Object.fromEntries(cd.map((a, i) => [a, 'ABCDEFGHIJKL'[i]])), nmS = x.length > 1 ? '★のマス' : '赤わくのマス'; if (x.length > 1) lab[star] = '★';
      const say = R.size === 1 ? `どのマスにねこがいても、${nmS}はそのねこと<b>${[...R.keys()][0]}</b>になります。` : `${nmS}は、${[...R].map(([w, l]) => `${l.join('か')}にねこがいたら<b>${w}</b>`).join('、')}になります。`;
      add(say + (x.length > 1 ? '' : `どの場合でもねこは置けません。${X}`), { look: [...cd, star], frame: box(g), lab, x: x.length > 1 ? [star] : x });
      if (x.length > 1) add(`だから★には、ねこを置けません。ほかの赤わくのマスも同じで、どの場合でも、となりか、同じ行・列・色になります。${X}`, { look: [...cd, ...x], frame: box(g), lab, x });
    } else add(`この${nd}匹の置き方を全部ためしても、かならずどちらかが赤わくのマスの<b>となり</b>か、<b>同じ行・列・色</b>に来ます。${X}`, { look: [...cd, ...x], frame: box(g), x });
  } else if (W === 'nofit' || W === 'allways') {
    const nd = s.need[d.groups[0]], cd = op(g), np = E.placements(s, d.groups[0], 24).length;
    add(`${intro(g, d.groups[0])}入れるのは、明るい<b>${cd.length}マス</b>のどこかです。`, { look: [...cd, ...(g.t === 'clue' ? [g.id] : [])], frame: box(g) });
    if (W === 'nofit') add(`もし赤わくのマスに1匹置くと、のこりのマスは、となりや、もう満員の列になってしまいます。${nd}匹そろえられないので、${X}`, { look: cd, frame: box(g), x });
    else add(`ねこ同士がとなり合わないように${nd}匹置く方法は、${np}通り。<b>どれにもこのマスが入ります</b>。だから、ここにねこがいます。`, { look: cd, frame: box(g), cat: cats });
  } else if (W === 'suppose') {
    const c = x[0], tr = []; const r = E.suppose(s, c, 60, tr), B = s.gs[r.bad], gc = [], gx = [];
    add('少し先まで考えます。<b>もし「?」のマスにねこがいたら</b>、どうなるでしょう。', { look: [c], gc: [c] });
    tr.forEach((q, i) => {
      const from = q.by >= 0 ? s.gs[q.by] : null; gc.push(q.cat);
      if (from) add(`すると${nm(from)}で入れるマスは、ここしかのこりません。ここにもねこがいることになります。`, { look: [...gc, ...from.cells], frame: box(from), gc: gc.slice(), gx: gx.slice(), lab: { [q.cat]: String(i) } });
      gx.push(...q.x); if (!from) add('となりと、同じ行・列・色のマスは、全部✕になります。', { look: [...gc, ...gx], gc: gc.slice(), gx: gx.slice() });
    });
    const left = B.cells.filter(j => !s.v[j] && !gx.includes(j) && !gc.includes(j)).length, lack = s.need[r.bad];
    add(`ところが、${nm(B)}には${s.v.some((v, j) => v === 1 && B.cells.includes(j)) ? 'あと' : ''}${lack}匹いるはずなのに、${left ? `これでは${lack}匹を置けません` : 'ねこの入れるマスがありません'}。おかしいですね。`, { look: [...gc, ...box(B), ...B.cells], frame: B.t === 'reg' ? B.cells : box(B), gc: gc.slice(), gx: gx.slice() });
    add('つまり、<b>はじめの「もし」がまちがい</b>。このマスにねこはいません。赤わくのマスは<b>✕</b>です。', { look: [c], x });
  }
  return { i: 0, steps, x, cat: cats, why: W };
}
const TOOL = {
  back() { const c = S.pid.startsWith('s:') ? CH.indexOf(S.ch) : -1; stop(); c >= 0 ? chapter(c) : home(); }, set: settings,
  undo() { if (!live()) return; const h = S.hist.pop(); if (!h) return toast('これ以上はもどせません'); const now = S.v; S.v = h[0].map((x, i) => now[i] === 1 || S.bad.has(i) ? now[i] : x === 1 ? 0 : x); S.t = S.t && h[1]; if (S.t) S.t = S.t.map((x, i) => S.v[i] ? 0 : x); SND.un(); draw(); keep(); },
  try() { if (!live()) return; if (S.t) return TOOL.tx(); snap(); S.hist = []; S.t = new Array(S.n * S.n).fill(0); draw(); },
  tx() { S.t = null; S.hist = []; draw(); keep(); },
  tk() { const t = S.t, cats = t.map((x, i) => x === 1 ? i : -1).filter(i => i >= 0); S.t = null; S.hist = []; if (!cats.length) { snap(); t.forEach((x, i) => { if (x === 2 && !S.v[i]) S.v[i] = 2; }); draw(); return keep(); } for (const i of cats) { if (!live()) return; if (S.v[i] === 1) continue; if (S.v[i] === 2 && !S.bad.has(i)) S.v[i] = 0; if (putCat(i) !== true) return; } },
  hint() { if (!live()) return; if (S.t) return toast('仮おきを終えてから使えます'); const h = findHint(); if (!h) return toast('ヒントが見つかりませんでした'); S.hint = h; S.any = true; SND.hint(); draw(); },
  hx() { S.hint = null; draw(); keep(); },
  hb() { const h = S.hint; if (h && h.i) { h.i--; draw(); } },
  hn() {
    const h = S.hint; if (!h) return; if (!h.free && !h.paid && (h.i || h.steps.length === 1)) { h.paid = true; S.hints++; }
    if (h.i < h.steps.length - 1) { h.i++; if (!h.paid) { h.paid = true; S.hints++; } draw(); return keep(); }
    S.hint = null; snap(); if (h.fix) S.v[h.x[0]] = 0; else if (h.cat && h.cat.length) { for (const c of h.cat) { if (S.done) break; if (S.v[c] !== 1) { S.v[c] = 0; putCat(c); } } return; } else { h.x.forEach(c => S.v[c] = 2); SND.x(); } draw(); keep();
  },
  redo() { if (S.done) return; const id = S.pid; if (!S.any) return; sheet(`<h2>最初から?</h2><p>つけた印は消えて、にぼしと時間ももとにもどります。</p><div class="st2"><button class="btn main" data-a="y">最初からやる</button><button class="btn" data-a="n">つづける</button></div>`, { y: () => { D.cur = null; S.any = false; start(id, true); } }); },
};
function lose() {
  if (!S) return; const id = S.pid, st = id.startsWith('s:'), ch = S.ch, left = S.p.sol.length - S.v.filter(x => x === 1).length;
  sheet(`<h2>にげられた</h2>${cat(12, 'big')}<p style="text-align:center">あと${left}匹。答えはひとつなので、同じ町にもう一度いどめます。</p><div class="st2"><button class="btn main" data-a="again">もう一度</button><button class="btn" data-a="see">答えを見る</button><button class="btn" data-a="out">${st ? ch.name + 'へもどる' : '表紙へもどる'}</button></div>`, {
    again: () => { S = null; start(id, true); }, out: () => { TOOL.back(); }, see: () => { S.over = true; S.fog.clear(); drawBase(); draw(true); $('#msg').className = 'msg on'; $('#msg').innerHTML = `<div>うすいねこが、かくれていた場所。</div><div class="row"><button class="btn main" data-t="re">もう一度</button></div>`; TOOL.re = () => { S = null; start(id, true); }; } }, true);
}
function win() {
  const q = S, id = q.pid, [k, a, b] = id.split(':'), bits = 1 | (q.miss ? 0 : 2) | (q.hints ? 0 : 4), t = Math.max(1, Math.round(q.time)); clearInterval(tick); D.cur = null; let best = 0, got = -1, now = [];
  if (k === 's') { const key = a + '-' + b, o = D.st[key], n0 = dexOf(a); best = o ? o.t : 0; D.st[key] = { p: (o ? o.p : 0) | bits, t: o ? Math.min(o.t, t) : t }; if (dexOf(a) > n0) got = CH.indexOf(q.ch) * 5 + dexOf(a) - 1; const i = CH.indexOf(q.ch); if (!o && cleared(a) === OPEN && CH[i + 1]) now.push(`「${CH[i + 1].name}」への道が開いた。`); }
  else if (k === 'd') { if (!D.day[a]) D.day[a] = { t, p: bits }; } else D.free[a] = (D.free[a] || 0) + 1;
  save(); SND.win(); document.querySelectorAll('#cells .pop,#cells g>g>g').forEach((e, i) => { e.classList.remove('pop'); e.style.animationDelay = i * .06 + 's'; e.classList.add('hop'); });
  const nx = k === 's' ? (+b < 14 ? `s:${a}:${+b + 1}` : nextStage()) : null, share = `なわばりねこ ${q.title}(${q.ch.name}・${q.n}×${q.n})\n${mmss(t)} ${bits & 2 ? 'ノーミス' : `ミス${q.miss}`} ${bits & 4 ? 'ヒントなし' : `ヒント${q.hints}`}`;
  setTimeout(() => {
    if (S !== q) return;
    sheet(`<h2>${got >= 0 ? `${CATS[got].name}と友だちになった` : '全員みつけた'}</h2>${got >= 0 ? cat(got, 'big') + `<p style="text-align:center">${CATS[got].note}</p>` : ''}<div class="time">${mmss(t)}</div><p style="text-align:center;font-size:14px;margin-bottom:12px">${best ? (t < best ? `自己ベスト更新(まえは${mmss(best)})` : `自己ベスト ${mmss(best)}`) : k === 'd' ? `${streak()}日つづき` : `${q.p.sol.length}匹、全部みつけました`}</p>
    <div class="res">${[['クリア', 1], [bits & 2 ? 'ノーミス' : `ミス ${q.miss}回`, 2], [bits & 4 ? 'ヒントなし' : `ヒント ${q.hints}回`, 4]].map(([s, m], i) => `<div class="${bits & m ? 'on' : ''}"><svg style="animation-delay:${.15 + i * .15}s"><use href="#paw"/></svg>${s}</div>`).join('')}</div>${now.length ? `<p style="text-align:center;margin-top:12px">${now.join('')}</p>` : ''}
    <div class="st2">${nx ? '<button class="btn main" data-a="nx">つぎの面へ</button>' : k === 'f' ? '<button class="btn main" data-a="fr">つぎの町へ</button>' : ''}${k === 'd' ? '<button class="btn main" data-a="cp">結果をコピー</button>' : ''}<button class="btn" data-a="out">もどる</button></div>`, {
      nx: () => start(nx), fr: () => free(a), out: () => TOOL.back(), cp: () => { (navigator.clipboard ? navigator.clipboard.writeText(share) : Promise.reject()).then(() => toast('コピーしました'), () => toast(share)); return false; } }, true);
  }, 1500);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); }); addEventListener('pagehide', keep);
if ('serviceWorker' in navigator && location.protocol === 'https:' && /github\.io$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => { });
window.__neko = { get S() { return S; }, get D() { return D; }, start, home, chapter, findHint, putCat, TOOL };
checkCur(); home();
}
