# 論理の口と state の形(描画班・画面班・音班はここだけ読めばよい)

```js
import { createGame } from './js/core/game.js';
import { load, store, addToHachi, removeFromHachi, unlockedSets, SEAT_STORIES } from './js/core/save.js';
const save = load(localStorage);
const game = createGame({ seed, save, seat: 0..3, venueSet: 'natsu'|'yoimiya'|'kawadoko'|'yako' });
// 毎フレーム
game.input({ x, z, down }); game.step(dtSec); for (const e of game.drainEvents()) ...
// 夜が終わったら(night_end) store(localStorage, save)  ← save は core が書きかえ済み
```

- `input({x,z,down})`: x,z はポイを置きたい**世界座標**(指の 90px ずらしは呼ぶ側)。`down:true` の間ポイは水の中で追ってくる。**input は動かすだけ**。
- 指をはなしたら `scoop()`(すくう)か `cancel()`(やめる)を呼ぶ。`scoop()` は z > 6.6(手前の桶)なら自動で「やめる」になる(z は 7.7 まで受ける)。戻り値 false = すくわなかった。
- ボタン式: 指をはなしたら `input({down:false})` だけ(ポイは残って濡れ続ける)、ボタンで `scoop()`。
- `step` は中で 60Hz に刻む(1 回で最大 0.25 秒)。`preview()` = `{creatures:[id], risk:0..1}`(いま上げたら)。`debug` は使わない。
- `endNight()`: 夜を切り上げる。早じまい(`early`)ではなく普通の結果になり、残りの銭は貯金へ。`night_end` が次の drainEvents に入る。終了後は false。`debug.endNight` は使わずこれを使う。
- 描く側は state を読むだけ(書かない)。

## 第二稿の口(設計 11〜16 章)— 画面班・水の班・描画班・音班はここを先に読む

### 紙えらび
- `game.setPaper('nami'|'atsu'|'usu')` → true/false。水の外(phase が `up` か `cool`)でだけ替わる。`atsu`/`usu` が未開放、銭が足りない(atsu は 3)なら false。
- `state.paper`(いまの紙 id)/ `state.paperOpen`(厚紙・薄紙が出ているか。はじめての夜は 3 つ目の場から)。表は `tuning.js` の `PAPERS[id]={name,cost,strength,wet,mult}`。
- すくうと `PAPERS[id].cost` 枚減る(満月中は 0、紙の効果も薄紙の 2 倍も無し)。銭が足りなくなると自動で nami に戻る。`poi.strength` は紙こみ。紙を替えても濡れは残る。
- events: `paper_open {}` / `paper_change {id, reason:'set'|'coins'}`。`scoop` に `paper, cost` が足された。`catch` に `paper, doubled`。(前からある `paper {kigen}` は新しい紙が出た合図のまま)
### お題
- `state.odai` = null か `{id, kind|null, n, need, done}`。`state.odaiDone`(今夜できた数)/ `state.odaiTotal`(8)。
- id と need: `school`(kind を 5 匹いっぺんに)/ `ushiro`(後ろ寄せで 1)/ `ushiro_kind`(kind=demekin を後ろ寄せで 1)/ `pair`(同じ種を 2 匹いっぺん)/ `double`(いっぺんに 2 匹)/ `chain`(おみごと 2 連)/ `flow`(流れにのせて後ろから 1)/ `kani`(カニ 1)/ `big`(大物=出目金以上の重さ 1)/ `tsuki`(月の金魚 1)/ `streak`(破らずに 3 回)/ `fuchi`(ふち受け 1)/ `usu`(薄紙で 1)/ `nushi`(花火の場で固定。夜の主に 3 回当てる)。`kind` は使わなくなった。kind を持つのは school / ushiro_kind / kani / tsuki。同じ id は続かない。
- events: `odai_new {odai}` / `odai_done {id, kind, count, coins:5}`。8 つそろうと番付で +30(`result.odaiBonus`、`result.odai` は数)。`night_end` の result に入る。
### ふち受け
- `catch` に `fuchi:true|false`(true なら coins に +1 が入っている)。すくった全部が中心から 0.6R 以上。満月中は無し。
### 縁日ごとの違い
- `state.venueSet`('natsu'|'yoimiya'|'kawadoko'|'yako')。`state.venue.id` は場所(yoi hitomoshi koji kaze chozu hasu mizukagami hanabi。同じ場所が 2 回出る縁日がある)。`state.venue.variant` = null | 'night'(手水鉢の夜)| 'strong'(強い流れ)| 'shingetsu'(新月の水鏡)| 'aobi'(青い花火)。`state.venue.total`=8。
- `state.nushi.variant` = 'nishiki'|'gin'|'ougon'|'ryu'。
- 新しい kind: `hakuko`(白狐・宵宮)`ayu` `ebi`(川床。ebi は back で後ろへ跳ぶ)`hone`(骨金魚)`onibi`(鬼火めだか。小魚の群れ、3 匹で 2 枚)(夜行)。図鑑は 25 種(SPECIES 24 + nushi)。`save.zukan.nushi.variants[]` に見た主の種類。
### 飾り(保存)
- `save.js`: `buyKazari(save,id)`(bank から引く。bankTotal は減らない。買うと置かれる)/ `placeKazari(save,id,on,x)`(x は -1..1、省略可)。`save.kazari = [{id,on,x}]`。表は `KAZARI`(`{id:{name,price}}`)。id: mizukusa 40, biidama 60, taikobashi 120, suzu 90, toro 180, tsukiishi 300。呼んだら `store()`。
### 伝える(hint)
- event `hint {id}`。一夜に各 1 回まで出る。「生涯で 1 回」は画面班が保存で管理。id: `cancel`(4 秒以上入れたまま)`lantern3` `moon`(`left`: あと何匹。今夜最初の月の金魚)`beat`(拍で上げてすくえた)`demekin_back` `ranchu_heavy`
- `nushi_hit` に `left`(あと何回)が足された。`by` が 'you' なら金、客なら生成り。

## 第三稿の口(設計 17〜19 章)— 描画班・画面班・音班
- `state.poi.sag`(0..1: 紙に乗っている重み ÷ 丈夫さ。水の中で滑らかに追従、上げる 0.18 秒の間は保持、水の外は 0)/ `state.poi.sagAt {x,z}`(重みの中心。ポイ中心からの相対、半径 1 の単位)。紙のたわみに使う。
- `catch.ushiro`(後ろ寄せ成立。重さ 25% 引き。小さく「おみごと」)。`result.ushiro` は今夜の回数。
- `tear` に `hole {x,z}`(いちばん重い所。半径 1 の単位。何も乗らずに破れた時は null)、`load`(重さ÷丈夫さ。1 前後で破れ、大きいほど大きく裂ける)、`wet`(0..1)、`paper`、`lost[] {id,kind,size,seed,iro,x,z,kogani,rx,rz}`(紙に乗っていた魚。rx,rz は紙の中の位置)。穴と裂けは hole から輪へ広げる。
- `creatures[]`: `on`(紙の上)/ `ride`, `settle`(秒。ride/settle が 1 で抜け出す)/ `mode` に `ride`(紙の上で落ち着いている)`fidget`(そわそわ。抜ける直前)/ `fleeT>0` の間は `mode:'flee'`(蹴り出し 0.35 秒→滑って止まる。ざりがに・えびは 'back')/ `tiredT>0` 疲れて鈍い。`alert` 0.2〜0.6 は「ひれを張る・尾が速くなる」の表現に使う。
- 当たりは第二稿までと同じ「見えている位置」。ポイが底へ沈む見た目は描画側だけ(core の判定は変えていない)。

## 2 回目の試遊の直し(画面班・描画班・音班)
- `poi.sinking`(水に入って 0.25 秒、満月は 0.15 秒): 紙が沈む途中で魚は乗らない。この間に `scoop()` すると false で、銭は減らず `cancel {x,z,sink:true}`。近くの魚は散る。輪の中の魚は入れた瞬間に必ず散る。`preview()` は空。
- `fleeT>0` の魚は紙に乗らず、上げても滑り落ちる(`miss` の reason は 'fled')。逃げは約 1.8 倍遠くへ。
- `catch.ushiroChain`(おみごとの連続数。0 = 後ろ寄せでない)と `catch.chainBonus`(+0〜3。coins に入っている)。2 以上なら「おみごと 二連・三連…」。破れか正面取りで切れる。`catch.ushiro` は寄せ始めと乗った時の向きで決まる(止まっても消えない)。
- 紙: 厚紙は 2 枚、大物に強く、二匹以上の加点 +1。薄紙は 1 匹なら得(2 倍)、2 匹以上乗るとまず破れる。
- `poi.travel` は内部用(水に入れてからポイを動かした長さ)。

## 第六稿の口(設計 32〜37 章)— 4 班はここを最初に読む

### 店と保存: `js/core/shop.js`(新)。どれも `save` を書きかえて `{ok:true,...}` か `{ok:false,reason}` を返す。呼んだら `store()`
| 口 | 中身 / reason |
|---|---|
| 表 `ITEMS[id]={name,price}` | esa nioi yobi hanabi dekapoi |
| 表 `POIS[id]={name,price,perk}` | momo take ai suzu hotaru oban kitsune niji |
| 表 `SUMIKA[id]={name,price,cap}` | hachi(8) → oobachi(14) → ike(24) |
| 表 `GARA[id]={name,hint}` | sakura yozora kinran sumie garasu niji |
| 表 `KIFU_STEPS`(累計) / `FOOD={price:3}` / `NEST={price:60,need:1.25}` | |
| `buyItem(save,id)` | 懐は 2 つ(`save.items` = id の配列)。'poor' 'full' 'unknown' |
| `buyPoi(save,id)` / `usePoi(save,id)` | `save.pois={own:[id],use:id}`。'owned' 'poor' 'unknown' |
| `buySumika(save,id)` | 順にだけ。`save.sumika`。`capacity(save)`。'owned' 'order' 'poor' |
| `feed(save, uids?)` | 3 枚。今夜まだ食べていない子が育つ(上限 1.7。鉢 +.065/大鉢 +.075/池 +.085。生まれた子は 0.6 の稚魚で、10/9/8 夜で 1.25)。`{fed:[uid]}`。'full'(みんな食べた・いない。銭は減らない)'poor' |
| `breed(save, uidA, uidB)` | 寝床へ(60 枚・1 組まで)。'busy' 'small'(1.25 未満)'kind'(金魚でない)'same' 'poor' |
| `takeChild(save)` | 鉢がいっぱいで寝床に残った子を迎える。'none' 'full' |
| `hinshu(save)` | `[{id,name,hint,found}]` 6 つ |
| `donate(save, n\|'all')` | `save.kifu` に足す。`{paid,kifu,stage,up}`。'poor' |
| `kifuStage(save)` | 0..6 |

- 鉢の魚 `save.hachi[] = {uid, kind, seed, size(≤1.7), iro, gara(null|柄), fed}`。**いっぱいの判定は `capacity(save)`**(8 と決め打ちしない)。`addToHachi` はそのまま。
- 寝床 `save.nest` = null | `{a:uid, b:uid, child:{kind,seed,size,iro,gara}, born:false|true}`。寝床に入れたあと夜を 1 回遊んで帰ると生まれる。空きがあれば鉢へ(`result.born` = 子の記録、`result.bornWaiting:false`)。いっぱいなら寝床に残る(`bornWaiting:true` → `takeChild`)。親は残る。`result.born.first` = その柄をはじめて見つけた。
- `createGame` はいまの save の `items` `pois.use` `kifu` を読む。

### 遊ぶ画面: state と口
- `game.useItem(slot, {x,z}?)` → `{ok,id}` | `{ok:false,reason}`。reason: 'empty' 'over' 'turn'(幕の間)'mikoshi' 'busy'(使っている途中・さわぎ中の香り餌・満月中の呼び鈴)'lift'。失敗では無くならない。x,z は世界座標(省くと魚の多い所)。
- `state.items` = 懐の id 配列(最大 2)。`state.item` = null | `{id, x, z, left(残り秒。dekapoi は null), dur}`。
- events: `item_start {id,x,z,dur}` / `item_end {id,x,z}`。撒き餌中の魚は `creatures[].feeding`。花火玉中(12 秒)は魚が止まり `catch.hanabi:true`(銭 4 倍)。特大ポイ中は `state.poi.r`=2、次のすくい 1 回で終わる(水の中で傷まない・破れない・`catch.dekapoi:true` で銭 3 倍)。**品書きの文と値段は `ITEMS`/`POIS` の表から読む**(つり合いで変わった)。useItem は懐と `save.items` の両方から抜くので、画面はそのあと `app.persist()`。
- `state.poi.r` = いまの当たりの半径(ふつう 1、大判 1.15、特大 2)。**ポイの絵はこれに合わせる**。`state.poi.skin` = ポイ id。`state.poi.rainbow` 0..4(虹ポイ: 次に満ちるまでの数。`catch.rainbow:true` の回は銭 2 倍)。
- `state.paperCost = {nami,atsu,usu}`(大判は +1)。紙の値段の表示はこれを使う。
- `state.kifuStage` 0..6(はじめの銭 +段)。
- `state.visitors[] = {id,kind,seed,size,iro,gara,x,y,z,h,speed}`: 鉢の柄のある子がときどき泳いで来る(取れない。当たりに関係ない)。描くだけ。`creatures[]` には入らない。

## 第五稿の口(設計 26・27・30・31 章)— 画面班・音班・描画班はここを最初に読む(第四稿までと食いちがう所はこちら)
### 紙(26 章)
- **紙は 1 枚を何度も使う。** 傷みが満ちるか破れるまで同じ紙。銭は「新しい紙を使いはじめる時」に払う(沈みきった瞬間。それ以後、その紙ですくうのはただ)。値段は `PAPERS[id].cost`(nami 6 / atsu 10 / usu 7。正は tuning.js)。紙 3 種はそれぞれ自分の傷みを持ち、替えても直らない。
- event `pay {n, paper, coins}`(銭が減った合図)。`scoop.cost` は常に 0。
- `state.poi.wet` 0..1 = 傷みの合計(1 で破れ)。`state.poi.wear` = そのうち乾かない分(重さで傷んだ分。穴や張りすじに)。`state.poi.warn` = true(wet≥0.75。水の中なら満ちるまで 1 秒ほど)。`state.poi.used` = いまの紙に払い済みか。水の外では wet は wear まで乾く。
- **上げる時には破れない。** 範囲の中は全部入る。`tear {x,z,reason:'wet',load,wet:1,paper,hole,lost[]}` は水の中で wet が 1 に満ちた時だけ(乗っていた物は散る。`scoop` は出ない。指は一度はなすまでポイは入らない)。
- event `paper_spent {x,z,paper}`: すくった後、傷みが満ちた紙が役目を終える(`catch` の直後。失敗ではない。連は切れず、破れの数にも入らない)。このあと `paper {kigen}`(新しい紙。**すくうたびには出ない**)。
- `preview()` = `{creatures:[id], count, nushi, after(上げた後の wet 0..1), spend(これで紙が役目を終える)}`。`risk` は廃止。
- `poi.sag` は前と同じ形(重さ ÷ 丈夫さ)。
- `miss.reason` は 'edge'|'empty'。`near_miss` は edge だけ。`rival_tear` は客の紙が役目を終えた時。
- `catch.ushiro/ushiroChain/chainBonus/bonus` は銭の加点として残る(字は出さない)。**ふち受けは仕組みごと廃止**(`catch.fuchi` `result.fuchi` お題 `fuchi` は無い)。
- 席の話: `save.js` の `seatStory(seat 0..3, venueSet)`。昼(`'hiru'`)は昼の言い方を返す。`save.seats[i].story` は夜の話のまま。
### お題
- `streak` を廃止し `sheet`(1 枚の紙で 3 回すくう。`need:3`)。
### かに・神輿(30 章)
- 提灯ガニは 1 匹(後半の場は 2 匹)。出る間隔と逃げはどの縁日も同じで、客はねらわない。`creatures[].mode === 'flee'` で横へ走り、`'hide'` で石や縁のかげに止まる。客がカニを取っても `lantern` は出ない。子ガニは 1 匹 4 枚、2 拍目から速い。
### 昼の縁日(31 章)
- 縁日 `hiru`(need 0。`T.unlock` の natsu の次)。場 `state.venue.id` = asagao ramune himawari kokage suika somen niji yuyake(variant は null)。
- kind: `hinata`(日の金魚 = tsuki と同じ働き。`moon`/`moon_full` などの event はそのまま)`tancho`(丹頂)`seibun`(青文魚)`pinpon`(ピンポンパール)`ahiru`(あひる = fuku と同じ働き)。主 `state.nushi.variant='sora'`。
- suika: `state.venue.stones[]` は **毎フレーム動く**(すいか 2 つ。x,z,r)。kokage: `venue.leaves`。somen: `venue.flow`。yuyake: `firework` event(水風船)。
- `venueSet` に 'hiru'。時刻 13:00〜17:00 は画面側で。

## 第四稿の口(設計 20〜22 章)— 画面班・音班・描画班はここを先に読む(第三稿と食いちがう所はこちら)
### 見えたとおりに取れる
- はなした瞬間に紙の上(中心が 0.88R 以内)に見えている生き物は、逃げていても全部すくえる。上げる 0.18 秒のあいだ、その生き物は `held:true` でポイと一緒に動く(描画は紙の上に)。
- `miss.reason` は `'edge'`(ふちの外 0.88R〜1.3R)か `'empty'`(何もない)だけ。`'slip'` `'fled'` は廃止。`tear.reason` は `'wet'|'over'|'speed'|'heavy'`(`'center'` は廃止)。
- 濡れが浅い(wet<0.35)紙では、和金くらいの 1 匹は破れ 0%、2 匹は 5% 以下(薄紙の 2 匹は別)。`preview().risk` と `poi.sag` はこのとおりに出る。
- 当たりの点は **見た目の体の中心**: `scoop.js` の `seen(c)` が原点から頭の向きへ `SPECIES[kind].mid × size` 進めた点を返す(`reachOf(c,R)` がその届く半径。太い種は 0.88R+少し)。紙の上の表示や灯りは、自分で距離を測らず `preview()` / `held` / `seen(c)` を使う。
### 逃げ
- 逃げはポイ 1 個ぶんほど。1 回逃げると `tiredT>0`(数秒、鈍い)。水に入れた所の輪の中の生き物は、水に押されて外へ流れる(連打よけ)。`poi.sinking` は変わらず。
### 場の替わり
- `state.venue.warn`(残り 5 秒から true)/ `state.venue.count`(5→1。それ以外 0)/ `state.venue.timeLeft`、`state.venue.span`(場の長さ秒。線香の割合 = timeLeft/span)
- `state.night.next` = null か `{index, id, name, variant, lead}`(lead は主役の kind)
- `state.night.turning` = 0(ふつう)か 0..1(替わる 1.2 秒)。時計・濡れ・銭・客・さわぎは止まる。`scoop()` `cancel()` `setPaper()` は false。指を置いたままなら明けた後にポイがまた入る。
- events: `venue_warn {left:5..1, next:{index,id,name,variant,lead}}`(1 秒ごと)→ `venue_turn {next}`(のれんを出す合図)→ 0.6 秒で `scene_change`(のれんの裏で水が替わる)→ 1.2 秒で明ける。入れていたポイは `cancel {x,z,turn:true}` で銭を減らさず上がる(上げている最中なら、結果が出てから替わる)。`scene_warn` は 5 秒前に 1 回(前のまま)。

## state
**当たりは「見えている位置」**: 判定は生き物を `scoop.js` の `seen(c)`(カメラ高さ 37・真下 z=8.5 からポイの面 y=-0.255 へ写した位置)に直してから行う。描画はそのまま state の座標でよい。画面に当たりの手引きを出す時は `preview()`(`{creatures, nushi, risk}`)か `seen(c)` を使う。主は向き h にそった線分(−1.9〜2.2)まで 1.0 以内。`result.banked` が false(1 回もすくっていない夜)は貯金・夜数に入らない。

座標: x -4..4(右+)、z -6.5..6.5(手前+)、y 水面 0・底 -2。角度 h: 向き = (sin h, cos h) を (x,z) に(`rotation.y = h`)。

| 欄 | 中身 |
|---|---|
| `t` `over` `result` `seat` `venueSet` `seed` | 経過秒、終わったか、結果(下) |
| `creatures[]` | `{id, kind, seed, size(0.85..1.2), iro(色ちがい), x, z, y, h, speed, turn(rad/s), alert(0..1), mode, kogani, sawagi, leave}` |
| `poi` | `{x, z, vx, vz, speed, down(水の中), wet(0..1), kigen(0.85..1.15), strength, phase:'up'\|'water'\|'lift'(0.18秒)\|'cool', moon(満月のポイ), t(水に入って何秒)}` |
| `rivals[3]` | `{id:'yuta'\|'fumi'\|'kitsune', r(当たりの半径 0.8。見た目もプレイヤーの 0.8 倍), name, color:'green'\|'wisteria'\|'white', seat:'left'\|'right'\|'far', x, z, vx, vz, down, wet, phase, hands(1..3。狐面の子の手の数), takes}` 待っている間は水槽の外(x=±4.7 や z=-7.2) |
| `venue` | `{index 0..7, id, name, t, timeLeft, warn(切りかわり3秒前=提灯をゆらす), flow{x,z}, stones[{x,z,r}], leaves[{x,z,r}], firework}` |
| `night` | `{clock(場の時計の合計秒), paused(さわぎ・神輿・満月で止まる)}` |
| `coins` `omakeLeft` | 銭、おまけの残り |
| `moon` 0..3 / `moonT` | 水に映る月の満ち方 / 満月の残り秒(0=なし。欠けは moonT/15) |
| `lanterns` 0..5 | 灯った提灯。神輿の間は 5、終わると 0 |
| `sawagi` | null か `{kind:'namazu'\|'kame'\|'kaeru', t, dur(18), beat, beatT, onBeat, gather:{x,z,pulse}\|null}`。kame は生き物が半分の速さ |
| `mikoshi` | null か `{x, z, t, dur(20), beat, beatT}` `last`(最後の拍を出した)。2.6 秒ごとの「わっしょい」で子ガニ(kogani)が 3〜4 匹のかたまりで 5〜7 匹(最後は 10 匹)、同時 24 匹まで、1 匹 3 枚。大ガニと神輿は描画側で (x,z) に |
| `nushi` | null か `{x, z, y, h, hits, need(8), done, doneT, flash(当たった直後>0), t}` done の 3 秒で水面へ |
| `caught[]` | 今夜自分がすくった `{id,kind,size,seed,iro,x,z,kogani}`(鉢に持ち帰る候補) |

### kind
wakin medaka demekin ryukin shubunkin ranchu chobi tosakin tsuki kani namazu kame kaeru haze **dojo** upa zari otama fuku(nushi は別枠)。名前・銭・体長は `species.js` の `SPECIES[kind]`(len = 和金 1.3)。

### 数の上限(描画の見積もり用)
ふだんは小魚(medaka/otama)を除き 9〜16 匹+群れ。さわぎ中は合わせて 25 匹まで。神輿中はそれに子ガニ 24 匹が加わる(kogani は `value` `weight` を持つ)。出ていく途中(leave)の生き物は 1.2 秒で消え(薄くするなら `leave.t/1.2`)、**全部で 40 匹以下**。水鏡は月の金魚(tsuki)が 4 匹(一夜でまだ満月が無ければ 8 匹)。2 回目からの満月は三匹目の月の金魚が数少なく用心深い。神輿のあいだ新しい月の金魚は出ず、満月のあいだ新しいカニは出ない。客も主をねらってポイを動かし、当たった時だけ `nushi_hit`。

### mode(描き方の手がかり)
`swim glide dash rest form(隊列) flee leave(場から出ていく) walk(かに・ざりがに) back(ざりがにの後ろはね) jump(かえる。y>0.15 の間はすくえない)`

**h は体の向きで、進む向きとはかぎらない**: かには体を横にして歩く(進行が h±90°)、ざりがには back の間 h の逆へ進む。モデルは前(+Z)を h に向けるだけでよい(横歩きの回転を足さない)。

## result(`state.result` と night_end)
`{coins, earned, early(早じまい), scoops, moonScoops, hits, moonHits, caughtCount, tears, caught[], sawagi, mikoshi, moons, nushiUp, nushiSeen, rivalTakes, seatMoon, waterTime, waits, duration, unlocked[](今夜開いた縁日)}`

## events(`{type, t, ...}`)
| type | 中身 |
|---|---|
| splash | x,z,kind:'in' |
| scoop | x,z,wet,coins(引いたあと),moon,onBeat ← 上げはじめ。0.18 秒後に結果 |
| cancel | x,z |
| catch | x,z,creatures[{id,kind,size,seed,iro,x,z,kogani}],coins,bonus,count,moon |
| coin | n,x,z,total |
| tear | x,z,reason:'wet'\|'speed'\|'center'\|'heavy',p,nearMiss,lost[] |
| miss | x,z,reason:'empty'\|'edge'(ふちの外)\|'fled'(逃げている魚に当てた)\|'slip'(そわそわした魚が、ふちからすべり落ちた) |
| near_miss | x,z,reason,p(「あと少し」の見せ方。tear/miss と一緒に出る) |
| paper | kigen(新しい紙) |
| lantern | n,by('you'か客の id),x,z |
| moon / moon_full / moon_end | n / dur / — |
| sawagi_start / sawagi_end | kind,(dur) |
| mikoshi_start / kogani / mikoshi_end | x,z,dur / x,z,n / — |
| beat | n,(wasshoi: 神輿の拍, last: 最後の拍) |
| nushi_appear / nushi_hit / nushi_up | x,z / by,hits,need,x,z / x,z,coins |
| scene_warn / scene_change | next / index,id,name |
| firework | x,z |
| special | kind(なまず・かめ・かえる・福亀が入ってきた) |
| rival_catch / rival_tear | by,x,z,(creatures) |
| omake | line(おやじのひとこと),left,n |
| night_end | early,result |

## 保存 `kingyo.v1`
`{v, bank, bankTotal, nights, best, zukan{kind:{n,max,iro,seen}}, hachi[≤8 {kind,seed,size,iro}], seats[4]{moon,story}, settings{button,sound}, tutorial}`
縁日は bankTotal 0 / 260 / 680 / 1200 で開く(`tuning.js` の unlock に名前)。`tutorial` と `settings` は画面班が書いて store する。
