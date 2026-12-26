// 図鑑・鉢・番付で使う、生き物を真上から描く小さな舞台(本物の 3D)
import * as THREE from '../../vendor/three.min.js';
import { SHARED } from '../gfx/shared.js';
import { makeModel } from '../bridge.js';

const PASS = {
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
  fragmentShader: `uniform sampler2D t; varying vec2 vUv;
    void main(){ vec4 c = texture2D(t,vUv); float a = clamp(c.a,0.0,1.0);
      vec3 v = c.rgb / max(a, 0.001);
      v = mix(v, 1.0 - 0.2*exp(-(v-0.8)*5.0), step(0.8, v));
      v = mix(v*12.92, 1.055*pow(max(v,0.0), vec3(1.0/2.4))-0.055, step(0.0031308, v));
      gl_FragColor = vec4(v*a, a); }`,
};

export function createPortrait(theme) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.set(0, 20, 0); camera.up.set(0, 0, -1); camera.lookAt(0, 0, 0);
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const pscene = new THREE.Scene(), pcam = new THREE.Camera();
  const mat = new THREE.ShaderMaterial({ ...PASS, uniforms: { t: { value: rt.texture } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  pscene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  let w = 0, h = 0;

  function size(cw, ch, half) {
    if (cw !== w || ch !== h) { w = cw; h = ch; renderer.setSize(w, h, false); rt.setSize(w, h); }
    const a = w / h;
    camera.left = -half * Math.max(1, a); camera.right = half * Math.max(1, a);
    camera.top = half * Math.max(1, 1 / a); camera.bottom = -half * Math.max(1, 1 / a);
    camera.updateProjectionMatrix();
  }
  function draw() {
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.clear(); renderer.render(pscene, pcam);
  }
  function fit(model) {
    const box = new THREE.Box3();
    model.group.traverse((o) => { if (o.isMesh && o.renderOrder >= 0) box.expandByObject(o); });
    if (box.isEmpty()) return 1;
    return Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z));
  }

  const thumbs = new Map();
  return {
    canvas, scene, size, draw,
    make(c) { const m = makeModel(theme, c); scene.add(m.group); return m; },
    free(m) { scene.remove(m.group); m.dispose(); },
    fit,
    tick(dt) { SHARED.uTime.value += dt; },
    /** 1 匹の絵(dataURL)。斜め向きで */
    thumb(kind, { iro = false, seed = 5 } = {}) {
      const key = kind + ':' + iro + ':' + seed;
      let url = thumbs.get(key);
      if (url) return url;
      try {
        const m = this.make({ kind, seed, size: 1, iro });
        m.group.rotation.y = Math.PI * 0.72;
        m.update(0.016, { speed: 0.8, turn: 0.4, alert: 0 });
        m.update(0.3, { speed: 0.8, turn: 0.4, alert: 0 });
        const half = ['medaka', 'otama'].includes(kind) ? 0.45 : fit(m) || 1;
        size(192, 192, half * 1.04);
        draw();
        url = canvas.toDataURL();
        this.free(m);
      } catch (e) { console.warn('thumb', kind, e); url = ''; }
      thumbs.set(key, url);
      return url;
    },
  };
}
