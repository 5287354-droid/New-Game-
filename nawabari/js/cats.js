/* ねこの絵と図鑑。絵はすべてこの場で描く SVG(100×100 の中に顔ひとつ) */
{
const INK = '#231f36';
const HEAD = 'M13 42 15 11Q16 4 23 8L39 21Q50 18 61 21L77 8Q84 4 85 11L87 42Q95 57 88 72 78 93 50 93 22 93 12 72 5 57 13 42Z';
const W = '#fffaf0', K = '#38344a', O = '#ec8f3c', G = '#9aa0ab', B = '#a8683c', C = '#f3d9ae';
const PAT = {
  none: () => '',
  tabby: d => `<path d="M50 14V38M37 17 40 35M63 17 60 35M4 58 22 61M4 71 21 70M96 58 78 61M96 71 79 70" stroke="${d}" stroke-width="7" stroke-linecap="round" fill="none"/>`,
  tux: d => `<path d="M0 0H100V68Q74 68 50 34 26 68 0 68Z" fill="${d}"/>`,
  calico: (d, e) => `<path d="M0 0H46Q50 34 30 44 12 50 0 44Z" fill="${d}"/><path d="M100 0H66Q58 28 74 42 88 50 100 46Z" fill="${e}"/>`,
  tortie: (d, e) => `<path d="M0 0H40Q30 20 44 34 26 52 0 38ZM60 70Q84 56 100 68V100H52Z" fill="${d}"/><path d="M70 0H100V34Q80 40 72 24ZM10 74Q30 66 34 100H0Z" fill="${e}"/>`,
  point: d => `<path d="M0 0H36L22 30 0 44ZM100 0H64L78 30 100 44Z" fill="${d}"/><ellipse cx="50" cy="70" rx="27" ry="24" fill="${d}"/>`,
  half: d => `<path d="M50 0H100V100H50Z" fill="${d}"/>`,
  stache: d => `<path d="M50 68Q34 60 22 76 36 84 50 74 64 84 78 76 66 60 50 68Z" fill="${d}"/><path d="M0 0H38L18 36 0 40ZM100 0H62L82 36 100 40Z" fill="${d}"/>`,
  brow: d => `<ellipse cx="34" cy="36" rx="8" ry="5" fill="${d}"/><ellipse cx="66" cy="36" rx="8" ry="5" fill="${d}"/>`,
  spot: d => `<circle cx="72" cy="50" r="21" fill="${d}"/><path d="M0 0H38L18 34 0 38Z" fill="${d}"/>`,
  bob: d => `<path d="M0 0H100V56Q88 38 50 38 12 38 0 56Z" fill="${d}"/>`,
  star: d => `<path d="M50 20 55 32 68 33 58 41 61 53 50 46 39 53 42 41 32 33 45 32Z" fill="${d}"/>`,
  moon: d => `<path d="M56 20A14 14 0 1 0 62 42 12 12 0 1 1 56 20Z" fill="${d}"/>`,
  snow: d => `<path d="M50 0Q42 40 28 62 14 78 0 80V100H100V80Q86 78 72 62 58 40 50 0Z" fill="${d}"/>`,
};
const s = `stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const ACC = {
  bell: `<path d="M20 84Q50 104 80 84" stroke="#d8392b" stroke-width="9" fill="none" stroke-linecap="round"/><circle cx="50" cy="92" r="8" fill="#f7c331" ${s}/>`,
  band: `<path d="M12 36Q50 20 88 36L87 26Q50 11 13 26Z" fill="${W}" ${s}/><circle cx="50" cy="23" r="5" fill="#d8392b"/>`,
  fish: `<path d="M22 78Q40 66 60 78L76 69V91L60 83Q40 94 22 80Z" fill="#7fb6d6" ${s}/><circle cx="33" cy="78" r="2.6" fill="${INK}"/>`,
  leaf: `<path d="M50 20Q30 8 46 -2 70 0 50 20Z" fill="#6fae4f" ${s}/>`,
  cap: `<path d="M18 27Q50 -14 82 27Z" fill="#2f5fa8" ${s}/><path d="M10 29Q50 17 90 29" fill="none" ${s} stroke-width="7"/>`,
  scarf: `<path d="M16 80Q50 100 84 80L82 95Q50 106 18 95Z" fill="#2f9c7c" ${s}/>`,
  glass: `<circle cx="33" cy="54" r="13" fill="none" ${s}/><circle cx="67" cy="54" r="13" fill="none" ${s}/><path d="M46 53H54" ${s}/>`,
  shade: `<path d="M17 46H47L44 62Q32 68 22 62ZM53 46H83L78 62Q68 68 56 62Z" fill="${INK}"/><path d="M10 47H90" ${s}/>`,
  flower: `<g fill="#f3889f" ${s} stroke-width="3"><circle cx="75" cy="15" r="6"/><circle cx="86" cy="22" r="6"/><circle cx="82" cy="34" r="6"/><circle cx="69" cy="34" r="6"/><circle cx="65" cy="22" r="6"/></g><circle cx="76" cy="25" r="5" fill="#f7c331"/>`,
  crown: `<path d="M30 21 26 -2 40 9 50 -6 60 9 74 -2 70 21Z" fill="#f7c331" ${s}/>`,
  patch: `<path d="M12 34 84 62" ${s}/><path d="M54 44H80V60Q67 70 54 60Z" fill="${INK}"/>`,
  buoy: `<path d="M18 82Q50 102 82 82" stroke="#fffaf0" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M30 88 36 92M64 92 70 88" stroke="#d8392b" stroke-width="12"/>`,
};
const EYE = {
  open: c => `<ellipse cx="33" cy="54" rx="8.5" ry="9.5" fill="${c}" stroke="${INK}" stroke-width="3"/><ellipse cx="67" cy="54" rx="8.5" ry="9.5" fill="${c}" stroke="${INK}" stroke-width="3"/><ellipse cx="33" cy="54" rx="3.4" ry="7" fill="${INK}"/><ellipse cx="67" cy="54" rx="3.4" ry="7" fill="${INK}"/>`,
  shut: (c, l) => `<path d="M24 54Q33 62 42 54M58 54Q67 62 76 54" fill="none" stroke="${l}" stroke-width="5" stroke-linecap="round"/>`,
  glad: (c, l) => `<path d="M24 58Q33 46 42 58M58 58Q67 46 76 58" fill="none" stroke="${l}" stroke-width="5" stroke-linecap="round"/>`,
  half: c => `<path d="M24 52H42Q42 63 33 63 24 63 24 52ZM58 52H76Q76 63 67 63 58 63 58 52Z" fill="${c}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M33 52V62M67 52V62" stroke="${INK}" stroke-width="5"/>`,
};
// [名前, 地の色, もよう, 色1, 色2, 目, 目の色, 持ち物, ひとこと]
const RAW = [
  ['ちゃた', O, 'tabby', '#c4611f', '', 'open', '#f5e27a', '', '路地裏の顔役。室外機の上は、朝の8時まで予約ずみ。'],
  ['しろまる', W, 'none', '', '', 'shut', '#8ec7e8', '', '日なたでとける。起こすと、もっとのびる。'],
  ['くつした', W, 'tux', K, '', 'open', '#f7c331', '', '足先だけ白い。左前だけ、長めのくつした。'],
  ['きなこ', C, 'none', '', '', 'glad', '#f7c331', 'bell', '鈴が鳴るので、かくれんぼが苦手。'],
  ['はい', G, 'tabby', '#666c7c', '', 'half', '#bfe07a', '', 'いつも眠そう。でも、にぼしの袋の音は聞きのがさない。'],
  ['ミケ番頭', W, 'calico', O, K, 'glad', '#f7c331', 'band', '魚屋の開店を、だれより早く知っている。'],
  ['さば助', G, 'tabby', '#59627a', '', 'open', '#f5e27a', 'fish', 'くわえているのは、もらった魚。本人はそう言っている。'],
  ['コロッケ', '#d99a52', 'spot', B, '', 'open', '#cfe88a', '', '肉屋の前で待つこと2時間。根性がある。'],
  ['めがね', W, 'bob', K, '', 'open', '#ffffff', 'glass', '本屋に住む。むずかしい棚の上がお気に入り。'],
  ['花子', C, 'calico', B, O, 'glad', '#f7c331', 'flower', '花屋の看板ねこ。くしゃみが多い。'],
  ['まろ', W, 'brow', K, '', 'half', '#e8c45a', '', '境内で一番の古株。まゆで返事をする。'],
  ['おみくじ', W, 'star', '#d8392b', '', 'open', '#f7c331', '', '額に星。なでると中吉くらいの一日になる。'],
  ['どんぐり', B, 'tortie', '#6d4024', O, 'open', '#cfe88a', 'leaf', '葉っぱを乗せれば、見えなくなると思っている。'],
  ['こま', G, 'snow', W, '', 'open', '#f7c331', 'bell', '狛犬の台に座る。ねこなのに、だれも気づかない。'],
  ['ぬれえん', C, 'point', B, '', 'shut', '#8ec7e8', '', '雨の日は縁側の下。晴れの日も縁側の下。'],
  ['船長', G, 'bob', '#5b6478', '', 'open', '#f7c331', 'cap', '船には乗らない。酔うから。'],
  ['うきわ', O, 'snow', W, '', 'glad', '#f7c331', 'buoy', '泳げないけれど、準備はいつも万全。'],
  ['灯台もり', W, 'half', '#e8b04a', '', 'open', '#8ec7e8', '', '霧の朝だけ鳴く。船がそれで曲がるらしい。'],
  ['いわし', '#7f9bb5', 'tabby', '#48647f', '', 'half', '#f5e27a', '', '背中の模様が魚そっくり。カモメに二度見される。'],
  ['きり', '#dfe3e8', 'none', '', '', 'half', '#8ec7e8', 'scarf', '霧の日は、目とマフラーだけが歩いている。'],
  ['かわら', '#6c7488', 'none', '', '', 'open', '#f7c331', '', '屋根と同じ色。大工さんが何度も踏みかけた。'],
  ['ひげだんしゃく', W, 'stache', K, '', 'half', '#cfe88a', '', '二匹で歩くときは、かならず半歩前。'],
  ['ゆうやけ', '#e8705a', 'snow', '#f9c9a0', '', 'glad', '#f7c331', '', '夕方だけ屋根にいる。朝の姿は、だれも知らない。'],
  ['ふたご・あ', K, 'none', '', '', 'open', '#f7c331', '', 'ふたごの姉。妹とは、となり合わない約束。'],
  ['ふたご・うん', W, 'none', '', '', 'open', '#f7c331', '', 'ふたごの妹。姉の返事を、先にしてしまう。'],
  ['集会長', K, 'snow', '#8a8799', '', 'half', '#f7c331', 'crown', '議題はいつも「にぼしについて」。'],
  ['眼帯', G, 'tortie', K, '#c9ccd4', 'open', '#e8705a', 'patch', '眼帯の下も、ふつうに見えている。'],
  ['よあかし', '#4a4a86', 'moon', '#f7e08a', '', 'open', '#f7e08a', '', '額の月は、満月の夜に少し太る。'],
  ['グラサン', O, 'tux', K, '', 'open', '#fff', 'shade', '夜なのにかけている。だから、よくぶつかる。'],
  ['ぬし', W, 'calico', '#d8392b', '#f7c331', 'glad', '#f7c331', 'crown', 'この町のなわばりを、ぜんぶ覚えている。'],
];
const lum = h => { const x = parseInt(h.slice(1), 16); return (x >> 16) * .3 + (x >> 8 & 255) * .59 + (x & 255) * .11; };
window.CATS = RAW.map(r => ({ name: r[0], note: r[8] }));
window.catSVG = function (i, cls = '') { // 中身だけ(<g>)。外側の svg に入れて使う
  const [, base, pat, d, e, eye, ec, acc] = RAW[i];
  const darkFace = lum(['tux', 'none'].includes(pat) ? (pat === 'tux' ? W : base) : base) < 110, line = darkFace ? '#fff6df' : INK;
  return `<g class="${cls}"><path d="${HEAD}" fill="${base}"/><g clip-path="url(#catHead)">${PAT[pat](d, e)}<path d="M20 30 22 16 34 26ZM80 30 78 16 66 26Z" fill="#f3a1a8"/><path d="M50 93Q80 93 90 66 96 80 80 100H40Z" fill="${INK}" opacity=".13"/></g>`
    + `<path d="${HEAD}" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>${EYE[eye](ec, pat === 'tux' || pat === 'half' || pat === 'bob' ? (pat === 'tux' ? '#fff6df' : INK) : line)}`
    + `<path d="M45 66H55L50 71Z" fill="#e0606c" stroke="${line}" stroke-width="2" stroke-linejoin="round"/><path d="M50 71V75M41 76Q46 82 50 75 54 82 59 76" fill="none" stroke="${line}" stroke-width="3" stroke-linecap="round"/>${ACC[acc] || ''}</g>`;
};
window.catHeadPath = HEAD;
}
