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
export const SLOT_NAME = { w: '武器', a: '防具', x: '飾り' };
