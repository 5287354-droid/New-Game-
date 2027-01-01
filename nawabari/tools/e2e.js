// 画面の通しテスト。 node tools/e2e.js   指の操作・保存・ヒントだけで全部の面が解けるか・はみ出し
const { chromium } = require('playwright'), path = require('path'), url = 'file://' + path.join(__dirname, '../index.html');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'ok' : 'NG', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (w, h, seen = true) => { const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(url); if (seen) await p.evaluate(() => { for (let i = 1; i < 7; i++) __neko.D.seen['ic' + i] = 1; }); return p; };
  const at = (p, i) => p.evaluate(i => { const r = document.querySelector('#bd').getBoundingClientRect(), n = __neko.S.n, w = (r.width - 8) / n; return [r.left + 4 + (i % n + .5) * w, r.top + 4 + ((i / n | 0) + .5) * w]; }, i);
  const st = (p, i) => p.evaluate(i => __neko.S.v[i], i), tap = async (p, i) => p.touchscreen.tap(...await at(p, i));
  const hands = async () => {
    let p = await open(390, 844, false); await p.click('[data-go=next]'); ok(await p.isVisible('dialog[open]'), 'はじめての説明が出る'); await p.click('[data-a=x]');
    const sol = await p.evaluate(() => __neko.S.p.sol), no = await p.evaluate(() => __neko.S.v.findIndex((x, i) => !__neko.S.sol.has(i)));
    await tap(p, no); ok(await st(p, no) === 2, 'タップで✕'); await p.waitForTimeout(350); await tap(p, no); ok(await st(p, no) === 0, 'もう一度で消える'); await p.waitForTimeout(350);
    await tap(p, sol[0]); await tap(p, sol[0]); ok(await st(p, sol[0]) === 1, 'ダブルタップでねこ');
    ok(await p.evaluate(() => __neko.S.v.filter(x => x === 2).length) >= 14, '✕が自動でつく');
    const free = await p.evaluate(() => __neko.S.v.map((x, i) => !x && !__neko.S.sol.has(i) ? i : -1).filter(i => i >= 0));
    await p.waitForTimeout(350); await tap(p, free[0]); await tap(p, free[0]); ok(await p.evaluate(() => __neko.S.lives) === 2, 'まちがえると、にぼしがへる');
    await tap(p, sol[0]); await tap(p, sol[0]); ok(await p.evaluate(() => __neko.S.lives) === 2 && await st(p, sol[0]) === 1, '見つけたねこは消えない');
    // なぞる
    const row = await p.evaluate(() => { const s = __neko.S, n = s.n; for (let r = 0; r < n; r++) for (let c = 0; c < n - 2; c++) { const a = [0, 1, 2].map(k => r * n + c + k); if (a.every(i => !s.v[i])) return a; } });
    const a = await at(p, row[0]), z = await at(p, row[2]); await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...z, { steps: 2 }); await p.mouse.up();
    ok((await Promise.all(row.map(i => st(p, i)))).every(x => x === 2), 'なぞって✕'); await p.click('[data-t=undo]'); ok((await Promise.all(row.map(i => st(p, i)))).every(x => x === 0), '1回でもどせる'); ok(await st(p, sol[0]) === 1, 'もどしても、ねこは残る');
    // 長押し
    const l = await at(p, sol[3]); await p.mouse.move(...l); await p.mouse.down(); await p.waitForTimeout(560); await p.mouse.up(); ok(await st(p, sol[3]) === 1, '長押しでもねこ');
    // 仮おき
    await p.click('[data-t=try]'); const f2 = await p.evaluate(() => __neko.S.v.findIndex((x, i) => !x && !__neko.S.sol.has(i))); await tap(p, f2); await tap(p, f2);
    ok(await p.evaluate(i => __neko.S.t[i] === 1 && __neko.S.lives === 2, f2), '仮おきでは、へらない'); await p.click('[data-t=tx]'); ok(await st(p, f2) === 0, '仮おきを消してもどる');
    // 保存
    const v = await p.evaluate(() => __neko.S.v.join('')); await p.reload(); ok((await p.textContent('[data-go=next]')).startsWith('つづきから'), 'つづきからが出る'); await p.click('[data-go=next]');
    ok(await p.evaluate(() => __neko.S.v.join('')) === v && await p.evaluate(() => __neko.S.lives) === 2, 'つづきがそのまま');
    // 負けて、やり直し
    for (let k = 0; k < 2; k++) { const i = await p.evaluate(() => __neko.S.v.findIndex((x, i) => !x && !__neko.S.sol.has(i))); await p.evaluate(i => __neko.putCat(i), i); } await p.waitForSelector('[data-a=see]'); await p.click('[data-a=see]'); await p.click('[data-t=re]');
    ok(await p.evaluate(() => __neko.S.lives === 3 && !__neko.S.v.includes(1)), '負けたら最初から');
    for (const i of sol) { await tap(p, i); await tap(p, i); } await p.waitForSelector('dialog[open] .res'); ok(await p.evaluate(() => __neko.D.st['c1-0'].p) === 7, 'ノーミス・ヒントなしの肉球3つ');
    { // 問題が入れかわったあとの古い「つづき」は使わない。クリア記録は残る
      const q = await open(390, 844), cur = { pid: 's:c2:3', v: '1' + '0'.repeat(99), bad: [], lives: 2, hints: 0, miss: 0, time: 9, fog: [] };
      await q.addInitScript(c => { localStorage.setItem('nawabari1', JSON.stringify({ st: { 'c1-0': { p: 7, t: 50 } }, cur: c })); }, cur); await q.reload();
      ok(await q.evaluate(() => !__neko.D.cur && !!__neko.D.st['c1-0']), '前の版のつづきは捨て、クリア記録は残す');
    }
    await p.click('[data-a=nx]'); ok(await p.evaluate(() => __neko.S.pid) === 's:c1:1', 'つぎの面へ');
  };
  // ヒントだけで解く(文に undefined がない、まちがったことを言わない)
  const hint = async ch => {
    const p = await open(390, 844), r = await p.evaluate(ch => {
      const out = [], T = __neko.TOOL; __neko.D.opt.snd = false; let steps = 0; const t0 = performance.now();
      PUZZLES[ch].stage.forEach((_, j) => {
        for (const auto of [true, false]) {
          __neko.D.opt.auto = auto; __neko.start(`s:${ch}:${j}`, true); const S = __neko.S; let k = 0;
          if (!auto) S.p.reg.forEach((_, i) => { if (!S.sol.has(i) && !(i in S.p.clue) && Math.random() < .3) S.v[i] = 2; }); // 途中のいろいろな状態から
          while (!S.done && k++ < 200) {
            T.hint(); const h = S.hint; if (!h) { out.push(j + ' ヒントなし'); break; }
            for (const q of h.steps) { const t = q.t.replace(/<[^>]+>/g, ''); if (/undefined|null|NaN|\[object/.test(q.t) || !q.look.length || t.length > 105) out.push(j + ' 文 ' + t); }
            const z = h.steps[h.steps.length - 1]; if (!((z.x || []).length + (z.cat || []).length)) out.push(j + ' 答えがない');
            if (!h.fix && ((h.x || []).some(i => S.sol.has(i)) || (h.cat || []).some(i => !S.sol.has(i)))) { out.push(j + ' うそ ' + z.t); break; }
            for (let w = h.steps.length; w--;) T.hn(); steps++;
          }
          if (!S.done || S.miss) out.push(j + ' 終わらない');
        }
      }); return { out, steps, ms: performance.now() - t0 };
    }, ch); ok(!r.out.length, `${ch}: 15面×2をヒントだけで解く(${r.steps}手、1手 ${(r.ms / r.steps).toFixed(0)}ms) ${r.out.slice(0, 4).join(' / ')}`);
  };
  const size = async (w, h) => {
    const p = await open(w, h), over = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); let m = await over() ? ['表紙'] : [];
    await p.evaluate(() => __neko.chapter(5)); if (await over()) m.push('章');
    for (const id of ['s:c1:0', 's:c5:14', 's:c6:14', 's:c6:13']) for (const md of [0, 1]) {
      await p.evaluate(([id, md]) => { __neko.start(id, true); if (md) { const T = __neko.TOOL, S = __neko.S; let best = null; const ln = h => Math.max(...h.steps.map(q => q.t.replace(/<[^>]+>/g, '').length)); for (let k = 0; k < 25; k++) { T.hint(); const h = S.hint; if (!h) break; if (!best || ln(h) > ln(best)) best = h; for (let w = h.steps.length; w--;) T.hn(); } S.done = false; best.i = best.steps.findIndex(q => q.t.replace(/<[^>]+>/g, '').length === ln(best)); if (!best.i) best.i = 0; S.hint = best; if (best.i) { best.i--; T.hn(); } else { best.steps.unshift(best.steps[0]); T.hn(); } } }, [id, md]);
      const q = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), b = r('#bd'), t = r('.tools'), g = r('#msg'), m = document.querySelector('#msg'); return { sq: Math.abs(b.width - b.height) < 2, in: b.left >= 0 && b.right <= innerWidth + 1, tools: t.bottom <= innerHeight + 1, lap: (t.height ? g.bottom <= t.top + 1 : g.bottom <= innerHeight + 1) && b.bottom <= g.top + 1, cut: m.scrollHeight <= m.clientHeight + 2, cell: Math.round(b.width / __neko.S.n) }; });
      for (const k in q) if (!q[k]) m.push(`${id}${md ? 'ヒント' : ''}:${k}`); if (await over()) m.push(id + ':横'); if (id === 's:c6:14' && !md) m.cell = q.cell;
    } ok(!m.length, `${w}×${h} はみ出しなし(いちばん細かい盤で1マス${m.cell}px) ${m.join(' ')}`);
  };
  await Promise.all([hands(), (async () => { for (const c of ['c1', 'c2', 'c3']) await hint(c); })(), (async () => { await hint('c4'); await hint('c5'); })(), (async () => { await hint('c6'); for (const s of [[320, 568], [360, 640], [375, 667], [390, 844], [393, 720], [412, 780], [390, 800], [768, 1024], [1280, 720]]) await size(...s); })()]);
  ok(!errs.length, 'エラーなし ' + errs.slice(0, 3).join(' / ')); await b.close(); console.log(bad ? 'NG ' + bad : '全部OK'); process.exit(bad ? 1 : 0);
})();
