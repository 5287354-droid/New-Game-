# 同接勇者 素材台帳

| ファイル | 出どころ | ライセンス | クレジット表記 | 加工 | 確認日 |
|---|---|---|---|---|---|
| `assets/na/**`(画像すべて、Audio/Jingles、Audio/Musics の25曲(第2章用に `36 - Village` `13 - Mystical`、第3章用に `26 - Lost Village` `2 - The Cave` `40 - Crypt` `14 - Curse`、第4章用に `20 - Good Time` `23 - Road` `30 - Ruins` `12 - Temple` `34  - Fight` `35 - Adventure` `3 - Revelation` `11 - Clearing` `16 - Melancholia` を追加)) | Ninja Adventure Asset Pack / Pixel-boy, AAA / https://pixel-boy.itch.io/ninja-adventure-asset-pack | CC0 1.0(`assets/na/LICENSE.txt`) | 不要(任意で「Ninja Adventure by Pixel-boy & AAA」) | なし(プレビュー用 gif は除いた) | 2026-12-17 |
| `assets/na/Audio/Sounds/**`(効果音 17 ファイル: Menu/Accept, Cancel, Move1 / Hit & Impact/Hit1, Hit5, Impact / Magic & Skill/Heal, Magic1 / Bonus/Coin, Gold1, Bonus, PowerUp1 / Alert/Alert, Alert3 / Elemental/Fire, Explosion / Jump & Bounce/Bounce) | Ninja Adventure Asset Pack / Pixel-boy, AAA(全パックの Audio/Sounds から必要分だけコピー) | CC0 1.0 | 不要 | なし | 2026-12-17 |

## 魔王魂(BGM)
表記(任意・クレジット画面に入れる文): 「音楽:魔王魂」 https://maou.audio/
規約: https://maou.audio/rule/ (商用可・改変可。禁止は作者詐称・単体再配布・AIによるアレンジや学習)。曲は音源を加工していない(ループ位置の指定と、再生側の音量・フィルタのみ。js/audio.js)。

| ファイル | 曲 | ページ | 使う場面 | 取得日 |
|---|---|---|---|---|
| `assets/maou/maou_game_village01.ogg` | 村01 | https://maou.audio/game_village01/ | オフの村 | 2026-12-17 |
| `assets/maou/maou_game_field01.ogg` | フィールド01 | https://maou.audio/game_field01/ | 配信中フィールド | 2026-12-17 |
| `assets/maou/maou_game_dangeon01.ogg` | ダンジョン01 | https://maou.audio/game_dangeon01/ | 配信中 裏の森 | 2026-12-17 |
| `assets/maou/maou_game_battle01.ogg` | 戦闘曲01 | https://maou.audio/game_battle01/ | 戦闘 | 2026-12-17 |
| `assets/maou/maou_game_boss01.ogg` | ボス01 | https://maou.audio/game_boss01/ | ボス戦 | 2026-12-17 |

## 色ちがい(パレットスワップ)
元素材はすべて `assets/na/**`(water_dark だけ Backgrounds、ほかは Actor)(Ninja Adventure / Pixel-boy, AAA / CC0 1.0 / クレジット不要)。加工は「色の置きかえ」だけ(切り出し・描き足しなし。アルファそのまま)。対応表は `tools/swap/swaps.json` の 1 つ、変換は `tools/swap/swap.py`(再実行で同じ結果)。確認日 2026-12-17。

| ファイル | 元ファイル | 加工 |
|---|---|---|
| `assets/swap/kosan_ghost/SpriteSheet.png` `Faceset.png`(古参ヅラ亡霊) | `na/Actor/Monster/Spirit/` 同名 | パレットスワップ(青→紫)。swaps.json の kosan_ghost |
| `assets/swap/tensai_karasu/Owl2.png` `Faceset.png`(転載カラス) | `na/Actor/Monster/Owl2/` 同名 | パレットスワップ(赤→黒青)。tensai_karasu |
| `assets/swap/enjo_bat/SpriteSheet.png` `Faceset.png`(炎上コウモリ) | `na/Actor/Monster/BlueBat/` 同名 | パレットスワップ(青→赤橙)。enjo_bat |
| `assets/swap/romsen_king/Slime3.png` `Faceset.png`(ROM専キング) | `na/Actor/Monster/Slime3/` 同名 | パレットスワップ(青→金)。romsen_king |
| `assets/swap/sand_serpent/Head.png` `Body1.png` `Body2.png` `BodyEnd.png` `Faceset.png`(砂の大蛇) | `na/Actor/Boss/DragonGreen/` 同名 | パレットスワップ(緑→砂色)。sand_serpent(Wing は使わないので作らない) |
| `assets/swap/osusume_god/Sprite.png` `Idle.png` `Walk.png` `Hit.png` `Faceset.png`(オススメの神) | `na/Actor/Boss/DemonCyclop/` 同名 | パレットスワップ(赤→白金)。osusume_god(Hit.png のフラッシュ色 e3f1f5 は元のまま) |
| `assets/swap/luna/SpriteSheet.png` `Faceset.png`(ルナ) | `na/Actor/Character/Princess/` 同名 | パレットスワップ(桃→紫)。swaps.json の luna |
| `assets/swap/water_dark/TilesetWater.png`(濃い草の縁の水) | `na/Backgrounds/Tilesets/TilesetWater.png` | パレットスワップ(明るい草の 2 色→濃い草の 2 色)。swaps.json の water_dark。確認日 2026-12-22 |
| `assets/swap/index.json` | 上のファイルから swap.py が生成 | 敵id→画像パスの一覧 |
| `tools/swap/Palette.png` | Ninja Adventure 全パックの `Palette.png`(10×9) | なし(変換先がパレット内か検査するために使う) |

## 地形のタイルの色ちがい
元は `assets/na/Backgrounds/Tilesets/`(Ninja Adventure / Pixel-boy, AAA / CC0 1.0 / クレジット不要)。加工は「色の置きかえ」だけ。対応表は `tools/swap/swaps.json` の `tiles`、変換は `tools/swap/swap.py`。確認日 2026-12-22。

| ファイル | 元ファイル | 加工 |
|---|---|---|
| `assets/swap/tile_water_dark/TilesetWater.png`(第2章の池と川) | `TilesetWater.png` | 岸の明るい草 → 濃い草 |
| `assets/swap/tile_water_ash/TilesetWater.png`(第3章 廃坑の水没区画) | `TilesetWater.png` | 岸の明るい草 → 坑道の土 |
| `assets/swap/tile_floor_ash/TilesetFloor.png`(第3章 くろがね村の涸れ川) | `TilesetFloor.png` | 橙の砂 → 灰まじりの砂 |

第1〜4章の景色で新しく使いはじめた素材(TilesetDesert / Temple / Relief / ReliefDetail / Volcan / Hole / FloorDetail、Animated/QuickSand)は、表の先頭の `assets/na/**` に含まれる(加工なし)。使い分けは `js/data/scenery.js`。
