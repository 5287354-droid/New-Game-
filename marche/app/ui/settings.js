import { util, db, model, has, settings, saveSettings, downloadCSV, readBackupText, restoreText, migrateAfter, inspectBackup, previewImport, sendSheet, parseFile, applyImport, loadXLSX, IMPORT_FIELDS } from './api.js';
import { h, field, chips, pageHead, toast, confirmDlg, go, num, empty, errorDialog, getVersion, backupFlow, saveFig } from './common.js';
import { isIOS, isChromeIOS, isStandalone, persistState, checkPersist, storageUsage, installButton, canInstall, hasRecords, moveRecordsCard } from './shell.js';
import { loadSample, resetAll } from './sample.js';

async function busy(btn, label, fn, what = '処理できませんでした') {
  const old = btn.textContent; btn.disabled = true; btn.textContent = label;
  try { return await fn(); } catch (e) { await errorDialog(what, e); } finally { btn.disabled = false; btn.textContent = old; }
}
const dt = iso => { try { const d = new Date(iso); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; } catch (e) { return '?'; } };
const realData = () => { try { if (has(model, 'hasRealData')) return !!model.hasRealData(); } catch (e) { /* */ } return false; };

export async function runSample(btn) {
  if (db.all('events').length && !(await confirmDlg('いまのデータにサンプルが追加されます。先にバックアップを書き出しておくと安心です。', { ok: '追加する' }))) return;
  await busy(btn, '作っています…', async () => { await loadSample(t => { btn.textContent = t; }); localStorage.setItem('marche.onboarded', '1'); toast('サンプルを入れました'); go('#/home'); });
}

// バックアップのファイルから戻す(設定・ようこそ画面で共通)。確認 → 入れ替え → 移行。入れ替えたら true
export async function restoreFromFile(f) {
  try {
    const text = await readBackupText(f), info = await inspectBackup(text);
      const cur = db.all('events').length, n = info.counts && info.counts.events != null ? info.counts.events : 0;
      const latest = db.all('events').reduce((a, e) => (e.date > a ? e.date : a), '');
      const old = info.olderThanCurrent === true || (info.olderThanCurrent == null && info.newerThanCurrent === false) || (info.exportedAt && latest && info.exportedAt.slice(0, 10) < latest) || n < cur;
      const msg = `このファイル: ${info.exportedAt ? dt(info.exportedAt) + ' 書き出し' : '書き出した日 不明'}・出店 ${n} 件\nいまのデータ: 出店 ${cur} 件` + (old ? '\n\n注意: このファイルは、いまのデータより古いようです。入れ替えると、新しい記録が消えます。' : '') + '\n\n入れ替える前に、いまの状態を自動で残します(設定の「1つ前の状態に戻す」で戻せます)。';
      const ok = await confirmDlg(msg, { ok: '入れ替える', cancel: 'やめる', danger: true, title: 'バックアップから戻す' });
      if (!ok) return false;
      await restoreText(text, 'replace');
      if (info.exportedAt) await saveSettings({ lastBackupAt: info.exportedAt }); // 復元したファイルの書き出し日を「最後のバックアップ」とみなす
      localStorage.setItem('marche.onboarded', '1'); toast('戻しました'); go('#/home'); return true;
  } catch (e) { await errorDialog('バックアップから戻せませんでした', e, { safe: 'いまのデータは入れ替わっていません(または、1つ前の状態に戻せます)。', next: '正しいバックアップのファイル(.json)を選んでいるか確かめてください。' }); }
  return false;
}

export function settingsScreen(root) {
  const st = settings();
  root.append(pageHead('設定', { back: '#/home' }));
  const sec = (title, ...kids) => h('section', { class: 'card' }, h('h2', null, title), kids);

  const shop = h('input', { type: 'text', value: st.shopName || '' });
  root.append(sec('お店', field('お店の名前', shop), h('button', { class: 'btn', onclick: async () => { await saveSettings({ shopName: shop.value.trim() || 'ihatov' }); toast('保存しました'); } }, '保存')));

  const lk = (href, key, label, sub) => h('a', { class: 'list-row set-link', href, 'data-set': key }, h('span', { class: 'grow' }, h('b', null, label), h('small', null, sub)), h('span', { class: 'go' }, '›'));
  root.append(sec('商品・会場', lk('#/settings/products', 'products', '商品', '名前・値段・写真・いつも何個など'), lk('#/settings/markets', 'markets', '会場', '出店する場所と出店料')));

  // 持ち物チェックの共通項目: 行の持ち手を長押し(400ms)→ 指(マウス)で上下に動かして入れ替え。離したら保存
  const chkBox = h('div', { id: 'chk-edit' });
  const drawChk = () => {
    chkBox.innerHTML = '';
    const items = has(model, 'checklistItems') ? model.checklistItems() : [];
    items.forEach((it, i) => {
      const inp = h('input', { type: 'text', value: it, 'aria-label': '項目 ' + (i + 1), onchange: async () => { try { if (inp.value.trim() && inp.value.trim() !== it) await model.renameChecklistItem(it, inp.value); } catch (e) { await errorDialog('直せませんでした', e); } drawChk(); } });
      const grip = h('button', { type: 'button', class: 'grip', 'aria-label': it + ' を並べ替える(長押しして上下に動かす)', title: '長押しして上下に動かす' }, h('span', { 'aria-hidden': 'true' }, '≡'));
      const row = h('div', { class: 'chk-edit', 'data-item': it }, grip, inp,
        h('button', { class: 'btn sm danger', 'aria-label': it + ' を消す', onclick: async () => { try { await model.removeChecklistItem(it); } catch (e) { await errorDialog('消せませんでした', e); } drawChk(); } }, '消す'));
      grip.addEventListener('contextmenu', e => e.preventDefault());
      grip.addEventListener('pointerdown', e => dragStart(e, row, it, items));
      chkBox.append(row);
    });
    const add = h('input', { type: 'text', placeholder: '例: ブルーシート', 'aria-label': '新しい項目' });
    chkBox.append(h('div', { class: 'chk-edit chk-add' }, add, h('button', { class: 'btn sm primary', onclick: async () => { if (!add.value.trim()) return; try { await model.addChecklistItem(add.value); } catch (e) { await errorDialog('足せませんでした', e); } drawChk(); } }, '足す')));
  };
  // 長押し → ドラッグ。touch-action は持ち手だけ none(ほかの場所では普通にスクロールできる)
  function dragStart(e0, row, item, items) {
    if (e0.pointerType === 'mouse' && e0.button !== 0) return;
    const grip = e0.currentTarget, pid = e0.pointerId, y0 = e0.clientY, rows = () => [...chkBox.querySelectorAll('.chk-edit[data-item]')];
    let armed = false, dragging = false, timer = null, lastY = y0, to = null;
    const marker = h('div', { class: 'chk-drop', 'aria-hidden': 'true' });
    timer = setTimeout(() => {
      armed = true; dragging = true;
      try { grip.setPointerCapture(pid); } catch (x) { /* */ }
      row.classList.add('lifted'); document.body.classList.add('chk-dragging');
      try { navigator.vibrate && navigator.vibrate(15); } catch (x) { /* */ }
      move(lastY);
    }, 400);
    const move = y => {
      if (!dragging) return;
      marker.remove();   // 線を外してから測る(線の分で位置がずれて、境目で行ったり来たりしないように)
      const rs = rows(), base = rs.indexOf(row);
      row.style.transform = `translateY(${y - y0}px)`;
      // 入る場所: 指の位置が各行の真ん中より上か下か
      let idx = rs.length;
      for (let i = 0; i < rs.length; i++) { if (rs[i] === row) continue; const r = rs[i].getBoundingClientRect(); if (y < r.top + r.height / 2) { idx = i; break; } }
      to = idx > base ? idx - 1 : idx;
      const ref = rs[idx] || chkBox.querySelector('.chk-add');
      chkBox.insertBefore(marker, ref === row ? row.nextSibling : ref);
      // 画面の端に近づいたらスクロール
      if (y < 80) window.scrollBy(0, -12); else if (y > window.innerHeight - 80) window.scrollBy(0, 12);
    };
    const cleanup = () => {
      clearTimeout(timer); marker.remove(); row.classList.remove('lifted'); row.style.transform = ''; document.body.classList.remove('chk-dragging');
      grip.removeEventListener('pointermove', onMove); grip.removeEventListener('pointerup', onUp); grip.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
      try { grip.releasePointerCapture(pid); } catch (x) { /* */ }
    };
    const onMove = ev => {
      if (ev.pointerId !== pid) return;
      lastY = ev.clientY;
      if (!armed) { if (Math.abs(ev.clientY - y0) > 10) { clearTimeout(timer); cleanup(); } return; }   // 長押しの前に動いたら、ふつうのスクロール
      ev.preventDefault(); move(ev.clientY);
    };
    const onUp = async ev => {
      if (ev.pointerId !== pid) return;
      const was = dragging, dest = to, from = items.indexOf(item); cleanup();
      if (!was || dest == null || dest === from) { if (was) drawChk(); return; }
      try { const nx = items.slice(); nx.splice(from, 1); nx.splice(dest, 0, item); if (has(model, 'setChecklistItems')) await model.setChecklistItems(nx); else await saveSettings({ checklistItems: nx }); toast('並べ替えました', 1200); }   // 保存
      catch (x) { await errorDialog('並べ替えを保存できませんでした', x); }
      drawChk();
    };
    const onCancel = ev => { if (ev.pointerId === pid) { cleanup(); if (dragging) drawChk(); } };
    grip.addEventListener('pointermove', onMove); grip.addEventListener('pointerup', onUp); grip.addEventListener('pointercancel', onCancel);
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
  }
  drawChk();
  root.append(sec('持ち物チェックの共通項目', h('p', { class: 'hint' }, 'すべての出店の「持ち物チェック」に出ます。左の「≡」を長押しして、上下に動かすと並べ替えられます。'), chkBox));

  root.append(sec('過去の記録を入れる', h('p', { class: 'hint' }, 'Excel(.xlsx)や CSV から、これまでの出店記録を取り込めます。'), h('a', { class: 'btn primary block', href: '#/settings/import' }, 'Excel / CSV から取り込む')));

  const csvBtns = [['events', '出店記録'], ['sales', '販売明細'], ['products', '商品別集計']];
  root.append(sec('CSV で書き出す', h('p', { class: 'hint' }, 'Excel で開けます。'), h('div', { class: 'grid2' }, csvBtns.map(([k, l]) => h('button', { class: 'btn', onclick: e => busy(e.target, '書き出し中…', () => downloadCSV(k)) }, l)))));

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0]; if (!f) return;
    await restoreFromFile(f);
    file.value = '';
  } });
  const lastB = st.lastBackupAt, days = lastB ? Math.floor((Date.now() - new Date(lastB)) / 86400000) : null;
  let lastP;
  root.append(sec('バックアップ', h('p', { class: 'hint' }, 'データはこの端末の中にだけあります。ときどき書き出して、保存しておきましょう。'),
    lastP = h('p', { class: lastB && days < 14 ? '' : 'warnline' }, lastB ? `最後の書き出し: ${dt(lastB)}(${days === 0 ? '今日' : days + '日前'})` : 'まだ一度も書き出していません'),
    h('button', { class: 'btn primary block', onclick: e => busy(e.target, '書き出し中…', async () => { if (await backupFlow()) { toast('書き出しました'); lastP.className = ''; lastP.textContent = '最後の書き出し: 今日'; } }, 'バックアップを書き出せませんでした') }, 'バックアップを書き出す'), saveFig(),
    h('button', { class: 'btn block', onclick: () => file.click() }, 'バックアップから戻す'), file));

  // 1 つ前の状態に戻す(スナップショット)
  const snapBox = h('div');
  if (has(db, 'listSnapshots')) {
    Promise.resolve(db.listSnapshots()).then(list => {
      list = (list || []).slice(0, 5);
      snapBox.append(!list.length ? h('p', { class: 'hint' }, 'まだ戻せる状態はありません。バックアップから戻す・全部消す・取り込みの前に、自動で残ります。') :
        list.map(sn => h('div', { class: 'list-row' }, h('span', { class: 'grow' }, h('b', null, sn.label || '自動'), h('small', null, ` ${new Date(sn.at).toLocaleString('ja-JP')}`)),
          h('button', { class: 'btn sm', onclick: async () => {
            if (!(await confirmDlg('この時点の状態に戻します。いまのデータは、戻す前に自動で残します。', { ok: '戻す', danger: true, title: '1つ前の状態に戻す' }))) return;
            try { await db.restoreSnapshot(sn.id); await migrateAfter(); toast('戻しました'); go('#/home'); } catch (e) { await errorDialog('戻せませんでした', e); }
          } }, 'この状態に戻す'))));
    }).catch(() => snapBox.append(h('p', { class: 'hint' }, '一覧を読めませんでした。')));
  } else snapBox.append(h('p', { class: 'hint' }, 'この機能はまだ使えません。'));
  root.append(sec('1 つ前の状態に戻す', snapBox));

  // 保存の状態
  const stBox = h('p', { class: 'hint' }, '調べています…'), useBox = h('p', { class: 'hint' });
  root.append(sec('保存の状態', h('p', null, '保存の状態: ', stBox), useBox));
  checkPersist().then(p => {
    const v = p == null ? persistState : p;
    stBox.replaceWith(h('b', { class: v ? 'ok' : 'down' }, v === true ? '守られている' : v === false ? '守られていない' : 'わからない'));
    if (v !== true) useBox.textContent = '守られていないと、使わないまま時間がたつと端末に消されることがあります。ホーム画面に追加して使い、ときどきバックアップを書き出してください。';
  });
  storageUsage().then(u => { if (u) useBox.textContent = `使っている容量: ${(u.usage / 1048576).toFixed(1)} MB(上限の目安 ${Math.round(u.quota / 1048576).toLocaleString('ja-JP')} MB)。` + useBox.textContent; });

  const url = h('input', { type: 'url', value: st.sheetUrl || '', placeholder: 'https://script.google.com/macros/s/…/exec' });
  root.append(sec('Google スプレッドシート', h('p', { class: 'hint' }, '自分のスプレッドシートに記録を送れます(任意)。'), field('受け取り用の URL', url), h('p', { class: 'hint' }, st.lastSheetSentAt ? `最後に送った日時: ${new Date(st.lastSheetSentAt).toLocaleString('ja-JP')}(締めたときは自動で送ります)` : 'まだ送っていません。URL を入れると、締めたときに自動で送ります。'),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async () => { await saveSettings({ sheetUrl: url.value.trim() }); toast('URL を保存しました'); } }, 'URL を保存'),
      h('button', { class: 'btn primary', onclick: e => busy(e.target, '送っています…', async () => { await saveSettings({ sheetUrl: url.value.trim() }); await sendSheet(url.value.trim()); toast('送りました。スプレッドシートで確かめてください', 4000); }, 'スプレッドシートに送れませんでした') }, 'スプレッドシートに送る')),
    h('details', null, h('summary', null, '最初の設定のしかた(1回だけ)'),
      h('ol', { class: 'steps' }, ['Google にログインして sheets.google.com を開き、「空白」で新しいスプレッドシートを作る。', '「拡張機能」→「Apps Script」を開き、最初の文字をすべて消す。', 'docs/GAS.md の「貼りつけるスクリプト」をコピーして貼りつけ、保存する。',
        '「デプロイ」→「新しいデプロイ」→ 種類は「ウェブアプリ」。実行は「自分」、アクセスは「全員」にして「デプロイ」。', '初回は「アクセスを承認」→ 自分のアカウント →「詳細」→「移動」→「許可」。', '出てくる URL(…/exec)をコピーして、上の欄に貼りつけ、「URL を保存」。', '「スプレッドシートに送る」を押す。数秒後、シートに記録が入ります。']
        .map(t => h('li', null, t))), h('p', { class: 'hint' }, '送るたびに、シートの中身は新しいデータで上書きされます。送信の結果はアプリには出ないので、シートで確かめてください。'))));

  const real = realData(), samples = h('div');
  if (!real) { const sBtn = h('button', { class: 'btn block', onclick: () => runSample(sBtn) }, 'サンプルデータを入れる(お試し用)'); samples.append(sBtn); }
  else samples.append(h('p', { class: 'hint' }, '本物の出店の記録があるので、サンプルデータを入れるボタンは隠しています。'));
  const hasSample = ['products', 'markets', 'events'].some(k => db.all(k).some(o => o.sample));
  if (has(model, 'clearSample') && hasSample) samples.append(h('button', { class: 'btn block', onclick: e => busy(e.target, '消しています…', async () => {
    if (!(await confirmDlg('サンプルのデータだけを消します。あなたが入れた記録は消えません。(本物の出店で使っている商品・会場は残します)', { ok: '消す', title: 'サンプルだけ消す' }))) return;
    if (has(db, 'snapshot')) await db.snapshot('サンプルを消す前');
    const r = await model.clearSample(); const kept = (r && r.kept) || [];
    toast('サンプルを消しました'); go('#/home');
    if (kept.length) await confirmDlg(`本物の出店の記録で使っているので、次のものは残しました。\n${kept.join('、')}`, { ok: 'わかった', cancel: 'とじる', title: '残したもの' });
  }) }, 'サンプルだけ消す'));
  root.append(sec('お試し・消去', samples, h('button', { class: 'btn danger block', onclick: wipe }, '全部消す')));

  const ios = isIOS;
  const safariSteps = ['Safari でこのページを開く(他のアプリ内ブラウザでは出ません)。', '画面下の共有ボタン(四角から矢印が出ているマーク)を押す。', '共有シートを下へスクロールして、「ホーム画面に追加」を選ぶ(いちばん下のほうにあります)。', '右上の「追加」を押す。'];
  const chromeSteps = ['Chrome の画面右上の共有ボタン(四角から矢印が出ているマーク)を押す。', '出てきた一覧を下へスクロールして、「ホーム画面に追加」を選ぶ。', '右上の「追加」を押す。'];
  root.append(sec('ホーム画面に追加', h('p', { class: 'hint' }, isStandalone() ? 'すでにホーム画面のアプリとして開いています。' : 'アプリのように、ホーム画面から開けます。'), installButton(),
    !isStandalone() && ios && hasRecords() ? moveRecordsCard() : null,
    h('details', { open: ios && !isChromeIOS }, h('summary', null, 'iPhone(Safari)'), h('ol', { class: 'steps' }, safariSteps.map(t => h('li', null, t)))),
    h('details', { open: ios && isChromeIOS }, h('summary', null, 'iPhone(Chrome)'), h('ol', { class: 'steps' }, chromeSteps.map(t => h('li', null, t)))),
    h('details', { open: !ios }, h('summary', null, 'Android(Chrome)'), h('ol', { class: 'steps' }, ['Chrome でこのページを開く。', '右上の「︙」メニューを押す。', '「ホーム画面に追加」(または「アプリをインストール」)を選ぶ。', '「追加」を押す。'].map(t => h('li', null, t))))));

  const ver = h('p', { class: 'ver' }, 'Ihatov 出店記録 版 …'); root.append(ver); getVersion().then(v => { ver.textContent = `Ihatov 出店記録 版 ${v}`; });

  async function wipe() {
    if (!(await confirmDlg('すべての商品・会場・出店・売上の記録が消えます。', { ok: '次へ', danger: true, title: '全部消しますか?' }))) return;
    if (!(await confirmDlg('本当に消します。元には戻せません。(先にバックアップを書き出すのがおすすめです)', { ok: '全部消す', cancel: 'やめる', danger: true, title: '最後の確認' }))) return;
    await resetAll(); toast('消しました'); go('#/welcome');
  }
}

// ---- Excel / CSV 取り込み ----
export function importScreen(root) {
  root.append(pageHead('取り込み', { back: '#/settings', backLabel: '設定' }));
  const out = h('div'); root.append(out);
  const file = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,.txt', hidden: true });
  out.append(h('section', { class: 'card' }, h('p', null, '1行に「日付・会場・商品・売れた数」などが入った表を選びます。次の画面で、列の対応を確かめられます。'),
    h('button', { class: 'btn primary lg block', onclick: () => file.click() }, 'ファイルを選ぶ'), file));
  let res = null, curFile = null;
  file.onchange = async () => { curFile = file.files[0]; if (curFile) await load(); };
  async function load(sheet) {
    try { await loadXLSX(); res = await parseFile(curFile, { sheet }); } catch (e) { await errorDialog('ファイルを読めませんでした', e, { safe: '記録は変わっていません。', next: '.xlsx か .csv のファイルを選び直してください。' }); return; }
    show();
  }
  function show() {
    const map = { ...res.guessMap }; delete map.cost;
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
      IMPORT_FIELDS.filter(f => f.key !== 'cost').map(f => field(f.label, h('select', { onchange: e => { map[f.key] = e.target.value || null; drawPv(); } }, h('option', { value: '' }, '(使わない)'), res.columns.map(c => h('option', { value: c, selected: map[f.key] === c }, c)))))));
    const go_ = h('button', { class: 'btn primary lg block', onclick: async () => {
      if (!map.date) { toast('「日付」の列を選んでください'); return; }
      await busy(go_, '取り込み中…', async () => {
        const pv = previewImport(res.rows, map);
        if (pv) {
          const w = (pv.warnings || []).slice(0, 5).map(x => '・' + x).join('\n');
          if (!(await confirmDlg(`出店 ${pv.events} 件・売上 合計 ${(pv.salesYen || 0).toLocaleString('ja-JP')} 円を作ります。` + (w ? '\n\n気になる点:\n' + w : '') + '\n\n取り込む前に、いまの状態を自動で残します。', { ok: '取り込む', title: '取り込みの確認' }))) return;
        }
        if (has(db, 'snapshot')) await db.snapshot('取り込みの前');
        const r = await applyImport(res.rows, map); localStorage.setItem('marche.onboarded', '1');
        out.innerHTML = ''; out.append(h('section', { class: 'card' }, h('h2', null, '取り込みました'), h('p', null, `出店 ${r.events} ・商品 ${r.products} ・会場 ${r.markets} ・記録 ${r.lines} 行${r.skipped ? `(飛ばした行 ${r.skipped})` : ''}`),
          h('a', { class: 'btn primary block', href: '#/home' }, 'ホームへ'), h('a', { class: 'btn block', href: '#/analysis' }, '分析を見る'))); }, '取り込めませんでした');
    } }, '取り込む');
    out.append(go_);
  }
}
