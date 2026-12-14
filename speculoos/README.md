# Ihatov × リンドウ スペキュロス型

仕様は `SPEC.md`、デザイン案は `reference.png`。すべて `make_mold.py` から作る。文字は Arvo Bold (SIL OFL, `fonts/` に同梱、ライセンスは `fonts/OFL.txt`)。

## ファイル (`out/`)

| ファイル | 内容 |
|---|---|
| `cutter.stl` | 抜き型。つばを台に、刃先を上にして印刷 |
| `stamp.stl` | 押し型 (スタンプ)。模様の面を上にして印刷 (左右反転・凹凸反転済み) |
| `knob.stl` | 取っ手。平らな頭を台にして印刷 (ペグ 7×7 が上) |
| `shim_0.5mm.stl` | 深さ調整シム。つばと抜き型の間にはさむと深さ 1.0 mm |
| `design_height.png` | クッキーの高さ地図 (白いほど高い) |
| `cookie_preview.png` | スタンプ STL の面から再現したクッキー (文字が正しく読める証明) |
| `stamp_preview.png` | スタンプの面 (左右反転) |
| `assembly_section.png` | 断面図 (抜き型+スタンプ+取っ手+板、寸法つき) |
| `report.json` | 合格条件の検査結果 |

## 印刷

- スタンプ: 積層 0.08〜0.12、ノズル 0.4、外周 3 本、サポートなし。PETG 推奨。
- 抜き型: 積層 0.16〜0.2、サポートなし。
- 取っ手・シム: 普通の設定。
- 食品に触れるので、打ち粉をして使い、ぬるま湯で洗ってよく乾かす。食洗機・熱湯は使わない。

## 使い方

1. 5 mm にのばした生地に抜き型を押して切る。
2. スタンプを差し込み、つばが当たるまで押す (地の面が板から 3.5 mm)。取っ手はスタンプ背面のソケットにはめる。
3. スタンプを押さえたまま抜き型を持ち上げる。
4. スタンプを外す。浅くしたいときはシムをはさむ。

## 作り直し

```
pip install numpy scipy pillow scikit-image shapely trimesh manifold3d matplotlib
python3 make_mold.py          # 全部 (約 70 秒)
python3 make_mold.py --art    # 高さ地図の検査だけ
```

数値は `make_mold.py` 冒頭の `PARAMS` で変える。
