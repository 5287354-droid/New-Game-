// 章のデータの入れ物(何も import しない)。chapters.js の registerChapter() が、章ごとのデータをここへ足す。
// 外から見える名前(MAPS / ENEMIES / ODAI など)は、どれも「同じ 1 つの辞書・配列」。章を足しても参照は変わらない。
export const MAPS = {};          // 地図 id → MapB
export const ENEMIES = {};       // 敵 id → 数値
export const ODAI = [];          // 通常のお題
export const ODAI_BOSSES = [];   // ボスのお題(章ごと)
export const ITEMS = {};         // 道具
export const EQUIP = {};         // 装備(武器 w / 防具 a / 飾り x)
export const KIKAKU = {};        // 配信企画
export const TALK = {};          // 村人の会話(npc id → 関数)
export const PICO_INN = [];      // 宿屋のピコとの会話
export const CHAPTERS = {};      // 章番号 → 章データ
export const MAP_CH = {};        // 地図 id → その地図をつくった章の番号(いまの章 g.cur() を、居る場所から決める)
export const BATTLE_EXT = {};    // 敵 id → 戦闘の特別ルール(章のデータが足す。battle.js が引く)
export const SCENES = [];        // 締めの会話(scenes.js の形)。章の並び順に出る
export const CHOICES = {};       // 選択の表 id → 中身(choice.js の形)。章の choices と registerChoices が足す
export const SLOT_NAME = { w: '武器', a: '防具', x: '飾り' };
// 常連(§4.7)。第2章以降の常連は、章の登録(chapters.js)が regulars を足す
export const REGULARS = {
  nanashi: { name: '名無しの村人', color: '#9fd3c7', join: 'start' },
  haha: { name: 'はは', color: '#f2b8c6', join: 'start' },
  mayoi: { name: 'まよい人', color: '#c9c3ff', join: 'start' },
  migihidari: { name: 'みぎひだり', color: '#ffd35c', join: 'E09' },
  odaijin: { name: 'おだいじん', color: '#ffb84d', join: 'boss' },
  yakin: { name: 'ふくろう夜勤', color: '#8fb4ff', join: 'E15' },
};
