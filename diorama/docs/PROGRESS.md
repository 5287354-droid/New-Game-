# 進み具合(総司令官が段階ごとに更新)

## Phase 0 技術検証
- [x] bpy 5.3 が動き、.glb を書き出せる(総司令官が確認)
- [x] Three.js r160 を vendor/three/ に同梱
- [x] scout: 計測 → docs/RECON.md(工夫後 描画23回・13.4万△・2.64MB。魔物は1体を1形状に焼いて BatchedMesh)
- [x] tech-artist: src/render/ 7部品、tools/proto/render.html → docs/RECON_RENDER.md(最大 8.4万△・49回)
- [x] Blender に決定
- 宿題: トケイモリ 4,308△ を 4,000 以下に / build_parts.py の出力を毎回同じにする(monster-forge)

## Phase 1 作戦立案
- [ ] game-designer: docs/DESIGN.md、docs/maps/*.md、わざ表・配合表の確定
- [ ] art-director: docs/ART_BIBLE.md(魔物の試作3体で A案・B案)
## Phase 1 作戦立案(済)
- [x] game-designer: DESIGN.md・設計図4枚・わざ40・配合表
- [x] art-director: ART_BIBLE 1.1(A+案)、判定3回(魔物20種は全種合格まで直した)
## Phase 2 量産(済)
- [x] monster-forge: forge.js、20種 A+案、規格チェック
- [x] diorama-builder: 4エリア・grid.js・ソルバー(全エリア合格・詰み0)・src/field
- [x] engineer: 戦闘・配合・成長・セーブv2・道具・進行
- [x] tech-artist: 4エリアとギミックの描画・対戦台・画質3段階
- [x] ui-fx: 組立説明書調のUI部品一式
- [x] sound-lab: 曲10・ジングル4・効果音23
- [x] balancer: ぬし・ボスの勝率を目標範囲に
## Phase 3 統合(済)
- [x] engineer: index.html・main.js・PWA・window.__debug・通しプレイの自動テスト
- [x] 総司令官の確認: 統合ブランチで通しプレイ合格(1157秒、コンソールのエラー0)、node テスト106件合格
## Phase 4 検証
- [x] auditor 第1回: 総合 4.0、致命2・重い8(docs/AUDIT.md)
- [x] 第1回の直し: wt/*-p4 の4本を統合(2026-12-12 新セッション)+ 総司令官の手直し + バランス第2回(wt/balance-p5)
- [x] 通しプレイ(水増しなし・新しく始めてエンディングまで): 合格、コンソールのエラー 0(4398秒。負け5回はすべて育てて再挑戦で突破)。node テスト 109 件合格、ソルバー全エリア OK
- [ ] auditor 第2回(8.5 以上が納品の条件)
## Phase 5 納品
- [x] README(diorama/README.md)
- [ ] REPORT

## たたき台(総司令官が軍隊方式に切りかえる前に作ったもの。Phase 1 で各班が見直す)
- tools/blender/build_parts.py → assets/models/parts.glb(胴6 + 20種×3パーツ)
- data/monsters.json, skills.json, breed.json, items.json
- src/core/grid.js(マス目とギミックの規則。ゲームとソルバーで共有)
- tools/mapgen/gen.mjs → data/areas/*.json(4エリア)
