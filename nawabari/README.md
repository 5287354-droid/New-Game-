# なわばりねこ

色分けされた「なわばり」から、かくれたねこを推理で見つけるパズル。`index.html` を開くだけで動く。

- 行・列・なわばりに決まった数(1匹か2匹)ずつ。ねこ同士はななめでもとなり合わない
- 足あと = まわり8マスのねこの数。霧 = なわばりの色が見えない(そばのねこを見つけると晴れる)
- 6つの町 × 15面、日替わりの問題、「はてなし」(問題 × 8つの向き)、ねこ図鑑30匹

## 中身

- `js/engine.js` ルールと推理(solver)。ヒントもこれを使う
- `js/puzzles.js` 自動で作った問題(手で直さない)
- `js/cats.js` ねこの絵と図鑑 / `js/ui.js` 画面 / `sw.js` オフライン用(中身を変えたら `VERSION` を上げる)

## 道具

- `node tools/gen.js c1 80 11 <出力>/c1_11.txt` 問題を作る(種類は gen.js の `KIND`)→ `node tools/pack.js <出力>` で `puzzles.js` に
- `node tools/test.js [c1 …]` 全問の検査(答えがひとつ・推理だけで解ける・8つの向き全部)
- `node tools/e2e.js` 指の操作・保存・ヒントだけで90面・画面のはみ出し
- `python3 tools/fonts.py <DelaGothicOne.ttf> <ZenMaruGothic-Bold.ttf>` 文を変えたら、使う文字だけのフォントを作り直す(どちらも OFL)
- `node tools/icons.js` アイコン
