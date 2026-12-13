// 戦闘の描画回数の確認(監査 R4-L5): ぬし戦・ボス戦を、台がせり上がる所から沈みきる所まで「毎フレーム」数え、最大を上限と比べる。
// 本物の戦闘(コマンドを待つ状態)で数え、最後はおまかせで勝たせて沈む所まで数える。画質は 高(いちばん重い)。
//   使い方: PORT=8150 NODE_PATH=$(npm root -g) node tools/audit/tech4_battle_perf.cjs [land|port|both] [LIMIT=115]
//   上限を超えたら終了コード 1。結果は1行ずつ JSON で出す
const { open, D } = require('./audit4_common.cjs');
const modes = (process.argv[2] || 'both') === 'both' ? ['land', 'port'] : [process.argv[2]];
const only = process.env.BOSS;
const LIMIT = +(process.argv[3] || process.env.LIMIT || 115);
const HARD = 150; // 仕様の上限
const CASES = [
  { boss: 'tokeimori', area: 'tower', at: [5, 12, 11], flags: ['tw_f2', 'tw_f3', 'tw_f4', 'tw_f5', 'tw_f6'] },
  { boss: 'kageboushi', area: 'forest', at: [0, 50, 15], flags: [] },
];
(async () => {
  let bad = 0;
  const rows = [];
  for (const mode of modes) {
    const { b, page, errs } = await open(mode);
    for (const c of CASES.filter((c) => !only || c.boss === only)) {
      await D(page, async (c) => {
        const d = window.__debug; localStorage.clear(); d.auto(true, { speed: 8 });
        await d.newGame('ミニ'); await d.waitIdle(); d.choices([0]); await d.talkTo('master');
        d.skipTo(c.area); d.noEncounter(true);
        for (const f of c.flags) d.setFlag(f);
        d.addMon('koroishi', 26); d.addMon('matchbo', 25);
        const s = d.state(); for (const u of s.party) d.setLv(u, 45); d.healAll();
        await d.goto(c.area, { at: c.at }); await d.waitIdle();
        d.game.R.setQuality('high');
        // 毎フレームの描画回数を記録(戦闘の台が出ている間)
        const v = d.game.R.view, R0 = v.R, f0 = R0.render;
        window.__bp = { max: 0, maxTri: 0, frames: 0, phases: {} };
        R0.render = function (...a) {
          const r = f0.apply(this, a);
          if (v.battle.active || d.game.battle) {
            const st = v.stats(), bp = window.__bp, ph = !d.game.battle ? 'after' : !d.game.battleUI ? 'rise' : d.game.battle.over ? 'end' : 'battle';
            bp.frames++; bp.max = Math.max(bp.max, st.total.calls); bp.maxTri = Math.max(bp.maxTri, st.total.triangles);
            bp.phases[ph] = Math.max(bp.phases[ph] || 0, st.total.calls);
          }
          return r;
        };
        window.__bpRestore = () => { R0.render = f0; };
        d.auto(false);
        d.battleWith(c.boss).catch(() => {});
      }, c);
      await page.waitForSelector('.ui-bt__cmd .ui-sel:not([disabled])', { timeout: 180000 });
      await page.waitForTimeout(6000);
      // 勝たせて、台が沈みきるまで
      await D(page, async () => { const d = window.__debug; d.auto(true, { speed: 8 }); await d.waitIdle(240000).catch(() => {}); });
      await page.waitForFunction(() => !window.__debug.game.R.view.battle.active, null, { timeout: 240000 }).catch(async () => console.log('まだ台がある', JSON.stringify(await D(page, () => ({ st: window.__debug.status(), bp: window.__bp })))));
      const r = await D(page, () => { window.__bpRestore(); return window.__bp; });
      const row = { mode, boss: c.boss, maxCalls: r.max, maxTriangles: r.maxTri, frames: r.frames, phases: r.phases, limit: LIMIT };
      rows.push(row); console.log(JSON.stringify(row));
      if (r.max > LIMIT || r.max > HARD || r.maxTri > 150000 || r.frames < 5) bad++;
    }
    const e = errs.filter((e) => !/GPU stall|工房なし/.test(e));
    if (e.length) { console.log('エラー', e.slice(0, 10)); bad++; }
    await b.close();
  }
  console.log(bad ? `NG: ${bad} 件が上限(${LIMIT})を超えた / 失敗` : `OK: 戦闘の描画は最大 ${Math.max(...rows.map((r) => r.maxCalls))} 回(上限の目安 ${LIMIT}、仕様 ${HARD})`);
  process.exit(bad ? 1 : 0);
})();
