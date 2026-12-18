// 第3章の敵(CH2_3 §11)。絵は Ninja Adventure の既存の魔物・ボス。古参ヅラ亡霊だけ色ちがい(assets/swap/kosan_ghost)。
export const ENEMIES = {
  kosan_g: { name: '古参ヅラ亡霊', hp: 240, atk: 30, mag: 36, def: 14, spd: 20, weak: { light: 1.5 }, coins: 34, sprite: ['Monster/Spirit', 'SpriteSheet.png'], scale: 6,
    hint: '昔語りをさえぎってあげて', toreko: '昔語りの最中にアピール→「…そうか、今の人か」と成仏' },
  me: { name: 'ネタバレ眼', hp: 220, atk: 26, mag: 34, def: 12, spd: 22, weak: { light: 1.5 }, coins: 30, sprite: ['Monster/Eye', 'Eye.png'], scale: 6,
    hint: '先読みされる。いつもと違う手で', toreko: '先読みと違う行動を3回→「読めない…」' },
  yarase: { name: 'やらせ骸骨', hp: 300, atk: 36, mag: 0, def: 18, spd: 12, weak: { light: 1.5 }, coins: 36, sprite: ['Monster/SkullBlue', 'SpriteSheet.png'], scale: 6,
    hint: '驚かせは防御で受け流せる', toreko: '驚かせを防御で2回受ける→「仕込みバレた…」' },
  kumo: { name: '切り取りグモ', hp: 260, atk: 34, mag: 20, def: 14, spd: 24, weak: { fire: 1.5 }, coins: 32, sprite: ['Monster/SpiderRed', 'SpriteSheet.png'], scale: 6,
    hint: '糸は火で燃える', toreko: '火でとどめ→糸ごと燃えて、消されたコメントが戻る' },
  mogura: { name: '掘り返しモグラ', hp: 320, atk: 38, mag: 0, def: 22, spd: 8, weak: { thunder: 1.5 }, coins: 38, sprite: ['Monster/Mole', 'Mole.png'], scale: 6,
    hint: '潜ったあとに出てくる所を撃つ', toreko: '潜った直後を雷で撃つ→「黒歴史が出てきた」と逃げる' },
  koe: { name: '声だけ勢', hp: 200, atk: 24, mag: 40, def: 10, spd: 26, weak: { light: 1.5 }, coins: 30, sprite: ['Monster/Spirit2', 'SpriteSheet.png'], scale: 6,
    hint: '声だけで姿が見えにくい。光で照らすと当てやすい', toreko: '光の技を当てる→「顔出し NG なんで…」で退散' },
  echo2: { name: '反響坑道', hp: 340, atk: 30, mag: 38, def: 26, spd: 6, weak: { thunder: 1.5 }, coins: 40, sprite: ['Monster/Mollusc2', 'Mollusc2.png'], scale: 6,
    hint: '同じ技を3回続けると殻が割れる', toreko: '同じスキルを3連続→反響で殻が割れる' },
  utsuranai: { name: '映らない女', hp: 1100, atk: 62, mag: 48, def: 14, spd: 16, weak: {}, coins: 320, boss: true, mercy: true, sprite: ['Boss/GiantSpirit', 'Idle.png', 50, 50, 5], scale: 3,
    hint: '姿が見えない。4つの方角の札のどこにいるか。みんなの声と、ランタンの光が手がかり', toreko: '最後に「みえてる」を拾う→水晶に彼女が映る' },
};
export const ART = {
  kosan_g: { dir: 'Monster/Spirit', file: 'SpriteSheet.png', face: 'Monster/Spirit/Faceset.png', swap: 'kosan_ghost' },
  me: { dir: 'Monster/Eye', file: 'Eye.png', face: 'Monster/Eye/Faceset.png' },
  yarase: { dir: 'Monster/SkullBlue', file: 'SpriteSheet.png', face: 'Monster/SkullBlue/Faceset.png' },
  kumo: { dir: 'Monster/SpiderRed', file: 'SpriteSheet.png', face: 'Monster/SpiderRed/Faceset.png' },
  mogura: { dir: 'Monster/Mole', file: 'Mole.png', face: 'Monster/Mole/Faceset.png' },
  koe: { dir: 'Monster/Spirit2', file: 'SpriteSheet.png', face: 'Monster/Spirit2/Faceset.png' },
  echo2: { dir: 'Monster/Mollusc2', file: 'Mollusc2.png', face: 'Monster/Mollusc2/Faceset.png' },
  utsuranai: { dir: 'Boss/GiantSpirit', file: 'Idle.png', boss: [50, 50, 5], face: 'Boss/GiantSpirit/Faceset.png' },
};
