# ihatov マルシェ帳 — 設計の取り決め(全班共通)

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
  tests/run.mjs       node テスト一括実行: `node marche/tests/run.mjs`
  tests/*.test.mjs    各班のテスト
  tests/e2e.mjs       Playwright 390x844 (qa)
  docs/               ARCH / DECISIONS / PROGRESS / AUDIT / QA / GAS.md
```
純関数のモジュール(util, forecast, analytics, model の集計部分)は DOM を触らず、node でそのまま import できること。

## データ(db のストア名とフィールド)
すべて `id` を主キーに持つ素のオブジェクト。日時は ISO 文字列、日付は `YYYY-MM-DD`、金額は整数の円。

- `products`: `{id, name, category, price, cost, seasonMonths:[1..12] (空=通年), shelfDays (0=当日中に廃棄, null=日持ちする), leftoverValue: 'waste'|'next'|'discount', discountPrice?, status:'regular'|'seasonal'|'ended', color, emoji, order, setOf?:[{productId, qty}]}`
- `markets`: `{id, name, address, lat, lon, indoor:bool, openTime:'10:00', closeTime:'15:00', feeType:'fixed'|'percent'|'both', feeFixed, feePercent, audience, contact, memo, checklist:[string]}`
- `events` (出店): `{id, marketId, date, startTime, endTime, status:'planned'|'live'|'closed', applyDeadline?, feePaid:bool, weather:{code, label, tMax, tMin, precip, source:'forecast'|'archive'|'manual'}|null, crowd:1..5|null, customers:int|null, booth:string, memo, photos:[], cashStart, cashCounted, minutes:{prep, travel, sell, cleanup}, closedAt}`
- `lines` (出店×商品): `id = eventId + ':' + productId`, `{id, eventId, productId, planned, recommended, recReason, leftover (null=未入力), waste, soldOutAt (ISO|null), asks (欠品の声の回数), discount}`
- `sales` (1会計1商品1行): `{id, eventId, productId, qty, unitPrice, pay:'cash'|'cashless', ticket, at}` — ticket は同じ会計の行で共通
- `expenses`: `{id, eventId|null, date, category:'出店料'|'交通費'|'駐車場'|'資材'|'仕入れ'|'その他', amount, memo, receipt?(dataURL 縮小)}`
- `stock`: `{id, productId, qty, madeOn, bestBefore}`
- `settings`: id 固定 `'app'`: `{seasons:{spring:[3,4,5], summer:[6,7,8], autumn:[9,10,11], winter:[12,1,2]}, sheetUrl, shopName:'ihatov', serviceLevelCap:0.95, helperMode:false}`

## モジュールの約束(シグネチャ)
### util.js
`uid()`, `todayISO()`, `seasonOf(dateISO, seasons)` → `'spring'|'summer'|'autumn'|'winter'`, `SEASON_LABEL`, `weekdayOf(dateISO)` → 0..6, `WEEKDAY_LABEL`, `isHoliday(dateISO)` → 日本の祝日(振替休日含む, 2020–2035), `dayType(dateISO)` → `'weekday'|'saturday'|'sunday_holiday'`, `yen(n)` → `'1,234円'`, `minutesBetween('10:00','15:00')`, `hourOf(iso)`, `weatherLabel(code)` (WMO→'晴れ'|'くもり'|'雨'|'雪'|'霧'), `tempBand(tMax)` → `'〜10℃'|'10〜20℃'|'20〜25℃'|'25〜30℃'|'30℃〜'`

### db.js
```
await db.init({memory?:true})   // node では memory
db.all(store) → 配列(同期、キャッシュから)
db.get(store, id) → obj|undefined
await db.put(store, obj) → obj      // 変更通知
await db.del(store, id)
db.where(store, fn) → 配列
db.onChange(fn) → 解除関数
await db.exportAll() → {version:1, exportedAt, data:{store:[...]}}
await db.importAll(dump, {mode:'replace'|'merge'})
```
起動時に全ストアを読み込みメモリに持つ(数千件規模を想定)。書き込みは IndexedDB へ即時。

### model.js
```
createEvent({marketId, date}) → event (マルシェの時刻を引き継ぐ)
ensureLines(eventId, productIds)
setPlanned(eventId, productId, n, {recommended, recReason})
recordSale(eventId, productId, {qty=1, pay='cash', ticket}) → sale   // 残りが 0 になったら soldOutAt を記録
undoLastSale(eventId) → 取り消した sale|null
soldOf(eventId, productId) → 数
remainingOf(eventId, productId) → planned − sold(セット商品は中身も減らす)
addAsk(eventId, productId)
startEvent(eventId) / closeEvent(eventId, {leftovers:{productId:n}, waste:{...}, cashCounted, customers, crowd, memo})
eventSummary(eventId) → {sales, items, cost, fee, expenses, profit, hours, perHour, customers, perCustomer, cashExpected, soldOutCount, leftoverCount, wasteYen, byProduct:[{productId, planned, sold, leftover, waste, soldOutAt, asks, revenue, profit}]}
historyRows() → 締め済み出店×商品の平らな行(分析・推測の入力):
  {eventId, date, marketId, season, month, weekday, dayType, weatherLabel, tMax, precip, crowd, indoor, hours, productId, category, price, cost, planned, sold, leftover, waste, soldOutAt, asks, revenue, profit, salesTimes:[ISO...]}
```

### forecast.js (純関数)
```
trueDemand(row) → {demand, censored:bool, note}   // 売り切れなら売れる速さで閉場まで延長、時間帯の偏り補正、asks を下限に
recommend({product, market, event, rows, markets, weather?, settings}) →
  {qty, base, factors:[{label:'雨予報', mult:0.8}], target:0.7, confidence:'high'|'mid'|'low', reason:'前回 18 個完売(13:40)・雨予報 ×0.8 → 推奨 20 個', fromSimilar:bool}
recommendAll(eventId 相当の入力) → product ごとの配列
accuracy(rows) → 推奨と実需のずれ(商品ごと)
```
- 目標の充足率 = (売価−原価)/(売価−残存価値)、上限 settings.serviceLevelCap(0.95)。残存価値: waste=0, next=原価, discount=discountPrice。
- 基本数: 同じマルシェの実需を新しい回ほど重く(半減期 3 回)平均。同マルシェ 3 回未満なら似たマルシェ(屋内外・時間・客数)を会場規模で補正して混ぜる。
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
hour の集計は sales の時刻(salesTimes)から。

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
