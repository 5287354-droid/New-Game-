// DOM の小道具。木の札・貼り紙・のれん
import { SHEET, INDEX } from './portraits.js';
const sheetUrl = new URL('../../assets/portraits.webp', import.meta.url).href;
/** 焼いておいた絵の一覧から 1 こま。key = 種類('*' は色ちがい)、'nushi:gin'、'kazari:suzu' */
export function pic(key, alt = '') {
  const i = INDEX[key] ?? INDEX[key.split(/[*]/)[0]] ?? INDEX.wakin;
  const at = `${(i % SHEET.cols) / (SHEET.cols - 1) * 100}% ${Math.floor(i / SHEET.cols) / (SHEET.rows - 1) * 100}%`;
  return el('span', { class: 'pic', role: 'img', 'aria-label': alt, 'data-key': key, style: `--pic:url("${sheetUrl}");--at:${at};--sheet:${SHEET.cols * 100}% ${SHEET.rows * 100}%` });
}
export const loadSheet = () => { const img = new Image(); img.src = sheetUrl; return img.decode().catch(() => {}); };
export const $ = (s, r = document) => r.querySelector(s);
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter((c) => c != null && c !== false));
  return e;
}

// 日本語の文は、句読点とかぎ括弧の前後で折る(語の途中で次の行に行かない)
export const phrased = (s) => String(s).split(/(?<=[、。」])(?!」)|(?=「)/).filter(Boolean).map((t) => el('span', { class: 'ph' }, t));

let audioRef = null;
export const bindAudio = (a) => { audioRef = a; };
/** 木の札のボタン */
export function fuda(label, onclick, cls = '') {
  return el('button', { class: 'fuda ' + cls, type: 'button', onclick: (e) => { e.stopPropagation(); audioRef?.play(cls.includes('main') ? 'ui_ok' : 'ui_tap'); onclick(e); } }, el('span', {}, label));
}

// 和紙のふちがちぎれた形。clip-path の多角形を作る
export function torn(node, amp = 4, seed = Math.random() * 1000) {
  let a = seed;
  const r = () => { a = (a * 16807 + 11) % 2147483647; return (a % 1000) / 1000; };
  const pts = [], n = 22;
  const d = () => (r() * amp).toFixed(1) + 'px';
  for (let i = 0; i <= n; i++) pts.push(`${(i / n * 100).toFixed(2)}% ${d()}`);
  for (let i = 1; i <= n; i++) pts.push(`calc(100% - ${d()}) ${(i / n * 100).toFixed(2)}%`);
  for (let i = n - 1; i >= 0; i--) pts.push(`${(i / n * 100).toFixed(2)}% calc(100% - ${d()})`);
  for (let i = n - 1; i >= 1; i--) pts.push(`${d()} ${(i / n * 100).toFixed(2)}%`);
  node.style.clipPath = `polygon(${pts.join(',')})`;
  return node;
}
/** 貼り紙。影は clip されないように外の枠に付ける */
export function paper(cls, ...kids) {
  const sheet = torn(el('div', { class: 'sheet' }, ...kids), 5);
  return el('div', { class: 'paper ' + cls }, sheet);
}

export const coinSvg = (size = 28) => `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#e9b44c" stroke="#7a5214" stroke-width="1.5"/><circle cx="16" cy="16" r="11.5" fill="none" stroke="#a8761f" stroke-width="1"/><rect x="11.5" y="11.5" width="9" height="9" fill="#3a2608" stroke="#f6d488" stroke-width="1.2"/><path d="M6 11a11 11 0 0 1 8-6.5" fill="none" stroke="#fff0bd" stroke-width="1.6" stroke-linecap="round"/></svg>`;
export const fishSvg = (fill = '#e9b44c', w = 30) => `<svg width="${w}" height="${w * 0.6}" viewBox="0 0 40 24" aria-hidden="true"><path d="M3 12c5-9 17-10 23-2 4-4 8-6 12-7-2 5-2 13 0 18-4-1-8-3-12-7-6 8-18 7-23-2z" fill="${fill}"/><circle cx="10" cy="10" r="1.6" fill="#221a18"/></svg>`;
