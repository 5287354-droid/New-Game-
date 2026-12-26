// 底の光の網は、毎フレーム 1 回だけ小さい RT に描いて、底・側面・水面で使い回す。
// r = ふつうの場(夜店の水面の底), g = 風の場(速くて細かい)。値は pow の前の 0..1
import * as THREE from '../../vendor/three.min.js';
import { CAUSTIC_GLSL } from './shared.js';

const X = 4.8, Z = 7.8;
export const CAUSTIC_TEX = /* glsl */`
uniform sampler2D tCaus;
float causAt(vec2 p, int v, float sharp){
  vec2 c = textureLod(tCaus, p*vec2(${(0.5 / X).toFixed(6)}, ${(0.5 / Z).toFixed(6)}) + 0.5, 0.0).rg;
  return pow(v == 3 ? c.g : c.r, sharp)*1.8;
}
`;

export function createCaustics(renderer, shared) {
  const rt = new THREE.WebGLRenderTarget(256, 416, { depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uKaze: { value: 0 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy*vec2(${X.toFixed(2)}, ${Z.toFixed(2)}); gl_Position = vec4(position.xy,0.0,1.0); }`,
    fragmentShader: `uniform float uTime, uKaze; varying vec2 vP; ${CAUSTIC_GLSL}
      void main(){
        float a = caustic(vP, uTime*0.7, 0.56, 1.0)/1.8;
        float b = uKaze > 0.5 ? caustic(vP, uTime*1.5, 0.75, 1.0)/1.8 : 0.0;
        gl_FragColor = vec4(a, b, 0.0, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false; scene.add(mesh);
  return {
    texture: rt.texture,
    render(kaze) { mat.uniforms.uKaze.value = kaze ? 1 : 0; renderer.setRenderTarget(rt); renderer.render(scene, cam); },
    dispose() { rt.dispose(); mat.dispose(); mesh.geometry.dispose(); },
  };
}
