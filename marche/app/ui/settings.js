import { util, db, settings, saveSettings, downloadCSV, downloadBackup, restoreFile, sendSheet, parseFile, applyImport, loadXLSX, IMPORT_FIELDS } from './api.js';
import { h, field, chips, pageHead, toast, confirmDlg, go, num, empty } from './common.js';
import { loadSample, resetAll } from './sample.js';
import { VERSION } from './version.js';

const errMsg = e => (e && e.message) || String(e);
async function busy(btn, label, fn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = label;
  try { return await fn(); } catch (e) { toast(errMsg(e), 4000); } finally { btn.disabled = false; btn.textContent = old; }
}

export async function runSample(btn) {
  if (db.all('events').length && !(await confirmDlg('いまのデータにサンプルが追加されます。先にバックアップを書き出しておくと安心です。', { ok: '追加する' }))) return;
  await busy(btn, '作っています…', async () => { await loadSample(t => { btn.textContent = t; }); localStorage.setItem('marche.onboarded', '1'); toast('サンプルを入れました'); go('#/home'); });
}

export function settingsScreen(root) {
  const st = settings();
  root.append(pageHead('設定'));
  const sec = (title, ...kids) => h('section', { class: 'card' }, h('h2', null, title), kids);

  const shop = h('input', { type: 'text', value: st.shopName || '' });
  root.append(sec('お店', field('お店の名前', shop), h('button', { class: 'btn', onclick: async () => { await saveSettings({ shopName: shop.value.trim() || 'ihatov' }); toast('保存しました'); } }, '保存')));

  root.append(sec('過去の記録を入れる', h('p', { class: 'hint' }, 'Excel(.xlsx)や CSV から、これまでの出店記録を取り込めます。'), h('a', { class: 'btn primary block', href: '#/settings/import' }, 'Excel / CSV から取り込む')));

  const csvBtns = [['events', '出店記録'], ['sales', '販売明細'], ['products', '商品別集計'], ['expenses', '経費']];
  root.append(sec('CSV で書き出す', h('p', { class: 'hint' }, 'Excel で開けます。'), h('div', { class: 'grid2' }, csvBtns.map(([k, l]) => h('button', { class: 'btn', onclick: e => busy(e.target, '書き出し中…', () => downloadCSV(k)) }, l)))));

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0]; if (!f) return;
    const replace = await confirmDlg('いまのデータをすべてバックアップの内容に入れ替えます。(「足す」にしたい場合は、いったんやめて、先に書き出しておいてください)', { ok: '入れ替える', cancel: 'やめる', danger: true, title: 'バックアップから戻す' });
    if (!replace) { file.value = ''; return; }
    try { const r = await restoreFile(f, 'replace'); toast('戻しました'); go('#/home'); } catch (e) { toast(errMsg(e), 4000); } file.value = '';
  } });
  root.append(sec('バックアップ', h('p', { class: 'hint' }, 'データはこの端末の中にだけあります。ときどき書き出して、保存しておきましょう。'),
    h('button', { class: 'btn primary block', onclick: e => busy(e.target, '書き出し中…', downloadBackup) }, 'バックアップを書き出す'),
    h('button', { class: 'btn block', onclick: () => file.click() }, 'バックアップから戻す'), file));

  const url = h('input', { type: 'url', value: st.sheetUrl || '', placeholder: 'https://script.google.com/macros/s/…/exec' });
  root.append(sec('Google スプレッドシート', h('p', { class: 'hint' }, '自分のスプレッドシートに記録を送れます(任意)。'), field('受け取り用の URL', url),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async () => { await saveSettings({ sheetUrl: url.value.trim() }); toast('URL を保存しました'); } }, 'URL を保存'),
      h('button', { class: 'btn primary', onclick: e => busy(e.target, '送っています…', async () => { await saveSettings({ sheetUrl: url.value.trim() }); await sendSheet(url.value.trim()); toast('送りました。スプレッドシートで確かめてください', 4000); }) }, 'スプレッドシートに送る')),
    h('details', null, h('summary', null, '最初の設定のしかた(1回だけ)'),
      h('ol', { class: 'steps' }, ['Google にログインして sheets.google.com を開き、「空白」で新しいスプレッドシートを作る。', '「拡張機能」→「Apps Script」を開き、最初の文字をすべて消す。', 'docs/GAS.md の「貼りつけるスクリプト」をコピーして貼りつけ、保存する。',
        '「デプロイ」→「新しいデプロイ」→ 種類は「ウェブアプリ」。実行は「自分」、アクセスは「全員」にして「デプロイ」。', '初回は「アクセスを承認」→ 自分のアカウント →「詳細」→「移動」→「許可」。', '出てくる URL(…/exec)をコピーして、上の欄に貼りつけ、「URL を保存」。', '「スプレッドシートに送る」を押す。数秒後、シートに記録が入ります。']
        .map(t => h('li', null, t))), h('p', { class: 'hint' }, '送るたびに、シートの中身は新しいデータで上書きされます。送信の結果はアプリには出ないので、シートで確かめてください。'))));

  // 季節の区切り
  const seasons = JSON.parse(JSON.stringify(st.seasons)); const SL = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  const monthSeason = m => Object.keys(seasons).find(k => seasons[k].includes(m));
  const grid = h('div', { class: 'grid4' }, Array.from({ length: 12 }, (_, i) => i + 1).map(m => h('label', { class: 'mini' }, h('span', null, m + '月'),
    h('select', { onchange: e => { Object.keys(seasons).forEach(k => { seasons[k] = seasons[k].filter(x => x !== m); }); seasons[e.target.value].push(m); } }, Object.keys(SL).map(k => h('option', { value: k, selected: monthSeason(m) === k }, SL[k]))))));
  root.append(sec('季節の区切り', h('p', { class: 'hint' }, '各月がどの季節か選びます。分析の「季節」に使います。'), grid, h('button', { class: 'btn', onclick: async () => { await saveSettings({ seasons }); toast('保存しました'); } }, '保存')));

  const sBtn = h('button', { class: 'btn block', onclick: () => runSample(sBtn) }, 'サンプルデータを入れる(お試し用)');
  root.append(sec('お試し・消去', sBtn, h('button', { class: 'btn danger block', onclick: wipe }, '全部消す')));

  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  root.append(sec('ホーム画面に追加', h('p', { class: 'hint' }, 'アプリのように、ホーム画面から開けます。'),
    h('details', { open: ios }, h('summary', null, 'iPhone(Safari)'), h('ol', { class: 'steps' }, ['Safari でこのページを開く(他のアプリ内ブラウザでは出ません)。', '画面下の共有ボタン(四角から矢印が出ているマーク)を押す。', '「ホーム画面に追加」を選ぶ。', '右上の「追加」を押す。'].map(t => h('li', null, t)))),
    h('details', { open: !ios }, h('summary', null, 'Android(Chrome)'), h('ol', { class: 'steps' }, ['Chrome でこのページを開く。', '右上の「︙」メニューを押す。', '「ホーム画面に追加」(または「アプリをインストール」)を選ぶ。', '「追加」を押す。'].map(t => h('li', null, t))))));

  root.append(h('p', { class: 'ver' }, `ihatov マルシェ帳 版 ${VERSION}`));

  async function wipe() {
    if (!(await confirmDlg('すべての商品・マルシェ・出店・売上の記録が消えます。', { ok: '次へ', danger: true, title: '全部消しますか?' }))) return;
    if (!(await confirmDlg('本当に消します。元には戻せません。(先にバックアップを書き出すのがおすすめです)', { ok: '全部消す', cancel: 'やめる', danger: true, title: '最後の確認' }))) return;
    await resetAll(); toast('消しました'); go('#/welcome');
  }
}

// ---- Excel / CSV 取り込み ----
export function importScreen(root) {
  root.append(pageHead('取り込み', { back: '#/settings' }));
  const out = h('div'); root.append(out);
  const file = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,.txt', hidden: true });
  out.append(h('section', { class: 'card' }, h('p', null, '1行に「日付・マルシェ・商品・売れた数」などが入った表を選びます。次の画面で、列の対応を確かめられます。'),
    h('button', { class: 'btn primary lg block', onclick: () => file.click() }, 'ファイルを選ぶ'), file));
  let res = null, curFile = null;
  file.onchange = async () => { curFile = file.files[0]; if (curFile) await load(); };
  async function load(sheet) {
    try { await loadXLSX(); res = await parseFile(curFile, { sheet }); } catch (e) { toast(errMsg(e), 4000); return; }
    show();
  }
  function show() {
    const map = { ...res.guessMap };
    out.innerHTML = '';
    if (!res.rows.length) { out.append(empty('読み取れる表がありませんでした。')); return; }
    if (res.sheets.length > 1) out.append(h('section', { class: 'card' }, field('シート', h('select', { onchange: e => load(e.target.value) }, res.sheets.map(s => h('option', { value: s, selected: s === res.sheet }, s))))));
    const pv = h('div'); const drawPv = () => {
      pv.innerHTML = ''; const used = Object.values(map).filter(Boolean);
      pv.append(h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, res.columns.map(c => h('th', { class: used.includes(c) ? 'used' : '' }, c)))),
        h('tbody', null, res.rows.slice(0, 5).map(r => h('tr', null, res.columns.map(c => h('td', null, r[c] instanceof Date ? r[c].toLocaleDateString('ja-JP') : r[c] ?? '')))))))); };
    out.append(h('section', { class: 'card' }, h('h2', null, `読み込み結果(${res.rows.length}行)`), pv, h('small', null, '色のついた列を取り込みます。先頭の5行だけ表示しています。')));
    drawPv();
    out.append(h('section', { class: 'card' }, h('h2', null, '列の対応'), h('p', { class: 'hint' }, '自動で当てはめました。違うところだけ直してください。「日付」と「商品名」または「売上」は必要です。'),
      IMPORT_FIELDS.map(f => field(f.label, h('select', { onchange: e => { map[f.key] = e.target.value || null; drawPv(); } }, h('option', { value: '' }, '(使わない)'), res.columns.map(c => h('option', { value: c, selected: map[f.key] === c }, c)))))));
    const go_ = h('button', { class: 'btn primary lg block', onclick: async () => {
      if (!map.date) { toast('「日付」の列を選んでください'); return; }
      await busy(go_, '取り込み中…', async () => { const r = await applyImport(res.rows, map); localStorage.setItem('marche.onboarded', '1');
        out.innerHTML = ''; out.append(h('section', { class: 'card' }, h('h2', null, '取り込みました'), h('p', null, `出店 ${r.events} ・商品 ${r.products} ・マルシェ ${r.markets} ・記録 ${r.lines} 行${r.skipped ? `(飛ばした行 ${r.skipped})` : ''}`),
          h('a', { class: 'btn primary block', href: '#/home' }, 'ホームへ'), h('a', { class: 'btn block', href: '#/analysis' }, '分析を見る'))); });
    } }, '取り込む');
    out.append(go_);
  }
}
