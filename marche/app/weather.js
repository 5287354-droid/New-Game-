// weather.js — Open-Meteo (キー不要)。失敗時は null を返し、アプリは手入力で続けられる。
import { todayISO, addDaysISO, daysBetween, weatherLabel } from './util.js';

let _fetch = null;
export function setFetch(fn) { _fetch = fn; }
const doFetch = (...a) => (_fetch || globalThis.fetch)(...a);

async function getJSON(url) {
  try {
    const r = await doFetch(url);
    if (!r || r.ok === false) return null;
    return await r.json();
  } catch (e) { return null; }
}

export async function geocode(name) {
  const q = String(name || '').trim();
  if (!q) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=ja&format=json`;
  const j = await getJSON(url);
  if (!j) return null;
  return (j.results || []).map(r => ({
    name: r.name, address: [r.admin1, r.admin2, r.admin3].filter(Boolean).join(''),
    lat: r.latitude, lon: r.longitude,
  }));
}

const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum';
const r1 = v => (typeof v === 'number' ? Math.round(v * 10) / 10 : null);

function pick(j, source) {
  const d = j && j.daily;
  if (!d || !d.time || !d.time.length) return null;
  const code = d.weather_code ? d.weather_code[0] : null;
  if (code === null || code === undefined) return null;
  return {
    code, label: weatherLabel(code),
    tMax: r1(d.temperature_2m_max && d.temperature_2m_max[0]),
    tMin: r1(d.temperature_2m_min && d.temperature_2m_min[0]),
    precip: r1(d.precipitation_sum && d.precipitation_sum[0]) ?? 0,
    source,
  };
}

const qs = (lat, lon, date) => `latitude=${lat}&longitude=${lon}&start_date=${date}&end_date=${date}&daily=${DAILY}&timezone=Asia%2FTokyo`;

export async function getWeather(lat, lon, dateISO) {
  if (lat === null || lat === undefined || lon === null || lon === undefined || !dateISO) return null;
  const ahead = daysBetween(todayISO(), dateISO);
  if (ahead > 15) return null;
  const forecast = () => getJSON(`https://api.open-meteo.com/v1/forecast?${qs(lat, lon, dateISO)}`);
  if (ahead >= 0) return pick(await forecast(), 'forecast');
  const a = pick(await getJSON(`https://archive-api.open-meteo.com/v1/archive?${qs(lat, lon, dateISO)}`), 'archive');
  if (a) return a;
  // 直近の過去はアーカイブにまだ無いので、予報 API の実況で代用(約3か月前まで)
  if (ahead >= -90) { const f = pick(await forecast(), 'forecast'); if (f) return { ...f, source: 'archive' }; }
  return null;
}
