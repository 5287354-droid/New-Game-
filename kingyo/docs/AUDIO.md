# 金魚夜行 音の台帳(AUDIO)

2026-12-26 時点。**外部の音声ファイルは 1 つも使っていない。** 効果音・環境音・曲はすべて、このリポジトリのコードが端末の上で作る(`js/audio/`)。曲も節もこのゲーム用に書いた。素材のクレジット表記は不要。音声ファイルの合計は 0 バイト(コード約 70KB)。

## 1. 録音の素材を使わなかった理由(規約の調べ)

| 入手先 | 規約の要点 | ゲーム組み込み / 公開リポジトリ | クレジット | 今回 |
|---|---|---|---|---|
| 効果音ラボ https://soundeffect-lab.info/agreement/ ・ https://soundeffect-lab.info/faq/ | 商用可。再配布禁止。改変は可だが改変物の配布は禁止。AI 学習に使うのは禁止。効果音を自由に鳴らせるアプリは再配布あつかい | 可 / 可(FAQ に「GitHub で公開する際、むき出しでも問題ない」) | 不要 | **取得していない**。robots.txt が ClaudeBot などの AI に mp3 の取得を断っているため。人がブラウザで落とすのは規約どおり |
| 魔王魂 https://maou.audio/rule/ | 商用可・改変可。作者詐称・単体再配布・AI でのアレンジや学習は禁止 | 組み込みは可。公開リポジトリに置くことは明記がなく、単体再配布にあたらないか不明 | 任意「音楽:魔王魂」 | **取得していない**(robots.txt が /dl/ /api/ の自動取得を断り、当日の回数も上限の表示) |
| DOVA-SYNDROME https://dova-s.jp/ | 未確認 | 不明 | 不明 | 使わない(移転先 opentracks.com がこの環境の通信許可にない) |
| Kenney https://kenney.nl/ | 未確認(サイトが 403) | 不明 | 不明 | 使わない |
| Ninja Adventure(`../dousetsu/assets/na`) | CC0 | 可 / 可 | 不要 | 使わない(ドット絵 RPG 向けの音で、縁日に合わない) |

## 2. 録音に差し替える(任意)

人がブラウザで落とした mp3 を `assets/audio/` に置き、`assets/audio/manifest.json` に書くと、合成の代わりに鳴る。

```json
{ "sfx": { "tear": ["tear1.mp3", "tear2.mp3"], "scoop": ["zaba1.mp3"] }, "loops": { "crowd": "crowd.mp3" } }
```

- `sfx` の名前は `js/audio/sfx.js`、`loops` は `crowd` `faraway` `insects` `rain` `breeze` `water_slow` `water_fast`
- 頭の無音と音量は再生するときに直す(ファイルは加工しない)。合計 6MB 以内
- 差し替える値打ちが大きい順: ざわめき、水(すくい上げ・ぽちゃん)、花火、虫、かえる
- 足したら、この台帳に 名前・入手元 URL・規約の要点・クレジット を書く
- **効果音ラボの素材を入れた場合は `proto/audio.html` を公開しない**(1 つずつ鳴らす画面は「効果音集」にあたるおそれがある)。いまは全部が自作なので問題ない

## 3. 使い方(画面班へ)

```js
import { createAudio } from './js/audio/audio.js';
const audio = createAudio({ base: './' });   // kingyo/ の場所
onFirstPointerDown(() => audio.unlock());
for (const e of game.drainEvents()) audio.handle(e);             // 出来事はこれだけで鳴る(EVENT_SOUNDS)
audio.water(s.poi.phase === 'water' ? s.poi.speed : 0);          // 毎フレーム
audio.beatAt();   // { track, bpm, beat, index, phase, nextTime, next } か null(時刻は AudioContext の秒)
audio.setMuted(b); audio.setVolume(0..1); audio.suspend(); audio.resume();
```

- ほかに `play(name,{pan,vol,rate,delay})` `music(sceneId)` `ambience(sceneId)` `overlay('moon'|null)` `setScene(id)` `duck(to,sec)`。タイトル画面は `setScene('title')`
- 最初の `scene_change` は `createGame` で出る。最初の `drainEvents` を捨てずに `handle` に渡す
- ボタン音は `play('ui_tap')` `play('ui_ok')`
- 結果画面は `night_end` で切り替わる。次の夜は `scene_change` で戻る

## 4. 曲

| 曲 id | 使う所 | 速さ / 長さ |
|---|---|---|
| ennichi | 宵の口〜蓮の池 | 86 BPM / 45 秒 |
| mizukagami | 水鏡(都節) | 63 / 46 秒 |
| hanabi | 花火(だんだん高まる) | 108 / 36 秒 |
| mikoshi | かに神輿。1 小節 = わっしょい 1 回 | 100 / 19 秒 |
| yudachi | なまずの夕立 | 132 / 15 秒 |
| hirune | かめの昼寝 | 60 / 32 秒 |
| gassho | かえるの合唱。太鼓は拍ごと | 100 / 19 秒 |
| result | 結果・タイトル | 72 / 27 秒 |
| moon | 満月のポイの重ね | 100 / 10 秒 |

## 5. 数字で確かめたこと(聴いて確かめてはいない)

- 効果音 108 個: 頭の無音 30ms 以内、ピーク 0.9 以下、狙いの音量から ±2dB、終わりの段差なし
- 環境音 7 本: つなぎ目の段差は、ふだんの隣り合う差の範囲内。曲は楽譜を予約して回すので継ぎ目がない(全パートの拍数が一致)
- 曲の音量: -19 LUFS 前後(静かな 2 曲は -21、満月の重ねは -25)、割れなし
- 太鼓の立ち上がりのずれ: 0.3ms 以内。ゲームの拍(beat)との合わせは実時間で約 10ms
- `proto/audio.html`(Chromium): 全ボタンを押して console エラー 0
- 確かめていない: iPhone / Android の実機、消音スイッチ、長時間の電池と発熱

開いて聴く: `node kingyo/tools/serve.mjs` → http://localhost:8123/proto/audio.html
