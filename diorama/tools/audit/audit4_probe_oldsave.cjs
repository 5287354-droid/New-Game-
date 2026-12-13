// 監査第4回: R3-M1 の確かめ。前の版のわざの並びのペラリ(Lv8 は3つ、Lv11 は4つ埋まり)・インキー Lv5 を、続きから読んだときに追いつくか
// あわせて、横のメニューで行き先の行(.ui-menu__info)が画面に入るか
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit4_probe_oldsave.cjs
const { open, D, st } = require('./audit4_common.cjs');
(async () => {
  const { b, page, errs } = await open('land');
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([1]); await d.talkTo('master'); await d.waitIdle(); d.skipTo('tweezers'); d.auto(false); });
  const before = await D(page, () => { const d = window.__debug, s = d.state();
    const add = (sp, lv, skills) => { const ks = new Set(Object.keys(s.monsters)); d.addMon(sp, lv); const u = Object.keys(s.monsters).find((k) => !ks.has(k)); s.monsters[u].skills = skills; return u; };
    const a = add('perari', 8, ['tackle', 'papercut', 'papershield']);
    const c = add('perari', 11, ['tackle', 'papercut', 'papershield', 'heal']);
    const e = add('inky', 5, ['tackle', 'splash']);
    const s2 = JSON.parse(JSON.stringify(s));
    d.game.store.save(s2, 'manual'); d.game.store.save(s2, 'auto');
    return { a, c, e };
  });
  // 保存したものを読みこみなおす(続きから = loadSave)
  await page.reload(); await page.waitForFunction(() => window.__debug && window.__debug.ready, null, { timeout: 180000 });
  await D(page, async () => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.continueGame(); await d.waitIdle(); d.auto(false); }).catch((e) => console.log('続き', e.message.slice(0, 120)));
  await page.waitForTimeout(3000);
  const after = await D(page, (ids) => { const s = window.__debug.state(); return Object.fromEntries(Object.entries(ids).map(([k, u]) => [k, s.monsters[u] ? s.monsters[u].sp + ' Lv' + s.monsters[u].lv + ' ' + s.monsters[u].skills.join('/') : 'なし'])); }, before);
  console.log('読みこみ後', JSON.stringify(after));
  // Lv11 のペラリを 30 まで(gainXp)上げたら fold を覚えるか
  const lv30 = await D(page, async (u) => { const d = window.__debug, s = d.state(); d.setLv(u, 30); return s.monsters[u].skills.join('/'); }, before.c);
  console.log('Lv11 のペラリを setLv 30', lv30);
  // 横のメニューの行き先の行
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  const info = await page.evaluate(() => { const e = document.querySelector('.ui-menu__info'); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, text: e.innerText.replace(/\s+/g, ' ') }; });
  console.log('横のメニューの行き先', JSON.stringify(info));
  console.log('エラー', JSON.stringify(errs.filter((e) => !/GPU stall|GL Driver/.test(e))));
  await b.close();
})();
