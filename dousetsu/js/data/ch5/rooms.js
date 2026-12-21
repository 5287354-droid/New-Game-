// 第5章の室内の定義(maps.js が 10×8 の部屋に組む)。夜更の町の 4 軒。
export const ROOMS5 = {
  yinn: { name: '宿「よふかし亭」', things: [['inn', 4, 3, 'desk', { label: '受付' }], ['tboard', 8, 3, 'sign', { id: 'yinn.board' }], ['bed', 1, 6, null]], npcs: [['yinn.keeper', 4, 2, 'Character/Villager4', 'down']] },
  ystore: { name: '24 時間の雑貨屋', things: [['counter2', 5, 3, 'desk', {}], ['shelf', 1, 3, 'shelf', {}], ['shelf', 8, 3, 'shelf2', {}], ['pot', 8, 6, 'pot', { id: 'ystore.p1' }]], npcs: [['ystore.clerk', 5, 2, 'Character/Villager3', 'down']] },
  ystall: { name: 'チップの夜店', things: [['counter2', 5, 3, 'desk', {}], ['tansu', 2, 3, 'tansu', { id: 'ystall.t1', loot: { item: 'nemuke' } }]], npcs: [['ystall.clerk', 5, 2, 'Character/Child', 'down']] },
  yoffice: { name: '配信院の夜間窓口', things: [['counter', 5, 3, 'desk', {}], ['sign', 8, 3, 'tansu2', { id: 'yoffice.board', text: '掲示:「塔の到達階 先人たち:キラ 100F / ルナ 50F / 名のない配信者たち 数知れず」' }]], npcs: [['yoffice.clerk', 5, 2, 'Character/Inspector', 'down']] },
};
