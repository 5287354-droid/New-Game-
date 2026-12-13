# 引き継ぎ(2026-12-13 更新、総司令官より)

新しい Claude Code のセッションで続きをやるための資料です。**最初にこのファイルを全部読んでから**、`docs/PROGRESS.md`・最新の監査(`docs/AUDIT3.md` があればそれ、なければ `docs/AUDIT2.md`)・`docs/ARCHITECTURE.md`・`docs/INTERFACES.md` を読んでください。

## 1. いまの状態(ひとことで)

- 体験版はタイトルからエンディングまで通して遊べる。**水増しなしの通しプレイ**(仲間を足さない・負けたら育てて再挑戦)が合格、コンソールのエラー 0。node テスト 109 件・ソルバー全エリア合格。
- 監査: 第1回 4.0(致命2・重い8)→ 第2回 **7.2**(致命0・重い1・中9・軽5)。第2回の指摘はすべて直して統合ずみ。第3回の監査の結果で納品(8.5 以上・出荷を止める指摘なし)か、もう一回直すかが決まる。
- 納品の条件は `docs/SPEC_DEMO.md` 1-2。

## 2. ブランチ

| ブランチ | 中身 |
|---|---|
| `claude/optimistic-volta-gkcuiy` | **いまの作業ブランチ(正)**。main の前作のファイルはそのまま + `diorama/` を足した形。ここに push する |
| `claude/diorama-demo` | 古い統合ブランチ(2026-12-12 の途中まで)。オーナーの指示で、いまは push しない(スマホで遊べる raw.githack の URL はこのブランチを見ている) |
| `wt/*-p4` `wt/*-p5` | 各班の作業ブランチ。p4 はマージずみ。p5 は作業中のことがある(git log で確かめる) |

## 3. 進め方(このセッションでやった形)

- 総司令官は統合の worktree で作業し、班は `git worktree add -b wt/<班>-p<段階> /home/user/wt/<班> <コミット>` で作った専用の worktree で動かす。
- 班の定義は `diorama/.claude/agents/*.md`。auditor・balancer・ui-fx・sound-lab・engineer などはエージェントの型として使える。tech-artist・diorama-builder の型はないので、general-purpose に定義の本文を入れて動かす。
- 同時に動かす班は **2〜3 まで**(利用制限)。止まった班は、制限が明けたら SendMessage で「止まったところから続けて」。
- マージ: `git merge --no-ff wt/...` → `node tests/run_all.mjs` → `node tools/solver/solver.mjs` → `node tools/pwa/precache.mjs`(ファイルを足したら)。DECISIONS.md の衝突は両方残す。
- 作業ブランチへ: 作業ブランチの checkout で統合の worktree のブランチをマージ → push。
- 通しプレイ: 別の worktree を固定のコミットで作り、`python3 -m http.server 8131` を立ててから `node tests/e2e/playthrough.cjs --port 8131`(ほかの作業と同時だと 60〜75 分)。
- ヘッドレス(swiftshader)は 5fps 前後。描画のアニメは dt が 0.05 で頭打ちなので、スクショの前は 10〜20 秒待つ。`?nosw&q=low` が速い。

## 4. このセッションで分かったこと

- シミュレーター(`tools/sim/`)の「平均的な仲間」は塔でスカウトした魔物を含む。ふつうの遊び手(つみき野・森の魔物のまま)は `notower_report.mjs`、最初の1体のひとり戦いは `solo_report.mjs` で測る。
- 通しプレイでぬしに負けるのは、道中の野生戦の傷が原因だった → ぬし・ボスに話しかけると戦う前に全回復する作りにした。
- 戦闘中はギミックを描かない(描画の上限対策)。図鑑・配合・あずかりの間は裏の本編を間引く。

## 5. いま遊ぶには

`cd diorama && python3 -m http.server 8000` → `http://localhost:8000/index.html`。

## 6. 主な記録

`docs/DECISIONS.md`、`docs/ISSUES.md`、`docs/BALANCE.md`(§8 第2回・§9 第3回)、`docs/SOUND.md`、`docs/ART_BIBLE.md`、`docs/AUDIT*.md`、`docs/PROGRESS.md`。
