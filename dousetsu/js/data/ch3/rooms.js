// 第3章の室内の定義(maps.js が 10×8 の部屋に組む)
export const ROOMS3 = {
  ginn: { name: '宿「坑夫の湯」', things: [['inn', 4, 3, 'desk', { label: '受付' }], ['tboard', 8, 3, 'sign', { id: 'ginn.board' }], ['bed', 1, 6, null]], npcs: [['ginn.keeper', 4, 2, 'Character/Villager4', 'down']] },
  gshop: { name: '雑貨店(坑夫の店)', things: [['counter2', 5, 3, 'desk', {}], ['shelf', 1, 3, 'shelf', {}], ['shelf', 8, 3, 'shelf2', {}]], npcs: [['gshop.clerk', 5, 2, 'Character/Villager3', 'down']] },
  gA: { name: '空き家(坂の中ほど)', things: [['tansu', 2, 3, 'tansu', { id: 'gA.t1', loot: { item: 'yakusou' } }], ['tansu', 7, 3, 'tansu2', { id: 'gA.t2', loot: { coins: 60 } }], ['pot', 8, 6, 'pot', { id: 'gA.p1' }], ['pot', 1, 6, 'pot2', { id: 'gA.p2' }]], npcs: [] },
  glamp: { name: '灯り守りの家', things: [['tansu', 2, 3, 'tansu', { id: 'glamp.t1', loot: { item: 'mizu' } }], ['sign', 7, 3, 'tansu2', { id: 'glamp.photo', text: '写真立てだ。坑夫たちの集合写真。……ひとり分、すきまが空いている。' }], ['pot', 8, 6, 'pot', { id: 'glamp.p1' }]], npcs: [['glamp.keeper', 5, 4, 'Character/OldMan3', 'down']],
    spots: [{ id: 'g.photo', x: 7, y: 3, kind: 'ghost', name: '灯り守りの家の写真立て(誰も写っていない)', mode: 'thing' }] },
  goffice: { name: '配信院の出張所(くろがね村)', things: [['counter', 5, 3, 'desk', {}]], npcs: [['goffice.clerk', 5, 2, 'Character/Inspector', 'down']] },
};
