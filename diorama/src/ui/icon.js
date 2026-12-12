// 魔物の小さな印(一覧のアイコン)。説明書の線画: 体の型の形 + 種の色 + 全種共通のガラス玉の目。
// 体の型は MonView.body、なければ種の名前から引く(data/monsters.json を自分で読む。setSpecies で渡してもよい)。
import { h } from './dom.js';

const SPECIES = new Map();   // name / id → { body, color, mat }
/** 種の一覧を渡す(monsters.json の species)。なくても data/monsters.json を自分で読みにいく */
export function setSpecies(list) { for (const s of list || []) { const v = { body: s.body, color: s.color, mat: s.mat, accent: s.accent }; SPECIES.set(s.name, v); SPECIES.set(s.id, v); } }
try {
  fetch(new URL('../../data/monsters.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((d) => d && !SPECIES.size && setSpecies(d.species)).catch(() => {});
} catch (e) { /* node など */ }

// viewBox 0 0 48 48。体の形(線画)。目の位置 [lx, ly, rx, ry]
const BODY = {
  maru: { d: 'M24 7c10 0 17 7 17 17s-7 17-17 17S7 34 7 24 14 7 24 7z', eyes: [18, 22, 30, 22] },
  shizuku: { d: 'M24 4c6 9 15 16 15 25a15 15 0 0 1-30 0c0-9 9-16 15-25z', eyes: [19, 28, 29, 28] },
  yotsuashi: { d: 'M8 20c0-5 4-8 9-8h14c5 0 9 3 9 8v10c0 2-1 3-3 3v7h-5v-7H16v7h-5v-7c-2 0-3-1-3-3z', eyes: [18, 21, 30, 21] },
  tori: { d: 'M22 8c9 0 15 6 15 14 0 3-1 5-2 7l9 4-10 2c-3 4-7 6-12 6-8 0-14-6-14-15S13 8 22 8z', eyes: [18, 20, 27, 20], extra: '<path d="M12 22l-6 3 6 2" class="ln"/>' },
  hebi: { d: 'M30 6c6 0 10 4 10 9s-4 9-10 9h-4c-3 0-4 2-4 3s1 3 4 3h8c4 0 7 3 7 6s-3 6-7 6H12c-4 0-6-2-6-5s2-5 6-5h8c3 0 4-2 4-3s-1-3-4-3c-6 0-9-4-9-9s5-11 19-11z', eyes: [27, 13, 35, 13] },
  ningyo: { d: 'M24 4c6 0 10 4 10 9s-4 9-10 9-10-4-10-9 4-9 10-9zM14 25h20l3 15h-6l-1 4h-4v-4h-4v4h-4l-1-4h-6z', eyes: [20, 13, 28, 13] },
};

/**
 * 小さな印を作る。
 * @param {{body?:string, species?:string, name?:string, color?:string, mat?:string, down?:boolean, shiny?:boolean}} m
 * @param {number} [size] px
 */
export function monIcon(m, size = 40) {
  const info = SPECIES.get(m.species) || SPECIES.get(m.sp) || SPECIES.get(m.name) || {};
  const body = BODY[m.body || info.body] || BODY.maru;
  const color = m.color || info.color || '#d8d2c4';
  const [lx, ly, rx, ry] = body.eyes;
  const eye = (x, y) => m.down
    ? `<path d="M${x - 3} ${y - 3}l6 6M${x + 3} ${y - 3}l-6 6" class="ln"/>`
    : `<circle cx="${x}" cy="${y}" r="3.6" class="eye"/><circle cx="${x - 1.1}" cy="${y - 1.2}" r="1.2" class="hl"/>`;
  const svg = `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">
    <path d="${body.d}" class="bd" style="fill:${color}"/>
    <path d="${body.d}" class="sh" />
    ${body.extra || ''}${eye(lx, ly)}${eye(rx, ry)}</svg>`;
  return h('span', { class: 'ui-icon' + (m.down ? ' is-down' : ''), style: { width: size + 'px', height: size + 'px' }, html: svg });
}
