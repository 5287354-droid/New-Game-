// 全章のマップの置き場。MAPS は章の登録表(chapters.js)が registerChapter() のたびに中身を足す同じ 1 つの辞書。
// マップの部品は mapkit.js、章ごとの地形は data/chN/maps.js。
export { G, DIRV, DIRS, OPP, walkable } from './mapkit.js';
import { MAPS } from './registry.js';
import './chapters.js';
export { MAPS };
export function mapOf(id) { return MAPS[id]; }
