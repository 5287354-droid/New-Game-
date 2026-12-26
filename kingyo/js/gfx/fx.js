// 水しぶきのしずく
import * as THREE from '../../vendor/three.min.js';

const N = 160;
export function createDrops(theme) {
  const pos = new Float32Array(N * 3), size = new Float32Array(N), tint = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  const white = new THREE.Color(1, 1, 1), tc = new THREE.Color();
  const STYLE = theme.style === 'real' ? 0 : theme.style === 'print' ? 1 : 2;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 40 }, uA: { value: new THREE.Color(theme.water.lineColor ?? (STYLE === 0 ? 0xffe2b8 : 0xffffff)) }, uInk: { value: new THREE.Color(theme.ink ?? 0x12345e) } },
    defines: { STYLE },
    vertexShader: `attribute float aSize; attribute vec3 aTint; varying vec3 vT; uniform float uPx; void main(){ vT=aTint; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uPx; }`,
    fragmentShader: `uniform vec3 uA, uInk; varying vec3 vT; void main(){
      vec2 q = gl_PointCoord*2.0-1.0; float d = length(q); if(d>1.0) discard;
      #if STYLE == 1
        gl_FragColor = vec4(d>0.70 ? uInk : uA, 1.0);
      #else
        float hi = 1.0 - smoothstep(0.15, 0.35, length(q - vec2(-0.3,-0.35)));
        float rim = smoothstep(0.45, 0.95, d);
        float a = 0.30 + rim*0.45 + hi;
        gl_FragColor = vec4(uA*vT*(0.75+hi*0.6), clamp(a,0.0,1.0)*(1.0-smoothstep(0.9,1.0,d)));
      #endif
    }`,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 20;
  let next = 0;
  return {
    points, material: mat,
    burst(x, z, power, spread = 0.9, color, y0 = 0.05, sizeK = 1) {
      if (color != null) tc.set(color); else tc.copy(white);
      const n = Math.round(10 + power * 30);
      for (let i = 0; i < n; i++) {
        const k = next; next = (next + 1) % N;
        const a = Math.random() * 6.283, r = spread * (0.55 + Math.random() * 0.5);
        pos.set([x + Math.cos(a) * r, y0, z + Math.sin(a) * r], k * 3);
        tint.set([tc.r, tc.g, tc.b], k * 3);
        const v = (0.4 + Math.random() * 1.6) * (0.5 + power);
        vel.set([Math.cos(a) * v, 1.5 + Math.random() * 3.5 * power, Math.sin(a) * v], k * 3);
        size[k] = (0.09 + Math.pow(Math.random(), 2.5) * 0.28 * (0.5 + power)) * sizeK;
        life[k] = 1;
      }
    },
    /** しずく 1 滴 */
    drip(x, y, z) {
      const k = next; next = (next + 1) % N;
      pos.set([x, y, z], k * 3); vel.set([0, -0.2, 0], k * 3); tint.set([1, 1, 1], k * 3);
      size[k] = 0.06 + Math.random() * 0.06; life[k] = 1;
    },
    update(dt, onLand) {
      for (let k = 0; k < N; k++) {
        if (life[k] <= 0) { size[k] = 0; continue; }
        vel[k * 3 + 1] -= 14 * dt;
        for (let j = 0; j < 3; j++) pos[k * 3 + j] += vel[k * 3 + j] * dt;
        if (pos[k * 3 + 1] < 0 && vel[k * 3 + 1] < 0) {
          life[k] = 0; size[k] = 0;
          const x = pos[k * 3], z = pos[k * 3 + 2];
          if (Math.abs(x) < 4 && Math.abs(z) < 6.5) onLand(x, z);
        }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.aSize.needsUpdate = true; geo.attributes.aTint.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
