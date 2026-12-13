// 技術美術 第4回: ぬし戦・ボス戦の見た目の前後(縦の6体の並び R4-L6 と、描画を減らしても見た目が変わらないか R4-L5)
//   使い方: PORT=8150 NODE_PATH=$(npm root -g) node tools/audit/tech4_shots.cjs before|after [land|port|both]
//   → docs/shots/tech4_{battle_tower|battle_forest}_{land|port}_{before|after}.png
const path = require('path');
const { open, D, SHOTS } = require('./audit4_common.cjs');
const tag = process.argv[2] || 'after';
const modes = (process.argv[3] || 'both') === 'both' ? ['port', 'land'] : [process.argv[3]];
const CASES = [
  { name: 'tower', boss: 'tokeimori', area: 'tower', at: [5, 12, 11], flags: ['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6'], party: [['inky', 26], ['koroishi', 26], ['matchbo', 25]] },
  { name: 'forest', boss: 'kageboushi', area: 'forest', at: [0, 50, 15], flags: [], party: [['nejiko', 14], ['koroishi', 13], ['matchbo', 13]] },
];
(async () => {
  for (const mode of modes) {
    for (const c of CASES.filter((c) => !process.env.ONLY || c.name === process.env.ONLY)) {
      const { b, page, errs } = await open(mode);   // 1枚ごとに開きなおす(戦闘を終わらせる待ちをしない)
      await D(page, async (c) => {
        const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
        await d.newGame('ミニ'); await d.waitIdle(); d.choices([2]); await d.talkTo('master');
        d.skipTo(c.area); d.noEncounter(true);
        for (const f of c.flags) d.setFlag(f);
        const s = d.state(); d.setLv(s.party[0], c.party[0][1]);
        for (const [sp, lv] of c.party.slice(1)) d.addMon(sp, lv);
        d.healAll();
        await d.goto(c.area, { at: c.at }); await d.waitIdle();
        d.game.R.setQuality('high');
        d.auto(false); d.battleWith(c.boss).catch(() => {});
      }, c);
      await page.waitForSelector('.ui-bt__cmd .ui-sel:not([disabled])', { timeout: 180000 });
      await page.waitForTimeout(15000);
      const f = path.join(SHOTS, `tech4_battle_${c.name}_${mode}_${tag}.png`);
      await page.screenshot({ path: f });
      const st = await D(page, () => window.__debug.game.R.view.stats());
      console.log('shot', path.basename(f), 'calls', st.total.calls, 'tri', st.total.triangles);
      const e = errs.filter((e) => !/GPU stall/.test(e));
      if (e.length) console.log('エラー', e.slice(0, 10));
      await b.close();
    }
  }
})();
