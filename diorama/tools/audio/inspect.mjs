// 耳の代わりに数字で確かめる。全曲(1ループ+継ぎ目)・全ジングル・全効果音を OfflineAudioContext で書き出し、
// ピーク・RMS・LUFS 近似・無音・継ぎ目のクリック・長さを表にする。
//   node tools/audio/inspect.mjs [--out=docs/sound] [--json]   (ポート 8105 で自前の配信、Playwright が要る)
// 出力: docs/sound/report.md(表)・report.json・waveforms.svg・levels.svg・wav/*.wav(モノ 22.05kHz。曲は継ぎ目の前後だけ)
//       tests/audio_levels.json(数値のテストが読む基準)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const OUT = path.join(ROOT, args.out || 'docs/sound');
const PORT = 8105;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('ページのエラー:', e.message));
await page.goto(`http://localhost:${PORT}/tools/audio/listen.html`);
await page.waitForFunction(() => window.__audio);

const R = await page.evaluate(async () => {
  const A = window.__audio;
  const db = (x) => (x > 0 ? 20 * Math.log10(x) : -200);
  // ---- K 特性(BS.1770)の2段フィルタで LUFS 近似 ----
  const kfilt = (x, sr) => {
    const bq = (b, a, d) => { const y = new Float32Array(d.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i++) { const v = b[0] * d[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = d[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
    let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    let K = Math.tan(Math.PI * f0 / sr), Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
    const s1b = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], s1a = [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
    f0 = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan(Math.PI * f0 / sr); a0 = 1 + K / Q + K * K;
    return bq([1, -2, 1], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0], bq(s1b, s1a, x));
  };
  const lufs = (buf) => {
    const sr = buf.sampleRate, ch = [0, 1].map((c) => kfilt(buf.getChannelData(c), sr));
    const blk = Math.min(Math.floor(0.4 * sr), ch[0].length), hop = Math.max(1, Math.floor(0.1 * sr));
    const z = [];
    for (let i = 0; i + blk <= ch[0].length; i += hop) { let s = 0; for (let c = 0; c < 2; c++) for (let j = i; j < i + blk; j++) s += ch[c][j] * ch[c][j]; z.push(s / blk); }
    const L = (m) => -0.691 + 10 * Math.log10(m);
    const g1 = z.filter((m) => L(m) > -70);
    if (!g1.length) return -200;
    const ref = L(g1.reduce((a, b) => a + b, 0) / g1.length) - 10;
    const g2 = g1.filter((m) => L(m) > ref);
    return L(g2.reduce((a, b) => a + b, 0) / Math.max(1, g2.length));
  };
  const WIN = 0.05;
  const wins = (buf) => {
    const Lc = buf.getChannelData(0), Rc = buf.getChannelData(1), w = Math.floor(buf.sampleRate * WIN), out = [];
    for (let i = 0; i + w <= Lc.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += Lc[j] * Lc[j] + Rc[j] * Rc[j]; out.push(db(Math.sqrt(s / (2 * w)))); }
    return out;
  };
  const peakOf = (buf) => { let p = 0; for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > p) p = a; } } return db(p); };
  // 鳴っている部分(-60dB より大きい窓)の RMS
  const rmsGated = (buf, from = 0) => {
    const Lc = buf.getChannelData(0), Rc = buf.getChannelData(1), w = Math.floor(buf.sampleRate * WIN);
    let sum = 0, n = 0;
    for (let i = Math.floor(from * buf.sampleRate); i + w <= Lc.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += Lc[j] * Lc[j] + Rc[j] * Rc[j]; if (s / (2 * w) < 1e-6) continue; sum += s; n += 2 * w; }
    return db(Math.sqrt(sum / Math.max(1, n)));
  };
  // 無音: 窓が -60dB 未満の、いちばん長い連続(秒)と、はじめの無音(秒)
  const silence = (w) => {
    let run = 0, best = 0, lead = -1;
    w.forEach((v, i) => { if (v < -60) { run++; best = Math.max(best, run); } else { run = 0; if (lead < 0) lead = i; } });
    return { longest: +(best * WIN).toFixed(2), lead: +((lead < 0 ? w.length : lead) * WIN).toFixed(2), all: lead < 0 };
  };
  const env = (buf, step) => { // 波形(最小・最大)と音量(RMS)を step 秒ごと
    const Lc = buf.getChannelData(0), Rc = buf.getChannelData(1), n = Math.floor(buf.sampleRate * step), out = [];
    for (let i = 0; i + n <= Lc.length; i += n) { let mn = 0, mx = 0, s = 0; for (let j = i; j < i + n; j++) { const v = (Lc[j] + Rc[j]) / 2; if (v < mn) mn = v; if (v > mx) mx = v; s += Lc[j] * Lc[j] + Rc[j] * Rc[j]; } out.push([+mn.toFixed(3), +mx.toFixed(3), +db(Math.sqrt(s / (2 * n))).toFixed(1)]); }
    return out;
  };
  const pcm = (buf, from, secs, sr2 = 22050) => { // モノ・22.05kHz・16bit(単純な2点平均で間引き)
    const Lc = buf.getChannelData(0), Rc = buf.getChannelData(1), step = buf.sampleRate / sr2, n = Math.floor(secs * sr2), i0 = Math.floor(from * buf.sampleRate);
    const o = new Int16Array(n);
    for (let k = 0; k < n; k++) { const i = i0 + Math.floor(k * step); let v = 0, c = 0; for (let j = i; j < i + Math.ceil(step) && j < Lc.length; j++) { v += (Lc[j] + Rc[j]) / 2; c++; } o[k] = Math.max(-32768, Math.min(32767, Math.round((c ? v / c : 0) * 32767))); }
    let s = ''; const u8 = new Uint8Array(o.buffer); for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192));
    return btoa(s);
  };
  const hi = (buf, from = 0) => { const d = buf.getChannelData(0), sr = buf.sampleRate, a = Math.exp(-2 * Math.PI * 4000 / sr); let y1 = 0, x1 = 0, y2 = 0, z1 = 0, sh = 0, sa = 0; for (let i = Math.floor(from * sr); i < d.length; i++) { const x = d[i]; y1 = a * (y1 + x - x1); x1 = x; y2 = a * (y2 + y1 - z1); z1 = y1; sh += y2 * y2; sa += x * x; } return db(Math.sqrt(sh / Math.max(1e-12, sa))); };

  const out = { songs: {}, jingles: {}, sfx: {}, mix: {}, levels: {} };
  const base = (buf, from = 0) => ({ peak: +peakOf(buf).toFixed(2), rms: +rmsGated(buf, from).toFixed(2), lufs: +lufs(buf).toFixed(1) });
  for (const n of A.SONG_NAMES) {
    const info = A.songInfo(n), spb = 60 / info.bpm, loopSecs = (info.len - info.loopStart) * spb;
    const buf = await A.renderSong(n, { secs: loopSecs + 2, fromBeat: info.loopStart });
    const m = base(buf, 2), w = wins(buf).slice(Math.round(2 / WIN));
    // 継ぎ目: ループの終わり4拍前から 8拍
    const sb = await A.renderSong(n, { secs: 8 * spb + 0.1, fromBeat: info.len - 4 });
    const sw = wins(sb), med = [...sw].sort((a, b) => a - b)[Math.floor(sw.length / 2)];
    const seamAt = 0.02 + 4 * spb, sr = sb.sampleRate, d = sb.getChannelData(0);
    const lo = Math.floor((seamAt - spb) / WIN), hiw = Math.ceil((seamAt + spb) / WIN);
    const seamDrop = med - Math.min(...sw.slice(lo, hiw));
    // クリック: 継ぎ目の ±5ms の最大の隣り合う差 / 前後1拍のそれ以外の最大の差
    const c0 = Math.floor((seamAt - 0.005) * sr), c1 = Math.floor((seamAt + 0.005) * sr);
    let near = 0, far = 0;
    for (let i = Math.floor((seamAt - spb) * sr); i < Math.floor((seamAt + spb) * sr); i++) { const df = Math.abs(d[i] - d[i - 1]); if (i >= c0 && i < c1) near = Math.max(near, df); else far = Math.max(far, df); }
    // 継ぎ目の前後 100ms の RMS の差
    const rms100 = (a, b) => { let s = 0; for (let i = Math.floor(a * sr); i < Math.floor(b * sr); i++) s += d[i] * d[i]; return db(Math.sqrt(s / (0.1 * sr))); };
    const step = rms100(seamAt, seamAt + 0.1) - rms100(seamAt - 0.1, seamAt);
    out.songs[n] = { label: info.label, bpm: info.bpm, loopSecs: +loopSecs.toFixed(2), ...m, hi: +hi(buf, 2).toFixed(1), seamDrop: +seamDrop.toFixed(1), click: +(db(near) - db(far)).toFixed(1), clickAbs: +db(near).toFixed(1), seamStep: +step.toFixed(1), silence: silence(w), env: env(buf, 0.5), wav: pcm(sb, seamAt - 2 * spb, 4 * spb) };
  }
  for (const n of A.JINGLE_NAMES) {
    const len = A.jingleLength(n), buf = await A.renderSong(n, { secs: len + 1.5 });
    out.jingles[n] = { label: A.songInfo(n).label, secs: +len.toFixed(2), ...base(buf), silence: silence(wins(buf)), env: env(buf, 0.1), wav: pcm(buf, 0, len + 1.0) };
  }
  for (const n of A.SFX_NAMES) {
    const opts = n === 'step' ? A.STEP_GROUNDS.map((g) => ({ ground: g })) : [{}];
    for (const o of opts) {
      const buf = await A.renderSfx(n, o, { secs: 2.5 });
      const w = wins(buf); let last = 0; w.forEach((v, i) => { if (v > -60) last = i + 1; });
      const m = base(buf);
      out.sfx[n + (o.ground ? ':' + o.ground : '')] = { ...m, secs: +(last * WIN).toFixed(2), silence: silence(w), env: env(buf, 0.05).slice(0, 50), wav: pcm(buf, 0, Math.max(0.2, last * WIN + 0.1)) };
    }
  }
  // 重なり(最悪): 曲の最大音量 + 打撃・ぬし・宝箱・ジングルが同時
  const over = [{ name: 'hit', at: 3 }, { name: 'hitWeak', at: 3.05 }, { name: 'chest', at: 3.1 }, { name: 'alarm', at: 3.1 }, { name: 'faint', at: 3.2 }, { name: 'victory', at: 3.0 }, { name: 'gear', at: 3.2 }];
  for (const n of A.SONG_NAMES) { const b = await A.renderMix(n, over, { secs: 8 }); out.mix[n] = { peak: +peakOf(b).toFixed(2) }; }
  // 5段階: 曲は1周のうち4秒だけ測る(全曲)。効果音は UI 3種と足音・打撃
  for (let lv = 0; lv <= 4; lv++) {
    const rec = { songRms: {}, songPeak: {}, sfxRms: {}, sfxPeak: {} };
    for (const n of ['title', 'battle', 'tower', 'forest', 'ending']) { const b = await A.renderSong(n, { secs: 6, levels: { bgm: lv, se: lv } }); rec.songRms[n] = +rmsGated(b, 1).toFixed(1); rec.songPeak[n] = +peakOf(b).toFixed(1); }
    for (const n of ['cursor', 'ok', 'hit', 'chest', 'gear']) { const b = await A.renderSfx(n, {}, { secs: 2, levels: { bgm: lv, se: lv } }); rec.sfxRms[n] = +rmsGated(b).toFixed(1); rec.sfxPeak[n] = +peakOf(b).toFixed(1); }
    const b = await A.renderSfx('step', { ground: 'rug' }, { secs: 1, levels: { bgm: lv, se: lv } }); rec.sfxRms['step:rug'] = +rmsGated(b).toFixed(1);
    out.levels[lv] = rec;
  }
  return out;
});
await browser.close();
server.close();

// ---- WAV ----
const wavDir = path.join(OUT, 'wav');
fs.rmSync(wavDir, { recursive: true, force: true });
fs.mkdirSync(wavDir, { recursive: true });
const writeWav = (file, b64, sr = 22050) => {
  const data = Buffer.from(b64, 'base64'), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
};
let wavBytes = 0;
for (const [grp, pre] of [['songs', 'song_seam_'], ['jingles', 'jingle_'], ['sfx', 'sfx_']]) {
  for (const [n, r] of Object.entries(R[grp])) { const f = path.join(wavDir, pre + n.replace(':', '_') + '.wav'); writeWav(f, r.wav); wavBytes += fs.statSync(f).size; delete r.wav; }
}

// ---- 表 ----
const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
let md = `# 音の数値の検査(tools/audio/inspect.mjs)\n\n日付: ${new Date().toISOString().slice(0, 10)}。BGM・SE 音量は最大(4)。曲はループ1周(前奏のあと)、継ぎ目はループ終わり4拍前から8拍。ピークは標本ピーク(dBFS)。LUFS は K 特性の近似(ゲート付き)。\n\n`;
md += `## 曲\n\n| 曲 | BPM | 1周(秒) | ピーク | RMS | LUFS | 4kHz以上 | 継ぎ目の落ちこみ dB | クリック(継ぎ目の差−周りの最大差 dB) | 継ぎ目前後100msの段差 dB | 最長の無音(秒) |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n`;
for (const [n, r] of Object.entries(R.songs)) md += `| ${n} | ${r.bpm} | ${r.loopSecs} | ${f1(r.peak)} | ${f1(r.rms)} | ${r.lufs} | ${r.hi} | ${r.seamDrop} | ${r.click} | ${r.seamStep} | ${r.silence.longest} |\n`;
const lu = Object.values(R.songs).map((r) => r.lufs), rm = Object.values(R.songs).map((r) => r.rms);
md += `\nLUFS の幅 ${f1(Math.max(...lu) - Math.min(...lu))} dB、RMS の幅 ${f1(Math.max(...rm) - Math.min(...rm))} dB、ピークの最大 ${f1(Math.max(...Object.values(R.songs).map((r) => r.peak)))} dBFS\n\n`;
md += `## ジングル\n\n| 名前 | 秒 | ピーク | RMS | LUFS | はじめの無音(秒) |\n|---|---:|---:|---:|---:|---:|\n`;
for (const [n, r] of Object.entries(R.jingles)) md += `| ${n} | ${r.secs} | ${f1(r.peak)} | ${f1(r.rms)} | ${r.lufs} | ${r.silence.lead} |\n`;
md += `\n## 効果音\n\n| 名前 | 鳴る長さ(秒) | ピーク | RMS | LUFS | はじめの無音(秒) |\n|---|---:|---:|---:|---:|---:|\n`;
for (const [n, r] of Object.entries(R.sfx)) md += `| ${n} | ${r.secs} | ${f1(r.peak)} | ${f1(r.rms)} | ${r.lufs} | ${r.silence.lead} |\n`;
md += `\n## 重なり(最悪): 曲 + 打撃・弱い打撃・宝箱・ぬしの合図・倒れる・ギア・勝利ジングルが 0.2 秒のうちに同時\n\n| 曲 | ピーク |\n|---|---:|\n`;
for (const [n, r] of Object.entries(R.mix)) md += `| ${n} | ${f1(r.peak)} |\n`;
md += `\n## 音量5段階(0〜4)\n\n| 段階 | 曲 RMS(title/battle/tower/forest/ending) | 曲ピーク最大 | UI効果音 RMS(cursor/ok) | hit | step:rug | 効果音ピーク最大 |\n|---:|---|---:|---|---:|---:|---:|\n`;
for (const [lv, r] of Object.entries(R.levels)) { const v = (o) => Object.values(o).map((x) => f1(x)).join(' / '); md += `| ${lv} | ${v(r.songRms)} | ${f1(Math.max(...Object.values(r.songPeak)))} | ${f1(r.sfxRms.cursor)} / ${f1(r.sfxRms.ok)} | ${f1(r.sfxRms.hit)} | ${f1(r.sfxRms['step:rug'])} | ${f1(Math.max(...Object.values(r.sfxPeak)))} |\n`; }
md += `\nWAV(docs/sound/wav、モノ 22.05kHz 16bit、合計 ${(wavBytes / 1e6).toFixed(1)}MB): 曲は継ぎ目の前後4拍ずつ、ジングルと効果音は全体。\n`;

// ---- SVG ----
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const W = 900, rowH = 46;
const rows = [...Object.entries(R.songs).map(([n, r]) => ['曲 ' + n, r, 0.5]), ...Object.entries(R.jingles).map(([n, r]) => ['ジングル ' + n, r, 0.1])];
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${rows.length * rowH + 30}" font-family="sans-serif" font-size="11"><rect width="100%" height="100%" fill="#111"/><text x="8" y="14" fill="#ccc">波形(白)と音量 RMS(橙、-40〜0 dBFS)。曲は1周(長さをそろえて表示)</text>`;
rows.forEach(([n, r, step], i) => {
  const y0 = 24 + i * rowH, mid = y0 + rowH / 2 - 2, X0 = 110, XW = W - X0 - 10, N = r.env.length;
  svg += `<text x="6" y="${mid + 4}" fill="#ddd">${esc(n)}</text><line x1="${X0}" x2="${X0 + XW}" y1="${mid}" y2="${mid}" stroke="#333"/>`;
  let top = '', bot = '', rl = '';
  r.env.forEach(([mn, mx, rms], k) => { const x = (X0 + (k / N) * XW).toFixed(1); top += `${x},${(mid - mx * 20).toFixed(1)} `; bot = `${x},${(mid - mn * 20).toFixed(1)} ` + bot; rl += `${x},${(y0 + rowH - 4 - Math.max(0, (Math.max(-40, rms) + 40) / 40) * (rowH - 8)).toFixed(1)} `; });
  svg += `<polygon points="${top}${bot}" fill="#eee" opacity=".85"/><polyline points="${rl}" fill="none" stroke="#f90" stroke-width="1"/>`;
});
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'waveforms.svg'), svg + '</svg>\n');
const items = [...Object.entries(R.songs).map(([n, r]) => ['曲 ' + n, r, '#4af']), ...Object.entries(R.jingles).map(([n, r]) => ['J ' + n, r, '#fa4']), ...Object.entries(R.sfx).map(([n, r]) => [n, r, r.peak > -1 ? '#f44' : '#6c6'])];
const bh = 12;
let s2 = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${items.length * bh + 40}" font-family="sans-serif" font-size="9"><rect width="100%" height="100%" fill="#111"/><text x="8" y="12" fill="#ccc" font-size="11">音量(帯 = RMS、縦線 = ピーク。-50〜0 dBFS)。赤い線は -1dBFS(音割れの境)</text>`;
const xo = 110, xw = 770, X = (v) => xo + ((Math.max(-50, Math.min(0, v)) + 50) / 50) * xw;
items.forEach(([n, r, c], i) => { const y = 24 + i * bh; s2 += `<text x="4" y="${y + 9}" fill="#ccc">${esc(n)}</text><rect x="${xo}" y="${y + 1}" width="${(X(r.rms) - xo).toFixed(1)}" height="${bh - 3}" fill="${c}"/><rect x="${X(r.peak).toFixed(1)}" y="${y}" width="2" height="${bh - 1}" fill="#fff"/>`; });
s2 += `<line x1="${X(-1)}" x2="${X(-1)}" y1="18" y2="${items.length * bh + 28}" stroke="#f44"/><line x1="${X(-21)}" x2="${X(-21)}" y1="18" y2="${items.length * bh + 28}" stroke="#888" stroke-dasharray="3"/>`;
fs.writeFileSync(path.join(OUT, 'levels.svg'), s2 + '</svg>\n');
fs.writeFileSync(path.join(OUT, 'report.md'), md);
const slim = JSON.parse(JSON.stringify(R, (k, v) => (k === 'env' ? undefined : v)));
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ date: new Date().toISOString().slice(0, 10), ...slim }, null, 1) + '\n');
console.log(md);
