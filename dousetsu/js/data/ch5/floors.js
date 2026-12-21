// 階の表(CH5 §0.1・§3.1)。DOM を知らない。どの階が何か・区・解禁・案内板の飛び先。
export const TOP = 100;
export const SPECIAL = { 25: 'big25', 50: 'big50', 75: 'big75', 100: 'roof' };
export function floorKind(n) {
  if (n <= 1) return 'f1';
  if (SPECIAL[n]) return SPECIAL[n];
  if (n % 10 === 0) return 'relay';
  return 'gen';
}
export const isRelay = n => floorKind(n) === 'relay' || n === 50;      // 昇降機に登録される階(50F は中継を兼ねる)
export const RELAYS = [10, 20, 30, 40, 50, 60, 70, 80, 90];
export const relayType = n => ({ 10: 'A', 40: 'A', 70: 'A', 20: 'B', 60: 'B', 90: 'B', 30: 'C', 80: 'C' })[n] || 'A';
export const zoneOf = n => Math.min(10, Math.max(1, Math.ceil(n / 10)));
// 必ず止まる階(非常階段・落とし穴・昇降機で、とばさない階)
export const mandatory = n => n % 10 === 0 || n === 25 || n === 75 || n >= TOP;
// 非常階段で 2 階とばす。とばす途中に必ず止まる階があればそこで止まる
export function skipTarget(f) { if (f >= 98) return f + 1; for (let k = f + 1; k <= f + 2; k++) if (mandatory(k)) return k; return f + 2; }
export const EMERG_OK = f => f >= 1 && f <= 97 && !SPECIAL[f] && f % 10 !== 0;     // 98・99F と大階・中継からは使えない
export const FLOOR_SIZE = [null, [24, 20], [26, 22], [28, 22], [30, 24], [32, 26], [34, 26], [36, 28], [38, 30], [40, 32], [42, 34]];
// 階の型(種つきの階):解禁の区
export const FLOOR_TYPES = [
  { id: 'plain', name: 'ふつうの階', zone: 1 }, { id: 'key', name: '鍵の階', zone: 1 }, { id: 'belt', name: '動く歩道の階', zone: 2 }, { id: 'dark', name: '暗い階', zone: 2 },
  { id: 'maze', name: '迷路の階', zone: 3 }, { id: 'pit', name: '落とし穴の階', zone: 3 }, { id: 'broadcast', name: '管理人の放送の階', zone: 4 }, { id: 'bamboo', name: '竹林の階', zone: 5 },
  { id: 'twin', name: '双子の階', zone: 6 }, { id: 'star', name: '星の階', zone: 7 }, { id: 'reverse', name: '逆さの階', zone: 8 }, { id: 'clock', name: '時計の階', zone: 9 },
];
export const ADJ = ['静かな', 'よく鳴る', '眠たげな', '古びた', '迷子の', '冷たい', '暖かい', 'ささやく', '傾いた', 'まよなかの', '遠い', '白い', '黒い', '長い', '低い', '高い', '軽い', '重い', '青い', '銀の', '乾いた', '濡れた', '眩しい', '薄暗い', 'ひそやかな', '賑やかな', '忘れられた', '見慣れた', '果てしない', '小さな', '丸い', '四角い', '深い', '浅い', '甘い', '苦い', '懐かしい', '新しい', '黄ばんだ', '揺れる'];
// 寄り道の小部屋 12 型(CH5 §3.3)。bands = その時間帯だけ(null = いつも)
export const SIDE_TYPES = [
  { id: 'treasure', name: '宝物庫', icon: '宝', bands: null }, { id: 'lair', name: '強敵の巣', icon: '敵', bands: null }, { id: 'rest', name: '休憩室', icon: '休', bands: null },
  { id: 'night', name: '夜景の窓', icon: '窓', bands: null }, { id: 'nagare', name: '流れ星の窓', icon: '星', bands: ['ushi'] }, { id: 'asayake', name: '朝焼けの窓', icon: '朝', bands: ['ake', 'asa'], minTT: 420 },
  { id: 'tsuki', name: '月の階', icon: '月', bands: ['shinya', 'ushi'] }, { id: 'uta', name: '歌の階', icon: '歌', bands: null }, { id: 'graffiti', name: '落書きの壁', icon: '書', bands: null },
  { id: 'uranai', name: '占いの部屋', icon: '占', bands: ['shinya', 'ushi', 'ake'] }, { id: 'nisshi', name: '管理人の日誌', icon: '誌', bands: null }, { id: 'senjin', name: '先人の配信部屋', icon: '先', bands: null },
];
export const sideDef = id => SIDE_TYPES.find(s => s.id === id);
export const sideOpen = (def, band, tt = 0) => (!def.bands || def.bands.includes(band)) && !(def.minTT && band === 'ake' && tt < def.minTT);
export const NISSHI_ZONES = [3, 5, 7, 9];
// 塔の雑魚(CH5 §6.1)。区 1〜2 = フクロウ・バット・スライム・ネズミ/区 3〜5 = +芽・ガ・ミミック/区 6〜10 = +若竹
export const ENEMY_POOL = [['yofukuro', 'oyatsu', 'madoromi', 'yashoku'], ['yofukuro', 'madoromi', 'yashoku', 'take'], ['madoromi', 'take', 'yuga', 'mimic24'], ['take', 'yuga', 'mimic24', 'wakatake'], ['yuga', 'mimic24', 'wakatake', 'take']];
export const poolOf = zone => ENEMY_POOL[Math.min(ENEMY_POOL.length - 1, Math.floor((zone - 1) / 2))];
export const LOOT = ['yakusou', 'kanpan', 'mizu', 'dokukeshi', 'nemuke', 'kitsuke'];
export const BROADCAST = ['会心なし', '回復 2 倍', '敵が 2 倍', 'コメントが逆再生', '経験 1.5 倍', '眠気 2 倍', '逃げられない', '撮れ高 2 倍'];
// 10 階ごとの床と壁の色の組(4×4 から 10 通り)
const FL = ['#3b3a4a', '#3a4a48', '#4a3f3a', '#40384a'], WL = ['#1b1c26', '#16222a', '#241b1b', '#1f1a28'];
export const paintOf = zone => ({ fl: FL[(zone - 1) % 4], wl: WL[Math.floor((zone - 1) / 3) % 4] });
// 塔の数値のうち、地図づくりが使うもの(params.js の P.tower と同じ値。params の読みこみ順に頼らないよう、ここにも置く。テストで一致を確かめる)
export const K = { retry: 20, eventP: 0.25, emerg: 0.12, side: 0.45 };
