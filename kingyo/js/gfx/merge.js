// 同じ材質の小さな部品をひとまとめにして描画回数を減らす
import * as THREE from '../../vendor/three.min.js';

export function mergeMeshes(group, meshes, keep = (x) => x) {
  const by = new Map();
  for (const m of meshes) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m); }
  for (const [mat, list] of by) {
    const pos = [], nrm = [];
    for (const m of list) {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array);
      g.dispose(); m.removeFromParent();
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    group.add(new THREE.Mesh(geo, mat));
  }
}
