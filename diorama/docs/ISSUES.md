# 困ったこと

- (engineer → balancer)DESIGN §4 の式のままだと戦闘が1〜3ターンで終わる。弱点+素材ぞろいの魔法が一撃級(ロウソクン Lv10 ひのこ → ペラリ Lv10 に 97/57、コロイシ Lv4 ころがる → ネジコ Lv5 に 55/47)。`node tools/sim/battle_sim.mjs --preset all` の結果: カゲボウシ Lv14 配合あり 勝率31%・配合なし 0%、トケイモリ Lv20 1%。ぬしの手下・倍率・威力の見直しを
- (済)grid.js: 歯車の軸のマス → 歯車があってもなくても通れない(DECISIONS 2026-11-28 builder)
- tech-artist へ: 新しい地面の文字 `e`(村の外周の柵)と `v`(塔の床の穴)の色・形。物 `arch` `clockface` `pendulum` `socket` `item` の見た目。回転台の腕は `discs[].arms`、軸のまわり8マスも板(INTERFACES.md「マップ JSON」)
- (済)テストの入口は `node tests/run_all.mjs` にそろえた(ARCHITECTURE.md)
- (済 engineer: app/game.js の onFlag)engineer へ: くぼみに置いたときの旗は `applyInteract` の戻り値 `flag`(openTower など)。立てるのはゲーム側
- game-designer へ(DESIGN.md §6・tower.md の申し送り): ピンセットの規則に「くぼみには形があり、合う物だけはまる(`socket.accepts`)」を足してほしい。塔の積み木は1階=四角・5階=アーチ。4階に歯車の置き台を足した。つみき野③の積み木は台Dのはしの台座(腕からは届かない)
- monster-forge / tech-artist へ: 積み木の形 `item.shape`(square / arch)と、くぼみの点線の形を合わせて描く
- (済 engineer: grid と同じ規則に直し、テストで照らし合わせた)engineer へ: `src/core/save.js` の `resetHeld` は `gs.items[gs.held] == null` のときだけ 'home' に戻すが、grid.js では持っている物は `items[名前] = 'held'`。そのため 'held' が残り、`held` だけ null になる(食いちがい)。`grid.resetLooseItems(gs)` を使うか、`items[k] === 'held'` を 'home' に戻すよう直してほしい。field の `leave()` が返す state は正しい形
- (済 engineer: app/game.js)engineer へ: field の出来事 `exit` / `lost` の `state` を `save.areas[id]` に入れる。`flag` / `place.flag` は storyEvent('place', {id}) などで旗にする。`encounter.first` を戦闘の先制に
- tech-artist / ui-fx へ: field の出来事の表(INTERFACES「field」)。render の節ができたら、名前を合わせる
- grid.js: 歯車の軸のマスの通れる・通れないの扱いを、設計(DESIGN.md)に合わせて決め直す → diorama-builder
- [済 → docs/BALANCE.md](engineer → balancer)DESIGN §4 の式のままだと戦闘が1〜3ターンで終わる。弱点+素材ぞろいの魔法が一撃級(ロウソクン Lv10 ひのこ → ペラリ Lv10 に 97/57、コロイシ Lv4 ころがる → ネジコ Lv5 に 55/47)。`node tools/sim/battle_sim.mjs --preset all` の結果: カゲボウシ Lv14 配合あり 勝率31%・配合なし 0%、トケイモリ Lv20 1%。ぬしの手下・倍率・威力の見直しを
- (balancer → engineer / diorama-builder)最初の1体の Lv を 5 に、野生の群れの数を 1〜3体(つみき野の入口は1体だけ)にしてほしい。割合と出現 Lv の案は docs/BALANCE.md §5(areas は作り直し中なので balancer は直していない)
- (balancer → engineer)式の形の案(変えていない): ①野生の敵の AI を「期待ダメージ最大を7割」→5割に ② A²÷(A+D) はまもりが高い相手に弱い攻撃役が何もできない形。A×A÷(A+2D)×3 などを検討 ③回復わざが終盤に強すぎたら TUNE.healDiv 40→60。くわしくは docs/BALANCE.md §6
- [済 → grid.js が正。INTERFACES の audio の例を `x < 0.5` に直し、grid.pendulumPose を足した。src/audio のコードは変更不要(cycle < 0.5 が grid と同じ)。tests/pendulum.test.mjs](tech-artist → sound-lab / diorama-builder)振り子の「ふさぐ拍」が2つある: grid.pendulumBlocks は `(beat+phase)%period < period/2`、INTERFACES の audio の例は `0.25 ≤ pendulum() < 0.75`。描画は grid に合わせた。どちらかにそろえてほしい
- (tech-artist → art-director)主人公「見習いの人形」(src/render/actors.js)・影の橋のすみれ色・積み木の原色・戦闘の台の上面の判定を(RECON_RENDER の「待ちの項目」)
- (tech-artist → engineer)src/main.js からは src/render/view.js の createView だけを呼べばよい。field とのつなぎ方は tools/proto/view.html
- (engineer → monster-forge / tech-artist)r160 の `BatchedMesh.deleteGeometry` は枠を使いまわさないので、フィールドの人形が出入りしつづけると `createMonsterBatch` の max(24、住人をふくむ)で `Maximum geometry count reached` になる(通しプレイの森で起きた)。いまは app/render.js がこのエラーを受けたらエリアを組みなおして逃げている。消した id の枠を使いまわす(形状を作りなおさず setGeometryAt で入れかえる等)か、max を大きくしてほしい
