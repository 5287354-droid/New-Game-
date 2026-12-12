// 描画のアダプター。ゲーム(src/app/game.js)は描画をすべてここ経由で呼ぶ。
// 技術美術班の Phase 2 版(src/render/view.js の createView)につないでいる。描画の形が変わったら、このファイルの中だけ直す。
//
//   const R = await createRenderAdapter(canvas, { monsters })   // WebGL がなければ R.ok = false(全部なにもしない)
//   R.setArea(field)              エリアに入った(field の今の状態で組み立てる)
//   R.events(ev, field)           field の出来事を見た目にする
//   R.frame(dtMs)                 毎フレーム
//   R.dirFor('up') / R.pick(x, y) / R.rotateCam(±1)
//   await R.battleBegin(slots) / R.battlePlace(slots) / R.battleFx(type, key) / R.anchors() / await R.battleEnd()
//     slots = { a0:{id, mon, alive}, a1, a2, f0, f1, f2 }(UI の札と同じ key)
import { beatFloat } from './audio.js';

export async function createRenderAdapter(canvas, opts = {}) {
  let view, forge = null;
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) throw new Error('webgl2 がない');
    const [{ createView }, { createForge }] = await Promise.all([import('../render/view.js'), import('../forge/forge.js')]);
    try { forge = await createForge({ url: 'assets/models/parts.glb', monsters: opts.monsters }); } catch (e) { console.warn('工房なし:', e.message); }
    view = createView({ canvas, forge, quality: opts.quality || 'mid' });
  } catch (e) {
    console.warn('描画なしで動かす:', e.message);
    return makeNull();
  }
  const placed = new Map(); // key → 個体の id(同じ個体なら置きなおさない)
  let viewerMod, activeViewer = null;

  function geoOf(mon) {
    const osagari = {};
    for (const s of ['head', 'back', 'tail']) {
      const p = mon.parts?.[s];
      if (p) osagari[s] = { from: p.from, star: p.star, ...(p.shiny ? { shinyFrom: p.from } : {}) };
    }
    return forge.build({ species: mon.sp, shiny: !!mon.shiny, osagari });
  }
  function place(slots) {
    if (!forge) return;
    for (const [key, info] of Object.entries(slots)) {
      if (!info) { if (placed.has(key)) { view.battle.remove(key); placed.delete(key); } continue; }
      if (placed.get(key) === info.id) continue;
      try {
        view.battle.place(key, geoOf(info.mon), { side: key[0] === 'a' ? 'ally' : 'foe', slot: +key[1] });
        placed.set(key, info.id);
        if (!info.alive) view.battle.fall(key);
      } catch (e) { console.warn('人形を置けない', info.mon.sp, e.message); }
    }
  }
  const safe = (fn) => { try { return fn(); } catch (e) { return null; } };

  const api = {
    ok: true, view, forge,
    get quality() { return view.quality; },
    setQuality: (q) => view.setQuality(q),
    autoQuality: () => view.autoQuality(),
    setArea(field) {
      view.setArea(field.view, { gs: field.gs, player: field.pos(), dir: field.player.dir, puppets: field.puppets, objects: field.view.objects });
    },
    events(ev, field) {
      if (!ev || !ev.length) return;
      try { view.events(ev, field); }
      catch (e) {
        // r160 の BatchedMesh は消した形状の枠を使いまわさないので、人形が出入りしつづけると枠が尽きる(ISSUES に報告)。
        // そのときはエリアを組みなおして枠を空にする(見た目は今の field の状態のまま)
        if (/Maximum geometry count/.test(e.message)) { console.warn('人形の枠が尽きたので組みなおす'); api.setArea(field); }
        else throw e;
      }
    },
    frame(dtMs) { view.frame(dtMs, { beat: beatFloat() }); },
    resize: () => view.resize(),
    rotateCam: (d) => view.rotate(d),
    dirFor: (k) => view.dirFor(k),
    pick: (x, y) => view.pick(x, y),
    setTimeOfDay: (t) => view.setTimeOfDay(t),
    async battleBegin(slots) { placed.clear(); await view.battle.begin(); place(slots); },
    battlePlace: (slots) => place(slots),
    battleFx(type, key) {
      if (!key || !placed.has(key)) return null;
      return safe(() => {
        if (type === 'act') return view.battle.hop(key);
        if (type === 'hit') return view.battle.hop(key, 0.15);
        if (type === 'weak') return view.battle.wobble(key, ['head', 'back', 'tail'][Math.floor(Math.random() * 3)]);
        if (type === 'faint') return view.battle.fall(key);
        return null;
      });
    },
    lunge: (k, t) => (placed.has(k) && placed.has(t) ? safe(() => view.battle.lunge(k, t)) : null),
    hitStop: (ms) => safe(() => view.battle.hitStop(ms)),
    anchors: () => safe(() => view.battle.anchors()) || {},
    async battleEnd() { placed.clear(); await view.battle.end(); },
    stats: () => ({ ...view.stats(), quality: view.quality }),
    // ---- 監査第1回のつなぎ目(関数があれば呼ぶ。なければ何もしない) ----
    // 小さな3D(タイトルの表紙・図鑑・配合の子)。同時に動くのは1つ
    async mountViewer(el, mon, o) {
      if (!el) return null;
      try {
        if (viewerMod === undefined) {
          // viewer.js があるときだけ読む(ない間に読むと 404 がコンソールに出る)。ファイルの一覧は precache.json
          const list = await fetch('precache.json').then((r) => r.json()).catch(() => ({ files: [] }));
          viewerMod = list.files.includes('src/render/viewer.js') ? await import('../render/viewer.js').catch(() => null) : null;
        }
        const fn = viewerMod?.mountViewer || view.mountViewer;
        if (!fn) return null;
        if (activeViewer && activeViewer.el !== el) { safe(() => activeViewer.h.dispose()); activeViewer = null; }
        if (activeViewer) { safe(() => activeViewer.h.set(mon)); return activeViewer.h; }
        const h = await fn(el, mon, { spin: true, drag: true, forge, ...o });
        if (h) { activeViewer = { el, h }; el.classList.add('is-live'); }
        return h;
      } catch (e) { console.warn('ビューア:', e.message); return null; }
    },
    disposeViewer() { if (activeViewer) { safe(() => activeViewer.h.dispose()); activeViewer = null; } },
    has: (name) => typeof view[name] === 'function',
    showStarters: (mons) => (view.showStarters ? Promise.resolve(safe(() => view.showStarters(mons))) : Promise.resolve()),
    hideStarters: () => safe(() => view.hideStarters?.()),
    showWorkbench: (o) => (view.showWorkbench ? (view.showWorkbench(o), true) : false),
    hideWorkbench: () => safe(() => view.hideWorkbench?.()),
    playEnding: (step) => (view.playEnding ? Promise.resolve(safe(() => view.playEnding(step))) : Promise.resolve()),
    playBreedAssembly: (child, parents) => (view.playBreedAssembly ? Promise.resolve(safe(() => view.playBreedAssembly(child, parents))) : Promise.resolve()),
  };
  return api;
}

function makeNull() {
  const noop = () => {};
  const res = () => Promise.resolve();
  return {
    ok: false, quality: 'low', setQuality: noop, autoQuality: res, setArea: noop, events: noop, frame: noop, resize: noop, rotateCam: noop,
    dirFor: (k) => ({ right: 0, down: 1, left: 2, up: 3 })[k], pick: () => null, setTimeOfDay: noop,
    battleBegin: res, battlePlace: noop, battleFx: noop, lunge: noop, hitStop: noop, anchors: () => ({}), battleEnd: res, stats: () => ({ calls: 0, triangles: 0, quality: 'none' }),
    mountViewer: () => Promise.resolve(null), disposeViewer: noop, has: () => false, showStarters: res, hideStarters: noop, showWorkbench: () => false, hideWorkbench: noop, playEnding: res, playBreedAssembly: res,
  };
}
