# 金魚夜行 音の台帳(AUDIO)

2026-12-26 時点。**外部の音声ファイルは 1 つも使っていない。** 効果音・環境音・曲はすべて、このリポジトリのコードが端末の上で作る(`js/audio/`)。曲も節もこのゲーム用に書いた。素材のクレジット表記は不要。音声ファイルの合計は 0 バイト(コード約 90KB)。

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

### 第二稿ぶん(画面班へ)
- 紙・お題・ひとこと・ふち受け・主の「あと◯」・番付は `handle(e)` だけで鳴る(`paper_open` `paper_change` `odai_new` `odai_done` `hint`、`catch` の `fuchi` `doubled`、`nushi_hit` の `by` `left`、`night_end` の `odaiBonus`)
- 縁日の色: `createGame` のたびに `audio.setVenueSet(state.venueSet)` を呼ぶ(または `handle(e, game.state)`)
- 金魚鉢の画面: `audio.setKazari(save.kazari); audio.setScene('hachi')`(曲は止まり、静かな水の音)。置く・買う `play('kazari_put')`、鈴にさわる `play('kazari_suzu')`
- 縁日ごと: 宵宮=遠くの神楽鈴と笛、曲に神楽鈴 / 川床=せせらぎと風、三味線が箏に、しずく / 夜行=低いうなりと逆さの笛、曲は都節寄りで笛が逆さ

### 第三稿ぶん(画面班へ)
- 毎フレーム `audio.observe(game.state)` を呼ぶと、ポイの近くで逃げた魚の小さな水音が鳴る(core が `flee {x,z}` を出すなら `handle` でも鳴る。二重には鳴らない)
- 破れる音は `tear` の `lost`(または `load`)で 3 段。後ろ寄せは `catch.ushiro:true` で鳴る
- 破れる音の 3kHz より上のエネルギー: 旧 84.5% → 新 1〜3%(重心 6.8kHz → 約 1kHz)

### 場が替わる合図(画面班へ)
- 画面側はつなぎ済み(`js/main.js`: observe / setVenueSet / setKazari・hachi / 一時停止で cancelWarn、`js/ui/collection.js`: kazari_put・kazari_suzu)
- `handle(e)` だけで鳴る: `venue_warn{left,next}`(柝 カン…カン… チョン、チョン、チョチョチョ。1 秒ごとの出来事に合わせてその 1 秒ぶんを鳴らす。曲を下げる)→ `venue_turn{next}`(チョン! + のれん + 場ごとの囃子 8 種 + 1.25 秒後に鈴)。`scene_warn` は鳴らさない(`venue_warn` と同時に出るため)。さわぎ・神輿・満月が始まると予約した柝は取り消す
- **紙に乗った ころん** と逃げる水音は `audio.observe(game.state)` を毎フレーム呼ぶと鳴る(呼ばないと鳴らない)

### 第五稿ぶん(昼の縁日 `hiru`。画面班へ)
- これまでどおり `setVenueSet(state.venueSet)` `handle(e)` `observe(state)` だけで鳴る。追加の呼び出しは不要
- 曲 `hiru_asagao`…`hiru_yuyake`(同じ節を楽器と打ち物で変える。夕焼けは別の曲)と重ね `hizakari`。楽器は木琴・竹笛・小太鼓・木の拍(`js/audio/hiru.js`)
- 昼は: 提灯→風鈴(5 つで和音)、満月→日ざかり、花火→水風船、主→空くじらの歌、あひる→「ぷう」。蝉・葉ずれ・ひぐらし・自転車のベル
- 字の代わり: まとめた数と後ろ寄せの連で銭の音が上がり、鈴の飾りがふえる
- 紙: `poi.wet` 0.68 から「きしみ」(`observe`)。`paper_spent` は ほろり、`pay` は銭と紙

### 第六稿ぶん(画面班へ)
- 遊ぶ画面は今の `handle(e)` `observe(state)` だけで鳴る: 仕掛け(`item_start`/`item_end`)、ポイの色(`state.poi.skin`)、虹(`poi.rainbow` `catch.rainbow`)、花火玉の 2 倍、撒き餌のぱくぱく、子の誕生(`night_end` の `result.born`)
- 屋台通り: `audio.setKifu(kifuStage(save)); audio.setScene('yatai')`(題名に戻る時も `setKifu` 済みなら題名が少しにぎやかに)
- 店は画面から `play()`: 寄る `shop_shikake` `shop_poi` `shop_sodate` `shop_kishin` / 買えた `buy` / 買えない `deny` / 寄進 `kishin` / 段が上がった `town_up`(そのあと `setKifu`)/ 鉢で食べた `paku` / 迎えた子 `birth` / 品種帳の新しい柄 `pattern` / 店でポイを試す `setPoi(id); play('poi_'+id)`
- 曲 `yatai0`…`yatai6`(100 BPM。段ごとに楽器が 1 つ増える。3 でやぐらの太鼓、6 で鉦と笛。替わる時は拍を保つ)。コードは `js/audio/yatai.js`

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

- 効果音 262 個: 頭の無音 30ms 以内、ピーク 0.9 以下、狙いの音量から ±2dB、終わりの段差なし
- 環境音 12 本: つなぎ目の段差は、ふだんの隣り合う差の範囲内。曲は楽譜を予約して回すので継ぎ目がない(全パートの拍数が一致)
- 曲の音量: -19 LUFS 前後(静かな 2 曲は -21、満月の重ねは -25、夜行はわざと 1〜2 下げ)、4 縁日とも割れなし
- 太鼓の立ち上がりのずれ: 0.3ms 以内。ゲームの拍(beat)との合わせは実時間で約 10ms(神輿の 2.6 秒は `js/core/tuning.js` から読む)
- `proto/audio.html`(Chromium): 全ボタンを押して console エラー 0
- 確かめていない: iPhone / Android の実機、消音スイッチ、長時間の電池と発熱

開いて聴く: `node kingyo/tools/serve.mjs` → http://localhost:8123/proto/audio.html
