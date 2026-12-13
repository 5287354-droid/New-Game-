// 監査第4回: 本物の戦闘(ゲームの戦闘・自動の手)で、トケイモリに 目安 Lv の3体(addMon で作るので わざは sim と同じ)を毎回作りなおして N 回
// 使い方: NODE_PATH=$(npm root -g) node tools/audit/audit4_boss_real.cjs [N] [tokeimori|kageboushi] [inky:19,koroishi:20,matchbo:18]
const { open, D } = require('./audit4_common.cjs');
const N = +(process.argv[2] || 6), BOSS = process.argv[3] || 'tokeimori', TEAM = (process.argv[4] || 'inky:19,koroishi:20,matchbo:18').split(',').map((s) => s.split(':'));
(async () => {
  const { b, page, errs } = await open('land');
  await D(page, async () => { const d = window.__debug; localStorage.clear(); d.game.R.setQuality('low'); d.auto(true, { speed: 8 }); await d.newGame('ミニ'); await d.waitIdle(); d.choices([2]); await d.talkTo('master'); d.skipTo('tower'); d.noEncounter(true); });
  let win = 0;
  for (let k = 0; k < N; k++) {
    const r = await D(page, async ({ BOSS, TEAM }) => {
      const d = window.__debug, s = d.state();
      const uids = TEAM.map(([sp, lv]) => { const before = new Set(Object.keys(s.monsters)); d.addMon(sp, +lv); return Object.keys(s.monsters).find((u) => !before.has(u)); });
      s.party = uids.concat(s.party.filter((u) => !uids.includes(u))).slice(0, 6);
      const sk = uids.map((u) => s.monsters[u].sp + ':' + s.monsters[u].skills.join('/'));
      const t = await Promise.race([d.battleWith(BOSS).then((x) => String(x && (x.result || x.outcome || x)) ), new Promise((res) => setTimeout(() => res('timeout'), 240000))]);
      await d.waitIdle(30000).catch(() => 0);
      return { t, sk, party: d.status().party.slice(0, 3) };
    }, { BOSS, TEAM });
    if (/win/.test(r.t)) win++;
    console.log(k, JSON.stringify(r));
  }
  console.log(`${BOSS} ${TEAM.map((x) => x.join(':')).join(',')} 勝ち ${win}/${N}`);
  console.log('エラー', JSON.stringify(errs.filter((e) => !/GPU stall|GL Driver/.test(e))));
  await b.close();
})();
