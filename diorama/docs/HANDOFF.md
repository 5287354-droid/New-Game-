# 引き継ぎ(2026-12-12、総司令官より)

新しい Claude Code のセッションで続きをやるための資料です。**最初にこのファイルを全部読んでから**、`docs/PROGRESS.md`・`docs/AUDIT.md`・`docs/ARCHITECTURE.md`・`docs/INTERFACES.md` を読んでください。

## 1. いまの状態(ひとことで)

- 体験版は**タイトルからエンディングまで通して遊べる**(統合ブランチで通しプレイの自動テスト合格・コンソールのエラー0、node テスト108件合格、ソルバー全エリア合格)。
- ただし**監査官の第1回は総合 4.0 / 10、致命2・重い8**(`docs/AUDIT.md`)。その直しを5班に出した途中で、利用制限で止まった。
- 仕様の納品条件(`docs/SPEC_DEMO.md` 1-2)は「監査 8.5 以上・出荷を止める指摘なし」。ここまでが残り。

## 2. ブランチ

| ブランチ | 中身 |
|---|---|
| `claude/diorama-demo` | **統合ブランチ(正)**。ここにマージしていく。main には push しない |
| `wt/engineer-p4` | 実装班の直し(途中・未レビュー)。C1・H4/H5 の呼ぶ側・H7・M1〜M3 |
| `wt/ui-p4` | UI班の直し(途中・未レビュー)。C2・H1・M3・M6・L1 |
| `wt/tech-p4` | 技術美術班の直し(途中・未レビュー)。新しいつなぎ目(viewer/作業台/エンディング/配合/ぬし)・H1・H3・M4・M5・M7・L2・L3 |
| `wt/balance-p4` | バランス解析班の直し(途中・未レビュー)。H2(序盤と森の強さ、出現の表) |

`wt/*-p4` は、各班が利用制限で止まった時点の作りかけを、総司令官が「途中:」というコミットにして push したもの。動く保証はない。**マージ前に必ず中身を確かめ、テストを流す**。

## 3. 監査第1回の直し: だれに何を出したか(すべて未完)

| 指摘 | 内容 | 担当 | 状態 |
|---|---|---|---|
| C1 致命 | 先頭が倒れたままトケイモリに挑むと TypeError で止まる(再現: `tools/audit/probe_bosscrash.cjs`) | engineer(原因)+ ui-fx(battle.js の守り) | 途中 |
| C2 致命 | スマホで ≡ をタップしてもメニューがすぐ閉じる(click が幕に落ちる。再現: `tools/audit/probe_menu2.cjs`) | ui-fx | 途中(input.js にガードを書く直前で停止) |
| H1 | 戦闘で味方の人形がコマンドの欄の下に隠れる | ui-fx(配置)+ tech-artist(カメラ) | 途中 |
| H2 | 序盤と森が強すぎる(ペラリ・インキーだとつみき野で勝率9%) | balancer(spawns も直してよい) | 途中 |
| H3 | ランプの笠・持ち上がった屋根がカメラの前をふさぐ | tech-artist | 途中 |
| H4 | タイトル・図鑑・配合の3Dの枠が空 | tech-artist(mountViewer)+ engineer(呼ぶ) | 途中 |
| H5 | 最初の3体・作業台・エンディングが「(かっこ書き)」の文字だけ | tech-artist(showStarters/showWorkbench/playEnding/playBreedAssembly)+ engineer | 途中 |
| H6 | ぬしがフィールドにいない(台座だけ) | tech-artist | 途中 |
| H7 | 通しプレイのテストが水増し(Lv30 を足す・負けても成功を返す) | engineer | 途中 |
| H8 | README がない | 総司令官 | **済**(`diorama/README.md`) |
| M1 画質の自動選択 / M2 屋根の音 / M3 説明とタップ | engineer・ui-fx | 途中 |
| M5 回転台の読みにくさ | builder(データ: **済**、統合ブランチ 153303d)+ tech-artist(見た目: 途中) | 半分済 |
| M4・M6・M7・M8・L1〜L3 | AUDIT.md のとおり | 各班 | 途中 |

描画と本体にまたがる新しい関数の形は、総司令官が `docs/INTERFACES.md` の末尾「監査第1回の直しのための新しいつなぎ目」に決めてある。

## 4. 続きの進め方(おすすめの順)

1. `wt/*-p4` の4本を1本ずつ見る。途中のコミットを土台に、その班の任務を最後まで終えさせる(新しいセッションでは前の班の会話は残っていないので、§5 の型で班を作り直し、「このブランチの途中から続けて」と渡す)。
2. 終わった順に統合ブランチへマージ → `node tests/run_all.mjs` → ソルバー → 通しプレイ(水増しなし)。
3. 監査官に第2回の監査(前回の AUDIT.md と比べる形で)。8.5 未満なら直して繰り返す。
4. 8.5 以上・致命なしになったら Phase 5: `docs/REPORT.md`(何を作ったか・数字・残った課題)を書き、`docs/PROGRESS.md` を更新して push。

## 5. 班の動かし方(このセッションで分かったこと)

- **ルートの `.claude/agents` は前作(ミチクサ鉄道)用**。この作品の12班の定義は `diorama/.claude/agents/*.md`。新しいセッションで読みこまれていなければ、その中身(本文と共通ルール)を general-purpose の班へのプロンプトの先頭に入れて動かす。
- **作業場所の自動作成(isolation: worktree)は許可されていなかった**。総司令官が `git worktree add -b wt/<班>-<段階> /home/claude/wt/<班> claude/diorama-demo` で手で作り、プロンプトに「あなた専用の worktree: …。この中だけで作業」と書いて渡した。ローカル配信のポートは班ごとに分ける(8101〜8108、監査は 8130)。
- **プロンプトの型**: 班の定義 → 作業場所(重要)→ 状況(読むファイル)→ 任務(番号つき)→「node tests/run_all.mjs 全部合格」「日本語でコミット、末尾に Co-Authored-By と Claude-Session の2行」「push しない」→「200字以内の要約・成果物のパス・コミットIDを報告」。
- **持ち場**(`docs/ARCHITECTURE.md`)をまたぐ直しはさせない。必要なら報告に書かせて、総司令官が担当の班に回す。班どうしの関数の形は `docs/INTERFACES.md`。
- **マージ**: 統合ブランチで `git merge --no-ff wt/...`。DECISIONS.md・ISSUES.md・INTERFACES.md は、両方が書き足すだけで衝突することが多い(衝突の印を消して両方残せばよい。INTERFACES の見出し「# 班どうしのつなぎ目」が重複したら1つに)。
- **利用制限**: 5班を同時に動かすと、5時間の上限に何度も当たった(週の上限にも1回)。**同時に動かす班は2〜3まで**がよい。止まった班は、制限が明けたら「止まったところから続けて」と送れば再開できる(同じセッションの中なら)。途中で止まった班の作業は安全確認を通っていないので、マージ前に中身を見る。
- **テストの入口**: `node tests/run_all.mjs`(node 22 では `node --test tests/` がフォルダを受けつけないため)。通しプレイは `python3 -m http.server <ポート>` を `diorama/` で立ててから `node tests/e2e/playthrough.cjs --port <ポート>`(約19分)。

## 6. いま遊ぶには

- スマホ・パソコンのブラウザで: `https://raw.githack.com/5287354-droid/New-Game-/claude/diorama-demo/diorama/index.html`(公開リポジトリのファイルを、そのまま配信してくれる外部サービス経由。統合ブランチに push すると、数分で反映される)
- 手元で: リポジトリを取ってきて `cd diorama && python3 -m http.server 8000`、`http://localhost:8000/index.html`。
- **今の統合ブランチの既知の問題**: スマホで ≡ が開かない(C2)、先頭が倒れたままトケイモリに挑むと止まる(C1)、序盤(とくにペラリ・インキーを選んだとき)と森が強すぎる(H2)、戦闘で味方が隠れる(H1)。パソコンでは Esc でメニューが開く。

## 7. 主な記録

`docs/DECISIONS.md`(決めたこと)、`docs/ISSUES.md`(困ったこと・班どうしの申し送り)、`docs/ART_BIBLE.md` 1.1・`ART_REVIEW.md`(画風と判定3回)、`docs/BALANCE.md`、`docs/SOLVER.md`、`docs/FORGE.md`、`docs/SOUND.md`、`docs/RECON*.md`、`docs/AUDIT.md`。
