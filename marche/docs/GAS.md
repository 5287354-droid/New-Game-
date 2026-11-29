# Google スプレッドシートに自動でまとめる設定(初心者向け)

マルシェ帳の記録を、自分の Google アカウントのスプレッドシートに送る設定です。最初に 1 回だけ設定します。
データは自分のスプレッドシートにだけ入ります(ほかの人には見えません)。

## 設定の手順

1. パソコンかスマホのブラウザで Google にログインし、<https://sheets.google.com> を開きます。
2. 「空白」を選んで新しいスプレッドシートを作ります。名前は「マルシェ帳」など好きな名前にします。
3. 上のメニューの「拡張機能」→「Apps Script」を開きます。
4. 最初から入っている文字(`function myFunction() {}`)をすべて消します。
5. 下の「貼りつけるスクリプト」を全部コピーして貼りつけます。
6. 上の保存ボタン(フロッピーのマーク)を押します。
7. 右上の「デプロイ」→「新しいデプロイ」を押します。
8. 「種類の選択」の歯車マーク→「ウェブアプリ」を選びます。
9. 「次のユーザーとして実行」は「自分」にします。
10. 「アクセスできるユーザー」は「全員」にします(アプリから送るために必要です。URL を知っている人だけが送れます)。
11. 「デプロイ」を押します。初回は「アクセスを承認」が出るので、自分のアカウントを選び、「詳細」→「(安全ではないページ)に移動」→「許可」を押します(自分で作ったスクリプトなので大丈夫です)。
12. 表示される「ウェブアプリ」の URL(`https://script.google.com/macros/s/…/exec`)をコピーします。
13. マルシェ帳の「設定」→「スプレッドシート」に、コピーした URL を貼りつけて保存します。
14. 「スプレッドシートに送る」を押します。数秒後にスプレッドシートを開くと、「出店」「商品別」「販売明細」「経費」「バックアップ」の 5 つのシートができています。

## 注意

- 送るたびに、5 つのシートの中身は新しいデータで**上書き**されます。シートの中で直接書き足した内容は消えます。計算や図を作りたいときは、別のシートを作ってそこから参照してください。
- スクリプトを書き換えたときは、「デプロイ」→「デプロイを管理」→鉛筆マーク→「バージョン:新バージョン」→「デプロイ」で更新します(URL は変わりません)。
- 送信の結果はアプリには表示されません(Google の仕組みのため)。届いたかどうかはスプレッドシートで確認してください。
- 「バックアップ」シートには全データの JSON が入っています(長いので、複数のセルに分けて保存されます)。

## 貼りつけるスクリプト

```javascript
// ihatov マルシェ帳 — スプレッドシート受け取り用
var TABLES = ['出店', '商品別', '販売明細', '経費'];

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    TABLES.forEach(function (name) {
      var rows = (data.tables && data.tables[name]) || [];
      writeSheet_(ss, name, rows);
    });

    // バックアップ: 長い JSON を 40000 文字ずつに分けて A 列に入れる
    var json = data.backup || '';
    var chunks = [['送信日時', data.sentAt || '']];
    for (var i = 0; i < json.length; i += 40000) {
      chunks.push([json.substring(i, i + 40000)]);
    }
    var width = 2;
    var padded = chunks.map(function (r) { return r.length < width ? r.concat(['']) : r; });
    writeSheet_(ss, 'バックアップ', padded);

    return ContentService.createTextOutput('ok');
  } catch (err) {
    return ContentService.createTextOutput('error: ' + err);
  }
}

function doGet() {
  return ContentService.createTextOutput('マルシェ帳の受け取り口です');
}

function writeSheet_(ss, name, rows) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clearContents();
  if (!rows.length) return;
  var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 1);
  var fixed = rows.map(function (r) {
    var c = r.slice();
    while (c.length < width) c.push('');
    return c;
  });
  sh.getRange(1, 1, fixed.length, width).setValues(fixed);
  if (name !== 'バックアップ') {
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, width).setFontWeight('bold');
  }
}
```
