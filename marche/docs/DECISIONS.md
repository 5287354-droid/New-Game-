# 決めたこと

- 2026-11-29 仕様書(claude.ai/artifact/JiSXf9HW2BHok3ru5KHvHV)のとおり、スマホで動く PWA として作る。アプリ名は「ihatov マルシェ帳」。
- 2026-11-29 主な利用者は妻。配布は GitHub Pages の `/marche/`。ホーム画面に追加して使う。オーナーの許可があるまで main には反映しない。
- 2026-11-29 ビルドなし・素の ES Modules。外部 CDN は使わない。Excel 取り込みは SheetJS 0.18.5 を `vendor/` に同梱(Apache-2.0)。
- 2026-11-29 データは端末内(IndexedDB)が正。サーバーは持たない。バックアップは JSON 書き出し+任意で Googleスプレッドシートへの送信(妻の Google アカウントで Apps Script を1回設定、docs/GAS.md)。
- 2026-11-29 天気は Open-Meteo(無料・キー不要)。開発コンテナからは届かないため、テストでは fetch を差し替える。
- 2026-11-29 体制: 指揮官(設計の取り決め・統合・コミット) → 第1波 core(engineer)/brain(engineer)/ui(ui-fx) を並行 → 第2波 qa+auditor → 修正 → 納品。
