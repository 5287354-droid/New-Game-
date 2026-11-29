// util.js — 日付・季節・曜日・祝日・金額表示・uid (DOM を触らない)

export const SEASON_LABEL = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
export const WEEKDAY_LABEL = ['日', '月', '火', '水', '木', '金', '土'];
export const DEFAULT_SEASONS = { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] };

let _seq = 0;
export function uid() {
  _seq = (_seq + 1) % 46656;
  const r = Math.random().toString(36).slice(2, 8);
  return Date.now().toString(36) + r + _seq.toString(36);
}

const p2 = n => String(n).padStart(2, '0');
export function toISODate(d) { return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
export function todayISO() { return toISODate(new Date()); }
export function nowISO() { return new Date().toISOString(); }

function parts(dateISO) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateISO || ''));
  if (!m) return null;
  return { y: +m[1], m: +m[2], d: +m[3] };
}
const utc = (y, m, d) => Date.UTC(y, m - 1, d);
export function addDaysISO(dateISO, n) {
  const p = parts(dateISO);
  const t = new Date(utc(p.y, p.m, p.d) + n * 86400000);
  return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}`;
}
export function daysBetween(aISO, bISO) {
  const a = parts(aISO), b = parts(bISO);
  return Math.round((utc(b.y, b.m, b.d) - utc(a.y, a.m, a.d)) / 86400000);
}
export function monthOf(dateISO) { const p = parts(dateISO); return p ? p.m : null; }
export function yearOf(dateISO) { const p = parts(dateISO); return p ? p.y : null; }

export function weekdayOf(dateISO) {
  const p = parts(dateISO);
  return new Date(utc(p.y, p.m, p.d)).getUTCDay();
}

export function seasonOf(dateISO, seasons = DEFAULT_SEASONS) {
  const m = monthOf(dateISO);
  const s = seasons || DEFAULT_SEASONS;
  for (const k of ['spring', 'summer', 'autumn', 'winter']) {
    if ((s[k] || []).includes(m)) return k;
  }
  for (const k of ['spring', 'summer', 'autumn', 'winter']) {
    if (DEFAULT_SEASONS[k].includes(m)) return k;
  }
  return 'spring';
}

// ---- 祝日 (2020–2035) ----
const key = (y, m, d) => `${y}-${p2(m)}-${p2(d)}`;
function nthMonday(y, m, n) {
  const first = new Date(utc(y, m, 1)).getUTCDay();
  return 1 + ((8 - first) % 7) + (n - 1) * 7;
}
function vernal(y) { return Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4)); }
function autumnal(y) { return Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4)); }

const _hcache = new Map();
function holidaysOfYear(y) {
  if (_hcache.has(y)) return _hcache.get(y);
  const map = new Map(); // dateISO -> 名前
  const add = (m, d, name) => map.set(key(y, m, d), name);
  add(1, 1, '元日');
  add(1, nthMonday(y, 1, 2), '成人の日');
  add(2, 11, '建国記念の日');
  add(2, 23, '天皇誕生日');
  add(3, vernal(y), '春分の日');
  add(4, 29, '昭和の日');
  add(5, 3, '憲法記念日');
  add(5, 4, 'みどりの日');
  add(5, 5, 'こどもの日');
  if (y === 2020) add(7, 23, '海の日');
  else if (y === 2021) add(7, 22, '海の日');
  else add(7, nthMonday(y, 7, 3), '海の日');
  if (y === 2020) add(8, 10, '山の日');
  else if (y === 2021) add(8, 8, '山の日');
  else add(8, 11, '山の日');
  add(9, nthMonday(y, 9, 3), '敬老の日');
  add(9, autumnal(y), '秋分の日');
  if (y === 2020) add(7, 24, 'スポーツの日');
  else if (y === 2021) add(7, 23, 'スポーツの日');
  else add(10, nthMonday(y, 10, 2), 'スポーツの日');
  add(11, 3, '文化の日');
  add(11, 23, '勤労感謝の日');
  const base = [...map.keys()].sort();
  // 振替休日: 日曜の祝日 → 次の祝日でない日
  for (const k of base) {
    const p = parts(k);
    if (weekdayOf(k) === 0) {
      let t = addDaysISO(k, 1);
      while (map.has(t)) t = addDaysISO(t, 1);
      map.set(t, '振替休日');
    }
  }
  // 国民の休日: 前後が祝日にはさまれた平日(日曜除く)
  for (const k of base) {
    const t = addDaysISO(k, 1), n = addDaysISO(k, 2);
    if (!map.has(t) && map.has(n) && weekdayOf(t) !== 0 && parts(t).y === y) map.set(t, '国民の休日');
  }
  _hcache.set(y, map);
  return map;
}
export function holidayName(dateISO) {
  const p = parts(dateISO);
  if (!p || p.y < 2020 || p.y > 2035) return null;
  return holidaysOfYear(p.y).get(key(p.y, p.m, p.d)) || null;
}
export function isHoliday(dateISO) { return holidayName(dateISO) !== null; }

export function dayType(dateISO) {
  const w = weekdayOf(dateISO);
  if (w === 0 || isHoliday(dateISO)) return 'sunday_holiday';
  if (w === 6) return 'saturday';
  return 'weekday';
}

export function yen(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '—';
  const v = Math.round(Number(n));
  return (v < 0 ? '-' : '') + Math.abs(v).toLocaleString('en-US') + '円';
}

export function toMinutes(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
  return m ? +m[1] * 60 + +m[2] : null;
}
export function minutesBetween(a, b) {
  const x = toMinutes(a), y = toMinutes(b);
  if (x === null || y === null) return 0;
  let d = y - x;
  if (d < 0) d += 1440;
  return d;
}
export function hourOf(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.getHours();
}
export function hhmmOf(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export function weatherLabel(code) {
  if (code === null || code === undefined || code === '') return null;
  const c = Number(code);
  if (c <= 1) return '晴れ';
  if (c <= 3) return 'くもり';
  if (c === 45 || c === 48) return '霧';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return '雪';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95) return '雨';
  return 'くもり';
}
export const WEATHER_CODE_OF_LABEL = { '晴れ': 0, 'くもり': 3, '雨': 61, '雪': 71, '霧': 45 };

export function tempBand(tMax) {
  if (tMax === null || tMax === undefined || Number.isNaN(Number(tMax))) return null;
  const t = Number(tMax);
  if (t < 10) return '〜10℃';
  if (t < 20) return '10〜20℃';
  if (t < 25) return '20〜25℃';
  if (t < 30) return '25〜30℃';
  return '30℃〜';
}
