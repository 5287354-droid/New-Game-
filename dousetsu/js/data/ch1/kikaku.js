// 第1章の配信企画。key は「ダンジョン:ボス有無」。unlock(sv) が真なら企画会議に並ぶ。
export const KIKAKU = {
  'hajimari:none': { id: 'hajimari:none', dungeon: 'hajimari', name: '初配信:村をおさんぽ', maps: ['hajimari', 'uramori', 'yuhome', 'h4', 'h5', 'h6', 'h7', 'h8', 'inn', 'office'], start: { map: 'hajimari', x: 9, y: 44, dir: 'down' }, boss: false, unlock: () => true },
  'uramori:boss': { id: 'uramori:boss', dungeon: 'uramori', name: '森の奥にボスがいるらしい', maps: ['uramori'], start: { map: 'uramori', x: 3, y: 24, dir: 'right' }, boss: true, night: true, unlock: sv => !!sv.flags.E13 || sv.streams.count >= 1 },
};
