# 同接勇者 音の台帳(AUDIO)

素材の規約は ASSETS.md §5。魔王魂は商用可・表記任意(「音楽:魔王魂」)。禁止は作者詐称・単体再配布・AI でのアレンジや学習。1日のダウンロードは匿名で5曲まで。
注意: 曲名だけで選んだ(この環境では試聴できない)。人の耳で聴いて、合わなければ差し替える。差し替えは `js/audio.js` の `MAOU_TABLE` だけ。

## 選曲表(◎=取得済み。ページは https://maou.audio/<id>/ )

| 場面 | 魔王魂の候補(id) | 状態 | 予備(Ninja Adventure) |
|---|---|---|---|
| タイトル | `bgm_fantasy13` 新たな大地 / `game_theme01` テーマ01 | 未取得 | 38 - Intro(使用中) |
| オフの家・企画会議 | `bgm_acoustic27` いい日になあれ / `bgm_acoustic51` Calm down | 未取得 | 4 - Village(使用中)/ 27 - Chill |
| 配信オフの村 | `game_village01` 村01 | ◎ | 33 - Calm Village |
| 配信中フィールド | `game_field01` フィールド01 | ◎ | 31 - Sunny |
| 配信中 森(裏の森) | `game_dangeon01` ダンジョン01 | ◎ | 37 - Dark Forest |
| 戦闘 | `game_battle01` 戦闘曲01 | ◎ | 17 - Fight |
| ボス | `game_boss01` ボス01 | ◎ | 28 - Tension |
| 炎上中 | `bgm_neorock83` 厳戒態勢 / `game_battle27` 戦闘曲27 | 未取得 | 17 - Fight(フィルタで暗く) |
| 謝罪配信 | `game_orgel05` オルゴール05 / `bgm_piano40` 安らぎの思い | 未取得 | 27 - Chill |
| 精算 | `game_jingle05` ジングル05(34秒)/ `bgm_acoustic50` 至福の隙間 | 未取得 | 1 - Adventure Begin |
| エンディング | `bgm_piano39` 時の道を越えて | 未取得 | 10 - Dark Castle |
| 第2章 町・駅前 | `game_town01` 街01 / `game_town21` 街21 | 未取得 | 4 - Village |
| 第3章 洞窟 | `game_dangeon02` ダンジョン02 / `bgm_fantasy09` 闇に眠る場所 | 未取得 | 37 - Dark Forest |
| 第4章 砂漠・遺跡 | `bgm_orchestra16` ピラミッド / `bgm_ethnic15` 市場の裏 | 未取得 | 1 - Adventure Begin |
| 第5章 城 | `game_castle03` 城03 / `game_castle01` 城01 | 未取得 | 10 - Dark Castle |
| 第6章 サイバー街 | `bgm_cyber45` アジトへの道 / `bgm_cyber42` Start of Twilight | 未取得 | 31 - Sunny |
| 第7章 火山 | `bgm_neorock59` MAGMA・MAGMA / `game_dangeon10` | 未取得 | 17 - Fight |
| 第8章 乗り物・旅 | `game_vehicle01` 乗り物01 / `game_field08` | 未取得 | 31 - Sunny |
| 第9章 決戦前 | `bgm_fantasy12` 戦術的構想 / `bgm_orchestra12` 魔法大戦 | 未取得 | 28 - Tension |
| 第10章 ラスボス | `game_lastboss01` ラストボス01 / `game_lastboss04` | 未取得 | 10 - Dark Castle |
| ボス(中盤以降) | `game_boss03` ボス03 / `game_boss04` ボス04 | 未取得 | 28 - Tension |

ジングル候補(未取得): `game_jingle01`〜`10`(7〜34秒)。いまは Ninja Adventure の Jingles を使用。

## 未取得(翌日以降に 5 曲ずつ)
優先順: 1 炎上中 `bgm_neorock83` 2 謝罪 `game_orgel05` 3 精算 `bgm_acoustic50` 4 企画会議 `bgm_acoustic27` 5 タイトル `bgm_fantasy13`。そのあと第2章のぶん。
取得手順: 曲ページを開いたときの Cookie を持ったまま、サイト自身のダウンロード(`/api/download`)を1曲ずつ呼ぶ(ブラウザのボタンと同じ流れ。回数は正しく数えられる)。ogg を選ぶ。

## 実装(js/audio.js)
- WebAudio で再生。曲は `MUSIC` の名前を `MAOU_TABLE` で魔王魂に差し替える。ループは `loopStart/loopEnd` で先頭と末尾の無音を除く(ファイルは加工しない)。音量は曲ごとの `g` で平均 -14dB ほどに揃えた。
- 同じ曲の要求では頭に戻さない。`unlock()` は最初の1回だけ。Playwright で、十字キーとタップを連打しても再生経過が進み続けることを確認済み。
- 熱量で盛り上がり:魔王魂の曲は層に分かれていないので、`setHeat(0〜100)` でローパス(1.1kHz→17.6kHz)と音量(0.78→1.0)を変える。熱量は `window.__g.live.heat` を 0.4 秒ごとに読む(ui.js は触らない)。対象は配信中フィールド・森・戦闘。ボスは固定。
- 配信オフ(BGM が null)になると 0.12 秒でフェードアウト。別の曲への切り替えは 0.08 秒で消えて 0.25 秒で入る。
- 通知音:祈り銭の大口(gold)= Gold1 + PowerUp1 を高い速度で重ねる / 炎上(alert)= Alert + Fire を低い速度で重ねる / 配信開始(live)= Alert3 + PowerUp1。コイン・ヒット・移動は速度を ±5% ゆらす。効果音ラボは使っていない。効果音を自由に鳴らせる機能(サウンドテスト)は作らない。
- 試験用 `Sound.bgmPos()`:いまの曲名・再生経過・曲内の位置。

## 既知
- タイトルは、起動時に曲の指定を取りこぼすので、初回タップで `game.bgmKey()` から補う。
- 魔王魂の配布は mp3 / ogg / m4a / mid。ogg を使用(ループの継ぎ目が出にくい)。

## 2026-12-18 方針(ユーザー決定)
- 魔王魂の追加取得は保留。サイトのファイル取得が自動では拒否されるため。いま入っている魔王魂5曲(村・フィールド・森・戦闘・ボス)はそのまま使う
- それ以外の場面(タイトル、炎上中、謝罪配信、精算、第2章以降)は **Ninja Adventure の曲(CC0)で代用**する。全37曲から選んでよい
- 魔王魂に差し替えたくなったら、ユーザーがブラウザで ogg を落としてチャットに添付し、司令部が assets/maou/ に入れる
