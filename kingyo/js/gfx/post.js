// 仕上げ: にじみ(小さな RT)、周辺減光、紙と版木、ざらつき、sRGB へ
import * as THREE from '../../vendor/three.min.js';
import { NOISE } from './glsl.js';

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

export function createPost(renderer, theme) {
  const STYLE = theme.style === 'real' ? 0 : theme.style === 'print' ? 1 : 2;
  const useBloom = STYLE !== 1;
  const opt = { type: THREE.HalfFloatType, depthBuffer: false };
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const geo = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(geo); quad.frustumCulled = false; scene.add(quad);
  // 8bit の sRGB(GPU が線形⇔sRGB を変換するので、暗い所に段が出ない)+ MSAA 2
  const main = new THREE.WebGLRenderTarget(4, 4, { samples: 2 });
  main.texture.colorSpace = THREE.SRGBColorSpace;
  const small = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, opt));
  const make = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
  const bright = make(`uniform sampler2D t; uniform vec2 px; uniform float th; varying vec2 vUv;
    void main(){ vec3 c = vec3(0.0);
      for(int y=0;y<2;y++) for(int x=0;x<2;x++){ c += texture2D(t, vUv + (vec2(float(x),float(y))-0.5)*px*2.0).rgb; }
      c *= 0.25; float l = max(c.r, max(c.g,c.b)); gl_FragColor = vec4(c * smoothstep(th, th+0.45, l), 1.0); }`,
    { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: STYLE === 0 ? 0.66 : 0.95 } });
  const blur = make(`uniform sampler2D t; uniform vec2 d; varying vec2 vUv;
    void main(){ vec3 c = texture2D(t,vUv).rgb*0.227;
      c += (texture2D(t,vUv+d*1.385).rgb + texture2D(t,vUv-d*1.385).rgb)*0.316;
      c += (texture2D(t,vUv+d*3.231).rgb + texture2D(t,vUv-d*3.231).rgb)*0.070;
      gl_FragColor = vec4(c,1.0); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
  const final = make(`uniform sampler2D tMain, tA, tB; uniform float uVig, uGrain, uTime, uBloom, uDay; uniform vec2 uCss; varying vec2 vUv;
    ${NOISE}
    void main(){
      vec3 c = texture2D(tMain, vUv).rgb;
      c += smoothstep(0.90, 1.0, c)*0.35;          // 8bit で頭打ちになった光を、白く抜ける所まで戻す
      c += (texture2D(tA, vUv).rgb*0.6 + texture2D(tB, vUv).rgb*0.8) * uBloom;
      vec2 q = (vUv-0.5)*vec2(1.0, 1.0);
      float v = smoothstep(0.30, 0.78, length(q*vec2(1.08,0.92)));
      c *= 1.0 - uVig*v*${STYLE === 0 ? '1.15' : '1.0'}*(1.0 - 0.8*uDay);
    ${STYLE === 0 ? `c = mix(c, c*vec3(0.80,0.86,1.12), v*0.3*(1.0 - uDay));` : ''}
      // 明るすぎる所はなめらかに丸める
      c = mix(c, 1.0 - 0.2*exp(-(c-0.8)*5.0), step(0.8, c));
      vec3 s = mix(c*12.92, 1.055*pow(max(c,0.0), vec3(1.0/2.4))-0.055, step(0.0031308, c));
      vec2 px = vUv*uCss;
    ${STYLE === 1 ? `
      // 和紙: 繊維と斑、版木の木目
      float fib = vnoise(mat2(0.9,0.43,-0.43,0.9)*px*vec2(0.09,0.9)) * vnoise(mat2(0.5,-0.87,0.87,0.5)*px*vec2(0.08,0.8));
      float mott = fbm(px*0.035);
      float wood = vnoise(vec2(px.x*0.11 + 6.0*vnoise(px*0.006), px.y*0.006));
      float k = (vnoise(px*0.75)-0.5);
      s *= 1.0 + uGrain*(k*0.9 + (mott-0.5)*0.8 + (wood-0.5)*0.5);
      s = mix(s, vec3(0.95,0.91,0.80), smoothstep(0.30,0.62,fib)*uGrain*1.6);
      s = mix(s, s*vec3(1.02,0.99,0.92), 0.6);
    ` : `
      s += (hash12(px*2.0 + fract(uTime*13.0)*97.0)-0.5)*uGrain*1.4;
    `}
      gl_FragColor = vec4(s, 1.0);
    }`, {
    tMain: { value: main.texture }, tA: { value: small[0].texture }, tB: { value: small[2].texture },
    uVig: { value: theme.vignette }, uGrain: { value: theme.grain }, uTime: { value: 0 },
    uBloom: { value: STYLE === 0 ? 0.42 : STYLE === 2 ? 0.13 : 0 }, uDay: { value: 0 }, uCss: { value: new THREE.Vector2(1, 1) },
  });
  let sw = 1, sh = 1, bloomOn = useBloom, day = false;
  const bloomK = final.uniforms.uBloom.value;
  const glow = () => { final.uniforms.uBloom.value = bloomOn ? bloomK * (day ? 0.25 : 1) : 0; };
  const draw = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(scene, cam); };
  const pass = (src, tmp, dst, w, h) => {
    blur.uniforms.t.value = src.texture; blur.uniforms.d.value.set(1 / w, 0); draw(blur, tmp);
    blur.uniforms.t.value = tmp.texture; blur.uniforms.d.value.set(0, 1 / h); draw(blur, dst);
  };
  return {
    target: main,
    setQuality(samples, bloom) {
      if (main.samples !== samples) { main.dispose(); main.samples = samples; }
      bloomOn = useBloom && bloom; glow();
    },
    /** 昼: 周辺減光とにじみを弱め、青みの影も消す */
    setDay(on) {
      if (day === !!on) return;
      day = !!on; glow();
      final.uniforms.uDay.value = day ? 1 : 0;
      bright.uniforms.th.value = day ? 0.92 : (STYLE === 0 ? 0.66 : 0.95);
    },
    resize(w, h, cssW, cssH) {
      main.setSize(w, h);
      sw = Math.max(2, w >> 2); sh = Math.max(2, h >> 2);
      small[0].setSize(sw, sh); small[1].setSize(sw, sh);
      small[2].setSize(sw >> 1, sh >> 1); small[3].setSize(sw >> 1, sh >> 1);
      bright.uniforms.px.value.set(1 / w, 1 / h);
      final.uniforms.uCss.value.set(cssW, cssH);
    },
    render(time) {
      if (bloomOn) {
        bright.uniforms.t.value = main.texture; draw(bright, small[1]);
        pass(small[1], small[0], small[1], sw, sh);
        // small[1] が 1 段目のぼけ。2 段目はさらに小さく
        blur.uniforms.t.value = small[1].texture; blur.uniforms.d.value.set(1 / sw, 0); draw(blur, small[0]);
        blur.uniforms.t.value = small[0].texture; blur.uniforms.d.value.set(0, 2 / sh); draw(blur, small[3]);
        pass(small[3], small[2], small[3], sw >> 1, sh >> 1);
        final.uniforms.tA.value = small[1].texture; final.uniforms.tB.value = small[3].texture;
      }
      final.uniforms.uTime.value = time;
      draw(final, null);
    },
    dispose() { main.dispose(); small.forEach((t) => t.dispose()); geo.dispose(); bright.dispose(); blur.dispose(); final.dispose(); },
  };
}
