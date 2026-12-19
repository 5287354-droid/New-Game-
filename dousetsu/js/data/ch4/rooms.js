// 第4章の室内の定義(maps.js が 10×8 の部屋に組む)。砂時計の町の 5 軒。
export const ROOMS4 = {
  sinn: { name: '宿「砂時計亭」', things: [['inn', 4, 3, 'desk', { label: '受付' }], ['tboard', 8, 3, 'sign', { id: 'sinn.board' }], ['bed', 1, 6, null]], npcs: [['sinn.keeper', 4, 2, 'Character/Villager4', 'down']] },
  smarket: { name: '市場(砂時計の町)', things: [['counter2', 5, 3, 'desk', {}], ['shelf', 1, 3, 'shelf', {}], ['shelf', 8, 3, 'shelf2', {}], ['pot', 8, 6, 'pot', { id: 'smarket.p1' }]], npcs: [['smarket.clerk', 5, 2, 'Character/Villager3', 'down'], ['smarket.granny', 2, 5, 'Character/OldWoman', 'right']] },
  sstall: { name: 'チップの露店', things: [['counter2', 5, 3, 'desk', {}], ['tansu', 2, 3, 'tansu', { id: 'sstall.t1', loot: { item: 'yakusou' } }]], npcs: [['sstall.clerk', 5, 2, 'Character/Child', 'down']] },
  soffice: { name: '配信院の出張所(砂時計の町)', things: [['counter', 5, 3, 'desk', {}], ['sign', 8, 3, 'tansu2', { id: 'soffice.board', text: '掲示:「砂時計の日時計は、北・東・南・西の柱を調べた順にそろえる」' }]], npcs: [['soffice.clerk', 5, 2, 'Character/Inspector', 'down']] },
  stent: { name: 'キラ事務所のテント', things: [['tansu', 2, 3, 'tansu', { id: 'stent.t1' }], ['sign', 8, 3, 'tansu2', { id: 'stent.board', text: '企画書の束だ。「完璧な企画」と赤いペンで書かれている。' }]], npcs: [['stent.kira', 5, 3, 'Character/Noble', 'down']] },
};
