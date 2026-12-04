# Ihatov 出店記録(旧 ihatov マルシェ帳) — 設計の取り決め(全班共通)

3.0 の仕様は docs/SPEC3.md。データ・API の 3.0 での変更は末尾の「3.0 のデータと API」にまとめた(画面班はそこを見る)。

仕様書: https://claude.ai/artifact/JiSXf9HW2BHok3ru5KHvHV (要点はこのファイルに写してある)

## 前提
- 主な利用者はオーナーの妻。スマホ(iPhone Safari / Android Chrome)でホーム画面に追加して使う。PC 不要。
- 配布: GitHub Pages で `https://5287354-droid.github.io/New-Game-/marche/` に置く(main 反映はオーナーの許可後)。相対パスだけを使う。
- ビルドなし。素の ES Modules + CSS。フレームワークなし。外部 CDN を使わない(オフラインで動くこと)。依存は `vendor/xlsx.full.min.js`(SheetJS 0.18.5, Apache-2.0)だけ。グローバル `XLSX`。
- このフォルダはゲーム(ミチクサ鉄道)とは無関係。ゲームの CLAUDE.md の画風ルールは適用しない。
- 日本語 UI。です・ます調にしない短い言葉(「売れた」「締める」)。数字は「1,234円」。

## ファイルと担当
```
marche/
  index.html          画面の土台 (ui)
  style.css           (ui)
  manifest.webmanifest, sw.js, icons/  PWA (ui)
  app/util.js         日付・季節・曜日・祝日・金額表示・uid (core)
  app/db.js           保存(IndexedDB/メモリ) (core)
  app/model.js        記録の操作と出店の集計 (core)
  app/io.js           CSV/JSON 書き出し、バックアップ復元、Excel/CSV 取り込み、Googleスプレッドシート送信 (core)
  app/weather.js      Open-Meteo で天気(実績・予報)と地名→緯度経度 (core)
  app/forecast.js     持参数の推奨 (純関数) (brain)
  app/analytics.js    分析の集計 (純関数) (brain)
  app/ui/*.js         画面 (ui)
  app/main.js         起動・ルーター (ui)
  tests/run.mjs       node テスト一括実行: `TZ=Asia/Tokyo node marche/tests/run.mjs`(TZ が違えば自分で日本時間に起動し直す)
  tests/*.test.mjs    各班のテスト
  tests/e2e.mjs       Playwright 390x844 (qa)
  docs/               ARCH / DECISIONS / PROGRESS / AUDIT / QA / GAS.md
```
純関数のモジュール(util, forecast, analytics, model の集計部分)は DOM を触らず、node でそのまま import できること。

## データ(db のストア名とフィールド)
すべて `id` を主キーに持つ素のオブジェクト。日時は ISO 文字列(保存は `toISOString()` の Z 付き。読むときは必ず `new Date(iso)` のローカル時刻。`util.hourOf/hhmmOf` を使う)、日付は `YYYY-MM-DD`、金額は整数の円。

- `products`: `{id, name, category, price, cost, seasonMonths:[1..12] (空=通年), shelfDays (0=当日中に廃棄, null=日持ちする), leftoverValue: 'waste'|'next'|'discount', discountPrice?, status:'regular'|'seasonal'|'ended', color, emoji, order, setOf?:[{productId, qty}], usualQty?:いつも持っていく数, sample?:true}`
- `markets`: `{id, name, address, lat, lon, indoor:bool, openTime:'10:00', closeTime:'15:00', feeType:'fixed'|'percent'|'both', feeFixed, feePercent, audience, contact, memo, checklist:[string]}`
- `events` (出店): `{id, marketId, date, startTime, endTime, status:'planned'|'live'|'closed', applyDeadline?, feePaid:bool, weather:{code, label, tMax, tMin, precip, source:'forecast'|'archive'|'manual'}|null, crowd:1..5|null, customers:int|null(締めで入れる・任意), registerTotal:int|null(レジの売上合計・締めで入れる・任意), booth:string, memo, photos:[], minutes:{prep, travel, sell, cleanup}, closedAt, fee?:締めた時点のマルシェ出店料(円), cancelled?:bool 中止(全商品の売れ 0。historyRows・学習から外れる), imported?:true, sample?:true}`
- `lines` (出店×商品): `id = eventId + ':' + productId`, `{id, eventId, productId, planned, recommended, recReason, leftover (null=未入力), waste, soldOutAt (ISO|null), asks (欠品の声の回数), discount, soldOutManual?:bool(売り切れ印を手で付けた。自動で外れない)}`
- `sales` (1会計1商品1行): `{id, eventId, productId, qty, unitPrice, unitCost, at, aggregate?:true, pay?, ticket?}`(unitCost が無い旧データは今の原価で補う)。新仕様の出店は締めで商品ごとに 1 件の **まとめ販売** `{id:'agg:'+lineId, aggregate:true, qty=持参−残り, at=売り切れ時刻 or 閉場時刻}` だけ。1 個ずつの記録(pay/ticket つき)は古い出店にだけ残り、集計はそのまま使う。取り込みの販売も aggregate:true+imported:true
- `expenses`: `{id, eventId|null, date, category:'出店料'|'交通費'|'駐車場'|'資材'|'仕入れ'|'その他', amount, memo, paidCash?:bool(現金で払った), receipt?(dataURL 縮小)}`
- `stock`: 3.0 で戻した。**商品ごと 1 行** `{id: productId, productId, qty, updatedAt}`(2.x の旧行は移行で合算)。詳しくは末尾の 3.0 の節
- `settings`: id 固定 `'app'`: `{seasons:{spring:[3,4,5], summer:[6,7,8], autumn:[9,10,11], winter:[12,1,2]}, sheetUrl, shopName:'ihatov', serviceLevelCap:0.95, helperMode:false}`(古い cashStartDefault は残っていても使わない)`
- `snapshots`(DB v2): `{id, at, label, counts, dump}` 復元・取り込み前の自動退避。最新 5 件。書き出しには含めない。

## モジュールの約束(シグネチャ)
### util.js
`uid()`, `todayISO()`, `seasonOf(dateISO, seasons)` → `'spring'|'summer'|'autumn'|'winter'`, `SEASON_LABEL`, `weekdayOf(dateISO)` → 0..6, `WEEKDAY_LABEL`, `isHoliday(dateISO)` → 日本の祝日(振替休日含む, 2020–2035), `dayType(dateISO)` → `'weekday'|'saturday'|'sunday_holiday'`, `yen(n)` → `'1,234円'`, `minutesBetween('10:00','15:00')`, `hourOf(iso)`, `weatherLabel(code)` (WMO→'晴れ'|'くもり'|'雨'|'雪'|'霧'), `tempBand(tMax)` → `'〜10℃'|'10〜20℃'|'20〜25℃'|'25〜30℃'|'30℃〜'`

### db.js
```
await db.init({memory?:true, backend?, indexedDB?, channel?})   // node のテストは {memory:true} を明示
db.status = {mode:'idb'|'memory', ok:bool, error:string|null, blocked:bool}   // idb が開けない時は ok:false(黙って memory に落ちない)。UI が全画面で警告
db.onError(fn(message, kind)) → 解除関数   // 書き込み失敗・接続切れ(onclose は再接続を試み、だめなら通知)。kind='blocked' は「ほかの画面が古い版で開いたまま」(エラーではなく待ち)
db.status.blocked   // true の間は init が待っている(reject しない)。開けたら false になり続行。旧版のタブは onversionchange で自分の接続を閉じる(再接続しない)
db.all(store) / db.get(store, id) / db.where(store, fn)    // 同期・キャッシュから
await db.put(store, obj) → obj   // 保存先に書けてからキャッシュを変える。失敗は reject(キャッシュはそのまま)
await db.del(store, id)
await db.batch([{store, put|del}])   // 1 トランザクション
db.onChange(fn({store,id})) → 解除関数   // 他タブの書き込み(BroadcastChannel 'marche-db')を受けたときもそのストアを読み直して発火
await db.exportAll() → {version:1, exportedAt, data}
await db.importAll(dump, {mode:'replace'|'merge'})   // replace は 1 トランザクション+直前に自動スナップショット
await db.snapshot(label) / db.listSnapshots() → [{id,at,label,counts}] 新しい順 / await db.restoreSnapshot(id)
db.setSampleMode(bool)   // true の間に put したレコードに sample:true が付く(サンプル投入用)
createDB() / createMemoryBackend()   // テスト用(2 タブの模擬など)
```
起動時に全ストアを読み込みメモリに持つ。DB_VERSION=3(2: snapshots、3: stockLog・people・visits・words を追加。既存データはそのまま)。

### model.js
```
createEvent({marketId, date}) → event (マルシェの時刻を引き継ぐ)
ensureLines(eventId, productIds) / setPlanned(eventId, productId, n, {recommended, recReason})
recordSale(...) / undoLastSale / extendPlanned   // 古い出店の互換のために残す。新しい画面は使わない
markSoldOut(eventId, productId, {at}) / unmarkSoldOut(eventId, productId)   // 当日「売り切れたら押す」。line.soldOutAt(+soldOutManual)を書く・消す
recordSale の旧説明: extra: 残り 0 でも planned を足して記録(持参 0 も)。unitCost を保存
undoLastSale(eventId) / soldOf / setSoldOf(eventId, productId) / addAsk
remainingOf(eventId, productId)   // セットは中身の残りから決まる(持参 0 でも売れる)。セットが売れた分は中身も減る
startEvent(eventId)  // 状態を live にするだけ(つり銭は扱わない)
closeEvent(eventId, {leftovers, waste, customers, registerTotal, crowd, memo, minutes:{prep,travel,sell,cleanup}, cancelled?, refreshWeather?})
   // 1 個ずつの販売が無い(or 取り込みでない)商品は、売れた数 = max(0, 持参 − 残り)(セットを使った分は中身から引く)で 1 件のまとめ販売を作る。
   // 残り未入力: 売り切れ印あり → 0、締め直しなら前回の残り、それ以外は持参のまま(売れ 0)。締め直しで古いまとめ販売は消して作り直す(単価・原価は最初の値を保つ)。
   // 1 個ずつの販売がある古い出店は従来どおり(残り = 持参 − 売れ)。event.fee を保存(すでに数値なら変えない)。lines.wasteUnitCost も保存。stock には入れない
   // minutes.travel の意味は「片道」。時給の分は prep + travel×2 + cleanup(sell は足さない。開場時間は hours)
await extendPlanned(eventId, productId, n=1) → line   // まとめ会計用。売れた数は足さず持参だけ +n(セットは中身の不足ぶんも)
await migrateV3() → {skipped, changed}   // 起動時に migrateV2 のあと 1 回。fee の無い取り込み出店に「今のマルシェ出店料」を書く。'v3'
closedEvent: closeEvent(id, {…, cancelled?:bool})  // 省略時は売れ数が全部 0 なら true
await migrateV2() → {skipped, changed}   // 起動時に 1 回。締め済み出店に fee・sales に unitCost・lines に wasteUnitCost。settings.migrations に 'v2'
await refreshPendingWeather() → 取り直した件数   // 締めて 3 日以上・archive でない出店を最大 10 件。起動時に ui が呼ぶ。失敗は黙って次回
lastMinutes(marketId) → {prep,travel,sell,cleanup}|null   lastPlanned(productId, marketId?) → 数|null
await refreshActualWeather(eventId) → weather|null   // archive の実績に取り直す。失敗なら予報のまま
await deleteEvent(eventId)   // lines/sales/expenses/stock(fromEvent) も消す
hasRealData() / await clearSample() → {removed, kept:[名前]}   // 本物の記録が使っている商品・会場(セットの中身も)は sample 印を外して残す
eventSummary(eventId) → {sales, items, cost, fee, feeConflict, expenses, profit, hours, perHour, customers(未入力は null), perCustomer, registerTotal(null可), registerDiff(レジ合計 − アプリの売上。未入力は null),
   soldOutCount, leftoverCount, wasteYen, byProduct:[...]}
   // 出店料: マルシェ側が 0 なら経費の「出店料」を数える。両方あれば経費側は数えず feeConflict:true。
   // 現金の照合(cashExpected など)・ticketCount は廃止。古い cashStart/cashCounted は残っていても読まない
historyRows() → 締め済み出店×商品の平らな行 {..., sold, setSold, soldIncludingSets, hasTimes, salesTimes, ...}  // 中身の行にセット消費分。salesTimes は aggregate を除く 1 個ずつの時刻。hasTimes = その時刻が 1 件以上
```
io.js: CSV は現金・支払・会計番号の列なし。出店に「レジ合計」「レジとの差」、販売明細に「記録(まとめ(締め)/1個ずつ)」。
io.js: `inspectBackup(text)` → {exportedAt, counts, current:{counts}, newerThanCurrent, olderThanCurrent}、`previewImport(rows, map)` → {events, newEvents, updatedEvents, blocked, salesYen, rows, warnings}、`applyImport` は直前に自動スナップショット・日×会場×商品で合算・アプリの出店には書かない・入れ直しは更新。

### forecast.js (純関数)
```
trueDemand(row) → {demand, censored:bool, note}   // 売り切れなら売れる速さで閉場まで延長、時間帯の偏り補正、asks を下限に
   // 時間帯プロファイル: その会場の時刻つき記録(1 個ずつの販売)があればそれ → 無ければ全会場の割合で作った全体 → それも無ければ一様。まとめ販売(aggregate)だけの出店でも、売り切れ時刻と開場・閉場から伸ばせる
recommend({product, market, event, rows, markets, weather?, settings, lastPlanned?}) →
  {qty, base, nHistory(その会場での記録回数), factors:[{label:'雨予報', mult:0.8}], target:0.7, confidence:'high'|'mid'|'low', reason:'前回 18 個完売(13:40)・雨予報 ×0.8 → 推奨 20 個', fromSimilar:bool}
recommendAll(eventId 相当の入力) → product ごとの配列
accuracy(rows) → 推奨と実需のずれ(商品ごと)
```
- 目標の充足率 = (売価−原価)/(売価−残存価値)、上限 settings.serviceLevelCap(0.95)。残存価値: waste=0, next=原価, discount=discountPrice。
- 履歴ゼロ: product.usualQty → lastPlanned(前回持参) → 同じ種類の平均 → 10。0 個は 1 回だけなら普通の記録として平均に入る。同じ会場で連続 2 回(持参>0・売れ 0)で推奨 0・理由「2回続けて売れず」・返り値に suggestZero:true(ui は計画に「0 個・持って行かない?」と残す)。
- 早い完売で実需が膨らむとき、推奨は前回持参×1.5(最低 +3)で頭打ち。factors に {cap:true, label:'前回持参 N 個の1.5倍以上は急なので控えめに'}、理由にも同じ一文。
- 基本数: 同じマルシェの実需を新しい回ほど重く(半減期 3 回)×日数の減衰(半減期 60 日。前年同時期±1 か月は 0.5 を下限に混ぜる)で平均。同マルシェ 3 回未満なら似たマルシェ(屋内外・時間・客数)を会場規模で補正して混ぜる。
- 倍率(天気・気温帯・曜日種別・季節・旬)は rows から学習し、件数が少ないほど 1.0 に縮める(n/(n+5) で縮小)。
- ばらつきは実需の残差から(少ないときは平均の 35%)。正規近似で目標分位を取る。整数に切り上げ。

### analytics.js (純関数)
```
DIMENSIONS = [{key:'season',label:'季節'},{key:'month'},{key:'market'},{key:'weekday'},{key:'dayType'},{key:'weather'},{key:'tempBand'},{key:'hour'},{key:'product'},{key:'category'},{key:'crowd'},{key:'year'}]
METRICS = revenue, items, profit, customers, perCustomer, perHour, soldOutRate, leftoverRate, wasteYen, events
aggregate(rows, {dim, metric, filter:{from,to,marketId,productId,category}, names}) → [{key, label, value, events, note:'参考値'(出店<3)}]
pivot(rows, {rowDim, colDim, metric}) → {rows, cols, cells}
topLists(rows) → {overPacked:[...3], short:[...3], best:[...]}   // 持って行きすぎ・足りなかった
monthCompare(rows, ym) → {thisMonth, lastYearSameMonth, ratio}
```
hour の集計は sales の時刻(salesTimes)から。`availableDimensions(rows)` は hasTimes の行が 1 件も無ければ hour を外した DIMENSIONS を返す。customers/perCustomer は客数入力のある出店だけで計算(結果に customerEvents、それが 3 未満なら note:'参考値')。

## 見た目(ui)
- マルシェらしい、あたたかく清潔な見た目。生成り色の地(#faf6ef)、墨色の文字、アクセントは深い緑(#2f6b4f)とテラコッタ(#c8643b)。ダークモード対応。
- 角丸 14px、影は最小限。数字は等幅数字(font-variant-numeric: tabular-nums)。
- 下にタブバー(ホーム / 出店 / 分析 / 商品・会場 / 設定)。
- 販売画面: 商品タイル 2〜3 列、一辺 96px 以上、タップで売れた(振動 navigator.vibrate(10))、タイルに残り個数、残り少ない(推奨の 15% 以下 or 2 個以下)で色が変わる、0 で「完売」。長押し or 下部の「直前を取り消す」。下部に合計・会計中カート(まとめ買い→「会計」で一括記録、またはタイル即記録モード)、お釣り計算。画面を消さない(Wake Lock API)。
- 屋外で読めるコントラスト(本文 4.5:1 以上)。

## 共通ルール
- main へ push しない。コミットは指揮官がする(各班はファイルを作るだけ)。
- 報告は 200 字以内の要約+成果物パス。
- 自分の担当外のファイルは書き換えない。必要なら報告に「〜が必要」と書く。

## 版の更新(S11)
`node marche/tools/bump_version.mjs` が FILES の全ファイルの内容から SHA-256 の短いハッシュを作り、sw.js の VERSION を `1.2.0+<hash8>` に書き換える。`--check` はずれていれば exit 1。tests/version.test.mjs が同じ確認をする。ファイルを直したらデプロイ前に実行(指揮官)。

## 締めの計算(2.0 監査第4回の修理で追加)
`model.planClose(eventId, input)` / `model.previewClose(eventId, input)` が、締め画面の表示と `closeEvent` の保存の両方で使う唯一の計算。商品ごとの売れた数・売上・廃棄・売り切れ印の扱いはここで決まる。締め画面で独自に計算しないこと。テストは tests/close.test.mjs。


## 3.0 のデータと API(2026-11-30。画面班が使う)
`model.js` は `import * as model` で使う(ui/api.js の `model`)。ことわりの無い関数は `await` が要る書き込み。

### 追加・変更したデータ
- `events` に: `eventName`(イベント名), `organizer`(主催者の文字列), `checks: {項目名: bool}`, `review: {scene, moments, good, improve, nextMemo}|null`, `stockOut` / `stockBack`(下記・内部用)。`customers` の表示名は「会計数」、`registerTotal` の表示名は「売上金額」(保存の名前は変えていない)。
- `lines` に: `target`(目標持ち込み数。計画段階=出店が planned の間の setPlanned の値。`planned` は「持ち込み数」としてそのまま使う), `madeDone: bool`, `madeQty`(製造完了)。
- `settings.checklistItems: [string]`(既定: テント, テーブル, 什器, レジ, 釣り銭, 包装資材, 値札・POP, 保冷バッグ)。`market.checklist` は移行で共通項目に合流(フィールドは残るが使わない)。
- `stock`: `{id: productId, productId, qty, updatedAt}`。`stockLog`: `{id, productId, delta, reason:'製造'|'販売の残り'|'廃棄'|'手直し'|'持ち出し', eventId|null, at}`(**'持ち出し' は仕様の 4 種に足した**: 出発時に持ち込み数を在庫から引く動き)。
- `people`: `{id, name, traits, memo, createdAt, favorite?}`。`visits`: `{id, personId, eventId|null, date, note}`。`words`: `{id, text, date, personId|null, personName, eventId|null, episode, favorite}`。

### 在庫の設計(二重に引かない)
- 在庫は 0 を下回らない(足りない分は引けないまま。作った記録が無くても出店はできる)。
- **持ち出し**: `startEvent` または `closeEvent` が `stockSyncOps` で「いまの planned」と「すでに在庫へ反映した数 `ev.stockOut[productId]`」の**差分だけ**を在庫に反映し、`stockOut` を更新する。よって「開始で引いて、締めでも引く」ことは起きず、開始後に planned を増減したぶんと締め直しの変更ぶんだけ動く。
- **売れ残りの戻し**: `closeEvent` だけが、`max(0, leftover − waste)` と `ev.stockBack[productId]` の差分を在庫に足す(締め直しは差分のみ。廃棄は戻さない。shelfDays=0 の商品は残り=廃棄なので戻らない。中止の回は持ち出しと戻しが相殺)。
- 3.0 より前に締めた出店は、移行(と、締め直しのときの保険)で `stockOut/stockBack` を「反映済み」として埋めるので、締め直しても在庫は動かない。
- 製造完了は `markMade/unmarkMade` が在庫に ±qty(stockLog '製造')。すでに完了のものに `markMade` し直すと数の差だけ直す。
- `deleteEvent` は、その出店で持ち出した分−戻した分を在庫に取り消し、stockLog の出店分を消し、visits/words の eventId を null にする(製造ぶんは残す)。
- 在庫の書き込みは `db.batch` で出店・行と同じトランザクション。

### 必要な製造数(productionPlan)の式
`needBy = max(0, その出店までの目標の累計 − 現在庫)` が SPEC3 の式。ただし製造完了は在庫に入る(stockLog '製造')ので、依頼文の「−すでに完了した製造」をもう一度引くと二重になる。そこで:
- `need`(その出店のために**あとから作る数**)= `needBy − 前の出店の needBy`(0 以上)。出店 1→2→3 の必要数を足すと全体の不足になり、重ならない。
- `madeBefore` は表示用(それより前の出店で完了した製造数。在庫に入っているので引かない)。
- 例: 在庫 4、目標 10/10/6 → needBy 6/16/22、need 6/10/6。1 回目を 6 個作って完了 → 在庫 10、1 回目の need 0、2・3 回目は 10/6 のまま。

### model.js 3.0 の API 一覧
```
// 出店
createEvent({marketId, date, eventName?, organizer?})   // organizer を省くと同じ会場の前回の主催者
organizers() → [string]            // 過去の主催者(多い順)   lastOrganizer(marketId) → string
lastNextMemo({marketId, organizer, excludeEventId?, before?}) → {eventId, date, eventName, organizer, memo}|null   // 会場+主催者 > 会場 > 主催者 の順で、新しいもの
saveReview(eventId, {scene, moments, good, improve, nextMemo})   // 全部空なら review=null
// 仕込み・在庫
productionPlan({today?}) → [{eventId, date, eventName, marketId, marketName, organizer, doneCount, total,
   items:[{productId, target, cumulative, stock, needBy, need, madeBefore, madeDone, madeQty}]}]   // 予定の出店(今日以降・締めていない)を日付順
nextProgress({today?}) → {eventId, done, total}|null     // ホームの「仕込みの進み」
markMade(eventId, productId, qty) / unmarkMade(eventId, productId)
stockOf(productId) → 数(同期)   setStock(productId, qty, reason='手直し'|'廃棄')   stockLogOf(productId?) → 新しい順
setPlanned(...)  // 出店が planned の間は target も同じ値になる
startEvent(eventId)  // 持ち出しを在庫から引く(一回分)
closeEvent(eventId, {leftovers, waste, accounts, salesAmount, crowd, memo, minutes, cancelled, ...})   // accounts/salesAmount は customers/registerTotal の別名(空文字で消せる。省けば変えない)
// 持ち物
checklistItems() → [string]   setChecklistItems([..])   addChecklistItem(name)   renameChecklistItem(from, to)(出店のチェックも引き継ぐ)
removeChecklistItem(name)   moveChecklistItem(name, -1|+1)   setCheck(eventId, item, bool)   checklistStatus(eventId) → {done, total, items:[{item, checked}]}
// お客様
addPerson({name, traits, memo, favorite}) / updatePerson(id, patch) / deletePerson(id)(来店も消える・ことばは残る) / peopleList()
addVisit({personId, eventId?, date?, note}) / updateVisit(id, patch) / deleteVisit(id)
personTimeline(personId) → 新しい順 [{kind:'visit'|'word', id, date, eventId, eventName, marketName, note, favorite?}]
// ことば
addWord({text, date?, personId?, personName?, eventId?, episode?, favorite?}) / updateWord(id, patch) / toggleFavoriteWord(id) / deleteWord(id) / wordsList({favoriteOnly?})
randomWord({preferFavorite=true, rng?, avoid?}) → word|null   // お気に入り 3 倍、直前に返したもの(2 件以上あれば)を避ける
// 集計
eventSummary(id) に追加: sellRate(販売数÷持ち込み数。持ち込み 0 は null), carried, soldCount, soldOutProducts[], leftoverProducts[](各 {productId, planned, sold, leftover, soldOutAt, sellRate}),
   accounts, salesAmount(入力があればそれ、無ければアプリの計算), salesSource:'input'|'calc'。sales(アプリの計算)・利益は従来のまま
historyRows() の行に追加: organizer, eventName, accounts, eventSalesAmount, eventSalesSource, sellRate(商品ごと)
migrateV4({force?}) → 3.0 の移行(起動時に migrateV2・V3 のあと 1 回: ui/api.js の migrateAfter に足す)。io.restoreFromText は復元後に自分で force 実行する
```
### analytics.js 3.0
`productReport(rows)` → [{productId, events, sold, planned, avgSold, soldOutCount, sellRate}](平均販売数の多い順)/ `monthlyReport(rows)` → [{month:'2026-11', events, revenue, accounts}](古い順。revenue は出店の売上金額=入力優先)/ `organizerReport(rows)` → [{organizer('' は主催者なし), events, revenue, avgRevenue, avgAccounts|null}](平均売上の多い順)/ `eventCompare(rows)` → [{eventId, date, eventName, organizer, marketId, revenue, accounts}](日付順)。`aggregate/pivot` に dim `organizer`、metric `sellRate`(販売数÷持ち込み数)を追加。
### io.js 3.0
CSV: 出店に イベント名・主催者・会計数(旧 客数)・売上金額・販売率(%)。新しく `tablePeople()`(お客様)・`tableWords()`(ことば)、`CSV_KINDS` に `people` / `words`、スプレッドシート送信にも入る。取り込みの列推測に `eventName` `organizer` `accounts` を追加(新しい出店に保存)。バックアップは version 1 のまま、新ストアも入る(古いバックアップは新ストアが無くても読める)。
### db.js 3.0
STORES に stockLog, people, visits, words。exportAll/importAll/スナップショットは全部含む。他タブの変更通知も新ストアに届く。


## 3.1 の変更(2026-12-02。画面班が使う。仕様は docs/SPEC31.md)
データは消さない。`stock` / `stockLog` は残すが、書かない・読まない(`stockOf` `setStock` `stockLogOf` は残してあるが画面は使わない)。`startEvent` / `closeEvent` / `markMade` / `deleteEvent` は在庫を動かさない。

### 仕込み
- `productionPlan({today?})` → `[{eventId, date, eventName, marketId, marketName, organizer, doneCount, total, items:[{productId, target, qty, need, madeDone, madeQty}]}]`。items は商品の order 順、1 商品 1 行。`qty` = 作る数(完了していれば作った数 `madeQty`、まだなら目標 `target`)。`need` は `qty` の古い呼び名。目標 0 の商品は出ない(完了済みは出る)。`cumulative/needBy/stock/madeBefore` は無くなった。
- `markMade(eventId, productId, qty?)` = 完了チェック(qty を省くと目標)。完了済みに数を渡し直すと作った数を直せる。`unmarkMade(eventId, productId)` = 外す。
- `nextProgress({today?})` → `{eventId, done, total}|null`(done = 完了チェックの数。「12 / 20 できた」)。

### 原価なし
- `eventSummary` の `profit = sales − fee − expenses`。`cost` は 0、`wasteYen` も 0。時給(`timeWage`/`perHour`)もこの利益から。`historyRows` の `cost` は 0、`profit` = revenue。分析の利益・時給も同じ。商品の `cost` フィールドは残るが使わない(取り込みの「原価」列は読むだけ)。
- `forecast.targetFill`: `leftoverValue === 'next'` なら 0.85、それ以外(捨てる・値引き)は 0.7(上限 `settings.serviceLevelCap` で頭打ち)。価格・原価は見ない。

### 振り返り
- 保存の形: `review = {scene, summary, improve, people:[personId], peopleNote}`。全部空なら `null`。
- `model.reviewOf(eventOrId)` → 新しい形で返す(無ければ null)。古い `moments/good/nextMemo` は `summary` の後ろに `(印象に残った出来事)…` `(よかったこと)…` `(次回へのメモ)…` と改行で足して返す(元のフィールドは保存し直すまで DB に残る)。**画面は `ev.review` を直接読まず `reviewOf` を使う**。`normalizeReview(review)` も公開。
- `saveReview(eventId, {scene, summary, improve, people?, peopleNote})`。`people` を渡すと(配列なら)`setEventPeople` も呼び、visits を合わせる。存在しない id は捨てる。
- `lastImprove({marketId, organizer, excludeEventId?, before?})` → `{eventId, date, eventName, organizer, memo, improve}|null`。同じ会場+主催者 > 会場 > 主催者、新しい順。改善点が無い出店は次回へのメモ(古い)を使う。`lastNextMemo` は残してある。

### 来てくれた知り合い
- `knownPeople()` → `[{id, name, count, last}]`(選ばれた回数の多い順、同数は last が新しい順。last は最後に来た日 'YYYY-MM-DD'、未選択なら '')。
- `setEventPeople(eventId, personIds, newNames) → [personId]`: 新しい名前は people に作る(同じ名前の人がいればその人を使う。空白は捨てる)。その出店の visits(eventId つき)を ids に合わせる(外したら消す、重複なし)。review があれば `review.people` も同期。何度呼んでも同じ。
- `eventPeople(eventId)` → `[{id, name}]`(visits から)。
- `historyRows` の行に `peopleCount`(その出店の人数)と `people: [{id, name}]`。`analytics.peopleReport(rows)` → `[{personId, name, count, last}]`(出店ごとに 1 回、回数の多い順)。
- `deleteEvent` はその出店の visits を消す(以前は eventId を null にしていた)。

### 移行
`model.migrateV5({force?})` — settings.migrations に `'v5'` を記録するだけ(何も消さない・書き換えない)。起動時に `migrateV4` のあと 1 回(ui/api.js の migrateAfter に足す)。`io.restoreFromText` は復元後に自分で実行する。


## 3.2 の変更(2026-12-04。画面班が使う。仕様は docs/SPEC32.md)
データは消さない・移行も不要(古い `expenses` `people` `visits` `review.people` `settings.seasons` `products.seasonMonths/leftoverValue/cost` はそのまま残るが、計算・画面では使わない)。

### 画面班向け API
- `model.setProductPhoto(pid, dataURL|null)` → 保存後の商品。`products.photo` に dataURL を持つ(画面で 192px 正方形の JPEG 0.8 に縮めてから渡す。30KB 前後)。`data:image/` で始まらない・長さ 120000 超・商品なしは日本語メッセージで throw(「写真のデータが正しくありません」「写真が大きすぎます(縮めてからもう一度)」「商品が見つかりません」)。null で外す(`photo: null`)。商品の他の保存(`db.put('products', …)`)は photo をそのまま通す。バックアップ・復元に含まれる。CSV(商品別・出店)には出ない。
- `model.reviewOf(ev|id)` → `{scene, summary, improve, peopleText, …}`。古い `review.people`(personId)+`peopleNote` は名前の文字(読点区切り+改行)にして `peopleText` に入る。元は保存し直すまで DB に残る。**画面は `peopleText` だけを使う。**
- `model.saveReview(eventId, {scene, summary, improve, peopleText})` → 保存形は `{scene, summary, improve, peopleText}`(全部空なら `review: null`)。`people` は受け取らない・visits も触らない。
- `analytics.peopleReport(rows)` → `[{personId:null, name, count, last}]`。`rows[].peopleText`(historyRows が付ける)を読点(、,，)・改行で分けた名前で、出店ごとに 1 回数える。
- `model.createEvent({marketId, date, eventName?, organizer?})` は緯度経度・連絡先を見ない。失敗は日本語で throw(「会場を選んでください」「選んだ会場が見つかりません。…」「日付を入れてください」)。画面は catch して必ず表示する。
- 経費: `eventSummary().expenses` は常に 0、`feeConflict` は常に false、`profit = salesAmount(入力優先)− fee`。時給(`timeWage/perHour`)も同じ利益から。`historyRows` の `eventCost` は出店料だけ。CSV の出店表から経費列、`CSV_KINDS` から `expenses` を外した(`tableExpenses/expensesCSV` は関数として残るが画面では使わない)。バックアップの `expenses` は残る。
- 季節: `analytics.DIMENSIONS` から `season` を外した。`forecast` の季節・旬の倍率はなし(月・曜日種別・天気・気温は従来どおり)。`recommend().factors` に「旬」「春」等は出ない。`settings.seasons`・`products.seasonMonths` は使わない。
- 余ったら: `forecast.targetFill(product, settings)` は全商品 0.75(`settings.serviceLevelCap` で頭打ち)。`leftoverValue` は読まない。
- 会場: `markets.lat/lon` は内部だけ(`refreshWeather` が使う。画面に出さない)。`markets.contact` は使わない(なくても保存できる)。
- `knownPeople / setEventPeople / eventPeople / addPerson…` は残してあるが、画面では使わない。
- テスト: `tests/v32.test.mjs`(上の全部)。
