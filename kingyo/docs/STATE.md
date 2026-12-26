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
| miss | x,z,reason:'empty'\|'edge'(ふちの外)\|'slip'(すり抜け) |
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
縁日は bankTotal 0 / 250 / 640 / 1180 で開く(`tuning.js` の unlock に名前)。`tutorial` と `settings` は画面班が書いて store する。
