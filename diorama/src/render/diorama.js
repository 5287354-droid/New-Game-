// マップ JSON からジオラマを組み立てる(4エリア共通)。同じ形は InstancedMesh(1回の描画)にまとめる。
//
//   const D = buildDiorama(area, scene, cutaway);
//   D.floorY(l, x, z)          向き0のデータでの床の高さ(世界のY)
//   D.levelY(l)                その階の土台の高さ
//   D.chunks                   [{ key, l, kind:'static'|'disc'|'ring'|'upper', m?, pivot, inner, lift, bid? }]
//   D.chunkOf(key)             回転台・輪は key = 台の id。町の2階は 'b:<建物id>'
//   D.setViewLevel(l)          塔: その階より上を隠す
//
// 座標: マス (x, z) の中心 = 世界 (x, *, z)。高さ1段 = 0.5。1階ぶん = 1.5
//
// まとまり(チャンク): 回らない所 / 回転台1枚ずつ / 外周の輪1つずつ / 町の2階(建物ごと)。
// 回る物はチャンクの pivot(中心)を回すだけ。中の形は「向き0」のまま作るので、塗りの模様も一緒に回る。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, cutDepth, chamferBox, colored, m4, mulberry } from './materials.js';
import { buildWorkbench } from './workbench.js';
import { moverAt, inDisc, inRing } from '../core/grid.js';

export const HU = 0.5;        // 高さ1段
export const STORY = 1.5;     // 1階ぶんの壁の高さ

// 地面の色と模様(0 なし / 1 石畳 / 2 板)。ART_BIBLE §2-1・§2-5
const TILE = {
  g: ['#78964f', 0], p: ['#d3c39f', 1], f: ['#b8875a', 2], k: ['#c9a06a', 2], d: ['#a47a50', 0], s: ['#ddcfa2', 0],
  m: ['#5e4636', 2], r: ['#a9533d', 0], B: ['#946640', 2], L: ['#946640', 2], c: ['#34456c', 3]   /* 深い藍の谷底。いちばん暗い所で #1f2a40 前後、乾いた筆の明るい藍の波紋(模様 3)で「黒い穴」にしない(監査 R3-M2) */, e: ['#78964f', 0],
  w: ['#2f5e6c', 0], X: ['#9a958b', 0],
};
const AREA_GRASS = { forest: '#749650', tsumiki: '#7f9c50' };
// 積み木: 塗装した木の6色(ART_BIBLE §2-7)。緑は使わない(草に溶ける)。白木(無塗装)を 1/6
const BLOCK_COLORS = ['#c4513a', '#d9a53a', '#3e5f8f', '#3f8a7a', '#ece2cc', '#c9a06a'];
const WALL = '#efdcbc', TIMBER = '#5a3f2c', GLASS = '#2c4258', FRAME = '#f6f1e4';

const nonIdx = (g) => (g.index ? g.toNonIndexed() : g);

export function buildDiorama(area, scene, cutaway, opts = {}) {
  const rnd = mulberry(opts.seed ?? 1234);
  const L0 = area.levels[0];
  const W = L0.w, Dp = L0.d;
  const dungeon = area.kind === 'dungeon';
  const town = area.kind === 'town';
  const root = new THREE.Group();
  root.name = 'diorama';
  scene.add(root);
  const col = new THREE.Color();

  // ---- 建物の表(町) ----
  const blds = (area.buildings || []).map((b) => {
    const floor0 = (area.levels[b.l].y + 1) * HU;
    const up = b.upper !== undefined ? area.levels[b.upper] : null;
    const floorUp = up ? (up.y + 1) * HU : null;
    const wallTop0 = floor0 + STORY;
    return { ...b, doors: b.doors || [b.door], floor0, floorUp, wallTop0, top: up ? floorUp + (b.attic ? 0.6 : STORY) : wallTop0, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2 };
  });
  function buildingAt(l, x, z) {
    for (const b of blds) {
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      if (b.l === l || b.upper === l) return b;
    }
    return null;
  }
  const levelY = (l) => area.levels[l].y * HU;
  function floorY(l, x, z) {
    const L = area.levels[l];
    if (!L || x < 0 || z < 0 || x >= L.w || z >= L.d) return 0;
    return (L.y + L.h[z * L.w + x]) * HU;
  }
  const tAt = (l, x, z) => {
    const L = area.levels[l];
    if (!L || x < 0 || z < 0 || x >= L.w || z >= L.d) return 'x';
    return L.t[z * L.w + x];
  };

  // ---- 台・作業台・巨大な道具 ----
  const bench = buildWorkbench(root, W, Dp, { round: dungeon });

  // ---- チャンク ----
  const levelGroups = area.levels.map((_, l) => { const g = new THREE.Group(); g.name = 'level' + l; root.add(g); return g; });
  const chunks = new Map();
  function chunkFor(l, x, z) {
    if (town && l > 0) {
      const b = buildingAt(l, x, z);
      const key = 'b:' + (b ? b.id : 'none') + ':' + l;
      return getChunk(key, l, 'upper', null, b);
    }
    const mv = moverAt(area, l, x, z);
    if (mv) return getChunk(mv.m.id, l, mv.kind, mv.m);
    return getChunk('static:' + l, l, 'static');
  }
  function getChunk(key, l, kind, m, b) {
    let c = chunks.get(key);
    if (c) return c;
    const pivot = new THREE.Group(), inner = new THREE.Group();
    pivot.name = 'chunk_' + key;
    pivot.add(inner);
    if (m) { pivot.position.set(m.cx, 0, m.cz); inner.position.set(-m.cx, 0, -m.cz); }
    levelGroups[l].add(pivot);
    c = { key, l, kind, m, b, pivot, inner, lift: 0, tiles: [], walls: [], props: [], trees: [], blocks: [], fences: [], water: [] };
    chunks.set(key, c);
    return c;
  }
  // 回転台・輪のチャンクの、今の回転を考えた世界の位置
  function chunkWorld(c, x, z, out = [0, 0]) {
    if (!c || !c.m) { out[0] = x + (c ? c.pivot.position.x : 0); out[1] = z + (c ? c.pivot.position.z : 0); return out; }
    const a = c.pivot.rotation.y, dx = x - c.m.cx, dz = z - c.m.cz;
    out[0] = c.m.cx + dx * Math.cos(a) + dz * Math.sin(a);
    out[1] = c.m.cz - dx * Math.sin(a) + dz * Math.cos(a);
    return out;
  }

  // ---- 地面のタイルを分ける ----
  const grassColor = AREA_GRASS[area.id] || TILE.g[0];
  for (let l = 0; l < area.levels.length; l++) {
    const L = area.levels[l];
    for (let z = 0; z < L.d; z++) for (let x = 0; x < L.w; x++) {
      const t = L.t[z * L.w + x];
      if (t === 'x' || t === 'v') continue;
      const c = chunkFor(l, x, z);
      const top = floorY(l, x, z);
      const b = town && l > 0 ? buildingAt(l, x, z) : (town ? buildingAt(0, x, z) : null);
      if (t === 'W') { c.walls.push({ x, z, l, b }); continue; }
      if (l > 0 && town && area.objects.some((o) => o.type === 'stairs' && o.l === l && o.x === x && o.z === z && !o.up)) continue; // 階段の吹きぬけ
      let bottom = l === 0 ? 0 : dungeon ? levelY(l) : top - 0.14;
      let tt = top, color = (TILE[t] || TILE.g)[0], pat = (TILE[t] || TILE.g)[1];
      if (t === 'g' || t === 'e') color = grassColor;
      if (t === 'w') { tt = levelY(l) + 0.06; c.water.push({ x, z, y: top + 0.36 - 0.02 }); }
      if (t === 'c') { tt = levelY(l) + 0.08; }
      if (t === 'B') bottom = top - 0.13;
      if (t === 'X') {
        // 積み木の山・岩: 柱として切り抜きの対象に
        const rock = area.id !== 'tsumiki';
        const base0 = l === 0 ? 0 : levelY(l);
        c.blocks.push({ x, z, l, bottom: base0, top, rock });
        continue;
      }
      if (t === 'e') c.fences.push({ x, z, l, y: top });
      c.tiles.push({ x, z, l, t, top: tt, bottom, color, pat });
    }
  }

  // ---- タイルの形: まわりが同じ高さ以上なら上面だけ(2三角形)、段差のきわは箱(10三角形) ----
  const quadGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 1, 0);
  const boxGeo = (() => {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    // 底面(-y = 面3)を消す
    const idx = Array.from(g.index.array);
    idx.splice(3 * 6, 6);
    g.setIndex(idx);
    return g;
  })();
  const tileMat = paint({ roughness: 0.9, paintAmt: 0.12, pattern: true });
  const topAt = new Map();
  for (const c of chunks.values()) for (const t of c.tiles) topAt.set(t.l + ':' + t.x + ':' + t.z, t.top);
  for (const c of chunks.values()) for (const w of c.walls) topAt.set(w.l + ':' + w.x + ':' + w.z, 99);
  for (const c of chunks.values()) for (const k of c.blocks) topAt.set(k.l + ':' + k.x + ':' + k.z, k.top);
  const isEdge = (t, c) => {
    if (t.t === 'B' || c.m) return true; // 回る台は、まわりの段差が回るたびに変わるので全部箱
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = topAt.get(t.l + ':' + (t.x + dx) + ':' + (t.z + dz));
      if (n === undefined || n < t.top - 0.01) return true;
      if (moverAt(area, t.l, t.x + dx, t.z + dz) && !c.m) return true;
    }
    return false;
  };
  const mtx = new THREE.Matrix4();
  function addTiles(c) {
    if (!c.tiles.length) return;
    const lists = [[], []];
    for (const t of c.tiles) lists[isEdge(t, c) ? 1 : 0].push(t);
    lists.forEach((list, k) => {
      if (!list.length) return;
      const m = new THREE.InstancedMesh(k ? boxGeo : quadGeo, tileMat, list.length);
      const pat = new Float32Array(list.length);
      list.forEach((t, i) => {
        mtx.makeScale(1, Math.max(0.02, t.top - t.bottom), 1).setPosition(t.x, t.bottom, t.z);
        m.setMatrixAt(i, mtx);
        col.set(t.color);
        if (t.pat === 0 && 'dsXr'.includes(t.t)) col.offsetHSL(0, 0, (rnd() - 0.5) * 0.03);
        m.setColorAt(i, col);
        pat[i] = t.pat;
      });
      m.geometry = m.geometry.clone();
      m.geometry.setAttribute('aPat', new THREE.InstancedBufferAttribute(pat, 1));
      m.receiveShadow = true;
      m.castShadow = !!c.m || c.kind === 'upper';
      m.name = 'tiles_' + c.key + (k ? '_edge' : '');
      c.inner.add(m);
    });
  }

  // ---- 水(つやのある樹脂: 中央が濃く、岸ぎわが明るい2段 + つやの筋) ----
  const waterMat = new THREE.MeshStandardMaterial({ color: '#4f8899', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.6, depthWrite: false });
  waterMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShore;\nvarying float vShore;\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = aShore; vWP = (modelMatrix * vec4(position,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShore;\nvarying vec3 vWP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb * 0.62, diffuseColor.rgb * 1.35 + 0.04, smoothstep(0.0, 1.0, vShore));
diffuseColor.a = mix(0.82, 0.5, vShore);
{ float s = abs(fract(vWP.x * 0.13 + vWP.z * 0.21) - 0.5); diffuseColor.rgb += vec3(0.25) * smoothstep(0.02, 0.0, abs(s - 0.25)) * (1.0 - vShore); }`);
  };
  function addWater(c) {
    if (!c.water.length) return;
    const isW = new Set(c.water.map((w) => w.x + ',' + w.z));
    const pos = [], shore = [], idx = [];
    // 頂点ごとの「岸ぎわ」= その角に接する4マスに水でないマスがあるか
    const corner = (x, z) => {
      let n = 0;
      for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (!isW.has(x + dx + ',' + (z + dz)) && tAt(c.l, x + dx, z + dz) !== 'B') n++;
      return n > 0 ? 1 : 0;
    };
    for (const w of c.water) {
      const b = pos.length / 3;
      for (const [dx, dz] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        pos.push(w.x - 0.5 + dx, w.y, w.z - 0.5 + dz);
        shore.push(corner(w.x + dx, w.z + dz));
      }
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, waterMat);
    m.name = 'water_' + c.key;
    m.renderOrder = 2;
    c.inner.add(m);
  }

  // ---- 壁(本体は面取りの箱、帯・梁・窓・まぐさは角のない箱) ----
  const wallMat = paint({ cut: true, roughness: 0.88, paintAmt: 0.18 });
  const allWallItems = [];
  const trimBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  function addWalls(c) {
    const items = [];
    const L = area.levels[c.l];
    for (const wc of c.walls) {
      const { x, z, l } = wc;
      const b = town ? buildingAt(l, x, z) : null;
      let floor, bottom, top;
      if (dungeon) {
        // 塔: その階の土台から次の階の土台まで。となりの床の高さを床とみなす
        let hn = 1;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = tAt(l, x + dx, z + dz); if (t !== 'W' && t !== 'x') hn = Math.max(hn, L.h[(z + dz) * L.w + x + dx]); }
        floor = (L.y + hn) * HU; bottom = levelY(l);
        // 塔: 内側の壁は腰の高さ(迷路が上から読める)、外壁だけ次の階まで(手前の半分は断面で切る)
        const r = Math.hypot(x - 12, z - 12);
        top = r >= 11.4 ? levelY(l) + 2.0 : floor + 1.05;
      } else {
        floor = floorY(l, x, z); bottom = l === 0 ? 0 : floor - 0.14;
        top = b ? (l === b.l ? (b.upper !== undefined ? b.floorUp - 0.14 : b.wallTop0) : b.top) : floor + STORY;
      }
      const base = { x, z, top: dungeon ? top + 0.2 : top, stub: floor + 0.55, bid: b?.id, level: l, floor, ch: c, cutLow: floor + 0.95 };
      const corner = b && (x === b.x0 || x === b.x1) && (z === b.z0 || z === b.z1);
      items.push({ ...base, body: true, m: new THREE.Matrix4().makeScale(1, top - bottom, 1).setPosition(x, bottom, z), c: col.set(corner ? TIMBER : dungeon ? '#dcc9a2' : WALL).offsetHSL(0, 0, dungeon ? 0 : (rnd() - 0.5) * 0.03).clone() });
      if (corner) continue;
      if (dungeon) {
        // 塔の内壁: つながった壁 + 塗った木の笠木 + 腰の朱の帯 + 角の真鍮の鋲(ART_REVIEW 第3回)
        items.push({ ...base, m: new THREE.Matrix4().makeScale(1.02, 0.09, 1.02).setPosition(x, top, z), c: new THREE.Color(TIMBER) });
        items.push({ ...base, m: new THREE.Matrix4().makeScale(1.015, 0.12, 1.015).setPosition(x, Math.min(top - 0.3, floor + 0.3), z), c: new THREE.Color('#c8462c') });
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => tAt(l, x + dx, z + dz) === 'W');
        const wx = nb[0] || nb[1], wz = nb[2] || nb[3], nW = nb.filter(Boolean).length;
        if (wx && wz && nW === 2) items.push({ ...base, m: new THREE.Matrix4().makeScale(0.22, 0.08, 0.22).setPosition(x, top + 0.09, z), c: new THREE.Color('#c8a04a') });
        continue;
      }
      items.push({ ...base, m: new THREE.Matrix4().makeScale(1.04, 0.22, 1.04).setPosition(x, floor - 0.02, z), c: new THREE.Color(TIMBER) });
      if (!dungeon) items.push({ ...base, m: new THREE.Matrix4().makeScale(1.03, 0.14, 1.03).setPosition(x, top - 0.12, z), c: new THREE.Color(TIMBER) });
      if (b) {
        const alongX = z === b.z0 || z === b.z1;
        const pos = alongX ? x - b.x0 : z - b.z0;
        const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
        const nearDoor = b.doors.some((d) => Math.abs(x - d.x) + Math.abs(z - d.z) <= 1) && b.l === l;
        if (!nearDoor && pos % 2 === 0 && pos > 0 && pos < len && top - floor > 1.0) {
          items.push({ ...base, m: new THREE.Matrix4().makeScale(alongX ? 0.62 : 1.06, 0.66, alongX ? 1.06 : 0.62).setPosition(x, floor + 0.5, z), c: new THREE.Color(FRAME) });
          items.push({ ...base, m: new THREE.Matrix4().makeScale(alongX ? 0.46 : 1.08, 0.5, alongX ? 1.08 : 0.46).setPosition(x, floor + 0.58, z), c: new THREE.Color(GLASS) });
        }
      }
    }
    // 戸口の上のまぐさ(町の1階)
    if (town && c.kind === 'static') for (const b of blds) {
      if (b.l !== c.l) continue;
      const top = b.upper !== undefined ? b.floorUp - 0.14 : b.wallTop0;
      for (const d of b.doors) {
        const it = { x: d.x, z: d.z, top, stub: b.floor0 + 0.55, bid: b.id, level: b.l, floor: b.floor0, ch: c };
        items.push({ ...it, body: true, m: new THREE.Matrix4().makeScale(1, top - b.floor0 - 1.12, 1).setPosition(d.x, b.floor0 + 1.12, d.z), c: new THREE.Color(WALL) });
        items.push({ ...it, m: new THREE.Matrix4().makeScale(1.04, 0.14, 1.04).setPosition(d.x, b.floor0 + 1.06, d.z), c: new THREE.Color(TIMBER) });
      }
    }
    if (!items.length) return;
    const mk = (geo, list, name, shadow) => {
      if (!list.length) return;
      const m = new THREE.InstancedMesh(geo, wallMat, list.length);
      list.forEach((w, i) => { m.setMatrixAt(i, w.m); m.setColorAt(i, w.c); w.mesh = m; w.index = i; });
      m.castShadow = shadow; m.receiveShadow = true;
      m.customDepthMaterial = cutDepth();
      m.name = name + '_' + c.key;
      c.inner.add(m);
      cutaway?.add(m, list);
    };
    mk(dungeon ? trimBox : chamferBox(0.035), items.filter((w) => w.body), 'walls', true);   // 塔はマスごとの継ぎ目を見せない
    mk(trimBox, items.filter((w) => !w.body), 'wallTrims', false);
    allWallItems.push(...items);
  }

  // ---- 積み木の山・岩(切り抜き可) ----
  function addBlocks(c) {
    if (!c.blocks.length) return;
    const items = [];
    for (const k of c.blocks) {
      const h = k.top - k.bottom;
      const s = k.rock ? 0.96 + rnd() * 0.06 : 0.98;
      // 回転台の上は台の palette(3〜4色)から。(x + 2z) mod n なので、となりあう積み木は同じ色にならない
      const pal = c.kind === 'disc' && c.m.palette?.length ? c.m.palette : null;
      col.set(k.rock ? '#8f8a80' : pal ? pal[(((k.x + 2 * k.z + Math.round(k.top * 2)) % pal.length) + pal.length) % pal.length] : BLOCK_COLORS[(k.x * 7 + k.z * 13 + Math.round(k.top * 2) * 5) % BLOCK_COLORS.length]);
      if (k.rock) col.offsetHSL(0, 0, (rnd() - 0.5) * 0.08);
      items.push({ x: k.x, z: k.z, top: k.top, stub: k.bottom + 0.6, level: k.l, floor: k.bottom, ch: c,
        m: m4(k.x, k.bottom, k.z, k.rock ? (rnd() - 0.5) * 0.3 : 0).multiply(new THREE.Matrix4().makeScale(s, h, s)), c: col.clone() });
    }
    const m = new THREE.InstancedMesh(chamferBox(0.08), paint({ cut: true, roughness: 0.85, paintAmt: 0.12, section: '#efe3c8', chip: !c.blocks[0].rock }), items.length);
    items.forEach((w, i) => { m.setMatrixAt(i, w.m); m.setColorAt(i, w.c); });
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = cutDepth();
    m.name = 'blocks_' + c.key;
    c.inner.add(m);
    cutaway?.add(m, items);
  }

  // ---- 村の外周の柵(台の縁) ----
  function addFences(c) {
    if (!c.fences.length) return;
    // 杭1本 + 横木1本(24三角形)
    const geo = mergeGeometries([
      new THREE.BoxGeometry(0.11, 0.55, 0.11).translate(-0.5, 0.275, 0),
      new THREE.BoxGeometry(1.0, 0.09, 0.05).translate(0, 0.38, 0),
    ].map(nonIdx));
    const m = new THREE.InstancedMesh(geo, paint({ roughness: 0.85, paintAmt: 0.25 }), c.fences.length);
    c.fences.forEach((f, i) => {
      const onX = f.z === 0 || f.z === Dp - 1;
      const ex = f.x === 0 ? 0.3 : f.x === W - 1 ? -0.3 : 0, ez = f.z === 0 ? 0.3 : f.z === Dp - 1 ? -0.3 : 0;
      m.setMatrixAt(i, m4(f.x + ex, f.y, f.z + ez, onX ? 0 : Math.PI / 2));
      m.setColorAt(i, col.set('#8a6a4a').offsetHSL(0, 0, (rnd() - 0.5) * 0.06));
    });
    m.castShadow = false; m.receiveShadow = true;
    m.name = 'fence_' + c.key;
    c.inner.add(m);
  }

  // ---- 草の房と花(静的な草 = 模型のフロック)。房は地の色より −25% の緑(黒い点にしない) ----
  function addFlock() {
    const blade = (a, tilt) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, 0, 0.24, 0], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); // 上向き = 房が暗い点にならない
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
      return g.rotateZ(tilt).rotateY(a);
    };
    const tuftGeo = mergeGeometries([blade(0, 0.25), blade(2.1, -0.3), blade(4.2, 0.15)]);
    const flowerGeo = new THREE.OctahedronGeometry(0.06, 0).translate(0, 0.16, 0);
    const tufts = [], flowers = [];
    const occupied = new Set(area.objects.map((o) => o.l + ',' + o.x + ',' + o.z));
    const flowerRect = (area.decor || []).filter((d) => d.type === 'flowers');
    const c0 = chunks.get('static:0');
    if (!c0) return;
    for (const t of c0.tiles) {
      if (t.t !== 'g' || occupied.has('0,' + t.x + ',' + t.z)) continue;
      let edge = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (tAt(0, t.x + dx, t.z + dz) !== 'g') edge++;
      const n = Math.floor((rnd() * 1.8 + edge * 0.8) * 0.5 + rnd() * 0.5);   // 数は前の半分
      for (let k = 0; k < n; k++) tufts.push([t.x + (rnd() - 0.5) * 0.8, t.top, t.z + (rnd() - 0.5) * 0.8, rnd() * 6.28, 0.7 + rnd() * 0.7]);
      const fl = flowerRect.some((r) => t.x >= r.x0 && t.x <= r.x1 && t.z >= r.z0 && t.z <= r.z1);
      if (fl || rnd() < 0.06) for (let k = 0; k < (fl ? 6 : 3); k++) flowers.push([t.x + (rnd() - 0.5) * 0.8, t.top, t.z + (rnd() - 0.5) * 0.8, rnd()]);
    }
    const tuftCol = new THREE.Color(grassColor);
    { const h = {}; tuftCol.getHSL(h); tuftCol.setHSL(h.h, h.s, h.l * 0.8); }   // 地の色の明るさ −20%(両面同じ色・法線は上向き)
    const tm = new THREE.InstancedMesh(tuftGeo, paint({ roughness: 1, paintAmt: 0.15, side: THREE.DoubleSide }), tufts.length);
    tufts.forEach(([x, y, z, a, s], i) => { tm.setMatrixAt(i, m4(x, y, z, a, 0, 0, s)); tm.setColorAt(i, col.copy(tuftCol).offsetHSL((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.03)); });
    tm.receiveShadow = true;
    tm.name = 'tufts';
    c0.inner.add(tm);
    if (flowers.length) {
      const fm = new THREE.InstancedMesh(flowerGeo, paint({ roughness: 0.7, paintAmt: 0.1 }), flowers.length);
      const fc = ['#f4f0e0', '#e9c75a', '#d9735f', '#b98ccb'];
      flowers.forEach(([x, y, z, r], i) => { fm.setMatrixAt(i, m4(x, y, z)); fm.setColorAt(i, col.set(fc[Math.floor(r * fc.length)])); });
      fm.name = 'flowers';
      c0.inner.add(fm);
    }
  }

  // ---- 木(幹・丸い葉・とんがり葉・積み木の木・切り絵の木。切り抜き可) ----
  const treeGeos = {
    trunk: new THREE.CylinderGeometry(0.09, 0.14, 1, 6).translate(0, 0.5, 0),
    round: mergeGeometries([
      new THREE.IcosahedronGeometry(0.62, 1).scale(1, 0.92, 1).translate(0, 1.35, 0),
      new THREE.IcosahedronGeometry(0.42, 1).translate(0.28, 1.85, -0.12),
      new THREE.IcosahedronGeometry(0.38, 1).translate(-0.3, 1.62, 0.2),
    ].map(nonIdx)),
    cone: mergeGeometries([
      new THREE.ConeGeometry(0.62, 0.9, 7).translate(0, 1.0, 0),
      new THREE.ConeGeometry(0.5, 0.8, 7).translate(0, 1.5, 0),
      new THREE.ConeGeometry(0.36, 0.75, 7).translate(0, 1.98, 0),
    ].map(nonIdx)),
    // 積み木の木: 円柱の幹 + 立方体と球の葉(おもちゃ)
    block: mergeGeometries([
      new THREE.BoxGeometry(0.9, 0.9, 0.9).translate(0, 1.3, 0),
      new THREE.SphereGeometry(0.42, 10, 8).translate(0, 2.0, 0),
    ].map(nonIdx)),
    // 切り絵の木: 厚紙を切り抜いた平たい木(真上から見ても細い線にならないよう、十字に2枚)
    cutout: (() => {
      const s = new THREE.Shape();
      s.moveTo(-0.08, 0); s.lineTo(-0.08, 0.7); s.lineTo(-0.7, 0.7); s.lineTo(-0.25, 1.25); s.lineTo(-0.55, 1.25); s.lineTo(0, 2.3);
      s.lineTo(0.55, 1.25); s.lineTo(0.25, 1.25); s.lineTo(0.7, 0.7); s.lineTo(0.08, 0.7); s.lineTo(0.08, 0); s.closePath();
      const a = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03);
      return mergeGeometries([nonIdx(a), nonIdx(a.clone().rotateY(Math.PI / 2))]);
    })(),
  };
  const TREE_TOP = { round: 2.3, cone: 2.4, block: 2.4, cutout: 2.3 };
  const TREE_COL = { round: area.id === 'forest' ? '#4c7a3b' : '#5f9a3f', cone: '#3f7f4a', block: '#4e9a57', cutout: '#2f2b3a' };
  const caster = new Set((area.casters || []).map((c) => c.id));
  function addTrees(c) {
    const list = area.objects.filter((o) => o.type === 'tree' && chunkKeyOfObj(o) === c.key);
    if (!list.length) return;
    // 影の規則で影を落とす木(ランプの森)は、本物の影を落とさない(規則の影を gimmicks が描く)
    for (const ruled of [false, true]) {
      const sel = list.filter((o) => !!(o.caster && caster.has(o.caster)) === ruled);
      if (!sel.length) continue;
      const kinds = {};
      for (const o of sel) (kinds[o.kind || 'round'] ||= []).push(o);
      const trunks = sel.filter((o) => o.kind !== 'cutout');
      const mk = (geo, items, color, name, trunk) => {
        if (!items.length) return;
        const mat = paint({ cut: true, roughness: 0.95, paintAmt: 0.3, section: trunk ? '#d9b98c' : '#e3e7c8' });
        if (!trunk) mat.flatShading = true;
        const m = new THREE.InstancedMesh(geo, mat, items.length);
        const its = items.map((t, i) => {
          const y = floorY(t.l, t.x, t.z);
          const s = 0.9 + rnd() * 0.3;
          const kind = t.kind || 'round';
          m.setMatrixAt(i, trunk ? new THREE.Matrix4().makeScale(1, kind === 'cone' ? 0.9 : 1.1, 1).setPosition(t.x, y, t.z) : m4(t.x, y, t.z, kind === 'cutout' ? Math.PI / 4 : rnd() * 6.28, 0, 0, s));
          m.setColorAt(i, col.set(trunk ? '#7a5236' : kind === 'block' ? ['#c4513a', '#d9a53a', '#3e5f8f', '#3f8a7a'][(t.x * 3 + t.z) % 4] : color).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.06));
          return { x: t.x, z: t.z, top: y + (TREE_TOP[kind] || 2.3) * s, stub: y + 0.32, level: t.l, floor: y, ch: c };
        });
        m.castShadow = !ruled; m.receiveShadow = true;
        m.customDepthMaterial = cutDepth();
        m.name = name + '_' + c.key + (ruled ? '_ruled' : '');
        c.inner.add(m);
        cutaway?.add(m, its);
      };
      mk(treeGeos.trunk, trunks, '#7a5236', 'trunks', true);
      for (const [k, items] of Object.entries(kinds)) mk(treeGeos[k] || treeGeos.round, items, TREE_COL[k] || TREE_COL.round, 'tree_' + k, false);
    }
  }
  function chunkKeyOfObj(o) {
    if (town && o.l > 0) { const b = buildingAt(o.l, o.x, o.z); return 'b:' + (b ? b.id : 'none') + ':' + o.l; }
    const mv = moverAt(area, o.l, o.x, o.z);
    return mv ? mv.m.id : 'static:' + o.l;
  }

  // ---- 家具と小物(チャンクごとに1つのメッシュ。頂点色) ----
  const BOOKS = ['#a9533d', '#4f6d8f', '#6c8f4f', '#b8873a', '#5f5a7a', '#e8dcc0', '#2f4f4f'];
  function addProps(c) {
    const list = [];
    const box = (w, h, d, x, y, z, color, ry = 0, ox = 0, oz = 0) => {
      const cc = Math.cos(ry), s = Math.sin(ry);
      list.push(colored(nonIdx(new THREE.BoxGeometry(w, h, d)), color, m4(x + ox * cc + oz * s, y + h / 2, z - ox * s + oz * cc, ry)));
    };
    const cyl = (r1, r2, h, x, y, z, color, seg = 10) => list.push(colored(nonIdx(new THREE.CylinderGeometry(r1, r2, h, seg)), color, m4(x, y + h / 2, z)));
    const orient = (o) => {
      for (const [dx, dz] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (tAt(o.l, o.x + dx, o.z + dz) === 'W') return Math.atan2(-dx, -dz);
      return 0;
    };
    for (const o of area.objects) {
      if (chunkKeyOfObj(o) !== c.key) continue;
      const y = floorY(o.l, o.x, o.z), ry = orient(o);
      const B = (w, h, d, oy, color, ox = 0, oz = 0) => box(w, h, d, o.x, y + oy, o.z, color, ry, ox, oz);
      switch (o.type) {
        case 'bed':
          B(0.82, 0.22, 0.96, 0, '#7a5236'); B(0.74, 0.1, 0.86, 0.22, '#f4efe2'); B(0.5, 0.09, 0.22, 0.32, '#ffffff', 0, -0.28);
          B(0.78, 0.07, 0.56, 0.31, ['#a9533d', '#4f6d8f', '#6c8f4f', '#b8873a'][o.x % 4], 0, 0.16); B(0.86, 0.5, 0.08, 0, '#6a452d', 0, -0.46);
          break;
        case 'shelf': {
          B(0.92, 1.25, 0.07, 0, '#5a3b26', 0, -0.4); B(0.07, 1.25, 0.38, 0, '#5a3b26', -0.43, -0.25); B(0.07, 1.25, 0.38, 0, '#5a3b26', 0.43, -0.25);
          for (let r = 0; r < 4; r++) B(0.86, 0.05, 0.36, r * 0.4, '#6e4a30', 0, -0.25);
          for (let r = 0; r < 3; r++) {
            let ox = -0.38;
            while (ox < 0.36) { const bw = 0.05 + rnd() * 0.06, bh = 0.22 + rnd() * 0.12; B(bw, bh, 0.26, r * 0.4 + 0.05, BOOKS[Math.floor(rnd() * BOOKS.length)], ox + bw / 2, -0.26); ox += bw + 0.008; }
          }
          break;
        }
        case 'counter':
          B(0.96, 0.52, 0.6, 0, '#8a5d3b'); B(1.0, 0.06, 0.66, 0.52, '#c9a679');
          if (o.role === 'shop') { B(0.18, 0.2, 0.18, 0.58, '#c9ad52', -0.25); B(0.14, 0.26, 0.14, 0.58, '#4f6d8f', 0.05); B(0.2, 0.12, 0.2, 0.58, '#a9533d', 0.3); }
          if (o.role === 'breed') { B(0.36, 0.08, 0.36, 0.58, '#d8d2c4'); cyl(0.08, 0.08, 0.12, o.x, y + 0.66, o.z, '#a9533d'); }
          if (o.role === 'inn') B(0.3, 0.04, 0.22, 0.58, '#f4efe2');
          if (o.role === 'storage') { B(0.3, 0.3, 0.3, 0.58, '#b8875a', -0.2); B(0.24, 0.24, 0.24, 0.58, '#c9a679', 0.22); }
          break;
        case 'post':
          if (o.axle) { // 回転台の軸(真鍮のキャップ)
            cyl(0.32, 0.36, 0.22, o.x, y, o.z, '#8a6a42', 16); cyl(0.16, 0.16, 0.18, o.x, y + 0.22, o.z, '#c8a04a', 12);
          } else if (dungeon) { // 折れた文字盤
            cyl(1.1, 1.2, 0.18, o.x, y, o.z, '#efe6d2', 24); B(0.12, 0.05, 0.5, 0.2, '#1d1a17', 0.1, 0.12); B(0.1, 0.05, 0.3, 0.2, '#1d1a17', -0.25, -0.3);
          } else {
            cyl(0.05, 0.07, 1.3, o.x, y, o.z, '#2d2a26', 6); B(0.22, 0.24, 0.22, 1.3, '#f6d27a'); B(0.28, 0.05, 0.28, 1.54, '#2d2a26');
          }
          break;
        case 'sign':
          cyl(0.04, 0.05, 0.9, o.x, y, o.z, '#6a452d', 6); B(0.7, 0.36, 0.06, 0.62, '#e8d6ad'); B(0.74, 0.04, 0.08, 0.98, '#6a452d');
          break;
        case 'statue': {
          B(0.86, 0.36, 0.86, 0, '#a19d93'); B(0.7, 0.1, 0.7, 0.36, '#bab6ac');
          const gy = y + 1.05;
          list.push(colored(nonIdx(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16)), '#b08f4a', m4(o.x, gy, o.z, ry, Math.PI / 2)));
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const off = new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0);
            list.push(colored(nonIdx(new THREE.BoxGeometry(0.16, 0.16, 0.12)), '#b08f4a', new THREE.Matrix4().multiplyMatrices(m4(o.x, gy, o.z, ry), off.multiply(m4(0, 0, 0, 0, 0, a)))));
          }
          cyl(0.08, 0.08, 0.6, o.x, y + 0.46, o.z, '#8a8478', 6);
          break;
        }
        case 'stairs':
          if (o.to && (o.to.l > o.l)) {
            const ra = Math.atan2(o.x - o.to.x, o.z - o.to.z) + (o.to.x === o.x && o.to.z === o.z ? 0 : 0);
            const topY = floorY(o.to.l, o.to.x, o.to.z), n = 7;
            for (let k = 0; k < n; k++) box(0.84, ((k + 1) * (topY - y)) / n, 1 / n, o.x, y, o.z, k % 2 ? '#7a5236' : '#8f6343', ra, 0, -0.5 + (k + 0.5) / n);
          } else if (o.to && o.to.l < o.l) {
            // 下りの口: 床に四角い穴のふち
            B(0.9, 0.05, 0.08, 0.0, '#3a2c22', 0, 0.46); B(0.9, 0.05, 0.08, 0.0, '#3a2c22', 0, -0.46);
          }
          break;
        case 'exit': {
          // 出口: 地面の矢印の札
          const tri = new THREE.Shape(); tri.moveTo(-0.3, -0.2); tri.lineTo(0.3, -0.2); tri.lineTo(0, 0.3); tri.closePath();
          const ex = o.x === 0 ? -1 : o.x >= W - 1 ? 1 : 0, ez = o.z === 0 ? -1 : o.z >= Dp - 1 ? 1 : (ex ? 0 : -1);
          list.push(colored(nonIdx(new THREE.ShapeGeometry(tri).rotateX(-Math.PI / 2)), '#f4efe2', m4(o.x, y + 0.012, o.z, Math.atan2(-ex, -ez))));
          break;
        }
        case 'goal':
          // ほどけかけた「つなぎ目」: 縫い目の杭と糸
          cyl(0.06, 0.08, 0.9, o.x - 0.3, y, o.z, '#6a452d', 6); cyl(0.06, 0.08, 0.9, o.x + 0.3, y, o.z, '#6a452d', 6);
          B(0.66, 0.03, 0.03, 0.7, '#c9503c'); B(0.66, 0.03, 0.03, 0.5, '#c9503c');
          break;
        case 'boss':
          // ぬしの台座(丸い対戦台の型)
          cyl(0.48, 0.52, 0.16, o.x, y, o.z, '#3a3346', 24); cyl(0.36, 0.36, 0.04, o.x, y + 0.16, o.z, '#c8462c', 24);
          break;
        case 'arch': {
          // 大枝のアーチ: (x,z)→(x1,z1) の対角にまたがる太い枝(影は規則の影 = gimmicks)
          const ax = o.x, az = o.z, bx = o.x1 ?? o.x, bz = o.z1 ?? o.z;
          const a = new THREE.Vector3(ax, y, az), b2 = new THREE.Vector3(bx, floorY(o.l, bx, bz), bz);
          const mid = a.clone().add(b2).multiplyScalar(0.5); mid.y += 2.6;
          const curve = new THREE.QuadraticBezierCurve3(a, mid, b2);
          list.push(colored(nonIdx(new THREE.TubeGeometry(curve, 14, 0.22, 7)), '#5a3f2c'));
          for (let k = 0; k < 4; k++) {
            const p = curve.getPoint(0.2 + k * 0.2);
            list.push(colored(nonIdx(new THREE.IcosahedronGeometry(0.5, 0)), '#3f6a35', m4(p.x, p.y + 0.15, p.z, k)));
          }
          break;
        }
      }
    }
    if (!list.length) return;
    const m = new THREE.Mesh(mergeGeometries(list), paint({ vertexColors: true, roughness: 0.8, paintAmt: 0.15 }));
    m.castShadow = m.receiveShadow = true;
    m.name = 'props_' + c.key;
    c.inner.add(m);
    c.propsMesh = m;
  }

  // ---- 深い谷の壁: 台の断面と同じ地層 + 下へ藍のグラデーション(ART_BIBLE §2-8) ----
  function addValleyWalls(c) {
    // 谷の壁(谷の側を向く)と、台のふちの断面(外を向く。谷の所も地層が途切れない)
    const cs = c.tiles.filter((t) => t.t === 'c' || (c.l === 0 && !c.m && (t.x === 0 || t.z === 0 || t.x === W - 1 || t.z === Dp - 1) && t.top > 0.15));
    if (!cs.length) return;
    const quads = [];
    const navy = new THREE.Color('#3a4a70'), white = new THREE.Color('#ffffff');
    for (const t of cs) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = tAt(t.l, t.x + dx, t.z + dz);
        const nx = t.x + dx, nz = t.z + dz;
        let topN;
        const outside = nx < 0 || nz < 0 || nx >= W || nz >= Dp;
        let y0 = t.top, y1;
        if (outside) { y0 = 0; y1 = t.t === 'c' ? floorY(t.l, t.x, t.z) : t.top; }   // 台のふち: 0 から上面(谷はふちの高さ)まで
        else if (t.t !== 'c' || n === 'c' || n === 'x') continue;
        else y1 = floorY(t.l, nx, nz);
        if (y1 - y0 < 0.05) continue;
        // マスの境目に、谷の側を向いた四角
        const ex = t.x + dx * (0.5 + (outside ? 0.004 : 0)), ez = t.z + dz * (0.5 + (outside ? 0.004 : 0));
        const px = -dz * 0.5, pz = dx * 0.5;
        const g = new THREE.BufferGeometry();
        const P = [ex - px, y0, ez - pz, ex + px, y0, ez + pz, ex + px, y1, ez + pz, ex - px, y1, ez - pz];
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        const sn = outside ? 1 : -1;   // 谷の壁は谷の側、台のふちは外を向く
        g.setAttribute('normal', new THREE.Float32BufferAttribute([sn * dx, 0, sn * dz, sn * dx, 0, sn * dz, sn * dx, 0, sn * dz, sn * dx, 0, sn * dz], 3));
        // 台の地層のテクスチャ: 上の端 = 草(v=1)、下へ 発泡材・合板まで(v=0.35)
        const v0 = outside ? 0.74 : 0.35;   // ふちは 草と土の帯だけ(下は台の断面に続く)
        g.setAttribute('uv', new THREE.Float32BufferAttribute([0, v0, 1, v0, 1, 1, 0, 1], 2));
        const cb = outside ? white : navy, ct = white;
        g.setAttribute('color', new THREE.Float32BufferAttribute([cb.r, cb.g, cb.b, cb.r, cb.g, cb.b, ct.r, ct.g, ct.b, ct.r, ct.g, ct.b], 3));
        // 外向き(谷の内側を向く)にそろえる
        g.setIndex(dx + dz > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
        quads.push(g.toNonIndexed());
      }
    }
    if (!quads.length) return;
    const m = new THREE.Mesh(mergeGeometries(quads), paint({ map: bench.base.material.map, vertexColors: true, roughness: 0.9, paintAmt: 0.1, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    m.name = 'valleyWalls_' + c.key;
    c.inner.add(m);
  }
  // ---- 回転台の円盤: 白木の円盤(厚み 0.25)+ ふちの目盛り12本(ART_BIBLE §2-7)。真鍮の軸は物の post(axle) ----
  function addDiscPlate(c) {
    if (c.kind !== 'disc') return;
    const m = c.m;
    const top = Math.min(...c.tiles.filter((t) => t.t === 'k').map((t) => t.top), floorY(m.l, m.cx, m.cz));
    const R0 = m.r + 0.62;
    const parts = [colored(nonIdx(new THREE.CylinderGeometry(R0, R0, 0.25, 48)), '#c9a06a', m4(m.cx, top - 0.125 + 0.002, m.cz))];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      parts.push(colored(nonIdx(new THREE.BoxGeometry(0.05, 0.02, k % 3 ? 0.14 : 0.26)), '#3a2c22', m4(m.cx + Math.sin(a) * (R0 - 0.12), top + 0.004, m.cz + Math.cos(a) * (R0 - 0.12), a)));
    }
    parts.push(colored(nonIdx(new THREE.TorusGeometry(R0, 0.035, 6, 64)), '#b8873a', m4(m.cx, top - 0.02, m.cz, 0, Math.PI / 2)));
    const mesh = new THREE.Mesh(mergeGeometries(parts), paint({ vertexColors: true, roughness: 0.8, paintAmt: 0.15 }));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'discPlate_' + c.key;
    c.inner.add(mesh);
  }

  for (const c of [...chunks.values()]) { addTiles(c); addWater(c); addWalls(c); addBlocks(c); addFences(c); addTrees(c); addProps(c); addDiscPlate(c); }
  addFlock();
  for (const c of [...chunks.values()]) addValleyWalls(c);


  // 塔: 今の階より上を隠す
  let viewLevel = area.levels.length - 1;
  function setViewLevel(l) {
    viewLevel = l;
    levelGroups.forEach((g, i) => (g.visible = !dungeon || i <= l));
  }

  const chunkList = [...chunks.values()];
  return {
    root, area, blds, buildingAt, floorY, levelY, levelGroups, chunks: chunkList, chunkOf: (k) => chunks.get(k),
    chunkKeyOfObj, chunkWorld, wallItems: allWallItems, bench, W, D: Dp, dungeon, town,
    setViewLevel, get viewLevel() { return viewLevel; },
    // 町の2階のチャンク(buildings.js の分解図で動かす)
    upperChunks: (bid) => chunkList.filter((c) => c.kind === 'upper' && c.b && c.b.id === bid),
  };
}
